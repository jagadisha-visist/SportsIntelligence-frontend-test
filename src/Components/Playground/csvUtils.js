// Utility to load and parse CSV (simple, no dependencies)
export async function loadCSV(url) {
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`Failed to fetch CSV: ${resp.status}`);
  const text = (await resp.text()).trim();
  if (!text) return [];

  const lines = text.split('\n');

  // Parse header if present
  const rawHeader = lines[0].split(',');
  const firstToken = rawHeader[0]?.trim();
  const looksNumericIndex = firstToken !== '' && !Number.isNaN(Number(firstToken));
  const maybeHeaderLike = rawHeader.some(tok => /[a-zA-Z]/.test(tok));

  let keys;
  let dataLines;
  if (!looksNumericIndex || maybeHeaderLike) {
    // Treat as header; normalize by trimming but keep original for mapping
    keys = rawHeader.map(k => (k ?? '').trim());
    dataLines = lines.slice(1);
  } else {
    // No header; fall back to known schema (Index may be present)
    keys = ['Index', 'RallyID', 'player_side', 'frame', 'mid_x', 'mid_y'];
    dataLines = lines;
  }

  const normalizeRow = (rowObj) => {
    // Build a lowercase/trimmed lookup of incoming keys
    const lk = {};
    Object.keys(rowObj).forEach(k => {
      const nk = (k || '').toString().trim().toLowerCase();
      lk[nk] = rowObj[k];
    });

    const pick = (...names) => {
      for (const n of names) {
        const v = lk[n];
        if (v !== undefined) return v;
      }
      return undefined;
    };

    // Normalize canonical fields
    const out = {
      RallyID: pick('rallyid', 'rally_id', 'rally', 'rallyno', 'rally no', 'rally_number', 'rallynum', 'rally index'),
      player_side: pick('player_side', 'playerside', 'player side', 'side', 'player'),
      frame: pick('frame', 'frame_id', 'frame no', 'frame_number', 'fid'),
      mid_x: pick('mid_x', 'mid x', 'x', 'cx', 'center_x', 'center x'),
      mid_y: pick('mid_y', 'mid y', 'y', 'cy', 'center_y', 'center y')
    };

    // If original file used exact canonical names, preserve them
    // Also copy through any original matching canonical keys
    if (rowObj.RallyID !== undefined) out.RallyID = rowObj.RallyID;
    if (rowObj.player_side !== undefined) out.player_side = rowObj.player_side;
    if (rowObj.frame !== undefined) out.frame = rowObj.frame;
    if (rowObj.mid_x !== undefined) out.mid_x = rowObj.mid_x;
    if (rowObj.mid_y !== undefined) out.mid_y = rowObj.mid_y;

    return out;
  };

  const rows = dataLines.map(line => {
    const vals = line.split(',');
    const obj = {};
    keys.forEach((k, i) => { obj[k] = vals[i]; });
    return normalizeRow(obj);
  });

  return rows;
}
