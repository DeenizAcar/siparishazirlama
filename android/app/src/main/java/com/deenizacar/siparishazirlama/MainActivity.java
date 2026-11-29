package com.deenizacar.siparishazirlama;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(CariSecPlugin.class);
        registerPlugin(KaynakPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
