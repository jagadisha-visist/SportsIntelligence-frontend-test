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
import { use } from "react";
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
  console.log("annotations==========", annotations);
  const [skipMarkers, setSkipMarkers] = useState(false);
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

  console.log("frameRate===", frameRate);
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

  const currentTimeRef = useRef(0); // Store currentTime in a ref

  // Update currentTime on 'timeupdate'
  useEffect(() => {
    const player = playerRef.current;
    if (player) {
      player.on("timeupdate", () => {
        currentTimeRef.current = player.currentTime();
      });
    }
  }, []);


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
  }, [data, jwtToken, userId]);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const url = `${GET_POST_CONTENT}?postId=${videoId}&type=game`;
        dispatch(isStarted_GetFetchVideoContent());

        const response = await fetch(url, {
          method: "GET",
          headers: {
            'Authorization': `Bearer ${jwtToken}`,
          },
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

  useEffect(() => {
    try {
      if (playerRef.current) {

        if (annotations.length > 0) {
          console.log("Initializing markers with annotations:", annotations);
          playerMarkers(annotations); // Initialize markers with annotations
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
  }, [annotations]);

  const loadVideo = useCallback(() => {
    // Dispose of the existing player if it exists
    if (playerRef?.current) {
      playerRef.current.dispose();
      playerRef.current = null;
    }

    const updateDimensions = () => {
      if (videoRef.current) {
        setVideoDimensions({
          width: videoRef.current.clientWidth,
          height: videoRef.current.clientHeight,
        });
      }
    };

    // Check if the video reference and `videoLoaded` are ready
    if (videoRef.current && !playerRef.current && videoLoaded) {
      try {
        const videoUrl =
          env === "standalone" ? "/video_js.mp4" : videoContent?.videoContentUrl;

        // Initialize Video.js player
        const player = videojs(videoRef.current, {
          controls: true,
          preload: "auto",
          playbackRates: [0.5, 1, 1.5, 2],
          poster: thumbnailUrl,
          sources: [
            {
              src: videoUrl,
              type: "video/mp4",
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

        // Show loading spinner during buffering
        player.on("waiting", () => setLoading(true));

        // Hide loading spinner when video is ready to play
        player.on("loadeddata", () => {
          setLoading(false);

          // Dynamically calculate frame rate based on video metadata
          const track = player.tech().el().querySelector("video");
          const fps =
            track?.getVideoPlaybackQuality?.()?.totalVideoFrames /
            track?.currentTime || 30; // Default to 30 FPS if unavailable
          setFrameRate(Math.round(fps)); // Ensure `setFrameRate` is defined
        });

        player.on("canplay", () => {
          setLoading(false);
          // Track current playback time only when the player is ready
          player.on("timeupdate", () => {
            if (playerRef.current) { // Ensure player is initialized
              const currentTime = playerRef.current.currentTime();
              setCurrentTime(currentTime);
            }
          });
        });

        // Update video dimensions dynamically
        window.addEventListener("resize", updateDimensions);
        updateDimensions();

        // Handle video errors gracefully
        player.on("error", () => {
          const error = player.error();
          if (error) {
            let errorMessage = "An unknown error occurred.";
            switch (error.code) {
              case 2: // MEDIA_ERR_NETWORK
                errorMessage = "Network error: The video could not be loaded.";
                break;
              case 4: // MEDIA_ERR_SRC_NOT_SUPPORTED
                errorMessage = "Media not supported: The video format is not compatible.";
                break;
            }
            console.error(errorMessage);
            toast.error(errorMessage);
          }
        });

      } catch (initializationError) {
        console.error("Error initializing Video.js player:", initializationError);
        toast.error(
          "Failed to initialize the video player. Please contact support."
        );
      }
    } else {
      console.warn("Video reference is not available. Skipping player initialization.");
    }

    return () => {
      // Cleanup on component unmount or re-initialization
      if (playerRef.current) {
        playerRef.current.dispose();
        playerRef.current = null;
      }
      window.removeEventListener("resize", updateDimensions); // Clean up dimensions listener
    };
  }, [videoLoaded, videoContent?.videoContentUrl, env]);

  useEffect(() => {
    if (playerRef.current) {
      const player = playerRef?.current;

      const stopAtAnnotation = () => {
        // Check if the player is fully loaded and initialized
        if (player) {
          const currentTime = playerRef?.current?.currentTime();
          const frameRates = frameRate || 30; // Default to 30 FPS if frame rate is unavailable
          const frameDuration = 1 / frameRates; // Time per frame

          // Reset processed annotations if video is rewound
          annotations.forEach((annotation) => {
            if (annotation.processed && currentTime < annotation.timeRange.startTime) {
              annotation.processed = false;
            }
          });

          // Find the next annotation to process
          const matchingAnnotation = annotations.find(
            (annotation) =>
              annotation?.timeRange?.startTime &&
              !annotation.processed &&
              Math.abs(annotation.timeRange.startTime - currentTime) < frameDuration
          );

          if (matchingAnnotation) {
            player.pause(); // Stop the video
            player.currentTime(matchingAnnotation.timeRange.startTime);
            matchingAnnotation.processed = true; // Mark as processed
            console.log(
              `Paused accurately at annotation startTime: ${matchingAnnotation.timeRange.startTime}`
            );
          }
        }
      };

      // Use requestAnimationFrame for smooth updates
      const animationLoop = () => {
        stopAtAnnotation();
        requestAnimationFrame(animationLoop);
      };

      // Start the animation loop
      const animationId = requestAnimationFrame(animationLoop);

      // Cleanup on component unmount or dependency change
      return () => {
        cancelAnimationFrame(animationId);
      };
    }
  }, [annotations]); // Ensure annotations are part of the dependency list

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

    if (videoRef.current) {
      resizeObserver.observe(videoRef.current);
    }
    return () => {
      if (videoRef.current) {
        resizeObserver.unobserve(videoRef.current);
      }
    };
  }, [videoRef.current?.clientWidth, videoRef.current?.clientHeight]);

  const playerMarkers = (annotations) => {
    if (!playerRef.current) {
      console.error("Player instance is not available.");
      return;
    }

    const fps = frameRate || 30; // Get actual FPS of the video player
    const videoElement = videoRef.current;

    if (!videoElement) {
      console.error("Video reference is not available.");
      return;
    }

    const markersToAdd = annotations.map((annotation) => {
      // Calculate the frame number and ensure it's in sync with the video time
      const frame = Math.round(annotation.timeRange.startTime * fps);

      return {
        time: annotation.timeRange.startTime,
        frame: frame,
        text: annotation?.comments?.[0]?.body || "Annotation",
        processed: false,
      };
    });

    // Adding markers to the player instance
    playerRef.current.markers({
      markers: markersToAdd,
      markerStyle: {
        width: "10px",
        height: "20px",
        backgroundColor: "red",
        cursor: "pointer",
        borderRadius: "1px",
        bottom: "-8px",
      },
      markerTip: {
        display: true,
        text: (marker) => marker.text || "Marker", // Default text for markers
      },
    });
  };

  const handleStartDrawing = (e) => {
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

    // Ensure bounding box dimensions are calculated based on frame time
    setNewAnnotation((prev) => ({
      ...prev,
      width: x - prev.x,
      height: y - prev.y,
    }));

    const fps = frameRate || 30;
    const videoElement = videoRef.current;

    if (videoElement) {
      const currentTime = currentTimeRef.current; // Get the current time from the ref
      const frameDuration = 1 / fps;
      const frameNumber = Math.round(currentTime / frameDuration); // Sync frame with time

      console.log("Frame number during drawing: ", frameNumber);
    }
  };

  const handleEndDrawing = async () => {
    setDrawing(false);
  };

  const handleSaveAnnotation = async () => {
    if (!newAnnotation || !comment.trim()) {
      toast.error("Please provide a comment and select an area for annotation.");
      return;
    }

    const fps = frameRate || 30; // Default frame rate
    const videoElement = videoRef.current;

    if (!videoElement) {
      toast.error("Video reference is not available.");
      return;
    }

    // Calculate frame duration (time per frame)
    const frameDuration = 1 / fps; // Time per frame in seconds

    // Get the accurate current time from the video using requestAnimationFrame
    const currentTime = await new Promise((resolve) => {
      // Capture the current time more accurately with requestAnimationFrame
      videoElement.currentTime = videoElement.currentTime;
      requestAnimationFrame(() => resolve(videoElement.currentTime));
    });

    if (!currentTime) {
      toast.error("Failed to retrieve current time. Please try again.");
      return;
    }

    // Calculate the frame number based on the current time
    const frameNumber = Math.round(currentTime / frameDuration);

    console.log("Frame number for annotation: ", frameNumber);

    // Calculate coordinates as percentages relative to the video dimensions
    const relativeCoordinates = {
      x1: newAnnotation.x / videoDimensions.width,
      y1: newAnnotation.y / videoDimensions.height,
      x2: newAnnotation.width / videoDimensions.width,
      y2: newAnnotation.height / videoDimensions.height,
    };

    const annotationData = {
      id: annotations.length + 1,
      timeRange: { startTime: currentTime, endTime: currentTime },
      frameNumber: frameNumber, // Store the accurate frame number
      markerDetails: {
        coordinates: relativeCoordinates, // Store as percentages
      },
      comments: [
        {
          body: comment.trim(),
          metaData: { dateTime: new Date().toISOString(), userId, userName: "coach16" },
        },
      ],
    };

    // Update annotations and clear the state
    const updatedAnnotations = [...annotations, annotationData];
    setAnnotations(updatedAnnotations);
    saveFeedback(updatedAnnotations);
    setComment("");

    // Add markers based on the updated annotation
    if (playerRef.current && playerRef.current.markers) {
      playerRef.current.markers.add(
        updatedAnnotations.map((annotation) => ({
          time: annotation.timeRange.startTime,
          frame: annotation.frameNumber, // Use the frame number
          text: annotation.comments[0]?.body || "Annotation",
          markerStyle: { backgroundColor: "red" },
        }))
      );
    }
    setNewAnnotation(null);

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

  // const handleStartDrawing = (e) => {
  //   const { x, y } = e.target.getStage().getPointerPosition();
  //   setNewAnnotation({
  //     x,
  //     y,
  //     width: 0,
  //     height: 0,
  //   });
  //   setDrawing(true);
  // };

  // const handleDrawing = (e) => {
  //   if (!drawing) return;

  //   const { x, y } = e.target.getStage().getPointerPosition();
  //   setNewAnnotation((prev) => ({
  //     ...prev,
  //     width: x - prev.x,
  //     height: y - prev.y,
  //   }));
  // };

  // const handleEndDrawing = () => {
  //   setDrawing(false);
  // };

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
    if (videoRef.current) {
      videoRef.current.play().catch((error) => {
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

  const filteredAnnotations = [...annotations].filter((annotation) => {
    const currentTime = playerRef.current?.currentTime();
    const fps = frameRate || 30; // Default to 30 FPS if not provided

    if (!currentTime || !annotation?.timeRange?.startTime) {
      return false; // Skip annotations without valid time or player state
    }

    const frameDuration = 1 / fps; // Time duration for each frame
    const startTime = annotation.timeRange.startTime;

    // Check if the current time is within the annotation's frame
    const isVisible = currentTime >= startTime && currentTime < startTime + frameDuration;

    return isVisible; // Only return annotations visible in the current frame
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


            <Stage
              width={videoDimensions.width}
              height={videoDimensions.height - controlBarHeight}
              className={styles.konva_stage}
              onMouseDown={handleStartDrawing}
              onMouseMove={handleDrawing}
              onMouseUp={handleEndDrawing}
              style={{ pointerEvents: isPaused ? "auto" : "none", cursor: drawing ? 'crosshair' : 'default' }}
            >
              <Layer>
                {/* Render filtered annotations */}
                {filteredAnnotations.map((annotation, index) => {
                  const isSingleFrame = annotation?.timeRange?.startTime;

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
                      fill={isSingleFrame ? "rgba(255, 255, 0, 0.01)" : "rgba(255, 255, 0, 0)"}
                      stroke={isSingleFrame ? "yellow" : "yellow"}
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
            <button className={styles.save_button} onClick={handleSaveAnnotation} disabled={!comment.trim()}>
              Save Feedback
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
