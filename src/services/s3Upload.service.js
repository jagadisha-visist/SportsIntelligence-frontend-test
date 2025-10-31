import {
  S3Client,
  PutObjectCommand,
  CreateMultipartUploadCommand,
  UploadPartCommand,
  CompleteMultipartUploadCommand,
  AbortMultipartUploadCommand,
} from '@aws-sdk/client-s3';

const STATIC_UPLOAD_CONFIG = {
  credentials: {
    accessKeyId: 'ASIAYUQGTCX3UCLYU54Q',
    secretAccessKey: 'MUb9QiS3Rfb7bCCct9VfdOHJAgwp7OUVgCWRa1BQ',
    sessionToken: 'IQoJb3JpZ2luX2VjEEkaCmFwLXNvdXRoLTEiRzBFAiA4Fe7IU9Mr7bbiq2veENxJgaZpmjUai1fIhQ5TrYVSQQIhAPGsc4iTytPKGXDhlYBv+fxTqw40ZrcS++yUkhiUV7PLKocECBMQABoMNTkzNzkzMDYyMzkxIgzKoZMp10hcG6PFvZcq5AMCh42e4OwFw6HVX0+X0l7KNOAB1MLUwJ0zL6zO4pHHlGnwasih53znbrBSGglExBwQ2RrBeWIMF7q2XANnXFU+Ir/+fMFG1ZhDSJ2wv4Zo0Vjm8EuqV6UPgIIjn9evTTOpdFhiwdnsebKGCyCOdprNaT0ewp0/lOTnYcRRksLvyk1bcDvo0pT1wnwICtPu+9nmwGpetSeXMq7H5p7r1a3Lxfde1BE5DU9/6dOEyHz7nsd+yMAFVGyjbSzeu4cQCWWIO955PKx74z1cfebYO8yjKvQ9+s0cCDiAgacmRNJG0nSn+mAcmCd1Lwv5tPV0Gacpp7BSnGmy1//0JqwoQLlheCybA/XPJiay3n6x2VQdzNSLKMH1l11VMvFsRxwnYd7v+3zkOhNPjBeMLwBKCEWgzredrNDsC0eh13fAY1Yq5VOVhlH5HSt497/uQwksqDUIDhW5HUgtTmbXL4b/fjuA4t74Q/A4HaGnSJ6qL5hewvR3tgwd91Hja9c8u70ByCp/Ocrs/JSlEnQ6dWRqrYlQpgeiQ14wQidM8zkb5y2dh6scePocuHU48tFHnRP7Q7ZcHQ8KtT1OoYHy4NCzdZ7woT1tl5XMfHAihrTx6Tggo4TycJwkRhTbr2Mp5lEHGixmsp9mMImBksgGOpkBIWpkOaSCJyPusfuholDnnbnqwLBiBrdZfzCOZpi5ugEgF9CiWP7V5dVxZmIeH77Nmfu9Fcsj2mgSeyQJYT85SikQjVCLs+gmxcSBFDxRh/uqiZwNv+JpfKoxi+YK9OpkeLIYWAEwmQ8AmCTC+Jt9NmFeRwWylpx+TNX4MfhJIJVTMTAZ/vlxnAyIVy7Qlpw7Y8na9WNZx2dE',
    expiration: '2025-10-31T10:25:29.000Z'
},
s3Config: {
    region: 'ap-south-1',
    bucket: 'visist-poc',
    folderPath:'test-uploads',
    maxFileSize: 748162970
},
};

const PART_SIZE = 75 * 1024 * 1024;
const RETRY_LIMIT = 3;
const BACKOFF_BASE = 600;

export class S3UploadService {
  constructor(apiBaseUrl) {
    this.apiBaseUrl = apiBaseUrl;
    this.isCancelled = false;
    this.isPaused = false;
    this.pauseResolver = null;
  }

  getAuthToken() {
    if (typeof window === 'undefined') return '';
    return localStorage.getItem('BQS_TOKEN') || '';
  }

  async getUploadCredentials(
    _folderPath,
    _maxFileSize = undefined,
    _durationSeconds = undefined
  ) {
    return STATIC_UPLOAD_CONFIG;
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
        console.log(`✅ Part ${partNumber} uploaded successfully`);
        return {
          PartNumber: partNumber,
          ETag: response.ETag,
        };
      } catch (error) {
        attempt++;
        console.error(`❌ Part ${partNumber} upload error (attempt ${attempt}/${RETRY_LIMIT}):`, error.message);
        if (attempt >= maxAttempts) {
          console.error(`🚫 Max retries reached for part ${partNumber}`);
          throw error;
        }
        const delay = BACKOFF_BASE * Math.pow(2, attempt - 1);
        console.log(`⏳ Retrying part ${partNumber} in ${delay}ms (attempt ${attempt}/${maxAttempts})`);
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }

  async uploadFile(file, folderPath, onProgress = undefined) {
    try {
      this.isCancelled = false;
      this.isPaused = false;
      this.pauseResolver = null;
      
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
        console.log('🚀 Starting simple upload (file < 75MB)...');
        try {
          const arrayBuffer = await file.arrayBuffer();
          const response = await s3Client.send(
            new PutObjectCommand({
              Bucket: s3Config.bucket,
              Key: key,
              Body: arrayBuffer,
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
        } catch (error) {
          console.error('❌ Simple upload failed:', error.message);
          throw error;
        }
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
        if (this.isCancelled) {
          console.log('🛑 Upload cancelled');
          try {
            await s3Client.send(
              new AbortMultipartUploadCommand({
                Bucket: s3Config.bucket,
                Key: key,
                UploadId: uploadId,
              })
            );
            console.log('✅ Cleaned up multipart upload');
          } catch (cleanupError) {
            console.error('Failed to clean up multipart upload:', cleanupError);
          }
          throw new Error('Upload cancelled by user');
        }

        await this.waitForResume();

        if (this.isCancelled) {
          console.log('🛑 Upload cancelled during pause');
          try {
            await s3Client.send(
              new AbortMultipartUploadCommand({
                Bucket: s3Config.bucket,
                Key: key,
                UploadId: uploadId,
              })
            );
            console.log('✅ Cleaned up multipart upload');
          } catch (cleanupError) {
            console.error('Failed to clean up multipart upload:', cleanupError);
          }
          throw new Error('Upload cancelled by user');
        }

        const start = (partNumber - 1) * PART_SIZE;
        const end = Math.min(start + PART_SIZE, file.size);
        const blob = file.slice(start, end);

        try {
          console.log(`📤 Uploading part ${partNumber}/${numParts}...`);
          const arrayBuffer = await blob.arrayBuffer();
          const part = await this.uploadPartWithRetry(
            s3Client,
            s3Config.bucket,
            key,
            partNumber,
            arrayBuffer,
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
          console.error(`❌ Failed to upload part ${partNumber}:`, error.message);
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

  pause() {
    console.log('⏸️ Upload paused');
    this.isPaused = true;
  }

  resume() {
    console.log('▶️ Upload resumed');
    this.isPaused = false;
    if (this.pauseResolver) {
      this.pauseResolver();
      this.pauseResolver = null;
    }
  }

  cancel() {
    console.log('❌ Upload cancelled');
    this.isCancelled = true;
    if (this.pauseResolver) {
      this.pauseResolver();
      this.pauseResolver = null;
    }
  }

  async waitForResume() {
    if (!this.isPaused) {
      return;
    }
    console.log('⏳ Waiting for resume...');
    return new Promise((resolve) => {
      this.pauseResolver = resolve;
    });
  }
}

export default S3UploadService;
