import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { build } from 'vite';

const commit =
  process.env.GITHUB_SHA || execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
if (!/^[0-9a-f]{40}$/.test(commit)) throw Error('Geçersiz Git commit kimliği');
const builtAt = new Date().toISOString();
const buildId = 'gh-' + commit;
process.env.VARDIYA_OTA_SINGLE_BUNDLE = '1';
process.env.VARDIYA_BUILD_ID = buildId;
process.env.VARDIYA_BUILT_AT = builtAt;
const result = await build();
const output = (Array.isArray(result) ? result : [result]).flatMap((r) => r.output);
const chunks = output.filter((o) => o.type === 'chunk');
if (chunks.length !== 1 || chunks[0].imports.length || chunks[0].dynamicImports.length) {
  throw Error('OTA paketi bağımsız tek bir JS dosyası olmalı');
}
const js = readFileSync('dist-ota/ota-app.js', 'utf8');
const css = readFileSync('dist-ota/ota-app.css', 'utf8');
if (!js.includes('__VARDIYA_OTA_BOOT_OK__') || !css.trim()) throw Error('Eksik OTA içeriği');
const identity = { schemaVersion: 2, appId: 'com.tufanuysal.vardiya112', commit, buildId, builtAt };
const body = JSON.stringify({ ...identity, js, css });
const bytes = gzipSync(body, { level: 9 });
if (bytes.length > 16 * 1024 * 1024 || Buffer.byteLength(body) > 48 * 1024 * 1024)
  throw Error('OTA boyut sınırı aşıldı');
const manifest = {
  ...identity,
  sizeBytes: bytes.length,
  sha256: createHash('sha256').update(bytes).digest('hex'),
};
mkdirSync('ota-out', { recursive: true });
writeFileSync('ota-out/candidate.gz', bytes);
writeFileSync('ota-out/latest.json', JSON.stringify(manifest, null, 2) + '\n');
console.log(manifest);
