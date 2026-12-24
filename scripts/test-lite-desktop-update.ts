/** Hafif masaüstü ve AI Studio'nun canlı sekmesi: güncelleme kime önerilir? Sunucuya bağlanmaz. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { isLiteDesktopWindow } from '../src/services/platform/platformService';
import { evaluateReleaseUpdate, type ReleaseComparisonInput } from '../src/utils/appUpdateManifest';
import { isDeviceUpToDate } from '../src/components/updates/DeviceUpdateList';
import { LIVE_SOURCE_TAB_BUILD_ID } from '../src/services/deviceRegistryService';
import type { CloudAppReleaseDoc } from '../src/types';

const release = {
  releaseId: 'gh_40202_x',
  version: 'v4.2.2',
  versionName: '4.2.2',
  versionCode: 40202,
  buildId: 'gh-x',
  otaPackageId: 'ota_x',
  otaSizeBytes: 1000,
  otaSha256: 'a'.repeat(64),
} as CloudAppReleaseDoc;

const liveHost: ReleaseComparisonInput = {
  runtimePlatform: 'web',
  installedAppId: 'com.tufanuysal.vardiya112',
  installedVersionName: 'v3.9.7',
  installedVersionCode: 30907,
  installedBuildId: 'dev-live',
  isDevClient: true,
  cloudRelease: release,
};

function openWindow(search: string, over: Record<string, unknown> = {}) {
  const store = new Map<string, string>();
  const win: Record<string, unknown> = { location: { search } };
  win.self = win;
  win.top = win;
  Object.assign(win, over);
  Object.assign(globalThis, {
    window: win,
    sessionStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) },
  });
}

test('hafif masaüstü yalnız kendi penceresinde tanınır', () => {
  openWindow('?desktop_admin=1');
  assert.equal(isLiteDesktopWindow(), true);
  (globalThis as unknown as { window: { location: { search: string } } }).window.location.search = '';
  assert.equal(isLiteDesktopWindow(), true, 'adresteki işaret düşse de pencere hatırlanır');
  openWindow('');
  assert.equal(isLiteDesktopWindow(), false);
  openWindow('?desktop_admin=1', { top: {} });
  assert.equal(isLiteDesktopWindow(), false, 'AI Studio önizlemesi');
  openWindow('?desktop_admin=1', { vardiyaDesktop: { isDesktop: true } });
  assert.equal(isLiteDesktopWindow(), false, 'tam masaüstü paketi');
});

test('canlı kaynakta güncelleme hafif masaüstüne önerilir, sekmeye önerilmez', () => {
  const lite = evaluateReleaseUpdate(liveHost);
  assert.deepEqual([lite.hasUpdate, lite.latestVersionLabel, lite.hasOtaPackage], [true, 'v4.2.2', true]);
  assert.equal(evaluateReleaseUpdate({ ...liveHost, cannotInstall: true }).hasUpdate, false);
  const withoutPackage = { ...release, otaPackageId: '', otaSizeBytes: 0, otaSha256: '' } as CloudAppReleaseDoc;
  assert.equal(evaluateReleaseUpdate({ ...liveHost, cloudRelease: withoutPackage }).hasUpdate, false);
});

test('paket çalışırken aynı sürüm yeniden önerilmez, yenisi önerilir', () => {
  const running: ReleaseComparisonInput = {
    ...liveHost,
    isDevClient: false,
    installedVersionName: 'v4.2.2',
    installedVersionCode: 40202,
    installedBuildId: 'gh-x',
    appliedReleaseId: 'gh_40202_x',
  };
  assert.equal(evaluateReleaseUpdate(running).hasUpdate, false);
  const next = { ...release, releaseId: 'gh_40203_y', version: 'v4.2.3', versionName: '4.2.3', versionCode: 40203, buildId: 'gh-y' };
  assert.equal(evaluateReleaseUpdate({ ...running, cloudRelease: next as CloudAppReleaseDoc }).hasUpdate, true);
});

test('canlı sekme bekleyen cihaz sayılmaz, eski sürümdeki cihaz sayılır', () => {
  assert.equal(isDeviceUpToDate({ versionCode: 30907, buildId: LIVE_SOURCE_TAB_BUILD_ID }, 40202), true);
  assert.equal(isDeviceUpToDate({ versionCode: 30907, buildId: 'dev-live' }, 40202), false);
  assert.equal(isDeviceUpToDate({ versionCode: 40202, buildId: 'gh-x' }, 40202), true);
});
