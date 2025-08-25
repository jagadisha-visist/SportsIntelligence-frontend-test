import React, { useRef, useState, useEffect } from 'react';
// import { useDropzone } from 'react-dropzone';
import VideoPlayer from '../Video.js/componnets/VideojsPlayer';
import PlayerTrackingCanvas from './PlayerTrackingCanvas';
import OccupancyHeatmapCanvas from './OccupancyHeatmapCanvas';
import GridOccupancyCanvas from './GridOccupancyCanvas';
import { loadCSV } from './csvUtils';
import { analyzeRally } from '../../redux/network/bffApi';
import styles from './Playground.module.scss';

const PREDEFINED_QUESTIONS = [
  'What is the average rally duration?',
  'Show me player tracking data',
  'Show me cumulative stats',
  'Show me player movement heatmap',
  'What is the win percentage in each phase?',
  'Show me rally intensity over time',
  'Which was the longest rally',
  'Which was the shortest rally',
  'Which player won the match?',
  'Which player lost the match?',
  'Distance covered by a player',
  'Best and worst rally of both players'
];

// RALLY_OPTIONS will be generated dynamically from the fetched data

// Shuttlecock animation component
const ShuttlecockAnimation = () => {
  const [position, setPosition] = useState(0);
  const [direction, setDirection] = useState(1); // 1 for right, -1 for left
  
  useEffect(() => {
    const animationInterval = setInterval(() => {
      setPosition(prev => {
        if (prev > 90) {
          setDirection(-1);
          return 90;
        } else if (prev < 10) {
          setDirection(1);
          return 10;
        }
        return prev + (direction * 2);
      });
    }, 50);
    
    return () => clearInterval(animationInterval);
  }, [direction]);
  
  return (
    <div className={styles.shuttlecock} style={{ left: `${position}%` }}>
      <div className={styles.shuttlecockHead}></div>
      <div className={styles.shuttlecockFeathers}></div>
    </div>
  );
};

export default function Playground() {
  // Define refs at the top level to comply with React Hooks rules
  const playerRef = useRef(null);
  const videoRef = useRef(null);
  const rightScrollRef = useRef(null);
  const [checkboxes, setCheckboxes] = useState({ occupancy: false, tracking: false, cumulative: false, heatmap: false, coach: false });
  // Snapshot of checkboxes captured on last Fetch; visuals render based on this
  const [fetchedCheckboxes, setFetchedCheckboxes] = useState({ occupancy: false, tracking: false, cumulative: false, heatmap: false, coach: false });
  const [chat, setChat] = useState([]);
  // Dialog: prompt user to select two rallies for cumulative mode
  const [showCumDialog, setShowCumDialog] = useState(false);
  // Persist the last fetched rally IDs so UI doesn't change until the user clicks Fetch again
  const [fetchedRallyIds, setFetchedRallyIds] = useState([]);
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
  // Chat loading state
  const [chatLoading, setChatLoading] = useState(false);
  // Tracking visualization UI controls
  const [legendVisible, setLegendVisible] = useState(true);
  const [strokeWidth, setStrokeWidth] = useState(4);
  const [firstRally, setFirstRally] = useState('none');
  const [secondRally, setSecondRally] = useState('none');
  const [currentRallyId, setCurrentRallyId] = useState(null);
  const [rallyApiData, setRallyApiData] = useState(null);
  const [rallyApiLoading, setRallyApiLoading] = useState(false);
  const [rallyApiError, setRallyApiError] = useState(null);
  // Analytics view control
  // (removed duplicate analyticsView/winStats state)
  const chatEndRef = useRef(null);
  // Video select dropdown state
  const [selectedVideo, setSelectedVideo] = useState('none');
  // Compare/analytics UI and video timing
  const [compareClicked, setCompareClicked] = useState(false);
  const [videoSeekTime, setVideoSeekTime] = useState(0);
  const [showAnalytics, setShowAnalytics] = useState(false);

  // Fallback dummy analytics and simple BarChart placeholder
  const DUMMY_ANALYTICS = {
    fastestSmash: '-',
    avgDuration: '-',
    shotAccuracy: '-',
    reactionTime: '-',
    rallyIntensity: [],
    winPercent: { initial: 0, mid: 0, final: 0 },
  };

  const BarChart = ({ data }) => {
    // Simple placeholder; replace with real chart if available
    return <div style={{ width: '100%', height: 120, background: '#f5f5f5', borderRadius: 8 }} />;
  };
  
  // Toggle checkboxes handler
  const handleCheckbox = (name) => {
    setCheckboxes(prev => ({ ...prev, [name]: !prev[name] }));
  };

  // Try to extract phased win percentages from API response; fallback is handled by caller
  const parsePhaseWinPercentages = (response, responseText) => {
    try {
      // 1) Check for structured fields in common locations
      const candidate = (
        response?.search_results?.win_percentage_phases ||
        response?.win_percentage_phases ||
        response?.search_results?.analytics?.win_percentage_phases ||
        response?.analytics?.win_percentage_phases ||
        null
      );
      const scalePct = (v) => {
        const num = Number(v ?? 0);
        if (!Number.isFinite(num)) return 0;
        // If value is in [0,1], interpret as ratio and scale to percent
        return num <= 1 ? num * 100 : num;
      };
      const normalizeObjToPhases = (obj) => {
        const getPct = (o, keyVariants) => {
          for (const k of keyVariants) {
            const v = o?.[k];
            if (v != null) return Number(v);
          }
          return null;
        };
        const mk = (label, o) => {
          if (!o || typeof o !== 'object') return { label, pctA: 0, pctB: 0 };
          const pctA = getPct(o, ['A','a','p1','player_1','pctA','pct_a','playerA']);
          const pctB = getPct(o, ['B','b','p2','player_2','pctB','pct_b','playerB']);
          return { label, pctA: Math.max(0, Math.min(100, scalePct(pctA))), pctB: Math.max(0, Math.min(100, scalePct(pctB))) };
        };
        // Object with keys initial/mid/final
        return [
          mk('Initial', obj.initial || obj.early || obj.start),
          mk('Mid', obj.mid || obj.middle),
          mk('Final', obj.final || obj.late || obj.end),
        ];
      };
      const normalizeArrayToPhases = (arr) => {
        // Expect array of 3 with label/pctA/pctB or objects with phase
        const labelFor = (i, it) => it?.label || ['Initial','Mid','Final'][i] || `Phase ${i+1}`;
        return arr.slice(0,3).map((it, i) => ({
          label: labelFor(i, it),
          pctA: Math.max(0, Math.min(100, scalePct(it?.pctA ?? it?.A ?? it?.p1 ?? it?.player_1 ?? 0))),
          pctB: Math.max(0, Math.min(100, scalePct(it?.pctB ?? it?.B ?? it?.p2 ?? it?.player_2 ?? 0))),
        }));
      };
      if (candidate) {
        if (Array.isArray(candidate)) {
          const phases = normalizeArrayToPhases(candidate);
          if (phases.length) return phases;
        } else if (typeof candidate === 'object') {
          const phases = normalizeObjToPhases(candidate);
          if (phases.some(p => (p.pctA || p.pctB))) return phases;
        }
      }

      // 2) Try to parse from response text in a simple way
      if (responseText) {
        // Normalize text to be regex-friendly across different dash types and newlines
        const text = String(responseText)
          .replace(/[\u2012\u2013\u2014\u2015\u2212]/g, '-') // various dashes to '-'
          .replace(/\r\n/g, '\n');
        // Strategy A: explicit Phase 1/2/3 lines with A: and B:
        const phaseMap = [
          { label: 'Initial', num: 1 },
          { label: 'Mid', num: 2 },
          { label: 'Final', num: 3 },
        ];
        const parsedByNumber = [];
        for (const pm of phaseMap) {
          const reAB = new RegExp(`phase\\s*${pm.num}[\\s\\S]{0,200}?A\\s*[:\\-]?\\s*(\\\\d{1,3}(?:\\\\.\\\\d+)?)%[\\s\\S]{0,120}?B\\s*[:\\-]?\\s*(\\\\d{1,3}(?:\\\\.\\\\d+)?)%`, 'i');
          const reBA = new RegExp(`phase\\s*${pm.num}[\\s\\S]{0,200}?B\\s*[:\\-]?\\s*(\\\\d{1,3}(?:\\\\.\\\\d+)?)%[\\s\\S]{0,120}?A\\s*[:\\-]?\\s*(\\\\d{1,3}(?:\\\\.\\\\d+)?)%`, 'i');
          let m = text.match(reAB);
          if (m) {
            const a = Math.max(0, Math.min(100, scalePct(m[1])));
            const b = Math.max(0, Math.min(100, scalePct(m[2])));
            parsedByNumber.push({ label: pm.label, pctA: a, pctB: b });
            continue;
          }
          m = text.match(reBA);
          if (m) {
            const b = Math.max(0, Math.min(100, scalePct(m[1])));
            const a = Math.max(0, Math.min(100, scalePct(m[2])));
            parsedByNumber.push({ label: pm.label, pctA: a, pctB: b });
            continue;
          }
          parsedByNumber.push({ label: pm.label, pctA: 0, pctB: 0 });
        }
        if (parsedByNumber.some(p => p.pctA || p.pctB)) return parsedByNumber;

        // Strategy B: words Initial/Mid/Final followed by two percentages
        const phaseNames = [
          { key: 'Initial', alts: ['initial','early','start'] },
          { key: 'Mid', alts: ['mid','middle'] },
          { key: 'Final', alts: ['final','late','end'] },
        ];
        const out = [];
        for (const ph of phaseNames) {
          const re = new RegExp(`(?:${ph.alts.join('|')})[\\s\\S]{0,200}?[\\s\\S]*?A\\s*[:\\-]?\\s*(\\\\d{1,3}(?:\\\\.\\\\d+)?)%[\\s\\S]{0,120}?B\\s*[:\\-]?\\s*(\\\\d{1,3}(?:\\\\.\\\\d+)?)%`, 'i');
          const m = text.match(re);
          if (m) {
            const a = Math.max(0, Math.min(100, scalePct(m[2])));
            const b = Math.max(0, Math.min(100, scalePct(m[3])));
            out.push({ label: ph.key, pctA: a, pctB: b });
          } else {
            // fallback: any two percentages near the phase word, order unknown
            const re2 = new RegExp(`(?:${ph.alts.join('|')})[\\s\\S]{0,200}?(\\\\d{1,3}(?:\\\\.\\\\d+)?)%[\\s\\S]{0,120}?(\\\\d{1,3}(?:\\\\.\\\\d+)?)%`, 'i');
            const m2 = text.match(re2);
            if (m2) {
              const a = Math.max(0, Math.min(100, scalePct(m2[1])));
              const b = Math.max(0, Math.min(100, scalePct(m2[2])));
              out.push({ label: ph.key, pctA: a, pctB: b });
            } else {
              out.push({ label: ph.key, pctA: 0, pctB: 0 });
            }
          }
        }
        if (out.some(p => p.pctA || p.pctB)) return out;
      }
    } catch {}
    return null;
  };

  // Player name helpers
  const getPlayerNames = () => {
    const p1 = matchStats?.players?.player_1?.name || 'Player A';
    const p2 = matchStats?.players?.player_2?.name || 'Player B';
    return { p1, p2 };
  };

  // Format number with unit if present
  const fmt = (val, unit) => {
    if (val === null || val === undefined || Number.isNaN(val)) return '-';
    const n = Number(val);
    if (!Number.isFinite(n)) return String(val);
    return unit ? `${n.toFixed(1)}${unit}` : n.toFixed(1);
  };

  // Shared percentage formatter: 1 decimal with % sign
  const formatPct1 = (v) => `${Number(v ?? 0).toFixed(1)}%`;

  // Normalize all percentage substrings in a text to 1 decimal place (e.g., 57.142857% -> 57.1%)
  const normalizePercentsInText = (text) => {
    try {
      if (!text) return text;
      // Match numbers with optional decimals followed by optional spaces and %
      return String(text).replace(/(\d{1,3})(?:\.(\d+))?\s*%/g, (_m, intPart, fracPart) => {
        const num = Number(`${intPart}${fracPart ? '.' + fracPart : ''}`);
        if (!Number.isFinite(num)) return `${intPart}${fracPart ? '.' + fracPart : ''}%`;
        return `${num.toFixed(1)}%`;
      });
    } catch { return text; }
  };

  // Compute overall win percentage from rallies array
  const computeWinPercentages = () => {
    const arr = Array.isArray(matchStats?.rallies) ? matchStats.rallies : rallies;
    if (!Array.isArray(arr) || arr.length === 0) return null;
    let winsA = 0, winsB = 0;
    arr.forEach(r => {
      const w = r?.winner ?? r?.winner_player ?? r?.rally_winner;
      if (String(w).toUpperCase() === 'A') winsA += 1;
      else if (String(w).toUpperCase() === 'B') winsB += 1;
    });
    const total = winsA + winsB;
    if (total === 0) return { winsA, winsB, pctA: 0, pctB: 0, total };
    return {
      winsA,
      winsB,
      pctA: (winsA / total) * 100,
      pctB: (winsB / total) * 100,
      total,
    };
  };

  // Compute win percentage across phases using 1–25% (Initial), 26–75% (Mid), 76–100% (Final)
  const computeWinPercentagePhases = () => {
    const arr = Array.isArray(matchStats?.rallies) ? matchStats.rallies : rallies;
    if (!Array.isArray(arr) || arr.length === 0) return [
      { label: 'Initial', pctA: 0, pctB: 0, total: 0 },
      { label: 'Mid', pctA: 0, pctB: 0, total: 0 },
      { label: 'Final', pctA: 0, pctB: 0, total: 0 },
    ];
    const n = arr.length;
    const firstCut = Math.floor(n * 0.25); // 1–25%
    const secondCut = Math.floor(n * 0.75); // 26–75%
    const slices = [
      { label: 'Initial', data: arr.slice(0, firstCut) },
      { label: 'Mid', data: arr.slice(firstCut, secondCut) },
      { label: 'Final', data: arr.slice(secondCut) },
    ];
    return slices.map(s => {
      let winsA = 0, winsB = 0;
      s.data.forEach(r => {
        const w = r?.winner ?? r?.winner_player ?? r?.rally_winner;
        if (String(w).toUpperCase() === 'A') winsA += 1;
        else if (String(w).toUpperCase() === 'B') winsB += 1;
      });
      const total = winsA + winsB;
      const pctA = total ? (winsA / total) * 100 : 0;
      const pctB = total ? (winsB / total) * 100 : 0;
      return { label: s.label, pctA, pctB, total, winsA, winsB };
    });
  };

  // Video options - matching the existing folder structure
  const VIDEO_OPTIONS = [
    { value: 'none', label: 'Select a match' },
    { 
      value: 'video1',
      label: 'Match 1',
      videoPath: '/playground/video1/video/video1.mp4',
      basePath: '/playground/video1/',
      summaryPath: '/playground/video1/summary/video1.json',
      coordinatesPath: '/playground/video1/coordinates/video1_rally.csv',
      hitsPath: '/playground/video1/coordinates/video1_hits.csv'
    },
    { 
      value: 'video3',
      label: 'Match 2',
      videoPath: '/playground/video3/video/video3.mp4',
      basePath: '/playground/video3/',
      summaryPath: '/playground/video3/summary/video3.json',
      coordinatesPath: '/playground/video3/coordinates/video3_rally.csv',
      hitsPath: '/playground/video3/coordinates/video3_hits.csv'
    },
    { 
      value: 'video5',
      label: 'Match 3',
      videoPath: '/playground/video5/video/video5.mp4',
      basePath: '/playground/video5/',
      summaryPath: '/playground/video5/summary/video5.json',
      coordinatesPath: '/playground/video5/coordinates/video5_rally.csv',
      hitsPath: '/playground/video5/coordinates/video5_hits.csv'
    },
    { 
      value: 'video11',
      label: 'Match 4',
      videoPath: '/playground/video11/video/video11.mp4',
      basePath: '/playground/video11/',
      summaryPath: '/playground/video11/summary/video11.json',
      coordinatesPath: '/playground/video11/coordinates/video11_rally.csv',
      hitsPath: '/playground/video11/coordinates/video11_hits.csv'
    },
    
    // Add more videos following the same structure
    // {
    //   value: 'videoX',
    //   label: 'Match X',
    //   videoPath: '/playground/videoX/video.mp4',
    //   basePath: '/playground/videoX/'
    // }
  ];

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
      
      const videoOption = VIDEO_OPTIONS.find(opt => opt.value === selectedVideo);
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
      const videoOption = VIDEO_OPTIONS.find(opt => opt.value === selectedVideo);
      
      if (!videoOption) {
        console.error('Selected video not found in options');
        return;
      }
      
      try {
        // 1. Load summary data
        if (!videoOption.summaryPath) {
          throw new Error('Summary path not defined for this video');
        }
        
        const summaryResponse = await fetch(videoOption.summaryPath);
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
          
          if (isMounted) {
            // 2. Process rallies from summary data
            if (summaryData.rallies?.length > 0) {
              setRallies(summaryData.rallies);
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
  }, [selectedVideo]);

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
    setLegendVisible(true);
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
        const requestData = {
          video_name: selectedVideo,
          rally_ids: [Number(currentRallyId)].filter(Number.isFinite),
          query: `details for rally ${currentRallyId}`,
          include_raw_data: true,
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
  }, [currentRallyId, selectedVideo]);

  // Handle video selection change
  const handleVideoChange = (e) => {
    console.log('Video selected:', e.target.value);
    const selected = VIDEO_OPTIONS.find(opt => opt.value === e.target.value);
    console.log('Selected video details:', selected);
    setSelectedVideo(e.target.value);
  };

  // Handle rally selection change from dropdowns
  const handleRallyChange = (dropdown, value) => {
    // Normalize and guard
    if (value === 'none') {
      if (dropdown === 'first') setFirstRally('none'); else setSecondRally('none');
      setCurrentRallyId(null);
      return;
    }
    const numValue = Number(value);
    if (!Number.isFinite(numValue)) return;

    if (dropdown === 'first') setFirstRally(numValue); else setSecondRally(numValue);
    setCurrentRallyId(numValue);
  };

  // Seek the video to the start of a given rally (uses stitched_time.stitched_start_s when available)
  const seekToRally = (rallyId) => {
    try {
      if (!rallyId) return;
      const selectedRally = rallies?.find(rally => {
        const rid = rally?.rally_id ?? rally?.RallyID ?? rally?.id ?? rally?.number ?? rally?.rallyNo;
        return String(rid) === String(rallyId);
      });
      if (!selectedRally) return;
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

  // Extract rally IDs from a freeform text, e.g., "rally 12"
  const extractRallyIdsFromText = (text) => {
    if (!text) return [];
    try {
      const matches = [...String(text).matchAll(/rally\s*(\d+)/ig)];
      const ids = matches.map(m => Number(m[1])).filter(n => Number.isFinite(n));
      return [...new Set(ids)];
    } catch {
      return [];
    }
  };

  // Find a rally object by an arbitrary ID across known key variants
  const findRallyDetails = (id) => {
    if (!id) return null;
    const arr = Array.isArray(matchStats?.rallies) ? matchStats.rallies : rallies;
    if (!Array.isArray(arr)) return null;
    const target = String(id);
    return arr.find(r => {
      const rid = r?.rally_id ?? r?.RallyID ?? r?.id ?? r?.number ?? r?.rallyNo;
      return String(rid) === target;
    }) || null;
  };

 

  const handleQuestion = async (q) => {
    // Check if video is selected
    if (selectedVideo === 'none') {
      setChat((prev) => [...prev, { sender: 'user', text: q }]);
      setChat((prev) => [...prev, { sender: 'bot', text: 'Please select a video first before asking questions.' }]);
      setInput('');
      return;
    }

    setChat((prev) => [...prev, { sender: 'user', text: q }]);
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
    }
  } catch {}
    // Analytics rendering is query-driven; do not toggle any generic analytics further
    setInput('');
    setChatLoading(true);

    try {
      // Prepare request data
      const requestData = {
        video_name: selectedVideo,
        query: q,
        rally_ids: [],
        llm_model: 'gemini',
        include_raw_data: false,
      };

      // Call BFF API
      const response = await analyzeRally(requestData);
      if (response?.success) {
        let responseText = response.search_results?.response_text || response.summary || 'No specific information found for your query.';
        // Detect if user asked for win percentage
        const lowerQ = `${q} ${responseText}`.toLowerCase();
        const askedWinPct = /win\s*percentage|win\s*%|winning\s*percentage|win\s*rate/.test(lowerQ);
        if (askedWinPct) {
          setAnalyticsView('win_percentage');
          setCurrentRallyId(null); // suppress rally card if showing win %
          const stats = computeWinPercentages();
          setWinStats(stats);
          // Try to use API-provided phased win percentages
          const apiPhases = parsePhaseWinPercentages(response, responseText);
          if (apiPhases && Array.isArray(apiPhases) && apiPhases.length) {
            setWinPhaseStats(apiPhases);
            setLlmPhaseStats(apiPhases);
          } else {
            setWinPhaseStats(null);
            // Try parsing directly from the response text
            const fromText = parsePhaseWinPercentages(null, responseText);
            if (fromText && fromText.length) {
              setLlmPhaseStats(fromText);
            } else if (!hadFromUser) {
              // Only clear if we didn't already parse from user's message
              setLlmPhaseStats(null);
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
            responseText = normalizePercentsInText(responseText);
          } else if (!hadFromUser) {
            // Only reset if we didn't already capture from user's question
            setAnalyticsView(null);
            setWinPhaseStats(null);
            setLlmPhaseStats(null);
          }
        }
        // Add bot message after any normalization
        setChat(prev => [...prev, { sender: 'bot', text: responseText }]);
        let foundIds = [];
        if (Array.isArray(response.search_results?.rally_ids) && response.search_results.rally_ids.length) {
          foundIds = response.search_results.rally_ids.map(Number).filter(Number.isFinite);
        }
        if (!foundIds.length) {
          foundIds = extractRallyIdsFromText(responseText);
        }
        if (foundIds.length) {
          if (!askedWinPct) {
            const normalized = foundIds.map(Number).filter(Number.isFinite);
            const unique = Array.from(new Set(normalized));
            const least = unique.reduce((min, v) => (min == null || v < min ? v : min), null);
            // Seek to the least rally ID
            if (least != null) {
              setCurrentRallyId(least);
              seekToRally(least);
            }
            // Reflect selection(s) on the right immediately
            setCompareClicked(true);
            setFetchedRallyIds(unique.slice(0, 2));
            // Preserve current visualization selections so visuals can render after chat
            setFetchedCheckboxes(prev => ({ ...prev, ...checkboxes }));
            // Bring the right panel into view for the user
            try { rightScrollRef?.current?.scrollTo?.({ top: 0, behavior: 'smooth' }); } catch {}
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
  const handleSubmit = (e) => {
    e.preventDefault();
    if (!input.trim()) return;
    handleQuestion(input.trim());
  };

  const handleCompare = () => {
    // Do nothing if no rally is selected in either dropdown and no currentRallyId is detected
    const dropdownCount = [firstRally, secondRally].filter(id => id && id !== 'none').length;
    const hasAny = dropdownCount > 0 || !!currentRallyId;
    if (!hasAny) return;

    // If cumulative is enabled but only one rally is selected, show dialog and abort
    if (checkboxes.cumulative && dropdownCount === 1) {
      setShowCumDialog(true);
      return;
    }

    setCompareClicked(true);
    // Capture current selections as the fetched set so further dropdown changes won't auto-update UI
    const ids = [firstRally, secondRally].filter(id => id && id !== 'none');
    if (ids.length === 0 && currentRallyId) ids.push(currentRallyId);
    setFetchedRallyIds(ids.slice(0, 2));
    // Capture current checkbox choices for visuals
    setFetchedCheckboxes(prev => ({ ...prev, ...checkboxes }));
    handleQuestion(`Compare Rally ${firstRally} and Rally ${secondRally}`);
    // Decide which rally to use for seeking: prefer firstRally, else secondRally
    const chosenRallyId = (firstRally && firstRally !== 'none')
      ? firstRally
      : ((secondRally && secondRally !== 'none') ? secondRally : null);

    if (!chosenRallyId) return; // Nothing to seek to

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

  return (
    <div className={styles.playgroundContainer}>
      {/* Background Court */}
      <div className={styles.courtBackground}>
        <div className={styles.court}>
          <div className={styles.net}></div>
          <div className={styles.centerLine}></div>
          <div className={styles.serviceArea}></div>
        </div>
        <ShuttlecockAnimation />
      </div>
      
      {/* Main Content */}
      <div className={styles.playgroundGrid}>
        {/* Left Section */}
        <div className={styles.leftSection}>
          {/* Heading */}
          <h1 className={styles.playgroundHeading}>PLAYGROUND</h1>
          
          {/* Video and Controls Container */}
          <div className={styles.videoControlsContainer}>
            {/* Dropzone Section */}
            <div>
            <div className={styles.dropzone}>
  <label htmlFor="video-select" className={styles.dropzoneCaption} style={{ width: '100%', textAlign: 'center' }}>Select Video</label>
  <select
    id="video-select"
    className={styles.rallyDropdown}
    style={{ width: '60%', marginTop: '12px' }}
    value={selectedVideo}
    onChange={e => setSelectedVideo(e.target.value)}
  >
    {VIDEO_OPTIONS.map(opt => (
      <option key={opt.value} value={opt.value}>{opt.label}</option>
    ))}
  </select>
</div>
            {/* Controls Section */}
            <div className={styles.controlsSection}>
  {/* Player Tracking Visualization moved to right section */}
              <div className={styles.checkboxes}>
              <label><input type="checkbox" checked={checkboxes.coach} onChange={() => handleCheckbox('coach')} /> Coach Feedback</label>
              <label><input type="checkbox" checked={checkboxes.tracking} onChange={() => handleCheckbox('tracking')} /> Player Tracking</label>
                <label><input type="checkbox" checked={checkboxes.heatmap} onChange={() => handleCheckbox('heatmap')} /> Heatmap</label>
                <label><input type="checkbox" checked={checkboxes.occupancy} onChange={() => handleCheckbox('occupancy')} /> Occupancy</label>
                <hr className={styles.divider} />
                <p className={styles.selectRalliesLabel}>Select Rallies</p>
              </div>
              
              <div className={styles.rallyCompare}>
                <div className={styles.rallySelector}>
                 
                  
                  <select 
                    value={firstRally || 'none'}
                    onChange={(e) => handleRallyChange('first', e.target.value)}
                    className={styles.rallyDropdown}
                    disabled={!rallies.length}
                  >
                    <option value="none">None</option>
                    {rallies.map((rally, index) => {
                      const rallyId = (
                        rally?.rally_id ?? rally?.RallyID ?? rally?.id ?? rally?.number ?? rally?.rallyNo ?? (index + 1)
                      );
                      const labelNum = index + 1;
                      return (
                        <option 
                          key={`first-${labelNum}`} 
                          value={rallyId}
                          disabled={String(secondRally) === String(rallyId)}
                        >
                          Rally {labelNum}
                        </option>
                      );
                    })}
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
                    {rallies.map((rally, index) => {
                      const rallyId = (
                        rally?.rally_id ?? rally?.RallyID ?? rally?.id ?? rally?.number ?? rally?.rallyNo ?? (index + 1)
                      );
                      const labelNum = index + 1;
                      return (
                        <option 
                          key={`second-${labelNum}`} 
                          value={rallyId}
                          disabled={String(firstRally) === String(rallyId)}
                        >
                          Rally {labelNum}
                        </option>
                      );
                    })}
                  </select>
                </div>
                <div className={styles.checkboxes}>
                  <label><input type="checkbox" checked={checkboxes.cumulative} onChange={() => handleCheckbox('cumulative')} /> Cumulative</label>
                  </div>
                
                <button
                  type="button"
                  onClick={handleCompare}
                  className={styles.compareBtn}
                  disabled={([firstRally, secondRally].filter(v => v && v !== 'none').length === 0)}
                  style={{
                    opacity: ([firstRally, secondRally].filter(v => v && v !== 'none').length === 0) ? 0.5 : 1,
                    cursor: ([firstRally, secondRally].filter(v => v && v !== 'none').length === 0) ? 'not-allowed' : 'pointer'
                  }}
                  aria-disabled={([firstRally, secondRally].filter(v => v && v !== 'none').length === 0)}
                  title={([firstRally, secondRally].filter(v => v && v !== 'none').length === 0) ? 'Select at least one rally to fetch' : undefined}
                >
                  {checkboxes.cumulative
                    ? 'Fetch'
                    : ([firstRally, secondRally].filter(v => v && v !== 'none').length === 2 ? 'Compare' : 'Fetch')}
                </button>
                {showCumDialog && (
                  <div className={styles.dialogOverlay} role="dialog" aria-modal="true" aria-labelledby="cumDialogTitle">
                    <div className={styles.confirmDialog}>
                      <div className={styles.dialogIcon} aria-hidden>
                        <svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
                          <circle className="dialogIconCircle" cx="32" cy="32" r="30" fill="#eafaf0" />
                          <path className="dialogIconLine" d="M20 32l8 8 16-16" stroke="#1db954" strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </div>
                      <h3 id="cumDialogTitle" className={styles.dialogTitle}>Select Two Rallies</h3>
                      <p className={styles.dialogMessage}>Select two rallies to view their cumulative stats.</p>
                      <div className={styles.dialogActions}>
                        <button type="button" className={styles.dialogConfirmBtn} onClick={() => setShowCumDialog(false)}>OK</button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
            </div>
            {/* Video Player */}
            <div className={styles.videoStatsRow}>
              <div className={styles.videoWrapper}>
                {/* Always define refs at the top level to avoid conditional hook calls */}
                {selectedVideo !== 'none' && (() => {
                  const videoOption = VIDEO_OPTIONS.find(opt => opt.value === selectedVideo);
                  return videoOption ? (
                    <VideoPlayer
                      key={selectedVideo}
                      videoLoaded={true}
                      videoContent={{}}
                      playerRef={playerRef}
                      videoRef={videoRef}
                      isPlayerSide={true}
                      showAnnotations={false}
                      videoKey={videoOption.videoPath}
                      currentTime={videoSeekTime}
                      setCurrentTime={() => {}} // Required prop but we don't need to track time changes
                    />
                  ) : null;
                })()}
              </div>
              {/* Player Tracking Visualization has been moved to the right section */}
              <div className={styles.matchStats}>
                 <h3>Match Statistics</h3>
                 {(!selectedVideo || selectedVideo === 'none') && (
                   <div className={styles.emptyWrapper}>
                     <div className={styles.emptyState}>
                       <div className={styles.emptyBadge}>Match Stats</div>
                       <h3 className={styles.emptyTitle}>View important statistics of your Match</h3>
                       <div className={styles.emptyHints}>
                         <span className={styles.hint}>Select a video</span>
                         <span className={styles.hint}>or ask a question above</span>
                         <span className={styles.hint}>or enable an option</span>
                       </div>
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
                    onClick={() => handleQuestion(q)}
                    disabled={chatLoading}
                  >
                    {q}
                  </button>
                ))}
              </div>
              <div className={styles.responseChatBox} ref={chatBoxRef}>
                {[...chat].reverse().map((msg, i) => (
                  <div key={i} className={msg.sender === 'user' ? styles.userMsg : styles.botMsg}>{msg.text}</div>
                ))}
                {chatLoading && (
                  <div className={styles.botMsg}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <div style={{ 
                        width: '16px', 
                        height: '16px', 
                        border: '2px solid #ccc', 
                        borderTop: '2px solid #007bff', 
                        borderRadius: '50%', 
                        animation: 'spin 1s linear infinite' 
                      }}></div>
                      Processing your question...
                    </div>
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>
            </div>
            <form className={styles.chatInputRow} onSubmit={handleSubmit}>
              <input
                className={styles.chatInput}
                type="text"
                value={input}
                onChange={handleInput}
                placeholder="Ask a question..."
                disabled={chatLoading}
              />
              <button 
                className={styles.searchBtn} 
                type="submit"
                disabled={chatLoading}
              >
                {chatLoading ? 'Processing...' : 'Search'}
              </button>
            </form>
          </div>
        </div>
        
        {/* Right Section */}
        <div className={styles.rightSection}>
          {/* Heading for analytics/response */}
          <div className={styles.responseHeading}>
            <h2>ANALYSIS</h2>
            <div className={styles.headingUnderline}></div>
          </div>
          <div className={styles.rightScroll} ref={rightScrollRef}>
            {/* Right-section Empty State */}
            {(!selectedVideo || selectedVideo === 'none') && !analyticsView && chat.length === 0 && (
              <div className={styles.emptyWrapper}>
                <div className={styles.emptyState}>
                  <div className={styles.emptyBadge}>Match Stats</div>
                  <h3 className={styles.emptyTitle}>View important statistics of your Match</h3>
                  <p className={styles.emptySubtext}>
                    Smart Journal is an AI-powered, cloud-based personal journal designed for athletes. It helps you record, organize, analyze, and improve your performance through video, feedback, and intelligent interaction.
                  </p>
                  <div className={styles.emptyHints}>
                    <span className={styles.hint}>Select a video</span>
                    <span className={styles.hint}>or ask a question above</span>
                    <span className={styles.hint}>or enable an option</span>
                  </div>
                </div>
              </div>
            )}

          {/* Win Percentage Card (query-driven) */}
          {analyticsView === 'win_percentage' && (() => {
            const { p1, p2 } = getPlayerNames();
            // Always compute base phases to keep rally counts
            const basePhases = computeWinPercentagePhases();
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
            if (!Array.isArray(phases) || phases.length === 0) {
              return (
                <div className={styles.rallyDataSection}>
                  <h3>Win Percentage by Phase</h3>
                  <div className={styles.statRow}><span className={styles.statLabel}>Info</span><span className={styles.statValue}>No rally data available</span></div>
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

          {/* Rally Data Card(s) */}
          {analyticsView !== 'win_percentage' && (() => {
            // Only show rally data after user clicks Fetch
            if (!compareClicked) return null;
            // Use the last fetched rally IDs; do not auto-update on dropdown changes
            const selectedIds = Array.isArray(fetchedRallyIds) ? fetchedRallyIds.filter(Boolean) : [];
            if (selectedIds.length === 0) return null;

            const { p1, p2 } = getPlayerNames();

            const renderCard = (rallyId) => {
              const rd = findRallyDetails(rallyId);
              if (!rd) return null;
              // Prefer API rally if it matches this rallyId; otherwise use summary rally
              const apiMatches = (() => {
                try {
                  const apiId = rallyApiData?.rally_id ?? rallyApiData?.RallyID ?? rallyApiData?.id ?? rallyApiData?.number ?? rallyApiData?.rallyNo;
                  return apiId != null && String(apiId) === String(rallyId);
                } catch { return false; }
              })();
              const src = apiMatches ? rallyApiData : rd;
              const rid = src?.rally_id ?? src?.RallyID ?? src?.id ?? src?.number ?? src?.rallyNo ?? rallyId;
              const indexInList = Array.isArray(rallies)
                ? rallies.findIndex(r => String(r?.rally_id ?? r?.RallyID ?? r?.id ?? r?.number ?? r?.rallyNo) === String(rid))
                : -1;
              const rallyLabel = indexInList >= 0 ? `Rally ${indexInList + 1}` : `Rally ${rid}`;

              const duration = src?.duration_s ?? (
                (src?.stitched_time?.stitched_end_s != null && src?.stitched_time?.stitched_start_s != null)
                  ? (src.stitched_time.stitched_end_s - src.stitched_time.stitched_start_s)
                  : null
              );

              const scoreObj = src?.score ?? src?.score_at_rally ?? null;
              let scoreText = null;
              if (scoreObj) {
                if (scoreObj.p1 != null || scoreObj.player_1 != null) {
                  scoreText = `${scoreObj.p1 ?? scoreObj.player_1}-${scoreObj.p2 ?? scoreObj.player_2}`;
                } else if (scoreObj.A != null || scoreObj.B != null) {
                  scoreText = `${scoreObj.A ?? '-'}-${scoreObj.B ?? '-'}`;
                }
              }
              if (!scoreText) scoreText = src?.score_str ?? null;

              const winner = src?.winner ?? src?.winner_player ?? src?.rally_winner ?? null;

              const distA = src?.distance_player_1_m ?? src?.distance_p1_m ?? src?.distance_A_m ?? src?.dist_A_m ?? null;
              const distB = src?.distance_player_2_m ?? src?.distance_p2_m ?? src?.distance_B_m ?? src?.dist_B_m ?? null;

              const hitsA = src?.hits_player_1 ?? src?.shots_player_1 ?? src?.strokes_p1 ?? src?.hits_count?.A ?? null;
              const hitsB = src?.hits_player_2 ?? src?.shots_player_2 ?? src?.strokes_p2 ?? src?.hits_count?.B ?? null;

              return (
                <div key={String(rallyId)} className={styles.rallyDataSection}>
                  <h3>Rally Data</h3>
                  {apiMatches && rallyApiLoading && (
                    <div className={styles.statRow}>
                      <span className={styles.statLabel}>Loading</span>
                      <span className={styles.statValue}>Fetching rally data…</span>
                    </div>
                  )}
                  {apiMatches && rallyApiError && (
                    <div className={styles.statRow}>
                      <span className={styles.statLabel} style={{color:'#a33'}}>API Error</span>
                      <span className={styles.statValue}>{rallyApiError}</span>
                    </div>
                  )}

                  <div className={styles.statGroup}>
                    <h4>{rallyLabel}</h4>
                    <div className={styles.statRow}>
                      <span className={styles.statLabel}>Winner</span>
                      <span className={styles.statValue}>{winner ? String(winner) : '-'}</span>
                    </div>
                    <div className={styles.statRow}>
                      <span className={styles.statLabel}>Duration</span>
                      <span className={styles.statValue}>{duration != null ? `${Number(duration).toFixed(1)}s` : '-'}</span>
                    </div>
                    <div className={styles.statRow}>
                      <span className={styles.statLabel}>Score (as of this rally)</span>
                      <span className={styles.statValue}>{scoreText ?? '-'}</span>
                    </div>
                  </div>

                  <div className={styles.statGroup}>
                    <h4>Distance Covered</h4>
                    <div className={styles.statRow}>
                      <span className={styles.statLabel}>{p1}</span>
                      <span className={styles.statValue}>{fmt(distA, 'm')}</span>
                    </div>
                    <div className={styles.statRow}>
                      <span className={styles.statLabel}>{p2}</span>
                      <span className={styles.statValue}>{fmt(distB, 'm')}</span>
                    </div>
                  </div>

                  <div className={styles.statGroup}>
                    <h4>Hits Made</h4>
                    <div className={styles.statRow}>
                      <span className={styles.statLabel}>{p1}</span>
                      <span className={styles.statValue}>{hitsA ?? '-'}</span>
                    </div>
                    <div className={styles.statRow}>
                      <span className={styles.statLabel}>{p2}</span>
                      <span className={styles.statValue}>{hitsB ?? '-'}</span>
                    </div>
                  </div>
                </div>
              );
            };

            // Single card
            if (selectedIds.length === 1) {
              return renderCard(selectedIds[0]);
            }

            // Two cards side-by-side
            return (
              <div className={styles.rallyDataCompare}>
                {selectedIds.slice(0, 2).map(id => renderCard(id))}
              </div>
            );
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
                const hasR1 = r1 && r1 !== 'none' && r1 !== 'undefined';
                const hasR2 = r2 && r2 !== 'none' && r2 !== 'undefined';
                
                // If no rallies are selected, don't show anything
                if (!hasR1 && !hasR2) {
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
                let filteredData1 = hasR1 ? clean(trackingData.filter(item => String(item.RallyID) === String(r1))) : [];
                let filteredData2 = hasR2 ? clean(trackingData.filter(item => String(item.RallyID) === String(r2))) : [];
                let filteredHits1 = hasR1 && Array.isArray(hitsData) ? hitsData.filter(h => String(h.RallyID) === String(r1)) : [];
                let filteredHits2 = hasR2 && Array.isArray(hitsData) ? hitsData.filter(h => String(h.RallyID) === String(r2)) : [];
                let title1 = hasR1 ? `TRAIL OF RALLY ${r1}` : '';
                let title2 = hasR2 ? `TRAIL OF RALLY ${r2}` : '';
                
                // If only one rally is selected, show a single canvas
                if ((hasR1 && !hasR2) || (!hasR1 && hasR2)) {
                  const dataToShow = hasR1 ? filteredData1 : filteredData2;
                  const hitsToShow = hasR1 ? filteredHits1 : filteredHits2;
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
                        <PlayerTrackingCanvas
                          data={dataToShow}
                          hits={hitsToShow}
                          width={320}
                          height={576}
                          style={{ width: '100%', maxWidth: '320px', margin: '8px auto 16px' }}
                          showLegend={legendVisible}
                          showTitle={true}
                          pathColors={{ A: '#60A5FA', B: '#F59E0B' }}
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
                          pathColors={{ A: '#60A5FA', B: '#F59E0B' }}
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
                        pathColors={{ A: '#60A5FA', B: '#F59E0B' }}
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
                        pathColors={{ A: '#60A5FA', B: '#F59E0B' }}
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