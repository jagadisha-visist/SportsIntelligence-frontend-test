import { LOGIN_REDIRECT, GET_USER_INFO, POST_USER_LOGOUT, POST_REFRESH_TOKEN, POST_UPDATE_USER_PIC, GET_USER_PIC, PUT_UPDATE_USER_INFO, BUY_CREDIT } from '../../config/endpoints';
import { setAlertMessage, setAlertType } from '../reducers/alertSlice';
import { setIsLoginDialog } from '../reducers/loginSlice';
import { clear_User } from '../reducers/userSlice';

// import {
//     LOGIN_REDIRECT, GET_ALL_USERS_EP, POST_USER_EP, DELETE_USER_EP, PUT_USER_EP,
//     GW_PROFILE_EP, GET_USER_INFO
// } from '../../config/endpoints';

import * as USER_ACTION from "../reducers/userSlice";


const isUpdateProfileLink = () => {
    if (typeof window === 'undefined') return false;
    const hash = String(window.location?.hash || '');
    return hash.includes('update-profile') && hash.includes('biginId=');
};

const bypassAuthRedirect = (dispatch) => {
    if (!isUpdateProfileLink()) return false;
    try { dispatch(setIsLoginDialog(false)); } catch {}
    return true;
};

export const getUserProfile = (jwtToken) => {
    console.log("HITTING - getUserProfile", jwtToken);
    return dispatch => {
        dispatch(USER_ACTION.isStarted_GetProfile());
        var apiUrl = new URL(GET_USER_INFO);
        fetch(apiUrl, {
            method: "GET",
            headers: {
                'Authorization': `Bearer ${jwtToken}`
            },
        })
            .then(res => {

            // console.log("get profile response", res)
            if (!res.ok) {
                if (res.status === 401) {
                    if (bypassAuthRedirect(dispatch)) {
                        return Promise.reject(new Error('Unauthorized for update profile'));
                    }
                    const isPlayground = (typeof window !== 'undefined') && String(window.location?.hash || '').includes('#/playground');
                    const hasToken = (() => { try { return !!localStorage.getItem('BQS_TOKEN'); } catch { return false; } })();
                    if (isPlayground && !hasToken) {
                        return Promise.reject(new Error('Unauthorized on public route'));
                    }
                    return refreshToken(jwtToken)
                        .then(r => r.json())
                        .then(resp => {
                            if (resp && resp.code === 200 && resp?.data?.token?.token) {
                                try { localStorage.setItem('BQS_TOKEN', resp.data.token.token); } catch {}
                                dispatch(getUserProfile(resp.data.token.token));
                                return Promise.reject(new Error('Retried after refresh'));
                            }
                            if (!bypassAuthRedirect(dispatch)) {
                                window.location = LOGIN_REDIRECT;
                                dispatch(setIsLoginDialog(true));
                                try { localStorage.clear(); } catch {}
                            }
                            return Promise.reject(new Error('Unauthorized after refresh'));
                        })
                        .catch(() => {
                            if (!bypassAuthRedirect(dispatch)) {
                                window.location = LOGIN_REDIRECT;
                                dispatch(setIsLoginDialog(true));
                                try { localStorage.clear(); } catch {}
                            }
                            return Promise.reject(new Error('Unauthorized after refresh (catch)'));
                        });
                } else {
                    throw new Error(res.statusText);
                }
            }
            return res.json();
        })
            .then(response => {
                // console.log("get profile response res.json(", response)
                if (!response || !response.hasOwnProperty('code') || response.code !== 200) {
                    throw new Error('Server error: ' + response.message);
                }
                

                console.log(response.data.exclusiveFeaturesList);
                localStorage.setItem("exclusiveFeaturesEnabled", response.data.exclusiveFeaturesList.map(feature => feature.exclusiveFeatureName));
                

                // response.data.exclusiveFeaturesList.map(feature => feature.exclusiveFeatureName)));
                dispatch(USER_ACTION.success_GetProfile(response.data));
            })
            .catch(error => {
                // console.error(error.message);
                dispatch(USER_ACTION.error_GetProfile(error.message));
            });
    }
}

export const UpdateUserProfile = (jwtToken, formData) => {
    // console.log("HITTING - UpdateUserProfile", jwtToken, formData);
    return dispatch => {
        dispatch(USER_ACTION.isStarted_UpdateProfile());
        var apiUrl = new URL(PUT_UPDATE_USER_INFO);
        fetch(apiUrl, {
            method: "POST",
            headers: {
                "Authorization": `Bearer ${jwtToken}`,
                "Content-Type": "Application/json"
            },
            body: JSON.stringify(formData)
        }).then(res => {
            // console.log(res)
            if (!res.ok) {
                if (res.status === 401) {
                    if (!bypassAuthRedirect(dispatch)) {
                        window.location = LOGIN_REDIRECT;
                        dispatch(setIsLoginDialog(true))
                        localStorage.clear()
                        dispatch(clear_User())
                    }
                    return Promise.reject(new Error('Unauthorized'));
                } else {
                    throw new Error(res.statusText);
                }
            }
            return res.json();
        }).then(response => {
            // console.log(response)
            if (response.code === 200) {
                // dispatch(setAlertMessage(response.message))
                // dispatch(setAlertType("success"))
                // dispatch(getUserProfile(jwtToken))
                dispatch(USER_ACTION.success_GetProfile(response.data));
            } else {
                dispatch(setAlertMessage(response.message))
                dispatch(setAlertType("error"))
                // dispatch(getUserProfilePic(jwtToken))
            }

        }).catch(error => {
            dispatch(USER_ACTION.error_GetProfilePic(error.message));
            dispatch(setAlertType("error"))
        });
    }
}

export const getUserProfilePic = (jwtToken) => {
    // console.log("HITTING - getUserProfilePic", jwtToken);
    return dispatch => {
        dispatch(USER_ACTION.isStarted_GetProfilePic());
        const apiUrl = new URL(`${GET_USER_PIC}?t=${Date.now()}`);
        fetch(apiUrl, {
            method: "GET",
            headers: {
                'Authorization': `Bearer ${jwtToken}`,
            },
            cache: 'no-store',
        })
            .then(res => {
                if (!res.ok) {
                    if (res.status === 401) {
                        if (bypassAuthRedirect(dispatch)) {
                            return Promise.reject(new Error('Unauthorized for update profile'));
                        }

                        const isPlayground = (typeof window !== 'undefined') && String(window.location?.hash || '').includes('#/playground');
                        const hasToken = (() => { try { return !!localStorage.getItem('BQS_TOKEN'); } catch { return false; } })();
                        if (isPlayground && !hasToken) {
                            return Promise.reject(new Error('Unauthorized on public route'));
                        }
                        return refreshToken(jwtToken)
                            .then(r => r.json())
                            .then(resp => {
                                if (resp && resp.code === 200 && resp?.data?.token?.token) {
                                    const newTok = resp.data.token.token;
                                    try { localStorage.setItem('BQS_TOKEN', newTok); } catch {}
                                    const bust = new URL(`${GET_USER_PIC}?t=${Date.now()}`);
                                    return fetch(bust, {
                                        method: 'GET',
                                        headers: {
                                            'Authorization': `Bearer ${newTok}`,
                                        }
                                    });
                                }
                                if (!bypassAuthRedirect(dispatch)) {
                                    window.location = LOGIN_REDIRECT;
                                    dispatch(setIsLoginDialog(true));
                                    try { localStorage.clear(); } catch {}
                                }
                                return Promise.reject(new Error('Unauthorized after refresh'));
                            })
                            .then(r2 => {
                                if (!r2 || !r2.ok) throw new Error('Retry failed');
                                return r2.blob();
                            })
                            .then(blob => {
                                if (blob.size === 0) throw new Error('Empty response received');
                                const file = new File([blob], 'image', { type: 'image/jpeg' });
                                const fr = new FileReader();
                                fr.readAsDataURL(file);
                                fr.addEventListener('load', () => {
                                    const res64 = fr.result;
                                    dispatch(USER_ACTION.success_GetProfilePic(res64));
                                });
                                return Promise.reject(new Error('handled'));
                            })
                            .catch((e) => {
                                if (String(e?.message || '') === 'handled') return Promise.reject(e);
                                if (!bypassAuthRedirect(dispatch)) {
                                    window.location = LOGIN_REDIRECT;
                                    dispatch(setIsLoginDialog(true));
                                    try { localStorage.clear(); } catch {}
                                }
                                return Promise.reject(new Error('Unauthorized after refresh (catch)'));
                            });


                    } else {
                        throw new Error(res.statusText);

                    }
                }

                return res.blob()
            })
            .then(blob => {
                // console.log(blob)
                if (blob.size === 0) {
                    // Instead of erroring, retry a couple of times to avoid showing blank
                    return dispatch(refreshUserProfilePicWithRetry(jwtToken, 2, 600));
                }
                const file = new File([blob], 'image', { type: "image/jpeg" })
                const fr = new FileReader()
                fr.readAsDataURL(file)
                fr.addEventListener("load", () => {
                    const res = fr.result
                    // console.log(res)
                    dispatch(USER_ACTION.success_GetProfilePic(res));
                })
                // const imageObjectURL = URL.createObjectURL(blob);
                // console.log(imageObjectURL)
                // dispatch(USER_ACTION.success_GetProfilePic(imageObjectURL));
            })
            .catch(error => {
                console.error(error.message);
                dispatch(USER_ACTION.error_GetProfilePic(error.message));
            });
    }
}

// Retry helper to fetch updated profile pic a few times (handles slow propagation)
export const refreshUserProfilePicWithRetry = (jwtToken, attempts = 3, delayMs = 600) => {
    return async (dispatch, getState) => {
        const getUrl = () => (getState()?.user?.profilePic?.profilePicUrl || '');
        const prevUrl = getUrl();
        for (let i = 0; i < attempts; i++) {
            await dispatch(getUserProfilePic(jwtToken));
            await new Promise((r) => setTimeout(r, delayMs));
            const curUrl = getUrl();
            if (curUrl && curUrl !== prevUrl) break; // stop once updated
        }
    };
};

export const UpdateUserProfilePic = (jwtToken, file) => {
    console.log("HITTING - UpdateUserProfilePic", jwtToken);
    return dispatch => {
        dispatch(USER_ACTION.isStarted_GetProfilePic());
        const apiUrl = new URL(POST_UPDATE_USER_PIC);

        const fd = new FormData();
        fd.append('file', file, file.name);

        fetch(apiUrl, {
            method: "POST",
            headers: {
                "Authorization": "Bearer " + jwtToken,
            },
            body: fd,
        }).then(async res => {
            console.log(res)
            if (!res.ok) {
                if (res.status === 401) {
                    if (!bypassAuthRedirect(dispatch)) {
                        window.location = LOGIN_REDIRECT;
                        dispatch(setIsLoginDialog(true))
                        localStorage.clear()
                    }
                    return
                } else {
                    throw new Error(res.statusText);
                }
            }

            // Some backends return empty body or plain text. Try JSON safely.
            const ct = (res.headers.get('content-type') || '').toLowerCase();
            if (ct.includes('application/json')) {
                try {
                    const json = await res.json();
                    console.log(json);
                    if (json && json.code && Number(json.code) !== 200) {
                        dispatch(setAlertMessage(json.message));
                        dispatch(setAlertType("error"));
                    }
                } catch (e) {
                    // swallow JSON parse error; treat as success path
                }
            }

            // In all OK cases, refresh the profile pic with a few retries to avoid stale cache
            dispatch(refreshUserProfilePicWithRetry(jwtToken, 3, 600))
        }).catch(error => {
            console.error(error.message);
            // dispatch(USER_ACTION.error_GetProfilePic(error.message));
        });
    }
}

export const userLogout = (jwtToken) => {
    var apiUrl = new URL(POST_USER_LOGOUT);
    const logoutResponse = fetch(apiUrl, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${jwtToken}`
        },
        // body: JSON.stringify(obj) //Empty body
    })
    return logoutResponse
}


export const refreshToken = (jwtToken) => {
    var apiUrl = new URL(POST_REFRESH_TOKEN);
    const refreshTokenResponse = fetch(apiUrl, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${jwtToken}`
        },
        // body: JSON.stringify(obj) //Empty body
    })
    return refreshTokenResponse
}


export const buyReviewCredits = async (jwtToken) => {
    try {
        const url = `${BUY_CREDIT}`;
        const apiUrl = new URL(url);
        const response = await fetch(apiUrl, {
            method: "POST",
            headers: {
                'Authorization': `Bearer ${jwtToken}`,
            },
        });

        if (response.status === 401) {
            localStorage.clear();
            return { code: 401, message: "Unauthorized" };
        }

        const result = await response.json();
        return result;

    } catch (error) {
        console.error('buyReviewCredits error:', error);
        return { code: 500, message: "Internal Server Error" };
    }
};

