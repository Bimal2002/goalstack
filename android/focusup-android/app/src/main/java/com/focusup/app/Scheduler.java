package com.focusup.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;
import java.util.HashSet;
import java.util.Set;

/**
 * Turns the alarm list from the web app into real system alarms (AlarmManager.setAlarmClock),
 * which ring on time even in Doze, with the app closed, and are restored after a reboot.
 */
final class Scheduler {
    private static final String TAG = "ProofScheduler";
    private static final String PREFS = "proof";
    private static final String KEY_PLAN = "plan";
    private static final String KEY_SCHEDULED = "scheduled";
    private static final String KEY_NEXT = "next";
    static final int MAX_PLAN_CHARS = 200_000;

    private Scheduler() {}

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /** Saves the plan sent by the web app (after validating it) and reschedules everything. */
    static synchronized boolean setPlan(Context c, String json) {
        if (json == null || json.length() > MAX_PLAN_CHARS) return false;
        try {
            JSONObject in = new JSONObject(json), out = new JSONObject();
            JSONArray alarms = new JSONArray(), backups = new JSONArray();
            JSONArray a = in.optJSONArray("alarms");
            if (a != null) for (int i = 0; i < a.length() && i < 100; i++) {
                JSONObject o = a.optJSONObject(i);
                if (o == null) continue;
                String id = o.optString("id"), time = o.optString("time");
                if (!id.matches("[a-z0-9]{6,32}") || !time.matches("([01]\\d|2[0-3]):[0-5]\\d")) continue;
                JSONArray days = new JSONArray(), d = o.optJSONArray("days");
                if (d != null) for (int j = 0; j < d.length(); j++) { int v = d.optInt(j, -1); if (v >= 0 && v <= 6) days.put(v); }
                JSONObject clean = new JSONObject();
                clean.put("id", id);
                clean.put("time", time);
                clean.put("days", days);
                clean.put("label", o.optString("label", "Alarm"));
                JSONObject snd = o.optJSONObject("sound");
                if (snd != null) clean.put("sound", snd);
                alarms.put(clean);
            }
            JSONArray b = in.optJSONArray("backups");
            if (b != null) for (int i = 0; i < b.length() && i < 50; i++) {
                JSONObject o = b.optJSONObject(i);
                if (o == null || !o.optString("alarmId").matches("[a-z0-9]{6,32}")) continue;
                JSONObject clean = new JSONObject();
                clean.put("alarmId", o.optString("alarmId"));
                clean.put("at", o.optLong("at"));
                backups.put(clean);
            }
            out.put("alarms", alarms);
            out.put("backups", backups);
            prefs(c).edit().putString(KEY_PLAN, out.toString()).apply();
        } catch (Exception e) {
            Log.w(TAG, "bad plan", e);
            return false;
        }
        reschedule(c);
        return true;
    }

    static JSONObject plan(Context c) {
        try {
            return new JSONObject(prefs(c).getString(KEY_PLAN, "{\"alarms\":[],\"backups\":[]}"));
        } catch (Exception e) {
            return new JSONObject();
        }
    }

    /** The alarm's chosen sound (JSON), or null for the default. */
    static String soundFor(Context c, String id) {
        JSONArray a = plan(c).optJSONArray("alarms");
        if (a != null) for (int i = 0; i < a.length(); i++) {
            JSONObject o = a.optJSONObject(i);
            if (o != null && id.equals(o.optString("id"))) {
                JSONObject s = o.optJSONObject("sound");
                return s == null ? null : s.toString();
            }
        }
        return null;
    }

    /** Removes a one-time alarm or a backup check from the stored plan after it fired. */
    static synchronized void consumed(Context c, String id, String kind) {
        try {
            JSONObject p = plan(c);
            if ("backup".equals(kind)) {
                JSONArray b = p.optJSONArray("backups"), out = new JSONArray();
                long now = System.currentTimeMillis();
                if (b != null) for (int i = 0; i < b.length(); i++) {
                    JSONObject o = b.getJSONObject(i);
                    if (!(id.equals(o.optString("alarmId")) && o.optLong("at") <= now + 60_000)) out.put(o);
                }
                p.put("backups", out);
            } else {
                JSONArray a = p.optJSONArray("alarms"), out = new JSONArray();
                if (a != null) for (int i = 0; i < a.length(); i++) {
                    JSONObject o = a.getJSONObject(i);
                    JSONArray days = o.optJSONArray("days");
                    boolean oneTime = days == null || days.length() == 0;
                    if (!(id.equals(o.optString("id")) && oneTime)) out.put(o);
                }
                p.put("alarms", out);
            }
            prefs(c).edit().putString(KEY_PLAN, p.toString()).apply();
        } catch (Exception e) {
            Log.w(TAG, "consume failed", e);
        }
    }

    static boolean canExact(Context c) {
        if (Build.VERSION.SDK_INT < 31) return true;
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        return am != null && am.canScheduleExactAlarms();
    }

    /** Cancels and re-creates every system alarm. Returns the next trigger time (or -1). */
    static synchronized long reschedule(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return -1;
        SharedPreferences sp = prefs(c);

        for (String key : sp.getStringSet(KEY_SCHEDULED, new HashSet<String>())) {
            String[] parts = key.split("\\|", 2);
            if (parts.length < 2) continue;
            PendingIntent pi = alarmIntent(c, parts[1], parts[0], PendingIntent.FLAG_NO_CREATE);
            if (pi != null) { am.cancel(pi); pi.cancel(); }
        }
        Set<String> scheduled = new HashSet<>();
        long next = -1;

        JSONObject p = plan(c);
        long now = System.currentTimeMillis();
        try {
            JSONArray alarms = p.optJSONArray("alarms");
            if (alarms != null) for (int i = 0; i < alarms.length(); i++) {
                JSONObject a = alarms.getJSONObject(i);
                long at = nextOccurrence(a.optString("time", "07:00"), a.optJSONArray("days"), now);
                if (at > 0 && set(c, am, a.getString("id"), "alarm", at)) {
                    scheduled.add("alarm|" + a.getString("id"));
                    if (next < 0 || at < next) next = at;
                }
            }
            JSONArray backups = p.optJSONArray("backups");
            if (backups != null) for (int i = 0; i < backups.length(); i++) {
                JSONObject b = backups.getJSONObject(i);
                long at = b.optLong("at");
                if (at > now && set(c, am, b.getString("alarmId"), "backup", at)) {
                    scheduled.add("backup|" + b.getString("alarmId"));
                    if (next < 0 || at < next) next = at;
                }
            }
        } catch (Exception e) {
            Log.w(TAG, "reschedule failed", e);
        }
        sp.edit().putStringSet(KEY_SCHEDULED, scheduled).putLong(KEY_NEXT, next).apply();
        return next;
    }

    static long nextScheduled(Context c) {
        return prefs(c).getLong(KEY_NEXT, -1);
    }

    private static boolean set(Context c, AlarmManager am, String id, String kind, long at) {
        PendingIntent pi = alarmIntent(c, id, kind, PendingIntent.FLAG_UPDATE_CURRENT);
        if (pi == null) return false;
        Intent open = new Intent(c, MainActivity.class);
        PendingIntent show = PendingIntent.getActivity(c, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        try {
            if (canExact(c)) {
                // Alarm-clock alarms are exact, wake the phone from Doze and show the alarm icon.
                am.setAlarmClock(new AlarmManager.AlarmClockInfo(at, show), pi);
            } else {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
            }
            return true;
        } catch (SecurityException e) {
            Log.w(TAG, "exact alarm denied, using inexact", e);
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
            return true;
        }
    }

    static PendingIntent alarmIntent(Context c, String id, String kind, int flags) {
        Intent i = new Intent(c, AlarmReceiver.class);
        i.setAction(AlarmReceiver.ACTION_FIRE);
        i.setData(Uri.parse("proof://alarm/" + kind + "/" + Uri.encode(id)));
        i.putExtra("id", id);
        i.putExtra("kind", kind);
        return PendingIntent.getBroadcast(c, 0, i, flags | PendingIntent.FLAG_IMMUTABLE);
    }

    /** days: JS day numbers (0 = Sunday). Empty = once, at the next matching time. Uses the phone's current time zone. */
    static long nextOccurrence(String time, JSONArray days, long now) {
        String[] hm = time.split(":");
        int h, m;
        try { h = Integer.parseInt(hm[0]); m = Integer.parseInt(hm[1]); } catch (Exception e) { return -1; }
        if (h < 0 || h > 23 || m < 0 || m > 59) return -1;
        Set<Integer> want = new HashSet<>();
        if (days != null) for (int i = 0; i < days.length(); i++) want.add(days.optInt(i));
        Calendar cal = Calendar.getInstance();
        cal.setTimeInMillis(now);
        for (int i = 0; i < 9; i++) {
            Calendar d = (Calendar) cal.clone();
            d.add(Calendar.DAY_OF_MONTH, i);
            d.set(Calendar.HOUR_OF_DAY, h);
            d.set(Calendar.MINUTE, m);
            d.set(Calendar.SECOND, 0);
            d.set(Calendar.MILLISECOND, 0);
            if (d.getTimeInMillis() <= now) continue;
            int jsDay = d.get(Calendar.DAY_OF_WEEK) - 1;
            if (want.isEmpty() || want.contains(jsDay)) return d.getTimeInMillis();
        }
        return -1;
    }
}
