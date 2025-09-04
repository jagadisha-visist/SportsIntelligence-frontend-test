// Message formatting and rendering utilities

/**
 * Convert a structured plain-text response into semantic JSX with headings and bullets
 * Supports lines starting with:
 * - '### ' => small section title
 * - '## '  => section title
 * - '- '   => bullet item (groups consecutive bullets into a single list)
 * - other  => paragraph
 */
export const renderStructuredMessage = (text, styles) => {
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

/**
 * Format the API/LLM response into a structured, easy-to-read chat message
 */
export const formatResponseMessage = (response, rawText, helpers) => {
  try {
    const { rallies, matchStats, getPlayerNames } = helpers || {};
    const { p1, p2 } = (typeof getPlayerNames === 'function' ? getPlayerNames() : { p1: 'Player A', p2: 'Player B' });

    // If a summary is present, only show the summary
    const respSummary = (
      response?.summary ||
      response?.analytics?.summary ||
      response?.search_results?.summary ||
      null
    );
    if (typeof respSummary === 'string' && respSummary.trim()) {
      return respSummary.trim();
    }
    // Also support raw text starting with `summary:`
    const m = String(rawText || '').match(/^\s*summary\s*:\s*(.+)$/i);
    if (m && m[1]) {
      return m[1].trim();
    }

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

    // Utilities for consistent formatting
    const prettyPct = (v) => {
      const n = Number(v);
      return Number.isFinite(n) ? `${Math.max(0, Math.min(100, n)).toFixed(0)}%` : '-';
    };

    const valOrDash = (v) => (v === null || v === undefined || v === '' ? '-' : String(v));

    // Extract overall win percentages from a variety of shapes
    const extractOverall = (obj) => {
      if (!obj || typeof obj !== 'object') return null;
      const candidates = [
        obj?.search_results?.win_percentage_overall,
        obj?.win_percentage_overall,
        obj?.search_results?.analytics?.win_percentage_overall,
        obj?.analytics?.win_percentage_overall,
        obj?.overall_win,
        obj?.overall,
      ].filter(Boolean);
      for (const c of candidates) {
        if (c && typeof c === 'object') {
          const A = c?.A ?? c?.a ?? c?.p1 ?? c?.player_1 ?? c?.pctA ?? c?.pct_a ?? c?.playerA;
          const B = c?.B ?? c?.b ?? c?.p2 ?? c?.player_2 ?? c?.pctB ?? c?.pct_b ?? c?.playerB;
          if (A != null || B != null) return { A, B };
        }
      }
      return null;
    };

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
      for (const [key, val] of Object.entries(phases)) {
        const A = val?.A ?? val?.a ?? val?.p1 ?? val?.player_1 ?? val?.pctA ?? val?.pct_a ?? val?.playerA;
        const B = val?.B ?? val?.b ?? val?.p2 ?? val?.player_2 ?? val?.pctB ?? val?.pct_b ?? val?.playerB;
        lines.push(`- ${key}: ${p1} ${prettyPct(A)} | ${p2} ${prettyPct(B)}`);
      }
    }

    // Section: Overall win percentages if present
    const overall = extractOverall(response);
    if (overall) {
      lines.push('', 'Win Percentage (Overall):');
      lines.push(`- ${p1}: ${prettyPct(overall.A)}`);
      lines.push(`- ${p2}: ${prettyPct(overall.B)}`);
    }

    // Common additional sections often returned by LLMs/APIs
    const addListSection = (title, arr) => {
      if (Array.isArray(arr) && arr.length) {
        lines.push('', `${title}:`);
        for (const item of arr) {
          if (item && typeof item === 'object') {
            // Compact object preview
            const preview = Object.entries(item)
              .slice(0, 4)
              .map(([k, v]) => `${k}: ${typeof v === 'number' ? v : (typeof v === 'object' ? JSON.stringify(v) : String(v))}`)
              .join(', ');
            lines.push(`- ${preview}`);
          } else {
            lines.push(`- ${String(item)}`);
          }
        }
      }
    };

    addListSection('Key Events', response?.key_events || response?.events || response?.highlights);
    addListSection('Recommendations', response?.recommendations || response?.coaching_points || response?.tips);
    addListSection('Reasons', response?.reasons);
    addListSection('Assumptions', response?.assumptions);

    // Scalar meta info
    const confidence = response?.confidence ?? response?.score ?? response?.certainty;
    const notes = response?.notes ?? response?.summary_notes ?? response?.observations;
    if (confidence != null) {
      lines.push('', 'Confidence:');
      lines.push(`- ${valOrDash(confidence)}`);
    }
    if (notes) {
      lines.push('', 'Notes:');
      if (Array.isArray(notes)) {
        for (const n of notes) lines.push(`- ${String(n)}`);
      } else {
        lines.push(`- ${String(notes)}`);
      }
    }

    // Catch-all pretty-printer for any remaining unknown fields
    const KNOWN_KEYS = new Set([
      'search_results','analytics','win_percentage_phases','win_percentage_overall','overall_win','overall','key_events','events','highlights','recommendations','coaching_points','tips','reasons','assumptions','confidence','score','certainty','notes','summary_notes','observations'
    ]);
    const printKV = (k, v, depth = 0) => {
      if (v == null) return;
      const indent = '  '.repeat(depth);
      if (typeof v !== 'object') {
        lines.push(`- ${indent}${k}: ${String(v)}`);
        return;
      }
      const keys = Object.keys(v);
      if (!keys.length) { lines.push(`- ${indent}${k}: {}`); return; }
      // If simple object (primitives only and few keys), inline; else nested list
      const isSimple = keys.length <= 5 && keys.every(kk => v[kk] == null || typeof v[kk] !== 'object');
      if (isSimple) {
        const parts = keys.map(kk => `${kk}: ${valOrDash(v[kk])}`).join(', ');
        lines.push(`- ${indent}${k}: { ${parts} }`);
      } else {
        lines.push(`- ${indent}${k}:`);
        for (const kk of keys) {
          printKV(kk, v[kk], depth + 1);
        }
      }
    };

    const addCatchAll = (obj, title) => {
      if (!obj || typeof obj !== 'object') return;
      const entries = Object.entries(obj).filter(([k]) => !KNOWN_KEYS.has(k));
      if (!entries.length) return;
      lines.push('', `${title}:`);
      for (const [k, v] of entries) printKV(k, v, 0);
    };

    addCatchAll(response?.analytics, 'Analytics Details');
    addCatchAll(response?.search_results, 'Search Results Details');
    addCatchAll(response, 'Other Details');

    // Fallback: if nothing was structured, return the raw text
    if (!lines.length) return String(rawText || '');
    return lines.join('\n');
  } catch {
    return String(rawText || '');
  }
};
