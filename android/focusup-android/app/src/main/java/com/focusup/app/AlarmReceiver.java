package com.focusup.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.util.Log;

/** A system alarm went off: start the ringing service (sound + full-screen alarm screen). */
public class AlarmReceiver extends BroadcastReceiver {
    static final String ACTION_FIRE = "com.focusup.app.FIRE";
    private static final String FALLBACK_CHANNEL = "alarm_fallback_v1";
    private static final int FALLBACK_ID = 8;

    @Override
    public void onReceive(Context c, Intent intent) {
        if (!ACTION_FIRE.equals(intent.getAction())) return;
        String id = intent.getStringExtra("id");
        String kind = intent.getStringExtra("kind");
        if (id == null || !id.matches("[a-z0-9]{6,32}")) return;
        if (!"backup".equals(kind)) kind = "alarm";

        String sound = Scheduler.soundFor(c, id);
        Intent svc = new Intent(c, RingService.class)
                .setAction(RingService.ACTION_START)
                .putExtra("id", id)
                .putExtra("kind", kind)
                .putExtra("sound", sound);
        try {
            c.startForegroundService(svc);
        } catch (Exception e) {
            // Should not happen for alarm-clock alarms, but never stay silent.
            Log.w("GoalStack", "could not start ring service", e);
            fallbackNotification(c, id, kind);
        }

        if ("alarm".equals(kind)) Focus.alarmFired(c); // short videos stay locked until the routine is done
        Scheduler.consumed(c, id, kind);
        Scheduler.reschedule(c); // queue the next occurrence of repeating alarms
    }

    /** Plain loud notification, used only if the ringing service can't start. */
    private static void fallbackNotification(Context c, String id, String kind) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        if (nm.getNotificationChannel(FALLBACK_CHANNEL) == null) {
            NotificationChannel ch = new NotificationChannel(FALLBACK_CHANNEL, "Alarm (backup)", NotificationManager.IMPORTANCE_HIGH);
            Uri sound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
            ch.setSound(sound, new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            ch.enableVibration(true);
            ch.setBypassDnd(true);
            ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(ch);
        }
        Intent open = new Intent(c, MainActivity.class)
                .setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP)
                .putExtra("ring", id).putExtra("kind", kind);
        PendingIntent pi = PendingIntent.getActivity(c, 2, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification n = new Notification.Builder(c, FALLBACK_CHANNEL)
                .setSmallIcon(R.drawable.ic_stat_alarm)
                .setContentTitle("Time to get up")
                .setContentText("Open GoalStack and complete your steps.")
                .setCategory(Notification.CATEGORY_ALARM)
                .setFullScreenIntent(pi, true)
                .setContentIntent(pi)
                .setOngoing(true)
                .build();
        n.flags |= Notification.FLAG_INSISTENT;
        nm.notify(FALLBACK_ID, n);
    }

    static void cancelFallback(Context c) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) nm.cancel(FALLBACK_ID);
    }
}
