'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld(
  'vardiyaDesktop',
  Object.freeze({
    isDesktop: true,
    platform: process.platform,
    arch: process.arch,
    openExternal: (url) => {
      if (typeof url !== 'string' || !url.trim()) {
        return Promise.resolve(false);
      }
      return ipcRenderer.invoke('vardiya:open-external', url.trim());
    },
    signInWithGoogle: (configOrDomain) => {
      if (configOrDomain && typeof configOrDomain === 'object') {
        const authDomain =
          typeof configOrDomain.authDomain === 'string' ? configOrDomain.authDomain.trim() : '';
        const apiKey =
          typeof configOrDomain.apiKey === 'string' ? configOrDomain.apiKey.trim() : '';
        return ipcRenderer.invoke('vardiya:google-signin', { authDomain, apiKey });
      }
      const cleanDomain = typeof configOrDomain === 'string' ? configOrDomain.trim() : '';
      return ipcRenderer.invoke('vardiya:google-signin', { authDomain: cleanDomain, apiKey: '' });
    },
    cancelGoogleSignIn: () => ipcRenderer.invoke('vardiya:google-signin-cancel'),
  })
);
