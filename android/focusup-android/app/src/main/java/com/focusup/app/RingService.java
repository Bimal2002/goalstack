package com.focusup.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.content.res.AssetFileDescriptor;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.util.Log;

import org.json.JSONObject;

/**
 * Plays the alarm (looping, on the alarm volume) and vibrates until the user finishes their steps.
 * Runs as a foreground service so it keeps ringing if the user leaves the app or the screen turns off.
 */
public class RingService extends Service {
    static final String ACTION_START = "com.focusup.app.RING_START";
    static final String ACTION_STOP = "com.focusup.app.RING_STOP";
    static final String ACTION_VOLUME = "com.focusup.app.RING_VOLUME";
    static final String CHANNEL = "alarm_ring_v2";
    static final int NOTIFICATION_ID = 7;
    private static final String TAG = "ProofRing";
    private static final long MAX_RING_MS = 60L * 60 * 1000; // safety stop after an hour

    static volatile boolean running = false;
    static volatile String currentId = null, currentKind = null;

    private MediaPlayer player;
    private Vibrator vibrator;
    private PowerManager.WakeLock wakeLock;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private float duck = 1f, ramp = 0.35f;
    private int savedAlarmVolume = -1;

    @Override
    public IBinder onBind(Intent intent) { return null; }

    static void start(Context c, String id, String kind, String sound) {
        Intent i = new Intent(c, RingService.class).setAction(ACTION_START)
                .putExtra("id", id).putExtra("kind", kind).putExtra("sound", sound);
        c.startForegroundService(i);
    }

    static void stop(Context c) {
        if (!running) return;
        c.startService(new Intent(c, RingService.class).setAction(ACTION_STOP));
    }

    static void volume(Context c, float v) {
        if (!running) return;
        c.startService(new Intent(c, RingService.class).setAction(ACTION_VOLUME).putExtra("v", v));
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? null : intent.getAction();
        if (ACTION_STOP.equals(action)) {
            stopRinging();
            return START_NOT_STICKY;
        }
        if (ACTION_VOLUME.equals(action)) {
            duck = Math.max(0f, Math.min(1f, intent.getFloatExtra("v", 1f)));
            applyVolume();
            return START_NOT_STICKY;
        }
        if (!ACTION_START.equals(action)) { stopSelf(); return START_NOT_STICKY; }

        String id = intent.getStringExtra("id");
        String kind = intent.getStringExtra("kind");
        currentId = id;
        currentKind = kind;

        // Must call startForeground right away.
        Notification n = buildNotification(id, kind);
        if (Build.VERSION.SDK_INT >= 29) startForeground(NOTIFICATION_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        else startForeground(NOTIFICATION_ID, n);
        AlarmReceiver.cancelFallback(this);

        if (!running) {
            running = true;
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "GoalStack:ring");
            wakeLock.acquire(MAX_RING_MS);
            ensureAudible();
            play(intent.getStringExtra("sound"));
            vibrate();
            handler.postDelayed(rampUp, 1000);
            handler.postDelayed(new Runnable() { @Override public void run() { stopRinging(); } }, MAX_RING_MS);
        }

        // Open the alarm screen when Android allows it (the full-screen notification covers the rest).
        if (id != null && id.length() > 0) {
            try {
                Intent open = MainActivity.ringIntent(this, id, kind);
                open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(open);
            } catch (Exception ignored) {
            }
        }
        return START_NOT_STICKY;
    }

    private final Runnable rampUp = new Runnable() {
        @Override public void run() {
            if (!running) return;
            ramp = Math.min(1f, ramp + 0.05f); // reaches full volume in about 13 seconds
            applyVolume();
            if (ramp < 1f) handler.postDelayed(this, 1000);
        }
    };

    private void applyVolume() {
        if (player != null) {
            float v = ramp * duck;
            try { player.setVolume(v, v); } catch (Exception ignored) {}
        }
    }

    /** If the alarm volume is muted or very low, raise it so the alarm can actually be heard. */
    private void ensureAudible() {
        try {
            AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            int max = am.getStreamMaxVolume(AudioManager.STREAM_ALARM);
            int cur = am.getStreamVolume(AudioManager.STREAM_ALARM);
            if (cur < max / 3) {
                savedAlarmVolume = cur;
                am.setStreamVolume(AudioManager.STREAM_ALARM, Math.max(1, (max * 2) / 3), 0);
            }
        } catch (Exception e) {
            Log.w(TAG, "volume", e);
        }
    }

    private void restoreVolume() {
        if (savedAlarmVolume < 0) return;
        try {
            AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            am.setStreamVolume(AudioManager.STREAM_ALARM, savedAlarmVolume, 0);
        } catch (Exception ignored) {
        }
        savedAlarmVolume = -1;
    }

    /** Tries the chosen sound, then the built-in tone, then the phone's default alarm. */
    private void play(String soundJson) {
        JSONObject s = null;
        try { if (soundJson != null) s = new JSONObject(soundJson); } catch (Exception ignored) {}
        String kind = s == null ? "builtin" : s.optString("kind", "builtin");
        if (("system".equals(kind) || "file".equals(kind)) && tryUri(Uri.parse(s.optString("uri")))) return;
        String builtin = s != null && "builtin".equals(kind) ? s.optString("id", "rising") : "rising";
        if (!builtin.matches("[a-z]{1,20}")) builtin = "rising";
        if (tryAsset("www/sounds/" + builtin + ".wav")) return;
        if (tryAsset("www/sounds/rising.wav")) return;
        Uri def = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
        if (def != null && tryUri(def)) return;
        def = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
        if (def != null) tryUri(def);
    }

    private MediaPlayer newPlayer() {
        MediaPlayer mp = new MediaPlayer();
        mp.setAudioAttributes(new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build());
        mp.setLooping(true);
        return mp;
    }

    private boolean tryUri(Uri uri) {
        if (uri == null || !"content".equals(uri.getScheme())) return false;
        MediaPlayer mp = newPlayer();
        try {
            mp.setDataSource(this, uri);
            mp.prepare();
            return startPlayer(mp);
        } catch (Exception e) {
            Log.w(TAG, "can't play " + uri, e);
            mp.release();
            return false;
        }
    }

    private boolean tryAsset(String path) {
        MediaPlayer mp = newPlayer();
        try {
            AssetFileDescriptor fd = getAssets().openFd(path);
            mp.setDataSource(fd.getFileDescriptor(), fd.getStartOffset(), fd.getLength());
            fd.close();
            mp.prepare();
            return startPlayer(mp);
        } catch (Exception e) {
            Log.w(TAG, "can't play asset " + path, e);
            mp.release();
            return false;
        }
    }

    private boolean startPlayer(MediaPlayer mp) {
        player = mp;
        applyVolume();
        mp.start();
        return true;
    }

    private void vibrate() {
        try {
            vibrator = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
            if (vibrator == null || !vibrator.hasVibrator()) return;
            long[] pattern = {0, 700, 400};
            AudioAttributes aa = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build();
            vibrator.vibrate(VibrationEffect.createWaveform(pattern, 0), aa);
        } catch (Exception e) {
            Log.w(TAG, "vibrate", e);
        }
    }

    private Notification buildNotification(String id, String kind) {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        ensureChannel(nm);
        boolean test = id == null || id.isEmpty();
        Intent open = test ? new Intent(this, MainActivity.class) : MainActivity.ringIntent(this, id, kind);
        open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi = PendingIntent.getActivity(this, 1, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification.Builder b = new Notification.Builder(this, CHANNEL)
                .setSmallIcon(R.drawable.ic_stat_alarm)
                .setContentTitle(test ? "Testing your alarm" : "Time to get up")
                .setContentText("Open GoalStack and complete your steps to stop the alarm.")
                .setCategory(Notification.CATEGORY_ALARM)
                .setContentIntent(pi)
                .setOngoing(true)
                .setAutoCancel(false)
                .setVisibility(Notification.VISIBILITY_PUBLIC);
        if (!test) b.setFullScreenIntent(pi, true);
        if (Build.VERSION.SDK_INT >= 31) b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        return b.build();
    }

    static void ensureChannel(NotificationManager nm) {
        if (nm == null || nm.getNotificationChannel(CHANNEL) != null) return;
        nm.deleteNotificationChannel("alarm_v1"); // channel from version 1.0
        NotificationChannel ch = new NotificationChannel(CHANNEL, "Ringing alarm", NotificationManager.IMPORTANCE_HIGH);
        ch.setDescription("Shown while an alarm is ringing");
        ch.setSound(null, null); // the service plays the sound itself
        ch.enableVibration(false);
        ch.setBypassDnd(true);
        ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(ch);
    }

    private void stopRinging() {
        running = false;
        currentId = null;
        currentKind = null;
        handler.removeCallbacksAndMessages(null);
        if (player != null) {
            try { player.stop(); } catch (Exception ignored) {}
            player.release();
            player = null;
        }
        if (vibrator != null) vibrator.cancel();
        restoreVolume();
        if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    @Override
    public void onDestroy() {
        if (running) stopRinging();
        super.onDestroy();
    }
}
