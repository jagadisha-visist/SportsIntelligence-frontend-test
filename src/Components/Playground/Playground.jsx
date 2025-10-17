import React, { useRef, useState, useEffect } from 'react';
import { Dialog, DialogContent, Button, Grow } from '@mui/material';
import { createPortal } from 'react-dom';
import { useSelector, useDispatch } from 'react-redux';
import { useLocation, useNavigate } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
// import { useDropzone } from 'react-dropzone';
import Html5VideoPlayer from './Html5VideoPlayer';
import PlayerTrackingCanvas from './PlayerTrackingCanvas';
import OccupancyHeatmapCanvas from './OccupancyHeatmapCanvas';
import GridOccupancyCanvas from './GridOccupancyCanvas';
import { loadCSV } from './utils/csvUtils';
import { analyzeRally } from '../../redux/network/bffApi';
import { POST_LIST_POST } from '../../config/endpoints';
import { getUserProfile } from '../../redux/network/userApi';
import styles from './Playground.module.scss';

// Extracted utilities and components
import { renderStructuredMessage, formatResponseMessage } from './utils/messageUtils';
import { PREDEFINED_QUESTIONS, VIDEO_OPTIONS, DUMMY_ANALYTICS, getEnvironment, POST_IDS } from './utils/constants';
import { parsePhaseWinPercentages, parseOverallWinPercentages, fmt, formatPct1, normalizePercentsInText, computeWinPercentages, computeWinPercentagePhases } from './utils/analyticsUtils';
import ShuttlecockAnimation from './components/ShuttlecockAnimation';
import AnalysisCanvasLoader from './components/AnalysisCanvasLoader';
import BarChart from './components/BarChart';
import CoachFeedback from '../CoachFlow/CoachFeedback';
import FeedbackList from '../Video.js/componnets/FeedbackList';
import cfStyles from '../Video.js/create-feedback/CreateFeedback.module.scss';
import ImmersiveEmptyState from './components/ImmersiveEmptyState';
import { FaMicrophone, FaTrash as FaTrashIcon } from 'react-icons/fa';
import { useCoachFeedback } from './hooks/useCoachFeedback';
import { setStandaloneFeedbacks, addStandaloneFeedback as addStandaloneFeedbackAction, removeStandaloneFeedbackAtTime } from '../../redux/reducers/standaloneSlice';
import { setIsLoginDialog } from '../../redux/reducers/loginSlice';
import { createUpdateFeedback, getCoachFeedback } from '../../redux/network/coachAPI';
import AccessRestricted from './components/AccessRestricted';
import ReactGA from 'react-ga4';

// Resolve thumbnail path for a given option. Convention: /playground/<key>/thumbnail.jpg
// Falls back to a generic placeholder image from public/assets if missing.
const getThumbnailUrlFor = (opt) => {
  try {
    const key = (opt?.value || '').toString().toLowerCase();
    if (!key) return '/assets/1st.jpeg.jpg';
    return `/playground/${key}/thumbnail.jpg`;
  } catch {
    return '/assets/1st.jpeg.jpg';
  }
};

export default function Playground() {
  // Define refs at the top level to comply with React Hooks rules
  const playerRef = useRef(null);
  const videoRef = useRef(null);
  const env = process.env.REACT_APP_ENV;
  const dispatch = useDispatch();
  const [pendingAnnotation, setPendingAnnotation] = useState(null); // normalized {x1,y1,x2,y2}
  const location = useLocation();
  const navigate = useNavigate();
  const [activeFeedbackId, setActiveFeedbackId] = useState(null);
  const [editingCommentId, setEditingCommentId] = useState(null);
  const [editedCommentText, setEditedCommentText] = useState('');
  const [feedbackLoading, setFeedbackLoading] = useState(false);

  // GA: screen view for Playground
  useEffect(() => {
    try { ReactGA.event({ category: 'Playground', action: 'view' }); } catch {}
  }, []);
  const [playingAudioId, setPlayingAudioId] = useState(null);
  // Cleanup and sequencing refs for rally segment playback
  const endGuardCleanupRef = useRef(null);
  const chainingRef = useRef(false);
  const rightScrollRef = useRef(null);
  // Redux: standalone feedback annotations
  const standaloneAnnotations = useSelector((state) => state?.standAlone?.feedbacks?.feedbackData || []);
  const [checkboxes, setCheckboxes] = useState({ occupancy: false, tracking: false, cumulative: false, heatmap: false, coach: false });
  // Snapshot of checkboxes captured on last Fetch; visuals render based on this
  // Coach feedback using custom hook
  const coachFeedbackHook = useCoachFeedback(videoRef, playerRef);
  const { coachFeedbacks } = coachFeedbackHook;

  // Auth state snapshot (used to gate trial-only behavior)
  const isAuthed = (() => { try { return !!localStorage.getItem('BQS_TOKEN'); } catch { return false; } })();

  // Trial mode: enabled when user comes from Explore in PreSign
  const [trialMode, setTrialMode] = useState(() => {
    try { return sessionStorage.getItem('PG_TRIAL_MODE') === '1'; } catch { return false; }
  });
  const [trialRandomizing, setTrialRandomizing] = useState(false);
  const [trialExpired, setTrialExpired] = useState(false);
  const trialTimerRef = useRef(null);
  const trialSpinRef = useRef(null);
  // Trial chat limits
  const [trialAskCount, setTrialAskCount] = useState(() => {
    try { return Number(sessionStorage.getItem('PG_TRIAL_ASK_COUNT') || 0) || 0; } catch { return 0; }
  });
  const TRIAL_ASK_LIMIT = 5;
  const [trialChatLocked, setTrialChatLocked] = useState(false);

  // Highlight feedback when video pauses at/near its timestamp
  useEffect(() => {
    // Ensure login modal is closed and any showLogin state is cleared on this public route
    try { dispatch(setIsLoginDialog(false)); } catch {}
    try {
      if (location?.state) {
        navigate('/playground', { replace: true, state: {} });
      }
    } catch {}

    // Initialize trial mode timers
    try {
      const authed = (() => { try { return !!localStorage.getItem('BQS_TOKEN'); } catch { return false; } })();
      const isTrial = !authed && sessionStorage.getItem('PG_TRIAL_MODE') === '1';
      setTrialMode(isTrial);
      if (!authed && isTrial) {
        // If number changed, reset any prior locks and counters
        try {
          const keyNow = sessionStorage.getItem('PG_TRIAL_PHONE_KEY') || '';
          const keyPrev = sessionStorage.getItem('PG_TRIAL_PHONE_KEY_LAST') || '';
          if (keyNow && keyNow !== keyPrev) {
            sessionStorage.setItem('PG_TRIAL_PHONE_KEY_LAST', keyNow);
            sessionStorage.setItem('PG_TRIAL_ASK_COUNT', '0');
            setTrialChatLocked(false);
            // Clear any miscellaneous locks that chat UI may rely on
            try { sessionStorage.removeItem('TRIAL_CHAT_LOCKED'); } catch {}
            try { localStorage.removeItem('TRIAL_CHAT_LOCKED'); } catch {}
            try { localStorage.removeItem('PG_TRIAL_ASK_COUNT'); } catch {}
          }
        } catch {}
        // Lock chat if limit already reached
        try {
          const raw = sessionStorage.getItem('PG_TRIAL_ASK_COUNT');
          const cnt = Number(raw == null ? '0' : raw) || 0;
          if (raw == null) sessionStorage.setItem('PG_TRIAL_ASK_COUNT', '0');
          if (cnt >= TRIAL_ASK_LIMIT) setTrialChatLocked(true);
        } catch {}
        // Ensure a valid trial start timestamp exists; initialize if missing/invalid
        let startedAt = Number(sessionStorage.getItem('PG_TRIAL_START'));
        if (!Number.isFinite(startedAt) || startedAt <= 0) {
          startedAt = Date.now();
          try { sessionStorage.setItem('PG_TRIAL_START', String(startedAt)); } catch {}
        }
        // We no longer expire trial based on time; limit is questions asked (5)
        setTrialExpired(false);
        // Helper: pick a random video option for trial users when no selection exists
        const pickRandomTrialVideo = () => {
          try {
            const opts = Array.isArray(allVideoOptions) ? allVideoOptions.filter(o => o && typeof o.value === 'string') : [];
            if (!opts.length) return;
            const idx = Math.floor(Math.random() * opts.length);
            const chosen = opts[idx];
            if (chosen && chosen.value) {
              setSelectedVideo(chosen.value);
              try { localStorage.setItem(SELECTED_VIDEO_KEY, chosen.value); } catch {}
            }
          } catch {}
        };
        // If no video selected yet, try restore from localStorage; otherwise randomize for Explore users
        if ((!selectedVideo || selectedVideo === 'none')) {
          let saved = null;
          try {
            const val = localStorage.getItem('PLAYGROUND_SELECTED_VIDEO');
            if (val && typeof val === 'string' && val !== 'none') {
              saved = val;
              setSelectedVideo(saved);
            }
          } catch {}
          // If Explore Now requested a forced random, override any saved selection once
          try {
            const force = sessionStorage.getItem('PG_TRIAL_FORCE_RANDOM') === '1';
            if (force) {
              // Start the randomizing spinner animation for better UX
              try { ReactGA.event({ category: 'Playground', action: 'trial_random_pick' }); } catch {}
        startTrialRandomPick();
              sessionStorage.removeItem('PG_TRIAL_FORCE_RANDOM');
            } else if (!saved) {
              // No saved selection? Start randomizing to avoid landing page for trial users
              startTrialRandomPick();
            }
          } catch {
            if (!saved) startTrialRandomPick();
          }
        }
      }
    } catch {}

    const el = videoRef?.current;
    if (!el) return;
    const onPause = () => {
      try {
        const t = Number(el.currentTime) || 0;
        if (!Array.isArray(coachFeedbacks) || coachFeedbacks.length === 0) {
          setActiveFeedbackId(null);
          return;
        }
        const TOL = 0.75; // seconds tolerance
        let best = null;
        let bestDelta = Infinity;
        for (const item of coachFeedbacks) {
          const dt = Math.abs((Number(item.timeSec) || 0) - t);
          if (dt <= TOL && dt < bestDelta) { best = item; bestDelta = dt; }
        }
        setActiveFeedbackId(best ? best.id : null);
      } catch {
        setActiveFeedbackId(null);
      }
    };

    const pickRandomTrialVideo = () => {
      try {
        const opts = Array.isArray(allVideoOptions) ? allVideoOptions.filter(o => o && typeof o.value === 'string') : [];
        if (!opts.length) return;
        const idx = Math.floor(Math.random() * opts.length);
        const chosen = opts[idx];
        if (chosen && chosen.value) {
          setSelectedVideoSafe(chosen.value);
          try { localStorage.setItem(SELECTED_VIDEO_KEY, chosen.value); } catch {}
        }
      } catch {}
    };

    const onPlay = () => {
      setActiveFeedbackId(null);
    };
    el.addEventListener('pause', onPause);
    el.addEventListener('play', onPlay);
    return () => {
      el.removeEventListener('pause', onPause);
      el.removeEventListener('play', onPlay);
    };
  }, [videoRef, coachFeedbacks]);

  useEffect(() => {
    return () => {
      try { if (trialTimerRef.current) clearTimeout(trialTimerRef.current); } catch {}
      try { if (trialSpinRef.current) clearInterval(trialSpinRef.current); } catch {}
    };
  }, []);

  const startTrialRandomPick = () => {
    try {
      try { ReactGA.event({ category: 'Playground', action: 'trial_random_pick' }); } catch {}
      if (!Array.isArray(allVideoOptions) || allVideoOptions.length === 0) return;
      setTrialRandomizing(true);
      let idx = 0;
      trialSpinRef.current = setInterval(() => {
        idx = Math.floor(Math.random() * allVideoOptions.length);
        const opt = allVideoOptions[idx];
        if (opt && opt.value) setSelectedVideoSafe(opt.value);
      }, 120);
      setTimeout(() => {
        try { trialSpinRef.current && clearInterval(trialSpinRef.current); } catch {}
        trialSpinRef.current = null;
        setTrialRandomizing(false);
      }, 1500);
    } catch {}
  };

  // Delete handler compatible with FeedbackList signature (receives full annotation)
  const handleDeleteClick = (annotation) => {
    const id = annotation?._id || annotation?.id;
    if (!id) return;
    handleDeleteCoachFeedback(id);
  };

  // Update comment text in the first comment and persist
  const handleUpdateComment = async (annotation) => {
    try {
      try { ReactGA.event({ category: 'Playground', action: 'feedback_update_comment' }); } catch {}
      if (!annotation?._id) return;
      const updatedList = (Array.isArray(standaloneAnnotations) ? standaloneAnnotations : []).map(a => {
        if (a._id !== annotation._id) return a;
        const comments = Array.isArray(a.comments) && a.comments.length ? [...a.comments] : [{ body: '', metaData: {} }];
        comments[0] = { ...(comments[0] || {}), body: editedCommentText };
        return { ...a, comments };
      });
      dispatch(setStandaloneFeedbacks(updatedList));

      // Persist
      const jwtToken = (() => { try { return localStorage.getItem('BQS_TOKEN'); } catch { return null; } })();
      const postId = getPostIdForSelected();
      // Map to API schema
      const fps = 30;
      const feedbackData = updatedList.map((a) => {
        const t = Number(a?.timeRange?.startTime) || 0;
        const tRounded = Number(t.toFixed(3));
        const coordsSafe = {
          x1: a?.markerDetails?.coordinates?.x1 || 0,
          y1: a?.markerDetails?.coordinates?.y1 || 0,
          x2: a?.markerDetails?.coordinates?.x2 || 0,
          y2: a?.markerDetails?.coordinates?.y2 || 0,
        };
        const base = {
          timeRange: { startTime: tRounded, endTime: tRounded },
          markerDetails: { coordinates: coordsSafe },
          comments: (Array.isArray(a.comments) ? a.comments : []).map(c => ({ metaData: c.metaData, body: c.body, type: c.type })),
        };
        // Only include _id in standalone mode (parity with CreateFeedback.jsx)
        return env === 'standalone' ? { _id: a?._id, ...base } : base;
      });
      if (jwtToken && postId) {
        await createUpdateFeedback(jwtToken, feedbackData, postId);
        // Refetch to mirror server-normalized state
        try {
          const resp = await getCoachFeedback(jwtToken, postId);
          const apiFeedbacks = resp?.data?.feedbacks || resp?.data || [];
          const arr = Array.isArray(apiFeedbacks) ? apiFeedbacks : [];
          const mapped = arr.map((a, idx) => ({
            _id: a?._id || `${Date.now()}-${idx}`,
            timeRange: a?.timeRange || { startTime: Number(a?.timeSec) || 0, endTime: Number(a?.timeSec) || 0 },
            markerDetails: { coordinates: a?.markerDetails?.coordinates || { x1: 0, y1: 0, x2: 0, y2: 0 } },
            comments: Array.isArray(a?.comments) ? a.comments.map(c => ({ body: c?.body, metaData: c?.metaData })) : [],
          }));
          dispatch(setStandaloneFeedbacks(mapped));
        } catch {}
      }
      setEditingCommentId(null);
      setEditedCommentText('');
    } catch {}
  };

  const clearAllFeedbacks = async () => {
    try {
      try { ReactGA.event({ category: 'Playground', action: 'feedback_clear_all' }); } catch {}
      try { console.debug('[PG] clearAllFeedbacks called. selectedVideo:', selectedVideo); } catch {}
      dispatch(setStandaloneFeedbacks([]));
      const jwtToken = (() => { try { return localStorage.getItem('BQS_TOKEN'); } catch { return null; } })();
      const postId = getPostIdForSelected();
      try { console.debug('[PG] clearAllFeedbacks -> token?', !!jwtToken, 'postId:', postId); } catch {}
      if (jwtToken && postId) {
        await createUpdateFeedback(jwtToken, [], postId);
        try { console.debug('[PG] POST createUpdateFeedback (clear) OK for postId:', postId); } catch {}
        // Refetch to ensure server state is reflected
        try {
          const resp = await getCoachFeedback(jwtToken, postId);
          try { console.debug('[PG] GET after clear OK for postId:', postId); } catch {}
          const apiFeedbacks = resp?.data?.feedbacks || resp?.data || [];
          const arr = Array.isArray(apiFeedbacks) ? apiFeedbacks : [];
          const mapped = arr.map((a, idx) => ({
            _id: a?._id || `${Date.now()}-${idx}`,
            timeRange: a?.timeRange || { startTime: Number(a?.timeSec) || 0, endTime: Number(a?.timeSec) || 0 },
            markerDetails: { coordinates: a?.markerDetails?.coordinates || { x1: 0, y1: 0, x2: 0, y2: 0 } },
            comments: Array.isArray(a?.comments) ? a.comments.map(c => ({ body: c?.body, metaData: c?.metaData })) : [],
          }));
          dispatch(setStandaloneFeedbacks(mapped));
        } catch {}
      }
    } catch {}
  };

  const handleAudioPlay = (audioElement/*, annotation*/) => {
    try {
      // Pause any other audio
      document.querySelectorAll('audio').forEach(a => { if (a !== audioElement) { try { a.pause(); } catch{} } });
      // Pause video if playing
      const el = videoRef?.current;
      if (el && !el.paused) { try { el.pause(); } catch {} }
      setPlayingAudioId(Date.now());
      audioElement.addEventListener('ended', () => setPlayingAudioId(null), { once: true });
    } catch {}
  };

  // When a coach feedback is deleted, also remove the corresponding marker at that time
  const handleDeleteCoachFeedback = async (id) => {
    // find timeSec of the feedback being deleted
    const item = Array.isArray(coachFeedbacks) ? coachFeedbacks.find(it => it.id === id) : null;
    try { ReactGA.event({ category: 'Playground', action: 'feedback_delete', label: String(id) }); } catch {}
    const t = item ? Number(item.timeSec) || 0 : null;
    if (t != null) {
      dispatch(removeStandaloneFeedbackAtTime({ timeSec: t, tol: 0.75 }));
    }
    // invoke the hook's delete to update the local list
    try { coachFeedbackHook.handleDeleteFeedback(id); } catch {}

    // Persist updated list to backend and refresh (CreateFeedback parity)
    try {
      const jwtToken = (() => { try { return localStorage.getItem('BQS_TOKEN'); } catch { return null; } })();
      const postId = getPostIdForSelected();
      if (!jwtToken || !postId) return;
      try { console.debug('[PG] handleDeleteCoachFeedback -> id:', id, 'token?', !!jwtToken, 'postId:', postId); } catch {}
      const afterDelete = Array.isArray(standaloneAnnotations) ? standaloneAnnotations.filter(a => a.id !== id && a._id !== id) : [];
      const feedbackData = afterDelete.map((a, idx) => {
        const t = Number(a?.timeRange?.startTime) || 0;
        const tRounded = Number(t.toFixed(3));
        const coordsSafe = {
          x1: a?.markerDetails?.coordinates?.x1 || 0,
          y1: a?.markerDetails?.coordinates?.y1 || 0,
          x2: a?.markerDetails?.coordinates?.x2 || 0,
          y2: a?.markerDetails?.coordinates?.y2 || 0,
        };
        const base = {
          timeRange: { startTime: tRounded, endTime: tRounded },
          markerDetails: { coordinates: coordsSafe },
          comments: (Array.isArray(a.comments) ? a.comments : []).map(c => ({ metaData: c.metaData, body: c.body, type: c.type })),
        };
        return env === 'standalone' ? { _id: a?._id, ...base } : base;
      });
      await createUpdateFeedback(jwtToken, feedbackData, postId);
      try { console.debug('[PG] POST createUpdateFeedback (delete) OK. newCount:', afterDelete.length); } catch {}
      try {
        const resp = await getCoachFeedback(jwtToken, postId);
        try { console.debug('[PG] GET after delete OK. postId:', postId); } catch {}
        const apiFeedbacks = resp?.data?.feedbacks || resp?.data || [];
        const arr = Array.isArray(apiFeedbacks) ? apiFeedbacks : [];
        const mapped = arr.map((a, i) => ({
          _id: a?._id || `${Date.now()}-${i}`,
          timeRange: a?.timeRange || { startTime: Number(a?.timeSec) || 0, endTime: Number(a?.timeSec) || 0 },
          markerDetails: { coordinates: a?.markerDetails?.coordinates || { x1: 0, y1: 0, x2: 0, y2: 0 } },
          comments: Array.isArray(a?.comments) ? a.comments.map(c => ({ body: c?.body, metaData: c?.metaData })) : [],
        }));
        dispatch(setStandaloneFeedbacks(mapped));
      } catch {}
    } catch {}
  };

  // Commit pending bounding box and save feedback (text only) similar to CreateFeedback.jsx
  const handleSaveCoachFeedback = async () => {
    try { ReactGA.event({ category: 'Playground', action: 'feedback_save' }); } catch {}
    // Gather current inputs BEFORE the hook clears them
    const text = (coachFeedbackHook.coachFeedbackText || '').trim();
    // Require at least a text comment
    if (!text) { try { console.warn('Please provide a comment or use voice typing.'); } catch {} return; }

    // Derive current playback time
    let now = 0;
    try {
      const el = videoRef?.current;
      if (el && typeof el.currentTime === 'number') now = Number(el.currentTime) || 0;
    } catch {}

    // Build comments with metadata
    const commentsToAdd = [];
    const userId = (() => { try { return localStorage.getItem('BQS__ID') || localStorage.getItem('userId') || 'local-user'; } catch { return 'local-user'; } })();
    const firstName = (() => { try { return localStorage.getItem('firstname') || ''; } catch { return ''; } })();
    const lastName = (() => { try { return localStorage.getItem('lastname') || ''; } catch { return ''; } })();
    const userName = [firstName, lastName].filter(Boolean).join(' ') || 'coach';
    const metaBase = { dateTime: new Date().toISOString(), userId, userName };
    if (text) { commentsToAdd.push({ _id: `${crypto?.randomUUID ? crypto.randomUUID() : Date.now() + '-t'}`, body: text, metaData: { ...metaBase }, type: 'text' }); }

    // Build annotation using pending normalized coordinates when available
    const coords = pendingAnnotation && pendingAnnotation.x1 != null
      ? { ...pendingAnnotation }
      : { x1: 0, y1: 0, x2: 0, y2: 0 };

    // Create separate annotations for each comment, mirroring CreateFeedback.jsx
    const newAnnotations = commentsToAdd.map((c) => ({
      _id: `${Math.floor(now * 1000)}-${Math.random().toString(36).slice(2, 7)}`,
      timeRange: { startTime: now, endTime: now },
      markerDetails: { coordinates: coords },
      comments: [c],
    }));

    // Update local redux list immediately for UI responsiveness
    newAnnotations.forEach((ann) => dispatch(addStandaloneFeedbackAction(ann)));
    setPendingAnnotation(null);

    // Persist annotations to backend when possible (mirror CreateFeedback saveFeedback mapping)
    try {
      const jwtToken = (() => { try { return localStorage.getItem('BQS_TOKEN'); } catch { return null; } })();
      const postId = (selectedVideo && selectedVideo !== 'none') ? getPostIdForSelected() : null;
      const updatedAnnotations = [...(Array.isArray(standaloneAnnotations) ? standaloneAnnotations : []), ...newAnnotations];

      // Map UI annotations to API schema
      const accountId = (() => { try { return localStorage.getItem('BQS__ID') || localStorage.getItem('userId') || null; } catch { return null; } })();
      const feedbackData = updatedAnnotations.map((a) => {
        const t = Number(a?.timeRange?.startTime) || 0;
        const tRounded = Number(t.toFixed(3));
        const coordsSafe = {
          x1: a?.markerDetails?.coordinates?.x1 || 0,
          y1: a?.markerDetails?.coordinates?.y1 || 0,
          x2: a?.markerDetails?.coordinates?.x2 || 0,
          y2: a?.markerDetails?.coordinates?.y2 || 0,
        };
        const base = {
          timeRange: { startTime: tRounded, endTime: tRounded },
          markerDetails: { coordinates: coordsSafe },
          comments: (Array.isArray(a.comments) ? a.comments : []).map((c) => ({ metaData: c.metaData, body: c.body, type: c.type })),
        };
        return env === 'standalone' ? { _id: a?._id, ...base } : base;
      });

      if (jwtToken && postId) {
        try { console.debug('[PG] handleSaveCoachFeedback -> token?', !!jwtToken, 'postId:', postId, 'payloadCount:', feedbackData.length); } catch {}
        try {
          await createUpdateFeedback(jwtToken, feedbackData, postId);
          try { console.debug('[PG] POST createUpdateFeedback (save) OK. count:', feedbackData.length); } catch {}
          // Always refresh from backend to ensure parity with server state
          try {
            const resp = await getCoachFeedback(jwtToken, postId);
            try { console.debug('[PG] GET after save OK. postId:', postId); } catch {}
            const apiFeedbacks = resp?.data?.feedbacks || resp?.data || [];
            const arr = Array.isArray(apiFeedbacks) ? apiFeedbacks : [];
            const mapped = arr.map((a, idx) => ({
              _id: a?._id || `${Date.now()}-${idx}`,
              timeRange: a?.timeRange || { startTime: Number(a?.timeSec) || 0, endTime: Number(a?.timeSec) || 0 },
              markerDetails: { coordinates: a?.markerDetails?.coordinates || { x1: 0, y1: 0, x2: 0, y2: 0 } },
              comments: Array.isArray(a?.comments) ? a.comments.map(c => ({ body: c?.body, metaData: c?.metaData })) : [],
            }));
            dispatch(setStandaloneFeedbacks(mapped));
          } catch {}
        } catch (e) {
          // Non-fatal; keep local state and allow retry later
          try { console.warn('Feedback POST failed:', e?.message || e); } catch {}
        }
      }
    } catch {}

    // Maintain hook's local list for the panel UX
    try { coachFeedbackHook.handleSaveCoachFeedback(); } catch {}
  };
  const [fetchedCheckboxes, setFetchedCheckboxes] = useState({ occupancy: false, tracking: false, cumulative: false, heatmap: false, coach: false });
  const [chat, setChat] = useState([]);
  // Signup gate dialog for trial/non-signed-in users
  const [showSignupGate, setShowSignupGate] = useState(false);
  // Landing-only: select video dialog visibility
  const [showSelectVideoDialog, setShowSelectVideoDialog] = useState(false);
  // Confirm dialog before changing video when one is already selected
  const [showConfirmChangeVideo, setShowConfirmChangeVideo] = useState(false);
  // Keep track of what action to perform after confirming a video change
  const [pendingVideoOption, setPendingVideoOption] = useState(null); // stores option to select after confirm
  const [pendingOpenSelect, setPendingOpenSelect] = useState(false); // whether to open selection dialog after confirm
  // When true, bypass confirmation for the very next selection (used after user confirms change)
  const [suppressNextConfirm, setSuppressNextConfirm] = useState(false);
  // Effect trigger to open Select dialog after confirm; avoids event bubbling/race
  const [openSelectAfterConfirm, setOpenSelectAfterConfirm] = useState(false);
  // Track when the select dialog opened to ignore immediate overlay click
  const [selectDialogOpenedAt, setSelectDialogOpenedAt] = useState(0);
  // Track explicit user interactions (Fetch/Compare/Search) after video selection
  const [hasUserAction, setHasUserAction] = useState(false);
  // Dialog: prompt user to select two rallies for cumulative mode
  const [showCumDialog, setShowCumDialog] = useState(false);
  // Persist the last fetched rally IDs so UI doesn't change until the user clicks Fetch again
  const [fetchedRallyIds, setFetchedRallyIds] = useState([]);
  // Coach name from profile (Redux)
  const userProfile = useSelector((state) => state?.user?.profile);
  const profileData = userProfile?.value?.profileData || {};
  const coachName = (
    profileData?.userName ||
    profileData?.username ||
    [profileData?.name?.firstName, profileData?.name?.lastName].filter(Boolean).join(' ') ||
    'Coach'
  );

  // Gate access using the same logic as "Get AI feedback":
  // userProfile.value.exclusiveFeaturesList contains entries with exclusiveFeatureName
  // We check for 'Generate AI Feedback' to permit access for whitelisted users.
  const hasGenerateAIFeedback = !!(userProfile?.value?.exclusiveFeaturesList?.some(
    (feature) => feature?.exclusiveFeatureName === 'Generate AI Feedback'
  ));
  const userRole = (() => { try { return localStorage.getItem('BQS_ROLE'); } catch { return null; } })();
  const profileLoading = !!userProfile?.isStarted;

  // Ensure profile is loaded for authenticated coaches so we can evaluate exclusiveFeaturesList
  useEffect(() => {
    try {
      const token = localStorage.getItem('BQS_TOKEN');
      if (isAuthed && userRole === 'coach' && token) {
        const hasProfile = userProfile && userProfile.value && Object.keys(userProfile.value).length > 0;
        if (!hasProfile && !profileLoading) {
          dispatch(getUserProfile(token));
        }
      }
    } catch {}
  }, [isAuthed, userRole, dispatch, userProfile, profileLoading]);
  // Player tracking data state
  const [trackingData, setTrackingData] = useState(null);
  const [hitsData, setHitsData] = useState(null);
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackingError, setTrackingError] = useState(null);
  const [input, setInput] = useState('');
  // Analytics are query-driven
  const [analyticsView, setAnalyticsView] = useState(null); // e.g., 'win_percentage'
  const [winStats, setWinStats] = useState(null); // cached overall win stats
  // API-provided phased win percentages (if available)
  const [winPhaseStats, setWinPhaseStats] = useState(null);
  // Phase stats parsed directly from latest LLM chat text (preferred when present)
  const [llmPhaseStats, setLlmPhaseStats] = useState(null);
  // Overall win % parsed directly from latest LLM chat text (two percentages)
  const [llmOverallWin, setLlmOverallWin] = useState(null);
  // When true, force showing only the overall win-rate chart (no phase breakdown)
  const [forceOverallWinOnly, setForceOverallWinOnly] = useState(false);
  // Chat loading state
  const [chatLoading, setChatLoading] = useState(false);
  // Tracking visualization UI controls
  const [legendVisible, setLegendVisible] = useState(false);
  const [strokeWidth, setStrokeWidth] = useState(4);
  const [firstRally, setFirstRally] = useState('none');
  const [secondRally, setSecondRally] = useState('none');
  const [currentRallyId, setCurrentRallyId] = useState(null);
  const [rallyApiData, setRallyApiData] = useState(null);
  const [rallyApiLoading, setRallyApiLoading] = useState(false);
  const [rallyApiError, setRallyApiError] = useState(null);
  // Analytics view control
  // (removed duplicate analyticsView/winStats state)
  const [chatEndRef, setChatEndRef] = useState(null);
  // Video select dropdown state
  const [selectedVideo, setSelectedVideo] = useState('none');
  const SELECTED_VIDEO_KEY = 'PLAYGROUND_SELECTED_VIDEO';

  // Cache summary per video to prevent redundant fetches across UI actions
  const summaryCacheRef = useRef({}); // key: video value => { rallies, matchStats }
  const summaryInFlightRef = useRef(null); // { video, promise }

  // Idempotent setter for selectedVideo to avoid re-triggers with same value
  const setSelectedVideoSafe = (value) => {
    setSelectedVideo((prev) => (prev === value ? prev : value));
  };

  // Normalize bot text to avoid entire responses rendering as code blocks
  const normalizeLLMText = (s) => {
    try {
      if (s == null) return s;
      let t = String(s).replace(/^\uFEFF/, '').trim();
      // If the whole message is fenced with triple backticks, unwrap it
      const fenceRe = /^```[a-zA-Z0-9_-]*\n([\s\S]*?)\n```\s*$/m;
      const m = t.match(fenceRe);
      if (m) t = m[1].trim();
      // If all non-empty lines share a 4-space indent (markdown code), remove it
      const lines = t.split('\n');
      const meaningful = lines.filter(l => l.trim().length > 0);
      const allFourSpace = meaningful.length > 0 && meaningful.every(l => l.startsWith('    '));
      if (allFourSpace) t = lines.map(l => (l.startsWith('    ') ? l.slice(4) : l)).join('\n');
      return t;
    } catch {
      return s;
    }
  };

  // Dynamic video options fetched from backend (Match Videos)
  const [dynamicVideoOptions, setDynamicVideoOptions] = useState([]);
  const allVideoOptions = (Array.isArray(dynamicVideoOptions) && dynamicVideoOptions.length > 0)
    ? dynamicVideoOptions
    : VIDEO_OPTIONS;

  // Clear any cached post ID mappings that might be from wrong environment
  useEffect(() => {
    const currentEnv = getEnvironment();
    if (currentEnv !== 'production') {
      try {
        const map = readPostIdMap();
        const hasOldMappings = Object.keys(map).length > 0;
        if (hasOldMappings) {
          writePostIdMap({});
        }
      } catch {}
    }
  }, []);

  // Controls whether to automatically continue to the next rally when one ends.
  // Set to false to require explicit user action (Play) to continue playback.
  const AUTO_CHAIN_RALLIES = true;

  // Resolve video URL strictly from public folder
  const getVideoUrlFor = (opt) => {
    const key = opt?.value || selectedVideo;
    // Only use public folder paths
    if (opt?.videoPath && typeof opt.videoPath === 'string') return opt.videoPath;
    if (key) {
      const built = buildPathsFromKey(key);
      if (built?.videoPath) return built.videoPath;
    }
    return null;
  };

  // Persist a mapping of selectedVideo -> postId so refresh retains backend linkage
  const POST_ID_MAP_STORAGE_KEY = 'PLAYGROUND_POST_ID_MAP';
  const readPostIdMap = () => {
    try {
      const raw = localStorage.getItem(POST_ID_MAP_STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch { return {}; }
  };
  const writePostIdMap = (obj) => {
    try { localStorage.setItem(POST_ID_MAP_STORAGE_KEY, JSON.stringify(obj || {})); } catch {}
  };

  const handleSelectVideo = (opt) => {
    if (trialMode && selectedVideo && selectedVideo !== 'none') {
      // Lock selection in trial mode after first pick
      setShowSelectVideoDialog(false);
      return;
    }
    try {
      const wants = opt && typeof opt.value === 'string' ? opt : null;
      // If a video is already selected and the user is choosing a different one, ask for confirmation first
      if (!suppressNextConfirm && wants && selectedVideo && selectedVideo !== 'none' && wants.value !== selectedVideo) {
        setPendingVideoOption(wants);
        setPendingOpenSelect(false);
        setShowConfirmChangeVideo(true);
        return;
      }
      if (wants && typeof wants.value === 'string') {
        try { ReactGA.event({ category: 'Playground', action: 'select_video', label: wants.value }); } catch {}
        setSelectedVideoSafe(wants.value);
        try { console.debug('[PG] handleSelectVideo -> value:', wants.value, 'postId:', wants?.postId); } catch {}
        // If option carries a backend postId, remember it for refresh
        const pid = (wants && typeof wants.postId === 'string' && wants.postId.trim().length > 0) ? wants.postId.trim() : null;
        if (pid) {
          const map = readPostIdMap();
          map[wants.value] = pid;
          writePostIdMap(map);
          try { console.debug('[PG] Stored PLAYGROUND_POST_ID_MAP:', map); } catch {}
        }
      }
    } finally {
      // Clear suppression after a selection attempt
      if (suppressNextConfirm) setSuppressNextConfirm(false);
      setShowSelectVideoDialog(false);
    }
  };

  // Unified entry point to request opening the Select Video dialog
  const requestOpenSelectDialog = () => {
    try { ReactGA.event({ category: 'Playground', action: 'select_video_open' }); } catch {}
    // In trial mode, user cannot change the video; if none yet, trigger random pick
    if (trialMode) {
      if (!selectedVideo || selectedVideo === 'none') {
        // Try restore first to avoid unnecessary randomization when coming back from signup
        try {
          const saved = localStorage.getItem('PLAYGROUND_SELECTED_VIDEO');
          if (saved && typeof saved === 'string' && saved !== 'none') {
            setSelectedVideo(saved);
            return;
          }
        } catch {}
        startTrialRandomPick();
      }
      return;
    }
    if (selectedVideo && selectedVideo !== 'none') {
      // Ask confirmation before changing the video
      setPendingVideoOption(null);
      setPendingOpenSelect(true);
      try { ReactGA.event({ category: 'Playground', action: 'select_video_confirm_change' }); } catch {}
      setShowConfirmChangeVideo(true);
      return;
    }
    setShowSelectVideoDialog(true);
    setSelectDialogOpenedAt(Date.now());
  };

  // Robustly open the Select dialog after confirm using an effect
  useEffect(() => {
    if (openSelectAfterConfirm) {
      // Bypass one confirmation cycle for immediate selection
      setSuppressNextConfirm(true);
      const t = setTimeout(() => {
        setShowSelectVideoDialog(true);
        setSelectDialogOpenedAt(Date.now());
        setOpenSelectAfterConfirm(false);
      }, 220);
      return () => clearTimeout(t);
    }
  }, [openSelectAfterConfirm]);

  // Helper: derive standard playground paths from a known key like 'video1'
  const buildPathsFromKey = (key) => {
    if (!key) return {};
    const safe = String(key).toLowerCase();
    return {
      value: key,
      label: key.replace(/^video(\d+)/i, 'Video $1'),
      videoPath: `/playground/${safe}/video/${safe}.mp4`,
      basePath: `/playground/${safe}/`,
      summaryPath: `/playground/${safe}/summary/${safe}.json`,
      coordinatesPath: `/playground/${safe}/coordinates/${safe}_rally.csv`,
      hitsPath: `/playground/${safe}/coordinates/${safe}_hits.csv`,
    };
  };

  // Fetch videos tagged as "Match Videos" and map to dynamic options
  useEffect(() => {
    let cancelled = false;
    const fetchMatchVideos = async () => {
      try {
        const jwtToken = (() => { try { return localStorage.getItem('BQS_TOKEN'); } catch { return null; } })();
        if (!jwtToken || !POST_LIST_POST) return;
        const bodyVariants = [
          { condition: { state: ["review_requested"], searchTerm: "", tags: ["Match Videos"] }, sort: { updatedAt: -1 }, skip: 0, limit: 50 },
          { condition: { state: ["review_requested"], searchTerm: "", tag: ["Match Videos"] }, sort: { updatedAt: -1 }, skip: 0, limit: 50 },
        ];

        let results = [];
        for (const payload of bodyVariants) {
          try {
            const res = await fetch(new URL(POST_LIST_POST), {
              method: 'POST',
              headers: {
                'Authorization': `Bearer ${jwtToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify(payload),
            });
            if (!res.ok) continue;
            const json = await res.json();
            if (json?.code === 200 && Array.isArray(json?.data?.searchResults)) {
              results = json.data.searchResults;
              break;
            }
          } catch {}
        }

        if (!Array.isArray(results) || results.length === 0) return;

        // Attempt to detect playground key from post fields
        const knownKeys = (VIDEO_OPTIONS || []).map(o => o.value);
        const detectKey = (post) => {
          const textPool = [post?.title, post?.videoName, post?.name, post?.originalFileName]
            .concat(Array.isArray(post?.tags) ? post.tags.map(t => t?.tagName || t?.name || t) : []);
          for (const t of textPool) {
            const s = (t || '').toString().toLowerCase();
            const m = s.match(/video(\d{1,2})/);
            if (m) return `video${m[1]}`;
            for (const k of knownKeys) { if (s.includes(String(k).toLowerCase())) return k; }
          }
          return null;
        };

        // Use environment-specific post ID instead of backend post ID
        const currentEnv = getEnvironment();
        const envPostIds = POST_IDS[currentEnv];
        
        const mapped = results.map((post) => {
          const key = detectKey(post);
          if (!key) return null;
          const base = buildPathsFromKey(key);
          const envPostId = envPostIds && envPostIds[key] ? envPostIds[key] : (post?._id || null);
          return { ...base, postId: envPostId };
        }).filter(Boolean);

        if (!cancelled && mapped.length) {
          setDynamicVideoOptions(mapped);
        }
      } catch {}
    };
    fetchMatchVideos();
    return () => { cancelled = true; };
  }, []);

  // Restore selected video from localStorage on mount and when options load
  useEffect(() => {
    try {
      const saved = localStorage.getItem(SELECTED_VIDEO_KEY);
      if (saved) {
        const exists = allVideoOptions.some(opt => opt.value === saved);
        if (exists) setSelectedVideo(saved);
        else localStorage.removeItem(SELECTED_VIDEO_KEY);
      }
    } catch {}
  }, [allVideoOptions.length]);

  // Persist selection to localStorage whenever it changes.
  // Do NOT clear saved selection when selectedVideo is 'none' to preserve across back-navigation.
  useEffect(() => {
    try {
      if (selectedVideo && selectedVideo !== 'none') {
        localStorage.setItem(SELECTED_VIDEO_KEY, selectedVideo);
      }
    } catch {}
  }, [selectedVideo]);

  // Remove browser refresh warning (no confirmation on reload)
  useEffect(() => {
    return undefined;
  }, [selectedVideo]);
  // Compare/analytics UI and video timing
  const [compareClicked, setCompareClicked] = useState(false);
  const [videoSeekTime, setVideoSeekTime] = useState(0);
  const [showAnalytics, setShowAnalytics] = useState(false);
  // Auto-init right panel (heatmap + occupancy cumulative) after selecting a video
  const [autoInitRightPanel, setAutoInitRightPanel] = useState(false);

  // Voice-to-text (English only) — separate states for Chat and Coach
  const [isChatListening, setIsChatListening] = useState(false);
  const [isCoachListening, setIsCoachListening] = useState(false);
  const recognitionRef = useRef(null);
  // Dynamic target for SR output: chat input by default; can be switched to coach feedback
  const speechTargetSetterRef = useRef(null);
  // Buffer of already-committed speech-to-text to avoid duplicates
  const srBufferRef = useRef('');

  const ensureSpeechRecognition = () => {
    if (recognitionRef.current) return recognitionRef.current;
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return null;
    const rec = new SR();
    rec.lang = 'en-US';
    rec.interimResults = true;
    rec.continuous = false; // capture one utterance per click

    rec.onstart = () => { try { srBufferRef.current = ''; } catch {} };
    rec.onend = () => { try { setIsChatListening(false); setIsCoachListening(false); srBufferRef.current = ''; } catch {} };
    rec.onerror = () => { try { setIsChatListening(false); setIsCoachListening(false); } catch {} };
    rec.onresult = (e) => {
      try {
        // Only commit FINAL results; ignore interim to avoid repeated growth
        let finalText = '';
        for (let i = e.resultIndex; i < e.results.length; i++) {
          if (e.results[i].isFinal) {
            finalText += e.results[i][0].transcript;
          }
        }
        finalText = (finalText || '').trim();
        if (!finalText) return;

        // Append only the NEW portion beyond what we already committed
        const prevCommitted = srBufferRef.current || '';
        let toAppend = finalText;
        if (prevCommitted && finalText.startsWith(prevCommitted)) {
          toAppend = finalText.slice(prevCommitted.length);
        }
        toAppend = (toAppend || '').trim();
        if (toAppend) {
          const setTarget = speechTargetSetterRef.current || setInput;
          setTarget((prev) => (prev ? (prev + ' ' + toAppend) : toAppend));
        }
        // Update buffer to the latest full finalText so subsequent onresult callbacks don't duplicate
        srBufferRef.current = finalText;
      } catch {}
    };
    recognitionRef.current = rec;
    return rec;
  };

  // Generic voice typing toggle; route SR output to provided setter
  // which: 'chat' | 'coach'
  const handleToggleMicFor = (targetSetter, which) => {
    try {
      const rec = ensureSpeechRecognition();
      if (!rec) {
        try { console.warn('Voice to text is not supported in this browser.'); } catch {}
        return;
      }
      const currentlyOn = isChatListening || isCoachListening;
      const sameTarget = (which === 'chat' && isChatListening) || (which === 'coach' && isCoachListening);
      if (currentlyOn && sameTarget) {
        // Turn off the same mic
        try { rec.stop(); } catch {}
        speechTargetSetterRef.current = null;
        setIsChatListening(false); setIsCoachListening(false);
        return;
      }
      // Switch target: stop if running, then start with new target
      if (currentlyOn && !sameTarget) {
        try { rec.stop(); } catch {}
        setIsChatListening(false); setIsCoachListening(false);
        // Small delay to ensure cleanup before restart
        setTimeout(() => {
          try {
            speechTargetSetterRef.current = targetSetter || null;
            setIsChatListening(which === 'chat');
            setIsCoachListening(which === 'coach');
            rec.start();
          } catch {}
        }, 180);
        return;
      }
      // Start fresh
      speechTargetSetterRef.current = targetSetter || null;
      setIsChatListening(which === 'chat');
      setIsCoachListening(which === 'coach');
      try { rec.start(); } catch {}
    } catch {}
  };

  // Back-compat for existing chat mic button
  const handleToggleMic = () => handleToggleMicFor(setInput, 'chat');

  // Cleanup SR on unmount
  useEffect(() => {
    return () => {
      try { recognitionRef.current && recognitionRef.current.stop && recognitionRef.current.stop(); } catch {}
    };
  }, []);

  // Toggle checkboxes handler
  const handleCheckbox = (name) => {
    setCheckboxes(prev => {
      const next = { ...prev, [name]: !prev[name] };
      try { ReactGA.event({ category: 'Playground', action: 'toggle_overlay', label: name, value: next[name] ? 1 : 0 }); } catch {}
      // If user turns ON Range (cumulative), prepare the range analysis immediately
      if (name === 'cumulative' && !prev.cumulative && next.cumulative) {
        try {
          // Derive first..last rally IDs from JSON and CSV to cover full match
          const getId = (r) => r?.rally_id ?? r?.RallyID ?? r?.id ?? r?.number ?? r?.rallyNo;
          const jsonIds = Array.isArray(rallies) ? rallies.map(r => Number(getId(r))).filter(Number.isFinite) : [];
          const csvIds = Array.isArray(trackingData) ? trackingData.map(d => Number(d?.RallyID)).filter(Number.isFinite) : [];
          const all = Array.from(new Set([...(jsonIds || []), ...(csvIds || [])])).sort((a,b) => a-b);
          if (all.length >= 1) {
            const first = all[0];
            const last = all[all.length - 1];
            setCompareClicked(true);
            setFetchedRallyIds(all.length === 1 ? [first] : [first, last]);
            setFetchedCheckboxes(prevFetched => ({ ...prevFetched, cumulative: true }));
            setCurrentRallyId(null); // ensure no single-rally card is shown
            try { rightScrollRef?.current?.scrollTo?.({ top: 0, behavior: 'smooth' }); } catch {}
          }
        } catch {}
      }
      // If user turns OFF Range, ensure fetched cumulative flag is also turned off so rally cards can show
      if (name === 'cumulative' && prev.cumulative && !next.cumulative) {
        setFetchedCheckboxes(prevFetched => ({ ...prevFetched, cumulative: false }));
      }
      return next;
    });
  };

  // Handle rally selection change for first/second dropdowns
  const handleRallyChange = (dropdown, value) => {
    try {
      if (value === 'none') {
        if (dropdown === 'first') setFirstRally('none'); else setSecondRally('none');
        setCurrentRallyId(null);
        return;
      }
      const numValue = Number(value);
      if (!Number.isFinite(numValue)) return;

      if (dropdown === 'first') setFirstRally(numValue); else setSecondRally(numValue);
      setCurrentRallyId(numValue);
    } catch {}
  };

  // Player name helpers
  const getPlayerNames = () => {
    const p1 = matchStats?.players?.player_1?.name || 'Player A';
    const p2 = matchStats?.players?.player_2?.name || 'Player B';
    return { p1, p2 };
  };

  // Use extracted utility functions from analyticsUtils
  const computeWinPercentagesLocal = () => computeWinPercentages(rallies, matchStats);
  const computeWinPercentagePhasesLocal = () => computeWinPercentagePhases(rallies, matchStats);

  // Helper: map selected video to backend postId; return null if none
  const getPostIdForSelected = () => {
    try {
      const opt = allVideoOptions.find(o => o.value === selectedVideo);
      const currentEnv = getEnvironment();
      const envPostIds = POST_IDS[currentEnv];
      
      // Priority 1: Use environment-specific post ID if available
      if (envPostIds && envPostIds[selectedVideo]) {
        const envPostId = envPostIds[selectedVideo];
        // Also update the stored mapping to prevent future issues
        try {
          const map = readPostIdMap();
          map[selectedVideo] = envPostId;
          writePostIdMap(map);
        } catch {}
        return envPostId;
      }
      
      // Priority 2: Use option post ID
      if (opt && typeof opt.postId === 'string' && opt.postId.trim().length > 0) {
        const pid = opt.postId.trim();
        return pid;
      }
      
      // Priority 3: Fallback to stored mapping (e.g., if dynamic options load after refresh)
      const map = readPostIdMap();
      const pid = map && selectedVideo ? map[selectedVideo] : null;
      const resolved = (typeof pid === 'string' && pid.trim().length > 0) ? pid.trim() : null;
      return resolved;
    } catch { return null; }
  };


  // State for rallies
  const [rallies, setRallies] = useState([]);
  // State for match statistics
  const [matchStats, setMatchStats] = useState(null);

  // Load player tracking data when video changes or tracking checkbox is toggled
  useEffect(() => {
    let isMounted = true;
    
    const loadTrackingData = async () => {
      if (!selectedVideo || selectedVideo === 'none' || (!fetchedCheckboxes.tracking && !fetchedCheckboxes.heatmap)) {
        setTrackingData(null);
        setHitsData(null);
        setTrackingLoading(false);
        setTrackingError(null);
        return;
      }
      
      const videoOption = allVideoOptions.find(opt => opt.value === selectedVideo);
      if (!videoOption?.coordinatesPath) return;
      
      setTrackingLoading(true);
      setTrackingError(null);
      
      try {
        // Prefer canonical exported CSVs: <video>_rally.csv and <video>_hits.csv; fallback for rally only
        const canonicalCoords = videoOption.coordinatesPath; // /playground/<video>/coordinates/<video>_rally.csv
        const legacyCoords = canonicalCoords.replace(/[^/]+$/, 'rally_coords.csv');

        const canonicalHits = videoOption.hitsPath; // /playground/<video>/coordinates/<video>_hits.csv

        let coords = null;
        try {
          coords = await loadCSV(canonicalCoords);
        } catch (e1) {
          console.warn('Canonical CSV missing, trying legacy path...', canonicalCoords, e1?.message);
          coords = await loadCSV(legacyCoords);
        }

        let hits = null;
        if (canonicalHits) {
          try {
            hits = await loadCSV(canonicalHits);
          } catch (e2) {
            console.warn('Hits CSV missing at path:', canonicalHits, e2?.message);
            hits = [];
          }
        }

        if (isMounted) {
          setTrackingData(coords);
          setHitsData(hits);
        }
      } catch (err) {
        console.error('Error loading tracking data:', err);
        if (isMounted) {
          setTrackingError('Failed to load player tracking data');
        }
      } finally {
        if (isMounted) {
          setTrackingLoading(false);
        }
      }
    };
    
    loadTrackingData();
    
    return () => {
      isMounted = false;
    };
  }, [selectedVideo, fetchedCheckboxes.tracking, fetchedCheckboxes.heatmap]);
  
  // Load video data when selectedVideo changes
  useEffect(() => {
    let isMounted = true;
    
    const fetchVideoData = async () => {
      if (!selectedVideo || selectedVideo === 'none') {
        if (isMounted) {
          setRallies([]);
          setMatchStats(null);
          setFirstRally('none');
          setSecondRally('none');
          setCurrentRallyId(null);
        }
        return;
      }
      
      console.log('=== Loading data for video:', selectedVideo, '===');
      const videoOption = allVideoOptions.find(opt => opt.value === selectedVideo);
      
      if (!videoOption) {
        console.error('Selected video not found in options');
        return;
      }
      
      // Pre-clear any previous video's summary-dependent state to avoid showing stale counts
      if (isMounted) {
        setRallies([]);
        setMatchStats(null);
        setFirstRally('none');
        setSecondRally('none');
        setCurrentRallyId(null);
      }
      
      try {
        // 1. Load summary data
        if (!videoOption.summaryPath) {
          throw new Error('Summary path not defined for this video');
        }
        
        // Add a cache-busting param to ensure fresh data per switch (avoids CDN/browser cache reuse)
        const bust = Date.now();
        const summaryUrl = `${videoOption.summaryPath}${videoOption.summaryPath.includes('?') ? '&' : '?'}v=${bust}`;
        const summaryResponse = await fetch(summaryUrl, { cache: 'no-store' });
        if (!summaryResponse.ok) {
          throw new Error(`Failed to load summary: ${summaryResponse.status}`);
        }
        
        const responseText = await summaryResponse.text();
        let summaryData;
        
        try {
          // Parse and clean JSON data
          summaryData = JSON.parse(responseText);
          const cleanData = (obj) => {
            if (obj !== null && typeof obj === 'object') {
              Object.keys(obj).forEach(key => {
                if (obj[key] === 'NaN') {
                  obj[key] = null;
                } else if (typeof obj[key] === 'object') {
                  cleanData(obj[key]);
                } else if (typeof obj[key] === 'number' && isNaN(obj[key])) {
                  obj[key] = null;
                }
              });
            }
            return obj;
          };
          
          summaryData = cleanData(summaryData);
          
          // Update cache
          const cacheEntry = {
            rallies: (summaryData.rallies?.length ? ([...summaryData.rallies]
              .map((r, idx) => {
                const ridRaw = (r?.rally_id ?? r?.RallyID ?? r?.id ?? r?.number ?? r?.rallyNo ?? (idx + 1));
                const rally_id = Number.isFinite(Number(ridRaw)) ? Number(ridRaw) : (idx + 1);
                return { ...r, rally_id };
              })
              .sort((a, b) => {
                const as = Number(a?.stitched_time?.stitched_start_s);
                const bs = Number(b?.stitched_time?.stitched_start_s);
                const aF = Number.isFinite(as);
                const bF = Number.isFinite(bs);
                if (aF && bF) return as - bs;
                if (aF && !bF) return -1;
                if (!aF && bF) return 1;
                const aid = Number(a?.rally_id);
                const bid = Number(b?.rally_id);
                if (Number.isFinite(aid) && Number.isFinite(bid)) return aid - bid;
                return 0;
              })) : []),
            matchStats: (summaryData.match_stats || summaryData) || null,
          };
          summaryCacheRef.current[selectedVideo] = cacheEntry;

          if (isMounted) {
            // 2. Process rallies from summary data
            if (summaryData.rallies?.length > 0) {
              // Normalize rally IDs and sort by stitched start time when available
              const normalized = [...summaryData.rallies]
                .map((r, idx) => {
                  const ridRaw = (r?.rally_id ?? r?.RallyID ?? r?.id ?? r?.number ?? r?.rallyNo ?? (idx + 1));
                  const rally_id = Number.isFinite(Number(ridRaw)) ? Number(ridRaw) : (idx + 1);
                  return { ...r, rally_id };
                })
                .sort((a, b) => {
                  const as = Number(a?.stitched_time?.stitched_start_s);
                  const bs = Number(b?.stitched_time?.stitched_start_s);
                  const aF = Number.isFinite(as);
                  const bF = Number.isFinite(bs);
                  if (aF && bF) return as - bs;
                  if (aF && !bF) return -1;
                  if (!aF && bF) return 1;
                  // Secondary stable ordering by rally_id when stitched times are non-finite
                  const aid = Number(a?.rally_id);
                  const bid = Number(b?.rally_id);
                  if (Number.isFinite(aid) && Number.isFinite(bid)) return aid - bid;
                  return 0;
                });

              // Debug info to verify last rally presence
              try {
                const last = normalized[normalized.length - 1];
                const lastId = last?.rally_id ?? last?.RallyID ?? last?.id ?? last?.number ?? last?.rallyNo;
                console.debug('[Playground] Rallies loaded:', normalized.length, 'Last rally ID:', lastId);
              } catch {}

              setRallies(normalized);
              try {
                const ids = normalized.map(r => (r?.rally_id ?? r?.RallyID ?? r?.id ?? r?.number ?? r?.rallyNo)).filter(v => v != null);
                console.debug('[Playground] Rally IDs loaded:', `[${ids.join(',')}]`);
              } catch {}
              // Do not auto-select rallies; default to 'None' per requirement
              setFirstRally('none');
              setSecondRally('none');
            } else {
              setRallies([]);
              setFirstRally('none');
              setSecondRally('none');
            }
            
            // 3. Set match statistics
            setMatchStats(summaryData.match_stats || summaryData);
          }
          
        } catch (parseError) {
          console.error('Error parsing JSON:', parseError);
          throw new Error('Invalid JSON in summary file');
        }
        
      } catch (err) {
        console.error('Error loading video data:', err);
        if (isMounted) {
          setRallies([]);
          setMatchStats(null);
          setFirstRally('none');
          setSecondRally('none');
          setCurrentRallyId(null);
        }
      }
    };
    
    fetchVideoData();
    
    return () => {
      isMounted = false;
    };
  }, [selectedVideo]); // Only depend on selectedVideo


  // Reset analytics view when video changes
  useEffect(() => {
    setAnalyticsView(null);
    setWinStats(null);
    setWinPhaseStats(null);
    setLlmPhaseStats(null);
    setForceOverallWinOnly(false);
  }, [selectedVideo]);

  // Load persisted coach feedbacks for the selected video (CreateFeedback parity)
  useEffect(() => {
    let isMounted = true;
    const run = async () => {
      try {
        try { console.debug('[PG] FeedbackLoad effect start. selectedVideo:', selectedVideo, 'optionsLen:', allVideoOptions.length); } catch {}
        if (!selectedVideo || selectedVideo === 'none') {
          if (isMounted) dispatch(setStandaloneFeedbacks([]));
          return;
        }
        const jwtToken = (() => { try { return localStorage.getItem('BQS_TOKEN'); } catch { return null; } })();
        if (!jwtToken) { try { console.warn('[PG] No JWT token; skipping getCoachFeedback'); } catch {} if (isMounted) dispatch(setStandaloneFeedbacks([])); return; }
        const postId = getPostIdForSelected();
        try { console.debug('[PG] FeedbackLoad -> resolved postId:', postId); } catch {}
        if (!postId) { if (isMounted) dispatch(setStandaloneFeedbacks([])); return; }
        const resp = await getCoachFeedback(jwtToken, postId);
        try { console.debug('[PG] GET getCoachFeedback OK. postId:', postId, 'resp keys:', Object.keys(resp||{})); } catch {}
        const apiFeedbacks = resp?.data?.feedbacks || resp?.data || [];
        const arr = Array.isArray(apiFeedbacks) ? apiFeedbacks : [];
        const mapped = arr.map((a, idx) => ({
          _id: a?._id || `${Date.now()}-${idx}`,
          timeRange: a?.timeRange || { startTime: Number(a?.timeSec) || 0, endTime: Number(a?.timeSec) || 0 },
          markerDetails: { coordinates: a?.markerDetails?.coordinates || { x1: 0, y1: 0, x2: 0, y2: 0 } },
          comments: Array.isArray(a?.comments) ? a.comments.map(c => ({ body: c?.body, metaData: c?.metaData })) : [],
        }));
        if (isMounted) dispatch(setStandaloneFeedbacks(mapped));
      } catch (e) {
        const status = e?.response?.status || e?.status;
        try { console.warn('[PG] GET getCoachFeedback failed:', status, e?.message || e); } catch {}
        if (status === 404) { if (isMounted) dispatch(setStandaloneFeedbacks([])); return; }
        if (isMounted) dispatch(setStandaloneFeedbacks([]));
      }
    };
    run();
    return () => { isMounted = false; };
  }, [dispatch, selectedVideo, allVideoOptions.length]);

  // When rallies are loaded for a selected video, optionally auto-show visuals (do NOT auto-enable occupancy)
  useEffect(() => {
    try {
      if (!selectedVideo || selectedVideo === 'none') return;
      if (autoInitRightPanel) return;
      if (!Array.isArray(rallies) || rallies.length === 0) return;

      const getId = (r) => r?.rally_id ?? r?.RallyID ?? r?.id ?? r?.number ?? r?.rallyNo;
      const ids = rallies.map(r => Number(getId(r))).filter(Number.isFinite);
      if (!ids.length) return;
      let first = Math.min(...ids);
      let last = Math.max(...ids);
      // If trackingData is already available, merge its RallyIDs as well
      try {
        if (Array.isArray(trackingData) && trackingData.length) {
          const csvIds = trackingData.map(d => Number(d?.RallyID)).filter(Number.isFinite);
          if (csvIds.length) {
            first = Math.min(first, ...csvIds);
            last = Math.max(last, ...csvIds);
          }
        }
      } catch {}
      // Debug: confirm auto-init selection
      try { console.log('[AutoInit] Selected video:', selectedVideo, 'first/last rally IDs:', first, last); } catch {}

      setFetchedRallyIds([first, last]);
      setFetchedCheckboxes(prev => ({
        ...prev,
        heatmap: true,
        occupancy: false,
        cumulative: true,
      }));
      setCompareClicked(true);
      setAutoInitRightPanel(true);
    } catch {}
  }, [selectedVideo, rallies, autoInitRightPanel]);

  // If trackingData arrives later, adjust first/last rally IDs to include CSV range as well (only if user hasn't changed selection)
  useEffect(() => {
    try {
      if (!selectedVideo || selectedVideo === 'none') return;
      if (!Array.isArray(fetchedRallyIds) || fetchedRallyIds.length < 2) return;
      if (!Array.isArray(trackingData) || trackingData.length === 0) return;
      if (hasUserAction) return; // don't override user's manual selection

      const [curFirst, curLast] = fetchedRallyIds;
      const csvIds = trackingData.map(d => Number(d?.RallyID)).filter(Number.isFinite);
      if (!csvIds.length) return;
      const newFirst = Math.min(curFirst, ...csvIds);
      const newLast = Math.max(curLast, ...csvIds);
      if (newFirst !== curFirst || newLast !== curLast) {
        try { console.log('[AutoInit CSV merge] Adjusted first/last rally IDs:', newFirst, newLast); } catch {}
        setFetchedRallyIds([newFirst, newLast]);
      }
    } catch {}
  }, [selectedVideo, trackingData]);

  // Ensure default playback speed is 0.5x when the video is (re)loaded
  useEffect(() => {
    const el = videoRef?.current;
    const player = playerRef?.current;
    const setNativeRate = () => { try { if (el) el.playbackRate = 0.5; } catch {} };
    // Native video element
    if (el) {
      setNativeRate();
      const onMeta = () => setNativeRate();
      el.addEventListener('loadedmetadata', onMeta);
      // Cleanup
      return () => {
        try { el.removeEventListener('loadedmetadata', onMeta); } catch {}
      };
    }
    // video.js player fallback
    if (player && typeof player.playbackRate === 'function') {
      try { player.playbackRate(0.5); } catch {}
    }
    return undefined;
  }, [selectedVideo]);

  // Hard reset dependent UI/state when a new video is selected
  useEffect(() => {
    // Reset toggles and UI bits
    setCheckboxes({ occupancy: false, tracking: false, cumulative: false, heatmap: false, coach: false });
    setFetchedCheckboxes({ occupancy: false, tracking: false, cumulative: false, heatmap: false, coach: false });
    setFetchedRallyIds([]);
    setFirstRally('none');
    setSecondRally('none');
    setCurrentRallyId(null);
    setHasUserAction(false);
    setLegendVisible(false);
    setStrokeWidth(4);
    setChat([]);
    setInput('');
    setShowAnalytics(false);
    setRallyApiData(null);
    setRallyApiError(null);
    setRallyApiLoading(false);
    setTrackingData(null);
    setHitsData(null);
    setTrackingLoading(false);
    setTrackingError(null);
    setVideoSeekTime(0);
    setAutoInitRightPanel(false);

    // Reset video position if possible
    try {
      const el = videoRef?.current;
      if (el && typeof el.currentTime === 'number') {
        try { el.pause(); } catch {}
        el.currentTime = 0;
        try { el.playbackRate = 0.5; } catch {}
      }
      const player = playerRef?.current;
      if (player && typeof player.currentTime === 'function') {
        try { player.pause(); } catch {}
        player.currentTime(0);
        try { if (typeof player.playbackRate === 'function') player.playbackRate(0.5); } catch {}
      }
    } catch {}

    // Scroll right response panel to top
    try {
      if (rightScrollRef?.current) {
        rightScrollRef.current.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      }
    } catch {}
  }, [selectedVideo]);

  // Fetch rally details from API when a rally is selected or detected
  useEffect(() => {
    let isMounted = true;
    const fetchRallyDetails = async () => {
      setRallyApiError(null);
      setRallyApiData(null);
      if (!selectedVideo || selectedVideo === 'none' || !currentRallyId) return;
      try {
        setRallyApiLoading(true);
        const userId = (() => {
          try {
            const authed = localStorage.getItem('BQS__ID') || localStorage.getItem('userId');
            if (authed) return String(authed);
            const key = sessionStorage.getItem('PG_TRIAL_PHONE_KEY') || '';
            const cc = localStorage.getItem('PRESIGN_CC') || '';
            const pn = localStorage.getItem('PRESIGN_PHONE') || '';
            const composed = (cc && pn) ? `${cc}${pn}` : '';
            return String(key || composed || 'explore-user');
          } catch { return 'explore-user'; }
        })();
        const requestData = {
          video_name: selectedVideo,
          rally_ids: [Number(currentRallyId)].filter(Number.isFinite),
          query: `details for rally ${currentRallyId}`,
          include_raw_data: true,
          user_id: userId,
        };
        const resp = await analyzeRally(requestData);
        if (!isMounted) return;
        // Try common shapes to extract a single rally object
        const apiRally = (
          resp?.search_results?.rallies?.[0] ||
          resp?.search_results?.rally_summaries?.[0] ||
          resp?.rallies?.[0] ||
          resp?.rally ||
          null
        );
        setRallyApiData(apiRally || null);
      } catch (err) {
        if (isMounted) setRallyApiError(err?.message || 'Failed to fetch rally data');
      } finally {
        if (isMounted) setRallyApiLoading(false);
      }
    };
    fetchRallyDetails();
    return () => { isMounted = false; };
  }, [selectedVideo, currentRallyId]);

  // Seek the video to the start of a given rally (uses stitched_time.stitched_start_s when available)
  const seekToRally = (rallyId) => {
    try {
      if (!rallyId) return;
      try { ReactGA.event({ category: 'Playground', action: 'seek_to_rally', label: String(rallyId) }); } catch {}
      const selectedRally = rallies?.find(rally => {
        const rid = rally?.rally_id ?? rally?.RallyID ?? rally?.id ?? rally?.number ?? rally?.rallyNo;
        return String(rid) === String(rallyId);
      });
      if (!selectedRally) return;
      const rawStartTime = selectedRally?.stitched_time?.stitched_start_s ?? 0;
      const startTime = Math.max(0, (Number(rawStartTime) || 0) - 1);

      // Try native video element first
      const el = videoRef?.current;
      const player = playerRef?.current;
      if (player && typeof player.currentTime === 'function') {
        const doSeek = () => {
          try {
            try { player.pause(); } catch {}
            player.currentTime(startTime);
            try { player.play(); } catch {}
          } catch (e) {
            console.error('video.js seek failed:', e);
          }
        };

        if (typeof player.readyState === 'function' ? player.readyState() >= 1 : true) doSeek();
        else if (typeof player.one === 'function') player.one('loadedmetadata', doSeek);
        else setTimeout(doSeek, 100);
      }
    } catch (error) {
      console.error('seekToRally error:', error);
    }
  };

  // Seek to rally start, briefly play, then pause (for dual selection UX)
  const seekAndPauseAtRallyStart = (rallyId) => {
    try {
      if (!rallyId) return;
      const selectedRally = Array.isArray(rallies)
        ? rallies.find(rally => {
            const rid = rally?.rally_id ?? rally?.RallyID ?? rally?.id ?? rally?.number ?? rally?.rallyNo;
            return String(rid) === String(rallyId);
          })
        : null;
      if (!selectedRally) return;

      const rawStartTime = (
        selectedRally?.stitched_time?.stitched_start_s ??
        selectedRally?.start_time_s ??
        selectedRally?.start ??
        selectedRally?.start_s
      );
      const startTime = Number(rawStartTime) || 0;

      // video.js player path
      const player = playerRef?.current;
      if (player && typeof player.currentTime === 'function') {
        const doSeek = () => {
          try {
            try { player.pause(); } catch {}
            player.currentTime(startTime);
            try { player.play(); } catch {}
            setTimeout(() => { try { player.pause(); } catch {} }, 80);
          } catch (e) {
            console.error('video.js seek/play/pause failed:', e);
          }
        };
        if (typeof player.readyState === 'function' ? player.readyState() >= 1 : true) doSeek();
        else if (typeof player.one === 'function') player.one('loadedmetadata', doSeek);
        else setTimeout(doSeek, 100);
      }
    } catch (error) {
      console.error('seekAndPauseAtRallyStart error:', error);
    }
  };

  // Compute start/end times for a rally ID
  const getRallyTimes = (id) => {
    // Prefer canonical JSON (`matchStats.rallies`) for accurate start/end, then fallback to `rallies`
    const jsonArr = Array.isArray(matchStats?.rallies) ? matchStats.rallies : [];
    const stateArr = Array.isArray(rallies) ? rallies : [];
    const arr = jsonArr.length ? jsonArr : stateArr;
    const idOf = (x) => x?.rally_id ?? x?.RallyID ?? x?.id ?? x?.number ?? x?.rallyNo;
    let r = Array.isArray(arr)
      ? arr.find(x => String(idOf(x)) === String(id))
      : null;
    if (!r && Array.isArray(arr)) {
      // Fallback: if id looks like a number and within range, pick nth rally (1-indexed common in UIs)
      const n = Number(id);
      if (Number.isInteger(n) && n >= 1 && n <= arr.length) {
        r = arr[n - 1];
        try { console.debug('[Rally] getRallyTimes: using index fallback', { id, chosenIndex: n - 1, chosenId: idOf(r) }); } catch {}
      }
    }
    if (!r) {
      try { console.debug('[Rally] getRallyTimes: rally not found in JSON/state', { id }); } catch {}
      return null;
    }
    const start = (
      r?.stitched_time?.stitched_start_s ?? r?.stitched_start_s ??
      r?.start_time_s ?? r?.start ?? r?.start_s ?? r?.rally_start_s ?? 0
    );
    let end = (
      r?.stitched_time?.stitched_end_s ?? r?.stitched_end_s ??
      r?.end_time_s ?? r?.end ?? r?.end_s ?? r?.rally_end_s
    );
    if (end == null) {
      const dur = r?.duration ?? r?.duration_s ?? r?.rally_duration_s ?? r?.duration_secs ?? r?.duration_sec;
      if (dur != null) end = Number(start) + Number(dur);
    }
    // Final fallback: if still missing or equal, assume a short 3s clip
    if (end == null || Number(end) === Number(start)) {
      try { console.debug('[Rally] getRallyTimes: missing or zero duration, applying fallback', { id, start, end }); } catch {}
      end = Number(start) + 3;
    }
    const s = Math.max(0, Number(start) || 0);
    const e = Math.max(s, Number(end) || s);
    return { start: s, end: e };
  };

  // Clear any previous end guard listeners
  const clearEndGuard = () => {
    try { if (typeof endGuardCleanupRef.current === 'function') endGuardCleanupRef.current(); } catch {}
    endGuardCleanupRef.current = null;
  };

  // Play a single rally segment and pause exactly at its end
  // opts.forceChain: when true, onEnded callback will be invoked regardless of AUTO_CHAIN_RALLIES
  const playRallySegment = (rallyId, onEnded, opts = { forceChain: false }) => {
    const times = getRallyTimes(rallyId);
    if (!times) return;
    const { start, end } = times;
    const epsilon = 0.02; // precise end guard
    let endedFired = false;

    clearEndGuard();

    // Choose active player path: prefer video.js if present; else native <video>
    const player = playerRef?.current;
    const useVideoJs = player && typeof player.currentTime === 'function';
    if (useVideoJs) {
      const doStart = () => {
        try {
          try { player.pause(); } catch {}
          player.currentTime(start);
          const startPlay = () => { try { player.play(); } catch {} };
          try {
            if (typeof player.one === 'function') player.one('seeked', startPlay);
            else setTimeout(startPlay, 50);
          } catch { setTimeout(startPlay, 50); }
          try { console.debug('[Rally] play start (video.js):', { rallyId, start, end }); } catch {}
          try { setCurrentRallyId(rallyId); } catch {}
        } catch {}
      };
      if (typeof player.readyState === 'function' ? player.readyState() >= 1 : true) doStart();
      else if (typeof player.one === 'function') player.one('loadedmetadata', doStart);
      else setTimeout(doStart, 100);

      const onTime = () => {
        try {
          const t = Number(typeof player.currentTime === 'function' ? player.currentTime() : NaN);
          if (Number.isFinite(t) && t >= end - epsilon) {
            try { player.pause(); } catch {}
            try { if (typeof player.currentTime === 'function') player.currentTime(end); } catch {}
            clearEndGuard();
            try { console.debug('[Rally] end detected by timeupdate (video.js):', { rallyId, t, end }); } catch {}
            if (!endedFired) {
              endedFired = true;
              if (((opts && opts.forceChain) || AUTO_CHAIN_RALLIES) && typeof onEnded === 'function') onEnded();
            }
          }
        } catch {}
      };
      const onEndedEvt = () => {
        try { player.pause(); } catch {}
        try { if (typeof player.currentTime === 'function') player.currentTime(end); } catch {}
        clearEndGuard();
        try { console.debug('[Rally] end detected by ended event (video.js):', { rallyId, end }); } catch {}
        if (!endedFired) {
          endedFired = true;
          if (((opts && opts.forceChain) || AUTO_CHAIN_RALLIES) && typeof onEnded === 'function') onEnded();
        }
      };
      // rAF fallback for precise boundary
      let rafId = null;
      const tick = () => {
        try {
          const t = Number(typeof player.currentTime === 'function' ? player.currentTime() : NaN);
          if (Number.isFinite(t) && t >= end - epsilon) {
            try { player.pause(); } catch {}
            try { if (typeof player.currentTime === 'function') player.currentTime(end); } catch {}
            clearEndGuard();
            if (!endedFired) {
              endedFired = true;
              if (((opts && opts.forceChain) || AUTO_CHAIN_RALLIES) && typeof onEnded === 'function') onEnded();
            }
            return;
          }
        } catch {}
        rafId = window.requestAnimationFrame(tick);
      };
      try { player.on('timeupdate', onTime); } catch {}
      try { player.on('ended', onEndedEvt); } catch {}
      rafId = window.requestAnimationFrame(tick);
      endGuardCleanupRef.current = () => {
        try { player.off('timeupdate', onTime); } catch {}
        try { player.off('ended', onEndedEvt); } catch {}
        try { if (rafId) window.cancelAnimationFrame(rafId); } catch {}
      };
      return;
    }

    const el = videoRef?.current;
    if (el && typeof el.currentTime === 'number') {
      const doStart = () => {
        try {
          try { el.pause(); } catch {}
          el.currentTime = start;
          const startPlay = () => { try { el.play().catch(() => {}); } catch {} };
          try { el.addEventListener('seeked', startPlay, { once: true }); } catch { setTimeout(startPlay, 50); }
          try { console.debug('[Rally] play start (native):', { rallyId, start, end }); } catch {}
          try { setCurrentRallyId(rallyId); } catch {}
        } catch {}
      };
      if (el.readyState >= 1) doStart(); else el.addEventListener('loadedmetadata', doStart, { once: true });

      const onTime = () => {
        try {
          if (el.currentTime >= end - epsilon) {
            try { el.pause(); } catch {}
            try { el.currentTime = end; } catch {}
            clearEndGuard();
            try { console.debug('[Rally] end detected by timeupdate (native):', { rallyId, t: el.currentTime, end }); } catch {}
            if (!endedFired) {
              endedFired = true;
              if (((opts && opts.forceChain) || AUTO_CHAIN_RALLIES) && typeof onEnded === 'function') onEnded();
            }
          }
        } catch {}
      };
      const onEndedEvt = () => {
        try { el.pause(); } catch {}
        try { el.currentTime = end; } catch {}
        clearEndGuard();
        try { console.debug('[Rally] end detected by ended event (native):', { rallyId, end }); } catch {}
        if (!endedFired) {
          endedFired = true;
          if (((opts && opts.forceChain) || AUTO_CHAIN_RALLIES) && typeof onEnded === 'function') onEnded();
        }
      };
      // rAF fallback for precise boundary
      let rafId = null;
      const tick = () => {
        try {
          if (el.currentTime >= end - epsilon) {
            try { el.pause(); } catch {}
            try { el.currentTime = end; } catch {}
            clearEndGuard();
            if (!endedFired) {
              endedFired = true;
              if (((opts && opts.forceChain) || AUTO_CHAIN_RALLIES) && typeof onEnded === 'function') onEnded();
            }
            return;
          }
        } catch {}
        rafId = window.requestAnimationFrame(tick);
      };
      el.addEventListener('timeupdate', onTime);
      el.addEventListener('ended', onEndedEvt);
      rafId = window.requestAnimationFrame(tick);
      endGuardCleanupRef.current = () => {
        try { el.removeEventListener('timeupdate', onTime); } catch {}
        try { el.removeEventListener('ended', onEndedEvt); } catch {}
        try { if (rafId) window.cancelAnimationFrame(rafId); } catch {}
      };
    }
  };

  // Play both selected rallies back-to-back and pause after the second ends
  const playSelectedRalliesSequentially = () => {
    const isValidId = (id) => !(id === null || id === undefined || id === 'none' || id === 'undefined' || String(id).trim() === '');
    if (!isValidId(firstRally) || !isValidId(secondRally)) return;
    const t1 = getRallyTimes(firstRally);
    const t2 = getRallyTimes(secondRally);
    if (!t1 || !t2) {
      try { console.debug('[Rally] Cannot start sequence; missing times', { firstRally, t1, secondRally, t2, jsonCount: Array.isArray(matchStats?.rallies) ? matchStats.rallies.length : 0 }); } catch {}
      return;
    }
    try { console.debug('[Rally] Starting sequence with times', { firstRally, t1, secondRally, t2 }); } catch {}
    chainingRef.current = true;
    playRallySegment(firstRally, () => {
      // slight delay to allow player state to settle
      setTimeout(() => {
        // If both selections are the same, just stop after the first
        if (String(firstRally) === String(secondRally)) {
          chainingRef.current = false;
          return;
        }
        playRallySegment(secondRally, () => {
          chainingRef.current = false;
        }, { forceChain: true });
      }, 120);
    }, { forceChain: true });
  };

  // Trigger when both rally selections are valid
  useEffect(() => {
    const isValidId = (id) => !(id === null || id === undefined || id === 'none' || id === 'undefined' || String(id).trim() === '');
    const jsonReady = Array.isArray(matchStats?.rallies) && matchStats.rallies.length > 0;
    if (AUTO_CHAIN_RALLIES && isValidId(firstRally) && isValidId(secondRally) && jsonReady) {
      if (chainingRef.current) return; // avoid re-entry while a sequence is running
      playSelectedRalliesSequentially();
    } else {
      clearEndGuard();
    }
    return () => {
      clearEndGuard();
      chainingRef.current = false;
    };
  }, [firstRally, secondRally, matchStats?.rallies]);

  // Play an array of rally IDs sequentially, then stop.
  // Options:
  //   - sortAscending: when true (default), sort numerically ascending; when false, preserve provided order
  // After finishing all, the video remains paused at the last rally end; user must click Play to continue.
  const playRalliesInOrder = (ids, opts = { sortAscending: false }) => {
    try {
      const toNum = (v) => {
        const m = String(v).match(/\d+/);
        return m ? Number(m[0]) : Number(v);
      };
      const raw = Array.isArray(ids) ? ids : [];
      const valid = raw
        .map(x => (x == null ? null : String(x).trim()))
        .filter(s => s && s !== 'none');
      // Do not expand to ranges; only dedupe while preserving order if sortAscending is false
      const dedupPreserve = (arr) => {
        const seen = new Set();
        const out = [];
        for (const v of arr) { if (!seen.has(v)) { seen.add(v); out.push(v); } }
        return out;
      };
      const cleaned = opts?.sortAscending === false ? dedupPreserve(valid) : Array.from(new Set(valid)).sort((a, b) => toNum(a) - toNum(b));
      if (!cleaned.length) return;
      chainingRef.current = true;
      let i = 0;
      const next = () => {
        try {
          if (i >= cleaned.length) {
            try { console.debug('[Rally] Sequence complete.'); } catch {}
            chainingRef.current = false;
            return;
          }
          const id = cleaned[i++];
          const times = getRallyTimes(id);
          if (!times || !Number.isFinite(times.start) || !Number.isFinite(times.end)) {
            try { console.warn('[Rally] Skipping ID with missing times:', id); } catch {}
            // Skip invalid and continue
            setTimeout(next, 0);
            return;
          }
          const durMs = (() => {
            const d = Math.max(0, Number(times.end) - Number(times.start));
            // Lower bound 3.5s, upper bound 30s, add a small buffer
            return Math.min(30000, Math.max(3500, (d + 1.0) * 1000)) + 400;
          })();
          let endedLocal = false;
          let watchdogId = null;
          const clearWatchdog = () => { if (watchdogId) { try { clearTimeout(watchdogId); } catch {} watchdogId = null; } };
          const onEnd = () => {
            if (endedLocal) return;
            endedLocal = true;
            clearWatchdog();
            // Chain to next
            next();
          };
          // Watchdog in case ended/timeupdate/rAF does not fire (browser quirk)
          watchdogId = setTimeout(() => {
            if (endedLocal) return;
            try { console.warn('[Rally] Watchdog advancing sequence due to timeout for ID:', id, times); } catch {}
            try { clearEndGuard(); } catch {}
            onEnd();
          }, durMs);
          try { console.debug('[Rally] Playing ID in sequence:', id, times); } catch {}
          playRallySegment(id, onEnd, { forceChain: true });
        } catch (e) {
          try { console.warn('[Rally] Error during sequence step; advancing.', e); } catch {}
          setTimeout(next, 0);
        }
      };
      next();
    } catch {}
  };

  // Convenience: play exactly the provided rally IDs in the given order (no sorting)
  const playExactRallies = (ids) => playRalliesInOrder(ids, { sortAscending: false });

  // Expose sequence player for integration (e.g., from chat or dev console)
  useEffect(() => {
    try {
      window.Playground_playRalliesInOrder = playRalliesInOrder;
      window.Playground_playExactRallies = playExactRallies;
    } catch {}
    return () => {
      try {
        delete window.Playground_playRalliesInOrder;
        delete window.Playground_playExactRallies;
      } catch {}
    };
  }, []);

  // Find a rally object by an arbitrary ID across known key variants
  const findRallyDetails = (id) => {
    if (id === null || id === undefined || id === 'none' || id === 'undefined' || String(id).trim() === '') return null;
    // Prefer normalized rallies from state; fallback to matchStats.rallies
    const arr = (Array.isArray(rallies) && rallies.length)
      ? rallies
      : (Array.isArray(matchStats?.rallies) ? matchStats.rallies : []);
    if (!Array.isArray(arr)) return null;
    const target = String(id);
    return arr.find(r => {
      const rid = r?.rally_id ?? r?.RallyID ?? r?.id ?? r?.number ?? r?.rallyNo;
      return String(rid) === target;
    }) || null;
  };

  // Pause video when the selected rally ends
  useEffect(() => {
    const selected = findRallyDetails(currentRallyId);
    const endTime = Number(selected?.stitched_time?.stitched_end_s);
    const epsilon = 0.05; // small buffer to avoid overshoot issues

    // If no rally is selected or end time is invalid, do nothing
    if (!currentRallyId || !Number.isFinite(endTime)) {
      return;
    }

    const el = videoRef?.current;
    const player = playerRef?.current;
    let disposed = false;
    let detached = false;

    const detach = () => {
      if (detached) return;
      detached = true;
      try { if (el && typeof el.removeEventListener === 'function') el.removeEventListener('timeupdate', pauseNativeIfEnded); } catch {}
      try { if (player && typeof player.off === 'function') player.off('timeupdate', pauseVideoJsIfEnded); } catch {}
    };

    const pauseNativeIfEnded = () => {
      try {
        if (!el || disposed) return;
        if (typeof el.currentTime === 'number' && el.currentTime >= endTime - epsilon) {
          try { el.pause(); } catch {}
          try { el.currentTime = endTime; } catch {}
          // Detach guards so user can resume playback beyond rally end
          detach();
        }
      } catch {}
    };

    const pauseVideoJsIfEnded = () => {
      try {
        if (!player || disposed) return;
        const t = typeof player.currentTime === 'function' ? Number(player.currentTime()) : NaN;
        if (Number.isFinite(t) && t >= endTime - epsilon) {
          try { player.pause(); } catch {}
          try { if (typeof player.currentTime === 'function') player.currentTime(endTime); } catch {}
          // Detach guards so user can resume playback beyond rally end
          detach();
        }
      } catch {}
    };

    // Attach listeners
    if (el && typeof el.addEventListener === 'function') {
      try { el.addEventListener('timeupdate', pauseNativeIfEnded); } catch {}
    }
    if (player && typeof player.on === 'function') {
      try { player.on('timeupdate', pauseVideoJsIfEnded); } catch {}
    }

    // Immediate check in case we're already past the end
    pauseNativeIfEnded();
    pauseVideoJsIfEnded();

    // Cleanup listeners
    return () => {
      disposed = true;
      detach();
    };
  }, [currentRallyId, rallies, matchStats]);

  // Extract rally IDs from a freeform text (markdown or plain), e.g.,
  // "Rally 12", "shortest rally: 5", "best rally is 8"
  const extractRallyIdsFromText = (text) => {
    if (!text) return [];
    try {
      const s = String(text);
      const found = new Set();
      // Pattern 1: explicit "Rally <n>"
      for (const m of s.matchAll(/rally\s*(\d+)/ig)) {
        const n = Number(m[1]);
        if (Number.isFinite(n)) found.add(n);
      }
      // Pattern 2: keyword-based near-number (shortest/longest/best/worst) within small window
      for (const m of s.matchAll(/\b(shortest|longest|best|worst)[^\d\n]{0,20}(\d{1,4})\b/ig)) {
        const n = Number(m[2]);
        if (Number.isFinite(n)) found.add(n);
      }
      // Pattern 3: explicit link forms like (rally://12) already render clickable, but capture number as well
      for (const m of s.matchAll(/rally:\/\/(\d{1,4})/ig)) {
        const n = Number(m[1]);
        if (Number.isFinite(n)) found.add(n);
      }
      // Validate against available rally IDs from summary to avoid picking non-rally numbers (like percentages)
      const validIds = new Set(
        (Array.isArray(rallies) ? rallies : []).map(r => Number(r?.rally_id ?? r?.RallyID ?? r?.id ?? r?.number ?? r?.rallyNo)).filter(Number.isFinite)
      );
      return Array.from(found).filter(n => validIds.has(n));
    } catch {
      return [];
    }
  };

  // Handle chat question
  const handleQuestion = async (q) => {
    // Enforce trial question limit
    if (trialMode && trialChatLocked) {
      setTrialExpired(true);
      return;
    }
    if (trialMode) {
      const next = (trialAskCount || 0) + 1;
      setTrialAskCount(next);
      try { sessionStorage.setItem('PG_TRIAL_ASK_COUNT', String(next)); } catch {}
      if (next > TRIAL_ASK_LIMIT) {
        setTrialChatLocked(true);
        setTrialExpired(true);
        return;
      }
      if (next === TRIAL_ASK_LIMIT) {
        // Allow this question, but lock further ones after response
        setTimeout(() => setTrialChatLocked(true), 0);
      }
    }
    // Check if video is selected
    if (selectedVideo === 'none') {
      setChat((prev) => [...prev, { sender: 'user', text: q }]);
      setChat((prev) => [...prev, { sender: 'bot', text: 'Please select a video first before asking questions.' }]);
      setInput('');
      return;
    }

    setHasUserAction(true);
    setChat((prev) => [...prev, { sender: 'user', text: q }]);
    // Detect intents from quick tags or free-form queries
    const isTrackingIntent = /\b(player\s*tracking|tracking data|movement\s*(?:trail|path)|trajectory)\b/i.test(q);
    const isHeatmapIntent = /\b(heat\s*map|heatmap|player\s*moving\s*heat\s*map|occupancy\s*heat\s*map)\b/i.test(q);
    // Intent: user asks why a player lost the match -> show only overall win percentage
    const isWhyLoseIntent = /\bwhy\b[^?]*\bplayer\b[^?]*\b(lose|lost)\b[^?]*\bmatch\b/i.test(q);
    // Treat both 'cumulative' and common misspelling 'cummulative', and generic 'range' mentions as Range intent
    const isCumulativeStatsIntent = /\b(cu+mulative(?:\s*stats?)?|show\s*me\s*cu+mulative\s*stats?)\b/i.test(q);
    const isRangeIntent = /\b(range|rally\s*range|range\s*analysis)\b/i.test(q);
    const isRangeOrCumulative = isCumulativeStatsIntent || isRangeIntent;
    // If the question itself includes phase percentages, parse and display immediately
    let hadFromUser = false;
    try {
      const fromUser = parsePhaseWinPercentages(null, q);
      if (fromUser && fromUser.length) {
        hadFromUser = true;
        setAnalyticsView('win_percentage');
        setCurrentRallyId(null);
        setWinPhaseStats(null);
        setLlmPhaseStats(fromUser);
        // If user provided phase-wise percentages, prefer showing phase chart unless pinned overall-only
        if (!isWhyLoseIntent) setForceOverallWinOnly(false);
      }
      // Also parse overall A/B win % directly from the question, if present
      const overallFromUser = parseOverallWinPercentages(null, q);
      if (overallFromUser && (Number.isFinite(overallFromUser.pctA) || Number.isFinite(overallFromUser.pctB))) {
        setLlmOverallWin(overallFromUser);
      }
    } catch {}
    setInput('');
    setChatLoading(true);

    // Continue to request/handle response
    try {
      // Prepare request data
      const userId = (() => {
        try {
          const authed = localStorage.getItem('BQS__ID') || localStorage.getItem('userId');
          if (authed) return String(authed);
          const key = sessionStorage.getItem('PG_TRIAL_PHONE_KEY') || '';
          const cc = localStorage.getItem('PRESIGN_CC') || '';
          const pn = localStorage.getItem('PRESIGN_PHONE') || '';
          const composed = (cc && pn) ? `${cc}${pn}` : '';
          return String(key || composed || 'explore-user');
        } catch { return 'explore-user'; }
      })();
      const requestData = {
        video_name: selectedVideo,
        query: q,
        rally_ids: [],
        llm_model: 'gemini',
        include_raw_data: true,
        user_id: userId,
      };

      // Call BFF API
      const response = await analyzeRally(requestData);
      // Prefer markdown from backend when available (check common nesting shapes)
      // We treat `_summary` or `summary_markdown/summary_md/markdown` as markdown for CHAT display.
      // The plain `summary` (without underscore) remains available for right-panel logic elsewhere.
      const getSummaryMarkdown = (res) => {
          try {
            if (!res) return null;
            // Direct keys
            const direct = res._summary || res.summary_markdown || res.summary_md || res.markdown || res.summary;
            if (typeof direct === 'string' && direct.trim()) return direct;
            // Common nests
            const nests = [res.data, res.result, res.search_results, res.answer, res.response, res.payload];
            for (const n of nests) {
              if (!n) continue;
              if (typeof n === 'string' && n.trim()) return n; // sometimes API returns a raw string
              if (typeof n === 'object') {
                const s = n._summary || n.summary_markdown || n.summary_md || n.markdown || n.summary;
                if (typeof s === 'string' && s.trim()) return s;
              }
              if (Array.isArray(n)) {
                for (const item of n) {
                  if (!item) continue;
                  const s2 = item._summary || item.summary_markdown || item.summary_md || item.markdown || item.summary || item.text_md;
                  if (typeof s2 === 'string' && s2.trim()) return s2;
                }
              }
            }
            // If root is array
            if (Array.isArray(res)) {
              for (const it of res) {
                const s3 = it?._summary || it?.summary_markdown || it?.summary_md || it?.markdown || it?.summary;
                if (typeof s3 === 'string' && s3.trim()) return s3;
              }
            }
            return null;
          } catch { return null; }
        };
      const summaryMarkdown = getSummaryMarkdown(response);
      try { console.debug('[Chat] summary_markdown picked:', !!summaryMarkdown); } catch {}
      let responseText = summaryMarkdown ?? (
          response?.Response_text ||
          response?.response_text ||
          response?.search_results?.Response_text ||
          response?.search_results?.response_text ||
          'No specific information found for your query.'
        );
      const hasMeaningfulText = typeof responseText === 'string' && responseText.trim().length > 0 && responseText !== 'No specific information found for your query.';
      if (response && hasMeaningfulText) {
        // Detect if user asked for win percentage
        const lowerQ = `${q} ${responseText}`.toLowerCase();
        const askedWinPct = /win\s*percentage|win\s*%|winning\s*percentage|win\s*rate/.test(lowerQ) || isWhyLoseIntent;
        if (askedWinPct) {
          setAnalyticsView('win_percentage');
          setCurrentRallyId(null); // suppress rally card if showing win %
          const stats = computeWinPercentages();
          setWinStats(stats);
          // For "why did player lose" intent, force overall-only view
          if (isWhyLoseIntent) setForceOverallWinOnly(true);
          // Try to use API-provided phased win percentages
          const apiPhases = parsePhaseWinPercentages(response, responseText);
          if (apiPhases && Array.isArray(apiPhases) && apiPhases.length) {
            setWinPhaseStats(apiPhases);
            setLlmPhaseStats(apiPhases);
            // Phase data present: allow phase view only if not pinned overall-only
            if (!isWhyLoseIntent) setForceOverallWinOnly(false);
          } else {
            setWinPhaseStats(null);
            // Try parsing directly from the response text
            const fromText = parsePhaseWinPercentages(null, responseText);
            if (fromText && fromText.length) {
              setLlmPhaseStats(fromText);
              if (!isWhyLoseIntent) setForceOverallWinOnly(false);
            } else if (!hadFromUser) {
              // Only clear if we didn't already parse from user's message
              setLlmPhaseStats(null);
            }
            // Also parse any overall two-number win % if present
            const apiOverall = parseOverallWinPercentages(response, responseText) || parseOverallWinPercentages(null, responseText);
            if (apiOverall && (Number.isFinite(apiOverall.pctA) || Number.isFinite(apiOverall.pctB))) {
              setLlmOverallWin(apiOverall);
            }
          }
          // Normalize percent formatting in LLM answer for exact match with UI
          responseText = normalizePercentsInText(responseText);
        } else {
          // Even if the user didn't explicitly ask, if the LLM text contains phase percentages, show the card with those exact values
          const fromText = parsePhaseWinPercentages(null, responseText);
          if (fromText && fromText.length) {
            setAnalyticsView('win_percentage');
            setCurrentRallyId(null);
            setWinPhaseStats(null);
            setLlmPhaseStats(fromText);
            if (!isWhyLoseIntent) setForceOverallWinOnly(false);
            // Also parse any overall two-number win % if present
            const apiOverall = parseOverallWinPercentages(response, responseText) || parseOverallWinPercentages(null, responseText);
            if (apiOverall && (Number.isFinite(apiOverall.pctA) || Number.isFinite(apiOverall.pctB))) {
              setLlmOverallWin(apiOverall);
            }
            responseText = normalizePercentsInText(responseText);
          } else if (!hadFromUser) {
            // Only reset if we didn't already capture from user's question
            setAnalyticsView(null);
            setWinPhaseStats(null);
            setLlmPhaseStats(null);
            setLlmOverallWin(null);
          }
        }
        // Transform any 'Rally N' or 'Rally A-B' mentions into clickable links in markdown
        const toLinkedMarkdown = (md) => {
          if (!md || typeof md !== 'string') return md;
          let placeholders = [];
          // Range forms: "Rally 5-9", "Rally 5 – 9", "Rally 5 to 9"
          const rangeRegexes = [
            /Rally\s+(\d+)\s*[–—-]\s*(\d+)/gi,
            /Rally\s+(\d+)\s+to\s+(\d+)/gi
          ];
          let tmp = md;
          rangeRegexes.forEach((re) => {
            tmp = tmp.replace(re, (_, a, b) => {
              const token = `__RANGE_TOKEN_${placeholders.length}__`;
              placeholders.push(`[Rally ${a}-${b}](range://${a}-${b})`);
              return token;
            });
          });
          // Single rally: "Rally 12"
          tmp = tmp.replace(/Rally\s+(\d+)/gi, (_, n) => `[Rally ${n}](rally://${n})`);
          // Restore range tokens
          placeholders.forEach((link, idx) => {
            tmp = tmp.replace(`__RANGE_TOKEN_${idx}__`, link);
          });
          return tmp;
        };

        const linkedMarkdown = toLinkedMarkdown(responseText);
        setChat(prev => [...prev, { sender: 'bot', text: linkedMarkdown }]);
        // Collect rally IDs from both API response and the answer text, then merge/unique
        let foundIds = [];
        const apiIds = Array.isArray(response.search_results?.rally_ids)
          ? response.search_results.rally_ids.map(Number).filter(Number.isFinite)
          : [];
        const textIds = extractRallyIdsFromText(responseText);
        foundIds = Array.from(new Set([...(apiIds || []), ...(textIds || [])]));
        try { console.log('[Chat] Parsed rally IDs (api+text):', foundIds); } catch {}
        if (foundIds.length) {
          if (!askedWinPct) {
            const normalized = foundIds.map(Number).filter(Number.isFinite);
            const unique = Array.from(new Set(normalized));
            // If user asked for Cumulative Stats, force ENTIRE match range and enable ALL cumulative visuals
            if (isRangeOrCumulative) {
              const getId = (r) => r?.rally_id ?? r?.RallyID ?? r?.id ?? r?.number ?? r?.rallyNo;
              const jsonIds = Array.isArray(rallies) ? rallies.map(r => Number(getId(r))).filter(Number.isFinite) : [];
              const csvIds = Array.isArray(trackingData) ? trackingData.map(d => Number(d?.RallyID)).filter(Number.isFinite) : [];
              const all = Array.from(new Set([...jsonIds, ...csvIds])).sort((a,b) => a-b);
              if (all.length >= 2) {
                const first = all[0];
                const last = all[all.length - 1];
                setCompareClicked(true);
                setFetchedRallyIds([first, last]);
                // Enable all visuals cumulatively; data table section (already present) will use this range
                setFetchedCheckboxes(prev => ({ ...prev, tracking: true, heatmap: true, occupancy: true, cumulative: true }));
                setCheckboxes(prev => ({ ...prev, tracking: true, heatmap: true, occupancy: true, cumulative: true }));
                // For cumulative stats, show overall win percentage chart (no phases)
                setAnalyticsView('win_percentage');
                setCurrentRallyId(null);
                setWinPhaseStats(null);
                setLlmPhaseStats(null);
                setForceOverallWinOnly(true);
                try { rightScrollRef?.current?.scrollTo?.({ top: 0, behavior: 'smooth' }); } catch {}
                return; // handled cumulative stats intent
              }
            }
            // If the user asked for Heatmap, show ENTIRE rallies (full match range) regardless of returned IDs
            if (isHeatmapIntent) {
              const getId = (r) => r?.rally_id ?? r?.RallyID ?? r?.id ?? r?.number ?? r?.rallyNo;
              const jsonIds = Array.isArray(rallies) ? rallies.map(r => Number(getId(r))).filter(Number.isFinite) : [];
              const csvIds = Array.isArray(trackingData) ? trackingData.map(d => Number(d?.RallyID)).filter(Number.isFinite) : [];
              const all = Array.from(new Set([...jsonIds, ...csvIds])).sort((a,b) => a-b);
              if (all.length >= 1) {
                const first = all[0];
                const last = all[all.length - 1];
                setCompareClicked(true);
                setFetchedRallyIds([first, last]);
                // Only Heatmap + Cumulative
                setFetchedCheckboxes(prev => ({ ...prev, heatmap: true, tracking: false, occupancy: false, cumulative: true }));
                setCheckboxes(prev => ({ ...prev, heatmap: true, tracking: false, occupancy: false, cumulative: true }));
                try { rightScrollRef?.current?.scrollTo?.({ top: 0, behavior: 'smooth' }); } catch {}
                return; // early exit; we handled heatmap intent fully
              }
            }
            // If the user asked for Tracking, show ENTIRE rallies cumulative trail
            if (isTrackingIntent) {
              const getId = (r) => r?.rally_id ?? r?.RallyID ?? r?.id ?? r?.number ?? r?.rallyNo;
              const jsonIds = Array.isArray(rallies) ? rallies.map(r => Number(getId(r))).filter(Number.isFinite) : [];
              const csvIds = Array.isArray(trackingData) ? trackingData.map(d => Number(d?.RallyID)).filter(Number.isFinite) : [];
              const all = Array.from(new Set([...jsonIds, ...csvIds])).sort((a,b) => a-b);
              if (all.length >= 1) {
                const first = all[0];
                const last = all[all.length - 1];
                setCompareClicked(true);
                setFetchedRallyIds([first, last]);
                // Only Tracking + Cumulative
                setFetchedCheckboxes(prev => ({ ...prev, tracking: true, heatmap: false, occupancy: false, cumulative: true }));
                setCheckboxes(prev => ({ ...prev, tracking: true, heatmap: false, occupancy: false, cumulative: true }));
                try { rightScrollRef?.current?.scrollTo?.({ top: 0, behavior: 'smooth' }); } catch {}
                return; // early exit; handled tracking cumulative intent
              }
            }
            // Always reflect chat-returned rally IDs on the right (up to 4 cards)

            const least = unique.reduce((min, v) => (min == null || v < min ? v : min), null);
            // If Range (cumulative) is selected (live checkbox), do NOT auto-open a single rally card.
            // Otherwise, seek to and show the rally from the response as before.
            if (least != null && !checkboxes?.cumulative) {
              setCurrentRallyId(least);
              seekToRally(least);
            }
            // Reflect selection(s) on the right immediately
            setCompareClicked(true);
            // Allow up to 4 rallies from chat results (e.g., best/worst for both players)
            const finalIds = unique.slice(0, 4);
            try { console.log('[Chat] Setting fetchedRallyIds:', finalIds); } catch {}
            // If Range is active (live checkbox), preserve current range selection (do not clear)
            if (!checkboxes?.cumulative) {
              setFetchedRallyIds(finalIds);
            }
            // Preserve current visualization selections so visuals can render after chat
            // IMPORTANT: Align cumulative to live checkbox unless chat intent explicitly enables range/cumulative
            setFetchedCheckboxes(prev => ({
              ...prev,
              ...checkboxes,
              ...(isTrackingIntent ? { tracking: true } : {}),
              ...(isHeatmapIntent ? { heatmap: true } : {}),
              cumulative: isRangeOrCumulative ? true : (checkboxes?.cumulative ? true : false)
            }));
            if (isTrackingIntent) {
              // Also mirror the live checkbox so UI shows it toggled on
              setCheckboxes(prev => ({ ...prev, tracking: true }));
            }
            if (isHeatmapIntent) {
              setCheckboxes(prev => ({ ...prev, heatmap: true }));
            }
            // Bring the right panel into view for the user
            try { rightScrollRef?.current?.scrollTo?.({ top: 0, behavior: 'smooth' }); } catch {}
          }
        } else if (isTrackingIntent || isHeatmapIntent || isRangeOrCumulative) {
          // If no rally IDs were returned but user asked for tracking, show something sensible
          // Prefer currentRallyId; else pick the smallest available from JSON/CSV
          const getId = (r) => r?.rally_id ?? r?.RallyID ?? r?.id ?? r?.number ?? r?.rallyNo;
          // If cumulative intent, also ensure overall-only win% table is shown
          if (isCumulativeStatsIntent) {
            setAnalyticsView('win_percentage');
            setCurrentRallyId(null);
            setWinPhaseStats(null);
            setLlmPhaseStats(null);
            setForceOverallWinOnly(true);
          }
          const jsonIds = Array.isArray(rallies) ? rallies.map(r => Number(getId(r))).filter(Number.isFinite) : [];
          const csvIds = Array.isArray(trackingData) ? trackingData.map(d => Number(d?.RallyID)).filter(Number.isFinite) : [];
          const all = Array.from(new Set([...jsonIds, ...csvIds])).sort((a,b) => a-b);
          if (isRangeOrCumulative && all.length >= 1) {
            // Show ENTIRE match range with ALL visuals cumulative
            const first = all[0];
            const last = all[all.length - 1];
            setCompareClicked(true);
            setFetchedRallyIds([first, last]);
            setFetchedCheckboxes(prev => ({ ...prev, tracking: true, heatmap: true, occupancy: true, cumulative: true }));
            setCheckboxes(prev => ({ ...prev, tracking: true, heatmap: true, occupancy: true, cumulative: true }));
            try { rightScrollRef?.current?.scrollTo?.({ top: 0, behavior: 'smooth' }); } catch {}
            return;
          }
          if (isHeatmapIntent && all.length >= 1) {
            // Show entire rallies heatmap over full match range [first..last]
            const first = all[0];
            const last = all[all.length - 1];
            setCompareClicked(true);
            setFetchedRallyIds([first, last]);
            // Only Heatmap + Cumulative
            setFetchedCheckboxes(prev => ({ ...prev, heatmap: true, tracking: false, occupancy: false, cumulative: true }));
            setCheckboxes(prev => ({ ...prev, heatmap: true, tracking: false, occupancy: false, cumulative: true }));
            try { rightScrollRef?.current?.scrollTo?.({ top: 0, behavior: 'smooth' }); } catch {}
          } else if (isTrackingIntent && all.length >= 1) {
            // Show entire rallies tracking trail over full match range [first..last]
            const first = all[0];
            const last = all[all.length - 1];
            setCompareClicked(true);
            setFetchedRallyIds([first, last]);
            // Only Tracking + Cumulative
            setFetchedCheckboxes(prev => ({ ...prev, tracking: true, heatmap: false, occupancy: false, cumulative: true }));
            setCheckboxes(prev => ({ ...prev, tracking: true, heatmap: false, occupancy: false, cumulative: true }));
            try { rightScrollRef?.current?.scrollTo?.({ top: 0, behavior: 'smooth' }); } catch {}
          } else {
            const fallback = (currentRallyId != null && String(currentRallyId).trim() !== '' && currentRallyId !== 'none')
              ? Number(currentRallyId) : (all[0] ?? null);
            if (Number.isFinite(fallback)) {
              setCompareClicked(true);
              setFetchedRallyIds([fallback]);
              if (isRangeOrCumulative) {
                // Single rally fallback, still enable all visuals cumulatively
                setFetchedCheckboxes(prev => ({ ...prev, tracking: true, heatmap: true, occupancy: true, cumulative: true }));
                setCheckboxes(prev => ({ ...prev, tracking: true, heatmap: true, occupancy: true, cumulative: true }));
              } else if (isHeatmapIntent) {
                // Only Heatmap (single rally fallback) + Cumulative still ON
                setFetchedCheckboxes(prev => ({ ...prev, heatmap: true, tracking: false, occupancy: false, cumulative: true }));
                setCheckboxes(prev => ({ ...prev, heatmap: true, tracking: false, occupancy: false, cumulative: true }));
              } else if (isTrackingIntent) {
                // Only Tracking (single rally fallback) + Cumulative
                setFetchedCheckboxes(prev => ({ ...prev, tracking: true, heatmap: false, occupancy: false, cumulative: true }));
                setCheckboxes(prev => ({ ...prev, tracking: true, heatmap: false, occupancy: false, cumulative: true }));
              }
              try { rightScrollRef?.current?.scrollTo?.({ top: 0, behavior: 'smooth' }); } catch {}
            }
          }
        }
      } else {
        setChat(prev => [...prev, { sender: 'bot', text: 'Sorry, I could not process your request. Please try again.' }]);
      }
    } catch (error) {
      console.error('BFF API Error:', error);
      setChat((prev) => [...prev, { sender: 'bot', text: 'Sorry, there was an error processing your request. Please try again.' }]);
    } finally {
      setChatLoading(false);
    }
  };

  // Chat input helpers
  const handleInput = (e) => setInput(e.target.value);
  // Handle clicks on special markdown links like rally://12 or range://5-18
  const handleMdLinkClick = (href) => {
    try {
      try { ReactGA.event({ category: 'Playground', action: 'md_link_click', label: href }); } catch {}
      if (!href || typeof href !== 'string') return;
      const openSingle = (id) => {
        const n = Number(id);
        if (!Number.isFinite(n)) return;
        setCompareClicked(true);
        setFetchedRallyIds([n]);
        // Preserve current visual selections; range off for single rally
        setFetchedCheckboxes(prev => ({ ...prev, ...checkboxes, cumulative: false }));
        // Seek video to rally start
        try { seekToRally(n); } catch {}
        try { rightScrollRef?.current?.scrollTo?.({ top: 0, behavior: 'smooth' }); } catch {}
      };
      const openRange = (a, b) => {
        const n1 = Number(a), n2 = Number(b);
        if (!Number.isFinite(n1) || !Number.isFinite(n2)) return;
        const first = Math.min(n1, n2);
        const last = Math.max(n1, n2);
        setCompareClicked(true);
        setFetchedRallyIds([first, last]);
        // Enable cumulative visuals for range analysis
        setFetchedCheckboxes(prev => ({ ...prev, ...checkboxes, cumulative: true, tracking: true, heatmap: true, occupancy: true }));
        setCheckboxes(prev => ({ ...prev, cumulative: true, tracking: true, heatmap: true, occupancy: true }));
        try { rightScrollRef?.current?.scrollTo?.({ top: 0, behavior: 'smooth' }); } catch {}
      };
      if (href.startsWith('rally://')) {
        const id = href.replace('rally://','').trim();
        return openSingle(id);
      }
      if (href.startsWith('range://')) {
        const rest = href.replace('range://','').trim();
        const match = rest.match(/^(\d+)\s*[–—-]\s*(\d+)$/) || rest.match(/^(\d+)\s+to\s+(\d+)$/i);
        if (match) return openRange(match[1], match[2]);
      }
    } catch {}
  };
  const handleSubmit = (e) => {
    e.preventDefault();
    // Gate: trial users from Explore who are not signed in
    try {
      const authed = isAuthed;
      if (!authed && trialMode) {
        try { ReactGA.event({ category: 'Playground', action: 'signup_gate_open' }); } catch {}
        setShowSignupGate(true);
        return;
      }
    } catch {}
    if (!input.trim()) return;
    try { ReactGA.event({ category: 'Playground', action: 'ask_question', label: input.trim() }); } catch {}
    handleQuestion(input.trim());
  };

  const handleCompare = () => {
    try { ReactGA.event({ category: 'Playground', action: 'compare_click' }); } catch {}
    // Do nothing if no rally is selected in either dropdown and no currentRallyId is detected
    const isValidId = (id) => !(id === null || id === undefined || id === 'none' || id === 'undefined' || String(id).trim() === '');
    const dropdownCount = [firstRally, secondRally].filter(isValidId).length;
    const hasAny = dropdownCount > 0 || isValidId(currentRallyId);
    if (!hasAny) return;

    // If cumulative is enabled but only one rally is selected, show dialog and abort
    if (checkboxes.cumulative && dropdownCount === 1) {
      setShowCumDialog(true);
      return;
    }

    setCompareClicked(true);
    setHasUserAction(true);
    // Capture current selections as the fetched set so further dropdown changes won't auto-update UI
    const ids = [firstRally, secondRally].filter(isValidId);
    if (ids.length === 0 && isValidId(currentRallyId)) ids.push(currentRallyId);
    setFetchedRallyIds(ids.slice(0, 2));
    // Capture current checkbox choices for visuals
    setFetchedCheckboxes(prev => ({ ...prev, ...checkboxes }));
    // Build query per selection rules
    let qText = '';
    if (ids.length === 1) {
      qText = `Describe the details of Rally ${ids[0]}`;
    } else if (ids.length === 2) {
      const [a, b] = ids;
      if (checkboxes.cumulative) {
        qText = `Describe the Details from Rally ${a} to Rally ${b}`;
      } else {
        qText = `Compare Rally ${a} and Rally ${b}`;
      }
    }
    if (qText) handleQuestion(qText);
    // Decide which rally to use for seeking: prefer firstRally, else secondRally
    const chosenRallyId = (isValidId(firstRally))
      ? firstRally
      : (isValidId(secondRally) ? secondRally : null);

    if (!isValidId(chosenRallyId)) return; // Nothing to seek to

    // Find the chosen rally and get its start time
    const selectedRally = rallies.find(rally => {
      const rallyId = rally?.rally_id ?? rally?.RallyID ?? rally?.id ?? rally?.number ?? rally?.rallyNo;
      return String(rallyId) === String(chosenRallyId);
    });

    if (!selectedRally) return;

    try {
      const rawStartTime = selectedRally?.stitched_time?.stitched_start_s ?? 0;
      const startTime = Math.max(0, (Number(rawStartTime) || 0) - 1);

      // Try native video element first
      const el = videoRef?.current;
      if (el && typeof el.currentTime === 'number') {
        const doSeekEl = () => {
          try {
            try { el.pause(); } catch {}
            el.currentTime = startTime;
            try { el.play().catch(() => {}); } catch {}
          } catch (e) {
            console.error('Native seek failed:', e);
          }
        };
        if (el.readyState >= 1) doSeekEl(); else el.addEventListener('loadedmetadata', doSeekEl, { once: true });
        return;
      }

      // Fallback to video.js player
      const player = playerRef?.current;
      if (player && typeof player.currentTime === 'function') {
        const doSeek = () => {
          try {
            try { player.pause(); } catch {}
            player.currentTime(startTime);
            try { player.play(); } catch {}
          } catch (e) {
            console.error('video.js seek failed:', e);
          }
        };
        if (typeof player.readyState === 'function' ? player.readyState() >= 1 : true) doSeek();
        else if (typeof player.one === 'function') player.one('loadedmetadata', doSeek);
        else setTimeout(doSeek, 100);
      }
    } catch (error) {
      console.error('seekToRally error:', error);
    }
  };


  // Scroll to top on component mount and prevent browser scroll restoration
  useEffect(() => {
    // Prevent browser's automatic scroll restoration
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
    
    // Multiple approaches to ensure scroll to top
    const scrollToTop = () => {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    };
    
    // Immediate scroll
    scrollToTop();
    
    // Also try after DOM is ready
    const timer1 = setTimeout(scrollToTop, 0);
    const timer2 = setTimeout(scrollToTop, 100);
    const timer3 = setTimeout(scrollToTop, 300);
    
    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
      clearTimeout(timer3);
    };
  }, []);

  // Scroll chat to bottom on new message
  // Ref for chat box
  const chatBoxRef = React.useRef(null);

  // Scroll chatBox to bottom on new message
  React.useEffect(() => {
    if (chatBoxRef.current) {
      chatBoxRef.current.scrollTo({
        top: chatBoxRef.current.scrollHeight,
        behavior: 'smooth'
      });
    }
  }, [chat]);

  // Compute cumulative stats for a rally range [r1..r2] using JSON rally summary data
  const computeCumulativeStats = (r1, r2) => {
    if (!Array.isArray(rallies) || rallies.length === 0) return null;
    const lo = Math.min(Number(r1), Number(r2));
    const hi = Math.max(Number(r1), Number(r2));
    if (!Number.isFinite(lo) || !Number.isFinite(hi)) return null;

    const inRange = rallies.filter(r => {
      const rid = Number(r?.rally_id ?? r?.RallyID ?? r?.id ?? r?.number ?? r?.rallyNo);
      return Number.isFinite(rid) && rid >= lo && rid <= hi;
    });
    if (inRange.length === 0) return { empty: true };

    const sum = {
      totalRallies: inRange.length,
      wins: { A: 0, B: 0 },
      duration: 0,
      score: { A: 0, B: 0 },
      distance: { A: 0, B: 0 },
      hits: { A: 0, B: 0 },
      missingCount: (hi - lo + 1) - inRange.length,
    };

    inRange.forEach(r => {
      const winner = r?.winner;
      if (winner === 'A') { sum.wins.A += 1; sum.score.A += 1; }
      else if (winner === 'B') { sum.wins.B += 1; sum.score.B += 1; }

      const dur = Number(r?.duration_s);
      if (Number.isFinite(dur)) sum.duration += dur;

      const dA = Number(r?.dist_A_m);
      const dB = Number(r?.dist_B_m);
      if (Number.isFinite(dA)) sum.distance.A += dA;
      if (Number.isFinite(dB)) sum.distance.B += dB;

      const hA = Number(r?.hits_count?.A);
      const hB = Number(r?.hits_count?.B);
      if (Number.isFinite(hA)) sum.hits.A += hA;
      if (Number.isFinite(hB)) sum.hits.B += hB;
    });

    return sum;
  };

  // Gating: short-circuit render safely after all hooks
  if (isAuthed && userRole === 'coach' && profileLoading) {
    return (
      <div style={{ padding: '2rem', textAlign: 'center' }}>Loading...</div>
    );
  }

  if (isAuthed && userRole === 'coach' && !hasGenerateAIFeedback) {
    return (
      <AccessRestricted
        onBack={() => { try { window.history.length > 1 ? window.history.back() : (window.location.href = '/'); } catch {} }}
        onRequestAccess={null}
      />
    );
  }

  return (
    <div className={styles.playgroundContainer}>
      {/* Trial randomizing overlay */}
      {trialRandomizing && createPortal(
        <div style={{ position:'fixed', inset:0, backdropFilter:'blur(10px)', background:'radial-gradient(1200px 500px at 10% -10%, rgba(0,177,64,0.08), transparent 60%), radial-gradient(1200px 500px at 110% 110%, rgba(0,177,64,0.08), transparent 60%), rgba(0,0,0,0.35)', zIndex: 2000 }}>
          <style>{`
            @keyframes breathe { 0% { transform: scale(0.98); } 50% { transform: scale(1.01); } 100% { transform: scale(0.98); } }
            @keyframes floatUp { 0% { transform: translateY(8px) scale(0.9); opacity: 0; } 20% { opacity: 1; } 100% { transform: translateY(-36px) scale(1); opacity: 0; } }
            @keyframes shine { 0% { opacity: 0.1; transform: translateX(-120%);} 100% { opacity: 0.28; transform: translateX(120%);} }
            @keyframes glow { 0% { box-shadow: 0 0 0 0 rgba(0,177,64,0.25);} 70% { box-shadow: 0 0 0 18px rgba(0,177,64,0);} 100% { box-shadow: 0 0 0 0 rgba(0,177,64,0);} }
            .twinkle { position:absolute; width:8px; height:8px; border-radius:50%; background: #00b140; filter: blur(0.5px); animation: floatUp 1300ms ease-out forwards; }
          `}</style>
          <div style={{ position:'absolute', inset:0, display:'flex', alignItems:'center', justifyContent:'center' }}>
            <div style={{ position:'relative', padding: 28, borderRadius: 20, background:'linear-gradient(180deg,#ffffff,#f4fff8)', border:'1px solid rgba(0,177,64,0.22)', boxShadow:'0 28px 72px rgba(0,177,64,0.28)', textAlign:'center', animation:'breathe 2200ms ease-in-out infinite' }}>
              <div style={{ position:'absolute', inset:-8, borderRadius:24, pointerEvents:'none', animation:'glow 1500ms ease-out infinite' }} />
              <div style={{ position:'absolute', top:0, left:0, right:0, height:4, background:'linear-gradient(90deg, transparent, rgba(0,177,64,0.25), transparent)', opacity:0.4 }} />
              <div style={{ fontWeight:900, color:'#0a3d2a', fontSize:22, marginBottom:14 }}>Curating a match for you…</div>

              {/* Hero thumbnail with soft crossfade */}
              {(() => {
                const current = allVideoOptions.find(o => o.value === selectedVideo) || allVideoOptions[0];
                const src = current ? getThumbnailUrlFor(current) : null;
                return (
                  <div style={{ position:'relative', width: 420, maxWidth: '80vw', height: 240, margin:'0 auto 10px', borderRadius: 16, overflow:'hidden', border:'1px solid rgba(0,0,0,0.08)' }}>
                    <div style={{ position:'absolute', inset:0, background:'linear-gradient(135deg, rgba(0,177,64,0.08), transparent 60%)', zIndex:2 }} />
                    <img src={src} alt="curating" style={{ width:'100%', height:'100%', objectFit:'cover', transition:'opacity 360ms ease', opacity:1 }} />
                    <div style={{ position:'absolute', inset:0, background:'linear-gradient(45deg, transparent, rgba(255,255,255,0.35), transparent)', transform:'skewX(-8deg)', animation:'shine 1200ms ease-in-out infinite', zIndex:3 }} />
                  </div>
                );
              })()}

              {/* Mini filmstrip */}
              <div className={styles.spinRow} style={{ display:'flex', gap:10, alignItems:'center', justifyContent:'center', opacity:0.95 }}>
                {allVideoOptions.slice(0,8).map((o,i)=> (
                  <div key={i} style={{ width:74, height:50, borderRadius:10, overflow:'hidden', border:'1px solid rgba(0,0,0,0.06)', transform:`rotate(${(i%2? -2.5:2.5)}deg)` }}>
                    <img src={getThumbnailUrlFor(o)} alt={o.label} style={{ width:'100%', height:'100%', objectFit:'cover' }} />
                  </div>
                ))}
              </div>
              <div style={{ marginTop:14, color:'#2a473c' }}>Sit back and relax while we pick a great one…</div>

              {/* Floating twinkles */}
              {[...Array(12)].map((_,i)=> (
                <span key={i} className="twinkle" style={{ left: `${20 + Math.random()*60}%`, bottom: `${-8 + Math.random()*8}px`, animationDelay:`${i*70}ms`, background: i%3===0? '#00b140' : i%3===1? '#00d34f':'#1e7e34' }} />
              ))}
            </div>
          </div>
        </div>, document.body)
      }

      {/* Trial expiry dialog - premium styling */}
      <Dialog
        open={trialExpired}
        onClose={() => {}}
        fullWidth
        maxWidth="sm"
        TransitionComponent={Grow}
        PaperProps={{
          sx: {
            borderRadius: 3,
            overflow: 'hidden',
            background:
              'radial-gradient(1200px 500px at 10% -10%, rgba(0,177,64,0.10) 0%, rgba(0,177,64,0.00) 60%),\
               radial-gradient(1200px 500px at 110% 110%, rgba(0,177,64,0.10) 0%, rgba(0,177,64,0.00) 60%),\
               linear-gradient(180deg, #ffffff 0%, #f7fff9 100%)',
            border: '1px solid rgba(0,177,64,0.14)',
            boxShadow: '0 28px 72px rgba(0,0,0,0.25)'
          }
        }}
        BackdropProps={{
          sx: { background: 'rgba(0,0,0,0.45)', backdropFilter: 'blur(8px)' }
        }}
      >
        <DialogContent sx={{ p: 0 }}>
          <div style={{ position:'relative', padding: 20 }}>
            <div style={{ display:'flex', alignItems:'center', gap:12, padding:'8px 12px', background:'rgba(0,177,64,0.08)', border:'1px solid rgba(0,177,64,0.25)', color:'#026B33', fontWeight:800, width:'fit-content', borderRadius:999, margin:'10px auto 6px' }}>
              <img src="/playground/shuttle.png" alt="Shuttlecock" width={22} height={22} />
              <span>SmartJournal Trial</span>
            </div>
            <div style={{ textAlign:'center', margin:'4px 12px 6px' }}>
              <div style={{ fontSize: 24, fontWeight: 900, color: '#0a3d2a' }}>Your Free Question Limit Is Reached</div>
              <div style={{ color:'#2a473c', marginTop: 6, fontSize: 15 }}>
                Kindly Sign Up to ask more questions and continue exploring SmartJournal.
              </div>
            </div>

            {/* Benefit bullets */}
            <div style={{ display:'flex', gap:10, justifyContent:'center', flexWrap:'wrap', margin:'10px 12px 0' }}>
              <div style={{ display:'flex', alignItems:'center', gap:6, padding:'6px 10px', borderRadius:999, background:'#eef7f1', color:'#0a3d2a', fontWeight:700, fontSize:13, border:'1px solid rgba(0,177,64,0.18)' }}>✔ Full video choice</div>
              <div style={{ display:'flex', alignItems:'center', gap:6, padding:'6px 10px', borderRadius:999, background:'#eef7f1', color:'#0a3d2a', fontWeight:700, fontSize:13, border:'1px solid rgba(0,177,64,0.18)' }}>✔ Deep analytics</div>
              <div style={{ display:'flex', alignItems:'center', gap:6, padding:'6px 10px', borderRadius:999, background:'#eef7f1', color:'#0a3d2a', fontWeight:700, fontSize:13, border:'1px solid rgba(0,177,64,0.18)' }}>✔ Coach insights</div>
            </div>

            {/* CTA Row */}
            <div style={{ display:'flex', gap:10, justifyContent:'center', marginTop: 16, paddingBottom: 4 }}>
              <Button
                onClick={() => { setTrialExpired(false); navigate('/'); }}
                sx={{ textTransform:'none', fontWeight:800, color:'#026B33' }}
              >
                Back to Home
              </Button>
              <Button
                variant="contained"
                color="success"
                onClick={() => {
                  try {
                    sessionStorage.setItem('openPreSignOnReturn','1');
                    sessionStorage.setItem('openPreSignStep','3');
                  } catch {}
                  navigate('/signup');
                }}
                sx={{
                  textTransform:'none',
                  fontWeight: 900,
                  borderRadius: 2,
                  px: 2.25,
                  backgroundImage: 'linear-gradient(135deg,#026B33,#00b140)',
                  boxShadow: '0 10px 24px rgba(0,177,64,0.28)',
                  '&:hover': { backgroundImage: 'linear-gradient(135deg,#026B33,#00923a)' }
                }}
              >
                Sign Up
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
      {/* Background Court */}
      <div className={styles.courtBackground}>
        <div className={styles.court}>
          <div className={styles.net}></div>
          <div className={styles.centerLine}></div>
          <div className={styles.serviceArea}></div>
        </div>
        <ShuttlecockAnimation styles={styles} />
      </div>
      
      {/* Main Content */}
      <div className={styles.playgroundGrid}>
        {/* Left Section */}
        <div className={styles.leftSection}>
          {/* Heading */}
          <h1 className={styles.playgroundHeading}>SMARTJOURNAL - PLAYGROUND</h1>
          
          {/* Video and Controls Container */}
          <div className={styles.videoControlsContainer}>
            {/* Dropzone Section: show only when a video is already selected */}
            <div>
            {selectedVideo && selectedVideo !== 'none' ? (
              <div
                className={`${styles.dropzone} ${styles.uploaded}`}
                role="button"
                tabIndex={0}
                onClick={() => { if (trialMode) return; setShowConfirmChangeVideo(true); }}
                onKeyDown={(e) => {
                  if (trialMode) return;
                  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setShowConfirmChangeVideo(true); }
                }}
                style={trialMode ? { pointerEvents: 'none', cursor: 'default', opacity: 1 } : undefined}
              >
                <img
                  className={styles.dropzonePreview}
                  src={getThumbnailUrlFor({ value: selectedVideo })}
                  alt={(VIDEO_OPTIONS.find(o => o.value === selectedVideo)?.label || selectedVideo) + ' thumbnail'}
                  onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = '/assets/1st.jpeg.jpg'; }}
                  onClick={(e) => {
                    if (trialMode) return;
                    e.stopPropagation();
                    setPendingVideoOption(null);
                    setPendingOpenSelect(true);
                    setShowConfirmChangeVideo(true);
                  }}
                />
                <div
                  className={styles.dropzoneText}
                  style={{ width: '100%', textAlign: 'center' }}
                  onClick={(e) => {
                    if (trialMode) return;
                    e.stopPropagation();
                    setPendingVideoOption(null);
                    setPendingOpenSelect(true);
                    setShowConfirmChangeVideo(true);
                  }}
                >
                  {VIDEO_OPTIONS.find(opt => opt?.value === selectedVideo)?.label || selectedVideo}
                </div>
              </div>
            ) : null}
            {/* Controls / Blurb Section */}
            {(!selectedVideo || selectedVideo === 'none') ? (
              <div className={styles.infoCard}>
                <div className={styles.infoAura} aria-hidden="true" />
                <div className={styles.infoBadge}>AI-Powered</div>
                <h3 className={styles.infoTitle}>Smart Journal</h3>
                <p className={styles.infoText}>
                  Smart Journal is an AI-powered, cloud-based personal journal designed for athletes.
                  It helps you record, organize, analyze, and improve your performance through video,
                  feedback, and intelligent interaction.
                </p>
              </div>
            ) : (
              <div className={`${styles.controlsSection} ${styles.controlsFuturistic} ${styles.controlsCompact}`}>
                {/* Player Tracking Visualization moved to right section */}
                <div className={styles.checkboxes}>
                  {/* Hide Coach Feedback for trial users */}
                  {!trialMode && (
                    <label><input type="checkbox" checked={checkboxes.coach} onChange={() => handleCheckbox('coach')} /> Coach Feedback</label>
                  )}
                  {!trialMode && (
                    <label><input type="checkbox" checked={checkboxes.tracking} onChange={() => handleCheckbox('tracking')} /> Player Tracking</label>
                  )}
                  <label><input type="checkbox" checked={checkboxes.heatmap} onChange={() => handleCheckbox('heatmap')} /> Heatmap</label>
                  <label><input type="checkbox" checked={checkboxes.occupancy} onChange={() => handleCheckbox('occupancy')} /> Occupancy</label>
                  <hr className={styles.divider} />
                  <p className={styles.selectRalliesLabel}>Select Rallies</p>
                </div>
                
                <div className={styles.rallyCompare}>
                  <div className={styles.rallySelector}>
                    {(() => { return null })()}
                    <select 
                      value={firstRally || 'none'}
                      onChange={(e) => handleRallyChange('first', e.target.value)}
                      className={styles.rallyDropdown}
                      disabled={!rallies.length}
                    >
                      <option value="none">None</option>
                      {(() => {
                        const getId = (r) => r?.rally_id ?? r?.RallyID ?? r?.id ?? r?.number ?? r?.rallyNo;
                        const jsonIds = Array.isArray(rallies) ? rallies.map(r => Number(getId(r))).filter(Number.isFinite) : [];
                        const csvIds = Array.isArray(trackingData) ? trackingData.map(d => Number(d?.RallyID)).filter(Number.isFinite) : [];
                        const availableRallyIds = Array.from(new Set([...jsonIds, ...csvIds])).sort((a, b) => a - b);
                        return availableRallyIds.map((rallyId) => (
                          <option
                            key={`first-${rallyId}`}
                            value={rallyId}
                            disabled={String(secondRally) === String(rallyId)}
                          >
                            Rally {rallyId}
                          </option>
                        ));
                      })()}
                    </select>
                  </div>
                  
                  <div className={styles.rallySelector}>
                    <select 
                      value={secondRally || 'none'}
                      onChange={(e) => handleRallyChange('second', e.target.value)}
                      className={styles.rallyDropdown}
                      disabled={!rallies.length}
                    >
                      <option value="none">None</option>
                      {(() => {
                        const getId = (r) => r?.rally_id ?? r?.RallyID ?? r?.id ?? r?.number ?? r?.rallyNo;
                        const jsonIds = Array.isArray(rallies) ? rallies.map(r => Number(getId(r))).filter(Number.isFinite) : [];
                        const csvIds = Array.isArray(trackingData) ? trackingData.map(d => Number(d?.RallyID)).filter(Number.isFinite) : [];
                        const availableRallyIds = Array.from(new Set([...jsonIds, ...csvIds])).sort((a, b) => a - b);
                        return availableRallyIds.map((rallyId) => (
                          <option
                            key={`second-${rallyId}`}
                            value={rallyId}
                            disabled={String(firstRally) === String(rallyId)}
                          >
                            Rally {rallyId}
                          </option>
                        ));
                      })()}
                    </select>
                  </div>
                  <div className={styles.checkboxes}>
                    <label><input type="checkbox" checked={checkboxes.cumulative} onChange={() => handleCheckbox('cumulative')} /> Range</label>
                  </div>
                  
                  <button
                    type="button"
                    onClick={handleCompare}
                    className={styles.compareBtn}
                    disabled={([firstRally, secondRally].filter(v => !(v === null || v === undefined || v === 'none' || v === 'undefined' || String(v).trim() === '')).length === 0)}
                    style={{
                      opacity: ([firstRally, secondRally].filter(v => !(v === null || v === undefined || v === 'none' || v === 'undefined' || String(v).trim() === '')).length === 0) ? 0.5 : 1,
                      cursor: ([firstRally, secondRally].filter(v => !(v === null || v === undefined || v === 'none' || v === 'undefined' || String(v).trim() === '')).length === 0) ? 'not-allowed' : 'pointer'
                    }}
                    aria-disabled={([firstRally, secondRally].filter(v => !(v === null || v === undefined || v === 'none' || v === 'undefined' || String(v).trim() === '')).length === 0)}
                    title={([firstRally, secondRally].filter(v => !(v === null || v === undefined || v === 'none' || v === 'undefined' || String(v).trim() === '')).length === 0) ? 'Select at least one rally to fetch' : undefined}
                  >
                    {checkboxes.cumulative
                      ? 'Fetch'
                      : ([firstRally, secondRally].filter(v => v && v !== 'none').length === 2 ? 'Compare' : 'Fetch')}
                  </button>
                  {showCumDialog && createPortal(
                    (
                      <div
                        className={styles.dialogOverlay}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="cumDialogTitle"
                        onClick={() => setShowCumDialog(false)}
                      >
                        <div className={styles.confirmDialog} onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            aria-label="Close"
                            className={styles.dialogCloseX}
                            onClick={() => setShowCumDialog(false)}
                          >
                            ×
                          </button>
                          <div className={styles.dialogIcon} aria-hidden>
                            <img src="/playground/shuttle.png" alt="Shuttlecock" className={styles.shuttleSpin} width={38} height={38} />
                          </div>
                          <h3 id="cumDialogTitle" className={styles.dialogTitle}>Select Two Rallies</h3>
                          <p className={styles.dialogMessage}>Select two rallies to view their cumulative stats.</p>
                          <div className={styles.dialogActions}>
                            <button type="button" className={styles.dialogConfirmBtn} onClick={() => setShowCumDialog(false)}>OK</button>
                          </div>
                        </div>
                      </div>
                    ),
                    document.body
                  )}
                </div>
              </div>
            )}
            </div>
            {/* Video Player */}
            <div className={styles.videoStatsRow}>
              <div
                className={styles.videoWrapper}
                onDragOver={(e) => { e.preventDefault(); }}
                onDrop={(e) => { e.preventDefault(); if (!trialMode) requestOpenSelectDialog(); }}
              >
                {/* Always define refs at the top level to avoid conditional hook calls */}
                {selectedVideo !== 'none' && (() => {
                  const videoOption = allVideoOptions.find(opt => opt.value === selectedVideo);
                  const src = videoOption ? getVideoUrlFor(videoOption) : null;
                  return (videoOption && src) ? (
                    <Html5VideoPlayer
                      key={selectedVideo}
                      videoId={selectedVideo}
                      env={"standalone"}
                      videoLoaded={true}
                      videoContent={{ videoContentUrl: src }}
                      standAloneFeedbacks={trialMode ? [] : standaloneAnnotations}
                      // Show markers based solely on standalone annotations so that
                      // using Clear All Feedbacks also clears timeline markers.
                      annotations={trialMode ? [] : (Array.isArray(standaloneAnnotations) ? standaloneAnnotations : [])}
                      setAnnotations={() => { /* disabled in trial */ }}
                      setLoading={() => {}}
                      addStandaloneFeedback={(payload) => { if (!trialMode) dispatch(addStandaloneFeedbackAction(payload)); }}
                      pendingAnnotation={trialMode ? null : pendingAnnotation}
                      onPendingAnnotationChange={trialMode ? () => {} : setPendingAnnotation}
                      playerRef={playerRef}
                      videoRef={videoRef}
                      isPlayerSide={true}
                      showAnnotations={!trialMode}
                      videoKey={src}
                      currentTime={videoSeekTime}
                      setCurrentTime={() => {}} // Required prop but we don't need to track time changes
                    />
                  ) : (
                    <div style={{padding: 12, color: '#6b7280'}}>
                      Remote video URL not configured for "{selectedVideo}". Please select another video.
                    </div>
                  );
                })()}

                {/* Placeholder when no video is selected */}
                {(!selectedVideo || selectedVideo === 'none') && (
                  <div
                    className={styles.videoPlaceholder}
                    onDragOver={(e) => { e.preventDefault(); }}
                    onDrop={(e) => { e.preventDefault(); if (!trialMode) requestOpenSelectDialog(); }}
                  >
                    <img
                      src="/playground/shuttle.png"
                      alt="Shuttlecock"
                      className={styles.shuttleFloat}
                    />
                    <div className={styles.placeholderTitle}>SmartJournal - Playground</div>
                    <div className={styles.placeholderSubtitle}>
                      Pick a sample match video 
                    </div>
                    <button
                      type="button"
                      className={styles.selectVideoCta}
                      onClick={trialMode ? undefined : requestOpenSelectDialog}
                      disabled={!!trialMode}
                      style={trialMode ? { pointerEvents: 'none', opacity: 0.7, cursor: 'not-allowed' } : undefined}
                    >
                      Select a Video
                    </button>
                  </div>
                )}
              </div>
              {/* Player Tracking Visualization has been moved to the right section */}
              <div className={styles.matchStats}>
                 {!trialMode && checkboxes.coach && selectedVideo && selectedVideo !== 'none' ? (
                  <div className={cfStyles.sidebar}>
                     {/* Composer controls (text + voice) EXACT markup from CreateFeedback for matching styles */}
                     <h4>Add Feedback</h4>
                      <div className={cfStyles.feedback_input_container}>
                        <textarea
                          value={coachFeedbackHook.coachFeedbackText}
                          onChange={(e) => coachFeedbackHook.setCoachFeedbackText(e.target.value)}
                          placeholder="Feedback"
                        />
                        <button
                          className={`${cfStyles.audio_button} ${isCoachListening ? cfStyles.recording : ''}`}
                          onClick={() => handleToggleMicFor(coachFeedbackHook.setCoachFeedbackText, 'coach')}
                          title={isCoachListening ? 'Stop Voice Typing' : 'Start Voice Typing'}
                        >
                          <FaMicrophone />
                        </button>
                      </div>
                      <button
                        className={cfStyles.save_button}
                        onClick={handleSaveCoachFeedback}
                        disabled={!coachFeedbackHook.coachFeedbackText?.trim()}
                        title="Save Feedback"
                      >
                        Save Feedback
                      </button>
                     {/* Sidebar: reuse CreateFeedback styles via FeedbackList */}
                     <FeedbackList
                       annotations={Array.isArray(standaloneAnnotations) ? standaloneAnnotations : []}
                       clearAllFeedbacks={clearAllFeedbacks}
                       loading={feedbackLoading}
                       editingCommentId={editingCommentId}
                       editedCommentText={editedCommentText}
                       setEditingCommentId={setEditingCommentId}
                       setEditedCommentText={setEditedCommentText}
                       handleUpdateComment={handleUpdateComment}
                       handleDeleteClick={handleDeleteClick}
                       handleAudioPlay={handleAudioPlay}
                       currentTime={(() => { try { return Number(videoRef?.current?.currentTime) || 0; } catch { return 0; } })()}
                       showClearButton={true}
                     />
                   </div>
                 ) : (
                  <>
                    {(selectedVideo && selectedVideo !== 'none') && (
                      <h3>Match Statistics</h3>
                    )}
                    {(!selectedVideo || selectedVideo === 'none') && (
                      <div className={styles.msEmptyRoot}>
                        <div className={styles.msCanvas} aria-hidden="true">
                          <div className={styles.msParticles}>
                            {Array.from({ length: 16 }).map((_, i) => (
                              <i key={i} style={{ ['--d']:`${i * 0.25}s`, ['--i']: i }} />
                            ))}
                          </div>
                        </div>

                        <div className={styles.msContent}>
                        <div className={styles.msIllustration}>
                            <img className={styles.msProfile} src="/playground/sample/profile1.jpg" alt="Coach profile" />
                          </div>
                          <div className={styles.msHero}>
                            <h4 className={styles.msWelcome}>Hello Coach <span>{coachName}</span> 👋</h4>
                            <p className={styles.msSubtext}>Analyze your players' games, provide feedback directly within the video by leaving comments, and leverage AI assistance to enhance your analysis.</p>
                          </div>

                         

                          {/* CTAs removed per request */}

                          {/* Step flow removed per request */}
                        </div>
                      </div>
                    )}

                 {matchStats && (() => {
                     // Winner logic
                     let winner = 'N/A';
                     const { p1, p2 } = getPlayerNames();
                     if (matchStats.final_score) {
                       const scoreP1 = matchStats.final_score.player_1;
                       const scoreP2 = matchStats.final_score.player_2;
                       if (typeof scoreP1 === 'number' && typeof scoreP2 === 'number') {
                         if (scoreP1 > scoreP2) winner = matchStats.players?.player_1?.name || 'Player 1';
                         else if (scoreP2 > scoreP1) winner = matchStats.players?.player_2?.name || 'Player 2';
                         else winner = 'Draw';
                       }
                     }
                     if (winner === 'N/A') {
                       // Fallback to rally win counts
                       const overall = computeWinPercentages();
                       if (overall) {
                         if ((overall.winsA ?? 0) > (overall.winsB ?? 0)) winner = p1;
                         else if ((overall.winsB ?? 0) > (overall.winsA ?? 0)) winner = p2;
                         else if ((overall.winsA ?? 0) === (overall.winsB ?? 0) && (overall.total ?? 0) > 0) winner = 'Tie';
                       }
                     }
                     // Rally stats
                     const rallyCount = Array.isArray(matchStats.rallies) ? matchStats.rallies.length : null;
                     let longestRally = null, shortestRally = null;
                     if (Array.isArray(matchStats.rallies) && matchStats.rallies.length > 0) {
                       // Calculate duration from stitched_time if duration_s is not available
                       const durations = matchStats.rallies.map(rally => {
                         if (rally.duration_s) return rally.duration_s;
                         if (rally.stitched_time && rally.stitched_time.stitched_end_s && rally.stitched_time.stitched_start_s) {
                           return rally.stitched_time.stitched_end_s - rally.stitched_time.stitched_start_s;
                         }
                         return 0;
                       });
                       
                       if (durations.length > 0) {
                         longestRally = Math.max(...durations);
                         shortestRally = Math.min(...durations.filter(d => d > 0));
                       }
                     }
                     return (
                       <>
                         <div className={styles.statGroup}>
                           <h4>Match Info</h4>
                           {matchStats.location && (
                             <div className={styles.statRow}>
                               <span className={styles.statLabel}>Location</span>
                               <span className={styles.statValue}>{matchStats.location}</span>
                             </div>
                           )}
                           {matchStats.date && (
                             <div className={styles.statRow}>
                               <span className={styles.statLabel}>Date</span>
                               <span className={styles.statValue}>{matchStats.date}</span>
                             </div>
                           )}
                           {matchStats.event && (
                             <div className={styles.statRow}>
                               <span className={styles.statLabel}>Event</span>
                               <span className={styles.statValue}>{matchStats.event}</span>
                             </div>
                           )}
                           {matchStats.match_type && (
                             <div className={styles.statRow}>
                               <span className={styles.statLabel}>Match Type</span>
                               <span className={styles.statValue}>{matchStats.match_type}</span>
                             </div>
                           )}
                         </div>
                         <div className={styles.statGroup}>
                           <h4>Overview</h4>
                           <div className={styles.statRow}>
                             <span className={styles.statLabel}>Winner</span>
                             <span className={styles.statValue}>{winner}</span>
                           </div>
                           {matchStats.final_score && (
                             <div className={styles.statRow}>
                               <span className={styles.statLabel}>Longest Rally (sec)</span>
                               <span className={styles.statValue}>{longestRally}</span>
                             </div>
                           )}
                           {shortestRally !== null && (
                             <div className={styles.statRow}>
                               <span className={styles.statLabel}>Shortest Rally (sec)</span>
                               <span className={styles.statValue}>{shortestRally}</span>
                             </div>
                           )}
                         </div>
                         <div className={styles.statGroup}>
                           <h4>Players</h4>
                           {matchStats.players && (
                             <>
                               <div className={styles.statRow}>
                                 <span className={styles.statLabel}>Player 1 (Away from Camera)</span>
                                 <span className={styles.statValue}>{matchStats.players.player_1?.name || '-'}</span>
                               </div>
                               <div className={styles.statRow}>
                                 <span className={styles.statLabel}>Player 2 (Close to Camera)</span>
                                 <span className={styles.statValue}>{matchStats.players.player_2?.name || '-'}</span>
                               </div>
                             </>
                           )}
                         </div>
                         
                       </>
                     );
                  })()}
                   </>
                 )}

              </div>
            </div>
          </div>
          
          {/* Chat Interface */}
          <div className={styles.chatSection}>
            <h2 className={styles.playgroundHeading}>ASK VISIST</h2>
            <div className={styles.chatContent}>
              <div className={
                chat.length === 0
                  ? styles.predefinedQuestions
                  : `${styles.predefinedQuestions} ${styles.scrollableRow}`
              }>
                {PREDEFINED_QUESTIONS.map((q, i) => (
                  <button 
                    key={i} 
                    className={styles.questionBubble}
                    onClick={() => {
                      if (trialMode && trialChatLocked) { setTrialExpired(true); return; }
                      handleQuestion(q);
                    }}
                    disabled={chatLoading}
                    type="button"
                  >
                    {q}
                  </button>
                ))}
              </div>
              <div className={styles.responseChatBox} ref={chatBoxRef}>
                {chatLoading && (
                  <div className={styles.typingRow}>
                    <div className={styles.typingBubble}>
                      <span className={styles.dot1} />
                      <span className={styles.dot2} />
                      <span className={styles.dot3} />
                    </div>
                  </div>
                )}
                {[...chat].reverse().map((msg, i) => (
                  msg.sender === 'user' ? (
                    <div key={i} className={styles.userMsg}>{msg.text}</div>
                  ) : (
                    <div key={i} className={styles.botMsg}>
                      <div className={`${styles.botMsgContent} ${styles.mdBody || ''}`}>
                        <ReactMarkdown
                          remarkPlugins={[remarkGfm]}
                          components={{
                            a: ({node, href, children, ...props}) => {
                              if (typeof href === 'string' && (href.startsWith('rally://') || href.startsWith('range://'))) {
                                return (
                                  <a
                                    href={href}
                                    onClick={(e) => { e.preventDefault(); handleMdLinkClick(href); }}
                                    {...props}
                                  >
                                    {children}
                                  </a>
                                );
                              }
                              return <a href={href} {...props} target="_blank" rel="noopener noreferrer">{children}</a>;
                            },
                            code: ({inline, className, children, ...props}) => (
                              <code className={className} {...props}>{children}</code>
                            )
                          }}
                        >
                          {normalizeLLMText(String(msg.text || ''))}
                        </ReactMarkdown>
                      </div>
                    </div>
                  )
                ))}
                <div ref={chatEndRef} />
              </div>
            </div>
            <form className={styles.chatInputRow} onSubmit={handleSubmit}>
              <button
                type="button"
                className={styles.micBtn}
                title={isChatListening ? 'Listening… click to stop' : 'Speak to transcribe (English)'}
                onClick={handleToggleMic}
                disabled={chatLoading}
                aria-pressed={isChatListening}
              >
                <FaMicrophone color={isChatListening ? '#e11d48' : undefined} />
              </button>
              <input
                className={styles.chatInput}
                type="text"
                value={input}
                onChange={handleInput}
                onClick={() => { if (trialMode && trialChatLocked) setTrialExpired(true); }}
                placeholder={
                  trialMode
                    ? (trialChatLocked
                        ? 'Trial limit reached — please Sign Up to ask more'
                        : 'In Trial Mode, you can ask up to 5 questions…')
                    : 'Ask anything…'
                }
                disabled={chatLoading}
              />
              <button 
                className={styles.searchBtn} 
                type="submit"
                disabled={chatLoading}
              >
                {chatLoading ? (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    Processing...
                    <AnalysisCanvasLoader size={18} dotColor="#ffffff" />
                  </span>
                ) : (
                  'Search'
                )}
              </button>
            </form>
          </div>
        </div>
        
        {/* Right Section */}
        <div className={`${styles.rightSection} ${selectedVideo && selectedVideo !== 'none' ? styles.activated : ''}`}>
          {/* Heading for analytics/response */}
            <div className={styles.responseHeading}>
              <div className={styles.titleRow}>
                <span className={styles.loaderGhost} aria-hidden="true" />
                <h2>ANALYSIS</h2>
                <span className={styles.loaderSlot}>
                  {chatLoading && (
                    <AnalysisCanvasLoader size={34} dotColor="#1db954" />
                  )}
                </span>
              </div>
              <div className={styles.headingUnderline}></div>
            </div>
          <div className={styles.rightScroll} ref={rightScrollRef}>
            {/* Right-section Empty State */}
            {(!selectedVideo || selectedVideo === 'none') && !analyticsView && chat.length === 0 && (
              <ImmersiveEmptyState
                onSelectVideo={requestOpenSelectDialog}
                onViewSample={requestOpenSelectDialog}
              />
            )}

            {/* Select Video Modal (rendered via portal) */}
            {showSelectVideoDialog && createPortal((
              <div
                className={styles.dialogOverlay}
                onClick={() => {
                  // Ignore very-early overlay clicks to avoid instant close after opening
                  const delta = Date.now() - selectDialogOpenedAt;
                  try { console.debug('[PG] SelectDialog overlay click. delta since open(ms):', delta); } catch {}
                  if (delta < 500) return;
                  setShowSelectVideoDialog(false);
                }}
              >
                <div className={styles.confirmDialog} onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    aria-label="Close"
                    className={styles.dialogCloseX}
                    onClick={() => setShowSelectVideoDialog(false)}
                  >
                    ×
                  </button>
                  <div className={styles.dialogIcon} aria-hidden>
                    <img src="/playground/shuttle.png" alt="Shuttlecock" className={styles.shuttleSpin} width={38} height={38} />
                  </div>
                  <div className={styles.dialogTitle}>Select a Video</div>
                  <div className={styles.dialogMessage}>Pick a sample match video to explore SmartJournal.</div>
                  <div style={{maxHeight: '40vh', overflowY: 'auto', width: '100%', marginBottom: 12}}>
                    {Array.isArray(allVideoOptions) && allVideoOptions.length > 0 ? (
                      <div className={styles.videoGridSmall}>
                        {allVideoOptions.map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={trialMode ? undefined : () => handleSelectVideo(opt)}
                            className={styles.videoCardSmall}
                            aria-label={`Select ${opt.label || opt.value}`}
                            disabled={!!trialMode}
                            style={trialMode ? { pointerEvents: 'none', opacity: 0.7, cursor: 'not-allowed' } : undefined}
                          >
                            <img
                              className={styles.videoThumbSmall}
                              src={getThumbnailUrlFor(opt)}
                              alt={opt.label || opt.value}
                              loading="lazy"
                              onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = '/assets/1st.jpeg.jpg'; }}
                            />
                            <div className={styles.videoTitleSmall}>{opt.label || opt.value}</div>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div style={{textAlign: 'center', color: '#6b7280'}}>No sample videos configured.</div>
                    )}
                  </div>
                  <div className={styles.dialogActions}>
                    <button className={styles.dialogCancelBtn} type="button" onClick={() => setShowSelectVideoDialog(false)}>Close</button>
                  </div>
                </div>
              </div>
            ), document.body)}

            {/* Confirm Change Video Modal (rendered via portal) */}
            {showConfirmChangeVideo && createPortal((
              <div className={styles.dialogOverlay} onClick={() => { setShowConfirmChangeVideo(false); setPendingVideoOption(null); setPendingOpenSelect(false); }}>
                <div className={styles.confirmDialog} onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    aria-label="Close"
                    className={styles.dialogCloseX}
                    onClick={() => { setShowConfirmChangeVideo(false); setPendingVideoOption(null); setPendingOpenSelect(false); }}
                  >
                    ×
                  </button>
                  <div className={styles.dialogIcon} aria-hidden>
                    <img src="/playground/shuttle.png" alt="Shuttlecock" className={styles.shuttleSpin} width={38} height={38} />
                  </div>
                  <div className={styles.dialogTitle}>Change Video?</div>
                  <div className={styles.dialogMessage}>Do you really want to close this video and open a new one?</div>
                  <div className={styles.dialogActions}>
                    <button type="button" className={styles.dialogCancelBtn} onClick={() => { setShowConfirmChangeVideo(false); setPendingVideoOption(null); setPendingOpenSelect(false); }}>Cancel</button>
                    <button
                      type="button"
                      className={styles.dialogConfirmBtn}
                      onClick={() => {
                        setShowConfirmChangeVideo(false);
                        try { console.debug('[PG] Confirm: Yes clicked. pendingVideoOption?', !!pendingVideoOption, 'pendingOpenSelect?', !!pendingOpenSelect); } catch {}
                        if (pendingVideoOption) {
                          const opt = pendingVideoOption;
                          setPendingVideoOption(null);
                          try {
                            try { console.debug('[PG] Confirm: selecting pending option', opt?.value); } catch {}
                            setSelectedVideo(opt.value);
                            const pid = (opt && typeof opt.postId === 'string' && opt.postId.trim().length > 0) ? opt.postId.trim() : null;
                            if (pid) {
                              const map = readPostIdMap();
                              map[opt.value] = pid;
                              writePostIdMap(map);
                            }
                          } finally {
                            setShowSelectVideoDialog(false);
                          }
                        } else {
                          // Default: open the Select dialog when no specific option was requested.
                          if (pendingOpenSelect) setPendingOpenSelect(false);
                          // Ensure the new overlay doesn't receive the current click
                          // and bypass reconfirm for the very next selection
                          setSuppressNextConfirm(true);
                          // Open quickly next tick, and record open time for overlay guard
                          setTimeout(() => {
                            try { console.debug('[PG] Confirm: opening Select dialog after confirm (default branch)'); } catch {}
                            setShowSelectVideoDialog(true);
                            setSelectDialogOpenedAt(Date.now());
                          }, 50);
                        }
                      }}
                    >
                      Yes, Change
                    </button>
                  </div>
                </div>
              </div>
            ), document.body)}

            {/* Signup Gate Modal for non-signed-in Explore users */}
            {showSignupGate && createPortal((
              <div className={styles.dialogOverlay} onClick={() => setShowSignupGate(false)}>
                <div className={styles.confirmDialog} onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    aria-label="Close"
                    className={styles.dialogCloseX}
                    onClick={() => setShowSignupGate(false)}
                  >
                    ×
                  </button>
                  <div className={styles.dialogIcon} aria-hidden>
                    <img src="/playground/shuttle.png" alt="Shuttlecock" className={styles.shuttleSpin} width={38} height={38} />
                  </div>
                  <div className={styles.dialogTitle}>Sign up to unlock the ability to ask any question</div>
                  <div className={styles.dialogMessage}>
                  Select from the question list to explore further.
                  </div>
                  <div className={styles.dialogActions}>
                    <button
                      type="button"
                      className={styles.dialogConfirmBtn}
                      onClick={() => {
                        // Route Explore users to the dedicated Signup page with their current role locked (from PRESIGN_ROLE)
                        try { localStorage.setItem('SIGNUP_PENDING', '1'); } catch {}
                        // Ensure login modal is closed
                        try { dispatch(setIsLoginDialog(false)); } catch {}
                        // Preserve PreSign context so Back returns to step 3 if needed
                        try {
                          sessionStorage.setItem('openPreSignOnReturn', '1');
                          sessionStorage.setItem('openPreSignStep', '3');
                          sessionStorage.setItem('fromPreSignNav', '1');
                        } catch {}
                        setShowSignupGate(false);
                        navigate('/signup');
                      }}
                    >
                      Sign Up
                    </button>
                    <button
                      type="button"
                      className={styles.dialogCancelBtn}
                      onClick={() => setShowSignupGate(false)}
                    >
                      Close
                    </button>
                  </div>
                </div>
              </div>
            ), document.body)}

          {/* Win Percentage Card (query-driven) */}
          {analyticsView === 'win_percentage' && (() => {
            const { p1, p2 } = getPlayerNames();
            // Always compute base phases to keep rally counts
            // Compute base phases with rally counts using local data
            const basePhases = computeWinPercentagePhasesLocal();
            // Prepare overlays
            const overlayLLM = Array.isArray(llmPhaseStats) ? llmPhaseStats : [];
            const overlayAPI = Array.isArray(winPhaseStats) ? winPhaseStats : [];
            const findOverlay = (label, idx) => {
              const byLabel = overlayLLM.find(p => p?.label === label) || overlayAPI.find(p => p?.label === label);
              if (byLabel) return byLabel;
              return overlayLLM[idx] || overlayAPI[idx] || null;
            };
            // Always render across base phases, overlay pctA/pctB when available
            const phases = basePhases.map((bp, idx) => {
              const ov = findOverlay(bp?.label ?? ['Initial','Mid','Final'][idx], idx);
              const pctA = ov && ov.pctA != null ? Number(ov.pctA) : Number(bp.pctA ?? 0);
              const pctB = ov && ov.pctB != null ? Number(ov.pctB) : Number(bp.pctB ?? 0);
              return {
                label: bp.label ?? ['Initial','Mid','Final'][idx],
                pctA, pctB,
                total: bp.total,
                winsA: bp.winsA,
                winsB: bp.winsB,
              };
            });
            const overall = winStats || computeWinPercentages();
            if (forceOverallWinOnly || !Array.isArray(phases) || phases.length === 0) {
              // No phase breakdown available. Show a simple overall win-rate chart.
              // Derive counts and percentages from best available source
              let counts = null;
              if (overall && (Number.isFinite(overall?.winsA) || Number.isFinite(overall?.winsB))) {
                counts = { winsA: Number(overall.winsA)||0, winsB: Number(overall.winsB)||0, total: Number(overall.total)||0 };
              } else if (Array.isArray(fetchedRallyIds) && fetchedRallyIds.length === 2) {
                try {
                  const csum = computeCumulativeStats(fetchedRallyIds[0], fetchedRallyIds[1]);
                  if (csum && !csum.empty) {
                    const winsA = Number(csum?.wins?.A)||0;
                    const winsB = Number(csum?.wins?.B)||0;
                    counts = { winsA, winsB, total: winsA + winsB };
                  }
                } catch {}
              }
              const aPct = Number(
                llmOverallWin && llmOverallWin.pctA != null
                  ? llmOverallWin.pctA
                  : (counts && counts.total > 0 ? (100 * (counts.winsA || 0) / counts.total) : (overall?.pctA ?? 0))
              );
              const bPct = Number(
                llmOverallWin && llmOverallWin.pctB != null
                  ? llmOverallWin.pctB
                  : (counts && counts.total > 0 ? (100 * (counts.winsB || 0) / counts.total) : (overall?.pctB ?? 0))
              );
              const clamp = (v) => Math.max(0, Math.min(100, Number.isFinite(v) ? v : 0));
              try {
                console.debug('[Win% OverallOnly]', {
                  forceOverallWinOnly,
                  p1, p2,
                  counts,
                  overall,
                  llmOverallWin,
                  aPct, bPct,
                  fetchedRallyIds
                });
              } catch {}
              return (
                <div className={styles.rallyDataSection}>
                  <h3>{forceOverallWinOnly ? 'Cumulative Win Rate (Overall)' : 'Win Rate (Overall)'}</h3>
                  {/* Overall summary text */}
                  <div className={styles.statGroup} style={{ marginBottom: 8 }}>
                    <div className={styles.statRow}>
                      <span className={styles.statLabel}>{p1}</span>
                      <span className={styles.statValue}>
                        {`${clamp(aPct).toFixed(1)}%`}
                        {counts ? ` (${counts.winsA || 0}/${counts.total || 0})` : (overall?.winsA != null && overall?.total != null ? ` (${overall.winsA}/${overall.total})` : '')}
                      </span>
                    </div>
                    <div className={styles.statRow}>
                      <span className={styles.statLabel}>{p2}</span>
                      <span className={styles.statValue}>
                        {`${clamp(bPct).toFixed(1)}%`}
                        {counts ? ` (${counts.winsB || 0}/${counts.total || 0})` : (overall?.winsB != null && overall?.total != null ? ` (${overall.winsB}/${overall.total})` : '')}
                      </span>
                    </div>
                  </div>
                  {/* Two-bar chart for A vs B (hidden for cumulative-stats intent) */}
                  {!forceOverallWinOnly && (
                    <div className={styles.barChartWrapper}>
                      <div className={styles.barChart}>
                        <div className={styles.barContainer}>
                          <div className={styles.barLabel}>{p1}</div>
                          <div
                            className={styles.bar}
                            style={{
                              height: `${clamp(aPct)}%`,
                              background: '#1db954',
                              borderRadius: '8px 8px 0 0',
                              flex: 1,
                            }}
                            title={`${p1}: ${clamp(aPct).toFixed(1)}%${overall?.winsA != null && overall?.total != null ? ` (${overall.winsA}/${overall.total})` : ''}`}
                          />
                        </div>
                        <div className={styles.barContainer}>
                          <div className={styles.barLabel}>{p2}</div>
                          <div
                            className={styles.bar}
                            style={{
                              height: `${clamp(bPct)}%`,
                              background: '#3b82f6',
                              borderRadius: '8px 8px 0 0',
                              flex: 1,
                            }}
                            title={`${p2}: ${clamp(bPct).toFixed(1)}%${overall?.winsB != null && overall?.total != null ? ` (${overall.winsB}/${overall.total})` : ''}`}
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            }
            const legendDot = (color) => (
              <span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: '50%', background: color, marginRight: 6 }} />
            );
            return (
              <div className={styles.rallyDataSection}>
                <h3>Win Percentage by Phase</h3>
                {/* Overall summary */}
                {overall && (
                  <div className={styles.statGroup} style={{ marginBottom: 8 }}>
                    <div className={styles.statRow}>
                      <span className={styles.statLabel}>{p1}</span>
                      <span className={styles.statValue}>{`${Number(overall?.pctA ?? 0).toFixed(1)}%`} ({overall.winsA ?? 0}/{overall.total ?? 0})</span>
                    </div>
                    <div className={styles.statRow}>
                      <span className={styles.statLabel}>{p2}</span>
                      <span className={styles.statValue}>{`${Number(overall?.pctB ?? 0).toFixed(1)}%`} ({overall.winsB ?? 0}/{overall.total ?? 0})</span>
                    </div>
                  </div>
                )}
                {/* Overall percentages from Chat (two inputs) */}
                {llmOverallWin && (
                  <div className={styles.statGroup} style={{ marginBottom: 8 }}>
                    <div className={styles.statRow}>
                      <span className={styles.statLabel}>{`${p1} (from Chat)`}</span>
                      <span className={styles.statValue}>{formatPct1(llmOverallWin.pctA ?? 0)}</span>
                    </div>
                    <div className={styles.statRow}>
                      <span className={styles.statLabel}>{`${p2} (from Chat)`}</span>
                      <span className={styles.statValue}>{formatPct1(llmOverallWin.pctB ?? 0)}</span>
                    </div>
                  </div>
                )}
                {/* Legend */}
                <div style={{ display: 'flex', gap: 16, justifyContent: 'center', marginBottom: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>{legendDot('#1db954')}<span style={{ color: '#222', fontWeight: 600 }}>{p1}</span></div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>{legendDot('#3b82f6')}<span style={{ color: '#222', fontWeight: 600 }}>{p2}</span></div>
                </div>
                {/* Bar Chart */}
                <div className={styles.barChartWrapper}>
                  <div className={styles.barChart}>
                    {phases.map((ph, idx) => (
                      <div key={idx} className={styles.barContainer}>
                        <div className={styles.barLabel}>{ph.label}</div>
                        {/* Bars for A and B side-by-side */}
                        <div style={{ display: 'flex', width: '100%', gap: 6, alignItems: 'flex-end', justifyContent: 'center', flex: 1 }}>
                          <div
                            className={styles.bar}
                            style={{
                              height: `${Math.max(0, Math.min(100, ph.pctA || 0))}%`,
                              background: '#1db954',
                              borderRadius: '8px 8px 0 0',
                              flex: 1,
                            }}
                            title={`${p1}: ${Number(ph?.pctA ?? 0).toFixed(1)}% (${ph.winsA ?? 0}/${ph.total ?? 0})`}
                          />
                          <div
                            className={styles.bar}
                            style={{
                              height: `${Math.max(0, Math.min(100, ph.pctB || 0))}%`,
                              background: '#3b82f6',
                              borderRadius: '8px 8px 0 0',
                              flex: 1,
                            }}
                            title={`${p2}: ${Number(ph?.pctB ?? 0).toFixed(1)}% (${ph.winsB ?? 0}/${ph.total ?? 0})`}
                          />
                        </div>
                        {/* Numeric values below bars */}
                        <div className={styles.phasePercents}>
                          <div>{`${Number(ph?.pctA ?? 0).toFixed(1)}%`}</div>
                          <div>{`${Number(ph?.pctB ?? 0).toFixed(1)}%`}</div>
                        </div>
                        <div className={styles.barIndex}>{ph.total > 0 ? `${ph.total} rallies` : '—'}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Match Metrics (visible only right after selecting a video; hidden after Fetch/Compare/Search) */}
          {(() => {
            const showMetrics = selectedVideo !== 'none' && Array.isArray(rallies) && rallies.length > 0 && !hasUserAction;
            if (!showMetrics) return null;
            return (
              (() => {
                const n = rallies.length;
                // Total rallies should reflect the union of JSON summary and CSV tracking RallyIDs
                const getId = (r) => r?.rally_id ?? r?.RallyID ?? r?.id ?? r?.number ?? r?.rallyNo;
                const jsonIds = Array.isArray(rallies)
                  ? rallies.map(r => Number(getId(r))).filter(Number.isFinite)
                  : [];
                let csvIds = [];
                try {
                  if (Array.isArray(trackingData) && trackingData.length) {
                    csvIds = trackingData.map(d => Number(d?.RallyID)).filter(Number.isFinite);
                  }
                } catch {}
                const totalRallies = (() => {
                  try {
                    const uniq = new Set([...jsonIds, ...csvIds]);
                    return uniq.size || n;
                  } catch { return n; }
                })();
                const num = (v) => {
                  const x = Number(v);
                  return Number.isFinite(x) ? x : 0;
                };
              const pickNum = (obj, keys) => {
                for (const k of keys) {
                  const v = obj?.[k];
                  if (v != null && v !== '' && Number.isFinite(Number(v))) return Number(v);
                }
                return 0;
              };
              const durOf = (r) => {
                const direct = pickNum(r, ['duration_s', 'duration']);
                if (direct) return direct;
                const s = r?.stitched_time?.stitched_start_s;
                const e = r?.stitched_time?.stitched_end_s;
                return (Number.isFinite(Number(e)) && Number.isFinite(Number(s))) ? (Number(e) - Number(s)) : 0;
              };
              const distAOf = (r) => pickNum(r, ['dist_A_m','distance_A_m','distance_player_1_m','distance_p1_m']);
              const distBOf = (r) => pickNum(r, ['dist_B_m','distance_B_m','distance_player_2_m','distance_p2_m']);
              const shotsAOf = (r) => {
                const fromObj = r?.hits_count?.A ?? r?.shots?.A ?? r?.shots_player_1 ?? r?.hits_player_1 ?? r?.strokes_p1;
                return num(fromObj);
              };
              const shotsBOf = (r) => {
                const fromObj = r?.hits_count?.B ?? r?.shots?.B ?? r?.shots_player_2 ?? r?.hits_player_2 ?? r?.strokes_p2;
                return num(fromObj);
              };

              const totalDistA = rallies.reduce((acc, r) => acc + num(distAOf(r)), 0);
              const totalDistB = rallies.reduce((acc, r) => acc + num(distBOf(r)), 0);
              const totalShotsA = rallies.reduce((acc, r) => acc + num(shotsAOf(r)), 0);
              const totalShotsB = rallies.reduce((acc, r) => acc + num(shotsBOf(r)), 0);
              const avgDur = (() => {
                const sumDur = rallies.reduce((acc, r) => acc + num(durOf(r)), 0);
                return n ? (sumDur / n) : 0;
              })();

              const { p1, p2 } = getPlayerNames();
              const distSum = totalDistA + totalDistB || 0;
              const shotsSum = totalShotsA + totalShotsB || 0;
              const distPctA = distSum ? Math.round((totalDistA / distSum) * 100) : 0;
              const shotsPctA = shotsSum ? Math.round((totalShotsA / shotsSum) * 100) : 0;

              const currentVideoLabel = (() => {
                try {
                  const opt = Array.isArray(VIDEO_OPTIONS)
                    ? VIDEO_OPTIONS.find(o => o.value === selectedVideo)
                    : null;
                  return (opt && (opt.label || opt.value)) || (selectedVideo || 'n');
                } catch {
                  return selectedVideo || 'n';
                }
              })();

              // If authenticated (e.g., coach login), ensure trial flags are cleared so full features are available
              if (isAuthed) {
                try {
                  sessionStorage.removeItem('PG_TRIAL_MODE');
                  sessionStorage.removeItem('PG_TRIAL_START');
                  sessionStorage.removeItem('PG_TRIAL_FORCE_RANDOM');
                } catch {}
              }

              return (
                <>
                  <div className={styles.videoSummaryHeading}>{currentVideoLabel} Summary</div>
                  <div className={styles.metricsGrid}>
                    <div className={styles.metricCard}>
                      <div className={styles.headerRow}>
                        <div className={styles.iconCircle}>📏</div>
                        <div className={styles.metricTitle}>Distance covered</div>
                      </div>
                      <div className={styles.metricRow}>
                        <span className={styles.pill}>{p1}</span>
                        <span className={styles.valueLarge}>{totalDistA.toFixed(1)} m</span>
                      </div>
                      <div className={styles.metricRow}>
                        <span className={styles.pill}>{p2}</span>
                        <span className={styles.valueLarge}>{totalDistB.toFixed(1)} m</span>
                      </div>
                      <div className={styles.percentRow}>
                        <span>{p1} {distPctA}%</span>
                        <span>{100 - distPctA}% {p2}</span>
                      </div>
                      <div className={styles.progressTrack}>
                        <div className={styles.progressFillA} style={{ width: `${distPctA}%` }} />
                        <div className={styles.progressFillB} style={{ left: `${distPctA}%`, width: `${100 - distPctA}%` }} />
                      </div>
                    </div>
                    <div className={styles.metricCard}>
                      <div className={styles.headerRow}>
                        <div className={styles.iconCircle}>🎯</div>
                        <div className={styles.metricTitle}>Total shots</div>
                      </div>
                      <div className={styles.metricRow}>
                        <span className={styles.pill}>{p1}</span>
                        <span className={styles.valueLarge}>{totalShotsA}</span>
                      </div>
                      <div className={styles.metricRow}>
                        <span className={styles.pill}>{p2}</span>
                        <span className={styles.valueLarge}>{totalShotsB}</span>
                      </div>
                      <div className={styles.percentRow}>
                        <span>{p1} {shotsPctA}%</span>
                        <span>{100 - shotsPctA}% {p2}</span>
                      </div>  
                      <div className={styles.progressTrack}>
                        <div className={styles.progressFillA} style={{ width: `${shotsPctA}%` }} />
                        <div className={styles.progressFillB} style={{ left: `${shotsPctA}%`, width: `${100 - shotsPctA}%` }} />
                      </div>
                    </div>
                    <div className={styles.metricCard}>
                      <div className={styles.headerRow}>
                        <div className={styles.iconCircle}>📊</div>
                        <div className={styles.metricTitle}>Total rallies</div>
                      </div>
                      <div className={styles.valueLarge} style={{ textAlign: 'center' }}>{totalRallies}</div>
                      <div className={styles.footerHint}>across selected match</div>
                    </div>
                  <div className={styles.metricCard}>
                    <div className={styles.headerRow}>
                      <div className={styles.iconCircle}>⏱️</div>
                      <div className={styles.metricTitle}>Avg rally length</div>
                    </div>
                    <div className={styles.valueLarge} style={{ textAlign: 'center' }}>{avgDur.toFixed(1)} s</div>
                    <div className={styles.footerHint}>across all rallies</div>
                  </div>
                  </div>
                </>
              );
            })()
            );
          })()}

          {/* Cumulative Rally Range Analysis Table (shown right after metrics when range is active) */}
          {fetchedCheckboxes.cumulative && compareClicked && (() => {
    try {
      const r1 = fetchedRallyIds?.[0];
      const r2 = fetchedRallyIds?.[1];
      const isValidId = (id) => !(id === null || id === undefined || id === 'none' || id === 'undefined' || String(id).trim() === '');
      if (!isValidId(r1) || !isValidId(r2)) return null;
      const stats = computeCumulativeStats(r1, r2);
      if (!stats) return null;
      if (stats.empty) {
        return (
          <div className={styles.rallyDataSection}>
            <h3>Rally Range Analysis</h3>
            <div className={styles.statRow}><span className={styles.statLabel}>Info</span><span className={styles.statValue}>No rallies found in the selected range.</span></div>
          </div>
        );
      }
      const { p1, p2 } = getPlayerNames();
      const rangeLabel = `${r1} – ${r2}`;
      return (
        <div className={styles.rallyDataSection}>
          <h3>Rally Range Analysis</h3>
          <div className={styles.statGroup}>
            <div className={styles.statRow}>
              <span className={styles.statLabel}>Range</span>
              <span className={styles.statValue}>{rangeLabel}</span>
            </div>
            <div className={styles.statRow}>
              <span className={styles.statLabel}>Total Rallies</span>
              <span className={styles.statValue}>{stats.totalRallies}</span>
            </div>
            <div className={styles.statRow}>
              <span className={styles.statLabel}>Total Wins</span>
              <span className={styles.statValue}>{p1}: {stats.wins?.A ?? 0} | {p2}: {stats.wins?.B ?? 0}</span>
            </div>
            <div className={styles.statRow}>
              <span className={styles.statLabel}>Total Duration</span>
              <span className={styles.statValue}>{Number(stats.duration || 0).toFixed(1)} s</span>
            </div>
            <div className={styles.statRow}>
              <span className={styles.statLabel}>Total Score</span>
              <span className={styles.statValue}>{p1}: {stats.score?.A ?? 0} | {p2}: {stats.score?.B ?? 0}</span>
            </div>
            <div className={styles.statRow}>
              <span className={styles.statLabel}>Distance Covered</span>
              <span className={styles.statValue}>{p1}: {(stats.distance?.A ?? 0).toFixed(1)} m | {p2}: {(stats.distance?.B ?? 0).toFixed(1)} m</span>
            </div>
            <div className={styles.statRow}>
              <span className={styles.statLabel}>Total Hits</span>
              <span className={styles.statValue}>{p1}: {stats.hits?.A ?? 0} | {p2}: {stats.hits?.B ?? 0}</span>
            </div>
            {Number(stats.missingCount || 0) > 0 && (
              <div className={styles.statRow}>
                <span className={styles.statLabel}>Note</span>
                <span className={styles.statValue}>{stats.missingCount} rally(ies) in the range were not found in summary data.</span>
              </div>
            )}
          </div>
        </div>
      );
    } catch (e) {
      return null;
    }
  })()}

          {/* Single/Multi Rally Analysis Cards (when not cumulative). Renders 1..N cards for all valid fetched IDs */}
          {!fetchedCheckboxes.cumulative && compareClicked && (() => {
    try {
      const isValidId = (id) => !(id === null || id === undefined || id === 'none' || id === 'undefined' || String(id).trim() === '');
      const validIds = Array.isArray(fetchedRallyIds) ? fetchedRallyIds.filter(isValidId) : [];
      if (validIds.length === 0) return null;

      const findRally = (rid) => {
        const arr = (Array.isArray(rallies) && rallies.length)
          ? rallies
          : (Array.isArray(matchStats?.rallies) ? matchStats.rallies : []);
        if (!Array.isArray(arr)) return null;
        return arr.find(r => String(r?.rally_id ?? r?.RallyID ?? r?.id ?? r?.number ?? r?.rallyNo) === String(rid)) || null;
      };

      const num = (v) => {
        const x = Number(v);
        return Number.isFinite(x) ? x : 0;
      };
      const pickNum = (obj, keys) => {
        for (const k of keys) {
          const v = obj?.[k];
          if (v != null && v !== '' && Number.isFinite(Number(v))) return Number(v);
        }
        return 0;
      };
      const durOf = (r) => {
        const direct = pickNum(r, ['duration_s', 'duration']);
        if (direct) return direct;
        const s = r?.stitched_time?.stitched_start_s;
        const e = r?.stitched_time?.stitched_end_s;
        return (Number.isFinite(Number(e)) && Number.isFinite(Number(s))) ? (Number(e) - Number(s)) : 0;
      };
      const distAOf = (r) => pickNum(r, ['dist_A_m','distance_A_m','distance_player_1_m','distance_p1_m']);
      const distBOf = (r) => pickNum(r, ['dist_B_m','distance_B_m','distance_player_2_m','distance_p2_m']);
      const hitsAOf = (r) => num(r?.hits_count?.A ?? r?.shots?.A ?? r?.shots_player_1 ?? r?.hits_player_1 ?? r?.strokes_p1);
      const hitsBOf = (r) => num(r?.hits_count?.B ?? r?.shots?.B ?? r?.shots_player_2 ?? r?.hits_player_2 ?? r?.strokes_p2);
      const scoreAOf = (r) => {
  const nested = r?.score?.A ?? r?.score?.a ?? r?.score?.player_1 ?? r?.score?.p1;
  if (nested != null && nested !== '' && Number.isFinite(Number(nested))) return Number(nested);
  return pickNum(r, ['score_A', 'scoreA', 'score_player_1', 'score_p1', 'p1_score', 'A_score', 'scoreBeforeA', 'score_before_A']);
};
      const scoreBOf = (r) => {
  const nested = r?.score?.B ?? r?.score?.b ?? r?.score?.player_2 ?? r?.score?.p2;
  if (nested != null && nested !== '' && Number.isFinite(Number(nested))) return Number(nested);
  return pickNum(r, ['score_B', 'scoreB', 'score_player_2', 'score_p2', 'p2_score', 'B_score', 'scoreBeforeB', 'score_before_B']);
};
      const { p1, p2 } = getPlayerNames();

      const renderCard = (rid) => {
        const rally = findRally(rid);
        if (!rally) {
          return (
            <div key={`rally-card-${rid}`} className={styles.rallyDataSection}>
              <h3>Rally Data</h3>
              <div className={styles.statGroup}>
                <h4>Rally {rid}</h4>
                <div className={styles.statRow}><span className={styles.statLabel}>Info</span><span className={styles.statValue}>Rally not found in summary data.</span></div>
              </div>
            </div>
          );
        }

        const winner = (() => {
          const w = rally?.winner ?? rally?.winner_player ?? rally?.rally_winner;
          const s = String(w || '').toUpperCase();
          if (s === 'A') return 'A';
          if (s === 'B') return 'B';
          return '-';
        })();
        const scoreA = scoreAOf(rally);
        const scoreB = scoreBOf(rally);

        return (
          <div key={`rally-card-${rid}`} className={styles.rallyDataSection}>
            <h3>Rally Data</h3>

            <div className={styles.statGroup}>
              <h4>Rally {rid}</h4>
              <div className={styles.statRow}>
                <span className={styles.statLabel}>Winner</span>
                <span className={styles.statValue}>{winner === 'A' ? p1 : winner === 'B' ? p2 : '-'}</span>
              </div>
              <div className={styles.statRow}>
                <span className={styles.statLabel}>Duration</span>
                <span className={styles.statValue}>{durOf(rally).toFixed(1)}s</span>
              </div>
              <div className={styles.statRow}>
                <span className={styles.statLabel}>Score (as of this rally)</span>
                <span className={styles.statValue}>{Number.isFinite(scoreA) || Number.isFinite(scoreB) ? `${scoreA}-${scoreB}` : '-'}</span>
              </div>
            </div>

            <div className={styles.statGroup}>
              <h4>Distance Covered</h4>
              <div className={styles.statRow}>
                <span className={styles.statLabel}>{p1}</span>
                <span className={styles.statValue}>{distAOf(rally).toFixed(1)}m</span>
              </div>
              <div className={styles.statRow}>
                <span className={styles.statLabel}>{p2}</span>
                <span className={styles.statValue}>{distBOf(rally).toFixed(1)}m</span>
              </div>
            </div>

            <div className={styles.statGroup}>
              <h4>Hits Made</h4>
              <div className={styles.statRow}>
                <span className={styles.statLabel}>{p1}</span>
                <span className={styles.statValue}>{hitsAOf(rally)}</span>
              </div>
              <div className={styles.statRow}>
                <span className={styles.statLabel}>{p2}</span>
                <span className={styles.statValue}>{hitsBOf(rally)}</span>
              </div>
            </div>
          </div>
        );
      };

      return (
        <div className={`${styles.rallyDataCompare} ${validIds.length === 1 ? styles.rallyDataCompareSingle : ''}`}>
          {validIds.map((rid) => renderCard(rid))}
        </div>
      );
    } catch (e) {
      return null;
    }
  })()}

          {/* Player Tracking Visualization just below the heading */}
          {fetchedCheckboxes.tracking && compareClicked && (
            <div className={styles.trackingContainer}>
              {/*trackingLoading && <div>Loading player tracking...</div>*/}
              {trackingError && <div style={{ color: 'red' }}>{trackingError}</div>}
              {trackingData && (() => {
                // Filter data based on last fetched rallies
                const r1 = fetchedRallyIds?.[0];
                const r2 = fetchedRallyIds?.[1];
                const isValidId = (id) => !(id === null || id === undefined || id === 'none' || id === 'undefined' || String(id).trim() === '');
                const hasR2 = isValidId(r2);
                
                // If no rallies are selected, don't show anything
                if (!isValidId(r1) && !hasR2) {
                  return null;
                }
                
                // Filter data for selected rallies
                const clean = (arr) => arr
                  .map(it => ({
                    ...it,
                    frame: Number(it.frame),
                    mid_x: Number(it.mid_x),
                    mid_y: Number(it.mid_y)
                  }))
                  .filter(it => Number.isFinite(it.frame) && Number.isFinite(it.mid_x) && Number.isFinite(it.mid_y));
                // Build data for the two selected rallies (single rally paths handled below)
                // Non-cumulative default filters (single rally each)
                let filteredData1 = isValidId(r1) ? clean(trackingData.filter(item => String(item.RallyID) === String(r1))) : [];
                let filteredData2 = hasR2 ? clean(trackingData.filter(item => String(item.RallyID) === String(r2))) : [];
                let filteredHits1 = isValidId(r1) && Array.isArray(hitsData) ? hitsData.filter(h => String(h.RallyID) === String(r1)) : [];
                let filteredHits2 = hasR2 && Array.isArray(hitsData) ? hitsData.filter(h => String(h.RallyID) === String(r2)) : [];
                let title1 = isValidId(r1) ? `TRAIL OF RALLY ${r1}` : '';
                let title2 = hasR2 ? `TRAIL OF RALLY ${r2}` : '';
                
                // If only one rally is selected, show a single canvas
                if ((isValidId(r1) && !hasR2) || (!isValidId(r1) && hasR2)) {
                  const dataToShow = isValidId(r1) ? filteredData1 : filteredData2;
                  const hitsToShow = isValidId(r1) ? filteredHits1 : filteredHits2;
                  return (
                    <div className={`${styles.trackingRow} ${styles.centerRow}`}>
                      <div className={styles.trackingCanvasWrapper}>
                        <div className={styles.rallyHeader} style={{ width: '100%', maxWidth: '320px', margin: '0 auto 6px' }}>
                          <h4>{isValidId(r1) ? title1 : title2}</h4>
                          <button
                            type="button"
                            className={`${styles.legendToggleBtn} ${legendVisible ? styles.legendOn : styles.legendOff}`}
                            onClick={() => setLegendVisible(v => !v)}
                            aria-pressed={legendVisible}
                            aria-label="Toggle legend"
                          >
                            {legendVisible ? 'Legend' : 'Legend'}
                          </button>
                        </div>
                        <PlayerTrackingCanvas
                          data={dataToShow}
                          hits={hitsToShow}
                          width={320}
                          height={576}
                          style={{ width: '100%', maxWidth: '320px', margin: '8px auto 16px' }}
                          showLegend={legendVisible}
                          showTitle={true}
                          pathColors={{ A: '#ef4444', B: '#60A5FA' }}
                          pathStrokeWidth={strokeWidth}
                          endpointStrokeWidth={5}
                          netColor="#4A5568"
                          netLineWidthScale={0.02}
                        />
                      </div>
                    </div>
                  );
                }
                
                // If both rallies are selected
                // In cumulative mode, render a single aggregated trail over [r1..r2]
                if (fetchedCheckboxes.cumulative) {
                  const localIndexOf = (rid) => {
                    if (!Array.isArray(rallies)) return -1;
                    return rallies.findIndex(r => String(r?.rally_id ?? r?.RallyID ?? r?.id ?? r?.number ?? r?.rallyNo) === String(rid));
                  };
                  const localRallyIdAt = (idx) => {
                    const r = rallies?.[idx];
                    return r?.rally_id ?? r?.RallyID ?? r?.id ?? r?.number ?? r?.rallyNo;
                  };
                  const i1 = localIndexOf(r1);
                  const i2 = localIndexOf(r2);
                  const startIdx = Math.min(i1, i2);
                  const endIdx = Math.max(i1, i2);
                  const aggRallyIds = [];
                  for (let i = startIdx; i <= endIdx; i++) {
                    const rid = localRallyIdAt(i);
                    if (rid != null) aggRallyIds.push(String(rid));
                  }
                  const rallySet = new Set(aggRallyIds);
                  const dataAgg = clean(trackingData.filter(item => rallySet.has(String(item.RallyID))));
                  const hitsAgg = Array.isArray(hitsData) ? hitsData.filter(h => rallySet.has(String(h.RallyID))) : [];
                  const titleAgg = `CUMULATIVE TRAIL RALLIES ${r1} – ${r2}`;
                  return (
                    <div className={`${styles.trackingRow} ${styles.centerRow}`}>
                      <div className={styles.trackingCanvasWrapper}>
                        <div className={styles.rallyHeader} style={{ width: '100%', maxWidth: '320px', margin: '0 auto 6px' }}>
                          <h4>{titleAgg}</h4>
                          <button
                            type="button"
                            className={`${styles.legendToggleBtn} ${legendVisible ? styles.legendOn : styles.legendOff}`}
                            onClick={() => setLegendVisible(v => !v)}
                            aria-pressed={legendVisible}
                            aria-label="Toggle legend"
                          >
                            {legendVisible ? 'Legend' : 'Legend'}
                          </button>
                        </div>
                        <PlayerTrackingCanvas
                          data={dataAgg}
                          hits={hitsAgg}
                          width={320}
                          height={576}
                          style={{ width: '100%', maxWidth: '320px', margin: '8px auto 16px' }}
                          showLegend={legendVisible}
                          showTitle={true}
                          pathColors={{ A: '#ef4444', B: '#60A5FA' }}
                          pathStrokeWidth={strokeWidth}
                          endpointStrokeWidth={5}
                          netColor="#4A5568"
                          netLineWidthScale={0.02}
                        />
                      </div>
                    </div>
                  );
                }

                // Non-cumulative: show them side by side
                return (
                  <div className={styles.trackingRow}>
                    <div key={`rally-left-${r1}`} className={styles.trackingCanvasWrapper}>
                      <div className={styles.rallyHeader} style={{ width: '100%', margin: '0 0 6px' }}>
                        <h4>{title1}</h4>
                        <button
                          type="button"
                          className={styles.legendToggleBtn}
                          style={{ visibility: 'hidden' }}
                          aria-hidden="true"
                          tabIndex={-1}
                        >
                          Hide legend
                        </button>
                      </div>
                      <PlayerTrackingCanvas
                        key={`canvas-${r1}`}
                        data={filteredData1}
                        hits={filteredHits1}
                        width={280}
                        height={504}
                        style={{ width: '100%', margin: '8px 0 12px' }}
                        showLegend={legendVisible}
                        showTitle={true}
                        pathColors={{ A: '#ef4444', B: '#60A5FA' }}
                        pathStrokeWidth={strokeWidth}
                        endpointStrokeWidth={5}
                        netColor="#4A5568"
                        netLineWidthScale={0.02}
                      />
                    </div>
                    <div key={`rally-right-${r2}`} className={styles.trackingCanvasWrapper}>
                      <div className={styles.rallyHeader} style={{ width: '100%', margin: '0 0 6px' }}>
                        <h4>{title2}</h4>
                        <button
                          type="button"
                          className={`${styles.legendToggleBtn} ${legendVisible ? styles.legendOn : styles.legendOff}`}
                          onClick={() => setLegendVisible(v => !v)}
                          aria-pressed={legendVisible}
                          aria-label="Toggle legend"
                        >
                          {legendVisible ? 'Legend' : 'Legend'}
                        </button>
                      </div>
                      <PlayerTrackingCanvas
                        key={`canvas-${r2}`}
                        data={filteredData2}
                        hits={filteredHits2}
                        width={280}
                        height={504}
                        style={{ width: '100%', margin: '8px 0 12px' }}
                        showLegend={legendVisible}
                        showTitle={true}
                        pathColors={{ A: '#ef4444', B: '#60A5FA' }}
                        pathStrokeWidth={strokeWidth}
                        endpointStrokeWidth={5}
                        netColor="#4A5568"
                        netLineWidthScale={0.02}
                      />
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
          {/* Occupancy Heatmap Visualization (independent of tracking) */}
          {fetchedCheckboxes.heatmap && compareClicked && (
            <div className={styles.trackingContainer}>
              {/*trackingLoading && <div>Loading heatmap data...</div>*/}
              {trackingError && <div style={{ color: 'red' }}>{trackingError}</div>}
              {trackingData && (() => {
                const r1 = fetchedRallyIds?.[0];
                const r2 = fetchedRallyIds?.[1];
                const hasR1 = r1 && r1 !== 'none' && r1 !== 'undefined';
                const hasR2 = r2 && r2 !== 'none' && r2 !== 'undefined';
                if (!hasR1 && !hasR2) return null;
                const clean = (arr) => arr
                  .map(it => ({
                    ...it,
                    frame: Number(it.frame),
                    mid_x: Number(it.mid_x),
                    mid_y: Number(it.mid_y)
                  }))
                  .filter(it => Number.isFinite(it.frame) && Number.isFinite(it.mid_x) && Number.isFinite(it.mid_y));
                // Build data for the two selected rallies (single rally paths handled below)
                let filteredData1 = hasR1 ? clean(trackingData.filter(item => String(item.RallyID) === String(r1))) : [];
                let filteredData2 = hasR2 ? clean(trackingData.filter(item => String(item.RallyID) === String(r2))) : [];
                let title1 = hasR1 ? `HEATMAP OF RALLY ${r1}` : '';
                let title2 = hasR2 ? `HEATMAP OF RALLY ${r2}` : '';
                if ((hasR1 && !hasR2) || (!hasR1 && hasR2)) {
                  const dataToShow = hasR1 ? filteredData1 : filteredData2;
                  return (
                    <div className={`${styles.trackingRow} ${styles.centerRow}`}>
                      <div className={styles.trackingCanvasWrapper}>
                        <div className={styles.rallyHeader} style={{ width: '100%', maxWidth: '320px', margin: '0 auto 6px' }}>
                          <h4>{hasR1 ? title1 : title2}</h4>
                          <button
                            type="button"
                            className={`${styles.legendToggleBtn} ${legendVisible ? styles.legendOn : styles.legendOff}`}
                            onClick={() => setLegendVisible(v => !v)}
                            aria-pressed={legendVisible}
                            aria-label="Toggle legend"
                          >
                            {legendVisible ? 'Legend' : 'Legend'}
                          </button>
                        </div>
                        <OccupancyHeatmapCanvas
                          data={dataToShow}
                          width={320}
                          height={576}
                          style={{ width: '100%', maxWidth: '320px', margin: '8px auto 16px' }}
                          showLegend={legendVisible}
                        />
                      </div>
                    </div>
                  );
                }
                // Two rallies selected: if cumulative, render a single aggregated heatmap over the contiguous range [r1..r2]
                if (fetchedCheckboxes.cumulative) {
                  const localIndexOf = (rid) => {
                    if (!Array.isArray(rallies)) return -1;
                    return rallies.findIndex(r => String(r?.rally_id ?? r?.RallyID ?? r?.id ?? r?.number ?? r?.rallyNo) === String(rid));
                  };
                  const localRallyIdAt = (idx) => {
                    const r = rallies?.[idx];
                    return r?.rally_id ?? r?.RallyID ?? r?.id ?? r?.number ?? r?.rallyNo;
                  };
                  const i1 = localIndexOf(r1);
                  const i2 = localIndexOf(r2);
                  const startIdx = Math.min(i1, i2);
                  const endIdx = Math.max(i1, i2);
                  const aggRallyIds = [];
                  for (let i = startIdx; i <= endIdx; i++) {
                    const rid = localRallyIdAt(i);
                    if (rid != null) aggRallyIds.push(String(rid));
                  }
                  const rallySet = new Set(aggRallyIds);
                  const dataAgg = clean(trackingData.filter(item => rallySet.has(String(item.RallyID))));
                  const titleAgg = `CUMULATIVE HEATMAP RALLIES ${r1} – ${r2}`;
                  return (
                    <div className={`${styles.trackingRow} ${styles.centerRow}`}>
                      <div className={styles.trackingCanvasWrapper}>
                        <div className={styles.rallyHeader} style={{ width: '100%', maxWidth: '320px', margin: '0 auto 6px' }}>
                          <h4>{titleAgg}</h4>
                          <button
                            type="button"
                            className={`${styles.legendToggleBtn} ${legendVisible ? styles.legendOn : styles.legendOff}`}
                            onClick={() => setLegendVisible(v => !v)}
                            aria-pressed={legendVisible}
                            aria-label="Toggle legend"
                          >
                            {legendVisible ? 'Legend' : 'Legend'}
                          </button>
                        </div>
                        <OccupancyHeatmapCanvas
                          data={dataAgg}
                          width={320}
                          height={576}
                          style={{ width: '100%', maxWidth: '320px', margin: '8px auto 16px' }}
                          showLegend={legendVisible}
                        />
                      </div>
                    </div>
                  );
                }
                return (
                  <div className={styles.trackingRow}>
                    <div className={styles.trackingCanvasWrapper}>
                      <div className={styles.rallyHeader} style={{ width: '100%', margin: '0 0 6px' }}>
                        <h4>{title1}</h4>
                        <button
                          type="button"
                          className={styles.legendToggleBtn}
                          style={{ visibility: 'hidden' }}
                          aria-hidden="true"
                          tabIndex={-1}
                        >
                          Hide legend
                        </button>
                      </div>
                      <OccupancyHeatmapCanvas
                        data={filteredData1}
                        width={280}
                        height={504}
                        style={{ width: '100%', margin: '8px 0 12px' }}
                        showLegend={legendVisible}
                      />
                    </div>
                    <div className={styles.trackingCanvasWrapper}>
                      <div className={styles.rallyHeader} style={{ width: '100%', margin: '0 0 6px' }}>
                        <h4>{title2}</h4>
                        <button
                          type="button"
                          className={`${styles.legendToggleBtn} ${legendVisible ? styles.legendOn : styles.legendOff}`}
                          onClick={() => setLegendVisible(v => !v)}
                          aria-pressed={legendVisible}
                          aria-label="Toggle legend"
                        >
                          {legendVisible ? 'Legend' : 'Legend'}
                        </button>
                      </div>
                      <OccupancyHeatmapCanvas
                        data={filteredData2}
                        width={280}
                        height={504}
                        style={{ width: '100%', margin: '8px 0 12px' }}
                        showLegend={legendVisible}
                      />
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {/* Occupancy Grid Visualization (independent of tracking/heatmap) */}
          {fetchedCheckboxes.occupancy && selectedVideo !== 'none' && compareClicked && (
            <div className={styles.trackingContainer}>
              {(() => {
                const videoOption = VIDEO_OPTIONS.find(opt => opt.value === selectedVideo);
                if (!videoOption) return null;
                const csvUrl = `${videoOption.basePath}occupancy/${videoOption.value}_occupancy.csv`;

                const r1 = fetchedRallyIds?.[0];
                const r2 = fetchedRallyIds?.[1];
                const hasR1 = r1 && r1 !== 'none' && r1 !== 'undefined';
                const hasR2 = r2 && r2 !== 'none' && r2 !== 'undefined';
                if (!hasR1 && !hasR2) return null;

                // Single rally selected
                if ((hasR1 && !hasR2) || (!hasR1 && hasR2)) {
                  const rallyId = hasR1 ? r1 : r2;
                  // Filter tracking points for this rally to enable blending in GridOccupancyCanvas
                  const clean = (arr) => arr
                    .map(it => ({
                      ...it,
                      frame: Number(it.frame),
                      mid_x: Number(it.mid_x),
                      mid_y: Number(it.mid_y)
                    }))
                    .filter(it => Number.isFinite(it.frame) && Number.isFinite(it.mid_x) && Number.isFinite(it.mid_y));
                  const trackingPts = Array.isArray(trackingData)
                    ? clean(trackingData.filter(item => String(item.RallyID) === String(rallyId)))
                    : [];
                  return (
                    <div className={`${styles.trackingRow} ${styles.centerRow}`}>
                      <div className={styles.trackingCanvasWrapper}>
                        <div className={styles.rallyHeader} style={{ width: '100%', maxWidth: '320px', margin: '0 auto 6px' }}>
                          <h4>OCCUPANCY OF RALLY {rallyId}</h4>
                          <button
                            type="button"
                            className={`${styles.legendToggleBtn} ${legendVisible ? styles.legendOn : styles.legendOff}`}
                            onClick={() => setLegendVisible(v => !v)}
                            aria-pressed={legendVisible}
                            aria-label="Toggle legend"
                          >
                            {legendVisible ? 'Legend' : 'Legend'}
                          </button>
                        </div>
                        <GridOccupancyCanvas
                          csvUrl={csvUrl}
                          width={320}
                          height={576}
                          gridCols={2}
                          gridRows={6}
                          rallyId={rallyId}
                          showLegend={legendVisible}
                          trackingPoints={trackingPts}
                          blendWeightCsv={0.5}
                        />
                      </div>
                    </div>
                  );
                }

                // Two rallies selected
                // If cumulative mode is enabled, render a single aggregated grid over the range [r1..r2]
                if (fetchedCheckboxes.cumulative) {
                  // Local helpers to avoid external dependencies
                  const localIndexOf = (rid) => {
                    if (!Array.isArray(rallies)) return -1;
                    return rallies.findIndex(r => String(r?.rally_id ?? r?.RallyID ?? r?.id ?? r?.number ?? r?.rallyNo) === String(rid));
                  };
                  const localRallyIdAt = (idx) => {
                    const r = rallies?.[idx];
                    return r?.rally_id ?? r?.RallyID ?? r?.id ?? r?.number ?? r?.rallyNo;
                  };

                  const idx1 = localIndexOf(r1);
                  const idx2 = localIndexOf(r2);
                  const startIdx = Math.min(idx1, idx2);
                  const endIdx = Math.max(idx1, idx2);

                  // Build ordered list of rally IDs in range
                  const aggRallyIds = [];
                  for (let i = startIdx; i <= endIdx; i++) {
                    const rid = localRallyIdAt(i);
                    if (rid != null) aggRallyIds.push(String(rid));
                  }

                  // Combine tracking points across the same range
                  const clean = (arr) => arr
                    .map(it => ({
                      ...it,
                      frame: Number(it.frame),
                      mid_x: Number(it.mid_x),
                      mid_y: Number(it.mid_y)
                    }))
                    .filter(it => Number.isFinite(it.frame) && Number.isFinite(it.mid_x) && Number.isFinite(it.mid_y));
                  const rallySet = new Set(aggRallyIds.map(String));
                  const trackingPtsAgg = Array.isArray(trackingData)
                    ? clean(trackingData.filter(item => rallySet.has(String(item.RallyID))))
                    : [];

                  const titleAgg = `CUMULATIVE OCCUPANCY RALLIES ${r1} – ${r2}`;
                  return (
                    <div className={`${styles.trackingRow} ${styles.centerRow}`}>
                      <div className={styles.trackingCanvasWrapper}>
                        <div className={styles.rallyHeader} style={{ width: '100%', maxWidth: '320px', margin: '0 auto 6px' }}>
                          <h4>{titleAgg}</h4>
                          <button
                            type="button"
                            className={`${styles.legendToggleBtn} ${legendVisible ? styles.legendOn : styles.legendOff}`}
                            onClick={() => setLegendVisible(v => !v)}
                            aria-pressed={legendVisible}
                            aria-label="Toggle legend"
                          >
                            {legendVisible ? 'Legend' : 'Legend'}
                          </button>
                        </div>
                        <GridOccupancyCanvas
                          csvUrl={csvUrl}
                          width={320}
                          height={576}
                          gridCols={2}
                          gridRows={6}
                          rallyIds={aggRallyIds}
                          showLegend={legendVisible}
                          trackingPoints={trackingPtsAgg}
                          blendWeightCsv={0.5}
                        />
                      </div>
                    </div>
                  );
                }

                return (
                  <div className={styles.trackingRow}>
                    <div className={styles.trackingCanvasWrapper}>
                      <div className={styles.rallyHeader}>
                        <h4>OCCUPANCY OF RALLY {r1}</h4>
                        <button
                          type="button"
                          className={styles.legendToggleBtn}
                          style={{ visibility: 'hidden' }}
                          aria-hidden="true"
                          tabIndex={-1}
                        >
                          Hide legend
                        </button>
                      </div>
                      {(() => {
                        const clean = (arr) => arr
                          .map(it => ({
                            ...it,
                            frame: Number(it.frame),
                            mid_x: Number(it.mid_x),
                            mid_y: Number(it.mid_y)
                          }))
                          .filter(it => Number.isFinite(it.frame) && Number.isFinite(it.mid_x) && Number.isFinite(it.mid_y));
                        const trackingPts1 = Array.isArray(trackingData)
                          ? clean(trackingData.filter(item => String(item.RallyID) === String(r1)))
                          : [];
                        return (
                      <GridOccupancyCanvas
                        csvUrl={csvUrl}
                        width={280}
                        height={504}
                        gridCols={2}
                        gridRows={6}
                        rallyId={r1}
                        showLegend={legendVisible}
                        trackingPoints={trackingPts1}
                        blendWeightCsv={0.5}
                        style={{ width: '100%', margin: '8px 0 12px' }}
                      />
                        );
                      })()}
                    </div>
                    <div className={styles.trackingCanvasWrapper}>
                      <div className={styles.rallyHeader}>
                        <h4>OCCUPANCY OF RALLY {r2}</h4>
                        <button
                          type="button"
                          className={`${styles.legendToggleBtn} ${legendVisible ? styles.legendOn : styles.legendOff}`}
                          onClick={() => setLegendVisible(v => !v)}
                          aria-pressed={legendVisible}
                          aria-label="Toggle legend"
                        >
                          {legendVisible ? 'Legend' : 'Legend'}
                        </button>
                      </div>
                      {(() => {
                        const clean = (arr) => arr
                          .map(it => ({
                            ...it,
                            frame: Number(it.frame),
                            mid_x: Number(it.mid_x),
                            mid_y: Number(it.mid_y)
                          }))
                          .filter(it => Number.isFinite(it.frame) && Number.isFinite(it.mid_x) && Number.isFinite(it.mid_y));
                        const trackingPts2 = Array.isArray(trackingData)
                          ? clean(trackingData.filter(item => String(item.RallyID) === String(r2)))
                          : [];
                        return (
                      <GridOccupancyCanvas
                        csvUrl={csvUrl}
                        width={280}
                        height={504}
                        gridCols={2}
                        gridRows={6}
                        rallyId={r2}
                        showLegend={legendVisible}
                        trackingPoints={trackingPts2}
                        blendWeightCsv={0.5}
                        style={{ width: '100%', margin: '8px 0 12px' }}
                      />
                        );
                      })()}
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
          {/* Removed old tracking customization controls: Legend is now toggled per-visualization with an overlay button */}

          

          {/* Analytics Section (only show if showAnalytics) */}
          {showAnalytics && (
            <div className={styles.analyticsSection}>
              <div className={styles.analyticsRow}>
                <div className={styles.analyticsItem}>
                  <div className={styles.metricIcon}>
                    <svg viewBox="0 0 24 24" fill="currentColor">
                      <path d="M13.49 5.48c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm-3.6 13.9l1-4.4 2.1 2v6h2v-7.5l-2.1-2 .6-3c1.3 1.5 3.3 2.5 5.5 2.5v-2c-1.9 0-3.5-1-4.3-2.4l-1-1.6c-.4-.6-1-1-1.7-1-.3 0-.5.1-.8.1l-5.2 2.2v4.7h2v-3.4l1.8-.7-1.6 8.1-4.9-1-.4 2 7 1.4z"/>
                    </svg>
                  </div>
                  <div className={styles.percentageBadge}>+15%</div>
                  <span className={styles.mainValue}>{DUMMY_ANALYTICS.fastestSmash}</span>
                  <span className={styles.metricLabel}>Fastest recorded</span>
                  <span className={styles.metricTitle}>Fastest Smash</span>
                  <div className={styles.progressBar}>
                    <div className={styles.progressFill} style={{width: '85%'}}></div>
                  </div>
                </div>
                
                <div className={styles.analyticsItem}>
                  <div className={styles.metricIcon}>
                    <svg viewBox="0 0 24 24" fill="currentColor">
                      <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm6.36 14.83c-1.43-1.74-4.9-2.33-6.36-2.33s-4.93.59-6.36 2.33A7.95 7.95 0 0 1 4 12c0-4.41 3.59-8 8-8s8 3.59 8 8c0 1.82-.62 3.49-1.64 4.83zM12 6c-3.31 0-6 2.69-6 6s2.69 6 6 6 6-2.69 6-6-2.69-6-6-6z"/>
                    </svg>
                  </div>
                  <div className={styles.percentageBadge}>+8%</div>
                  <span className={styles.mainValue}>{DUMMY_ANALYTICS.avgDuration}</span>
                  <span className={styles.metricLabel}>Average duration</span>
                  <span className={styles.metricTitle}>Rally Length</span>
                  <div className={styles.progressBar}>
                    <div className={styles.progressFill} style={{width: '72%'}}></div>
                  </div>
                </div>
                
                <div className={styles.analyticsItem}>
                  <div className={styles.metricIcon}>
                    <svg viewBox="0 0 24 24" fill="currentColor">
                      <path d="M9 11H7v2h2v-2zm4 0h-2v2h2v-2zm4 0h-2v2h2v-2zm2-7h-1V2h-2v2H8V2H6v2H5c-1.1 0-1.99.9-1.99 2L3 20c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 16H5V9h14v11z"/>
                    </svg>
                  </div>
                  <div className={styles.percentageBadge}>+12%</div>
                  <span className={styles.mainValue}>{DUMMY_ANALYTICS.shotAccuracy}</span>
                  <span className={styles.metricLabel}>Success rate</span>
                  <span className={styles.metricTitle}>Shot Accuracy</span>
                  <div className={styles.progressBar}>
                    <div className={styles.progressFill} style={{width: '87%'}}></div>
                  </div>
                </div>
                
                <div className={styles.analyticsItem}>
                  <div className={styles.metricIcon}>
                    <svg viewBox="0 0 24 24" fill="currentColor">
                      <path d="M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8-3.58 8-8-3.58-8-8-8zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z"/>
                    </svg>
                  </div>
                  <div className={styles.percentageBadge}>-5%</div>
                  <span className={styles.mainValue}>{DUMMY_ANALYTICS.reactionTime}</span>
                  <span className={styles.metricLabel}>Average time</span>
                  <span className={styles.metricTitle}>Reaction Time</span>
                  <div className={styles.progressBar}>
                    <div className={styles.progressFill} style={{width: '65%'}}></div>
                  </div>
                </div>
              </div>
              <div className={styles.barChartWrapper}>
                <h3 className={styles.chartTitle}>Rally Intensity Over Time</h3>
                <BarChart data={DUMMY_ANALYTICS.rallyIntensity} />
              </div>
              <div className={styles.winPercentRow}>
                <div className={styles.winPercentItem}>
                  <span className={styles.winPercentLabel}>Win % (Initial)</span>
                  <div className={styles.winPercentBar}>
                    <div className={styles.winPercentFill} style={{width: `${DUMMY_ANALYTICS.winPercent.initial}%`}}></div>
                    <span>{DUMMY_ANALYTICS.winPercent.initial}%</span>
                  </div>
                </div>
                <div className={styles.winPercentItem}>
                  <span className={styles.winPercentLabel}>Win % (Mid)</span>
                  <div className={styles.winPercentBar}>
                    <div className={styles.winPercentFill} style={{width: `${DUMMY_ANALYTICS.winPercent.mid}%`}}></div>
                    <span>{DUMMY_ANALYTICS.winPercent.mid}%</span>
                  </div>
                </div>
                <div className={styles.winPercentItem}>
                  <span className={styles.winPercentLabel}>Win % (Final)</span>
                  <div className={styles.winPercentBar}>
                    <div className={styles.winPercentFill} style={{width: `${DUMMY_ANALYTICS.winPercent.final}%`}}></div>
                    <span>{DUMMY_ANALYTICS.winPercent.final}%</span>
                  </div>
                </div>
              </div>
            </div>
          )}
          </div>
        </div>
      </div>
    </div>
  );
}