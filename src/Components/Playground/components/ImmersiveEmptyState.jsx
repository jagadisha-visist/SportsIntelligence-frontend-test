import React, { useEffect, useMemo, useState, useCallback } from 'react';
import styles from '../Playground.module.scss';

/**
 * ImmersiveEmptyState
 * Futuristic, cinematic empty state for the Playground right panel.
 * - Animated background canvas (CSS-driven)
 * - Hero headline + typewriter subtext cycling through phrases
 * - Floating hologram tiles representing analysis modes
 * - Primary/secondary CTAs
 */
export default function ImmersiveEmptyState({ onSelectVideo, onViewSample }) {
  const phrases = useMemo(() => (
    [
      'Heatmap ready…',
      'Rally insights loading…',
      'Occupancy prepared…',
    ]
  ), []);

  // Typewriter effect for cycling phrases
  const [index, setIndex] = useState(0);
  const [display, setDisplay] = useState('');
  const [erasing, setErasing] = useState(false);

  useEffect(() => {
    let t;
    const current = phrases[index % phrases.length];

    if (!erasing && display.length < current.length) {
      t = setTimeout(() => setDisplay(current.slice(0, display.length + 1)), 50);
    } else if (!erasing && display.length === current.length) {
      t = setTimeout(() => setErasing(true), 1200);
    } else if (erasing && display.length > 0) {
      t = setTimeout(() => setDisplay(display.slice(0, -1)), 25);
    } else if (erasing && display.length === 0) {
      setErasing(false);
      setIndex((i) => (i + 1) % phrases.length);
    }

    return () => clearTimeout(t);
  }, [phrases, index, display, erasing]);

  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });
  const onMouseMove = useCallback((e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    setMousePos({ x, y });
  }, []);

  return (
    <div
      className={styles.immersiveRoot}
      onMouseMove={onMouseMove}
      style={{ '--mx': `${mousePos.x}px`, '--my': `${mousePos.y}px` }}
    >
      {/* Animated AI canvas background */}
      <div className={styles.immersiveCanvas} aria-hidden="true">
        <div className={styles.gridGlow} />
        <div className={styles.cornerOrbs}>
          <span />
          <span />
          <span />
          <span />
        </div>
        <div className={styles.particleFlow}>
          {Array.from({ length: 18 }).map((_, i) => (
            <i key={i} style={{ ['--d']:`${i * 0.35}s`, ['--i']: i }} />
          ))}
        </div>
        {/* Optional faint shuttle trajectory */}
        <svg className={styles.shuttleTrail} viewBox="0 0 100 40" preserveAspectRatio="none">
          <path d="M0,35 C 25,10 45,5 70,18 S 100,30 100,20" />
        </svg>
      </div>

      {/* Hero */}
      <div className={styles.heroWrap}>
        <h1 className={styles.heroTitle}>WELCOME TO VISIST SMARTJOURNAL</h1>
        <div className={styles.typewriter} aria-live="polite">
          {display}
          <span className={styles.cursor} aria-hidden>|</span>
        </div>
      </div>

      {/* Floating holograms */}
      <div className={styles.holoDeck}>
        <div className={`${styles.holoTile} ${styles.t1}`}>
          <div className={styles.holoInner}>
            <img className={styles.holoImage} src="/playground/sample/heatmap.png" alt="Heatmap preview" />
            <div className={styles.holoLabel}>Heatmap</div>
          </div>
        </div>
        <div className={`${styles.holoTile} ${styles.t3}`}>
          <div className={styles.holoInner}>
            <img className={styles.holoImage} src="/playground/sample/tracking.png" alt="Tracking preview" />
            <div className={styles.holoLabel}>Tracking</div>
          </div>
        </div>
        <div className={`${styles.holoTile} ${styles.t4}`}>
          <div className={styles.holoInner}>
            <img className={styles.holoImage} src="/playground/sample/occupancy.png" alt="Occupancy preview" />
            <div className={styles.holoLabel}>Occupancy</div>
          </div>
        </div>
      </div>

      {/* CTAs */}
      <div className={styles.ctaRow}>
        <button type="button" className={styles.ctaPrimary} onClick={onSelectVideo}>
          Select a Video
        </button>
      </div>

      {/* Bottom Step Flow */}
      <div className={styles.stepFlow}>
        <div className={styles.steps}>
          <div className={styles.step}><span className={styles.num}>1</span><span>Select Video</span></div>
          <div className={styles.step}><span className={styles.num}>2</span><span>Watch Analysis</span></div>
          <div className={styles.step}><span className={styles.num}>3</span><span>Gain Insights</span></div>
        </div>
      </div>
    </div>
  );
}
