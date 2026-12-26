package com.focusup.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.widget.RemoteViews;

import org.json.JSONObject;

import java.text.DateFormat;
import java.util.Date;

/** Home-screen dial: today's short-video count against the daily budget, lock status and next alarm. */
public class FocusWidget extends AppWidgetProvider {
    static final String ACTION_FOCUS = "com.focusup.app.WIDGET_FOCUS";

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) { updateAll(c); }

    @Override
    public void onReceive(Context c, Intent intent) {
        if (ACTION_FOCUS.equals(intent.getAction())) {
            Focus.focusFor(c, Focus.focusOn(c) ? 0 : 30);
            FocusTile.refresh(c);
            return;
        }
        super.onReceive(c, intent);
    }

    static void updateAll(Context c) {
        try {
            AppWidgetManager m = AppWidgetManager.getInstance(c);
            int[] ids = m.getAppWidgetIds(new ComponentName(c, FocusWidget.class));
            if (ids == null || ids.length == 0) return;
            m.updateAppWidget(ids, build(c));
        } catch (Exception ignored) {
        }
    }

    private static RemoteViews build(Context c) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_focus);
        JSONObject rules = Focus.rules(c);
        int budget = Focus.budgetToday(c);
        int bonus = Focus.focusBonus(c);
        String day = Focus.dayKey(System.currentTimeMillis());
        String mode = Focus.mode(c);
        boolean est = "time".equals(mode);
        int ig = Focus.appCount(c, day, "ig", est), yt = Focus.appCount(c, day, "yt", est), tt = Focus.appCount(c, day, "tt", est);
        int total = ig + yt + tt;

        v.setImageViewBitmap(R.id.w_dial, dial(total, budget));
        v.setTextViewText(R.id.w_title, est ? "≈ Reels today" : "Reels today");
        v.setTextViewText(R.id.w_apps, "IG " + ig + " · YT " + yt + " · TT " + tt);

        String status;
        JSONObject lock = Focus.lockState(c);
        long next = Scheduler.nextScheduled(c);
        if ("off".equals(mode)) status = "Blocking is off. Tap to set up.";
        else if (lock != null) status = "🔒 " + lock.optString("text");
        else if (budget > 0) status = Math.max(0, budget - total) + " reels left today" + (bonus > 0 ? " (+" + bonus + " earned)" : "");
        else status = "No daily limit";
        if (next > System.currentTimeMillis()) status += "\n⏰ " + DateFormat.getTimeInstance(DateFormat.SHORT).format(new Date(next));
        v.setTextViewText(R.id.w_status, status);
        v.setTextViewText(R.id.w_focus, Focus.focusOn(c) ? "End focus" : "Focus 30 min");

        Intent open = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        v.setOnClickPendingIntent(R.id.w_root, PendingIntent.getActivity(c, 10, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        Intent focus = new Intent(c, FocusWidget.class).setAction(ACTION_FOCUS);
        v.setOnClickPendingIntent(R.id.w_focus, PendingIntent.getBroadcast(c, 11, focus, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        return v;
    }

    /** Ring that fills toward the budget: green, then amber, then red when it's used up. */
    static Bitmap dial(int count, int budget) {
        int s = 240;
        Bitmap b = Bitmap.createBitmap(s, s, Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(b);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(22);
        p.setStrokeCap(Paint.Cap.ROUND);
        RectF r = new RectF(16, 16, s - 16, s - 16);
        p.setColor(0xFF2A3042);
        cv.drawArc(r, 135, 270, false, p);
        float frac = budget > 0 ? Math.min(1f, count / (float) budget) : Math.min(1f, count / 100f);
        p.setColor(budget <= 0 ? 0xFF7AA7FF : frac >= 1f ? 0xFFFF6B6B : frac >= 0.7f ? 0xFFFFB347 : 0xFF3DDC97);
        if (frac > 0) cv.drawArc(r, 135, Math.max(4f, 270 * frac), false, p);

        Paint t = new Paint(Paint.ANTI_ALIAS_FLAG);
        t.setTextAlign(Paint.Align.CENTER);
        t.setColor(0xFFF4F5F8);
        t.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.BOLD));
        t.setTextSize(count >= 1000 ? 64 : 84);
        cv.drawText(String.valueOf(count), s / 2f, s / 2f + 26, t);
        t.setTypeface(Typeface.DEFAULT);
        t.setTextSize(30);
        t.setColor(0xFF98A0B3);
        cv.drawText(budget > 0 ? "of " + budget : "reels", s / 2f, s / 2f + 72, t);
        return b;
    }
}
