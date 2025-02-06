import React from 'react';
import { Stage, Layer, Rect } from 'react-konva';
import PropTypes from 'prop-types';

const VideoAnnotationCanvas = ({
    stageRef,
    stageProps,
    annotations,
    newAnnotation,
    videoDimensions,
    isDrawingEnabled = false, // Default to false for view-only mode
    className,
    isPaused,
    playerRef

}) => {

    const filteredAnnotations = annotations.filter((annotation) => {
        const currentTime = playerRef.current?.currentTime(); // Get the current time of the video
        const { startTime, endTime } = annotation.timeRange; // Extract start and end times of the annotation
        return currentTime >= startTime && currentTime <= endTime;
    });
    // Convert stored coordinates to pixel values
    const getPixelCoordinates = (coordinates) => {
        return {
            x: coordinates.x1 * videoDimensions.width,
            y: coordinates.y1 * videoDimensions.height,
            width: (coordinates.x2 - coordinates.x1) * videoDimensions.width,
            height: (coordinates.y2 - coordinates.y1) * videoDimensions.height
        };
    };

    return (
        <Stage
            ref={stageRef}
            {...(isDrawingEnabled ? stageProps : {})}
            width={videoDimensions.width}
            height={videoDimensions.height}
            className={className}
            style={{
                position: 'absolute',
                top: `${videoDimensions.top}px`,
                left: `${videoDimensions.left}px`,
                pointerEvents: isPaused ? 'auto' : 'none',
                cursor: isDrawingEnabled ? 'crosshair' : 'default',
                touchAction: 'none',
            }}
        >
            <Layer>
                {/* Render existing annotations */}
                {filteredAnnotations?.map((annotation, index) => {
                    const { x, y, width, height } = getPixelCoordinates(annotation.markerDetails.coordinates);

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

                {/* Render new annotation if drawing is enabled */}
                {isDrawingEnabled && newAnnotation && (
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

VideoAnnotationCanvas.propTypes = {
    stageRef: PropTypes.object,
    stageProps: PropTypes.object,
    annotations: PropTypes.array.isRequired,
    newAnnotation: PropTypes.object,
    videoDimensions: PropTypes.shape({
        width: PropTypes.number.isRequired,
        height: PropTypes.number.isRequired
    }).isRequired,
    isDrawingEnabled: PropTypes.bool,
    className: PropTypes.string
};

export default VideoAnnotationCanvas; 