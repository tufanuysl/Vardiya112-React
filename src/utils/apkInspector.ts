// Node.js Pure-JS Android APK Inspector & V2 Cryptographic Verifier
// Parses ZIP central directory, binary AndroidManifest.xml (AXML), and APK Signature Scheme v2
// certificate/signature without requiring external JDK/apksigner binaries inside Cloud Run containers.

import crypto from 'node:crypto';
import zlib from 'node:zlib';
import {
  ANDROID_APPLICATION_ID,
  normalizeSha256Hex,
  normalizeSigningCertSha256,
} from './appUpdateManifest.ts';

export interface InspectedApkMetadata {
  valid: boolean;
  appId: string;
  versionCode: number;
  versionName: string;
  sizeBytes: number;
  sha256: string;
  sha256Short: string;
  signingCertSha256: string;
  v2SignatureValid: boolean;
  hasV1Signature: boolean;
  embeddedVersion?: string;
  embeddedBuildId?: string;
  error?: string;
}

interface ParsedZipEntryMeta {
  name: string;
  method: number;
  data: Buffer;
}

function findEocdOffset(apkBuf: Buffer): number {
  const minOff = Math.max(0, apkBuf.length - 65557);
  for (let i = apkBuf.length - 22; i >= minOff; i--) {
    if (apkBuf.readUInt32LE(i) === 0x06054b50) {
      return i;
    }
  }
  return -1;
}

function readApkZipEntries(apkBuf: Buffer): Map<string, ParsedZipEntryMeta> {
  const eocd = findEocdOffset(apkBuf);
  if (eocd < 0) {
    throw new Error('Geçersiz APK dosyası: ZIP EOCD başlığı bulunamadı.');
  }
  const cdEntries = apkBuf.readUInt16LE(eocd + 10);
  const cdOffset = apkBuf.readUInt32LE(eocd + 16);
  if (cdOffset >= eocd) {
    throw new Error('Geçersiz APK dosyası: Merkezi dizin bozuk.');
  }

  const entries = new Map<string, ParsedZipEntryMeta>();
  let pos = cdOffset;
  for (let i = 0; i < cdEntries; i++) {
    if (pos + 46 > eocd || apkBuf.readUInt32LE(pos) !== 0x02014b50) {
      throw new Error(`Geçersiz APK ZIP kaydı (konum=${pos}).`);
    }
    const method = apkBuf.readUInt16LE(pos + 10);
    const compSize = apkBuf.readUInt32LE(pos + 20);
    const nameLen = apkBuf.readUInt16LE(pos + 28);
    const extraLen = apkBuf.readUInt16LE(pos + 30);
    const commentLen = apkBuf.readUInt16LE(pos + 32);
    const localOff = apkBuf.readUInt32LE(pos + 42);
    const name = apkBuf.subarray(pos + 46, pos + 46 + nameLen).toString('utf8');

    if (localOff + 30 > cdOffset) {
      throw new Error(`Geçersiz APK yerel dosya konumu: ${name}`);
    }
    const lNameLen = apkBuf.readUInt16LE(localOff + 26);
    const lExtraLen = apkBuf.readUInt16LE(localOff + 28);
    const dataStart = localOff + 30 + lNameLen + lExtraLen;
    if (dataStart + compSize > cdOffset) {
      throw new Error(`APK girişi kesilmiş veya bozuk: ${name}`);
    }
    const raw = apkBuf.subarray(dataStart, dataStart + compSize);
    const data = method === 8 ? zlib.inflateRawSync(raw) : Buffer.from(raw);
    entries.set(name, { name, method, data });
    pos += 46 + nameLen + extraLen + commentLen;
  }

  return entries;
}

export function parseBinaryAndroidManifest(axmlBuf: Buffer): {
  appId: string;
  versionCode: number;
  versionName: string;
} {
  if (axmlBuf.length < 40 || axmlBuf.readUInt16LE(0) !== 0x0003) {
    throw new Error('Geçersiz ikili AndroidManifest.xml biçimi.');
  }
  const spSize = axmlBuf.readUInt32LE(12);
  const strCount = axmlBuf.readUInt32LE(16);
  const flags = axmlBuf.readUInt32LE(24);
  const stringsStart = 8 + axmlBuf.readUInt32LE(28);
  const isUtf8 = (flags & 0x100) !== 0;

  const strings: string[] = [];
  for (let s = 0; s < strCount; s++) {
    const off = stringsStart + axmlBuf.readUInt32LE(36 + s * 4);
    if (off >= 8 + spSize) {
      strings.push('');
      continue;
    }
    if (isUtf8) {
      // UTF-8 string pool: skip char len & byte len (varint <= 2 bytes each)
      let p = off;
      const b1 = axmlBuf[p++];
      if (b1 & 0x80) p++;
      let byteLen = axmlBuf[p++];
      if (byteLen & 0x80) {
        byteLen = ((byteLen & 0x7f) << 8) | axmlBuf[p++];
      }
      strings.push(axmlBuf.subarray(p, p + byteLen).toString('utf8'));
    } else {
      const charLen = axmlBuf.readUInt16LE(off);
      strings.push(axmlBuf.subarray(off + 2, off + 2 + charLen * 2).toString('utf16le'));
    }
  }

  let appId = '';
  let versionCode = 0;
  let versionName = '';

  let cpos = 8 + spSize;
  while (cpos + 8 <= axmlBuf.length) {
    const ctype = axmlBuf.readUInt16LE(cpos);
    const csize = axmlBuf.readUInt32LE(cpos + 4);
    if (csize <= 0 || cpos + csize > axmlBuf.length) break;

    if (ctype === 0x0102) {
      const nameIdx = axmlBuf.readUInt32LE(cpos + 20);
      const attrCount = axmlBuf.readUInt16LE(cpos + 28);
      if (strings[nameIdx] === 'manifest') {
        for (let a = 0; a < attrCount; a++) {
          const aoff = cpos + 36 + a * 20;
          const attrNameIdx = axmlBuf.readUInt32LE(aoff + 4);
          const rawStrIdx = axmlBuf.readInt32LE(aoff + 8);
          const dataType = axmlBuf[aoff + 15];
          const rawData = axmlBuf.readUInt32LE(aoff + 16);
          const attrName = strings[attrNameIdx] || '';
          if (attrName === 'package') {
            appId = (rawStrIdx >= 0 ? strings[rawStrIdx] : strings[rawData]) || '';
          } else if (attrName === 'versionCode') {
            if (dataType === 0x10 || dataType === 0x11) {
              versionCode = rawData;
            }
          } else if (attrName === 'versionName') {
            versionName = (rawStrIdx >= 0 ? strings[rawStrIdx] : strings[rawData]) || '';
          }
        }
        break;
      }
    }
    cpos += csize;
  }

  return { appId: appId.trim(), versionCode, versionName: versionName.trim() };
}

function extractAndVerifyApkV2Signature(apkBuf: Buffer): {
  signingCertSha256: string;
  v2SignatureValid: boolean;
} {
  const eocdOff = findEocdOffset(apkBuf);
  if (eocdOff < 0) {
    return { signingCertSha256: '', v2SignatureValid: false };
  }
  const cdOff = apkBuf.readUInt32LE(eocdOff + 16);
  if (cdOff < 32) {
    return { signingCertSha256: '', v2SignatureValid: false };
  }
  const magic = apkBuf.subarray(cdOff - 16, cdOff);
  if (!magic.equals(Buffer.from('APK Sig Block 42', 'ascii'))) {
    return { signingCertSha256: '', v2SignatureValid: false };
  }

  const blockSizeAfter = Number(apkBuf.readBigUInt64LE(cdOff - 24));
  const blockStart = cdOff - blockSizeAfter - 8;
  if (blockStart < 0 || blockStart >= cdOff) {
    return { signingCertSha256: '', v2SignatureValid: false };
  }

  let p = blockStart + 8;
  const pairsEnd = cdOff - 24;
  let v2Val: Buffer | null = null;
  while (p + 12 <= pairsEnd) {
    const pairLen = Number(apkBuf.readBigUInt64LE(p));
    if (pairLen < 4 || p + 8 + pairLen > pairsEnd) break;
    const pairId = apkBuf.readUInt32LE(p + 8);
    if (pairId === 0x7109871a || pairId === 0xf05368c0) {
      v2Val = apkBuf.subarray(p + 12, p + 8 + pairLen);
      if (pairId === 0x7109871a) break; // Prefer v2 block when both exist
    }
    p += 8 + pairLen;
  }

  if (!v2Val || v2Val.length < 16) {
    return { signingCertSha256: '', v2SignatureValid: false };
  }

  const signerLen = v2Val.readUInt32LE(4);
  const signerBuf = v2Val.subarray(8, 8 + signerLen);
  const signedDataLen = signerBuf.readUInt32LE(0);
  const signedData = signerBuf.subarray(4, 4 + signedDataLen);

  // Extract certificate
  const digestsLen = signedData.readUInt32LE(0);
  const certsOff = 4 + digestsLen;
  if (certsOff + 8 > signedData.length) {
    return { signingCertSha256: '', v2SignatureValid: false };
  }
  const certsSeqLen = signedData.readUInt32LE(certsOff);
  if (certsSeqLen <= 4 || certsOff + 4 + certsSeqLen > signedData.length) {
    return { signingCertSha256: '', v2SignatureValid: false };
  }
  const firstCertLen = signedData.readUInt32LE(certsOff + 4);
  const firstCertDer = signedData.subarray(certsOff + 8, certsOff + 8 + firstCertLen);
  const x509 = new crypto.X509Certificate(firstCertDer);
  const signingCertSha256 = normalizeSigningCertSha256(x509.fingerprint256);

  // Extract signatures and verify RSA/ECDSA signature + public key matching certificate
  const sigsStart = 4 + signedDataLen;
  const sigsSeqLen = signerBuf.readUInt32LE(sigsStart);
  const sigsBuf = signerBuf.subarray(sigsStart + 4, sigsStart + 4 + sigsSeqLen);
  const firstSigLen = sigsBuf.readUInt32LE(0);
  const firstSigEntry = sigsBuf.subarray(4, 4 + firstSigLen);
  const sigAlg = firstSigEntry.readUInt32LE(0);
  const sigBytesLen = firstSigEntry.readUInt32LE(4);
  const sigBytes = firstSigEntry.subarray(8, 8 + sigBytesLen);

  const pubKeyLen = signerBuf.readUInt32LE(sigsStart + 4 + sigsSeqLen);
  const pubKeyDer = signerBuf.subarray(
    sigsStart + 8 + sigsSeqLen,
    sigsStart + 8 + sigsSeqLen + pubKeyLen
  );
  const pubKeyObj = crypto.createPublicKey({ key: pubKeyDer, format: 'der', type: 'spki' });

  // Verify the embedded SPKI public key matches the embedded X.509 certificate public key
  const certPubKeySpki = x509.publicKey.export({ format: 'der', type: 'spki' });
  if (!certPubKeySpki.equals(pubKeyDer)) {
    return { signingCertSha256, v2SignatureValid: false };
  }

  // Supported APK v2 RSA PKCS#1 v1.5 / PSS / ECDSA SHA-256 signature verification
  let v2Valid = false;
  if (sigAlg === 0x0103) {
    v2Valid = crypto.verify('sha256', signedData, pubKeyObj, sigBytes);
  } else if (sigAlg === 0x0101) {
    v2Valid = crypto.verify(
      'sha256',
      signedData,
      { key: pubKeyObj, padding: crypto.constants.RSA_PKCS1_PSS_PADDING, saltLength: 32 },
      sigBytes
    );
  } else if (sigAlg === 0x0201) {
    v2Valid = crypto.verify('sha256', signedData, pubKeyObj, sigBytes);
  }

  return { signingCertSha256, v2SignatureValid: v2Valid };
}

/**
 * Inspects and validates an APK binary buffer (ZIP structure, AndroidManifest, SHA-256, and v2 signature).
 */
export function inspectApkBuffer(
  apkBuf: Buffer,
  options?: {
    expectedAppId?: string;
    expectedSigningCertSha256?: string;
  }
): InspectedApkMetadata {
  const sha256 = normalizeSha256Hex(crypto.createHash('sha256').update(apkBuf).digest('hex'));
  const sha256Short = sha256.slice(0, 12);
  const sizeBytes = apkBuf.length;

  const expectedAppId = (options?.expectedAppId || ANDROID_APPLICATION_ID).trim();
  const expectedCert = normalizeSigningCertSha256(options?.expectedSigningCertSha256);

  try {
    if (!apkBuf || apkBuf.length < 1024) {
      return {
        valid: false,
        appId: '',
        versionCode: 0,
        versionName: '',
        sizeBytes,
        sha256,
        sha256Short,
        signingCertSha256: '',
        v2SignatureValid: false,
        hasV1Signature: false,
        error: 'APK dosyası geçersiz veya eksik (minimum boyutun altında).',
      };
    }

    const entries = readApkZipEntries(apkBuf);
    const manifestEntry = entries.get('AndroidManifest.xml');
    if (!manifestEntry) {
      return {
        valid: false,
        appId: '',
        versionCode: 0,
        versionName: '',
        sizeBytes,
        sha256,
        sha256Short,
        signingCertSha256: '',
        v2SignatureValid: false,
        hasV1Signature: false,
        error: 'APK içinde AndroidManifest.xml bulunamadı.',
      };
    }

    const { appId, versionCode, versionName } = parseBinaryAndroidManifest(manifestEntry.data);
    if (!appId || versionCode <= 0) {
      return {
        valid: false,
        appId,
        versionCode,
        versionName,
        sizeBytes,
        sha256,
        sha256Short,
        signingCertSha256: '',
        v2SignatureValid: false,
        hasV1Signature: false,
        error: 'AndroidManifest.xml içinde paket kimliği veya versionCode okunamadı.',
      };
    }

    if (expectedAppId && appId !== expectedAppId) {
      return {
        valid: false,
        appId,
        versionCode,
        versionName,
        sizeBytes,
        sha256,
        sha256Short,
        signingCertSha256: '',
        v2SignatureValid: false,
        hasV1Signature: false,
        error: `APK uygulama kimliği eşleşmiyor (beklenen=${expectedAppId}, gelen=${appId}).`,
      };
    }

    const { signingCertSha256, v2SignatureValid } = extractAndVerifyApkV2Signature(apkBuf);
    const hasV1Signature = Boolean(entries.get('META-INF/CERT.SF') && entries.get('META-INF/CERT.RSA'));

    let embeddedVersion: string | undefined;
    let embeddedBuildId: string | undefined;
    const embeddedAppVer = entries.get('assets/www/app-version.json')?.data;
    if (embeddedAppVer) {
      try {
        const parsed = JSON.parse(embeddedAppVer.toString('utf8')) as Partial<{
          version: string;
          buildId: string;
        }>;
        embeddedVersion = typeof parsed.version === 'string' ? parsed.version : undefined;
        embeddedBuildId = typeof parsed.buildId === 'string' ? parsed.buildId : undefined;
      } catch {
        // optional
      }
    }

    if (!v2SignatureValid || !signingCertSha256) {
      return {
        valid: false,
        appId,
        versionCode,
        versionName,
        sizeBytes,
        sha256,
        sha256Short,
        signingCertSha256,
        v2SignatureValid,
        hasV1Signature,
        embeddedVersion,
        embeddedBuildId,
        error: 'APK v2 imza doğrulaması başarısız veya imzasız paket.',
      };
    }

    if (expectedCert && signingCertSha256 !== expectedCert) {
      return {
        valid: false,
        appId,
        versionCode,
        versionName,
        sizeBytes,
        sha256,
        sha256Short,
        signingCertSha256,
        v2SignatureValid,
        hasV1Signature,
        embeddedVersion,
        embeddedBuildId,
        error: `APK imza sertifikası mevcut sürümle uyuşmuyor (${signingCertSha256}).`,
      };
    }

    return {
      valid: true,
      appId,
      versionCode,
      versionName,
      sizeBytes,
      sha256,
      sha256Short,
      signingCertSha256,
      v2SignatureValid,
      hasV1Signature,
      embeddedVersion,
      embeddedBuildId,
    };
  } catch (err: unknown) {
    return {
      valid: false,
      appId: '',
      versionCode: 0,
      versionName: '',
      sizeBytes,
      sha256,
      sha256Short,
      signingCertSha256: '',
      v2SignatureValid: false,
      hasV1Signature: false,
      error: err instanceof Error ? err.message : 'APK dosyası ayrıştırılamadı.',
    };
  }
}
