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
import { getFetchGamePostFileThumbnail, getVideos, getAllPostCounts } from "../../../redux/network/videoApi";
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

  // Video navigation states - simplified to use Redux data
  const [videoList, setVideoList] = useState([]);
  const [totalVideos, setTotalVideos] = useState(0);
  const [isNavigating, setIsNavigating] = useState(false);
  const [currentGlobalPosition, setCurrentGlobalPosition] = useState(1); // Track current position in state
  const [currentPage, setCurrentPage] = useState(1); // Track current page
  const [currentVideoIndex, setCurrentVideoIndex] = useState(0); // Track current video index in page
  const [previousPosition, setPreviousPosition] = useState(0); // Track previous position for continuous counting
  
  // Remove complex localStorage states and use Redux data efficiently
  const [positionUpdateTrigger, setPositionUpdateTrigger] = useState(0); // Force re-render when position changes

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
  
    const [data , setData] = useState(reviewPost);
  const [frameRate, setFrameRate] = useState(30);
  const [videoThumbnails, setVideoThumbnails] = useState({});
  const [thumbnailLoading, setThumbnailLoading] = useState({});
  const thumbnailUrl = videoThumbnails[videoId] || "https://www.fisu.net/app/uploads/2023/09/badminton.jpg";
  // const thumbnailUrl = videoThumbnails[videoId] || "https://www.fisu.net/app/uploads/2023/09/badminton.jpg";
  const [videoKey, setVideoKey] = useState(Date.now()); // Force re-render video element
  const [isLoading, setIsLoading] = useState(false); // State for the loader
  const [isDownloading, setIsDownloading] = useState(false);
  const konvaRef = useRef(null);
  const location = useLocation();
  const videoTagList = location.state?.videoTags || [];
  const path = location.pathname;
  const url = localStorage.getItem("videoLinkInObjectStore");
  const { postId } = useParams();
  const isGetAiFeedbackButtonDisabled = !localStorage.getItem("exclusiveFeaturesEnabled")?.includes('Generate AI Feedback');
  const isDownloadReportButtonDisabled = isGetAiFeedbackButtonDisabled;
  const [displayDialogBoxForNewAIFeedbacks, setDisplayDialogBoxForNewAIFeedbacks] =  useState(false);
  const intervalRef = useRef(null);

  // Get video data from Redux
  const { data: videoData, isStarted: isVideoDataLoading } = useSelector(state => state.video.video);
  const postCountData = useSelector(state => state.video.videosCount);
  console.log("postCountData===================", postCountData);
  
  const totalNumberOfRecords = postCountData?.data || 0;
  // Use API data for count - same as Pending.js
  const actualTotalCount = totalNumberOfRecords
  
  // Calculate total pages based on total count divided by limit
  let totalNumberOfPages = Math.ceil(actualTotalCount / VIDEO_SEARCH_API_LIMIT);
  
  // Ensure totalNumberOfPages is at least 1
  if (totalNumberOfPages < 1) {
    totalNumberOfPages = 1;
  }
  
  console.log("📊 CreateFeedback Page Debug:", {
    dataLength: videoData?.length || 0,
    totalNumberOfRecords,
    postCountData: postCountData?.data,
    actualTotalCount,
    totalNumberOfPages,
    VIDEO_SEARCH_API_LIMIT,
    currentPage,
    skip: (currentPage - 1) * VIDEO_SEARCH_API_LIMIT,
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
    
    localStorage.getItem(`latestAiFeedbackState_${postId}`) || location.state?.aiFeedbackState);


  const [aiFeedbackState, setAiFeedbackState] = useState(aiFeedbackStateFromParent);
  console.log("from parent" ,aiFeedbackStateFromParent);
  const [isGeneratingFeedback, setIsGeneratingFeedback] = 
        useState(aiFeedbackStateFromParent === 'review_requested' ?  true : false);
  
  const AI_FEEDBACK_CREATED = "created";
  const AI_FEEDBACK_REVIEW_REQUESTED = "review_requested";
  const AI_FEEDBACK_REVIEWED = "reviewed";
  const POLLING_INTERVAL_IN_SECS = 10000;
  const STOP_POLLING_AFTER_SECS = 18000;
  const RELOADED_PAGE_STR = "reload";
  const [timerInterval , setTimerInterval] = useState();
  const extractTitle = (url) => {
    if (!url) return "Unknown Title";
    return url.split("/").pop().split(".")[0]; // Extract filename without extension
  };
  const videoTitle = extractTitle(videoUrl);
  localStorage.setItem("videoTitle", videoTitle);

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
    clearOldThumbnails(); // Clear old thumbnails on mount
  }, []);

  // Clear old thumbnails from cache (keep only last 50)
  const clearOldThumbnails = () => {
    const thumbnailKeys = Object.keys(localStorage).filter(key => key.startsWith('thumbnail_'));
    if (thumbnailKeys.length > 50) {
      // Remove oldest thumbnails (keep last 50)
      const sortedKeys = thumbnailKeys.sort((a, b) => {
        const aTime = localStorage.getItem(`${a}_time`) || 0;
        const bTime = localStorage.getItem(`${b}_time`) || 0;
        return aTime - bTime;
      });
      
      // Remove oldest thumbnails
      sortedKeys.slice(0, thumbnailKeys.length - 50).forEach(key => {
        localStorage.removeItem(key);
        localStorage.removeItem(`${key}_time`);
      });
    }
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
      
      // Preload thumbnails in background
      videosToPreload.forEach(async ({ id, tnPath }) => {
        const cachedThumbnail = localStorage.getItem(`thumbnail_${id}`);
        if (!cachedThumbnail) {
          try {
            const thumbnailUrl = await getFetchGamePostFileThumbnail(jwtToken, id, tnPath);
            localStorage.setItem(`thumbnail_${id}`, thumbnailUrl);
            localStorage.setItem(`thumbnail_${id}_time`, Date.now().toString());
            console.log("🔄 Preloaded thumbnail for:", id);
          } catch (error) {
            console.log("❌ Failed to preload thumbnail for:", id);
          }
        }
      });
    };
    
    preloadAdjacentThumbnails();
  }, [videoData, videoId, jwtToken, env]);

  // ========================================
  // FIXED VIDEO NAVIGATION SYSTEM
  // ========================================
  
  // Initialize navigation state from localStorage or calculate from current video
  const initializeNavigationState = useCallback(() => {
    if (!videoId || !videoData?.length) return;
    
    console.log("🔧 Initializing navigation state for video:", videoId);
    
    // First, try to restore from localStorage (for page refresh scenarios)
    const storedGlobalPosition = localStorage.getItem("currentVideoGlobalPosition");
    const storedVideoId = localStorage.getItem("reviewPostId");
    
    if (storedGlobalPosition && storedVideoId === videoId) {
      const restoredPosition = parseInt(storedGlobalPosition);
      if (restoredPosition > 0 && restoredPosition <= actualTotalCount) {
        console.log(`📍 Restored position from localStorage: ${restoredPosition}`);
        
        // Calculate page and index from restored position
        const page = Math.ceil(restoredPosition / VIDEO_SEARCH_API_LIMIT);
        const videoIndex = (restoredPosition - 1) % VIDEO_SEARCH_API_LIMIT;
        const prevPosition = (page - 1) * VIDEO_SEARCH_API_LIMIT;
        
        setCurrentPage(page);
        setCurrentVideoIndex(videoIndex);
        setPreviousPosition(prevPosition);
        setCurrentGlobalPosition(restoredPosition);
        
        console.log(`📍 Restored navigation state: Page ${page}, Index ${videoIndex}, Position ${restoredPosition}`);
        return;
      }
    }
    
    // If no stored position, find the video in localStorage data
    const findVideoInLocalStorage = () => {
      try {
        const fullVideoList = localStorage.getItem("fullVideoList");
        const fullVideoCount = localStorage.getItem("fullVideoCount");
        
        if (fullVideoList && fullVideoCount) {
          const videos = JSON.parse(fullVideoList);
          const totalCount = parseInt(fullVideoCount);
          
          // Find the video in the stored list
          for (let i = 0; i < videos.length; i++) {
            if (videos[i] && videos[i]._id === videoId) {
              const position = i + 1; // Convert to 1-based position
              const page = Math.ceil(position / VIDEO_SEARCH_API_LIMIT);
              const videoIndex = (position - 1) % VIDEO_SEARCH_API_LIMIT;
              const prevPosition = (page - 1) * VIDEO_SEARCH_API_LIMIT;
              
              console.log(`📍 Found video in localStorage at position ${position} (page ${page}, index ${videoIndex})`);
              
              setCurrentPage(page);
              setCurrentVideoIndex(videoIndex);
              setPreviousPosition(prevPosition);
              setCurrentGlobalPosition(position);
              
              // Store the calculated position
              localStorage.setItem("currentVideoGlobalPosition", position.toString());
              
              // Store page context for navigation
              const pageContext = {
                currentPage: page,
                skip: page - 1, // API skip value
                currentIndex: videoIndex,
                videosPerPage: VIDEO_SEARCH_API_LIMIT,
                totalVideos: totalCount,
                previousPosition: prevPosition
              };
              localStorage.setItem('currentPageContext', JSON.stringify(pageContext));
              
              console.log(`📍 Calculated navigation state: Page ${page}, Index ${videoIndex}, Position ${position}`);
              return true;
            }
          }
        }
      } catch (error) {
        console.error("Error finding video in localStorage:", error);
      }
      return false;
    };
    
    // Try to find video in localStorage first
    if (findVideoInLocalStorage()) {
      return;
    }
    
    // Fallback: calculate from current video data
    const currentVideos = env === "standalone" 
      ? videoData.filter(video => video.state === "review_requested")
      : videoData;
    
    const currentIndex = currentVideos.findIndex(video => video._id === videoId);
    
    if (currentIndex >= 0) {
      // Calculate global position based on current page context
      const currentPageContext = localStorage.getItem('currentPageContext');
      let calculatedPosition = currentIndex + 1; // Default to index + 1
      
      if (currentPageContext) {
        try {
          const context = JSON.parse(currentPageContext);
          // Use the context to calculate the correct global position
          calculatedPosition = context.previousPosition + currentIndex + 1;
          console.log(`📍 Using page context for position calculation: ${context.previousPosition} + ${currentIndex} + 1 = ${calculatedPosition}`);
        } catch (error) {
          console.warn("Error parsing page context:", error);
        }
      }
      
      // Ensure position is within bounds
      if (calculatedPosition > actualTotalCount) {
        calculatedPosition = actualTotalCount;
      }
      
      // Calculate page and index from position
      const page = Math.ceil(calculatedPosition / VIDEO_SEARCH_API_LIMIT);
      const videoIndex = (calculatedPosition - 1) % VIDEO_SEARCH_API_LIMIT;
      const prevPosition = (page - 1) * VIDEO_SEARCH_API_LIMIT;
      
      setCurrentPage(page);
      setCurrentVideoIndex(videoIndex);
      setPreviousPosition(prevPosition);
      setCurrentGlobalPosition(calculatedPosition);
      
      // Store the calculated position
      localStorage.setItem("currentVideoGlobalPosition", calculatedPosition.toString());
      
      console.log(`📍 Calculated navigation state: Page ${page}, Index ${videoIndex}, Position ${calculatedPosition}`);
    } else {
      console.warn(`⚠️ Video ${videoId} not found in current data, using default position 1`);
      setCurrentPage(1);
      setCurrentVideoIndex(0);
      setPreviousPosition(0);
      setCurrentGlobalPosition(1);
      localStorage.setItem("currentVideoGlobalPosition", "1");
    }
  }, [videoId, videoData, env, actualTotalCount]);

  // Calculate global position - simplified and more reliable
  const calculateGlobalPosition = useCallback(() => {
    const totalCount = actualTotalCount || 0;
    const position = currentGlobalPosition || 1;
    
    console.log(`📍 Current position: ${position}/${totalCount}`);
    
    return { currentPosition: position, totalInSearch: totalCount };
  }, [currentGlobalPosition, actualTotalCount]);

  // Function to load next page of videos - ONLY when user clicks next
  const loadNextPageOfVideos = useCallback(async () => {
    if (!jwtToken || !userId || env === "standalone") return null;
    
    try {
      const currentVideos = env === "standalone" 
        ? videoData.filter(video => video.state === "review_requested")
        : videoData;
      
      const currentPage = Math.ceil(currentVideos.length / VIDEO_SEARCH_API_LIMIT);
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
          "skip": nextPageSkip, // Use skip = page - 1 formula
          "limit": VIDEO_SEARCH_API_LIMIT
        })
      });

      if (response.ok) {
        const data = await response.json();
        if (data.code === 200 && data.data && data.data.searchResults) {
          const newVideos = data.data.searchResults;
          console.log(`✅ Loaded ${newVideos.length} videos for page ${nextPage}`);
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
  }, [jwtToken, userId, env, videoData]);

  // Function to load previous page of videos - ONLY when user clicks previous
  const loadPreviousPageOfVideos = useCallback(async () => {
    if (!jwtToken || !userId || env === "standalone") return null;
    
    try {
      const currentVideos = env === "standalone" 
        ? videoData.filter(video => video.state === "review_requested")
        : videoData;
      
      const currentPage = Math.ceil(currentVideos.length / VIDEO_SEARCH_API_LIMIT);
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
          "skip": previousPageSkip, // Use skip = page - 1 formula
          "limit": VIDEO_SEARCH_API_LIMIT
        })
      });

      if (response.ok) {
        const data = await response.json();
        if (data.code === 200 && data.data && data.data.searchResults) {
          const newVideos = data.data.searchResults;
          console.log(`✅ Loaded ${newVideos.length} videos for page ${previousPage}`);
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
  }, [jwtToken, userId, env, videoData]);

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
          "skip": targetSkip, // Use skip = page - 1 formula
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

  // Navigate to next/previous video with proper position tracking
  const navigateToVideo = useCallback(async (direction) => {
    if (isNavigating) {
      console.log("⚠️ Navigation already in progress, ignoring click");
      return;
    }
    
    const currentPosition = calculateGlobalPosition().currentPosition;
    const totalCount = calculateGlobalPosition().totalInSearch;
    const targetPosition = direction === 'next' ? currentPosition + 1 : currentPosition - 1;
    
    console.log(`🎯 Navigation: ${currentPosition} → ${targetPosition} (${direction}, total: ${totalCount})`);
    
    // Validate navigation bounds
    if (targetPosition < 1 || targetPosition > totalCount) {
      console.warn(`⚠️ Cannot navigate ${direction}: Position ${targetPosition} out of bounds [1-${totalCount}]`);
      return;
    }
    
    setIsNavigating(true);
    
    try {
      // Get videos from Redux data
      const currentVideos = env === "standalone" 
        ? videoData.filter(video => video.state === "review_requested")
        : videoData;
      
      // Check if target video is in current data
      const targetIndex = targetPosition - 1;
      let nextVideo = null;
      
      if (targetIndex >= 0 && targetIndex < currentVideos.length) {
        nextVideo = currentVideos[targetIndex];
        console.log(`✅ Found target video in Redux data: ${nextVideo._id} (position ${targetPosition})`);
      }
      
      // If not in current data, try to find in localStorage first
      if (!nextVideo) {
        console.log(`📡 Target video not in current data, checking localStorage...`);
        
        try {
          const fullVideoList = localStorage.getItem("fullVideoList");
          if (fullVideoList) {
            const videos = JSON.parse(fullVideoList);
            if (targetIndex >= 0 && targetIndex < videos.length && videos[targetIndex]) {
              nextVideo = videos[targetIndex];
              console.log(`✅ Found target video in localStorage: ${nextVideo._id} (position ${targetPosition})`);
            }
          }
        } catch (error) {
          console.warn("Error checking localStorage:", error);
        }
      }
      
      // If still not found, we need to load the correct page
      if (!nextVideo) {
        console.log(`📡 Target video not found, loading correct page data...`);
        
        // Calculate which page contains the target position
        const targetPage = Math.ceil(targetPosition / VIDEO_SEARCH_API_LIMIT);
        const targetSkip = targetPage - 1; // API receives skip = page - 1
        
        console.log(`📡 Loading page ${targetPage} for position ${targetPosition} (skip: ${targetSkip})`);
        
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
              "skip": targetSkip, // Use skip = page - 1 formula
              "limit": VIDEO_SEARCH_API_LIMIT
            })
          });

          if (response.ok) {
            const data = await response.json();
            if (data.code === 200 && data.data && data.data.searchResults) {
              const videos = data.data.searchResults;
              const indexInPage = (targetPosition - 1) % VIDEO_SEARCH_API_LIMIT;
              
              if (indexInPage >= 0 && indexInPage < videos.length) {
                nextVideo = videos[indexInPage];
                console.log(`✅ Found target video after loading page ${targetPage}: ${nextVideo._id}`);
                
                // Update Redux with the new page data
                dispatch(appendVideosToList({ newVideos: videos, appendToEnd: true }));
              } else {
                console.warn(`❌ Target position ${targetPosition} not found in page ${targetPage}`);
              }
            }
          }
        } catch (error) {
          console.error("Error loading page data:", error);
        }
      }
      
      if (!nextVideo) {
        console.error(`❌ Failed to find video for position ${targetPosition}`);
        setIsNavigating(false);
        return;
      }
      
      // Calculate new navigation state
      const newPage = Math.ceil(targetPosition / VIDEO_SEARCH_API_LIMIT);
      const newVideoIndex = (targetPosition - 1) % VIDEO_SEARCH_API_LIMIT;
      const newPreviousPosition = (newPage - 1) * VIDEO_SEARCH_API_LIMIT;
      
      // Update state
      setCurrentPage(newPage);
      setCurrentVideoIndex(newVideoIndex);
      setPreviousPosition(newPreviousPosition);
      setCurrentGlobalPosition(targetPosition);
      
      // Store new position
      localStorage.setItem("currentVideoGlobalPosition", targetPosition.toString());
      
      console.log(`📍 Updated navigation state: Page ${newPage}, Index ${newVideoIndex}, Position ${targetPosition}`);
      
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
      
      // Clear old data
      const oldReviewPostId = localStorage.getItem("reviewPostId");
      if (oldReviewPostId && oldReviewPostId !== nextVideo._id) {
        localStorage.removeItem(`${oldReviewPostId}_reviewPost`);
      }
      
      // Store new data
      localStorage.setItem("reviewPostId", nextVideo._id);
      localStorage.setItem(`${nextVideo._id}_reviewPost`, JSON.stringify(nextVideo));
      localStorage.setItem("videoLinkInObjectStore", videoLinkInObjectStore);
      
      // Store user data
      if (env !== "standalone") {
        const { firstName, lastName } = nextVideo?.poster?.profileData?.name || {};
        localStorage.setItem("firstname", firstName || "");
        localStorage.setItem("lastname", lastName || "");
      }
      
      // Navigate
      navigate(`/coach_flow/pending-video/feedback/${nextVideo._id}`, { 
        state: { 
          videoTags: nextVideo.tags,
          aiFeedbackState: aiFeedbackState
        },
        replace: true
      });
      
    } catch (error) {
      console.error("Error navigating to video:", error);
      toast.error("Error navigating to video");
    } finally {
      setIsNavigating(false);
    }
  }, [videoData, videoId, env, isNavigating, calculateGlobalPosition, navigate, actualTotalCount, jwtToken, userId, dispatch]);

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
      postCountData: postCountData?.data?.count,
      totalVideos,
      globalPosition: calculateGlobalPosition().currentPosition,
      videoId,
      localStorageFullVideoCount: localStorage.getItem("fullVideoCount"),
      searchResults: localStorage.getItem("searchResults") ? "exists" : "missing"
    });
  }, [videoData?.length, totalNumberOfRecords, postCountData?.data?.count, totalVideos, videoId, calculateGlobalPosition]);

  // Remove all localStorage monitoring since we're using Redux data only
  // Monitor page context changes and update state accordingly
  useEffect(() => {
    // No longer needed since we're using Redux data only
    console.log("🔄 Using Redux data for navigation - no localStorage dependencies");
  }, []);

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
        console.log("🧪 Testing CreateFeedback Pagination (skip = page - 1):");
        console.log(`📊 Total videos: ${actualTotalCount}`);
        console.log(`📄 Videos per page: ${VIDEO_SEARCH_API_LIMIT}`);
        console.log(`📋 Total pages: ${totalNumberOfPages}`);
        console.log(`🔢 Current page: ${currentPage}`);
        console.log(`⏭️ Current skip: ${currentPage - 1}`);
        console.log(`📤 API sends: skip=${currentPage - 1}`);
        
        // Test all pages
        for (let p = 1; p <= totalNumberOfPages; p++) {
          const apiSkip = p - 1; // API receives skip = page - 1
          const startVideo = (p - 1) * VIDEO_SEARCH_API_LIMIT + 1;
          const endVideo = Math.min(p * VIDEO_SEARCH_API_LIMIT, actualTotalCount);
          console.log(`📄 Page ${p}: API receives skip=${apiSkip}, videos=${startVideo}-${endVideo}`);
        }
      };
      
      // Add navigation debug function
      window.debugNavigation = () => {
        console.log("🧪 Navigation Debug:", {
          currentVideoId: videoId,
          currentGlobalPosition: currentGlobalPosition,
          currentPage: currentPage,
          currentVideoIndex: currentVideoIndex,
          previousPosition: previousPosition,
          totalCount: actualTotalCount,
          videoDataLength: videoData?.length || 0,
          calculatedPosition: calculateGlobalPosition().currentPosition,
          totalInSearch: calculateGlobalPosition().totalInSearch,
          isNavigating: isNavigating
        });
        
        // Check localStorage
        const storedPosition = localStorage.getItem("currentVideoGlobalPosition");
        const storedVideoId = localStorage.getItem("reviewPostId");
        const pageContext = localStorage.getItem("currentPageContext");
        
        console.log("💾 localStorage Debug:", {
          storedPosition,
          storedVideoId,
          pageContext: pageContext ? JSON.parse(pageContext) : null,
          matchesCurrentVideo: storedVideoId === videoId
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
        setCurrentPage(1);
        setCurrentVideoIndex(0);
        setPreviousPosition(0);
        setCurrentGlobalPosition(1);
        localStorage.removeItem("currentVideoGlobalPosition");
        localStorage.removeItem("currentPageContext");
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
        console.log("🧪 Testing CreateFeedback Position:");
        console.log(`📊 Current state:`, {
          currentPage,
          currentVideoIndex,
          previousPosition,
          currentGlobalPosition,
          totalCount: actualTotalCount,
          videoId
        });
        
        // Test position calculation
        const calculatedPosition = previousPosition + currentVideoIndex + 1;
        const expectedPosition = (currentPage - 1) * VIDEO_SEARCH_API_LIMIT + currentVideoIndex + 1;
        
        console.log(`🔍 Position calculation:`, {
          calculatedPosition,
          expectedPosition,
          isCorrect: calculatedPosition === expectedPosition,
          formula: `${previousPosition} + ${currentVideoIndex} + 1 = ${calculatedPosition}`,
          alternativeFormula: `(${currentPage} - 1) * ${VIDEO_SEARCH_API_LIMIT} + ${currentVideoIndex} + 1 = ${expectedPosition}`
        });
        
        // Check localStorage
        const storedPosition = localStorage.getItem("currentVideoGlobalPosition");
        const storedVideoId = localStorage.getItem("reviewPostId");
        console.log(`💾 localStorage:`, {
          storedPosition,
          storedVideoId,
          matchesCurrentVideo: storedVideoId === videoId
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
              dispatch(appendVideosToList({ newVideos, appendToEnd: true }));
              return newVideos;
            }
          }
        } catch (error) {
          console.error(`Error loading page ${pageNumber}:`, error);
        }
        
        return null;
      };
    }
  }, [videoData, env, actualTotalCount, currentPage, currentVideoIndex, previousPosition, currentGlobalPosition, isNavigating, videoId, calculateGlobalPosition, handleNextVideo, handlePreviousVideo, loadNextPageOfVideos, loadPreviousPageOfVideos, checkAndLoadMissingVideos, jwtToken, userId, dispatch]);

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

  // REMOVED: No API calls on mount - only use existing Redux data
  // Video count and video data should already be available from Pending.js
  useEffect(() => {
    console.log("🚫 No API calls on mount - using existing Redux data only");
    console.log("📊 Available data:", {
      videoDataLength: videoData?.length || 0,
      postCountData: postCountData?.data || 0,
      env: env
    });
  }, [videoData, postCountData, env]);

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

  // Update data state when videoId changes (for thumbnail loading)
  useEffect(() => {
    if (videoId) {
      const reviewPostId = localStorage.getItem('reviewPostId');
      const reviewPost = JSON.parse(localStorage.getItem(`${reviewPostId}_reviewPost`));
      
      if (reviewPost && reviewPost._id === videoId) {
        console.log("🔄 Updating data state for thumbnail loading:", reviewPost._id);
        setData(reviewPost);
        
        // Initialize navigation state immediately
        initializeNavigationState();
      }
    }
  }, [videoId, initializeNavigationState]);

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

  // AI Feedback state management
  useEffect(() => {
    localStorage.setItem(`latestAiFeedbackState_${postId}`, aiFeedbackState);

    if (aiFeedbackState === AI_FEEDBACK_REVIEW_REQUESTED) {
      try {
        startPollingAiFeedbackState();
      } catch (pollingError) {
        console.error("Polling error:", pollingError);
      }
    }
  }, [aiFeedbackState]);

  // Ultra-fast thumbnail preloading with multiple strategies
  useEffect(() => {
    const loadThumbnail = async () => {
      if (!data?._id || !jwtToken || env === "standalone") return;
      
      const reviewPostId = data._id;
      const tnPath = data.game?.[0]?.tnPath;
      
      // Strategy 1: Check localStorage cache first
      const cachedThumbnail = localStorage.getItem(`thumbnail_${reviewPostId}`);
      if (cachedThumbnail) {
        console.log("🚀 Using cached thumbnail for:", reviewPostId);
        setVideoThumbnails((prev) => ({
          ...prev,
          [reviewPostId]: cachedThumbnail,
        }));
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
            setTimeout(() => reject(new Error('Thumbnail fetch timeout')), 3000)
          );
          
          const thumbnailUrl = await Promise.race([thumbnailPromise, timeoutPromise]);
          
          // Cache the thumbnail with timestamp
          localStorage.setItem(`thumbnail_${reviewPostId}`, thumbnailUrl);
          localStorage.setItem(`thumbnail_${reviewPostId}_time`, Date.now().toString());
          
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
      }
    };
    
    // Load thumbnail immediately when component mounts or data changes
    loadThumbnail();
  }, [data?._id, jwtToken, env]); // Only depend on essential values

  // Video content loading
  useEffect(() => {
    console.log("ai feedback state is", isGeneratingFeedback);
    const fetchData = async () => {
      try {
        const url = localStorage.getItem("videoLinkInObjectStore");
        dispatch(isStarted_GetFetchVideoContent());
    
        const response = await fetch(url);
        if (!response.ok) throw new Error('Failed to fetch video');
        const responseBlob = await response.blob();
    
        const videoUrl = URL.createObjectURL(responseBlob);
        console.log("video url x - ", videoUrl);
        dispatch(success_GetFetchVideoContent(videoUrl));
        setVideoLoaded(true);
      } 
      catch (error) {
        dispatch(error_GetFetchVideoContent(error.message || 'Error while fetching video'));
        console.error('Error fetching video:', error);
      }
      finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [videoId, dispatch, jwtToken]);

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

      if (
        !videoDimensions ||
        !videoDimensions.width ||
        !videoDimensions.height
      ) {
        toast.error("Annotation area or video dimensions are invalid.");
        setIsLoading(false);
        return;
      }

      const relativeCoordinates = {
        x1: newAnnotation?.x / videoDimensions?.width,
        y1: newAnnotation?.y / videoDimensions?.height,
        x2: (newAnnotation?.x + newAnnotation?.width) / videoDimensions?.width,
        y2:
          (newAnnotation?.y + newAnnotation?.height) / videoDimensions?.height,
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
    // Clear stored position when going back to ensure fresh calculation
    localStorage.removeItem("currentVideoGlobalPosition");
    localStorage.removeItem("currentPageContext");
    localStorage.removeItem("currentPage");
    localStorage.removeItem("currentVideoIndex");
    localStorage.removeItem("previousPosition");
    localStorage.removeItem("currentVideoId");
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
      if(aiFeedbackState === AI_FEEDBACK_CREATED)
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
      previousPosition,
      calculatedPosition: previousPosition + currentVideoIndex + 1,
      totalCount: actualTotalCount,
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
  }, [videoId, currentPage, currentVideoIndex, previousPosition, actualTotalCount]);

  // Function to handle video click from Pending.js
  const handleVideoClickFromPending = useCallback((clickedVideo, pageContext) => {
    console.log("🎯 Video clicked from Pending.js:", clickedVideo._id);
    console.log("📄 Page context:", pageContext);
    
    // Store the page context for navigation
    if (pageContext) {
      localStorage.setItem('currentPageContext', JSON.stringify(pageContext));
      console.log("💾 Stored page context for navigation");
    }
    
    // Find the video position in localStorage
    try {
      const fullVideoList = localStorage.getItem("fullVideoList");
      if (fullVideoList) {
        const videos = JSON.parse(fullVideoList);
        const videoIndex = videos.findIndex(video => video && video._id === clickedVideo._id);
        
        if (videoIndex >= 0) {
          const position = videoIndex + 1; // Convert to 1-based position
          const page = Math.ceil(position / VIDEO_SEARCH_API_LIMIT);
          const videoIndexInPage = (position - 1) % VIDEO_SEARCH_API_LIMIT;
          const prevPosition = (page - 1) * VIDEO_SEARCH_API_LIMIT;
          
          console.log(`📍 Video ${clickedVideo._id} found at position ${position} (page ${page}, index ${videoIndexInPage})`);
          
          // Store the position for CreateFeedback
          localStorage.setItem("currentVideoGlobalPosition", position.toString());
          
          // Store enhanced page context
          const enhancedPageContext = {
            currentPage: page,
            skip: page - 1, // API skip value
            currentIndex: videoIndexInPage,
            videosPerPage: VIDEO_SEARCH_API_LIMIT,
            totalVideos: videos.length,
            previousPosition: prevPosition,
            clickedVideoId: clickedVideo._id,
            clickedVideoPosition: position
          };
          localStorage.setItem('currentPageContext', JSON.stringify(enhancedPageContext));
          
          console.log("💾 Stored enhanced page context:", enhancedPageContext);
        } else {
          console.warn(`⚠️ Video ${clickedVideo._id} not found in localStorage`);
        }
      }
    } catch (error) {
      console.error("Error handling video click:", error);
    }
  }, []);

  // Expose the function globally for Pending.js to use
  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.handleVideoClickFromPending = handleVideoClickFromPending;
    }
  }, [handleVideoClickFromPending]);

  return (
    <>
      <section className={styles.feedback_video}>
        
        { displayDialogBoxForNewAIFeedbacks && 
        (<FetchLatestAiFeedbackPopUp getCachedFeedbacks={getCachedFeedbacks} handlePopUpClose={handlePopUpClose}/>) }
          
        <div className={styles.video_header}>
          <h1>
            {localStorage.getItem("videoTitle") || "Unknown Title"} -
            {firstname || ""} {lastname || ""}
            <span> @{dataFormatter(reviewPost?.updatedAt)}</span>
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
                    className={`${styles.macos_nav_button} ${calculateGlobalPosition().currentPosition === 1 || isVideoDataLoading ? styles.disabled : ''}`}
                    onClick={handlePreviousVideo}
                    disabled={calculateGlobalPosition().currentPosition === 1 || isNavigating || isVideoDataLoading}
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
                      </>
                    )}
                  </div>
                  
                  <button
                    className={`${styles.macos_nav_button} ${calculateGlobalPosition().currentPosition === calculateGlobalPosition().totalInSearch || isVideoDataLoading ? styles.disabled : ''}`}
                    onClick={handleNextVideo}
                    disabled={calculateGlobalPosition().currentPosition === calculateGlobalPosition().totalInSearch || isNavigating || isVideoDataLoading}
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
                setCurrentTime={setCurrentTime}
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
              />
            </div>

            <AnnotationStage
              videoDimensions={videoDimensions}
              annotations={annotations}
              newAnnotation={newAnnotation}
              setNewAnnotation={setNewAnnotation}
              drawing={drawing}
              setDrawing={setDrawing}
              playerRef={playerRef}
              isPaused={isPaused}
              key={videoKey}
            />
          </div>

          
          <div className={styles.sidebar}>
              <button 
                disabled = {isGetAiFeedbackButtonDisabled}
                key={aiFeedbackState}

            
                
                className={`
                            ${ aiFeedbackState === AI_FEEDBACK_CREATED ? 
                                styles.generate_ai_feedback_button : 
                                styles.generate_ai_feedback_button_clicked}
                         `}
                onClick={handleGenerateAiFeedbackClick}
              >
    

              <FontAwesomeIcon icon={faBolt} style={{ marginRight: "8px" }} onclick={{}}/>
                           
                        {  aiFeedbackState === AI_FEEDBACK_CREATED ? 
                          GENERATE_AI_FEEDBACK_BUTTON_STATE[0] : 
                          (aiFeedbackState === AI_FEEDBACK_REVIEW_REQUESTED ?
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
