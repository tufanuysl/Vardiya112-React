// Shared Application Update Manifest Contract, Validators & Version Comparison Helpers
// Pure TypeScript — safe for BOTH Browser/Capacitor WebView and Node.js Cloud Run / Build scripts.

import type { CloudAppReleaseDoc, ServerAppVersionManifest } from '../types';

export const APP_UPDATE_SCHEMA_VERSION = 2;
export const ANDROID_APPLICATION_ID = 'com.tufanuysal.vardiya112';
export const ANDROID_APK_MIME_TYPE = 'application/vnd.android.package-archive';
export const DEFAULT_LOCAL_APK_DOWNLOAD_PATH = '/api/apk/download/Vardiya112.apk';

// Fixed release certificate SHA-256 of apk-release/Vardiya112.apk (canonical 64-hex uppercase without colons).
// Never regenerated or rotated unless explicitly replaced via release governance.
export const EXPECTED_APK_SIGNING_CERT_SHA256 =
  'CED51ECADE425932C0210E328D9224D0816556CA958B1E9C5384958FA3D50AE2';

export const DEFAULT_TRUSTED_APK_HOSTS = new Set<string>([
  'storage.googleapis.com',
  'firebasestorage.googleapis.com',
  'vardiya112.web.app',
  'vardiya112.firebaseapp.com',
  'vardiya112-staging.web.app',
  'vardiya112-staging.firebaseapp.com',
  'ais-dev-5pef5obhvgovpp2guu4e54-398735320015.europe-west1.run.app',
  'ais-pre-5pef5obhvgovpp2guu4e54-398735320015.europe-west1.run.app',
  'ais-mob-5pef5obhvgovpp2guu4e54-398735320015.europe-west1.run.app',
  'vardiya112-210334845324.europe-west1.run.app',
  'vardiya112-695298772500.europe-west1.run.app',
]);

export function normalizeVersionName(raw?: string | null): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/^v+/i, '');
  return cleaned || '0.0.0';
}

export function formatVersionLabel(raw?: string | null): string {
  const normalized = normalizeVersionName(raw);
  return `v${normalized}`;
}

/**
 * Converts semver labels like "v3.9.5" or "3.9.5" into deterministic integer versionCode (30905).
 */
export function parseVersionCodeFromVersion(raw?: string | null): number {
  const normalized = normalizeVersionName(raw);
  const parts = normalized.split('.').map((segment) => {
    const match = segment.match(/^\d+/);
    const parsed = match ? Number.parseInt(match[0], 10) : 0;
    return Number.isFinite(parsed) && parsed >= 0 ? Math.min(parsed, 99) : 0;
  });
  const major = parts[0] || 0;
  const minor = parts[1] || 0;
  const patch = parts[2] || 0;
  return major * 10000 + minor * 100 + patch;
}

/**
 * Validates that a version label normalizes to a 5-char `X.Y.Z` string (e.g. `3.9.6`)
 * compatible with in-place binary AndroidManifest.xml patching in `scripts/build-apk.mjs`.
 */
export function isValidApkPatchableVersionName(raw?: string | null): boolean {
  return /^[1-9]\.\d\.\d$/.test(normalizeVersionName(raw));
}

/**
 * Computes the next strictly higher 5-char APK version (e.g. `3.9.5` -> `v3.9.6` / `30906`,
 * `3.9.9` -> `v4.0.0` / `40000`) so Android devices always detect an upgrade cleanly.
 */
export function suggestNextApkVersion(
  currentVersion?: string | null,
  currentVersionCode?: number
): { version: string; versionName: string; versionCode: number } {
  const baseCode = Math.max(
    parseVersionCodeFromVersion(currentVersion || '3.9.5'),
    Number.isFinite(currentVersionCode) && (currentVersionCode || 0) > 0
      ? Math.trunc(currentVersionCode!)
      : 0
  );
  let major = Math.floor(baseCode / 10000) || 3;
  let minor = Math.floor((baseCode % 10000) / 100);
  let patch = baseCode % 100;

  if (patch < 9) {
    patch += 1;
  } else if (minor < 9) {
    minor += 1;
    patch = 0;
  } else if (major < 9) {
    major += 1;
    minor = 0;
    patch = 0;
  } else {
    patch = Math.min(9, patch);
  }

  const versionName = `${major}.${minor}.${patch}`;
  const derivedCode = major * 10000 + minor * 100 + patch;
  const versionCode = derivedCode > baseCode ? derivedCode : baseCode + 1;
  return {
    version: `v${versionName}`,
    versionName,
    versionCode,
  };
}

/**
 * Compares version labels like "v3.9.5" vs "3.10.0".
 * Returns > 0 if `a` is newer than `b`, < 0 if older, 0 if equal.
 */
export function compareSemverLabels(a: string, b: string): number {
  const parse = (raw: string): number[] =>
    normalizeVersionName(raw)
      .split('.')
      .map((segment) => {
        const match = segment.match(/^\d+/);
        const parsed = match ? Number.parseInt(match[0], 10) : 0;
        return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
      });
  const pa = parse(a || '0');
  const pb = parse(b || '0');
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export function normalizeSha256Hex(raw?: string | null): string {
  const clean = String(raw || '')
    .trim()
    .toLowerCase();
  return /^[a-f0-9]{64}$/.test(clean) ? clean : '';
}

export function normalizeSigningCertSha256(raw?: string | null): string {
  const clean = String(raw || '')
    .replace(/[:\s-]/g, '')
    .trim()
    .toUpperCase();
  return /^[A-F0-9]{64}$/.test(clean) ? clean : '';
}

export function formatSigningCertSha256Colon(raw?: string | null): string {
  const norm = normalizeSigningCertSha256(raw);
  if (!norm) return '';
  return norm.match(/.{2}/g)?.join(':') || norm;
}

export function formatApkSizeMB(sizeBytes?: number): string {
  if (!sizeBytes || !Number.isFinite(sizeBytes) || sizeBytes <= 0) return '';
  if (sizeBytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(sizeBytes / 1024))} KB`;
  }
  return `${(sizeBytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function isDisallowedIpOrLocalHostname(hostname: string): boolean {
  const lower = hostname.trim().toLowerCase();
  if (!lower) return true;
  if (
    lower === 'localhost' ||
    lower === 'localhost.localdomain' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower.startsWith('[') ||
    lower.includes(':')
  ) {
    return true;
  }
  // Block any raw IPv4 address (public, loopback 127.x, private 10/172/192, link-local 169.254)
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(lower)) {
    return true;
  }
  return false;
}

/**
 * Strict APK download URL validation:
 * - Rejects HTTP, file://, javascript:, data:, IP literals, localhost, and untrusted hosts.
 * - Accepts safe relative `/api/apk/...` API endpoints or allowlisted HTTPS hosts.
 */
export function isTrustedApkDownloadUrl(
  rawUrl?: string | null,
  options?: {
    allowRelativeApiPath?: boolean;
    extraAllowedHosts?: Iterable<string>;
  }
): boolean {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed || trimmed.length > 1800) return false;
  if (/[\r\n\0\s]/.test(trimmed)) return false;

  const allowRelative = options?.allowRelativeApiPath ?? true;
  if (allowRelative && trimmed.startsWith('/api/apk/')) {
    if (trimmed.includes('..') || trimmed.startsWith('//') || trimmed.includes('\\')) {
      return false;
    }
    return /^\/api\/apk\/[a-zA-Z0-9._/?=&%-]+$/.test(trimmed);
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }

  // Strictly HTTPS only — NEVER allow plain HTTP!
  if (parsed.protocol !== 'https:') return false;
  if (parsed.username || parsed.password) return false;

  const host = parsed.hostname.toLowerCase();
  if (isDisallowedIpOrLocalHostname(host)) return false;

  if (DEFAULT_TRUSTED_APK_HOSTS.has(host)) return true;
  if (host.endsWith('.run.app')) return true;
  if (host.endsWith('.firebasestorage.app')) return true;
  if (host.endsWith('.storage.googleapis.com')) return true;

  if (options?.extraAllowedHosts) {
    for (const allowed of options.extraAllowedHosts) {
      const normalized = String(allowed || '').trim().toLowerCase();
      if (normalized && !isDisallowedIpOrLocalHostname(normalized) && host === normalized) {
        return true;
      }
    }
  }

  return false;
}

export function isTrustedIosStoreUrl(rawUrl?: string | null): boolean {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return host === 'apps.apple.com' || host === 'testflight.apple.com';
  } catch {
    return false;
  }
}

export function normalizeTrustedApkDownloadUrl(
  rawInput?: string | null,
  options?: { extraAllowedHosts?: Iterable<string> }
): string {
  const trimmed = String(rawInput || '').trim();
  if (!trimmed) return '';

  return isTrustedApkDownloadUrl(trimmed, {
    allowRelativeApiPath: true,
    extraAllowedHosts: options?.extraAllowedHosts,
  })
    ? trimmed
    : '';
}

export type UpdateEvaluationSource = 'sw' | 'server_build' | 'cloud_release' | null;

export function buildWebUpdateSignature(
  versionCode: number,
  buildId?: string | null,
  releaseId?: string | null
): string {
  const code = Number.isFinite(versionCode) && versionCode > 0 ? Math.trunc(versionCode) : 0;
  const cleanBuild = String(buildId || '').trim();
  const cleanRelease = String(releaseId || '').trim();
  if (!code && !cleanBuild && !cleanRelease) return '';
  return `vc${code}|b:${cleanBuild}|r:${cleanRelease}`;
}

export interface ReleaseComparisonInput {
  runtimePlatform: 'android' | 'ios' | 'web';
  isDesktopApp?: boolean;
  installedAppId: string;
  installedVersionName: string;
  installedVersionCode: number;
  installedBuildId: string;
  installedBuiltAt?: string;
  installedSigningCertSha256?: string;
  isDevClient?: boolean;
  appliedReleaseId?: string;
  appliedWebSignature?: string;
  hasSwRefresh?: boolean;
  serverManifest: ServerAppVersionManifest | null;
  cloudRelease: CloudAppReleaseDoc | null;
  extraAllowedHosts?: Iterable<string>;
}

export interface ReleaseComparisonResult {
  hasUpdate: boolean;
  blockedReason?: string;
  reason: UpdateEvaluationSource;
  forceUpdate: boolean;
  requiresMinVersionUpdate: boolean;
  latestVersionLabel: string;
  latestVersionName: string;
  latestVersionCode: number;
  latestBuildId: string;
  releaseId: string;
  releaseTitle: string;
  releaseNotes: string;
  minSupportedVersionCode: number;
  apkDownloadUrl: string;
  apkObjectPath: string;
  apkPackageId: string;
  apkSizeBytes: number;
  apkSha256: string;
  apkSha256Short: string;
  signingCertSha256: string;
  otaPackageId: string;
  otaDownloadUrl: string;
  otaSizeBytes: number;
  otaSha256: string;
  hasOtaPackage: boolean;
  hasApkPackage: boolean;
  iosStoreUrl: string;
  key: string;
}

function isRemoteTimestampStrictlyNewer(remoteIso?: string, localIso?: string): boolean {
  if (!remoteIso || !localIso) return true;
  const r = Date.parse(remoteIso);
  const l = Date.parse(localIso);
  if (!Number.isFinite(r) || !Number.isFinite(l)) return true;
  return r > l + 5000;
}

/**
 * Authoritative client & test evaluation for whether an update exists.
 * - Android: strictly compares `versionCode` (never suggests equal or lower), validates appId,
 *   verifies real OTA package OR verified APK package availability (cloud package ID or HTTPS URL),
 *   full 64-char SHA-256, and signing cert compatibility.
 * - iOS: never suggests APK downloads; checks iOS version + OTA or App Store / TestFlight link.
 * - Web/PWA: supports real downloadable OTA packages + Service Worker + buildId/versionCode detection
 *   while strictly preventing post-update infinite loops.
 */
export function evaluateReleaseUpdate(input: ReleaseComparisonInput): ReleaseComparisonResult {
  const localVersionCode =
    Number.isFinite(input.installedVersionCode) && input.installedVersionCode > 0
      ? Math.trunc(input.installedVersionCode)
      : parseVersionCodeFromVersion(input.installedVersionName);
  const localVersionLabel = formatVersionLabel(input.installedVersionName);
  const localCert = normalizeSigningCertSha256(input.installedSigningCertSha256);

  const server = input.serverManifest;
  const cloud = input.cloudRelease;

  const serverCode =
    server && Number.isFinite(server.versionCode) && server.versionCode > 0
      ? Math.trunc(server.versionCode)
      : server?.version
      ? parseVersionCodeFromVersion(server.version)
      : 0;
  const cloudCode =
    cloud && typeof cloud.versionCode === 'number' && cloud.versionCode > 0
      ? Math.trunc(cloud.versionCode)
      : cloud?.version
      ? parseVersionCodeFromVersion(cloud.version)
      : 0;

  const useCloudAsPrimary = Boolean(cloud && cloudCode >= serverCode && cloudCode > 0);
  const effectiveVersionCode = Math.max(serverCode, cloudCode, localVersionCode);
  const effectiveVersionLabel = formatVersionLabel(
    (useCloudAsPrimary ? cloud?.versionName || cloud?.version : server?.versionName || server?.version) ||
      localVersionLabel
  );
  const effectiveVersionName = normalizeVersionName(effectiveVersionLabel);
  const effectiveBuildId =
    (useCloudAsPrimary ? cloud?.buildId : server?.buildId) ||
    server?.buildId ||
    cloud?.buildId ||
    input.installedBuildId;
  const effectiveReleaseId =
    (useCloudAsPrimary ? cloud?.releaseId : server?.releaseId) ||
    cloud?.releaseId ||
    server?.releaseId ||
    '';

  const minSupportedVersionCode = Math.max(
    0,
    Number(
      (useCloudAsPrimary ? cloud?.minSupportedVersionCode : server?.minSupportedVersionCode) ??
        server?.minSupportedVersionCode ??
        cloud?.minSupportedVersionCode ??
        0
    ) || 0
  );

  const releaseTitle =
    (useCloudAsPrimary ? cloud?.releaseTitle : server?.releaseTitle) ||
    cloud?.releaseTitle ||
    server?.releaseTitle ||
    `${effectiveVersionLabel} Güncellemesi Hazır`;
  const releaseNotes = (useCloudAsPrimary ? cloud?.releaseNotes : server?.releaseNotes) || '';

  // Package identifiers, hashes and sizes must all belong to the selected release.
  const sameRelease = Boolean(cloud && server && cloudCode === serverCode &&
    cloud.releaseId && cloud.releaseId === server.releaseId && cloud.buildId === server.buildId);
  const cloudFiles = useCloudAsPrimary || sameRelease ? cloud : null;
  const serverFiles = !useCloudAsPrimary || sameRelease ? server : null;
  const apkDownloadUrl = cloudFiles?.apkDownloadUrl || serverFiles?.apk?.downloadUrl || '';
  const apkObjectPath = cloudFiles?.apkObjectPath || serverFiles?.apk?.objectPath || '';
  const apkPackageId = (cloudFiles?.apkPackageId || serverFiles?.apk?.packageId || '').trim();
  const apkSizeBytes = Number(cloudFiles?.apkSizeBytes || serverFiles?.apk?.sizeBytes || 0);
  const apkSha256 = normalizeSha256Hex(cloudFiles?.apkSha256 || serverFiles?.apk?.sha256) || '';
  const apkSha256Short = apkSha256.slice(0, 12);
  const remoteCert = normalizeSigningCertSha256(cloudFiles?.signingCertSha256 || serverFiles?.apk?.signingCertSha256) || '';
  const otaPackageId = (cloudFiles?.otaPackageId || serverFiles?.ota?.packageId || '').trim();
  const otaDownloadUrl = !otaPackageId && serverFiles?.ota?.available ? serverFiles.ota.downloadUrl || '' : '';
  const otaSizeBytes = Number(cloudFiles?.otaSizeBytes || serverFiles?.ota?.sizeBytes || 0);
  const otaSha256 = normalizeSha256Hex(cloudFiles?.otaSha256 || serverFiles?.ota?.sha256) || '';
  const githubOta = effectiveBuildId.startsWith('gh-');
  const hasOtaPackage = Boolean((otaPackageId || otaDownloadUrl) && otaSizeBytes > 0 && otaSha256 &&
    !(githubOta && input.runtimePlatform === 'ios'));
  const hasTrustedApkUrl = Boolean(
    apkDownloadUrl &&
      isTrustedApkDownloadUrl(apkDownloadUrl, {
        allowRelativeApiPath: true,
        extraAllowedHosts: input.extraAllowedHosts,
      })
  );
  const hasApkPackage = Boolean((apkPackageId || hasTrustedApkUrl) && apkSizeBytes > 0 && apkSha256);

  const remoteAppId =
    ((useCloudAsPrimary ? cloud?.appId : server?.appId) ||
      server?.appId ||
      cloud?.appId ||
      ANDROID_APPLICATION_ID).trim();

  const rawIosUrl =
    (useCloudAsPrimary ? cloud?.iosStoreUrl : server?.iosStoreUrl) ||
    cloud?.iosStoreUrl ||
    server?.iosStoreUrl ||
    '';
  const iosStoreUrl = isTrustedIosStoreUrl(rawIosUrl) ? rawIosUrl.trim() : '';

  const baseEmpty = (blockedReason?: string): ReleaseComparisonResult => ({
    hasUpdate: false,
    blockedReason,
    reason: null,
    forceUpdate: false,
    requiresMinVersionUpdate: false,
    latestVersionLabel: localVersionLabel,
    latestVersionName: normalizeVersionName(localVersionLabel),
    latestVersionCode: localVersionCode,
    latestBuildId: input.installedBuildId,
    releaseId: effectiveReleaseId,
    releaseTitle,
    releaseNotes,
    minSupportedVersionCode,
    apkDownloadUrl: '',
    apkObjectPath: '',
    apkPackageId: '',
    apkSizeBytes: 0,
    apkSha256: '',
    apkSha256Short: '',
    signingCertSha256: remoteCert,
    otaPackageId: '',
    otaDownloadUrl: '',
    otaSizeBytes: 0,
    otaSha256: '',
    hasOtaPackage: false,
    hasApkPackage: false,
    iosStoreUrl,
    key: `${localVersionLabel}:${input.installedBuildId}`,
  });

  if (githubOta && input.runtimePlatform === 'ios') return baseEmpty();
  if (githubOta && (!hasOtaPackage || effectiveVersionCode <= localVersionCode)) return baseEmpty();

  // Check native Android strictly by versionCode + real package & cryptographic invariants
  if (input.runtimePlatform === 'android') {
    if (serverCode <= localVersionCode && cloudCode <= localVersionCode) {
      return baseEmpty();
    }

    if (remoteAppId !== ANDROID_APPLICATION_ID || remoteAppId !== input.installedAppId) {
      return baseEmpty('Uygulama paket kimliği (applicationId) uyuşmuyor.');
    }

    if (!hasOtaPackage && !hasApkPackage) {
      return baseEmpty('Güncelleme paketi bulutta henüz hazır değil. Yönetici yeniden derleyip yayınlamalıdır.');
    }

    if (hasApkPackage && localCert && remoteCert && localCert !== remoteCert && !hasOtaPackage) {
      return baseEmpty(
        'Yeni sürümün imza sertifikası yüklü uygulama ile uyuşmuyor. Güvenlik nedeniyle güncelleme durduruldu.'
      );
    }

    const requiresMin = minSupportedVersionCode > 0 && localVersionCode < minSupportedVersionCode;
    const force =
      requiresMin ||
      Boolean(useCloudAsPrimary ? cloud?.forceUpdate : server?.forceUpdate);

    const reason: UpdateEvaluationSource = useCloudAsPrimary ? 'cloud_release' : 'server_build';

    return {
      hasUpdate: true,
      reason,
      forceUpdate: force,
      requiresMinVersionUpdate: requiresMin,
      latestVersionLabel: effectiveVersionLabel,
      latestVersionName: effectiveVersionName,
      latestVersionCode: effectiveVersionCode,
      latestBuildId: effectiveBuildId,
      releaseId: effectiveReleaseId,
      releaseTitle,
      releaseNotes,
      minSupportedVersionCode,
      apkDownloadUrl,
      apkObjectPath,
      apkPackageId,
      apkSizeBytes,
      apkSha256,
      apkSha256Short,
      signingCertSha256: remoteCert || EXPECTED_APK_SIGNING_CERT_SHA256,
      otaPackageId,
      otaDownloadUrl,
      otaSizeBytes,
      otaSha256,
      hasOtaPackage,
      hasApkPackage,
      iosStoreUrl,
      key: `android:${effectiveVersionCode}:${effectiveReleaseId || effectiveBuildId}`,
    };
  }

  // Native iOS: never use APK download flow — check versionCode & OTA or App Store / TestFlight channel
  if (input.runtimePlatform === 'ios') {
    const versionIsNewer = serverCode > localVersionCode || cloudCode > localVersionCode;
    if (!versionIsNewer) {
      return baseEmpty();
    }
    if (!hasOtaPackage && !iosStoreUrl) {
      return baseEmpty('iOS güncelleme paketi veya App Store bağlantısı henüz yapılandırılmadı.');
    }
    const requiresMin = minSupportedVersionCode > 0 && localVersionCode < minSupportedVersionCode;
    const force =
      requiresMin || Boolean(useCloudAsPrimary ? cloud?.forceUpdate : server?.forceUpdate);
    return {
      hasUpdate: true,
      reason: useCloudAsPrimary ? 'cloud_release' : 'server_build',
      forceUpdate: force,
      requiresMinVersionUpdate: requiresMin,
      latestVersionLabel: effectiveVersionLabel,
      latestVersionName: effectiveVersionName,
      latestVersionCode: effectiveVersionCode,
      latestBuildId: effectiveBuildId,
      releaseId: effectiveReleaseId,
      releaseTitle,
      releaseNotes,
      minSupportedVersionCode,
      apkDownloadUrl: '',
      apkObjectPath: '',
      apkPackageId: '',
      apkSizeBytes: 0,
      apkSha256: '',
      apkSha256Short: '',
      signingCertSha256: '',
      otaPackageId,
      otaDownloadUrl,
      otaSizeBytes,
      otaSha256,
      hasOtaPackage,
      hasApkPackage: false,
      iosStoreUrl,
      key: `ios:${effectiveVersionCode}:${effectiveReleaseId || effectiveBuildId}`,
    };
  }

  // Web / PWA: support real OTA package updates + Service Worker + buildId/versionCode detection
  // while strictly preventing post-reload infinite update loops once a release is installed.
  const isDevClient = Boolean(input.isDevClient);
  const appliedReleaseId = String(input.appliedReleaseId || '').trim();
  const appliedWebSignature = String(input.appliedWebSignature || '').trim();

  const candidateReleaseIds = new Set<string>(
    [effectiveReleaseId]
      .map((id) => String(id || '').trim())
      .filter(Boolean)
  );
  const effectiveWebSig = buildWebUpdateSignature(
    effectiveVersionCode,
    effectiveBuildId,
    effectiveReleaseId
  );
  const serverWebSig = serverFiles && server
    ? buildWebUpdateSignature(serverCode, server.buildId, server.releaseId)
    : '';
  const cloudWebSig = cloudFiles && cloud
    ? buildWebUpdateSignature(cloudCode, cloud.buildId, cloud.releaseId)
    : '';

  const matchesAppliedReleaseId = Boolean(
    appliedReleaseId && candidateReleaseIds.has(appliedReleaseId)
  );
  const matchesAppliedWebSignature = Boolean(
    appliedWebSignature &&
      (appliedWebSignature === effectiveWebSig ||
        (serverWebSig && appliedWebSignature === serverWebSig) ||
        (cloudWebSig && appliedWebSignature === cloudWebSig) ||
        (effectiveVersionCode > 0 &&
          effectiveBuildId &&
          appliedWebSignature.startsWith(`vc${effectiveVersionCode}|b:${effectiveBuildId}|`)))
  );
  const isAlreadyAppliedOnWeb = matchesAppliedReleaseId || matchesAppliedWebSignature;

  const serverVersionCmp = serverCode - localVersionCode;
  const serverVersionNewer = serverVersionCmp > 0;
  const serverBuildNewer =
    serverVersionCmp === 0 &&
    !isDevClient &&
    Boolean(server?.buildId) &&
    server!.buildId !== 'dev-live' &&
    server!.buildId !== input.installedBuildId &&
    isRemoteTimestampStrictlyNewer(server?.builtAt, input.installedBuiltAt);

  const cloudVersionCmp = cloudCode - localVersionCode;
  const cloudVersionNewer = cloudVersionCmp > 0;
  const cloudSameVersionNewerBuild =
    cloudVersionCmp === 0 &&
    Boolean(cloud?.buildId) &&
    cloud!.buildId !== 'dev-live' &&
    cloud!.buildId !== input.installedBuildId &&
    (hasOtaPackage || !isDevClient);
  const cloudBroadcastUnapplied =
    Boolean(cloud?.releaseId) &&
    !isAlreadyAppliedOnWeb &&
    (cloudVersionNewer || cloudSameVersionNewerBuild);

  const serverUpdateUnapplied = !isAlreadyAppliedOnWeb && (serverVersionNewer || serverBuildNewer);

  const isDesktopApp = Boolean(input.isDesktopApp);

  let reason: UpdateEvaluationSource = null;
  if (isDesktopApp) {
    // Packaged Electron desktop serves static local files; only verified live OTA bundles
    // can update the running desktop code in-place without reinstalling the full package.
    if (hasOtaPackage && (cloudBroadcastUnapplied || (serverUpdateUnapplied && !isAlreadyAppliedOnWeb))) {
      reason = cloudBroadcastUnapplied ? 'cloud_release' : 'server_build';
    }
  } else if (input.hasSwRefresh) {
    reason = 'sw';
  } else if (cloudBroadcastUnapplied && (hasOtaPackage || cloudCode >= serverCode)) {
    reason = 'cloud_release';
  } else if (serverUpdateUnapplied) {
    reason = 'server_build';
  } else if (cloudBroadcastUnapplied) {
    reason = 'cloud_release';
  }

  const hasUpdate = reason !== null;
  const requiresMin =
    hasUpdate && minSupportedVersionCode > 0 && localVersionCode < minSupportedVersionCode;
  const force =
    hasUpdate &&
    (requiresMin ||
      Boolean(useCloudAsPrimary ? cloud?.forceUpdate : server?.forceUpdate));

  return {
    hasUpdate,
    reason,
    forceUpdate: force,
    requiresMinVersionUpdate: requiresMin,
    latestVersionLabel: effectiveVersionLabel,
    latestVersionName: effectiveVersionName,
    latestVersionCode: effectiveVersionCode,
    latestBuildId: effectiveBuildId,
    releaseId: effectiveReleaseId,
    releaseTitle,
    releaseNotes,
    minSupportedVersionCode,
    apkDownloadUrl: isDesktopApp ? '' : apkDownloadUrl,
    apkObjectPath: isDesktopApp ? '' : apkObjectPath,
    apkPackageId: isDesktopApp ? '' : apkPackageId,
    apkSizeBytes: isDesktopApp ? 0 : apkSizeBytes,
    apkSha256: isDesktopApp ? '' : apkSha256,
    apkSha256Short: isDesktopApp ? '' : apkSha256Short,
    signingCertSha256: isDesktopApp ? '' : remoteCert,
    otaPackageId,
    otaDownloadUrl,
    otaSizeBytes,
    otaSha256,
    hasOtaPackage,
    hasApkPackage: isDesktopApp ? false : hasApkPackage,
    iosStoreUrl,
    key: `${isDesktopApp ? 'desktop' : 'web'}:${effectiveVersionCode}:${effectiveBuildId}:${cloudBroadcastUnapplied ? effectiveReleaseId : ''}:${!isDesktopApp && input.hasSwRefresh ? 'sw' : ''}`,
  };
}
