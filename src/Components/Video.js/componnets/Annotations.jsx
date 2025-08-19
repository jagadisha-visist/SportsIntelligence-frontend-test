import React, { useEffect, useRef, useState } from "react";
import { Stage, Layer, Rect } from "react-konva";
import styles from "../create-feedback/CreateFeedback.module.scss";

const AnnotationStage = ({
  videoRef,
  playerRef,
  annotations,
  newAnnotation,
  setNewAnnotation,
  drawing,
  setDrawing,
  isPaused,
  videoDimensions,
  onContentRectChange, // NEW PROP
}) => {
  const stageRef = useRef();
  const [contentRect, setContentRect] = useState({
    width: 0,
    height: 0,
    offsetX: 0,
    offsetY: 0,
  });

  // Calculate the actual video content area (excluding letterboxing)
  const updateContentRect = () => {
    // Add null check for videoRef
    if (!videoRef || !videoRef.current) return;
    
    const video = videoRef.current;
    if (!video) return;
    const videoWidth = video.videoWidth;
    const videoHeight = video.videoHeight;
    const displayWidth = video.offsetWidth;
    const displayHeight = video.offsetHeight;
    if (!videoWidth || !videoHeight || !displayWidth || !displayHeight) return;

    const videoAspect = videoWidth / videoHeight;
    const displayAspect = displayWidth / displayHeight;
    let width, height, offsetX, offsetY;
    if (displayAspect > videoAspect) {
      // Black bars left/right
      height = displayHeight;
      width = height * videoAspect;
      offsetX = (displayWidth - width) / 2;
      offsetY = 0;
    } else {
      // Black bars top/bottom
      width = displayWidth;
      height = width / videoAspect;
      offsetX = 0;
      offsetY = (displayHeight - height) / 2;
    }
    const rect = { width, height, offsetX, offsetY };
    setContentRect(rect);
    if (onContentRectChange) onContentRectChange(rect); // Notify parent
  };

  useEffect(() => {
    // Only run if videoRef exists
    if (!videoRef) return;
    
    updateContentRect();
    window.addEventListener("resize", updateContentRect);
    
    // Add null check before accessing videoRef.current
    if (videoRef.current) {
      videoRef.current.addEventListener("loadedmetadata", updateContentRect);
    }
    
    return () => {
      window.removeEventListener("resize", updateContentRect);
      // Add null check before accessing videoRef.current
      if (videoRef && videoRef.current) {
        videoRef.current.removeEventListener("loadedmetadata", updateContentRect);
      }
    };
    // Remove videoRef.current from dependency array and use videoRef instead
  }, [videoRef, onContentRectChange]);

  // Use Konva's pointer position, but adjust for offset
  const getPointer = (e) => {
    const stage = e.target.getStage();
    const pointer = stage.getPointerPosition();
    return {
      x: pointer.x,
      y: pointer.y,
    };
  };
  
  const handleStartDrawing = (e) => {
    const { x, y } = getPointer(e);
    setNewAnnotation({ x, y, width: 0, height: 0 });
    setDrawing(true);
  };

  const handleDrawing = (e) => {
    if (!drawing) return;
    const { x, y } = getPointer(e);
    setNewAnnotation((prev) => ({
      ...prev,
      width: x - prev.x,
      height: y - prev.y,
    }));
  };

  const handleEndDrawing = () => {
    setDrawing(false);
  };
  
  const filteredAnnotations = annotations?.filter((annotation) => {
    // Safe currentTime retrieval with null checks
    let currentTime = 0;
    try {
      // Add null check for playerRef
      if (!playerRef) {
        console.warn("AnnotationStage: playerRef is not provided");
        return false;
      }
      
      if (playerRef?.current && typeof playerRef.current.currentTime === 'function') {
        currentTime = playerRef.current.currentTime();
      } else {
        // Player is not ready, return false to not show annotations
        return false;
      }
    } catch (error) {
      console.warn("⚠️ Error getting current time in Annotations:", error);
      return false;
    }
    
    // Add null checks for annotation and timeRange
    if (!annotation || !annotation.timeRange) {
      return false;
    }
    
    const { startTime, endTime } = annotation.timeRange; // Extract start and end times of the annotation
    
    // Add null checks for startTime and endTime
    if (startTime === undefined || endTime === undefined) {
      return false;
    }
    
    return currentTime >= startTime && currentTime <= endTime;
  });

  // All early returns moved to the end, after all hooks
  if (!videoRef) {
    console.warn("AnnotationStage: videoRef is not provided");
    return null;
  }

  if (!playerRef) {
    console.warn("AnnotationStage: playerRef is not provided");
    return null;
  }

  // Add null check for videoDimensions
  if (!videoDimensions || !videoDimensions.width || !videoDimensions.height) {
    return null;
  }

  return (
    <div
      style={{
        position: "absolute",
        top: videoDimensions?.top ?? contentRect.offsetY,
        left: videoDimensions?.left ?? contentRect.offsetX,
        width: videoDimensions?.width ?? contentRect.width,
        height: videoDimensions?.height ?? contentRect.height,
        pointerEvents: (isPaused || drawing) ? "auto" : "none",
        zIndex: 1,
      }}
    >
    <Stage
        ref={stageRef}
        width={videoDimensions?.width ?? contentRect.width}
        height={videoDimensions?.height ?? contentRect.height}
      className={styles.konva_stage}
      onMouseDown={handleStartDrawing}
      onMouseMove={handleDrawing}
      onMouseUp={handleEndDrawing}
      onTouchStart={handleStartDrawing}
      onTouchMove={handleDrawing}
      onTouchEnd={handleEndDrawing}
      style={{
        position: "absolute",
        top: videoDimensions?.top ? `${videoDimensions.top}px` : "0px",
        left: videoDimensions?.left ? `${videoDimensions.left}px` : "0px",
        pointerEvents: (isPaused || drawing) ? "auto" : "none",
          width: "100%",
          height: "100%",
        cursor: drawing ? "crosshair" : "default",
        touchAction: "none",
        zIndex: 1,
      }}
    >
      <Layer>
        {filteredAnnotations?.map((annotation, index) => {
          // Add null checks for markerDetails and coordinates
          if (!annotation?.markerDetails?.coordinates) {
            return null;
          }
          
          const { x1, y1, x2, y2 } = annotation.markerDetails.coordinates;
          
          // Add null checks for coordinates
          if (x1 === undefined || y1 === undefined || x2 === undefined || y2 === undefined) {
            return null;
          }
          
          const x = x1 * videoDimensions.width;
          const y = y1 * videoDimensions.height;
          const width = (x2 - x1) * videoDimensions.width;
          const height = (y2 - y1) * videoDimensions.height;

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

        {newAnnotation && (
          <Rect
              x={newAnnotation.x || 0}
              y={newAnnotation.y || 0}
              width={newAnnotation.width || 0}
              height={newAnnotation.height || 0}
            fill="rgba(255, 0, 0, 0.04)"
            stroke="yellow"
          />
        )}
      </Layer>
    </Stage>
    </div>
  );
};

export default AnnotationStage;