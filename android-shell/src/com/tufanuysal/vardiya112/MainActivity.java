package com.tufanuysal.vardiya112;

import android.Manifest;
import android.app.Activity;
import android.app.Dialog;
import android.app.KeyguardManager;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.OperationApplicationException;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Insets;
import android.location.LocationManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Message;
import android.os.RemoteException;
import android.provider.AlarmClock;
import android.provider.CalendarContract;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import android.view.Gravity;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Vardiya 112 Android kabuğu. Arayüz APK içindeki www/ klasöründen, uygulamanın kendi
 * adresinde açılır; canlı güncellemeler (OTA) bu kabuğun üstünde çalışır.
 *
 * Bu dosya değişirse android-shell/build.sh ile derlenip prebuilt/ klasörü de işlenmelidir.
 */
public class MainActivity extends Activity {
    /** Arayüz bu sayıya bakarak telefonun hangi özellikleri desteklediğini anlar. */
    static final int SHELL_VERSION = 4;

    private static final String APP_HOST = "vardiya112.web.app";
    private static final String APP_ORIGIN = "https://" + APP_HOST;
    private static final int REQUEST_FILE = 1001;
    private static final int REQUEST_CAMERA_PHOTO = 1002;
    private static final int REQUEST_OWNER_CHECK = 1003;
    private static final int REQUEST_PERMISSION = 2000;
    private static final String PREFS = "vardiya_shell";

    private static final String CAPACITOR_SHIM_JS = "(function(){if(window.__vardiyaCapInit)return;window.__vardiyaCapInit=true;window.__vardiyaBackCallb"
            + "acks=[];window.__triggerVardiyaBack=function(){  if(window.__vardiyaBackCallbacks.length>0){    for("
            + "var i=0;i<window.__vardiyaBackCallbacks.length;i++){      try{window.__vardiyaBackCallbacks[i]({canG"
            + "oBack:window.history.length>1});}catch(e){}    }    return true;  }  return false;};window.Capacitor"
            + "={  isNativePlatform:function(){return true;},  getPlatform:function(){return 'android';},  Plugins:"
            + "{    StatusBar:{      setOverlaysWebView:function(){return Promise.resolve();},      setStyle:functi"
            + "on(){return Promise.resolve();},      setBackgroundColor:function(opts){        try{if(opts&&opts.co"
            + "lor&&window.VardiyaNativeBridge){window.VardiyaNativeBridge.setStatusBarColor(opts.color);}}catch(e)"
            + "{}        return Promise.resolve();      }    },    Keyboard:{      setResizeMode:function(){return "
            + "Promise.resolve();}    },    Clipboard:{      write:function(opts){        try{if(opts&&window.Vardi"
            + "yaNativeBridge){window.VardiyaNativeBridge.copyToClipboard(String(opts.string||''));}}catch(e){}    "
            + "    return Promise.resolve();      }    },    Share:{      share:function(opts){        try{if(opts&"
            + "&window.VardiyaNativeBridge){window.VardiyaNativeBridge.shareText(String(opts.title||'Vardiya 112'),"
            + "String(opts.text||''),String(opts.url||''));}}catch(e){}        return Promise.resolve();      }    "
            + "},    App:{      addListener:function(evt,cb){        if(evt==='backButton'&&typeof cb==='function')"
            + "{window.__vardiyaBackCallbacks.push(cb);}        return {remove:function(){var idx=window.__vardiyaB"
            + "ackCallbacks.indexOf(cb);if(idx>=0)window.__vardiyaBackCallbacks.splice(idx,1);}};      },      exit"
            + "App:function(){try{if(window.VardiyaNativeBridge)window.VardiyaNativeBridge.exitApp();}catch(e){}}  "
            + "  }  }};})();";

    private interface PermissionDone {
        void onDone(boolean granted);
    }

    private static final class PermissionTask {
        final String kind;
        final PermissionDone done;

        PermissionTask(String kind, PermissionDone done) {
            this.kind = kind;
            this.done = done;
        }
    }

    private WebView webView;
    private Dialog activePopupDialog;
    private WebView activePopupWebView;
    private ValueCallback<Uri[]> filePathCallback;
    private Uri pendingPhotoUri;
    private File pendingPhotoFile;
    /** Android aynı anda tek izin penceresi gösterir; istekler sırayla işlenir. */
    private final ArrayDeque<PermissionTask> permissionQueue = new ArrayDeque<PermissionTask>();
    private PermissionTask activePermission;
    /** Ekran kilidi onayı bekleyen istek. */
    private String ownerCheckRequestId;
    /** Köprü yalnız uygulamanın kendi sayfası açıkken dosya, izin ve alarm işlemi yapar. */
    private volatile boolean onAppPage = true;

    // ---------------------------------------------------------------------
    // Açılış
    // ---------------------------------------------------------------------

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        Window window = getWindow();
        window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
        int background = Color.parseColor("#020617");
        paintSystemBars(background);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(background);
        webView = new WebView(this);
        webView.setBackgroundColor(background);
        configureWebViewSettings(webView);
        webView.addJavascriptInterface(new NativeBridge(), "VardiyaNativeBridge");
        webView.setWebViewClient(new AppWebViewClient());
        webView.setWebChromeClient(new AppChromeClient());
        webView.setDownloadListener(new DownloadListener() {
            @Override
            public void onDownloadStart(String url, String ua, String disposition, String mime, long length) {
                if (url != null && url.startsWith("http")) openView(Uri.parse(url));
            }
        });
        root.addView(webView, new FrameLayout.LayoutParams(-1, -1));
        rootView = root;
        root.setBackgroundColor(systemBarColor);
        keepContentOutOfSystemBars(root);
        setContentView(root);
        listenForSystemBack();

        ShellNotifications.ensureChannels(this);
        new Thread(new Runnable() {
            @Override
            public void run() {
                ShellFileProvider.cleanUp(getApplicationContext());
            }
        }).start();

        webView.loadUrl(APP_ORIGIN + "/index.html");
    }

    @Override
    protected void onResume() {
        super.onResume();
        // Bazı telefonlar başka uygulamadan dönünce simge rengini unutuyor.
        paintSystemBars(systemBarColor);
        // Kullanıcı ayarlardan izin açıp döndüyse arayüz durumu tazelesin.
        if (webView != null) {
            webView.evaluateJavascript(
                    "window.dispatchEvent(new Event('vardiya-shell-resume'))", null);
        }
    }

    private void configureWebViewSettings(WebView view) {
        WebSettings settings = view.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setGeolocationEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setSupportMultipleWindows(true);
        settings.setJavaScriptCanOpenWindowsAutomatically(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
        settings.setUserAgentString(buildCleanChromeUserAgent(settings.getUserAgentString()));
        CookieManager cookies = CookieManager.getInstance();
        cookies.setAcceptCookie(true);
        cookies.setAcceptThirdPartyCookies(view, true);
    }

    private static String buildCleanChromeUserAgent(String ua) {
        if (ua == null) {
            return "Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) "
                    + "Chrome/124.0.0.0 Mobile Safari/537.36";
        }
        return ua.replace("; wv)", ")").replace("; wv;", ";").replace("Version/4.0 ", "");
    }

    // ---------------------------------------------------------------------
    // APK içindeki dosyaları sunma
    // ---------------------------------------------------------------------

    private static boolean isAppUrl(Uri uri) {
        return uri != null
                && "https".equalsIgnoreCase(uri.getScheme())
                && APP_HOST.equalsIgnoreCase(uri.getHost());
    }

    private WebResourceResponse interceptAsset(WebResourceRequest request) {
        Uri uri = request.getUrl();
        if (!isAppUrl(uri)) return null;
        String path = uri.getPath();
        if (path == null || path.isEmpty() || "/".equals(path)) path = "/index.html";
        if (path.startsWith("/api/") || path.startsWith("/__/auth/")) return null;
        return serveAssetFile(path);
    }

    private WebResourceResponse serveAssetFile(String path) {
        String name = path.startsWith("/") ? path.substring(1) : path;
        if (name.isEmpty()) name = "index.html";
        InputStream stream = null;
        String servedName = name;
        try {
            stream = getAssets().open("www/" + name);
        } catch (IOException notFound) {
            if (!name.contains(".")) {
                servedName = "index.html";
                try {
                    stream = getAssets().open("www/index.html");
                } catch (IOException ignored) {
                    // 404 döner.
                }
            }
        }
        Map<String, String> headers = new HashMap<String, String>();
        headers.put("Access-Control-Allow-Origin", "*");
        headers.put("Cache-Control", "no-cache");
        if (stream == null) {
            return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", headers,
                    new ByteArrayInputStream("Not Found".getBytes(StandardCharsets.UTF_8)));
        }
        return new WebResourceResponse(guessMimeType(servedName), "UTF-8", 200, "OK", headers, stream);
    }

    private static String guessMimeType(String name) {
        String n = name.toLowerCase(Locale.ROOT);
        if (n.endsWith(".html") || n.endsWith(".htm")) return "text/html";
        if (n.endsWith(".js") || n.endsWith(".mjs")) return "application/javascript";
        if (n.endsWith(".css")) return "text/css";
        if (n.endsWith(".json") || n.endsWith(".webmanifest")) return "application/json";
        if (n.endsWith(".png")) return "image/png";
        if (n.endsWith(".jpg") || n.endsWith(".jpeg")) return "image/jpeg";
        if (n.endsWith(".webp")) return "image/webp";
        if (n.endsWith(".svg")) return "image/svg+xml";
        if (n.endsWith(".ico")) return "image/x-icon";
        if (n.endsWith(".woff2")) return "font/woff2";
        if (n.endsWith(".woff")) return "font/woff";
        if (n.endsWith(".ttf")) return "font/ttf";
        return "application/octet-stream";
    }

    private int systemBarColor = Color.BLACK;
    private FrameLayout rootView;

    /**
     * Android 15 ve sonrası uygulamayı ekranın tamamına çizer; durum çubuğu rengi de artık uygulamanın
     * kendi zeminidir. Sayfa çubukların ve klavyenin altında kalmasın diye kenarlar boşluk olarak bırakılır,
     * boşluklar sayfanın üst rengiyle boyanır.
     */
    private void keepContentOutOfSystemBars(View root) {
        if (Build.VERSION.SDK_INT < 35) return;
        root.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override
            public WindowInsets onApplyWindowInsets(View view, WindowInsets insets) {
                Insets bars = insets.getInsets(
                        WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                Insets keyboard = insets.getInsets(WindowInsets.Type.ime());
                view.setPadding(bars.left, bars.top, bars.right, Math.max(bars.bottom, keyboard.bottom));
                return WindowInsets.CONSUMED;
            }
        });
    }

    /** Android 16'yı hedefleyen uygulamalarda geri hareketi onBackPressed'e gelmez; aynı iş buradan yapılır. */
    private void listenForSystemBack() {
        if (Build.VERSION.SDK_INT < 36) return;
        getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                OnBackInvokedDispatcher.PRIORITY_DEFAULT, new OnBackInvokedCallback() {
                    @Override
                    public void onBackInvoked() {
                        handleBack();
                    }
                });
    }

    /** Durum çubuğunun rengi açıksa saat ve pil simgeleri koyu, koyuysa açık çizilir. */
    private void paintSystemBars(int color) {
        systemBarColor = color;
        Window window = getWindow();
        window.setStatusBarColor(color);
        window.setNavigationBarColor(color);
        double luminance = (0.299 * Color.red(color) + 0.587 * Color.green(color)
                + 0.114 * Color.blue(color)) / 255;
        if (rootView != null) rootView.setBackgroundColor(color);
        View decor = window.getDecorView();
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController controller = window.getInsetsController();
            if (controller != null) {
                int light = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                        | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                controller.setSystemBarsAppearance(luminance > 0.55 ? light : 0, light);
                return;
            }
        }
        int lightBars = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
        if (Build.VERSION.SDK_INT >= 26) lightBars |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        int flags = decor.getSystemUiVisibility();
        decor.setSystemUiVisibility(luminance > 0.55 ? flags | lightBars : flags & ~lightBars);
    }

    private boolean isLocationOn() {
        LocationManager manager = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
        if (manager == null) return false;
        if (Build.VERSION.SDK_INT >= 28) return manager.isLocationEnabled();
        return manager.isProviderEnabled(LocationManager.GPS_PROVIDER)
                || manager.isProviderEnabled(LocationManager.NETWORK_PROVIDER);
    }

    private boolean openView(Uri uri) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri));
            return true;
        } catch (RuntimeException e) {
            return false;
        }
    }

    private class AppWebViewClient extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            WebResourceResponse asset = interceptAsset(request);
            return asset != null ? asset : super.shouldInterceptRequest(view, request);
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (uri == null) return false;
            String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
            String url = uri.toString();
            boolean external = "mailto".equals(scheme) || "tel".equals(scheme)
                    || "whatsapp".equals(scheme) || "intent".equals(scheme)
                    || url.contains("/api/calendar/") || url.contains("/api/apk/");
            if (!external) return false;
            openView(uri);
            return true;
        }

        @Override
        public void onPageStarted(WebView view, String url, Bitmap favicon) {
            super.onPageStarted(view, url, favicon);
            onAppPage = url != null && isAppUrl(Uri.parse(url));
            view.evaluateJavascript(CAPACITOR_SHIM_JS, null);
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            super.onPageFinished(view, url);
            view.evaluateJavascript(CAPACITOR_SHIM_JS, null);
        }
    }

    // ---------------------------------------------------------------------
    // İzinler
    // ---------------------------------------------------------------------

    private static String[] permissionsFor(String kind) {
        if ("geolocation".equals(kind)) {
            return new String[] {
                    Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION};
        }
        if ("camera".equals(kind)) return new String[] {Manifest.permission.CAMERA};
        if ("calendar".equals(kind)) {
            return new String[] {Manifest.permission.READ_CALENDAR, Manifest.permission.WRITE_CALENDAR};
        }
        if ("microphone".equals(kind)) return new String[] {Manifest.permission.RECORD_AUDIO};
        if ("notifications".equals(kind) && Build.VERSION.SDK_INT >= 33) {
            return new String[] {"android.permission.POST_NOTIFICATIONS"};
        }
        return new String[0];
    }

    private boolean holdsAny(String[] permissions) {
        for (String permission : permissions) {
            if (checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED) return true;
        }
        return false;
    }

    private String permissionState(String kind) {
        if ("exactAlarm".equals(kind)) return ShiftAlarms.canScheduleExact(this) ? "granted" : "denied";
        String[] permissions = permissionsFor(kind);
        if ("notifications".equals(kind)) {
            if (ShellNotifications.enabled(this)) return "granted";
            if (permissions.length == 0) return "denied";
        }
        if (permissions.length == 0) return "unsupported";
        if (!"notifications".equals(kind) && holdsAny(permissions)) return "granted";
        SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        boolean askedBefore = prefs.getBoolean("asked_" + kind, false);
        // Bir kez soruldu ve Android artık pencere göstermiyorsa tek yol telefon ayarlarıdır.
        return askedBefore && !shouldShowRequestPermissionRationale(permissions[0]) ? "denied" : "prompt";
    }

    private void askPermission(String kind, PermissionDone done) {
        permissionQueue.add(new PermissionTask(kind, done));
        if (activePermission == null) runNextPermission();
    }

    private void runNextPermission() {
        PermissionTask task;
        while ((task = permissionQueue.poll()) != null) {
            String[] permissions = permissionsFor(task.kind);
            boolean granted = "granted".equals(permissionState(task.kind));
            if (granted || permissions.length == 0) {
                task.done.onDone(granted);
                continue;
            }
            activePermission = task;
            getSharedPreferences(PREFS, MODE_PRIVATE).edit().putBoolean("asked_" + task.kind, true).apply();
            requestPermissions(permissions, REQUEST_PERMISSION);
            return;
        }
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        PermissionTask task = activePermission;
        if (code != REQUEST_PERMISSION || task == null) {
            super.onRequestPermissionsResult(code, permissions, results);
            return;
        }
        activePermission = null;
        task.done.onDone("granted".equals(permissionState(task.kind)));
        if (activePermission == null) runNextPermission();
    }

    // ---------------------------------------------------------------------
    // Kamera, dosya seçici, konum ve giriş penceresi
    // ---------------------------------------------------------------------

    private class AppChromeClient extends WebChromeClient {
        @Override
        public void onGeolocationPermissionsShowPrompt(
                final String origin, final GeolocationPermissions.Callback callback) {
            if (!isAppUrl(Uri.parse(origin))) {
                callback.invoke(origin, false, false);
                return;
            }
            askPermission("geolocation", new PermissionDone() {
                @Override
                public void onDone(boolean granted) {
                    callback.invoke(origin, granted, false);
                }
            });
        }

        @Override
        public void onPermissionRequest(final PermissionRequest request) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    if (!isAppUrl(request.getOrigin())) {
                        request.deny();
                        return;
                    }
                    grantNext(request, 0, new ArrayList<String>());
                }
            });
        }

        /** Sayfanın istediği kaynakları sırayla sorar, yalnız izin verilenleri açar. */
        private void grantNext(final PermissionRequest request, final int index, final List<String> granted) {
            final String[] resources = request.getResources();
            if (index >= resources.length) {
                if (granted.isEmpty()) request.deny();
                else request.grant(granted.toArray(new String[0]));
                return;
            }
            final String resource = resources[index];
            String kind = PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource)
                    ? "microphone"
                    : PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource) ? "camera" : null;
            if (kind == null) {
                grantNext(request, index + 1, granted);
                return;
            }
            askPermission(kind, new PermissionDone() {
                @Override
                public void onDone(boolean ok) {
                    if (ok) granted.add(resource);
                    grantNext(request, index + 1, granted);
                }
            });
        }

        @Override
        public boolean onShowFileChooser(
                WebView view, ValueCallback<Uri[]> callback, final FileChooserParams params) {
            finishFileChooser(null);
            filePathCallback = callback;
            if (params.isCaptureEnabled() && acceptsImages(params)) {
                askPermission("camera", new PermissionDone() {
                    @Override
                    public void onDone(boolean granted) {
                        if (!granted || !openCamera()) openPicker(params);
                    }
                });
                return true;
            }
            return openPicker(params);
        }

        @Override
        public boolean onCreateWindow(WebView view, boolean dialog, boolean userGesture, Message resultMsg) {
            openPopup(resultMsg);
            return true;
        }

        @Override
        public void onCloseWindow(WebView window) {
            closeActivePopup();
        }
    }

    private static boolean acceptsImages(WebChromeClient.FileChooserParams params) {
        String[] types = params.getAcceptTypes();
        if (types == null) return false;
        for (String type : types) if (type != null && type.contains("image")) return true;
        return false;
    }

    private void finishFileChooser(Uri[] result) {
        ValueCallback<Uri[]> callback = filePathCallback;
        filePathCallback = null;
        if (callback != null) callback.onReceiveValue(result);
    }

    private boolean openPicker(WebChromeClient.FileChooserParams params) {
        List<String> mimes = new ArrayList<String>();
        boolean onlyMimes = true;
        String[] accept = params.getAcceptTypes();
        if (accept != null) {
            for (String group : accept) {
                for (String type : (group == null ? "" : group).split(",")) {
                    String clean = type.trim();
                    if (clean.isEmpty()) continue;
                    if (clean.contains("/")) mimes.add(clean);
                    else onlyMimes = false;
                }
            }
        }
        Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        if (mimes.size() == 1 && onlyMimes) {
            intent.setType(mimes.get(0));
        } else {
            intent.setType("*/*");
            if (onlyMimes && !mimes.isEmpty()) {
                intent.putExtra(Intent.EXTRA_MIME_TYPES, mimes.toArray(new String[0]));
            }
        }
        intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,
                params.getMode() == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE);
        try {
            startActivityForResult(Intent.createChooser(intent, "Dosya seç"), REQUEST_FILE);
            return true;
        } catch (ActivityNotFoundException e) {
            finishFileChooser(null);
            return true;
        }
    }

    private boolean openCamera() {
        try {
            pendingPhotoFile = ShellFileProvider.write(
                    this, "foto_" + System.currentTimeMillis() + ".jpg", new byte[0]);
            pendingPhotoUri = ShellFileProvider.uriFor(this, pendingPhotoFile);
            Intent intent = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
            intent.putExtra(MediaStore.EXTRA_OUTPUT, pendingPhotoUri);
            intent.setClipData(ClipData.newRawUri("", pendingPhotoUri));
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            startActivityForResult(intent, REQUEST_CAMERA_PHOTO);
            return true;
        } catch (IOException e) {
            return false;
        } catch (RuntimeException e) {
            return false;
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == REQUEST_OWNER_CHECK) {
            String requestId = ownerCheckRequestId;
            ownerCheckRequestId = null;
            if (requestId != null) {
                boolean confirmed = resultCode == RESULT_OK;
                reply(requestId, result(confirmed, "error", confirmed ? "" : "cancelled"));
            }
            return;
        }
        if (requestCode == REQUEST_CAMERA_PHOTO) {
            boolean taken = resultCode == RESULT_OK && pendingPhotoFile != null && pendingPhotoFile.length() > 0;
            finishFileChooser(taken ? new Uri[] {pendingPhotoUri} : null);
            pendingPhotoUri = null;
            pendingPhotoFile = null;
            return;
        }
        if (requestCode == REQUEST_FILE) {
            Uri[] picked = null;
            if (resultCode == RESULT_OK && data != null) {
                ClipData clip = data.getClipData();
                if (clip != null && clip.getItemCount() > 0) {
                    picked = new Uri[clip.getItemCount()];
                    for (int i = 0; i < picked.length; i++) picked[i] = clip.getItemAt(i).getUri();
                } else if (data.getData() != null) {
                    picked = new Uri[] {data.getData()};
                }
            }
            finishFileChooser(picked);
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    private void openPopup(Message resultMsg) {
        destroyPopup();
        float density = getResources().getDisplayMetrics().density;
        int padX = (int) (density * 14);
        int padY = (int) (density * 10);

        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.setBackgroundColor(Color.parseColor("#0f172a"));
        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setBackgroundColor(Color.parseColor("#020617"));
        bar.setPadding(padX, padY, padX, padY);
        TextView title = new TextView(this);
        title.setText("Google Güvenli Giriş");
        title.setTextColor(Color.WHITE);
        title.setTextSize(14);
        bar.addView(title, new LinearLayout.LayoutParams(0, -2, 1));
        TextView close = new TextView(this);
        close.setText("Kapat ✕");
        close.setTextColor(Color.parseColor("#f87171"));
        close.setTextSize(13);
        close.setPadding(padX, padY, 4, padY);
        close.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                closeActivePopup();
            }
        });
        bar.addView(close);

        final WebView popup = new WebView(this);
        configureWebViewSettings(popup);
        popup.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                WebResourceResponse asset = interceptAsset(request);
                return asset != null ? asset : super.shouldInterceptRequest(view, request);
            }
        });
        popup.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onCloseWindow(WebView window) {
                closeActivePopup();
            }
        });
        layout.addView(bar, new LinearLayout.LayoutParams(-1, -2));
        layout.addView(popup, new LinearLayout.LayoutParams(-1, 0, 1));
        keepContentOutOfSystemBars(layout);

        final Dialog dialog = new Dialog(this, android.R.style.Theme_DeviceDefault_NoActionBar);
        dialog.setContentView(layout);
        if (dialog.getWindow() != null) dialog.getWindow().setLayout(-1, -1);
        dialog.setOnDismissListener(new DialogInterface.OnDismissListener() {
            @Override
            public void onDismiss(DialogInterface d) {
                popup.destroy();
                if (activePopupWebView == popup) activePopupWebView = null;
                if (activePopupDialog == dialog) activePopupDialog = null;
            }
        });
        activePopupDialog = dialog;
        activePopupWebView = popup;
        dialog.show();
        ((WebView.WebViewTransport) resultMsg.obj).setWebView(popup);
        resultMsg.sendToTarget();
    }

    private void destroyPopup() {
        Dialog dialog = activePopupDialog;
        if (dialog != null) {
            try {
                dialog.dismiss();
            } catch (RuntimeException ignored) {
                // Pencere zaten kapanmış.
            }
        }
        activePopupDialog = null;
    }

    private void closeActivePopup() {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                destroyPopup();
            }
        });
    }

    @Override
    public void onBackPressed() {
        handleBack();
    }

    private void handleBack() {
        if (activePopupDialog != null && activePopupDialog.isShowing()) {
            closeActivePopup();
            return;
        }
        if (webView == null) {
            finish();
            return;
        }
        webView.evaluateJavascript(
                "window.__triggerVardiyaBack && window.__triggerVardiyaBack()", new ValueCallback<String>() {
                    @Override
                    public void onReceiveValue(String handled) {
                        if ("true".equals(handled)) return;
                        if (webView.canGoBack()) webView.goBack();
                        else finish();
                    }
                });
    }

    // ---------------------------------------------------------------------
    // Arayüzün çağırdığı köprü (window.VardiyaNativeBridge)
    // ---------------------------------------------------------------------

    private void reply(final String requestId, final JSONObject result) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                webView.evaluateJavascript("window.__vardiyaShellReply&&window.__vardiyaShellReply("
                        + JSONObject.quote(requestId) + "," + result.toString() + ")", null);
            }
        });
    }

    private static JSONObject result(boolean ok, String key, String value) {
        JSONObject out = new JSONObject();
        try {
            out.put("ok", ok);
            if (key != null) out.put(key, value);
        } catch (JSONException ignored) {
            // Yalnız metin yazılıyor.
        }
        return out;
    }

    private class NativeBridge {
        @JavascriptInterface
        public int getShellVersion() {
            return SHELL_VERSION;
        }

        @JavascriptInterface
        public void copyToClipboard(final String text) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    ClipboardManager clipboard = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                    if (clipboard != null) clipboard.setPrimaryClip(ClipData.newPlainText("Vardiya 112", text));
                }
            });
        }

        @JavascriptInterface
        public void shareText(final String title, final String text, final String url) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    String body = text == null ? "" : text;
                    if (url != null && !url.isEmpty() && !body.contains(url)) {
                        body = body.isEmpty() ? url : body + "\n" + url;
                    }
                    Intent send = new Intent(Intent.ACTION_SEND);
                    send.setType("text/plain");
                    send.putExtra(Intent.EXTRA_SUBJECT, title == null ? "Vardiya 112" : title);
                    send.putExtra(Intent.EXTRA_TEXT, body);
                    startActivity(Intent.createChooser(send, title == null ? "Paylaş" : title));
                }
            });
        }

        @JavascriptInterface
        public void openExternalUrl(final String url) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    if (url != null) openView(Uri.parse(url));
                }
            });
        }

        @JavascriptInterface
        public void setStatusBarColor(final String hexColor) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        paintSystemBars(Color.parseColor(hexColor));
                    } catch (RuntimeException ignored) {
                        // Geçersiz renk: mevcut renk kalır.
                    }
                }
            });
        }

        @JavascriptInterface
        public void exitApp() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    finish();
                }
            });
        }

        // --- İzinler ---

        @JavascriptInterface
        public String getPermissionStates() {
            JSONObject out = new JSONObject();
            try {
                for (String kind : new String[] {
                        "geolocation", "camera", "microphone", "notifications", "exactAlarm", "calendar"}) {
                    out.put(kind, permissionState(kind));
                }
            } catch (JSONException ignored) {
                // Yalnız metin yazılıyor.
            }
            return out.toString();
        }

        @JavascriptInterface
        public void requestPermission(final String kind, final String requestId) {
            if (!onAppPage) return;
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    askPermission(kind, new PermissionDone() {
                        @Override
                        public void onDone(boolean granted) {
                            reply(requestId, result(granted, "state", permissionState(kind)));
                        }
                    });
                }
            });
        }

        /**
         * Telefonun kendi ekran kilidi ekranını açar (parmak izi, yüz, PIN ya da desen). Bu bilgiler uygulamaya
         * gelmez; yalnız doğrulanıp doğrulanmadığı döner. Telefonda ekran kilidi yoksa error "no-lock" olur.
         */
        @JavascriptInterface
        public void confirmDeviceOwner(final String title, final String message, final String requestId) {
            if (!onAppPage) return;
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    if (ownerCheckRequestId != null) {
                        reply(requestId, result(false, "error", "cancelled"));
                        return;
                    }
                    KeyguardManager keyguard = (KeyguardManager) getSystemService(Context.KEYGUARD_SERVICE);
                    Intent intent = keyguard == null ? null : keyguard.createConfirmDeviceCredentialIntent(title, message);
                    if (intent == null) {
                        reply(requestId, result(false, "error", "no-lock"));
                        return;
                    }
                    ownerCheckRequestId = requestId;
                    try {
                        startActivityForResult(intent, REQUEST_OWNER_CHECK);
                    } catch (ActivityNotFoundException e) {
                        ownerCheckRequestId = null;
                        reply(requestId, result(false, "error", "no-lock"));
                    }
                }
            });
        }

        @JavascriptInterface
        public void openSettings(final String section) {
            if (!onAppPage) return;
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    Uri self = Uri.fromParts("package", getPackageName(), null);
                    Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, self);
                    if ("notifications".equals(section) && Build.VERSION.SDK_INT >= 26) {
                        intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                        intent.putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
                    } else if ("exactAlarm".equals(section) && Build.VERSION.SDK_INT >= 31) {
                        intent = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, self);
                    } else if ("location".equals(section)) {
                        intent = new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS);
                    }
                    try {
                        startActivity(intent);
                    } catch (RuntimeException e) {
                        startActivity(new Intent(Settings.ACTION_SETTINGS));
                    }
                }
            });
        }

        // --- Dosyalar ---

        /** action: "share" paylaşım penceresi, "open" uygun uygulamada açar, "save" İndirilenler'e kaydeder. */
        @JavascriptInterface
        public void deliverFile(String base64, final String fileName, final String mimeType,
                final String title, final String action, final String requestId) {
            if (!onAppPage) return;
            try {
                byte[] data = Base64.decode(base64, Base64.DEFAULT);
                if ("save".equals(action) && Build.VERSION.SDK_INT >= 29) {
                    DownloadsStore.save(MainActivity.this, ShellFileProvider.safeName(fileName), mimeType, data);
                    runOnUiThread(new Runnable() {
                        @Override
                        public void run() {
                            Toast.makeText(MainActivity.this,
                                    "İndirilenler klasörüne kaydedildi", Toast.LENGTH_LONG).show();
                        }
                    });
                    if (requestId != null) reply(requestId, result(true, "method", "saved"));
                    return;
                }
                File file = ShellFileProvider.write(MainActivity.this, fileName, data);
                final Uri uri = ShellFileProvider.uriFor(MainActivity.this, file);
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        String method = "open".equals(action) && openFile(uri, mimeType) ? "opened" : "";
                        if (method.isEmpty()) method = sendFile(uri, mimeType, title) ? "shared" : "";
                        if (requestId != null) reply(requestId, result(!method.isEmpty(), "method", method));
                    }
                });
            } catch (IOException e) {
                if (requestId != null) reply(requestId, result(false, "error", "write"));
            } catch (IllegalArgumentException e) {
                if (requestId != null) reply(requestId, result(false, "error", "data"));
            }
        }

        /** Takvim dosyasını yalnız takvim uygulamasında açar; metin okuyan uygulamalara gitmez. */
        private boolean openInCalendarApp(Uri uri) {
            Intent apps = new Intent(Intent.ACTION_MAIN);
            apps.addCategory(Intent.CATEGORY_APP_CALENDAR);
            for (ResolveInfo app : getPackageManager().queryIntentActivities(apps, 0)) {
                Intent view = new Intent(Intent.ACTION_VIEW);
                view.setDataAndType(uri, "text/calendar");
                view.setPackage(app.activityInfo.packageName);
                view.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                try {
                    startActivity(view);
                    return true;
                } catch (RuntimeException ignored) {
                    // Bu takvim uygulaması dosya açmıyor; sıradakine bakılır.
                }
            }
            return false;
        }

        private boolean openFile(Uri uri, String mimeType) {
            if ("text/calendar".equals(mimeType)) return openInCalendarApp(uri);
            Intent view = new Intent(Intent.ACTION_VIEW);
            view.setDataAndType(uri, mimeType);
            view.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            try {
                startActivity(view);
                return true;
            } catch (RuntimeException e) {
                return false;
            }
        }

        private boolean sendFile(Uri uri, String mimeType, String title) {
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType(mimeType);
            send.putExtra(Intent.EXTRA_STREAM, uri);
            if (title != null) send.putExtra(Intent.EXTRA_SUBJECT, title);
            send.setClipData(ClipData.newRawUri("", uri));
            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            Intent chooser = Intent.createChooser(send, title == null ? "Paylaş" : title);
            chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            try {
                startActivity(chooser);
                return true;
            } catch (RuntimeException e) {
                return false;
            }
        }

        // --- Konum ---

        /** Telefonun konum düğmesi açık mı (uygulama izninden ayrıdır). */
        @JavascriptInterface
        public boolean isLocationEnabled() {
            return isLocationOn();
        }

        // --- Telefon takvimi ---

        /** Verilen aralıkta bu kapsamın nöbetlerini telefon takviminde listeyle değiştirir. */
        @JavascriptInterface
        public void saveCalendarEvents(final String scope, final String from, final String to,
                final String itemsJson, final String requestId) {
            if (!onAppPage) return;
            if (!"granted".equals(permissionState("calendar"))) {
                reply(requestId, result(false, "error", "permission"));
                return;
            }
            new Thread(new Runnable() {
                @Override
                public void run() {
                    String error = "write";
                    try {
                        int count = PhoneCalendar.replaceRange(getApplicationContext(), scope,
                                Long.parseLong(from), Long.parseLong(to), new JSONArray(itemsJson));
                        if (count >= 0) error = null;
                    } catch (JSONException e) {
                        error = "data";
                    } catch (RemoteException e) {
                        error = "write";
                    } catch (OperationApplicationException e) {
                        error = "write";
                    } catch (RuntimeException e) {
                        error = "write";
                    }
                    reply(requestId, error == null
                            ? result(true, "method", "calendar") : result(false, "error", error));
                }
            }).start();
        }

        /** Telefonun takvim uygulamasını verilen günde açar. */
        @JavascriptInterface
        public void openCalendarAt(final String timeMs) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    openView(CalendarContract.CONTENT_URI.buildUpon()
                            .appendPath("time").appendPath(timeMs).build());
                }
            });
        }

        @JavascriptInterface
        public boolean removeCalendarEvents() {
            if (!onAppPage || !"granted".equals(permissionState("calendar"))) return false;
            try {
                return PhoneCalendar.removeAll(getApplicationContext());
            } catch (RuntimeException e) {
                return false;
            }
        }

        // --- Alarm ve bildirim ---

        /** Telefonun Saat uygulamasına alarm ekler (Saat uygulaması yalnız bir sonraki o saate kurar). */
        @JavascriptInterface
        public boolean setClockAlarm(int hour, int minute, String message) {
            if (!onAppPage) return false;
            Intent intent = new Intent(AlarmClock.ACTION_SET_ALARM);
            intent.putExtra(AlarmClock.EXTRA_HOUR, hour);
            intent.putExtra(AlarmClock.EXTRA_MINUTES, minute);
            intent.putExtra(AlarmClock.EXTRA_MESSAGE, message);
            intent.putExtra(AlarmClock.EXTRA_VIBRATE, true);
            intent.putExtra(AlarmClock.EXTRA_SKIP_UI, false);
            try {
                startActivity(intent);
                return true;
            } catch (RuntimeException e) {
                return false;
            }
        }

        /** [fromId, toId) aralığındaki alarmları verilen listeyle değiştirir; kurulan sayıyı döner. */
        @JavascriptInterface
        public int replaceAlarms(int fromId, int toId, String itemsJson) {
            if (!onAppPage) return -1;
            try {
                return ShiftAlarms.replaceRange(getApplicationContext(), fromId, toId, new JSONArray(itemsJson));
            } catch (JSONException e) {
                return -1;
            }
        }

        @JavascriptInterface
        public String getAlarms() {
            return ShiftAlarms.load(getApplicationContext()).toString();
        }

        /** Hemen bir deneme alarmı veya bildirimi gösterir. */
        @JavascriptInterface
        public boolean showNotification(String itemJson) {
            if (!onAppPage) return false;
            try {
                return ShellNotifications.show(getApplicationContext(), new JSONObject(itemJson));
            } catch (JSONException e) {
                return false;
            }
        }
    }
}
