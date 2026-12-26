#!/usr/bin/env node
/**
 * Vardiya 112 Android APK Packer & Dual-Scheme (v1 JAR + v2 APK Signing Block) Signer
 *
 * Repacks `apk-release/Vardiya112.apk` with the freshly compiled `dist/` bundle under `assets/www/`,
 * updates `versionCode` & `versionName` inside binary `AndroidManifest.xml`, keeps uncompressed
 * Android resources 4-byte aligned (Android 11+ requirement), signs with BOTH APK Signature Scheme
 * v1 and v2, and cryptographically verifies the resulting APK before replacing `apk-release/Vardiya112.apk`.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const APK_DIR = path.join(ROOT_DIR, 'apk-release');
const APK_PATH = path.join(APK_DIR, 'Vardiya112.apk');
const SIGNING_DIR = path.join(APK_DIR, '.signing');
const KEY_PATH = path.join(SIGNING_DIR, 'vardiya112-release.key');
const CERT_PATH = path.join(SIGNING_DIR, 'vardiya112-release.crt');

// Depoda tutulan derlenmiş kabuk; kaynağı android-shell/src, derleyicisi android-shell/build.sh.
const PREBUILT_SHELL_DIR = path.join(ROOT_DIR, 'android-shell', 'prebuilt');
const RELEASE_META_PATH = path.join(APK_DIR, 'Vardiya112.release.json');
const ANDROID_APPLICATION_ID = 'com.tufanuysal.vardiya112';
const ANDROID_APK_MIME_TYPE = 'application/vnd.android.package-archive';

const UNCOMPRESSED_ALIGNED_NAMES = new Set([
  'resources.arsc',
  'res/mipmap-hdpi-v4/ic_launcher.png',
  'res/mipmap-xxxhdpi-v4/ic_launcher.png',
]);

// ============================================================================
// 1. CRC32 TABLE (Standard IEEE 802.3)
// ============================================================================
const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[i] = c >>> 0;
}

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

// ============================================================================
// 2. ZIP READER (Reads template shell entries from existing Vardiya112.apk)
// ============================================================================
function readZipEntries(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('Invalid ZIP: EOCD not found');

  const cdEntries = buf.readUInt16LE(eocd + 10);
  const cdOffset = buf.readUInt32LE(eocd + 16);
  const entries = new Map();
  let pos = cdOffset;

  for (let i = 0; i < cdEntries; i++) {
    if (buf.readUInt32LE(pos) !== 0x02014b50) {
      throw new Error(`Invalid ZIP central directory header at ${pos}`);
    }
    const method = buf.readUInt16LE(pos + 10);
    const compSize = buf.readUInt32LE(pos + 20);
    const nameLen = buf.readUInt16LE(pos + 28);
    const extraLen = buf.readUInt16LE(pos + 30);
    const commentLen = buf.readUInt16LE(pos + 32);
    const localOff = buf.readUInt32LE(pos + 42);
    const name = buf.subarray(pos + 46, pos + 46 + nameLen).toString('utf8');

    const lNameLen = buf.readUInt16LE(localOff + 26);
    const lExtraLen = buf.readUInt16LE(localOff + 28);
    const dataStart = localOff + 30 + lNameLen + lExtraLen;
    const raw = buf.subarray(dataStart, dataStart + compSize);
    const data = method === 8 ? zlib.inflateRawSync(raw) : Buffer.from(raw);

    entries.set(name, { name, method, data });
    pos += 46 + nameLen + extraLen + commentLen;
  }

  return entries;
}

// ============================================================================
// 3. BINARY AndroidManifest.xml PATCHER (Updates versionCode & versionName)
// ============================================================================
export function parseVersionInfoFromManifest(meta) {
  const rawLabel = String(meta?.versionName || meta?.version || 'v3.9.5')
    .replace(/^v/i, '')
    .trim();
  const parts = rawLabel.split('.').map((p) => {
    const n = Number.parseInt(p, 10);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  });
  const major = parts[0] || 3;
  const minor = parts[1] ?? 9;
  const patch = parts[2] ?? 5;
  const parsedCode = Number(meta?.versionCode);
  const versionCode =
    Number.isInteger(parsedCode) && parsedCode > 0
      ? parsedCode
      : major * 10000 + minor * 100 + patch;
  const versionName = `${major}.${minor}.${patch}`;
  const versionName5 = versionName.slice(0, 5).padEnd(5, '0');
  return { meta, versionCode, versionName, versionName5 };
}

function parseVersionInfoFromDist() {
  const manifestPath = path.join(DIST_DIR, 'app-version.json');
  if (!fs.existsSync(manifestPath)) {
    throw new Error('dist/app-version.json not found — run `npm run build` first.');
  }
  const meta = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  return parseVersionInfoFromManifest(meta);
}

export function patchBinaryAndroidManifest(axmlBuf, targetVersionCode, targetVersionName) {
  const out = Buffer.from(axmlBuf);
  const spSize = out.readUInt32LE(12);
  const strCount = out.readUInt32LE(16);
  const flags = out.readUInt32LE(24);
  const stringsStart = 8 + out.readUInt32LE(28);
  const isUtf8 = (flags & 0x100) !== 0;
  if (isUtf8) {
    throw new Error('Unexpected UTF-8 AXML string pool');
  }

  const strings = [];
  for (let s = 0; s < strCount; s++) {
    const off = stringsStart + out.readUInt32LE(36 + s * 4);
    const len = out.readUInt16LE(off);
    const val = out.subarray(off + 2, off + 2 + len * 2).toString('utf16le');
    strings.push({ idx: s, off, len, val });
  }

  let patchedCode = false;
  let patchedName = false;
  let cpos = 8 + spSize;
  while (cpos < out.length) {
    const ctype = out.readUInt16LE(cpos);
    const csize = out.readUInt32LE(cpos + 4);
    if (csize <= 0) break;
    if (ctype === 0x0102) {
      const nameIdx = out.readUInt32LE(cpos + 20);
      const attrCount = out.readUInt16LE(cpos + 28);
      if (strings[nameIdx]?.val === 'manifest') {
        for (let a = 0; a < attrCount; a++) {
          const aoff = cpos + 36 + a * 20;
          const attrName = strings[out.readUInt32LE(aoff + 4)]?.val;
          if (attrName === 'versionCode') {
            out.writeUInt32LE(targetVersionCode, aoff + 16);
            patchedCode = true;
          } else if (attrName === 'versionName') {
            const strIdx = out.readInt32LE(aoff + 8);
            const strEntry = strings[strIdx];
            // Metin yerinde değişir: kabuktaki yer tutucu uzunsa kalan kısım boş bırakılır.
            const fitted = strEntry ? targetVersionName.slice(0, strEntry.len) : '';
            if (strEntry && fitted) {
              out.writeUInt16LE(fitted.length, strEntry.off);
              Buffer.from(`${fitted}\0`, 'utf16le').copy(out, strEntry.off + 2);
              patchedName = true;
            }
          }
        }
      }
    }
    cpos += csize;
  }

  if (!patchedCode || !patchedName) {
    throw new Error(
      `Failed to patch AndroidManifest.xml (versionCode=${patchedCode}, versionName=${patchedName})`
    );
  }
  return out;
}

// ============================================================================
// 4. SIGNING KEYPAIR (Persistent local RSA-2048 X.509 cert outside webroot)
// ============================================================================
function normalizePemEnvValue(raw, pemLabel) {
  const trimmed = (raw || '').trim().replace(/^["']|["']$/g, '');
  if (!trimmed) return '';
  if (trimmed.includes('-----BEGIN ')) {
    const withNewlines = trimmed.replace(/\\r?\\n/g, '\n').replace(/\r\n/g, '\n');
    if (withNewlines.includes('\n')) {
      return withNewlines;
    }
    const match = withNewlines.match(/(-----BEGIN [A-Z0-9 ]+-----)([\s\S]+?)(-----END [A-Z0-9 ]+-----)/);
    if (match) {
      const body = match[2].replace(/\s+/g, '');
      const wrapped = body.match(/.{1,64}/g)?.join('\n') || body;
      return `${match[1]}\n${wrapped}\n${match[3]}`;
    }
    return withNewlines;
  }
  // Check if entire PEM (with headers) was base64-encoded
  const compact = trimmed.replace(/\s+/g, '');
  try {
    const decoded = Buffer.from(compact, 'base64').toString('utf8').trim();
    if (decoded.includes('-----BEGIN ')) {
      return normalizePemEnvValue(decoded, pemLabel);
    }
  } catch {
    // ignore
  }
  // Otherwise treat as raw base64 DER body (e.g. copied without BEGIN/END headers)
  if (/^[A-Za-z0-9+/=]+$/.test(compact) && compact.length > 100) {
    const wrapped = compact.match(/.{1,64}/g)?.join('\n') || compact;
    return `-----BEGIN ${pemLabel}-----\n${wrapped}\n-----END ${pemLabel}-----`;
  }
  return trimmed;
}

function readSigningEnvSecret(varName) {
  if (process.env[varName]) return process.env[varName];
  try {
    const pidFile = '/app/.dev.pid';
    if (!fs.existsSync(pidFile)) return '';
    const pid = fs.readFileSync(pidFile, 'utf8').trim();
    if (!/^\d+$/.test(pid)) return '';
    const envRaw = fs.readFileSync(`/proc/${pid}/environ`, 'utf8');
    const prefix = `${varName}=`;
    for (const entry of envRaw.split('\0')) {
      if (entry.startsWith(prefix)) {
        return entry.slice(prefix.length);
      }
    }
  } catch {
    // ignore if unavailable outside Linux container
  }
  return '';
}

function extractExistingApkCertSha256(apkBuf) {
  try {
    let eocdOff = -1;
    for (let i = apkBuf.length - 22; i >= Math.max(0, apkBuf.length - 65557); i--) {
      if (apkBuf.readUInt32LE(i) === 0x06054b50) {
        eocdOff = i;
        break;
      }
    }
    if (eocdOff < 0) return null;
    const cdOff = apkBuf.readUInt32LE(eocdOff + 16);
    if (cdOff < 32) return null;
    const magic = apkBuf.subarray(cdOff - 16, cdOff);
    if (!magic.equals(Buffer.from('APK Sig Block 42', 'ascii'))) return null;

    const blockSizeAfter = Number(apkBuf.readBigUInt64LE(cdOff - 24));
    const blockStart = cdOff - blockSizeAfter - 8;
    if (blockStart < 0) return null;

    let p = blockStart + 8;
    const pairsEnd = cdOff - 24;
    let v2Val = null;
    while (p < pairsEnd) {
      const pairLen = Number(apkBuf.readBigUInt64LE(p));
      const pairId = apkBuf.readUInt32LE(p + 8);
      if (pairId === 0x7109871a) {
        v2Val = apkBuf.subarray(p + 12, p + 8 + pairLen);
        break;
      }
      p += 8 + pairLen;
    }
    if (!v2Val || v2Val.length < 16) return null;

    const signerLen = v2Val.readUInt32LE(4);
    const signerBuf = v2Val.subarray(8, 8 + signerLen);
    const signedDataLen = signerBuf.readUInt32LE(0);
    const signedData = signerBuf.subarray(4, 4 + signedDataLen);

    // signedData = lengthPrefixed(digests) + lengthPrefixed(certs) + lengthPrefixed(attrs)
    const digestsLen = signedData.readUInt32LE(0);
    const certsOff = 4 + digestsLen;
    const certsSeqLen = signedData.readUInt32LE(certsOff);
    if (certsSeqLen <= 4) return null;
    const firstCertLen = signedData.readUInt32LE(certsOff + 4);
    const firstCertDer = signedData.subarray(certsOff + 8, certsOff + 8 + firstCertLen);
    const x509 = new crypto.X509Certificate(firstCertDer);
    return x509.fingerprint256;
  } catch {
    return null;
  }
}

/** Dağıtılan APK'nın imza sertifikası. src/utils/appUpdateManifest.ts içindeki değerle aynıdır. */
export const RELEASE_CERT_FINGERPRINT =
  'CED51ECADE425932C0210E328D9224D0816556CA958B1E9C5384958FA3D50AE2'.match(/../g).join(':');

function ensureSigningCredentials(expectedCertSha256) {
  fs.mkdirSync(SIGNING_DIR, { recursive: true });
  const envKeyPem = normalizePemEnvValue(
    readSigningEnvSecret('APK_SIGNING_KEY_PEM'),
    'PRIVATE KEY'
  );
  const envCertPem = normalizePemEnvValue(
    readSigningEnvSecret('APK_SIGNING_CERT_PEM'),
    'CERTIFICATE'
  );
  const allowNewKey = process.argv.includes('--allow-new-key');

  if (envKeyPem && envCertPem) {
    fs.writeFileSync(KEY_PATH, envKeyPem + '\n', { mode: 0o600 });
    fs.writeFileSync(CERT_PATH, envCertPem + '\n');
  } else if (!fs.existsSync(KEY_PATH) || !fs.existsSync(CERT_PATH)) {
    if (expectedCertSha256 && !allowNewKey) {
      throw new Error(
        `Signing key missing (${KEY_PATH}). Refusing to generate a new keypair because the existing APK is signed with ${expectedCertSha256}. Restore apk-release/.signing/ or set APK_SIGNING_KEY_PEM & APK_SIGNING_CERT_PEM (or pass --allow-new-key to intentionally rotate).`
      );
    }
    execFileSync(
      'openssl',
      [
        'req',
        '-x509',
        '-newkey',
        'rsa:2048',
        '-nodes',
        '-keyout',
        KEY_PATH,
        '-out',
        CERT_PATH,
        '-days',
        '9125',
        '-sha256',
        '-subj',
        '/CN=Vardiya 112/O=Vardiya 112/C=TR',
      ],
      { stdio: 'pipe' }
    );
    fs.chmodSync(KEY_PATH, 0o600);
  }

  const keyPem = fs.readFileSync(KEY_PATH, 'utf8');
  const certPem = fs.readFileSync(CERT_PATH, 'utf8');
  const x509 = new crypto.X509Certificate(certPem);
  const certDer = x509.raw;
  const certSha256 = x509.fingerprint256;

  if (expectedCertSha256 && !allowNewKey && certSha256 !== expectedCertSha256) {
    throw new Error(
      `APK signing certificate mismatch! Existing APK uses ${expectedCertSha256}, but active key uses ${certSha256}. Refusing to overwrite Vardiya112.apk to avoid Android signature conflicts.`
    );
  }

  const spkiDer = crypto.createPublicKey(certPem).export({ type: 'spki', format: 'der' });
  return { keyPem, certPem, certDer, certSha256, spkiDer };
}

// ============================================================================
// 5. APK SIGNATURE SCHEME V1 (MANIFEST.MF, CERT.SF, CERT.RSA)
// ============================================================================
function wrapManifestLine(line) {
  const buf = Buffer.from(line, 'utf8');
  if (buf.length <= 70) return line + '\r\n';
  let out = '';
  let offset = 0;
  let maxBytes = 70;
  while (offset < buf.length) {
    let end = Math.min(offset + maxBytes, buf.length);
    // Avoid splitting UTF-8 multi-byte sequence
    while (end < buf.length && (buf[end] & 0xc0) === 0x80) {
      end--;
    }
    const chunk = buf.subarray(offset, end).toString('utf8');
    out += (offset === 0 ? '' : ' ') + chunk + '\r\n';
    offset = end;
    maxBytes = 69;
  }
  return out;
}

function buildV1SignatureFiles(payloadEntries) {
  const manifestHeader = 'Manifest-Version: 1.0\r\nCreated-By: Vardiya112-Builder\r\n\r\n';
  const manifestSections = [];
  const sfSections = [];

  for (const entry of payloadEntries) {
    const sha256B64 = crypto.createHash('sha256').update(entry.data).digest('base64');
    const section =
      wrapManifestLine(`Name: ${entry.name}`) +
      wrapManifestLine(`SHA-256-Digest: ${sha256B64}`) +
      '\r\n';
    manifestSections.push(section);

    const sectionDigest = crypto.createHash('sha256').update(section, 'utf8').digest('base64');
    const sfSection =
      wrapManifestLine(`Name: ${entry.name}`) +
      wrapManifestLine(`SHA-256-Digest: ${sectionDigest}`) +
      '\r\n';
    sfSections.push(sfSection);
  }

  const manifestText = manifestHeader + manifestSections.join('');
  const manifestBuf = Buffer.from(manifestText, 'utf8');
  const manifestDigest = crypto.createHash('sha256').update(manifestBuf).digest('base64');

  const sfText =
    'Signature-Version: 1.0\r\n' +
    'Created-By: Vardiya112-Builder\r\n' +
    `SHA-256-Digest-Manifest: ${manifestDigest}\r\n` +
    'X-Android-APK-Signed: 2\r\n' +
    '\r\n' +
    sfSections.join('');
  const sfBuf = Buffer.from(sfText, 'utf8');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vardiya-apk-v1-'));
  try {
    const sfTmp = path.join(tmpDir, 'CERT.SF');
    const rsaTmp = path.join(tmpDir, 'CERT.RSA');
    fs.writeFileSync(sfTmp, sfBuf);

    // Detached PKCS#7 SignedData (DER) with SHA-256 and -noattr (standard JAR/APK v1 signature)
    execFileSync(
      'openssl',
      [
        'cms',
        '-sign',
        '-binary',
        '-in',
        sfTmp,
        '-signer',
        CERT_PATH,
        '-inkey',
        KEY_PATH,
        '-outform',
        'DER',
        '-out',
        rsaTmp,
        '-md',
        'sha256',
        '-noattr',
      ],
      { stdio: 'pipe' }
    );
    const rsaBuf = fs.readFileSync(rsaTmp);
    return [
      { name: 'META-INF/MANIFEST.MF', data: manifestBuf, store: false },
      { name: 'META-INF/CERT.SF', data: sfBuf, store: false },
      { name: 'META-INF/CERT.RSA', data: rsaBuf, store: false },
    ];
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

// ============================================================================
// 6. ZIPALIGNED ZIP BUILDER (4-byte alignment on uncompressed entries)
// ============================================================================
function buildZipArchive(entries) {
  const localParts = [];
  const cdParts = [];
  let offset = 0;

  // Deterministic DOS timestamp (2026-12-06 12:00:00)
  const dosTime = (12 << 11) | (0 << 5) | 0;
  const dosDate = ((2026 - 1980) << 9) | (12 << 5) | 6;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const uncompressed = entry.data;
    const isStore = Boolean(entry.store);
    const compressed = isStore
      ? uncompressed
      : zlib.deflateRawSync(uncompressed, { level: 9 });
    const method = isStore ? 0 : 8;
    const crc = crc32(uncompressed);

    // 4-byte align uncompressed file data (mandatory for resources.arsc on Android 11+)
    let extraLen = 0;
    if (isStore) {
      const dataPosWithoutExtra = offset + 30 + nameBuf.length;
      const rem = dataPosWithoutExtra % 4;
      extraLen = rem === 0 ? 0 : 4 - rem;
    }
    const extraBuf = Buffer.alloc(extraLen, 0);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4); // version needed
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(uncompressed.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(extraBuf.length, 28);

    localParts.push(localHeader, nameBuf, extraBuf, compressed);

    const cdHeader = Buffer.alloc(46);
    cdHeader.writeUInt32LE(0x02014b50, 0);
    cdHeader.writeUInt16LE(20, 4); // version made by
    cdHeader.writeUInt16LE(20, 6); // version needed
    cdHeader.writeUInt16LE(0x0800, 8); // UTF-8 filename flag
    cdHeader.writeUInt16LE(method, 10);
    cdHeader.writeUInt16LE(dosTime, 12);
    cdHeader.writeUInt16LE(dosDate, 14);
    cdHeader.writeUInt32LE(crc, 16);
    cdHeader.writeUInt32LE(compressed.length, 20);
    cdHeader.writeUInt32LE(uncompressed.length, 24);
    cdHeader.writeUInt16LE(nameBuf.length, 28);
    cdHeader.writeUInt16LE(0, 30); // extra len in CD
    cdHeader.writeUInt16LE(0, 32); // comment len
    cdHeader.writeUInt16LE(0, 34); // disk number
    cdHeader.writeUInt16LE(0, 36); // internal attrs
    cdHeader.writeUInt32LE(0, 38); // external attrs
    cdHeader.writeUInt32LE(offset, 42);

    cdParts.push(cdHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + extraBuf.length + compressed.length;
  }

  const section1 = Buffer.concat(localParts);
  const section3 = Buffer.concat(cdParts);

  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(section3.length, 12);
  eocd.writeUInt32LE(section1.length, 16);
  eocd.writeUInt16LE(0, 20);

  return { section1, section3, eocd };
}

// ============================================================================
// 7. APK SIGNATURE SCHEME V2 (APK Sig Block 42, ID 0x7109871a, RSA-SHA256 0x0103)
// ============================================================================
const ONE_MB = 1024 * 1024;
const APK_SIG_SCHEME_V2_BLOCK_ID = 0x7109871a;
const SIG_ALG_RSA_PKCS1_V1_5_SHA256 = 0x0103;
const APK_SIG_BLOCK_MAGIC = Buffer.from('APK Sig Block 42', 'ascii');

function lengthPrefixed(buf) {
  const len = Buffer.alloc(4);
  len.writeUInt32LE(buf.length, 0);
  return Buffer.concat([len, buf]);
}

function computeApkV2Digest(section1, section3, eocdWithBlockOffset) {
  const sections = [section1, section3, eocdWithBlockOffset];
  const chunkDigests = [];

  for (const sec of sections) {
    let off = 0;
    while (off < sec.length) {
      const chunkLen = Math.min(ONE_MB, sec.length - off);
      const chunk = sec.subarray(off, off + chunkLen);
      const prefix = Buffer.alloc(5);
      prefix[0] = 0xa5;
      prefix.writeUInt32LE(chunkLen, 1);
      const digest = crypto.createHash('sha256').update(prefix).update(chunk).digest();
      chunkDigests.push(digest);
      off += chunkLen;
    }
  }

  const topPrefix = Buffer.alloc(5);
  topPrefix[0] = 0x5a;
  topPrefix.writeUInt32LE(chunkDigests.length, 1);
  const topHash = crypto.createHash('sha256').update(topPrefix);
  for (const d of chunkDigests) {
    topHash.update(d);
  }
  return topHash.digest();
}

function signApkV2(section1, section3, eocd, creds) {
  // In v2 digest computation, EOCD's cdOffset points to start of APK Signing Block (= section1.length)
  const eocdForDigest = Buffer.from(eocd);
  eocdForDigest.writeUInt32LE(section1.length, 16);

  const contentDigest = computeApkV2Digest(section1, section3, eocdForDigest);

  // digests: sequence of (algId, digest)
  const algBuf = Buffer.alloc(4);
  algBuf.writeUInt32LE(SIG_ALG_RSA_PKCS1_V1_5_SHA256, 0);
  const digestEntry = lengthPrefixed(Buffer.concat([algBuf, lengthPrefixed(contentDigest)]));
  const digestsSeq = lengthPrefixed(digestEntry);

  // certificates: sequence of X.509 DER
  const certsSeq = lengthPrefixed(lengthPrefixed(creds.certDer));

  // additionalAttributes: empty sequence
  const attrsSeq = lengthPrefixed(Buffer.alloc(0));

  // signedData
  const signedData = Buffer.concat([digestsSeq, certsSeq, attrsSeq]);

  // RSA PKCS#1 v1.5 SHA-256 signature over signedData
  const rsaSig = crypto.sign('sha256', signedData, creds.keyPem);
  const sigEntry = lengthPrefixed(Buffer.concat([algBuf, lengthPrefixed(rsaSig)]));
  const signaturesSeq = lengthPrefixed(sigEntry);

  const signer = Buffer.concat([
    lengthPrefixed(signedData),
    signaturesSeq,
    lengthPrefixed(creds.spkiDer),
  ]);
  const signersSeq = lengthPrefixed(lengthPrefixed(signer));

  // ID-value pair: uint64LE(4 + value.length) + uint32LE(id) + value
  const pairLenBuf = Buffer.alloc(8);
  pairLenBuf.writeBigUInt64LE(BigInt(4 + signersSeq.length), 0);
  const pairIdBuf = Buffer.alloc(4);
  pairIdBuf.writeUInt32LE(APK_SIG_SCHEME_V2_BLOCK_ID, 0);
  const v2Pair = Buffer.concat([pairLenBuf, pairIdBuf, signersSeq]);

  // APK Signing Block: uint64LE(size) + pairs + uint64LE(size) + "APK Sig Block 42"
  // Keep block aligned to 4096 bytes for clean memory mapping (optional padding pair 0x42726577)
  const baseBlockSize = 8 + v2Pair.length + 8 + 16;
  const paddedTotal = Math.ceil(baseBlockSize / 4096) * 4096;
  const padDiff = paddedTotal - baseBlockSize;
  let pairsBuf = v2Pair;
  if (padDiff >= 12) {
    const padValLen = padDiff - 12;
    const padPairLen = Buffer.alloc(8);
    padPairLen.writeBigUInt64LE(BigInt(4 + padValLen), 0);
    const padPairId = Buffer.alloc(4);
    padPairId.writeUInt32LE(0x42726577, 0); // VERITY_PADDING_BLOCK_ID
    pairsBuf = Buffer.concat([v2Pair, padPairLen, padPairId, Buffer.alloc(padValLen, 0)]);
  }

  const sizeOfBlockExcludingFirst8 = BigInt(pairsBuf.length + 8 + 16);
  const sizeBuf = Buffer.alloc(8);
  sizeBuf.writeBigUInt64LE(sizeOfBlockExcludingFirst8, 0);

  const signingBlock = Buffer.concat([sizeBuf, pairsBuf, sizeBuf, APK_SIG_BLOCK_MAGIC]);

  // Update final EOCD cdOffset to point past the inserted APK Signing Block
  const finalEocd = Buffer.from(eocd);
  finalEocd.writeUInt32LE(section1.length + signingBlock.length, 16);

  return Buffer.concat([section1, signingBlock, section3, finalEocd]);
}

// ============================================================================
// 8. SELF-VERIFICATION (Verifies ZIP, alignment, v1 CMS sig, and v2 RSA sig)
// ============================================================================
function verifyBuiltApk(apkBuf, expectedVersion, expectedBuildId) {
  let eocdOff = -1;
  for (let i = apkBuf.length - 22; i >= Math.max(0, apkBuf.length - 65557); i--) {
    if (apkBuf.readUInt32LE(i) === 0x06054b50) {
      eocdOff = i;
      break;
    }
  }
  if (eocdOff < 0) throw new Error('Verify failed: EOCD missing');
  const cdOff = apkBuf.readUInt32LE(eocdOff + 16);

  // 1. Check v2 magic right before Central Directory
  const magic = apkBuf.subarray(cdOff - 16, cdOff);
  if (!magic.equals(APK_SIG_BLOCK_MAGIC)) {
    throw new Error('Verify failed: APK Sig Block 42 magic missing');
  }
  const blockSizeAfter = Number(apkBuf.readBigUInt64LE(cdOff - 24));
  const blockStart = cdOff - blockSizeAfter - 8;
  const blockSizeBefore = Number(apkBuf.readBigUInt64LE(blockStart));
  if (blockSizeBefore !== blockSizeAfter) {
    throw new Error('Verify failed: APK Signing Block size mismatch');
  }

  // 2. Parse v2 signer block and verify digest + RSA signature
  let p = blockStart + 8;
  const pairsEnd = cdOff - 24;
  let v2Val = null;
  while (p < pairsEnd) {
    const pairLen = Number(apkBuf.readBigUInt64LE(p));
    const pairId = apkBuf.readUInt32LE(p + 8);
    if (pairId === APK_SIG_SCHEME_V2_BLOCK_ID) {
      v2Val = apkBuf.subarray(p + 12, p + 8 + pairLen);
      break;
    }
    p += 8 + pairLen;
  }
  if (!v2Val) throw new Error('Verify failed: v2 signature pair missing');

  const signersLen = v2Val.readUInt32LE(0);
  const signerLen = v2Val.readUInt32LE(4);
  const signerBuf = v2Val.subarray(8, 8 + signerLen);
  if (signersLen <= 0 || signerBuf.length !== signerLen) {
    throw new Error('Verify failed: invalid v2 signer framing');
  }

  let sp = 0;
  const signedDataLen = signerBuf.readUInt32LE(sp);
  sp += 4;
  const signedData = signerBuf.subarray(sp, sp + signedDataLen);
  sp += signedDataLen;

  const sigsLen = signerBuf.readUInt32LE(sp);
  sp += 4;
  const sigsBuf = signerBuf.subarray(sp, sp + sigsLen);
  sp += sigsLen;

  const pubKeyLen = signerBuf.readUInt32LE(sp);
  sp += 4;
  const pubKeyDer = signerBuf.subarray(sp, sp + pubKeyLen);

  // Extract first digest from signedData
  const digestsSeqLen = signedData.readUInt32LE(0);
  const digestEntryLen = signedData.readUInt32LE(4);
  const digestAlg = signedData.readUInt32LE(8);
  const digestLen = signedData.readUInt32LE(12);
  const embeddedDigest = signedData.subarray(16, 16 + digestLen);
  if (digestsSeqLen <= 0 || digestEntryLen <= 0 || digestAlg !== SIG_ALG_RSA_PKCS1_V1_5_SHA256) {
    throw new Error('Verify failed: unexpected v2 digest algorithm');
  }

  // Recompute v2 digest over sections 1, 3, 4
  const sec1 = apkBuf.subarray(0, blockStart);
  const sec3 = apkBuf.subarray(cdOff, eocdOff);
  const sec4 = Buffer.from(apkBuf.subarray(eocdOff));
  sec4.writeUInt32LE(blockStart, 16);
  const recomputedDigest = computeApkV2Digest(sec1, sec3, sec4);
  if (!recomputedDigest.equals(embeddedDigest)) {
    throw new Error('Verify failed: v2 SHA-256 digest mismatch');
  }

  // Verify RSA signature over signedData
  const sigEntryLen = sigsBuf.readUInt32LE(0);
  const sigAlg = sigsBuf.readUInt32LE(4);
  const sigLen = sigsBuf.readUInt32LE(8);
  const sigBytes = sigsBuf.subarray(12, 12 + sigLen);
  if (sigEntryLen <= 0 || sigAlg !== SIG_ALG_RSA_PKCS1_V1_5_SHA256) {
    throw new Error('Verify failed: unexpected v2 signature algorithm');
  }
  const pubKeyObj = crypto.createPublicKey({ key: pubKeyDer, format: 'der', type: 'spki' });
  const v2Valid = crypto.verify('sha256', signedData, pubKeyObj, sigBytes);
  if (!v2Valid) {
    throw new Error('Verify failed: v2 RSA cryptographic signature verification failed');
  }

  // 3. Verify v1 CMS signature with OpenSSL + check assets/www/app-version.json
  const entries = readZipEntries(apkBuf);
  const certSf = entries.get('META-INF/CERT.SF')?.data;
  const certRsa = entries.get('META-INF/CERT.RSA')?.data;
  const appVerRaw = entries.get('assets/www/app-version.json')?.data;
  if (!certSf || !certRsa || !appVerRaw) {
    throw new Error('Verify failed: missing CERT.SF, CERT.RSA, or assets/www/app-version.json');
  }
  const appVer = JSON.parse(appVerRaw.toString('utf8'));
  if (appVer.version !== expectedVersion || appVer.buildId !== expectedBuildId) {
    throw new Error(
      `Verify failed: embedded app-version.json mismatch (${appVer.version}/${appVer.buildId})`
    );
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vardiya-apk-verify-'));
  try {
    const sfPath = path.join(tmpDir, 'CERT.SF');
    const rsaPath = path.join(tmpDir, 'CERT.RSA');
    fs.writeFileSync(sfPath, certSf);
    fs.writeFileSync(rsaPath, certRsa);
    execFileSync(
      'openssl',
      ['cms', '-verify', '-binary', '-inform', 'DER', '-in', rsaPath, '-content', sfPath, '-noverify'],
      { stdio: 'pipe' }
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  // 4. Verify 4-byte alignment of resources.arsc
  const cdCount = apkBuf.readUInt16LE(eocdOff + 10);
  let pos = cdOff;
  for (let i = 0; i < cdCount; i++) {
    const nameLen = apkBuf.readUInt16LE(pos + 28);
    const extraLen = apkBuf.readUInt16LE(pos + 30);
    const commentLen = apkBuf.readUInt16LE(pos + 32);
    const localOff = apkBuf.readUInt32LE(pos + 42);
    const name = apkBuf.subarray(pos + 46, pos + 46 + nameLen).toString('utf8');
    if (UNCOMPRESSED_ALIGNED_NAMES.has(name)) {
      const lNameLen = apkBuf.readUInt16LE(localOff + 26);
      const lExtraLen = apkBuf.readUInt16LE(localOff + 28);
      const dataStart = localOff + 30 + lNameLen + lExtraLen;
      if (dataStart % 4 !== 0) {
        throw new Error(`Verify failed: ${name} is not 4-byte aligned (offset=${dataStart})`);
      }
    }
    pos += 46 + nameLen + extraLen + commentLen;
  }
}

// ============================================================================
// 9. WALK dist/ RECURSIVELY & RUN PACKER
// ============================================================================
function walkDirFiles(baseDir, currentDir = baseDir) {
  const results = [];
  const items = fs.readdirSync(currentDir, { withFileTypes: true });
  items.sort((a, b) => a.name.localeCompare(b.name));
  for (const item of items) {
    const abs = path.join(currentDir, item.name);
    const rel = path.relative(baseDir, abs).split(path.sep).join('/');
    if (rel === 'assets/aistudio' || rel.startsWith('assets/aistudio/')) {
      continue;
    }
    if (item.isDirectory()) {
      results.push(...walkDirFiles(baseDir, abs));
    } else if (item.isFile()) {
      results.push({ rel, abs });
    }
  }
  return results;
}

export function assertVersionCodeNotDowngraded(
  nextVersionCode,
  previousReleaseMeta,
  allowDowngrade = false
) {
  const prevCode = Number(previousReleaseMeta?.versionCode || 0);
  if (!Number.isInteger(nextVersionCode) || nextVersionCode <= 0) {
    throw new Error(`Invalid APK versionCode: ${nextVersionCode}`);
  }
  if (prevCode > 0 && nextVersionCode < prevCode && !allowDowngrade) {
    throw new Error(
      `APK versionCode downgrade blocked (${nextVersionCode} < ${prevCode}). Increment version before building or pass --allow-downgrade explicitly.`
    );
  }
  if (prevCode > 0 && nextVersionCode === prevCode) {
    console.warn(
      `[Vardiya112 APK] Notice: rebuilding APK with the same versionCode=${nextVersionCode}. Public release requires incrementing versionCode.`
    );
  }
}

export function createApkReleaseMetadata({
  apkBuffer,
  meta,
  versionCode,
  versionName,
  certSha256Fingerprint,
  fileName = 'Vardiya112.apk',
  appId = ANDROID_APPLICATION_ID,
}) {
  const sha256 = crypto.createHash('sha256').update(apkBuffer).digest('hex');
  const signingCertSha256 = String(certSha256Fingerprint || '')
    .replace(/:/g, '')
    .trim()
    .toUpperCase();
  return {
    schemaVersion: 2,
    appId,
    version: String(meta?.version || `v${versionName}`),
    versionName,
    versionCode,
    buildId: String(meta?.buildId || ''),
    builtAt: String(meta?.builtAt || new Date().toISOString()),
    fileName,
    contentType: ANDROID_APK_MIME_TYPE,
    sizeBytes: apkBuffer.length,
    sha256,
    sha256Short: sha256.slice(0, 12),
    signingCertSha256,
    signingCertFingerprint: certSha256Fingerprint,
    v1SignatureValid: true,
    v2SignatureValid: true,
    nativeRebuildNote:
      'Native Java/AndroidManifest değişiklikleri için Gradle build gerekir; build-apk.mjs mevcut native shell ile dist/assets/www paketini günceller.',
  };
}

const REQUIRED_SHELL_NAMES = [
  'AndroidManifest.xml',
  'res/mipmap-hdpi-v4/ic_launcher.png',
  'res/mipmap-xxxhdpi-v4/ic_launcher.png',
  'resources.arsc',
  'classes.dex',
];

export function readShellEntries(templateEntries, prebuiltDir = PREBUILT_SHELL_DIR) {
  if (fs.existsSync(path.join(prebuiltDir, 'classes.dex'))) {
    const entries = walkDirFiles(prebuiltDir).map(({ rel, abs }) => ({
      name: rel,
      data: fs.readFileSync(abs),
    }));
    for (const name of REQUIRED_SHELL_NAMES) {
      if (!entries.some((entry) => entry.name === name)) {
        throw new Error(`Missing required shell file: ${path.join(prebuiltDir, name)}`);
      }
    }
    return entries;
  }
  return REQUIRED_SHELL_NAMES.map((name) => {
    const entry = templateEntries.get(name);
    if (!entry) throw new Error(`Missing required template shell entry: ${name}`);
    return { name, data: entry.data };
  });
}

function main() {
  if (!fs.existsSync(DIST_DIR)) {
    throw new Error(`dist/ not found — run \`npm run build\` first.`);
  }

  const { meta, versionCode, versionName, versionName5 } = parseVersionInfoFromDist();
  if (fs.existsSync(RELEASE_META_PATH)) {
    try {
      const previousMeta = JSON.parse(fs.readFileSync(RELEASE_META_PATH, 'utf8'));
      assertVersionCodeNotDowngraded(
        versionCode,
        previousMeta,
        process.argv.includes('--allow-downgrade')
      );
    } catch (err) {
      if (err instanceof SyntaxError) {
        console.warn('[Vardiya112 APK] Ignoring malformed existing Vardiya112.release.json');
      } else {
        throw err;
      }
    }
  }

  // Eski APK isteğe bağlıdır: yalnızca depodaki kabuk yoksa gerekir.
  const templateBuf = fs.existsSync(APK_PATH) ? fs.readFileSync(APK_PATH) : null;
  const templateEntries = templateBuf ? readZipEntries(templateBuf) : new Map();

  // Android kabuğu (izinler, kamera, alarm) depodaki android-shell/prebuilt klasöründen gelir.
  // Klasör yoksa eski davranış sürer: kabuk mevcut APK'dan alınır.
  const payloadEntries = readShellEntries(templateEntries).map(({ name, data }) => ({
    name,
    data:
      name === 'AndroidManifest.xml'
        ? patchBinaryAndroidManifest(data, versionCode, versionName)
        : data,
    store: UNCOMPRESSED_ALIGNED_NAMES.has(name),
  }));

  const distFiles = walkDirFiles(DIST_DIR);
  for (const f of distFiles) {
    payloadEntries.push({
      name: `assets/www/${f.rel}`,
      data: fs.readFileSync(f.abs),
      store: false,
    });
  }

  // Eski APK yoksa da yalnızca telefonlardaki uygulamayı imzalayan anahtar kabul edilir.
  const existingCertSha256 =
    (templateBuf && extractExistingApkCertSha256(templateBuf)) || RELEASE_CERT_FINGERPRINT;
  const creds = ensureSigningCredentials(existingCertSha256);
  const metaInfEntries = buildV1SignatureFiles(payloadEntries);
  const allEntries = [...metaInfEntries, ...payloadEntries];

  const { section1, section3, eocd } = buildZipArchive(allEntries);
  const signedApkBuf = signApkV2(section1, section3, eocd, creds);

  verifyBuiltApk(signedApkBuf, meta.version, meta.buildId);

  const tmpOut = `${APK_PATH}.tmp`;
  fs.writeFileSync(tmpOut, signedApkBuf);
  fs.renameSync(tmpOut, APK_PATH);

  const releaseMeta = createApkReleaseMetadata({
    apkBuffer: signedApkBuf,
    meta,
    versionCode,
    versionName,
    certSha256Fingerprint: creds.certSha256,
  });
  const tmpMetaOut = `${RELEASE_META_PATH}.tmp`;
  fs.writeFileSync(tmpMetaOut, JSON.stringify(releaseMeta, null, 2) + '\n');
  fs.renameSync(tmpMetaOut, RELEASE_META_PATH);

  const sizeMB = (signedApkBuf.length / (1024 * 1024)).toFixed(2);
  console.log(
    `[Vardiya112 APK] Built & verified ${APK_PATH} | version=${meta.version} (${versionName5}, code=${versionCode}) | buildId=${meta.buildId} | files=${distFiles.length} | size=${sizeMB} MB (${signedApkBuf.length} B) | sha256=${releaseMeta.sha256Short} (${releaseMeta.sha256}) | cert=${creds.certSha256.slice(0, 23)}... | meta=${RELEASE_META_PATH}`
  );
}

const isDirectExecution =
  typeof process.argv[1] === 'string' && path.resolve(process.argv[1]) === __filename;
if (isDirectExecution) {
  main();
}

