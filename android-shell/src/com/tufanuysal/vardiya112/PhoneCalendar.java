package com.tufanuysal.vardiya112;

import android.content.ContentProviderOperation;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Context;
import android.content.OperationApplicationException;
import android.database.Cursor;
import android.net.Uri;
import android.os.RemoteException;
import android.provider.CalendarContract;
import android.provider.CalendarContract.Calendars;
import android.provider.CalendarContract.Events;
import android.provider.CalendarContract.Reminders;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.TimeZone;

/**
 * Nöbetleri telefonun takvimine yazar. Yalnız telefonda duran (Google hesabına gitmeyen) ayrı bir
 * "Vardiya 112" takvimi kullanır; kişinin öteki etkinliklerini okumaz ve değiştirmez.
 */
final class PhoneCalendar {
    private static final String ACCOUNT = "Vardiya 112";
    private static final int COLOR = 0xFFE11D48;

    private PhoneCalendar() {
    }

    private static Uri asSyncAdapter(Uri uri) {
        return uri.buildUpon()
                .appendQueryParameter(CalendarContract.CALLER_IS_SYNCADAPTER, "true")
                .appendQueryParameter(Calendars.ACCOUNT_NAME, ACCOUNT)
                .appendQueryParameter(Calendars.ACCOUNT_TYPE, CalendarContract.ACCOUNT_TYPE_LOCAL)
                .build();
    }

    private static long findCalendar(ContentResolver resolver) {
        Cursor cursor = resolver.query(Calendars.CONTENT_URI, new String[] {Calendars._ID},
                Calendars.ACCOUNT_NAME + "=? AND " + Calendars.ACCOUNT_TYPE + "=?",
                new String[] {ACCOUNT, CalendarContract.ACCOUNT_TYPE_LOCAL}, null);
        if (cursor == null) return -1;
        try {
            return cursor.moveToFirst() ? cursor.getLong(0) : -1;
        } finally {
            cursor.close();
        }
    }

    private static long createCalendar(ContentResolver resolver) {
        ContentValues values = new ContentValues();
        values.put(Calendars.ACCOUNT_NAME, ACCOUNT);
        values.put(Calendars.ACCOUNT_TYPE, CalendarContract.ACCOUNT_TYPE_LOCAL);
        values.put(Calendars.NAME, "vardiya112");
        values.put(Calendars.CALENDAR_DISPLAY_NAME, "Vardiya 112 nöbetlerim");
        values.put(Calendars.CALENDAR_COLOR, COLOR);
        values.put(Calendars.CALENDAR_ACCESS_LEVEL, Calendars.CAL_ACCESS_OWNER);
        values.put(Calendars.OWNER_ACCOUNT, ACCOUNT);
        values.put(Calendars.CALENDAR_TIME_ZONE, TimeZone.getDefault().getID());
        values.put(Calendars.VISIBLE, 1);
        values.put(Calendars.SYNC_EVENTS, 1);
        Uri created = resolver.insert(asSyncAdapter(Calendars.CONTENT_URI), values);
        return created == null ? -1 : ContentUris.parseId(created);
    }

    /**
     * [from, to) aralığında aynı kapsamın (kendi nöbetlerim, bir grup, tüm gruplar) eski kayıtlarını
     * siler, yenilerini yazar. Aynı ay iki kez eklenirse kayıtlar çoğalmaz. Yazılan nöbet sayısını, takvim açılamazsa -1 döner.
     */
    static int replaceRange(Context context, String scope, long from, long to, JSONArray items)
            throws JSONException, RemoteException, OperationApplicationException {
        ContentResolver resolver = context.getContentResolver();
        long calendarId = findCalendar(resolver);
        if (calendarId < 0) calendarId = createCalendar(resolver);
        if (calendarId < 0) return -1;

        Uri events = asSyncAdapter(Events.CONTENT_URI);
        Uri reminders = asSyncAdapter(Reminders.CONTENT_URI);
        String zone = TimeZone.getDefault().getID();
        ArrayList<ContentProviderOperation> batch = new ArrayList<ContentProviderOperation>();
        batch.add(ContentProviderOperation.newDelete(events)
                .withSelection(Events.CALENDAR_ID + "=? AND " + Events.DTSTART + ">=? AND "
                                + Events.DTSTART + "<? AND " + Events.SYNC_DATA1 + "=?",
                        new String[] {String.valueOf(calendarId), String.valueOf(from), String.valueOf(to),
                                scope})
                .build());
        for (int i = 0; i < items.length(); i++) {
            JSONObject item = items.getJSONObject(i);
            int eventIndex = batch.size();
            batch.add(ContentProviderOperation.newInsert(events)
                    .withValue(Events.CALENDAR_ID, calendarId)
                    .withValue(Events.TITLE, item.getString("title"))
                    .withValue(Events.DESCRIPTION, item.optString("description", ""))
                    .withValue(Events.DTSTART, item.getLong("start"))
                    .withValue(Events.DTEND, item.getLong("end"))
                    .withValue(Events.EVENT_TIMEZONE, zone)
                    .withValue(Events.HAS_ALARM, 1)
                    .withValue(Events.SYNC_DATA1, scope)
                    .build());
            batch.add(ContentProviderOperation.newInsert(reminders)
                    .withValueBackReference(Reminders.EVENT_ID, eventIndex)
                    .withValue(Reminders.MINUTES, item.optInt("reminderMinutes", 60))
                    .withValue(Reminders.METHOD, Reminders.METHOD_ALERT)
                    .build());
        }
        resolver.applyBatch(CalendarContract.AUTHORITY, batch);
        return items.length();
    }

    /** Uygulamanın eklediği takvimi bütün nöbetleriyle siler. */
    static boolean removeAll(Context context) {
        ContentResolver resolver = context.getContentResolver();
        long calendarId = findCalendar(resolver);
        if (calendarId < 0) return true;
        Uri calendar = asSyncAdapter(ContentUris.withAppendedId(Calendars.CONTENT_URI, calendarId));
        return resolver.delete(calendar, null, null) > 0;
    }
}
