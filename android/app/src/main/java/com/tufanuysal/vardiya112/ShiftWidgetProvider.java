package com.tufanuysal.vardiya112;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Ana ekran nöbet widget'ı.
 * Uygulama önümüzdeki günlerin nöbetlerini VardiyaWidgetPlugin ile buraya yazar;
 * widget bugünün durumunu, sıradaki nöbeti ve haftanın şeridini bu kayıttan çizer.
 * Uygulama birkaç gün açılmasa da kayıt 30 gün ileriyi kapsadığı için doğru kalır.
 */
public class ShiftWidgetProvider extends AppWidgetProvider {

  static final String PREFS_NAME = "vardiya112_widget";
  static final String PREFS_KEY_PAYLOAD = "payload";
  static final String ACTION_REFRESH = "com.tufanuysal.vardiya112.WIDGET_REFRESH";

  private static final String[] DAY_SHORT = {"Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"};
  private static final String[] DAY_LONG = {"Pazar", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi"};
  private static final String[] MONTHS = {"Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"};

  private static final int[] CELL_DAY_IDS = {
      R.id.widget_cell_day_0, R.id.widget_cell_day_1, R.id.widget_cell_day_2, R.id.widget_cell_day_3,
      R.id.widget_cell_day_4, R.id.widget_cell_day_5, R.id.widget_cell_day_6
  };
  private static final int[] CELL_CODE_IDS = {
      R.id.widget_cell_code_0, R.id.widget_cell_code_1, R.id.widget_cell_code_2, R.id.widget_cell_code_3,
      R.id.widget_cell_code_4, R.id.widget_cell_code_5, R.id.widget_cell_code_6
  };

  private static final int COLOR_DAY = Color.parseColor("#FBBF24");
  private static final int COLOR_NIGHT = Color.parseColor("#A5B4FC");
  private static final int COLOR_FULL = Color.parseColor("#FB923C");
  private static final int COLOR_LEAVE = Color.parseColor("#D8B4FE");
  private static final int COLOR_OFF = Color.parseColor("#64748B");
  private static final int COLOR_TEXT = Color.parseColor("#FFFFFF");
  private static final int COLOR_MUTED = Color.parseColor("#94A3B8");
  private static final int COLOR_ACCENT = Color.parseColor("#FB7185");

  /** Uygulamanın yazdığı bir günlük kayıt. */
  private static final class DayEntry {
    String date = "";
    String kind = "off"; // day | night | full | leave | off
    String label = "";
    long startMs = 0L;
    long endMs = 0L;
  }

  @Override
  public void onUpdate(Context context, AppWidgetManager manager, int[] appWidgetIds) {
    for (int id : appWidgetIds) {
      manager.updateAppWidget(id, buildViews(context));
    }
    scheduleNextRefresh(context);
  }

  @Override
  public void onReceive(Context context, Intent intent) {
    super.onReceive(context, intent);
    String action = intent != null ? intent.getAction() : null;
    if (ACTION_REFRESH.equals(action)
        || Intent.ACTION_TIME_CHANGED.equals(action)
        || Intent.ACTION_TIMEZONE_CHANGED.equals(action)) {
      updateAll(context);
    }
  }

  @Override
  public void onDisabled(Context context) {
    AlarmManager alarm = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
    if (alarm != null) {
      alarm.cancel(refreshIntent(context));
    }
  }

  /** Tüm widget'ları yeniden çizer. Eklenti ve zamanlayıcı bunu çağırır. */
  static void updateAll(Context context) {
    AppWidgetManager manager = AppWidgetManager.getInstance(context);
    int[] ids = manager.getAppWidgetIds(new ComponentName(context, ShiftWidgetProvider.class));
    if (ids == null || ids.length == 0) return;
    RemoteViews views = buildViews(context);
    for (int id : ids) {
      manager.updateAppWidget(id, views);
    }
    scheduleNextRefresh(context);
  }

  private static PendingIntent refreshIntent(Context context) {
    Intent intent = new Intent(context, ShiftWidgetProvider.class);
    intent.setAction(ACTION_REFRESH);
    return PendingIntent.getBroadcast(
        context, 7101, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
  }

  /** Bir sonraki nöbet başlangıcında, bitişinde ya da gece yarısında yeniden çizer (yaklaşık). */
  private static void scheduleNextRefresh(Context context) {
    AlarmManager alarm = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
    if (alarm == null) return;
    long now = System.currentTimeMillis();

    Calendar midnight = Calendar.getInstance();
    midnight.add(Calendar.DAY_OF_YEAR, 1);
    midnight.set(Calendar.HOUR_OF_DAY, 0);
    midnight.set(Calendar.MINUTE, 1);
    midnight.set(Calendar.SECOND, 0);
    midnight.set(Calendar.MILLISECOND, 0);
    long next = midnight.getTimeInMillis();

    for (DayEntry e : readEntries(context)) {
      if (e.startMs > now && e.startMs < next) next = e.startMs;
      if (e.endMs > now && e.endMs < next) next = e.endMs;
    }
    alarm.set(AlarmManager.RTC, next + 30_000L, refreshIntent(context));
  }

  private static java.util.List<DayEntry> readEntries(Context context) {
    java.util.List<DayEntry> list = new java.util.ArrayList<>();
    SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    String raw = prefs.getString(PREFS_KEY_PAYLOAD, null);
    if (raw == null || raw.isEmpty()) return list;
    try {
      JSONObject root = new JSONObject(raw);
      JSONArray days = root.optJSONArray("days");
      if (days == null) return list;
      for (int i = 0; i < days.length(); i++) {
        JSONObject d = days.optJSONObject(i);
        if (d == null) continue;
        DayEntry e = new DayEntry();
        e.date = d.optString("d", "");
        e.kind = d.optString("k", "off");
        e.label = d.optString("l", "");
        e.startMs = d.optLong("s", 0L);
        e.endMs = d.optLong("e", 0L);
        list.add(e);
      }
    } catch (Exception ignored) {
      // Bozuk kayıt: widget boş durumu gösterir.
    }
    return list;
  }

  private static String isoOf(Calendar c) {
    SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
    return f.format(c.getTime());
  }

  private static String hhmm(long ms) {
    SimpleDateFormat f = new SimpleDateFormat("HH:mm", Locale.US);
    return f.format(new Date(ms));
  }

  private static int colorFor(String kind) {
    switch (kind) {
      case "day":
        return COLOR_DAY;
      case "night":
        return COLOR_NIGHT;
      case "full":
        return COLOR_FULL;
      case "leave":
        return COLOR_LEAVE;
      default:
        return COLOR_OFF;
    }
  }

  private static String codeFor(DayEntry e) {
    if (e == null) return "·";
    switch (e.kind) {
      case "day":
        return "S";
      case "night":
        return "G";
      case "full":
        return "24";
      case "leave":
        return "İz";
      default:
        return "—";
    }
  }

  private static boolean isShift(DayEntry e) {
    return e != null && ("day".equals(e.kind) || "night".equals(e.kind) || "full".equals(e.kind));
  }

  static RemoteViews buildViews(Context context) {
    RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_shift);

    Intent open = new Intent(context, MainActivity.class);
    open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
    PendingIntent openPending = PendingIntent.getActivity(
        context, 7102, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    views.setOnClickPendingIntent(R.id.widget_root, openPending);

    Calendar today = Calendar.getInstance();
    String todayIso = isoOf(today);
    views.setTextViewText(
        R.id.widget_date,
        DAY_LONG[today.get(Calendar.DAY_OF_WEEK) - 1].substring(0, 3) + " "
            + today.get(Calendar.DAY_OF_MONTH) + " " + MONTHS[today.get(Calendar.MONTH)]);

    java.util.List<DayEntry> entries = readEntries(context);
    java.util.Map<String, DayEntry> byDate = new java.util.HashMap<>();
    for (DayEntry e : entries) byDate.put(e.date, e);

    long now = System.currentTimeMillis();

    if (entries.isEmpty()) {
      views.setTextViewText(R.id.widget_title, "Nöbet bilgisi yok");
      views.setTextColor(R.id.widget_title, COLOR_TEXT);
      views.setTextViewText(R.id.widget_subtitle, "Uygulamayı bir kez açman yeterli");
      views.setTextViewText(R.id.widget_next, "");
    } else {
      DayEntry active = null;
      for (DayEntry e : entries) {
        if (isShift(e) && e.startMs <= now && now < e.endMs) {
          active = e;
          break;
        }
      }
      DayEntry todayEntry = byDate.get(todayIso);
      DayEntry next = null;
      for (DayEntry e : entries) {
        if (isShift(e) && e.startMs > now && (next == null || e.startMs < next.startMs)) next = e;
      }

      if (active != null) {
        views.setTextViewText(R.id.widget_title, active.label + " nöbetindesin");
        views.setTextColor(R.id.widget_title, colorFor(active.kind));
        views.setTextViewText(R.id.widget_subtitle, "Bitiş " + hhmm(active.endMs));
      } else if (todayEntry != null && isShift(todayEntry) && todayEntry.startMs > now) {
        views.setTextViewText(R.id.widget_title, "Bugün " + todayEntry.label.toLowerCase(new Locale("tr", "TR")) + " nöbeti");
        views.setTextColor(R.id.widget_title, colorFor(todayEntry.kind));
        views.setTextViewText(R.id.widget_subtitle, "Başlangıç " + hhmm(todayEntry.startMs));
      } else if (todayEntry != null && "leave".equals(todayEntry.kind)) {
        boolean isReport = todayEntry.label.toLowerCase(new Locale("tr", "TR")).startsWith("rapor");
        views.setTextViewText(R.id.widget_title, isReport ? "Bugün raporlusun" : "Bugün izinlisin");
        views.setTextColor(R.id.widget_title, COLOR_LEAVE);
        views.setTextViewText(R.id.widget_subtitle, "İyi dinlenmeler");
      } else {
        views.setTextViewText(R.id.widget_title, "Bugün boştasın");
        views.setTextColor(R.id.widget_title, COLOR_TEXT);
        views.setTextViewText(R.id.widget_subtitle, "Nöbet yok");
      }

      if (next != null && (active == null || next.startMs != active.startMs)) {
        Calendar nc = Calendar.getInstance();
        nc.setTimeInMillis(next.startMs);
        Calendar tomorrow = Calendar.getInstance();
        tomorrow.add(Calendar.DAY_OF_YEAR, 1);
        String when;
        if (isoOf(nc).equals(todayIso)) {
          when = "Bugün";
        } else if (isoOf(nc).equals(isoOf(tomorrow))) {
          when = "Yarın";
        } else {
          when = DAY_LONG[nc.get(Calendar.DAY_OF_WEEK) - 1];
        }
        views.setTextViewText(R.id.widget_next, "Sıradaki: " + when + " " + next.label + " " + hhmm(next.startMs));
      } else {
        views.setTextViewText(R.id.widget_next, "");
      }
    }

    // Pazartesiden pazara sabit hafta şeridi
    Calendar monday = Calendar.getInstance();
    int dow = monday.get(Calendar.DAY_OF_WEEK); // Pazar = 1
    int back = (dow + 5) % 7;
    monday.add(Calendar.DAY_OF_YEAR, -back);
    for (int i = 0; i < 7; i++) {
      Calendar c = (Calendar) monday.clone();
      c.add(Calendar.DAY_OF_YEAR, i);
      String iso = isoOf(c);
      DayEntry e = byDate.get(iso);
      boolean isToday = iso.equals(todayIso);
      views.setTextViewText(CELL_DAY_IDS[i], DAY_SHORT[i]);
      views.setTextColor(CELL_DAY_IDS[i], isToday ? COLOR_ACCENT : COLOR_MUTED);
      views.setTextViewText(CELL_CODE_IDS[i], codeFor(e));
      views.setTextColor(CELL_CODE_IDS[i], e == null ? COLOR_OFF : colorFor(e.kind));
    }

    return views;
  }
}
