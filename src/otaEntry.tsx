import React, { useEffect } from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import './index.css';

// Signal success only after React commits the first screen. The error boundary must stay outside:
// if App crashes on first render this effect never runs, so the crash-loop rollback still works.
function BootedApp() {
  useEffect(() => {
    window.__VARDIYA_OTA_BOOT_OK__?.();
  }, []);
  return <App />;
}

const rootEl = document.getElementById('root');
if (!rootEl) throw new Error('Uygulama kökü bulunamadı');
ReactDOM.createRoot(rootEl).render(
  <React.StrictMode>
    <AppErrorBoundary>
      <BootedApp />
    </AppErrorBoundary>
  </React.StrictMode>
);
