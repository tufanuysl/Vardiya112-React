/**
 * Hafif masaüstü: Edge ya da Chrome'u adres çubuğu olmadan açan küçük dosyalar.
 * ZIP tarayıcıda hazırlanır, sunucu gerekmez.
 */
import { WEB_ORIGIN } from '../config/deployment.ts';
import { ANDROID_APPLICATION_ID } from './appUpdateManifest.ts';

export type LiteDesktopTarget = 'win-lite' | 'linux-lite';

interface ZipEntry {
  name: string;
  data: Uint8Array;
  executable?: boolean;
}

const CRC_TABLE = Array.from({ length: 256 }, (_, i) => {
  let c = i;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** Sıkıştırmasız ZIP. Dosyalar küçük olduğu için sıkıştırmaya gerek yok. */
export function createZip(entries: ZipEntry[]): Uint8Array {
  const body: Uint8Array[] = [];
  const directory: Uint8Array[] = [];
  let offset = 0;
  for (const { name, data, executable } of entries) {
    const nameBytes = new TextEncoder().encode(name);
    const shared = new DataView(new ArrayBuffer(26));
    shared.setUint16(0, 20, true); // ZIP 2.0
    shared.setUint16(2, 0x0800, true); // UTF-8 dosya adı
    shared.setUint32(6, 0x00210000, true); // 1980-01-01
    shared.setUint32(10, crc32(data), true);
    shared.setUint32(14, data.length, true);
    shared.setUint32(18, data.length, true);
    shared.setUint16(22, nameBytes.length, true);
    const common = new Uint8Array(shared.buffer);

    const local = new Uint8Array(30);
    new DataView(local.buffer).setUint32(0, 0x04034b50, true);
    local.set(common, 4);

    const central = new Uint8Array(46);
    const view = new DataView(central.buffer);
    view.setUint32(0, 0x02014b50, true);
    view.setUint16(4, 0x0314, true); // Unix izinleri
    central.set(common, 6);
    view.setUint32(38, ((executable ? 0o100755 : 0o100644) << 16) >>> 0, true);
    view.setUint32(42, offset, true);

    body.push(local, nameBytes, data);
    directory.push(central, nameBytes);
    offset += local.length + nameBytes.length + data.length;
  }
  const directorySize = directory.reduce((sum, part) => sum + part.length, 0);
  const end = new Uint8Array(22);
  const view = new DataView(end.buffer);
  view.setUint32(0, 0x06054b50, true);
  view.setUint16(8, entries.length, true);
  view.setUint16(10, entries.length, true);
  view.setUint32(12, directorySize, true);
  view.setUint32(16, offset, true);

  const zip = new Uint8Array(offset + directorySize + end.length);
  let at = 0;
  for (const part of [...body, ...directory, end]) {
    zip.set(part, at);
    at += part.length;
  }
  return zip;
}

function windowsFiles(appLaunchUrl: string): ZipEntry[] {
  const launchCmd = [
    '@echo off',
    'setlocal',
    `set "APP_URL=${appLaunchUrl}"`,
    'set "PROFILE_DIR=%LOCALAPPDATA%\\Vardiya112Desktop"',
    'set "BROWSER="',
    'if exist "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" set "BROWSER=%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe"',
    'if not defined BROWSER if exist "%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe" set "BROWSER=%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe"',
    'if not defined BROWSER if exist "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" set "BROWSER=%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe"',
    'if not defined BROWSER if exist "%ProgramFiles(x86)%\\Google\\Chrome\\Application\\chrome.exe" set "BROWSER=%ProgramFiles(x86)%\\Google\\Chrome\\Application\\chrome.exe"',
    'if not defined BROWSER if exist "%LOCALAPPDATA%\\Google\\Chrome\\Application\\chrome.exe" set "BROWSER=%LOCALAPPDATA%\\Google\\Chrome\\Application\\chrome.exe"',
    'if defined BROWSER (',
    '  start "" "%BROWSER%" --app="%APP_URL%" --user-data-dir="%PROFILE_DIR%" --class="Vardiya112"',
    ') else (',
    '  start "" "%APP_URL%"',
    ')',
    'exit /b 0',
    '',
  ].join('\r\n');

  const shortcutCmd = [
    '@echo off',
    'setlocal',
    'set "SCRIPT_DIR=%~dp0"',
    'set "ICON_DEST=%LOCALAPPDATA%\\Vardiya112Desktop\\vardiya112.ico"',
    'if not exist "%LOCALAPPDATA%\\Vardiya112Desktop" mkdir "%LOCALAPPDATA%\\Vardiya112Desktop"',
    'if exist "%SCRIPT_DIR%vardiya112.ico" copy /Y "%SCRIPT_DIR%vardiya112.ico" "%ICON_DEST%" >nul',
    'set "BROWSER="',
    'if exist "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" set "BROWSER=%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe"',
    'if not defined BROWSER if exist "%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe" set "BROWSER=%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe"',
    'if not defined BROWSER if exist "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" set "BROWSER=%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe"',
    'if not defined BROWSER if exist "%ProgramFiles(x86)%\\Google\\Chrome\\Application\\chrome.exe" set "BROWSER=%ProgramFiles(x86)%\\Google\\Chrome\\Application\\chrome.exe"',
    'if not defined BROWSER (',
    '  echo Microsoft Edge veya Google Chrome bulunamadi.',
    '  pause',
    '  exit /b 1',
    ')',
    `powershell -NoProfile -ExecutionPolicy Bypass -Command "$ws = New-Object -ComObject WScript.Shell; $desk = [Environment]::GetFolderPath('Desktop'); $s = $ws.CreateShortcut((Join-Path $desk 'Vardiya 112 Yonetici.lnk')); $s.TargetPath = $env:BROWSER; $s.Arguments = '--app=${appLaunchUrl} --user-data-dir=' + [char]34 + $env:LOCALAPPDATA + '\\Vardiya112Desktop' + [char]34 + ' --class=Vardiya112'; $s.IconLocation = $env:ICON_DEST; $s.Description = 'Vardiya 112 Yonetici Masaustu Uygulamasi'; $s.Save()"`,
    'echo Masaustune "Vardiya 112 Yonetici" kisayolu olusturuldu.',
    'pause',
    '',
  ].join('\r\n');

  const readmeTxt = [
    'VARDIYA 112 — HAFIF WINDOWS YONETICI MASAUSTU UYGULAMASI',
    '=========================================================',
    '',
    '1. Bu ZIP dosyasini bir klasore cikarin.',
    '2. Dogrudan acmak icin "Vardiya 112 Masaustu.cmd" dosyasina cift tiklayin.',
    '3. Masaustune simgeli kisayol eklemek icin "Masaustune Kisayol Olustur.cmd" dosyasini bir kez calistirin.',
    '',
    'Ozellikler:',
    '- Sadece Yonetici Girisi ve Yonetici Paneli (Personel girisi ve APK indirme butonu gizlidir).',
    '- Windows uzerindeki Microsoft Edge / Chrome motorunu kullandigi icin boyutu 100 KB altindadir.',
    '- Google ile giris dogrudan resmi tarayici motorunda sorunsuz calisir.',
    '- Yeni surumu uygulama icindeki "Guncelle" dugmesiyle alir, bu dosyayi yeniden indirmek gerekmez.',
    '',
  ].join('\r\n');

  return [
    { name: 'Vardiya 112 Masaustu.cmd', data: text(launchCmd) },
    { name: 'Masaustune Kisayol Olustur.cmd', data: text(shortcutCmd) },
    { name: 'BENI_OKU.txt', data: text(readmeTxt) },
  ];
}

function linuxFiles(appLaunchUrl: string): ZipEntry[] {
  const launchSh = [
    '#!/usr/bin/env bash',
    'set -euo pipefail',
    `APP_URL="${appLaunchUrl}"`,
    'PROFILE_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/vardiya112-desktop"',
    'for bin in google-chrome chromium chromium-browser microsoft-edge brave-browser; do',
    '  if command -v "$bin" >/dev/null 2>&1; then',
    '    exec "$bin" --app="$APP_URL" --user-data-dir="$PROFILE_DIR" --class="Vardiya112" "$@"',
    '  fi',
    'done',
    'exec xdg-open "$APP_URL"',
    '',
  ].join('\n');

  const installSh = [
    '#!/usr/bin/env bash',
    'set -euo pipefail',
    'SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"',
    'APP_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/vardiya112-desktop"',
    'DESKTOP_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/applications"',
    'mkdir -p "$APP_DIR" "$DESKTOP_DIR"',
    'cp "$SCRIPT_DIR/vardiya112-masaustu.sh" "$APP_DIR/vardiya112-masaustu.sh"',
    'chmod +x "$APP_DIR/vardiya112-masaustu.sh"',
    'if [ -f "$SCRIPT_DIR/vardiya112.png" ]; then cp "$SCRIPT_DIR/vardiya112.png" "$APP_DIR/vardiya112.png"; fi',
    'cat > "$DESKTOP_DIR/vardiya112.desktop" <<EOF',
    '[Desktop Entry]',
    'Type=Application',
    'Name=Vardiya 112 Yonetici',
    'Comment=112 Acil Cagri Merkezi Yonetici Masaustu Uygulamasi',
    'Exec=$APP_DIR/vardiya112-masaustu.sh',
    'Icon=$APP_DIR/vardiya112.png',
    'Terminal=false',
    'Categories=Office;Utility;',
    'StartupWMClass=Vardiya112',
    'EOF',
    'echo "Vardiya 112 Yonetici uygulama menunuze eklendi."',
    '',
  ].join('\n');

  const linuxReadme = [
    'VARDIYA 112 — HAFIF LINUX / PARDUS YONETICI MASAUSTU UYGULAMASI',
    '================================================================',
    '',
    '1. ZIP dosyasini bir klasore cikarin.',
    '2. Uygulama menusu kisayolu eklemek icin: bash vardiya112-kur.sh',
    '3. Dogrudan calistirmak icin: bash vardiya112-masaustu.sh',
    '',
  ].join('\n');

  return [
    { name: 'vardiya112-masaustu.sh', data: text(launchSh), executable: true },
    { name: 'vardiya112-kur.sh', data: text(installSh), executable: true },
    { name: 'BENI_OKU.txt', data: text(linuxReadme) },
  ];
}

const text = (value: string) => new TextEncoder().encode(value);

export function buildLiteDesktopZip(
  target: LiteDesktopTarget,
  origin: string,
  icon?: Uint8Array | null
): { fileName: string; bytes: Uint8Array } {
  // Adres komut dosyasına yazılır, bu yüzden yalnız düz bir https adresi olabilir.
  if (!/^https:\/\/[a-z0-9.-]+$/i.test(origin)) throw new Error('Uygulama adresi geçersiz.');
  const appLaunchUrl = `${origin}/?desktop_admin=1`;
  const windows = target === 'win-lite';
  const files = windows ? windowsFiles(appLaunchUrl) : linuxFiles(appLaunchUrl);
  if (icon?.length) files.push({ name: windows ? 'vardiya112.ico' : 'vardiya112.png', data: icon });
  return { fileName: windows ? 'Vardiya112-Windows.zip' : 'Vardiya112-Linux.zip', bytes: createZip(files) };
}

/** Uygulama sabit adresinde yayında mı? Yayında değilse Firebase "site bulunamadı" sayfası açar. */
export async function isWebAppPublished(): Promise<boolean> {
  try {
    const res = await fetch(`${WEB_ORIGIN}/app-version.json`, {
      cache: 'no-store',
      credentials: 'omit',
      signal: AbortSignal.timeout(6000),
    });
    const body = (res.ok ? await res.json() : null) as { appId?: string } | null;
    return body?.appId === ANDROID_APPLICATION_ID;
  } catch {
    return false;
  }
}
