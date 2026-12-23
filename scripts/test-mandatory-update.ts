import assert from 'node:assert/strict';
import { test } from 'node:test';
import { devicesNeedingApk } from '../src/services/githubOta';

const now = Date.UTC(2027, 0, 1);
const device = (over: object) => ({
  platform: 'android' as const, versionCode: 30906, userLabel: 'Ali', online: false, lastSeenAtMs: now - 86400000, ...over,
});

test('Zorunlu güncelleme, paketi kuramayan Android cihaz varken açılmaz', () => {
  assert.equal(devicesNeedingApk([device({})], now).length, 1);
  assert.equal(devicesNeedingApk([device({ lastSeenAtMs: undefined })], now).length, 1);
});

test('Uyumlu, tarayıcı ve uzun süredir kullanılmayan cihazlar engel değildir', () => {
  const list = [device({ versionCode: 30907 }), device({ platform: 'web' }), device({ lastSeenAtMs: now - 61 * 86400000 })];
  assert.deepEqual(devicesNeedingApk(list, now), []);
});
