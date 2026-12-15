import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import './index.css';

const rootEl = document.getElementById('root');
if (rootEl) {
  ReactDOM.createRoot(rootEl).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
  if (typeof window !== 'undefined' && typeof window.__VARDIYA_OTA_BOOT_OK__ === 'function') {
    window.__VARDIYA_OTA_BOOT_OK__();
  }
}
