import React, {useState } from "react";
import  "./FetchLatestAiFeedbackPopUp.scss";
import { NEW_FEEDBACKS_NOTIFICATION } from "../../../../constant";


const FetchLatestAiFeedbackPopUp = ({getCachedFeedbacks , handlePopUpClose}) => {
  const [displayDialogBoxForNewAIFeedbacks, setDisplayDialogBoxForNewAIFeedbacks] =  useState(false);


  return (<div id="pop-up-dialog">
            <p>{NEW_FEEDBACKS_NOTIFICATION}</p>
            <div id="pop-up-dialog-buttons">
                <button style={{ backgroundColor: "#247E45"}} onClick={() => handlePopUpClose()}>No</button> 
                <button style={{ backgroundColor: "#247E45"}} onClick={() => getCachedFeedbacks()} >Yes</button>
            </div>
  </div>);
   
}


export default FetchLatestAiFeedbackPopUp;
