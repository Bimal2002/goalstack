package com.focusup.app;

import android.app.WallpaperManager;
import android.content.ContentValues;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.util.Base64;
import android.util.Log;
import android.webkit.JavascriptInterface;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

/**
 * Methods the web app can call as window.ProofNative.*. Every input is treated as untrusted and checked.
 * Only the bundled page can reach it: the WebView refuses to load anything else.
 */
public final class ProofBridge {
    private static final String TAG = "ProofBridge";
    private final MainActivity act;

    ProofBridge(MainActivity act) { this.act = act; }

    private void ui(Runnable r) { act.runOnUiThread(r); }

    /** Saves the alarm plan and schedules system alarms. Returns the status JSON. */
    @JavascriptInterface
    public String schedule(String json) {
        Scheduler.setPlan(act, json);
        return act.status();
    }

    @JavascriptInterface
    public String status() { return act.status(); }

    /** True when this build has Google sign-in for Drive sync set up. */
    /**
     * Sets a picture the page drew as the phone wallpaper. which: 1 home, 2 lock, 3 both.
     * Returns "ok" or a short reason. Only JPEG/PNG up to 12 MB and 4096 px a side are accepted.
     */
    @JavascriptInterface
    public String setWallpaper(String base64, int which) {
        try {
            if (base64 == null || base64.length() > 16_000_000) return "picture too large";
            byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
            BitmapFactory.Options o = new BitmapFactory.Options();
            o.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(bytes, 0, bytes.length, o);
            if (o.outWidth <= 0 || o.outHeight <= 0 || o.outWidth > 4096 || o.outHeight > 4096) return "not a picture";
            Bitmap bmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
            if (bmp == null) return "not a picture";
            WallpaperManager wm = WallpaperManager.getInstance(act);
            if (!wm.isWallpaperSupported() || (Build.VERSION.SDK_INT >= 24 && !wm.isSetWallpaperAllowed())) return "this phone does not allow apps to change the wallpaper";
            int flags = 0;
            if ((which & 1) != 0) flags |= WallpaperManager.FLAG_SYSTEM;
            if ((which & 2) != 0) flags |= WallpaperManager.FLAG_LOCK;
            if (flags == 0) flags = WallpaperManager.FLAG_SYSTEM | WallpaperManager.FLAG_LOCK;
            wm.setBitmap(bmp, null, true, flags);
            bmp.recycle();
            return "ok";
        } catch (Exception e) {
            Log.w(TAG, "setWallpaper", e);
            return "could not set it";
        }
    }

    @JavascriptInterface
    public boolean hasDrive() { return BuildConfig.GOOGLE_DRIVE; }

    @JavascriptInterface
    public void fix(final String what) {
        ui(new Runnable() { @Override public void run() { act.fix(String.valueOf(what)); } });
    }

    /** The web app reports when ringing starts (it may also start the sound, e.g. for a test) and ends. */
    @JavascriptInterface
    public void ringing(final boolean on, final String id, final String kind, final String soundJson) {
        final String safeId = id != null && id.matches("[a-z0-9]{6,32}") ? id : "";
        final String safeKind = "backup".equals(kind) ? "backup" : "test".equals(kind) ? "test" : "alarm";
        ui(new Runnable() {
            @Override public void run() {
                act.setRinging(on);
                if (on) {
                    if (!RingService.running) {
                        String snd = soundJson != null && soundJson.length() < 4000 ? soundJson : null;
                        try { RingService.start(act, safeId, safeKind, snd); } catch (Exception e) { Log.w(TAG, "ring start", e); }
                    }
                } else {
                    RingService.stop(act);
                }
            }
        });
    }

    @JavascriptInterface
    public void setVolume(double v) {
        final float f = (float) Math.max(0, Math.min(1, v));
        ui(new Runnable() { @Override public void run() { RingService.volume(act, f); } });
    }

    /** {"id","kind"} of the alarm ringing right now, or "null". */
    @JavascriptInterface
    public String currentRing() {
        if (!RingService.running || RingService.currentId == null || RingService.currentId.isEmpty()) return "null";
        try {
            JSONObject o = new JSONObject();
            o.put("id", RingService.currentId);
            o.put("kind", RingService.currentKind);
            return o.toString();
        } catch (Exception e) {
            return "null";
        }
    }

    @JavascriptInterface
    public void pickSound(final String kind) {
        ui(new Runnable() { @Override public void run() { act.pickSound("system".equals(kind) ? "system" : "file"); } });
    }

    @JavascriptInterface
    public void preview(final String soundJson) {
        if (soundJson == null || soundJson.length() > 4000) return;
        ui(new Runnable() { @Override public void run() { act.preview(soundJson); } });
    }

    @JavascriptInterface
    public void stopPreview() {
        ui(new Runnable() { @Override public void run() { act.stopPreview(); } });
    }

    /** Saves a backup (.json) or QR code (.png) to Downloads. */
    @JavascriptInterface
    public boolean saveFile(String name, String mime, String base64) {
        if (name == null || mime == null || base64 == null || base64.length() > 14_000_000) return false;
        if (!mime.equals("application/json") && !mime.equals("image/png")) return false;
        String safe = name.replaceAll("[^A-Za-z0-9._-]", "_");
        if (safe.length() > 80) safe = safe.substring(safe.length() - 80);
        if (safe.startsWith(".")) safe = "_" + safe;
        try {
            byte[] data = Base64.decode(base64, Base64.DEFAULT);
            if (Build.VERSION.SDK_INT >= 29) {
                ContentValues v = new ContentValues();
                v.put(MediaStore.MediaColumns.DISPLAY_NAME, safe);
                v.put(MediaStore.MediaColumns.MIME_TYPE, mime);
                v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                Uri uri = act.getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                if (uri == null) return false;
                try (OutputStream out = act.getContentResolver().openOutputStream(uri)) {
                    if (out == null) return false;
                    out.write(data);
                }
            } else {
                File dir = act.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                if (dir == null) return false;
                try (FileOutputStream out = new FileOutputStream(new File(dir, safe))) {
                    out.write(data);
                }
            }
            return true;
        } catch (Exception e) {
            Log.w(TAG, "save failed", e);
            return false;
        }
    }

    @JavascriptInterface
    public void print() {
        ui(new Runnable() {
            @Override public void run() {
                PrintManager pm = (PrintManager) act.getSystemService(android.content.Context.PRINT_SERVICE);
                if (pm != null && act.web != null) pm.print("GoalStack code", act.web.createPrintDocumentAdapter("GoalStack code"), null);
            }
        });
    }

    // ---------- Focus (short-video counter and blocking) ----------
    @JavascriptInterface
    public String focusReport() { return Focus.report(act); }

    @JavascriptInterface
    public void focusRules(String json) {
        if (json != null && json.length() < 4000) Focus.setRules(act, json);
    }

    /** Starts a focus session for the given minutes (0 ends it). */
    @JavascriptInterface
    public void focusFor(int mins) {
        Focus.focusFor(act, Math.max(0, Math.min(240, mins)));
        FocusTile.refresh(act);
    }

    /** A focus session that is running on the paired PC: locks short videos here, minutes counted on the PC. */
    @JavascriptInterface
    public void focusForPc(int mins) {
        Focus.focusFor(act, Math.max(0, Math.min(240, mins)), true);
        FocusTile.refresh(act);
    }

    /** Focus minutes done on the PC today (from a sync), turned into reels by earn-it-back. */
    @JavascriptInterface
    public void pcFocusMinutes(String day, int min) { Focus.pcFocusMinutes(act, day, Math.max(0, min)); }

    /** Called after the user completed an "earn it back" proof step. */
    @JavascriptInterface
    public boolean focusEarn() { return Focus.earn(act); }

    /** The morning routine was completed (or stopped in an emergency): starts the protected first hour. */
    @JavascriptInterface
    public void routineDone() { Focus.routineDone(act); }

    /** "Delete all data": forgets every count and focus rule. */
    @JavascriptInterface
    public void focusWipe() {
        Focus.prefs(act).edit().clear().apply();
        FocusWidget.updateAll(act);
    }

    /** Leaves the block screen and goes to the home screen. */
    @JavascriptInterface
    public void goHome() {
        ui(new Runnable() { @Override public void run() { act.goHome(); } });
    }

    // ---------- Google Drive sync (optional) ----------
    /**
     * Ask Google for a Drive access token limited to the app's hidden folder (drive.appdata).
     * interactive=false never shows a screen: it fails with "needs_signin" if the user has not agreed yet.
     */
    @JavascriptInterface
    public void driveAuth(final String id, final boolean interactive) {
        act.runOnUiThread(() -> {
            try {
                com.google.android.gms.auth.api.identity.AuthorizationRequest req =
                    com.google.android.gms.auth.api.identity.AuthorizationRequest.builder()
                        .setRequestedScopes(java.util.Collections.singletonList(
                            new com.google.android.gms.common.api.Scope("https://www.googleapis.com/auth/drive.appdata")))
                        .build();
                com.google.android.gms.auth.api.identity.Identity.getAuthorizationClient(act).authorize(req)
                    .addOnSuccessListener(res -> {
                        if (res.hasResolution()) {
                            if (!interactive || res.getPendingIntent() == null) { act.driveToken(id, null, "needs_signin"); return; }
                            try {
                                act.pendingDriveId = id;
                                act.startIntentSenderForResult(res.getPendingIntent().getIntentSender(), MainActivity.REQ_DRIVE, null, 0, 0, 0);
                            } catch (Exception e) {
                                act.driveToken(id, null, String.valueOf(e.getMessage()));
                            }
                        } else {
                            act.driveToken(id, res.getAccessToken(), null);
                        }
                    })
                    .addOnFailureListener(e -> act.driveToken(id, null, String.valueOf(e.getMessage())));
            } catch (Exception e) {
                act.driveToken(id, null, String.valueOf(e.getMessage()));
            }
        });
    }

    /** Forget the Drive permission on this phone. */
    @JavascriptInterface
    public void driveSignOut() {
        act.runOnUiThread(() -> {
            try {
                com.google.android.gms.auth.api.identity.Identity.getSignInClient(act).signOut();
            } catch (Exception ignored) {}
        });
    }

    // ---------- Link to GoalStack on your PC (home Wi-Fi only) ----------

    /** Saves the PC pairing so the focus check works while the app is closed. Empty host forgets it. */
    @JavascriptInterface
    public void pcConfig(String host, int port, String key) { PcLink.setConfig(act, host, port, key); }

    /** Sends one sync to the PC in the background; the answer arrives as window.onPcSync(id, status, text). */
    @JavascriptInterface
    public void pcSync(final String host, final int port, final String key, final String body, final String id) {
        if (id == null || !id.matches("[a-z0-9]{6,40}") || body == null || body.length() > 1_000_000) return;
        new Thread(new Runnable() {
            @Override public void run() {
                final Object[] r = PcLink.post(host, port, key, "/sync", body, 5000);
                ui(new Runnable() {
                    @Override public void run() {
                        if (act.web == null) return;
                        act.web.evaluateJavascript("window.onPcSync && window.onPcSync(" + JSONObject.quote(id) + "," + r[0] + "," + JSONObject.quote((String) r[1]) + ")", null);
                    }
                });
            }
        }, "pclink-sync").start();
    }

    /** A friendly name for this phone, such as "Pixel 8", shown on the PC. */
    @JavascriptInterface
    public String deviceName() {
        String m = Build.MODEL == null ? "Phone" : Build.MODEL;
        return m.length() > 40 ? m.substring(0, 40) : m;
    }

    @JavascriptInterface
    public String version() {
        try {
            PackageInfo p = act.getPackageManager().getPackageInfo(act.getPackageName(), 0);
            return p.versionName + " (" + (Build.VERSION.SDK_INT >= 28 ? p.getLongVersionCode() : p.versionCode) + ")";
        } catch (Exception e) {
            return "?";
        }
    }
}
