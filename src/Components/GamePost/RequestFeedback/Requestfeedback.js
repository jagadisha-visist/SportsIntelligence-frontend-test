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
import { ToastContainer } from 'react-toastify';
import GameVideoDetails from '../GameVideoDetails/GameVideoDetails';

// Register custom Video.js components for simple player
if (!videojs.getComponent('SeekBackward')) {
  const Button = videojs.getComponent('Button');
  class SeekBackward extends Button {
    constructor(player, options) {
      super(player, options);
      this.controlText("Seek Backward 5s");
      this.addClass('vjs-seek-backward');
      this.el().innerHTML = `
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="white" stroke-width="2" xmlns="http://www.w3.org/2000/svg">
          <polygon points="17,4 9,10 17,16" fill="white" stroke="white"/>
          <polygon points="11,4 3,10 11,16" fill="white" stroke="white"/>
        </svg>
      `;
    }
    handleClick() {
      const video = this.player();
      video.currentTime(Math.max(0, video.currentTime() - 5));
    }
  }
  videojs.registerComponent('SeekBackward', SeekBackward);
}

if (!videojs.getComponent('SeekForward')) {
  const Button = videojs.getComponent('Button');
  class SeekForward extends Button {
    constructor(player, options) {
      super(player, options);
      this.controlText("Seek Forward 5s");
      this.addClass('vjs-seek-forward');
      this.el().innerHTML = `
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="white" stroke-width="2" xmlns="http://www.w3.org/2000/svg">
          <polygon points="3,4 11,10 3,16" fill="white" stroke="white"/>
          <polygon points="9,4 17,10 9,16" fill="white" stroke="white"/>
        </svg>
      `;
    }
    handleClick() {
      const video = this.player();
      video.currentTime(Math.min(video.duration(), video.currentTime() + 5));
    }
  }
  videojs.registerComponent('SeekForward', SeekForward);
}

if (!videojs.getComponent('ScreenshotButton')) {
  const Button = videojs.getComponent('Button');
  class ScreenshotButton extends Button {
    constructor(player, options) {
      super(player, options);
      this.controlText("Screenshot");
      this.addClass('vjs-screenshot');
      this.el().innerHTML = `
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect x="4" y="8" width="12" height="8" rx="2" fill="white" stroke="white" stroke-width="2"/>
          <circle cx="10" cy="12" r="2" fill="white" stroke="white" stroke-width="2"/>
          <rect x="6" y="2" width="8" height="4" rx="1" fill="white" stroke="white" stroke-width="2"/>
        </svg>
      `;
    }
    handleClick() {
      const videoEl = this.player().el().querySelector('video');
      if (!videoEl) return;
      const canvas = document.createElement("canvas");
      canvas.width = videoEl.videoWidth || 640;
      canvas.height = videoEl.videoHeight || 360;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
      const image = canvas.toDataURL("image/png");
      const link = document.createElement("a");
      link.href = image;
      link.download = `screenshot-${Date.now()}.png`;
      link.click();
    }
  }
  videojs.registerComponent('ScreenshotButton', ScreenshotButton);
}

// Simple Video Player Component for RequestFeedback
const SimpleVideoPlayer = ({ videoUrl, thumbnailUrl, playerRef, videoRef, videoKey, setLoading }) => {
  useEffect(() => {
    console.log('SimpleVideoPlayer: Initializing with URL:', videoUrl);
    
    if (videoRef.current && !playerRef.current && videoUrl) {
      try {
        const fileType = videoUrl.split(".").pop().toLowerCase();
        const mimeType = fileType === "mov" ? "video/quicktime" : "video/mp4";
        
        console.log('SimpleVideoPlayer: Creating video player with MIME type:', mimeType);
        
        const player = videojs(videoRef.current, {
          controls: true,
          preload: "auto",
          playbackRates: [0.1, 0.2, 0.5, 1, 2, 3, 5],
          poster: thumbnailUrl,
          sources: [{ src: videoUrl, type: mimeType }],
          controlBar: {
            children: [
              'SeekBackward',
              'playToggle',
              'SeekForward',
              'volumePanel',
              'playbackRateMenuButton',
              'progressControl',
              'ScreenshotButton',
              'PictureInPictureToggle',
              'fullscreenToggle',
            ]
          },
          userActions: {
            doubleClick: false,
            hotkeys: false,
          },
          inactivityTimeout: 0,
          playsinline: true,
        });

        playerRef.current = player;
        console.log('SimpleVideoPlayer: Video player created successfully');

        player.on("canplay", () => {
          console.log('SimpleVideoPlayer: Video can play');
          setLoading(false);
        });

        player.on("loadeddata", () => {
          console.log('SimpleVideoPlayer: Video data loaded');
          setLoading(false);
        });

        player.on("error", () => {
          const error = player.error();
          console.error('SimpleVideoPlayer: Video error:', error);
          setLoading(false);
        });

      } catch (initializationError) {
        console.error("SimpleVideoPlayer: Error initializing Video.js player:", initializationError);
        setLoading(false);
      }
    }

    return () => {
      try {
        if (playerRef.current) {
          playerRef.current.dispose();
          playerRef.current = null;
        }
      } catch (error) {
        console.warn("SimpleVideoPlayer: Error disposing video player:", error);
      }
    };
  }, [videoUrl, thumbnailUrl, videoKey]);

  return (
    <div style={{ width: '100%', height: '100%', position: 'relative' }}>
      <video
        key={videoKey}
        ref={videoRef}
        className="video-js"
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'contain',
          backgroundColor: 'transparent'
        }}
        poster={thumbnailUrl}
      />
    </div>
  );
};

export default function Requestfeedback() {
  const env = process.env.REACT_APP_ENV;
  const jwtToken = localStorage.getItem('BQS_TOKEN');
  const reviewPostId = localStorage.getItem('reviewPostId');
  const reviewPost = JSON.parse(localStorage.getItem(`${reviewPostId}_reviewPost`));
  const state = reviewPost.state;
  const videoContent = useSelector((state) => state.video.videoContent);
  const navigate = useNavigate();
  const [data , setData] = useState(JSON.parse(localStorage.getItem(`${reviewPostId}_reviewPost`)));
  const [videoThumbnails, setVideoThumbnails] = useState({});
  const thumbnailUrl = videoThumbnails[reviewPostId];
  const [videoLoaded, setVideoLoaded] = useState(false);
  const [videoKey, setVideoKey] = useState(Date.now());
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
        console.log('RequestFeedback: Fetching video from URL:', url);
        
        if (!url) {
          throw new Error('No video URL found');
        }
        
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
        const file = new File([responseBlob], 'video.mp4', { type: 'video/mp4' });
        const fr = new FileReader();
        fr.readAsDataURL(file);
        fr.addEventListener('load', () => {
          const res = fr.result;
          console.log('RequestFeedback: Video content loaded successfully');
          dispatch(success_GetFetchVideoContent(res));
          setVideoLoaded(true);
          setVideoKey(Date.now());
        });
      } catch (error) {
        console.error('RequestFeedback: Error fetching video:', error);
        dispatch(error_GetFetchVideoContent(error.message || 'Error while fetching video'));
      }
    };
    fetchData();
  }, [reviewPostId, dispatch, jwtToken]);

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
        {/* Show loader while video is loading */}
        {!videoLoaded && (
          <div className={styles.loader}>
            <div className={styles.spinner}></div>
          </div>
        )}
        
        {videoLoaded && videoContent?.videoContentUrl ? (
          <SimpleVideoPlayer
            videoUrl={videoContent.videoContentUrl}
            thumbnailUrl={thumbnailUrl}
            playerRef={playerRef}
            videoRef={videoRef}
            videoKey={videoKey}
            setLoading={setLoading}
          />
        ) : (
          <div style={{ 
            display: 'flex', 
            justifyContent: 'center', 
            alignItems: 'center', 
            height: '100%',
            color: '#666',
            fontSize: '16px'
          }}>
            {videoLoaded ? 'Video content not available' : 'Loading video...'}
          </div>
        )}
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
