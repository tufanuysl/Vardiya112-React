package com.tufanuysal.vardiya112;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;

/**
 * Uygulamanın hazırladığı dosyaları (takvim, görsel, PDF, kamera fotoğrafı) başka
 * uygulamalara tek kullanımlık izinle açar. Yalnız önbellekteki "shared" klasörünü sunar.
 */
public class ShellFileProvider extends ContentProvider {
    static final String AUTHORITY = "com.tufanuysal.vardiya112.files";
    private static final String DIR = "shared";
    private static final long KEEP_MS = 24L * 60 * 60 * 1000;

    static File sharedDir(Context context) {
        File dir = new File(context.getCacheDir(), DIR);
        if (!dir.exists()) dir.mkdirs();
        return dir;
    }

    static String safeName(String name) {
        String clean = name == null ? "" : name.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_").trim();
        while (clean.startsWith(".")) clean = clean.substring(1);
        if (clean.isEmpty()) clean = "vardiya112";
        return clean.length() > 120 ? clean.substring(clean.length() - 120) : clean;
    }

    static File write(Context context, String name, byte[] data) throws IOException {
        File dir = new File(sharedDir(context), Long.toString(System.currentTimeMillis()));
        dir.mkdirs();
        File file = new File(dir, safeName(name));
        FileOutputStream out = new FileOutputStream(file);
        try {
            out.write(data);
        } finally {
            out.close();
        }
        return file;
    }

    static Uri uriFor(Context context, File file) {
        String rel = file.getAbsolutePath().substring(sharedDir(context).getAbsolutePath().length() + 1);
        Uri.Builder builder = new Uri.Builder().scheme("content").authority(AUTHORITY);
        for (String part : rel.split("/")) builder.appendPath(part);
        return builder.build();
    }

    /** Bir günden eski paylaşım dosyalarını siler. */
    static void cleanUp(Context context) {
        File[] entries = sharedDir(context).listFiles();
        if (entries == null) return;
        long limit = System.currentTimeMillis() - KEEP_MS;
        for (File entry : entries) {
            if (entry.lastModified() > limit) continue;
            File[] children = entry.listFiles();
            if (children != null) for (File child : children) child.delete();
            entry.delete();
        }
    }

    private File resolve(Uri uri) throws FileNotFoundException {
        try {
            File root = sharedDir(getContext()).getCanonicalFile();
            File file = new File(root, uri.getPath()).getCanonicalFile();
            if (!file.getPath().startsWith(root.getPath() + File.separator)) {
                throw new FileNotFoundException("Dosya bulunamadı");
            }
            return file;
        } catch (IOException e) {
            throw new FileNotFoundException("Dosya bulunamadı");
        }
    }

    @Override
    public boolean onCreate() {
        return true;
    }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        return ParcelFileDescriptor.open(resolve(uri), ParcelFileDescriptor.parseMode(mode));
    }

    @Override
    public Cursor query(Uri uri, String[] projection, String selection, String[] args, String sort) {
        String[] columns = projection != null
                ? projection
                : new String[] {OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE};
        MatrixCursor cursor = new MatrixCursor(columns, 1);
        try {
            File file = resolve(uri);
            Object[] row = new Object[columns.length];
            for (int i = 0; i < columns.length; i++) {
                if (OpenableColumns.DISPLAY_NAME.equals(columns[i])) row[i] = file.getName();
                else if (OpenableColumns.SIZE.equals(columns[i])) row[i] = file.length();
            }
            cursor.addRow(row);
        } catch (FileNotFoundException e) {
            // Boş sonuç döner.
        }
        return cursor;
    }

    @Override
    public String getType(Uri uri) {
        String name = uri.getLastPathSegment();
        String lower = name == null ? "" : name.toLowerCase(java.util.Locale.ROOT);
        if (lower.endsWith(".ics")) return "text/calendar";
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        if (lower.endsWith(".webp")) return "image/webp";
        if (lower.endsWith(".pdf")) return "application/pdf";
        if (lower.endsWith(".json")) return "application/json";
        if (lower.endsWith(".csv")) return "text/csv";
        if (lower.endsWith(".txt")) return "text/plain";
        if (lower.endsWith(".xlsx")) return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
        return "application/octet-stream";
    }

    @Override
    public Uri insert(Uri uri, ContentValues values) {
        throw new UnsupportedOperationException();
    }

    @Override
    public int delete(Uri uri, String selection, String[] args) {
        throw new UnsupportedOperationException();
    }

    @Override
    public int update(Uri uri, ContentValues values, String selection, String[] args) {
        throw new UnsupportedOperationException();
    }
}
