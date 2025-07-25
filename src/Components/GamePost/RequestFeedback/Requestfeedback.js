import React, { useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import styles from '../../VideoPlayerModel/VideoPlayerModel.module.scss';
import { useLocation } from 'react-router-dom';
import { setAlertMessage, setAlertType } from '../../../redux/reducers/alertSlice';
import { changeVideoPostStatus } from '../../../redux/network/coachAPI';
import { updateStandAloneVideoStatusFunction } from '../../../redux/network/standAloneApi';
import {
  error_GetFetchVideoContent, isStarted_GetFetchVideoContent,
  success_GetFetchVideoContent,
  toggleVideoSortDropdown,
} from '../../../redux/reducers/videoSlice';
import { useNavigate } from 'react-router-dom';
import videojs from 'video.js';
import 'video.js/dist/video-js.css';
import { getFetchGamePostFileThumbnail } from '../../../redux/network/videoApi';
import VideoPlayer from '../../Video.js/componnets/VideojsPlayer';
import { ToastContainer } from 'react-toastify';
import  GameVideoDetails from '../GameVideoDetails/GameVideoDetails';

export default function Requestfeedback() {
  const env = process.env.REACT_APP_ENV;
  const jwtToken = localStorage.getItem('BQS_TOKEN');
  //const [isMounted, setIsMounted] = useState(false);
  const reviewPostId = localStorage.getItem('reviewPostId');
  const reviewPost = JSON.parse(localStorage.getItem(`${reviewPostId}_reviewPost`));
  const state = reviewPost.state;
  const videoContent = useSelector((state) => state.video.videoContent);
  const navigate = useNavigate();
  const [data , setData] = useState(JSON.parse(localStorage.getItem(`${reviewPostId}_reviewPost`)));
  const [videoThumbnails, setVideoThumbnails] = useState({});
  const thumbnailUrl = videoThumbnails[reviewPostId];
  // const thumbnailUrl = videoThumbnails[reviewPostId] || "https://www.fisu.net/app/uploads/2023/09/badminton.jpg";
  //const [userId, setUserId] = useState(localStorage.getItem("BQS__ID"));
  const [videoLoaded, setVideoLoaded] = useState(false); // Track if video is fully loaded
  const [videoKey, setVideoKey] = useState(Date.now()); // Force re-render video element
  const playerRef = useRef(null);
  const videoRef = useRef(null);
  const dispatch = useDispatch();
  const [loading, setLoading] = useState(true);
  const location = useLocation();
  const videoTagList = location.state?.videoTags || [];
  const videoUrl = localStorage.getItem("videoLinkInObjectStore");
  const updatedAt = reviewPost?.updatedAt; 
  const videoTitle = videoUrl ? videoUrl.split('/').pop() : "Unknown Title";
    const dataFormatter = (dateString) => {
    if (!dateString || dateString === "Unknown Date") {
        return "Unknown Date";
    }
    const inputDate = new Date(dateString);
    if (isNaN(inputDate.getTime())) {
        return "Invalid Date";
    }
    const monthNames = [
        "January", "February", "March",
        "April", "May", "June", "July",
        "August", "September", "October",
        "November", "December"
    ];
    const day = inputDate.getDate();
    const monthIndex = inputDate.getMonth();
    const year = inputDate.getFullYear();
    const hours = inputDate.getHours().toString().padStart(2, '0');
    const minutes = inputDate.getMinutes().toString().padStart(2, '0');
    return `${day} ${monthNames[monthIndex]} ${year} ${hours}:${minutes}`;
};
const formattedTitleDate = `${videoTitle} - ${dataFormatter(updatedAt)}`;

  // Fetch thumbnail if needed
  useEffect(() => {
    window.scrollTo(0, 0);
    if (data !== null  && jwtToken && env !== "standalone") {
      const fetchThumbnail = async (reviewPostId, tnPath) => {
        try {
          const thumbnailUrl = await getFetchGamePostFileThumbnail(jwtToken, reviewPostId, tnPath);
          setVideoThumbnails(prev => ({ ...prev, [reviewPostId]: thumbnailUrl }));
        } catch (error) {
          console.error('Error fetching thumbnail:', error);
        }
      };
        fetchThumbnail(data._id, data.game[0]?.tnPath);
    }
  }, []);

  // Fetch video content and set loaded state
  useEffect(() => {
    const fetchData = async () => {
      try {
        const url = localStorage.getItem("videoLinkInObjectStore");
        dispatch(isStarted_GetFetchVideoContent());
        const response = await fetch(url, { method: 'GET' });
        if (!response.ok) {
          throw new Error('Failed to fetch video');
        }
        const reader = response.body.getReader();
        const stream = new ReadableStream({
          start(controller) {
            return pump();
            function pump() {
              return reader.read().then(({ done, value }) => {
                if (done) {
                  controller.close();
                  return;
                }
                controller.enqueue(value);
                return pump();
              });
            }
          },
        });
        const responseBlob = await new Response(stream).blob();
        const objectUrl = URL.createObjectURL(responseBlob);
        dispatch(success_GetFetchVideoContent(objectUrl));
          setVideoLoaded(true);
          setVideoKey(Date.now()); // Update key to force re-render
      } catch (error) {
        dispatch(error_GetFetchVideoContent(error.message || 'Error while fetching video'));
        console.error('Error fetching video:', error);
      }
    };
    fetchData();
  }, []);

  const changeVideoStatus = async () => {
    if (env === 'standalone') {
      const videoState = 'review_requested';
      dispatch(updateStandAloneVideoStatusFunction(videoState, reviewPostId));
      navigate('/game-posts/game-videos');
      return;
    }
    const formData = { state: 'REVIEW_REQUESTED' };
    try {
      const response = await changeVideoPostStatus(jwtToken, formData, reviewPostId);
      navigate('/game-posts/game-videos');
      dispatch(toggleVideoSortDropdown());
      setTimeout(() => {
        dispatch(setAlertMessage(response?.data?.message));
        dispatch(setAlertType('success'));
      }, 1000);
    } catch (error) {
      dispatch(setAlertMessage(error.message));
      dispatch(setAlertType('error'));
    }
  };

  const cancel = () => {
    navigate('/game-posts/game-videos');
  };

  return (  
    <>
    <h1>{formattedTitleDate} </h1>
    <div className={styles.videoContainer} style={{ position: 'relative' }}>
      <span></span>
      <div className={styles.playerContainer}>
        <VideoPlayer
          videoLoaded={videoLoaded}
          videoContent={videoContent}
          setVideoLoaded={setVideoLoaded}
          setVideoKey={setVideoKey}
          thumbnailUrl={thumbnailUrl}
          playerRef={playerRef}
          videoRef={videoRef}
          setLoading={setLoading} 
          videoKey={videoKey}
          isPlayerSide={true}
          showAnnotations={false}
          setCurrentTime={() => {}}
        />
      </div>
      <div>
        { videoTagList.length > 0 && <GameVideoDetails videoTagList={videoTagList}/> }
      </div>
      {state === 'created' && (
        <div className={styles.buttonContainer}>
          <button className={styles.buttonOutline} onClick={cancel}>
            Cancel
          </button>
          <button className={styles.buttonPrimary} onClick={changeVideoStatus}>
            Submit Video
          </button>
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
    </div>
    </>
  );
}
