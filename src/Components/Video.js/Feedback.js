import React, { useCallback, useEffect, useRef, useState } from "react";
import videojs from "video.js";
import "video.js/dist/video-js.css";
import "videojs-markers/dist/videojs.markers.css";
import "videojs-markers";
import { Stage, Layer, Rect } from "react-konva";
import { toast, ToastContainer } from "react-toastify";
import { useNavigate, useParams } from "react-router-dom";
import "react-toastify/dist/ReactToastify.css";
import { useDispatch, useSelector } from "react-redux";
import { changeVideoPostStatus, createUpdateFeedback, getCoachFeedback } from "../../redux/network/coachAPI";
import { addStandaloneFeedback } from "../../redux/reducers/standaloneSlice";
import { updateStandAloneVideoStatusFunction } from "../../redux/network/standAloneApi";
import styles from "./Feedback.module.scss"
import { GET_POST_CONTENT } from "../../config/endpoints";
import { error_GetFetchVideoContent, isStarted_GetFetchVideoContent, success_GetFetchVideoContent } from "../../redux/reducers/videoSlice";
import { getFetchGamePostFileThumbnail } from "../../redux/network/videoApi";
const Feedback = () => {
  const { postId: videoId } = useParams()
  const env = process.env.REACT_APP_ENV;
  const videoRef = useRef(null);
  const playerRef = useRef(null);
  const [isPaused, setIsPaused] = useState(false);
  const [comment, setComment] = useState("");
  const [newAnnotation, setNewAnnotation] = useState(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [drawing, setDrawing] = useState(false);
  const navigate = useNavigate();
  const videoContent = useSelector(state => state.video.videoContent);
  const dispatch = useDispatch();
  const [videoDimensions, setVideoDimensions] = useState({});
  const standAloneFeedbacks = useSelector(state => state.standAlone.feedbacks.feedbackData);
  const [annotations, setAnnotations] = useState([]);
  const [annotations1, setAnnotations1] = useState([]);

  // console.log("annotations==========", annotations);
  const [expandedCommentId, setExpandedCommentId] = useState(null); // Track the expanded comment ID
  const controlBarHeight = 25
  const userId = localStorage.getItem("BQS__ID");
  const jwtToken = localStorage.getItem("BQS_TOKEN");
  const firstname = localStorage.getItem('firstname');
  const lastname = localStorage.getItem('lastname');
  const reviewPost = JSON.parse(localStorage.getItem("reviewPost"))
  const [videoLoaded, setVideoLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const { isStarted, isError, error, data } = useSelector(state => state.video.video);
  const [frameRate, setFrameRate] = useState(30);
  const [videoThumbnails, setVideoThumbnails] = useState({});
  const thumbnailUrl = videoThumbnails[videoId] || "https://www.fisu.net/app/uploads/2023/09/badminton.jpg";
  const [videoKey, setVideoKey] = useState(Date.now()); // Force re-render video element
  const [isLoading, setIsLoading] = useState(false); // State for the loader

  // console.log("frameRate===", frameRate);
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
  }
  const [isSmallScreen, setIsSmallScreen] = useState(false);


  useEffect(() => {
    if (data?.length > 0 && jwtToken && env !== "standalone") {

      const fetchThumbnail = async (reviewPostId, tnPath) => {
        try {
          const thumbnailUrl = await getFetchGamePostFileThumbnail(jwtToken, reviewPostId, tnPath);
          setVideoThumbnails(prev => ({ ...prev, [reviewPostId]: thumbnailUrl }));
        } catch (error) {
          console.error('Error fetching thumbnail:', error);
        }
      };
      data?.forEach((item) => {
        fetchThumbnail(item._id, item.game[0]?.tnPath);
      });
    }
  }, [data, jwtToken, userId, env]);

  useEffect(() => {
    const fetchData = async () => {
      try {
        //const url = `${GET_POST_CONTENT}?postId=${videoId}&type=game`;
        const url = localStorage.getItem("videoLinkInObjectStore");
        
        dispatch(isStarted_GetFetchVideoContent());

        const response = await fetch(url, {
          method: "GET"
          // ,
          // headers: {
          //   'Authorization': `Bearer ${jwtToken}`,
          // },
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
          }
        });

        const responseBlob = await new Response(stream).blob();
        const file = new File([responseBlob], 'video.mp4', { type: 'video/mp4' });
        const fr = new FileReader();
        fr.readAsDataURL(file);
        fr.addEventListener("load", () => {
          const res = fr.result;
          dispatch(success_GetFetchVideoContent(res));
          setVideoLoaded(true);
          setVideoKey(Date.now()); // Mark the video as loaded
          // Play the video only when the data is loaded
        });
      } catch (error) {
        dispatch(error_GetFetchVideoContent(error.message || "Error while fetching video"));
        console.error('Error fetching video:', error);
      }
    };
    fetchData();
  }, [videoId, dispatch, jwtToken]);

  const playerMarkers = (annotations1) => {
    console.log("playerMakers-----------------", annotations1)
    if (!playerRef.current) {
      console.error("Player instance is not available.");
      return;
    }

    const markersToAdd = annotations1.map((annotation) => {
      return {
        time: annotation.timeRange.startTime, // Directly use start time from annotation
        text: annotation?.comments?.[0]?.body || "Annotation", // Default text if no comment exists
      };
    });
    playerRef.current.markers({
      markers: markersToAdd,
      markerTip: {
        display: true,
        text: (marker) => marker.text, // Show annotation text on hover
      },
      markerStyle: {
        width: "10px",
        height: "20px",
        backgroundColor: "red",
        cursor: "pointer",
        borderRadius: "1px",
        bottom: "-8px",
      },
      onMarkerClick: (marker) => {
        // Seek to the marker's time when clicked
        console.log("Marker clicked at time:", marker.time, currentTime);
      },
      onMarkerReached: (marker) => {
        const time = playerRef.current.currentTime();
        console.log(`Reached marker at time: ${marker.time} with text: ${time}`);
      },
    });
  };

  useEffect(() => {
    try {
      if (playerRef.current) {

        if (annotations1.length > 0) {
          console.log("Initializing markers with annotations:", annotations1);
          playerMarkers(annotations1); 
        } else {
          // playerMarkers(annotations);
          console.warn("anotations--------play", annotations);

          playerMarkers([]);
        }
      } else {
        console.warn("Player instance is not available.");
      }
    } catch (error) {
      console.error("Error while initializing markers:", error.message);
    }
  }, [annotations1]);

  const loadVideo = useCallback(() => {
    const updateDimensions = () => {
      if (videoRef.current) {
        setVideoDimensions({
          width: videoRef.current.clientWidth,
          height: videoRef.current.clientHeight,
        });
        setIsSmallScreen(window.innerWidth <= 768);
      }
    };
  
    const handleTimeout = () => {
      toast.error("Video loading timed out. Please try again.");
      window.location.reload(); // Reload the browser to reset video loading
    };
  
    let timeoutId;
  
    if (videoRef.current && !playerRef.current && videoLoaded) {
      try {
        const videoUrl =
          env === "standalone" ? "/video_js.mp4" : videoContent?.videoContentUrl;
  
        // Determine MIME type based on file extension
        const fileType = videoUrl.split(".").pop().toLowerCase(); // Extract file extension
        let mimeType = "video/mp4"; // Default MIME type
  
        if (fileType === "mov") {
          mimeType = "video/quicktime"; // MIME type for .mov files
        }
  
        const player = videojs(videoRef.current, {
          controls: true,
          preload: "auto",
          playbackRates: [0.5, 1, 1.5, 2],
          poster: thumbnailUrl,
          sources: [
            {
              src: videoUrl,
              type: mimeType,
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
  
        playerRef.current = player;
  
        // Set a timeout for loading
        timeoutId = setTimeout(handleTimeout, 15000); // 15 seconds timeout
  
        player.on("loadeddata", () => {
          clearTimeout(timeoutId); // Clear timeout once video is loaded
          let detectedFps = 30; // Default FPS
          try {
            const videoTrack = player?.tech_?.el()?.videoTracks?.[0];
            if (videoTrack && videoTrack.frameRate) {
              detectedFps = videoTrack.frameRate;
            }
          } catch {
            console.warn("Failed to detect frame rate. Defaulting to 30 FPS.");
          }
          setFrameRate(detectedFps);
        });
  
        player.on("timeupdate", () => {
          if (playerRef.current) {
            const rawCurrentTime = playerRef.current.currentTime();
            const formattedTime = parseFloat(rawCurrentTime.toFixed(6)); // Ensure 6-digit precision
            setCurrentTime(formattedTime);
          }
        });
        
        player.on("pause", () => {
          const rawCurrentTime = playerRef.current?.currentTime();
          const formattedTime = rawCurrentTime ? parseFloat(rawCurrentTime.toFixed(6)) : null;
          console.log("Video is paused");
          console.log("Current time at pause:", formattedTime);
        });
  
        player.on("play", () => {
          console.log("Video is playing");
        });

        player.on("canplay", () => {
          setLoading(false);
          clearTimeout(timeoutId); // Clear timeout once video is ready to play
        });
  
        player.on("error", () => {
          clearTimeout(timeoutId); // Clear timeout if an error occurs
          const error = player.error();
          let errorMessage = "An unknown error occurred.";
          switch (error.code) {
            case 2: // MEDIA_ERR_NETWORK
              errorMessage = "Network error: Unable to load the video.";
              break;
            case 4: // MEDIA_ERR_SRC_NOT_SUPPORTED
              errorMessage =
                fileType === "mov"
                  ? "Unsupported format: .mov files may not be supported in this browser."
                  : "Unsupported format: The video type is not compatible.";
              break;
            default:
              errorMessage = "An error occurred while playing the video.";
          }
          console.error(errorMessage);
          toast.error(errorMessage);
        });
  
        window.addEventListener("resize", updateDimensions);
        updateDimensions();
      } catch (error) {
        console.error("Error initializing Video.js player:", error);
        toast.error(
          "Failed to initialize the video player. Please contact support."
        );
      }
    } else {
      console.warn(
        "Video reference is not available or player already initialized. Skipping player initialization."
      );
    }
  
    return () => {
      if (playerRef.current) {
        playerRef.current.dispose();
        playerRef.current = null;
      }
      window.removeEventListener("resize", updateDimensions); // Clean up dimensions listener
      clearTimeout(timeoutId); // Clear timeout if component unmounts
    };
  }, [videoLoaded, videoContent?.videoContentUrl, env, thumbnailUrl]);
  
  useEffect(() => {
    if (playerRef.current) {
      const player = playerRef.current;
      const checkInterval = 5; // Check every 5 milliseconds
      let intervalId;
  
      const stopAtAnnotation = () => {
        const currentTime = player?.currentTime(); // Current video time in seconds
        const frameRates = frameRate || 30; // Default frame rate is 30 FPS
        const frameDuration = 1 / frameRates; // Time duration of one frame
        const tolerance = frameDuration / 2; // Half-frame tolerance for precision
  
        // Reset annotations if video is rewound
        annotations.forEach((annotation) => {
          if (annotation.processed && currentTime < annotation.timeRange.startTime) {
            annotation.processed = false;
          }
        });
  
        // Find annotation matching the current time with a tight tolerance
        const matchingAnnotation = annotations.find(
          (annotation) =>
            annotation?.timeRange?.startTime &&
            !annotation.processed &&
            Math.abs(annotation.timeRange.startTime - currentTime) <= tolerance
        );
  
        if (matchingAnnotation) {
          player.pause(); // Pause the video
          matchingAnnotation.processed = true; // Mark annotation as processed
  
          // Ensure the player seeks to the annotation start time for precision
          if (currentTime !== matchingAnnotation.timeRange.startTime) {
            player.currentTime(matchingAnnotation.timeRange.startTime);
          }
  
          console.log(
            `Paused accurately at annotation startTime: ${matchingAnnotation.timeRange.startTime}, currentTime: ${player.currentTime()}`
          );
        }
      };
  
      // Set interval only when the video is playing
      if (!isPaused) {
        intervalId = setInterval(stopAtAnnotation, checkInterval);
      }
  
      // Cleanup interval when video is paused, stopped, or component unmounts
      return () => {
        if (intervalId) clearInterval(intervalId);
      };
    }
  }, [annotations, frameRate, isPaused]);
  
  useEffect(() => {
    const fetchAnnotations = async () => {
      setLoading(true); // Start loading
      try {
        if (!jwtToken || !videoId) {
          throw new Error("Missing required parameters for fetching annotations.");
        }
        const response = await getCoachFeedback(jwtToken, videoId);
        const data = response.data;

        if (!Array.isArray(data)) {
          throw new Error("Invalid data format received from the server.");
        }

        console.log("Fetched annotation data:", data);
        setAnnotations(data);
        setAnnotations1(data);

        loadVideo();
      } catch (error) {
        console.error("Error fetching annotations:", error.message);
        toast.error(error.message || "An unexpected error occurred while fetching annotations.");
      } finally {
        setLoading(false); // End loading
      }
    };

    if (env !== "standalone") {
      fetchAnnotations();
    } else {
      const standaloneVideoFeedback = standAloneFeedbacks.find(
        (feedback) => feedback._id === videoId
      );
      const feedbackData = standaloneVideoFeedback ? [...standaloneVideoFeedback.feedback] : [];
      setAnnotations(feedbackData);
      loadVideo();
      setLoading(false); // Ensure loading state is false in standalone mode
    }

    return () => {
      if (playerRef.current) {
        playerRef.current.dispose();
        playerRef.current = null;
      }
    };
  }, [env, jwtToken, videoId, standAloneFeedbacks, loadVideo]);

  useEffect(() => {
    const updateDimensions = () => {
      if (videoRef.current) {
        setVideoDimensions({
          width: videoRef.current.clientWidth,
          height: videoRef.current.clientHeight,
        });
      }
    };

    const resizeObserver = new ResizeObserver(() => {
      updateDimensions();
    });

    const currentVideoRef = videoRef.current; // Store current videoRef in a local variable

    if (currentVideoRef) {
      resizeObserver.observe(currentVideoRef);
    }

    return () => {
      if (currentVideoRef) {
        resizeObserver.unobserve(currentVideoRef);
      }
    };
  }, [])

  const handleStartDrawing = (e) => {
    if (isSmallScreen) {
      document.body.style.overflow = "hidden";  // Disable scrolling
    }
    const { x, y } = e.target.getStage().getPointerPosition();
    setNewAnnotation({
      x,
      y,
      width: 0,
      height: 0,
    });
    setDrawing(true);

  };

  const handleDrawing = async (e) => {
    if (!drawing) return;

    const { x, y } = e.target.getStage().getPointerPosition();

    // Ensure bounding box dimensions are updated based on mouse position
    setNewAnnotation((prev) => ({
      ...prev,
      width: x - prev.x,
      height: y - prev.y,
    }));

    // Optionally log the current frame while drawing (this will change dynamically)
    // const videoElement = playerRef.current.currentTime();
    // if (videoElement) {
    //   const currentTime = videoElement; // Get the latest current time
    //   const fps = frameRate || 30;
    //   const frameDuration = 1 / fps;
    //   const frameNumber = Math.round(currentTime / frameDuration); // Calculate the current frame number

    //   console.log("Current frame during drawing:", frameNumber);
    // }
  };

  const handleSaveAnnotation = async () => {

    if (!newAnnotation || !comment.trim()) {
      toast.error("Please provide a comment and select an area for annotation.");
      return;
    }

    setIsLoading(true); // Start loader

    try {// Calculate the frame number
      if (
        !newAnnotation ||
        !videoDimensions ||
        !videoDimensions.width ||
        !videoDimensions.height
      ) {
        toast.error("Annotation area or video dimensions are invalid.");
        setIsLoading(false);
        return;
      }

      const relativeCoordinates = {
        x1: newAnnotation.x / videoDimensions.width,
        y1: newAnnotation.y / videoDimensions.height,
        x2: newAnnotation.width / videoDimensions.width,
        y2: newAnnotation.height / videoDimensions.height,
      };

      const currentTimes =playerRef.current.currentTime();
      const annotationData = {
        id: annotations.length + 1,
        timeRange: { startTime: currentTimes, endTime: currentTimes },
        markerDetails: { coordinates: relativeCoordinates },
        comments: [
          {
            body: comment.trim(),
            metaData: { dateTime: new Date().toISOString(), userId, userName: "coach16" },
          },
        ],
      };

      const updatedAnnotations = [...annotations, annotationData];
      setAnnotations(updatedAnnotations);
      // setAnnotations1(updatedAnnotations);

      await saveFeedback(updatedAnnotations); // Save to server
      // Add markers to the player
      if (playerRef.current && playerRef.current.markers) {
        const markers = updatedAnnotations.map((annotation) => ({
          time: annotation.timeRange.startTime,
          text: annotation.comments[0]?.body || "Annotation",
        }));
        // playerRef.current.markers.destroy(); // Remove all markers if no annotations
        playerRef.current.markers.add(markers); // Add updated markers
      }
    } catch (error) {
      console.error("Error saving annotation:", error);
      toast.error("Failed to save annotation. Please try again.");
    } finally {
      setComment("");
      setNewAnnotation(null);
      setIsLoading(false); // Stop loader
    }
  };

  const handleEndDrawing = async (e) => {
    if (isSmallScreen) {
      document.body.style.overflow = "auto";  // Disable scrolling
    }
    setDrawing(false);
  };

  const saveFeedback = async (updatedAnnotations) => {
    if (!updatedAnnotations) {
      toast.error("Please add Makers and commnets");
      return;
    }

    const feedbackData = updatedAnnotations.map((annotation) => ({
      timeRange: annotation.timeRange,
      markerDetails: {
        coordinates: {
          x1: annotation.markerDetails.coordinates.x1,
          y1: annotation.markerDetails.coordinates.y1,
          x2: annotation.markerDetails.coordinates.x2,
          y2: annotation.markerDetails.coordinates.y2,
        },
      },
      comments: annotation.comments.map((comment) => ({
        metaData: comment.metaData,
        body: comment.body,
      })),
    }));

    if (env === "standalone") {
      const standAloneFeedback = {
        "_id": videoId,
        feedback: feedbackData
      }
      console.log("feedbackData===", standAloneFeedback)
      dispatch(addStandaloneFeedback(standAloneFeedback))
      dispatch(updateStandAloneVideoStatusFunction(videoId))
      return null
    }

    try {
      await createUpdateFeedback(jwtToken, feedbackData, videoId);
      toast.success("Feedback submitted successfully!");
    } catch (error) {
      console.error("Error while submitting feedback:", error);
      toast.error(error.message || "Error while submitting feedback");
    }
  };

  const isActive = (annotation) => {
    return (
      currentTime >= annotation.timeRange.startTime &&
      currentTime <= annotation.timeRange.startTime + 0.3
    );
  };

  const cancel = () => {
    navigate("/coach_flow/pending-video");

  }

  const submitData = async () => {
    if (!annotations) {
      toast.error("Please add Makers and commnets");
      return;
    }

    if (env === "standalone") {
      dispatch(updateStandAloneVideoStatusFunction("reviewed", videoId))
      navigate("/coach_flow/reviewd-video");

      return null
    }
    try {
      await changeVideoStatus();
      toast.success("Feedback submitted successfully!");
      navigate("/coach_flow/reviewd-video");
    } catch (error) {
      console.error("Error while submitting feedback:", error);
      toast.error(error.message || "Error while submitting feedback");
    }
  };

  const changeVideoStatus = async () => {
    const formData = { state: "REVIEWED" };
    try {
      await changeVideoPostStatus(jwtToken, formData, videoId);
    } catch (error) {
      toast.error(error.message || "An error occurred while updating the video status. Please try again.");
    }
  };

  const handlePauseVideo = () => {
    if (videoRef.current) {
      videoRef.current.pause();
      // TODO:check this line where is used 
      setIsPaused(true);
    }
  };

  const handlePlayVideo = () => {
    if (playerRef.current) {
      playerRef.current.play().catch((error) => {
        console.error("Error playing video:", error);
      });
      setIsPaused(false);
    } else {
      console.error("Video reference is not yet ready.");
    }
  };

  const handleVideoEnd = () => {
    setIsPaused(false); // Set paused to false when the video ends
  };

  const filteredAnnotations = annotations.filter((annotation) => {
    const currentTime = playerRef.current?.currentTime(); // Get the current time of the video
    const { startTime, endTime } = annotation.timeRange; // Extract start and end times of the annotation
    return currentTime >= startTime && currentTime <= endTime;
  });

  const toggleComment = (id) => {
    console.log("Id here", id);
    setExpandedCommentId((prev) => (prev === id ? null : id)); // Toggle between the clicked ID and null
  };

  return (
    <>
      <section className={styles.feedback_video}>
        <h1>{firstname || ""} {lastname || ""}<span> @{dataFormatter(reviewPost?.updatedAt)}</span></h1>
        <div className={styles.video_section}>
          <div className={styles.video_container}>

            {!videoLoaded && (
              <div className={styles.loader}>
                <div className={styles.spinner}></div>
              </div>
            )}
            <div className={styles.video_controls}>
              <video
                key={videoKey}
                ref={videoRef}
                onPause={handlePauseVideo}
                onPlay={handlePlayVideo}
                onEnded={handleVideoEnd}
                className="video-js"
                style={{ objectFit: "fill" }}
                poster={thumbnailUrl} // Placeholder thumbnail
              />

            </div>

            <Stage
              width={videoDimensions.width}
              height={videoDimensions.height - controlBarHeight}
              className={styles.konva_stage}
              onMouseDown={handleStartDrawing}
              onMouseMove={handleDrawing}
              onMouseUp={handleEndDrawing}
              onTouchStart={handleStartDrawing}
              onTouchMove={handleDrawing}
              onTouchEnd={handleEndDrawing}
              style={{ pointerEvents: isPaused ? "auto" : "none", cursor: drawing ? 'crosshair' : 'default', touchAction: 'none', }}
            >
              <Layer>
                {/* Render filtered annotations */}
                {filteredAnnotations.map((annotation, index) => {
                  const x = annotation?.markerDetails?.coordinates?.x1 * videoDimensions.width;
                  const y = annotation?.markerDetails?.coordinates?.y1 * videoDimensions.height;
                  const width = annotation?.markerDetails?.coordinates?.x2 * videoDimensions.width;
                  const height = annotation?.markerDetails?.coordinates?.y2 * videoDimensions.height;

                  return (
                    <Rect
                      key={index}
                      x={x}
                      y={y}
                      width={width}
                      height={height}
                      fill="rgba(255, 255, 0, 0)"
                      stroke="yellow"
                    />
                  );
                })}

                {/* New annotation (if exists) */}
                {newAnnotation && (
                  <Rect
                    x={newAnnotation.x}
                    y={newAnnotation.y}
                    width={newAnnotation.width}
                    height={newAnnotation.height}
                    fill="rgba(255, 0, 0, 0.04)"
                    stroke="yellow"
                  />
                )}
              </Layer>
            </Stage>
          </div>

          <div className={styles.sidebar}>
            <h4>Add Feedback</h4>
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Feedback"
            />
            <button
              className={styles.save_button}
              onClick={() => handleSaveAnnotation()}
              disabled={!comment.trim()} // Disable when loading or no comment
            >
              {isLoading ? (
                "loading..."
              ) : (
                "Save Feedback"
              )}
            </button>


            <div className={styles.annotations_list}>
              <h4>Feedback List</h4>
              {loading ? ( // Show loader when data is loading
                <div className={styles.loader}>Loading...</div>
              ) : annotations.length === 0 ? (
                // Show "Data Not Found" message when annotations array is empty
                <div className={styles.no_data}>
                  <p>Feedback not found</p>
                </div>
              ) : (
                annotations
                  .sort((a, b) => {
                    const aActive = isActive(a);
                    const bActive = isActive(b);

                    if (aActive && !bActive) return -1;
                    if (!aActive && bActive) return 1;
                    return 0;
                  })
                  .map((annotation) => {
                    const truncatedComment = annotation.comments[0].body.slice(0, 50);
                    const isExpanded = expandedCommentId === annotation._id; // Check if this comment is expanded

                    return (
                      <div
                        key={annotation.id}
                        className={styles.annotation_item}
                      >
                        <div
                          className={styles.annotation_header}
                          style={{
                            backgroundColor: isActive(annotation) ? 'yellow' : '#fff',
                            border: isActive(annotation) ? '2px solid green' : '1px solid gray',
                          }}
                        >
                          <div className={styles.name}>
                            <p
                              className={styles.time_range}
                              style={{ color: isActive(annotation) ? 'green' : 'gray' }}
                            >
                              {annotation.timeRange.startTime.toFixed(2)}s
                            </p>
                            <p>
                              {isExpanded
                                ? annotation.comments[0].body // Show full comment
                                : `${truncatedComment}`} {/* Show truncated comment */}
                            </p>
                            {annotation.comments[0].body.length > 50 && (
                              <button
                                onClick={() => toggleComment(annotation._id)} // Toggle only this comment
                                className={styles.seeMoreButton}
                              >
                                {isExpanded ? 'See Less' : 'See More'}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
              )}
            </div>




          </div>
        </div>

        <div className={styles.actions}>
          <button className={styles.cancel} onClick={cancel}>
            Cancel
          </button>
          <button disabled={annotations.length === 0 || videoContent.isStartedvideoContent}
            className={styles.submit} onClick={submitData}>
            Publish Report
          </button>
        </div>
      </section>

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
    </>

  );
};

export default Feedback;

