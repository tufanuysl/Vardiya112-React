/** Sabit adres: sunucu adresi, tarayıcıda hazırlanan hafif masaüstü ve yayın betiği. Ağa bağlanmaz. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { gunzipSync, gzipSync } from 'node:zlib';
import { createServer } from 'vite';
import { PHONE_API_HOST, WEB_ORIGIN } from '../src/config/deployment';
import { buildLiteDesktopZip, isWebAppPublished } from '../src/utils/liteDesktopPackage';
// @ts-expect-error Düz JS betiği
import { HOSTING_CONFIG, ORIGIN, publish } from './publish-web.mjs';

const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

function atHost(hostname: string) {
  Object.assign(globalThis, { window: { location: { hostname, protocol: 'https:', search: '' } } });
}

test('sabit adreste sunucu adresi yoktur (ücretsiz plan, sunucusuz)', async (t) => {
  // Ayarlar import.meta.env okuduğu için dosya Vite ile yüklenir.
  const vite = await createServer({ configFile: false, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, ws: false } });
  t.after(async () => {
    delete (globalThis as { window?: unknown }).window;
    await vite.close();
  });
  const { isStaticWebHost, resolveApiBaseUrl } = await vite.ssrLoadModule('/src/config/appConfig.ts');
  for (const host of ['vardiya112.web.app', 'vardiya112.firebaseapp.com']) {
    atHost(host);
    assert.equal(isStaticWebHost(), true);
    assert.equal(resolveApiBaseUrl(false), '');
    assert.equal(PHONE_API_HOST, 'vardiya112.web.app');
  }
  atHost('ais-dev-x.europe-west1.run.app');
  assert.equal(isStaticWebHost(), false);
  assert.equal(resolveApiBaseUrl(false), '');
});

test('hafif masaüstü dosyası açılır ve verilen adresi açar', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'hafif-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const icon = new Uint8Array([1, 2, 3]);
  for (const target of ['win-lite', 'linux-lite'] as const) {
    const { fileName, bytes } = buildLiteDesktopZip(target, WEB_ORIGIN, icon);
    const zip = join(dir, fileName);
    const out = join(dir, target);
    writeFileSync(zip, bytes);
    execFileSync('unzip', ['-tq', zip]);
    execFileSync('unzip', ['-q', zip, '-d', out]);
    const launcher = target === 'win-lite' ? 'Vardiya 112 Masaustu.cmd' : 'vardiya112-masaustu.sh';
    assert.match(readFileSync(join(out, launcher), 'utf8'), /https:\/\/vardiya112\.web\.app\/\?desktop_admin=1/);
    if (target === 'win-lite') {
      const shortcut = readFileSync(join(out, 'Masaustune Kisayol Olustur.cmd'), 'utf8');
      const line = shortcut.split('\r\n').find((l) => l.startsWith('powershell'))!;
      // Komut satırında yalnız -Command "…" tırnakları olmalı; içerdeki tırnak kısayolu bozar.
      assert.equal(line.split('"').length - 1, 2);
      assert.match(line, /\[char\]34 \+ \$env:LOCALAPPDATA/);
      assert.deepEqual([...readFileSync(join(out, 'vardiya112.ico'))], [1, 2, 3]);
    } else {
      for (const f of ['vardiya112-masaustu.sh', 'vardiya112-kur.sh']) {
        execFileSync('bash', ['-n', join(out, f)]);
        assert.ok(statSync(join(out, f)).mode & 0o100, f + ' çalıştırılabilir olmalı');
      }
    }
  }
  for (const bad of ['http://vardiya112.web.app', 'https://a.b"&calc', 'https://a.b/yol'])
    assert.throws(() => buildLiteDesktopZip('win-lite', bad));
});

test('adres yalnız bu uygulama yayındaysa kullanılır', async (t) => {
  const real = globalThis.fetch;
  t.after(() => void (globalThis.fetch = real));
  const answer = async (res: () => Response) => {
    globalThis.fetch = (async () => res()) as typeof fetch;
    return isWebAppPublished();
  };
  assert.equal(await answer(() => Response.json({ appId: 'com.tufanuysal.vardiya112' })), true);
  assert.equal(await answer(() => Response.json({ appId: 'baska' })), false);
  assert.equal(await answer(() => new Response('Site Not Found', { status: 404 })), false);
  assert.equal(await answer(() => new Response('<html>')), false);
});

const COMMIT = 'a'.repeat(40);
const CONFIG = { apiKey: 'test-anahtari', authDomain: 'vardiya112.firebaseapp.com', projectId: 'vardiya112' };

/** Betiğin konuştuğu Google adreslerinin taklidi. */
function fakeGoogle(over: Record<string, unknown> = {}) {
  const o = {
    buildId: 'gh-' + COMMIT, domains: ['vardiya112.web.app'], signIn: 200, sites: ['vardiya112'], live: null as unknown,
    corrupt: false, failUpload: false, config: CONFIG as unknown, ...over,
  };
  const pkg = gzipSync(
    JSON.stringify({
      appId: 'com.tufanuysal.vardiya112', buildId: o.buildId, versionCode: 40203, builtAt: '2026-01-01T00:00:00.000Z', css: '',
      js: 'globalThis.__VARDIYA_FIREBASE_CONFIG__=' + JSON.stringify(o.config) + ';\nkod()',
    })
  );
  const parts = [pkg.subarray(0, 100), pkg.subarray(100)];
  const str = (stringValue: string) => ({ stringValue });
  const calls: string[] = [];
  const uploads = new Map<string, Buffer>();
  let version: any = null;
  let fileMap: Record<string, string> = {};
  let live = o.live;
  const fetch = async (input: string, init: any = {}) => {
    const url = new URL(input);
    const method = init.method || 'GET';
    calls.push(`${method} ${url.hostname}${url.pathname}`);
    const authorized = init.headers?.Authorization === 'Bearer gizli';
    if (url.origin === ORIGIN || url.hostname === 'identitytoolkit.googleapis.com')
      assert.ok(!authorized, 'hesap anahtarı bu adrese gitmemeli');
    else assert.ok(authorized && url.hostname.endsWith('.googleapis.com'));
    if (url.origin === ORIGIN) return live ? Response.json(live) : new Response('yok', { status: 404 });
    if (url.hostname === 'identitytoolkit.googleapis.com')
      return o.signIn === 200
        ? Response.json({ authorizedDomains: o.domains })
        : Response.json({ error: { message: 'Requests from referer https://vardiya112.web.app/ are blocked.' } }, { status: o.signIn });
    const path = url.pathname;
    if (path.endsWith('/appMeta/release'))
      return Response.json({
        fields: {
          buildId: str(o.buildId), version: str('v4.2.3'), versionCode: { integerValue: '40203' },
          otaPackageId: str('ota_1'), otaSha256: str(o.corrupt ? 'b'.repeat(64) : sha(pkg)),
        },
      });
    const chunk = path.match(/\/chunks\/c_(\d{3})$/);
    if (chunk) return Response.json({ fields: { chunkData: str(parts[+chunk[1]].toString('base64')) } });
    if (path.endsWith('/appReleasePackages/ota_1')) return Response.json({ fields: { chunkCount: { integerValue: '2' } } });
    if (path.endsWith('/projects/vardiya112/sites')) {
      if (method === 'POST') o.sites.push('vardiya112');
      return Response.json({ sites: o.sites.map((s) => ({ name: 'projects/vardiya112/sites/' + s })) });
    }
    if (path.endsWith('/sites/vardiya112/releases')) {
      if (method === 'GET') return Response.json({});
      assert.equal(url.searchParams.get('versionName'), 'sites/vardiya112/versions/v1');
      assert.equal(version.status, 'FINALIZED');
      live = JSON.parse(gunzipSync(uploads.get(fileMap['/app-version.json'])!).toString());
      return Response.json({});
    }
    if (path.endsWith('/sites/vardiya112/versions')) {
      version = JSON.parse(init.body);
      return Response.json({ name: 'sites/vardiya112/versions/v1' });
    }
    if (path.endsWith(':populateFiles')) {
      fileMap = JSON.parse(init.body).files;
      return Response.json({ uploadRequiredHashes: [...new Set(Object.values(fileMap))], uploadUrl: 'https://upload-firebasehosting.googleapis.com/upload/x' });
    }
    if (url.hostname.startsWith('upload-')) {
      if (o.failUpload) return new Response('dolu', { status: 429 });
      assert.equal(sha(init.body), path.split('/').pop());
      uploads.set(sha(init.body), Buffer.from(init.body));
      return new Response('');
    }
    if (method === 'PATCH') {
      Object.assign(version, JSON.parse(init.body));
      return Response.json({});
    }
    throw Error('Beklenmeyen istek: ' + method + ' ' + input);
  };
  return { fetch, calls, uploads, version: () => version, files: () => fileMap };
}

async function run(google: ReturnType<typeof fakeGoogle>, answer = 'YAYINLA', built: Record<string, unknown> = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'web-yayin-'));
  const log: string[] = [];
  let builds = 0;
  try {
    const done = await publish({
      workDir: dir,
      fetch: google.fetch,
      token: () => 'gizli',
      ask: async () => answer,
      log: (line: string) => log.push(line),
      wait: async () => {},
      build: async (_: string, release: any) => {
        builds++;
        assert.equal(release.commit, COMMIT);
        assert.equal(release.config.apiKey, CONFIG.apiKey);
        mkdirSync(join(dir, 'dist/assets'), { recursive: true });
        writeFileSync(join(dir, 'dist/index.html'), '<html>');
        writeFileSync(join(dir, 'dist/assets/app.js'), `x="${CONFIG.apiKey}"`);
        writeFileSync(
          join(dir, 'dist/app-version.json'),
          JSON.stringify({ appId: 'com.tufanuysal.vardiya112', version: 'v4.2.3', versionCode: 40203, buildId: release.buildId, ...built })
        );
        return join(dir, 'dist');
      },
    });
    return { done, log: log.join('\n'), builds };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
const wrote = (g: ReturnType<typeof fakeGoogle>) => g.calls.filter((c) => !c.startsWith('GET'));

test('yayındaki sürüm derlenip adrese konur', async () => {
  const google = fakeGoogle();
  const { done, log } = await run(google);
  assert.equal(done, true);
  assert.match(log, /v4\.2\.3 yayında \(3 dosya\)/);
  assert.deepEqual(Object.keys(google.files()).sort(), ['/app-version.json', '/assets/app.js', '/index.html']);
  assert.deepEqual(google.version().config, HOSTING_CONFIG);
  assert.ok(!log.includes('gizli'));
});

test('site hiç açılmadıysa önce açılır', async () => {
  const google = fakeGoogle({ sites: [] });
  assert.equal((await run(google)).done, true);
  assert.equal(wrote(google)[0], 'POST firebasehosting.googleapis.com/v1beta1/projects/vardiya112/sites');
});

test('onay verilmezse, sürüm aynıysa ya da bir şey eksikse hiçbir şey değişmez', async () => {
  const cancelled = fakeGoogle();
  const result = await run(cancelled, 'evet');
  assert.deepEqual([result.done, result.builds, wrote(cancelled)], [false, 0, []]);

  const same = fakeGoogle({ live: { appId: 'com.tufanuysal.vardiya112', version: 'v4.2.3', buildId: 'gh-' + COMMIT } });
  assert.match((await run(same)).log, /zaten v4\.2\.3/);

  const cases: [Record<string, unknown>, RegExp][] = [
    [{ buildId: 'yerel-1' }, /GitHub paketinden gelmiyor/],
    [{ corrupt: true }, /özet uyuşmadı/],
    [{ config: { ...CONFIG, projectId: 'baska' } }, /Firebase ayarları eksik/],
    [{ domains: ['localhost'] }, /Authorized domains/],
    [{ signIn: 403 }, /izinli sitelerine vardiya112\.web\.app/],
  ];
  for (const [over, message] of cases) {
    const google = fakeGoogle(over);
    await assert.rejects(run(google), message);
    assert.deepEqual(wrote(google), []);
  }
  const wrongBuild = fakeGoogle();
  await assert.rejects(run(wrongBuild, 'YAYINLA', { versionCode: 30907 }), /uyuşmuyor/);
  assert.deepEqual(wrote(wrongBuild), []);
});

test('yükleme yarıda kalırsa eski site yerinde kalır', async () => {
  const google = fakeGoogle({ failUpload: true });
  await assert.rejects(run(google), /429/);
  assert.ok(!google.calls.some((c) => c.startsWith('POST') && c.endsWith('/releases')));
});
