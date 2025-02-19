import React from "react";

import './VideoTagSelect.scss'

const VideoTagSelect = ({ tagDetails, index, sendTagForRemoval }) => {



  return (
    <span key={index}  className='video-tag'>
      {tagDetails.tagName}
      <button onClick={() => sendTagForRemoval(tagDetails._id)} style={{ marginLeft: '5px' }}>
       X
      </button>
    </span>
  );
};

export default VideoTagSelect;
