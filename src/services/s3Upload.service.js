import {
  S3Client,
  PutObjectCommand,
  CreateMultipartUploadCommand,
  UploadPartCommand,
  CompleteMultipartUploadCommand,
  AbortMultipartUploadCommand,
} from '@aws-sdk/client-s3';
import axios from 'axios';

const PART_SIZE = 5 * 1024 * 1024;
const RETRY_LIMIT = 3;
const BACKOFF_BASE = 600;

export class S3UploadService {
  constructor(apiBaseUrl) {
    this.apiBaseUrl = apiBaseUrl;
    this.currentAbortController = null;
  }

  getAuthToken() {
    if (typeof window === 'undefined') return '';
    return localStorage.getItem('BQS_TOKEN') || '';
  }

  async getUploadCredentials(
    folderPath,
    maxFileSize = undefined,
    durationSeconds = undefined
  ) {
    try {
      const params = new URLSearchParams({
        folderPath,
      });

      if (maxFileSize) {
        params.append('maxFileSize', maxFileSize.toString());
      }
      if (durationSeconds) {
        params.append('durationSeconds', durationSeconds.toString());
      }

      const token = this.getAuthToken();
      const url = `${this.apiBaseUrl}/file/upload-credentials?${params}`;
      
      console.log('🔐 Auth token present:', !!token);
      console.log('📡 Requesting credentials from:', url);

      const response = await axios.get(url, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      console.log('📨 Credentials response status:', response.status);
      console.log('📨 Credentials response data:', response.data);

      if (!response.data) {
        throw new Error('Empty response from upload-credentials endpoint');
      }

      if (response.data.code && response.data.code !== 200) {
        throw new Error(response.data.message || `Upload credentials failed with code ${response.data.code}`);
      }

      const credentialsData = response.data.data || response.data;
      
      if (!credentialsData.credentials || !credentialsData.s3Config) {
        console.error('Invalid response structure:', credentialsData);
        throw new Error('Invalid credentials response structure - missing credentials or s3Config');
      }

      return credentialsData;
    } catch (error) {
      console.error('❌ Failed to get upload credentials:', error.message);
      if (error.response) {
        console.error('Response status:', error.response.status);
        console.error('Response data:', error.response.data);
      } else if (error.request) {
        console.error('No response received:', error.request);
      }
      throw error;
    }
  }

  async uploadPartWithRetry(client, bucket, key, partNumber, body, uploadId, maxAttempts = RETRY_LIMIT) {
    let attempt = 0;
    while (attempt < maxAttempts) {
      try {
        const response = await client.send(
          new UploadPartCommand({
            Bucket: bucket,
            Key: key,
            PartNumber: partNumber,
            UploadId: uploadId,
            Body: body,
          })
        );
        return {
          PartNumber: partNumber,
          ETag: response.ETag,
        };
      } catch (error) {
        attempt++;
        if (attempt >= maxAttempts) {
          throw error;
        }
        const delay = BACKOFF_BASE * Math.pow(2, attempt - 1);
        console.log(`Retrying part ${partNumber} in ${delay}ms (attempt ${attempt}/${maxAttempts})`);
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }

  async uploadFile(file, folderPath, onProgress = undefined) {
    try {
      console.log('🔑 Requesting upload credentials...');
      const { credentials, s3Config } = await this.getUploadCredentials(
        folderPath,
        file.size
      );

      console.log('✅ Credentials received');
      console.log('📦 Uploading to bucket:', s3Config.bucket);
      console.log('📁 Folder path:', s3Config.folderPath);
      console.log('📄 File size:', file.size, 'bytes');

      const s3Client = new S3Client({
        region: s3Config.region,
        credentials: {
          accessKeyId: credentials.accessKeyId,
          secretAccessKey: credentials.secretAccessKey,
          sessionToken: credentials.sessionToken,
        },
      });

      const key = `${s3Config.folderPath}/${file.name}`;

      if (file.size < PART_SIZE) {
        console.log('🚀 Starting simple upload (file < 5MB)...');
        const response = await s3Client.send(
          new PutObjectCommand({
            Bucket: s3Config.bucket,
            Key: key,
            Body: file,
            ContentType: file.type || 'application/octet-stream',
            Metadata: {
              originalName: file.name,
              uploadedAt: new Date().toISOString(),
            },
          })
        );

        if (onProgress) {
          onProgress({
            loaded: file.size,
            total: file.size,
            percentage: 100,
          });
        }

        console.log('✅ Upload complete!');
        return {
          success: true,
          key,
          location: `https://${s3Config.bucket}.s3.${s3Config.region}.amazonaws.com/${key}`,
          bucket: s3Config.bucket,
          etag: response.ETag || '',
          s3Config,
        };
      }

      console.log('🚀 Starting multipart upload...');
      const createResponse = await s3Client.send(
        new CreateMultipartUploadCommand({
          Bucket: s3Config.bucket,
          Key: key,
          ContentType: file.type || 'application/octet-stream',
          Metadata: {
            originalName: file.name,
            uploadedAt: new Date().toISOString(),
          },
        })
      );

      const uploadId = createResponse.UploadId;
      const parts = [];
      let uploadedBytes = 0;

      const numParts = Math.ceil(file.size / PART_SIZE);
      console.log(`📦 Uploading in ${numParts} parts...`);

      for (let partNumber = 1; partNumber <= numParts; partNumber++) {
        const start = (partNumber - 1) * PART_SIZE;
        const end = Math.min(start + PART_SIZE, file.size);
        const blob = file.slice(start, end);

        try {
          console.log(`📤 Uploading part ${partNumber}/${numParts}...`);
          const part = await this.uploadPartWithRetry(
            s3Client,
            s3Config.bucket,
            key,
            partNumber,
            blob,
            uploadId
          );
          parts.push(part);
          uploadedBytes += blob.size;

          if (onProgress) {
            const percentage = Math.round((uploadedBytes / file.size) * 100);
            console.log(`📤 Upload progress: ${percentage}%`);
            onProgress({
              loaded: uploadedBytes,
              total: file.size,
              percentage,
            });
          }
        } catch (error) {
          console.error(`❌ Failed to upload part ${partNumber}:`, error);
          try {
            await s3Client.send(
              new AbortMultipartUploadCommand({
                Bucket: s3Config.bucket,
                Key: key,
                UploadId: uploadId,
              })
            );
            console.log('✅ Aborted multipart upload');
          } catch (abortError) {
            console.error('Failed to abort multipart upload:', abortError);
          }
          throw error;
        }
      }

      const completeResponse = await s3Client.send(
        new CompleteMultipartUploadCommand({
          Bucket: s3Config.bucket,
          Key: key,
          UploadId: uploadId,
          MultipartUpload: {
            Parts: parts.sort((a, b) => a.PartNumber - b.PartNumber),
          },
        })
      );

      console.log('✅ Upload complete!');
      console.log('📍 Location:', completeResponse.Location);

      return {
        success: true,
        key,
        location: completeResponse.Location || `https://${s3Config.bucket}.s3.${s3Config.region}.amazonaws.com/${key}`,
        bucket: s3Config.bucket,
        etag: completeResponse.ETag || '',
        s3Config,
      };
    } catch (error) {
      console.error('❌ Upload failed:', error.message);
      throw error;
    }
  }

  async uploadMultipleFiles(
    files,
    folderPath,
    onFileProgress = undefined,
    onOverallProgress = undefined
  ) {
    const results = [];
    let completed = 0;

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      console.log(`📤 Uploading file ${i + 1}/${files.length}: ${file.name}`);

      try {
        const result = await this.uploadFile(file, folderPath, (progress) => {
          if (onFileProgress) {
            onFileProgress(i, progress);
          }
        });
        results.push(result);
        completed++;

        if (onOverallProgress) {
          onOverallProgress(completed, files.length);
        }
      } catch (error) {
        console.error(`❌ Failed to upload ${file.name}:`, error);
        throw error;
      }
    }

    return results;
  }

  abort() {
    if (this.currentAbortController) {
      this.currentAbortController.abort();
    }
  }
}

export default S3UploadService;
