import './utils/videojsWarnings'; // Suppress VideoJS deprecation warnings - must be first
import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';
import reportWebVitals from './reportWebVitals';
import { Provider } from 'react-redux';
import store from './redux/store'
import ReactGA from 'react-ga4';

const root = ReactDOM.createRoot(document.getElementById('root'));

// Initialize GA4 using env measurement ID; disable automatic first page_view (handled via router listener)
ReactGA.initialize([{ trackingId: process.env.REACT_APP_GA_MEASUREMENT_ID || 'G-BXTGKB28NF', gtagOptions: { send_page_view: false } }]);

root.render(
  <Provider store={store}>
    <App />
  </Provider>
);

// Modified web vitals reporting to include GA
reportWebVitals(metric => {
  ReactGA.event({
    category: 'Web Vitals',
    action: metric.name,
    value: Math.round(metric.value),
    label: metric.id,
    nonInteraction: true,
  });
});
