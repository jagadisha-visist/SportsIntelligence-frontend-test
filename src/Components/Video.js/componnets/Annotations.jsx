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
    updateContentRect();
    window.addEventListener("resize", updateContentRect);
    if (videoRef.current) {
      videoRef.current.addEventListener("loadedmetadata", updateContentRect);
    }
    return () => {
      window.removeEventListener("resize", updateContentRect);
      if (videoRef.current) {
        videoRef.current.removeEventListener("loadedmetadata", updateContentRect);
      }
    };
    // eslint-disable-next-line
  }, [videoRef.current]);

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
    const currentTime = playerRef.current?.currentTime();
    const { startTime, endTime } = annotation.timeRange;
    return currentTime >= startTime && currentTime <= endTime;
  });

  return (
    <div
      style={{
        position: "absolute",
        top: contentRect.offsetY,
        left: contentRect.offsetX,
        width: contentRect.width,
        height: contentRect.height,
        pointerEvents: isPaused ? "auto" : "none",
        zIndex: 10,
      }}
    >
      <Stage
        ref={stageRef}
        width={contentRect.width}
        height={contentRect.height}
        className={styles.konva_stage}
        onMouseDown={handleStartDrawing}
        onMouseMove={handleDrawing}
        onMouseUp={handleEndDrawing}
        onTouchStart={handleStartDrawing}
        onTouchMove={handleDrawing}
        onTouchEnd={handleEndDrawing}
        style={{
          width: "100%",
          height: "100%",
          cursor: drawing ? "crosshair" : "default",
          touchAction: "none",
        }}
      >
        <Layer>
          {filteredAnnotations?.map((annotation, index) => {
            const x = (annotation.markerDetails.coordinates.x1 || 0) * contentRect.width;
            const y = (annotation.markerDetails.coordinates.y1 || 0) * contentRect.height;
            const width =
              ((annotation.markerDetails.coordinates.x2 || 0) -
                (annotation.markerDetails.coordinates.x1 || 0)) *
              contentRect.width;
            const height =
              ((annotation.markerDetails.coordinates.y2 || 0) -
                (annotation.markerDetails.coordinates.y1 || 0)) *
              contentRect.height;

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