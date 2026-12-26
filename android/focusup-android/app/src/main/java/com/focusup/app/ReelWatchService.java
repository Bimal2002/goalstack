package com.focusup.app;

import android.accessibilityservice.AccessibilityService;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Rect;
import android.os.Build;
import android.provider.Settings;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;

import org.json.JSONObject;

import java.util.List;

/**
 * Counts short videos (Instagram Reels, YouTube Shorts, TikTok) and blocks those feeds when the user's rules say so.
 *
 * Privacy: the service only receives events from the apps listed in res/xml/reel_watch_service.xml. It looks for
 * the full-screen short-video player by its view IDs and counts when the vertical pager moves to a new video.
 * It never reads or stores captions, usernames, messages or video content. Only counts and minutes are kept.
 */
public class ReelWatchService extends AccessibilityService {
    static volatile ReelWatchService instance;

    /** View IDs of each app's full-screen short-video player. Apps rename these in updates, so several are listed. */
    private static final String[] IG_IDS = {
            "com.instagram.android:id/clips_viewer_view_pager",
            "com.instagram.android:id/clips_viewer_container",
            "com.instagram.android:id/clips_video_container",
            "com.instagram.android:id/root_clips_layout",
    };
    private static final String[] YT_IDS = {
            "com.google.android.youtube:id/reel_recycler",
            "com.google.android.youtube:id/reel_player_page_container",
            "com.google.android.youtube:id/reel_watch_player",
            "com.google.android.youtube:id/reel_progress_bar",
    };

    private String feedApp;           // app whose short-video feed is on screen, or null
    private long lastFeedCheck, lastEvent, lastCount, lastBlock, lastWidget;
    private int lastIndex = -1;
    private int scrollAccum;

    @Override
    protected void onServiceConnected() {
        instance = this;
        FocusWidget.updateAll(this);
    }

    @Override
    public boolean onUnbind(Intent intent) {
        instance = null;
        FocusWidget.updateAll(this);
        return super.onUnbind(intent);
    }

    @Override
    public void onDestroy() {
        instance = null;
        super.onDestroy();
    }

    @Override
    public void onInterrupt() {}

    /** False in the "simple" APK, which leaves this service out so Play Protect lets it install from a file. */
    static boolean declared(Context c) {
        try {
            c.getPackageManager().getServiceInfo(new ComponentName(c, ReelWatchService.class), 0);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    static boolean isEnabled(Context c) {
        String on = Settings.Secure.getString(c.getContentResolver(), Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES);
        if (on == null) return false;
        String me = new ComponentName(c, ReelWatchService.class).flattenToString();
        String shortName = new ComponentName(c, ReelWatchService.class).flattenToShortString();
        for (String s : on.split(":")) if (s.equalsIgnoreCase(me) || s.equalsIgnoreCase(shortName)) return true;
        return false;
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent e) {
        if (e == null || e.getPackageName() == null) return;
        String app = Focus.appKey(e.getPackageName().toString());
        if (app == null) return;
        long now = System.currentTimeMillis();
        int type = e.getEventType();

        // Time spent in the feed: add the gap since the last event, capped so idle time isn't counted.
        if (feedApp != null && feedApp.equals(app) && lastEvent > 0) {
            long gap = now - lastEvent;
            if (gap > 0 && gap < 90_000) secsCarry += gap;
            if (secsCarry >= 5_000) { Focus.addSeconds(this, feedApp, secsCarry / 1000); secsCarry %= 1000; }
        }
        lastEvent = now;

        boolean recheck = type == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED || type == AccessibilityEvent.TYPE_VIEW_SCROLLED
                || now - lastFeedCheck > 1000;
        if (recheck) {
            lastFeedCheck = now;
            String was = feedApp;
            feedApp = inFeed(app) ? app : null;
            if (feedApp != null && !feedApp.equals(was)) {
                // Focus running on the paired PC? Then it locks this feed too.
                PcLink.checkFocusAsync(this);
                // Just opened the feed: that first video counts too.
                lastIndex = -1;
                scrollAccum = 0;
                if (!maybeBlock(feedApp)) countReel(feedApp, now);
                return;
            }
        }
        if (feedApp == null || type != AccessibilityEvent.TYPE_VIEW_SCROLLED) return;
        if (newVideo(e)) {
            if (!maybeBlock(feedApp)) countReel(feedApp, now);
        }
    }

    private long secsCarry;

    /** Is the app's full-screen short-video player on screen? */
    private boolean inFeed(String app) {
        if (!Focus.watched(this, app)) return false;
        if ("tt".equals(app)) return true; // TikTok's main screen is the short-video feed
        AccessibilityNodeInfo root;
        try { root = getRootInActiveWindow(); } catch (Exception ex) { return false; }
        if (root == null) return false;
        try {
            for (String id : "ig".equals(app) ? IG_IDS : YT_IDS) {
                List<AccessibilityNodeInfo> hits = root.findAccessibilityNodeInfosByViewId(id);
                if (hits == null) continue;
                for (AccessibilityNodeInfo n : hits) {
                    if (n != null && n.isVisibleToUser() && tall(n)) return true;
                }
            }
        } catch (Exception ignored) {
        }
        return false;
    }

    /** The node covers most of the screen height (the full-screen player, not a small preview in a feed). */
    private boolean tall(AccessibilityNodeInfo n) {
        Rect r = new Rect();
        n.getBoundsInScreen(r);
        int screen = getResources().getDisplayMetrics().heightPixels;
        return r.height() >= screen * 0.55f;
    }

    /** A vertical pager settled on a different video. */
    private boolean newVideo(AccessibilityEvent e) {
        AccessibilityNodeInfo src = e.getSource();
        if (src != null && !tall(src)) return false;
        int from = e.getFromIndex(), to = e.getToIndex();
        if (from >= 0 && to >= 0 && e.getItemCount() > 0) {
            if (from != to) return false;          // still between two videos
            if (from == lastIndex) return false;
            boolean first = lastIndex < 0;
            lastIndex = from;
            return !first;                         // the first one was counted on opening the feed
        }
        // No item positions (some players): count after a scroll of about half a screen.
        if (Build.VERSION.SDK_INT >= 28) {
            scrollAccum += Math.abs(e.getScrollDeltaY());
            int screen = getResources().getDisplayMetrics().heightPixels;
            if (scrollAccum >= screen / 2) { scrollAccum = 0; return true; }
            return false;
        }
        return true;
    }

    private void countReel(String app, long now) {
        if (now - lastCount < 500) return; // one swipe can send several events
        lastCount = now;
        Focus.addReel(this, app);
        if (now - lastWidget > 1000) { lastWidget = now; FocusWidget.updateAll(this); }
    }

    /** If the rules lock short videos right now, leave the feed and show why. Returns true if blocked. */
    private boolean maybeBlock(String app) {
        JSONObject lock = Focus.lockState(this);
        if (lock == null) return false;
        long now = System.currentTimeMillis();
        if (now - lastBlock < 1500) return true;
        lastBlock = now;
        // Instagram and YouTube: step back out of Reels/Shorts so messages and the rest of the app still work.
        performGlobalAction("tt".equals(app) ? GLOBAL_ACTION_HOME : GLOBAL_ACTION_BACK);
        feedApp = null;
        try {
            Intent i = new Intent(this, MainActivity.class)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP)
                    .putExtra("block", app)
                    .putExtra("lock", lock.toString());
            startActivity(i);
        } catch (Exception ignored) {
        }
        return true;
    }
}
