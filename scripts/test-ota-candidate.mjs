import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { resolveConfig } from 'vite';
import { prepareGithubArchive } from '../src/services/githubOta.ts';
import { suggestNextApkVersion } from '../src/utils/appUpdateManifest.ts';
import { installVerifiedOtaArchive } from '../src/services/otaUpdateService.ts';

const meta = JSON.parse(readFileSync('ota-out/latest.json', 'utf8'));
const bytes = new Uint8Array(readFileSync('ota-out/candidate.gz'));
const version = suggestNextApkVersion('3.9.7', 30907);
if (process.env.GITHUB_SHA) assert.equal(meta.commit, process.env.GITHUB_SHA);
const config = { apiKey: 'test-key', projectId: 'vardiya112', authDomain: 'vardiya112.firebaseapp.com' };
const archive = await prepareGithubArchive(meta, bytes, version, config);
// Without real Firebase settings a package would lock every updated device out of sign-in.
for (const bad of [undefined, {}, { ...config, apiKey: '' }, { ...config, projectId: 'demo-vardiya112' }])
  await assert.rejects(prepareGithubArchive(meta, bytes, version, bad), /Firebase ayarları/);
const source = JSON.parse(gunzipSync(bytes));
const published = JSON.parse(gunzipSync(archive));
const bound = 'globalThis.__VARDIYA_FIREBASE_CONFIG__=' + JSON.stringify(config) + ';\n';
assert.deepEqual(published, { ...source, ...version, js: bound + source.js, schemaVersion: 1 });
assert.ok(source.js.includes('__VARDIYA_FIREBASE_CONFIG__'));
await assert.rejects(prepareGithubArchive({ ...meta, buildId: 'wrong' }, bytes, version, config), /kaynak sürümü/);
bytes[0] ^= 1;
await assert.rejects(prepareGithubArchive(meta, bytes, version, config), /SHA-256/);
await assert.rejects(installVerifiedOtaArchive(archive, {
  releaseId: 'test', expectedSha256: '0'.repeat(64),
}), /bütünlük/);
// An APK built in development mode deletes every installed update on launch.
const envDir = mkdtempSync(join(tmpdir(), 'vardiya-env-'));
writeFileSync(join(envDir, '.env'), 'NODE_ENV=development\n');
for (const nodeEnv of ['development', undefined]) {
  delete process.env.VITE_USER_NODE_ENV;
  if (nodeEnv) process.env.NODE_ENV = nodeEnv;
  else delete process.env.NODE_ENV;
  const { isProduction, env } = await resolveConfig({ envDir, logLevel: 'silent' }, 'build');
  assert.deepEqual([isProduction, env.DEV], [true, false]);
}
console.log('OTA candidate, version binding, integrity, install and build mode checks passed');
