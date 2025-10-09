import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import styles from "./Pending.module.scss"
import { faCirclePlay, faComment } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { Box, Button, CircularProgress } from '@mui/material';
import { toast, ToastContainer } from 'react-toastify';
import "react-toastify/dist/ReactToastify.css";
import { useDispatch, useSelector } from 'react-redux';
import { getFetchGamePostFileThumbnail, getVideos } from '../../../redux/network/videoApi';
import { POST_LIST_POST } from '../../../config/endpoints';
import thumbnail from './thumbnail.jpg';
import { useNavigate } from 'react-router-dom';
import SearchVideos from "../../SearchBoxes/SearchVideos";
import { SEARCH_BOX, VIDEO_SEARCH_PAGINATION_MAX_PAGES_DISPLAY } from "../../../constant"
import SearchUploadedVideoPagination from '../../Pagination/SearchUploadedVideoPagination/SearchUploadedVideoPagination';
import CustomDropdown from '../../CustomeDropdown/CustomDropdown';
import { usePagination } from '../../../hooks/usePagination';
import ReactGA from 'react-ga4';
import { useLocation } from 'react-router-dom';

// Set limit to 12
const VIDEO_SEARCH_API_LIMIT = 12;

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
    if (!video || !video.poster || !video.poster.profileData || !video.poster.profileData.name) {
        return "Unknown";
    }

    const { firstName = "", lastName = "" } = video.poster.profileData.name;
    return `${firstName} ${lastName}`.trim(); 
};

const Pending = () => {
    const env = process.env.REACT_APP_ENV;
    const dispatch = useDispatch();
    const navigate = useNavigate();
    const { pathname } = useLocation();
    
    // Redux selectors
    const { isStarted, isError, error, data, totalNumberOfRecords } = useSelector(state => state.video.video);
    
    // Custom pagination hook
    const {
        currentPage,
        totalPages,
        totalRecords,
        searchTerm,
        sortOption,
        goToPage,
        updateSearchTerm,
        updateSortOption
    } = usePagination('pending');
    
    // Local state
    const [videoThumbnails, setVideoThumbnails] = useState({});
    const [thumbnailLoading, setThumbnailLoading] = useState({});
    
    // Debug tracking
    const prevApiPayload = useRef(null);
    const thumbnailsLoadedRef = useRef(false);
    
    // Derived state
    const jwtToken = localStorage.getItem("BQS_TOKEN");
    const userId = localStorage.getItem("BQS__ID");
    
    // Sort options
    const sortOptions = [
        { value: 'feedbackPriority', label: 'Sort By' },
        { value: 'feedbackPriority', label: 'Feedback Priority' },
        { value: 'newToOld', label: 'New to Old' },
        { value: 'oldToNew', label: 'Old to New' },
    ];

    // GA: pageview
    useEffect(() => {
        try { ReactGA.send({ hitType: 'pageview', page: pathname || '/coach_flow/pending-video', title: 'Coach Flow - Pending' }); } catch {}
    }, [pathname]);

    // Get sort configuration - memoized to prevent unnecessary re-renders
    const sortConfig = useMemo(() => {
        switch (sortOption) {
            case 'feedbackPriority':
                return { 
                    "coachManualFeedback": 1, // Empty feedback first (1 = ascending, empty strings come first)
                    "updatedAt": -1
                };
            case 'newToOld':
                return { "updatedAt": -1 };
            case 'oldToNew':
                return { "updatedAt": 1 };
            default:
                return { 
                    "coachManualFeedback": 1, // Default: Empty feedback first
                    "updatedAt": -1 
                };
        }
    }, [sortOption]);

    // Memoize API payload to prevent unnecessary API calls
    const apiPayload = useMemo(() => {
        if (!jwtToken || !userId || env === "standalone") {
            return null;
        }
        
        return {
            "condition": {
                "state": ["review_requested"],
                "searchTerm": searchTerm,
                "poster": userId
            },
            "sort": sortConfig,
            "skip": currentPage - 1,
            "limit": VIDEO_SEARCH_API_LIMIT,
        };
    }, [jwtToken, userId, searchTerm, sortConfig, currentPage, env]);

    // Fetch videos - only when apiPayload changes
    useEffect(() => {
        if (apiPayload) {
            dispatch(getVideos(jwtToken, apiPayload));
        }
    }, [apiPayload, jwtToken, dispatch]);

    // Update pagination state when video data changes - optimized
    useEffect(() => {
        if (totalNumberOfRecords !== undefined) {
            const totalRecords = totalNumberOfRecords;
            const totalPages = Math.ceil(totalRecords / VIDEO_SEARCH_API_LIMIT);
            
            // Update Redux state directly without using the hook function
            dispatch({
                type: 'pagination/updatePaginationFromResponse',
                payload: {
                    totalRecords,
                    currentPage,
                    searchTerm,
                    sortOption,
                    component: 'pending'
                }
            });
        }
    }, [totalNumberOfRecords, currentPage, searchTerm, sortOption, dispatch]);

    // Scroll to top when page changes
    useEffect(() => {
        window.scrollTo(0, 0);
    }, [currentPage]);

    // Load thumbnails - optimized to prevent infinite loops
    useEffect(() => {
        if (data?.length > 0 && jwtToken && env !== "standalone") {
            // Check if we've already loaded thumbnails for this data
            const dataHash = JSON.stringify(data.map(v => v._id));
            if (thumbnailsLoadedRef.current === dataHash) {
                return;
            }
            
            const loadThumbnails = async () => {
                // Only load thumbnails for videos that don't already have them
                const videosNeedingThumbnails = data.filter(video => !videoThumbnails[video._id]);
                
                if (videosNeedingThumbnails.length === 0) {
                    thumbnailsLoadedRef.current = dataHash;
                    return;
                }
                
                const loadingStates = {};
                const newThumbnails = { ...videoThumbnails };
                
                // Set loading states for videos that need thumbnails
                videosNeedingThumbnails.forEach(video => {
                    loadingStates[video._id] = true;
                });
                setThumbnailLoading(prev => ({ ...prev, ...loadingStates }));
                
                // Fetch thumbnails in parallel
                const thumbnailPromises = videosNeedingThumbnails.map(async (video) => {
                    try {
                        const thumbnailUrl = await getFetchGamePostFileThumbnail(
                            jwtToken, 
                            video._id, 
                            video.game[0]?.tnPath
                        );
                        return { id: video._id, url: thumbnailUrl };
                    } catch (error) {
                        return { id: video._id, url: null };
                    }
                });
                
                const results = await Promise.all(thumbnailPromises);
                
                // Update thumbnails
                results.forEach(({ id, url }) => {
                    if (url) {
                        newThumbnails[id] = url;
                    }
                });
                
                setVideoThumbnails(newThumbnails);
                
                // Mark as loaded for this data
                thumbnailsLoadedRef.current = dataHash;
                
                // Clear loading states
                const clearLoadingStates = {};
                Object.keys(loadingStates).forEach(id => {
                    clearLoadingStates[id] = false;
                });
                setThumbnailLoading(prev => ({ ...prev, ...clearLoadingStates }));
            };
            
            loadThumbnails();
        }
    }, [data, jwtToken, env]); // Removed videoThumbnails from dependencies to prevent infinite loop

    // Handle video click - memoized to prevent unnecessary re-renders
    const handlePlayClick = useCallback((video) => {
        try { ReactGA.event({ category: 'CoachFlow', action: 'pending_play_click' }); } catch {}
        // Store essential video data for CreateFeedback
        localStorage.setItem("reviewPostId", video._id);
        localStorage.setItem(`${video._id}_reviewPost`, JSON.stringify(video));
        localStorage.setItem("videoLinkInObjectStore", video.game[0].path);
        
        // Store user data
        if (env !== "standalone") {
            const { firstName, lastName } = video?.poster?.profileData?.name || {};
            localStorage.setItem("firstname", firstName || "");
            localStorage.setItem("lastname", lastName || "");
        }
        
        // Navigate to CreateFeedback
        navigate(`/coach_flow/pending-video/feedback/${video._id}`, { 
            state: { 
                videoTags: video.tags,
                aiFeedbackState: video?.aiFeedbackState || "created"
            } 
        });
    }, [env, navigate]);

    // GA-wrapped handlers
    const handleSearchChange = (text) => {
        try { ReactGA.event({ category: 'CoachFlow', action: 'pending_search_change', label: text ? 'non_empty' : 'empty' }); } catch {}
        updateSearchTerm(text);
    };

    const handleSortChange = (val) => {
        try { ReactGA.event({ category: 'CoachFlow', action: 'pending_sort_change', label: val }); } catch {}
        updateSortOption(val);
    };

    const handlePageChange = (page) => {
        try { ReactGA.event({ category: 'CoachFlow', action: 'pending_page_change', label: String(page) }); } catch {}
        goToPage(page);
    };

    // Filter videos for standalone mode - memoized to prevent unnecessary recalculations
    const filteredVideos = useMemo(() => {
        return env === "standalone" 
            ? data?.filter(video => video.state === "review_requested") || []
            : data || [];
    }, [env, data]);

    // Calculate dynamic video count for display
    const calculateDynamicCount = useMemo(() => {
        if (!totalNumberOfRecords || !currentPage || !filteredVideos.length) {
            return { startCount: 0, endCount: 0, totalCount: 0 };
        }
        
        const startCount = (currentPage - 1) * VIDEO_SEARCH_API_LIMIT + 1;
        const endCount = Math.min(startCount + filteredVideos.length - 1, totalNumberOfRecords);
        
        return {
            startCount,
            endCount,
            totalCount: totalNumberOfRecords
        };
    }, [currentPage, filteredVideos.length, totalNumberOfRecords]);

    // Check for videos with missing data
    if (data && data.length > 0) {
        const videosWithIssues = data.filter(video => {
            const hasGame = !!video.game && Array.isArray(video.game) && video.game.length > 0;
            const hasGamePath = hasGame && !!video.game[0]?.path;
            const hasValidState = video.state === "review_requested";
            const hasValidId = !!video._id;
            
            return !hasGame || !hasGamePath || !hasValidState || !hasValidId;
        });
    }



    return (
        <div>
            <div className={styles.filters}>
                <h1>Video Queue</h1> 
            </div>

            <div className={styles.filter_search_container}>
                <SearchVideos 
                    setSearchText={handleSearchChange} 
                    existingSearchText={searchTerm}
                    placeholderText={SEARCH_BOX.VIDEO_SEARCH.COACH_PERSPECTIVE.PACEHOLDER_TEXT} 
                />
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
                {isStarted ? (
                    <Box sx={{ display: 'flex', justifyContent: "center", alignItems: "center", height: "25vh" }}>
                        <CircularProgress /> <p>Loading....</p>
                    </Box>
                ) : (
                    <div className={styles.wrp_video}>
                        {filteredVideos.length > 0 ? (
                            filteredVideos.map((video) => {
                                const thumbnailUrl = videoThumbnails[video._id] || thumbnail;
                                const isLoading = thumbnailLoading[video._id];
                                
                                // Check if video has all required data for rendering
                                if (!video.game || !video.game[0] || !video.game[0].path) {
                                    // Video missing required data
                                }
                                
                                return (
                                    <div className={styles.video_wrapper} key={video._id} onClick={() => handlePlayClick(video)}>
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
                                                <div className={styles.play_icon}>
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
                )}
                
                {data?.length === 0 && searchTerm && (
                    <p className={styles.noVideosFoundForTag}>No matching videos found for your search text</p>
                )}
                
                {totalPages > 1 && (
                    <SearchUploadedVideoPagination 
                        totalNumberofPages={totalPages} 
                        currentPage={currentPage}
                        onPageChange={handlePageChange} 
                    />
                )}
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
