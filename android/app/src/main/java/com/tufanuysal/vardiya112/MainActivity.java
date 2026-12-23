package com.tufanuysal.vardiya112;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
  @Override
  public void onCreate(Bundle savedInstanceState) {
    registerPlugin(VardiyaAppUpdatePlugin.class);
    registerPlugin(VardiyaWidgetPlugin.class);
    super.onCreate(savedInstanceState);
  }
}
