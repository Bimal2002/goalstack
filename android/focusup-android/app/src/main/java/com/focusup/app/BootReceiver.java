package com.focusup.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** System alarms are cleared on reboot and need refreshing when the time, time zone or permission changes. */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent intent) {
        String a = intent.getAction();
        if (a == null) return;
        switch (a) {
            case Intent.ACTION_BOOT_COMPLETED:
            case Intent.ACTION_MY_PACKAGE_REPLACED:
            case Intent.ACTION_TIME_CHANGED:
            case Intent.ACTION_TIMEZONE_CHANGED:
            case "android.app.action.SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED":
                Scheduler.reschedule(c);
                if (!a.startsWith("android.app") && !a.contains("TIME")) AppWatchService.sync(c); // simple mode after reboot or update
                break;
            default:
                break;
        }
    }
}
