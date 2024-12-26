import React, { useEffect, useRef } from 'react'
import { useDispatch, useSelector } from 'react-redux';
import styles from '../../VideoPlayerModel/VideoPlayerModel.module.scss'
import { Box, CircularProgress } from '@mui/material';
import { setAlertMessage, setAlertType } from '../../../redux/reducers/alertSlice';
import { changeVideoPostStatus } from '../../../redux/network/coachAPI';
import { updateStandAloneVideoStatusFunction } from '../../../redux/network/standAloneApi';
import { toggleVideoSortDropdown } from '../../../redux/reducers/videoSlice';
import { useNavigate } from 'react-router-dom';
import videojs from "video.js";
import "video.js/dist/video-js.css";
import "videojs-markers/dist/videojs.markers.css";
export default function Requestfeedback() {
    const env = process.env.REACT_APP_ENV;
    const jwtToken = localStorage.getItem("BQS_TOKEN");
    const reviewPostId = localStorage.getItem("reviewPostId");
    const reviewPost = JSON.parse(localStorage.getItem("reviewPost"));
    const state = reviewPost.state;

    const videoContent = useSelector(state => state.video.videoContent);
    console.log("state======", state)
    const navigate = useNavigate()
    useEffect(() => {
        window.scrollTo(0, 0);
    }, []);
    
    useEffect(() => {
        const handleBeforeUnload = () => {
            // Store the reload event in sessionStorage when the page is about to be reloaded
            sessionStorage.setItem('isReloaded', 'true');
        };

        // Detect reloads
        window.addEventListener('beforeunload', handleBeforeUnload);

        // Check if the page was reloaded
        if (sessionStorage.getItem('isReloaded')) {
            // Navigate to the other page (e.g., '/other-page')
            navigate('/game-posts/game-videos');
            // Clear the sessionStorage flag after navigation
            sessionStorage.removeItem('isReloaded');
        }

        // Clean up the event listener
        return () => {
            window.removeEventListener('beforeunload', handleBeforeUnload);
        };
    }, [navigate]);

    const videoRef = useRef(null);
    const playerRef = useRef(null);

    useEffect(() => {
        // Initialize Video.js player
        if (videoRef.current && !playerRef.current) {
            playerRef.current = videojs(videoRef.current, {
                controls: true,
                preload: "auto",
                playbackRates: [0.5, 1, 1.5, 2],
                controlBar: {
                    stayActive: true,
                    fullscreenToggle: false,
                    pictureInPictureToggle: false,

                },
                userActions: {
                    doubleClick: false,
                    hotkeys: false,
                },
                inactivityTimeout: 0,
            });
        }

        // Cleanup the player on unmount
        return () => {
            if (playerRef.current) {
                playerRef.current.dispose();
                playerRef.current = null;
            }
        };
    }, [videoContent]);

    const dispatch = useDispatch();

    const changeVideoStatus = async () => {

        if (env === "standalone") {
            const videoState = "review_requested"
            dispatch(updateStandAloneVideoStatusFunction(videoState, reviewPostId))
            navigate("/game-posts/game-videos")
            return null;
        }

        const formData = {
            state: "REVIEW_REQUESTED",
        };
        try {
            const response = await changeVideoPostStatus(jwtToken, formData, reviewPostId);
            navigate("/game-posts/game-videos")

            dispatch(toggleVideoSortDropdown())

            setTimeout(() => {
                dispatch(setAlertMessage(response?.data?.message));
                dispatch(setAlertType("success"));
                // setOpen(false)

            }, 1000);

        } catch (error) {
            dispatch(setAlertMessage(error.message));
            dispatch(setAlertType("error"));
        }
    };

    const cancel = () => {
        navigate("/game-posts/game-videos")
    }

    return (
        <div className={styles.videoContainer} style={{ position: "relative" }}>
            {
                videoContent.isStartedvideoContent ? (
                    <div className={styles.custom_loader}>
                        <div className={styles.spinner}></div>
                        <p>Loading...</p>
                    </div>
                ) : videoContent.isvideoContentError ? (
                    <p style={{ color: "red" }}>{videoContent.videoContentError}</p>
                ) : (
                    <div className={styles.playerContainer}>
                        <video ref={videoRef} className="video-js vjs-default-skin">
                            <source src={env === "standalone" ? "/video_js.mp4" : videoContent.videoContentUrl} type="video/mp4"></source>
                        </video>

                        {state === "created" &&
                            <div className={styles.buttonContainer}>
                                <button className={styles.buttonOutline} onClick={cancel} >Cancel</button>
                                <button className={styles.buttonPrimary} onClick={changeVideoStatus}>Submit video</button>
                            </div>

                        }
                    </div>
                )
            }
        </div>
    )
}
