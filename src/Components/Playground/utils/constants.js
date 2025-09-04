// Constants and configuration for Playground component

export const PREDEFINED_QUESTIONS = [
  'What is the average rally duration?',
  'Show me player tracking data',
  'Show me cumulative stats',
  'Show me player movement heatmap',
  'What is the win percentage in each phase?',
  /*'Show me rally intensity over time'*/,
  'Which was the longest rally',
  'Which was the shortest rally',
  'Which player won the match?',
  'Which player lost the match?',
  'Distance covered by a player',
  'Best and worst rally of both players'
];

// Video options - matching the existing folder structure
export const VIDEO_OPTIONS = [
  { 
    value: 'video1',
    label: 'Video 1',
    videoPath: '/playground/video1/video/video1.mp4',
    basePath: '/playground/video1/',
    summaryPath: '/playground/video1/summary/video1.json',
    coordinatesPath: '/playground/video1/coordinates/video1_rally.csv',
    hitsPath: '/playground/video1/coordinates/video1_hits.csv',
    // Backend post/document ID for this video. Replace null with a real ID string.
    postId: '68b91ed3877a1c20be059978'
  },
  { 
    value: 'video3',
    label: 'Video 3',
    videoPath: '/playground/video3/video/video3.mp4',
    basePath: '/playground/video3/',
    summaryPath: '/playground/video3/summary/video3.json',
    coordinatesPath: '/playground/video3/coordinates/video3_rally.csv',
    hitsPath: '/playground/video3/coordinates/video3_hits.csv',
    // Backend post/document ID for this video. Replace null with a real ID string.
    postId: '68b91efc877a1c20be0599d4'
  },
  { 
    value: 'video5',
    label: 'Video 5',
    videoPath: '/playground/video5/video/video5.mp4',
    basePath: '/playground/video5/',
    summaryPath: '/playground/video5/summary/video5.json',
    coordinatesPath: '/playground/video5/coordinates/video5_rally.csv',
    hitsPath: '/playground/video5/coordinates/video5_hits.csv',
    // Backend post/document ID for this video. Replace null with a real ID string.
    postId: '68b91f1e877a1c20be059a32'
  },
  { 
    value: 'video11',
    label: 'Video 11',
    videoPath: '/playground/video11/video/video11.mp4',
    basePath: '/playground/video11/',
    summaryPath: '/playground/video11/summary/video11.json',
    coordinatesPath: '/playground/video11/coordinates/video11_rally.csv',
    hitsPath: '/playground/video11/coordinates/video11_hits.csv',
    // Backend post/document ID for this video. Replace null with a real ID string.
    postId: '68b91f39877a1c20be059a92'
  },
  
  // Add more videos following the same structure
  // {
  //   value: 'videoX',
  //   label: 'Match X',
  //   videoPath: '/playground/videoX/video.mp4',
  //   basePath: '/playground/videoX/'
  // }
];

// Fallback dummy analytics and simple BarChart placeholder
export const DUMMY_ANALYTICS = {
  fastestSmash: '-',
  avgDuration: '-',
  shotAccuracy: '-',
  reactionTime: '-',
  rallyIntensity: [],
  winPercent: { initial: 0, mid: 0, final: 0 },
};
