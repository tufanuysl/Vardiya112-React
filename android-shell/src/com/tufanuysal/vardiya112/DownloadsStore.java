package com.tufanuysal.vardiya112;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.net.Uri;
import android.provider.MediaStore;

import java.io.IOException;
import java.io.OutputStream;

/** Android 10 ve üstünde izin istemeden İndirilenler klasörüne kaydeder. */
final class DownloadsStore {
    private DownloadsStore() {}

    static void save(Context context, String name, String mimeType, byte[] data) throws IOException {
        ContentResolver resolver = context.getContentResolver();
        ContentValues values = new ContentValues();
        values.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
        values.put(MediaStore.MediaColumns.MIME_TYPE, mimeType);
        values.put(MediaStore.MediaColumns.IS_PENDING, 1);
        Uri uri;
        try {
            uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
        } catch (RuntimeException e) {
            throw new IOException(e);
        }
        if (uri == null) throw new IOException("Kayıt açılamadı");
        OutputStream out = resolver.openOutputStream(uri);
        if (out == null) throw new IOException("Kayıt açılamadı");
        try {
            out.write(data);
        } finally {
            out.close();
        }
        values.clear();
        values.put(MediaStore.MediaColumns.IS_PENDING, 0);
        resolver.update(uri, values, null, null);
    }
}
