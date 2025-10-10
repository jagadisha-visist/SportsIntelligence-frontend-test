import React, { useEffect, useState, useMemo, useRef, useCallback } from 'react';
import styles from './GameReports.module.scss';
import { Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Pagination, Stack } from '@mui/material';
import { useSelector, useDispatch } from 'react-redux';
import { deleteGamePost, getFetchGamePostFileThumbnail, getVideos, markGamePostFav } from '../../../redux/network/videoApi';
import { useLocation, useNavigate } from 'react-router-dom';
import FullScreenDialog from '../../VideoPlayerModel/VideoPlayerModel';
import thumbnail from './thumbnail.jpg';
import { deleteVideoPost, toggleFavVideoPost } from '../../../redux/reducers/videoSlice';
import DeleteForeverIcon from '@mui/icons-material/DeleteForever';
import { setAlertMessage, setAlertType } from '../../../redux/reducers/alertSlice';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCirclePlay } from '@fortawesome/free-regular-svg-icons';
import CustomDropdown from '../../CustomeDropdown/CustomDropdown';
import CoachFeedback from '../../CoachFlow/CoachFeedback';
import CloseIcon from '@mui/icons-material/Close';
import SearchVideos from "../../SearchBoxes/SearchVideos";
import { SEARCH_BOX, COACH_NOT_ASSIGNED } from "../../../constant";
import SearchUploadedVideoPagination from '../../Pagination/SearchUploadedVideoPagination/SearchUploadedVideoPagination';
import CoachName from '../CoachName/CoachName';
import { usePagination } from '../../../hooks/usePagination';
import ReactGA from 'react-ga4';

// Set limit to 12
const VIDEO_SEARCH_API_LIMIT = 12;

// VideoJS deprecation warnings are suppressed globally in utils/videojsWarnings.js

const extractTitle = (videoPath) => {
    if (!videoPath) return "Unknown Title";
    const filename = videoPath.split('/').pop().replace(/\.[^/.]+$/, "");
    return filename;
};

const truncateTitle = (title, maxWords = 6) => {
    if (!title) return "";
    const words = title.split(" ");
    return words.length > maxWords ? words.slice(0, maxWords).join(" ") + " ..." : title;
};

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

// Helper function to calculate the start and end of time ranges
const getTimeRange = (range) => {
    const now = new Date();
    let start, end;
    switch (range) {
        case 'lastOneWeek':
            start = new Date(now.setDate(now.getDate() - 7));
            end = new Date();
            break;
        case 'lastMonth':
            start = new Date(now.setMonth(now.getMonth() - 1));
            end = new Date();
            break;
        case 'last3Months':
            start = new Date(now.setMonth(now.getMonth() - 3));
            end = new Date();
            break;
        default:
            start = null;
            end = null;
    }
    return { start: start?.getTime(), end: end?.getTime() };
};

/*const filterOptions = [
    { value: 'reviewed', label: 'Completed' },
    { value: 'favourites', label: 'Favourites' },
];*/

const sortOptions = [
    { value: 'feedbackPriority', label: 'Sort By' },
    { value: 'feedbackPriority', label: 'Feedback Priority' },
    { value: 'newToOld', label: 'New to Old' },
    { value: 'oldToNew', label: 'Old to New' },
];

const GameReports = () => {
    const env = process.env.REACT_APP_ENV;
    const { pathname } = useLocation();
    const dispatch = useDispatch();
    const navigate = useNavigate();

    // Redux selectors
    const { isStarted, isError, error, data, totalNumberOfRecords } = useSelector(state => state.video.video);
    const userData = useSelector((state) => state.user.profile);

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
    } = usePagination('gameReports');

    // Local state
    const [videoThumbnails, setVideoThumbnails] = useState({});
    const [thumbnailLoading, setThumbnailLoading] = useState({});
    const [openDeleteDialog, setOpenDeleteDialog] = useState(false);
    const [selectedPost, setSelectedPost] = useState(null);
    const [animatedFavs, setAnimatedFavs] = useState({});
    const [deletedPostId, setDeletedPostId] = useState(null);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [open, setOpen] = useState(false);
    const [selectedVideo, setSelectedVideo] = useState(null);
    const [filterOption, setFilterOption] = useState('reviewed');
    const [coachName, setCoachName] = useState(null);
    const [coachNameKey, setCoachNameKey] = useState(0);

    // Debug tracking
    const prevApiPayload = useRef(null);
    const thumbnailsLoadedRef = useRef(false);

    // Derived state
    const jwtToken = localStorage.getItem("BQS_TOKEN");
    const userId = localStorage.getItem("BQS__ID");
    const remainingReview = userData?.value?.profileData?.membershipProfile?.remainingReviews || 0;

    // GA: page view for Game Reports
    useEffect(() => {
        try {
            ReactGA.send({ hitType: 'pageview', page: pathname, title: 'Game Reports' });
        } catch {}
    }, [pathname]);

    useEffect(() => {
        setCoachName(userData?.value?.roleAssociation?.associates[0]?.profileData?.name ?? COACH_NOT_ASSIGNED);
        setCoachNameKey((prev) => prev + 1);
    }, [userData]);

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

        const conditions = { "poster": userId };

        if (filterOption === "reviewed") {
            conditions.state = ["reviewed"];
        } else if (filterOption === "favourites") {
            conditions.state = ["reviewed"];
            conditions.fav = true;
        }

        conditions.searchTerm = searchTerm;

        return {
            "condition": conditions,
            "sort": sortConfig,
            "skip": currentPage - 1,
            "limit": VIDEO_SEARCH_API_LIMIT,
        };
    }, [jwtToken, userId, filterOption, searchTerm, sortConfig, currentPage, env]);

    // Fetch videos - only when apiPayload changes
    useEffect(() => {
        if (apiPayload) {
            console.log('📡 GameReports API call:', apiPayload);
            dispatch(getVideos(jwtToken, apiPayload));
        }
    }, [apiPayload, jwtToken, dispatch]);

    // Update pagination state when video data changes - optimized
    useEffect(() => {
        if (totalNumberOfRecords !== undefined) {
            const totalRecords = totalNumberOfRecords;
            const totalPages = Math.ceil(totalRecords / VIDEO_SEARCH_API_LIMIT);

            console.log('🔄 GameReports updating pagination:', {
                totalRecords,
                totalPages,
                currentPage,
                searchTerm,
                sortOption,
                component: 'gameReports'
            });

            // Update Redux state directly without using the hook function
            dispatch({
                type: 'pagination/updatePaginationFromResponse',
                payload: {
                    totalRecords,
                    currentPage,
                    searchTerm,
                    sortOption,
                    component: 'gameReports'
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

    // Filter videos for standalone mode - memoized to prevent unnecessary recalculations
    const filteredVideos = useMemo(() => {
        return env === "standalone"
            ? data?.filter(video => video.state === "reviewed") || []
            : data || [];
    }, [env, data]);

    function RenderNoVideosView() {
        return (
            <div className={styles.no_video_view_cont}>
                <div>
                    <h6>Once report generate your gameplay report will appear here</h6>
                </div>
            </div>
        );
    }

    function RenderNoVideosWithSearchCondition({ filterOption }) {
        let searchKey;
        if (filterOption === "reviewed") searchKey = "Completed";
        else if (filterOption === "favourites") searchKey = "Favourites";

        return (
            <div className={styles.no_video_view_cont}>
                <div>
                    <h5>No video found for {searchKey}</h5>
                </div>
            </div>
        );
    }

    function handleClickViewReport(postData) {
        localStorage.setItem("reviewPostData", JSON.stringify(postData));
        navigate("/game-feedback/coach-feedback");
    }

    async function handleClickFav(postData) {
        const postId = postData._id;
        const favToggle = !postData.fav;
        try { ReactGA.event({ category: 'GameReports', action: 'toggle_favourite', label: favToggle ? 'set' : 'unset' }); } catch {}
        const res = await markGamePostFav(jwtToken, postId, favToggle);

        if (res && res.code === 200) {
            setAnimatedFavs(prev => ({ ...prev, [postId]: true }));
            dispatch(toggleFavVideoPost(postId));

            setTimeout(() => {
                setAnimatedFavs(prev => ({ ...prev, [postId]: false }));
            }, 300);
        } else {
            dispatch(setAlertMessage(res.message || "Something went wrong"));
            dispatch(setAlertType("error"));
        }
    }

    const handleClickDel = (postData) => {
        setSelectedPost(postData);
        setOpenDeleteDialog(true);
    };

    const confirmDelete = async () => {
        if (!selectedPost) return;

        setOpenDeleteDialog(false);

        if (env === "standalone") {
            return null;
        }

        const res = await deleteGamePost(jwtToken, selectedPost._id);

        if (res && res.code === 200) {
            try { ReactGA.event({ category: 'GameReports', action: 'delete_video_success' }); } catch {}
            setDeletedPostId(selectedPost._id);
            setTimeout(() => {
                dispatch(deleteVideoPost(selectedPost._id));
                setDeletedPostId(null);

                // If we're on a page with only one video and it's not the first page, go to previous page
                if (data?.length === 1 && currentPage > 1) {
                    goToPage(currentPage - 1);
                }
            }, 800);
        } else {
            dispatch(setAlertMessage(res.message || "Something went wrong"));
            dispatch(setAlertType("error"));
        }
    };

    // Handle video click - memoized to prevent unnecessary re-renders
    const handlePlayClick = useCallback((video, isOpen = true) => {
        setSelectedVideo(video);
        const postId = video._id;
        const videoLinkInObjectStore = video.game[0].path;
        localStorage.setItem("videoLinkInObjectStore", videoLinkInObjectStore);
        localStorage.setItem("reviewPostId", postId);
        localStorage.setItem("reviewPost", JSON.stringify(video));
        localStorage.setItem(`${postId}_reviewPost`, JSON.stringify(video));
        localStorage.setItem("prevPath", JSON.stringify(pathname));
        navigate(`feedback/${postId}`, { state: { videoTags: video.tags } });

        if (env === "standalone") {
            if (video.state === "reviewed") {
                navigate(`feedback/${postId}`, { state: { videoTags: video.tags } });
            } else {
                setOpen(isOpen);
            }
            return null;
        }
    }, [env, navigate, pathname]);

    const handleFilterChange = (newFilterOption) => {
        setFilterOption(newFilterOption);
    };

    // GA-wrapped sort/search/pagination
    const handleSortChange = (val) => {
        try { ReactGA.event({ category: 'GameReports', action: 'sort_change', label: val }); } catch {}
        updateSortOption(val);
        goToPage(1);
    };

    const handleSearchChange = (text) => {
        try { ReactGA.event({ category: 'GameReports', action: 'search_change', label: text ? 'non_empty' : 'empty' }); } catch {}
        updateSearchTerm(text);
    };

    const handlePageChange = (page) => {
        try { ReactGA.event({ category: 'GameReports', action: 'page_change', label: String(page) }); } catch {}
        goToPage(page);
        window.scrollTo(0, 0);
    };

    const openModal = (video) => {
        setSelectedVideo(video);
        setIsModalOpen(true);
    };

    const closeModal = () => {
        setSelectedVideo(null);
        setIsModalOpen(false);
    };

    return (
        <>
            <FullScreenDialog open={open} setOpen={setOpen} selectedVideo={selectedVideo} />
            <div className={styles.filters}>
                <h1>My Reports</h1>
                {coachName && coachNameKey > 0 && <CoachName coachName={coachName} setCoachNameKey={coachNameKey} />}
            </div>

            <div className={styles.filter_search_container}>
                <SearchVideos
                    setSearchText={handleSearchChange}
                    existingSearchText={searchTerm}
                    placeholderText={SEARCH_BOX.VIDEO_SEARCH.PLAYER_PERSPECTIVE.PACEHOLDER_TEXT}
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
            <div className={styles.videos_section}>
                {jwtToken && (
                    <>
                        {isStarted ? (
                            <Box sx={{ display: 'flex', justifyContent: "center", alignItems: "center", height: "25vh" }}>
                                <CircularProgress /> <p>Loading....</p>
                            </Box>
                        ) : isError ? (
                            <Box sx={{ display: 'flex', justifyContent: "center", alignItems: "center", height: "25vh" }}>
                                <p className={styles.error}>{error}</p>
                            </Box>
                        ) : filteredVideos.length > 0 ? (
                            <div>
                                <div className={styles.wrp}>
                                    {filteredVideos.map((ele, index) => {
                                        const thumbnailUrl = videoThumbnails[ele._id] || thumbnail;
                                        const isFavAnimated = animatedFavs[ele._id];

                                        const isLoading = thumbnailLoading[ele._id];

                                        return (
                                            <div className={`${styles.video_wrapper} ${deletedPostId === ele._id ? styles.deleting : ''}`}
                                                key={ele._id}>
                                                <div className={styles.data_icons_container}>
                                                    <div className={styles.date_cont}>
                                                        <p>{dataFormatter(ele.updatedAt)}</p>
                                                        <p className={styles.videoTitle}>
                                                            {truncateTitle(extractTitle(ele.game[0]?.path))}
                                                        </p>
                                                    </div>
                                                    <div className={styles.icons_cont}>
                                                        <i
                                                            className={`fa-${ele.fav ? 'solid' : 'regular'} fa-bookmark ${styles.favIcon} ${isFavAnimated ? styles.animate : ''}`}
                                                            onClick={() => handleClickFav(ele)}
                                                        ></i>
                                                        <DeleteForeverIcon
                                                            sx={{ color: "#247E45", cursor: "pointer" }}
                                                            onClick={() => handleClickDel(ele)}
                                                        />
                                                        <Dialog open={openDeleteDialog} onClose={() => setOpenDeleteDialog(false)}>
                                                            <DialogTitle>Confirm Deletion</DialogTitle>
                                                            <DialogContent>Are you sure you want to delete this video?</DialogContent>
                                                            <DialogActions>
                                                                <Button onClick={() => setOpenDeleteDialog(false)} color="secondary">Cancel</Button>
                                                                <Button onClick={confirmDelete} color="error">Delete</Button>
                                                            </DialogActions>
                                                        </Dialog>
                                                    </div>
                                                </div>
                                                <div className={styles.video_box} onClick={() => handlePlayClick(ele)}>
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
                                                        {ele.state === "reviewed" ? <Button onClick={() => handlePlayClick(ele)}>View report</Button> : <Button style={{ backgroundColor: "#E0E1E6", color: "#000000", }} disabled={true}>Waiting on Feedback</Button>}
                                                    </div>
                                                    <div className={styles.icons}>
                                                        {ele.state === "reviewed" ? <div className={styles.play_icon} onClick={() => handlePlayClick(ele)}>
                                                            <FontAwesomeIcon icon={faCirclePlay} />
                                                        </div> : <div className={styles.play_icon} onClick={() => handlePlayClick(ele)}>
                                                            <FontAwesomeIcon icon={faCirclePlay} />
                                                        </div>}
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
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
                        ) : (
                            filterOption === "reviewed" || filterOption === "favourites" ? <RenderNoVideosWithSearchCondition filterOption={filterOption} /> : <RenderNoVideosView />
                        )}
                    </>
                )}
                {!jwtToken && <RenderNoVideosView />}
                {selectedVideo && (
                    <Dialog
                        open={isModalOpen}
                        onClose={closeModal}
                        maxWidth={false}
                        fullScreen
                        sx={{
                            '& .MuiDialog-paper': {
                                margin: 0,
                                width: '100%',
                                height: '100%',
                                maxWidth: '100%',
                            },
                        }}
                    >
                        <DialogTitle style={{ display: "flex", justifyContent: "flex-end" }}>
                            <IconButton
                                edge="end"
                                color="inherit"
                                onClick={closeModal}
                                aria-label="close"
                                style={{
                                    position: 'relative',
                                    right: 0,
                                    top: 8,
                                }}
                            >
                                <CloseIcon />
                            </IconButton>
                        </DialogTitle>
                        <DialogContent>
                            <CoachFeedback
                                videoId={selectedVideo._id}
                            />
                        </DialogContent>
                    </Dialog>
                )}
            </div>
        </>
    );
};

export default GameReports;
