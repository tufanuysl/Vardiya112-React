package com.tufanuysal.vardiya112;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.content.pm.SigningInfo;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;
import androidx.core.content.pm.PackageInfoCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.regex.Pattern;

@CapacitorPlugin(name = "VardiyaAppUpdate")
public class VardiyaAppUpdatePlugin extends Plugin {

  private static final int MAX_REDIRECTS = 5;
  private static final int CONNECT_TIMEOUT_MS = 15000;
  private static final int READ_TIMEOUT_MS = 30000;
  private static final long MIN_APK_BYTES = 1024L;
  private static final long MAX_APK_BYTES = 256L * 1024L * 1024L;

  private static final Pattern SHA256_HEX_PATTERN = Pattern.compile("^[a-f0-9]{64}$");
  private static final Pattern CERT_SHA256_PATTERN = Pattern.compile("^[A-F0-9]{64}$");
  private static final Pattern IPV4_PATTERN = Pattern.compile("^\\d{1,3}(\\.\\d{1,3}){3}$");

  private static final Set<String> TRUSTED_HOSTS = new HashSet<>(
      Arrays.asList(
          "storage.googleapis.com",
          "firebasestorage.googleapis.com",
          "vardiya112.web.app",
          "vardiya112.firebaseapp.com",
          "vardiya112-staging.web.app",
          "vardiya112-staging.firebaseapp.com",
          "ais-dev-5pef5obhvgovpp2guu4e54-398735320015.europe-west1.run.app",
          "ais-pre-5pef5obhvgovpp2guu4e54-398735320015.europe-west1.run.app",
          "ais-mob-5pef5obhvgovpp2guu4e54-398735320015.europe-west1.run.app",
          "vardiya112-210334845324.europe-west1.run.app",
          "vardiya112-695298772500.europe-west1.run.app"
      )
  );

  private final ExecutorService executor = Executors.newSingleThreadExecutor();
  private final AtomicBoolean downloadCancelled = new AtomicBoolean(false);
  private final AtomicBoolean downloadActive = new AtomicBoolean(false);

  @Override
  public void load() {
    super.load();
    cleanupStalePartFiles();
  }

  private void cleanupStalePartFiles() {
    try {
      Context ctx = getContext();
      if (ctx == null) return;
      File updatesDir = new File(ctx.getFilesDir(), "updates");
      if (!updatesDir.exists() || !updatesDir.isDirectory()) return;
      File[] children = updatesDir.listFiles();
      if (children == null) return;
      for (File child : children) {
        if (child.isFile() && child.getName().endsWith(".part")) {
          deleteQuietly(child);
        }
      }
    } catch (Exception ignored) {
      // Never block plugin initialization on stale temp cleanup
    }
  }

  @PluginMethod
  public void getInstalledAppInfo(PluginCall call) {
    try {
      Context ctx = getContext();
      PackageInfo pkgInfo = getInstalledPackageInfo(ctx);
      JSObject result = new JSObject();
      result.put("appId", ctx.getPackageName());
      result.put("versionName", pkgInfo.versionName != null ? pkgInfo.versionName : "0.0.0");
      result.put("versionCode", PackageInfoCompat.getLongVersionCode(pkgInfo));
      result.put("signingCertSha256", extractSigningCertSha256(pkgInfo));
      result.put("canRequestPackageInstalls", hasPackageInstallPermission(ctx));
      call.resolve(result);
    } catch (Exception e) {
      call.reject("Uygulama sürüm bilgisi okunamadı: " + e.getMessage(), e);
    }
  }

  @PluginMethod
  public void canRequestPackageInstalls(PluginCall call) {
    JSObject result = new JSObject();
    result.put("granted", hasPackageInstallPermission(getContext()));
    call.resolve(result);
  }

  @PluginMethod
  public void openUnknownAppSourcesSettings(PluginCall call) {
    Context ctx = getContext();
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || hasPackageInstallPermission(ctx)) {
      JSObject res = new JSObject();
      res.put("granted", true);
      call.resolve(res);
      return;
    }
    try {
      Intent intent = new Intent(
          Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
          Uri.parse("package:" + ctx.getPackageName())
      );
      startActivityForResult(call, intent, "onUnknownAppSourcesSettingsResult");
    } catch (Exception e) {
      call.reject("Bilinmeyen uygulama yükleme ayarları açılamadı: " + e.getMessage(), e);
    }
  }

  @ActivityCallback
  private void onUnknownAppSourcesSettingsResult(PluginCall call, ActivityResult result) {
    if (call == null) return;
    JSObject res = new JSObject();
    res.put("granted", hasPackageInstallPermission(getContext()));
    call.resolve(res);
  }

  @PluginMethod
  public void cancelDownload(PluginCall call) {
    downloadCancelled.set(true);
    JSObject res = new JSObject();
    res.put("cancelled", true);
    call.resolve(res);
  }

  @PluginMethod
  public void cleanupOldApks(PluginCall call) {
    String keepFileName = call.getString("keepFileName", "");
    File updatesDir = new File(getContext().getFilesDir(), "updates");
    int deletedCount = 0;
    if (updatesDir.exists() && updatesDir.isDirectory()) {
      File[] children = updatesDir.listFiles();
      if (children != null) {
        for (File child : children) {
          if (child.isFile() && (child.getName().endsWith(".part") || !child.getName().equals(keepFileName))) {
            if (child.delete()) {
              deletedCount++;
            }
          }
        }
      }
    }
    JSObject res = new JSObject();
    res.put("deletedCount", deletedCount);
    call.resolve(res);
  }

  @PluginMethod
  @SuppressWarnings("deprecation")
  public void verifyExistingApkFile(PluginCall call) {
    String rawPath = safeTrim(call.getString("filePath"));
    String expectedAppId = safeTrim(call.getString("expectedAppId"));
    Long expectedVersionCodeObj = call.getLong("expectedVersionCode");
    long expectedVersionCode = expectedVersionCodeObj != null ? expectedVersionCodeObj : 0L;
    Long expectedSizeObj = call.getLong("expectedSizeBytes");
    long expectedSizeBytes = expectedSizeObj != null ? expectedSizeObj : 0L;
    String expectedSha256 = safeTrim(call.getString("expectedSha256")).toLowerCase(Locale.ROOT);
    String expectedCertSha256 = normalizeCertHex(call.getString("expectedSigningCertSha256"));

    if (rawPath.isEmpty()) {
      JSObject res = new JSObject();
      res.put("valid", false);
      res.put("reason", "MISSING_FILE_PATH");
      call.resolve(res);
      return;
    }

    executor.execute(() -> {
      try {
        Context ctx = getContext();
        File updatesDir = new File(ctx.getFilesDir(), "updates").getCanonicalFile();
        File targetFile = new File(rawPath).getCanonicalFile();
        if (!targetFile.getPath().startsWith(updatesDir.getPath() + File.separator) || !targetFile.isFile()) {
          JSObject res = new JSObject();
          res.put("valid", false);
          res.put("reason", "FILE_NOT_FOUND");
          call.resolve(res);
          return;
        }

        long actualSize = targetFile.length();
        if (actualSize < MIN_APK_BYTES || (expectedSizeBytes > 0 && actualSize != expectedSizeBytes)) {
          deleteQuietly(targetFile);
          JSObject res = new JSObject();
          res.put("valid", false);
          res.put("reason", "SIZE_MISMATCH");
          call.resolve(res);
          return;
        }

        MessageDigest shaDigest = MessageDigest.getInstance("SHA-256");
        try (InputStream in = new BufferedInputStream(new FileInputStream(targetFile), 32768)) {
          byte[] buf = new byte[32768];
          int n;
          while ((n = in.read(buf)) != -1) {
            shaDigest.update(buf, 0, n);
          }
        }
        String actualSha256 = toHexLower(shaDigest.digest());
        if (SHA256_HEX_PATTERN.matcher(expectedSha256).matches() && !actualSha256.equals(expectedSha256)) {
          deleteQuietly(targetFile);
          JSObject res = new JSObject();
          res.put("valid", false);
          res.put("reason", "SHA256_MISMATCH");
          call.resolve(res);
          return;
        }

        PackageInfo installedPkg = getInstalledPackageInfo(ctx);
        String installedAppId = ctx.getPackageName();
        long installedVersionCode = PackageInfoCompat.getLongVersionCode(installedPkg);
        String installedCert = extractSigningCertSha256(installedPkg);

        PackageManager pm = ctx.getPackageManager();
        int archiveFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
            ? (PackageManager.GET_SIGNING_CERTIFICATES | PackageManager.GET_SIGNATURES)
            : PackageManager.GET_SIGNATURES;
        PackageInfo archiveInfo = pm.getPackageArchiveInfo(targetFile.getAbsolutePath(), archiveFlags);
        if (archiveInfo == null || archiveInfo.packageName == null) {
          deleteQuietly(targetFile);
          JSObject res = new JSObject();
          res.put("valid", false);
          res.put("reason", "CORRUPT_APK");
          call.resolve(res);
          return;
        }

        if (
            !installedAppId.equals(archiveInfo.packageName) ||
            (!expectedAppId.isEmpty() && !expectedAppId.equals(archiveInfo.packageName))
        ) {
          deleteQuietly(targetFile);
          JSObject res = new JSObject();
          res.put("valid", false);
          res.put("reason", "APP_ID_MISMATCH");
          call.resolve(res);
          return;
        }

        long archiveVersionCode = PackageInfoCompat.getLongVersionCode(archiveInfo);
        if (archiveVersionCode <= installedVersionCode) {
          deleteQuietly(targetFile);
          JSObject res = new JSObject();
          res.put("valid", false);
          res.put("reason", "VERSION_NOT_NEWER");
          call.resolve(res);
          return;
        }
        if (expectedVersionCode > 0 && archiveVersionCode != expectedVersionCode) {
          deleteQuietly(targetFile);
          JSObject res = new JSObject();
          res.put("valid", false);
          res.put("reason", "VERSION_CODE_MISMATCH");
          call.resolve(res);
          return;
        }

        String archiveCertSha256 = extractSigningCertSha256(archiveInfo);
        if (
            archiveCertSha256.isEmpty() ||
            (!installedCert.isEmpty() && !archiveCertSha256.equals(installedCert)) ||
            (!expectedCertSha256.isEmpty() && !archiveCertSha256.equals(expectedCertSha256))
        ) {
          deleteQuietly(targetFile);
          JSObject res = new JSObject();
          res.put("valid", false);
          res.put("reason", "SIGNING_CERT_MISMATCH");
          call.resolve(res);
          return;
        }

        JSObject res = new JSObject();
        res.put("valid", true);
        res.put("filePath", targetFile.getAbsolutePath());
        res.put("fileName", targetFile.getName());
        res.put("sizeBytes", actualSize);
        res.put("sha256", actualSha256);
        res.put("signingCertSha256", archiveCertSha256);
        res.put("appId", archiveInfo.packageName);
        res.put("versionCode", archiveVersionCode);
        res.put("versionName", archiveInfo.versionName != null ? archiveInfo.versionName : "");
        call.resolve(res);
      } catch (Exception e) {
        JSObject res = new JSObject();
        res.put("valid", false);
        res.put("reason", "VERIFY_ERROR");
        call.resolve(res);
      }
    });
  }

  @PluginMethod
  @SuppressWarnings("deprecation")
  public void downloadAndVerifyApk(PluginCall call) {
    if (!downloadActive.compareAndSet(false, true)) {
      call.reject("Halihazırda devam eden bir APK indirmesi var.", "DOWNLOAD_IN_PROGRESS");
      return;
    }

    String rawUrl = safeTrim(call.getString("downloadUrl"));
    String releaseId = safeTrim(call.getString("releaseId"));
    String expectedAppId = safeTrim(call.getString("expectedAppId"));
    Long expectedVersionCodeObj = call.getLong("expectedVersionCode");
    long expectedVersionCode = expectedVersionCodeObj != null ? expectedVersionCodeObj : 0L;
    Long expectedSizeObj = call.getLong("expectedSizeBytes");
    long expectedSizeBytes = expectedSizeObj != null ? expectedSizeObj : 0L;
    String expectedSha256 = safeTrim(call.getString("expectedSha256")).toLowerCase(Locale.ROOT);
    String expectedCertSha256 = normalizeCertHex(call.getString("expectedSigningCertSha256"));

    if (!isTrustedDownloadUrl(rawUrl)) {
      downloadActive.set(false);
      call.reject("Güvenli olmayan veya yetkisiz indirme adresi reddedildi.", "UNTRUSTED_URL");
      return;
    }

    if (!SHA256_HEX_PATTERN.matcher(expectedSha256).matches() || expectedSizeBytes < MIN_APK_BYTES) {
      downloadActive.set(false);
      call.reject(
          "APK doğrulaması için tam 64 karakter SHA-256 ve geçerli dosya boyutu gereklidir.",
          "INVALID_MANIFEST"
      );
      return;
    }

    if (expectedCertSha256.isEmpty() || !CERT_SHA256_PATTERN.matcher(expectedCertSha256).matches()) {
      downloadActive.set(false);
      call.reject("APK imza sertifikası bilgisi eksik.", "INVALID_CERT_MANIFEST");
      return;
    }

    downloadCancelled.set(false);

    executor.execute(() -> {
      File partFile = null;
      try {
        Context ctx = getContext();
        PackageInfo installedPkg = getInstalledPackageInfo(ctx);
        String installedAppId = ctx.getPackageName();
        long installedVersionCode = PackageInfoCompat.getLongVersionCode(installedPkg);
        String installedCert = extractSigningCertSha256(installedPkg);

        if (!expectedAppId.isEmpty() && !expectedAppId.equals(installedAppId)) {
          call.reject("Uygulama paket kimliği uyuşmuyor.", "APP_ID_MISMATCH");
          return;
        }
        if (expectedVersionCode > 0 && expectedVersionCode <= installedVersionCode) {
          call.reject("Yüklü sürüm zaten güncel veya daha yeni.", "VERSION_NOT_NEWER");
          return;
        }
        if (!installedCert.isEmpty() && !installedCert.equals(expectedCertSha256)) {
          call.reject(
              "Güncelleme imza sertifikası kurulu uygulama ile uyuşmuyor.",
              "SIGNING_CERT_MISMATCH"
          );
          return;
        }

        File updatesDir = new File(ctx.getFilesDir(), "updates");
        if (!updatesDir.exists() && !updatesDir.mkdirs()) {
          call.reject("Güncelleme klasörü oluşturulamadı.", "STORAGE_ERROR");
          return;
        }

        String safeRelease = releaseId.replaceAll("[^a-zA-Z0-9_-]", "_");
        if (safeRelease.isEmpty()) {
          safeRelease = "rel_" + System.currentTimeMillis();
        }
        String finalName = "Vardiya112-vc" + expectedVersionCode + "-" + safeRelease + ".apk";
        File finalFile = new File(updatesDir, finalName);
        partFile = new File(updatesDir, finalName + ".part");
        if (partFile.exists()) {
          partFile.delete();
        }

        HttpURLConnection conn = openTrustedHttpsConnection(rawUrl);
        int responseCode = conn.getResponseCode();
        if (responseCode < 200 || responseCode >= 300) {
          conn.disconnect();
          call.reject("APK indirilemedi (HTTP " + responseCode + ").", "HTTP_" + responseCode);
          return;
        }

        long headerLength = conn.getContentLengthLong();
        if (headerLength > MAX_APK_BYTES) {
          conn.disconnect();
          call.reject("APK dosya boyutu izin verilen sınırı aşıyor.", "SIZE_TOO_LARGE");
          return;
        }

        long totalBytes = headerLength > 0 ? headerLength : expectedSizeBytes;
        MessageDigest shaDigest = MessageDigest.getInstance("SHA-256");
        long downloaded = 0L;
        long lastProgressEmitAt = 0L;

        try (
            InputStream in = new BufferedInputStream(conn.getInputStream(), 32768);
            FileOutputStream out = new FileOutputStream(partFile)
        ) {
          byte[] buffer = new byte[32768];
          int bytesRead;
          while ((bytesRead = in.read(buffer)) != -1) {
            if (downloadCancelled.get()) {
              deleteQuietly(partFile);
              call.reject("İndirme kullanıcı tarafından iptal edildi.", "CANCELLED");
              return;
            }
            out.write(buffer, 0, bytesRead);
            shaDigest.update(buffer, 0, bytesRead);
            downloaded += bytesRead;

            if (downloaded > MAX_APK_BYTES) {
              deleteQuietly(partFile);
              call.reject("APK dosya boyutu izin verilen sınırı aşıyor.", "SIZE_TOO_LARGE");
              return;
            }

            long now = System.currentTimeMillis();
            if (now - lastProgressEmitAt >= 150L || (totalBytes > 0 && downloaded >= totalBytes)) {
              lastProgressEmitAt = now;
              int percent = totalBytes > 0
                  ? (int) Math.min(100L, Math.round((downloaded * 100.0) / totalBytes))
                  : 0;
              emitProgress("downloading", percent, downloaded, totalBytes);
            }
          }
          out.flush();
        } finally {
          conn.disconnect();
        }

        if (downloadCancelled.get()) {
          deleteQuietly(partFile);
          call.reject("İndirme kullanıcı tarafından iptal edildi.", "CANCELLED");
          return;
        }

        emitProgress("verifying", 100, downloaded, downloaded);

        if (downloaded != expectedSizeBytes) {
          deleteQuietly(partFile);
          call.reject(
              "İndirilen APK boyutu beklenen boyutla eşleşmiyor (beklenen="
                  + expectedSizeBytes + ", indirilen=" + downloaded + ").",
              "SIZE_MISMATCH"
          );
          return;
        }

        String actualSha256 = toHexLower(shaDigest.digest());
        if (!actualSha256.equals(expectedSha256)) {
          deleteQuietly(partFile);
          call.reject(
              "APK SHA-256 bütünlük doğrulaması başarısız. Dosya bozuk veya değiştirilmiş olabilir.",
              "SHA256_MISMATCH"
          );
          return;
        }

        // Parse downloaded APK via Android PackageManager (verifies archive, packageName, versionCode, and cert)
        PackageManager pm = ctx.getPackageManager();
        int archiveFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
            ? (PackageManager.GET_SIGNING_CERTIFICATES | PackageManager.GET_SIGNATURES)
            : PackageManager.GET_SIGNATURES;
        PackageInfo archiveInfo = pm.getPackageArchiveInfo(partFile.getAbsolutePath(), archiveFlags);
        if (archiveInfo == null || archiveInfo.packageName == null) {
          deleteQuietly(partFile);
          call.reject("İndirilen APK paketi Android tarafından ayrıştırılamadı (bozuk paket).", "CORRUPT_APK");
          return;
        }

        if (!installedAppId.equals(archiveInfo.packageName)) {
          deleteQuietly(partFile);
          call.reject(
              "APK paket kimliği uyuşmuyor: " + archiveInfo.packageName,
              "APP_ID_MISMATCH"
          );
          return;
        }

        long archiveVersionCode = PackageInfoCompat.getLongVersionCode(archiveInfo);
        if (archiveVersionCode <= installedVersionCode) {
          deleteQuietly(partFile);
          call.reject(
              "APK sürüm kodu (" + archiveVersionCode + ") kurulu sürümden (" + installedVersionCode + ") büyük değil.",
              "VERSION_NOT_NEWER"
          );
          return;
        }

        if (expectedVersionCode > 0 && archiveVersionCode != expectedVersionCode) {
          deleteQuietly(partFile);
          call.reject(
              "APK içindeki sürüm kodu manifesto ile uyuşmuyor.",
              "VERSION_CODE_MISMATCH"
          );
          return;
        }

        String archiveCertSha256 = extractSigningCertSha256(archiveInfo);
        if (
            archiveCertSha256.isEmpty() ||
            !archiveCertSha256.equals(expectedCertSha256) ||
            (!installedCert.isEmpty() && !archiveCertSha256.equals(installedCert))
        ) {
          deleteQuietly(partFile);
          call.reject(
              "APK imza sertifikası mevcut kurulu uygulama ile uyuşmuyor. Güvenlik nedeniyle yükleme durduruldu.",
              "SIGNING_CERT_MISMATCH"
          );
          return;
        }

        if (finalFile.exists()) {
          finalFile.delete();
        }
        if (!partFile.renameTo(finalFile)) {
          deleteQuietly(partFile);
          call.reject("Doğrulanmış APK kaydedilemedi.", "STORAGE_ERROR");
          return;
        }

        JSObject result = new JSObject();
        result.put("verified", true);
        result.put("filePath", finalFile.getAbsolutePath());
        result.put("fileName", finalFile.getName());
        result.put("sizeBytes", downloaded);
        result.put("sha256", actualSha256);
        result.put("signingCertSha256", archiveCertSha256);
        result.put("appId", archiveInfo.packageName);
        result.put("versionCode", archiveVersionCode);
        result.put("versionName", archiveInfo.versionName != null ? archiveInfo.versionName : "");
        call.resolve(result);
      } catch (Exception e) {
        deleteQuietly(partFile);
        call.reject("APK indirme veya doğrulama hatası: " + e.getMessage(), "DOWNLOAD_ERROR", e);
      } finally {
        downloadActive.set(false);
      }
    });
  }

  @PluginMethod
  @SuppressWarnings("deprecation")
  public void installVerifiedApk(PluginCall call) {
    String rawPath = safeTrim(call.getString("filePath"));
    if (rawPath.isEmpty()) {
      call.reject("Yüklenecek APK dosya yolu eksik.", "MISSING_FILE_PATH");
      return;
    }

    Context ctx = getContext();
    if (!hasPackageInstallPermission(ctx)) {
      call.reject(
          "Bilinmeyen kaynaklardan uygulama yükleme izni verilmedi.",
          "PERMISSION_REQUIRED"
      );
      return;
    }

    try {
      File updatesDir = new File(ctx.getFilesDir(), "updates").getCanonicalFile();
      File targetFile = new File(rawPath).getCanonicalFile();
      if (!targetFile.getPath().startsWith(updatesDir.getPath() + File.separator) || !targetFile.exists()) {
        call.reject("Doğrulanmış APK dosyası bulunamadı veya geçersiz konum.", "INVALID_FILE");
        return;
      }

      Uri contentUri = FileProvider.getUriForFile(
          ctx,
          ctx.getPackageName() + ".fileprovider",
          targetFile
      );

      Intent installIntent = new Intent(Intent.ACTION_INSTALL_PACKAGE);
      installIntent.setDataAndType(contentUri, "application/vnd.android.package-archive");
      installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
      installIntent.putExtra(Intent.EXTRA_NOT_UNKNOWN_SOURCE, true);
      installIntent.putExtra(Intent.EXTRA_RETURN_RESULT, true);

      if (installIntent.resolveActivity(ctx.getPackageManager()) == null) {
        installIntent = new Intent(Intent.ACTION_VIEW);
        installIntent.setDataAndType(contentUri, "application/vnd.android.package-archive");
        installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
      }

      startActivityForResult(call, installIntent, "onInstallActivityResult");
    } catch (Exception e) {
      call.reject("Android sistem yükleyicisi açılamadı: " + e.getMessage(), "INSTALLER_ERROR", e);
    }
  }

  @ActivityCallback
  private void onInstallActivityResult(PluginCall call, ActivityResult result) {
    if (call == null) return;
    JSObject res = new JSObject();
    int code = result.getResultCode();
    res.put("launched", true);
    res.put("cancelled", code == Activity.RESULT_CANCELED);
    res.put("resultCode", code);
    call.resolve(res);
  }

  private void emitProgress(String state, int percent, long bytesDownloaded, long totalBytes) {
    JSObject payload = new JSObject();
    payload.put("state", state);
    payload.put("percent", percent);
    payload.put("bytesDownloaded", bytesDownloaded);
    payload.put("totalBytes", totalBytes);
    notifyListeners("apkDownloadProgress", payload);
  }

  private HttpURLConnection openTrustedHttpsConnection(String initialUrl) throws Exception {
    String currentUrl = initialUrl;
    for (int hop = 0; hop <= MAX_REDIRECTS; hop++) {
      if (!isTrustedDownloadUrl(currentUrl)) {
        throw new SecurityException("Yönlendirme hedefi güvenilir alan adı listesinde değil.");
      }
      URL url = new URL(currentUrl);
      HttpURLConnection conn = (HttpURLConnection) url.openConnection();
      conn.setInstanceFollowRedirects(false);
      conn.setConnectTimeout(CONNECT_TIMEOUT_MS);
      conn.setReadTimeout(READ_TIMEOUT_MS);
      conn.setRequestMethod("GET");
      conn.setRequestProperty("Accept", "application/vnd.android.package-archive, application/octet-stream");
      conn.setRequestProperty("Cache-Control", "no-cache");

      int status = conn.getResponseCode();
      if (status == 301 || status == 302 || status == 303 || status == 307 || status == 308) {
        String location = conn.getHeaderField("Location");
        conn.disconnect();
        if (location == null || location.trim().isEmpty()) {
          throw new IllegalStateException("Geçersiz HTTP yönlendirme başlığı.");
        }
        URL resolved = new URL(url, location.trim());
        currentUrl = resolved.toString();
        continue;
      }
      return conn;
    }
    throw new IllegalStateException("Çok fazla HTTP yönlendirmesi.");
  }

  private boolean isTrustedDownloadUrl(String rawUrl) {
    if (rawUrl == null || rawUrl.isEmpty() || rawUrl.length() > 1800) {
      return false;
    }
    try {
      Uri uri = Uri.parse(rawUrl);
      if (!"https".equalsIgnoreCase(uri.getScheme())) {
        return false;
      }
      if (uri.getUserInfo() != null && !uri.getUserInfo().isEmpty()) {
        return false;
      }
      String host = uri.getHost();
      if (host == null) return false;
      String lowerHost = host.toLowerCase(Locale.ROOT);
      if (
          lowerHost.equals("localhost") ||
          lowerHost.endsWith(".local") ||
          lowerHost.endsWith(".internal") ||
          lowerHost.contains(":") ||
          IPV4_PATTERN.matcher(lowerHost).matches()
      ) {
        return false;
      }
      return TRUSTED_HOSTS.contains(lowerHost)
          || lowerHost.endsWith(".run.app")
          || lowerHost.endsWith(".firebasestorage.app")
          || lowerHost.endsWith(".storage.googleapis.com");
    } catch (Exception e) {
      return false;
    }
  }

  private boolean hasPackageInstallPermission(Context ctx) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      return ctx.getPackageManager().canRequestPackageInstalls();
    }
    return true;
  }

  @SuppressWarnings("deprecation")
  private PackageInfo getInstalledPackageInfo(Context ctx) throws PackageManager.NameNotFoundException {
    PackageManager pm = ctx.getPackageManager();
    int flags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
        ? (PackageManager.GET_SIGNING_CERTIFICATES | PackageManager.GET_SIGNATURES)
        : PackageManager.GET_SIGNATURES;
    return pm.getPackageInfo(ctx.getPackageName(), flags);
  }

  @SuppressWarnings("deprecation")
  private String extractSigningCertSha256(PackageInfo pkgInfo) {
    try {
      Signature[] signatures = null;
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
        SigningInfo signingInfo = pkgInfo.signingInfo;
        if (signingInfo != null) {
          signatures = signingInfo.hasMultipleSigners()
              ? signingInfo.getApkContentsSigners()
              : signingInfo.getSigningCertificateHistory();
        }
      }
      if ((signatures == null || signatures.length == 0) && pkgInfo.signatures != null) {
        signatures = pkgInfo.signatures;
      }
      if (signatures == null || signatures.length == 0) {
        return "";
      }
      MessageDigest md = MessageDigest.getInstance("SHA-256");
      byte[] digest = md.digest(signatures[0].toByteArray());
      return toHexUpper(digest);
    } catch (Exception e) {
      return "";
    }
  }

  private String normalizeCertHex(String raw) {
    if (raw == null) return "";
    return raw.replaceAll("[:\\s-]", "").trim().toUpperCase(Locale.ROOT);
  }

  private String safeTrim(String raw) {
    return raw == null ? "" : raw.trim();
  }

  private void deleteQuietly(File f) {
    if (f != null && f.exists()) {
      //noinspection ResultOfMethodCallIgnored
      f.delete();
    }
  }

  private String toHexLower(byte[] bytes) {
    StringBuilder sb = new StringBuilder(bytes.length * 2);
    for (byte b : bytes) {
      sb.append(String.format(Locale.ROOT, "%02x", b));
    }
    return sb.toString();
  }

  private String toHexUpper(byte[] bytes) {
    StringBuilder sb = new StringBuilder(bytes.length * 2);
    for (byte b : bytes) {
      sb.append(String.format(Locale.ROOT, "%02X", b));
    }
    return sb.toString();
  }
}
