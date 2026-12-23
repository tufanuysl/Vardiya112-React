package com.tufanuysal.vardiya112;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;

import org.json.JSONObject;

/** İki bildirim kanalı: susturana kadar çalan nöbet alarmı ve sıradan hatırlatma. */
final class ShellNotifications {
    static final String CHANNEL_ALARM = "vardiya112_alarm";
    static final String CHANNEL_REMINDER = "vardiya112_reminder";
    static final String ACTION_DISMISS = "com.tufanuysal.vardiya112.DISMISS";
    private static final long[] ALARM_PATTERN = {0, 700, 400, 700, 400, 1100, 800};
    private static final long ALARM_TIMEOUT_MS = 10L * 60 * 1000;

    private ShellNotifications() {}

    private static NotificationManager manager(Context context) {
        return (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
    }

    private static Uri alarmSound() {
        Uri sound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
        return sound != null ? sound : RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
    }

    private static AudioAttributes alarmAudio() {
        return new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build();
    }

    static void ensureChannels(Context context) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager manager = manager(context);
        if (manager == null) return;
        NotificationChannel alarm = new NotificationChannel(
                CHANNEL_ALARM, "Nöbet alarmı", NotificationManager.IMPORTANCE_HIGH);
        alarm.setDescription("Nöbetten önce telefonun alarm sesiyle çalar");
        alarm.setSound(alarmSound(), alarmAudio());
        alarm.enableVibration(true);
        alarm.setVibrationPattern(ALARM_PATTERN);
        alarm.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        manager.createNotificationChannel(alarm);

        NotificationChannel reminder = new NotificationChannel(
                CHANNEL_REMINDER, "Akşam hatırlatması ve haftalık özet", NotificationManager.IMPORTANCE_HIGH);
        reminder.setDescription("Ertesi günkü nöbet ve haftalık özet bildirimi");
        reminder.enableVibration(true);
        manager.createNotificationChannel(reminder);
    }

    static boolean enabled(Context context) {
        NotificationManager manager = manager(context);
        return manager != null && manager.areNotificationsEnabled();
    }

    static boolean show(Context context, JSONObject item) {
        NotificationManager manager = manager(context);
        if (manager == null || !manager.areNotificationsEnabled()) return false;
        ensureChannels(context);

        int id = item.optInt("id", 1);
        boolean alarm = item.optBoolean("alarm");
        String body = item.optString("body");
        Notification.Builder builder;
        if (Build.VERSION.SDK_INT >= 26) {
            builder = new Notification.Builder(context, alarm ? CHANNEL_ALARM : CHANNEL_REMINDER);
            if (alarm) builder.setTimeoutAfter(ALARM_TIMEOUT_MS);
        } else {
            builder = new Notification.Builder(context);
            builder.setPriority(Notification.PRIORITY_MAX);
            if (alarm) {
                builder.setSound(alarmSound(), alarmAudio());
                builder.setVibrate(ALARM_PATTERN);
            } else {
                builder.setDefaults(Notification.DEFAULT_ALL);
            }
        }
        builder.setSmallIcon(R.drawable.ic_stat_vardiya)
                .setColor(0xFFE11D2A)
                .setContentTitle(item.optString("title", "Vardiya 112"))
                .setContentText(body)
                .setStyle(new Notification.BigTextStyle().bigText(body))
                .setShowWhen(true)
                .setAutoCancel(true)
                .setCategory(alarm ? Notification.CATEGORY_ALARM : Notification.CATEGORY_REMINDER)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setContentIntent(ShiftAlarms.openAppIntent(context));
        if (alarm) {
            Intent dismiss = new Intent(context, AlarmReceiver.class);
            dismiss.setAction(ACTION_DISMISS + "." + id);
            dismiss.putExtra(ShiftAlarms.EXTRA_ID, id);
            dismiss.putExtra("dismiss", true);
            PendingIntent dismissIntent = PendingIntent.getBroadcast(
                    context, id, dismiss, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
            builder.addAction(new Notification.Action.Builder(null, "Alarmı kapat", dismissIntent).build());
        }
        Notification notification = builder.build();
        if (alarm) notification.flags |= Notification.FLAG_INSISTENT;
        manager.notify(id, notification);
        return true;
    }

    static void cancel(Context context, int id) {
        NotificationManager manager = manager(context);
        if (manager != null) manager.cancel(id);
    }
}
