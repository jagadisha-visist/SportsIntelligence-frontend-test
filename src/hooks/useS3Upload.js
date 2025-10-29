import { useCallback, useEffect, useRef, useState } from "react";
import S3UploadService from "../services/s3Upload.service";

const initialUploadState = {
  status: "idle",
  progress: 0,
  loaded: 0,
  total: 0,
  speedMBps: 0,
  etaSeconds: null,
  error: null,
};

export function useS3Upload({ apiBaseUrl, folderPath, onUploadComplete }) {
  const uploadServiceRef = useRef(null);
  const speedSamplesRef = useRef([]);
  const uploadStartTimeRef = useRef(null);

  const [uploadState, setUploadState] = useState(initialUploadState);
  const [isUploading, setIsUploading] = useState(false);
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    if (!uploadServiceRef.current) {
      uploadServiceRef.current = new S3UploadService(apiBaseUrl);
    }
  }, [apiBaseUrl]);

  const resetUpload = useCallback(() => {
    setUploadState(initialUploadState);
    setIsUploading(false);
    setIsPaused(false);
  }, []);

  const handleStartUpload = useCallback(async (selectedFile) => {
    if (!selectedFile) {
      console.error("No file selected for upload.");
      return;
    }

    setIsUploading(true);
    setIsPaused(false);
    uploadStartTimeRef.current = Date.now();
    speedSamplesRef.current = [];

    setUploadState({
      status: "uploading",
      progress: 0,
      loaded: 0,
      total: selectedFile.size,
      speedMBps: 0,
      etaSeconds: null,
      error: null,
    });

    try {
      const uploadService = uploadServiceRef.current;
      const result = await uploadService.uploadFile(
        selectedFile,
        folderPath,
        (progress) => {
          setUploadState((prev) => {
            const elapsed = (Date.now() - (uploadStartTimeRef.current || Date.now())) / 1000;
            const speedMBps = elapsed > 0 ? (progress.loaded / (1024 * 1024)) / elapsed : 0;

            speedSamplesRef.current = [
              ...speedSamplesRef.current.slice(-6),
              speedMBps,
            ];
            const avgSpeed =
              speedSamplesRef.current.reduce((a, b) => a + b, 0) /
              speedSamplesRef.current.length;

            const remainingBytes = progress.total - progress.loaded;
            const etaSeconds =
              avgSpeed > 0
                ? Math.ceil(remainingBytes / (1024 * 1024) / avgSpeed)
                : null;

            return {
              status: "uploading",
              progress: progress.percentage,
              loaded: progress.loaded,
              total: progress.total,
              speedMBps: avgSpeed,
              etaSeconds,
              error: null,
            };
          });
        }
      );

      setUploadState({
        status: "completed",
        progress: 100,
        loaded: selectedFile.size,
        total: selectedFile.size,
        speedMBps: 0,
        etaSeconds: 0,
        error: null,
      });

      setIsUploading(false);
      if (onUploadComplete) {
        onUploadComplete(result);
      }
    } catch (error) {
      console.error("Upload failed:", error);
      setUploadState((prev) => ({ ...prev, status: "failed", error: error.message }));
      setIsUploading(false);
    }
  }, [folderPath, apiBaseUrl, onUploadComplete]);

  return {
    uploadState,
    isUploading,
    isPaused,
    resetUpload,
    startUpload: handleStartUpload,
    // You can add pause, resume, cancel logic here as well
  };
}