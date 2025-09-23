#!/usr/bin/env python3
"""
Export player tracking coordinates to canonical CSV for the React app.

Canonical header: RallyID, player_side, frame, mid_x, mid_y
- player_side in {'A','B'}
- mid_x in meters across width [0..6.10]
- mid_y in meters along length [0..13.40]
- sorted by (RallyID, player_side, frame)

Usage examples:
  python scripts/export_player_tracking_csv.py --video video1
  python scripts/export_player_tracking_csv.py \
      --in VIDEOS/video1/rally_coords.csv \
      --out public/playground/video1/coordinates/video1_rally.csv

If --video is provided, defaults to:
  IN:  VIDEOS/<video>/rally_coords.csv
  OUT: public/playground/<video>/coordinates/<video>_rally.csv
"""
import argparse
import sys
from pathlib import Path
import pandas as pd


def export_player_tracking_csv(df_coords: pd.DataFrame, out_csv_path: Path,
                               rally_id_col='RallyID', side_col='player_side',
                               frame_col='frame', x_col='mid_x', y_col='mid_y') -> int:
    cols_map = {
        rally_id_col: 'RallyID',
        side_col: 'player_side',
        frame_col: 'frame',
        x_col: 'mid_x',
        y_col: 'mid_y',
    }
    missing = [c for c in [rally_id_col, side_col, frame_col, x_col, y_col] if c not in df_coords.columns]
    if missing:
        raise ValueError(f"df_coords missing required columns: {missing}")

    df = df_coords.rename(columns=cols_map)[['RallyID', 'player_side', 'frame', 'mid_x', 'mid_y']].copy()

    # Clean types / values
    df['RallyID'] = df['RallyID'].astype(str).str.strip()
    df['player_side'] = df['player_side'].astype(str).str.strip().upper()

    # Normalize to A/B if source used 1/2 variants
    side_map = {'A': 'A', 'B': 'B', '1': 'A', '2': 'B', 1: 'A', 2: 'B', 1.0: 'A', 2.0: 'B'}
    df['player_side'] = df['player_side'].map(side_map).fillna(df['player_side'])

    # Cast numerics
    df['frame'] = pd.to_numeric(df['frame'], errors='coerce')
    df['mid_x'] = pd.to_numeric(df['mid_x'], errors='coerce')
    df['mid_y'] = pd.to_numeric(df['mid_y'], errors='coerce')

    # Drop invalids and enforce sides
    before = len(df)
    df = df.dropna(subset=['RallyID', 'player_side', 'frame', 'mid_x', 'mid_y'])
    df = df[df['player_side'].isin(['A', 'B'])]

    # Sort for stable rendering
    df = df.sort_values(by=['RallyID', 'player_side', 'frame']).reset_index(drop=True)

    out_csv_path.parent.mkdir(parents=True, exist_ok=True)
    # Leading index column is OK for the React parser
    df.to_csv(out_csv_path, index=True, index_label='')

    return len(df)


def auto_paths_for_video(video: str) -> tuple[Path, Path]:
    in_path = Path('VIDEOS') / video / 'rally_coords.csv'
    out_path = Path('public') / 'playground' / video / 'coordinates' / f'{video}_rally.csv'
    return in_path, out_path


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description='Export tracking CSV for React app')
    parser.add_argument('--video', dest='video', help='Video base id, e.g. video1')
    parser.add_argument('--in', dest='in_path', help='Input CSV path (coords)')
    parser.add_argument('--out', dest='out_path', help='Output CSV path (frontend)')
    # Optional column remapping if source columns differ
    parser.add_argument('--rally_id_col', default='RallyID')
    parser.add_argument('--side_col', default='player_side')
    parser.add_argument('--frame_col', default='frame')
    parser.add_argument('--x_col', default='mid_x')
    parser.add_argument('--y_col', default='mid_y')

    args = parser.parse_args(argv)

    if args.video:
        in_path, out_path = auto_paths_for_video(args.video)
    else:
        if not args.in_path or not args.out_path:
            parser.error('Provide --video or both --in and --out')
        in_path, out_path = Path(args.in_path), Path(args.out_path)

    if not in_path.exists():
        print(f"[ERROR] Input not found: {in_path}", file=sys.stderr)
        return 2

    try:
        df = pd.read_csv(in_path)
    except Exception as e:
        print(f"[ERROR] Failed to read input CSV: {e}", file=sys.stderr)
        return 3

    try:
        count = export_player_tracking_csv(
            df_coords=df,
            out_csv_path=out_path,
            rally_id_col=args.rally_id_col,
            side_col=args.side_col,
            frame_col=args.frame_col,
            x_col=args.x_col,
            y_col=args.y_col,
        )
    except Exception as e:
        print(f"[ERROR] Export failed: {e}", file=sys.stderr)
        return 4

    print(f"[INFO] Exported {count} rows → {out_path}")
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
