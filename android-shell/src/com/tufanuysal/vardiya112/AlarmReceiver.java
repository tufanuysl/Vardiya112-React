package com.tufanuysal.vardiya112;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

import org.json.JSONObject;

/** Zamanı gelen alarmı bildirime çevirir; bildirimdeki "Alarmı kapat" düğmesini de karşılar. */
public class AlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        int id = intent.getIntExtra(ShiftAlarms.EXTRA_ID, -1);
        if (id < 0) return;
        if (intent.getBooleanExtra("dismiss", false)) {
            ShellNotifications.cancel(context, id);
            return;
        }
        JSONObject item = ShiftAlarms.take(context, id);
        if (item != null) ShellNotifications.show(context, item);
    }
}
