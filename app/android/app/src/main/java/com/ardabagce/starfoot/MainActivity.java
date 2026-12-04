package com.ardabagce.starfoot;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // yerel eklentiler super.onCreate'ten önce kaydedilmeli
        registerPlugin(StarfootReviewPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
