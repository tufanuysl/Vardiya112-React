package com.tufanuysal.vardiya112;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Android, telefon kapanınca alarmları siler; açılışta ve saat değişince yeniden kurulur. */
public class RescheduleReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || intent.getAction() == null) return;
        ShiftAlarms.rearmAll(context);
    }
}
