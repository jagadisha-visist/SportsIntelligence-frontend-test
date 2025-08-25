// Utility to suppress video.js console warnings
export const suppressVideoJSWarnings = () => {
  const originalWarn = console.warn;
  console.warn = (...args) => {
    // Suppress specific video.js warnings
    const message = args[0];
    if (typeof message === 'string') {
      if (message.includes('video.js') || message.includes('VIDEOJS:')) {
        return;
      }
    }
    originalWarn.apply(console, args);
  };
};

export default suppressVideoJSWarnings; 