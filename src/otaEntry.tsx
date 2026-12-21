import React, { useEffect } from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import './index.css';

// Signal success only after React commits the first screen.
function BootedApp() {
  useEffect(() => {
    window.__VARDIYA_OTA_BOOT_OK__?.();
  }, []);
  return <App />;
}

const rootEl = document.getElementById('root');
if (!rootEl) throw new Error('Uygulama kökü bulunamadı');
ReactDOM.createRoot(rootEl).render(<React.StrictMode><BootedApp /></React.StrictMode>);
