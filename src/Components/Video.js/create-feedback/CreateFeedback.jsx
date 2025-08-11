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
  const [currentVideoIndex, setCurrentVideoIndex] = useState(0);
  const [videoList, setVideoList] = useState([]);
  const [totalVideos, setTotalVideos] = useState(0);
  const [isNavigating, setIsNavigating] = useState(false);
  const [isFetchingVideos, setIsFetchingVideos] = useState(false);
  const [allVideos, setAllVideos] = useState([]); // Store all videos for navigation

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
  const [contentRect, setContentRect] = useState({ width: 0, height: 0 });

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

  // Video navigation functions
  const fetchAllVideosForNavigation = useCallback(async () => {
    if (!jwtToken || !userId || env === "standalone") return;
    
    // Prevent multiple simultaneous API calls
    if (isFetchingVideos) {
      console.log("⚠️ Already fetching videos, skipping duplicate call");
      return;
    }
    
    console.log("🚀 fetchAllVideosForNavigation called");
    setIsFetchingVideos(true);
    
    try {
      // Always fetch the complete list with a high limit to ensure we get all videos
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
            "searchTerm": ""
          },
          "sort": { "updatedAt": -1 },
          "skip": 0,
          "limit": 50 // High limit to ensure we get all videos (you have 10, so 50 is safe)
        })
      });

      if (response.ok) {
        const data = await response.json();
        if (data.code === 200 && data.data && data.data.searchResults) {
          const allVideos = data.data.searchResults;
          const actualTotalCount = data.data.totalNumberOfRecords || allVideos.length;
          
          setAllVideos(allVideos);
          setTotalVideos(actualTotalCount);
          console.log(`✅ Successfully fetched ${allVideos.length} videos for navigation, total count: ${actualTotalCount}`);
          console.log("🎬 All video IDs:", allVideos.map(v => v._id));
          
          // Store the full data in localStorage for persistence
          localStorage.setItem("fullVideoList", JSON.stringify(allVideos));
          localStorage.setItem("fullVideoCount", actualTotalCount.toString());
          
          // Update Redux state if needed
          if (actualTotalCount !== totalNumberOfRecords) {
            console.log(`🔄 Updating Redux totalNumberOfRecords from ${totalNumberOfRecords} to ${actualTotalCount}`);
          }
          
          // Ensure the count is properly set even if it's different from what we expected
          console.log(`📊 Final count: ${actualTotalCount} (API returned ${data.data.totalNumberOfRecords}, we have ${allVideos.length} videos)`);
        } else {
          console.warn("❌ API response format unexpected:", data);
        }
      } else {
        console.error("❌ Failed to fetch videos:", response.status, response.statusText);
      }
    } catch (error) {
      console.error("Error fetching all videos for navigation:", error);
    } finally {
      setIsFetchingVideos(false);
    }
  }, [jwtToken, userId, env, totalNumberOfRecords, isFetchingVideos]);

  const fetchVideoList = useCallback(async () => {
    if (!jwtToken || !userId || env === "standalone") return;
    
    try {
      // Always fetch with a high limit to ensure we get all videos
      dispatch(getVideos(jwtToken, {
        "condition": {
          "state": ["review_requested"],
          "searchTerm": ""
        },
        "sort": { "updatedAt": -1 },
        "skip": 0,
        "limit": 50, // High limit to ensure we get all videos (you have 10, so 50 is safe)
      }));
    } catch (error) {
      console.error("Error fetching video list:", error);
    }
  }, [jwtToken, userId, env, dispatch]);

  const findCurrentVideoIndex = useCallback(() => {
    if (!videoId) return 0;
    
    // Check if we have search results for finding current index
    const searchResults = localStorage.getItem("searchResults");
    const searchTerm = localStorage.getItem("searchText_Pending");
    
    if (searchResults && searchTerm) {
      // Use search results for finding current index
      const searchVideos = JSON.parse(searchResults);
      const index = searchVideos.findIndex(video => video._id === videoId);
      return index >= 0 ? index : 0;
    } else {
      // Use full dataset for finding current index
      const videosToSearch = allVideos.length > 0 ? allVideos : 
        (env === "standalone" 
          ? videoData.filter(video => video.state === "review_requested")
          : videoData);
      
      const index = videosToSearch.findIndex(video => video._id === videoId);
      return index >= 0 ? index : 0;
    }
  }, [allVideos, videoData, videoId, env]);

  // Get the current page number and calculate global position
  const getCurrentPageAndGlobalPosition = useCallback(() => {
    if (!videoId || allVideos.length === 0) return { page: 1, globalPosition: 1 };
    
    const currentIndex = findCurrentVideoIndex();
    const videosPerPage = 9; // Based on your description
    const currentPage = Math.floor(currentIndex / videosPerPage) + 1;
    const globalPosition = currentIndex + 1;
    
    return { page: currentPage, globalPosition };
  }, [videoId, allVideos.length, findCurrentVideoIndex]);

  // Get the current position - use search results count when search is active
  const getCurrentSearchPosition = useCallback(() => {
    // Check if we have search results for navigation
    const searchResults = localStorage.getItem("searchResults");
    const searchTerm = localStorage.getItem("searchText_Pending");
    const searchResultsCount = parseInt(localStorage.getItem("searchResultsCount") || "0");
    
    if (searchResults && searchTerm && searchResultsCount > 0) {
      // Use search results for navigation
      const searchVideos = JSON.parse(searchResults);
      const currentIndex = searchVideos.findIndex(video => video._id === videoId);
      const currentPosition = currentIndex + 1;
      
      // Use the stored count from API response (which should be the total count, not just displayed count)
      const totalInSearch = searchResultsCount;
      
      console.log(`🔍 Search navigation: ${currentPosition}/${totalInSearch} (search found: ${searchVideos.length} videos for term "${searchTerm}", API total: ${searchResultsCount})`);
      return { currentPosition, totalInSearch };
    } else {
      // Use total count when no search is active
      const fullVideoCount = parseInt(localStorage.getItem("fullVideoCount") || "0");
      const totalCount = fullVideoCount > 0 ? fullVideoCount : allVideos.length;
      
      if (!videoId || totalCount === 0) return { currentPosition: 1, totalInSearch: totalCount };
      
      const currentIndex = findCurrentVideoIndex();
      const currentPosition = currentIndex + 1;
      
      console.log(`📊 Total navigation: ${currentPosition}/${totalCount} (fullVideoCount: ${fullVideoCount}, allVideos: ${allVideos.length})`);
      return { currentPosition, totalInSearch: totalCount };
    }
  }, [videoId, allVideos.length, findCurrentVideoIndex]);

  // Always ensure we have the full dataset for navigation
  const ensureFullDataset = useCallback(async () => {
    if (!jwtToken || !userId || env === "standalone") return;
    
    // Check if we have the full dataset
    const fullVideoList = localStorage.getItem("fullVideoList");
    const fullVideoCount = localStorage.getItem("fullVideoCount");
    
    // If we don't have full dataset or it's incomplete, fetch it
    if (!fullVideoList || !fullVideoCount || allVideos.length < parseInt(fullVideoCount)) {
      console.log("🔄 Ensuring full dataset is available...");
      await fetchAllVideosForNavigation();
    }
  }, [jwtToken, userId, env, allVideos.length, fetchAllVideosForNavigation]);

  const navigateToVideo = useCallback(async (direction) => {
    if (isNavigating) return;
    
    console.log("🔍 Navigation Debug:", {
      allVideosLength: allVideos.length,
      videoDataLength: videoData?.length || 0,
      fullVideoCount: localStorage.getItem("fullVideoCount"),
      currentVideoIndex,
      direction
    });
    
    // Always ensure we have the full dataset before navigation
    await ensureFullDataset();
    
    // Use search results for navigation when search is active, otherwise use full dataset
    const searchResults = localStorage.getItem("searchResults");
    const searchTerm = localStorage.getItem("searchText_Pending");
    
    let videosToNavigate;
    if (searchResults && searchTerm) {
      // Use search results for navigation
      videosToNavigate = JSON.parse(searchResults);
      console.log(`🔍 Using search results for navigation: ${videosToNavigate.length} videos`);
    } else {
      // Use full dataset for navigation
      videosToNavigate = allVideos.length > 0 ? allVideos : 
        (env === "standalone" 
          ? videoData.filter(video => video.state === "review_requested")
          : videoData);
      console.log(`📊 Using full dataset for navigation: ${videosToNavigate.length} videos`);
    }
    
    console.log("🎯 Navigation Debug:", {
      allVideosLength: allVideos.length,
      videosToNavigateLength: videosToNavigate.length,
      currentVideoIndex,
      direction,
      totalVideos,
      fullVideoCount: localStorage.getItem("fullVideoCount")
    });
    
    if (!videosToNavigate || videosToNavigate.length === 0) return;
    
    setIsNavigating(true);
    
    try {
      const currentIndex = findCurrentVideoIndex();
      let newIndex;
      
      if (direction === 'next') {
        // Navigate within the current video list (search results or all videos)
        newIndex = currentIndex < videosToNavigate.length - 1 ? currentIndex + 1 : currentIndex;
        console.log(`➡️ Next navigation: currentIndex=${currentIndex}, totalVideos=${videosToNavigate.length}, newIndex=${newIndex}`);
      } else {
        newIndex = currentIndex > 0 ? currentIndex - 1 : currentIndex;
        console.log(`⬅️ Previous navigation: currentIndex=${currentIndex}, newIndex=${newIndex}`);
      }
      
       if (newIndex !== currentIndex) {
         // Check if we have the video at this index, if not, we need to fetch the complete list
         if (!videosToNavigate[newIndex]) {
           console.warn(`⚠️ Video at index ${newIndex} not found in current array (length: ${videosToNavigate.length})`);
           console.log("🔄 Fetching complete video list for navigation...");
           await fetchAllVideosForNavigation();
           return; // Exit and let the user try again
         }
         
         const nextVideo = videosToNavigate[newIndex];
         
         // Navigation message removed for cleaner UX
         
         // Store video list in localStorage for persistence
         localStorage.setItem("pendingVideoList", JSON.stringify(videosToNavigate));
         localStorage.setItem("currentVideoIndex", newIndex.toString());
         localStorage.setItem("totalVideosCount", videosToNavigate.length.toString());
         
         // Update localStorage with new video data first
         const videoLinkInObjectStore = nextVideo.game[0].path;
         const aiFeedbackState = nextVideo?.aiFeedbackState ? nextVideo.aiFeedbackState : "created";
         
         localStorage.setItem("reviewPostId", nextVideo._id);
         localStorage.setItem(`${nextVideo._id}_reviewPost`, JSON.stringify(nextVideo));
         localStorage.setItem("videoLinkInObjectStore", videoLinkInObjectStore);
         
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
         
         // Small delay to ensure state updates are processed
         setTimeout(() => {
           // Clean up current video player safely
           try {
             if (playerRef.current) {
               playerRef.current.dispose();
               playerRef.current = null;
             }
           } catch (disposeError) {
             console.warn("Error disposing video player:", disposeError);
           }
           
           // Navigate to new video using React Router
           navigate(`/coach_flow/pending-video/feedback/${nextVideo._id}`, { 
             state: { 
               videoTags: nextVideo.tags,
               aiFeedbackState: aiFeedbackState
             },
             replace: true // Replace current history entry
           });
         }, 50);
       }
    } catch (error) {
      console.error("Error navigating to video:", error);
      toast.error("Error navigating to video");
    } finally {
      setIsNavigating(false);
    }
  }, [allVideos, videoData, videoId, env, isNavigating, findCurrentVideoIndex, navigate]);

  const handleNextVideo = () => navigateToVideo('next');
  const handlePreviousVideo = () => navigateToVideo('previous');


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

  // Consolidated video data fetching - single useEffect to prevent multiple API calls
  useEffect(() => {
    let isMounted = true;
    let fetchTimeout;

    const shouldFetchVideos = () => {
      // Don't fetch if we already have enough videos
      if (allVideos.length >= 19) return false;
      
      // Don't fetch if we're in standalone mode
      if (env === "standalone") return false;
      
      // Don't fetch if we don't have required tokens
      if (!jwtToken || !userId) return false;
      
      return true;
    };

    const performFetch = async () => {
      if (!shouldFetchVideos()) return;
      
      console.log("🚀 Single fetchAllVideosForNavigation call");
      await fetchAllVideosForNavigation();
    };

    // Initial fetch with delay to avoid conflicts
    fetchTimeout = setTimeout(() => {
      if (isMounted) {
        performFetch();
      }
    }, 500);

    // Cleanup function
    return () => {
      isMounted = false;
      if (fetchTimeout) clearTimeout(fetchTimeout);
    };
  }, [jwtToken, userId, env, allVideos.length]); // Only depend on essential values

  // Ensure full dataset is available on component mount
  useEffect(() => {
    if (jwtToken && userId && env !== "standalone") {
      ensureFullDataset();
    }
  }, [jwtToken, userId, env, ensureFullDataset]);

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

  // Update current video index when video data changes
  useEffect(() => {
    if (videoData) {
      const filteredVideos = env === "standalone" 
        ? videoData.filter(video => video.state === "review_requested")
        : videoData;
      
      setVideoList(filteredVideos);
      setTotalVideos(filteredVideos.length);
      setCurrentVideoIndex(findCurrentVideoIndex());
      
      // Update localStorage with the current total count from Redux
      if (totalNumberOfRecords && totalNumberOfRecords !== filteredVideos.length) {
        localStorage.setItem("fullVideoCount", totalNumberOfRecords.toString());
        console.log(`📊 Updated fullVideoCount to ${totalNumberOfRecords} from Redux state`);
      }
    }
  }, [videoData, videoId, env, findCurrentVideoIndex, totalNumberOfRecords]);

  // Debug log for video counts (no API calls)
  useEffect(() => {
    console.log("Video Count Debug:", {
      videoDataLength: videoData?.length || 0,
      totalNumberOfRecords,
      postCountData: postCountData?.data?.count,
      allVideosLength: allVideos.length,
      totalVideos,
      currentVideoIndex,
      videoId,
      localStorageFullVideoCount: localStorage.getItem("fullVideoCount"),
      searchResults: localStorage.getItem("searchResults") ? "exists" : "missing"
    });
  }, [videoData?.length, totalNumberOfRecords, postCountData?.data?.count, allVideos.length, totalVideos, currentVideoIndex, videoId]);

  // Restore video list from localStorage if available
  useEffect(() => {
    // First try to restore from full video list
    const fullVideoList = localStorage.getItem("fullVideoList");
    const fullVideoCount = localStorage.getItem("fullVideoCount");
    
    console.log("🔍 Checking localStorage for full video data...");
    console.log("fullVideoList exists:", !!fullVideoList);
    console.log("fullVideoCount:", fullVideoCount);
    
    if (fullVideoList && fullVideoCount) {
      try {
        const parsedVideoList = JSON.parse(fullVideoList);
        const parsedCount = parseInt(fullVideoCount);
        
        console.log("📊 Parsed video data:", {
          videoListLength: parsedVideoList.length,
          totalCount: parsedCount,
          isArray: Array.isArray(parsedVideoList)
        });
        
        if (Array.isArray(parsedVideoList) && parsedVideoList.length > 0) {
          // Check if we have the complete list (should be 19 videos)
          if (parsedVideoList.length >= parsedCount) {
            setAllVideos(parsedVideoList);
            setTotalVideos(parsedCount);
            console.log(`✅ Restored complete video list: ${parsedVideoList.length} videos, total count: ${parsedCount}`);
            
            // Debug: Show first few video IDs
            console.log("🎬 First 5 video IDs:", parsedVideoList.slice(0, 5).map(v => v._id));
            console.log("🎬 Last 5 video IDs:", parsedVideoList.slice(-5).map(v => v._id));
          } else {
            console.warn(`⚠️ Incomplete video list: ${parsedVideoList.length} videos but total count is ${parsedCount}`);
            // If incomplete, we'll fetch the full list later
            setAllVideos(parsedVideoList);
            setTotalVideos(parsedCount);
          }
        }
      } catch (error) {
        console.warn("❌ Error parsing full video list:", error);
        localStorage.removeItem("fullVideoList");
        localStorage.removeItem("fullVideoCount");
      }
    } else {
      console.log("⚠️ No full video data found in localStorage");
    }
    
    // Fallback to old storage method
    const storedVideoList = localStorage.getItem("pendingVideoList");
    const storedIndex = localStorage.getItem("currentVideoIndex");
    const storedTotalCount = localStorage.getItem("totalVideosCount");
    
    if (storedVideoList && storedIndex && !fullVideoList) {
      try {
        const parsedVideoList = JSON.parse(storedVideoList);
        const parsedIndex = parseInt(storedIndex);
        const parsedTotalCount = storedTotalCount ? parseInt(storedTotalCount) : parsedVideoList.length;
        
        if (Array.isArray(parsedVideoList) && parsedVideoList.length > 0) {
          setAllVideos(parsedVideoList);
          setTotalVideos(parsedTotalCount);
          setCurrentVideoIndex(parsedIndex);
          
          // Clear stored data after restoring
          localStorage.removeItem("pendingVideoList");
          localStorage.removeItem("currentVideoIndex");
          localStorage.removeItem("totalVideosCount");
        }
      } catch (error) {
        console.warn("Error parsing stored video list:", error);
        localStorage.removeItem("pendingVideoList");
        localStorage.removeItem("currentVideoIndex");
        localStorage.removeItem("totalVideosCount");
      }
    }
  }, []);

  // Update data state when videoId changes (for thumbnail loading)
  useEffect(() => {
    if (videoId) {
      const reviewPostId = localStorage.getItem('reviewPostId');
      const reviewPost = JSON.parse(localStorage.getItem(`${reviewPostId}_reviewPost`));
      
      if (reviewPost && reviewPost._id === videoId) {
        console.log("🔄 Updating data state for thumbnail loading:", reviewPost._id);
        setData(reviewPost);
      }
    }
  }, [videoId]);

  // Remove keyboard navigation - only use video player controls
  // useEffect(() => {
  //   const handleKeyPress = (event) => {
  //     if (event.target.tagName === 'TEXTAREA' || event.target.tagName === 'INPUT') {
  //       return; // Don't handle navigation when typing
  //     }
  //     
  //     switch (event.key) {
  //       case 'ArrowLeft':
  //         event.preventDefault();
  //         if (currentVideoIndex > 0) {
  //           handlePreviousVideo();
  //         }
  //         break;
  //       case 'ArrowRight':
  //         event.preventDefault();
  //         if (currentVideoIndex < totalVideos - 1) {
  //           handleNextVideo();
  //         }
  //         break;
  //       default:
  //         break;
  //     }
  //   };

  //   window.addEventListener('keydown', handleKeyPress);
  //   return () => window.removeEventListener('keydown', handleKeyPress);
  // }, [currentVideoIndex, totalVideos, handlePreviousVideo, handleNextVideo]);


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

      const currentTimes = playerRef?.current?.currentTime();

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
      // Add markers to the player
      if (playerRef.current && playerRef.current.markers) {
        const markers = updatedAnnotations.map((annotation) => ({
          time: annotation.timeRange.startTime,
          text: annotation?.comments?.[0]?.body.startsWith("data:audio")
            ? "Audio"
            : annotation?.comments?.[0]?.body || "Annotation", // Default text if no comment exists
        }));
        playerRef.current.markers.add(markers); // Add updated markers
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
    if (videoRef.current) {
      videoRef.current.pause();
      // TODO:check this line where is used
      setIsPaused(true);
    }
  };

  const handlePlayVideo = () => {
    // Pause any playing audio
    document.querySelectorAll('audio').forEach(audio => {
      audio.pause();
    });
    setPlayingAudioId(null);

    if (playerRef.current) {
      playerRef.current.play().catch((error) => {
        console.error("Error playing video:", error);
      });
      setIsPaused(false);
    } else {
      console.error("Video reference is not yet ready.");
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

      // Update markers
      if (playerRef.current) {
        // First destroy existing markers
        playerRef.current.markers.destroy();

        // Reinitialize markers plugin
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

        // Only add markers if there are annotations
        if (updatedAnnotations.length > 0) {
          const markers = updatedAnnotations.map((annotation) => ({
            time: annotation.timeRange.startTime,
            text: annotation?.comments?.[0]?.body.startsWith("data:audio")
              ? "Audio"
              : annotation?.comments?.[0]?.body || "Annotation", // Default text if no comment exists
          }));

          // Add new markers
          playerRef.current.markers.add(markers);
        }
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
  console.log("🎯 Current State:", {
    allVideosLength: allVideos.length,
    totalVideos,
    totalNumberOfRecords,
    fullVideoCount,
    currentVideoIndex,
    videoId,
    localStorageFullVideoList: localStorage.getItem("fullVideoList") ? "exists" : "missing",
    localStorageFullVideoCount: localStorage.getItem("fullVideoCount"),
    searchResults: localStorage.getItem("searchResults") ? "exists" : "missing",
    searchText: localStorage.getItem("searchText_Pending"),
    searchResultsCount: localStorage.getItem("searchResultsCount"),
    searchResultsLength: localStorage.getItem("searchResults") ? JSON.parse(localStorage.getItem("searchResults")).length : 0
  });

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
                    className={`${styles.macos_nav_button} ${currentVideoIndex === 0 || isVideoDataLoading ? styles.disabled : ''}`}
                    onClick={handlePreviousVideo}
                    disabled={currentVideoIndex === 0 || isNavigating || isVideoDataLoading}
                    title="Previous Video (←)"
                  >
                    <FontAwesomeIcon icon={faChevronLeft} />
                  </button>
                  
                  <div className={styles.macos_video_counter}>
                    {isNavigating || isVideoDataLoading ? (
                      <div className={styles.macos_spinner}></div>
                    ) : (
                      <>
                        <span>{getCurrentSearchPosition().currentPosition}</span>
                        <span className={styles.macos_separator}>/</span>
                        <span>{getCurrentSearchPosition().totalInSearch}</span>
                      </>
                    )}
                  </div>
                  
                  <button
                    className={`${styles.macos_nav_button} ${currentVideoIndex === (parseInt(fullVideoCount) - 1 || totalVideos - 1 || postCountData?.data?.count - 1 || totalNumberOfRecords - 1 || allVideos.length - 1) || isVideoDataLoading ? styles.disabled : ''}`}
                    onClick={handleNextVideo}
                    disabled={currentVideoIndex === (parseInt(fullVideoCount) - 1 || totalVideos - 1 || postCountData?.data?.count - 1 || totalNumberOfRecords - 1 || allVideos.length - 1) || isNavigating || isVideoDataLoading}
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
              />
            </div>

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
    

                              <FontAwesomeIcon icon={faBolt} style={{ marginRight: "8px" }} />
                           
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
