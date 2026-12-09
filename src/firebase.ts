import { getApps, initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  createUserWithEmailAndPassword,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  initializeAuth,
  inMemoryPersistence,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
  User,
  UserCredential,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
  persistentSingleTabManager,
} from 'firebase/firestore';
import {
  getToken as getFirebaseAppCheckToken,
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  type AppCheck,
} from 'firebase/app-check';
import { getStorage, type FirebaseStorage } from 'firebase/storage';
import defaultFirebaseConfig from '../firebase-applet-config.json';
import { getCapacitorPlugins, getPlatformInfo, isCapacitorNative } from './utils/nativeBridge';

function envStr(key: string): string {
  const envObj = (import.meta as unknown as { env?: Record<string, unknown> })?.env;
  const val = envObj ? envObj[key] : undefined;
  return typeof val === 'string' ? val.trim() : '';
}

// Supports isolated staging builds (e.g. vardiya112-staging) via VITE_FIREBASE_* build-time env vars
// while preserving the existing default configuration when unset.
const firebaseConfig = {
  ...defaultFirebaseConfig,
  ...(envStr('VITE_FIREBASE_API_KEY') ? { apiKey: envStr('VITE_FIREBASE_API_KEY') } : {}),
  ...(envStr('VITE_FIREBASE_AUTH_DOMAIN') ? { authDomain: envStr('VITE_FIREBASE_AUTH_DOMAIN') } : {}),
  ...(envStr('VITE_FIREBASE_PROJECT_ID') ? { projectId: envStr('VITE_FIREBASE_PROJECT_ID') } : {}),
  ...(envStr('VITE_FIREBASE_STORAGE_BUCKET') ? { storageBucket: envStr('VITE_FIREBASE_STORAGE_BUCKET') } : {}),
  ...(envStr('VITE_FIREBASE_MESSAGING_SENDER_ID')
    ? { messagingSenderId: envStr('VITE_FIREBASE_MESSAGING_SENDER_ID') }
    : {}),
  ...(envStr('VITE_FIREBASE_APP_ID') ? { appId: envStr('VITE_FIREBASE_APP_ID') } : {}),
  ...(envStr('VITE_FIREBASE_OAUTH_CLIENT_ID')
    ? { oAuthClientId: envStr('VITE_FIREBASE_OAUTH_CLIENT_ID') }
    : {}),
  ...(envStr('VITE_FIREBASE_DATABASE_ID')
    ? { firestoreDatabaseId: envStr('VITE_FIREBASE_DATABASE_ID') }
    : {}),
};

if (
  envStr('VITE_APP_ENV').toLowerCase() === 'staging' &&
  (firebaseConfig.projectId === 'vardiya112' || !firebaseConfig.projectId.includes('staging'))
) {
  throw new Error(
    `GÜVENLİK ENGELİ: Staging derlemesi (${firebaseConfig.projectId}) izole staging Firebase projesini hedeflemiyor. VITE_FIREBASE_* değişkenlerini ayarlayın.`
  );
}

const app = initializeApp(firebaseConfig);

const APP_CHECK_RECAPTCHA_SITE_KEY =
  envStr('VITE_FIREBASE_APPCHECK_RECAPTCHA_KEY') ||
  ((firebaseConfig as { recaptchaSiteKey?: string }).recaptchaSiteKey || '').trim();

export function isStrictAppCheckEnvironment(): boolean {
  const appEnv = envStr('VITE_APP_ENV').toLowerCase();
  const enforceFlag = envStr('VITE_ENFORCE_APP_CHECK').toLowerCase();
  return appEnv === 'staging' || enforceFlag === 'true';
}

let lastAppCheckError: string | null = null;
let nativeAppCheckInitPromise: Promise<boolean> | null = null;
let nativeAppCheckReady = false;

export function getLastAppCheckError(): string | null {
  return lastAppCheckError;
}

async function loadCapacitorFirebaseAppCheck(): Promise<{
  initialize?: (opts?: { debug?: boolean; isTokenAutoRefreshEnabled?: boolean }) => Promise<void>;
  setTokenAutoRefreshEnabled?: (opts: { enabled: boolean }) => Promise<void>;
  getToken?: (opts?: { forceRefresh?: boolean }) => Promise<{ token?: string }>;
} | null> {
  const injected = getCapacitorPlugins() as Record<string, any> | null;
  if (injected?.FirebaseAppCheck) {
    return injected.FirebaseAppCheck;
  }
  if (!isCapacitorNative()) return null;
  try {
    const mod = await import('@capacitor-firebase/app-check');
    return (mod?.FirebaseAppCheck as any) || null;
  } catch (err) {
    lastAppCheckError =
      err instanceof Error ? err.message : 'Native FirebaseAppCheck eklentisi yüklenemedi.';
    return null;
  }
}

async function loadCapacitorFirebaseAuth(): Promise<{
  signInWithGoogle?: (opts?: {
    skipNativeAuth?: boolean;
    scopes?: string[];
  }) => Promise<{ credential?: { idToken?: string } }>;
  getIdToken?: (opts?: { forceRefresh?: boolean }) => Promise<{ token?: string }>;
  signOut?: () => Promise<void>;
} | null> {
  const injected = getCapacitorPlugins() as Record<string, any> | null;
  if (injected?.FirebaseAuthentication) {
    return injected.FirebaseAuthentication;
  }
  if (!isCapacitorNative()) return null;
  try {
    const mod = await import('@capacitor-firebase/authentication');
    return (mod?.FirebaseAuthentication as any) || null;
  } catch {
    return null;
  }
}

export async function ensureNativeAppCheckInitialized(): Promise<boolean> {
  if (typeof window === 'undefined' || !isCapacitorNative()) {
    return false;
  }
  if (nativeAppCheckReady) {
    return true;
  }
  if (!nativeAppCheckInitPromise) {
    nativeAppCheckInitPromise = (async () => {
      try {
        const plugin = await loadCapacitorFirebaseAppCheck();
        if (!plugin) {
          lastAppCheckError =
            'Native FirebaseAppCheck eklentisi bu derlemede etkin değil (Play Integrity / App Attest).';
          nativeAppCheckInitPromise = null;
          return false;
        }
        const debugMode =
          envStr('VITE_APP_ENV').toLowerCase() !== 'production' &&
          envStr('VITE_APPCHECK_DEBUG_TOKEN').toLowerCase() === 'true';

        // On iOS, AppDelegate sets VardiyaAppCheckProviderFactory BEFORE FirebaseApp.configure()
        // (supporting Simulator AppCheckDebugProvider and device AppAttestProvider/DeviceCheckProvider).
        // Calling plugin.initialize({ debug: false }) later would overwrite it with CustomAppCheckProviderFactory.
        if (getPlatformInfo().isIOS && !debugMode) {
          if (typeof plugin.setTokenAutoRefreshEnabled === 'function') {
            await plugin.setTokenAutoRefreshEnabled({ enabled: true });
          } else if (typeof plugin.initialize === 'function') {
            await plugin.initialize({
              debug: false,
              isTokenAutoRefreshEnabled: true,
            });
          }
        } else if (typeof plugin.initialize === 'function') {
          await plugin.initialize({
            debug: debugMode,
            isTokenAutoRefreshEnabled: true,
          });
        } else {
          lastAppCheckError =
            'Native FirebaseAppCheck eklentisi bu derlemede başlatılamadı (initialize eksik).';
          nativeAppCheckInitPromise = null;
          return false;
        }
        nativeAppCheckReady = true;
        lastAppCheckError = null;
        return true;
      } catch (err) {
        lastAppCheckError =
          err instanceof Error
            ? `App Check başlatılamadı: ${err.message}`
            : 'Native App Check başlatılamadı.';
        console.error('[AppCheck]', lastAppCheckError);
        nativeAppCheckReady = false;
        nativeAppCheckInitPromise = null;
        return false;
      }
    })();
  }
  return nativeAppCheckInitPromise;
}

const webAppCheck: AppCheck | null = (() => {
  if (typeof window === 'undefined' || isCapacitorNative()) {
    return null;
  }
  if (!APP_CHECK_RECAPTCHA_SITE_KEY) {
    if (isStrictAppCheckEnvironment()) {
      lastAppCheckError =
        'VITE_FIREBASE_APPCHECK_RECAPTCHA_KEY tanımlı olmadığı için Web App Check başlatılamadı.';
      console.error('[AppCheck]', lastAppCheckError);
    }
    return null;
  }
  try {
    return initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(APP_CHECK_RECAPTCHA_SITE_KEY),
      isTokenAutoRefreshEnabled: true,
    });
  } catch (err) {
    lastAppCheckError =
      err instanceof Error ? `Web App Check başlatılamadı: ${err.message}` : 'Web App Check hatası.';
    console.error('[AppCheck]', lastAppCheckError);
    return null;
  }
})();

if (typeof window !== 'undefined' && isCapacitorNative()) {
  void ensureNativeAppCheckInitialized();
}

export function getAppCheckDiagnosticInfo(): {
  platform: 'native' | 'web' | 'server';
  strictEnforced: boolean;
  webProviderConfigured: boolean;
  nativeInitialized: boolean;
  lastError: string | null;
} {
  return {
    platform: typeof window === 'undefined' ? 'server' : isCapacitorNative() ? 'native' : 'web',
    strictEnforced: isStrictAppCheckEnvironment(),
    webProviderConfigured: Boolean(APP_CHECK_RECAPTCHA_SITE_KEY),
    nativeInitialized: nativeAppCheckReady,
    lastError: lastAppCheckError,
  };
}

export const storage: FirebaseStorage | null = (() => {
  try {
    return getStorage(app);
  } catch {
    return null;
  }
})();

const FIRESTORE_DATABASE_ID =
  (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId ||
  (firebaseConfig.projectId === 'intrepid-league-2bcxw'
    ? 'ai-studio-vardiya112-e3878285-50e2-4944-bef0-118155920e06'
    : '(default)');

// Initialize Firestore with auto-detected long polling so native streaming is used when
// supported and long-polling activates only when a proxy requires it (avoiding forced
// long-poll code=unavailable stalls in Firebase 13.x). Falls back cleanly from multi-tab
// IndexedDB cache -> single-tab IndexedDB cache -> in-memory cache.
export const db = (() => {
  try {
    return initializeFirestore(
      app,
      {
        experimentalAutoDetectLongPolling: true,
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      },
      FIRESTORE_DATABASE_ID
    );
  } catch {
    try {
      return initializeFirestore(
        app,
        {
          experimentalAutoDetectLongPolling: true,
          localCache: persistentLocalCache({
            tabManager: persistentSingleTabManager({ forceOwnership: true }),
          }),
        },
        FIRESTORE_DATABASE_ID
      );
    } catch {
      try {
        return initializeFirestore(
          app,
          {
            experimentalAutoDetectLongPolling: true,
            localCache: memoryLocalCache(),
          },
          FIRESTORE_DATABASE_ID
        );
      } catch {
        return getFirestore(app, FIRESTORE_DATABASE_ID);
      }
    }
  }
})();

// Initialize Auth with browserLocalPersistence and indexedDBLocalPersistence
// so both Web/iFrame popups and Capacitor Android WebView persist sessions reliably.
export const auth = (() => {
  try {
    const instance = initializeAuth(app, {
      persistence: [indexedDBLocalPersistence, browserLocalPersistence],
      popupRedirectResolver: browserPopupRedirectResolver,
    });
    instance.languageCode = 'tr';
    return instance;
  } catch {
    const instance = getAuth(app);
    instance.languageCode = 'tr';
    return instance;
  }
})();

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({
  prompt: 'select_account',
  hl: 'tr',
});

export const GOOGLE_DRIVE_SCOPES = [
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/drive.activity',
  'https://www.googleapis.com/auth/drive.activity.readonly',
  'https://www.googleapis.com/auth/drive.appdata',
  'https://www.googleapis.com/auth/drive.apps.readonly',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.install',
  'https://www.googleapis.com/auth/drive.meet.readonly',
  'https://www.googleapis.com/auth/drive.metadata',
  'https://www.googleapis.com/auth/drive.metadata.readonly',
  'https://www.googleapis.com/auth/drive.photos.readonly',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/drive.scripts',
] as const;

export const DEFAULT_DRIVE_PUBLISHER_EMAIL = 'hatucompany@gmail.com';

const DRIVE_SESSION_STORAGE_KEY = 'VARDIYA_112_DRIVE_SESSION_V1';
const DRIVE_ACCOUNT_STORAGE_KEY = 'VARDIYA_112_DRIVE_ACCOUNT_V1';
const DRIVE_TOKEN_TTL_MS = 55 * 60 * 1000;

interface StoredDriveSession {
  accessToken: string;
  email: string;
  expiresAt: number;
}

interface StoredDriveAccount {
  email: string;
  authorizedOnce: boolean;
}

function isNativeRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as Window & { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  try {
    if (cap?.isNativePlatform?.()) return true;
  } catch {
    // ignore
  }
  return false;
}

function readStoredDriveAccount(): StoredDriveAccount | null {
  if (typeof window === 'undefined' || isNativeRuntime()) return null;
  try {
    const raw = localStorage.getItem(DRIVE_ACCOUNT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredDriveAccount>;
    if (typeof parsed.email === 'string' && parsed.email.trim()) {
      return {
        email: parsed.email.trim(),
        authorizedOnce: Boolean(parsed.authorizedOnce),
      };
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeStoredDriveAccount(account: StoredDriveAccount | null): void {
  if (typeof window === 'undefined' || isNativeRuntime()) return;
  try {
    if (!account) {
      localStorage.removeItem(DRIVE_ACCOUNT_STORAGE_KEY);
    } else {
      localStorage.setItem(DRIVE_ACCOUNT_STORAGE_KEY, JSON.stringify(account));
    }
  } catch {
    // ignore storage errors
  }
}

function readStoredDriveSession(): StoredDriveSession | null {
  if (typeof window === 'undefined' || isNativeRuntime()) return null;
  try {
    const raw = localStorage.getItem(DRIVE_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredDriveSession>;
    if (
      typeof parsed.accessToken === 'string' &&
      parsed.accessToken.trim() &&
      typeof parsed.expiresAt === 'number' &&
      Date.now() < parsed.expiresAt
    ) {
      return {
        accessToken: parsed.accessToken.trim(),
        email:
          typeof parsed.email === 'string' && parsed.email.trim()
            ? parsed.email.trim()
            : DEFAULT_DRIVE_PUBLISHER_EMAIL,
        expiresAt: parsed.expiresAt,
      };
    }
    localStorage.removeItem(DRIVE_SESSION_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeStoredDriveSession(session: StoredDriveSession | null): void {
  if (typeof window === 'undefined' || isNativeRuntime()) return;
  try {
    if (!session) {
      localStorage.removeItem(DRIVE_SESSION_STORAGE_KEY);
    } else {
      localStorage.setItem(DRIVE_SESSION_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // ignore storage errors
  }
}

export const googleDriveProvider = new GoogleAuthProvider();
for (const scope of GOOGLE_DRIVE_SCOPES) {
  googleDriveProvider.addScope(scope);
}
googleDriveProvider.setCustomParameters({
  login_hint: DEFAULT_DRIVE_PUBLISHER_EMAIL,
  hl: 'tr',
});

let cachedDriveAccessToken: string | null = readStoredDriveSession()?.accessToken || null;
let cachedDriveExpiresAt: number = readStoredDriveSession()?.expiresAt || 0;
let cachedDriveAccountEmail: string | null =
  readStoredDriveSession()?.email || readStoredDriveAccount()?.email || null;

onAuthStateChanged(auth, (currentUser) => {
  if (!currentUser) {
    cachedDriveAccessToken = null;
    cachedDriveExpiresAt = 0;
    writeStoredDriveSession(null);
  }
});

export function getDriveAccessToken(): string | null {
  if (cachedDriveAccessToken && cachedDriveExpiresAt > Date.now()) {
    return cachedDriveAccessToken;
  }
  const stored = readStoredDriveSession();
  if (stored) {
    cachedDriveAccessToken = stored.accessToken;
    cachedDriveExpiresAt = stored.expiresAt;
    cachedDriveAccountEmail = stored.email;
    return stored.accessToken;
  }
  cachedDriveAccessToken = null;
  cachedDriveExpiresAt = 0;
  return null;
}

export function getDriveAccountEmail(): string | null {
  return cachedDriveAccountEmail || readStoredDriveAccount()?.email || null;
}

export function hasSavedDriveAuthorization(): boolean {
  return Boolean(getDriveAccessToken() || readStoredDriveAccount()?.authorizedOnce);
}

export function clearDriveAccessToken(options?: { forgetAccount?: boolean }): void {
  cachedDriveAccessToken = null;
  cachedDriveExpiresAt = 0;
  writeStoredDriveSession(null);
  if (options?.forgetAccount) {
    cachedDriveAccountEmail = null;
    writeStoredDriveAccount(null);
  }
}

// Isolated memory-only Firebase Auth instance dedicated strictly to Google Drive OAuth.
// This allows connecting the dedicated Google Drive storage account WITHOUT replacing
// or signing out the logged-in admin/personnel session.
const DRIVE_OAUTH_APP_NAME = 'vardiya112-drive-oauth';
const driveOAuthApp =
  getApps().find((a) => a.name === DRIVE_OAUTH_APP_NAME) ||
  initializeApp(firebaseConfig, DRIVE_OAUTH_APP_NAME);

const driveOAuthAuth = (() => {
  try {
    const instance = initializeAuth(driveOAuthApp, {
      persistence: inMemoryPersistence,
      popupRedirectResolver: browserPopupRedirectResolver,
    });
    instance.languageCode = 'tr';
    return instance;
  } catch {
    const instance = getAuth(driveOAuthApp);
    instance.languageCode = 'tr';
    return instance;
  }
})();

export async function connectGoogleDriveWithOAuth(options?: {
  loginHint?: string;
  forceConsent?: boolean;
}): Promise<{
  user: User;
  accessToken: string;
}> {
  const savedAccount = readStoredDriveAccount();
  const preferredEmail =
    options?.loginHint?.trim() ||
    cachedDriveAccountEmail ||
    savedAccount?.email ||
    DEFAULT_DRIVE_PUBLISHER_EMAIL;

  const provider = new GoogleAuthProvider();
  for (const scope of GOOGLE_DRIVE_SCOPES) {
    provider.addScope(scope);
  }

  const customParams: Record<string, string> = {
    hl: 'tr',
    login_hint: preferredEmail,
  };
  if (options?.forceConsent) {
    customParams.prompt = 'consent select_account';
  } else if (!savedAccount?.authorizedOnce) {
    customParams.prompt = 'consent';
  }
  provider.setCustomParameters(customParams);

  const result = await signInWithPopup(
    driveOAuthAuth,
    provider,
    browserPopupRedirectResolver
  );
  const credential = GoogleAuthProvider.credentialFromResult(result);
  const accessToken = credential?.accessToken;
  const driveUser = result.user;

  // Clear the ephemeral memory-only Drive auth user immediately; only keep the OAuth token.
  void signOut(driveOAuthAuth).catch(() => {});

  if (!accessToken) {
    throw new Error(
      'Google Drive erişim anahtarı alınamadı. Lütfen açılan pencerede Drive izinlerini onaylayıp tekrar deneyin.'
    );
  }

  const resolvedEmail = driveUser.email || preferredEmail;
  const expiresAt = Date.now() + DRIVE_TOKEN_TTL_MS;
  cachedDriveAccessToken = accessToken;
  cachedDriveExpiresAt = expiresAt;
  cachedDriveAccountEmail = resolvedEmail;
  writeStoredDriveSession({ accessToken, email: resolvedEmail, expiresAt });
  writeStoredDriveAccount({ email: resolvedEmail, authorizedOnce: true });

  return { user: driveUser, accessToken };
}

export async function ensureDriveAccessToken(options?: {
  forceRefresh?: boolean;
  loginHint?: string;
}): Promise<{ accessToken: string; email: string }> {
  if (!options?.forceRefresh) {
    const existing = getDriveAccessToken();
    if (existing) {
      return {
        accessToken: existing,
        email: getDriveAccountEmail() || DEFAULT_DRIVE_PUBLISHER_EMAIL,
      };
    }
  }
  const { user, accessToken } = await connectGoogleDriveWithOAuth({
    loginHint: options?.loginHint || getDriveAccountEmail() || DEFAULT_DRIVE_PUBLISHER_EMAIL,
    forceConsent: false,
  });
  return {
    accessToken,
    email: user.email || getDriveAccountEmail() || DEFAULT_DRIVE_PUBLISHER_EMAIL,
  };
}

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const GOOGLE_OAUTH_CLIENT_ID = firebaseConfig.oAuthClientId || '';

// Store the latest Google OAuth ID Token in sessionStorage when ?android_auth=1 is used
const ANDROID_BRIDGE_TOKEN_KEY = 'VARDIYA_112_LAST_GOOGLE_ID_TOKEN';

export function getLastGoogleIdToken(): string | null {
  try {
    return sessionStorage.getItem(ANDROID_BRIDGE_TOKEN_KEY);
  } catch {
    return null;
  }
}

function saveLastGoogleIdToken(idToken?: string | null) {
  if (!idToken) return;
  try {
    sessionStorage.setItem(ANDROID_BRIDGE_TOKEN_KEY, idToken);
  } catch {
    // ignore storage restrictions
  }
}

// Process any pending OAuth redirect result on startup (for Android WebView fallback)
void getRedirectResult(auth, browserPopupRedirectResolver)
  .then((res) => {
    if (res) {
      const cred = GoogleAuthProvider.credentialFromResult(res);
      saveLastGoogleIdToken(cred?.idToken);
    }
  })
  .catch(() => {
    // ignore redirect check errors on normal boots
  });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return;
  }
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await getDocFromServer(doc(db, 'test', 'connection'));
      return;
    } catch (error) {
      const isOfflineErr =
        error instanceof Error && error.message.includes('the client is offline');
      if (!isOfflineErr) {
        // Reached Firestore backend (e.g. PERMISSION_DENIED on /test/connection confirms connectivity)
        return;
      }
      if (attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 1500));
        continue;
      }
      if (typeof navigator === 'undefined' || navigator.onLine !== false) {
        console.error('Please check your Firebase configuration.');
      }
    }
  }
}

if (typeof window !== 'undefined') {
  window.setTimeout(() => {
    void testConnection();
  }, 800);
} else {
  void testConnection();
}

/**
 * Direct Firebase authentication using a Google OAuth ID Token (from Google Identity Services
 * or the Android Chrome Browser Bridge). Does not redirect through *.firebaseapp.com/__/auth/handler.
 */
export async function signInWithGoogleIdToken(idToken: string): Promise<UserCredential> {
  const cleanToken = idToken.trim();
  if (!cleanToken) {
    throw new Error('Geçerli bir Google kimlik doğrulama kodu (ID Token) girilmedi.');
  }
  saveLastGoogleIdToken(cleanToken);
  const credential = GoogleAuthProvider.credential(cleanToken);
  return await signInWithCredential(auth, credential);
}

/**
 * Multi-tier Google Sign-In for Bureau / Admin users that works seamlessly
 * across Web, PWA, and Capacitor Android APKs:
 * 1) Capacitor Native FirebaseAuthentication / GoogleAuth plugin (if installed in APK)
 * 2) Standard `signInWithPopup` (captures Google ID token for Android bridge if requested)
 * 3) Automatic fallback to `signInWithRedirect` if Android WebView blocks popups
 */
export async function signInBureauWithGoogle(): Promise<UserCredential | null> {
  if (isCapacitorNative()) {
    const plugins = getCapacitorPlugins();

    // Option A: @capacitor-firebase/authentication (Android Credential Manager / iOS GoogleSignIn)
    const firebaseAuthPlugin = await loadCapacitorFirebaseAuth();
    if (firebaseAuthPlugin && typeof firebaseAuthPlugin.signInWithGoogle === 'function') {
      try {
        // Basic identity claims (email, profile) are already embedded in Credential Manager / GIDSignIn ID tokens;
        // passing extra scopes forces Android GoogleAuthProviderHandler into a secondary Identity.getAuthorizationClient() consent flow.
        const res = await firebaseAuthPlugin.signInWithGoogle({
          skipNativeAuth: false,
        });
        let idToken = res?.credential?.idToken;
        if (!idToken && typeof firebaseAuthPlugin.getIdToken === 'function') {
          const tokenRes = await firebaseAuthPlugin.getIdToken({ forceRefresh: false });
          idToken = tokenRes?.token;
        }
        if (idToken) {
          return await signInWithGoogleIdToken(idToken);
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        if (/cancel|dismiss|abort/i.test(msg)) {
          throw err;
        }
        console.warn('[GoogleSignIn] Native FirebaseAuthentication fallback triggered:', msg);
      }
    }

    // Option B: @codetrix-studio/capacitor-google-auth legacy fallback if injected in wrapper
    if (plugins?.GoogleAuth && typeof plugins.GoogleAuth.signIn === 'function') {
      try {
        if (typeof plugins.GoogleAuth.initialize === 'function' && GOOGLE_OAUTH_CLIENT_ID) {
          await plugins.GoogleAuth.initialize({
            clientId: GOOGLE_OAUTH_CLIENT_ID,
            scopes: ['profile', 'email'],
            grantOfflineAccess: true,
          });
        }
        const googleUser = await plugins.GoogleAuth.signIn();
        const idToken = googleUser?.authentication?.idToken || googleUser?.idToken;
        if (idToken) {
          return await signInWithGoogleIdToken(idToken);
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        if (/cancel|dismiss|abort/i.test(msg)) {
          throw err;
        }
      }
    }
  }

  try {
    const result = await signInWithPopup(auth, googleProvider, browserPopupRedirectResolver);
    const cred = GoogleAuthProvider.credentialFromResult(result);
    saveLastGoogleIdToken(cred?.idToken);
    return result;
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (
      isCapacitorNative() &&
      (code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment' ||
        code === 'auth/cancelled-popup-request')
    ) {
      await signInWithRedirect(auth, googleProvider, browserPopupRedirectResolver);
      return null;
    }
    throw err;
  }
}

export const SYNTHETIC_USERNAME_DOMAIN = 'vardiya112.app';

export function normalizeLoginIdentifierToEmail(rawIdentifier: string): {
  email: string;
  isSyntheticUsername: boolean;
  normalizedUsername: string;
} {
  const trimmed = rawIdentifier.trim().toLowerCase();
  if (!trimmed) {
    return { email: '', isSyntheticUsername: false, normalizedUsername: '' };
  }
  if (trimmed.includes('@')) {
    return {
      email: trimmed,
      isSyntheticUsername: trimmed.endsWith(`@${SYNTHETIC_USERNAME_DOMAIN}`),
      normalizedUsername: trimmed.split('@')[0] || '',
    };
  }
  const trMap: Record<string, string> = {
    ç: 'c',
    ğ: 'g',
    ı: 'i',
    i: 'i',
    ö: 'o',
    ş: 's',
    ü: 'u',
  };
  const slug = trimmed
    .split('')
    .map((ch) => trMap[ch] || ch)
    .join('')
    .replace(/\s+/g, '.')
    .replace(/[^a-z0-9._-]/g, '')
    .replace(/\.{2,}/g, '.')
    .replace(/^\.+|\.+$/g, '');
  if (!slug || slug.length < 3) {
    return { email: '', isSyntheticUsername: true, normalizedUsername: slug };
  }
  return {
    email: `${slug}@${SYNTHETIC_USERNAME_DOMAIN}`,
    isSyntheticUsername: true,
    normalizedUsername: slug,
  };
}

export async function signInWithUsernamePassword(
  identifier: string,
  password: string
): Promise<UserCredential> {
  const { email } = normalizeLoginIdentifierToEmail(identifier);
  if (!email) {
    throw new Error('Lütfen geçerli bir kullanıcı adı (en az 3 karakter) veya e-posta adresi girin.');
  }
  if (!password || password.length < 6) {
    throw new Error('Şifre en az 6 karakter olmalıdır.');
  }
  return await signInWithEmailAndPassword(auth, email, password);
}

export async function registerWithUsernamePassword(
  identifier: string,
  password: string,
  fullName?: string
): Promise<{ credential: UserCredential; verificationSent: boolean }> {
  const { email, isSyntheticUsername } = normalizeLoginIdentifierToEmail(identifier);
  if (!email) {
    throw new Error('Lütfen geçerli bir kullanıcı adı (en az 3 karakter) veya e-posta adresi girin.');
  }
  if (!password || password.length < 6) {
    throw new Error('Şifre en az 6 karakter olmalıdır.');
  }
  const cleanName = (fullName || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  const credential = await createUserWithEmailAndPassword(auth, email, password);
  if (cleanName) {
    await updateProfile(credential.user, { displayName: cleanName });
    try {
      await credential.user.reload();
    } catch {
      // ignore reload network hiccup
    }
  }
  let verificationSent = false;
  if (!isSyntheticUsername) {
    try {
      await sendEmailVerification(credential.user);
      verificationSent = true;
    } catch {
      // ignore verification email failure if provider throttles
    }
  }
  return { credential, verificationSent };
}

export async function sendPasswordResetForUser(identifier: string): Promise<void> {
  const { email, isSyntheticUsername } = normalizeLoginIdentifierToEmail(identifier);
  if (!email || isSyntheticUsername) {
    throw new Error(
      'Şifre sıfırlama bağlantısı yalnızca gerçek bir e-posta adresi ile oluşturulan hesaplara gönderilebilir.'
    );
  }
  await sendPasswordResetEmail(auth, email);
}

export function getTurkishAuthErrorMessage(err: unknown): string {
  const code = String((err as { code?: string })?.code || '').toLowerCase();
  const rawMessage = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  const lowerMsg = rawMessage.toLowerCase();

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return 'İnternet bağlantısı yok. Bağlantınızı açıp tekrar deneyin.';
  }

  if (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request' ||
    lowerMsg.includes('popup-closed-by-user') ||
    lowerMsg.includes('cancelled-popup-request') ||
    lowerMsg.includes('user cancelled') ||
    lowerMsg.includes('user canceled')
  ) {
    return 'Google giriş penceresi kapatıldı. Giriş yapmak için "Tekrar dene" düğmesine basıp hesabınızı seçin.';
  }

  if (code === 'auth/popup-blocked' || lowerMsg.includes('popup-blocked')) {
    return 'Tarayıcı Google giriş penceresini engelledi. Açılır pencerelere izin verip tekrar deneyin.';
  }

  if (
    code === 'auth/network-request-failed' ||
    code === 'auth/timeout' ||
    lowerMsg.includes('network-request-failed') ||
    lowerMsg.includes('failed to fetch') ||
    lowerMsg.includes('network error') ||
    lowerMsg.includes('client is offline') ||
    lowerMsg.includes('offline')
  ) {
    return 'İnternet bağlantısı kurulamadı. Bağlantınızı kontrol edip tekrar deneyin.';
  }

  if (
    code === 'auth/unauthorized-domain' ||
    code === 'auth/operation-not-supported-in-this-environment' ||
    code === 'auth/access-denied' ||
    code === 'permission-denied' ||
    lowerMsg.includes('access_denied') ||
    lowerMsg.includes('access denied') ||
    lowerMsg.includes('permission_denied') ||
    lowerMsg.includes('insufficient permissions') ||
    lowerMsg.includes('unauthorized-domain')
  ) {
    return 'Google giriş izni reddedildi. Açılan pencerede hesap erişimini onaylayıp tekrar deneyin.';
  }

  if (
    code === 'auth/invalid-action-code' ||
    code === 'auth/expired-action-code' ||
    lowerMsg.includes('requested action is invalid') ||
    lowerMsg.includes('action is invalid') ||
    lowerMsg.includes('invalid-action-code')
  ) {
    return 'Giriş isteği geçersiz veya süresi doldu. Sayfayı yenileyip tekrar deneyin.';
  }

  if (code === 'auth/operation-not-allowed') {
    return 'Kullanıcı adı ve şifre ile giriş şu an etkin değil. Google ile giriş yapın veya sistem yöneticisine bildirin.';
  }

  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return 'Kullanıcı adı, e-posta veya şifre hatalı. Bilgilerinizi kontrol edip tekrar deneyin.';
  }

  if (code === 'auth/email-already-in-use') {
    return 'Bu kullanıcı adı veya e-posta zaten kayıtlı. "Giriş Yap" sekmesinden oturum açın.';
  }

  if (code === 'auth/weak-password') {
    return 'Şifre çok zayıf. En az 6 karakter uzunluğunda bir şifre girin.';
  }

  if (code === 'auth/invalid-email') {
    return 'E-posta veya kullanıcı adı biçimi geçersiz. Kontrol edip tekrar deneyin.';
  }

  if (code === 'auth/user-disabled') {
    return 'Bu hesap devre dışı bırakılmış. Birim yöneticinizle iletişime geçin.';
  }

  if (code === 'auth/account-exists-with-different-credential') {
    return 'Bu e-posta başka bir giriş yöntemiyle kayıtlı. Daha önce kullandığınız yöntemle giriş yapın.';
  }

  if (code === 'auth/too-many-requests') {
    return 'Çok fazla başarısız deneme yapıldı. Birkaç dakika bekleyip tekrar deneyin.';
  }

  if (code === 'auth/internal-error' || lowerMsg.includes('internal-error')) {
    return 'Kimlik doğrulama servisine ulaşılamadı. Bağlantınızı kontrol edip tekrar deneyin.';
  }

  // Only pass through custom Turkish validation messages authored inside this app;
  // never expose raw English SDK/browser errors (e.g. "The requested action is invalid", "Firebase: Error...").
  const looksLikeRawEnglishOrSdkError =
    !rawMessage ||
    /firebase:|auth\/|error\s*\(|invalid|failed|denied|network|timeout|request|token|credential|action|permission|cors|fetch|undefined|null/i.test(
      rawMessage
    );

  if (!looksLikeRawEnglishOrSdkError && /[çğıöşüÇĞİÖŞÜ]/.test(rawMessage)) {
    return rawMessage;
  }

  return 'Giriş tamamlanamadı. Bağlantınızı kontrol edip tekrar deneyin.';
}

export async function signOutBureau() {
  clearDriveAccessToken();
  try {
    sessionStorage.removeItem(ANDROID_BRIDGE_TOKEN_KEY);
  } catch {
    // ignore
  }
  if (isCapacitorNative()) {
    try {
      const nativeAuthPlugin = await loadCapacitorFirebaseAuth();
      if (nativeAuthPlugin && typeof nativeAuthPlugin.signOut === 'function') {
        await nativeAuthPlugin.signOut();
      }
    } catch {
      // ignore native signOut error and ensure JS SDK session is still cleared
    }
  }
  return signOut(auth);
}

async function resolveClientAppCheckToken(): Promise<string | null> {
  try {
    if (isCapacitorNative()) {
      await ensureNativeAppCheckInitialized();
      const plugin = await loadCapacitorFirebaseAppCheck();
      if (plugin && typeof plugin.getToken === 'function') {
        const res = await plugin.getToken({ forceRefresh: false });
        if (res?.token) {
          lastAppCheckError = null;
          return res.token;
        }
        lastAppCheckError = 'Native App Check boş token döndürdü.';
      }
    } else if (webAppCheck) {
      const result = await getFirebaseAppCheckToken(webAppCheck, false);
      if (result?.token) {
        lastAppCheckError = null;
        return result.token;
      }
      lastAppCheckError = 'Web App Check boş token döndürdü.';
    }
  } catch (err: unknown) {
    lastAppCheckError =
      err instanceof Error
        ? `App Check token alınamadı: ${err.message}`
        : 'App Check token alınamadı.';
    console.error('[AppCheck]', lastAppCheckError);
  }
  return null;
}

/**
 * Builds authenticated headers (Firebase JWT Bearer token + App Check + CSRF custom header)
 * for all protected backend API requests (`/api/*`).
 */
export async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'Vardiya112Client',
  };
  try {
    if (auth.currentUser) {
      const idToken = await auth.currentUser.getIdToken();
      if (idToken) {
        headers['Authorization'] = `Bearer ${idToken}`;
      }
    }
  } catch {
    // Proceed with base headers if token refresh fails offline
  }
  const appCheckToken = await resolveClientAppCheckToken();
  if (appCheckToken) {
    headers['X-Firebase-AppCheck'] = appCheckToken;
  } else if (typeof window !== 'undefined' && isStrictAppCheckEnvironment()) {
    throw new Error(
      lastAppCheckError ||
        'Cihaz doğrulama (Firebase App Check) belirteci alınamadı. Güvenlik nedeniyle istek engellendi.'
    );
  }
  return headers;
}

