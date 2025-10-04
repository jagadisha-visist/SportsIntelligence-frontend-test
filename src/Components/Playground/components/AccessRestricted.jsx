import React from 'react';
import { Button } from '@mui/material';
import styles from './AccessRestricted.module.scss';

export default function AccessRestricted({ onBack, onRequestAccess }) {
  const handleMail = () => {
    try {
      const subject = encodeURIComponent('Access request: Generate AI Feedback');
      const body = encodeURIComponent(
        'Hi Visist AI team,\n\nI would like access to the Playground feature (Generate AI Feedback) for my coach account.\n\nAccount / Email: ____________________\nOrganization / Academy: ____________________\nUse case: ____________________\n\nThanks!'
      );
      window.location.href = `mailto:info@visist.ai?subject=${subject}&body=${body}`;
    } catch {}
  };

  return (
    <div className={styles.wrap}>
      <div className={styles.card} role="alert" aria-live="polite">
        <span className={styles.badge}>Access restricted</span>
        <div className={styles.icon} aria-hidden>
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M6 10V8a6 6 0 1 1 12 0v2" stroke="#0a3d2a" strokeWidth="1.5" strokeLinecap="round" />
            <rect x="4" y="10" width="16" height="10" rx="2" stroke="#0a3d2a" strokeWidth="1.5" />
            <circle cx="12" cy="15" r="1.8" fill="#00b140" />
          </svg>
        </div>
        <h2 className={styles.title}>SmartJournal PlayGround is not enabled  for your account</h2>
        <p className={styles.subtitle}>
        SmartJournal combines AI-driven video analysis and coach feedback to deliver game insights.
        </p>

        <div className={styles.actions}>
          <Button
            variant="contained"
            onClick={onRequestAccess || handleMail}
            sx={{
              textTransform: 'none',
              borderRadius: 999,
              px: 2.5,
              py: 1,
              backgroundColor: '#00b140',
              '&:hover': { backgroundColor: '#00963a' },
            }}
          >
            Request access
          </Button>
          <Button
            variant="outlined"
            onClick={onBack}
            sx={{
              textTransform: 'none',
              borderRadius: 999,
              px: 2.5,
              py: 1,
              borderColor: 'rgba(0, 177, 64, 0.4)',
              color: '#0a3d2a',
              '&:hover': { borderColor: 'rgba(0, 177, 64, 0.8)', backgroundColor: 'rgba(0,177,64,0.06)' },
            }}
          >
            Dismiss
          </Button>
        </div>

        <div className={styles.note}>
          If you believe this is a mistake, please sign out and sign in again, or contact <a href="mailto:info@visist.ai">info@visist.ai</a>.
        </div>
      </div>
    </div>
  );
}
