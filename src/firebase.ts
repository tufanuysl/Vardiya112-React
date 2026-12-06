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
import firebaseConfig from '../firebase-applet-config.json';
import { getCapacitorPlugins, isCapacitorNative } from './utils/nativeBridge';

const app = initializeApp(firebaseConfig);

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

export const googleDriveProvider = new GoogleAuthProvider();
for (const scope of GOOGLE_DRIVE_SCOPES) {
  googleDriveProvider.addScope(scope);
}
googleDriveProvider.setCustomParameters({
  prompt: 'consent select_account',
  hl: 'tr',
});

// Google Drive OAuth access token is strictly in-memory (never persisted to localStorage/sessionStorage)
let cachedDriveAccessToken: string | null = null;
let cachedDriveAccountEmail: string | null = null;

onAuthStateChanged(auth, (currentUser) => {
  if (!currentUser) {
    cachedDriveAccessToken = null;
    cachedDriveAccountEmail = null;
  }
});

export function getDriveAccessToken(): string | null {
  return cachedDriveAccessToken;
}

export function getDriveAccountEmail(): string | null {
  return cachedDriveAccountEmail;
}

export function clearDriveAccessToken(): void {
  cachedDriveAccessToken = null;
  cachedDriveAccountEmail = null;
}

// Isolated memory-only Firebase Auth instance dedicated strictly to Google Drive OAuth.
// This allows connecting any Google Drive account (e.g. a dedicated storage account like
// hatucompany@gmail.com) WITHOUT replacing or signing out the logged-in admin/personnel session.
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

export async function connectGoogleDriveWithOAuth(): Promise<{
  user: User;
  accessToken: string;
}> {
  const result = await signInWithPopup(
    driveOAuthAuth,
    googleDriveProvider,
    browserPopupRedirectResolver
  );
  const credential = GoogleAuthProvider.credentialFromResult(result);
  const accessToken = credential?.accessToken;
  const driveUser = result.user;

  // Clear the ephemeral memory-only Drive auth user immediately; only keep the in-memory OAuth token.
  void signOut(driveOAuthAuth).catch(() => {});

  if (!accessToken) {
    throw new Error(
      'Google Drive erişim anahtarı alınamadı. Lütfen açılan pencerede Drive izinlerini onaylayıp tekrar deneyin.'
    );
  }
  cachedDriveAccessToken = accessToken;
  cachedDriveAccountEmail = driveUser.email || null;
  return { user: driveUser, accessToken };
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

    // Option A: @capacitor-firebase/authentication plugin
    if (
      plugins?.FirebaseAuthentication &&
      typeof plugins.FirebaseAuthentication.signInWithGoogle === 'function'
    ) {
      try {
        const res = await plugins.FirebaseAuthentication.signInWithGoogle();
        const idToken = res?.credential?.idToken;
        if (idToken) {
          return await signInWithGoogleIdToken(idToken);
        }
      } catch {
        // Fall through to Option B / popup
      }
    }

    // Option B: @codetrix-studio/capacitor-google-auth plugin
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
      } catch {
        // Fall through to popup/redirect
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
  const code = (err as { code?: string })?.code || '';
  if (code === 'auth/operation-not-allowed') {
    return 'Kullanıcı adı / Şifre ile giriş henüz Firebase Console üzerinden etkinleştirilmemiş. Lütfen Authentication → Sign-in method bölümünden "Email/Password" sağlayıcısını açın.';
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return 'Kullanıcı adı / e-posta veya şifre hatalı. Henüz hesabınız yoksa "Yeni Hesap Oluştur" seçeneğini kullanın.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'Bu kullanıcı adı veya e-posta ile zaten bir hesap kayıtlı. "Giriş Yap" sekmesinden oturum açın.';
  }
  if (code === 'auth/weak-password') {
    return 'Şifre çok zayıf. En az 6 karakter uzunluğunda daha güçlü bir şifre belirleyin.';
  }
  if (code === 'auth/invalid-email') {
    return 'Geçersiz kullanıcı adı veya e-posta formatı.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Çok fazla başarısız deneme yapıldı. Lütfen birkaç dakika bekleyip tekrar deneyin.';
  }
  if (code === 'auth/network-request-failed') {
    return 'İnternet bağlantısı kurulamadı. Bağlantınızı kontrol edip tekrar deneyin.';
  }
  if (code === 'auth/popup-closed-by-user') {
    return 'Google giriş penceresi kapatıldı. Giriş yapmak için tekrar deneyin.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Tarayıcı açılır pencereyi engelledi. Açılır pencerelere izin verip tekrar deneyin.';
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return 'Giriş işlemi tamamlanamadı. Lütfen bilgilerinizi kontrol edip tekrar deneyin.';
}

export async function signOutBureau() {
  clearDriveAccessToken();
  try {
    sessionStorage.removeItem(ANDROID_BRIDGE_TOKEN_KEY);
  } catch {
    // ignore
  }
  return signOut(auth);
}

/**
 * Builds authenticated headers (Firebase JWT Bearer token + CSRF custom header)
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
  return headers;
}

