import React, { useCallback, useEffect, useRef, useState } from "react";
import videojs from "video.js";
import "video.js/dist/video-js.css";
import "videojs-markers/dist/videojs.markers.css";
import "videojs-markers";
import { Stage, Layer, Rect } from "react-konva";
import { toast, ToastContainer } from "react-toastify";
import { useNavigate, useParams } from "react-router-dom";
import "react-toastify/dist/ReactToastify.css";
import { useDispatch, useSelector } from "react-redux";
import { changeVideoPostStatus, createUpdateFeedback, getCoachFeedback, fetchCachedFeedback } from "../../../redux/network/coachAPI";
import { addStandaloneFeedback } from "../../../redux/reducers/standaloneSlice";
import { updateStandAloneVideoStatusFunction } from "../../../redux/network/standAloneApi";
import styles from "./CreateFeedback.module.scss";
import { error_GetFetchVideoContent, isStarted_GetFetchVideoContent, success_GetFetchVideoContent, } from "../../../redux/reducers/videoSlice";

import { getFetchGamePostFileThumbnail, getVideos } from "../../../redux/network/videoApi";
import { POST_LIST_POST } from "../../../config/endpoints";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faPenToSquare,
  faTrash,
  faCheck,
  faXmark,
  faBolt,
  faChevronLeft,
  faChevronRight
} from "@fortawesome/free-solid-svg-icons";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import Button from "@mui/material/Button";
import { v4 as uuidv4 } from "uuid";
import { FaMicrophone, FaTrash as FaTrashIcon } from "react-icons/fa";
import { FFmpeg } from "@ffmpeg/ffmpeg";
import FeedbackList from "../componnets/FeedbackList";
import AnnotationStage from "../componnets/Annotations";
import VideoPlayer from "../componnets/VideojsPlayer";
import jsPDF from "jspdf";
import { useLocation } from 'react-router-dom';
import GameVideoDetails from '../../GamePost/GameVideoDetails/GameVideoDetails';
import CoachClosingFeedback from '../componnets/CoachClosingFeedback';
import axios from 'axios';
import {
  GENERATE_AI_FEEDBACKS,
  GET_AI_FEEDBACK_STATE
} from '../../../config/endpoints';
import TagHelper from '../../../helpers/PostHelpers/TagHelper';
import { FlashOnRounded } from "@mui/icons-material";
import { GET_INDIVIDUAL_REPORT } from '../../../config/endpoints';

import { NEW_FEEDBACKS_NOTIFICATION, VIDEO_SEARCH_API_LIMIT } from "../../../constant";
import FetchLatestAiFeedbackPopUp from "./FechLatestAiFeedbackPopUp/FetchLatestAiFeedbackPopUp";
import { appendVideosToList, updateVideoList } from "../../../redux/reducers/videoSlice";
import { usePagination } from "../../../hooks/usePagination";

const CreateFeedback = () => {
  const { postId: videoId } = useParams();
  const env = process.env.REACT_APP_ENV;
  const videoRef = useRef(null);
  const playerRef = useRef(null);
  const [isPaused, setIsPaused] = useState(false);
  const [comment, setComment] = useState("");
  const [newAnnotation, setNewAnnotation] = useState(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [drawing, setDrawing] = useState(false);
  const navigate = useNavigate();
  const videoContent = useSelector((state) => {
    console.log('🔄 Redux videoContent:', state.video.videoContent);
    return state.video.videoContent;
  });
  const dispatch = useDispatch();
  const [videoDimensions, setVideoDimensions] = useState({
    width: 0,
    height: 0,
  });
  
  // Keep videoDimensions in sync with the actual rendered video size
  useEffect(() => {
    if (!videoRef.current) return;

    const updateDimensions = () => {
      setVideoDimensions({
        width: videoRef.current.clientWidth,
        height: videoRef.current.clientHeight,
      });
    };

    // Initial set
    updateDimensions();

    // Responsive observer
    const resizeObserver = new ResizeObserver(updateDimensions);
    resizeObserver.observe(videoRef.current);

    return () => {
      resizeObserver.disconnect();
    };
  }, [videoRef]);

  const standAloneFeedbacks = useSelector((state) => state.standAlone.feedbacks.feedbackData);
  const [annotations, setAnnotations] = useState([]);
  // Video navigation states - using Redux pagination system only
  const [videoList, setVideoList] = useState([]);
  const [totalVideos, setTotalVideos] = useState(0);
  const [isNavigating, setIsNavigating] = useState(false);
  const AI_FEEDBACK_CREATED = "created";
  const AI_FEEDBACK_REVIEW_REQUESTED = "review_requested";
  const AI_FEEDBACK_REVIEWED = "reviewed";
  // Use Redux pagination instead of localStorage
  const {
    currentPage,
    totalPages,
    totalRecords,
    searchTerm,
    sortOption,
    goToPage,
    goToNextPage,
    goToPreviousPage
  } = usePagination('pending');

  // Calculate current video position based on Redux pagination
  const [currentVideoIndex, setCurrentVideoIndex] = useState(0);

  // Add global position tracking
  const [currentGlobalPosition, setCurrentGlobalPosition] = useState(1); // Track current position in state

  // Remove all localStorage dependencies
  const [positionUpdateTrigger, setPositionUpdateTrigger] = useState(0);

  const [onceTimeAnnotaions, setOnceTimeAnnotaions] = useState([]);
  const [audioComment, setAudioComment] = useState(null);
  const [isRecording, setIsRecording] = useState(false);
  const [mediaRecorder, setMediaRecorder] = useState(null);
  const [audioChunks, setAudioChunks] = useState([]);
  const maxRecordingDuration =
    parseInt(process.env.REACT_APP_MAX_RECORDING_DURATION) || 4; // Default to 4 seconds if not set
  const ffmpeg = new FFmpeg();
  const maxAudioFeedbacks = parseInt(process.env.REACT_APP_MAX_AUDIO_FEEDBACKS) || 2; // Default to 2 if not set
  const [mediaStream, setMediaStream] = useState(null); // Add this new state

  const [expandedCommentId, setExpandedCommentId] = useState(null); // Track the expanded comment ID
  const controlBarHeight = 25;
  const userId = localStorage.getItem("BQS__ID");
  const jwtToken = localStorage.getItem("BQS_TOKEN");
  const firstname = localStorage.getItem("firstname");
  const lastname = localStorage.getItem("lastname");
  const reviewPostId = localStorage.getItem('reviewPostId');
  const reviewPost = JSON.parse(localStorage.getItem(`${reviewPostId}_reviewPost`));
  const videoUrl = localStorage.getItem("videoLinkInObjectStore");
  const [videoLoaded, setVideoLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showVideoLoader, setShowVideoLoader] = useState(true);
  // Use Redux data instead of localStorage
  const [data, setData] = useState(null);

  const [frameRate, setFrameRate] = useState(30);
  const [videoThumbnails, setVideoThumbnails] = useState({});
  const [thumbnailLoading, setThumbnailLoading] = useState({});
  const thumbnailUrl = videoThumbnails[videoId] || "https://www.fisu.net/app/uploads/2023/09/badminton.jpg";

  const [videoKey, setVideoKey] = useState(Date.now()); // Force re-render video element
  const [isLoading, setIsLoading] = useState(false); // State for the loader
  const [isDownloading, setIsDownloading] = useState(false);
  const konvaRef = useRef(null);
  const location = useLocation();
  const videoTagList = location.state?.videoTags || [];
  const path = location.pathname;
  const url = localStorage.getItem("videoLinkInObjectStore") || location.state?.videoUrl || null; // Get from localStorage first, then fallback to navigation state
  const { postId } = useParams();
  const [displayDialogBoxForNewAIFeedbacks, setDisplayDialogBoxForNewAIFeedbacks] = useState(false);
  const intervalRef = useRef(null);
  const [contentRect, setContentRect] = useState({ width: 0, height: 0 });


  // Add ref to track if polling is already active
  const isPollingActiveRef = useRef(false);

  // Add ref to track if AI feedback has been fetched
  const aiFeedbackFetchedRef = useRef(false);


  // Get video data from Redux
  const { data: videoData, isStarted: isVideoDataLoading, totalNumberOfRecords } = useSelector(state => state.video.video);

  // Use totalNumberOfRecords directly from Redux state - same as Pending.js
  const actualTotalCount = totalRecords || totalNumberOfRecords || 0

  // Calculate total pages based on total count divided by limit
  let totalNumberOfPages = Math.ceil(actualTotalCount / VIDEO_SEARCH_API_LIMIT);

  // Ensure totalNumberOfPages is at least 1
  if (totalNumberOfPages < 1) {
    totalNumberOfPages = 1;
  }
 
  const dataFormatter = (dateString) => {
    const inputDate = new Date(dateString);

    const monthNames = [
      "January",
      "February",
      "March",
      "April",
      "May",
      "June",
      "July",
      "August",
      "September",
      "October",
      "November",
      "December",
    ];

    const day = inputDate.getDate();
    const monthIndex = inputDate.getMonth();
    const year = inputDate.getFullYear();
    const hours = inputDate.getHours();
    const minutes = inputDate.getMinutes();

    return `${day} ${monthNames[monthIndex]} ${year} ${hours
      .toString()
      .padStart(2, "0")}:${minutes.toString().padStart(2, "0")}`;
  };

  const [editingCommentId, setEditingCommentId] = useState(null);
  const [editedCommentText, setEditedCommentText] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [annotationToDelete, setAnnotationToDelete] = useState(null);
  const [isSaving, setIsSaving] = useState(false); // Add this new state
  const [playingAudioId, setPlayingAudioId] = useState(null);
  const [pollAiFeedbackState, setPollAiFeedbackState] = useState(false);
  const GENERATE_AI_FEEDBACK_BUTTON_STATE = ["Get AI Feedback", "Getting AI Feedback", "Got AI Feedback"];
  const [aiFeedbackStateFromParent, setAiFeedbackStateFromParent] = useState(

    localStorage.getItem(`latestAiFeedbackState_${postId}`) || location.state?.aiFeedbackState);


  const [aiFeedbackState, setAiFeedbackState] = useState(aiFeedbackStateFromParent);
  const [isGeneratingFeedback, setIsGeneratingFeedback] =
    useState(aiFeedbackStateFromParent === 'review_requested' ? true : false);

  // Get AI feedback state from localStorage for this specific video (after aiFeedbackState is declared)
  const localStorageAiFeedbackState = localStorage.getItem(`latestAiFeedbackState_${postId}`) || location.state?.aiFeedbackState;
  const effectiveAiFeedbackState = localStorageAiFeedbackState || aiFeedbackState;

  // Calculate button disabled state based on current video's AI feedback state
  const isGetAiFeedbackButtonDisabled = !localStorage.getItem("exclusiveFeaturesEnabled")?.includes('Generate AI Feedback') || effectiveAiFeedbackState !== AI_FEEDBACK_CREATED;
  const isDownloadReportButtonDisabled = !localStorage.getItem("exclusiveFeaturesEnabled")?.includes('Generate AI Feedback');

  // Minimal fix: On page reload, if AI feedback is already reviewed, hydrate annotations immediately
  useEffect(() => {
    const hydrateIfReviewed = async () => {
      try {
        if (effectiveAiFeedbackState === AI_FEEDBACK_REVIEWED && !aiFeedbackFetchedRef.current) {
          const loaded = await loadExistingAiFeedbackData(0);
          if (loaded !== false) {
            aiFeedbackFetchedRef.current = true;
          }
        }
      } catch (_) {}
    };
    hydrateIfReviewed();
    // Only depends on state and videoId so it runs on reload/navigation
  }, [effectiveAiFeedbackState, videoId]);


  const POLLING_INTERVAL_IN_SECS = 10000;
  const STOP_POLLING_AFTER_SECS = 18000;
  const RELOADED_PAGE_STR = "reload";
  const [timerInterval, setTimerInterval] = useState();
  const extractTitle = (url) => {
    if (!url) return "Unknown Title";
    return url.split("/").pop().split(".")[0]; // Extract filename without extension
  };


  // Get video title from data or URL
  const getVideoTitle = () => {
    if (data?.game?.[0]?.path) {
      return extractTitle(data.game[0].path);
    } else if (url) {
      return extractTitle(url);
    }
    return "Unknown Title";
  };

  const videoTitle = getVideoTitle();
  // Remove localStorage storage - use component state instead

  // SmartJournal navigation helpers
  // Detect SmartJournal Playground key for this video (e.g., 'video1', 'video3', 'video11')
  const detectPlaygroundKey = useCallback(() => {
    try {
      const pools = [videoTitle, data?.title, data?.name, data?.videoName, data?.originalFileName, data?.game?.[0]?.path, url]
        .filter(Boolean)
        .map(v => String(v).toLowerCase());
      for (const s of pools) {
        const m = s.match(/video(\d{1,2})/);
        if (m) return `video${m[1]}`;
      }
    } catch {}
    return null;
  }, [videoTitle, data, url]);

  // Navigate to SmartJournal Playground for this specific video
  const handleViewInSmartJournal = useCallback(() => {
    try {
      const key = detectPlaygroundKey();
      // Persist mapping so Playground can resolve backend postId for the selected sample key
      if (key) {
        try {
          const raw = localStorage.getItem('PLAYGROUND_POST_ID_MAP');
          const map = raw ? JSON.parse(raw) : {};
          map[key] = postId || data?._id || videoId;
          localStorage.setItem('PLAYGROUND_POST_ID_MAP', JSON.stringify(map));
          localStorage.setItem('PLAYGROUND_SELECTED_VIDEO', key);
        } catch {}
      }
      // Navigate regardless; Playground will show the selector if key not detected
      navigate('/playground');
    } catch {}
  }, [detectPlaygroundKey, postId, data, videoId, navigate]);


  // Single video loading state management
  useEffect(() => {
    // Show loader initially when video changes
    if (!videoLoaded) {
      setShowVideoLoader(true);
      setLoading(true);
    }

    // Hide loader when video is fully loaded and ready
    if (videoLoaded && !loading) {
      console.log('✅ Video loaded, hiding loader');
      const timer = setTimeout(() => {
        setShowVideoLoader(false);
      }, 300); // Smooth transition delay

      return () => clearTimeout(timer);
    }
  }, [videoLoaded, loading]);

  // Initialize loader on component mount
  useEffect(() => {
    setShowVideoLoader(true);
    setLoading(true);
  }, []);

  // Safety mechanism: Hide loader if video content is available but loading is stuck
  useEffect(() => {
    if (videoContent?.videoContentUrl && loading) {
      const safetyTimer = setTimeout(() => {
        console.log('🛡️ Safety mechanism: Hiding loader after 3 seconds');
        setLoading(false);
        setShowVideoLoader(false);
      }, 3000); // Hide loader after 3 seconds as safety

      return () => clearTimeout(safetyTimer);
    }
  }, [videoContent, loading]);

  // Clear old thumbnails from Redux state (keep only last 50)
  const clearOldThumbnails = () => {};

  // Preload thumbnails for adjacent videos for faster navigation
  useEffect(() => {
    const preloadAdjacentThumbnails = async () => {
      if (!videoData?.length || !jwtToken || env === "standalone") return;

      const currentVideos = env === "standalone"
        ? videoData.filter(video => video.state === "review_requested")
        : videoData;

      const currentIndex = currentVideos.findIndex(video => video._id === videoId);
      if (currentIndex === -1) return;

      // Preload next and previous video thumbnails
      const videosToPreload = [];

      // Previous video
      if (currentIndex > 0) {
        const prevVideo = currentVideos[currentIndex - 1];
        if (prevVideo?.game?.[0]?.tnPath) {
          videosToPreload.push({
            id: prevVideo._id,
            tnPath: prevVideo.game[0].tnPath
          });
        }
      }

      // Next video
      if (currentIndex < currentVideos.length - 1) {
        const nextVideo = currentVideos[currentIndex + 1];
        if (nextVideo?.game?.[0]?.tnPath) {
          videosToPreload.push({
            id: nextVideo._id,
            tnPath: nextVideo.game[0].tnPath
          });
        }
      }

      // Preload thumbnails in background using Redux state
      videosToPreload.forEach(async ({ id, tnPath }) => {
        // Check if thumbnail already exists in Redux state
        if (!videoThumbnails[id]) {
          try {
            const thumbnailUrl = await getFetchGamePostFileThumbnail(jwtToken, id, tnPath);
            setVideoThumbnails(prev => ({
              ...prev,
              [id]: thumbnailUrl
            }));
          } catch (error) {}
        }
      });
    };

    preloadAdjacentThumbnails();
  }, [videoData, videoId, jwtToken, env, videoThumbnails]);

  // ========================================
  // FIXED VIDEO NAVIGATION SYSTEM
  // ========================================

  // Initialize navigation state from Redux pagination data
  const initializeNavigationState = useCallback(() => {
    if (!videoId || !videoData?.length) return;

    // Find the video in current Redux data
    const currentVideos = env === "standalone"
      ? videoData.filter(video => video.state === "review_requested")
      : videoData;

    const currentIndex = currentVideos.findIndex(video => video._id === videoId);

    if (currentIndex >= 0) {
      // Set the current video index
      setCurrentVideoIndex(currentIndex);

      // Set the current video data from Redux
      setData(currentVideos[currentIndex]);

      // Calculate and set the global position
      const globalPosition = ((currentPage - 1) * VIDEO_SEARCH_API_LIMIT) + currentIndex + 1;
      setCurrentGlobalPosition(globalPosition);
    } else {
      setCurrentVideoIndex(0);
      if (currentVideos.length > 0) {
        setData(currentVideos[0]);

        // Calculate and set the global position for default case
        const globalPosition = ((currentPage - 1) * VIDEO_SEARCH_API_LIMIT) + 1;
        setCurrentGlobalPosition(globalPosition);
      }
    }
  }, [videoId, videoData, env, currentPage, totalRecords]);

  // Calculate global position - using actual video position in total dataset
  const calculateGlobalPosition = useCallback(() => {
    const storedTotal = Number(localStorage.getItem('lastTotalInSearch_pending')) || 0;
    const totalCount = totalRecords || actualTotalCount || (Array.isArray(videoData) ? videoData.length : 0) || storedTotal || 0;

    // Always calculate position based on current page and index
    const calculatedPosition = ((currentPage - 1) * VIDEO_SEARCH_API_LIMIT) + currentVideoIndex + 1;

    // Use calculated position, but ensure it doesn't exceed total count
    const actualPosition = Math.min(calculatedPosition, totalCount);

    // Additional validation: if we're on a page that shouldn't exist, adjust
    const maxPage = Math.ceil(totalCount / VIDEO_SEARCH_API_LIMIT);
    if (currentPage > maxPage) {
      // If we're beyond the last page, show the last video
      return { currentPosition: totalCount, totalInSearch: totalCount };
    }

    return { currentPosition: actualPosition, totalInSearch: totalCount };
  }, [currentPage, currentVideoIndex, totalRecords, actualTotalCount, videoData]);

  // Minimal persistence: store last known total to use across reloads
  useEffect(() => {
    const currentTotals = totalRecords || actualTotalCount || (Array.isArray(videoData) ? videoData.length : 0) || 0;
    if (currentTotals > 0) {
      localStorage.setItem('lastTotalInSearch_pending', String(currentTotals));
    }
  }, [totalRecords, actualTotalCount, videoData]);

  // Function to load next page of videos and add to Redux
  const loadNextPageOfVideos = useCallback(async () => {
    if (!jwtToken || !userId || env === "standalone") return null;

    try {
      const nextPage = currentPage + 1;
      const nextPageSkip = nextPage - 1; // API receives skip = page - 1

      const apiUrl = new URL(POST_LIST_POST);
      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${jwtToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          "condition": {
            "state": ["review_requested"],
            "searchTerm": "",
            "poster": userId
          },
          "sort": {
            "coachManualFeedback": 1, // Empty feedback first (1 = ascending, empty strings come first)
            "updatedAt": -1,          // Then by newest date for videos with feedback
            "createdAt": -1           // Also consider creation date for better sorting
          },
          "skip": nextPageSkip,  // Use page - 1 for skip
          "limit": VIDEO_SEARCH_API_LIMIT
        })
      });

      if (response.ok) {
        const data = await response.json();
        if (data.code === 200 && data.data && data.data.searchResults) {
          const newVideos = data.data.searchResults;

          return newVideos;
        } else {}
      } else {}
    } catch (error) {}

    return null;
  }, [jwtToken, userId, env, currentPage]);

  // Function to load previous page of videos and add to Redux
  const loadPreviousPageOfVideos = useCallback(async () => {
    if (!jwtToken || !userId || env === "standalone") return null;

    try {
      const previousPage = currentPage - 1;

      if (previousPage < 1) {
        return null;
      }

      const previousPageSkip = previousPage - 1; // API receives skip = page - 1

      const apiUrl = new URL(POST_LIST_POST);
      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${jwtToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          "condition": {
            "state": ["review_requested"],
            "searchTerm": "",
            "poster": userId
          },
          "sort": {
            "coachManualFeedback": 1, // Empty feedback first (1 = ascending, empty strings come first)
            "updatedAt": -1,          // Then by newest date for videos with feedback
            "createdAt": -1           // Also consider creation date for better sorting
          },
          "skip": previousPageSkip,  // Use page - 1 for skip
          "limit": VIDEO_SEARCH_API_LIMIT
        })
      });

      if (response.ok) {
        const data = await response.json();
        if (data.code === 200 && data.data && data.data.searchResults) {
          const newVideos = data.data.searchResults;

          return newVideos;
        } else {}
      } else {}
    } catch (error) {}

    return null;
  }, [jwtToken, userId, env, currentPage]);

  // Function to navigate to a specific video
  const navigateToSpecificVideo = useCallback(async (nextVideo) => {
    // Clear current state IMMEDIATELY to prevent showing previous video's data
    setAnnotations([]);
    setComment("");
    setAudioComment(null);
    setNewAnnotation(null);
    setCurrentTime(0);
    setDrawing(false);
    setIsPaused(false);
    setVideoLoaded(false);
    setLoading(true);

    // Update data state
    setData(nextVideo);
    setVideoKey(Date.now());

    // Clean up video player
    try {
      if (playerRef?.current) {
        if (typeof playerRef.current.pause === 'function') {
          playerRef.current.pause();
        }
        if (typeof playerRef.current.dispose === 'function') {
          playerRef.current.dispose();
        }
        playerRef.current = null;
      }
    } catch (error) {}

    // Store video data in localStorage for the new video
    const videoLinkInObjectStore = nextVideo.game[0].path;
    const aiFeedbackState = nextVideo?.aiFeedbackState || "created";

    // Update localStorage for the new video IMMEDIATELY
    localStorage.setItem("videoLinkInObjectStore", videoLinkInObjectStore);
    localStorage.setItem("reviewPostId", nextVideo._id);
    localStorage.setItem(`${nextVideo._id}_reviewPost`, JSON.stringify(nextVideo));

    // Update localStorage for AI feedback state of the new video
    localStorage.setItem(`latestAiFeedbackState_${nextVideo._id}`, aiFeedbackState);

    // Update component state for the new video
    setAiFeedbackState(aiFeedbackState);
    setIsGeneratingFeedback(aiFeedbackState === AI_FEEDBACK_REVIEW_REQUESTED);

    // Reset AI feedback fetched flag for new video
    aiFeedbackFetchedRef.current = false;

    // Load existing AI feedback data if the video has been reviewed
    if (aiFeedbackState === AI_FEEDBACK_REVIEWED) {
      // We'll load the data after navigation completes with longer delay
      setTimeout(() => {
        loadExistingAiFeedbackData(0, nextVideo._id); // Pass the specific video ID
      }, 500); // Increased delay to ensure navigation is complete
    }

    // Navigate with all data in state
    navigate(`/coach_flow/pending-video/feedback/${nextVideo._id}`, {
      state: {
        videoTags: nextVideo.tags,
        aiFeedbackState: aiFeedbackState,
        videoUrl: videoLinkInObjectStore,
        userData: env !== "standalone" ? {
          firstName: nextVideo?.poster?.profileData?.name?.firstName || "",
          lastName: nextVideo?.poster?.profileData?.name?.lastName || ""
        } : null
      },
      replace: true
    });
  }, [navigate, env]);

  // Simplified navigation to next/previous video
  const navigateToVideo = useCallback(async (direction) => {
    if (isNavigating) {
      return;
    }

    // Get current videos from Redux
    const currentVideos = env === "standalone"
      ? videoData.filter(video => video.state === "review_requested")
      : videoData;

    let nextVideo = null;
    let newPage = currentPage;
    let newIndex = currentVideoIndex;
    let needsApiCall = false; // Track if we need to call API
    let newVideos = null; // Store new videos from API

    if (direction === 'next') {
      // Check if we can go to next video in current page
      if (currentVideoIndex < (currentVideos?.length || 0) - 1) {
        // Same page navigation - NO API call needed
        newIndex = currentVideoIndex + 1;
        nextVideo = currentVideos[newIndex];
      } else {
        needsApiCall = true;
        try {
          newVideos = await loadNextPageOfVideos();
          if (newVideos && newVideos.length > 0) {
            newPage = currentPage + 1;
            newIndex = 0;
            nextVideo = newVideos[0];
          }
        } catch (error) {}
      }
    } else if (direction === 'previous') {
      // Check if we can go to previous video in current page
      if (currentVideoIndex > 0) {
        // Same page navigation - NO API call needed
        newIndex = currentVideoIndex - 1;
        nextVideo = currentVideos[newIndex];
      } else {
        needsApiCall = true;
        try {
          newVideos = await loadPreviousPageOfVideos();
          if (newVideos && newVideos.length > 0) {
            newPage = currentPage - 1;
            newIndex = newVideos.length - 1;
            nextVideo = newVideos[newIndex];
          }
        } catch (error) {}
      }
    }

    if (!nextVideo) {
      return;
    }

    setIsNavigating(true);

    try {
      // Update Redux pagination state and video list if page changed
      if (newPage !== currentPage) {
        // Update Redux pagination
        goToPage(newPage);

        // Update Redux video list with new videos from API
        if (newVideos && newVideos.length > 0) {
          dispatch(updateVideoList({ videos: newVideos }));
        }
      } else {}

      setCurrentVideoIndex(newIndex);

      // Calculate the correct global position
      const globalPosition = ((newPage - 1) * VIDEO_SEARCH_API_LIMIT) + newIndex + 1;

      // Update global position state
      setCurrentGlobalPosition(globalPosition);

      // Navigate to the video
      await navigateToSpecificVideo(nextVideo);
    } catch (error) {
      toast.error("Error navigating to video");
    } finally {
      setIsNavigating(false);
    }
  }, [videoData, videoId, env, isNavigating, currentPage, currentVideoIndex, totalRecords, goToPage, jwtToken, userId, dispatch, navigateToSpecificVideo, loadNextPageOfVideos, loadPreviousPageOfVideos]);

  const handleNextVideo = () => {
    navigateToVideo('next');
  };

  const handlePreviousVideo = () => {
    navigateToVideo('previous');
  };

  // Function to fetch videos for a specific page/range - ONLY when user navigates
  const fetchVideosForRange = useCallback(async (skip, limit = VIDEO_SEARCH_API_LIMIT) => {
    if (!jwtToken || !userId || env === "standalone") return null;

    try {
      const pageNumber = Math.floor(skip / VIDEO_SEARCH_API_LIMIT) + 1;

      const apiUrl = new URL(POST_LIST_POST);
      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${jwtToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          "condition": {
            "state": ["review_requested"],
            "searchTerm": "",
            "poster": userId
          },
          "sort": {
            "coachManualFeedback": 1, // Empty feedback first (1 = ascending, empty strings come first)
            "updatedAt": -1,          // Then by newest date for videos with feedback
            "createdAt": -1           // Also consider creation date for better sorting
          },
          "skip": pageNumber - 1, // Use skip = page - 1 formula
          "limit": limit
        })
      });

      if (response.ok) {
        const data = await response.json();
        if (data.code === 200 && data.data && data.data.searchResults) {
          return data.data;
        } else {}
      } else {}
    } catch (error) {}

    return null;
  }, [jwtToken, userId, env]);

  // ========================================
  // OPTIMIZED REDUX-BASED DATA MANAGEMENT
  // ========================================
  // 
  // Key optimizations:
  // 1. Only fetch video count when not available in Redux
  // 2. Only fetch videos when not available in Redux  
  // 3. Use Redux data for navigation instead of localStorage
  // 4. Proper pagination with 9 videos per page
  // 5. Efficient thumbnail preloading
  // 6. Removed complex localStorage management
  // ========================================

  useEffect(() => {

    const entries = window.performance.getEntriesByType("navigation");
    if (entries.length > 0 && entries[0].type === RELOADED_PAGE_STR) {
      getAiFeedbackState();
    }


    return (() => {

      clearInterval(intervalRef.current);
    });
  }, []);


  // Initialize navigation state when component mounts or video data changes
  useEffect(() => {
    if (videoId && videoData?.length > 0) {
      initializeNavigationState();
    }
  }, [videoId, videoData, initializeNavigationState]);

  // Sync Redux pagination state with current data
  useEffect(() => {
    if (totalNumberOfRecords && totalNumberOfRecords !== totalRecords) {}
  }, [totalNumberOfRecords, totalRecords]);

  // REMOVED: No automatic loading of missing videos on mount
  // Only load videos when user explicitly navigates
  useEffect(() => {}, [videoData, actualTotalCount]);

  // Cleanup effect for component unmounting
  useEffect(() => {
    return () => {
      // Clean up video player on component unmount
      try {
        if (playerRef.current) {
          playerRef.current.dispose();
          playerRef.current = null;
        }
      } catch (error) {}

      // Clear any remaining intervals
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, []);

  useEffect(() => {
    // Use current video data from Redux
    const currentVideos = env === "standalone"
      ? videoData.filter(video => video.state === "review_requested")
      : videoData;

    if (currentVideos.length > 0) {
      setTotalVideos(actualTotalCount);
    } else {}
  }, [videoData, env, actualTotalCount]);

  // Load video data on mount if not available in Redux (for page reloads)
  useEffect(() => {
    const loadVideoDataOnMount = async () => {
      if (!jwtToken || !userId || env === "standalone") return;

      // Check if we need to load data (either no data or different page)
      const needsDataLoad = !videoData || videoData.length === 0;

      if (needsDataLoad) {
        try {
          const apiUrl = new URL(POST_LIST_POST);
          const response = await fetch(apiUrl, {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${jwtToken}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              "condition": {
                "state": ["review_requested"],
                "searchTerm": "",
                "poster": userId
              },
              "sort": {
                "coachManualFeedback": 1, // Empty feedback first (1 = ascending, empty strings come first)
                "updatedAt": -1,          // Then by newest date for videos with feedback
                "createdAt": -1           // Also consider creation date for better sorting
              },
              "skip": currentPage - 1,
              "limit": VIDEO_SEARCH_API_LIMIT
            })
          });

          if (response.ok) {
            const data = await response.json();
            if (data.code === 200 && data.data && data.data.searchResults) {
              const videos = data.data.searchResults;

              // Update pagination totals so counters reflect all pages (not just current page)
              if (typeof data.data.totalNumberOfRecords === 'number') {
                dispatch({
                  type: 'pagination/updatePaginationFromResponse',
                  payload: {
                    totalRecords: data.data.totalNumberOfRecords,
                    currentPage,
                    searchTerm,
                    sortOption,
                    component: 'pending'
                  }
                });
              }

              // Update Redux with the loaded data
              dispatch(updateVideoList({ videos }));

              // Find the current video in the loaded data
              const currentVideo = videos.find(video => video._id === videoId);
              if (currentVideo) {
                setData(currentVideo);

                // Set the correct video index
                const videoIndex = videos.findIndex(video => video._id === videoId);
                setCurrentVideoIndex(videoIndex >= 0 ? videoIndex : 0);
              } else {}
            }
          }
        } catch (error) {}
      } else {}
    };

    loadVideoDataOnMount();
  }, [jwtToken, userId, env, videoData, currentPage, videoId, dispatch]);

  // Update video list when video data changes - use Redux data efficiently
  useEffect(() => {
    if (videoData) {
      const filteredVideos = env === "standalone"
        ? videoData.filter(video => video.state === "review_requested")
        : videoData;

      setVideoList(filteredVideos);
      setTotalVideos(actualTotalCount);
    }
  }, [videoData, videoId, env, actualTotalCount]);

  // Update data state when videoId changes (for thumbnail loading and page reloads)
  useEffect(() => {
    if (videoId) {
      // Try to get video data from Redux first
      const currentVideos = env === "standalone"
        ? videoData?.filter(video => video.state === "review_requested")
        : videoData;

      const videoFromRedux = currentVideos?.find(video => video._id === videoId);

      if (videoFromRedux) {
        setData(videoFromRedux);

        // Set the correct video index
        const videoIndex = currentVideos.findIndex(video => video._id === videoId);
        setCurrentVideoIndex(videoIndex >= 0 ? videoIndex : 0);

        // Initialize navigation state immediately
        initializeNavigationState();
      } else {
        const reviewPostId = localStorage.getItem('reviewPostId');
        const reviewPost = JSON.parse(localStorage.getItem(`${reviewPostId}_reviewPost`));

        if (reviewPost && reviewPost._id === videoId) {
          setData(reviewPost);

          // Initialize navigation state immediately
          initializeNavigationState();
        } else {}
      }
    }
  }, [videoId, videoData, env, initializeNavigationState]);

  // Keyboard navigation
  useEffect(() => {
    const handleKeyPress = (event) => {
      if (event.target.tagName === 'TEXTAREA' || event.target.tagName === 'INPUT') {
        return; // Don't handle navigation when typing
      }

      switch (event.key) {
        case 'ArrowLeft':
          event.preventDefault();
          if (calculateGlobalPosition().currentPosition > 1) {
            handlePreviousVideo();
          }
          break;
        case 'ArrowRight':
          event.preventDefault();
          if (calculateGlobalPosition().currentPosition < calculateGlobalPosition().totalInSearch) {
            handleNextVideo();
          }
          break;
        default:
          break;
      }
    };

    window.addEventListener('keydown', handleKeyPress);
    return () => window.removeEventListener('keydown', handleKeyPress);
  }, [calculateGlobalPosition, handlePreviousVideo, handleNextVideo]);



  // Initialize navigation state when videoData changes
  useEffect(() => {
    if (videoData && videoData.length > 0) {
      initializeNavigationState();
    } else {}
  }, [videoData, initializeNavigationState]);

  // Enhanced thumbnail loading with page reload support
  useEffect(() => {
    const loadThumbnail = async () => {
      if (!data?._id || !jwtToken || env === "standalone") return;

      const reviewPostId = data._id;
      const tnPath = data.game?.[0]?.tnPath;

      // Strategy 1: Check Redux state cache first
      if (videoThumbnails[reviewPostId]) {
        return;
      }


      // Strategy 2: Set loading state and fallback immediately
      setThumbnailLoading(prev => ({ ...prev, [reviewPostId]: true }));
      setVideoThumbnails((prev) => ({
        ...prev,
        [reviewPostId]: "https://www.fisu.net/app/uploads/2023/09/badminton.jpg",
      }));


      // Strategy 3: Fetch actual thumbnail with timeout
      if (tnPath) {
        try {

          // Create a promise with timeout
          const thumbnailPromise = getFetchGamePostFileThumbnail(
            jwtToken,
            reviewPostId,
            tnPath
          );

          const timeoutPromise = new Promise((_, reject) =>
            setTimeout(() => reject(new Error('Thumbnail fetch timeout')), 5000) // Increased timeout for page reloads
          );

          const thumbnailUrl = await Promise.race([thumbnailPromise, timeoutPromise]);


          setVideoThumbnails((prev) => ({
            ...prev,
            [reviewPostId]: thumbnailUrl,
          }));


          setVideoKey(`video-${new Date().getTime()}`);
        } catch (error) {} finally {
          setThumbnailLoading(prev => ({ ...prev, [reviewPostId]: false }));
        }
      } else {
        setThumbnailLoading(prev => ({ ...prev, [reviewPostId]: false }));
      }
    };

    // Load thumbnail immediately when component mounts or data changes
    loadThumbnail();
  }, [data?._id, jwtToken, env, videoThumbnails]); // Only depend on essential values

  // Enhanced video content loading with page reload support
  useEffect(() => {
    const fetchData = async () => {
      try {
        // Use video URL from Redux state or navigation state
        const videoUrl = data?.game?.[0]?.path || url;
        console.log('🎥 Fetching video:', { videoUrl, data: data?.game?.[0]?.path, url });
        
        if (!videoUrl) {
          console.log('❌ No video URL available');
          setLoading(false);
          return;
        }

        dispatch(isStarted_GetFetchVideoContent());

        const response = await fetch(videoUrl);
        if (!response.ok) throw new Error(`Failed to fetch video: ${response.status} ${response.statusText}`);
        const responseBlob = await response.blob();

        const videoUrlBlob = URL.createObjectURL(responseBlob);
        console.log('✅ Video blob created:', videoUrlBlob);
        dispatch(success_GetFetchVideoContent(videoUrlBlob));
        setVideoLoaded(true);
        
        // Video content is loaded, but we still need to wait for video player to be ready
        // The actual loading state will be managed by the video player events
      }
      catch (error) {
        console.error('❌ Video fetch error:', error);
        dispatch(error_GetFetchVideoContent(error.message || 'Error while fetching video'));
        setVideoLoaded(false);
        setLoading(false);
        setShowVideoLoader(false);
      }
    };

    // Only fetch if we have a videoId and data
    if (videoId && (data || url)) {
      console.log('🚀 Starting video fetch for:', videoId);
      fetchData();
    } else {
      console.log('❌ Cannot fetch video:', { videoId, hasData: !!data, hasUrl: !!url });
      // If no video data, set loading to false
      setLoading(false);
    }
  }, [videoId, dispatch, jwtToken, data, url, isGeneratingFeedback]);

  const handlePopUpClose = () => {
    setDisplayDialogBoxForNewAIFeedbacks(false);
  };



  const clearAllFeedbacks = async () => {

    if (
      jwtToken && videoId && videoId.length === 0
    )
      return;

    try {
      const response = await createUpdateFeedback(jwtToken, [], videoId);
      if (response && response?.code === 200 &&
        response?.data?.aiFeedbackState &&
        response?.data?.feedbacks) {
        setAiFeedbackState(response.data.aiFeedbackState);
        setAnnotations(response.data.feedbacks);
        setDrawing(false);
        setIsPaused(false);

        // Store current position before reload
        const currentPosition = calculateGlobalPosition().currentPosition;

        // Store position data in localStorage
        localStorage.setItem("pendingReloadPosition", JSON.stringify({
          position: currentPosition,
          page: currentPage,
          videoIndex: currentVideoIndex,
          videoId: videoId,
          timestamp: Date.now()
        }));

        window.location.reload();

        // Remove toast message
        // toast.success("Feedbacks cleared successfully");
      }

    }
    catch (error) {
      toast?.error("Unable to clear feedbacks");
    }
  };

  const getCachedFeedbacks = async () => {

    if (
      jwtToken && videoId && videoId.length === 0
    )
      return;

    try {
      const response = await fetchCachedFeedback(jwtToken, videoId);

      if (response && response?.code === 200 &&
        response?.data?.aiFeedbackState &&
        response?.data?.feedbacks) {
        handlePopUpClose();
        setAiFeedbackState(response.data.aiFeedbackState);
        setAnnotations(response.data.feedbacks);
        setDrawing(false);
        setIsPaused(false);

        // Store current position before reload
        const currentPosition = calculateGlobalPosition().currentPosition;

        // Store position data in localStorage
        localStorage.setItem("pendingReloadPosition", JSON.stringify({
          position: currentPosition,
          page: currentPage,
          videoIndex: currentVideoIndex,
          videoId: videoId,
          timestamp: Date.now()
        }));

        window.location.reload();

        // Remove toast message
        // toast.success("Cached feedbacks loaded successfully");
      }

    }
    catch (error) {
      toast?.error("Unable to get cached feedbacks");
    }
  };

  const handleSaveAnnotation = async () => {

    if (!comment.trim() && !audioComment) {
      toast.error("Please provide a comment or record an audio comment.");
      return;
    }
    setIsLoading(true);
    try {
      setEditingCommentId(null);
      setEditedCommentText("");

      // Use contentRect for annotation saving
      const videoWidth = contentRect.width;
      const videoHeight = contentRect.height;

      if (!videoWidth || !videoHeight) {
        toast.error("Video content area size is invalid.");
        setIsLoading(false);
        return;
      }

      const relativeCoordinates = {
        x1: newAnnotation?.x / videoWidth,
        y1: newAnnotation?.y / videoHeight,
        x2: (newAnnotation?.x + newAnnotation?.width) / videoWidth,
        y2: (newAnnotation?.y + newAnnotation?.height) / videoHeight,
      };

      // Safe currentTime retrieval with null checks
      let currentTimes = 0;
      try {
        if (playerRef?.current && typeof playerRef.current.currentTime === 'function') {
          currentTimes = playerRef.current.currentTime();

        } else {}
      } catch (error) {

        currentTimes = 0;
      }

      // Create array to hold comments
      const commentsToAdd = [];

      // Add text comment if present
      if (comment.trim()) {
        commentsToAdd.push({
          _id: uuidv4(), // Generate unique ID for each comment
          body: comment.trim(),
          metaData: {
            dateTime: new Date().toISOString(),
            userId,
            userName: "coach16",
          },
          type: "text",
        });
      }
      if (audioComment) {
        commentsToAdd.push({
          _id: uuidv4(), // Generate unique ID for each comment
          body: audioComment,
          metaData: {
            dateTime: new Date().toISOString(),
            userId,
            userName: "coach16",
          },
          type: "audio",
        });
      }
      // Create separate annotation entries for each comment
      const newAnnotations = commentsToAdd.map((commentData, index) => ({
        _id: annotations.length + index + 1,
        timeRange: { startTime: currentTimes, endTime: currentTimes },
        markerDetails: { coordinates: relativeCoordinates },
        comments: [commentData],
      }));

      const updatedAnnotations = [...annotations, ...newAnnotations];
      setAnnotations(updatedAnnotations);
      saveFeedback(updatedAnnotations);
      toast.success("Feedback submitted successfully!");

      // Add markers to the player with null checks
      try {
        if (playerRef?.current && playerRef.current.markers) {
          const markers = updatedAnnotations.map((annotation) => ({
            time: annotation.timeRange.startTime,
            text: annotation?.comments?.[0]?.body.startsWith("data:audio")
              ? "Audio"
              : annotation?.comments?.[0]?.body || "Annotation", // Default text if no comment exists
          }));
          playerRef.current.markers.add(markers); // Add updated markers
        }

      } catch (error) {}

    } catch (error) {
      toast.error("Failed to save annotation. Please try again.");
    } finally {
      setComment("");
      setAudioComment(null);
      setNewAnnotation(null);
      setIsLoading(false);
    }
  };

  const saveFeedback = async (updatedAnnotations) => {
    if (!updatedAnnotations) {
      toast.error("Please add Makers and commnets");
      return;
    }
    setIsSaving(true); // Show loader when starting to save
    try {
      const feedbackData = updatedAnnotations.map((annotation) => ({
        ...(env === "standalone" ? { _id: annotation._id } : {}),
        timeRange: annotation.timeRange,
        markerDetails: {
          coordinates: {
            x1: annotation.markerDetails.coordinates.x1 || 0,
            y1: annotation.markerDetails.coordinates.y1 || 0,
            x2: annotation.markerDetails.coordinates.x2 || 0,
            y2: annotation.markerDetails.coordinates.y2 || 0,
          },
          videoContainer: annotation.markerDetails.videoContainer,
          size: annotation.markerDetails.size,
        },
        comments: annotation.comments.map((comment) => ({
          metaData: comment.metaData,
          body: comment.body,
        })),
      }));

      if (env === "standalone") {
        const standAloneFeedback = {
          _id: videoId,
          feedback: feedbackData,
        };
        dispatch(addStandaloneFeedback(standAloneFeedback));
        dispatch(updateStandAloneVideoStatusFunction(videoId));
        return null;
      }

      await createUpdateFeedback(jwtToken, feedbackData, videoId);
    } catch (error) {
      toast.error(error.message || "Error while submitting feedback");
    } finally {
      setIsSaving(false); // Hide loader when done
    }
  };

  const backNavigation = () => {
    // Clear stored position when going back to ensure fresh calculation
    localStorage.removeItem("currentVideoGlobalPosition");
    localStorage.removeItem("currentPageContext");
    localStorage.removeItem("currentPage");
    localStorage.removeItem("currentVideoIndex");
    localStorage.removeItem("previousPosition");
    console.log("🧹 Cleared stored position data for fresh calculation");
    navigate("/coach_flow/pending-video");
  };

  const submitData = async () => {
    if (!annotations) {
      toast.error("Please add Makers and commnets");
      return;
    }

    if (env === "standalone") {
      dispatch(updateStandAloneVideoStatusFunction("reviewed", videoId));
      navigate("/coach_flow/reviewd-video");

      return null;
    }
    try {
      await changeVideoStatus();
      toast.success("Feedback submitted successfully!");
      navigate("/coach_flow/reviewd-video");
    } catch (error) {
      toast.error(error.message || "Error while submitting feedback");
    }
  };

  const changeVideoStatus = async () => {
    const formData = { state: "REVIEWED" };
    try {
      await changeVideoPostStatus(jwtToken, formData, videoId);
    } catch (error) {
      toast.error(
        error.message ||
        "An error occurred while updating the video status. Please try again."
      );
    }
  };

  const handlePauseVideo = () => {
    try {
      if (playerRef?.current && typeof playerRef.current.pause === 'function') {
        playerRef.current.pause();
        setIsPaused(true);
      } else if (videoRef?.current) {
        videoRef.current.pause();
        setIsPaused(true);

      } else {}
    } catch (error) {}

  };

  const handlePlayVideo = () => {
    // Pause any playing audio
    document.querySelectorAll('audio').forEach(audio => {
      audio.pause();
    });
    setPlayingAudioId(null);

    try {
      if (playerRef?.current && typeof playerRef.current.play === 'function') {

        playerRef.current.play().catch((error) => {});
        setIsPaused(false);
      } else {}
    } catch (error) {}

  };

  const handleVideoEnd = () => {
    setIsPaused(false); // Set paused to false when the video ends
  };

  const handleUpdateComment = async (annotation) => {
    try {
      if (!editedCommentText.trim()) {
        toast.error("Comment cannot be empty");
        return;
      }

      // Create updated annotation with new comment
      const updatedAnnotation = {
        ...annotation,
        comments: [
          {
            _id: uuidv4(), // Generate unique ID for each comment
            ...annotation.comments[0],
            body: editedCommentText.trim(),
            metaData: {
              ...annotation.comments[0].metaData,
              dateTime: new Date().toISOString(),
            },
          },
        ],
      };

      // Update annotations array
      const updatedAnnotations = annotations.map((a) =>
        a._id === annotation._id ? updatedAnnotation : a
      );

      // Update local state
      setAnnotations(updatedAnnotations);
      setOnceTimeAnnotaions(updatedAnnotations);

      // Save to backend
      await saveFeedback(updatedAnnotations);

      // Reset edit state
      setEditingCommentId(null);
      setEditedCommentText("");

      toast.success("Comment updated successfully");
    } catch (error) {
      toast.error("Failed to update comment. Please try again.");
    }
  };

  const handleDeleteClick = (annotation) => {
    if (playerRef.current) {
      playerRef.current.pause();
    }
    setAnnotationToDelete(annotation);
    setDeleteDialogOpen(true);
  };

  const handleDeleteCancel = () => {
    if (playerRef.current) {
      playerRef.current.play();
    }
    setDeleteDialogOpen(false);
    setAnnotationToDelete(null);
  };

  const handleDeleteConfirm = async () => {
    if (!annotationToDelete) return;
    if (playerRef.current) {
      playerRef.current.play();
    }
    setDeleteDialogOpen(false);
    setIsDeleting(true);

    try {
      // Filter out the annotation with the matching ID
      const updatedAnnotations = annotations.filter(
        (a) => a._id !== annotationToDelete._id
      );

      // Update local state
      setAnnotations(updatedAnnotations);
      setOnceTimeAnnotaions(updatedAnnotations);

      // Update markers with null checks
      try {
        if (playerRef?.current && playerRef.current.markers) {
          // First destroy existing markers
          if (typeof playerRef.current.markers.destroy === 'function') {
            playerRef.current.markers.destroy();
          }

          // Reinitialize markers plugin
          if (typeof playerRef.current.markers === 'function') {
            playerRef.current.markers({
              markerTip: {
                display: true,
                text: (marker) => marker.text,
              },
              markerStyle: {
                width: "5px",
                height: "20px",
                backgroundColor: "red",
                cursor: "pointer",
                borderRadius: "1px",
                bottom: "-8px",
              },
              markers: [], // Initialize with empty array
            });
          }

          // Only add markers if there are annotations
          if (updatedAnnotations.length > 0) {
            const markers = updatedAnnotations.map((annotation) => ({
              time: annotation.timeRange.startTime,
              text: annotation?.comments?.[0]?.body.startsWith("data:audio")
                ? "Audio"
                : annotation?.comments?.[0]?.body || "Annotation", // Default text if no comment exists
            }));

            // Add new markers
            if (typeof playerRef.current.markers.add === 'function') {
              playerRef.current.markers.add(markers);
            }
          }
        }

      } catch (error) {}


      // Save to backend
      await saveFeedback(updatedAnnotations);

      toast.success("Comment deleted successfully");
    } catch (error) {
      toast.error("Failed to delete comment. Please try again.");
    } finally {
      setIsDeleting(false);
      setAnnotationToDelete(null);
    }
  };

  const handleStartRecording = () => {
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      navigator.mediaDevices
        .getUserMedia({ audio: true })
        .then((stream) => {
          setMediaStream(stream); // Store the stream
          const recorder = new MediaRecorder(stream);
          setMediaRecorder(recorder);
          const chunks = [];

          recorder.ondataavailable = (event) => {
            chunks.push(event.data);
          };

          recorder.onstop = async () => {
            stopMediaTracks(); // Stop media tracks after recording
            // Only process the audio if recording wasn't stopped due to timeout
            if (!recorder.exceededMaxDuration) {
              setAudioChunks(chunks);
              const audioBlob = new Blob(chunks, { type: "audio/wav" });
              const base64MP3 = await convertWavToMp3(audioBlob);
              setAudioComment(base64MP3);
            }
          };

          recorder.start();
          setIsRecording(true);

          // Stop recording after maxRecordingDuration seconds
          setTimeout(() => {
            if (recorder.state === "recording") {
              recorder.exceededMaxDuration = true; // Mark that we stopped due to timeout
              recorder.stop();
              setIsRecording(false);
              setAudioComment(null);
              setAudioChunks([]);
              toast.error(
                `Please record the audio again under the duration of ${maxRecordingDuration} seconds.`
              );
            }
          }, (maxRecordingDuration + 1) * 1000);
        })
        .catch((error) => {
        toast.error("Error accessing microphone.");
      });
    } else {
      toast.error("Audio recording is not supported in this browser.");
    }
  };

  const stopMediaTracks = () => {
    if (mediaStream) {
      mediaStream.getTracks().forEach(track => {
        track.stop();
      });
      setMediaStream(null);
    }
  };

  const handleStopRecording = () => {
    if (mediaRecorder && mediaRecorder.state === "recording") {
      mediaRecorder.stop();
      setIsRecording(false);
      stopMediaTracks(); // Stop media tracks after recording
    }
  };

  const convertWavToMp3 = async (audioBlob) => {
    if (!ffmpeg.loaded) {
      await ffmpeg.load();
    }

    // Convert Blob to ArrayBuffer
    const fileData = await audioBlob.arrayBuffer();

    // Write WAV file to FFmpeg's virtual filesystem
    await ffmpeg.writeFile("input.wav", new Uint8Array(fileData));

    // Convert WAV to MP3 (64kbps)
    await ffmpeg.exec(["-i", "input.wav", "-b:a", "64k", "output.mp3"]);

    // Read the MP3 file from FFmpeg's filesystem
    const mp3Data = await ffmpeg.readFile("output.mp3");

    // Convert MP3 file to a Blob
    const mp3Blob = new Blob([mp3Data], { type: "audio/mp3" });

    // Convert Blob to Base64
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.readAsDataURL(mp3Blob);
      reader.onloadend = () => resolve(reader.result);
    });
  };

  const handleDeleteAudio = () => {
    setAudioComment(null);
    setAudioChunks([]);
  };

  const handleAudioPlay = (audioElement, annotation) => {
    // Pause video if playing
    if (playerRef.current) {
      playerRef.current.pause();
    }

    // Pause any other playing audio
    document.querySelectorAll('audio').forEach(audio => {
      if (audio !== audioElement) {
        audio.pause();
      }
    });

    setPlayingAudioId(annotation._id);

    // Add ended event listener to reset playingAudioId
    audioElement.addEventListener('ended', () => {
      setPlayingAudioId(null);
    });
  };

  const downloadPDF = async () => {
    setIsDownloading(true);

    try {
      const response = await fetch(
        `${GET_INDIVIDUAL_REPORT}/${postId}/reports`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${jwtToken}`,
          },
        }
      );

      if (!response.ok) {
        throw new Error(`HTTP error! Status: ${response.status}`);
      }

      const responseData = await response.json();

      const url =
        responseData?.data?.data?.url ||
        responseData?.data?.url ||
        responseData?.url;

      if (url) {
        // This will open the URL in a new tab without getting blocked
        window.open(url, "_blank");
        toast.success("Report opened in a new tab!");
      } else {
        toast.error("Report URL not found.");
      }
    } catch (error) {
      toast.error("Failed to download report.");
    } finally {
      setIsDownloading(false);
    }
  };


  const handleGenerateAiFeedbackClick = async () => {
    TagHelper.debugTagStructure(videoTagList);

    let extractedVideoTags = TagHelper.extractTagNamesFromObjects(videoTagList);

    if (!(url?.length > 0 && extractedVideoTags.length > 0
      && videoId.length > 0)) {
      toast.error("Missing required data: URL, video tags, or video ID");
      return;
    }

    try {
      if (effectiveAiFeedbackState === AI_FEEDBACK_CREATED) {
        setIsGeneratingFeedback(true);
        setAiFeedbackState(AI_FEEDBACK_REVIEW_REQUESTED);

        // Reset the fetched flag when starting new AI feedback generation
        aiFeedbackFetchedRef.current = false;

        const aiFeedbackParams = {
          videoUrl: url,
          videoTags: extractedVideoTags,
        };

        const stringifiedAiFeedbackParams = JSON.stringify(aiFeedbackParams);
        const apiUrl = GENERATE_AI_FEEDBACKS.replace('{postId}', videoId);

        if (stringifiedAiFeedbackParams.length === 0) {
          throw new Error("Stringification error");
        }

        const res = await axios.post(apiUrl, stringifiedAiFeedbackParams, {
          headers: {
            "Authorization": `Bearer ${jwtToken}`,
            'Content-Type': 'application/json'
          }
        });

        if (res?.data?.code === 200) {
          setAiFeedbackState(AI_FEEDBACK_REVIEW_REQUESTED);
          toast.success("AI feedback generation started!");
        }
        else {
          toast.error("Unable to call AI for feedbacks");
          setIsGeneratingFeedback(false);
          setAiFeedbackState(aiFeedbackStateFromParent);
          throw new Error(res.data.message);
        }
      }
      else {
        toast.error("AI feedback are generating or has been generated");
      }
    }
    catch (error) {
      setIsGeneratingFeedback(false);
      setAiFeedbackState(AI_FEEDBACK_CREATED);
      toast.error("Unable to call AI: " + (error.message || error));
    }
  };

  const getAiFeedbackState = async () => {

    if (!(GET_AI_FEEDBACK_STATE?.length > 0 && videoId.length > 0))
      throw new Error("wrong data passed to GET_AI_FEEDBACK_STATE");

    const getAiFeedbackStateUrl = GET_AI_FEEDBACK_STATE.replace("{postId}", videoId);

    return axios.get(getAiFeedbackStateUrl, {
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${jwtToken}`,
      },
    }).then((response) => {
      setAiFeedbackState(response?.data?.data?.aiFeedbackState);
      return response?.data?.data?.aiFeedbackState;
    }

    ).catch((error) => {
      throw error;
    });
  };

  // Function to load existing AI feedback data for a video with retry logic
  const loadExistingAiFeedbackData = async (retryCount = 0, targetVideoId = null) => {
    const maxRetries = 3;
    
    // Use provided targetVideoId or current videoId
    const videoIdToLoad = targetVideoId || videoId;
    
    if (!jwtToken || !videoIdToLoad) {
      return false;
    }
    
    // Allow loading data for different video (for navigation scenarios)
    // Only warn if it's a significant mismatch
    if (videoIdToLoad !== videoId) {}
    
    try {
      const response = await fetchCachedFeedback(jwtToken, videoIdToLoad);

      if (response && response?.code === 200 && 
          response?.data?.aiFeedbackState && 
          response?.data?.feedbacks) {
        // Check if response is for the current video (allow for navigation scenarios)
        if (response.data.videoId && response.data.videoId !== videoIdToLoad) {}

        // Update annotations with existing AI feedback
        setAnnotations(response.data.feedbacks);
        setAiFeedbackState(response.data.aiFeedbackState);

        // Mark as fetched to prevent duplicate calls
        aiFeedbackFetchedRef.current = true;

        return true;
      } else {
        // Clear any old annotations that might be from previous video
        if (annotations.length > 0) {
          setAnnotations([]);
        }

        // Retry if we haven't exceeded max retries
        if (retryCount < maxRetries) {
          setTimeout(() => {
            loadExistingAiFeedbackData(retryCount + 1, videoIdToLoad);
          }, 1000 * (retryCount + 1)); // Exponential backoff
          return false;
        } else {
          return false;
        }
      }
    } catch (error) {
      // Retry on error if we haven't exceeded max retries
      if (retryCount < maxRetries) {
        setTimeout(() => {
          loadExistingAiFeedbackData(retryCount + 1, videoIdToLoad);
        }, 1000 * (retryCount + 1)); // Exponential backoff
        return false;
      } else {
        return false;
      }
    }
  };

  const startPollingAiFeedbackState = async () => {
    // Prevent duplicate polling
    if (isPollingActiveRef.current) {
      return;
    }

    isPollingActiveRef.current = true;

    intervalRef.current = setInterval(async () => {
      try {
        const latestAiFeedbackState = await getAiFeedbackState();
        localStorage.setItem(`latestAiFeedbackState_${postId}`, latestAiFeedbackState);
        setAiFeedbackState(latestAiFeedbackState);

        if (latestAiFeedbackState === AI_FEEDBACK_REVIEWED) {
          clearInterval(intervalRef.current);
          setIsGeneratingFeedback(false);
          setIsPaused(false);
          setDrawing(false);
          isPollingActiveRef.current = false; // Reset polling flag

          // Check if we already have AI feedback data or already fetched it
          const hasAiFeedbackData = annotations && annotations.length > 0 && 
                                   annotations.some(annotation => annotation.type === 'ai_feedback' || annotation.isAI);

          if (hasAiFeedbackData || aiFeedbackFetchedRef.current) {
            return; // Skip API call if we already have data or fetched it
          }

          try {
            const response = await fetchCachedFeedback(jwtToken, videoId);

            if (response && response?.code === 200 && 
                response?.data?.aiFeedbackState && 
                response?.data?.feedbacks) {
              setAnnotations(response.data.feedbacks);
              setAiFeedbackState(response.data.aiFeedbackState);

              // Mark as fetched to prevent future calls
              aiFeedbackFetchedRef.current = true;

              // Force re-render by updating video key
              setVideoKey(Date.now());
            } else {}
          } catch (fetchError) {}
        }
      }
      catch (ex) {
        clearInterval(intervalRef.current);
        isPollingActiveRef.current = false; // Reset polling flag on error
      }
    }, POLLING_INTERVAL_IN_SECS);

    setTimerInterval(intervalRef.current);
  };

  const fullVideoCount = localStorage.getItem("fullVideoCount");

  // Debug log for current state
  const currentVideos = env === "standalone"
    ? videoData.filter(video => video.state === "review_requested")
    : videoData;


  // Additional debug logging for position validation
  useEffect(() => {
    const testCases = [
      [1, 0, 1],   // Page 1, first video (index 0) = Global position 1
      [1, 4, 5],   // Page 1, 5th video (index 4) = Global position 5
      [1, 8, 9],   // Page 1, last video (index 8) = Global position 9
      [2, 0, 10],  // Page 2, first video (index 0) = Global position 10
      [2, 4, 14],  // Page 2, 5th video (index 4) = Global position 14
      [2, 8, 18],  // Page 2, last video (index 8) = Global position 18
      [3, 0, 19],  // Page 3, first video (index 0) = Global position 19
      [3, 4, 23],  // Page 3, 5th video (index 4) = Global position 23
    ];

    testCases.forEach(([page, indexInPage, expectedGlobalPosition]) => {
      const skip = page - 1; // Use skip = page - 1 formula
      const calculatedGlobalPosition = (skip * VIDEO_SEARCH_API_LIMIT) + indexInPage + 1;
      const isCorrect = calculatedGlobalPosition === expectedGlobalPosition;
    });
  }, [videoId, currentPage, currentVideoIndex, totalRecords, actualTotalCount]);


  // Function to handle video click from Pending.js - Redux only
  const handleVideoClickFromPending = useCallback((clickedVideo, pageContext) => {
    // Find the video in current Redux data and set the correct page
    if (pageContext && pageContext.currentPage) {
      goToPage(pageContext.currentPage);

      // Find video index in the page
      const videoIndex = pageContext.currentIndex || 0;
      setCurrentVideoIndex(videoIndex);

      // Set the video data directly - no localStorage needed
      setData(clickedVideo);
    }
  }, [goToPage]);

  // Expose the function globally for Pending.js to use
  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.handleVideoClickFromPending = handleVideoClickFromPending;
    }
  }, [handleVideoClickFromPending]);

  // Load video data if not available in Redux
  useEffect(() => {
    if (!videoData || videoData.length === 0) {
      // Load the current page data
      const loadVideoData = async () => {
        if (!jwtToken || !userId || env === "standalone") return;

        try {
          const apiUrl = new URL(POST_LIST_POST);
          const response = await fetch(apiUrl, {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${jwtToken}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              "condition": {
                "state": ["review_requested"],
                "searchTerm": "",
                "poster": userId
              },
              "sort": { "updatedAt": -1 },
              "skip": currentPage - 1,
              "limit": VIDEO_SEARCH_API_LIMIT
            })
          });

          if (response.ok) {
            const data = await response.json();
            if (data.code === 200 && data.data && data.data.searchResults) {
              const videos = data.data.searchResults;
              dispatch(updateVideoList({ videos }));
            }
          }
        } catch (error) {}
      };

      loadVideoData();
    }
  }, [videoData, jwtToken, userId, env, currentPage, dispatch]);

  // Initialize navigation state when videoData changes
  useEffect(() => {
    if (videoData && videoData.length > 0) {
      initializeNavigationState();
    } else {}
  }, [videoData, initializeNavigationState]);

  // AI Feedback state management using localStorage
  useEffect(() => {
    localStorage.setItem(`latestAiFeedbackState_${postId}`, aiFeedbackState);

    if (aiFeedbackState === AI_FEEDBACK_REVIEW_REQUESTED) {
      try {
        startPollingAiFeedbackState();
      }
      catch (pollingError) {}
    }

    // Cleanup function to stop polling when component unmounts or aiFeedbackState changes
    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        isPollingActiveRef.current = false;
      }
    };
  }, [aiFeedbackState]);

  // Debug URL and video data on component mount
  useEffect(() => {
    // If URL is still null, try to get it from reviewPost
    if (!url && reviewPost?.game?.[0]?.path) {
      localStorage.setItem("videoLinkInObjectStore", reviewPost.game[0].path);
    }
  }, [url, videoId, postId, reviewPost]);

  // Initialize global position when component loads
  useEffect(() => {
    if (currentPage && currentVideoIndex >= 0) {
      const initialPosition = ((currentPage - 1) * VIDEO_SEARCH_API_LIMIT) + currentVideoIndex + 1;
      setCurrentGlobalPosition(initialPosition);
    }
  }, [currentPage, currentVideoIndex]);

  // Restore position after page reload
  useEffect(() => {
    const restorePositionAfterReload = () => {
      const pendingReloadData = localStorage.getItem("pendingReloadPosition");
      
      if (pendingReloadData) {
        try {
          const reloadData = JSON.parse(pendingReloadData);
          const { position, page, videoIndex, videoId: storedVideoId, timestamp } = reloadData;
          
          // Check if this is a recent reload (within last 30 seconds)
          const isRecentReload = (Date.now() - timestamp) < 30000;
          
          if (isRecentReload && storedVideoId === videoId) {
            // Set the page and video index
            if (page && page !== currentPage) {
              goToPage(page);
            }

            if (videoIndex !== undefined && videoIndex !== currentVideoIndex) {
              setCurrentVideoIndex(videoIndex);
            }

            // Set global position
            if (position) {
              setCurrentGlobalPosition(position);
            }

            // Clear the stored data
            localStorage.removeItem("pendingReloadPosition");
          } else {
            localStorage.removeItem("pendingReloadPosition");
          }
        } catch (error) {
          localStorage.removeItem("pendingReloadPosition");
        }
      }
    };
    
    // Only run this effect once when component mounts
    restorePositionAfterReload();
  }, []); // Empty dependency array - only run once on mount

  // Add useEffect to monitor annotation changes
  useEffect(() => {}, [annotations, videoId]);

  // Reset AI feedback fetched flag when video changes
  useEffect(() => {
    aiFeedbackFetchedRef.current = false;
  }, [videoId]);

  // Clear annotations immediately when video changes
  useEffect(() => {
    if (videoId) {
      setAnnotations([]);
      setComment("");
      setAudioComment(null);
      setNewAnnotation(null);
      setCurrentTime(0);
      setDrawing(false);
      setIsPaused(false);

      // Update URL state for the new video
      const newVideoData = videoData?.find(video => video._id === videoId);
      if (newVideoData?.game?.[0]?.path) {
        localStorage.setItem("videoLinkInObjectStore", newVideoData.game[0].path);
      }
    }
  }, [videoId, videoData]);

  // Update AI feedback state when video changes (only for initial load, not navigation)
  useEffect(() => {
    if (!videoId) {
      return;
    }

    // Only run this effect for initial page load, not for navigation
    // Navigation is handled by navigateToSpecificVideo function
    const isInitialLoad = !data || data._id !== videoId;

    if (!isInitialLoad) {
      return;
    }

    // Clear any existing annotations from previous video immediately
    if (annotations.length > 0) {
      setAnnotations([]);
    }

    // Reset AI feedback fetched flag for new video
    aiFeedbackFetchedRef.current = false;

    // Get AI feedback state for the new video with fallback logic
    let newVideoAiFeedbackState = localStorage.getItem(`latestAiFeedbackState_${videoId}`);

    if (!newVideoAiFeedbackState) {
      newVideoAiFeedbackState = localStorage.getItem(`latestAiFeedbackState_${postId}`);
    }

    if (!newVideoAiFeedbackState) {
      // Try to get from video data if available
      const currentVideoData = videoData?.find(video => video._id === videoId);
      if (currentVideoData?.aiFeedbackState) {
        newVideoAiFeedbackState = currentVideoData.aiFeedbackState;
      } else {
        newVideoAiFeedbackState = "created"; // Default fallback
      }
    }

    // Update the AI feedback state for the new video
    setAiFeedbackState(newVideoAiFeedbackState);

    // Reset generating feedback state for new video
    setIsGeneratingFeedback(newVideoAiFeedbackState === AI_FEEDBACK_REVIEW_REQUESTED);

    // Load existing AI feedback data for the new video if it has been reviewed
    if (newVideoAiFeedbackState === AI_FEEDBACK_REVIEWED) {
      // Add a small delay to ensure component is ready
      setTimeout(() => {
        loadExistingAiFeedbackData(0, videoId); // Explicitly pass current videoId
      }, 200);
    } else {
      setAiFeedbackState("created");
      setIsGeneratingFeedback(false);
    }
  }, [videoId, postId, videoData, data]);

  return (
    <>
      <section className={styles.feedback_video}>

        {displayDialogBoxForNewAIFeedbacks &&
          (<FetchLatestAiFeedbackPopUp getCachedFeedbacks={getCachedFeedbacks} handlePopUpClose={handlePopUpClose} />)}

        <div className={styles.video_header}>
          <h1>
            {videoTitle || "Unknown Title"} -
            {location.state?.userData?.firstName || ""} {location.state?.userData?.lastName || ""}
            <span> @{dataFormatter(data?.updatedAt)}</span>
          </h1>

        </div>
        <div className={styles.video_section}>
          <div className={styles.video_container}>


            {/* macOS-style Navigation Buttons */}
            {(actualTotalCount > 1 || videoData?.length > 1) && (
              <div className={styles.macos_navigation}>
                <div className={styles.macos_nav_group}>
                  <button
                    className={`${styles.macos_nav_button} ${currentVideoIndex === 0 && currentPage === 1 || isVideoDataLoading ? styles.disabled : ''}`}
                    onClick={handlePreviousVideo}
                    disabled={currentVideoIndex === 0 && currentPage === 1 || isNavigating || isVideoDataLoading}

                    title="Previous Video (←)"
                  >
                    <FontAwesomeIcon icon={faChevronLeft} />
                  </button>
              <div className={styles.macos_video_counter}>
                    {isNavigating || isVideoDataLoading ? (
                      <div className={styles.macos_spinner}></div>
                    ) : (
                      <>
                        {(() => {
                          const pos = calculateGlobalPosition();
                          return (
                            <>
                              <span>{pos.totalInSearch > 0 ? pos.currentPosition : '—'}</span>
                              <span className={styles.macos_separator}>/</span>
                              <span>{pos.totalInSearch > 0 ? pos.totalInSearch : '—'}</span>
                            </>
                          );
                        })()}

                        <span className={styles.macos_page_info}>
                        </span>
                      </>
                    )}
                  </div>

                  <button
                    className={`${styles.macos_nav_button} ${currentVideoIndex === (videoData?.length - 1) && currentPage === totalPages || isVideoDataLoading ? styles.disabled : ''}`}
                    onClick={handleNextVideo}
                    disabled={currentVideoIndex === (videoData?.length - 1) && currentPage === totalPages || isNavigating || isVideoDataLoading}

                    title="Next Video (→)"
                  >
                    <FontAwesomeIcon icon={faChevronRight} />
                  </button>
                </div>
              </div>
            )}


            <div className={styles.video_controls}>
              {console.log('🎬 Rendering VideoPlayer:', { videoContent, videoLoaded, videoId })}
              <VideoPlayer
                key={`${videoId}-${videoKey}`}
                videoId={videoId}
                currentTime={currentTime}
                videoLoaded={videoLoaded}
                videoContent={videoContent}
                annotations={annotations}
                setAnnotations={setAnnotations}
                setDisplayDialogBoxForNewAIFeedbacks={setDisplayDialogBoxForNewAIFeedbacks}
                setOnceTimeAnnotaions={setOnceTimeAnnotaions}
                setLoading={setLoading}
                setVideoLoaded={setVideoLoaded}
                setVideoKey={setVideoKey}
                setFrameRate={setFrameRate}
                setCurrentTime={setCurrentTime || (() => { })}
                setVideoDimensions={setVideoDimensions}
                thumbnailUrl={thumbnailUrl}
                playerRef={playerRef}
                videoRef={videoRef}
                setEditingCommentId={setEditingCommentId}
                handlePauseVideo={handlePauseVideo}
                handlePlayVideo={handlePlayVideo}
                handleVideoEnd={handleVideoEnd}
                standAloneFeedbacks={standAloneFeedbacks}
                setEditedCommentText={setEditedCommentText}
                frameRate={frameRate}
                isPaused={isPaused}
                addStandaloneFeedback={addStandaloneFeedback}
                getCoachFeedback={getCoachFeedback}
                videoKey={videoKey}
                env={env}
                showAnnotations={false}
                fallbackVideoUrl={data?.game?.[0]?.path}
              />
              {videoRef && playerRef && (
                <AnnotationStage
                  videoRef={videoRef}
                  annotations={annotations}
                  newAnnotation={newAnnotation}
                  setNewAnnotation={setNewAnnotation}
                  drawing={drawing}
                  setDrawing={setDrawing}
                  playerRef={playerRef}
                  isPaused={isPaused}
                  key={videoKey}
                  onContentRectChange={setContentRect}
                  videoDimensions={videoDimensions}
                />
              )}
            </div>
          </div>


          <div className={styles.sidebar}>
            <button
              disabled={isGetAiFeedbackButtonDisabled}
              key={effectiveAiFeedbackState}
              className={`
                              ${effectiveAiFeedbackState === AI_FEEDBACK_CREATED ?
                  styles.generate_ai_feedback_button :
                  styles.generate_ai_feedback_button_clicked}
                         `}
              onClick={handleGenerateAiFeedbackClick}
              title={isGetAiFeedbackButtonDisabled ?
                `Button disabled: ${!localStorage.getItem("exclusiveFeaturesEnabled")?.includes('Generate AI Feedback') ? 'Feature not enabled' : 'AI feedback already in progress'}` :
                'Generate AI Feedback'}
            >


              <FontAwesomeIcon icon={faBolt} style={{ marginRight: "8px" }} />

              {effectiveAiFeedbackState === AI_FEEDBACK_CREATED ?
                GENERATE_AI_FEEDBACK_BUTTON_STATE[0] :
                (effectiveAiFeedbackState === AI_FEEDBACK_REVIEW_REQUESTED ?
                  GENERATE_AI_FEEDBACK_BUTTON_STATE[1] :
                  GENERATE_AI_FEEDBACK_BUTTON_STATE[2]
                )
              }

            </button>

            {/* View in SmartJournal */}
            <button
              type="button"
              onClick={handleViewInSmartJournal}
              className={styles.generate_ai_feedback_button}
              style={{ marginTop: 8 }}
              title="Open this match in SmartJournal Playground"
            >
              <FontAwesomeIcon icon={faBolt} style={{ marginRight: "8px" }} />
              View in SmartJournal
            </button>


            <h4>Add Feedback</h4>
            <div className={styles.feedback_input_container}>
              <textarea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Feedback"
                style={{ fontWeight: 'bold' }}
              />
              <button
                className={`${styles.audio_button} ${isRecording ? styles.recording : ""
                  }`}
                onClick={
                  isRecording ? handleStopRecording : handleStartRecording
                }
              >
                <FaMicrophone />
              </button>
            </div>
            {audioComment && (
              <div className={styles.audio_preview}>
                <audio
                  controls
                  src={audioComment}
                  onPlay={(e) => handleAudioPlay(e.target, { _id: 'preview' })}
                />
                <button
                  className={styles.delete_button}
                  onClick={handleDeleteAudio}
                >
                  <FaTrashIcon />
                </button>
              </div>
            )}
            <button
              className={styles.save_button}
              onClick={handleSaveAnnotation}
              disabled={!comment.trim() && !audioComment} // Disable when no comment or audio
            >
              {isLoading ? (
                <div className={styles.loader}>
                  <div className={styles.spinner}></div>
                </div>
              ) : (
                "Save Feedback"
              )}
            </button>
            <FeedbackList
              annotations={annotations}
              clearAllFeedbacks={clearAllFeedbacks}
              videoContent={videoContent}
              handleDeleteClick={handleDeleteClick}
              handleAudioPlay={handleAudioPlay}
              handleUpdateComment={handleUpdateComment}
              editingCommentId={editingCommentId}
              setEditingCommentId={setEditingCommentId}
              editedCommentText={editedCommentText}
              setEditedCommentText={setEditedCommentText}
              handleDeleteConfirm={handleDeleteConfirm}
              handleDeleteCancel={handleDeleteCancel}
              handleDeleteAudio={handleDeleteAudio}
              isDeleting={isDeleting}
              isSaving={isSaving}
              currentTime={currentTime}
              showClearButton={true}
            />
          </div>
        </div>


        {videoTagList.length > 0 && <GameVideoDetails videoTagList={videoTagList} />}

        <CoachClosingFeedback
          key={videoId} // Force re-render when video changes
          coachManualFeedback={data?.coachManualFeedback}

          readOnly={false}
        />

        <div className="flex flex-row items-center justify-between gap-8 my-4">
          <button
            className="w-full sm:w-1/5 py-2 rounded border-2 border-[#026b33] text-black bg-transparent"
            onClick={backNavigation}
          >
            Cancel
          </button>

          <button
            disabled={isDownloadReportButtonDisabled
              || annotations.length === 0 || isDownloading || videoContent.isStartedvideoContent}
            className={`w-full sm:w-1/5 py-2 rounded border-2 text-center ${isDownloadReportButtonDisabled || isDownloading || annotations.length === 0 || videoContent.isStartedvideoContent
                ? 'bg-gray-300 text-gray-500 cursor-not-allowed border-none'
                : 'bg-[#026b33] text-white hover:bg-[#015426]'
              }`}
            onClick={downloadPDF}
          >
            {isDownloading ? 'Downloading...' : 'Download Report'}
          </button>

          <button
            disabled={annotations.length === 0 || videoContent.isStartedvideoContent}
            className={`w-full sm:w-1/5 py-2 rounded border-2 ${annotations.length === 0 || videoContent.isStartedvideoContent
                ? 'bg-gray-300 text-gray-500 cursor-not-allowed border-none'
                : 'bg-[#026b33] text-white'
              }`}
            onClick={submitData}
          >
            Publish Report
          </button>
        </div>
      </section>

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={deleteDialogOpen}
        onClose={handleDeleteCancel}
        aria-labelledby="alert-dialog-title"
        aria-describedby="alert-dialog-description"
        slotProps={{
          root: { sx: { zIndex: 3001 } },
          backdrop: { sx: { zIndex: 3000 } },
        }}
        PaperProps={{ sx: { zIndex: 3002 } }}
      >
        <DialogTitle id="alert-dialog-title">{"Delete Feedback"}</DialogTitle>
        <DialogContent>
          <DialogContentText id="alert-dialog-description">
            Are you sure you want to delete this feedback? This action cannot be
            undone.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleDeleteCancel}>Cancel</Button>
          <Button onClick={handleDeleteConfirm} autoFocus color="error">
            Delete
          </Button>
        </DialogActions>
      </Dialog>

      {/* Full Page Loader */}
      {(isDeleting || isSaving) && (
        <div className={styles.fullPageLoader}>
          <div className={styles.spinner}></div>
        </div>
      )}

      <ToastContainer
        position="top-right"
        autoClose={5000}
        hideProgressBar={false}
        newestOnTop={false}
        closeOnClick
        rtl={false}
        pauseOnFocusLoss
        draggable
        pauseOnHover
        theme="dark"
      />
    </>
  );
}
export default CreateFeedback;
