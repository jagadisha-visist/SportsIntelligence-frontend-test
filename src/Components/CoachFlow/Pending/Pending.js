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
    const [sortOption, setSortOption] = useState('newToOld'); // Fix: Change from 'default' to 'newToOld'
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

    // Move useSelector to the top to avoid hoisting issues
    let { isStarted, isError, error, data, totalNumberOfRecords } = useSelector(state => state.video.video);
    let postCountData = useSelector(state => state.video.videosCount);

    // Add back the missing variables after useSelector
    const COUNT = Math.ceil(postCountData?.data?.count / limit)
    const videocoutn = postCountData?.data?.count

    const sortOptions = [
        { value: 'newToOld', label: 'Sort By' },
        { value: 'newToOld', label: 'New to Old' },
        { value: 'oldToNew', label: 'Old to New' },
    ];

    useEffect(() => {
        if (jwtToken && userId && !avoidUpdateTrigger && env !== "standalone") {
            dispatch(getAllPostCounts(jwtToken, {
                "condition": {
                    "state": ["review_requested"],
                    "poster": userId // Fix: Add poster field which is required for the API
                },
            }));
        }
    }, [jwtToken, userId, page, sortOption, updateTrigger, skip, limit]);

    // Update localStorage with current total count when it changes
    useEffect(() => {
        const currentTotalCount = totalNumberOfRecords || postCountData?.data?.count;
        if (currentTotalCount && currentTotalCount > 0) {
            const storedCount = localStorage.getItem("fullVideoCount");
            if (!storedCount || parseInt(storedCount) !== currentTotalCount) {
                localStorage.setItem("fullVideoCount", currentTotalCount.toString());
                console.log(`📊 Updated fullVideoCount to ${currentTotalCount} from page data`);
            }
        }
        
        // Debug: Log the count synchronization
        console.log("🔄 Count Sync Debug:", {
            totalNumberOfRecords,
            postCountDataCount: postCountData?.data?.count,
            currentTotalCount,
            storedCount: localStorage.getItem("fullVideoCount"),
            currentPage: page,
            skip: skip,
            dataLength: data?.length || 0
        });
    }, [totalNumberOfRecords, postCountData?.data?.count, page, skip, data?.length]);

    useEffect(() => {
        if (jwtToken && userId && !avoidUpdateTrigger && env !== "standalone") {
            const sort = sortOption === 'newToOld' ? { "updatedAt": -1 } : sortOption === 'oldToNew' ? { "updatedAt": 1 } : { "updatedAt": -1 };
            dispatch(getVideos(jwtToken, {
                "condition": {
                    "state": ["review_requested"],
                    "searchTerm": searchTerm
                },
                "sort": sort,
                "skip": skip,
                "limit": VIDEO_SEARCH_API_LIMIT,
            }));
        }
    }, [jwtToken, userId, page, sortOption, skip, searchTerm]);

    const handleChange = (event, value) => {
        setPage(value);
        setSkip((value - 1) * limit);
        window.scrollTo(0, 0);
    };;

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
    let totalNumberOfPages = Math.ceil(actualTotalCount/VIDEO_SEARCH_API_LIMIT)
    
    console.log("📊 Pending Page Debug:", {
      dataLength: data?.length || 0,
      totalNumberOfRecords,
      actualTotalCount,
      totalNumberOfPages,
      VIDEO_SEARCH_API_LIMIT,
      postCountData: postCountData?.data?.count,
      currentPage: page,
      skip: skip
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
        localStorage.setItem("reviewPostId", postId);
        localStorage.setItem(`${postId}_reviewPost`, JSON.stringify(video));
        localStorage.setItem("videoLinkInObjectStore", videoLinkInObjectStore);

        // Store current search results for navigation (separate from full dataset)
        const currentSearchTerm = localStorage.getItem(searchTermKey);
        if (currentSearchTerm && currentSearchTerm.trim() !== "") {
            // Fetch complete search results (not just current page) for CreateFeedback navigation
            if (jwtToken && userId && env !== "standalone") {
                try {
                    console.log(`🔍 Fetching complete search results for term "${currentSearchTerm}"...`);
                    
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
                                "searchTerm": currentSearchTerm // Use the search term to get ALL matching videos
                            },
                            "sort": { "updatedAt": -1 },
                            "skip": 0,
                            "limit": 50 // High limit to ensure we get all search results
                        })
                    });

                    if (response.ok) {
                        const apiData = await response.json();
                        if (apiData.code === 200 && apiData.data && apiData.data.searchResults) {
                            const completeSearchResults = apiData.data.searchResults;
                            const searchTotalCount = apiData.data.totalNumberOfRecords || completeSearchResults.length;
                            
                            // Store complete search results for CreateFeedback navigation
                            localStorage.setItem("searchResults", JSON.stringify(completeSearchResults));
                            localStorage.setItem("searchText_Pending", currentSearchTerm);
                            localStorage.setItem("searchResultsCount", searchTotalCount.toString());
                            
                            console.log(`✅ Stored complete search results: ${completeSearchResults.length} videos for term "${currentSearchTerm}", total count: ${searchTotalCount}`);
                            console.log("🎬 Search result video IDs:", completeSearchResults.map(v => v._id));
                            
                            // Verify we got all search results
                            if (completeSearchResults.length < searchTotalCount) {
                                console.warn(`⚠️ Got ${completeSearchResults.length} search results but expected ${searchTotalCount}`);
                            }
                        } else {
                            console.warn("Failed to get complete search results from API, using current page data");
                            // Fallback to current page data
                            const searchResults = env === "standalone" ? filteredVideos : data;
                            localStorage.setItem("searchResults", JSON.stringify(searchResults));
                            localStorage.setItem("searchText_Pending", currentSearchTerm);
                            localStorage.setItem("searchResultsCount", searchResults.length.toString());
                        }
                    } else {
                        console.error("Failed to fetch complete search results:", response.status);
                        // Fallback to current page data
                        const searchResults = env === "standalone" ? filteredVideos : data;
                        localStorage.setItem("searchResults", JSON.stringify(searchResults));
                        localStorage.setItem("searchText_Pending", currentSearchTerm);
                        localStorage.setItem("searchResultsCount", searchResults.length.toString());
                    }
                } catch (error) {
                    console.error("Error fetching complete search results:", error);
                    // Fallback to current page data
                    const searchResults = env === "standalone" ? filteredVideos : data;
                    localStorage.setItem("searchResults", JSON.stringify(searchResults));
                    localStorage.setItem("searchText_Pending", currentSearchTerm);
                    localStorage.setItem("searchResultsCount", searchResults.length.toString());
                }
            } else {
                // For standalone or when API fails, use current page data
                const searchResults = env === "standalone" ? filteredVideos : data;
                localStorage.setItem("searchResults", JSON.stringify(searchResults));
                localStorage.setItem("searchText_Pending", currentSearchTerm);
                localStorage.setItem("searchResultsCount", searchResults.length.toString());
                console.log(`🔍 Stored current page search results: ${searchResults.length} videos for term "${currentSearchTerm}"`);
            }
        } else {
            // Clear search results if no search term
            localStorage.removeItem("searchResults");
            localStorage.removeItem("searchText_Pending");
            localStorage.removeItem("searchResultsCount");
        }

        // Always fetch and store ALL videos for CreateFeedback page (regardless of search)
        if (jwtToken && userId && env !== "standalone") {
            try {
                console.log(`Fetching complete video dataset for CreateFeedback...`);
                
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
                            "searchTerm": "" // Always fetch all videos, not search results
                        },
                        "sort": { "updatedAt": -1 },
                        "skip": 0,
                        "limit": 50 // High limit to ensure we get all videos (you have 10, so 50 is safe)
                    })
                });

                if (response.ok) {
                    const apiData = await response.json();
                    if (apiData.code === 200 && apiData.data && apiData.data.searchResults) {
                        const allVideos = apiData.data.searchResults;
                        const actualTotalCount = apiData.data.totalNumberOfRecords || allVideos.length;
                        localStorage.setItem("fullVideoList", JSON.stringify(allVideos));
                        localStorage.setItem("fullVideoCount", actualTotalCount.toString());
                        console.log(`✅ Stored complete video list: ${allVideos.length} videos, total count: ${actualTotalCount}`);
                        console.log("🎬 All video IDs:", allVideos.map(v => v._id));
                        
                        // Verify we got all videos
                        if (allVideos.length < actualTotalCount) {
                            console.warn(`⚠️ Got ${allVideos.length} videos but expected ${actualTotalCount}`);
                        }
                        
                        // Also update the current page's total count for consistency
                        console.log(`📊 Current page total count: ${actualTotalCount} (from API response)`);
                    } else {
                        console.warn("Failed to get complete video list from API");
                        // Fallback to current page data
                        if (data && totalNumberOfRecords) {
                            localStorage.setItem("fullVideoList", JSON.stringify(data));
                            localStorage.setItem("fullVideoCount", totalNumberOfRecords.toString());
                        }
                    }
                } else {
                    console.error("Failed to fetch complete video list:", response.status);
                    // Fallback to current page data
                    if (data && totalNumberOfRecords) {
                        localStorage.setItem("fullVideoList", JSON.stringify(data));
                        localStorage.setItem("fullVideoCount", totalNumberOfRecords.toString());
                    }
                }
            } catch (error) {
                console.error("Error fetching complete video list:", error);
                // Fallback to current page data
                if (data && totalNumberOfRecords) {
                    localStorage.setItem("fullVideoList", JSON.stringify(data));
                    localStorage.setItem("fullVideoCount", totalNumberOfRecords.toString());
                }
            }
        } else if (data && totalNumberOfRecords) {
            // Fallback for standalone or when API fails
            localStorage.setItem("fullVideoList", JSON.stringify(data));
            localStorage.setItem("fullVideoCount", totalNumberOfRecords.toString());
            console.log(`Stored current page video data: ${data.length} videos, total count: ${totalNumberOfRecords}`);
        } else if (data) {
            // Final fallback - just store what we have
            localStorage.setItem("fullVideoList", JSON.stringify(data));
            localStorage.setItem("fullVideoCount", data.length.toString());
            console.log(`Stored available video data: ${data.length} videos`);
        }

        navigate(`/coach_flow/pending-video/feedback/${postId}`, { state: { videoTags: video.tags , 
                                                                             aiFeedbackState : aiFeedbackState

        } });
       
        // Debug log for what's being stored
        console.log("🔍 Navigation Debug - Stored Data:", {
            searchResults: localStorage.getItem("searchResults") ? "exists" : "missing",
            searchText: localStorage.getItem("searchText_Pending"),
            searchResultsCount: localStorage.getItem("searchResultsCount"),
            searchResultsLength: localStorage.getItem("searchResults") ? JSON.parse(localStorage.getItem("searchResults")).length : 0,
            fullVideoList: localStorage.getItem("fullVideoList") ? "exists" : "missing",
            fullVideoCount: localStorage.getItem("fullVideoCount"),
            currentPageDataLength: data?.length || 0,
            totalNumberOfRecords
        });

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
                {totalNumberOfPages > 0 && <SearchUploadedVideoPagination key={paginationKey} totalNumberofPages={totalNumberOfPages} skip={skip} setSkip={setSkip} />}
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