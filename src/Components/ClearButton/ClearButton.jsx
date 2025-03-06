import React from "react";
import "./ClearButton.scss"


const ClearButton = ({clearAllFeedbacks}) =>
{


    // const clearAllFeedbacks = () => 
    // {
    //     // setAnnotations([]);
    // }


    return (

    <div style={{ display: "inline-block"}}><button className="clear_feedback_button" onClick={clearAllFeedbacks}>
        <img src="/assets/clear.png" />
    </button>
    </div>
    );

};

export default ClearButton;