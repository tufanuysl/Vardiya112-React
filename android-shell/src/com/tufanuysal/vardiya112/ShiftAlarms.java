package com.tufanuysal.vardiya112;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Nöbet alarmlarını telefonun alarm yöneticisine kurar ve listeyi cihazda saklar.
 * Uygulama kapalıyken de çalar; telefon yeniden açılınca RescheduleReceiver yeniden kurar.
 *
 * Kayıt biçimi: {id, at (ms), title, body, alarm (true: çalar, false: normal bildirim)}
 */
final class ShiftAlarms {
    static final String EXTRA_ID = "id";
    private static final String PREFS = "vardiya_alarms";
    private static final String KEY = "items";
    private static final int MAX_ITEMS = 300;
    /** Telefon kapalıyken geçen alarm bu süreden yeniyse açılışta gösterilir. */
    private static final long LATE_LIMIT_MS = 60L * 60 * 1000;

    private ShiftAlarms() {}

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static synchronized JSONArray load(Context context) {
        try {
            return new JSONArray(prefs(context).getString(KEY, "[]"));
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    private static void save(Context context, JSONArray items) {
        prefs(context).edit().putString(KEY, items.toString()).commit();
    }

    private static PendingIntent fireIntent(Context context, int id, int extraFlag) {
        Intent intent = new Intent(context, AlarmReceiver.class);
        intent.setAction("com.tufanuysal.vardiya112.ALARM." + id);
        intent.putExtra(EXTRA_ID, id);
        return PendingIntent.getBroadcast(context, id, intent, PendingIntent.FLAG_IMMUTABLE | extraFlag);
    }

    static PendingIntent openAppIntent(Context context) {
        Intent intent = new Intent(context, MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(
                context, 1, intent, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    static boolean canScheduleExact(Context context) {
        if (Build.VERSION.SDK_INT < 31) return true;
        AlarmManager manager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        return manager != null && manager.canScheduleExactAlarms();
    }

    private static void arm(Context context, JSONObject item) {
        AlarmManager manager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (manager == null) return;
        long at = item.optLong("at");
        PendingIntent fire = fireIntent(context, item.optInt("id"), PendingIntent.FLAG_UPDATE_CURRENT);
        try {
            if (!canScheduleExact(context)) {
                manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, fire);
            } else if (item.optBoolean("alarm")) {
                manager.setAlarmClock(new AlarmManager.AlarmClockInfo(at, openAppIntent(context)), fire);
            } else {
                manager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, fire);
            }
        } catch (SecurityException e) {
            manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, fire);
        }
    }

    private static void disarm(Context context, int id) {
        AlarmManager manager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        PendingIntent existing = fireIntent(context, id, PendingIntent.FLAG_NO_CREATE);
        if (existing == null) return;
        if (manager != null) manager.cancel(existing);
        existing.cancel();
    }

    /** [fromId, toId) aralığındaki eski kayıtların yerine yenilerini kurar, kurulan sayıyı döner. */
    static synchronized int replaceRange(Context context, int fromId, int toId, JSONArray incoming) {
        JSONArray next = new JSONArray();
        JSONArray current = load(context);
        for (int i = 0; i < current.length(); i++) {
            JSONObject item = current.optJSONObject(i);
            if (item == null) continue;
            int id = item.optInt("id");
            if (id >= fromId && id < toId) disarm(context, id);
            else next.put(item);
        }
        long now = System.currentTimeMillis();
        int count = 0;
        for (int i = 0; i < incoming.length() && next.length() < MAX_ITEMS; i++) {
            JSONObject item = incoming.optJSONObject(i);
            if (item == null) continue;
            int id = item.optInt("id", -1);
            if (id < fromId || id >= toId || item.optLong("at") <= now) continue;
            next.put(item);
            arm(context, item);
            count++;
        }
        save(context, next);
        return count;
    }

    /** Çalan kaydı listeden çıkarıp döner. */
    static synchronized JSONObject take(Context context, int id) {
        JSONArray current = load(context);
        JSONArray next = new JSONArray();
        JSONObject found = null;
        for (int i = 0; i < current.length(); i++) {
            JSONObject item = current.optJSONObject(i);
            if (item == null) continue;
            if (item.optInt("id") == id) found = item;
            else next.put(item);
        }
        if (found != null) save(context, next);
        return found;
    }

    /** Telefon açılışı, saat değişikliği veya güncelleme sonrası hepsini yeniden kurar. */
    static synchronized void rearmAll(Context context) {
        JSONArray current = load(context);
        JSONArray next = new JSONArray();
        long now = System.currentTimeMillis();
        for (int i = 0; i < current.length(); i++) {
            JSONObject item = current.optJSONObject(i);
            if (item == null) continue;
            long at = item.optLong("at");
            if (at > now) {
                arm(context, item);
                next.put(item);
            } else {
                disarm(context, item.optInt("id"));
                if (now - at < LATE_LIMIT_MS) ShellNotifications.show(context, item);
            }
        }
        save(context, next);
    }
}
