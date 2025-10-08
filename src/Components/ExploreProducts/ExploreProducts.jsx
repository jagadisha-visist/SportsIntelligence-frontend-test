import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import styles from './ExploreProducts.module.scss';
import PreSignDialog from '../PreSign/PreSignDialog';
import PdfLightbox from './PdfLightbox';
import ReactGA from 'react-ga4';

export default function ExploreProducts() {
  const navigate = useNavigate();
  const rootRef = useRef(null);
  const [showPreSign, setShowPreSign] = useState(false);
  const [pdfOpen, setPdfOpen] = useState(false);
  const [pdfSrc, setPdfSrc] = useState('');
  const [pdfTitle, setPdfTitle] = useState('');

  // Reveal on scroll using IntersectionObserver
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const nodes = Array.from(root.querySelectorAll('[data-reveal]'));
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add(styles.in);
          io.unobserve(e.target);
        }
      });
    }, { threshold: 0.15, rootMargin: '0px 0px -10% 0px' });
    nodes.forEach(n => io.observe(n));
    return () => io.disconnect();
  }, []);

  // Pointer parallax for background
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let raf = 0;
    const onMove = (e) => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        const { innerWidth: w, innerHeight: h } = window;
        const x = (e.clientX / w) * 2 - 1; // -1..1
        const y = (e.clientY / h) * 2 - 1; // -1..1
        el.style.setProperty('--mx', String(x));
        el.style.setProperty('--my', String(y));
        raf = 0;
      });
    };
    window.addEventListener('mousemove', onMove, { passive: true });
    return () => {
      window.removeEventListener('mousemove', onMove);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  const cards = [
    {
      key: 'assessment',
      eyebrow: 'For Skill Assessments',
      title: 'SmartAssessments',
      text: 'Upload skills, drills, or match clips and receive structured assessments powered by our AI + expert rubrics.',
      img: '/assets/assessment.jpg',
      fallback: '/assets/1st.jpeg.jpg',
      primary: {
        label: 'Click Here!',
        onClick: () => {
          try { ReactGA.event({ category: 'ExploreProducts', action: 'card_primary_click', label: 'SmartAssessments' }); } catch {}
          try { ReactGA.event({ category: 'ExploreProducts', action: 'pdf_open', label: 'SmartAssessments' }); } catch {}
          setPdfSrc('/Explore Product/2.pdf');
          setPdfTitle('SmartAssessments');
          setPdfOpen(true);
        }
      },
      secondary: {
        label: 'Learn More',
        onClick: () => {
          try { ReactGA.event({ category: 'ExploreProducts', action: 'secondary_click', label: 'SmartAssessments_learn_more' }); } catch {}
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      }
    },
    {
      key: 'match',
      eyebrow: 'Tactical Insights',
      title: 'Match Insights',
      text: 'Break down full matches with rally stats, momentum charts, and automated highlights. Turn data into winning plans.',
      img: '/assets/match-analysis.jpg',
      fallback: '/assets/2nd.jpeg',
      primary: {
        label: 'Click Here!',
        onClick: () => {
          try { ReactGA.event({ category: 'ExploreProducts', action: 'card_primary_click', label: 'Match Insights' }); } catch {}
          try { ReactGA.event({ category: 'ExploreProducts', action: 'presign_open', label: 'Match Insights' }); } catch {}
          try {
            sessionStorage.setItem('openPreSignShowExploreInfo', '1');
            sessionStorage.setItem('openPreSignStep', '3');
          } catch {}
          setShowPreSign(true);
          window.scrollTo(0, 0);
        }
      },
      secondary: {
        label: 'Sign Up',
        onClick: () => { try { ReactGA.event({ category: 'ExploreProducts', action: 'secondary_click', label: 'MatchInsights_sign_up' }); } catch {} navigate('/signup'); }
      }
    },
    {
      key: 'journal',
      eyebrow: 'Daily Performance OS',
      title: 'SmartJournal',
      text: 'Your training HQ. Plan sessions, capture reflections, track goals, and sync insights to accelerate progress.',
      img: '/assets/journal.jpg',
      fallback: '/assets/3rd.jpeg',
      primary: {
        label: 'Click Here!',
        onClick: () => {
          try { ReactGA.event({ category: 'ExploreProducts', action: 'card_primary_click', label: 'SmartJournal' }); } catch {}
          try { ReactGA.event({ category: 'ExploreProducts', action: 'pdf_open', label: 'SmartJournal' }); } catch {}
          setPdfSrc('/Explore Product/1.pdf');
          setPdfTitle('SmartJournal');
          setPdfOpen(true);
        }
      },
      secondary: {
        label: 'Sign Up',
        onClick: () => { try { ReactGA.event({ category: 'ExploreProducts', action: 'secondary_click', label: 'SmartJournal_sign_up' }); } catch {} navigate('/signup'); }
      }
    }
  ];

  const renderImg = (src, fallback, alt) => (
    <img
      className={styles.mediaImg}
      src={src}
      alt={alt}
      onError={(e) => { e.currentTarget.src = fallback; }}
    />
  );

  return (
    <div className={styles.page} ref={rootRef}>
      {/* Background ornaments */}
      <div className={styles.orbs} aria-hidden="true">
        <span></span>
        <span></span>
        <span></span>
        <span></span>
      </div>
      <div className={styles.aurora} aria-hidden="true">
        <span></span>
        <span></span>
        <span></span>
      </div>
      <div className={styles.grain} aria-hidden="true" />
      <section className={styles.hero}>
        <div className={styles.eyebrow} data-reveal style={{'--delay': '0ms'}}>Powered by Visual Intelligence Platform</div>
        <h1 className={styles.title} data-reveal style={{'--delay': '80ms'}}>EXPLORE OUR PRODUCTS</h1>
        <p className={styles.subtitle} data-reveal style={{'--delay': '160ms'}}>Discover the tools built to elevate training, analysis, and performance. Choose a product below to dive in.</p>
        <div className={styles.heroActions} data-reveal style={{'--delay': '240ms'}}>
          <button
            className={styles.heroBtn}
            onClick={() => { try { ReactGA.event({ category: 'ExploreProducts', action: 'cta_click', label: 'hero_sign_up' }); } catch {} navigate('/signup'); }}
          >
            Sign Up
          </button>
        </div>
      </section>

      <section className={styles.cards}>
        {cards.map((c, i) => (
          <article key={c.key} className={styles.card} data-reveal style={{'--delay': `${120 + i * 120}ms`}}>
            <div className={styles.cardHeader}>
              <div className={styles.badge}>
                <svg className={styles.icon} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M12 3L20 7L12 11L4 7L12 3Z" stroke="#026B33" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                  <path d="M20 12L12 16L4 12" stroke="#026B33" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                  <path d="M20 17L12 21L4 17" stroke="#026B33" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
                {c.eyebrow}
              </div>
              <h3 className={styles.cardTitle}>{c.title}</h3>
              <p className={styles.cardText}>{c.text}</p>
            </div>
            <div className={styles.media}>
              {renderImg(c.img, c.fallback, c.title)}
            </div>
            <div className={styles.actions}>
              <button className={styles.btnPrimary} onClick={c.primary.onClick}>{c.primary.label}</button>
            </div>
          </article>
        ))}
      </section>

      <PdfLightbox
        open={pdfOpen}
        src={pdfSrc}
        title={pdfTitle}
        onClose={() => { try { ReactGA.event({ category: 'ExploreProducts', action: 'pdf_close', label: pdfTitle }); } catch {} setPdfOpen(false); }}
      />

      <PreSignDialog
        open={showPreSign}
        onClose={() => { try { ReactGA.event({ category: 'ExploreProducts', action: 'presign_close', label: 'Match Insights' }); } catch {} setShowPreSign(false); }}
        onSuccess={() => {
          setShowPreSign(false);
          try {
            sessionStorage.setItem('openPreSignOnReturn', '1');
            sessionStorage.setItem('fromPreSignNav', '1');
          } catch {}
          try { ReactGA.event({ category: 'ExploreProducts', action: 'presign_success', label: 'Match Insights' }); } catch {}
          navigate('/signup');
        }}
      />

      <div className={styles.note}>More products are coming soon. Want early access? Head to Sign Up and we’ll notify you.</div>
    </div>
  );
}
