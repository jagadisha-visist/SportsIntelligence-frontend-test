import React, { useState,useEffect } from "react";
import { Stage, Layer, Rect } from "react-konva";
import styles from "../create-feedback/CreateFeedback.module.scss";

const AnnotationStage = ({ videoDimensions,playerRef, annotations, newAnnotation, setNewAnnotation, drawing, setDrawing, isPaused , key}) => {
  
  useEffect(()=> { 

    console.log("drawing is " , drawing ,playerRef, isPaused);
  
  }, []);
  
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

  const handleDrawing = (e) => {
    if (!drawing) return;

    const { x, y } = e.target.getStage().getPointerPosition();
    setNewAnnotation((prev) => ({
      ...prev,
      width: x - prev?.x,
      height: y - prev?.y,
    }));
  };

  const handleEndDrawing = () => {
    setDrawing(false);
  };
  
  const filteredAnnotations = annotations?.filter((annotation) => {
    // Safe currentTime retrieval with null checks
    let currentTime = 0;
    try {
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

  // Add null check for videoDimensions
  if (!videoDimensions || !videoDimensions.width || !videoDimensions.height) {
    return null;
  }

  return (
    <Stage
      width={videoDimensions.width}
      height={videoDimensions.height}
      className={styles.konva_stage}
      onMouseDown={handleStartDrawing}
      onMouseMove={handleDrawing}
      onMouseUp={handleEndDrawing}
      onTouchStart={handleStartDrawing}
      onTouchMove={handleDrawing}
      onTouchEnd={handleEndDrawing}
      style={{
        position: "absolute",
        top: `${videoDimensions.top}px`,
        left: `${videoDimensions.left}px`,
        pointerEvents: isPaused ? "auto" : "none",
        cursor: drawing ? "crosshair" : "default",
        touchAction: "none",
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
  );
};

export default AnnotationStage;