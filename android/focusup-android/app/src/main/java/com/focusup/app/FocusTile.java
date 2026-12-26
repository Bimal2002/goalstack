package com.focusup.app;

import android.content.ComponentName;
import android.content.Context;
import android.os.Build;
import android.service.quicksettings.Tile;
import android.service.quicksettings.TileService;

/** Quick Settings tile: one tap starts (or ends) a 30-minute focus session that locks short-video feeds. */
public class FocusTile extends TileService {
    @Override
    public void onStartListening() { render(); }

    @Override
    public void onClick() {
        Focus.focusFor(this, Focus.focusOn(this) ? 0 : 30);
        render();
    }

    private void render() {
        Tile t = getQsTile();
        if (t == null) return;
        boolean on = Focus.focusOn(this);
        t.setState(on ? Tile.STATE_ACTIVE : Tile.STATE_INACTIVE);
        t.setLabel(on ? "Focus on" : "Focus 30 min");
        if (Build.VERSION.SDK_INT >= 29) t.setSubtitle(Focus.today(this) + " reels today");
        t.updateTile();
    }

    static void refresh(Context c) {
        try { requestListeningState(c, new ComponentName(c, FocusTile.class)); } catch (Exception ignored) {}
    }
}
