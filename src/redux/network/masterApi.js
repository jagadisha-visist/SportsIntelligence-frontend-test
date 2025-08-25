import { LOGIN_REDIRECT, GET_STORE_MASTER_EP } from '../../config/endpoints';
import * as MASTER_ACTION from "../reducers/masterSlice";
import { isObject } from '../../utils/tools';

export const getStoreMasters = () => {
    //console.log("HITTING - getPrivacyPolicy", obj);
    return dispatch => {
        dispatch(MASTER_ACTION.isStarted_GetstoreMasters);
        var apiUrl = new URL(GET_STORE_MASTER_EP);
        // apiUrl.search = new URLSearchParams(obj).toString();
        fetch(apiUrl, {
            method: "GET",
        }).then(data1 => data1.json()).then(response => {
            if (!isObject(response) || !response.hasOwnProperty('status') || response.status !== 200) {
                // if (isObject(response['status'])) {
                //     return dispatch(MASTER_ACTION.error_GetstoreMasters(response['status']['message']));
                // }
                return dispatch(MASTER_ACTION.error_GetstoreMasters(response['error']));
            }
            return dispatch(MASTER_ACTION.success_GetstoreMasters(response['data']['stores'] ? response['data']['stores']: []));
        }).catch(error => {
            return dispatch(MASTER_ACTION.error_GetstoreMasters("Server error"));
        });
    }
}