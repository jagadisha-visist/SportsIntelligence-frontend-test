import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import styles from "./Upload.module.scss";
import { Avatar, Dialog, DialogContent } from "@mui/material";
import { useDispatch } from "react-redux";
import { setIsLoginDialog } from "../../redux/reducers/loginSlice";
import { setAlertMessage, setAlertType } from "../../redux/reducers/alertSlice";
import { useNavigate } from "react-router-dom";
import VideoTagsSelectContainer from "../Tags/VideoTagsSelectContainer/VideoTagsSelectContainer";
import ReactGA from "react-ga4";
import S3UploadService from "../../services/s3Upload.service";

const MAX_FILE_SIZE = 1 * 1024 * 1024 * 1024;

const guidelines = [
  {
    id: "1",
    guideline:
      "Position camera 2.5m behind baseline (or as far back as possible). \nUse tripod at 1.5-2m height for stability. Select phone with wide angle zoom of 0.6x or less. Record in landscape mode",
  },
  {
    id: "2",
    guideline: "Use bright, even lighting. Keep court clear of obstructions.",
  },
  {
    id: "3",
    guideline:
      "Format: MP4 (Android) or MOV (iOS). Resolution: 1080p at 30fps. Maximum size: 1GB.\n Ensure auto-rotate is set to ON while recording",
  },
  {
    id: "4",
    guideline:
      "For the best results use chrome browser for Android and safari browser for iphone. Submit directly through Visist.ai app",
  },
];

const WAIT_MESSAGES = [
  "Please wait… calibrating your upload magic",
  "Hold tight — your video is being fine-tuned for brilliance",
  "Almost there — preparing your file for the studio",
  "Optimizing frames and audio — hang on a sec",
];

const initialUploadState = {
  status: "idle",
  progress: 0,
  loaded: 0,
  total: 0,
  speedMBps: 0,
  etaSeconds: null,
  error: null,
};

export default function Upload({
  folderPath = "test-uploads",
  apiBaseUrl = process.env.REACT_APP_API_BASE_URL || "http://34.93.109.11:9004",
  onUploadComplete = null,
}) {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const jwtToken = typeof window !== "undefined" ? localStorage.getItem("BQS_TOKEN") : null;
  const uploadServiceRef = useRef(null);
  const currentUploadRef = useRef(null);
  const speedSamplesRef = useRef([]);
  const uploadStartTimeRef = useRef(null);
  
  const [selectedFile, setSelectedFile] = useState(null);
  const [waitMessage, setWaitMessage] = useState("Please wait… calibrating your upload magic");
  const [selectedTagListInParent, setSelectedTagListInParent] = useState([]);
  const [uploadState, setUploadState] = useState(initialUploadState);
  const [isUploading, setIsUploading] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [showCompletionDialog, setShowCompletionDialog] = useState(false);
  const [uploadedVideoData, setUploadedVideoData] = useState(null);

  useEffect(() => {
    if (!uploadServiceRef.current) {
      uploadServiceRef.current = new S3UploadService(apiBaseUrl);
    }
  }, [apiBaseUrl]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    try {
      ReactGA.event({ category: "Upload", action: "view" });
    } catch {}
  }, []);

  useEffect(() => {
    if (isUploading) {
      let idx = 0;
      const interval = setInterval(() => {
        setWaitMessage(WAIT_MESSAGES[idx % WAIT_MESSAGES.length]);
        idx += 1;
      }, 3500);
      return () => clearInterval(interval);
    }
  }, [isUploading]);

  useEffect(() => {
    if (!jwtToken) {
      dispatch(setIsLoginDialog(true));
    }
  }, [jwtToken, dispatch]);

  const createQueryParamsForTags = useCallback(() => {
    if (!selectedTagListInParent.length) {
      return "";
    }
    const TAGS_QUERY_KEY = "&tags=";
    return `${TAGS_QUERY_KEY}${selectedTagListInParent.map((tag) => tag._id).join(",")}`;
  }, [selectedTagListInParent]);

  const handleFileInput = useCallback(
    (event) => {
      const file = event?.target?.files?.[0];
      if (!file) return;
      
      if (file.size > MAX_FILE_SIZE) {
        dispatch(setAlertType("error"));
        dispatch(setAlertMessage("File size exceeds 1GB limit. Please select a smaller file."));
        return;
      }
      
      setSelectedFile(file);
      setUploadState(initialUploadState);
      try {
        ReactGA.event({
          category: "Upload",
          action: "select_file",
          label: file?.name,
          value: Math.round((file?.size || 0) / 1024),
        });
      } catch {}
    },
    [dispatch]
  );

  const handleDrop = useCallback(
    (event) => {
      event.preventDefault();
      const file = event.dataTransfer.files?.[0];
      if (file) {
        if (file.size > MAX_FILE_SIZE) {
          dispatch(setAlertType("error"));
          dispatch(setAlertMessage("File size exceeds 1GB limit. Please select a smaller file."));
          event.currentTarget.classList.remove(styles.dragOver);
          return;
        }
        
        setSelectedFile(file);
        setUploadState(initialUploadState);
        try {
          ReactGA.event({
            category: "Upload",
            action: "drop_file",
            label: file?.name,
            value: Math.round((file.size || 0) / 1024),
          });
        } catch {}
      }
      event.currentTarget.classList.remove(styles.dragOver);
    },
    [dispatch]
  );

  const handleDragOver = useCallback((event) => {
    event.preventDefault();
    event.currentTarget.classList.add(styles.dragOver);
  }, []);

  const handleDragLeave = useCallback((event) => {
    event.preventDefault();
    event.currentTarget.classList.remove(styles.dragOver);
  }, []);

  const formattedSize = useMemo(() => {
    if (!selectedFile) return null;
    const units = ["B", "KB", "MB", "GB", "TB"];
    let size = selectedFile.size;
    let unitIndex = 0;
    while (size >= 1024 && unitIndex < units.length - 1) {
      size /= 1024;
      unitIndex += 1;
    }
    return `${size.toFixed(2)} ${units[unitIndex]}`;
  }, [selectedFile]);

  const estimatedTime = useMemo(() => {
    if (!uploadState.etaSeconds) return "--";
    const minutes = Math.floor(uploadState.etaSeconds / 60);
    const seconds = uploadState.etaSeconds % 60;
    return `${minutes}:${seconds.toString().padStart(2, "0")}`;
  }, [uploadState.etaSeconds]);

  const speedLabel = useMemo(() => {
    if (!uploadState.speedMBps || uploadState.speedMBps <= 0) return "--";
    return `${uploadState.speedMBps.toFixed(2)} MB/s`;
  }, [uploadState.speedMBps]);

  const statusLabel = useMemo(() => {
    switch (uploadState.status) {
      case "uploading":
        return `Uploading (${uploadState.progress}%)`;
      case "paused":
        return "Paused";
      case "completed":
        return "Completed";
      case "failed":
        return "Failed";
      default:
        return "Idle";
    }
  }, [uploadState.status, uploadState.progress]);

  const handleStartUpload = useCallback(async () => {
    console.log("🔷 Upload button clicked!");
    console.log("JWT Token:", !!jwtToken);
    console.log("Selected File:", selectedFile?.name);
    
    if (!jwtToken) {
      console.log("❌ No JWT token found");
      dispatch(setIsLoginDialog(true));
      dispatch(setAlertType("error"));
      dispatch(setAlertMessage("Please Login to upload video"));
      return;
    }
    if (!selectedFile) {
      console.log("❌ No file selected");
      dispatch(setAlertType("error"));
      dispatch(setAlertMessage("Please select a file to upload"));
      return;
    }

    try {
      ReactGA.event({
        category: "Upload",
        action: "upload_start",
        label: selectedFile?.name,
        value: Math.round((selectedFile?.size || 0) / 1024),
      });
    } catch {}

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
            const loadedDiff = progress.loaded - prev.loaded;
            const elapsed = (Date.now() - uploadStartTimeRef.current) / 1000;
            const speedMBps = elapsed > 0 ? (progress.loaded / (1024 * 1024)) / elapsed : 0;
            
            speedSamplesRef.current = [
              ...speedSamplesRef.current.slice(-5),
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

      setUploadedVideoData({
        key: result.key,
        location: result.location,
        bucket: result.bucket,
        etag: result.etag,
        s3Config: result.s3Config,
        fileName: selectedFile.name,
        fileSize: selectedFile.size,
        tags: selectedTagListInParent,
      });

      setShowCompletionDialog(true);
      setIsUploading(false);
    } catch (error) {
      console.error("Upload error:", error);
      setUploadState((prev) => ({
        ...prev,
        status: "failed",
        error: error.message || "Upload failed",
      }));
      dispatch(setAlertType("error"));
      dispatch(setAlertMessage(error.message || "Upload failed"));
      setIsUploading(false);
    }
  }, [selectedFile, jwtToken, dispatch, folderPath]);

  const handlePause = useCallback(() => {
    const uploadService = uploadServiceRef.current;
    if (uploadService) {
      uploadService.pause();
      setIsPaused(true);
      setUploadState((prev) => ({
        ...prev,
        status: "paused",
      }));
      try {
        ReactGA.event({ category: "Upload", action: "pause" });
      } catch {}
    }
  }, []);

  const handleResume = useCallback(() => {
    if (!isPaused) return;
    const uploadService = uploadServiceRef.current;
    if (uploadService) {
      uploadService.resume();
      setIsPaused(false);
      setUploadState((prev) => ({
        ...prev,
        status: "uploading",
      }));
      try {
        ReactGA.event({ category: "Upload", action: "resume" });
      } catch {}
    }
  }, [isPaused]);

  const handleCancel = useCallback(() => {
    const uploadService = uploadServiceRef.current;
    if (uploadService) {
      uploadService.cancel();
    }
    setSelectedFile(null);
    setUploadState(initialUploadState);
    setIsUploading(false);
    setIsPaused(false);
    try {
      ReactGA.event({ category: "Upload", action: "cancel" });
    } catch {}
  }, []);

  const handleCloseDialog = useCallback(() => {
    setShowCompletionDialog(false);
    navigate("/game-posts/game-videos", { state: { newVideoData: uploadedVideoData } });
    try {
      ReactGA.event({ category: "Upload", action: "completion_confirmed" });
    } catch {}
  }, [navigate, uploadedVideoData]);

  useEffect(() => {
    if (showCompletionDialog) {
      const timer = setTimeout(() => {
        if (onUploadComplete) {
          onUploadComplete();
        } else {
          handleCloseDialog();
        }
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [showCompletionDialog, onUploadComplete, handleCloseDialog]);

  const showProgress = uploadState.status !== "idle" && !!selectedFile;

  return (
    <>
      <Dialog
        open={showCompletionDialog}
        onClose={handleCloseDialog}
        maxWidth="sm"
        fullWidth
        PaperProps={{
          sx: {
            borderRadius: '12px',
            background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
            boxShadow: '0 20px 60px rgba(16, 185, 129, 0.4)',
          },
        }}
      >
        <DialogContent sx={{ padding: '60px 40px', textAlign: 'center' }}>
          <div style={{ animation: 'fadeInScale 0.6s ease-out' }}>
            <div
              style={{
                fontSize: '72px',
                marginBottom: '24px',
                animation: 'bounce 1s ease-in-out infinite',
              }}
            >
              ✅
            </div>
            <h2 style={{ color: '#fff', fontSize: '28px', fontWeight: 700, marginBottom: '16px' }}>
              Upload Successful!
            </h2>
            <p style={{ color: 'rgba(255, 255, 255, 0.9)', fontSize: '16px', marginBottom: '8px' }}>
              {uploadedVideoData?.fileName}
            </p>
            <p style={{ color: 'rgba(255, 255, 255, 0.7)', fontSize: '14px', marginBottom: '32px' }}>
              {((uploadedVideoData?.fileSize || 0) / (1024 * 1024)).toFixed(2)} MB • Redirecting...
            </p>
          </div>
          <style>{`
            @keyframes fadeInScale {
              from {
                opacity: 0;
                transform: scale(0.8);
              }
              to {
                opacity: 1;
                transform: scale(1);
              }
            }
            @keyframes bounce {
              0%, 100% {
                transform: translateY(0);
              }
              50% {
                transform: translateY(-20px);
              }
            }
          `}</style>
        </DialogContent>
      </Dialog>
      <div className={styles.uploadWrapper}>
      <div className={styles.headerRow}>
        <div>
          <h1>Upload your video</h1>
          <p className={styles.subheading}>Drag, drop, pause, resume — your upload, fully in control.</p>
        </div>
        <button type="button" className={styles.libraryButton} onClick={() => navigate("/game-posts/game-videos")}>Go to Library</button>
      </div>
      <div className={styles.body}>
        <div
          className={styles.dropzone}
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          role="presentation"
        >
          <div className={styles.dropzoneContent}>
            <div className={styles.browsePrompt}>
              <h2>Drag & Drop</h2>
              <p className={styles.supported}>Files supported: MP4, MOV, MKV</p>
              <p className={styles.supported}>Size limit: 1GB</p>
              <p className={styles.browseCopy}>
                or
                <label>
                  browse files
                  <input
                    type="file"
                    onChange={handleFileInput}
                    accept=".mov,.mkv,.mp4,video/*"
                    aria-label="Choose file to upload"
                  />
                </label>
                on your computer
              </p>
            </div>
            {selectedFile && (
              <div className={styles.fileMeta}>
                <span className={styles.fileName}>{selectedFile.name}</span>
                {formattedSize && <span className={styles.fileSize}>{formattedSize}</span>}
              </div>
            )}

          </div>
          {showProgress && (
            <div className={styles.progressPanel}>
              <div className={styles.progressHeader}>
                <div>
                  <p className={styles.statusLabel}>{statusLabel}</p>
                  <p className={styles.waitMessage}>{waitMessage}</p>
                </div>
                <div className={styles.progressMetrics}>
                  <span>{speedLabel}</span>
                  <span>{estimatedTime}</span>
                </div>
              </div>
              <div className={styles.progressBar}>
                <div className={styles.progressFill} style={{ width: `${uploadState.progress}%` }} />
                <svg className={styles.progressWave} viewBox="0 0 1440 320" preserveAspectRatio="none">
                  <path d="M0,224L48,213.3C96,203,192,181,288,165.3C384,149,480,139,576,117.3C672,96,768,64,864,96C960,128,1056,224,1152,229.3C1248,235,1344,149,1392,106.7L1440,64V320H1392C1344,320,1248,320,1152,320C1056,320,960,320,864,320C768,320,672,320,576,320C480,320,384,320,288,320C192,320,96,320,48,320H0Z" />
                </svg>
              </div>
              <div className={styles.progressStats}>
                <span>{uploadState.progress}%</span>
                <span>{uploadState.loaded ? `${(uploadState.loaded / (1024 * 1024)).toFixed(2)} MB` : "0 MB"}</span>
              </div>
              <div className={styles.actionsRow}>
                <button type="button" onClick={isPaused ? handleResume : handlePause}>
                  {isPaused ? "Resume" : "Pause"}
                </button>
                <button type="button" onClick={handleCancel}>Cancel</button>
              </div>
            </div>
          )}
          <VideoTagsSelectContainer setSelectedTagListInParent={setSelectedTagListInParent} />
          <div className={styles.primaryActions}>
            <button type="button" onClick={handleStartUpload} disabled={isUploading}>
              {isUploading ? "Uploading" : "Upload"}
            </button>
          </div>
        </div>
        <div className={styles.guidelinesPanel}>
          <div className={styles.videoPreview}>
            <video width="100%" controls>
              <source src="assets/GuidelinesVideo.mp4" type="video/mp4" />
            </video>
          </div>
          <div className={styles.guidelinesBox}>
            <h2>Guidelines to Record and Upload</h2>
            <div className={styles.guidelinesList}>
              {guidelines.map((item) => (
                <div key={item.id} className={styles.guidelineItem}>
                  <Avatar
                    sx={{
                      width: {
                        xs: "32px",
                        md: "40px",
                        lg: "48px",
                      },
                      height: {
                        xs: "32px",
                        md: "40px",
                        lg: "48px",
                      },
                      backgroundColor: "#247E45",
                      fontWeight: 600,
                    }}
                  >
                    {item.id}
                  </Avatar>
                  <p>{item.guideline}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      </div>
    </>
  );
}
