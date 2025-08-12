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

  // Video navigation states
  const [videoList, setVideoList] = useState([]);
  const [totalVideos, setTotalVideos] = useState(0);
  const [isNavigating, setIsNavigating] = useState(false);
  const [isFetchingVideos, setIsFetchingVideos] = useState(false);
  const [allVideos, setAllVideos] = useState([]); // Store all videos for navigation
  const [positionUpdateTrigger, setPositionUpdateTrigger] = useState(0); // Force re-render when position changes
  const [currentGlobalPosition, setCurrentGlobalPosition] = useState(1); // Track current position in state
  const [currentPage, setCurrentPage] = useState(1); // Track current page
  const [currentVideoIndex, setCurrentVideoIndex] = useState(0); // Track current video index in page
  const [previousPosition, setPreviousPosition] = useState(0); // Track previous position for continuous counting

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
  const { data: videoData, totalNumberOfRecords, isStarted: isVideoDataLoading } = useSelector(state => state.video.video);
  const postCountData = useSelector(state => state.video.videosCount);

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
      if (!allVideos?.length || !jwtToken || env === "standalone") return;
      
      const currentIndex = allVideos.findIndex(video => video._id === videoId);
      if (currentIndex === -1) return;
      
      // Preload next and previous video thumbnails
      const videosToPreload = [];
      
      // Previous video
      if (currentIndex > 0) {
        const prevVideo = allVideos[currentIndex - 1];
        if (prevVideo?.game?.[0]?.tnPath) {
          videosToPreload.push({
            id: prevVideo._id,
            tnPath: prevVideo.game[0].tnPath
          });
        }
      }
      
      // Next video
      if (currentIndex < allVideos.length - 1) {
        const nextVideo = allVideos[currentIndex + 1];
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
  }, [allVideos, videoId, jwtToken, env]);

  // Video navigation functions - use pending video data from localStorage
  const getVideosFromLocalStorage = useCallback(() => {
    // First try to get data from pendingVideoData (new storage)
    const pendingVideoData = localStorage.getItem("pendingVideoData");
    const pendingVideoCount = localStorage.getItem("pendingVideoCount");
    
    if (pendingVideoData && pendingVideoCount) {
      try {
        const videos = JSON.parse(pendingVideoData);
        const count = parseInt(pendingVideoCount);
        
        // Get all unique videos (no position restrictions)
        const uniqueVideos = [];
        const seenIds = new Set();
        
        videos.forEach((video) => {
          if (video && video._id) {
            if (!seenIds.has(video._id)) {
              seenIds.add(video._id);
              uniqueVideos.push(video);
            }
          }
        });
        
        const actualVideos = uniqueVideos;
        
        console.log(`📊 Pending video dataset: ${actualVideos.length} unique videos out of ${count} total positions`);
        

        
        return { videos: actualVideos, count };
      } catch (error) {
        console.warn("Error parsing pending videos from localStorage:", error);
      }
    }
    
    // Fallback to old storage method
    const fullVideoList = localStorage.getItem("fullVideoList");
    const fullVideoCount = localStorage.getItem("fullVideoCount");
    
    if (fullVideoList && fullVideoCount) {
      try {
        const videos = JSON.parse(fullVideoList);
        const count = parseInt(fullVideoCount);
        
        // Filter out null placeholders to get only actual videos
        const actualVideos = videos.filter(video => video !== null);
        
        console.log(`📊 Fallback localStorage dataset: ${actualVideos.length} actual videos out of ${count} total positions`);
        
        return { videos: actualVideos, count };
      } catch (error) {
        console.warn("Error parsing videos from localStorage:", error);
      }
    }
    return { videos: [], count: 0 };
  }, []);



  const findCurrentVideoIndex = useCallback(() => {
    if (!videoId) return 0;
    
    // Always use the full dataset from localStorage for finding current index
    const { videos } = getVideosFromLocalStorage();
    
    if (videos.length > 0) {
      const index = videos.findIndex(video => video._id === videoId);
      console.log(`🌍 Found video ${videoId} at index ${index} in localStorage dataset of ${videos.length} videos`);
      return index >= 0 ? index : 0;
    }
    
    // Fallback to current list if localStorage not available
    const videosToSearch = allVideos.length > 0 ? allVideos : 
      (env === "standalone" 
        ? videoData.filter(video => video.state === "review_requested")
        : videoData);
    
    const index = videosToSearch.findIndex(video => video._id === videoId);
    console.log(`📊 Found video ${videoId} at fallback index ${index}`);
    return index >= 0 ? index : 0;
  }, [videoId, getVideosFromLocalStorage, allVideos, videoData, env, positionUpdateTrigger, isNavigating]);

  // Get the current page number and calculate global position
  const getCurrentPageAndGlobalPosition = useCallback(() => {
    if (!videoId || allVideos.length === 0) return { page: 1, globalPosition: 1 };
    
    const currentIndex = findCurrentVideoIndex();
    const videosPerPage = 9; // Based on your description
    const currentPage = Math.floor(currentIndex / videosPerPage) + 1;
    const globalPosition = currentIndex + 1;
    
    return { page: currentPage, globalPosition };
  }, [videoId, allVideos.length, findCurrentVideoIndex]);

  // Get the current position - use pending video data from localStorage
  const getCurrentSearchPosition = useCallback(() => {
    // First try to get position from stored navigation data
    const storedGlobalPosition = localStorage.getItem("currentVideoGlobalPosition");
    const storedTotalCount = localStorage.getItem("pendingVideoTotalCount");
    
    if (storedGlobalPosition && storedTotalCount) {
      const currentPosition = parseInt(storedGlobalPosition);
      const totalCount = parseInt(storedTotalCount);
      
      console.log(`🌍 Using stored navigation data: ${currentPosition}/${totalCount}`);
      
      return { currentPosition, totalInSearch: totalCount };
    }
    
    // Fallback to calculating from localStorage dataset
    const { videos, count } = getVideosFromLocalStorage();
    
    if (videos.length > 0 && count > 0) {
      const currentIndex = videos.findIndex(video => video._id === videoId);
      const currentPosition = currentIndex >= 0 ? currentIndex + 1 : 1;
      
      console.log(`🌍 Calculated navigation: ${currentPosition}/${count} (video ${videoId} at index ${currentIndex} in localStorage dataset)`);
      
      // Debug: Show video list validation
      if (currentIndex >= 0) {
        console.log(`🔍 Video list validation:`, {
          currentVideo: videos[currentIndex]?._id,
          nextVideo: videos[currentIndex + 1]?._id,
          prevVideo: videos[currentIndex - 1]?._id,
          totalVideos: videos.length,
          currentPosition
        });
      }
      
      return { currentPosition, totalInSearch: count };
    }
    
    // Final fallback to current list if localStorage not available
    const totalCount = allVideos.length > 0 ? allVideos.length : 
      (env === "standalone" 
        ? videoData.filter(video => video.state === "review_requested").length
        : videoData?.length || 0);
    
    const currentIndex = findCurrentVideoIndex();
    const currentPosition = currentIndex + 1;
    
    console.log(`📊 Final fallback navigation: ${currentPosition}/${totalCount} (localStorage not available)`);
    return { currentPosition, totalInSearch: totalCount };
  }, [videoId, getVideosFromLocalStorage, findCurrentVideoIndex, allVideos.length, videoData, env]);

    // Calculate global position based on current video and pagination
  const calculateGlobalPosition = useCallback(() => {
    const storedCount = parseInt(localStorage.getItem("fullVideoCount") || "0");
    
    // Calculate position based on previous position + current video index
    const calculatedPosition = previousPosition + currentVideoIndex + 1;
    
    console.log(`📍 Continuous position calculation:`, {
      previousPosition,
      currentPage,
      currentVideoIndex,
      calculatedPosition,
      totalCount: storedCount,
      formula: `${previousPosition} + ${currentVideoIndex} + 1 = ${calculatedPosition}`
    });
    
    return { currentPosition: calculatedPosition, totalInSearch: storedCount };
  }, [previousPosition, currentPage, currentVideoIndex]);

  // Always ensure we have the full dataset for navigation
  const ensureFullDataset = useCallback(async () => {
    if (!jwtToken || !userId || env === "standalone") return;
    
    // Check if we have the full dataset in localStorage
    const { videos, count } = getVideosFromLocalStorage();
    
    if (videos.length >= count && count > 0) {
      console.log("✅ Full dataset already available in localStorage");
      setAllVideos(videos);
      setTotalVideos(count);
      return;
    }
    
    // Check if we have incomplete data and need to fetch more
    const actualVideosCount = videos.filter(v => v !== null).length;
    const expectedCount = parseInt(localStorage.getItem("pendingVideoCount") || "0");
    
    if (actualVideosCount < expectedCount && expectedCount > 0) {
      console.log(`🔄 Incomplete dataset detected: ${actualVideosCount}/${expectedCount} videos`);
      console.log("🔄 Will fetch missing videos when needed during navigation");
    } else {
      console.log("🔄 Full dataset not available, will be fetched by single API call");
    }
  }, [jwtToken, userId, env, getVideosFromLocalStorage]);

  const navigateToVideo = useCallback(async (direction) => {
    if (isNavigating) {
      console.log("⚠️ Navigation already in progress, ignoring click");
      return;
    }
    
    console.log("🔍 Navigation Debug:", {
      allVideosLength: allVideos.length,
      videoDataLength: videoData?.length || 0,
      pendingVideoCount: localStorage.getItem("pendingVideoCount"),
      globalPosition: calculateGlobalPosition().currentPosition,
      direction,
      isNavigating
    });
    
    // Set navigating state immediately to prevent multiple clicks
    setIsNavigating(true);
    
    try {
      // Get current global position and calculate target position
      const currentGlobalPosition = calculateGlobalPosition().currentPosition;
      const totalCount = calculateGlobalPosition().totalInSearch;
      const targetGlobalPosition = direction === 'next' ? currentGlobalPosition + 1 : currentGlobalPosition - 1;
      
      console.log(`🎯 Navigation target: ${currentGlobalPosition} → ${targetGlobalPosition} (total: ${totalCount})`);
      
      // Validate navigation bounds
      if (direction === 'next' && targetGlobalPosition > totalCount) {
        console.warn(`⚠️ Cannot navigate next: Already at last video (${totalCount})`);
        setIsNavigating(false);
        return;
      }
      
      if (direction === 'previous' && targetGlobalPosition < 1) {
        console.warn(`⚠️ Cannot navigate previous: Already at first video (1)`);
        setIsNavigating(false);
        return;
      }
      
      // Get videos from localStorage first
      const { videos: localStorageVideos, count: localStorageCount } = getVideosFromLocalStorage();
      
      // Check if we have the target video in localStorage
      const targetIndex = targetGlobalPosition - 1;
      let nextVideo = null;
      
      if (localStorageVideos.length > 0 && targetIndex >= 0 && targetIndex < localStorageVideos.length) {
        nextVideo = localStorageVideos[targetIndex];
        console.log(`✅ Found target video in localStorage: ${nextVideo?._id} (position ${targetGlobalPosition})`);
      }
      
             // If video not found in localStorage, check if we need to fetch it
       if (!nextVideo) {
         console.log(`❌ Target video not found in localStorage at position ${targetGlobalPosition}`);
         
         // Use the new function to check and fetch missing data
         nextVideo = await checkAndFetchMissingData(targetGlobalPosition);
         
         if (!nextVideo) {
           console.warn(`❌ Could not fetch target video for position ${targetGlobalPosition}`);
           setIsNavigating(false);
           return;
         }
       }
      
      if (!nextVideo) {
        console.warn("❌ No video found for navigation");
        setIsNavigating(false);
        return;
      }
       
       if (!nextVideo) {
         console.warn("❌ No video found for navigation");
         setIsNavigating(false);
         return;
       }
       
       // Calculate the new global position
       const newGlobalPosition = targetGlobalPosition;
       
       // Calculate new page and video index based on the new global position
       const newPage = Math.ceil(newGlobalPosition / VIDEO_SEARCH_API_LIMIT);
       const newVideoIndex = (newGlobalPosition - 1) % VIDEO_SEARCH_API_LIMIT;
       
       // Calculate previous position using new skip formula
       const newPreviousPosition = (newPage - 1) * VIDEO_SEARCH_API_LIMIT;
       
       console.log(`📍 Navigation calculation:`, {
         currentGlobalPosition,
         newGlobalPosition,
         newPage,
         newVideoIndex,
         newPreviousPosition,
         newSkip: newPage - 1,
         direction
       });
       
       // Update state
       setCurrentPage(newPage);
       setCurrentVideoIndex(newVideoIndex);
       setCurrentGlobalPosition(newGlobalPosition);
       setPreviousPosition(newPreviousPosition);
       
       console.log(`📍 Updated navigation:`, {
         from: { page: currentPage, index: currentVideoIndex, position: currentGlobalPosition },
         to: { page: newPage, index: newVideoIndex, position: newGlobalPosition },
         direction
       });
       
       // Update localStorage for persistence
       localStorage.setItem("currentVideoGlobalPosition", newGlobalPosition.toString());
       localStorage.setItem("currentPage", newPage.toString());
       localStorage.setItem("currentVideoIndex", newVideoIndex.toString());
       localStorage.setItem("previousPosition", newPreviousPosition.toString());
       
       // Update page context for consistency
       const newPageContext = {
         currentPage: newPage,
         skip: newPage - 1, // Use new skip formula: skip = pageNumber - 1
         currentIndex: newVideoIndex,
         videosPerPage: VIDEO_SEARCH_API_LIMIT,
         totalVideos: parseInt(localStorage.getItem("pendingVideoCount") || "0"),
         previousPosition: newPreviousPosition
       };
       localStorage.setItem("currentPageContext", JSON.stringify(newPageContext));
       
       console.log(`💾 Updated localStorage:`, {
         globalPosition: newGlobalPosition,
         page: newPage,
         videoIndex: newVideoIndex,
         previousPosition: newPreviousPosition,
         pageContext: newPageContext
       });
       
       // Trigger a re-render to update the position display
       setPositionUpdateTrigger(prev => prev + 1);
       
       if (env !== "standalone") {
         const { firstName, lastName } = nextVideo?.poster?.profileData?.name || {};
         localStorage.setItem("firstname", firstName || "");
         localStorage.setItem("lastname", lastName || "");
       }
       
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
       
       // Update data state with new video data to trigger thumbnail loading
       setData(nextVideo);
       
       // Force re-render before navigation
       setVideoKey(Date.now());
       
       // Navigate immediately without delay to prevent state issues
       // Clean up current video player safely
       try {
         if (playerRef?.current) {
           // Pause the video first to prevent any ongoing operations
           try {
             if (typeof playerRef.current.pause === 'function') {
               playerRef.current.pause();
             }
           } catch (pauseError) {
             console.warn("Error pausing video player:", pauseError);
           }
           
           // Dispose the player
           if (typeof playerRef.current.dispose === 'function') {
             playerRef.current.dispose();
           }
           playerRef.current = null;
           console.log("✅ Video player disposed successfully");
         }
       } catch (disposeError) {
         console.warn("Error disposing video player:", disposeError);
       }
       
       // Validate navigation state before navigating
       console.log(`🔍 Pre-navigation validation:`, {
         nextVideoId: nextVideo._id,
         nextVideoNumber: newGlobalPosition,
         storedVideoId: localStorage.getItem("reviewPostId"),
         globalPosition: localStorage.getItem("currentVideoGlobalPosition"),
         pageContext: localStorage.getItem("currentPageContext") ? "exists" : "missing",
         navigationSuccess: newGlobalPosition !== currentGlobalPosition
       });
       
       // Validate that we're actually moving to a different video
       if (newGlobalPosition === currentGlobalPosition) {
         console.warn(`⚠️ Navigation failed: Same position (${currentGlobalPosition})`);
         setIsNavigating(false);
         return;
       }
       
       // Store new video data
       const videoLinkInObjectStore = nextVideo.game[0].path;
       const aiFeedbackState = nextVideo?.aiFeedbackState ? nextVideo.aiFeedbackState : "created";
       
       // Clear old video data first
       const oldReviewPostId = localStorage.getItem("reviewPostId");
       if (oldReviewPostId && oldReviewPostId !== nextVideo._id) {
         console.log(`🧹 Clearing old video data: ${oldReviewPostId} → ${nextVideo._id}`);
         localStorage.removeItem(`${oldReviewPostId}_reviewPost`);
       }
       
       // Store new video data with validation
       localStorage.setItem("reviewPostId", nextVideo._id);
       localStorage.setItem(`${nextVideo._id}_reviewPost`, JSON.stringify(nextVideo));
       localStorage.setItem("videoLinkInObjectStore", videoLinkInObjectStore);
       
       // Validate that data was stored correctly
       const storedVideoId = localStorage.getItem("reviewPostId");
       const storedVideoData = localStorage.getItem(`${nextVideo._id}_reviewPost`);
       const storedVideoLink = localStorage.getItem("videoLinkInObjectStore");
       
       if (storedVideoId !== nextVideo._id || !storedVideoData || storedVideoLink !== videoLinkInObjectStore) {
         console.error("❌ Failed to store video data properly");
         setIsNavigating(false);
         return;
       }
       
       console.log(`💾 Stored new video data:`, {
         videoId: nextVideo._id,
         videoLink: videoLinkInObjectStore,
         aiFeedbackState,
         validation: "✅ Data stored successfully"
       });
       
       // Small delay to ensure state updates are processed before navigation
       await new Promise(resolve => setTimeout(resolve, 50));
         
       // Navigate to new video using React Router immediately
       navigate(`/coach_flow/pending-video/feedback/${nextVideo._id}`, { 
         state: { 
           videoTags: nextVideo.tags,
           aiFeedbackState: aiFeedbackState
         },
         replace: true // Replace current history entry
       });
    } catch (error) {
      console.error("Error navigating to video:", error);
      toast.error("Error navigating to video");
    } finally {
      // Always reset navigation state, even on error
      console.log("🔄 Resetting navigation state");
      setIsNavigating(false);
      
      // Force a small delay to ensure state is properly reset
      setTimeout(() => {
        if (isNavigating) {
          console.log("🔄 Force resetting navigation state after delay");
          setIsNavigating(false);
        }
      }, 100);
    }
  }, [allVideos, videoData, videoId, env, isNavigating, findCurrentVideoIndex, navigate]);

  const handleNextVideo = () => {
    if (isNavigating) {
      console.log("⚠️ Navigation in progress, ignoring click");
      return;
    }
    console.log("➡️ Next button clicked - starting navigation");
    navigateToVideo('next');
  };
  
  const handlePreviousVideo = () => {
    if (isNavigating) {
      console.log("⚠️ Navigation in progress, ignoring click");
      return;
    }
    console.log("⬅️ Previous button clicked - starting navigation");
    navigateToVideo('previous');
  };

  // Function to fetch videos for a specific page/range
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
          "skip": Math.floor(skip / VIDEO_SEARCH_API_LIMIT), // Variable name is skip, value is page number minus 1
          "limit": limit
        })
      });

      if (response.ok) {
        const data = await response.json();
        if (data.code === 200 && data.data && data.data.searchResults) {
          console.log(`✅ Fetched ${data.data.searchResults.length} videos for page ${pageNumber} (skip: ${skip})`);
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

  // Function to check if we need to fetch more data
  const checkAndFetchMissingData = useCallback(async (targetPosition) => {
    if (!jwtToken || !userId || env === "standalone") return null;
    
    const pendingVideoData = localStorage.getItem("pendingVideoData");
    const pendingVideoCount = localStorage.getItem("pendingVideoCount");
    
    if (!pendingVideoData || !pendingVideoCount) {
      console.log("🔄 No pending video data found, need to fetch from API");
      return null;
    }
    
    try {
      const videos = JSON.parse(pendingVideoData);
      const totalCount = parseInt(pendingVideoCount);
      
      // Check if target position is within our current data
      if (targetPosition <= videos.length && videos[targetPosition - 1] !== null) {
        console.log(`✅ Target video ${targetPosition} already available in localStorage`);
        return videos[targetPosition - 1];
      }
      
      // Check if we have incomplete data
      const actualVideosCount = videos.filter(v => v !== null).length;
      if (actualVideosCount < totalCount) {
        console.log(`🔄 Incomplete dataset: ${actualVideosCount}/${totalCount} videos`);
        console.log(`📡 Need to fetch missing data for position ${targetPosition}`);
        
        // Calculate which page contains the target position
        const targetPage = Math.ceil(targetPosition / VIDEO_SEARCH_API_LIMIT);
        const targetSkip = (targetPage - 1) * VIDEO_SEARCH_API_LIMIT;
        
                 console.log(`📡 Fetching page ${targetPage} (skip: ${targetSkip}, sending skip=${targetPage - 1}) for position ${targetPosition}`);
        
        const newData = await fetchVideosForRange(targetSkip, VIDEO_SEARCH_API_LIMIT);
        if (newData && newData.searchResults && newData.searchResults.length > 0) {
          // Update the pending video data
          for (let i = 0; i < newData.searchResults.length; i++) {
            videos[targetSkip + i] = newData.searchResults[i];
          }
          
          localStorage.setItem("pendingVideoData", JSON.stringify(videos));
          console.log(`📊 Updated pending video data with page ${targetPage}`);
          
          // Return the target video if it's now available
          if (targetPosition <= videos.length && videos[targetPosition - 1] !== null) {
            console.log(`✅ Found target video after fetching: ${videos[targetPosition - 1]._id}`);
            return videos[targetPosition - 1];
          }
        }
      }
      
      console.log(`❌ Could not fetch target video for position ${targetPosition}`);
      return null;
    } catch (error) {
      console.error("Error checking and fetching missing data:", error);
      return null;
    }
  }, [jwtToken, userId, env, fetchVideosForRange]);

  // Function to fetch missing videos in the dataset
  const fetchMissingVideos = useCallback(async () => {
    if (!jwtToken || !userId || env === "standalone") return;
    
    const pendingVideoData = localStorage.getItem("pendingVideoData");
    const pendingVideoCount = localStorage.getItem("pendingVideoCount");
    
    if (!pendingVideoData || !pendingVideoCount) return;
    
    try {
      const videos = JSON.parse(pendingVideoData);
      const expectedCount = parseInt(pendingVideoCount);
      
      // Find ranges with missing videos (null values)
      const missingRanges = [];
      let startIndex = -1;
      
      for (let i = 0; i < videos.length; i++) {
        if (videos[i] === null) {
          if (startIndex === -1) {
            startIndex = i;
          }
        } else {
          if (startIndex !== -1) {
            missingRanges.push({ start: startIndex, end: i - 1 });
            startIndex = -1;
          }
        }
      }
      
      // Handle case where missing videos are at the end
      if (startIndex !== -1) {
        missingRanges.push({ start: startIndex, end: videos.length - 1 });
      }
      
      console.log(`🔍 Found ${missingRanges.length} missing video ranges:`, missingRanges);
      
      // Fetch missing videos for each range
      for (const range of missingRanges) {
        const skip = range.start;
        const limit = range.end - range.start + 1;
        
        console.log(`🔄 Fetching missing videos for range ${skip}-${skip + limit}`);
        
        const newData = await fetchVideosForRange(skip, limit);
        if (newData && newData.searchResults) {
          // Update the dataset with fetched videos
          for (let i = 0; i < newData.searchResults.length; i++) {
            videos[skip + i] = newData.searchResults[i];
          }
          
          console.log(`✅ Fetched ${newData.searchResults.length} videos for range ${skip}-${skip + limit}`);
        }
      }
      
      // Update localStorage with the complete dataset
      localStorage.setItem("pendingVideoData", JSON.stringify(videos));
      console.log(`💾 Updated pending video dataset with missing videos`);
      
    } catch (error) {
      console.error("Error fetching missing videos:", error);
    }
  }, [jwtToken, userId, env, fetchVideosForRange]);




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

  // Single API call to fetch all videos once and store in localStorage - using 9 videos per page
  useEffect(() => {
    let isMounted = true;
    let fetchTimeout;

    const shouldFetchVideos = () => {
      // Check if we already have the full dataset in localStorage
      const fullVideoList = localStorage.getItem("fullVideoList");
      const fullVideoCount = localStorage.getItem("fullVideoCount");
      
      if (fullVideoList && fullVideoCount) {
        try {
          const parsedList = JSON.parse(fullVideoList);
          const expectedCount = parseInt(fullVideoCount);
          if (parsedList.length >= expectedCount) {
            console.log("✅ Full dataset already available in localStorage");
            return false;
          } else {
            console.log(`⚠️ Incomplete dataset: ${parsedList.length}/${expectedCount} videos`);
          }
        } catch (error) {
          console.warn("Error parsing stored video list, will refetch");
        }
      } else {
        console.log("🔄 No full dataset found in localStorage, will fetch");
      }
      
      // Don't fetch if we're in standalone mode
      if (env === "standalone") return false;
      
      // Don't fetch if we don't have required tokens
      if (!jwtToken || !userId) return false;
      
      // Don't fetch if already fetching
      if (isFetchingVideos) return false;
      
      return true;
    };

    const performSingleFetch = async () => {
      if (!shouldFetchVideos()) return;
      
      console.log("🚀 Fetching ALL videos with pagination using 9 videos per page");
      setIsFetchingVideos(true);
      
      try {
        const allVideos = [];
        let skip = 0;
        const limit = VIDEO_SEARCH_API_LIMIT; // Use 9 videos per request (same as pagination)
        let hasMoreVideos = true;
        let totalCount = 0;
        let requestCount = 0;
        
        while (hasMoreVideos && isMounted) {
          requestCount++;
          const pageNumber = Math.floor(skip / limit) + 1;
          console.log(`📡 API Request ${requestCount}: Fetching videos ${skip + 1} to ${skip + limit} (page: ${pageNumber}, skip: ${skip})`);
          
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
              "skip": Math.floor(skip / VIDEO_SEARCH_API_LIMIT), // Variable name is skip, value is page number minus 1
              "limit": limit
            })
          });

          if (response.ok) {
            const data = await response.json();
            if (data.code === 200 && data.data && data.data.searchResults) {
              const videos = data.data.searchResults;
              allVideos.push(...videos);
              
              // Store the total count from the first response
              if (skip === 0) {
                totalCount = data.data.totalNumberOfRecords || 0;
                console.log(`📊 Total videos available: ${totalCount}`);
              }
              
              console.log(`📄 Fetched ${videos.length} videos (page: ${pageNumber}, skip: ${skip}, total so far: ${allVideos.length}/${totalCount})`);
              
              // Check if we've fetched all videos
              if (videos.length < limit || allVideos.length >= totalCount) {
                hasMoreVideos = false;
                console.log(`✅ Completed fetching all videos: ${allVideos.length}/${totalCount}`);
              } else {
                skip += limit;
                console.log(`🔄 Continuing to next batch: skip=${skip}`);
              }
            } else {
              console.warn(`❌ API response error: ${data.message || 'Unknown error'}`);
              hasMoreVideos = false;
            }
          } else {
            console.error(`❌ HTTP error: ${response.status} ${response.statusText}`);
            hasMoreVideos = false;
          }
        }
        
        if (isMounted && allVideos.length > 0) {
          // Store in localStorage with the actual total count
          localStorage.setItem("fullVideoList", JSON.stringify(allVideos));
          localStorage.setItem("fullVideoCount", totalCount.toString());
          
          console.log(`🎉 Successfully fetched ${allVideos.length} videos out of ${totalCount} total`);
          console.log(`💾 Stored complete dataset in localStorage`);
          
          // Update state with the total count
          setAllVideos(allVideos);
          setTotalVideos(totalCount);
        }
      } catch (error) {
        console.error("Error fetching all videos:", error);
      } finally {
        if (isMounted) {
          setIsFetchingVideos(false);
        }
      }
    };

    // Single fetch with delay to avoid conflicts
    fetchTimeout = setTimeout(() => {
      if (isMounted) {
        performSingleFetch();
      }
    }, 1000);

    // Cleanup function
    return () => {
      isMounted = false;
      if (fetchTimeout) clearTimeout(fetchTimeout);
    };
  }, [jwtToken, userId, env]); // Remove totalNumberOfRecords dependency

  // Function to check if pending video data is stale (older than 1 hour)
  const isPendingVideoDataStale = useCallback(() => {
    const lastUpdated = localStorage.getItem("pendingVideoLastUpdated");
    if (!lastUpdated) return true;
    
    const oneHour = 60 * 60 * 1000; // 1 hour in milliseconds
    const isStale = Date.now() - parseInt(lastUpdated) > oneHour;
    
    if (isStale) {
      console.log("⏰ Pending video data is stale (older than 1 hour)");
    }
    
    return isStale;
  }, []);

  // Function to clear old pending video data (useful for debugging or when data is corrupted)
  const clearPendingVideoData = useCallback(() => {
    localStorage.removeItem("pendingVideoData");
    localStorage.removeItem("pendingVideoCount");
    localStorage.removeItem("pendingVideoLastUpdated");
    console.log("🗑️ Cleared pending video data from localStorage");
  }, []);

  // Ensure full dataset is available on component mount
  useEffect(() => {
    if (jwtToken && userId && env !== "standalone") {
      // Check if pending video data is stale
      if (isPendingVideoDataStale()) {
        console.log("🔄 Clearing stale pending video data");
        clearPendingVideoData();
      }
      
      // Check if we have a complete dataset
      const { videos, count } = getVideosFromLocalStorage();
      const expectedCount = parseInt(localStorage.getItem("pendingVideoCount") || "0");
      
      console.log(`🔍 Dataset validation: ${videos.length}/${expectedCount} videos`);
      
      if (videos.length < expectedCount || videos.length === 0) {
        console.log(`⚠️ Incomplete dataset detected: ${videos.length}/${expectedCount} videos`);
        console.log(`🔄 Will fetch missing videos when needed during navigation`);
        
        // Don't clear data, just set what we have
        if (videos.length > 0) {
          setAllVideos(videos);
          setTotalVideos(expectedCount);
        }
      } else {
        console.log(`✅ Complete dataset available: ${videos.length}/${expectedCount} videos`);
        setAllVideos(videos);
        setTotalVideos(expectedCount);
        
        // Check if there are missing videos in the dataset
        const pendingVideoData = localStorage.getItem("pendingVideoData");
        if (pendingVideoData) {
          try {
            const allVideos = JSON.parse(pendingVideoData);
            const hasNullVideos = allVideos.some(video => video === null);
            
            if (hasNullVideos) {
              console.log(`🔄 Found null placeholders in dataset, will fetch missing videos when needed`);
            }
          } catch (error) {
            console.error("Error checking for missing videos:", error);
          }
        }
      }
    }
  }, [jwtToken, userId, env, ensureFullDataset, getVideosFromLocalStorage, fetchMissingVideos, isPendingVideoDataStale, clearPendingVideoData]);

  // Dispatch to get video count when component loads (only once)
  useEffect(() => {
    if (jwtToken && userId && env !== "standalone") {
      dispatch(getAllPostCounts(jwtToken, {
        "condition": {
          "state": ["review_requested"],
          "searchTerm": ""
        },
      }));
    }
  }, [jwtToken, userId, env, dispatch]);

  // Update video list when video data changes
  useEffect(() => {
    if (videoData) {
      const filteredVideos = env === "standalone" 
        ? videoData.filter(video => video.state === "review_requested")
        : videoData;
      
      setVideoList(filteredVideos);
      setTotalVideos(filteredVideos.length);
      
      // Update localStorage with the current total count from Redux
      if (totalNumberOfRecords && totalNumberOfRecords !== filteredVideos.length) {
        localStorage.setItem("fullVideoCount", totalNumberOfRecords.toString());
        console.log(`📊 Updated fullVideoCount to ${totalNumberOfRecords} from Redux state`);
      }
    }
  }, [videoData, videoId, env, totalNumberOfRecords]);

  // Debug log for video counts (no API calls)
  useEffect(() => {
    console.log("Video Count Debug:", {
      videoDataLength: videoData?.length || 0,
      totalNumberOfRecords,
      postCountData: postCountData?.data?.count,
      allVideosLength: allVideos.length,
      totalVideos,
      globalPosition: calculateGlobalPosition().currentPosition,
      videoId,
      localStorageFullVideoCount: localStorage.getItem("fullVideoCount"),
      searchResults: localStorage.getItem("searchResults") ? "exists" : "missing"
    });
  }, [videoData?.length, totalNumberOfRecords, postCountData?.data?.count, allVideos.length, totalVideos, videoId, calculateGlobalPosition]);

  // Restore video list from localStorage if available
  useEffect(() => {
    const { videos, count } = getVideosFromLocalStorage();
    
    console.log("🔍 Checking localStorage for video data...");
    console.log("videos found:", videos.length);
    console.log("total count:", count);
    
    if (videos.length > 0 && count > 0) {
      setAllVideos(videos);
      setTotalVideos(count);
      console.log(`✅ Restored video list from localStorage: ${videos.length} videos, total count: ${count}`);
      
      // Debug: Show first few video IDs
      console.log("🎬 First 5 video IDs:", videos.slice(0, 5).map(v => v._id));
      console.log("🎬 Last 5 video IDs:", videos.slice(-5).map(v => v._id));
    } else {
      console.log("⚠️ No video data found in localStorage, will fetch via single API call");
    }
  }, [getVideosFromLocalStorage]);

  // Update data state when videoId changes (for thumbnail loading)
  useEffect(() => {
    if (videoId) {
      const reviewPostId = localStorage.getItem('reviewPostId');
      const reviewPost = JSON.parse(localStorage.getItem(`${reviewPostId}_reviewPost`));
      
      if (reviewPost && reviewPost._id === videoId) {
        console.log("🔄 Updating data state for thumbnail loading:", reviewPost._id);
        setData(reviewPost);
        
        // Force refresh state from page context
        const pageContext = localStorage.getItem("currentPageContext");
        if (pageContext) {
          try {
            const context = JSON.parse(pageContext);
            const page = context.currentPage;
            const videoIndex = context.currentIndex;
            
                    // Validate and correct the skip value using new formula
        const expectedSkip = page - 1; // Use new skip formula: skip = pageNumber - 1
        const correctedSkip = context.skip !== expectedSkip ? expectedSkip : context.skip;
        const prevPosition = correctedSkip * VIDEO_SEARCH_API_LIMIT; // Calculate previous position from skip
            
            // Always update state from context to ensure accuracy
            setCurrentPage(page);
            setCurrentVideoIndex(videoIndex);
            setPreviousPosition(prevPosition);
            
            // Update localStorage with the correct values from context
            localStorage.setItem("currentPage", page.toString());
            localStorage.setItem("currentVideoIndex", videoIndex.toString());
            localStorage.setItem("previousPosition", prevPosition.toString());
            
            // Update the page context with corrected values
            const correctedContext = {
              ...context,
              skip: correctedSkip,
              previousPosition: prevPosition
            };
            localStorage.setItem("currentPageContext", JSON.stringify(correctedContext));
            
            console.log(`📍 Force refreshed from context: Page ${page}, Index ${videoIndex}, Previous Position ${prevPosition} (corrected skip: ${correctedSkip})`);
          } catch (e) {
            console.error("Error parsing page context:", e);
          }
        }
        
        // Update global position
        const { currentPosition } = calculateGlobalPosition();
        localStorage.setItem("currentVideoGlobalPosition", currentPosition.toString());
        setCurrentGlobalPosition(currentPosition);
        console.log(`📍 Updated global position: ${currentPosition}`);
        
        // Validate and log the final state
        console.log(`🔍 Final State Validation:`, {
          currentPage,
          currentVideoIndex,
          previousPosition,
          calculatedPosition: currentPosition,
          storedPage: localStorage.getItem("currentPage"),
          storedVideoIndex: localStorage.getItem("currentVideoIndex"),
          storedPreviousPosition: localStorage.getItem("previousPosition"),
          pageContext: localStorage.getItem("currentPageContext")
        });
      }
    }
  }, [videoId, calculateGlobalPosition]);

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


  useEffect(() => {
    localStorage.setItem(`latestAiFeedbackState_${postId}`,aiFeedbackState);

   if(aiFeedbackState ===  AI_FEEDBACK_REVIEW_REQUESTED)
   {
      try 
      {
        startPollingAiFeedbackState();
      } 
      catch (pollingError) 
      {
        console.error("Polling error:", pollingError);
      }
   }

  } , [aiFeedbackState]);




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

  useEffect(() => {

    console.log("ai feedback state is" ,isGeneratingFeedback);
    const fetchData = async () => {
      
      // try {
        
      //   dispatch(isStarted_GetFetchVideoContent());

      //   const response = await fetch(url, {
      //     method: "GET",
      //   });

      //   if (!response.ok) {
      //     throw new Error("Failed to fetch video");
      //   }

      //   const reader = response.body.getReader();
      //   const stream = new ReadableStream({
      //     start(controller) {
      //       return pump();
      //       function pump() {
      //         return reader.read().then(({ done, value }) => {
      //           if (done) {
      //             controller.close();
      //             return;
      //           }
      //           controller.enqueue(value);
      //           return pump();
      //         });
      //       }
      //     },
      //   });

      //   const responseBlob = await new Response(stream).blob();
      //   const file = new File([responseBlob], "video.mp4", {
      //     type: "video/mp4",
      //   });
      //   const fr = new FileReader();
      //   fr.readAsDataURL(file);
      //   fr.addEventListener("load", () => {
      //     const res = fr.result;
      //     dispatch(success_GetFetchVideoContent(res));
      //     setVideoLoaded(true);
      //     setVideoKey(Date.now()); 
      //   });
      // } catch (error) {
      //   dispatch(
      //     error_GetFetchVideoContent(
      //       error.message || "Error while fetching video"
      //     )
      //   );
      //   console.error("Error fetching video:", error);
      // } finally {
      //   setLoading(false);
      // }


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
          finally 
          {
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
  const { videos: localStorageVideos } = getVideosFromLocalStorage();
  console.log("🎯 Current State:", {
    allVideosLength: allVideos.length,
    localStorageVideosLength: localStorageVideos.length,
    totalVideos,
    totalNumberOfRecords,
    pendingVideoCount: localStorage.getItem("pendingVideoCount"),
    globalPosition: calculateGlobalPosition().currentPosition,
    totalCount: calculateGlobalPosition().totalInSearch,
    videoId,
    pendingVideoData: localStorage.getItem("pendingVideoData") ? "exists" : "missing",
    pendingVideoCount: localStorage.getItem("pendingVideoCount"),
    searchResults: localStorage.getItem("searchResults") ? "exists" : "missing",
    searchText: localStorage.getItem("searchText_Pending"),
    storedGlobalPosition: localStorage.getItem("currentVideoGlobalPosition"),
    pageContext: localStorage.getItem("currentPageContext") ? "exists" : "missing",
    datasetComplete: localStorageVideos.length >= parseInt(localStorage.getItem("pendingVideoCount") || "0")
  });

  // Additional debug logging for position validation
  useEffect(() => {
    const pageContext = localStorage.getItem("currentPageContext");
    const storedGlobalPosition = localStorage.getItem("currentVideoGlobalPosition");
    const storedCount = localStorage.getItem("pendingVideoCount");
    
    if (pageContext && storedGlobalPosition && storedCount) {
      try {
        const context = JSON.parse(pageContext);
        
        // Validate and correct the skip value using new formula
        const expectedSkip = context.currentPage - 1; // Use new skip formula: skip = pageNumber - 1
        const correctedSkip = context.skip !== expectedSkip ? expectedSkip : context.skip;
        
        // Use corrected values for calculation
        const calculatedPosition = (correctedSkip * VIDEO_SEARCH_API_LIMIT) + context.currentIndex + 1;
        const storedPosition = parseInt(storedGlobalPosition);
        
        console.log("🔍 Position Validation Debug:", {
          storedPosition,
          calculatedPosition,
          context,
          correctedSkip,
          expectedSkip,
          videoId,
          isMatch: storedPosition === calculatedPosition,
          difference: storedPosition - calculatedPosition
        });
        
        // If there's a mismatch, correct it immediately
        if (storedPosition !== calculatedPosition) {
          console.warn(`⚠️ Position mismatch detected on mount: ${storedPosition} vs ${calculatedPosition}`);
          localStorage.setItem("currentVideoGlobalPosition", calculatedPosition.toString());
          setCurrentGlobalPosition(calculatedPosition); // Update state too
          
          // Also update the page context with corrected skip
          const correctedContext = {
            ...context,
            skip: correctedSkip
          };
          localStorage.setItem("currentPageContext", JSON.stringify(correctedContext));
          
          console.log(`🔧 Corrected global position from ${storedPosition} to ${calculatedPosition} and skip from ${context.skip} to ${correctedSkip}`);
          // Trigger re-render after correction
          setPositionUpdateTrigger(prev => prev + 1);
        }
        
        // Run additional validation inline
        console.log("🔍 Position Validation:", {
          page: context.currentPage,
          originalSkip: context.skip,
          correctedSkip,
          indexInPage: context.currentIndex,
          calculatedPosition,
          storedPosition,
          isCorrect: calculatedPosition === storedPosition,
          expectedSkip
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
          const skip = page - 1; // Use new skip formula
          const calculatedGlobalPosition = (skip * VIDEO_SEARCH_API_LIMIT) + indexInPage + 1;
          const isCorrect = calculatedGlobalPosition === expectedGlobalPosition;
          
          console.log(`📊 Test: Page ${page}, Index ${indexInPage} → Expected: ${expectedGlobalPosition}, Calculated: ${calculatedGlobalPosition}, Skip: ${skip} ${isCorrect ? '✅' : '❌'}`);
        });
      } catch (e) {
        console.error("Error parsing page context for debug:", e);
      }
    }
  }, [videoId]);

  // Monitor localStorage changes for position updates
  useEffect(() => {
    const handleStorageChange = (e) => {
      if (e.key === "currentVideoGlobalPosition" || e.key === "currentPageContext") {
        console.log("🔄 Position change detected in localStorage:", e.key, e.newValue);
        setPositionUpdateTrigger(prev => prev + 1);
      }
    };

    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

  // Monitor page context changes and update state accordingly
  useEffect(() => {
    const pageContext = localStorage.getItem("currentPageContext");
    if (pageContext) {
      try {
        const context = JSON.parse(pageContext);
        const newPage = context.currentPage;
        const newVideoIndex = context.currentIndex;
        const newPreviousPosition = (newPage - 1) * VIDEO_SEARCH_API_LIMIT;
        
        // Only update if values have changed
        if (newPage !== currentPage || newVideoIndex !== currentVideoIndex) {
          console.log(`🔄 Page context changed:`, {
            from: { page: currentPage, index: currentVideoIndex },
            to: { page: newPage, index: newVideoIndex, previousPosition: newPreviousPosition, skip: newPage - 1 }
          });
          
          setCurrentPage(newPage);
          setCurrentVideoIndex(newVideoIndex);
          setPreviousPosition(newPreviousPosition);
          
          // Update localStorage to ensure consistency
          localStorage.setItem("currentPage", newPage.toString());
          localStorage.setItem("currentVideoIndex", newVideoIndex.toString());
          localStorage.setItem("previousPosition", newPreviousPosition.toString());
          
          // Force update global position calculation
          const newGlobalPosition = newPreviousPosition + newVideoIndex + 1;
          setCurrentGlobalPosition(newGlobalPosition);
          localStorage.setItem("currentVideoGlobalPosition", newGlobalPosition.toString());
          
          console.log(`📍 Updated global position from context: ${newGlobalPosition}`);
          
          // Trigger re-render
          setPositionUpdateTrigger(prev => prev + 1);
        }
      } catch (e) {
        console.error("Error processing page context change:", e);
      }
    }
  }, [currentPage, currentVideoIndex]);



  // Add debug functions to window for easy access
  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.checkPendingVideoData = () => {
        const { videos, count } = getVideosFromLocalStorage();
        console.log("📊 Pending Video Data Status:", {
          totalVideos: videos.length,
          expectedCount: count,
          completionRate: count > 0 ? `${Math.round((videos.length / count) * 100)}%` : "0%",
          currentPosition: calculateGlobalPosition().currentPosition,
          totalInSearch: calculateGlobalPosition().totalInSearch
        });
      };
      
      window.clearPendingVideoData = clearPendingVideoData;
      window.isPendingVideoDataStale = isPendingVideoDataStale;
      
      console.log("🔧 CreateFeedback Debug functions added to window:");
      console.log("- checkPendingVideoData() - Check pending video data status");
      console.log("- clearPendingVideoData() - Clear pending video data");
      console.log("- isPendingVideoDataStale() - Check if data is stale");
    }
  }, [getVideosFromLocalStorage, calculateGlobalPosition, clearPendingVideoData, isPendingVideoDataStale]);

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
            {(totalVideos > 1 || postCountData?.data?.count > 1 || totalNumberOfRecords > 1 || allVideos.length > 1) && (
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
