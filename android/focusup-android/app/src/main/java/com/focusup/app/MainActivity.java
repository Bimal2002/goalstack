package com.focusup.app;

import android.Manifest;
import android.app.Activity;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Insets;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

/**
 * Hosts the GoalStack web app (bundled in assets/www) in a WebView and connects it to
 * Android alarms, the ringing service, sound pickers and file saving. Nothing leaves the phone.
 */
public class MainActivity extends Activity {
    static final String HOST = "appassets.androidplatform.net";
    static final String ORIGIN = "https://" + HOST + "/";
    private static final int REQ_CAMERA = 1, REQ_NOTIFY = 2, REQ_FILE = 3, REQ_SOUND_FILE = 4, REQ_SOUND_SYSTEM = 5;
    static final int REQ_DRIVE = 6;
    String pendingDriveId;

    WebView web;
    private PermissionRequest pendingPermission;
    private ValueCallback<Uri[]> fileCallback;
    private boolean pageLoaded = false;
    private String pendingRingId, pendingRingKind;
    private String pendingBlockApp, pendingBlockLock;
    volatile boolean ringing = false;
    private MediaPlayer previewPlayer;

    private static final Map<String, String> MIME = new HashMap<>();
    static {
        MIME.put("html", "text/html");
        MIME.put("js", "text/javascript");
        MIME.put("mjs", "text/javascript");
        MIME.put("css", "text/css");
        MIME.put("json", "application/json");
        MIME.put("webmanifest", "application/manifest+json");
        MIME.put("svg", "image/svg+xml");
        MIME.put("png", "image/png");
        MIME.put("wav", "audio/wav");
        MIME.put("wasm", "application/wasm");
        MIME.put("task", "application/octet-stream");
    }

    static Intent ringIntent(Context c, String id, String kind) {
        return new Intent(c, MainActivity.class).putExtra("ring", id).putExtra("kind", kind == null ? "alarm" : kind);
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        WebView.setWebContentsDebuggingEnabled(false);

        web = new WebView(this);
        web.setBackgroundColor(0xFF0B0D13);
        setContentView(web);
        applyInsets();

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setGeolocationEnabled(false);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setSupportMultipleWindows(false);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);

        web.addJavascriptInterface(new ProofBridge(this), "ProofNative");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                return serveAsset(req.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                return !HOST.equals(req.getUrl().getHost()); // never navigate away from the app
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                pageLoaded = true;
                if (pendingRingId != null) {
                    deliverRing(pendingRingId, pendingRingKind);
                    pendingRingId = null;
                } else if (pendingBlockApp != null) {
                    deliverBlock(pendingBlockApp, pendingBlockLock);
                }
                pendingBlockApp = null;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(new Runnable() {
                    @Override public void run() { handlePermission(request); }
                });
            }

            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                try {
                    startActivityForResult(params.createIntent(), REQ_FILE);
                } catch (Exception e) {
                    fileCallback = null;
                    return false;
                }
                return true;
            }
        });

        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT,
                    new OnBackInvokedCallback() { @Override public void onBackInvoked() { handleBack(); } });
        }

        Intent i = getIntent();
        String ring = i != null ? i.getStringExtra("ring") : null;
        if (ring != null) {
            prepareForRing();
            pendingRingId = ring;
            pendingRingKind = kindOf(i);
        } else if (i != null && i.getStringExtra("block") != null) {
            pendingBlockApp = i.getStringExtra("block");
            pendingBlockLock = i.getStringExtra("lock");
        }
        web.loadUrl(ORIGIN + "index.html");
        if (ring == null) askNotificationPermission();
        Scheduler.reschedule(this);
    }

    /** Android 15+ draws behind the system bars, so pad the page to keep it clear of them and the keyboard. */
    private void applyInsets() {
        if (Build.VERSION.SDK_INT < 35) return;
        web.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override
            public WindowInsets onApplyWindowInsets(View v, WindowInsets insets) {
                Insets b = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(b.left, b.top, b.right, b.bottom);
                return WindowInsets.CONSUMED;
            }
        });
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        String ring = intent.getStringExtra("ring");
        if (ring != null) {
            prepareForRing();
            if (pageLoaded) deliverRing(ring, kindOf(intent));
            else { pendingRingId = ring; pendingRingKind = kindOf(intent); }
        } else if (intent.getStringExtra("block") != null) {
            if (pageLoaded) deliverBlock(intent.getStringExtra("block"), intent.getStringExtra("lock"));
            else { pendingBlockApp = intent.getStringExtra("block"); pendingBlockLock = intent.getStringExtra("lock"); }
        }
    }

    /** The reel counter closed a short-video feed: show why, with options to leave or earn time. */
    private void deliverBlock(String app, String lock) {
        String a = app != null && app.matches("[a-z]{2}") ? app : "";
        String l = lock != null && lock.length() < 2000 ? lock : "null";
        web.evaluateJavascript("window.focusBlocked && window.focusBlocked(" + JSONObject.quote(a) + "," + JSONObject.quote(l) + ")", null);
    }

    void goHome() {
        try {
            startActivity(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (Exception e) {
            moveTaskToBack(true);
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        FocusWidget.updateAll(this);
        AppWatchService.sync(this);
        if (!pageLoaded) return;
        web.evaluateJavascript("window.proofNativeResume && window.proofNativeResume()", null);
        // Reopened from the launcher or notification while an alarm is ringing: show the steps again.
        String id = RingService.currentId;
        if (RingService.running && id != null && id.length() > 0 && !ringing) {
            prepareForRing();
            deliverRing(id, RingService.currentKind);
        }
    }

    @Override
    protected void onPause() {
        stopPreview();
        super.onPause();
    }

    private static String kindOf(Intent i) {
        String k = i.getStringExtra("kind");
        return "backup".equals(k) ? "backup" : "alarm";
    }

    private void deliverRing(String id, String kind) {
        web.evaluateJavascript("window.proofNativeRing && window.proofNativeRing(" + JSONObject.quote(id) + "," + JSONObject.quote(kind == null ? "alarm" : kind) + ")", null);
    }

    /** Show over the lock screen and turn the screen on. */
    private void prepareForRing() {
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        } else {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }

    void setRinging(boolean on) {
        ringing = on;
        if (on) {
            prepareForRing();
            setVolumeControlStream(AudioManager.STREAM_ALARM);
        } else {
            getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(false); setTurnScreenOn(false); }
            else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
            setVolumeControlStream(AudioManager.USE_DEFAULT_STREAM_TYPE);
        }
    }

    private WebResourceResponse serveAsset(Uri url) {
        if (!HOST.equals(url.getHost()) || !"https".equals(url.getScheme())) {
            // Block every outside request: the app works fully offline and sends nothing anywhere.
            return new WebResourceResponse("text/plain", "utf-8", 403, "Blocked", null, new ByteArrayInputStream(new byte[0]));
        }
        String path = url.getPath();
        if (path == null || path.equals("/") || path.isEmpty()) path = "/index.html";
        if (path.contains("..") || !path.matches("/[A-Za-z0-9_./-]+")) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0]));
        }
        String ext = path.substring(path.lastIndexOf('.') + 1).toLowerCase();
        String mime = MIME.containsKey(ext) ? MIME.get(ext) : "application/octet-stream";
        try {
            InputStream in = getAssets().open("www" + path);
            Map<String, String> headers = new HashMap<>();
            headers.put("Cache-Control", "no-cache");
            headers.put("X-Content-Type-Options", "nosniff");
            return new WebResourceResponse(mime, mime.startsWith("text") || mime.contains("json") ? "utf-8" : null, 200, "OK", headers, in);
        } catch (Exception e) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0]));
        }
    }

    // ---------- Back ----------
    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (Build.VERSION.SDK_INT >= 33) { super.onBackPressed(); return; } // handled by OnBackInvokedCallback
        handleBack();
    }

    private void handleBack() {
        if (ringing) {
            Toast.makeText(this, "Finish your steps to stop the alarm.", Toast.LENGTH_SHORT).show();
            return;
        }
        web.evaluateJavascript("window.proofNativeBack ? window.proofNativeBack() : false", new ValueCallback<String>() {
            @Override public void onReceiveValue(String handled) {
                if (!"true".equals(handled)) moveTaskToBack(true);
            }
        });
    }

    // ---------- Permissions ----------
    private void handlePermission(PermissionRequest request) {
        boolean wantsCamera = false;
        for (String r : request.getResources()) if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)) wantsCamera = true;
        if (!wantsCamera || !HOST.equals(request.getOrigin().getHost())) { request.deny(); return; }
        if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
            request.grant(new String[] {PermissionRequest.RESOURCE_VIDEO_CAPTURE});
        } else {
            if (pendingPermission != null) pendingPermission.deny();
            pendingPermission = request;
            requestPermissions(new String[] {Manifest.permission.CAMERA}, REQ_CAMERA);
        }
    }

    private void askNotificationPermission() {
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
                && !Scheduler.prefs(this).getBoolean("askedNotify", false)) {
            Scheduler.prefs(this).edit().putBoolean("askedNotify", true).apply();
            requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, REQ_NOTIFY);
        }
    }

    /** Status the web app shows on its "Fix before your next alarm" card. */
    String status() {
        JSONObject o = new JSONObject();
        try {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            android.os.PowerManager pm = (android.os.PowerManager) getSystemService(Context.POWER_SERVICE);
            String maker = Build.MANUFACTURER == null ? "" : Build.MANUFACTURER.toLowerCase();
            o.put("ok", true);
            o.put("notifications", nm.areNotificationsEnabled());
            o.put("exact", Scheduler.canExact(this));
            o.put("fullScreen", Build.VERSION.SDK_INT < 34 || nm.canUseFullScreenIntent());
            o.put("battery", pm.isIgnoringBatteryOptimizations(getPackageName()));
            o.put("aggressiveOem", maker.matches(".*(xiaomi|redmi|poco|oppo|realme|vivo|iqoo|oneplus|huawei|honor|meizu|asus|infinix|tecno|itel|lenovo).*"));
            o.put("manufacturer", Build.MANUFACTURER);
            o.put("reelCounter", ReelWatchService.isEnabled(this));
            long next = Scheduler.nextScheduled(this);
            if (next > System.currentTimeMillis()) o.put("next", next);
        } catch (Exception ignored) {
        }
        return o.toString();
    }

    void fix(String what) {
        Intent i;
        String pkg = "package:" + getPackageName();
        switch (what) {
            case "notifications":
                if (Build.VERSION.SDK_INT >= 33 && shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS)) {
                    requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, REQ_NOTIFY);
                    return;
                }
                i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
                break;
            case "exact":
                i = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse(pkg));
                break;
            case "fullscreen":
                i = new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse(pkg));
                break;
            case "battery":
            case "appinfo": // also where "Allow restricted settings" lives for apps installed from an APK file
                i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse(pkg));
                break;
            case "usage":
                i = new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS);
                break;
            case "overlay":
                i = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse(pkg));
                break;
            case "accessibility": {
                // Highlight our entry in the list when the phone supports it.
                String comp = new android.content.ComponentName(this, ReelWatchService.class).flattenToString();
                Bundle args = new Bundle();
                args.putString(":settings:fragment_args_key", comp);
                i = new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)
                        .putExtra(":settings:fragment_args_key", comp)
                        .putExtra(":settings:show_fragment_args", args);
                break;
            }
            default:
                return;
        }
        try {
            startActivity(i);
        } catch (Exception e) {
            startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse(pkg)));
        }
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] results) {
        boolean ok = results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED;
        if (code == REQ_CAMERA && pendingPermission != null) {
            if (ok) pendingPermission.grant(new String[] {PermissionRequest.RESOURCE_VIDEO_CAPTURE});
            else pendingPermission.deny();
            pendingPermission = null;
        }
        if (pageLoaded) web.evaluateJavascript("window.proofNativeResume && window.proofNativeResume()", null);
    }

    // ---------- Sounds ----------
    void pickSound(String kind) {
        try {
            if ("system".equals(kind)) {
                Intent i = new Intent(RingtoneManager.ACTION_RINGTONE_PICKER)
                        .putExtra(RingtoneManager.EXTRA_RINGTONE_TYPE, RingtoneManager.TYPE_ALARM | RingtoneManager.TYPE_RINGTONE | RingtoneManager.TYPE_NOTIFICATION)
                        .putExtra(RingtoneManager.EXTRA_RINGTONE_SHOW_SILENT, false)
                        .putExtra(RingtoneManager.EXTRA_RINGTONE_SHOW_DEFAULT, true)
                        .putExtra(RingtoneManager.EXTRA_RINGTONE_TITLE, "Alarm sound");
                startActivityForResult(i, REQ_SOUND_SYSTEM);
            } else {
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("audio/*")
                        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
                startActivityForResult(i, REQ_SOUND_FILE);
            }
        } catch (Exception e) {
            Toast.makeText(this, "No sound picker found on this phone.", Toast.LENGTH_SHORT).show();
            soundPicked(null);
        }
    }

    private void soundPicked(JSONObject snd) {
        web.evaluateJavascript("window.proofNativeSoundPicked && window.proofNativeSoundPicked(" + (snd == null ? "null" : JSONObject.quote(snd.toString())) + ")", null);
    }

    private String displayName(Uri uri) {
        try (android.database.Cursor c = getContentResolver().query(uri, new String[] {android.provider.OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                String n = c.getString(0);
                if (n != null) return n.replaceAll("\\.[A-Za-z0-9]{1,5}$", "");
            }
        } catch (Exception ignored) {
        }
        return "Custom sound";
    }

    void preview(String soundJson) {
        stopPreview();
        try {
            JSONObject s = new JSONObject(soundJson);
            MediaPlayer mp = new MediaPlayer();
            mp.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            String kind = s.optString("kind");
            if ("builtin".equals(kind) && s.optString("id").matches("[a-z]{1,20}")) {
                android.content.res.AssetFileDescriptor fd = getAssets().openFd("www/sounds/" + s.optString("id") + ".wav");
                mp.setDataSource(fd.getFileDescriptor(), fd.getStartOffset(), fd.getLength());
                fd.close();
            } else {
                Uri u = Uri.parse(s.optString("uri"));
                if (!"content".equals(u.getScheme())) { mp.release(); return; }
                mp.setDataSource(this, u);
            }
            mp.prepare();
            mp.start();
            previewPlayer = mp;
        } catch (Exception e) {
            Toast.makeText(this, "Can't play this sound.", Toast.LENGTH_SHORT).show();
        }
    }

    void stopPreview() {
        if (previewPlayer != null) {
            try { previewPlayer.stop(); } catch (Exception ignored) {}
            previewPlayer.release();
            previewPlayer = null;
        }
    }

    /** Hand a Google Drive access token (or an error) back to the web screens. */
    void driveToken(String id, String token, String err) {
        if (id == null) return;
        runOnUiThread(() -> web.evaluateJavascript("window.onDriveToken && window.onDriveToken(" + JSONObject.quote(id) + ","
            + (token == null ? "null" : JSONObject.quote(token)) + "," + (err == null ? "null" : JSONObject.quote(err)) + ")", null));
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        if (code == REQ_DRIVE) {
            String id = pendingDriveId;
            pendingDriveId = null;
            try {
                com.google.android.gms.auth.api.identity.AuthorizationResult r =
                    com.google.android.gms.auth.api.identity.Identity.getAuthorizationClient(this).getAuthorizationResultFromIntent(data);
                driveToken(id, r.getAccessToken(), null);
            } catch (Exception e) {
                driveToken(id, null, result == RESULT_CANCELED ? "cancelled" : String.valueOf(e.getMessage()));
            }
            return;
        }
        if (code == REQ_FILE && fileCallback != null) {
            fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
            fileCallback = null;
            return;
        }
        if (code == REQ_SOUND_FILE || code == REQ_SOUND_SYSTEM) {
            JSONObject snd = null;
            try {
                Uri uri = null;
                if (result == RESULT_OK && data != null) {
                    uri = code == REQ_SOUND_FILE ? data.getData() : (Uri) data.getParcelableExtra(RingtoneManager.EXTRA_RINGTONE_PICKED_URI);
                }
                if (uri != null && "content".equals(uri.getScheme())) {
                    String name;
                    if (code == REQ_SOUND_FILE) {
                        getContentResolver().takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        name = displayName(uri);
                    } else {
                        Ringtone r = RingtoneManager.getRingtone(this, uri);
                        name = r != null ? r.getTitle(this) : "Phone ringtone";
                    }
                    snd = new JSONObject();
                    snd.put("kind", code == REQ_SOUND_FILE ? "file" : "system");
                    snd.put("uri", uri.toString());
                    snd.put("name", name == null ? "Custom sound" : name);
                }
            } catch (Exception e) {
                Toast.makeText(this, "Couldn't use that sound.", Toast.LENGTH_SHORT).show();
                snd = null;
            }
            soundPicked(snd);
        }
    }

    @Override
    protected void onDestroy() {
        stopPreview();
        if (web != null) { web.destroy(); web = null; }
        super.onDestroy();
    }
}
