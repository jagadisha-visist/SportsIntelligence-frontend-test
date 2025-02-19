import React from "react";

import './VideoTagsSelectContainer.scss'
import VideoTagSelect from '../VideoTagSelect/VideoTagSelect'

const VideoTagsSelectContainer = ({ selectedTagList , removeTagFromSelectedTagList }) => {


const sendTagForRemoval = (tagId) => {

  removeTagFromSelectedTagList(tagId);
}

  return (
    // <div className = "video-tags-container">
    // {videoTagList.map((tagDetails, index) => 

    //   (<VideoTagSelect tagDetails={tagDetails} index={index}/>
    //   ))
    // }
    // </div>


                <div className="video-tags-container">
                    {selectedTagList.map(tagDetails, index => (
                        // <span key={tag._id} >
                        //     {tag.tagName}
                        //     <button onClick={() => removeTagFromSelectedTagList(tag._id)} style={{ marginLeft: '5px' }}>
                        //         X
                        //     </button>
                        // </span>

                        (<VideoTagSelect tagDetails={tagDetails} index={index} 
                          sendTagForRemoval={sendTagForRemoval}/>)

                    ))}
                </div> 
   
  );
};

export default VideoTagsSelectContainer;
