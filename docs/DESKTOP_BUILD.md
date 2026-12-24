# Vardiya 112 — Masaüstü Uygulama Derleme Rehberi (Windows & Linux)

## 1. GitHub Actions ile Otomatik Derleme (Önerilen)

GitHub deponuzda **Settings → Secrets and variables → Actions** altına `VITE_FIREBASE_*` değişkenlerini ekledikten sonra:

- **Manuel tetikleme:** GitHub → **Actions** → **Build Desktop App (Windows & Linux)** → **Run workflow**
- **Sürüm etiketiyle (GitHub Release):** `git tag v3.9.7 && git push origin v3.9.7`

Derleme tamamlandığında aşağıdaki kurulum paketleri otomatik üretilir:

- **Windows (x64):**
  - `Vardiya112-<sürüm>-win-x64-setup.exe` (Kurulum sihirbazı, Masaüstü & Başlat Menüsü kısayolu)
  - `Vardiya112-<sürüm>-win-x64-portable.exe` (Kurulum gerektirmeyen taşınabilir sürüm)
- **Linux (x64 — Ubuntu, Debian, Pardus):**
  - `Vardiya112-<sürüm>-linux-x64.AppImage` (Çift tıkla çalışan tek dosya)
  - `Vardiya112-<sürüm>-linux-x64.deb` (`sudo apt install ./Vardiya112-*-linux-x64.deb`)

## 2. Yerel Bilgisayarda Derleme

```bash
npm install

# Linux (.AppImage ve .deb) çıktısı:
npm run desktop:build:linux

# Windows (NSIS kurulum .exe ve taşınabilir .exe) çıktısı:
npm run desktop:build:win
```

Çıktılar `dist-desktop/` klasöründe oluşturulur.

Kurulu masaüstü uygulaması Google girişini `https://vardiya112.web.app` adresinden yapar. Bu adres yayında değilse Google ile giriş açılmaz (bkz. [WEB_ADRESI.md](WEB_ADRESI.md)).
