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
import { VIDEO_SEARCH_API_LIMIT, SEARCH_BOX, VIDEO_SEARCH_PAGINATION_MAX_PAGES_DISPLAY } from "../../../constant"
import SearchUploadedVideoPagination from '../../Pagination/SearchUploadedVideoPagination/SearchUploadedVideoPagination';
import CustomDropdown from '../../CustomeDropdown/CustomDropdown';
import { usePagination } from '../../../hooks/usePagination';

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
    
    // Redux selectors
    const { isStarted, isError, error, data, totalNumberOfRecords } = useSelector(state => state.video.video);
    console.log("🔍 Pending video data:", data);
    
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

    // Get sort configuration - memoized to prevent unnecessary re-renders
    const sortConfig = useMemo(() => {
        switch (sortOption) {
            case 'feedbackPriority':
                return { 
                    // "coachManualFeedback": 1, // Commented out as requested
                    "updatedAt": -1
                };
            case 'newToOld':
                return { "updatedAt": -1 };
            case 'oldToNew':
                return { "updatedAt": 1 };
            default:
                return { "updatedAt": -1 };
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
            // Only log if payload actually changed
            const payloadString = JSON.stringify(apiPayload);
            if (prevApiPayload.current !== payloadString) {
                console.log("📡 API Call Triggered:", {
                    currentPage,
                    skip: currentPage - 1,
                    searchTerm,
                    sortOption,
                    limit: VIDEO_SEARCH_API_LIMIT,
                    expectedVideos: VIDEO_SEARCH_API_LIMIT,
                    timestamp: new Date().toISOString()
                });
                console.log("📡 API Payload:", apiPayload);
                prevApiPayload.current = payloadString;
            }
            
            dispatch(getVideos(jwtToken, apiPayload));
        }
    }, [apiPayload, jwtToken, dispatch]);

    // Update pagination state when video data changes - optimized
    useEffect(() => {
        if (totalNumberOfRecords !== undefined) {
            const totalRecords = totalNumberOfRecords;
            const totalPages = Math.ceil(totalRecords / VIDEO_SEARCH_API_LIMIT);
            
            console.log("📊 Pagination Update:", {
                totalRecords,
                totalPages,
                currentPage,
                searchTerm,
                sortOption,
                calculation: `${totalRecords} / ${VIDEO_SEARCH_API_LIMIT} = ${totalPages} pages`
            });
            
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
                console.log("🖼️ Thumbnails already loaded for this data, skipping...");
                return;
            }
            
            console.log("🖼️ Starting thumbnail loading for", data.length, "videos");
            
            const loadThumbnails = async () => {
                // Only load thumbnails for videos that don't already have them
                const videosNeedingThumbnails = data.filter(video => !videoThumbnails[video._id]);
                
                if (videosNeedingThumbnails.length === 0) {
                    console.log("🖼️ All thumbnails already loaded, skipping...");
                    thumbnailsLoadedRef.current = dataHash;
                    return;
                }
                
                console.log("🖼️ Videos needing thumbnails:", videosNeedingThumbnails.length);
                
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
                        console.log("🖼️ Fetching thumbnail for video:", video._id);
                        const thumbnailUrl = await getFetchGamePostFileThumbnail(
                            jwtToken, 
                            video._id, 
                            video.game[0]?.tnPath
                        );
                        console.log("🖼️ Successfully fetched thumbnail for:", video._id);
                        return { id: video._id, url: thumbnailUrl };
                    } catch (error) {
                        console.error('❌ Error fetching thumbnail for video:', video._id, error);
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
                console.log("🖼️ Updated thumbnails for", results.filter(r => r.url).length, "videos");
                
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
        } else {
            console.log("🖼️ Thumbnail loading skipped:", {
                hasData: !!data?.length,
                hasJwtToken: !!jwtToken,
                env,
                dataLength: data?.length || 0
            });
        }
    }, [data, jwtToken, env]); // Removed videoThumbnails from dependencies to prevent infinite loop

    // Handle video click - memoized to prevent unnecessary re-renders
    const handlePlayClick = useCallback((video) => {
        console.log("🎯 Video clicked:", video._id);
        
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
        
        console.log("🎯 Dynamic Count Calculation:", {
            currentPage,
            filteredVideosLength: filteredVideos.length,
            totalNumberOfRecords,
            startCount,
            endCount,
            calculation: `(${currentPage} - 1) * ${VIDEO_SEARCH_API_LIMIT} + 1 = ${startCount}`
        });
        
        return {
            startCount,
            endCount,
            totalCount: totalNumberOfRecords
        };
    }, [currentPage, filteredVideos.length, totalNumberOfRecords]);

    // Debug: Check for videos with missing data
    if (data && data.length > 0) {
        // Only log once when data changes, not on every render
        const dataHash = JSON.stringify(data.map(v => v._id));
        if (prevApiPayload.current !== dataHash) {
            console.log("🔍 Video Data Updated:", {
                totalVideos: data.length,
                videoIds: data.map(v => v._id)
            });
            prevApiPayload.current = dataHash;
        }
        
        const videosWithIssues = data.filter(video => {
            const hasGame = !!video.game && Array.isArray(video.game) && video.game.length > 0;
            const hasGamePath = hasGame && !!video.game[0]?.path;
            const hasValidState = video.state === "review_requested";
            const hasValidId = !!video._id;
            
            return !hasGame || !hasGamePath || !hasValidState || !hasValidId;
        });
        
        if (videosWithIssues.length > 0) {
            console.warn("⚠️ Videos with missing data:", videosWithIssues.map(video => ({
                id: video._id,
                hasGame: !!video.game && Array.isArray(video.game) && video.game.length > 0,
                hasGamePath: !!video.game?.[0]?.path,
                state: video.state,
                gameLength: video.game?.length || 0
            })));
        }
    }

    // Debug: Log the filtering results - only when data changes
    useEffect(() => {
        if (data && data.length > 0) {
            console.log("🔍 Video Filtering Debug:", {
                env,
                searchTerm,
                totalDataLength: data.length,
                filteredVideosLength: filteredVideos.length
            });
        }
    }, [data, env, searchTerm, filteredVideos.length]);

    // Debug: Log API response data - only when data changes
    useEffect(() => {
        if (data && data.length > 0) {
            console.log("📊 API Response Debug:", {
                totalNumberOfRecords,
                totalRecords,
                totalPages,
                currentPage,
                expectedVideosPerPage: VIDEO_SEARCH_API_LIMIT,
                actualVideosReceived: data.length
            });
        }
    }, [data, totalNumberOfRecords, totalRecords, totalPages, currentPage]);

    // Debug: Log when data changes
    useEffect(() => {
        if (data && data.length > 0) {
            console.log("🔄 Video Data Changed:", {
                dataLength: data.length,
                currentPage,
                totalNumberOfRecords
            });
        }
    }, [data, currentPage, totalNumberOfRecords]);

    return (
        <div>
            <div className={styles.filters}>
                <h1>Video Queue</h1>
                
            </div>

            <div className={styles.filter_search_container}>
                <SearchVideos 
                    setSearchText={updateSearchTerm} 
                    existingSearchText={searchTerm}
                    placeholderText={SEARCH_BOX.VIDEO_SEARCH.COACH_PERSPECTIVE.PACEHOLDER_TEXT} 
                />
                <div className={styles.dropdown_container}>
                    <CustomDropdown
                        options={sortOptions}
                        selectedValue={sortOption}
                        onChange={updateSortOption}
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
                                    console.error("❌ Video missing required data:", {
                                        id: video._id,
                                        hasGame: !!video.game,
                                        hasGameData: !!video.game?.[0],
                                        hasGamePath: !!video.game?.[0]?.path
                                    });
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
                        onPageChange={goToPage} 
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
