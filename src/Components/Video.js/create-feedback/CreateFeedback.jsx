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
import { changeVideoPostStatus, createUpdateFeedback, getCoachFeedback, fetchCachedFeedback} from "../../../redux/network/coachAPI";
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
import { GENERATE_AI_FEEDBACKS , 
         GET_AI_FEEDBACK_STATE } from '../../../config/endpoints';
import TagHelper from '../../../helpers/PostHelpers/TagHelper';
import { FlashOnRounded } from "@mui/icons-material";
import {GET_INDIVIDUAL_REPORT} from '../../../config/endpoints';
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
  const [videoDimensions, setVideoDimensions] = useState({width: 0,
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
  const url = location.state?.videoUrl || null; // Get from navigation state
  const { postId } = useParams();
  const [displayDialogBoxForNewAIFeedbacks, setDisplayDialogBoxForNewAIFeedbacks] =  useState(false);
  const intervalRef = useRef(null);
  const [contentRect, setContentRect] = useState({ width: 0, height: 0 });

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
  const [aiFeedbackStateFromParent , setAiFeedbackStateFromParent]= useState(
    location.state?.aiFeedbackState || 'created');

  const [aiFeedbackState, setAiFeedbackState] = useState(aiFeedbackStateFromParent);
  console.log("from parent" ,aiFeedbackStateFromParent);
  const [isGeneratingFeedback, setIsGeneratingFeedback] = 
        useState(aiFeedbackStateFromParent === 'review_requested' ?  true : false);
  
  // Get AI feedback state from localStorage for this specific video (after aiFeedbackState is declared)
  const localStorageAiFeedbackState = localStorage.getItem(`latestAiFeedbackState_${postId}`) || localStorage.getItem(`latestAiFeedbackState_${videoId}`);
  const effectiveAiFeedbackState = localStorageAiFeedbackState || aiFeedbackState;
  
  const isGetAiFeedbackButtonDisabled = !localStorage.getItem("exclusiveFeaturesEnabled")?.includes('Generate AI Feedback') || effectiveAiFeedbackState !== AI_FEEDBACK_CREATED;
  const isDownloadReportButtonDisabled = isGetAiFeedbackButtonDisabled;
  
  
  const POLLING_INTERVAL_IN_SECS = 10000;
  const STOP_POLLING_AFTER_SECS = 18000;
  const RELOADED_PAGE_STR = "reload";
  const [timerInterval , setTimerInterval] = useState();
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
      
      console.log(`📍 Found video at index ${currentIndex} in current page data`);
      console.log(`📍 Current Redux state: Page ${currentPage}, Total Records: ${totalRecords}`);
      console.log(`📍 Video data set from Redux:`, currentVideos[currentIndex]._id);
    } else {
      console.warn(`⚠️ Video ${videoId} not found in current data, using default index 0`);
      setCurrentVideoIndex(0);
      if (currentVideos.length > 0) {
        setData(currentVideos[0]);
        console.log(`📍 Set default video data:`, currentVideos[0]._id);
      }
    }
  }, [videoId, videoData, env, currentPage, totalRecords]);

  // Calculate global position - using actual video position in total dataset
  const calculateGlobalPosition = useCallback(() => {
    const totalCount = totalRecords || actualTotalCount || 0;
    
    // Calculate position based on current page and video index
    let position;
    
    if (currentPage === 1) {
      // First page: position = currentVideoIndex + 1
      position = currentVideoIndex + 1;
    } else {
      // Other pages: calculate based on previous pages
      const videosInPreviousPages = (currentPage - 1) * VIDEO_SEARCH_API_LIMIT;
      position = videosInPreviousPages + currentVideoIndex + 1;
    }
    
    // Ensure position doesn't exceed total count
    const actualPosition = Math.min(position, totalCount);
    
    // Additional validation: if we're on a page that shouldn't exist, adjust
    const maxPage = Math.ceil(totalCount / VIDEO_SEARCH_API_LIMIT);
    if (currentPage > maxPage) {
      console.warn(`⚠️ Current page ${currentPage} exceeds max page ${maxPage}, adjusting position`);
      // If we're beyond the last page, show the last video
      return { currentPosition: totalCount, totalInSearch: totalCount };
    }
    
    console.log(`📍 Current position: ${actualPosition}/${totalCount} (Page: ${currentPage}, Index: ${currentVideoIndex})`);
    console.log(`📍 Calculation: Page ${currentPage}, Index ${currentVideoIndex}, Total ${totalCount}, Max Page ${maxPage}`);
    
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
          "sort": { "updatedAt": -1 },
          "skip": nextPageSkip,  // Use page - 1 for skip
          "limit": VIDEO_SEARCH_API_LIMIT
        })
      });

      if (response.ok) {
        const data = await response.json();
        if (data.code === 200 && data.data && data.data.searchResults) {
          const newVideos = data.data.searchResults;
          console.log(`✅ Loaded ${newVideos.length} videos for page ${nextPage}`);
          
          // Update Redux with new videos
          dispatch(updateVideoList({ videos: newVideos }));
          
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
  }, [jwtToken, userId, env, currentPage, dispatch]);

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
          "sort": { "updatedAt": -1 },
          "skip": previousPageSkip,  // Use page - 1 for skip
          "limit": VIDEO_SEARCH_API_LIMIT
        })
      });

      if (response.ok) {
        const data = await response.json();
        if (data.code === 200 && data.data && data.data.searchResults) {
          const newVideos = data.data.searchResults;
          console.log(`✅ Loaded ${newVideos.length} videos for page ${previousPage}`);
          
          // Update Redux with new videos
          dispatch(updateVideoList({ videos: newVideos }));
          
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
  }, [jwtToken, userId, env, currentPage, dispatch]);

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
          "sort": { "updatedAt": -1 },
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
    // Clear current state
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
    
    // Store video data
    const videoLinkInObjectStore = nextVideo.game[0].path;
    const aiFeedbackState = nextVideo?.aiFeedbackState || "created";
    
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
    
    // Get current videos from Redux
    const currentVideos = env === "standalone" 
      ? videoData.filter(video => video.state === "review_requested")
      : videoData;
    
    let nextVideo = null;
    let newPage = currentPage;
    let newIndex = currentVideoIndex;
    
    if (direction === 'next') {
      // Check if we can go to next video in current page
      if (currentVideoIndex < currentVideos.length - 1) {
        newIndex = currentVideoIndex + 1;
        nextVideo = currentVideos[newIndex];
        console.log(`✅ Next video found in current page: ${nextVideo._id}`);
      } else {
        // Need to load next page
        console.log(`📡 Loading next page: ${currentPage + 1}`);
        try {
          const nextPageVideos = await loadNextPageOfVideos();
          if (nextPageVideos && nextPageVideos.length > 0) {
            newPage = currentPage + 1;
            newIndex = 0;
            nextVideo = nextPageVideos[0];
            console.log(`✅ Next video found in new page: ${nextVideo._id}`);
          }
        } catch (error) {
          console.error("Error loading next page:", error);
        }
      }
    } else if (direction === 'previous') {
      // Check if we can go to previous video in current page
      if (currentVideoIndex > 0) {
        newIndex = currentVideoIndex - 1;
        nextVideo = currentVideos[newIndex];
        console.log(`✅ Previous video found in current page: ${nextVideo._id}`);
      } else {
        // Need to load previous page
        console.log(`📡 Loading previous page: ${currentPage - 1}`);
        try {
          const prevPageVideos = await loadPreviousPageOfVideos();
          if (prevPageVideos && prevPageVideos.length > 0) {
            newPage = currentPage - 1;
            newIndex = prevPageVideos.length - 1;
            nextVideo = prevPageVideos[newIndex];
            console.log(`✅ Previous video found in new page: ${nextVideo._id}`);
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
      // Update Redux pagination state
      if (newPage !== currentPage) {
        goToPage(newPage);
      }
      setCurrentVideoIndex(newIndex);
      
      console.log(`📍 Updated navigation state: Page ${newPage}, Index ${newIndex}`);
      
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
          "sort": { "updatedAt": -1 },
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
    if (entries.length > 0 && entries[0].type === RELOADED_PAGE_STR) 
    {
      getAiFeedbackState();
    }

    return(() => {
      clearInterval(intervalRef.current);
    });
    
  } , []);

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
      console.log(`📊 API total records: ${totalNumberOfRecords}, Redux total records: ${totalRecords}`);
      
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
              "sort": { "updatedAt": -1 },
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
              "sort": { "updatedAt": -1 },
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

  // AI Feedback state management using Redux only
  useEffect(() => {
    // Store AI feedback state in Redux instead of localStorage
    // This will be handled by the AI feedback slice

    if (aiFeedbackState === AI_FEEDBACK_REVIEW_REQUESTED) {
      try {
        startPollingAiFeedbackState();
      } catch (pollingError) {
        console.error("Polling error:", pollingError);
      }
    }
  }, [aiFeedbackState]);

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



const clearAllFeedbacks = async() => {

  if (
       jwtToken && videoId && videoId.length === 0
     )
      return;

  try {
      const response = await createUpdateFeedback(jwtToken,[], videoId);
      if(response && response?.code === 200 && 
         response?.data?.aiFeedbackState && 
         response?.data?.feedbacks)
      {   
          setAiFeedbackState(response.data.aiFeedbackState);
          setAnnotations(response.data.feedbacks);
          setDrawing(false);
          setIsPaused(false);
          // setVideoKey(`video-${new Date().getTime()}`);
          window.location.reload();
      }
      
  }
  catch (error)
  {
    toast?.error("Unable to clear feedbacks");
  } 
};

const getCachedFeedbacks = async() => {

  if (
       jwtToken && videoId && videoId.length === 0
     )
      return;

  try {
      const response = await fetchCachedFeedback(jwtToken, videoId);
      
      if(response && response?.code === 200 && 
         response?.data?.aiFeedbackState && 
         response?.data?.feedbacks)
      {  
          handlePopUpClose();
          setAiFeedbackState(response.data.aiFeedbackState);
          setAnnotations(response.data.feedbacks);
          setDrawing(false);
          setIsPaused(false);
          window.location.reload();

      }
      
  }
  catch (error)
  {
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
            x1: annotation.markerDetails.coordinates.x1 || 0 ,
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


  const handleGenerateAiFeedbackClick = async () => 
  {

    let extractedVideoTags = TagHelper.extractTagNamesFromObjects(videoTagList);
    if(!(url?.length > 0 && extractedVideoTags.length > 0 
       && videoId.length > 0))
      return;

    try 
    {
      if(effectiveAiFeedbackState === AI_FEEDBACK_CREATED)
      {
          setIsGeneratingFeedback(true);
          setAiFeedbackState(AI_FEEDBACK_REVIEW_REQUESTED);

          const aiFeedbackParams = {
            videoUrl : url,
            videoTags: extractedVideoTags,
          };
    
          const stringifiedAiFeedbackParams = JSON.stringify(aiFeedbackParams);
          const apiUrl = GENERATE_AI_FEEDBACKS.replace('{postId}',videoId);

          if (stringifiedAiFeedbackParams.length === 0)
          {
             console.log("strigification error"); 
             throw new Error("strigification error");
          }
    
          const res = await axios.post(apiUrl, stringifiedAiFeedbackParams, {
                  headers: {
                       "Authorization": `Bearer ${jwtToken}`,
                      'Content-Type': 'application/json'
                  }
              });
    
          if (res?.data?.code === 200) 
          {
                console.log("triggered job", res.data);     
                setAiFeedbackState(AI_FEEDBACK_REVIEW_REQUESTED);   
          } 
          else 
          {
            toast?.error("Unable to call AI for feedbacks");
            setIsGeneratingFeedback(false);
            setAiFeedbackState(aiFeedbackStateFromParent);
            throw new Error(res.data.message);
          }
      }

      else 
      {
        toast?.error("AI feedback are generating or has been generated");
      }
    }
    catch (error)
    {
      setIsGeneratingFeedback(false);
      setAiFeedbackState(AI_FEEDBACK_CREATED);
      toast.error("Unable to call AI : " , error);
    }
  };

  const getAiFeedbackState = async () => {

    if(!(GET_AI_FEEDBACK_STATE?.length > 0 && videoId.length > 0))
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
  
  const startPollingAiFeedbackState = async () => {
    console.log("11111111111111111");
    intervalRef.current = setInterval(async () => {
    try {
        console.log("2222222222222222222222222");
        const latestAiFeedbackState = await getAiFeedbackState();
        localStorage.setItem(`latestAiFeedbackState_${postId}`, latestAiFeedbackState);
        setAiFeedbackState(latestAiFeedbackState);

        if (latestAiFeedbackState === AI_FEEDBACK_REVIEWED) {
          clearInterval(intervalRef.current);
          setIsGeneratingFeedback(false);
          setIsPaused(false);
          setDrawing(false);
          window.location.reload();
        }


    }
    catch(ex)
    {
        clearInterval(intervalRef.current);
     }
    }, POLLING_INTERVAL_IN_SECS);

    setTimerInterval(intervalRef.current);


    // setTimeout(() => {
    //   console.log("⏳ Stopping polling after some secs");
    //   toast.info("AI Feedback is generating, refresh this page after sometime");
    //   clearInterval(interval);
    //   setIsGeneratingFeedback(false);
    // }, STOP_POLLING_AFTER_SECS);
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

  return (
    <>
      <section className={styles.feedback_video}>
        
        { displayDialogBoxForNewAIFeedbacks && 
        (<FetchLatestAiFeedbackPopUp getCachedFeedbacks={getCachedFeedbacks} handlePopUpClose={handlePopUpClose}/>) }
          
        <div className={styles.video_header}>
          <h1>
            {videoTitle || "Unknown Title"} -
            {location.state?.userData?.firstName || ""} {location.state?.userData?.lastName || ""}
            <span> @{dataFormatter(data?.updatedAt)}</span>
          </h1>
          
          {/* Total count display */}
          {totalRecords > 0 && (
            <div className={styles.video_count_display}>
              <span className={styles.current_count}>{calculateGlobalPosition().currentPosition}</span>
              <span className={styles.separator}>/</span>
              <span className={styles.total_count}>{calculateGlobalPosition().totalInSearch}</span>
              <span className={styles.videos_text}> videos</span>
              <span className={styles.page_info}>(Page {currentPage} of {totalPages})</span>
            </div>
          )}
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
                          (Page {currentPage} of {totalPages})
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
                setCurrentTime={setCurrentTime || (() => {})}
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
                            ${ effectiveAiFeedbackState === AI_FEEDBACK_CREATED ? 
                                styles.generate_ai_feedback_button : 
                                styles.generate_ai_feedback_button_clicked}
                         `}
                onClick={handleGenerateAiFeedbackClick}
              >
    

                              <FontAwesomeIcon icon={faBolt} style={{ marginRight: "8px" }} />
                           
                        {  effectiveAiFeedbackState === AI_FEEDBACK_CREATED ? 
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
              
        { videoTagList.length > 0 && <GameVideoDetails videoTagList={videoTagList}/> }
        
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
              disabled={  isDownloadReportButtonDisabled
 || annotations.length === 0 || isDownloading || videoContent.isStartedvideoContent}
              className={`w-full sm:w-1/5 py-2 rounded border-2 text-center ${
                isDownloadReportButtonDisabled || isDownloading || annotations.length === 0 || videoContent.isStartedvideoContent
                  ? 'bg-gray-300 text-gray-500 cursor-not-allowed border-none'
                  : 'bg-[#026b33] text-white hover:bg-[#015426]'
              }`}
              onClick={downloadPDF}
            >
              {isDownloading ? 'Downloading...' : 'Download Report'}
            </button>

          <button
            disabled={annotations.length === 0 || videoContent.isStartedvideoContent}
            className={`w-full sm:w-1/5 py-2 rounded border-2 ${
              annotations.length === 0 || videoContent.isStartedvideoContent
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
