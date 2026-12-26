package com.focusup.app;

import android.app.AppOpsManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStatsManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ServiceInfo;
import android.graphics.PixelFormat;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.Process;
import android.provider.Settings;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONObject;

/**
 * Simple mode: works without the Accessibility Service, so the APK installs normally from a file.
 *
 * Uses Usage Access to see which app is in front (only the app's package name, never what is on screen),
 * adds up time spent in Instagram, YouTube and TikTok, and when the user's limits lock short videos it covers
 * the whole app with a GoalStack screen ("Display over other apps"). Nothing is stored except minutes per app.
 */
public class AppWatchService extends Service {
    static volatile boolean running;
    private static final String CHANNEL = "focus_watch_v1";
    private static final int NOTE_ID = 21;
    private static final long POLL_MS = 1000;

    private Handler handler;
    private String front;          // package in front, from usage events
    private long lastPoll, lastTick, carryMs, lastNote;
    private boolean screenOn = true;
    private View overlay;
    private String overlayApp;

    // ---------- Permissions ----------
    static boolean usageGranted(Context c) {
        try {
            AppOpsManager ops = (AppOpsManager) c.getSystemService(Context.APP_OPS_SERVICE);
            int mode = Build.VERSION.SDK_INT >= 29
                    ? ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), c.getPackageName())
                    : ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), c.getPackageName());
            return mode == AppOpsManager.MODE_ALLOWED;
        } catch (Exception e) {
            return false;
        }
    }

    static boolean canRun(Context c) { return usageGranted(c) && Settings.canDrawOverlays(c); }

    /** Starts simple mode when it's set up and the reel counter isn't doing the job; stops it otherwise. */
    static void sync(Context c) {
        boolean want = canRun(c) && !ReelWatchService.isEnabled(c);
        Intent i = new Intent(c, AppWatchService.class);
        try {
            if (want && !running) c.startForegroundService(i);
            else if (!want && running) c.stopService(i);
        } catch (Exception ignored) {
        }
    }

    // ---------- Lifecycle ----------
    @Override
    public void onCreate() {
        super.onCreate();
        running = true;
        handler = new Handler(Looper.getMainLooper());
        Notification n = note("Watching your short-video limits");
        if (Build.VERSION.SDK_INT >= 34) startForeground(NOTE_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        else startForeground(NOTE_ID, n);

        IntentFilter f = new IntentFilter(Intent.ACTION_SCREEN_ON);
        f.addAction(Intent.ACTION_SCREEN_OFF);
        registerReceiver(screen, f);
        PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
        screenOn = pm == null || pm.isInteractive();

        // Find what's in front right now (the last app opened in the past 10 minutes).
        lastPoll = System.currentTimeMillis() - 10 * 60_000L;
        lastTick = System.currentTimeMillis();
        handler.post(poll);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (!canRun(this) || ReelWatchService.isEnabled(this)) { stopSelf(); return START_NOT_STICKY; }
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        running = false;
        handler.removeCallbacks(poll);
        try { unregisterReceiver(screen); } catch (Exception ignored) {}
        hideOverlay();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }

    private final BroadcastReceiver screen = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) {
            screenOn = Intent.ACTION_SCREEN_ON.equals(i.getAction());
            lastTick = System.currentTimeMillis();
            handler.removeCallbacks(poll);
            if (screenOn) handler.post(poll);
            else flushTime();
        }
    };

    private final Runnable poll = new Runnable() {
        @Override public void run() {
            try { check(); } catch (Exception ignored) {}
            if (screenOn) handler.postDelayed(this, POLL_MS);
        }
    };

    private void check() {
        if (!canRun(this) || ReelWatchService.isEnabled(this)) { stopSelf(); return; }
        long now = System.currentTimeMillis();
        UsageStatsManager um = (UsageStatsManager) getSystemService(USAGE_STATS_SERVICE);
        if (um != null) {
            UsageEvents ev = um.queryEvents(lastPoll - 2000, now);
            UsageEvents.Event e = new UsageEvents.Event();
            while (ev != null && ev.hasNextEvent()) {
                ev.getNextEvent(e);
                if (e.getEventType() == UsageEvents.Event.MOVE_TO_FOREGROUND) front = e.getPackageName();
            }
        }
        lastPoll = now;

        String app = Focus.appKey(front);
        if (app != null && !Focus.watched(this, app)) app = null;

        // Time in short-video apps (capped per tick so a stalled poll doesn't add a big jump).
        if (app != null) {
            carryMs += Math.min(5000, Math.max(0, now - lastTick));
            if (carryMs >= 5000) flushTime();
        }
        lastTick = now;
        if (app != null) {
            Focus.prefs(this).edit().putLong("lastSeen", now).putString("lastApp", app).apply();
            PcLink.checkFocusAsync(this); // rate-limited to once every 30 s
        }

        JSONObject lock = app != null ? Focus.lockState(this) : null;
        if (lock != null) showOverlay(app, lock);
        else hideOverlay();

        if (now - lastNote > 30_000) {
            lastNote = now;
            int n = Focus.today(this);
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (nm != null) nm.notify(NOTE_ID, note("≈ " + n + " short videos today"));
            FocusWidget.updateAll(this);
        }
    }

    private void flushTime() {
        String app = Focus.appKey(front);
        if (app != null && carryMs >= 1000) {
            Focus.addSeconds(this, app, carryMs / 1000);
            carryMs %= 1000;
        }
    }

    // ---------- Notification ----------
    private Notification note(String text) {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (nm != null && nm.getNotificationChannel(CHANNEL) == null) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, "Short-video limits", NotificationManager.IMPORTANCE_MIN);
            ch.setShowBadge(false);
            nm.createNotificationChannel(ch);
        }
        PendingIntent pi = PendingIntent.getActivity(this, 20, new Intent(this, MainActivity.class),
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        return new Notification.Builder(this, CHANNEL)
                .setSmallIcon(R.drawable.ic_tile_focus)
                .setContentTitle("GoalStack")
                .setContentText(text)
                .setContentIntent(pi)
                .setOngoing(true)
                .build();
    }

    // ---------- Lock screen over the app ----------
    private void showOverlay(String app, JSONObject lock) {
        if (overlay != null && app.equals(overlayApp)) return;
        hideOverlay();
        flushTime();
        final WindowManager wm = (WindowManager) getSystemService(WINDOW_SERVICE);
        if (wm == null) return;

        LinearLayout box = new LinearLayout(this) {
            @Override public boolean dispatchKeyEvent(KeyEvent e) {
                if (e.getKeyCode() == KeyEvent.KEYCODE_BACK) {
                    if (e.getAction() == KeyEvent.ACTION_UP) goHome();
                    return true;
                }
                return super.dispatchKeyEvent(e);
            }
        };
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setBackgroundColor(0xFF0B0D13);
        int pad = dp(28);
        box.setPadding(pad, pad, pad, pad);
        box.setFocusable(true);
        box.setFocusableInTouchMode(true);

        box.addView(text("🔒", 56, 0xFFFFFFFF, true));
        String name = "ig".equals(app) ? "Instagram" : "yt".equals(app) ? "YouTube" : "TikTok";
        box.addView(text(name + " is locked", 24, 0xFFF4F5F8, true));
        String until = lock.optLong("until") > 0
                ? " Unlocks at " + java.text.DateFormat.getTimeInstance(java.text.DateFormat.SHORT).format(new java.util.Date(lock.optLong("until"))) + "."
                : "budget".equals(lock.optString("reason")) ? " Resets at 4 am." : "";
        box.addView(text(lock.optString("text") + until, 16, 0xFF98A0B3, false));
        box.addView(text("≈ " + Focus.today(this) + " short videos today", 15, 0xFFFFB347, false));
        int toNext = Focus.focusToNext(this);
        if ("budget".equals(lock.optString("reason")) && toNext > 0) {
            int reels = Focus.rules(this).optInt("focusReels", 5);
            box.addView(text("Focus " + toNext + " more min (phone or PC) to earn " + reels + " reels.", 15, 0xFF74C7B8, false));
        }

        String reason = lock.optString("reason");
        boolean earnable = ("budget".equals(reason) || "morning".equals(reason) || "winddown".equals(reason))
                && Focus.earnedToday(this) < Focus.rules(this).optInt("earnMax", 3);
        if (earnable) {
            Button earn = button("Earn " + Focus.rules(this).optInt("earnMins", 10) + " min in GoalStack", true);
            final String a = app;
            final String l = lock.toString();
            earn.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) {
                    try {
                        startActivity(new Intent(AppWatchService.this, MainActivity.class)
                                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP)
                                .putExtra("block", a).putExtra("lock", l));
                    } catch (Exception ignored) {
                    }
                    hideOverlay();
                }
            });
            box.addView(earn);
        }
        Button home = button("Go to home screen", false);
        home.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { goHome(); }
        });
        box.addView(home);

        WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
                WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
                PixelFormat.OPAQUE);
        try {
            wm.addView(box, lp);
            overlay = box;
            overlayApp = app;
            box.requestFocus();
        } catch (Exception ignored) {
        }
    }

    private void goHome() {
        try {
            startActivity(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (Exception ignored) {
        }
        front = null;
        hideOverlay();
    }

    private void hideOverlay() {
        if (overlay == null) return;
        try { ((WindowManager) getSystemService(WINDOW_SERVICE)).removeView(overlay); } catch (Exception ignored) {}
        overlay = null;
        overlayApp = null;
    }

    private TextView text(String s, int sp, int color, boolean bold) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        t.setTextColor(color);
        t.setGravity(Gravity.CENTER);
        if (bold) t.setTypeface(t.getTypeface(), android.graphics.Typeface.BOLD);
        t.setPadding(0, dp(6), 0, dp(6));
        return t;
    }

    private Button button(String s, boolean primary) {
        Button b = new Button(this);
        b.setText(s);
        b.setAllCaps(false);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
        b.setTextColor(primary ? 0xFF231200 : 0xFFF4F5F8);
        android.graphics.drawable.GradientDrawable bg = new android.graphics.drawable.GradientDrawable();
        bg.setColor(primary ? 0xFFFFB347 : 0xFF1F2433);
        bg.setCornerRadius(dp(16));
        b.setBackground(bg);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(54));
        lp.topMargin = dp(14);
        b.setLayoutParams(lp);
        return b;
    }

    private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }
}
