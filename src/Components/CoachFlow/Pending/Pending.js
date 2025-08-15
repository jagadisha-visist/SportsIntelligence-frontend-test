import React, { useState, useEffect } from 'react';
import styles from "./Pending.module.scss"
import { faCirclePlay, faComment } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { Box, Button, CircularProgress } from '@mui/material';
import { toast, ToastContainer } from 'react-toastify';
import "react-toastify/dist/ReactToastify.css";
import { useDispatch, useSelector } from 'react-redux';
import { getAllPostCounts, getFetchGamePostFileThumbnail, getVideos } from '../../../redux/network/videoApi';
import { POST_LIST_POST } from '../../../config/endpoints';
import thumbnail from './thumbnail.jpg';
import { useNavigate } from 'react-router-dom';
import SearchVideos from "../../SearchBoxes/SearchVideos";
import { VIDEO_SEARCH_API_LIMIT, SEARCH_BOX, VIDEO_SEARCH_PAGINATION_MAX_PAGES_DISPLAY } from "../../../constant"
import SearchUploadedVideoPagination from '../../Pagination/SearchUploadedVideoPagination/SearchUploadedVideoPagination';
import CustomDropdown from '../../CustomeDropdown/CustomDropdown';

const dataFormatter = (dateString) => {
    const inputDate = new Date(dateString);

    const monthNames = [
        "January", "February", "March",
        "April", "May", "June", "July",
        "August", "September", "October",
        "November", "December"
    ];

    const day = inputDate.getDate();
    const monthIndex = inputDate.getMonth();
    const year = inputDate.getFullYear();
    const hours = inputDate.getHours();
    const minutes = inputDate.getMinutes();

    return `${day} ${monthNames[monthIndex]} ${year} ${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
};

const extractTitle = (videoPath) => {
    if (!videoPath) return "Unknown Title";  
    const filename = videoPath.split('/').pop().replace(/\.[^/.]+$/, ""); 
    return filename;
};
const truncateTitle = (filename) => {
    if (!filename) return "";
    const words = filename.split(" ");
    return words.length > 6 ? words.slice(0, 6).join(" ") + " .." : filename;
};

const extractPlayerName = (video) => {
    console.log("vidzzzzzzzzzzzz",video.poster.profileData.name)
    if (!video || !video.poster || !video.poster.profileData || !video.poster.profileData.name) {
        return "Unknown";
    }

    const { firstName = "", lastName = "" } = video.poster.profileData.name;
    return `${firstName} ${lastName}`.trim(); 
};

const Pending = () => {
    const env = process.env.REACT_APP_ENV;
    const dispatch = useDispatch();
    const jwtToken = localStorage.getItem("BQS_TOKEN");
    const userId = localStorage.getItem("BQS__ID");
    const [videos, setVideos] = useState([]);
    const [selectedVideo, setSelectedVideo] = useState(null);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [page, setPage] = useState(1); // State to manage the current page
    const [totalPages, setTotalPages] = useState(1); // Total pages from the response
    const [sortOption, setSortOption] = useState('feedbackPriority'); // Default to feedback priority sorting
    const [avoidUpdateTrigger, setAvoidUpdateTrigger] = useState(false);
    const [updateTrigger, setUpdateTrigger] = useState(false);
    const [videoThumbnails, setVideoThumbnails] = useState({});
    const [thumbnailLoading, setThumbnailLoading] = useState({});
    const [limit] = useState(VIDEO_SEARCH_API_LIMIT);   
    const [skip, setSkip] = useState(0);

    const [searchTerm, setSearchTerm] = useState("");
    const searchTermKey = "searchText_Pending";
    const [preSearchPaginationState, setPreSearchPaginationState] = useState(null);
    const [paginationKey, setPaginationKey] = useState(0);
    const [isInitialized, setIsInitialized] = useState(false);

    // Move useSelector to the top to avoid hoisting issues
    let { isStarted, isError, error, data } = useSelector(state => state.video.video);

    let postCountData = useSelector(state => state.video.videosCount);
    console.log("postCountData===================", postCountData)
    let totalNumberOfRecords = postCountData?.data

    // Store data in localStorage for video navigation
    useEffect(() => {
        if (data && data.length > 0 && totalNumberOfRecords && env !== "standalone") {
            
            // Get existing data from localStorage
            const existingData = localStorage.getItem("pendingVideoData");
            let allVideos = [];
            
            if (existingData) {
                try {
                    allVideos = JSON.parse(existingData);
                } catch (error) {
                    allVideos = [];
                }
            }
            
            // Create array with placeholders for all videos if needed
            if (allVideos.length < totalNumberOfRecords) {
                while (allVideos.length < totalNumberOfRecords) {
                    allVideos.push(null);
                }
            }
            
            // Store ALL data - old data + new data (no overlap, no replacement)
            let allVideosArray = [];
            
            // First, add all existing videos to the array
            allVideos.forEach((video) => {
                if (video && video._id) {
                    allVideosArray.push(video);
                }
            });
            
            // Create a Set for efficient duplicate checking
            const existingVideoIds = new Set(allVideosArray.map(v => v._id));
            
            // Then, add all new videos to the array (append to the end)
            let addedCount = 0;
            for (const video of data) {
                if (video && video._id) {
                    // Check if this video already exists using Set (more efficient)
                    if (!existingVideoIds.has(video._id)) {
                        // CRITICAL: Check if we haven't exceeded the maximum count
                        if (allVideosArray.length < totalNumberOfRecords) {
                            allVideosArray.push(video);
                            existingVideoIds.add(video._id);
                            addedCount++;
                        } else {
                            console.log(`Skipped video: ${video._id} (max count reached: ${totalNumberOfRecords})`);
                            break; // Stop adding more videos once we reach the limit
                        }
                    } else {
                        console.log(`Skipped duplicate video: ${video._id} (already exists)`);
                    }
                }
            }
            
            const finalVideos = new Array(totalNumberOfRecords).fill(null);
            allVideosArray.forEach((video, index) => {
                if (index < totalNumberOfRecords) {
                    finalVideos[index] = video;
                }
            });
            
            // Store all data back to localStorage
            localStorage.setItem("pendingVideoData", JSON.stringify(finalVideos));
            localStorage.setItem("pendingVideoCount", totalNumberOfRecords.toString());
            localStorage.setItem("pendingVideoLastUpdated", Date.now().toString());
        }
    }, [data, totalNumberOfRecords, page, skip, env]);

    const sortOptions = [
        { value: 'feedbackPriority', label: 'Sort By' },
        { value: 'feedbackPriority', label: 'Feedback Priority' },
        { value: 'newToOld', label: 'New to Old' },
        { value: 'oldToNew', label: 'Old to New' },
    ];

    // Initialize search term and pagination state from localStorage on component mount
    useEffect(() => {
        const storedSearchTerm = localStorage.getItem(searchTermKey);
        if (storedSearchTerm && storedSearchTerm.trim() !== "") {
            setSearchTerm(storedSearchTerm);
            console.log("🔍 Initialized search term from localStorage:", storedSearchTerm);
        }
        
        // Restore pagination state from localStorage
        try {
            const storedPaginationState = localStorage.getItem('pendingPaginationState');
            if (storedPaginationState) {
                const paginationState = JSON.parse(storedPaginationState);
                const isRecent = Date.now() - paginationState.timestamp < 300000; // 5 minutes
                
                if (isRecent && paginationState.searchTerm === (storedSearchTerm || "")) {
                    console.log("🔄 Restoring pagination state:", {
                        ...paginationState,
                        currentPage: paginationState.currentPage,
                        skip: paginationState.skip
                    });
                    
                    setPage(paginationState.currentPage);
                    setSkip(paginationState.skip);
                    
                    if (paginationState.sortOption && paginationState.sortOption !== sortOption) {
                        setSortOption(paginationState.sortOption);
                    }
                } else {
                    console.log("⏰ Pagination state too old or search term changed, starting fresh");
                    localStorage.removeItem('pendingPaginationState');
                }
            }
        } catch (error) {
            console.error("❌ Error restoring pagination state:", error);
            localStorage.removeItem('pendingPaginationState');
        }
        
        // Check if we need to fetch complete dataset for navigation - only if missing
        const checkAndFetchCompleteDataset = async () => {
            const fullVideoList = localStorage.getItem("fullVideoList");
            const fullVideoCount = localStorage.getItem("fullVideoCount");
            
            if (!fullVideoList || !fullVideoCount) {
                console.log(`🔄 No dataset found, will fetch when needed`);
                return;
            }
            
            try {
                const videos = JSON.parse(fullVideoList);
                const expectedCount = parseInt(fullVideoCount);
                
                if (videos.length < expectedCount) {
                    console.log(`⚠️ Incomplete dataset detected: ${videos.length}/${expectedCount} videos`);
                    // Don't auto-fetch, let the normal pagination handle it
                } else {
                    console.log(`✅ Complete dataset available: ${videos.length}/${expectedCount} videos`);
                }
            } catch (error) {
                console.error("Error checking dataset:", error);
            }
        };
        
        checkAndFetchCompleteDataset();
        
        setIsInitialized(true);
    }, []);

    // Single API call to avoid duplicate requests - only after initialization
    useEffect(() => {
        if (jwtToken && userId && !avoidUpdateTrigger && env !== "standalone" && isInitialized) {
            let sort;
            
            // Handle different sorting options
            if (sortOption === 'feedbackPriority') {
                // Sort by feedback priority: videos without coach feedback first, then by updatedAt
                sort = { 
                    "coachManualFeedback": 1,  // 1 means ascending (empty/null first)
                    "updatedAt": -1  // Then by updatedAt descending (newest first)
                };
            } else if (sortOption === 'newToOld') {
                sort = { "updatedAt": -1 };
            } else if (sortOption === 'oldToNew') {
                sort = { "updatedAt": 1 };
            } else {
                sort = { "updatedAt": -1 }; // Default fallback
            }
            
            const apiPayload = {
                "condition": {
                    "state": ["review_requested"],
                    "searchTerm": searchTerm,
                    "poster": userId
                },
                "sort": sort,
                "skip": page - 1, // Send skip as page - 1 (page 1 → skip 0, page 2 → skip 1, etc.)
                "limit": VIDEO_SEARCH_API_LIMIT,
            };
            
            console.log("🔍 Single API Request (sending skip = page - 1):", {
                page,
                skip: page - 1,
                searchTerm,
                sortOption,
                sort,
                timestamp: new Date().toISOString()
            });
            
            // Single API call for videos (which includes count data)
            dispatch(getVideos(jwtToken, apiPayload));
            dispatch(getAllPostCounts(jwtToken, apiPayload));
            
        }
    }, [jwtToken, userId, searchTerm, sortOption, page, updateTrigger, isInitialized]);

    // Store full dataset for navigation when data changes - single handler
    useEffect(() => {
        if (data && data.length > 0 && totalNumberOfRecords && env !== "standalone") {
            console.log("📊 Processing received data:", {
                dataLength: data.length,
                totalNumberOfRecords,
                page,
                skip,
                searchTerm
            });
            
            // Check if we already have a complete dataset
            const existingFullVideoList = localStorage.getItem("fullVideoList");
            const existingCount = localStorage.getItem("fullVideoCount");
            
            if (existingFullVideoList && existingCount) {
                try {
                    const existingVideos = JSON.parse(existingFullVideoList);
                    const expectedCount = parseInt(existingCount);
                    
                    // Always merge current page data with existing data to build complete dataset
                    const mergedVideos = [...existingVideos];
                    
                    // Ensure the array is large enough to hold all videos
                    while (mergedVideos.length < expectedCount) {
                        mergedVideos.push(null); // Placeholder for videos not yet loaded
                    }
                    
                    // Replace videos for the current page range
                    const startIndex = skip;
                    const endIndex = skip + data.length;
                    
                    for (let i = 0; i < data.length; i++) {
                        mergedVideos[startIndex + i] = data[i];
                    }
                    
                    localStorage.setItem("fullVideoList", JSON.stringify(mergedVideos));
                    localStorage.setItem("fullVideoCount", totalNumberOfRecords.toString());
                    console.log(`📊 Updated full dataset: ${mergedVideos.length} videos (page ${page} data merged, skip: ${skip})`);
                    
                    // Log the current state of the dataset
                    const loadedVideos = mergedVideos.filter(video => video !== null).length;
                    console.log(`📊 Dataset status: ${loadedVideos}/${expectedCount} videos loaded`);
                } catch (error) {
                    console.error("Error merging video data:", error);
                    // Fallback to storing current page data
                    localStorage.setItem("fullVideoList", JSON.stringify(data));
                    localStorage.setItem("fullVideoCount", totalNumberOfRecords.toString());
                }
            } else {
                // First time storing data - create array with placeholders for all videos
                const initialVideos = new Array(totalNumberOfRecords).fill(null);
                
                // Fill in the current page's videos
                for (let i = 0; i < data.length; i++) {
                    initialVideos[skip + i] = data[i];
                }
                
                localStorage.setItem("fullVideoList", JSON.stringify(initialVideos));
                localStorage.setItem("fullVideoCount", totalNumberOfRecords.toString());
                console.log(`📊 Initial storage: ${data.length} videos loaded, ${totalNumberOfRecords} total (page ${page}, skip: ${skip})`);
            }
        } else if (totalNumberOfRecords > 0 && (!data || data.length === 0)) {
            console.warn("⚠️ Empty data received but totalNumberOfRecords > 0:", {
                totalNumberOfRecords,
                dataLength: data?.length || 0,
                skip,
                page,
                searchTerm,
                sortOption
            });
        }
    }, [data, totalNumberOfRecords, env, page, skip, searchTerm, sortOption]);

    // Update localStorage with current total count when it changes - simplified
    useEffect(() => {
        const currentTotalCount = totalNumberOfRecords || postCountData?.data?.count;
        if (currentTotalCount && currentTotalCount > 0) {
            const storedCount = localStorage.getItem("fullVideoCount");
            if (!storedCount || parseInt(storedCount) !== currentTotalCount) {
                localStorage.setItem("fullVideoCount", currentTotalCount.toString());
                console.log(`📊 Updated fullVideoCount to ${currentTotalCount}`);
            }
        }
    }, [totalNumberOfRecords, postCountData?.data?.count]);

    const handleChange = (event, value) => {
        const newSkip = (value - 1) * VIDEO_SEARCH_API_LIMIT; // Keep skip for internal calculations
        console.log(`🔄 Page change: ${page} → ${value}, Skip: ${skip} → ${newSkip}`);
        console.log(`📊 Skip calculation: API receives skip=${value - 1} (page ${value} - 1)`);
        
        setPage(value);
        setSkip(newSkip);
        window.scrollTo(0, 0);
        
        // Store pagination state immediately
        try {
            const paginationState = {
                currentPage: value,
                skip: newSkip,
                timestamp: Date.now(),
                searchTerm: searchTerm,
                sortOption: sortOption
            };
            localStorage.setItem('pendingPaginationState', JSON.stringify(paginationState));
            console.log(`💾 Stored pagination state for page ${value}:`, paginationState);
        } catch (error) {
            console.error(`❌ Error storing pagination state:`, error);
        }
    };

    // Handle page changes from pagination components
    const handlePageChange = (newPage, newSkip) => {
        console.log(`🔄 Pagination page change: ${page} → ${newPage}, Skip: ${skip} → ${newSkip}`);
        setPage(newPage);
        setSkip(newSkip);
        
        // Store pagination state in localStorage
        try {
            const paginationState = {
                currentPage: newPage,
                skip: newSkip,
                timestamp: Date.now(),
                searchTerm: searchTerm,
                sortOption: sortOption
            };
            localStorage.setItem('pendingPaginationState', JSON.stringify(paginationState));
            console.log(`💾 Stored pending pagination state:`, paginationState);
            
            // Also update the page context for CreateFeedback
            const pageContext = {
                currentPage: newPage,
                skip: newSkip,
                currentIndex: 0, // Will be updated when video is clicked
                videosPerPage: VIDEO_SEARCH_API_LIMIT,
                totalVideos: totalNumberOfRecords || 0,
                previousPosition: newSkip
            };
            localStorage.setItem('currentPageContext', JSON.stringify(pageContext));
            console.log(`💾 Updated page context:`, pageContext);
        } catch (error) {
            console.error(`❌ Error storing pending pagination state:`, error);
        }
    };

    // Sync page state with skip value when skip changes from pagination
    useEffect(() => {
        const calculatedPage = Math.floor(skip / VIDEO_SEARCH_API_LIMIT) + 1; // Fixed: Correct page calculation
        if (calculatedPage !== page) {
            console.log(`🔄 Syncing page state: ${page} → ${calculatedPage} (skip: ${skip})`);
            setPage(calculatedPage);
        }
    }, [skip, page]);

    // Force page state correction on component mount and data changes
    useEffect(() => {
        if (data && data.length > 0) {
            const calculatedPage = Math.floor(skip / VIDEO_SEARCH_API_LIMIT) + 1; // Fixed: Correct page calculation
            if (calculatedPage !== page) {
                console.log(`🔧 Force correcting page state: ${page} → ${calculatedPage} (skip: ${skip}, data length: ${data.length})`);
                setPage(calculatedPage);
            }
        }
    }, [data, skip, page]);

    // Pagination state validation and correction - simplified
    useEffect(() => {
        // Check if we're returning from CreateFeedback and need to restore page state
        const checkReturnFromCreateFeedback = () => {
            const pageContext = localStorage.getItem('currentPageContext');
            if (pageContext) {
                try {
                    const context = JSON.parse(pageContext);
                    const contextPage = context.currentPage;
                    
                    if (contextPage !== page) {
                        console.log(`🔄 Returning from CreateFeedback: Restoring page ${contextPage}`);
                        setPage(contextPage);
                        setSkip((contextPage - 1) * VIDEO_SEARCH_API_LIMIT);
                        
                        // Update pagination state
                        const paginationState = {
                            currentPage: contextPage,
                            skip: (contextPage - 1) * VIDEO_SEARCH_API_LIMIT,
                            timestamp: Date.now(),
                            searchTerm: searchTerm,
                            sortOption: sortOption
                        };
                        localStorage.setItem('pendingPaginationState', JSON.stringify(paginationState));
                    }
                } catch (error) {
                    console.error("Error checking return from CreateFeedback:", error);
                }
            }
        };
        
        checkReturnFromCreateFeedback();
    }, [page, skip, searchTerm, sortOption]);

    const openModal = (video) => {

        setSelectedVideo(video);
        setIsModalOpen(true);
    };

    const closeModal = () => {
        setSelectedVideo(null);
        setIsModalOpen(false);
    };

    const handleClickDel = async (video) => {
        try {
            const response = await fetch(`http://localhost:3000/api/videos/${video._id}`, {
                method: 'DELETE',
            });

            if (response.ok) {
                // On success, remove the specific video from the state
                setVideos(prevVideos => prevVideos.filter(v => v._id !== video._id));
                toast.success('Video deleted successfully');
            } else {
                toast.error('Error deleting video');
            }
        } catch (error) {
            toast.error('Request failed', error);
        }
    };

    // Use the most accurate count available - prioritize stored count for consistency
    // This ensures the count doesn't change when switching pages
    const storedCount = parseInt(localStorage.getItem("fullVideoCount") || "0");
    const actualTotalCount = storedCount > 0 ? storedCount : (totalNumberOfRecords || postCountData?.data?.count || 0);
    
    // Calculate total pages based on total count divided by limit
    let totalNumberOfPages = Math.ceil(actualTotalCount / VIDEO_SEARCH_API_LIMIT);
    
    // Ensure totalNumberOfPages is at least 1
    if (totalNumberOfPages < 1) {
        totalNumberOfPages = 1;
    }
    
    console.log("📊 Pending Page Debug:", {
      dataLength: data?.length || 0,
      totalNumberOfRecords,
      postCountData: postCountData?.data?.count,
      actualTotalCount,
      totalNumberOfPages,
      VIDEO_SEARCH_API_LIMIT,
      currentPage: page,
      skip: skip,
      calculatedPage: Math.floor(skip / VIDEO_SEARCH_API_LIMIT) + 1,
      isPageSynced: page === Math.floor(skip / VIDEO_SEARCH_API_LIMIT) + 1,
      calculation: `${actualTotalCount} / ${VIDEO_SEARCH_API_LIMIT} = ${totalNumberOfPages} pages`
    });
    const firstname = data?.filter(n => n.poster?.profileData?.name?.firstName)
    console.log("firstname-----------", firstname)

    let filteredVideos = [];
    if (env === "standalone") {
        filteredVideos = data.filter(video => video.state === "review_requested");
        console.log("filteredVideos", filteredVideos);
    }

    useEffect(() => {
        if (data?.length > 0 && jwtToken && env !== "standalone") {
            if (localStorage.getItem(searchTermKey))
            {
                setSearchText(localStorage.getItem(searchTermKey));
            }
            
            // Check localStorage for cached thumbnails first
            const cachedThumbnails = JSON.parse(localStorage.getItem('videoThumbnails') || '{}');
            const newThumbnails = { ...cachedThumbnails };
            let hasNewThumbnails = false;
            
            // Filter out videos that already have cached thumbnails
            const videosToFetch = data.filter(item => {
                const videoId = item._id;
                if (cachedThumbnails[videoId]) {
                    newThumbnails[videoId] = cachedThumbnails[videoId];
                    return false; // Skip if already cached
                }
                hasNewThumbnails = true;
                return true;
            });
            
            // Set cached thumbnails immediately for better UX
            if (Object.keys(newThumbnails).length > 0) {
                setVideoThumbnails(newThumbnails);
            }
            
            // Fetch new thumbnails in parallel for better performance
            if (hasNewThumbnails && videosToFetch.length > 0) {
                console.log(`🖼️ Fetching ${videosToFetch.length} thumbnails in parallel...`);
                
                // Set loading state for videos being fetched
                const loadingStates = {};
                videosToFetch.forEach(item => {
                    loadingStates[item._id] = true;
                });
                setThumbnailLoading(prev => ({ ...prev, ...loadingStates }));
                
                const fetchThumbnail = async (reviewPostId, tnPath) => {
                    try {
                        const thumbnailUrl = await getFetchGamePostFileThumbnail(jwtToken, reviewPostId, tnPath);
                        return { reviewPostId, thumbnailUrl };
                    } catch (error) {
                        console.error('Error fetching thumbnail:', error);
                        return { reviewPostId, thumbnailUrl: null };
                    }
                };
                
                // Fetch all thumbnails in parallel
                Promise.all(
                    videosToFetch.map(item => 
                        fetchThumbnail(item._id, item.game[0]?.tnPath)
                    )
                ).then(results => {
                    const updatedThumbnails = { ...newThumbnails };
                    
                    results.forEach(({ reviewPostId, thumbnailUrl }) => {
                        if (thumbnailUrl) {
                            updatedThumbnails[reviewPostId] = thumbnailUrl;
                        }
                    });
                    
                    // Update state and cache
                    setVideoThumbnails(updatedThumbnails);
                    localStorage.setItem('videoThumbnails', JSON.stringify(updatedThumbnails));
                    
                    // Clear loading states
                    const clearLoadingStates = {};
                    videosToFetch.forEach(item => {
                        clearLoadingStates[item._id] = false;
                    });
                    setThumbnailLoading(prev => ({ ...prev, ...clearLoadingStates }));
                    
                    console.log(`✅ Loaded ${results.filter(r => r.thumbnailUrl).length} thumbnails successfully`);
                });
            }
        }
    }, [data, jwtToken, userId]);

    const navigate = useNavigate();

    async function handlePlayClick(video) {
        const postId = video._id;
        const videoLinkInObjectStore = video.game[0].path;
        const aiFeedbackState = video?.aiFeedbackState ? video.aiFeedbackState : "created" ;
        console.log("aistate", aiFeedbackState)
        setSelectedVideo(video); // Set the selected video state
        console.log("postId==", postId);
        
        // Debug: Log current page state
        console.log(`🎯 handlePlayClick Debug:`, {
            currentPage: page,
            currentSkip: skip,
            calculatedPage: Math.floor(skip / VIDEO_SEARCH_API_LIMIT) + 1,
            videoIndex: data.findIndex(v => v._id === postId),
            totalVideos: data.length,
            totalNumberOfRecords,
            VIDEO_SEARCH_API_LIMIT,
            isPageSynced: page === Math.floor(skip / VIDEO_SEARCH_API_LIMIT) + 1
        });
        
        // Enhanced debug logging for position calculation
        const currentIndex = data.findIndex(v => v._id === postId);
        const expectedGlobalPosition = (page - 1) * VIDEO_SEARCH_API_LIMIT + currentIndex + 1;
        console.log(`🔍 Position Calculation Debug:`, {
            page,
            currentIndex,
            VIDEO_SEARCH_API_LIMIT,
            expectedGlobalPosition,
            calculation: `(${page} - 1) * ${VIDEO_SEARCH_API_LIMIT} + ${currentIndex} + 1 = ${expectedGlobalPosition}`,
            totalNumberOfRecords
        });
        
        // Clear any old video data first
        const oldReviewPostId = localStorage.getItem("reviewPostId");
        if (oldReviewPostId && oldReviewPostId !== postId) {
            console.log(`🧹 Clearing old video data: ${oldReviewPostId} → ${postId}`);
            localStorage.removeItem(`${oldReviewPostId}_reviewPost`);
        }
        
        // Store video data in localStorage with error handling
        try {
            const videoJson = JSON.stringify(video);
            localStorage.setItem("reviewPostId", postId);
            localStorage.setItem(`${postId}_reviewPost`, videoJson);
            localStorage.setItem("videoLinkInObjectStore", videoLinkInObjectStore);
            
            console.log(`✅ Video data stored successfully:`, {
                postId,
                videoSize: videoJson.length,
                videoLink: videoLinkInObjectStore
            });
        } catch (error) {
            console.error(`❌ Error storing video data:`, error);
            
            // Try storing essential data only
            const essentialData = {
                _id: video._id,
                game: video.game,
                poster: video.poster,
                state: video.state,
                updatedAt: video.updatedAt,
                tags: video.tags,
                aiFeedbackState: video.aiFeedbackState
            };
            
            try {
                localStorage.setItem("reviewPostId", postId);
                localStorage.setItem(`${postId}_reviewPost`, JSON.stringify(essentialData));
                localStorage.setItem("videoLinkInObjectStore", videoLinkInObjectStore);
                console.log(`✅ Essential video data stored successfully`);
            } catch (retryError) {
                console.error(`❌ Failed to store even essential data:`, retryError);
            }
        }
        
        // Validate video storage
        const storedVideo = localStorage.getItem(`${postId}_reviewPost`);
        const storedVideoId = localStorage.getItem("reviewPostId");
        const storedVideoLink = localStorage.getItem("videoLinkInObjectStore");
        
        let videoDataValid = false;
        let parsedVideo = null;
        
        try {
            if (storedVideo) {
                parsedVideo = JSON.parse(storedVideo);
                videoDataValid = parsedVideo && parsedVideo._id === postId;
            }
        } catch (parseError) {
            console.error(`❌ Error parsing stored video data:`, parseError);
        }
        
        console.log(`💾 Video Storage Validation:`, {
            postId,
            storedVideoId,
            videoStored: !!storedVideo,
            videoLinkStored: !!storedVideoLink,
            videoDataValid,
            storedVideoId: parsedVideo?._id || 'Not stored',
            originalVideoId: video._id,
            isMatch: postId === storedVideoId,
            videoDataSize: storedVideo ? storedVideo.length : 0,
            localStorageKeys: Object.keys(localStorage).filter(key => key.includes('reviewPost'))
        });
        
        // Force store if not stored properly
        if (!storedVideo || !storedVideoId || !storedVideoLink) {
            console.log(`🔧 Force storing video data...`);
            
            // Check localStorage capacity
            try {
                const testKey = 'storage_test';
                const testValue = 'x'.repeat(1024); // 1KB test
                localStorage.setItem(testKey, testValue);
                localStorage.removeItem(testKey);
                console.log(`✅ localStorage has sufficient capacity`);
            } catch (capacityError) {
                console.error(`❌ localStorage capacity issue:`, capacityError);
                
                // Clear some old data to make space
                const keysToClear = ['fullVideoList', 'searchResults'];
                keysToClear.forEach(key => {
                    try {
                        localStorage.removeItem(key);
                        console.log(`🧹 Cleared ${key} to free space`);
                    } catch (e) {
                        console.log(`Could not clear ${key}:`, e);
                    }
                });
            }
            
            try {
                localStorage.setItem("reviewPostId", postId);
                localStorage.setItem(`${postId}_reviewPost`, JSON.stringify(video));
                localStorage.setItem("videoLinkInObjectStore", videoLinkInObjectStore);
                
                // Verify storage again
                const retryStoredVideo = localStorage.getItem(`${postId}_reviewPost`);
                const retryStoredVideoId = localStorage.getItem("reviewPostId");
                console.log(`🔧 Retry storage verification:`, {
                    videoStored: !!retryStoredVideo,
                    videoIdStored: !!retryStoredVideoId,
                    success: !!(retryStoredVideo && retryStoredVideoId)
                });
            } catch (retryError) {
                console.error(`❌ Failed to store video data even after cleanup:`, retryError);
            }
        }

        // Store current search results for navigation (separate from full dataset)
        const currentSearchTerm = localStorage.getItem(searchTermKey);
        if (currentSearchTerm && currentSearchTerm.trim() !== "") {
            // Store search results for CreateFeedback navigation
            const searchResults = env === "standalone" ? filteredVideos : data;
            localStorage.setItem("searchResults", JSON.stringify(searchResults));
            localStorage.setItem("searchText_Pending", currentSearchTerm);
            localStorage.setItem("searchResultsCount", searchResults.length.toString());
            console.log(`🔍 Stored search results: ${searchResults.length} videos for term "${currentSearchTerm}"`);
            
            // Store the search results count for proper navigation
            console.log(`📊 Search results count: ${searchResults.length} (for navigation)`);
        } else {
            // Clear search results if no search term
            localStorage.removeItem("searchResults");
            localStorage.removeItem("searchText_Pending");
            localStorage.removeItem("searchResultsCount");
        }

        // Store current page data in localStorage for CreateFeedback navigation
        if (data && totalNumberOfRecords) {
            localStorage.setItem("fullVideoList", JSON.stringify(data));
            localStorage.setItem("fullVideoCount", totalNumberOfRecords.toString());
            console.log(`✅ Stored current page data: ${data.length} videos, total count: ${totalNumberOfRecords}`);
            
            // Also store the current video's position in the global list
            const currentIndex = data.findIndex(v => v._id === postId);
            if (currentIndex >= 0) {
                // Calculate the correct global position based on current page and video index
                const currentPage = page;
                const previousPosition = (currentPage - 1) * VIDEO_SEARCH_API_LIMIT;
                const globalPosition = previousPosition + currentIndex + 1; // Calculate global position correctly
                
                console.log(`🔧 Position calculation:`, {
                    currentPage,
                    currentIndex,
                    previousPosition,
                    globalPosition,
                    totalNumberOfRecords,
                    VIDEO_SEARCH_API_LIMIT
                });
                
                localStorage.setItem("currentVideoGlobalPosition", globalPosition.toString());
                localStorage.setItem("currentPage", currentPage.toString());
                localStorage.setItem("currentVideoIndex", currentIndex.toString());
                localStorage.setItem("previousPosition", previousPosition.toString());
                
                console.log(`📍 Current video global position: ${globalPosition}/${totalNumberOfRecords} (page: ${currentPage}, index: ${currentIndex})`);
                console.log(`📊 Page calculation: Page ${currentPage}, Previous position: ${previousPosition}, Index in page: ${currentIndex}, Global position: ${globalPosition}`);
                console.log(`🔢 Formula: ${previousPosition} + ${currentIndex} + 1 = ${globalPosition}`);
                
                // Store additional context for debugging
                const contextToStore = {
                    currentPage: currentPage,
                    skip: (currentPage - 1) * VIDEO_SEARCH_API_LIMIT,
                    currentIndex: currentIndex,
                    videosPerPage: VIDEO_SEARCH_API_LIMIT,
                    totalVideos: totalNumberOfRecords,
                    previousPosition: previousPosition
                };
                
                localStorage.setItem("currentPageContext", JSON.stringify(contextToStore));
                
                console.log(`💾 Stored page context:`, contextToStore);
                
                // Validate the calculation
                const expectedGlobalPosition = (currentPage - 1) * VIDEO_SEARCH_API_LIMIT + currentIndex + 1;
                console.log(`🔍 Validation:`, {
                    currentPage,
                    currentIndex,
                    expectedGlobalPosition,
                    actualGlobalPosition: globalPosition,
                    isCorrect: expectedGlobalPosition === globalPosition
                });
            }
        }

        // Store the complete video dataset for navigation
        const pendingVideoData = localStorage.getItem("pendingVideoData");
        const pendingVideoCount = localStorage.getItem("pendingVideoCount");
        
        if (pendingVideoData && pendingVideoCount) {
            try {
                const allVideos = JSON.parse(pendingVideoData);
                const totalCount = parseInt(pendingVideoCount);
                
                // Find the current video's position in the complete dataset
                const globalIndex = allVideos.findIndex(v => v && v._id === postId);
                
                if (globalIndex >= 0) {
                    const globalPosition = globalIndex + 1;
                    console.log(`🌍 Found video in complete dataset: position ${globalPosition}/${totalCount}`);
                    
                    // Store navigation data
                    localStorage.setItem("currentVideoGlobalPosition", globalPosition.toString());
                    localStorage.setItem("pendingVideoTotalCount", totalCount.toString());
                    localStorage.setItem("currentVideoId", postId);
                    
                    console.log(`💾 Stored navigation data:`, {
                        globalPosition,
                        totalCount,
                        videoId: postId
                    });
                }
            } catch (error) {
                console.error("Error processing complete dataset:", error);
            }
        }

        navigate(`/coach_flow/pending-video/feedback/${postId}`, { state: { videoTags: video.tags , 
                                                                             aiFeedbackState : aiFeedbackState

        } });
       

        if (env !== "standalone") {
            const { firstName, lastName } = video?.poster?.profileData?.name || {};
            localStorage.setItem("firstname", firstName || "");
            localStorage.setItem("lastname", lastName || "");
            console.log("First Name:", firstName, "Last Name:", lastName);
        }
        if (env === "standalone") {
            return null;
        }
    }

    const setSearchText = (searchText) => {
    if(searchTerm !== searchText) {
        console.log("setting searchterm", searchText);
        
        // Clear pagination state when search term changes
        localStorage.removeItem('pendingPaginationState');
        console.log("🧹 Cleared pagination state due to search term change");
        
        //  Save current pagination state before searching
        if (searchText && searchText.trim() !== "" && !searchTerm) {
            setPreSearchPaginationState({
                skip: skip,
                page: page
            });
        }
        
        //  Restore pagination state when clearing search
        if ((!searchText || searchText.trim() === "") && preSearchPaginationState) {
            setSkip(preSearchPaginationState.skip);
            setPage(preSearchPaginationState.page);
            setPreSearchPaginationState(null);
        } else {
            // Normal search - reset to first page
            setSkip(0);
            setPage(1); 
        }
        
        setSearchTerm(searchText);
        localStorage.setItem(searchTermKey, searchText);
        
        //  pagination component re-render
        setPaginationKey(prev => prev + 1);
    }
};

    const handleSortChange = (newSortOption) => {
        setSortOption(newSortOption);
        setPage(1);
        setSkip(0);
        setUpdateTrigger(prev => !prev);
    };

    // Function to clear thumbnail cache (useful for debugging or when thumbnails are corrupted)
    const clearThumbnailCache = () => {
        localStorage.removeItem('videoThumbnails');
        setVideoThumbnails({});
        setThumbnailLoading({});
        console.log('🗑️ Thumbnail cache cleared');
    };

    // Function to reset pagination state
    const resetPaginationState = () => {
        console.log("🔄 Resetting pagination state to page 1, skip 0");
        setPage(1);
        setSkip(0);
        localStorage.removeItem('pendingPaginationState');
        localStorage.removeItem('currentPageContext');
        console.log("🧹 Cleared pagination state from localStorage");
    };

    // Debug function to test API directly - single call only
    const testApiDirectly = async () => {
        if (!jwtToken || !userId) return;
        
        console.log("🧪 Testing API directly with current page settings...");
        console.log("🔍 Current user ID:", userId);
        console.log("🔍 Current page:", page, "Current skip:", skip);
        
        // Test only the current page settings
        let sort;
        if (sortOption === 'feedbackPriority') {
            sort = { 
                "coachManualFeedback": 1,
                "updatedAt": -1
            };
        } else if (sortOption === 'newToOld') {
            sort = { "updatedAt": -1 };
        } else if (sortOption === 'oldToNew') {
            sort = { "updatedAt": 1 };
        } else {
            sort = { "updatedAt": -1 };
        }
        
        const payload = {
            "condition": {
                "state": ["review_requested"],
                "searchTerm": searchTerm,
                "poster": userId
            },
            "sort": sort,
            "skip": page - 1, // Variable name is skip, value is page number minus 1
            "limit": VIDEO_SEARCH_API_LIMIT
        };
        
        try {
            const apiUrl = new URL(POST_LIST_POST);
            const response = await fetch(apiUrl, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${jwtToken}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(payload)
            });
            
            const data = await response.json();
            console.log(`🧪 API Test Result:`, {
                code: data.code,
                totalNumberOfRecords: data.data?.totalNumberOfRecords,
                searchResultsLength: data.data?.searchResults?.length || 0,
                message: data.message,
                currentPage: page,
                currentSkip: skip,
                expectedSkip: page - 1,
                isSkipCorrect: skip === (page - 1),
                sortOption,
                sort
            });
        } catch (error) {
            console.error(`🧪 API test failed:`, error);
        }
    };

    // Function to manually navigate to a specific page
    const navigateToPage = (pageNumber) => {
        const newSkip = (pageNumber - 1) * VIDEO_SEARCH_API_LIMIT;
        console.log(`🔄 Manually navigating to page ${pageNumber} (skip: ${newSkip})`);
        setPage(pageNumber);
        setSkip(newSkip);
        
        // Update pagination state
        const paginationState = {
            currentPage: pageNumber,
            skip: newSkip,
            timestamp: Date.now(),
            searchTerm: searchTerm,
            sortOption: sortOption
        };
        localStorage.setItem('pendingPaginationState', JSON.stringify(paginationState));
        console.log(`💾 Updated pagination state for page ${pageNumber}`);
    };

    // Function to show expected skip values for all pages
    const showExpectedSkipValues = () => {
        const totalVideos = actualTotalCount || 0; // Use actual count
        const totalPages = Math.ceil(totalVideos / VIDEO_SEARCH_API_LIMIT);
        
        console.log(`📊 Expected Skip Values for ${totalVideos} videos (${totalPages} pages):`);
        console.log(`📄 Videos per page: ${VIDEO_SEARCH_API_LIMIT}`);
        console.log(`🧮 Calculation: ${totalVideos} / ${VIDEO_SEARCH_API_LIMIT} = ${totalPages} pages`);
        
        for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
            const apiSkip = pageNum - 1; // API receives skip = page - 1
            const internalSkip = (pageNum - 1) * VIDEO_SEARCH_API_LIMIT; // Internal skip calculation
            const startVideo = internalSkip + 1;
            const endVideo = Math.min(internalSkip + VIDEO_SEARCH_API_LIMIT, totalVideos);
            
            console.log(`📄 Page ${pageNum}: API receives skip=${apiSkip}, internal skip=${internalSkip} → Videos ${startVideo}-${endVideo}`);
        }
        
        console.log(`🔍 Current state: Page ${page}, Skip ${skip}, API sends skip=${page - 1}`);
        console.log(`📊 Total pages: ${totalNumberOfPages}, Total videos: ${actualTotalCount}`);
    };

    // Function to log current sorting and feedback status
    const logSortingAndFeedbackStatus = () => {
        if (!data || data.length === 0) {
            console.log("📊 No data available to analyze");
            return;
        }
        
        console.log(`📊 Current Sorting Analysis (${data.length} videos):`);
        console.log(`🔍 Sort Option: ${sortOption}`);
        
        const videosWithFeedback = data.filter(video => 
            video.coachManualFeedback && video.coachManualFeedback.trim() !== ""
        );
        const videosWithoutFeedback = data.filter(video => 
            !video.coachManualFeedback || video.coachManualFeedback.trim() === ""
        );
        
        console.log(`✅ Videos with feedback: ${videosWithFeedback.length}`);
        console.log(`❌ Videos without feedback: ${videosWithoutFeedback.length}`);
        
        if (sortOption === 'feedbackPriority') {
            console.log(`🎯 Feedback Priority Sorting:`);
            console.log(`   - Videos without feedback should appear first`);
            console.log(`   - Videos with feedback should appear last`);
            
            // Check if the sorting is working correctly
            const firstVideo = data[0];
            const lastVideo = data[data.length - 1];
            
            const firstHasFeedback = firstVideo?.coachManualFeedback && firstVideo.coachManualFeedback.trim() !== "";
            const lastHasFeedback = lastVideo?.coachManualFeedback && lastVideo.coachManualFeedback.trim() !== "";
            
            console.log(`🔍 First video has feedback: ${firstHasFeedback}`);
            console.log(`🔍 Last video has feedback: ${lastHasFeedback}`);
            
            if (!firstHasFeedback && lastHasFeedback) {
                console.log(`✅ Sorting is working correctly!`);
            } else {
                console.log(`⚠️ Sorting may not be working as expected`);
            }
        }
        
        // Show first few videos and their feedback status
        console.log(`📋 First 3 videos feedback status:`);
        data.slice(0, 3).forEach((video, index) => {
            const hasFeedback = video.coachManualFeedback && video.coachManualFeedback.trim() !== "";
            console.log(`   ${index + 1}. Video ID: ${video._id} - Has feedback: ${hasFeedback}`);
        });
        
        // Show last few videos and their feedback status
        console.log(`📋 Last 3 videos feedback status:`);
        data.slice(-3).forEach((video, index) => {
            const hasFeedback = video.coachManualFeedback && video.coachManualFeedback.trim() !== "";
            console.log(`   ${data.length - 2 + index}. Video ID: ${video._id} - Has feedback: ${hasFeedback}`);
        });
    };
    // Function to check localStorage data status
    const checkLocalStorageStatus = () => {
        const pendingVideoData = localStorage.getItem("pendingVideoData");
        const pendingVideoCount = localStorage.getItem("pendingVideoCount");
        const pendingVideoLastUpdated = localStorage.getItem("pendingVideoLastUpdated");
        
        if (pendingVideoData && pendingVideoCount) {
            try {
                const videos = JSON.parse(pendingVideoData);
                const count = parseInt(pendingVideoCount);
                const actualVideos = videos.filter(v => v !== null).length;
                const lastUpdated = pendingVideoLastUpdated ? new Date(parseInt(pendingVideoLastUpdated)).toLocaleString() : "Never";
                
                // Count unique videos
                const uniqueVideos = new Set();
                const duplicateIds = new Set();
                const seenIds = new Set();
                
                videos.forEach(video => {
                    if (video && video._id) {
                        if (seenIds.has(video._id)) {
                            duplicateIds.add(video._id);
                        } else {
                            seenIds.add(video._id);
                            uniqueVideos.add(video._id);
                        }
                    }
                });
                
                const completionRate = Math.round((actualVideos / count) * 100);
                const uniqueRate = Math.round((uniqueVideos.size / count) * 100);
                const remainingSlots = count - actualVideos;
                
                console.log("📊 localStorage Status:", {
                    totalVideos: videos.length,
                    actualVideos,
                    uniqueVideos: uniqueVideos.size,
                    expectedCount: count,
                    completionRate: `${completionRate}%`,
                    uniqueRate: `${uniqueRate}%`,
                    remainingSlots,
                    lastUpdated,
                    isComplete: actualVideos >= count,
                    hasDuplicates: duplicateIds.size > 0,
                    duplicateCount: duplicateIds.size,
                    status: actualVideos >= count ? "✅ Complete" : `🔄 In Progress (${remainingSlots} slots remaining)`
                });
                
                if (duplicateIds.size > 0) {
                    console.log("⚠️ Duplicate video IDs:", Array.from(duplicateIds));
                }
                
                // Show first few video IDs
                const firstVideos = videos.slice(0, 5).map(v => v?._id || "null");
                console.log("🎬 First 5 videos:", firstVideos);
                
                // Show last few video IDs
                const lastVideos = videos.slice(-5).map(v => v?._id || "null");
                console.log("🎬 Last 5 videos:", lastVideos);
                
            } catch (error) {
                console.error("Error parsing localStorage data:", error);
            }
        } else {
            console.log("❌ No pending video data found in localStorage");
        }
    };

    // Function to clear localStorage data
    const clearLocalStorageData = () => {
        localStorage.removeItem("pendingVideoData");
        localStorage.removeItem("pendingVideoCount");
        localStorage.removeItem("pendingVideoLastUpdated");
        console.log("🗑️ Cleared pending video data from localStorage");
    };

    // Function to clean and fix corrupted localStorage data
    const cleanLocalStorageData = () => {
        const pendingVideoData = localStorage.getItem("pendingVideoData");
        const pendingVideoCount = localStorage.getItem("pendingVideoCount");
        
        if (pendingVideoData && pendingVideoCount) {
            try {
                const videos = JSON.parse(pendingVideoData);
                const totalCount = parseInt(pendingVideoCount);
                
                console.log("🧹 Cleaning localStorage data...");
                console.log("Before cleaning:", {
                    totalVideos: videos.length,
                    actualVideos: videos.filter(v => v !== null).length,
                    nullCount: videos.filter(v => v === null).length
                });
                
                // Remove duplicates while preserving ALL unique videos (no position restrictions)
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
                
                console.log(`🧹 Removed ${videos.length - uniqueVideos.length} duplicates`);
                
                // Create array with all unique videos (fill remaining slots with null if needed)
                const finalVideos = new Array(totalCount).fill(null);
                uniqueVideos.forEach((video, index) => {
                    if (index < totalCount) {
                        finalVideos[index] = video;
                    }
                });
                
                // Store cleaned data
                localStorage.setItem("pendingVideoData", JSON.stringify(finalVideos));
                
                console.log("After cleaning:", {
                    totalVideos: finalVideos.length,
                    actualVideos: finalVideos.filter(v => v !== null).length,
                    uniqueVideos: uniqueVideos.length,
                    nullCount: finalVideos.filter(v => v === null).length
                });
                
                console.log("✅ localStorage data cleaned successfully");
                
            } catch (error) {
                console.error("Error cleaning localStorage data:", error);
                clearLocalStorageData();
            }
        } else {
            console.log("No pending video data found to clean");
        }
    };

    // Function to test specific page
    const testSpecificPage = async (pageNumber) => {
        if (!jwtToken || !userId) return;
        
        const apiSkip = pageNumber - 1; // API receives skip = page - 1
        console.log(`🧪 Testing page ${pageNumber} (sending skip=${apiSkip} to API)`);
        
        let sort;
        if (sortOption === 'feedbackPriority') {
            sort = { 
                "coachManualFeedback": 1,
                "updatedAt": -1
            };
        } else if (sortOption === 'newToOld') {
            sort = { "updatedAt": -1 };
        } else if (sortOption === 'oldToNew') {
            sort = { "updatedAt": 1 };
        } else {
            sort = { "updatedAt": -1 };
        }
        
        const payload = {
            "condition": {
                "state": ["review_requested"],
                "searchTerm": "",
                "poster": userId
            },
            "sort": sort,
            "skip": apiSkip, // Send skip = page - 1
            "limit": VIDEO_SEARCH_API_LIMIT
        };
        
        try {
            const apiUrl = new URL(POST_LIST_POST);
            const response = await fetch(apiUrl, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${jwtToken}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(payload)
            });
            
            const data = await response.json();
            const internalSkip = (pageNumber - 1) * VIDEO_SEARCH_API_LIMIT;
            console.log(`Page ${pageNumber} Result:`, {
                code: data.code,
                totalNumberOfRecords: data.data?.totalNumberOfRecords,
                searchResultsLength: data.data?.searchResults?.length || 0,
                message: data.message,
                page: pageNumber,
                apiSkip: apiSkip,
                internalSkip: internalSkip,
                expectedVideos: `videos ${internalSkip + 1} to ${internalSkip + VIDEO_SEARCH_API_LIMIT}`,
                sortOption,
                sort
            });
            
            if (data.data?.searchResults?.length > 0) {
                console.log(`Page ${pageNumber} videos:`, data.data.searchResults.map(v => v._id));
            } else {
                console.warn(`Page ${pageNumber} returned no videos`);
            }
        } catch (error) {
            console.error(`Page ${pageNumber} test failed:`, error);
        }
    };

    // Function to fetch complete dataset for navigation - using 9 videos per page
    const fetchCompleteDataset = async () => {
        if (!jwtToken || !userId || env === "standalone") return;
        
        console.log("🚀 Fetching complete dataset for navigation using 9 videos per page...");
        
        try {
            const allVideos = [];
            let skip = 0;
            const limit = VIDEO_SEARCH_API_LIMIT; // Use 9 videos per request (same as pagination)
            let hasMoreVideos = true;
            let totalCount = 0;
            let requestCount = 0;
            
            while (hasMoreVideos) {
                requestCount++;
                console.log(`📡 API Request ${requestCount}: Fetching videos ${skip + 1} to ${skip + limit} (skip: ${skip})`);
                
                let sort;
                if (sortOption === 'feedbackPriority') {
                    sort = { 
                        "coachManualFeedback": 1,
                        "updatedAt": -1
                    };
                } else if (sortOption === 'newToOld') {
                    sort = { "updatedAt": -1 };
                } else if (sortOption === 'oldToNew') {
                    sort = { "updatedAt": 1 };
                } else {
                    sort = { "updatedAt": -1 };
                }
                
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
                            "searchTerm": searchTerm,
                            "poster": userId
                        },
                        "sort": sort,
                        "skip": Math.floor(skip / limit), // Variable name is skip, value is page number minus 1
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
                            console.log(`Total videos available: ${totalCount}`);
                        }
                        
                        console.log(`Fetched ${videos.length} videos (skip: ${skip}, total so far: ${allVideos.length}/${totalCount})`);
                        
                        // Check if we've fetched all videos
                        if (videos.length < limit || allVideos.length >= totalCount) {
                            hasMoreVideos = false;
                            console.log(` Completed fetching all videos: ${allVideos.length}/${totalCount}`);
                        } else {
                            skip += limit;
                            console.log(`🔄 Continuing to next batch: skip=${skip}`);
                        }
                    } else {
                        console.warn(`API response error: ${data.message || 'Unknown error'}`);
                        hasMoreVideos = false;
                    }
                } else {
                    console.error(`HTTP error: ${response.status} ${response.statusText}`);
                    hasMoreVideos = false;
                }
            }
            
            if (allVideos.length > 0) {
                // Store complete dataset in localStorage
                localStorage.setItem("fullVideoList", JSON.stringify(allVideos));
                localStorage.setItem("fullVideoCount", totalCount.toString());
                
                console.log(`🎉 Successfully fetched complete dataset: ${allVideos.length}/${totalCount} videos`);
                console.log(`💾 Stored complete dataset in localStorage for navigation`);
            }
        } catch (error) {
            console.error("Error fetching complete dataset:", error);
        }
    };

    // Add debug functions to window for easy access
    useEffect(() => {
        if (typeof window !== 'undefined') {
            window.checkLocalStorageStatus = checkLocalStorageStatus;
            window.clearLocalStorageData = clearLocalStorageData;
            window.cleanLocalStorageData = cleanLocalStorageData;
            window.showExpectedSkipValues = showExpectedSkipValues;
            window.testSpecificPage = testSpecificPage;
            window.navigateToPage = navigateToPage;
            window.fetchCompleteDataset = fetchCompleteDataset;
            window.logSortingAndFeedbackStatus = logSortingAndFeedbackStatus;
            window.testPaginationCalculation = testPaginationCalculation;
            
            // Add position calculation test function
            window.testPositionCalculation = () => {
                console.log("🧪 Testing Position Calculation:");
                console.log(`📊 Current state: Page ${page}, Skip ${skip}, Total videos: ${actualTotalCount}`);
                console.log(`📄 Videos per page: ${VIDEO_SEARCH_API_LIMIT}`);
                
                // Test position calculation for different scenarios
                const testCases = [
                    { page: 1, index: 0, expectedPosition: 1 },
                    { page: 1, index: 8, expectedPosition: 9 },
                    { page: 2, index: 0, expectedPosition: 10 },
                    { page: 2, index: 8, expectedPosition: 18 },
                    { page: 3, index: 0, expectedPosition: 19 },
                    { page: 3, index: 8, expectedPosition: 27 }
                ];
                
                testCases.forEach(({ page, index, expectedPosition }) => {
                    const calculatedPosition = (page - 1) * VIDEO_SEARCH_API_LIMIT + index + 1;
                    const isCorrect = calculatedPosition === expectedPosition;
                    console.log(`📄 Page ${page}, Index ${index}: Expected ${expectedPosition}, Calculated ${calculatedPosition} ${isCorrect ? '✅' : '❌'}`);
                });
                
                // Test current video position
                if (data && data.length > 0) {
                    const currentIndex = data.findIndex(v => v._id === localStorage.getItem("reviewPostId"));
                    if (currentIndex >= 0) {
                        const currentPosition = (page - 1) * VIDEO_SEARCH_API_LIMIT + currentIndex + 1;
                        console.log(`🎯 Current video: Page ${page}, Index ${currentIndex}, Position ${currentPosition}`);
                    }
                }
            };
        }
    }, []);

    // Function to test pagination calculation
    const testPaginationCalculation = () => {
        console.log("🧪 Testing Pagination Calculation (skip = page - 1):");
        console.log(`📊 Total videos: ${actualTotalCount}`);
        console.log(`📄 Videos per page: ${VIDEO_SEARCH_API_LIMIT}`);
        console.log(`📋 Total pages: ${totalNumberOfPages}`);
        console.log(`🔢 Current page: ${page}`);
        console.log(`⏭️ Current skip: ${skip}`);
        console.log(`📤 API sends: skip=${page - 1}`);
        
        // Test all pages
        for (let p = 1; p <= totalNumberOfPages; p++) {
            const apiSkip = p - 1; // API receives skip = page - 1
            const internalSkip = (p - 1) * VIDEO_SEARCH_API_LIMIT;
            const startVideo = internalSkip + 1;
            const endVideo = Math.min(internalSkip + VIDEO_SEARCH_API_LIMIT, actualTotalCount);
            console.log(`📄 Page ${p}: API receives skip=${apiSkip}, internal skip=${internalSkip}, videos=${startVideo}-${endVideo}`);
        }
        
        // Test data sources
        console.log("📊 Data Sources:");
        console.log(`   - totalNumberOfRecords: ${totalNumberOfRecords}`);
        console.log(`   - postCountData?.data?.count: ${postCountData?.data?.count}`);
        console.log(`   - storedCount: ${storedCount}`);
        console.log(`   - actualTotalCount: ${actualTotalCount}`);
    };

    return (
        <div>
            <div className={styles.filters}>
                <h1>Video Queue</h1>
            </div>

            <div className={styles.filter_search_container}>
                <SearchVideos setSearchText={setSearchText} existingSearchText={localStorage.getItem(searchTermKey)}
                              placeholderText={SEARCH_BOX.VIDEO_SEARCH.COACH_PERSPECTIVE.PACEHOLDER_TEXT} />
                <div className={styles.dropdown_container}>
                    <CustomDropdown
                        options={sortOptions}
                        selectedValue={sortOption}
                        onChange={handleSortChange}
                        label=""
                    />
                </div>
             
            </div>

            <div className={styles.video_section}>
                {isStarted ?
                    <Box sx={{ display: 'flex', justifyContent: "center", alignItems: "center", height: "25vh" }}>
                        <CircularProgress /> <p>Loading....</p>
                    </Box>
                    :
                    <div className={styles.wrp_video}>
                        {(env === "standalone" ? filteredVideos.length : data.length) > 0 ? (
                            (env === "standalone" ? filteredVideos : data)?.map((video) => {
                                const thumbnailUrl = videoThumbnails[video._id] || thumbnail;
                                const isLoading = thumbnailLoading[video._id];
                                return (
                                    <div className={styles.video_wrapper} key={video._id} onClick={() => handlePlayClick(video)} >
                                        <div className={styles.data_icons_container}>
                                            <div className={styles.date_cont}>
                                                <div className={styles.leftContent}>
                                                    <p className={styles.playerName}>{extractPlayerName(video)}</p>
                                                    <p className={styles.videoTitle}>{truncateTitle(extractTitle(video.game[0]?.path))}</p>
                                                </div>
                                                <div className={styles.rightContent}>
                                                    <p className={styles.videoDate}>{dataFormatter(video.updatedAt)}</p>
                                                    {video.coachManualFeedback && video.coachManualFeedback.trim() !== "" && (
                                                        <div className={styles.comment_icon}>
                                                            <FontAwesomeIcon icon={faComment} />
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                        <div className={styles.video_box}>
                                            <div
                                                className={styles.video_cont}
                                                style={{ 
                                                    backgroundImage: `url(${thumbnailUrl})`,
                                                    backgroundSize: 'cover',
                                                    backgroundPosition: 'center',
                                                    backgroundRepeat: 'no-repeat'
                                                }}
                                            >
                                                {isLoading && (
                                                    <div className={styles.thumbnail_loading}>
                                                        <CircularProgress size={20} />
                                                    </div>
                                                )}
                                                <Button onClick={() => handlePlayClick(video)}>Ready for Feedback</Button>
                                            </div>
                                            <div className={styles.icons}>
                                                <div
                                                    className={styles.play_icon}
                                                >
                                                    <FontAwesomeIcon icon={faCirclePlay} />
                                                    <span>Play</span>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })
                        ) : (
                            <p>No videos available</p>
                        )}
                    </div>
                }
                <div>{data.length > 0 && data?.length === 0 && <p className={styles.noVideosFoundForTag}>No matching videos found for your search text</p>}
                </div>
                {totalNumberOfPages > 0 && <SearchUploadedVideoPagination key={paginationKey} totalNumberofPages={totalNumberOfPages} skip={skip} setSkip={setSkip} onPageChange={handlePageChange} />}
            </div>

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
        </div>
    );
};

export default Pending;
