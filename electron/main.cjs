'use strict';

const crypto = require('node:crypto');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { app, BrowserWindow, Menu, ipcMain, shell } = require('electron');

const APP_USER_MODEL_ID = 'com.tufanuysal.vardiya112.desktop';
const PREFERRED_PORTS = [41720, 41721, 41722, 41723, 41724, 41725];
const DESKTOP_AUTH_CALLBACK_PATH = '/__desktop-auth-callback';
const DESKTOP_AUTH_TIMEOUT_MS = 5 * 60 * 1000;
const DESKTOP_AUTH_MAX_BODY_BYTES = 32 * 1024;
const NONCE_HEX_RE = /^[a-f0-9]{64}$/;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
};

let mainWindow = null;
let localServer = null;
let activeAppOrigin = '';

/** @type {{ nonce: string; resolve: (res: Record<string, unknown>) => void; timer: NodeJS.Timeout } | null} */
let pendingBrowserAuth = null;

function isSafeExternalHttpsUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function isLocalhostAppUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') &&
      Boolean(activeAppOrigin) &&
      parsed.origin === activeAppOrigin
    );
  } catch {
    return false;
  }
}

function resolveDistDir() {
  const candidates = [
    path.join(app.getAppPath(), 'dist'),
    path.resolve(__dirname, '..', 'dist'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'index.html'))) {
      return dir;
    }
  }
  return candidates[0];
}

function resolveAppIconPath() {
  const candidates = [
    path.join(app.getAppPath(), 'dist', 'pwa-512x512.png'),
    path.resolve(__dirname, '..', 'public', 'pwa-512x512.png'),
  ];
  for (const iconPath of candidates) {
    if (fs.existsSync(iconPath)) {
      return iconPath;
    }
  }
  return undefined;
}

function resolveConfinedDistFile(distDir, rawPathname) {
  const rootDir = path.resolve(distDir);
  const indexHtmlPath = path.join(rootDir, 'index.html');

  let pathname = '/';
  try {
    pathname = decodeURIComponent(rawPathname || '/');
  } catch {
    return { status: 400, targetPath: null, contentType: 'text/plain; charset=utf-8' };
  }

  const stripped = pathname.replace(/^\/+/, '') || 'index.html';
  const candidatePath = path.resolve(rootDir, stripped);

  if (candidatePath !== rootDir && !candidatePath.startsWith(rootDir + path.sep)) {
    return { status: 403, targetPath: null, contentType: 'text/plain; charset=utf-8' };
  }

  let targetPath = candidatePath;
  const stat = fs.existsSync(targetPath) ? fs.statSync(targetPath) : null;
  if (!stat || stat.isDirectory()) {
    const ext = path.extname(stripped).toLowerCase();
    if (ext && ext !== '.html') {
      return { status: 404, targetPath: null, contentType: 'text/plain; charset=utf-8' };
    }
    targetPath = indexHtmlPath;
  }

  if (!fs.existsSync(targetPath)) {
    return { status: 404, targetPath: null, contentType: 'text/plain; charset=utf-8' };
  }

  const ext = path.extname(targetPath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  return { status: 200, targetPath, contentType, ext };
}

function focusMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  mainWindow.show();
  mainWindow.focus();
}

function finishPendingBrowserAuth(result, shouldFocus = true) {
  const current = pendingBrowserAuth;
  pendingBrowserAuth = null;
  if (current) {
    clearTimeout(current.timer);
    if (shouldFocus) {
      focusMainWindow();
    }
    current.resolve(result);
  }
}

function constantTimeNonceMatch(expectedHex, providedHex) {
  if (typeof expectedHex !== 'string' || typeof providedHex !== 'string') {
    return false;
  }
  if (!NONCE_HEX_RE.test(expectedHex) || !NONCE_HEX_RE.test(providedHex)) {
    return false;
  }
  const a = Buffer.from(expectedHex, 'hex');
  const b = Buffer.from(providedHex, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function handleDesktopAuthCallbackPost(req, res) {
  const originHeader = String(req.headers.origin || '').trim();
  const customHeader = String(req.headers['x-vardiya-desktop-auth'] || '').trim();
  const contentType = String(req.headers['content-type'] || '').toLowerCase();

  if (
    !pendingBrowserAuth ||
    customHeader !== '1' ||
    !activeAppOrigin ||
    originHeader !== activeAppOrigin ||
    !contentType.includes('application/json')
  ) {
    res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ ok: false, error: 'Geçersiz veya süresi dolmuş oturum isteği.' }));
    return;
  }

  const chunks = [];
  let totalBytes = 0;
  let aborted = false;

  req.on('data', (chunk) => {
    if (aborted) return;
    totalBytes += chunk.length;
    if (totalBytes > DESKTOP_AUTH_MAX_BODY_BYTES) {
      aborted = true;
      res.writeHead(413, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ ok: false, error: 'İstek boyutu sınırı aşıldı.' }));
      req.destroy();
      return;
    }
    chunks.push(chunk);
  });

  req.on('end', () => {
    if (aborted) return;
    if (!pendingBrowserAuth) {
      res.writeHead(410, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ ok: false, error: 'Oturum açma isteğinin süresi doldu.' }));
      return;
    }

    let payload;
    try {
      payload = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ ok: false, error: 'Geçersiz JSON verisi.' }));
      return;
    }

    const providedNonce = payload && typeof payload.nonce === 'string' ? payload.nonce.trim().toLowerCase() : '';
    if (!constantTimeNonceMatch(pendingBrowserAuth.nonce, providedNonce)) {
      res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ ok: false, error: 'Güvenlik kodu doğrulanamadı.' }));
      return;
    }

    if (payload && payload.cancelled === true) {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ ok: true }));
      finishPendingBrowserAuth({ cancelled: true }, true);
      return;
    }

    if (payload && typeof payload.error === 'string' && payload.error.trim()) {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ ok: true }));
      finishPendingBrowserAuth({ error: payload.error.trim().slice(0, 240) }, true);
      return;
    }

    const idToken = payload && typeof payload.idToken === 'string' ? payload.idToken.trim() : '';
    const accessToken = payload && typeof payload.accessToken === 'string' ? payload.accessToken.trim() : '';

    if ((!idToken && !accessToken) || idToken.length > 16384 || accessToken.length > 16384) {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ ok: false, error: 'Geçerli Google oturum bilgisi alınamadı.' }));
      return;
    }

    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ ok: true }));
    finishPendingBrowserAuth({ idToken, accessToken }, true);
  });

  req.on('error', () => {
    if (!res.headersSent) {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ ok: false, error: 'Bağlantı hatası.' }));
    }
  });
}

function createStaticAssetServer(distDir) {
  return http.createServer((req, res) => {
    const method = (req.method || 'GET').toUpperCase();

    let rawPathname = '/';
    try {
      const parsed = new URL(req.url || '/', 'http://localhost');
      rawPathname = parsed.pathname || '/';
    } catch {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Bad Request');
      return;
    }

    if (method === 'POST' && rawPathname === DESKTOP_AUTH_CALLBACK_PATH) {
      handleDesktopAuthCallbackPost(req, res);
      return;
    }

    if (method !== 'GET' && method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Method Not Allowed');
      return;
    }

    try {
      const resolved = resolveConfinedDistFile(distDir, rawPathname);
      if (resolved.status !== 200 || !resolved.targetPath) {
        res.writeHead(resolved.status, { 'Content-Type': resolved.contentType });
        res.end(resolved.status === 403 ? 'Forbidden' : 'Not Found');
        return;
      }

      const headers = {
        'Content-Type': resolved.contentType,
        'X-Content-Type-Options': 'nosniff',
        'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
        'Cache-Control':
          resolved.ext === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable',
      };

      res.writeHead(200, headers);
      if (method === 'HEAD') {
        res.end();
        return;
      }

      const stream = fs.createReadStream(resolved.targetPath);
      stream.on('error', () => {
        if (!res.headersSent) {
          res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        }
        res.end('Internal Server Error');
      });
      stream.pipe(res);
    } catch {
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      }
      res.end('Internal Server Error');
    }
  });
}

function listenOnPreferredPort(server, ports) {
  return new Promise((resolve, reject) => {
    let idx = 0;

    const tryNext = () => {
      const port = idx < ports.length ? ports[idx++] : 0;
      const onError = (err) => {
        server.removeListener('listening', onListening);
        if (err && err.code === 'EADDRINUSE' && port !== 0) {
          tryNext();
        } else {
          reject(err);
        }
      };
      const onListening = () => {
        server.removeListener('error', onError);
        const addr = server.address();
        const boundPort = typeof addr === 'object' && addr ? addr.port : port;
        resolve(boundPort);
      };

      server.once('error', onError);
      server.once('listening', onListening);
      server.listen(port, '127.0.0.1');
    };

    tryNext();
  });
}

async function resolveStartUrl() {
  const devUrl = String(process.env.ELECTRON_START_URL || '').trim();
  if (!app.isPackaged && devUrl) {
    try {
      const parsed = new URL(devUrl);
      if (
        (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
        (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
      ) {
        activeAppOrigin = parsed.origin;
        return parsed.toString();
      }
    } catch {
      // Fall through to bundled dist server
    }
  }

  const distDir = resolveDistDir();
  localServer = createStaticAssetServer(distDir);
  const port = await listenOnPreferredPort(localServer, PREFERRED_PORTS);
  activeAppOrigin = `http://localhost:${port}`;
  return `${activeAppOrigin}/`;
}

async function startDesktopBrowserGoogleSignIn() {
  if (!activeAppOrigin || !localServer) {
    return {
      error: 'Yerel oturum sunucusu hazır değil. Lütfen uygulamayı yeniden başlatın.',
    };
  }

  // Cancel any stale pending auth flow cleanly before starting a fresh attempt
  if (pendingBrowserAuth) {
    finishPendingBrowserAuth({ cancelled: true }, false);
  }

  const nonce = crypto.randomBytes(32).toString('hex');
  const browserAuthUrl = `${activeAppOrigin}/?desktop_auth_window=1&nonce=${nonce}`;

  if (!isLocalhostAppUrl(browserAuthUrl)) {
    return { error: 'Geçersiz oturum açma bağlantısı.' };
  }

  return await new Promise((resolve) => {
    const timer = setTimeout(() => {
      if (pendingBrowserAuth && pendingBrowserAuth.nonce === nonce) {
        finishPendingBrowserAuth(
          {
            error: 'Google giriş süresi doldu. Lütfen tekrar deneyin.',
          },
          true
        );
      }
    }, DESKTOP_AUTH_TIMEOUT_MS);

    pendingBrowserAuth = { nonce, resolve, timer };

    void shell.openExternal(browserAuthUrl).catch(() => {
      if (pendingBrowserAuth && pendingBrowserAuth.nonce === nonce) {
        finishPendingBrowserAuth(
          {
            error: 'Varsayılan web tarayıcısı açılamadı. Lütfen tekrar deneyin.',
          },
          true
        );
      }
    });
  });
}

function buildApplicationMenu() {
  const viewSubmenu = [
    { role: 'reload', label: 'Yenile' },
    { role: 'forceReload', label: 'Zorla Yenile' },
    { type: 'separator' },
    { role: 'resetZoom', label: 'Varsayılan Yakınlaştırma' },
    { role: 'zoomIn', label: 'Yakınlaştır' },
    { role: 'zoomOut', label: 'Uzaklaştır' },
    { type: 'separator' },
    { role: 'togglefullscreen', label: 'Tam Ekran' },
  ];

  if (!app.isPackaged) {
    viewSubmenu.push({ type: 'separator' }, { role: 'toggleDevTools', label: 'Geliştirici Araçları' });
  }

  const template = [
    {
      label: 'Dosya',
      submenu: [{ role: 'quit', label: 'Çıkış' }],
    },
    {
      label: 'Düzen',
      submenu: [
        { role: 'undo', label: 'Geri Al' },
        { role: 'redo', label: 'Yinele' },
        { type: 'separator' },
        { role: 'cut', label: 'Kes' },
        { role: 'copy', label: 'Kopyala' },
        { role: 'paste', label: 'Yapıştır' },
        { role: 'selectAll', label: 'Tümünü Seç' },
      ],
    },
    {
      label: 'Görünüm',
      submenu: viewSubmenu,
    },
    {
      label: 'Pencere',
      submenu: [
        { role: 'minimize', label: 'Simge Durumuna Küçült' },
        { role: 'close', label: 'Pencereyi Kapat' },
      ],
    },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

async function createMainWindow() {
  const startUrl = await resolveStartUrl();
  const iconPath = resolveAppIconPath();

  mainWindow = new BrowserWindow({
    title: 'Vardiya 112 — Yönetici Masaüstü',
    width: 1366,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#090D16',
    icon: iconPath,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      devTools: !app.isPackaged,
    },
  });

  mainWindow.once('ready-to-show', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeExternalHttpsUrl(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    try {
      const parsed = new URL(targetUrl);
      if (parsed.origin === activeAppOrigin) {
        return;
      }
      event.preventDefault();
      if (parsed.protocol === 'https:') {
        void shell.openExternal(targetUrl);
      }
    } catch {
      event.preventDefault();
    }
  });

  mainWindow.on('closed', () => {
    finishPendingBrowserAuth({ cancelled: true }, false);
    mainWindow = null;
  });

  await mainWindow.loadURL(startUrl);
}

ipcMain.handle('vardiya:open-external', async (_event, rawUrl) => {
  if (typeof rawUrl !== 'string' || !isSafeExternalHttpsUrl(rawUrl)) {
    return false;
  }
  await shell.openExternal(rawUrl);
  return true;
});

ipcMain.handle('vardiya:google-signin', async (event) => {
  if (!mainWindow || event.sender !== mainWindow.webContents) {
    return { error: 'Yetkisiz oturum açma isteği.' };
  }
  return await startDesktopBrowserGoogleSignIn();
});

ipcMain.handle('vardiya:google-signin-cancel', async (event) => {
  if (!mainWindow || event.sender !== mainWindow.webContents) {
    return false;
  }
  if (pendingBrowserAuth) {
    finishPendingBrowserAuth({ cancelled: true }, false);
    return true;
  }
  return false;
});

if (process.platform === 'win32') {
  app.setAppUserModelId(APP_USER_MODEL_ID);
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    focusMainWindow();
  });

  app.whenReady().then(async () => {
    app.setName('Vardiya 112');
    buildApplicationMenu();
    await createMainWindow();
  });

  app.on('window-all-closed', () => {
    finishPendingBrowserAuth({ cancelled: true }, false);
    if (localServer) {
      localServer.close();
      localServer = null;
    }
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      void createMainWindow();
    }
  });
}
