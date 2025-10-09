import './utils/videojsWarnings'; // Suppress VideoJS deprecation warnings - must be first
import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';
import reportWebVitals from './reportWebVitals';
import { Provider } from 'react-redux';
import store from './redux/store'
import ReactGA from 'react-ga4';

// Global analytics enable switch
// Build-time default via REACT_APP_GA_ENABLED, runtime override via localStorage('GA_ENABLED')
let isGAEnabled = true;
try {
  const envEnabled = String(process.env.REACT_APP_GA_ENABLED ?? 'true').toLowerCase() === 'true';
  const ls = localStorage.getItem('GA_ENABLED'); // '0' disables, '1' enables
  isGAEnabled = ls == null ? envEnabled : ls === '1';
} catch {
  // Fallback to env only if localStorage access fails
  isGAEnabled = String(process.env.REACT_APP_GA_ENABLED ?? 'true').toLowerCase() === 'true';
}

if (!isGAEnabled) {
  // No-op GA methods when disabled
  try {
    ReactGA.send = () => {};
    ReactGA.event = () => {};
  } catch {}
}

const root = ReactDOM.createRoot(document.getElementById('root'));

// Initialize GA4 using env measurement ID; disable automatic first page_view (handled via router listener)
const GA_MEASUREMENT_ID = process.env.REACT_APP_GA_MEASUREMENT_ID;
if (isGAEnabled && GA_MEASUREMENT_ID) {
  ReactGA.initialize([
    { trackingId: GA_MEASUREMENT_ID, gtagOptions: { send_page_view: false } }
  ]);
} else {
  // Optional: keep initialized to avoid code paths assuming GA is set up
  try { ReactGA.initialize([]); } catch {}
  if (isGAEnabled && !GA_MEASUREMENT_ID) {
    // eslint-disable-next-line no-console
    console.warn('GA disabled: REACT_APP_GA_MEASUREMENT_ID not set');
  }
}

root.render(
  <Provider store={store}>
    <App />
  </Provider>
);

// Modified web vitals reporting to include GA
reportWebVitals(metric => {
  if (!isGAEnabled) return;
  ReactGA.event({
    category: 'Web Vitals',
    action: metric.name,
    value: Math.round(metric.value),
    label: metric.id,
    nonInteraction: true,
  });
});
