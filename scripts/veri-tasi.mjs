// Firestore verisini dosyaya alır, başka projeye yükler. Adımlar: docs/SUNUCU_TASIMA.md
//   node scripts/veri-tasi.mjs al    --proje=ESKI --dosya=yedek.jsonl
//   node scripts/veri-tasi.mjs yukle --proje=YENI --dosya=yedek.jsonl
// Dosyada kişisel veri vardır: yalnız sahibinin okuyabileceği izinle açılır, depoya eklenmez.
import fs from 'node:fs';
import { createInterface } from 'node:readline';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { applicationDefault, deleteApp, initializeApp } from 'firebase-admin/app';
import { DocumentReference, GeoPoint, Timestamp, getFirestore } from 'firebase-admin/firestore';

// JSON'un taşıyamadığı türler `$tur` ile işaretlenir.
export function encode(value) {
  if (value instanceof Timestamp) return { $tur: 'zaman', s: value.seconds, n: value.nanoseconds };
  if (value instanceof GeoPoint) return { $tur: 'konum', lat: value.latitude, lng: value.longitude };
  if (value instanceof DocumentReference) return { $tur: 'kayit', yol: value.path };
  if (Buffer.isBuffer(value)) return { $tur: 'bayt', b: value.toString('base64') };
  if (typeof value === 'number' && !Number.isFinite(value)) return { $tur: 'sayi', d: String(value) };
  if (Array.isArray(value)) return value.map(encode);
  if (value && typeof value === 'object') {
    if (Object.getPrototypeOf(value) !== Object.prototype) throw new Error('Taşınamayan veri türü: ' + value.constructor?.name);
    if ('$tur' in value) throw new Error('Kayıtta ayrılmış “$tur” alanı var.');
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, encode(value[key])]));
  }
  return value;
}

export function decode(value, db) {
  if (Array.isArray(value)) return value.map((item) => decode(item, db));
  if (!value || typeof value !== 'object') return value;
  switch (value.$tur) {
    case undefined: return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, decode(item, db)]));
    case 'zaman': return new Timestamp(value.s, value.n);
    case 'konum': return new GeoPoint(value.lat, value.lng);
    case 'kayit': return db.doc(value.yol);
    case 'bayt': return Buffer.from(value.b, 'base64');
    case 'sayi': return Number(value.d);
    default: throw new Error('Bilinmeyen veri türü: ' + value.$tur);
  }
}

/** Bütün kayıtlar, alt koleksiyonlarıyla. Üst kaydı silinmiş alt koleksiyonlar da gelir. */
async function* walk(collections) {
  for (const collection of collections) {
    const refs = await collection.listDocuments();
    for (let i = 0; i < refs.length; i += 200) {
      const page = refs.slice(i, i + 200);
      const snaps = await collection.firestore.getAll(...page);
      for (const snap of snaps) if (snap.exists) yield { yol: snap.ref.path, veri: encode(snap.data()) };
      for (let j = 0; j < page.length; j += 20) {
        const children = await Promise.all(page.slice(j, j + 20).map((ref) => ref.listCollections()));
        yield* walk(children.flat());
      }
    }
  }
}

/** Sıradan bağımsız özet: iki veritabanı aynı kayıtları taşıyorsa eşittir. */
function digestOf(lines) {
  const hash = createHash('sha256');
  for (const line of lines.map((l) => createHash('sha256').update(l).digest('hex')).sort()) hash.update(line);
  return hash.digest('hex');
}

const countByCollection = (paths) => {
  const counts = {};
  for (const p of paths) {
    const name = p.split('/').filter((_, i) => i % 2 === 0).join('/');
    counts[name] = (counts[name] || 0) + 1;
  }
  return counts;
};

async function readAll(db) {
  const lines = [];
  const paths = [];
  for await (const entry of walk(await db.listCollections())) {
    lines.push(JSON.stringify(entry));
    paths.push(entry.yol);
  }
  return { lines, counts: countByCollection(paths), digest: digestOf(lines) };
}

export async function exportAll(db, file) {
  const { lines, counts, digest } = await readAll(db);
  if (!lines.length) throw new Error('Veritabanı boş görünüyor. Proje adını kontrol et.');
  // `wx`: var olan yedeğin üzerine yazılmaz.
  fs.writeFileSync(file, lines.join('\n') + '\n', { mode: 0o600, flag: 'wx' });
  return { counts, digest };
}

export async function importAll(db, file) {
  if ((await db.listCollections()).length) throw new Error('Hedef veritabanı boş değil. Hiçbir şey yazılmadı.');
  const lines = [];
  for await (const line of createInterface({ input: fs.createReadStream(file), crlfDelay: Infinity })) if (line) lines.push(line);
  const entries = lines.map((line) => JSON.parse(line));
  const writer = db.bulkWriter();
  let failure = null;
  writer.onWriteError((err) => {
    if (err.failedAttempts < 5) return true;
    failure ??= err;
    return false;
  });
  for (const { yol, veri } of entries) writer.create(db.doc(yol), decode(veri, db)).catch(() => {});
  await writer.close();
  if (failure) throw failure;
  const written = await readAll(db);
  if (written.digest !== digestOf(lines)) throw new Error('Yazılan veri dosyayla aynı değil. Hedefi boşaltıp yeniden dene.');
  return { counts: written.counts, digest: written.digest };
}

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  const { proje, dosya, veritabani = '(default)' } = Object.fromEntries(rest.map((a) => a.replace(/^--/, '').split('=')));
  const run = { al: exportAll, yukle: importAll }[command];
  if (!run || !proje || !dosya) throw new Error('Kullanım: node scripts/veri-tasi.mjs al|yukle --proje=PROJE --dosya=DOSYA.jsonl [--veritabani=AD]');
  const app = initializeApp({ projectId: proje, ...(process.env.FIRESTORE_EMULATOR_HOST ? {} : { credential: applicationDefault() }) });
  try {
    const { counts, digest } = await run(getFirestore(app, veritabani), dosya);
    console.table(counts);
    console.log(`${command === 'al' ? 'Dosyaya alındı' : 'Yüklendi ve dosyayla karşılaştırıldı'}. Proje ${proje}, özet ${digest}`);
  } finally {
    await deleteApp(app);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  });
}
