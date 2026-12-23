import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { prepareGithubArchive } from '../src/services/githubOta.ts';
import { suggestNextApkVersion } from '../src/utils/appUpdateManifest.ts';
import { installVerifiedOtaArchive } from '../src/services/otaUpdateService.ts';

const meta = JSON.parse(readFileSync('ota-out/latest.json', 'utf8'));
const bytes = new Uint8Array(readFileSync('ota-out/candidate.gz'));
const version = suggestNextApkVersion('3.9.7', 30907);
if (process.env.GITHUB_SHA) assert.equal(meta.commit, process.env.GITHUB_SHA);
const archive = await prepareGithubArchive(meta, bytes, version);
const source = JSON.parse(gunzipSync(bytes));
assert.deepEqual(JSON.parse(gunzipSync(archive)), { ...source, ...version });
await assert.rejects(prepareGithubArchive({ ...meta, buildId: 'wrong' }, bytes, version), /kaynak sürümü/);
bytes[0] ^= 1;
await assert.rejects(prepareGithubArchive(meta, bytes, version), /SHA-256/);
await assert.rejects(installVerifiedOtaArchive(archive, {
  releaseId: 'test', expectedSha256: '0'.repeat(64),
}), /bütünlük/);
console.log('OTA candidate, version binding, integrity and install checks passed');
