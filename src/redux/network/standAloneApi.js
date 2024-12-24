import { setAlertMessage, setAlertType } from "../reducers/alertSlice";
import { AddStandAloneVideo, UpdateStandAloneVideoStatus } from "../reducers/videoSlice";
import { v4 as uuidv4 } from 'uuid';

export const addStandAloneVideoFunction = () => {
    const date = new Date(); // Current date and time
    const isoDate = date.toISOString(); // Converts to ISO 8601 format

    const data = {
        "_id": uuidv4(),
        "poster": "6729ec64a91f389eb07af287",
        "type": "game-review",
        "game": [
            {
                "path": "staging/6729ec64a91f389eb07af287/game-review/sample-video14.mp4",
                "tnPath": "staging/6729ec64a91f389eb07af287/game-review/sample-video14.jpeg",
                "_id": uuidv4()
            }
        ],
        "state": "created",
        "fav": false,
        "updatedBy": "6729ec64a91f389eb07af287",
        "feedbacks": [],
        "createdAt": isoDate,
        "updatedAt": isoDate,
        "__v": 0
    }

    return dispatch => {
        dispatch(AddStandAloneVideo(data));
        dispatch(setAlertMessage("Video added successfully"));
        dispatch(setAlertType("success"));
    }
}


export const updateStandAloneVideoStatusFunction = (videoState, videoId) => {
    return dispatch => {
        dispatch(UpdateStandAloneVideoStatus({ videoState, videoId }));
        dispatch(setAlertMessage("Video state updated successfully"));
        dispatch(setAlertType("success"));
    }
}




