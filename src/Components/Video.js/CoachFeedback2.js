import React, { useEffect, useRef, useState } from "react";
import videojs from "video.js";
import "video.js/dist/video-js.css";
import styles from "./Feedback.module.scss";
import "videojs-markers/dist/videojs.markers.css";
import "videojs-markers";
import { useDispatch, useSelector } from "react-redux";
import { getCoachFeedback } from "../../redux/network/coachAPI";
import { Stage, Layer, Rect } from "react-konva";
import { useNavigate, useParams } from "react-router-dom";
import { Avatar } from "@mui/material";
import { toast } from "react-toastify";

export default function CoachFeedback() {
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
  const userId = localStorage.getItem("BQS__ID");
  const jwtToken = localStorage.getItem("BQS_TOKEN");
  const [videoDimensions, setVideoDimensions] = useState({});
  const standAloneFeedbacks = useSelector(state => state.standAlone.feedbacks.feedbackData);
  const [annotations, setAnnotations] = useState([]);
  console.log("annotationsData========bk", annotations);
  console.log("standAloneFeedbacks========bk", standAloneFeedbacks);
  const firstname = localStorage.getItem('firstname');
  const lastname = localStorage.getItem('lastname');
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


  useEffect(() => {
    try {
      // Check if the player instance is available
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
      // toast.error("Failed to initialize video markers. Please try again.");
    }
  }, [annotations]);

  useEffect(() => {
    const fetchAnnotations = async () => {
      try {
        // Validate inputs before making the API call
        if (!jwtToken) {
          throw new Error("Authentication failed: JWT token is missing.");
        }
        if (!videoId) {
          throw new Error("Video ID is missing. Unable to fetch annotations.");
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
        // Log and display the error
        console.error("Error fetching annotations:", error.message);
        toast.error(error.message || "An unexpected error occurred while fetching annotations.");
      }
    };

    if (env !== "standalone") {
      fetchAnnotations();
    } else {
      const standaloneVideoFeedback = standAloneFeedbacks.find(
        (feedback) => feedback._id === videoId
      );
      console.log("Standalone video feedback----------", standaloneVideoFeedback);
      const feedbackData = standaloneVideoFeedback ? [...standaloneVideoFeedback.feedback] : [];
      setAnnotations(feedbackData);
      console.log("feedbackData-------------get loap the paly", feedbackData)
      loadVideo();
    }
    return () => {
      // Cleanup on unmount
      if (playerRef.current) {
        playerRef.current.dispose(); // Properly dispose of the video player to stop playback
        playerRef.current = null;
      }
    };
  }, [videoContent]);

  const loadVideo = () => {
    if (videoRef.current) {
      try {
        // Initialize the player with configurations
        const player = videojs(videoRef.current, {
          controls: true,
          preload: "auto",
          playbackRates: [0.5, 1, 1.5, 2],
          controlBar: {
            stayActive: true,
            fullscreenToggle: false,
            pictureInPictureToggle: false,
            defaultPrevented: true
          },
          userActions: {
            doubleClick: false,
            hotkeys: false,
          },
          inactivityTimeout: 0,
        });

        playerRef.current = player;
        // Handle player errors
        player.on("error", (error) => {
          console.error("Video.js player encountered an error:", error);
          toast.error("An issue occurred with the video player. Please try refreshing the page.");
        });

        // Handle time updates
        player.on("timeupdate", () => {
          try {
            if (typeof player.currentTime === "function") {
              setCurrentTime(player.currentTime());
            }
          } catch (timeUpdateError) {
            console.warn("Error while updating current time:", timeUpdateError);
          }
        });

        // Additional event handling
        player.on("play", () => {
          console.log("Video started playing.");
        });

        player.on("pause", () => {
          console.log("Video paused.");
        });

        player.on("loadedmetadata", () => {
          console.log("Video metadata loaded.");
        });

        // Clean up on unmount
        return () => {
          try {
            if (playerRef.current) {
              playerRef.current.dispose();
              playerRef.current = null;
            }
          } catch (disposeError) {
            console.error("Error during player cleanup:", disposeError);
          }
        };
      } catch (initializationError) {
        console.error("Error initializing Video.js player:", initializationError);
        toast.error("Failed to initialize the video player. Please contact support.");
      }
    } else {
      console.warn("Video reference is not available. Skipping player initialization.");
    }
  }
  const playerMarkers = (annotations) => {
    console.log("Adding markers to player:", playerRef.current);

    if (!playerRef.current) {
      console.error("Player instance is not available.");
      return;
    }

    // If annotations are provided, use them to add markers, otherwise add fallback markers
    const markersToAdd = annotations && annotations.length > 0
      ? annotations.map((annotation) => ({
        time: annotation?.timeRange?.startTime, // Ensure this is within video duration
        text: annotation?.comments?.[0]?.body || "No text available",
      }))
      : [
      ];
    console.log("annotations--------- marker", annotations)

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
        text: (marker) => marker.text, // Show only the annotation text
      },
      onMarkerReached: (marker) => {
        playerRef.current.pause();
      },
    });

    console.log("Markers successfully added.");
  };


  const isActive = (annotation) => {
    return (
      currentTime >= annotation.timeRange.startTime &&
      currentTime <= annotation.timeRange.endTime + 0.3
    );
  };

  useEffect(() => {
    if (videoRef.current) {
      setVideoDimensions({
        width: videoRef.current.clientWidth,
        height: videoRef.current.clientHeight,
      });
    }
  }, [videoRef.current?.clientWidth, videoRef.current?.clientHeight]);



  const controlBarHeight = 20
  const reviewPost = JSON.parse(localStorage.getItem("reviewPost"))


  const filteredAnnotations = [...annotations].filter((annotation) => {
    const currentTime = playerRef.current?.currentTime();
    const startTime = annotation?.timeRange?.startTime;
    const endTime = annotation?.timeRange?.endTime;

    const isSingleFrame = startTime === endTime;

    if (isSingleFrame) {
      const isVisible = currentTime >= startTime && currentTime < startTime + 0.3;

      return isVisible; // Only return annotations that are visible
    } else {

      const isVisible = (currentTime >= startTime && currentTime <= endTime);

      return isVisible;
    }
  });

  const [expandedCommentId, setExpandedCommentId] = useState(null); // Track the expanded comment ID
  const toggleComment = (id) => {
    console.log("Id here", id);
    setExpandedCommentId((prev) => (prev === id ? null : id)); // Toggle between the clicked ID and null
  };
  const userRole = localStorage.getItem('BQS_ROLE');

  return (
    <section className={styles.feedback_video}>
      {userRole !== "player" && (
        <h1>{firstname || ""} {lastname || ""}<span> @{dataFormatter(reviewPost?.updatedAt)}</span></h1>)}
      <div className={styles.video_section}>
        <div className={styles.video_container}>
          {
            videoContent.isStartedvideoContent ? (
              <div className={styles.custom_loader}>
                <div className={styles.spinner}></div>
                <p>Loading...</p>
              </div>
            ) : videoContent.isvideoContentError ? (
              <p style={{ color: "red" }}>{videoContent.videoContentError}</p>
            ) : (
              <>
                <video
                  ref={videoRef}
                  className="video-js vjs-default-skin"
                >
                  <source
                    src={env === 'standalone' ? '/video_js.mp4' : videoContent?.videoContentUrl}
                    type="video/mp4"
                  />
                  Your browser does not support the video tag.
                </video>
                <Stage
                  width={videoDimensions.width}
                  height={videoDimensions.height - controlBarHeight}
                  className={styles.konva_stage}

                  style={{ pointerEvents: isPaused ? "auto" : "none", cursor: drawing ? 'crosshair' : 'default' }}
                >
                  <Layer>
                    {/* Render filtered annotations */}
                    {filteredAnnotations.map((annotation, index) => {
                      const isSingleFrame = annotation?.timeRange?.startTime === annotation?.timeRange?.endTime;
                      return (
                        <Rect
                          key={index}
                          x={annotation?.markerDetails?.coordinates?.x1}
                          y={annotation?.markerDetails?.coordinates?.y1}
                          width={annotation?.markerDetails?.coordinates?.x2}
                          height={annotation?.markerDetails?.coordinates?.y2}
                          fill={isSingleFrame ? "rgba(255, 255, 0, 0)" : "rgba(255, 255, 0, 0)"}
                          stroke={isSingleFrame ? "yellow" : "yellow"}
                        />
                      );
                    })}


                  </Layer>
                </Stage>
              </>
            )

          }

        </div>

        <div className={styles.sidebar}>
          <div className={styles.annotations_list}>
            <h4>Feedback List</h4>
            {annotations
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
                        <p className={styles.time_range} style={{ color: isActive(annotation) ? 'green' : 'gray', }}>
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
                    {annotation.isNew && <span className={styles.newLabel}>New</span>}
                  </div>
                );
              })}
          </div>

        </div>
      </div>


    </section>
  );
}

