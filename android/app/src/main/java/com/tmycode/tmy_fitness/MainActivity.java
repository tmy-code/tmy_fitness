package com.tmycode.tmy_fitness;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // In-app updater (ADR 0004): a plugin of our own, so it is registered by hand, before the bridge starts.
        registerPlugin(com.tmycode.updater.AppUpdaterPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
