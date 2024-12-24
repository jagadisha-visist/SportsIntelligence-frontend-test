import React, { useEffect, useRef, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import videojs from "video.js";
import "video.js/dist/video-js.css";
import "videojs-markers/dist/videojs.markers.css";
import "videojs-markers";
import { Layer, Rect, Stage } from 'react-konva';
import { getCoachFeedback } from '../../redux/network/coachAPI';
export default function Video({mode ,drawing,styles, setAnnotations, annotations, controlBarHeight, newAnnotation,handleStartDrawing, handleDrawing, handleEndDrawing}) {
const { postId: videoId } = useParams()
  const env = process.env.REACT_APP_ENV;
  const navigate = useNavigate();
  const videoRef = useRef(null);
  const playerRef = useRef(null);
  const [isPaused, setIsPaused] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const videoContent = useSelector(state => state.video.videoContent);
  const dispatch = useDispatch();
  const jwtToken = localStorage.getItem("BQS_TOKEN");
  const [videoDimensions, setVideoDimensions] = useState({});
  const standAloneFeedbacks = useSelector(state => state.standAlone.feedbacks.feedbackData);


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

        // Make the API call to fetch annotations
        const response = await getCoachFeedback(jwtToken, videoId);
        // Validate response data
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
      try {
        const standaloneVideoFeedback = standAloneFeedbacks.find(
          (feedback) => feedback._id === videoId
        );

        if (!standaloneVideoFeedback) {
          console.warn("No feedback found for the provided video ID.");
          setAnnotations([]);
        } else {
          console.log("Standalone video feedback:", standaloneVideoFeedback);
          setAnnotations(standaloneVideoFeedback.feedback || []);
        }
      } catch (error) {
        console.error("Error handling standalone annotations:", error.message);
        toast.error("Failed to load standalone annotations. Please check the video ID.");
      }
    }
  }, []);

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
              // playerRef.current = null;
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

  useEffect(() => {
    try {
      // Check if the player instance is available
      if (playerRef.current) {
        if (annotations.length > 0) {
          console.log("Initializing markers with annotations:", annotations);
          playerMarkers(annotations); // Initialize markers with annotations
        } else {
          console.warn("Annotations array is empty. Adding default marker.");
          // Add a default marker if annotations array is empty
          playerMarkers([]); // Pass an empty array or your fallback markers
        }
      } else {
        console.warn("Player instance is not available.");
      }
    } catch (error) {
      console.error("Error while initializing markers:", error.message);
      // toast.error("Failed to initialize video markers. Please try again.");
    }
  }, [annotations]);

  const playerMarkers = (annotations) => {
    console.log("Adding markers to player:", playerRef.current);
    if (!playerRef.current) {
      console.error("Player instance is not available.");
      return;
    }

    // If annotations are provided, use them to add markers, otherwise add fallback markers
    const markersToAdd = annotations.length > 0
      ? annotations.map((annotation) => ({
        time: annotation?.timeRange?.startTime, // Ensure this is within video duration
        text: annotation?.comments?.[0]?.body || "No text available",
      }))
      : []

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
      onMarkerReached: (marker) => {
        console.log("Marker reached:", marker);

        // Get the current time of the video player
        const currentTime = playerRef.current.getCurrentTime(); // Adjust this method depending on your player

        // Check if the marker's time matches the current time
        if (Math.abs(currentTime - marker.time) < 0.1) { // Allowing a small tolerance (e.g., 0.1 seconds)
          console.log("Marker reached at the expected time!");

          // Pause the player when the marker is reached
          if (playerRef.current) {
            playerRef.current.pause();

            // Optionally, display marker text if required
            const markerTextElement = document.getElementById(`marker-text-${marker.id}`);
            if (markerTextElement) {
              markerTextElement.style.display = 'block'; // Show the marker text
            }

            // Resume playing after 5 seconds (on reach)
            setTimeout(() => {
              if (playerRef.current) {
                playerRef.current.play();
              }

              // Hide the text after 5 seconds
              if (markerTextElement) {
                markerTextElement.style.display = 'none'; // Hide text after 5 seconds
              }
            }, 5000); // 5 seconds delay
          } else {
            console.error("Player instance is not available.");
          }
        } else {
          console.log("Marker reached but not at the expected time. Current time:", currentTime, "Marker time:", marker.time);
        }
      },


    });


    console.log("Markers successfully added.");
  };
  
  const isActive = (annotation) => {
    return (
      currentTime >= annotation.timeRange.startTime &&
      currentTime <= annotation.timeRange.endTime + 1
    );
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

  useEffect(() => {
    if (videoRef.current) {
      setVideoDimensions({
        width: videoRef.current.clientWidth,
        height: videoRef.current.clientHeight,
      });
    }
  }, [videoRef.current?.clientWidth, videoRef.current?.clientHeight]);

  return (
    <>
      <video
        ref={videoRef}
        className="video-js "
        onPause={handlePauseVideo}
        onPlay={handlePlayVideo}
        onEnded={handleVideoEnd}
        controls
      >
        {/* MP4 Source (Primary format) */}
        <source
          src={env === "standalone" ? "/banner_video.mp4" : videoContent.videoContentUrl}
          type="video/mp4"
        />

        {/* WebM Source (Fallback for browsers that support WebM) */}
        <source
          src={env === "standalone" ? "/banner_video.mp4" : videoContent.videoContentUrl.replace('.mp4', '.webm')}
          type="video/webm"
        />

        {/* Ogg Source (Fallback for browsers that support Ogg format) */}
        <source
          src={env === "standalone" ? "/banner_video.mp4" : videoContent.videoContentUrl.replace('.mp4', '.ogv')}
          type="video/ogg"
        />

        {/* Fallback message if no supported formats are found */}
        Your browser does not support the video tag.
      </video>

      {/* React-Konva  */}
      <Stage
        width={videoDimensions.width}
        height={videoDimensions.height - controlBarHeight}
        className={styles.konva_stage}
        onMouseDown={mode === 'drawing' ? handleStartDrawing : undefined}
        onMouseMove={mode === 'drawing' ? handleDrawing : undefined}
        onMouseUp={mode === 'drawing' ? handleEndDrawing : undefined}
        style={{ pointerEvents: isPaused ? "auto" : "none", cursor: drawing ? 'crosshair' : 'default' }}
      >
        <Layer>
          {[...annotations].filter(
            // TODO: error handeling
            (annotation) =>
              // TODO: error handeling
              playerRef.current &&
              playerRef.current.currentTime() >= annotation?.timeRange?.startTime &&
              playerRef.current.currentTime() <= annotation.timeRange.startTime + 1
          )
            .map((annotation, index) => (
              // TODO: proper data hendeling and ignore the data range of video players
              <Rect
                key={index}
                x={annotation?.markerDetails?.coordinates?.x1}
                y={annotation?.markerDetails?.coordinates?.y1}
                width={annotation?.markerDetails?.coordinates?.x2}
                height={annotation?.markerDetails?.coordinates?.y2}
                fill="rgba(255, 255, 0, 0.5)"
                stroke="yellow"
              />
            ))}

          {/* New Annotation */}
          {newAnnotation && mode === 'drawing' && (
            <Rect
              x={newAnnotation.x}
              y={newAnnotation.y}
              width={newAnnotation.width}
              height={newAnnotation.height}
              fill="rgba(255, 0, 0, 0.274)"
              stroke="red"
            />
          )}
        </Layer>
      </Stage>
    </>
  )
}
