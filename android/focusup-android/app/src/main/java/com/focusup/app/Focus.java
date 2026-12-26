package com.focusup.app;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;

/**
 * Short-video focus state: reel counts, the user's rules and whether feeds are locked right now.
 * Only numbers are stored (per app, per day), in this app's private storage. Nothing leaves the phone.
 */
final class Focus {
    static final String PREFS = "focus";
    /** Short keys used in storage and by the web app. */
    static final String[] APPS = {"ig", "yt", "tt"};
    static final String[] NAMES = {"Instagram Reels", "YouTube Shorts", "TikTok"};
    /** The day resets at 4 am, so late-night scrolling counts toward the day you were in. */
    private static final int DAY_START_HOUR = 4;
    private static final long MIN = 60_000L;

    private Focus() {}

    static SharedPreferences prefs(Context c) {
        return c.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static String appKey(String pkg) {
        if (pkg == null) return null;
        switch (pkg) {
            case "com.instagram.android": return "ig";
            case "com.google.android.youtube": return "yt";
            case "com.zhiliaoapp.musically":
            case "com.ss.android.ugc.trill":
            case "com.ss.android.ugc.aweme": return "tt";
            default: return null;
        }
    }

    static String appName(String key) {
        for (int i = 0; i < APPS.length; i++) if (APPS[i].equals(key)) return NAMES[i];
        return "Short videos";
    }

    static String dayKey(long at) {
        Calendar cal = Calendar.getInstance();
        cal.setTimeInMillis(at - DAY_START_HOUR * 60 * MIN);
        return String.format(java.util.Locale.US, "%04d-%02d-%02d", cal.get(Calendar.YEAR), cal.get(Calendar.MONTH) + 1, cal.get(Calendar.DAY_OF_MONTH));
    }

    // ---------- Counting ----------
    static synchronized void addReel(Context c, String app) {
        String d = dayKey(System.currentTimeMillis());
        SharedPreferences p = prefs(c);
        p.edit().putInt("n:" + d + ":" + app, p.getInt("n:" + d + ":" + app, 0) + 1)
                .putLong("lastSeen", System.currentTimeMillis()).putString("lastApp", app).apply();
        prune(p);
    }

    static synchronized void addSeconds(Context c, String app, long secs) {
        if (secs <= 0) return;
        String d = dayKey(System.currentTimeMillis());
        SharedPreferences p = prefs(c);
        p.edit().putLong("s:" + d + ":" + app, p.getLong("s:" + d + ":" + app, 0) + secs).apply();
    }

    static int count(Context c, String day, String app) { return prefs(c).getInt("n:" + day + ":" + app, 0); }

    /** Average short-video length used to estimate a count from time in the app (simple mode). */
    static final int SECS_PER_VIDEO = 24;

    /**
     * "reels": the reel counter (Accessibility Service) counts each video.
     * "time": simple mode (usage access + overlay) sees which app is open and estimates from time spent.
     * "off": neither is set up.
     */
    static String mode(Context c) {
        if (ReelWatchService.isEnabled(c)) return "reels";
        if (AppWatchService.canRun(c)) return "time";
        return "off";
    }

    /** Videos for one app on one day: counted, or estimated from time in simple mode. */
    static int appCount(Context c, String day, String app, boolean timeMode) {
        if (!timeMode) return count(c, day, app);
        return (int) (prefs(c).getLong("s:" + day + ":" + app, 0) / SECS_PER_VIDEO);
    }

    static int dayTotal(Context c, String day, boolean timeMode) {
        int n = 0;
        for (String a : APPS) n += appCount(c, day, a, timeMode);
        return n;
    }

    static int today(Context c) {
        return dayTotal(c, dayKey(System.currentTimeMillis()), "time".equals(mode(c)));
    }

    /** Keeps 60 days of counters. */
    private static void prune(SharedPreferences p) {
        if (System.currentTimeMillis() - p.getLong("pruned", 0) < 24 * 60 * MIN) return;
        String cutoff = dayKey(System.currentTimeMillis() - 60L * 24 * 60 * MIN);
        SharedPreferences.Editor e = p.edit();
        for (String k : p.getAll().keySet()) {
            if ((k.startsWith("n:") || k.startsWith("s:")) && k.length() > 12 && k.substring(2, 12).compareTo(cutoff) < 0) e.remove(k);
        }
        e.putLong("pruned", System.currentTimeMillis()).apply();
    }

    // ---------- Rules (set by the web app) ----------
    static JSONObject rules(Context c) {
        try {
            return new JSONObject(prefs(c).getString("rules", "{}"));
        } catch (Exception e) {
            return new JSONObject();
        }
    }

    /** Validates and stores the rules from the web app. */
    static void setRules(Context c, String json) {
        try {
            JSONObject in = new JSONObject(json);
            JSONObject o = new JSONObject();
            o.put("budget", clamp(in.optInt("budget", 30), 0, 500));
            o.put("blockOver", in.optBoolean("blockOver", true));
            o.put("morningLock", in.optBoolean("morningLock", true));
            o.put("morningMins", clamp(in.optInt("morningMins", 60), 0, 240));
            o.put("windDown", in.optBoolean("windDown", false));
            o.put("windMins", clamp(in.optInt("windMins", 60), 15, 240));
            o.put("earnMins", clamp(in.optInt("earnMins", 10), 5, 30));
            o.put("earnMax", clamp(in.optInt("earnMax", 3), 0, 10));
            // Earn reels back with focus: every `focusEvery` minutes of focus adds `focusReels`, up to `focusMax` a day.
            o.put("earnFocus", in.optBoolean("earnFocus", true));
            o.put("focusEvery", clamp(in.optInt("focusEvery", 25), 10, 120));
            o.put("focusReels", clamp(in.optInt("focusReels", 5), 1, 30));
            o.put("focusMax", clamp(in.optInt("focusMax", 20), 0, 100));
            JSONObject apps = new JSONObject();
            JSONObject inApps = in.optJSONObject("apps");
            for (String a : APPS) apps.put(a, inApps == null || inApps.optBoolean(a, true));
            o.put("apps", apps);
            prefs(c).edit().putString("rules", o.toString()).apply();
        } catch (Exception ignored) {
        }
        FocusWidget.updateAll(c);
    }

    private static int clamp(int v, int min, int max) { return Math.max(min, Math.min(max, v)); }

    static boolean watched(Context c, String app) {
        JSONObject apps = rules(c).optJSONObject("apps");
        return apps == null || apps.optBoolean(app, true);
    }

    // ---------- Morning lock, focus sessions, earned time ----------
    /** An alarm (not a test) started ringing: short videos stay locked until the routine is done. */
    static void alarmFired(Context c) {
        prefs(c).edit().putLong("alarmAt", System.currentTimeMillis()).putLong("routineAt", 0).apply();
        FocusWidget.updateAll(c);
    }

    static void routineDone(Context c) {
        prefs(c).edit().putLong("routineAt", System.currentTimeMillis()).apply();
        FocusWidget.updateAll(c);
    }

    static void focusFor(Context c, int mins) { focusFor(c, mins, false); }

    /**
     * Starts (or ends, with 0) a focus session. fromPc = the session is the PC's: it locks short videos here
     * too, but its minutes are counted on the PC, so they are not counted again on the phone.
     */
    static synchronized void focusFor(Context c, int mins, boolean fromPc) {
        SharedPreferences p = prefs(c);
        long now = System.currentTimeMillis();
        settlePhoneFocus(p, now);
        long until = mins <= 0 ? 0 : now + mins * MIN;
        p.edit().putLong("focusUntil", until).putLong("focusStart", fromPc || until == 0 ? 0 : now).apply();
        FocusWidget.updateAll(c);
    }

    /** Adds the finished part of a phone focus session to today's phone focus minutes. */
    private static void settlePhoneFocus(SharedPreferences p, long now) {
        long start = p.getLong("focusStart", 0);
        if (start <= 0) return;
        long end = Math.min(now, p.getLong("focusUntil", 0));
        String d = dayKey(now);
        int have = d.equals(p.getString("fmDay", "")) ? p.getInt("fmPhone", 0) : 0;
        int add = end > start ? (int) ((end - start) / MIN) : 0;
        SharedPreferences.Editor e = p.edit().putString("fmDay", d).putInt("fmPhone", have + add);
        e.putLong("focusStart", end >= p.getLong("focusUntil", 0) ? 0 : end).apply();
    }

    /** The PC reported its focus minutes for a day. */
    static void pcFocusMinutes(Context c, String day, int min) {
        if (day == null || !day.equals(dayKey(System.currentTimeMillis()))) return;
        SharedPreferences p = prefs(c);
        int have = day.equals(p.getString("pcDay", "")) ? p.getInt("pcMin", 0) : 0;
        if (min > have) {
            p.edit().putString("pcDay", day).putInt("pcMin", Math.min(min, 24 * 60)).apply();
            FocusWidget.updateAll(c);
        }
    }

    /** Focus minutes today: on the PC plus on the phone (a running phone session counts as it goes). */
    static int focusMinutesToday(Context c) {
        SharedPreferences p = prefs(c);
        long now = System.currentTimeMillis();
        String d = dayKey(now);
        int phone = d.equals(p.getString("fmDay", "")) ? p.getInt("fmPhone", 0) : 0;
        long start = p.getLong("focusStart", 0);
        if (start > 0) phone += (int) ((Math.min(now, p.getLong("focusUntil", 0)) - start) / MIN);
        int pc = d.equals(p.getString("pcDay", "")) ? p.getInt("pcMin", 0) : 0;
        return Math.max(0, phone) + pc;
    }

    /** Extra reels earned today with focus. */
    static int focusBonus(Context c) {
        JSONObject r = rules(c);
        if (!r.optBoolean("earnFocus", true)) return 0;
        int every = Math.max(1, r.optInt("focusEvery", 25));
        return Math.min(r.optInt("focusMax", 20), (focusMinutesToday(c) / every) * r.optInt("focusReels", 5));
    }

    /** Today's budget including reels earned with focus (0 = no limit). */
    static int budgetToday(Context c) {
        int budget = rules(c).optInt("budget", 30);
        return budget > 0 ? budget + focusBonus(c) : 0;
    }

    /** Minutes of focus still needed to earn the next reels, or -1 when nothing more can be earned today. */
    static int focusToNext(Context c) {
        JSONObject r = rules(c);
        if (!r.optBoolean("earnFocus", true) || focusBonus(c) >= r.optInt("focusMax", 20)) return -1;
        int every = Math.max(1, r.optInt("focusEvery", 25));
        return every - (focusMinutesToday(c) % every);
    }

    static boolean focusOn(Context c) { return prefs(c).getLong("focusUntil", 0) > System.currentTimeMillis(); }

    static int earnedToday(Context c) {
        SharedPreferences p = prefs(c);
        return dayKey(System.currentTimeMillis()).equals(p.getString("earnDay", "")) ? p.getInt("earnCount", 0) : 0;
    }

    /** Unlocks short videos for a while after a completed proof step. Returns false when today's limit is used up. */
    static synchronized boolean earn(Context c) {
        JSONObject r = rules(c);
        int used = earnedToday(c);
        if (used >= r.optInt("earnMax", 3)) return false;
        prefs(c).edit().putLong("unlockUntil", System.currentTimeMillis() + r.optInt("earnMins", 10) * MIN)
                .putString("earnDay", dayKey(System.currentTimeMillis())).putInt("earnCount", used + 1).apply();
        FocusWidget.updateAll(c);
        return true;
    }

    /**
     * Why short videos are locked right now, or null if they're allowed.
     * {"reason": "focus|morning|routine|winddown|budget", "text": "...", "until": ms or 0}
     */
    static JSONObject lockState(Context c) {
        try {
            SharedPreferences p = prefs(c);
            JSONObject r = rules(c);
            long now = System.currentTimeMillis();
            long focusUntil = p.getLong("focusUntil", 0);
            if (focusUntil > now) return lock("focus", "Focus session is on.", focusUntil);
            if (p.getLong("unlockUntil", 0) > now) return null; // earned time beats the other rules

            if (r.optBoolean("morningLock", true)) {
                long alarmAt = p.getLong("alarmAt", 0), routineAt = p.getLong("routineAt", 0);
                if (alarmAt > 0 && now - alarmAt < 12 * 60 * MIN) {
                    if (routineAt < alarmAt) return lock("routine", "Finish your morning routine first.", 0);
                    long until = routineAt + r.optInt("morningMins", 60) * MIN;
                    if (now < until) return lock("morning", "Your first hour is protected.", until);
                }
            }
            if (r.optBoolean("windDown", false)) {
                long next = Scheduler.nextScheduled(c);
                if (next > now && next - now <= r.optInt("windMins", 60) * MIN) return lock("winddown", "Wind-down before your alarm.", 0);
            }
            int budget = budgetToday(c);
            if (r.optBoolean("blockOver", true) && budget > 0 && today(c) >= budget)
                return lock("budget", "You've used today's " + budget + " reels.", 0);
        } catch (Exception ignored) {
        }
        return null;
    }

    private static JSONObject lock(String reason, String text, long until) throws Exception {
        JSONObject o = new JSONObject();
        o.put("reason", reason);
        o.put("text", text);
        o.put("until", until);
        return o;
    }

    // ---------- Report for the web app ----------
    static String report(Context c) {
        JSONObject o = new JSONObject();
        try {
            SharedPreferences p = prefs(c);
            long now = System.currentTimeMillis();
            String d = dayKey(now);
            String mode = mode(c);
            boolean timeMode = "time".equals(mode);
            JSONObject today = new JSONObject();
            int total = 0;
            long secs = 0;
            for (String a : APPS) {
                int n = appCount(c, d, a, timeMode);
                today.put(a, n);
                total += n;
                secs += p.getLong("s:" + d + ":" + a, 0);
            }
            today.put("total", total);
            today.put("secs", secs);
            o.put("today", today);

            JSONArray days = new JSONArray();
            for (int i = 6; i >= 0; i--) {
                String k = dayKey(now - i * 24L * 60 * MIN);
                int n = dayTotal(c, k, timeMode);
                days.put(new JSONObject().put("day", k).put("total", n));
            }
            o.put("days", days);
            o.put("rules", rules(c));
            o.put("mode", mode);
            o.put("hasCounter", ReelWatchService.declared(c));
            o.put("usage", AppWatchService.usageGranted(c));
            o.put("overlay", android.provider.Settings.canDrawOverlays(c));
            o.put("watchRunning", AppWatchService.running);
            o.put("service", ReelWatchService.isEnabled(c));
            o.put("serviceAlive", ReelWatchService.instance != null);
            o.put("lastSeen", p.getLong("lastSeen", 0));
            o.put("lastApp", p.getString("lastApp", ""));
            JSONObject lock = lockState(c);
            o.put("lock", lock == null ? JSONObject.NULL : lock);
            o.put("focusUntil", p.getLong("focusUntil", 0));
            o.put("unlockUntil", p.getLong("unlockUntil", 0));
            o.put("earned", earnedToday(c));
            o.put("focusMin", focusMinutesToday(c));
            o.put("focusBonus", focusBonus(c));
            o.put("focusToNext", focusToNext(c));
            o.put("budgetToday", budgetToday(c));
        } catch (Exception ignored) {
        }
        return o.toString();
    }
}
