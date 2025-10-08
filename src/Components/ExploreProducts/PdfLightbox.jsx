import React, { useCallback, useEffect, useRef, useState } from 'react';
import styles from './ExploreProducts.module.scss';

/**
 * PdfLightbox
 * Props:
 * - open: boolean
 * - src: string (public-relative path e.g. '/Explore Product/1.pdf')
 * - title: string
 * - onClose: function
 */
export default function PdfLightbox({ open, src, title = 'Preview', onClose }) {
  const wrapperRef = useRef(null);
  const frameRef = useRef(null);
  const [isFs, setIsFs] = useState(false);

  const requestFs = async () => {
    try {
      const el = frameRef.current || wrapperRef.current;
      if (!el) return;
      if (!document.fullscreenElement) {
        if (el.requestFullscreen) await el.requestFullscreen();
        // @ts-ignore vendor prefixes
        else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
        // @ts-ignore
        else if (el.mozRequestFullScreen) el.mozRequestFullScreen();
        // @ts-ignore
        else if (el.msRequestFullscreen) el.msRequestFullscreen();
        setIsFs(true);
      }
    } catch {}
  };

  const exitFs = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
      setIsFs(false);
    } catch {}
  };

  const handleKey = useCallback((e) => {
    if (e.key === 'Escape') {
      if (isFs) exitFs();
      if (typeof onClose === 'function') onClose();
    }
  }, [isFs, onClose]);

  useEffect(() => {
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [handleKey]);

  useEffect(() => {
    const onFsChange = () => setIsFs(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Lock body scroll while open
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [open]);

  // Best-effort prevent saving: hide built-in toolbar and prevent context menu
  // Note: client-side cannot fully prevent downloads of public content.
  const encoded = encodeURI(src);
  const viewerParams = isFs
    ? '#toolbar=0&navpanes=0&scrollbar=0&zoom=page-width'
    : '#toolbar=0&navpanes=0&scrollbar=0&zoom=page-fit';

  // Fallback to <object> if iframe fails or times out
  const [useFallback, setUseFallback] = useState(false);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    setUseFallback(false);
    setLoaded(false);
    const t = setTimeout(() => {
      if (!loaded) setUseFallback(true);
    }, 1500);
    return () => clearTimeout(t);
  }, [encoded, loaded, src]);

  if (!open) return null;

  return (
    <div
      ref={wrapperRef}
      className={`${styles['pdf-lightbox']} ${isFs ? styles.isFs : ''}`}
      role="dialog"
      aria-modal="true"
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className={styles['pdf-chrome']}>
        <div className={styles['pdf-title']} title={title}>{title}</div>
        <div className={styles['pdf-actions']}>
          {!isFs ? (
            <button className={styles['pdf-btn']} onClick={requestFs} title="Enter fullscreen">⤢</button>
          ) : (
            <button className={styles['pdf-btn']} onClick={exitFs} title="Exit fullscreen">⤡</button>
          )}
          <button className={styles['pdf-btn']} onClick={() => { if (isFs) exitFs(); if (typeof onClose === 'function') onClose(); }} title="Close">✕</button>
        </div>
      </div>
      <div className={styles['pdf-stage']} onClick={(e)=>{ if (e.target === e.currentTarget) { if (isFs) exitFs(); if (typeof onClose==='function') onClose(); }}}>
        {!useFallback ? (
          <iframe
            ref={frameRef}
            className={styles['pdf-frame']}
            title={title}
            src={`${encoded}${viewerParams}`}
            key={`pdf-iframe-${isFs ? 'fs' : 'norm'}`}
            allow="fullscreen"
            allowFullScreen
            loading="eager"
            onLoad={() => setLoaded(true)}
            onError={() => setUseFallback(true)}
            style={isFs ? { width: '100vw', height: '100vh', borderRadius: 0 } : undefined}
          />
        ) : (
          <object
            data={`${encoded}${viewerParams}`}
            type="application/pdf"
            className={styles['pdf-frame']}
            key={`pdf-object-${isFs ? 'fs' : 'norm'}`}
            style={isFs ? { width: '100vw', height: '100vh', borderRadius: 0 } : undefined}
          >
            <p style={{color:'#e9f2ee'}}>Your browser can't display PDFs. <a href={encoded} target="_blank" rel="noreferrer noopener" style={{color:'#8fe4b2', textDecoration:'underline'}}>Open in new tab</a>.</p>
          </object>
        )}
        {/* Fallback snapshot overlay message */}
        <noscript>
          <div>Enable JavaScript to preview this document.</div>
        </noscript>
      </div>
    </div>
  );
}
