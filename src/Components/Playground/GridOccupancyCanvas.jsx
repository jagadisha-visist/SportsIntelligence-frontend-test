import React, { useEffect, useRef, useState } from 'react';
import styles from './PlayerTrackingCanvas.module.scss';

/**
 * GridOccupancyCanvas renders a coarse grid occupancy visualization over
 * the same badminton court background used by PlayerTrackingCanvas and
 * OccupancyHeatmapCanvas.
 *
 * The component expects a CSV at `csvUrl` with either one of the following schemas:
 * 1) row,col,percentA,percentB
 * 2) row,col,player,percent   where player is 'A' or 'B'
 *
 * Rows and cols are 0-based or 1-based; the component normalizes both forms.
 * Grid defaults: 3 columns x 5 rows (can be overridden by props).
 *
 * Props:
 * - csvUrl: string (required) path/URL to an _occupancy.csv for the selected rally
 * - width: number (default 500)
 * - height: number (default 800)
 * - gridCols: number (default 3)
 * - gridRows: number (default 5)
 * - title: optional string (e.g., "Occupancy - Rally 11")
 * - rallyIds: optional string[] for cumulative occupancy across multiple rallies
 */
export default function GridOccupancyCanvas({
  csvUrl,
  width = 500,
  height = 800,
  gridCols = 3,
  gridRows = 5,
  title,
  showLegend = true,
  rallyId,
  rallyIds,
  // New: optional rally tracking points from _rally.csv (already filtered or full set)
  // Expect shape: [{ RallyID, player_side: 'A'|'B', mid_x, mid_y, frame, ... }]
  trackingPoints = [],
  // New: blending factor between CSV-based occupancy (alpha) and tracking-derived occupancy (1-alpha)
  blendWeightCsv = 0.5,
  // Allow external style overrides for consistency with other canvases
  style,
}) {
  const canvasRef = useRef(null);
  const [cells, setCells] = useState([]); // [{row, col, percentA, percentB}]

  // Simple CSV parser that returns array of objects keyed by headers
  const parseCsv = (text) => {
    const lines = text.trim().split(/\r?\n/);
    if (!lines.length) return [];
    const headers = lines[0].split(',').map(h => h.trim());
    const rows = [];
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      const parts = line.split(',');
      const obj = {};
      headers.forEach((h, idx) => {
        obj[h] = (parts[idx] ?? '').trim();
      });
      rows.push(obj);
    }
    return rows;
  };

  const toNumber = (v) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  };

  useEffect(() => {
    let ignore = false;
    const load = async () => {
      if (!csvUrl) { setCells([]); return; }
      try {
        const res = await fetch(csvUrl);
        if (!res.ok) throw new Error(`Failed to load occupancy CSV: ${res.status}`);
        const text = await res.text();
        let rows = parseCsv(text);

        // Detect schema
        const hasABColumns = rows.length && ('percentA' in rows[0] || 'PercentA' in rows[0]);
        const hasPlayerColumn = rows.length && ('player' in rows[0] || 'Player' in rows[0]);
        const hasZonePlayerSide = rows.length && ('zone' in rows[0] || 'Zone' in rows[0]) && ('player_side' in rows[0] || 'Player_side' in rows[0] || 'PlayerSide' in rows[0]);

        // If rallyIds/rallyId are specified, filter rows by RallyID
        const rallySet = Array.isArray(rallyIds) && rallyIds.length ? new Set(rallyIds.map(String)) : null;
        if (rallySet && rows.length) {
          rows = rows.filter(r => rallySet.has(String(r.RallyID ?? r.rallyid ?? r.rallyId ?? '')));
        } else if (rallyId != null && rallyId !== '' && rows.length) {
          rows = rows.filter(r => String(r.RallyID ?? r.rallyid ?? r.rallyId ?? '') === String(rallyId));
        }

        const norm = [];
        if (hasABColumns) {
          // Aggregate across (row,col) for possibly multiple rallies
          const map = new Map(); // key: row,col -> {percentA, percentB}
          for (const r of rows) {
            const rowIdx = toNumber(r.row ?? r.Row ?? r.i ?? r.r);
            const colIdx = toNumber(r.col ?? r.Col ?? r.j ?? r.c);
            const percentA = toNumber(r.percentA ?? r.PercentA ?? r.A ?? r.a);
            const percentB = toNumber(r.percentB ?? r.PercentB ?? r.B ?? r.b);
            const key = `${rowIdx},${colIdx}`;
            const prev = map.get(key) || { percentA: 0, percentB: 0 };
            prev.percentA += percentA;
            prev.percentB += percentB;
            map.set(key, prev);
          }
          for (const [key, val] of map.entries()) {
            const [rStr, cStr] = key.split(',');
            norm.push({ row: toNumber(rStr), col: toNumber(cStr), percentA: val.percentA, percentB: val.percentB });
          }
        } else if (hasPlayerColumn) {
          // aggregate A/B per (row,col)
          const map = new Map(); // key: row,col -> {percentA, percentB}
          for (const r of rows) {
            const rowIdx = toNumber(r.row ?? r.Row ?? r.i ?? r.r);
            const colIdx = toNumber(r.col ?? r.Col ?? r.j ?? r.c);
            const player = (r.player ?? r.Player ?? '').trim().toUpperCase();
            const percent = toNumber(r.percent ?? r.Percent ?? r.pct ?? r.Pct);
            const key = `${rowIdx},${colIdx}`;
            const prev = map.get(key) || { percentA: 0, percentB: 0 };
            if (player === 'A') prev.percentA += percent;
            else if (player === 'B') prev.percentB += percent;
            map.set(key, prev);
          }
          for (const [key, val] of map.entries()) {
            const [rStr, cStr] = key.split(',');
            norm.push({ row: toNumber(rStr), col: toNumber(cStr), percentA: val.percentA, percentB: val.percentB });
          }
        } else if (hasZonePlayerSide) {
          // Schema: RallyID, player_side (A/B), zone (1..12), count, pct
          // Map zones to (row,col) for a 2x3-per-side grid (total gridRows=6, gridCols=2)
          // Use 'count' to compute side-normalized percentages so each side ~100%.
          const map = new Map(); // key: row,col -> {countA, countB}
          let totalA = 0, totalB = 0;
          const zoneToRC = (zone, playerSide) => {
            // Normalize
            const z = toNumber(zone);
            const side = (playerSide || '').toString().trim().toUpperCase();
            // Determine local index within side [0..5]
            let localIdx;
            if (z >= 1 && z <= 6) localIdx = z - 1; // typically A side (top)
            else if (z >= 7 && z <= 12) localIdx = z - 7; // typically B side (bottom)
            else localIdx = 0;

            const localRow = Math.floor(localIdx / 2); // 0..2
            const localCol = localIdx % 2;             // 0..1

            // Place on global grid depending on side
            // If player side is A, assume top half (rows 0..2). If B, bottom half (rows 3..5).
            const top = side === 'A';
            const globalRow = top ? localRow : (3 + localRow);
            const globalCol = localCol;
            return { r: globalRow, c: globalCol };
          };

          for (const r of rows) {
            const playerSide = r.player_side ?? r.Player_side ?? r.PlayerSide;
            const zone = r.zone ?? r.Zone;
            const count = toNumber(r.count ?? r.Count);
            const pct = toNumber(r.pct ?? r.Pct ?? r.percent ?? r.Percent);
            const { r: rr, c: cc } = zoneToRC(zone, playerSide);
            const key = `${rr},${cc}`;
            const isA = (playerSide || '').toString().trim().toUpperCase() === 'A';
            const prev = map.get(key) || { countA: 0, countB: 0 };
            if (isA) {
              prev.countA += count > 0 ? count : pct; // prefer count; fallback to pct if count missing
              totalA += count > 0 ? count : pct;
            } else {
              prev.countB += count > 0 ? count : pct;
              totalB += count > 0 ? count : pct;
            }
            map.set(key, prev);
          }
          // Convert counts to percentages per side
          for (const [key, val] of map.entries()) {
            const [rStr, cStr] = key.split(',');
            const pA = totalA > 0 ? (val.countA / totalA) * 100 : 0;
            const pB = totalB > 0 ? (val.countB / totalB) * 100 : 0;
            norm.push({ row: toNumber(rStr), col: toNumber(cStr), percentA: pA, percentB: pB });
          }
        } else {
          // Fallback: try columns named row,col,percent and assume percentA
          for (const r of rows) {
            const rowIdx = toNumber(r.row ?? r.Row ?? r.i ?? r.r);
            const colIdx = toNumber(r.col ?? r.Col ?? r.j ?? r.c);
            const percentA = toNumber(r.percent ?? r.Percent ?? 0);
            norm.push({ row: rowIdx, col: colIdx, percentA, percentB: 0 });
          }
        }

        // Normalize indices to be 0-based and clamp to provided grid
        const normalized = norm.map(({ row, col, percentA, percentB }) => {
          // if 1-based, convert to 0-based if values exceed bounds
          let r = row;
          let c = col;
          if (r >= 1 && r <= gridRows && c >= 1 && c <= gridCols) {
            // assume 1-based
            r -= 1; c -= 1;
          }
          r = Math.max(0, Math.min(gridRows - 1, r));
          c = Math.max(0, Math.min(gridCols - 1, c));
          return { row: r, col: c, percentA, percentB };
        });

        if (!ignore) setCells(normalized);
      } catch (e) {
        console.error(e);
        if (!ignore) setCells([]);
      }
    };
    load();
    return () => { ignore = true; };
  }, [csvUrl, gridCols, gridRows, rallyId, rallyIds]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    // Clear
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Court dimensions (same as other canvases)
    const court = {
      totalLength: 13.40,
      totalWidth: 6.10,
      singlesWidth: 5.18,
      lineWidth: 0.04,
      shortServiceFromNet: 1.98,
      longServiceFromBack: 0.76,
      singlesOffsetFromEdge: 0.46,
    };

    // Background gradient
    const centerX = canvas.width / 2;
    const centerY = canvas.height / 2;
    const gradient = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, Math.max(centerX, centerY) * 1.1);
    gradient.addColorStop(0, '#39a971');
    gradient.addColorStop(1, '#0c6c3a');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const courtAspectRatio = court.totalWidth / court.totalLength;
    const canvasAspectRatio = canvas.width / canvas.height;
    let scale, courtPixelWidth, courtPixelHeight;
    if (canvasAspectRatio > courtAspectRatio) {
      courtPixelHeight = canvas.height * 0.95;
      scale = courtPixelHeight / court.totalLength;
      courtPixelWidth = scale * court.totalWidth;
    } else {
      courtPixelWidth = canvas.width * 0.95;
      scale = courtPixelWidth / court.totalWidth;
      courtPixelHeight = scale * court.totalLength;
    }
    const offsetX = (canvas.width - courtPixelWidth) / 2;
    const offsetY = (canvas.height - courtPixelHeight) / 2;

    ctx.save();
    ctx.translate(offsetX, offsetY);

    // Solid white lines
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = scale * court.lineWidth;
    ctx.lineJoin = 'miter';
    ctx.lineCap = 'butt';

    const halfLength = courtPixelHeight / 2;
    const halfWidth = courtPixelWidth / 2;

    // Draw solid court lines
    ctx.beginPath();
    // outer boundary
    ctx.rect(0, 0, courtPixelWidth, courtPixelHeight);

    // singles sidelines
    const singlesSidelineX1 = scale * court.singlesOffsetFromEdge;
    const singlesSidelineX2 = courtPixelWidth - (scale * court.singlesOffsetFromEdge);
    ctx.moveTo(singlesSidelineX1, 0);
    ctx.lineTo(singlesSidelineX1, courtPixelHeight);
    ctx.moveTo(singlesSidelineX2, 0);
    ctx.lineTo(singlesSidelineX2, courtPixelHeight);

    // doubles long service lines
    const longServiceLineYTop = scale * court.longServiceFromBack;
    const longServiceLineYBot = courtPixelHeight - (scale * court.longServiceFromBack);
    ctx.moveTo(0, longServiceLineYTop);
    ctx.lineTo(courtPixelWidth, longServiceLineYTop);
    ctx.moveTo(0, longServiceLineYBot);
    ctx.lineTo(courtPixelWidth, longServiceLineYBot);

    // short service lines
    const shortServiceOffset = scale * court.shortServiceFromNet;
    const shortServiceLineYTop = halfLength - shortServiceOffset;
    const shortServiceLineYBot = halfLength + shortServiceOffset;
    ctx.moveTo(0, shortServiceLineYTop);
    ctx.lineTo(courtPixelWidth, shortServiceLineYTop);
    ctx.moveTo(0, shortServiceLineYBot);
    ctx.lineTo(courtPixelWidth, shortServiceLineYBot);

    // center partition lines
    ctx.moveTo(halfWidth, 0);
    ctx.lineTo(halfWidth, longServiceLineYTop);
    ctx.moveTo(halfWidth, shortServiceLineYTop);
    ctx.lineTo(halfWidth, longServiceLineYTop);
    ctx.moveTo(halfWidth, longServiceLineYBot);
    ctx.lineTo(halfWidth, courtPixelHeight);
    ctx.moveTo(halfWidth, longServiceLineYBot);
    ctx.lineTo(halfWidth, shortServiceLineYBot);

    ctx.stroke();

    // Net (dashed)
    ctx.save();
    const netY = Math.round(courtPixelHeight / 2) + 0.5;
    ctx.setLineDash([scale * 0.25, scale * 0.25]);
    ctx.beginPath();
    ctx.moveTo(0, netY);
    ctx.lineTo(courtPixelWidth, netY);
    ctx.stroke();
    ctx.restore();

    // Draw occupancy cells following badminton geometry (non-uniform 3x2 per side)
    // Compute singles playable band and x positions
    const singlesXLeft = scale * court.singlesOffsetFromEdge;
    const singlesXRight = courtPixelWidth - singlesXLeft;
    const singlesWidthPx = singlesXRight - singlesXLeft;
    const colW = singlesWidthPx / 2; // 2 columns per side

    // Y edges in meters (match Python logic), then convert to pixels
    const Wm = court.totalWidth; // not directly used for Y
    const Lm = court.totalLength;
    const MID = Wm / 2; // unused here
    const NETm = Lm / 2;
    const FS = court.shortServiceFromNet; // 1.98m
    const BS = court.longServiceFromBack; // 0.76m
    const NETD = 0.25; // 25cm dashed net band
    const y_bs_bot = BS;
    const y_fs_bot = NETm - FS;
    const y_nd_s = NETm - NETD;
    const y_nd_e = NETm + NETD;
    const y_fs_top = NETm + FS;
    const y_bs_top = Lm - BS;
    const y_mid_bot = (y_bs_bot + y_fs_bot) / 2;
    const y_mid_top = (y_fs_top + y_bs_top) / 2;
    const Y_EDGES_M = [0.0, y_bs_bot, y_mid_bot, y_fs_bot, y_nd_s, y_nd_e, y_fs_top, y_mid_top, y_bs_top, Lm];
    const active_rows_idx = [1, 2, 3, 5, 6, 7]; // 3 rows per side
    const rowY = active_rows_idx.map(i => ({
      y0: scale * Y_EDGES_M[i],
      y1: scale * Y_EDGES_M[i + 1]
    }));

    // Determine max for color intensity scaling per player
    let maxA = 0, maxB = 0;
    for (const cell of cells) {
      if (cell.percentA > maxA) maxA = cell.percentA;
      if (cell.percentB > maxB) maxB = cell.percentB;
    }
    if (maxA <= 0) maxA = 1;
    if (maxB <= 0) maxB = 1;

    // Helper: colors
    const colorA = (t) => {
      // t in [0,1] -> dark red to light peach
      const clamp = (x) => Math.max(0, Math.min(1, x));
      t = clamp(t);
      const r = Math.round(120 + 135 * t); // 120..255
      const g = Math.round(0 + 40 * (1 - t)); // 0..40
      const b = Math.round(0 + 40 * (1 - t)); // 0..40
      return `rgba(${r}, ${g}, ${b}, 0.85)`;
    };
    const colorB = (t) => {
      // Legacy continuous function no longer used for fill, kept for compatibility
      const clamp = (x) => Math.max(0, Math.min(1, x));
      t = clamp(t);
      const r = Math.round(20 + 40 * t);
      const g = Math.round(70 + 110 * t);
      const b = Math.round(150 + 90 * t);
      return `rgba(${r}, ${g}, ${b}, 0.85)`;
    };

    // Build 20-step palettes using HSL (very light -> very dark)
    const buildHslPalette = (h, s, lStart, lEnd, steps) => {
      const arr = [];
      for (let i = 0; i < steps; i++) {
        const t = i / (steps - 1);
        const l = lStart + (lEnd - lStart) * t; // descending if lEnd < lStart
        arr.push(`hsl(${h} ${s}% ${l}%)`);
      }
      return arr;
    };
    // 101-step palettes so each integer percent (0..100) maps to a unique color
    const paletteA101 = buildHslPalette(0, 85, 95, 35, 101);   // red
    const paletteB101 = buildHslPalette(210, 85, 95, 35, 101); // blue

    // Build a map for quick lookup
    const key = (r, c) => `${r},${c}`;
    const cellMap = new Map();
    for (const c of cells) cellMap.set(key(c.row, c.col), c);

    // Draw cells (rows 0..2 use Player A values; rows 3..5 use Player B values)
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Use a reasonable font size based on average row height
    const avgRowH = rowY.reduce((s, v) => s + (v.y1 - v.y0), 0) / rowY.length;
    ctx.font = `${Math.max(12, Math.floor(avgRowH * 0.22))}px sans-serif`;

    // Build display-rounded percentages that sum to 100 per side (if totals > 0)
    const sideDisplay = (rowsRange, pick, totalMax) => {
      const items = [];
      for (let r = rowsRange[0]; r <= rowsRange[1]; r++) {
        for (let c = 0; c < 2; c++) {
          const cell = cellMap.get(key(r, c)) || { percentA: 0, percentB: 0 };
          const val = pick(cell);
          items.push({ r, c, val });
        }
      }
      const total = items.reduce((s, it) => s + it.val, 0);
      // If no data on this side, keep zeros
      if (total <= 0 || totalMax <= 0) {
        const m = new Map();
        for (const it of items) m.set(key(it.r, it.c), 0);
        return m;
      }
      // Round and adjust to 100
      const rounded = items.map(it => ({ ...it, rint: Math.round(it.val) }));
      let sum = rounded.reduce((s, it) => s + it.rint, 0);
      const diff = 100 - sum;
      if (diff !== 0) {
        // Choose the cell with the largest fractional part (or smallest) to absorb the diff
        const withFrac = items.map((it, idx) => ({ idx, frac: it.val - Math.floor(it.val) }));
        let targetIdx;
        if (diff > 0) {
          // increase where frac is largest
          targetIdx = withFrac.sort((a, b) => b.frac - a.frac)[0]?.idx ?? 0;
        } else {
          // decrease where frac is smallest
          targetIdx = withFrac.sort((a, b) => a.frac - b.frac)[0]?.idx ?? 0;
        }
        rounded[targetIdx].rint += diff;
      }
      const mapDisp = new Map();
      for (const it of rounded) mapDisp.set(key(it.r, it.c), it.rint);
      return mapDisp;
    };

    // --- Optional: incorporate trackingPoints as an alternative occupancy source ---
    // Map tracking points into the same 6x2 grid and compute per-side percentages.
    const computeTrackingOccupancy = () => {
      try {
        if (!Array.isArray(trackingPoints) || trackingPoints.length === 0) return null;
        const pts = trackingPoints.filter(p => p && (rallyId == null || String(p.RallyID) === String(rallyId)));
        if (!pts.length) return null;

        // Precompute metric row edges similar to Y_EDGES_M/active_rows_idx
        const Lm = court.totalLength;
        const FS = court.shortServiceFromNet; // 1.98m
        const BS = court.longServiceFromBack; // 0.76m
        const NETm = Lm / 2;
        const NETD = 0.25;
        const y_bs_bot = BS;
        const y_fs_bot = NETm - FS;
        const y_nd_s = NETm - NETD;
        const y_nd_e = NETm + NETD;
        const y_fs_top = NETm + FS;
        const y_bs_top = Lm - BS;
        const y_mid_bot = (y_bs_bot + y_fs_bot) / 2;
        const y_mid_top = (y_fs_top + y_bs_top) / 2;
        const YM = [0.0, y_bs_bot, y_mid_bot, y_fs_bot, y_nd_s, y_nd_e, y_fs_top, y_mid_top, y_bs_top, Lm];
        const activeIdx = [1, 2, 3, 5, 6, 7]; // 3 rows per side
        const rowsMeters = activeIdx.map(i => ({ y0: YM[i], y1: YM[i + 1] }));

        // Helper to map a point to (row, col) based on side and mid_x/mid_y in meters
        const singlesXLeftM = court.singlesOffsetFromEdge;
        const singlesXRightM = court.totalWidth - court.singlesOffsetFromEdge;
        const colSplitM = (singlesXLeftM + singlesXRightM) / 2;

        const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

        const rcFor = (x, y, side) => {
          const S = String(side || '').toUpperCase();
          if (x < singlesXLeftM || x > singlesXRightM) return null; // outside singles band
          const col = (x < colSplitM) ? 0 : 1;
          // Determine row index within top (A: rows 0..2) or bottom (B: rows 3..5)
          const findRowLocal = (yMeters, arr) => {
            for (let i = 0; i < arr.length; i++) {
              if (yMeters >= arr[i].y0 && yMeters <= arr[i].y1) return i;
            }
            // clamp to nearest bucket if slightly outside
            if (yMeters < arr[0].y0) return 0;
            if (yMeters > arr[arr.length - 1].y1) return arr.length - 1;
            return null;
          };
          let rLocal;
          if (S === 'A') {
            rLocal = findRowLocal(y, rowsMeters.slice(0, 3));
            if (rLocal == null) return null;
            return { r: rLocal, c: col, side: 'A' };
          } else if (S === 'B') {
            rLocal = findRowLocal(y, rowsMeters.slice(3));
            if (rLocal == null) return null;
            return { r: 3 + rLocal, c: col, side: 'B' };
          }
          return null;
        };

        let countA = 0, countB = 0;
        const map = new Map(); // key r,c -> {countA, countB}
        for (const p of pts) {
          const x = Number(p.mid_x);
          const y = Number(p.mid_y);
          if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
          const rc = rcFor(x, y, p.player_side);
          if (!rc) continue;
          const key = `${rc.r},${rc.c}`;
          const prev = map.get(key) || { countA: 0, countB: 0 };
          if (rc.side === 'A') { prev.countA += 1; countA += 1; }
          else { prev.countB += 1; countB += 1; }
          map.set(key, prev);
        }

        // Convert to percentages per side
        const result = new Map(); // key r,c -> {percentA, percentB}
        for (let r = 0; r < 6; r++) {
          for (let c = 0; c < 2; c++) {
            const v = map.get(`${r},${c}`) || { countA: 0, countB: 0 };
            const pA = countA > 0 ? (v.countA / countA) * 100 : 0;
            const pB = countB > 0 ? (v.countB / countB) * 100 : 0;
            result.set(`${r},${c}`, { percentA: pA, percentB: pB });
          }
        }
        return result;
      } catch (e) {
        console.error('[GridOccupancyCanvas] tracking occupancy compute failed:', e);
        return null;
      }
    };

    // Blend CSV-based cells with tracking-based cells if available
    const trackingOcc = computeTrackingOccupancy();
    if (trackingOcc) {
      for (let r = 0; r < 6; r++) {
        for (let c = 0; c < 2; c++) {
          const k = `${r},${c}`;
          const csvCell = cellMap.get(k) || { percentA: 0, percentB: 0 };
          const trkCell = trackingOcc.get(k) || { percentA: 0, percentB: 0 };
          const a = Number.isFinite(csvCell.percentA) ? csvCell.percentA : 0;
          const b = Number.isFinite(csvCell.percentB) ? csvCell.percentB : 0;
          const ta = Number.isFinite(trkCell.percentA) ? trkCell.percentA : 0;
          const tb = Number.isFinite(trkCell.percentB) ? trkCell.percentB : 0;
          const alpha = Math.max(0, Math.min(1, blendWeightCsv));
          const blendedA = alpha * a + (1 - alpha) * ta;
          const blendedB = alpha * b + (1 - alpha) * tb;
          cellMap.set(k, { percentA: blendedA, percentB: blendedB });
        }
      }
      // Recompute maxA/maxB after blending
      maxA = 0; maxB = 0;
      for (let r = 0; r < 6; r++) {
        for (let c = 0; c < 2; c++) {
          const v = cellMap.get(`${r},${c}`) || { percentA: 0, percentB: 0 };
          if (v.percentA > maxA) maxA = v.percentA;
          if (v.percentB > maxB) maxB = v.percentB;
        }
      }
      if (maxA <= 0) maxA = 1;
      if (maxB <= 0) maxB = 1;
    }

    const displayA = sideDisplay([0, 2], (cell) => cell.percentA || 0, maxA);
    const displayB = sideDisplay([3, 5], (cell) => cell.percentB || 0, maxB);

    for (let r = 0; r < 6; r++) {
      const y0 = rowY[r].y0;
      const h = rowY[r].y1 - rowY[r].y0;
      for (let c = 0; c < 2; c++) {
        const cell = cellMap.get(key(r, c)) || { percentA: 0, percentB: 0 };
        const ax = singlesXLeft + c * colW;

        // Choose player's value by side
        const useA = (r < 3);
        // Display-rounded percentage (already normalized to sum to 100 per side)
        const pct = useA ? (displayA.get(key(r, c)) ?? 0) : (displayB.get(key(r, c)) ?? 0);

        // Map exact integer percent 0..100 to a unique color
        const idx = Math.min(100, Math.max(0, Math.round(pct)));
        ctx.fillStyle = useA ? paletteA101[idx] : paletteB101[idx];
        ctx.fillRect(ax, y0, colW, h);

        // Draw percentage text from chosen side (display-rounded with side sum = 100)
        const cx = ax + colW / 2;
        const cy = y0 + h / 2;
        ctx.fillStyle = 'rgba(0,0,0,0.95)';
        ctx.fillText(`${pct}%`, cx, cy);

        // Subtle grid separator
        ctx.strokeStyle = 'rgba(255,255,255,0.35)';
        ctx.lineWidth = Math.max(1, scale * 0.02);
        ctx.strokeRect(ax, y0, colW, h);
      }
    }

    // Draw legend box in top-right inside court (optional)
    if (showLegend) {
      const legendPadding = 8;
      const legendW = Math.min(140, courtPixelWidth * 0.20);
      const legendH = 40;
      const legendX = courtPixelWidth - legendW - legendPadding;
      const legendY = legendPadding;

      // Legend background (rounded with shadow)
      const rr = 10;
      const drawRoundedPanel = (x, y, w, h, r) => {
        const r2 = Math.min(r, w / 2, h / 2);
        ctx.beginPath();
        ctx.moveTo(x + r2, y);
        ctx.lineTo(x + w - r2, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + r2);
        ctx.lineTo(x + w, y + h - r2);
        ctx.quadraticCurveTo(x + w, y + h, x + w - r2, y + h);
        ctx.lineTo(x + r2, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - r2);
        ctx.lineTo(x, y + r2);
        ctx.quadraticCurveTo(x, y, x + r2, y);
        ctx.closePath();
      };

      // Shadowed fill
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.22)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 2;
      drawRoundedPanel(legendX, legendY, legendW, legendH, rr);
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.fill();
      ctx.restore();

      // Hairline stroke
      drawRoundedPanel(legendX, legendY, legendW, legendH, rr);
      ctx.strokeStyle = 'rgba(0,0,0,0.18)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Legend items
      const sw = 12, sh = 12, gap = 6;
      let lx = legendX + legendPadding;
      let ly = legendY + legendPadding + 4;
      ctx.save();
      ctx.globalAlpha = 0.95;
      ctx.font = 'bold 10px sans-serif';

      // Player A - Shades of Red
      ctx.fillStyle = colorA(1);
      ctx.fillRect(lx, ly - sh + 2, sw, sh);
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = '#0b0b0b';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText('A', lx + sw + gap, ly);

      // Player B - Shades of Pink/Purple
      lx = legendX + legendPadding;
      ly += sh + 6;
      ctx.fillStyle = colorB(1);
      ctx.fillRect(lx, ly - sh + 2, sw, sh);
      ctx.fillStyle = '#0b0b0b';
      ctx.fillText('B', lx + sw + gap, ly);
      ctx.restore();
    }

    ctx.restore();

    // Optional title at top of canvas (outside court)
    if (title) {
      ctx.fillStyle = '#111';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.font = 'bold 18px sans-serif';
      ctx.fillText(title, canvas.width / 2, 6);
    }
  }, [cells, width, height, gridCols, gridRows, showLegend, trackingPoints, blendWeightCsv, rallyId]);

  const containerStyle = {
    backgroundColor: '#277A58',
    display: 'block',
    boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.2), 0 10px 10px -5px rgba(0, 0, 0, 0.1)',
    borderRadius: '0.75rem',
    border: '4px solid #f0f0f0',
    width: `${width}px`,
    height: `${height}px`,
    position: 'relative',
    ...style,
  };

  return (
    <div className={styles.canvasContainer} style={containerStyle}>
      <canvas ref={canvasRef} width={width} height={height} className={styles.canvas} />
    </div>
  );
}
