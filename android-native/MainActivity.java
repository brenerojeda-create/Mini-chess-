package com.gardner5x5.chess;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(FairyStockfishPlugin.class);
        registerPlugin(JumboEnginePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
