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
import ReactGA from 'react-ga4';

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
  const initializingRef = useRef(false);
  // Add keyboard shortcuts help
  const showKeyboardShortcuts = () => {
    const shortcuts = [
      'Spacebar: Play/Pause',
      '← → Arrow Keys: Seek 5 seconds',
      '↑ ↓ Arrow Keys: Volume up/down',
      'Page Up/Down: Seek 10 seconds',
      'Home/End: Seek to beginning/end',
      '0-9 Keys: Seek to percentage (10%-90%)',
      'Ctrl+F: Fullscreen toggle',
      'Ctrl+P: Picture-in-Picture',
      'Ctrl+S: Take screenshot',
      'F1 or Ctrl+H: Show this help'
    ];
    
    const message = '🎮 Keyboard Shortcuts:\n\n' + shortcuts.join('\n');
    alert(message);
  };

  // Add keyboard shortcuts help button
  if (!videojs.getComponent('KeyboardHelpButton')) {
    const Button = videojs.getComponent('Button');
    class KeyboardHelpButton extends Button {
      constructor(player, options) {
        super(player, options);
        this.controlText("Keyboard Shortcuts");
        this.addClass('vjs-keyboard-help');
        this.el().innerHTML = `
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect x="2" y="4" width="16" height="12" rx="2" stroke="white" stroke-width="2" fill="none"/>
            <rect x="4" y="6" width="2" height="2" fill="white"/>
            <rect x="7" y="6" width="2" height="2" fill="white"/>
            <rect x="10" y="6" width="2" height="2" fill="white"/>
            <rect x="13" y="6" width="2" height="2" fill="white"/>
            <rect x="4" y="9" width="2" height="2" fill="white"/>
            <rect x="7" y="9" width="2" height="2" fill="white"/>
            <rect x="10" y="9" width="2" height="2" fill="white"/>
            <rect x="13" y="9" width="2" height="2" fill="white"/>
            <rect x="4" y="12" width="2" height="2" fill="white"/>
            <rect x="7" y="12" width="2" height="2" fill="white"/>
            <rect x="10" y="12" width="2" height="2" fill="white"/>
            <rect x="13" y="12" width="2" height="2" fill="white"/>
          </svg>
        `;
      }
      handleClick() {
        showKeyboardShortcuts();
      }
    }
    videojs.registerComponent('KeyboardHelpButton', KeyboardHelpButton);
  }

  useEffect(() => {
    console.log('SimpleVideoPlayer: Initializing with URL:', videoUrl);
    
    // Define here so cleanup can always reference it
    let handleKeyDown;
    let rafId;

    if (videoRef.current && !playerRef.current && videoUrl && !initializingRef.current) {
      try {
        // Defer init to ensure element is attached to DOM
        rafId = window.requestAnimationFrame(() => {
          if (!videoRef.current || !videoRef.current.isConnected) {
            console.warn('SimpleVideoPlayer: Video element not connected to DOM yet');
            return;
          }
          initializingRef.current = true;
          // Use a broadly compatible MIME type to avoid Chrome issues with video/quicktime
          const mimeType = "video/mp4";
        
        console.log('SimpleVideoPlayer: Creating video player with MIME type:', mimeType);
        
        const player = videojs(videoRef.current, {
          controls: true,
          preload: "metadata",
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
              'KeyboardHelpButton',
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

        // Add keyboard shortcuts
        handleKeyDown = (e) => {
          console.log('SimpleVideoPlayer: Global keydown event:', e.key);
          
          // Don't handle keyboard events when typing in input fields
          if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') {
            return;
          }

          switch (e.key) {
            case 'ArrowRight': // Forward seek
              if (player) {
                e.preventDefault();
                console.log('SimpleVideoPlayer: Seeking forward');
                player.currentTime(Math.min(player.duration(), player.currentTime() + 5));
              }
              break;
            case 'ArrowLeft': // Backward seek
              if (player) {
                e.preventDefault();
                console.log('SimpleVideoPlayer: Seeking backward');
                player.currentTime(Math.max(0, player.currentTime() - 5));
              }
              break;
            case ' ': // Spacebar: Play/Pause
              e.preventDefault();
              if (player && player.paused()) {
                console.log('SimpleVideoPlayer: Triggering Play');
                player.play();
              } else if (player) {
                console.log('SimpleVideoPlayer: Triggering Pause');
                player.pause();
              }
              break;
            case 'f':
            case 'F': // Fullscreen with Ctrl + F (Cmd + F on Mac)
              if ((e.ctrlKey || e.metaKey) && player) {
                e.preventDefault();
                if (!player.isFullscreen()) {
                  console.log('SimpleVideoPlayer: Requesting Fullscreen');
                  player.requestFullscreen();
                } else {
                  console.log('SimpleVideoPlayer: Exiting Fullscreen');
                  player.exitFullscreen();
                }
              }
              break;
            case 'p':
            case 'P': // Picture-in-Picture with Ctrl + P (Cmd + P on Mac)
              if ((e.ctrlKey || e.metaKey) && player) {
                e.preventDefault();
                const videoEl = player.el().querySelector('video');
                if (videoEl && document.pictureInPictureEnabled) {
                  if (document.pictureInPictureElement) {
                    console.log('SimpleVideoPlayer: Exiting PiP');
                    document.exitPictureInPicture();
                  } else {
                    console.log('SimpleVideoPlayer: Requesting PiP');
                    videoEl.requestPictureInPicture();
                  }
                }
              }
              break;
            case 's':
            case 'S': // Screenshot with Ctrl + S
              if (e.ctrlKey && player) {
                e.preventDefault();
                console.log('SimpleVideoPlayer: Taking Screenshot (ctrl + S)');
                const videoEl = player.el().querySelector('video');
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
              break;
            case 'ArrowUp': // Volume up
              if (player) {
                e.preventDefault();
                const currentVolume = player.volume();
                const newVolume = Math.min(1, currentVolume + 0.1);
                player.volume(newVolume);
                console.log('SimpleVideoPlayer: Volume up:', newVolume);
              }
              break;
            case 'ArrowDown': // Volume down
              if (player) {
                e.preventDefault();
                const currentVolume = player.volume();
                const newVolume = Math.max(0, currentVolume - 0.1);
                player.volume(newVolume);
                console.log('SimpleVideoPlayer: Volume down:', newVolume);
              }
              break;
            case '0': // Seek to beginning
              if (player) {
                e.preventDefault();
                player.currentTime(0);
                console.log('SimpleVideoPlayer: Seeking to beginning');
              }
              break;
            case '1':
            case '2':
            case '3':
            case '4':
            case '5':
            case '6':
            case '7':
            case '8':
            case '9': // Seek to percentage (10% to 90%)
              if (player) {
                e.preventDefault();
                const percentage = parseInt(e.key) * 10;
                const seekTime = (player.duration() * percentage) / 100;
                player.currentTime(seekTime);
                console.log(`SimpleVideoPlayer: Seeking to ${percentage}%`);
              }
              break;
            case 'Home': // Seek to beginning
              if (player) {
                e.preventDefault();
                player.currentTime(0);
                console.log('SimpleVideoPlayer: Seeking to beginning (Home)');
              }
              break;
            case 'End': // Seek to end
              if (player) {
                e.preventDefault();
                player.currentTime(player.duration());
                console.log('SimpleVideoPlayer: Seeking to end (End)');
              }
              break;
            case 'PageUp': // Seek forward 10 seconds
              if (player) {
                e.preventDefault();
                player.currentTime(Math.min(player.duration(), player.currentTime() + 10));
                console.log('SimpleVideoPlayer: Seeking forward 10 seconds');
              }
              break;
            case 'PageDown': // Seek backward 10 seconds
              if (player) {
                e.preventDefault();
                player.currentTime(Math.max(0, player.currentTime() - 10));
                console.log('SimpleVideoPlayer: Seeking backward 10 seconds');
              }
              break;
            case 'F1': // Show keyboard shortcuts help
            case 'h':
            case 'H': // Show keyboard shortcuts help with Ctrl+H
              if (e.key === 'F1' || (e.ctrlKey && (e.key === 'h' || e.key === 'H'))) {
                e.preventDefault();
                showKeyboardShortcuts();
              }
              break;
            default:
              break;
          }
        };
        
        window.addEventListener('keydown', handleKeyDown);

        player.on("loadedmetadata", () => {
          console.log('SimpleVideoPlayer: Metadata loaded');
          setLoading(false);
        });

        player.on("canplay", () => {
          console.log('SimpleVideoPlayer: Video can play');
          setLoading(false);
        });

        player.on("error", () => {
          const error = player.error();
          console.error('SimpleVideoPlayer: Video error:', error);
          setLoading(false);
        });

        // Cleanup function
        return () => {
          if (rafId) {
            window.cancelAnimationFrame(rafId);
          }
          if (handleKeyDown) {
            window.removeEventListener('keydown', handleKeyDown);
          }
          try {
            if (playerRef.current) {
              playerRef.current.dispose();
              playerRef.current = null;
            }
          } catch (error) {
            console.warn("SimpleVideoPlayer: Error disposing video player:", error);
          }
          initializingRef.current = false;
        };
        });

      } catch (initializationError) {
        console.error("SimpleVideoPlayer: Error initializing Video.js player:", initializationError);
        setLoading(false);
      }
    }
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
          backgroundColor: '#000'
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

  // GA: page view for Request Feedback
  useEffect(() => {
    try {
      ReactGA.send({ hitType: 'pageview', page: location.pathname, title: 'Request Feedback' });
    } catch {}
  }, [location.pathname]);

  // Fetch video content and set loaded state (stream directly from URL)
  useEffect(() => {
    const url = localStorage.getItem("videoLinkInObjectStore");
    console.log('RequestFeedback: Using direct video URL:', url);

    dispatch(isStarted_GetFetchVideoContent());

    if (url) {
      // Stream directly via Video.js; avoid base64 conversion
      dispatch(success_GetFetchVideoContent(url));
      setVideoLoaded(true);
      try { ReactGA.event({ category: 'GamePost', action: 'video_loaded_request', label: 'url_present' }); } catch {}
    } else {
      console.error('RequestFeedback: No video URL found in localStorage');
      dispatch(error_GetFetchVideoContent('No video URL found'));
      try { ReactGA.event({ category: 'GamePost', action: 'video_loaded_request', label: 'url_missing' }); } catch {}
    }
  }, [reviewPostId, dispatch]);

  const changeVideoStatus = async () => {
    try { ReactGA.event({ category: 'GamePost', action: 'submit_video_click' }); } catch {}
    if (env === 'standalone') {
      const videoState = 'review_requested';
      dispatch(updateStandAloneVideoStatusFunction(videoState, reviewPostId));
      navigate('/game-posts/game-videos');
      try { ReactGA.event({ category: 'GamePost', action: 'submit_video_success', label: 'standalone' }); } catch {}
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
      try { ReactGA.event({ category: 'GamePost', action: 'submit_video_success', label: 'api' }); } catch {}
    } catch (error) {
      dispatch(setAlertMessage(error.message));
      dispatch(setAlertType('error'));
      try { ReactGA.event({ category: 'GamePost', action: 'submit_video_error' }); } catch {}
    }
  };

  const cancel = () => {
    navigate('/game-posts/game-videos');
    try { ReactGA.event({ category: 'GamePost', action: 'cancel_request_click' }); } catch {}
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
