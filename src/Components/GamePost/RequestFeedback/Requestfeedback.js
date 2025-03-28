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
  const [isMounted, setIsMounted] = useState(false);
  const reviewPostId = localStorage.getItem('reviewPostId');
  const reviewPost = JSON.parse(localStorage.getItem(`${reviewPostId}_reviewPost`));
  const state = reviewPost.state;
  const videoContent = useSelector((state) => state.video.videoContent);
  const navigate = useNavigate();
  const [data , setData] = useState(JSON.parse(localStorage.getItem(`${reviewPostId}_reviewPost`)));
  const [videoThumbnails, setVideoThumbnails] = useState({});
  const thumbnailUrl = videoThumbnails[reviewPostId] || "https://www.fisu.net/app/uploads/2023/09/badminton.jpg";
  const [userId, setUserId] = useState(localStorage.getItem("BQS__ID"));
  const [videoLoaded, setVideoLoaded] = useState(false); // Track if video is fully loaded
  const [videoKey, setVideoKey] = useState(Date.now()); // Force re-render video element
  const videoRef = useRef(null);
  const playerRef = useRef(null);
  const dispatch = useDispatch();
  const [loading, setLoading] = useState(true);
  const location = useLocation();
  const videoTagList = location.state?.videoTags || [];
  const videoUrl = localStorage.getItem("videoLinkInObjectStore");
  const updatedAt = reviewPost?.updatedAt; 
  const videoTitle = videoUrl ? videoUrl.split('/').pop() : "Unknown Title";
<<<<<<< HEAD
    const dataFormatter = (dateString) => {
=======
  
  
console.log("hello");

  const dataFormatter = (dateString) => {
>>>>>>> 2aa29d0 (ai feedback ;; bug fix)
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

  useEffect(() => {
    window.scrollTo(0, 0);
     //This will fetch video title and date
    console.log(reviewPost);
    console.log(formattedTitleDate);

    if (data !== null  && jwtToken && env !== "standalone") {
      console.log("################## loading 1");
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


useEffect(() => {

      console.log("video url - ", videoLoaded);


      if (videoRef.current && videoLoaded) {

        console.log("inside videoRef.current && videoLoaded");

        // Dispose of the previous instance if it exists
        if (playerRef.current) {
          playerRef.current.dispose();
          playerRef.current = null;
        }
  
        // Set video source URL based on the environment (standalone or other)
        const videoSourceUrl = env === 'standalone' ? '/video_js.mp4' : videoContent.videoContentUrl;
        
        // Initialize video player
        playerRef.current = videojs(videoRef.current, {
          controls: true,
          preload: 'auto',
          playbackRates: [0.5, 1, 1.5, 2],
          poster: thumbnailUrl,
          sources: [
            {
              src: videoSourceUrl, // Use the video source URL conditionally
              //src : 'https://s3.ap-south-1.amazonaws.com/visit.ai-stg/staging-beta-launch/67908d3c0b5d56a88f48f6a3/game-review/IMG_6451_backhand.mp4',
              type: 'video/mp4',
            },
          ],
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
          playsinline: true,
        });
  
        // Add event listeners
        playerRef.current.on('loadeddata', () => {
          setVideoLoaded(true);
        });
  
        // Clean up when the component is unmounted or dependencies change
        return () => {
          if (playerRef.current) {
            playerRef.current.dispose();
            playerRef.current = null;
          }
        };
      }
    }, [videoLoaded, videoContent.videoContentUrl]);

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

  useEffect(() => {
    const fetchData = async () => {
      try {
        // const url = `${GET_POST_CONTENT}?postId=${reviewPostId}&type=game`;
        const url = localStorage.getItem("videoLinkInObjectStore");
        dispatch(isStarted_GetFetchVideoContent());

        const response = await fetch(url, {
          method: 'GET'

        });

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
          dispatch(success_GetFetchVideoContent(res));
          setVideoLoaded(true);
          setVideoKey(Date.now()); // Update key to force re-render
        });

      
      } catch (error) {
        dispatch(error_GetFetchVideoContent(error.message || 'Error while fetching video'));
        console.error('Error fetching video:', error);
      }
    };
    fetchData();

      
    // try {
    //   const url = localStorage.getItem("videoLinkInObjectStore");

    //   dispatch(isStarted_GetFetchVideoContent());
    //   const response = await fetch(url);

    //   if (!response.ok) throw new Error('Failed to fetch video');
  
    //   // Directly get the Blob (avoiding unnecessary stream handling)
    //   const responseBlob = await response.blob();
  
    //   // Convert Blob to URL instead of Base64 (faster)
    //   const videoUrl = URL.createObjectURL(responseBlob);
     
    //   dispatch(success_GetFetchVideoContent(videoUrl));

    //   setVideoLoaded(true);
    //   setVideoKey("p");
    //   // Update key to force re-render
    //   //console.log("video url x - ", videoUrl, videoLoaded);
    // } 
      //   catch (error) {
      //     dispatch(error_GetFetchVideoContent(error.message || 'Error while fetching video'));
      //     console.error('Error fetching video:', error);

      //   }
      // };
    //fetchData();
  }, [reviewPostId, dispatch, jwtToken]);


  return (  
    <>
   
    <div className={styles.videoContainer} style={{ position: 'relative' }}>
      
      <h4>{formattedTitleDate} </h4>
      <span></span>
      
      <div className={styles.playerContainer}>
      
        {/* Show loader */}
        {/* {!videoLoaded && (
          <div className={styles.loader}>
            <div className={styles.spinner}></div>
          </div>
        )}

        <video
          key={videoKey}
          ref={videoRef}
          className="video-js"
          poster={thumbnailUrl}

        /> */}
       
        <VideoPlayer
          videoLoaded={true}
          videoContent={videoContent}
          setVideoLoaded={setVideoLoaded}
          setVideoKey={setVideoKey}
          thumbnailUrl={thumbnailUrl}
          playerRef={playerRef}
          videoRef={videoRef}
          setLoading={setLoading} 
          videoKey={videoKey}
        />
      </div>

      <div>



        { videoTagList.length > 0 && <GameVideoDetails videoTagList={videoTagList}/> }
        {/* <VideoTagsContainer videoTagList={videoTagList}/> */}

        {/* {videoTags.map((tagDetails, index) => 


                  (<VideoTag tagDetails={tagDetails} index={index}/>
                        // <span key={index} >
                        //     {tagDetails.tagName}&nbsp;&nbsp;&nbsp;&nbsp;
                        // </span>
                        //     ))
                  ))
        } */}
        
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
