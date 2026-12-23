package com.tufanuysal.vardiya112;

import android.content.Context;
import android.content.SharedPreferences;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONObject;

/**
 * Uygulamadan ana ekran widget'ına nöbet verisi aktarır.
 * update({ payload }) kaydı saklar ve widget'ları yeniden çizer; clear() siler.
 */
@CapacitorPlugin(name = "VardiyaWidget")
public class VardiyaWidgetPlugin extends Plugin {

  private static final int MAX_PAYLOAD_CHARS = 64 * 1024;

  @PluginMethod
  public void update(PluginCall call) {
    String payload = call.getString("payload");
    if (payload == null || payload.isEmpty() || payload.length() > MAX_PAYLOAD_CHARS) {
      call.reject("Geçersiz widget verisi");
      return;
    }
    try {
      new JSONObject(payload);
    } catch (Exception e) {
      call.reject("Geçersiz widget verisi");
      return;
    }
    Context context = getContext();
    SharedPreferences prefs =
        context.getSharedPreferences(ShiftWidgetProvider.PREFS_NAME, Context.MODE_PRIVATE);
    prefs.edit().putString(ShiftWidgetProvider.PREFS_KEY_PAYLOAD, payload).apply();
    ShiftWidgetProvider.updateAll(context);
    JSObject ret = new JSObject();
    ret.put("ok", true);
    call.resolve(ret);
  }

  @PluginMethod
  public void clear(PluginCall call) {
    Context context = getContext();
    context
        .getSharedPreferences(ShiftWidgetProvider.PREFS_NAME, Context.MODE_PRIVATE)
        .edit()
        .remove(ShiftWidgetProvider.PREFS_KEY_PAYLOAD)
        .apply();
    ShiftWidgetProvider.updateAll(context);
    JSObject ret = new JSObject();
    ret.put("ok", true);
    call.resolve(ret);
  }
}
