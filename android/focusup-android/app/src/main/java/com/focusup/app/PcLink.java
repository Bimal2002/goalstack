package com.focusup.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.Log;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.regex.Pattern;

/**
 * Link to GoalStack on your PC on the user's PC, over the home Wi-Fi only.
 *
 * The PC's address and key come from the pairing QR code. Requests go only to a
 * private network address (10.x, 172.16-31.x, 192.168.x), never to the internet,
 * and the page itself still cannot reach the network: only these methods can.
 *
 * Two requests:
 *  - sync: tasks, habits, alarm result and reel count, merged on the PC; started by the page.
 *  - focus: "is a focus session running on the PC?", asked when a short-video feed opens,
 *    so one focus session locks both screens even when GoalStack is closed.
 */
final class PcLink {
    private static final String TAG = "PcLink";
    private static final String PREFS = "pclink";
    private static final Pattern PRIVATE_V4 = Pattern.compile(
            "^(10\\.\\d{1,3}\\.\\d{1,3}\\.\\d{1,3}|192\\.168\\.\\d{1,3}\\.\\d{1,3}|172\\.(1[6-9]|2\\d|3[01])\\.\\d{1,3}\\.\\d{1,3})$");
    private static final long FOCUS_CHECK_EVERY = 30_000L;
    private static volatile long lastFocusCheck = 0;

    private PcLink() {}

    static boolean validHost(String host) { return host != null && PRIVATE_V4.matcher(host).matches(); }

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE); }

    /** The page saves the pairing here so the focus check works while the app is closed. */
    static void setConfig(Context c, String host, int port, String key) {
        SharedPreferences.Editor e = prefs(c).edit();
        if (validHost(host) && port > 0 && port < 65536 && key != null && key.matches("[0-9a-f]{16,128}")) {
            e.putString("host", host).putInt("port", port).putString("key", key);
        } else {
            e.clear();
        }
        e.apply();
    }

    /** One HTTP POST to the PC. Returns {status, body}; status 0 when the PC can't be reached. */
    static Object[] post(String host, int port, String key, String path, String body, int timeoutMs) {
        if (!validHost(host) || port <= 0 || port > 65535 || key == null || !key.matches("[0-9a-f]{16,128}")) {
            return new Object[]{0, "not paired"};
        }
        HttpURLConnection conn = null;
        try {
            URL url = new URL("http", host, port, path);
            conn = (HttpURLConnection) url.openConnection();
            conn.setConnectTimeout(timeoutMs);
            conn.setReadTimeout(timeoutMs);
            conn.setRequestMethod("POST");
            conn.setDoOutput(true);
            conn.setInstanceFollowRedirects(false);
            conn.setUseCaches(false);
            conn.setRequestProperty("Content-Type", "application/json");
            conn.setRequestProperty("X-FocusUp-Key", key);
            byte[] out = (body == null ? "{}" : body).getBytes(StandardCharsets.UTF_8);
            conn.setFixedLengthStreamingMode(out.length);
            try (OutputStream os = conn.getOutputStream()) { os.write(out); }
            int status = conn.getResponseCode();
            InputStream in = status >= 400 ? conn.getErrorStream() : conn.getInputStream();
            String text = "";
            if (in != null) {
                ByteArrayOutputStream buf = new ByteArrayOutputStream();
                byte[] b = new byte[8192];
                int n, total = 0;
                while ((n = in.read(b)) > 0 && total < 2_000_000) { buf.write(b, 0, n); total += n; }
                in.close();
                text = buf.toString("UTF-8");
            }
            return new Object[]{status, text};
        } catch (Exception e) {
            Log.i(TAG, "PC not reachable: " + e.getClass().getSimpleName());
            return new Object[]{0, "unreachable"};
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    /** Called when a short-video feed opens. If the PC is in a focus session, start one here for the same time. */
    static void checkFocusAsync(final Context ctx) {
        final long now = System.currentTimeMillis();
        if (now - lastFocusCheck < FOCUS_CHECK_EVERY) return;
        lastFocusCheck = now;
        final SharedPreferences p = prefs(ctx);
        final String host = p.getString("host", null);
        if (host == null) return;
        final Context app = ctx.getApplicationContext();
        new Thread(new Runnable() {
            @Override public void run() {
                Object[] r = post(host, p.getInt("port", 0), p.getString("key", null), "/focus", "{}", 1500);
                if ((Integer) r[0] != 200) return;
                try {
                    JSONObject o = new JSONObject((String) r[1]);
                    if (o.has("focusMin")) Focus.pcFocusMinutes(app, o.optString("day", ""), o.optInt("focusMin", 0));
                    long left = o.optLong("focusUntil", 0) - o.optLong("now", 0);
                    if (o.optLong("focusUntil", 0) > 0 && left > 60_000L) {
                        long mine = Focus.prefs(app).getLong("focusUntil", 0) - System.currentTimeMillis();
                        if (Math.abs(mine - left) > 90_000L) {
                            Focus.focusFor(app, (int) Math.min(240, Math.round(left / 60000.0)), true);
                            FocusTile.refresh(app);
                            FocusWidget.updateAll(app);
                        }
                    }
                } catch (Exception e) {
                    Log.w(TAG, "focus reply", e);
                }
            }
        }, "pclink-focus").start();
    }
}
