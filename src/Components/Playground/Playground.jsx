import React, { useRef, useState, useEffect } from 'react';
// import { useDropzone } from 'react-dropzone';
import Html5VideoPlayer from './Html5VideoPlayer';
import PlayerTrackingCanvas from './PlayerTrackingCanvas';
import OccupancyHeatmapCanvas from './OccupancyHeatmapCanvas';
import GridOccupancyCanvas from './GridOccupancyCanvas';
import { loadCSV } from './csvUtils';
import { analyzeRally } from '../../redux/network/bffApi';
import styles from './Playground.module.scss';

// Convert a structured plain-text response into semantic JSX with headings and bullets
// Supports lines starting with:
// - '### ' => small section title
// - '## '  => section title
// - '- '   => bullet item (groups consecutive bullets into a single list)
// - other  => paragraph
const renderStructuredMessage = (text) => {
  try {
    const lines = String(text || '')
      .replace(/\r\n?/g, '\n')
      .split('\n');
    const blocks = [];
    let listBuffer = [];

    const flushList = () => {
      if (listBuffer.length) {
        blocks.push(
          <ul key={`ul-${blocks.length}`} className={styles.botList}>
            {listBuffer.map((item, idx) => (
              <li key={`li-${blocks.length}-${idx}`}>{item}</li>
            ))}
          </ul>
        );
        listBuffer = [];
      }
    };

    for (let i = 0; i < lines.length; i += 1) {
      const raw = lines[i].trimEnd();
      if (!raw.trim()) {
        // Blank line separates paragraphs/lists
        flushList();
        continue;
      }
      if (raw.startsWith('### ')) {
        flushList();
        blocks.push(
          <h5 key={`h5-${blocks.length}`} className={styles.botSubheading}>
            {raw.slice(4)}
          </h5>
        );
        continue;
      }
      if (raw.startsWith('## ')) {
        flushList();
        blocks.push(
          <h4 key={`h4-${blocks.length}`} className={styles.botHeading}>
            {raw.slice(3)}
          </h4>
        );
        continue;
      }
      if (raw.startsWith('- ')) {
        listBuffer.push(raw.slice(2));
        continue;
      }
      // Default paragraph
      flushList();
      blocks.push(
        <p key={`p-${blocks.length}`} className={styles.botParagraph}>
          {raw}
        </p>
      );
    }
    flushList();
    return blocks;
  } catch {
    return <p className={styles.botParagraph}>{String(text || '')}</p>;
  }
};

const PREDEFINED_QUESTIONS = [
  'What is the average rally duration?',
  'Show me player tracking data',
  'Show me cumulative stats',
  'Show me player movement heatmap',
  'What is the win percentage in each phase?',
  /*'Show me rally intensity over time'*/,
  'Which was the longest rally',
  'Which was the shortest rally',
  'Which player won the match?',
  'Which player lost the match?',
  'Distance covered by a player',
  'Best and worst rally of both players'
];

// RALLY_OPTIONS will be generated dynamically from the fetched data

// Format the API/LLM response into a structured, easy-to-read chat message
const formatResponseMessage = (response, rawText, helpers) => {
  try {
    const { rallies, matchStats, getPlayerNames } = helpers || {};
    const { p1, p2 } = (typeof getPlayerNames === 'function' ? getPlayerNames() : { p1: 'Player A', p2: 'Player B' });

    const extractRallyIdsFromText = (text) => {
      if (!text) return [];
      try {
        const matches = [...String(text).matchAll(/rally\s*(\d+)/ig)];
        const ids = matches.map(m => Number(m[1])).filter(n => Number.isFinite(n));
        return [...new Set(ids)];
      } catch { return []; }
    };

    const apiIds = Array.isArray(response?.search_results?.rally_ids)
      ? response.search_results.rally_ids.map(Number).filter(Number.isFinite)
      : [];
    const textIds = extractRallyIdsFromText(rawText);
    const rallyIds = Array.from(new Set([...(apiIds || []), ...(textIds || [])]));

    const findRally = (rid) => {
      const arr = (Array.isArray(rallies) && rallies.length)
        ? rallies
        : (Array.isArray(matchStats?.rallies) ? matchStats.rallies : []);
      if (!Array.isArray(arr)) return null;
      return arr.find(r => String(r?.rally_id ?? r?.RallyID ?? r?.id ?? r?.number ?? r?.rallyNo) === String(rid)) || null;
    };

    const getWinner = (r) => {
      const s = String((r?.winner ?? r?.winner_player ?? r?.rally_winner) ?? '').toUpperCase();
      if (s === 'A') return p1;
      if (s === 'B') return p2;
      return '-';
    };
    const getDuration = (r) => {
      const direct = Number(r?.duration_s ?? r?.duration);
      if (Number.isFinite(direct) && direct > 0) return direct;
      const s = Number(r?.stitched_time?.stitched_start_s);
      const e = Number(r?.stitched_time?.stitched_end_s);
      if (Number.isFinite(s) && Number.isFinite(e)) return Math.max(0, e - s);
      return null;
    };
    const getScoreA = (r) => {
  // Prefer nested score object if present
  const nested = r?.score?.A ?? r?.score?.a ?? r?.score?.player_1 ?? r?.score?.p1;
  if (nested != null && nested !== '' && Number.isFinite(Number(nested))) return Number(nested);
  // Fallback to legacy flat keys
  const keys = ['score_A','scoreA','score_player_1','score_p1','p1_score','A_score','scoreBeforeA','score_before_A'];
  for (const k of keys) { const v = Number(r?.[k]); if (Number.isFinite(v)) return v; }
  return null;
};
    const getScoreB = (r) => {
  // Prefer nested score object if present
  const nested = r?.score?.B ?? r?.score?.b ?? r?.score?.player_2 ?? r?.score?.p2;
  if (nested != null && nested !== '' && Number.isFinite(Number(nested))) return Number(nested);
  // Fallback to legacy flat keys
  const keys = ['score_B','scoreB','score_player_2','score_p2','p2_score','B_score','scoreBeforeB','score_before_B'];
  for (const k of keys) { const v = Number(r?.[k]); if (Number.isFinite(v)) return v; }
  return null;
};

    const lines = [];

    // Section: Rally details if we can resolve rally objects
    if (rallyIds.length) {
      lines.push('Rallies:');
      for (const id of rallyIds) {
        const r = findRally(id);
        if (!r) {
          lines.push(`- Rally ${id}: Not found in summary data`);
          continue;
        }
        const winner = getWinner(r);
        const dur = getDuration(r);
        const a = getScoreA(r);
        const b = getScoreB(r);
        const durStr = Number.isFinite(dur) ? `${dur.toFixed(2)}s` : '-';
        const scoreStr = (Number.isFinite(a) || Number.isFinite(b)) ? `${a ?? '-'}-${b ?? '-'}` : '-';
        lines.push(`- Rally ${id} — Winner: ${winner} | Duration: ${durStr} | Score: ${scoreStr}`);
      }
    }

    // Section: Phase win percentages if present
    const phases = (
      response?.search_results?.win_percentage_phases ||
      response?.win_percentage_phases ||
      response?.search_results?.analytics?.win_percentage_phases ||
      response?.analytics?.win_percentage_phases ||
      null
    );
    if (phases && typeof phases === 'object') {
      lines.push('', 'Win Percentage by Phase:');
      const pretty = (v) => {
        const n = Number(v);
        return Number.isFinite(n) ? `${Math.max(0, Math.min(100, n)).toFixed(0)}%` : '-';
      };
      for (const [key, val] of Object.entries(phases)) {
        const A = val?.A ?? val?.a ?? val?.p1 ?? val?.player_1 ?? val?.pctA ?? val?.pct_a ?? val?.playerA;
        const B = val?.B ?? val?.b ?? val?.p2 ?? val?.player_2 ?? val?.pctB ?? val?.pct_b ?? val?.playerB;
        lines.push(`- ${key}: ${p1} ${pretty(A)} | ${p2} ${pretty(B)}`);
      }
    }

    // Fallback: if nothing was structured, return the raw text
    if (!lines.length) return String(rawText || '');
    return lines.join('\n');
  } catch {
    return String(rawText || '');
  }
};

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
  // Cleanup and sequencing refs for rally segment playback
  const endGuardCleanupRef = useRef(null);
  const chainingRef = useRef(false);
  const rightScrollRef = useRef(null);
  const [checkboxes, setCheckboxes] = useState({ occupancy: false, tracking: false, cumulative: false, heatmap: false, coach: false });
  // Snapshot of checkboxes captured on last Fetch; visuals render based on this
  const [fetchedCheckboxes, setFetchedCheckboxes] = useState({ occupancy: false, tracking: false, cumulative: false, heatmap: false, coach: false });
  const [chat, setChat] = useState([]);
  // Landing-only: select video dialog visibility
  const [showSelectVideoDialog, setShowSelectVideoDialog] = useState(false);
  // Track explicit user interactions (Fetch/Compare/Search) after video selection
  const [hasUserAction, setHasUserAction] = useState(false);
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
  const chatEndRef = useRef(null);
  // Video select dropdown state
  const [selectedVideo, setSelectedVideo] = useState('none');
  // Compare/analytics UI and video timing
  const [compareClicked, setCompareClicked] = useState(false);
  const [videoSeekTime, setVideoSeekTime] = useState(0);
  const [showAnalytics, setShowAnalytics] = useState(false);
  // Auto-init right panel (heatmap + occupancy cumulative) after selecting a video
  const [autoInitRightPanel, setAutoInitRightPanel] = useState(false);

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
        const num = Number(v);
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
      label: 'Video 1',
      videoPath: '/playground/video1/video/video1.mp4',
      basePath: '/playground/video1/',
      summaryPath: '/playground/video1/summary/video1.json',
      coordinatesPath: '/playground/video1/coordinates/video1_rally.csv',
      hitsPath: '/playground/video1/coordinates/video1_hits.csv'
    },
    { 
      value: 'video3',
      label: 'Video 3',
      videoPath: '/playground/video3/video/video3.mp4',
      basePath: '/playground/video3/',
      summaryPath: '/playground/video3/summary/video3.json',
      coordinatesPath: '/playground/video3/coordinates/video3_rally.csv',
      hitsPath: '/playground/video3/coordinates/video3_hits.csv'
    },
    { 
      value: 'video5',
      label: 'Video 5',
      videoPath: '/playground/video5/video/video5.mp4',
      basePath: '/playground/video5/',
      summaryPath: '/playground/video5/summary/video5.json',
      coordinatesPath: '/playground/video5/coordinates/video5_rally.csv',
      hitsPath: '/playground/video5/coordinates/video5_hits.csv'
    },
    { 
      value: 'video11',
      label: 'Video 11',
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
  }, [selectedVideo]);

  // When rallies are loaded for a selected video, auto-show cumulative Heatmap and Occupancy (first..last rally by ID)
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
        occupancy: true,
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

  // Seek to rally start, briefly play, then pause (for dual selection UX)
  const seekAndPauseAtRallyStart = (rallyId) => {
    try {
      if (!rallyId) return;
      const selectedRally = rallies?.find(rally => {
        const rid = rally?.rally_id ?? rally?.RallyID ?? rally?.id ?? rally?.number ?? rally?.rallyNo;
        return String(rid) === String(rallyId);
      });
      if (!selectedRally) return;

      const rawStartTime = (
        selectedRally?.stitched_time?.stitched_start_s ??
        selectedRally?.start_time_s ??
        selectedRally?.start ??
        selectedRally?.start_s
      );
      const startTime = Math.max(0, (Number(rawStartTime) || 0));

      // Native video element path
      const el = videoRef?.current;
      if (el && typeof el.currentTime === 'number') {
        const doSeekEl = () => {
          try {
            try { el.pause(); } catch {}
            el.currentTime = startTime;
            try {
              el.play().catch(() => {});
            } catch {}
            // Pause on next tick to satisfy autoplay policies yet end up paused
            setTimeout(() => { try { el.pause(); } catch {} }, 80);
          } catch (e) {
            console.error('Native seek/play/pause failed:', e);
          }
        };
        if (el.readyState >= 1) doSeekEl(); else el.addEventListener('loadedmetadata', doSeekEl, { once: true });
      }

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
  const playRallySegment = (rallyId, onEnded) => {
    const times = getRallyTimes(rallyId);
    if (!times) return;
    const { start, end } = times;
    const epsilon = 0.02; // precise end guard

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
            if (typeof onEnded === 'function') onEnded();
          }
        } catch {}
      };
      const onEndedEvt = () => {
        try { player.pause(); } catch {}
        try { if (typeof player.currentTime === 'function') player.currentTime(end); } catch {}
        clearEndGuard();
        try { console.debug('[Rally] end detected by ended event (video.js):', { rallyId, end }); } catch {}
        if (typeof onEnded === 'function') onEnded();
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
            if (typeof onEnded === 'function') onEnded();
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
            if (typeof onEnded === 'function') onEnded();
          }
        } catch {}
      };
      const onEndedEvt = () => {
        try { el.pause(); } catch {}
        try { el.currentTime = end; } catch {}
        clearEndGuard();
        try { console.debug('[Rally] end detected by ended event (native):', { rallyId, end }); } catch {}
        if (typeof onEnded === 'function') onEnded();
      };
      // rAF fallback for precise boundary
      let rafId = null;
      const tick = () => {
        try {
          if (el.currentTime >= end - epsilon) {
            try { el.pause(); } catch {}
            try { el.currentTime = end; } catch {}
            clearEndGuard();
            if (typeof onEnded === 'function') onEnded();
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
        });
      }, 120);
    });
  };

  // Trigger when both rally selections are valid
  useEffect(() => {
    const isValidId = (id) => !(id === null || id === undefined || id === 'none' || id === 'undefined' || String(id).trim() === '');
    const jsonReady = Array.isArray(matchStats?.rallies) && matchStats.rallies.length > 0;
    if (isValidId(firstRally) && isValidId(secondRally) && jsonReady) {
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

    const pauseNativeIfEnded = () => {
      try {
        if (!el || disposed) return;
        if (typeof el.currentTime === 'number' && el.currentTime >= endTime - epsilon) {
          try { el.pause(); } catch {}
          try { el.currentTime = endTime; } catch {}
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
      try { if (el && typeof el.removeEventListener === 'function') el.removeEventListener('timeupdate', pauseNativeIfEnded); } catch {}
      try { if (player && typeof player.off === 'function') player.off('timeupdate', pauseVideoJsIfEnded); } catch {}
    };
  }, [currentRallyId, rallies, matchStats]);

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

  // Handle chat question
  const handleQuestion = async (q) => {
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
    const isCumulativeStatsIntent = /\b(cumulative\s*stats?|show\s*me\s*cumulative\s*stats?)\b/i.test(q);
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
    setInput('');
    setChatLoading(true);

    // Continue to request/handle response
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
        // Add bot message after any normalization, formatted for readability
        const formatted = formatResponseMessage(response, responseText, { rallies, matchStats, getPlayerNames });
        setChat(prev => [...prev, { sender: 'bot', text: formatted }]);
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
            if (isCumulativeStatsIntent) {
              const getId = (r) => r?.rally_id ?? r?.RallyID ?? r?.id ?? r?.number ?? r?.rallyNo;
              const jsonIds = Array.isArray(rallies) ? rallies.map(r => Number(getId(r))).filter(Number.isFinite) : [];
              const csvIds = Array.isArray(trackingData) ? trackingData.map(d => Number(d?.RallyID)).filter(Number.isFinite) : [];
              const all = Array.from(new Set([...jsonIds, ...csvIds])).sort((a,b) => a-b);
              if (all.length >= 1) {
                const first = all[0];
                const last = all[all.length - 1];
                setCompareClicked(true);
                setFetchedRallyIds([first, last]);
                // Enable all visuals cumulatively; data table section (already present) will use this range
                setFetchedCheckboxes(prev => ({ ...prev, tracking: true, heatmap: true, occupancy: true, cumulative: true }));
                setCheckboxes(prev => ({ ...prev, tracking: true, heatmap: true, occupancy: true, cumulative: true }));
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
            // If two or more rallies are present, wire them to selections and let the sequence effect handle playback
            if (unique.length >= 2) {
              const seqIds = unique.slice(0, 2);
              try { console.log('[Chat] Wiring parsed rally IDs to selections for sequential playback:', seqIds); } catch {}
              setFirstRally(seqIds[0]);
              setSecondRally(seqIds[1]);
              setCompareClicked(true);
              setFetchedRallyIds(seqIds);
              // Preserve current visualization choices but ensure non-cumulative for pair comparison display
              setFetchedCheckboxes(prev => ({ ...prev, ...checkboxes, cumulative: false }));
              try { rightScrollRef?.current?.scrollTo?.({ top: 0, behavior: 'smooth' }); } catch {}
              // Early return to avoid extra seeks; existing effect will start the sequence
              return;
            }

            const least = unique.reduce((min, v) => (min == null || v < min ? v : min), null);
            // Seek to the least rally ID
            if (least != null) {
              setCurrentRallyId(least);
              seekToRally(least);
            }
            // Reflect selection(s) on the right immediately
            setCompareClicked(true);
            // Allow up to 4 rallies from chat results (e.g., best/worst for both players)
            const finalIds = unique.slice(0, 4);
            try { console.log('[Chat] Setting fetchedRallyIds:', finalIds); } catch {}
            setFetchedRallyIds(finalIds);
            // Preserve current visualization selections so visuals can render after chat
            setFetchedCheckboxes(prev => ({
              ...prev,
              ...checkboxes,
              ...(isTrackingIntent ? { tracking: true } : {}),
              ...(isHeatmapIntent ? { heatmap: true } : {}),
              // Ensure cumulative is OFF for non-cumulative chat multi-card display
              ...(isCumulativeStatsIntent ? {} : { cumulative: false })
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
        } else if (isTrackingIntent || isHeatmapIntent || isCumulativeStatsIntent) {
          // If no rally IDs were returned but user asked for tracking, show something sensible
          // Prefer currentRallyId; else pick the smallest available from JSON/CSV
          const getId = (r) => r?.rally_id ?? r?.RallyID ?? r?.id ?? r?.number ?? r?.rallyNo;
          const jsonIds = Array.isArray(rallies) ? rallies.map(r => Number(getId(r))).filter(Number.isFinite) : [];
          const csvIds = Array.isArray(trackingData) ? trackingData.map(d => Number(d?.RallyID)).filter(Number.isFinite) : [];
          const all = Array.from(new Set([...jsonIds, ...csvIds])).sort((a,b) => a-b);
          if (isCumulativeStatsIntent && all.length >= 1) {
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
              if (isCumulativeStatsIntent) {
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
  const handleSubmit = (e) => {
    e.preventDefault();
    if (!input.trim()) return;
    handleQuestion(input.trim());
  };

  const handleCompare = () => {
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
          <h1 className={styles.playgroundHeading}>SMART JOURNAL - PLAYGROUND</h1>
          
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
                    <Html5VideoPlayer
                      key={selectedVideo}
                      videoId={selectedVideo}
                      env={"standalone"}
                      videoLoaded={true}
                      videoContent={{ videoContentUrl: videoOption.videoPath }}
                      standAloneFeedbacks={[]}
                      annotations={[]}
                      setAnnotations={() => {}}
                      setLoading={() => {}}
                      addStandaloneFeedback={(payload) => ({ type: 'playground/standaloneFeedback', payload })}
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
                       <p className={styles.emptySubtext}>Explore rallies, wins, distances, and more — beautifully summarized with AI.</p>
                       <div className={styles.emptyHints}>
                         <button
                           type="button"
                           className={styles.hint}
                           onClick={() => setShowSelectVideoDialog(true)}
                         >
                           Select a video
                         </button>
                         <button
                           type="button"
                           className={styles.hint}
                           onClick={() => setShowSelectVideoDialog(true)}
                         >
                           Or choose from samples
                         </button>
                         <button
                           type="button"
                           className={styles.hint}
                           onClick={() => setShowSelectVideoDialog(true)}
                         >
                           Get started →
                         </button>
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
                  msg.sender === 'user' ? (
                    <div key={i} className={styles.userMsg}>{msg.text}</div>
                  ) : (
                    <div key={i} className={styles.botMsg}>
                      <div className={styles.botMsgContent}>
                        {renderStructuredMessage(msg.text)}
                      </div>
                    </div>
                  )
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
                  <div className={styles.emptyBadge}>WELCOME TO OUR PLAYGROUND!</div>
                  <p className={styles.emptySubtext}>
                    Smart Journal is an AI-powered, cloud-based personal journal designed for athletes. It helps you record, organize, analyze, and improve your performance through video, feedback, and intelligent interaction.
                  </p>
                  <div className={styles.emptyHints}>
                    <button
                      type="button"
                      className={styles.hint}
                      onClick={() => setShowSelectVideoDialog(true)}
                    >
                      Select a video
                    </button>
                    <button
                      type="button"
                      className={styles.hint}
                      onClick={() => setShowSelectVideoDialog(true)}
                    >
                      Or choose from samples
                    </button>
                    <button
                      type="button"
                      className={styles.hint}
                      onClick={() => setShowSelectVideoDialog(true)}
                    >
                      Get started →
                    </button>
                  </div>
                </div>
                {/* Landing-only Select Video Modal (duplicate here so it renders when triggered from right-section) */}
                {showSelectVideoDialog && (!selectedVideo || selectedVideo === 'none') && (
                  <div className={styles.dialogOverlay} onClick={() => setShowSelectVideoDialog(false)}>
                    <div className={styles.confirmDialog} onClick={(e) => e.stopPropagation()}>
                      <div className={styles.dialogIcon} aria-hidden>
                        <svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
                          <circle className="dialogIconCircle" cx="24" cy="24" r="22" />
                          <path className="dialogIconLine" d="M16 24h16" strokeWidth="3" strokeLinecap="round" />
                          <circle className="dialogIconDot" cx="24" cy="24" r="2" />
                        </svg>
                      </div>
                      <div className={styles.dialogTitle}>Select a Video</div>
                      <div className={styles.dialogMessage}>Pick a sample match to explore analytics, or add your own.</div>
                      <div style={{maxHeight: '40vh', overflowY: 'auto', width: '100%', marginBottom: 12}}>
                        {Array.isArray(VIDEO_OPTIONS) && VIDEO_OPTIONS.length > 0 ? (
                          <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12}}>
                            {VIDEO_OPTIONS.map((opt) => (
                              <button
                                key={opt.value}
                                type="button"
                                onClick={() => { try { setSelectedVideo(opt.value); } finally { setShowSelectVideoDialog(false); } }}
                                style={{
                                  display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 6,
                                  background: '#f7f8fa', border: '1px solid #e2e4ea', borderRadius: 12, padding: 12,
                                  textAlign: 'left', cursor: 'pointer'
                                }}
                              >
                                <div style={{fontWeight: 700, color: '#111827'}}>{opt.label || opt.value}</div>
                                <div style={{fontSize: 12, color: '#4b5563'}}>{opt.summaryPath ? 'Has summary data' : 'No summary found'}</div>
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
                )}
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
                      <div className={styles.metricTitle}>Average rally length</div>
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