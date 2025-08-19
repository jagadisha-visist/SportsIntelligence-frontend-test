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
  const videoContent = useSelector((state) => state.video.videoContent);
  const dispatch = useDispatch();
  const [videoDimensions, setVideoDimensions] = useState({
    width: 0,
    height: 0,
  });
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
  console.log("🔍 CreateFeedback video data:", videoData);

  // Use totalNumberOfRecords directly from Redux state - same as Pending.js
  const actualTotalCount = totalNumberOfRecords || 0

  // Calculate total pages based on total count divided by limit
  let totalNumberOfPages = Math.ceil(actualTotalCount / VIDEO_SEARCH_API_LIMIT);

  // Ensure totalNumberOfPages is at least 1
  if (totalNumberOfPages < 1) {
    totalNumberOfPages = 1;
  }

  console.log("📊 CreateFeedback Page Debug:", {
    dataLength: videoData?.length || 0,
    totalNumberOfRecords,
    actualTotalCount,
    totalNumberOfPages,
    VIDEO_SEARCH_API_LIMIT,
    currentPage,
    skip: currentPage - 1,  // Use page - 1 for skip
    calculation: `${actualTotalCount} / ${VIDEO_SEARCH_API_LIMIT} = ${totalNumberOfPages} pages`
  });

  // console.log("frameRate===", frameRate);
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
  console.log("from parent", aiFeedbackStateFromParent);
  const [isGeneratingFeedback, setIsGeneratingFeedback] =
    useState(aiFeedbackStateFromParent === 'review_requested' ? true : false);

  // Get AI feedback state from localStorage for this specific video (after aiFeedbackState is declared)
  const localStorageAiFeedbackState = localStorage.getItem(`latestAiFeedbackState_${postId}`) || localStorage.getItem(`latestAiFeedbackState_${videoId}`);
  const effectiveAiFeedbackState = localStorageAiFeedbackState || aiFeedbackState;

  // Calculate button disabled state based on current video's AI feedback state
  const isGetAiFeedbackButtonDisabled = !localStorage.getItem("exclusiveFeaturesEnabled")?.includes('Generate AI Feedback') || effectiveAiFeedbackState !== AI_FEEDBACK_CREATED;
  const isDownloadReportButtonDisabled = isGetAiFeedbackButtonDisabled;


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

  // Video loading state management
  useEffect(() => {
    // Always show loader initially
    setShowVideoLoader(true);

    // Hide loader after video is loaded and a small delay for smooth transition
    if (videoLoaded) {
      const timer = setTimeout(() => {
        setShowVideoLoader(false);
      }, 500); // Small delay to show "Video ready!" message

      return () => clearTimeout(timer);
    }
  }, [videoLoaded]);

  // Show immediate loader on component mount and clear old thumbnails
  useEffect(() => {
    setShowVideoLoader(true);
    // Remove localStorage thumbnail clearing - use Redux state instead
  }, []);

  // Clear old thumbnails from Redux state (keep only last 50)
  const clearOldThumbnails = () => {
    // Remove localStorage thumbnail management - use Redux state instead
    console.log("🔄 Thumbnail management now handled by Redux state");
  };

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
            console.log("🔄 Preloaded thumbnail for:", id);
          } catch (error) {
            console.log("❌ Failed to preload thumbnail for:", id);
          }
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

    console.log("🔧 Initializing navigation state for video:", videoId);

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

      console.log(`📍 Found video at index ${currentIndex} in current page data`);
      console.log(`📍 Current Redux state: Page ${currentPage}, Total Records: ${totalRecords}`);
      console.log(`📍 Video data set from Redux:`, currentVideos[currentIndex]._id);
      console.log(`📍 Global position calculated: ${globalPosition} (Page: ${currentPage}, Index: ${currentIndex})`);
    } else {
      console.warn(`⚠️ Video ${videoId} not found in current data, using default index 0`);
      setCurrentVideoIndex(0);
      if (currentVideos.length > 0) {
        setData(currentVideos[0]);

        // Calculate and set the global position for default case
        const globalPosition = ((currentPage - 1) * VIDEO_SEARCH_API_LIMIT) + 1;
        setCurrentGlobalPosition(globalPosition);

        console.log(`📍 Set default video data:`, currentVideos[0]._id);
        console.log(`📍 Default global position: ${globalPosition} (Page: ${currentPage}, Index: 0)`);
      }
    }
  }, [videoId, videoData, env, currentPage, totalRecords]);

  // Calculate global position - using actual video position in total dataset
  const calculateGlobalPosition = useCallback(() => {
    const totalCount = totalRecords || actualTotalCount || 0;

    // Always calculate position based on current page and index
    const calculatedPosition = ((currentPage - 1) * VIDEO_SEARCH_API_LIMIT) + currentVideoIndex + 1;

    // Use calculated position, but ensure it doesn't exceed total count
    const actualPosition = Math.min(calculatedPosition, totalCount);

    // Additional validation: if we're on a page that shouldn't exist, adjust
    const maxPage = Math.ceil(totalCount / VIDEO_SEARCH_API_LIMIT);
    if (currentPage > maxPage) {
      console.warn(`⚠️ Current page ${currentPage} exceeds max page ${maxPage}, adjusting position`);
      // If we're beyond the last page, show the last video
      return { currentPosition: totalCount, totalInSearch: totalCount };
    }

    console.log(`📍 Position calculation details:`, {
      currentPage,
      currentVideoIndex,
      videosInPreviousPages: currentPage > 1 ? (currentPage - 1) * VIDEO_SEARCH_API_LIMIT : 0,
      calculatedPosition,
      actualPosition,
      totalCount,
      maxPage,
      VIDEO_SEARCH_API_LIMIT,
      formula: `(${currentPage} - 1) * ${VIDEO_SEARCH_API_LIMIT} + ${currentVideoIndex} + 1 = ${calculatedPosition}`
    });

    console.log(`📍 Current position: ${actualPosition}/${totalCount} (Page: ${currentPage}, Index: ${currentVideoIndex})`);

    return { currentPosition: actualPosition, totalInSearch: totalCount };
  }, [currentPage, currentVideoIndex, totalRecords, actualTotalCount]);

  // Function to load next page of videos and add to Redux
  const loadNextPageOfVideos = useCallback(async () => {
    if (!jwtToken || !userId || env === "standalone") return null;

    try {
      const nextPage = currentPage + 1;
      const nextPageSkip = nextPage - 1; // API receives skip = page - 1

      console.log(`📡 Loading next page: ${nextPage} (skip: ${nextPageSkip})`);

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
          console.log(`✅ Loaded ${newVideos.length} videos for page ${nextPage}`);

          // IMPORTANT: Don't update Redux here - just return the videos
          // The navigation logic will handle the page change properly
          console.log(`📊 Returning ${newVideos.length} videos for page ${nextPage} without updating Redux`);

          return newVideos;
        } else {
          console.warn(`❌ API response error: ${data.message || 'Unknown error'}`);
        }
      } else {
        console.error(`❌ HTTP error: ${response.status} ${response.statusText}`);
      }
    } catch (error) {
      console.error("Error loading next page of videos:", error);
    }

    return null;
  }, [jwtToken, userId, env, currentPage]);

  // Function to load previous page of videos and add to Redux
  const loadPreviousPageOfVideos = useCallback(async () => {
    if (!jwtToken || !userId || env === "standalone") return null;

    try {
      const previousPage = currentPage - 1;

      if (previousPage < 1) {
        console.log(`⚠️ Already at first page, no previous page to load`);
        return null;
      }

      const previousPageSkip = previousPage - 1; // API receives skip = page - 1

      console.log(`📡 Loading previous page: ${previousPage} (skip: ${previousPageSkip})`);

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
          console.log(`✅ Loaded ${newVideos.length} videos for page ${previousPage}`);

          // IMPORTANT: Don't update Redux here - just return the videos
          // The navigation logic will handle the page change properly
          console.log(`📊 Returning ${newVideos.length} videos for page ${previousPage} without updating Redux`);

          return newVideos;
        } else {
          console.warn(`❌ API response error: ${data.message || 'Unknown error'}`);
        }
      } else {
        console.error(`❌ HTTP error: ${response.status} ${response.statusText}`);
      }
    } catch (error) {
      console.error("Error loading previous page of videos:", error);
    }

    return null;
  }, [jwtToken, userId, env, currentPage]);

  // Function to fetch a specific video from API - ONLY when user navigates
  const fetchVideoFromAPI = useCallback(async (targetPosition) => {
    if (!jwtToken || !userId || env === "standalone") return null;

    try {
      // Calculate which page contains the target position
      const targetPage = Math.ceil(targetPosition / VIDEO_SEARCH_API_LIMIT);
      const targetSkip = targetPage - 1; // API receives skip = page - 1

      console.log(`📡 Fetching video at position ${targetPosition} from page ${targetPage} (skip: ${targetSkip})`);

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
          "skip": targetSkip,  // Use page - 1 for skip
          "limit": VIDEO_SEARCH_API_LIMIT
        })
      });

      if (response.ok) {
        const data = await response.json();
        if (data.code === 200 && data.data && data.data.searchResults) {
          const videos = data.data.searchResults;
          const indexInPage = (targetPosition - 1) % VIDEO_SEARCH_API_LIMIT;

          if (indexInPage >= 0 && indexInPage < videos.length) {
            const targetVideo = videos[indexInPage];
            console.log(`✅ Found target video: ${targetVideo._id} at position ${targetPosition}`);
            return targetVideo;
          } else {
            console.warn(`❌ Target position ${targetPosition} not found in page ${targetPage}`);
          }
        } else {
          console.warn(`❌ API response error: ${data.message || 'Unknown error'}`);
        }
      } else {
        console.error(`❌ HTTP error: ${response.status} ${response.statusText}`);
      }
    } catch (error) {
      console.error("Error fetching video from API:", error);
    }

    return null;
  }, [jwtToken, userId, env]);

  // REMOVED: Automatic loading of missing videos
  // This function is no longer needed since we don't load videos on mount
  const checkAndLoadMissingVideos = useCallback(async () => {
    console.log("🚫 checkAndLoadMissingVideos disabled - no automatic loading");
    return;
  }, []);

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
    } catch (error) {
      console.warn("Error disposing video player:", error);
    }

    // Store video data in localStorage for the new video
    const videoLinkInObjectStore = nextVideo.game[0].path;
    const aiFeedbackState = nextVideo?.aiFeedbackState || "created";

    // Update localStorage for the new video IMMEDIATELY
    localStorage.setItem("videoLinkInObjectStore", videoLinkInObjectStore);
    localStorage.setItem("reviewPostId", nextVideo._id);
    localStorage.setItem(`${nextVideo._id}_reviewPost`, JSON.stringify(nextVideo));

    // Update AI feedback state for the new video
    console.log("🔄 Updating AI feedback state for navigation to new video:", {
      newVideoId: nextVideo._id,
      aiFeedbackState: aiFeedbackState
    });
    
    // Update localStorage for AI feedback state of the new video
    localStorage.setItem(`latestAiFeedbackState_${nextVideo._id}`, aiFeedbackState);
    
    // Update component state for the new video
    setAiFeedbackState(aiFeedbackState);
    setIsGeneratingFeedback(aiFeedbackState === AI_FEEDBACK_REVIEW_REQUESTED);
    
    // Reset AI feedback fetched flag for new video
    aiFeedbackFetchedRef.current = false;
    
    // Load existing AI feedback data if the video has been reviewed
    if (aiFeedbackState === AI_FEEDBACK_REVIEWED) {
      console.log("📡 Loading existing AI feedback data for navigated video");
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
      console.log("⚠️ Navigation already in progress, ignoring click");
      return;
    }

    console.log(`🎯 Navigation requested: ${direction}`);
    console.log(`📊 Current state: Page ${currentPage}, Index ${currentVideoIndex}, Total Records: ${totalRecords}`);
    console.log(`🔍 Current videos in Redux: ${videoData?.length || 0} videos`);

    // Get current videos from Redux
    const currentVideos = env === "standalone"
      ? videoData.filter(video => video.state === "review_requested")
      : videoData;

    console.log(`📋 Current videos array length: ${currentVideos?.length || 0}`);
    console.log(`📍 Current video index: ${currentVideoIndex}`);
    console.log(`🎬 Current video ID: ${currentVideos?.[currentVideoIndex]?._id}`);

    let nextVideo = null;
    let newPage = currentPage;
    let newIndex = currentVideoIndex;
    let needsApiCall = false; // Track if we need to call API
    let newVideos = null; // Store new videos from API

    if (direction === 'next') {
      console.log(`➡️ Next navigation check: currentIndex=${currentVideoIndex}, maxIndex=${(currentVideos?.length || 0) - 1}`);

      // Check if we can go to next video in current page
      if (currentVideoIndex < (currentVideos?.length || 0) - 1) {
        // Same page navigation - NO API call needed
        newIndex = currentVideoIndex + 1;
        nextVideo = currentVideos[newIndex];
        console.log(`✅ Next video found in current page: ${nextVideo._id} (position ${newIndex + 1} in page ${currentPage})`);
        console.log(`🚫 NO API call needed - same page navigation`);
      } else {
        // Need to load next page - API call required
        console.log(`📡 Loading next page: ${currentPage + 1} - API call required`);
        console.log(`🔍 Reason: currentIndex=${currentVideoIndex} >= maxIndex=${(currentVideos?.length || 0) - 1}`);
        needsApiCall = true;
        try {
          newVideos = await loadNextPageOfVideos();
          if (newVideos && newVideos.length > 0) {
            newPage = currentPage + 1;
            newIndex = 0;
            nextVideo = newVideos[0];
            console.log(`✅ Next video found in new page: ${nextVideo._id} (position 1 in page ${newPage})`);
          }
        } catch (error) {
          console.error("Error loading next page:", error);
        }
      }
    } else if (direction === 'previous') {
      console.log(`⬅️ Previous navigation check: currentIndex=${currentVideoIndex}, minIndex=0`);

      // Check if we can go to previous video in current page
      if (currentVideoIndex > 0) {
        // Same page navigation - NO API call needed
        newIndex = currentVideoIndex - 1;
        nextVideo = currentVideos[newIndex];
        console.log(`✅ Previous video found in current page: ${nextVideo._id} (position ${newIndex + 1} in page ${currentPage})`);
        console.log(`🚫 NO API call needed - same page navigation`);
      } else {
        // Need to load previous page - API call required
        console.log(`📡 Loading previous page: ${currentPage - 1} - API call required`);
        console.log(`🔍 Reason: currentIndex=${currentVideoIndex} <= minIndex=0`);
        needsApiCall = true;
        try {
          newVideos = await loadPreviousPageOfVideos();
          if (newVideos && newVideos.length > 0) {
            newPage = currentPage - 1;
            newIndex = newVideos.length - 1;
            nextVideo = newVideos[newIndex];
            console.log(`✅ Previous video found in new page: ${nextVideo._id} (position ${newIndex + 1} in page ${newPage})`);
          }
        } catch (error) {
          console.error("Error loading previous page:", error);
        }
      }
    }

    if (!nextVideo) {
      console.warn(`⚠️ No ${direction} video available`);
      return;
    }

    setIsNavigating(true);

    try {
      // Update Redux pagination state and video list if page changed
      if (newPage !== currentPage) {
        console.log(`🔄 Page changed from ${currentPage} to ${newPage} - updating Redux state`);

        // Update Redux pagination
        goToPage(newPage);

        // Update Redux video list with new videos from API
        if (newVideos && newVideos.length > 0) {
          console.log(`📊 Updating Redux with ${newVideos.length} videos for page ${newPage}`);
          dispatch(updateVideoList({ videos: newVideos }));
        }
      } else {
        console.log(`🔄 Same page navigation (${currentPage}) - no Redux update needed`);
      }

      setCurrentVideoIndex(newIndex);

      // Calculate the correct global position
      const globalPosition = ((newPage - 1) * VIDEO_SEARCH_API_LIMIT) + newIndex + 1;

      console.log(`📍 Updated navigation state: Page ${newPage}, Index ${newIndex}, Global Position ${globalPosition}`);
      console.log(`📊 Navigation summary: ${needsApiCall ? 'API call made' : 'No API call needed'} for ${direction} video`);

      // Update global position state
      setCurrentGlobalPosition(globalPosition);

      // Navigate to the video
      await navigateToSpecificVideo(nextVideo);

    } catch (error) {
      console.error("Error navigating to video:", error);
      toast.error("Error navigating to video");
    } finally {
      setIsNavigating(false);
    }
  }, [videoData, videoId, env, isNavigating, currentPage, currentVideoIndex, totalRecords, goToPage, jwtToken, userId, dispatch, navigateToSpecificVideo, loadNextPageOfVideos, loadPreviousPageOfVideos]);

  const handleNextVideo = () => {
    console.log("➡️ Next button clicked");
    navigateToVideo('next');
  };

  const handlePreviousVideo = () => {
    console.log("⬅️ Previous button clicked");
    navigateToVideo('previous');
  };

  // Function to fetch videos for a specific page/range - ONLY when user navigates
  const fetchVideosForRange = useCallback(async (skip, limit = VIDEO_SEARCH_API_LIMIT) => {
    if (!jwtToken || !userId || env === "standalone") return null;

    try {
      const pageNumber = Math.floor(skip / VIDEO_SEARCH_API_LIMIT) + 1;
      console.log(`📡 Fetching videos for page ${pageNumber} (skip: ${skip}, limit: ${limit})`);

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
          console.log(`✅ Fetched ${data.data.searchResults.length} videos for page ${pageNumber} (skip: ${pageNumber - 1})`);
          console.log(`📊 Page data:`, {
            totalNumberOfRecords: data.data.totalNumberOfRecords,
            searchResultsLength: data.data.searchResults.length,
            firstVideoId: data.data.searchResults[0]?._id,
            lastVideoId: data.data.searchResults[data.data.searchResults.length - 1]?._id
          });
          return data.data;
        } else {
          console.warn(`❌ API response error: ${data.message || 'Unknown error'}`);
        }
      } else {
        console.error(`❌ HTTP error: ${response.status} ${response.statusText}`);
      }
    } catch (error) {
      console.error("Error fetching videos for range:", error);
    }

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
    if (videoId && videoData?.length > 0 && actualTotalCount > 0) {
      console.log("🔧 Initializing navigation state...");
      initializeNavigationState();
    }
  }, [videoId, videoData, actualTotalCount, initializeNavigationState]);

  // Sync Redux pagination state with current data
  useEffect(() => {
    if (totalNumberOfRecords && totalNumberOfRecords !== totalRecords) {
      console.log("🔄 Syncing Redux pagination state with API data...");
      console.log(`�� API total records: ${totalNumberOfRecords}, Redux total records: ${totalRecords}`);

      // The pagination state should be updated by Pending.js when it loads data
      // We just need to ensure we're using the correct state here
    }
  }, [totalNumberOfRecords, totalRecords]);

  // REMOVED: No automatic loading of missing videos on mount
  // Only load videos when user explicitly navigates
  useEffect(() => {
    console.log("🚫 No automatic video loading on mount");
    console.log("📊 Current state:", {
      videoDataLength: videoData?.length || 0,
      actualTotalCount: actualTotalCount,
      needsLoading: videoData?.length > 0 && actualTotalCount > 0 && videoData.length < actualTotalCount
    });
  }, [videoData, actualTotalCount]);

  // Cleanup effect for component unmounting
  useEffect(() => {
    return () => {
      // Clean up video player on component unmount
      try {
        if (playerRef.current) {
          playerRef.current.dispose();
          playerRef.current = null;
        }
      } catch (error) {
        console.warn("Error disposing video player on unmount:", error);
      }

      // Clear any remaining intervals
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, []);

  // Debug log for video counts (no API calls)
  useEffect(() => {
    console.log("Video Count Debug:", {
      videoDataLength: videoData?.length || 0,
      totalNumberOfRecords,
      totalVideos,
      globalPosition: calculateGlobalPosition().currentPosition,
      totalCount: calculateGlobalPosition().totalInSearch,
      videoId,
      currentPage,
      totalPages,
      totalRecords
    });
  }, [videoData?.length, totalNumberOfRecords, totalVideos, videoId, calculateGlobalPosition, currentPage, totalPages, totalRecords]);

  // Remove all localStorage monitoring since we're using Redux data only
  // Monitor Redux pagination changes and update state accordingly
  useEffect(() => {
    console.log("🔄 Using Redux pagination for navigation - no localStorage dependencies");
    console.log("📊 Redux pagination state:", {
      currentPage,
      totalPages,
      totalRecords,
      currentVideoIndex
    });
  }, [currentPage, totalPages, totalRecords, currentVideoIndex]);

  // Add debug functions to window for easy access
  useEffect(() => {
    if (typeof window !== 'undefined') {
      // Add AI feedback debug function
      window.debugAiFeedback = () => {
        console.log("🔍 AI Feedback Debug Information:");
        console.log("📊 Current state:", {
          url: url,
          videoId: videoId,
          videoTagList: videoTagList,
          aiFeedbackState: aiFeedbackState,
          effectiveAiFeedbackState: effectiveAiFeedbackState,
          AI_FEEDBACK_CREATED: AI_FEEDBACK_CREATED,
          isGetAiFeedbackButtonDisabled: isGetAiFeedbackButtonDisabled,
          exclusiveFeaturesEnabled: localStorage.getItem("exclusiveFeaturesEnabled"),
          jwtToken: jwtToken ? "Present" : "Missing"
        });

        console.log("🔗 URL Sources:", {
          currentUrl: url,
          localStorageUrl: localStorage.getItem("videoLinkInObjectStore"),
          locationStateUrl: location.state?.videoUrl,
          reviewPostUrl: reviewPost?.game?.[0]?.path,
          dataUrl: data?.game?.[0]?.path
        });

        // Test TagHelper
        try {
          const extractedTags = TagHelper.extractTagNamesFromObjects(videoTagList);
          console.log("🏷️ TagHelper test:", {
            input: videoTagList,
            output: extractedTags
          });
        } catch (error) {
          console.error("❌ TagHelper error:", error);
        }

        // Test API endpoint
        console.log("🔗 API endpoints:", {
          GENERATE_AI_FEEDBACKS: GENERATE_AI_FEEDBACKS,
          GET_AI_FEEDBACK_STATE: GET_AI_FEEDBACK_STATE
        });
      };

      // Add function to manually trigger AI feedback
      window.testAiFeedback = async () => {
        console.log("🧪 Testing AI feedback manually...");
        try {
          await handleGenerateAiFeedbackClick();
        } catch (error) {
          console.error("❌ Manual test failed:", error);
        }
      };

      // Add function to check localStorage
      window.checkLocalStorage = () => {
        console.log("💾 LocalStorage check:");
        console.log("exclusiveFeaturesEnabled:", localStorage.getItem("exclusiveFeaturesEnabled"));
        console.log("latestAiFeedbackState:", localStorage.getItem(`latestAiFeedbackState_${postId}`));
        console.log("latestAiFeedbackState_videoId:", localStorage.getItem(`latestAiFeedbackState_${videoId}`));
      };

      // Add function to manually set URL if missing
      window.setVideoUrl = () => {
        const possibleUrls = [
          localStorage.getItem("videoLinkInObjectStore"),
          location.state?.videoUrl,
          reviewPost?.game?.[0]?.path,
          data?.game?.[0]?.path
        ];

        const validUrl = possibleUrls.find(url => url && url.length > 0);

        if (validUrl) {
          console.log("🔧 Setting video URL:", validUrl);
          localStorage.setItem("videoLinkInObjectStore", validUrl);
          // Remove window.location.reload() to preserve position
          console.log("✅ Video URL set successfully without page reload");
          toast.success("Video URL set successfully");
        } else {
          console.error("❌ No valid URL found in any source");
        }
      };

      // Add function to debug tag extraction
      window.debugTags = () => {
        console.log("🏷️ Tag Debug Function:");
        console.log("Current videoTagList:", videoTagList);
        console.log("Location state videoTags:", location.state?.videoTags);
        console.log("Data tags:", data?.tags);
        console.log("Review post tags:", reviewPost?.tags);

        // Test TagHelper with current data
        TagHelper.debugTagStructure(videoTagList);

        // Test with different possible tag sources
        const possibleTagSources = [
          videoTagList,
          location.state?.videoTags,
          data?.tags,
          reviewPost?.tags
        ];

        possibleTagSources.forEach((source, index) => {
          if (source && source.length > 0) {
            console.log(`🏷️ Testing tag source ${index}:`, source);
            TagHelper.debugTagStructure(source);
          }
        });
      };

      // Add function to debug navigation state
      window.debugNavigation = () => {
        console.log("🧭 Navigation Debug Function:");
        console.log("Current state:", {
          currentPage,
          currentVideoIndex,
          totalRecords,
          actualTotalCount,
          videoId,
          videoDataLength: videoData?.length || 0
        });

        const { currentPosition, totalInSearch } = calculateGlobalPosition();
        console.log("Position calculation:", {
          currentPosition,
          totalInSearch,
          calculation: `Page ${currentPage}, Index ${currentVideoIndex}, Total ${totalInSearch}`
        });

        // Show current videos in Redux
        const currentVideos = env === "standalone"
          ? videoData.filter(video => video.state === "review_requested")
          : videoData;

        console.log("Current videos in Redux:", {
          totalVideos: currentVideos?.length || 0,
          currentVideo: currentVideos?.[currentVideoIndex]?._id,
          nextVideo: currentVideos?.[currentVideoIndex + 1]?._id,
          prevVideo: currentVideos?.[currentVideoIndex - 1]?._id
        });

        // Test navigation boundaries
        console.log("Navigation boundaries:", {
          canGoNext: currentVideoIndex < (currentVideos?.length || 0) - 1,
          canGoPrevious: currentVideoIndex > 0,
          isFirstPage: currentPage === 1,
          isLastPage: currentPage >= Math.ceil(totalInSearch / VIDEO_SEARCH_API_LIMIT)
        });

        // Show expected page for current position
        const expectedPage = Math.ceil(currentPosition / VIDEO_SEARCH_API_LIMIT);
        const expectedIndex = (currentPosition - 1) % VIDEO_SEARCH_API_LIMIT;
        console.log("Expected page calculation:", {
          currentPosition,
          expectedPage,
          expectedIndex,
          matchesCurrent: expectedPage === currentPage && expectedIndex === currentVideoIndex
        });
      };

      // Add function to test navigation logic
      window.testNavigationLogic = () => {
        console.log("🧪 Testing Navigation Logic:");

        const currentVideos = env === "standalone"
          ? videoData.filter(video => video.state === "review_requested")
          : videoData;

        console.log("Current state:", {
          page: currentPage,
          index: currentVideoIndex,
          videosInPage: currentVideos?.length || 0,
          currentVideoId: currentVideos?.[currentVideoIndex]?._id
        });

        // Test next navigation
        const canGoNext = currentVideoIndex < (currentVideos?.length || 0) - 1;
        const nextIndex = currentVideoIndex + 1;
        const nextVideo = currentVideos?.[nextIndex];

        console.log("Next navigation test:", {
          canGoNext,
          nextIndex,
          nextVideoId: nextVideo?._id,
          needsApiCall: !canGoNext,
          reason: canGoNext ? "Same page" : "End of current page"
        });

        // Test previous navigation
        const canGoPrevious = currentVideoIndex > 0;
        const prevIndex = currentVideoIndex - 1;
        const prevVideo = currentVideos?.[prevIndex];

        console.log("Previous navigation test:", {
          canGoPrevious,
          prevIndex,
          prevVideoId: prevVideo?._id,
          needsApiCall: !canGoPrevious,
          reason: canGoPrevious ? "Same page" : "Start of current page"
        });
      };

      window.checkCurrentVideoData = () => {
        const currentVideos = env === "standalone"
          ? videoData.filter(video => video.state === "review_requested")
          : videoData;
        console.log("📊 Current Video Data Status:", {
          totalVideos: currentVideos.length,
          expectedCount: actualTotalCount,
          completionRate: actualTotalCount > 0 ? `${Math.round((currentVideos.length / actualTotalCount) * 100)}%` : "0%",
          currentPosition: calculateGlobalPosition().currentPosition,
          totalInSearch: calculateGlobalPosition().totalInSearch
        });
      };

      // Add CreateFeedback specific debug functions
      window.testCreateFeedbackPagination = () => {
        console.log("🧪 Testing CreateFeedback Pagination (Redux-based):");
        console.log(`📊 Total videos: ${totalRecords || actualTotalCount}`);
        console.log(`📄 Videos per page: ${VIDEO_SEARCH_API_LIMIT}`);
        console.log(`📋 Total pages: ${totalPages}`);
        console.log(`🔢 Current page: ${currentPage}`);
        console.log(`⏭️ Current skip: ${currentPage - 1}`);
        console.log(`📤 API sends: skip=${currentPage - 1}`);
        console.log(`🎯 Current video index: ${currentVideoIndex}`);
        console.log(`📍 Current position: ${calculateGlobalPosition().currentPosition}`);
        console.log(`📊 Redux state:`, {
          currentPage,
          totalPages,
          totalRecords,
          searchTerm,
          sortOption
        });
        console.log(`📊 API data:`, {
          totalNumberOfRecords,
          videoDataLength: videoData?.length || 0,
          actualTotalCount
        });

        // Test all pages
        for (let p = 1; p <= totalPages; p++) {
          const apiSkip = p - 1; // API receives skip = page - 1
          const startVideo = (p - 1) * VIDEO_SEARCH_API_LIMIT + 1;
          const endVideo = Math.min(p * VIDEO_SEARCH_API_LIMIT, totalRecords || actualTotalCount);
          console.log(`📄 Page ${p}: API receives skip=${apiSkip}, videos=${startVideo}-${endVideo}`);
        }
      };

      // Add navigation debug function
      window.debugNavigation = () => {
        console.log("🧪 Navigation Debug (Redux-based):", {
          currentVideoId: videoId,
          currentPage: currentPage,
          currentVideoIndex: currentVideoIndex,
          totalPages: totalPages,
          totalRecords: totalRecords,
          calculatedPosition: calculateGlobalPosition().currentPosition,
          totalInSearch: calculateGlobalPosition().totalInSearch,
          isNavigating: isNavigating
        });
      };

      // Add function to test navigation
      window.testNavigation = (direction) => {
        console.log(`🧪 Testing ${direction} navigation...`);
        if (direction === 'next') {
          handleNextVideo();
        } else if (direction === 'previous') {
          handlePreviousVideo();
        }
      };

      // Add function to reset navigation state
      window.resetNavigation = () => {
        console.log("🔄 Resetting navigation state...");
        goToPage(1);
        setCurrentVideoIndex(0);
        console.log("✅ Navigation state reset");
      };

      // Add function to test dynamic loading
      window.testDynamicLoading = async () => {
        console.log("🧪 Testing dynamic loading...");
        const currentVideos = env === "standalone"
          ? videoData.filter(video => video.state === "review_requested")
          : videoData;

        console.log("Current state:", {
          currentVideos: currentVideos.length,
          totalCount: actualTotalCount,
          currentPosition: calculateGlobalPosition().currentPosition
        });

        // Test loading next page
        console.log("Testing loadNextPageOfVideos...");
        const nextVideos = await loadNextPageOfVideos();
        console.log("Next page result:", nextVideos);

        // Test loading previous page
        console.log("Testing loadPreviousPageOfVideos...");
        const prevVideos = await loadPreviousPageOfVideos();
        console.log("Previous page result:", prevVideos);

        // Test loading missing videos
        console.log("Testing checkAndLoadMissingVideos...");
        await checkAndLoadMissingVideos();
      };

      // Add function to test position calculation
      window.testCreateFeedbackPosition = () => {
        console.log("🧪 Testing CreateFeedback Position (Redux-based):");
        console.log(`📊 Current state:`, {
          currentPage,
          currentVideoIndex,
          totalRecords,
          totalPages,
          videoId
        });

        // Test position calculation
        const calculatedPosition = (currentPage - 1) * VIDEO_SEARCH_API_LIMIT + currentVideoIndex + 1;
        const expectedPosition = (currentPage - 1) * VIDEO_SEARCH_API_LIMIT + currentVideoIndex + 1;

        console.log(`🔍 Position calculation:`, {
          calculatedPosition,
          expectedPosition,
          isCorrect: calculatedPosition === expectedPosition,
          formula: `(${currentPage} - 1) * ${VIDEO_SEARCH_API_LIMIT} + ${currentVideoIndex} + 1 = ${calculatedPosition}`
        });
      };

      // Add function to force load specific page
      window.loadSpecificPage = async (pageNumber) => {
        console.log(`🧪 Loading specific page: ${pageNumber}`);
        const skip = pageNumber - 1; // API receives skip = page - 1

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
              "skip": skip, // Use skip = page - 1 formula
              "limit": VIDEO_SEARCH_API_LIMIT
            })
          });

          if (response.ok) {
            const data = await response.json();
            if (data.code === 200 && data.data && data.data.searchResults) {
              const newVideos = data.data.searchResults;
              console.log(`✅ Loaded ${newVideos.length} videos for page ${pageNumber}`);
              dispatch(updateVideoList({ videos: newVideos }));
              goToPage(pageNumber);
              return newVideos;
            }
          }
        } catch (error) {
          console.error(`Error loading page ${pageNumber}:`, error);
        }

        return null;
      };

      // Add function to manually sync Redux pagination
      window.syncReduxPagination = () => {
        console.log("🔄 Manually syncing Redux pagination state...");
        console.log("Current state:", {
          currentPage,
          totalPages,
          totalRecords,
          apiTotalRecords: totalNumberOfRecords,
          actualTotalCount
        });

        // If we have API data but Redux state is different, we need to update it
        if (totalNumberOfRecords && totalNumberOfRecords !== totalRecords) {
          console.log(`📊 Updating Redux total records from ${totalRecords} to ${totalNumberOfRecords}`);
          // This should be handled by Pending.js, but we can log it here
        }

        console.log("✅ Redux pagination sync check complete");
      };

      // Add function to test position calculation
      window.testPositionCalculation = () => {
        console.log("🧪 Testing Position Calculation:");
        console.log(`📊 Current state:`, {
          currentPage,
          currentVideoIndex,
          totalRecords,
          actualTotalCount,
          VIDEO_SEARCH_API_LIMIT
        });

        const result = calculateGlobalPosition();
        console.log(`📍 Result: ${result.currentPosition}/${result.totalInSearch}`);

        // Test different scenarios
        console.log("🧪 Test scenarios:");

        // Scenario 1: 11 total videos, page 1, index 0
        const test1 = { currentPage: 1, currentVideoIndex: 0, totalCount: 11 };
        const pos1 = (test1.currentPage - 1) * VIDEO_SEARCH_API_LIMIT + test1.currentVideoIndex + 1;
        console.log(`  Page 1, Index 0: ${pos1}/11`);

        // Scenario 2: 11 total videos, page 2, index 0
        const test2 = { currentPage: 2, currentVideoIndex: 0, totalCount: 11 };
        const pos2 = (test2.currentPage - 1) * VIDEO_SEARCH_API_LIMIT + test2.currentVideoIndex + 1;
        console.log(`  Page 2, Index 0: ${pos2}/11`);

        // Scenario 3: 11 total videos, page 2, index 1
        const test3 = { currentPage: 2, currentVideoIndex: 1, totalCount: 11 };
        const pos3 = (test3.currentPage - 1) * VIDEO_SEARCH_API_LIMIT + test3.currentVideoIndex + 1;
        console.log(`  Page 2, Index 1: ${pos3}/11`);
      };

      // Add function to test page navigation specifically
      window.testPageNavigation = async (direction) => {
        console.log(`🧪 Testing ${direction} page navigation...`);
        console.log("Current state before navigation:", {
          currentPage,
          currentVideoIndex,
          totalRecords,
          videoDataLength: videoData?.length || 0
        });

        // Simulate the navigation logic
        const currentVideos = env === "standalone"
          ? videoData.filter(video => video.state === "review_requested")
          : videoData;

        if (direction === 'next') {
          if (currentVideoIndex < (currentVideos?.length || 0) - 1) {
            console.log("✅ Same page navigation - no API call needed");
            const newIndex = currentVideoIndex + 1;
            const globalPosition = ((currentPage - 1) * VIDEO_SEARCH_API_LIMIT) + newIndex + 1;
            console.log(`📍 Would navigate to: Page ${currentPage}, Index ${newIndex}, Position ${globalPosition}`);
          } else {
            console.log("📡 Would need API call for next page");
            const newPage = currentPage + 1;
            const globalPosition = ((newPage - 1) * VIDEO_SEARCH_API_LIMIT) + 1;
            console.log(`📍 Would navigate to: Page ${newPage}, Index 0, Position ${globalPosition}`);
          }
        } else if (direction === 'previous') {
          if (currentVideoIndex > 0) {
            console.log("✅ Same page navigation - no API call needed");
            const newIndex = currentVideoIndex - 1;
            const globalPosition = ((currentPage - 1) * VIDEO_SEARCH_API_LIMIT) + newIndex + 1;
            console.log(`📍 Would navigate to: Page ${currentPage}, Index ${newIndex}, Position ${globalPosition}`);
          } else {
            console.log("📡 Would need API call for previous page");
            const newPage = currentPage - 1;
            const globalPosition = ((newPage - 1) * VIDEO_SEARCH_API_LIMIT) + VIDEO_SEARCH_API_LIMIT;
            console.log(`📍 Would navigate to: Page ${newPage}, Index ${VIDEO_SEARCH_API_LIMIT - 1}, Position ${globalPosition}`);
          }
        }
      };

      // Add function to check current position and expected position
      window.checkPositionMismatch = () => {
        console.log("🔍 Checking for position mismatch...");
        console.log("Current state:", {
          currentPage,
          currentVideoIndex,
          totalRecords,
          actualTotalCount,
          VIDEO_SEARCH_API_LIMIT
        });

        const { currentPosition, totalInSearch } = calculateGlobalPosition();
        const expectedPosition = ((currentPage - 1) * VIDEO_SEARCH_API_LIMIT) + currentVideoIndex + 1;

        console.log("Position analysis:", {
          displayedPosition: currentPosition,
          expectedPosition,
          isCorrect: currentPosition === expectedPosition,
          difference: currentPosition - expectedPosition
        });

        // Show what should be displayed for each page
        console.log("Expected positions by page:");
        for (let page = 1; page <= Math.ceil(totalInSearch / VIDEO_SEARCH_API_LIMIT); page++) {
          const startPos = (page - 1) * VIDEO_SEARCH_API_LIMIT + 1;
          const endPos = Math.min(page * VIDEO_SEARCH_API_LIMIT, totalInSearch);
          console.log(`  Page ${page}: Positions ${startPos}-${endPos}`);
        }

        if (currentPosition !== expectedPosition) {
          console.error("❌ POSITION MISMATCH DETECTED!");
          console.error(`Expected: ${expectedPosition}, Actual: ${currentPosition}`);
        } else {
          console.log("✅ Position calculation is correct");
        }
      };

      // Add function to debug coach feedback sorting
      window.debugCoachFeedbackSorting = () => {
        console.log("🔍 Coach Feedback Sorting Debug (CreateFeedback):");
        console.log("📋 Current sort config:", {
          "coachManualFeedback": 1,
          "updatedAt": -1,
          "createdAt": -1
        });

        if (!videoData || videoData.length === 0) {
          console.log("📊 No video data available for sorting debug");
          return;
        }

        console.log("📊 Total videos in current data:", videoData.length);

        // Group videos by coachManualFeedback status
        const emptyFeedbackVideos = videoData.filter(video => !video.coachManualFeedback || video.coachManualFeedback.trim() === "");
        const withFeedbackVideos = videoData.filter(video => video.coachManualFeedback && video.coachManualFeedback.trim() !== "");

        console.log("📊 Videos with empty coachManualFeedback:", emptyFeedbackVideos.length);
        console.log("📊 Videos with coachManualFeedback:", withFeedbackVideos.length);

        // Show current video info
        const currentVideo = videoData[currentVideoIndex];
        if (currentVideo) {
          const hasFeedback = currentVideo.coachManualFeedback && currentVideo.coachManualFeedback.trim() !== "";
          console.log("🎬 Current video:", {
            id: currentVideo._id,
            hasFeedback: hasFeedback ? '✅' : '❌',
            feedback: hasFeedback ? `"${currentVideo.coachManualFeedback.substring(0, 50)}..."` : "No feedback",
            updatedAt: new Date(currentVideo.updatedAt).toLocaleString(),
            position: calculateGlobalPosition().currentPosition
          });
        }

        // Show first few videos in each group
        console.log("🎬 First 5 videos with empty feedback:");
        emptyFeedbackVideos.slice(0, 5).forEach((video, index) => {
          console.log(`  ${index + 1}. ${video._id} - Updated: ${new Date(video.updatedAt).toLocaleString()}`);
        });

        console.log("🎬 First 5 videos with feedback (sorted by date):");
        withFeedbackVideos.slice(0, 5).forEach((video, index) => {
          console.log(`  ${index + 1}. ${video._id} - Updated: ${new Date(video.updatedAt).toLocaleString()} - Feedback: "${video.coachManualFeedback.substring(0, 50)}..."`);
        });

        // Show overall order
        console.log("📋 Overall video order (first 10):");
        videoData.slice(0, 10).forEach((video, index) => {
          const hasFeedback = video.coachManualFeedback && video.coachManualFeedback.trim() !== "";
          const feedbackPreview = hasFeedback ? `"${video.coachManualFeedback.substring(0, 30)}..."` : "No feedback";
          console.log(`  ${index + 1}. ${video._id} - ${hasFeedback ? '✅' : '❌'} ${feedbackPreview} - ${new Date(video.updatedAt).toLocaleString()}`);
        });
      };

      // Add function to test position storage and restoration
      window.testPositionStorage = () => {
        console.log("🧪 Testing Position Storage and Restoration:");
        
        // Test storing position
        const testPosition = {
          position: 15,
          page: 2,
          videoIndex: 2,
          videoId: videoId,
          timestamp: Date.now()
        };
        
        console.log("💾 Storing test position:", testPosition);
        localStorage.setItem("pendingReloadPosition", JSON.stringify(testPosition));
        
        console.log("✅ Test position stored in localStorage");
        console.log("🔄 You can now reload the page to test restoration");
      };
      
      // Add function to check stored position
      window.checkStoredPosition = () => {
        console.log("🔍 Checking Stored Position:");
        
        const pendingReloadData = localStorage.getItem("pendingReloadPosition");
        
        if (pendingReloadData) {
          try {
            const reloadData = JSON.parse(pendingReloadData);
            console.log("📊 Stored position data:", reloadData);
            
            const { position, page, videoIndex, videoId: storedVideoId, timestamp } = reloadData;
            const ageInSeconds = Math.round((Date.now() - timestamp) / 1000);
            
            console.log("📈 Position data analysis:", {
              position,
              page,
              videoIndex,
              storedVideoId,
              currentVideoId: videoId,
              ageInSeconds,
              isRecent: ageInSeconds < 30,
              matchesCurrentVideo: storedVideoId === videoId
            });
          } catch (error) {
            console.error("❌ Error parsing stored position:", error);
          }
        } else {
          console.log("❌ No stored position data found");
        }
      };
      
      // Add function to clear stored position
      window.clearStoredPosition = () => {
        console.log("🗑️ Clearing stored position data");
        localStorage.removeItem("pendingReloadPosition");
        console.log("✅ Stored position data cleared");
      };
      
      // Add function to test AI feedback data fetching
      window.testAiFeedbackData = async () => {
        console.log("🧪 Testing AI Feedback Data Fetching:");
        
        if (!jwtToken || !videoId) {
          console.error("❌ Missing JWT token or video ID");
          return;
        }
        
        try {
          console.log("📡 Fetching AI feedback data for video:", videoId);
          const response = await fetchCachedFeedback(jwtToken, videoId);
          
          console.log("📊 AI feedback response:", response);
          
          if (response && response?.code === 200 && 
              response?.data?.aiFeedbackState && 
              response?.data?.feedbacks) {
            
            console.log("✅ AI feedback data available:", {
              aiFeedbackState: response.data.aiFeedbackState,
              feedbacksCount: response.data.feedbacks.length,
              feedbacks: response.data.feedbacks
            });
            
            // Test displaying the data
            setAnnotations(response.data.feedbacks);
            setAiFeedbackState(response.data.aiFeedbackState);
            
            console.log("✅ AI feedback data displayed successfully");
            toast.success("AI feedback data loaded for testing!");
            
          } else {
            console.log("⚠️ No AI feedback data available or incomplete response");
          }
          
        } catch (error) {
          console.error("❌ Error testing AI feedback data:", error);
        }
      };
      
              // Add function to check current AI feedback state
        window.checkAiFeedbackState = () => {
          console.log("🔍 Checking AI Feedback State:");
          
          const currentState = aiFeedbackState;
          const localStorageState = localStorage.getItem(`latestAiFeedbackState_${postId}`);
          const effectiveState = localStorageState || currentState;
          
          console.log("📊 AI Feedback State Analysis:", {
            currentState,
            localStorageState,
            effectiveState,
            isGeneratingFeedback,
            postId,
            videoId
          });
          
          // Check if polling is active
          console.log("📡 Polling Status:", {
            intervalActive: !!intervalRef.current,
            timerInterval: !!timerInterval,
            isPollingActive: isPollingActiveRef.current,
            aiFeedbackFetched: aiFeedbackFetchedRef.current
          });
          
          // Check button state
          console.log("🔘 Button State:", {
            isGetAiFeedbackButtonDisabled,
            exclusiveFeaturesEnabled: localStorage.getItem("exclusiveFeaturesEnabled"),
            effectiveAiFeedbackState: effectiveState,
            AI_FEEDBACK_CREATED
          });
        };
      
              // Add function to manually stop polling
        window.stopAiFeedbackPolling = () => {
          console.log("🛑 Manually stopping AI feedback polling");
          
          if (intervalRef.current) {
            clearInterval(intervalRef.current);
            intervalRef.current = null;
          }
          
          isPollingActiveRef.current = false;
          
          console.log("✅ AI feedback polling stopped");
        };
        
        // Add function to test AI feedback button state for different videos
        window.testAiFeedbackButtonState = (testVideoId) => {
          console.log("🧪 Testing AI Feedback Button State for video:", testVideoId);
          
          const testVideoState = localStorage.getItem(`latestAiFeedbackState_${testVideoId}`);
          const testButtonDisabled = !localStorage.getItem("exclusiveFeaturesEnabled")?.includes('Generate AI Feedback') || 
                                   (testVideoState || "created") !== AI_FEEDBACK_CREATED;
          
          console.log("📊 Test Results:", {
            testVideoId,
            testVideoState: testVideoState || "created",
            testButtonDisabled,
            expectedBehavior: testButtonDisabled ? "Button should be DISABLED" : "Button should be ENABLED"
          });
          
          return {
            videoId: testVideoId,
            aiFeedbackState: testVideoState || "created",
            buttonDisabled: testButtonDisabled
          };
        };
        
        // Add function to test navigation and AI feedback state update
        window.testNavigationAiFeedback = (direction) => {
          console.log(`🧪 Testing ${direction} navigation and AI feedback state update`);
          
          console.log("📊 Current state before navigation:", {
            currentVideoId: videoId,
            currentAiFeedbackState: aiFeedbackState,
            isGeneratingFeedback,
            isGetAiFeedbackButtonDisabled
          });
          
          // Simulate navigation
          if (direction === 'next') {
            handleNextVideo();
          } else if (direction === 'previous') {
            handlePreviousVideo();
          }
          
          console.log("✅ Navigation test initiated - check console for state updates");
        };
        
              // Add comprehensive debug function to check data loading issues
      window.debugDataLoadingIssues = () => {
        console.log("🔍 Comprehensive Data Loading Debug:");
        
        // Check basic requirements
        console.log("📋 Basic Requirements:", {
          jwtToken: !!jwtToken,
          videoId,
          postId,
          videoDataAvailable: !!videoData,
          videoDataLength: videoData?.length || 0
        });
        
        // Check AI feedback state sources
        const localStorageState = localStorage.getItem(`latestAiFeedbackState_${videoId}`);
        const postIdState = localStorage.getItem(`latestAiFeedbackState_${postId}`);
        const videoDataState = videoData?.find(video => video._id === videoId)?.aiFeedbackState;
        
        console.log("📊 AI Feedback State Sources:", {
          localStorageState,
          postIdState,
          videoDataState,
          currentAiFeedbackState: aiFeedbackState,
          effectiveAiFeedbackState: localStorageState || postIdState || videoDataState || "created"
        });
        
        // Check annotations
        console.log("📝 Annotations State:", {
          annotationsCount: annotations.length,
          hasAnnotations: annotations.length > 0,
          aiFeedbackFetched: aiFeedbackFetchedRef.current
        });
        
        // Check button state
        console.log("🔘 Button State:", {
          isGetAiFeedbackButtonDisabled,
          exclusiveFeaturesEnabled: localStorage.getItem("exclusiveFeaturesEnabled"),
          shouldBeEnabled: localStorage.getItem("exclusiveFeaturesEnabled")?.includes('Generate AI Feedback') && 
                         (localStorageState || postIdState || videoDataState || "created") === "created"
        });
        
        // Check polling status
        console.log("📡 Polling Status:", {
          intervalActive: !!intervalRef.current,
          isPollingActive: isPollingActiveRef.current,
          isGeneratingFeedback
        });
        
        // Check video data
        if (videoData && videoData.length > 0) {
          console.log("🎬 Video Data Sample:", {
            currentVideo: videoData.find(video => video._id === videoId),
            firstVideo: videoData[0],
            lastVideo: videoData[videoData.length - 1]
          });
        }
        
        // Check navigation state
        console.log("🧭 Navigation State:", {
          currentPage,
          currentVideoIndex,
          totalRecords,
          isNavigating,
          dataId: data?._id,
          videoId
        });
        
        // Identify potential issues
        const issues = [];
        if (!jwtToken) issues.push("❌ Missing JWT token");
        if (!videoId) issues.push("❌ Missing video ID");
        if (!videoData || videoData.length === 0) issues.push("❌ No video data available");
        if (!localStorageState && !postIdState && !videoDataState) issues.push("⚠️ No AI feedback state found");
        if (aiFeedbackState === "reviewed" && annotations.length === 0) issues.push("⚠️ Reviewed video has no annotations");
        if (data?._id !== videoId) issues.push("⚠️ Data ID doesn't match video ID");
        
        console.log("🚨 Potential Issues:", issues);
        
        return {
          hasIssues: issues.length > 0,
          issues,
          recommendations: issues.map(issue => {
            if (issue.includes("Missing JWT")) return "Check authentication";
            if (issue.includes("Missing video ID")) return "Check navigation";
            if (issue.includes("No video data")) return "Check Redux state";
            if (issue.includes("No AI feedback state")) return "Check localStorage";
            if (issue.includes("Reviewed video has no annotations")) return "Try loading AI feedback data manually";
            if (issue.includes("Data ID doesn't match")) return "Check navigation state";
            return "Unknown issue";
          })
        };
      };
      
      // Add function to check current annotations
      window.checkAnnotations = () => {
        console.log("🔍 Checking Current Annotations:");
        
        console.log("📊 Annotations State:", {
          annotationsCount: annotations.length,
          annotations: annotations,
          videoId: videoId,
          postId: postId
        });
        
        // Check if annotations are being displayed
        const annotationElements = document.querySelectorAll('[data-annotation]');
        console.log("🎯 Annotation Elements in DOM:", annotationElements.length);
        
        // Check feedback list elements
        const feedbackElements = document.querySelectorAll('.feedback-item, [class*="feedback"]');
        console.log("📝 Feedback Elements in DOM:", feedbackElements.length);
      };
      
              // Add function to manually update annotations for testing
        window.testAnnotationUpdate = () => {
          console.log("🧪 Testing Annotation Update:");
          
          const testAnnotation = {
            _id: `test-${Date.now()}`,
            comment: "Test AI feedback annotation",
            timestamp: Date.now(),
            type: "ai_feedback",
            markerDetails: {
              coordinates: { x1: 100, y1: 100, x2: 200, y2: 200 }
            }
          };
          
          console.log("📝 Adding test annotation:", testAnnotation);
          
          // Add test annotation to current annotations
          const updatedAnnotations = [...annotations, testAnnotation];
          setAnnotations(updatedAnnotations);
          
          // Force re-render
          setVideoKey(Date.now());
          
          console.log("✅ Test annotation added, annotations should update");
        };
        
              // Add function to manually trigger AI feedback data loading
      window.forceLoadAiFeedbackData = () => {
        console.log("🔧 Manually forcing AI feedback data load");
        
        if (!jwtToken || !videoId) {
          console.error("❌ Cannot force load: missing JWT token or video ID");
          return;
        }
        
        // Reset fetched flag to allow loading
        aiFeedbackFetchedRef.current = false;
        
        // Force load AI feedback data
        loadExistingAiFeedbackData().then(success => {
          if (success) {
            console.log("✅ AI feedback data loaded successfully");
          } else {
            console.error("❌ Failed to load AI feedback data");
          }
        });
      };
      
      // Add function to fix AI feedback state for current video
      window.fixAiFeedbackState = () => {
        console.log("🔧 Manually fixing AI feedback state for current video");
        
        if (!videoId) {
          console.error("❌ Cannot fix: missing video ID");
          return;
        }
        
        // Get current video data
        const currentVideoData = videoData?.find(video => video._id === videoId);
        const currentAiFeedbackState = currentVideoData?.aiFeedbackState || "created";
        
        console.log("📊 Current video data:", {
          videoId,
          currentAiFeedbackState,
          videoDataAvailable: !!currentVideoData
        });
        
        // Update localStorage
        localStorage.setItem(`latestAiFeedbackState_${videoId}`, currentAiFeedbackState);
        
        // Update component state
        setAiFeedbackState(currentAiFeedbackState);
        setIsGeneratingFeedback(currentAiFeedbackState === AI_FEEDBACK_REVIEW_REQUESTED);
        
        // Clear annotations if not reviewed
        if (currentAiFeedbackState !== AI_FEEDBACK_REVIEWED) {
          setAnnotations([]);
        }
        
        // Reset fetched flag
        aiFeedbackFetchedRef.current = false;
        
        console.log("✅ AI feedback state fixed for current video");
        
        // Load AI feedback data if reviewed
        if (currentAiFeedbackState === AI_FEEDBACK_REVIEWED) {
          setTimeout(() => {
            loadExistingAiFeedbackData(0, videoId);
          }, 200);
        }
      };
      
      // Add function to debug AI feedback data structure
      window.debugAiFeedbackData = async () => {
        console.log("🔍 Debugging AI Feedback Data Structure:");
        
        if (!jwtToken || !videoId) {
          console.error("❌ Missing JWT token or video ID");
          return;
        }
        
        try {
          console.log("📡 Fetching AI feedback data...");
          const response = await fetchCachedFeedback(jwtToken, videoId);
          
          console.log("📊 Full response:", response);
          
          if (response && response?.code === 200) {
            console.log("✅ Response code is 200");
            
            if (response?.data) {
              console.log("✅ Data object exists:", response.data);
              
              if (response?.data?.aiFeedbackState) {
                console.log("✅ AI feedback state:", response.data.aiFeedbackState);
              } else {
                console.warn("⚠️ No aiFeedbackState in data");
              }
              
              if (response?.data?.feedbacks) {
                console.log("✅ Feedbacks array exists:", response.data.feedbacks);
                console.log("📋 Feedbacks length:", response.data.feedbacks.length);
                console.log("📋 Feedbacks structure:", response.data.feedbacks);
                
                // Test setting annotations
                console.log("🔄 Testing setAnnotations with fetched data...");
                setAnnotations(response.data.feedbacks);
                setAiFeedbackState(response.data.aiFeedbackState);
                
                // Force re-render
                setVideoKey(Date.now());
                
                console.log("✅ Annotations should be updated with AI feedback data");
                
              } else {
                console.warn("⚠️ No feedbacks array in data");
              }
            } else {
              console.warn("⚠️ No data object in response");
            }
          } else {
            console.warn("⚠️ Response code is not 200:", response?.code);
          }
          
        } catch (error) {
          console.error("❌ Error debugging AI feedback data:", error);
        }
      };
    }
  }, [videoData, env, actualTotalCount, currentPage, currentVideoIndex, totalRecords, totalPages, isNavigating, videoId, calculateGlobalPosition, handleNextVideo, handlePreviousVideo, loadNextPageOfVideos, loadPreviousPageOfVideos, checkAndLoadMissingVideos, jwtToken, userId, dispatch, goToPage, totalNumberOfRecords]);

  // Remove localStorage restoration - use Redux data only
  useEffect(() => {
    // Use current video data from Redux
    const currentVideos = env === "standalone"
      ? videoData.filter(video => video.state === "review_requested")
      : videoData;

    console.log("🔍 Using Redux data for video list...");
    console.log("videos found:", currentVideos.length);
    console.log("total count:", actualTotalCount);

    if (currentVideos.length > 0) {
      setTotalVideos(actualTotalCount);
      console.log(`✅ Using video list from Redux: ${currentVideos.length} videos, total count: ${actualTotalCount}`);

      // Debug: Show first few video IDs
      console.log("🎬 First 5 video IDs:", currentVideos.slice(0, 5).map(v => v._id));
      console.log("🎬 Last 5 video IDs:", currentVideos.slice(-5).map(v => v._id));
    } else {
      console.log("⚠️ No video data available from Redux");
    }
  }, [videoData, env, actualTotalCount]);

  // Load video data on mount if not available in Redux (for page reloads)
  useEffect(() => {
    const loadVideoDataOnMount = async () => {
      if (!jwtToken || !userId || env === "standalone") return;

      // Check if we need to load data (either no data or different page)
      const needsDataLoad = !videoData || videoData.length === 0;

      if (needsDataLoad) {
        console.log("📡 Loading video data on mount (page reload)...");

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
              console.log(`✅ Loaded ${videos.length} videos on mount for page ${currentPage}`);

              // Update Redux with the loaded data
              dispatch(updateVideoList({ videos }));

              // Find the current video in the loaded data
              const currentVideo = videos.find(video => video._id === videoId);
              if (currentVideo) {
                console.log(`✅ Found current video in loaded data: ${currentVideo._id}`);
                setData(currentVideo);

                // Set the correct video index
                const videoIndex = videos.findIndex(video => video._id === videoId);
                setCurrentVideoIndex(videoIndex >= 0 ? videoIndex : 0);
              } else {
                console.warn(`⚠️ Current video ${videoId} not found in loaded data`);
              }
            }
          }
        } catch (error) {
          console.error("Error loading video data on mount:", error);
        }
      } else {
        console.log("📊 Using existing Redux data:", {
          videoDataLength: videoData?.length || 0,
          totalNumberOfRecords: totalNumberOfRecords || 0,
          env: env
        });
      }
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

      console.log(`📊 Updated video list from Redux: ${filteredVideos.length} videos, total count: ${actualTotalCount}`);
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
        console.log("✅ Found video in Redux data:", videoFromRedux._id);
        setData(videoFromRedux);

        // Set the correct video index
        const videoIndex = currentVideos.findIndex(video => video._id === videoId);
        setCurrentVideoIndex(videoIndex >= 0 ? videoIndex : 0);

        // Initialize navigation state immediately
        initializeNavigationState();
      } else {
        // Fallback to localStorage for page reloads
        console.log("🔄 Video not found in Redux, checking localStorage...");
        const reviewPostId = localStorage.getItem('reviewPostId');
        const reviewPost = JSON.parse(localStorage.getItem(`${reviewPostId}_reviewPost`));

        if (reviewPost && reviewPost._id === videoId) {
          console.log("✅ Found video in localStorage:", reviewPost._id);
          setData(reviewPost);

          // Initialize navigation state immediately
          initializeNavigationState();
        } else {
          console.warn("⚠️ Video not found in Redux or localStorage:", videoId);
        }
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
      console.log("🔄 Video data changed, initializing navigation state");
      console.log("📊 Video data debug:", {
        videoDataLength: videoData.length,
        videoId,
        currentPage,
        totalRecords,
        videoIds: videoData.map(v => v._id)
      });
      initializeNavigationState();
    } else {
      console.log("⚠️ No video data available in Redux");
    }
  }, [videoData, initializeNavigationState]);

  // Enhanced thumbnail loading with page reload support
  useEffect(() => {
    const loadThumbnail = async () => {
      if (!data?._id || !jwtToken || env === "standalone") return;

      const reviewPostId = data._id;
      const tnPath = data.game?.[0]?.tnPath;

      console.log("🖼️ Loading thumbnail for video:", reviewPostId, "with tnPath:", tnPath);

      // Strategy 1: Check Redux state cache first
      if (videoThumbnails[reviewPostId]) {
        console.log("🚀 Using cached thumbnail for:", reviewPostId);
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
          console.log("🖼️ Fetching thumbnail for video:", reviewPostId);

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

          // Store in Redux state
          setVideoThumbnails((prev) => ({
            ...prev,
            [reviewPostId]: thumbnailUrl,
          }));

          console.log("✅ Thumbnail loaded and cached:", thumbnailUrl);
          setVideoKey(`video-${new Date().getTime()}`);

        } catch (error) {
          console.log("❌ Error fetching thumbnail:", error);
          // Keep the fallback thumbnail
        } finally {
          setThumbnailLoading(prev => ({ ...prev, [reviewPostId]: false }));
        }
      } else {
        console.warn("⚠️ No tnPath available for video:", reviewPostId);
        setThumbnailLoading(prev => ({ ...prev, [reviewPostId]: false }));
      }
    };

    // Load thumbnail immediately when component mounts or data changes
    loadThumbnail();
  }, [data?._id, jwtToken, env, videoThumbnails]); // Only depend on essential values

  // Enhanced video content loading with page reload support
  useEffect(() => {
    console.log("🎬 Video content loading triggered for videoId:", videoId);
    console.log("ai feedback state is", isGeneratingFeedback);

    const fetchData = async () => {
      try {
        // Use video URL from Redux state or navigation state
        const videoUrl = data?.game?.[0]?.path || url;
        if (!videoUrl) {
          console.error("❌ No video URL available for videoId:", videoId);
          console.log("📊 Available data:", { data: data?.game?.[0]?.path, url });
          return;
        }

        console.log("🎬 Fetching video from URL:", videoUrl);
        dispatch(isStarted_GetFetchVideoContent());

        const response = await fetch(videoUrl);
        if (!response.ok) throw new Error(`Failed to fetch video: ${response.status} ${response.statusText}`);
        const responseBlob = await response.blob();

        const videoUrlBlob = URL.createObjectURL(responseBlob);
        console.log("✅ Video loaded successfully:", videoUrlBlob);
        dispatch(success_GetFetchVideoContent(videoUrlBlob));
        setVideoLoaded(true);
      }
      catch (error) {
        console.error('❌ Error fetching video:', error);
        dispatch(error_GetFetchVideoContent(error.message || 'Error while fetching video'));
      }
      finally {
        setLoading(false);
      }
    };

    // Only fetch if we have a videoId and data
    if (videoId && (data || url)) {
      fetchData();
    } else {
      console.log("⏳ Waiting for video data before loading video content...");
    }
  }, [videoId, dispatch, jwtToken, data, url, isGeneratingFeedback]);

  const handlePopUpClose = () => {
    console.log("in pop up close");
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
        
        console.log("💾 Storing position before reload:", {
          currentPosition,
          currentPage,
          currentVideoIndex,
          videoId
        });
        
        // Store position data in localStorage
        localStorage.setItem("pendingReloadPosition", JSON.stringify({
          position: currentPosition,
          page: currentPage,
          videoIndex: currentVideoIndex,
          videoId: videoId,
          timestamp: Date.now()
        }));

        // Reload the page to update sorting order
        console.log("🔄 Reloading page after clearing feedbacks to update sorting order");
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
        
        console.log("💾 Storing position before reload:", {
          currentPosition,
          currentPage,
          currentVideoIndex,
          videoId
        });
        
        // Store position data in localStorage
        localStorage.setItem("pendingReloadPosition", JSON.stringify({
          position: currentPosition,
          page: currentPage,
          videoIndex: currentVideoIndex,
          videoId: videoId,
          timestamp: Date.now()
        }));

        // Reload the page to update sorting order
        console.log("🔄 Reloading page after loading cached feedbacks to update sorting order");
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
        } else {
          console.warn("⚠️ Video player not ready, using default time 0");
        }
      } catch (error) {
        console.warn("⚠️ Error getting current time:", error);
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
      } catch (error) {
        console.warn("⚠️ Error adding markers to player:", error);
      }
    } catch (error) {
      console.error("Error saving annotation:", error);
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
      console.error("Error while submitting feedback:", error);
      toast.error(error.message || "Error while submitting feedback");
    } finally {
      setIsSaving(false); // Hide loader when done
    }
  };

  const backNavigation = () => {
    // Clear any component state when going back - no localStorage needed
    console.log("🧹 Clearing component state for fresh navigation");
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
      console.error("Error while submitting feedback:", error);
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
      } else {
        console.warn("⚠️ No video player available to pause");
      }
    } catch (error) {
      console.error("Error in handlePauseVideo:", error);
    }
  };

  const handlePlayVideo = () => {
    // Pause any playing audio
    document.querySelectorAll('audio').forEach(audio => {
      audio.pause();
    });
    setPlayingAudioId(null);

    try {
      if (playerRef?.current && typeof playerRef.current.play === 'function') {
        playerRef.current.play().catch((error) => {
          console.error("Error playing video:", error);
        });
        setIsPaused(false);
      } else {
        console.warn("⚠️ Video player not ready or play method not available");
      }
    } catch (error) {
      console.error("Error in handlePlayVideo:", error);
    }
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
      console.error("Error updating comment:", error);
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
      } catch (error) {
        console.warn("⚠️ Error updating markers:", error);
      }

      // Save to backend
      await saveFeedback(updatedAnnotations);

      toast.success("Comment deleted successfully");
    } catch (error) {
      console.error("Error deleting comment:", error);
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
          console.error("Error accessing microphone:", error);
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
      console.log("Success:", responseData);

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
      console.error("Download error:", error);
      toast.error("Failed to download report.");
    } finally {
      setIsDownloading(false);
    }
  };


  const handleGenerateAiFeedbackClick = async () => {
    console.log("🔍 AI Feedback Debug - Starting function");
    console.log("📊 Current state:", {
      url: url,
      videoId: videoId,
      videoTagList: videoTagList,
      effectiveAiFeedbackState: effectiveAiFeedbackState,
      AI_FEEDBACK_CREATED: AI_FEEDBACK_CREATED,
      isGetAiFeedbackButtonDisabled: isGetAiFeedbackButtonDisabled
    });

    // Debug tag structure first
    console.log("🏷️ Tag Structure Analysis:");
    TagHelper.debugTagStructure(videoTagList);

    let extractedVideoTags = TagHelper.extractTagNamesFromObjects(videoTagList);
    console.log("🏷️ Extracted video tags:", extractedVideoTags);

    if (!(url?.length > 0 && extractedVideoTags.length > 0
      && videoId.length > 0)) {
      console.log("❌ Validation failed:", {
        urlLength: url?.length,
        extractedVideoTagsLength: extractedVideoTags.length,
        videoIdLength: videoId.length
      });
      toast.error("Missing required data: URL, video tags, or video ID");
      return;
    }

    try {
      console.log("🔍 Checking AI feedback state:", effectiveAiFeedbackState);
      if (effectiveAiFeedbackState === AI_FEEDBACK_CREATED) {
        console.log("✅ Starting AI feedback generation");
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

        console.log("📡 API call details:", {
          apiUrl: apiUrl,
          params: aiFeedbackParams,
          jwtToken: jwtToken ? "Present" : "Missing"
        });

        if (stringifiedAiFeedbackParams.length === 0) {
          console.log("❌ Stringification error");
          throw new Error("Stringification error");
        }

        const res = await axios.post(apiUrl, stringifiedAiFeedbackParams, {
          headers: {
            "Authorization": `Bearer ${jwtToken}`,
            'Content-Type': 'application/json'
          }
        });

        console.log("📡 API response:", res?.data);

        if (res?.data?.code === 200) {
          console.log("✅ AI feedback job triggered successfully", res.data);
          setAiFeedbackState(AI_FEEDBACK_REVIEW_REQUESTED);
          toast.success("AI feedback generation started!");
        }
        else {
          console.log("❌ API response error:", res?.data);
          toast.error("Unable to call AI for feedbacks");
          setIsGeneratingFeedback(false);
          setAiFeedbackState(aiFeedbackStateFromParent);
          throw new Error(res.data.message);
        }
      }
      else {
        console.log("⚠️ AI feedback already in progress or completed:", effectiveAiFeedbackState);
        toast.error("AI feedback are generating or has been generated");
      }
    }
    catch (error) {
      console.error("❌ Error in handleGenerateAiFeedbackClick:", error);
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
      console.error(error);
      throw error;
    });
  };

  // Function to load existing AI feedback data for a video with retry logic
  const loadExistingAiFeedbackData = async (retryCount = 0, targetVideoId = null) => {
    const maxRetries = 3;
    
    // Use provided targetVideoId or current videoId
    const videoIdToLoad = targetVideoId || videoId;
    
    if (!jwtToken || !videoIdToLoad) {
      console.log("❌ Missing JWT token or video ID for loading AI feedback data");
      console.log("📊 Debug info:", { jwtToken: !!jwtToken, videoIdToLoad, currentVideoId: videoId, postId });
      return false;
    }
    
    // Allow loading data for different video (for navigation scenarios)
    // Only warn if it's a significant mismatch
    if (videoIdToLoad !== videoId) {
      console.log("🔄 Loading AI feedback data for different video (navigation scenario):", {
        targetVideoId: videoIdToLoad,
        currentVideoId: videoId
      });
    }
    
    try {
      console.log(`📡 Loading existing AI feedback data for video: ${videoIdToLoad} (attempt ${retryCount + 1}/${maxRetries + 1})`);
      console.log(`🎯 Current video ID: ${videoId}, Loading for: ${videoIdToLoad}`);
      
      const response = await fetchCachedFeedback(jwtToken, videoIdToLoad);
      
      console.log("🔍 AI feedback response:", response);
      
      if (response && response?.code === 200 && 
          response?.data?.aiFeedbackState && 
          response?.data?.feedbacks) {
        
        // Check if response is for the current video (allow for navigation scenarios)
        if (response.data.videoId && response.data.videoId !== videoIdToLoad) {
          console.warn("⚠️ Response contains data for different video:", {
            responseVideoId: response.data.videoId,
            targetVideoId: videoIdToLoad,
            currentVideoId: videoId
          });
          // Don't return false, just log the warning
        }
        
        console.log("📊 Existing AI feedback data loaded:", response.data);
        console.log("📋 Feedbacks count:", response.data.feedbacks.length);
        console.log("✅ Verified data is for current video:", videoId);
        
        // Update annotations with existing AI feedback
        setAnnotations(response.data.feedbacks);
        setAiFeedbackState(response.data.aiFeedbackState);
        
        // Mark as fetched to prevent duplicate calls
        aiFeedbackFetchedRef.current = true;
        
        console.log("✅ Existing AI feedback data loaded and displayed successfully");
        return true;
      } else {
        console.warn("⚠️ No existing AI feedback data found for video:", videoIdToLoad);
        console.warn("⚠️ Response structure:", response);
        
        // Clear any old annotations that might be from previous video
        if (annotations.length > 0) {
          console.log("🧹 Clearing old annotations from previous video");
          setAnnotations([]);
        }
        
        // Retry if we haven't exceeded max retries
        if (retryCount < maxRetries) {
          console.log(`🔄 Retrying AI feedback data load (${retryCount + 1}/${maxRetries})...`);
          setTimeout(() => {
            loadExistingAiFeedbackData(retryCount + 1, videoIdToLoad);
          }, 1000 * (retryCount + 1)); // Exponential backoff
          return false;
        } else {
          console.error("❌ Failed to load AI feedback data after all retries");
          return false;
        }
      }
    } catch (error) {
      console.error("❌ Error loading existing AI feedback data:", error);
      
      // Retry on error if we haven't exceeded max retries
      if (retryCount < maxRetries) {
        console.log(`🔄 Retrying AI feedback data load after error (${retryCount + 1}/${maxRetries})...`);
        setTimeout(() => {
          loadExistingAiFeedbackData(retryCount + 1, videoIdToLoad);
        }, 1000 * (retryCount + 1)); // Exponential backoff
        return false;
      } else {
        console.error("❌ Failed to load AI feedback data after all retries due to errors");
        return false;
      }
    }
  };

  const startPollingAiFeedbackState = async () => {
    // Prevent duplicate polling
    if (isPollingActiveRef.current) {
      console.log("⚠️ Polling already active, skipping duplicate call");
      return;
    }
    
    console.log("🔄 Starting AI feedback polling...");
    isPollingActiveRef.current = true;
    
    intervalRef.current = setInterval(async () => {
      try {
        console.log("📡 Polling AI feedback state...");
        const latestAiFeedbackState = await getAiFeedbackState();
        localStorage.setItem(`latestAiFeedbackState_${postId}`, latestAiFeedbackState);
        setAiFeedbackState(latestAiFeedbackState);

        if (latestAiFeedbackState === AI_FEEDBACK_REVIEWED) {
          clearInterval(intervalRef.current);
          setIsGeneratingFeedback(false);
          setIsPaused(false);
          setDrawing(false);
          isPollingActiveRef.current = false; // Reset polling flag
          
          console.log("✅ AI feedback generation completed - checking if data already available");
          
          // Check if we already have AI feedback data or already fetched it
          const hasAiFeedbackData = annotations && annotations.length > 0 && 
                                   annotations.some(annotation => annotation.type === 'ai_feedback' || annotation.isAI);
          
          if (hasAiFeedbackData || aiFeedbackFetchedRef.current) {
            console.log("📊 AI feedback data already available or fetched, skipping API call");
            console.log("📋 Current annotations count:", annotations.length);
            console.log("📋 Already fetched:", aiFeedbackFetchedRef.current);
            return; // Skip API call if we already have data or fetched it
          }
          
          // Fetch the AI feedback data only if we don't have it
          console.log("📡 Fetching AI feedback data...");
          try {
            const response = await fetchCachedFeedback(jwtToken, videoId);
            
            console.log("🔍 AI feedback response:", response);
            
            if (response && response?.code === 200 && 
                response?.data?.aiFeedbackState && 
                response?.data?.feedbacks) {
              
              console.log("📊 AI feedback data fetched successfully:", response.data);
              console.log("📋 Feedbacks array:", response.data.feedbacks);
              console.log("📋 Feedbacks length:", response.data.feedbacks.length);
              
              // Update the annotations with AI feedback
              console.log("🔄 Setting annotations with AI feedback data...");
              setAnnotations(response.data.feedbacks);
              setAiFeedbackState(response.data.aiFeedbackState);
              
              // Mark as fetched to prevent future calls
              aiFeedbackFetchedRef.current = true;
              
              // Force re-render by updating video key
              setVideoKey(Date.now());
              
              // Remove toast message
              // toast.success("AI feedback generated and loaded successfully!");
              
              console.log("✅ AI feedback data displayed without page reload");
              console.log("✅ Annotations should now be updated with AI feedback");
              
            } else {
              console.warn("⚠️ AI feedback completed but no data returned");
              console.warn("⚠️ Response structure:", response);
              // Remove toast message
              // toast.success("AI feedback generation completed!");
            }
          } catch (fetchError) {
            console.error("❌ Error fetching AI feedback data:", fetchError);
            // Remove toast message
            // toast.success("AI feedback generation completed!");
          }
        }

      }
      catch (ex) {
        console.error("❌ Error in AI feedback polling:", ex);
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
  console.log("🎯 Current State:", {
    currentVideosLength: currentVideos.length,
    totalVideos,
    totalNumberOfRecords,
    actualTotalCount,
    globalPosition: calculateGlobalPosition().currentPosition,
    totalCount: calculateGlobalPosition().totalInSearch,
    videoId,
    datasetComplete: currentVideos.length > 0
  });

  // Additional debug logging for position validation
  useEffect(() => {
    console.log("🔍 Position Validation Debug:", {
      currentPage,
      currentVideoIndex,
      calculatedPosition: (currentPage - 1) * VIDEO_SEARCH_API_LIMIT + currentVideoIndex + 1,
      totalCount: totalRecords || actualTotalCount,
      videoId
    });

    // Run test calculations to verify logic
    console.log("🧪 Testing Position Calculations:");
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

      console.log(`📊 Test: Page ${page}, Index ${indexInPage} → Expected: ${expectedGlobalPosition}, Calculated: ${calculatedGlobalPosition}, Skip: ${skip} ${isCorrect ? '✅' : '❌'}`);
    });
  }, [videoId, currentPage, currentVideoIndex, totalRecords, actualTotalCount]);

  // Function to handle video click from Pending.js - Redux only
  const handleVideoClickFromPending = useCallback((clickedVideo, pageContext) => {
    console.log("🎯 Video clicked from Pending.js:", clickedVideo._id);
    console.log("📄 Page context:", pageContext);

    // Find the video in current Redux data and set the correct page
    if (pageContext && pageContext.currentPage) {
      console.log(`📄 Navigating to page ${pageContext.currentPage} for video ${clickedVideo._id}`);
      goToPage(pageContext.currentPage);

      // Find video index in the page
      const videoIndex = pageContext.currentIndex || 0;
      setCurrentVideoIndex(videoIndex);

      console.log(`📍 Set navigation state: Page ${pageContext.currentPage}, Index ${videoIndex}`);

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
      console.log("📡 No video data in Redux, loading from API");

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
              console.log(`✅ Loaded ${videos.length} videos for page ${currentPage}`);
              dispatch(updateVideoList({ videos }));
            }
          }
        } catch (error) {
          console.error("Error loading video data:", error);
        }
      };

      loadVideoData();
    }
  }, [videoData, jwtToken, userId, env, currentPage, dispatch]);

  // Initialize navigation state when videoData changes
  useEffect(() => {
    if (videoData && videoData.length > 0) {
      console.log("🔄 Video data changed, initializing navigation state");
      console.log("📊 Video data debug:", {
        videoDataLength: videoData.length,
        videoId,
        currentPage,
        totalRecords,
        videoIds: videoData.map(v => v._id)
      });
      initializeNavigationState();
    } else {
      console.log("⚠️ No video data available in Redux");
    }
  }, [videoData, initializeNavigationState]);

  // AI Feedback state management using localStorage
  useEffect(() => {
    localStorage.setItem(`latestAiFeedbackState_${postId}`, aiFeedbackState);

    if (aiFeedbackState === AI_FEEDBACK_REVIEW_REQUESTED) {
      try {
        startPollingAiFeedbackState();
      }
      catch (pollingError) {
        console.error("Polling error:", pollingError);
      }
    }

    // Cleanup function to stop polling when component unmounts or aiFeedbackState changes
    return () => {
      if (intervalRef.current) {
        console.log("🧹 Cleaning up AI feedback polling on unmount");
        clearInterval(intervalRef.current);
        isPollingActiveRef.current = false;
      }
    };
  }, [aiFeedbackState]);

  // Debug URL and video data on component mount
  useEffect(() => {
    console.log("🔍 URL Debug on mount:", {
      url: url,
      videoLinkInObjectStore: localStorage.getItem("videoLinkInObjectStore"),
      locationStateVideoUrl: location.state?.videoUrl,
      videoId: videoId,
      postId: postId,
      reviewPost: reviewPost?.game?.[0]?.path
    });

    // If URL is still null, try to get it from reviewPost
    if (!url && reviewPost?.game?.[0]?.path) {
      console.log("🔄 Setting URL from reviewPost:", reviewPost.game[0].path);
      localStorage.setItem("videoLinkInObjectStore", reviewPost.game[0].path);
    }
  }, [url, videoId, postId, reviewPost]);

  // Initialize global position when component loads
  useEffect(() => {
    if (currentPage && currentVideoIndex >= 0) {
      const initialPosition = ((currentPage - 1) * VIDEO_SEARCH_API_LIMIT) + currentVideoIndex + 1;
      console.log(`📍 Initializing global position: ${initialPosition} (Page: ${currentPage}, Index: ${currentVideoIndex})`);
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
            console.log("🔄 Restoring position after reload:", reloadData);
            
            // Set the page and video index
            if (page && page !== currentPage) {
              console.log(`📄 Restoring page from ${currentPage} to ${page}`);
              goToPage(page);
            }
            
            if (videoIndex !== undefined && videoIndex !== currentVideoIndex) {
              console.log(`📍 Restoring video index from ${currentVideoIndex} to ${videoIndex}`);
              setCurrentVideoIndex(videoIndex);
            }
            
            // Set global position
            if (position) {
              console.log(`🎯 Restoring global position to ${position}`);
              setCurrentGlobalPosition(position);
            }
            
            // Clear the stored data
            localStorage.removeItem("pendingReloadPosition");
            
            console.log("✅ Position restored successfully after reload");
          } else {
            console.log("⏰ Reload data is too old or video ID doesn't match, clearing stored data");
            localStorage.removeItem("pendingReloadPosition");
          }
        } catch (error) {
          console.error("❌ Error restoring position after reload:", error);
          localStorage.removeItem("pendingReloadPosition");
        }
      }
    };
    
    // Only run this effect once when component mounts
    restorePositionAfterReload();
  }, []); // Empty dependency array - only run once on mount

  // Add useEffect to monitor annotation changes
  useEffect(() => {
    console.log("📊 Annotations updated:", {
      annotationsCount: annotations.length,
      annotations: annotations,
      videoId: videoId
    });
  }, [annotations, videoId]);
  
  // Reset AI feedback fetched flag when video changes
  useEffect(() => {
    console.log("🔄 Video changed, resetting AI feedback fetched flag");
    aiFeedbackFetchedRef.current = false;
  }, [videoId]);
  
  // Clear annotations immediately when video changes
  useEffect(() => {
    if (videoId) {
      console.log("🔄 Video changed, clearing annotations immediately");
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
        console.log("🔄 Updating video URL for new video:", newVideoData.game[0].path);
        localStorage.setItem("videoLinkInObjectStore", newVideoData.game[0].path);
      }
    }
  }, [videoId, videoData]);
  
  // Update AI feedback state when video changes (only for initial load, not navigation)
  useEffect(() => {
    if (!videoId) {
      console.log("⚠️ No videoId available, skipping AI feedback state update");
      return;
    }
    
    // Only run this effect for initial page load, not for navigation
    // Navigation is handled by navigateToSpecificVideo function
    const isInitialLoad = !data || data._id !== videoId;
    
    if (!isInitialLoad) {
      console.log("🔄 Skipping AI feedback state update - this is navigation, not initial load");
      return;
    }
    
    console.log("🔄 Video changed (initial load), updating AI feedback state for new video");
    
    // Clear any existing annotations from previous video immediately
    if (annotations.length > 0) {
      console.log("🧹 Clearing annotations from previous video");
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
        console.log("📊 Using AI feedback state from video data:", newVideoAiFeedbackState);
      } else {
        newVideoAiFeedbackState = "created"; // Default fallback
        console.log("📊 Using default AI feedback state: created");
      }
    }
    
    console.log("📊 AI feedback state for new video:", {
      videoId,
      postId,
      newVideoAiFeedbackState,
      currentAiFeedbackState: aiFeedbackState,
      videoDataAvailable: !!videoData,
      videoDataLength: videoData?.length || 0
    });
    
    // Update the AI feedback state for the new video
    setAiFeedbackState(newVideoAiFeedbackState);
    
    // Reset generating feedback state for new video
    setIsGeneratingFeedback(newVideoAiFeedbackState === AI_FEEDBACK_REVIEW_REQUESTED);
    
    // Load existing AI feedback data for the new video if it has been reviewed
    if (newVideoAiFeedbackState === AI_FEEDBACK_REVIEWED) {
      console.log("📡 Loading existing AI feedback data for new video");
      // Add a small delay to ensure component is ready
      setTimeout(() => {
        loadExistingAiFeedbackData(0, videoId); // Explicitly pass current videoId
      }, 200);
    } else {
      // Clear any old AI feedback state if video doesn't have reviewed feedback
      console.log("🧹 Clearing AI feedback state for video without reviewed feedback");
      setAiFeedbackState("created");
      setIsGeneratingFeedback(false);
    }
    
    console.log("✅ AI feedback state updated for new video");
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
            {/* Initial loading state - shows immediately */}
            {loading && !data && (
              <div className={styles.initial_loader}>
                <div className={styles.initial_loader_content}>
                  <div className={styles.spinner}></div>
                  <p>Loading video data...</p>
                </div>
              </div>
            )}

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
                        <span>{calculateGlobalPosition().currentPosition}</span>
                        <span className={styles.macos_separator}>/</span>
                        <span>{calculateGlobalPosition().totalInSearch}</span>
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

            {showVideoLoader && (
              <div className={styles.video_loader_with_thumbnail}>
                {thumbnailUrl ? (
                  <div
                    className={styles.thumbnail_background}
                    style={{ backgroundImage: `url(${thumbnailUrl})` }}
                  />
                ) : (
                  <div className={styles.no_thumbnail_background} />
                )}
                <div className={styles.loader_overlay}>
                  <div className={styles.spinner}></div>
                  <p>{videoLoaded ? 'Video ready!' : 'Loading video...'}</p>
                </div>
              </div>
            )}

            {/* Immediate fallback loader to prevent black screen */}
            {!showVideoLoader && !videoLoaded && (
              <div className={styles.immediate_loader}>
                <div className={styles.immediate_loader_content}>
                  <div className={styles.spinner}></div>
                  <p>Preparing video...</p>
                </div>
              </div>
            )}
            <div className={styles.video_controls}>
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
              />
            </div>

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
