package com.ardabagce.starfoot;

import android.app.Activity;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.play.core.review.ReviewInfo;
import com.google.android.play.core.review.ReviewManager;
import com.google.android.play.core.review.ReviewManagerFactory;

// Google Play'in uygulama içi "Bu oyunu değerlendir" penceresi (JS: Capacitor.registerPlugin('StarfootReview').request()).
// Gösterilip gösterilmeyeceğine Google karar verir (kota); hata olsa da oyun akışı hiç durmaz.
@CapacitorPlugin(name = "StarfootReview")
public class StarfootReviewPlugin extends Plugin {
    @PluginMethod
    public void request(PluginCall call) {
        final Activity act = getActivity();
        if (act == null) { call.resolve(); return; }
        try {
            final ReviewManager manager = ReviewManagerFactory.create(act);
            manager.requestReviewFlow().addOnCompleteListener(task -> {
                if (!task.isSuccessful()) { call.resolve(); return; }
                try {
                    ReviewInfo info = task.getResult();
                    manager.launchReviewFlow(act, info).addOnCompleteListener(t -> call.resolve());
                } catch (Exception e) { call.resolve(); }
            });
        } catch (Exception e) {
            call.resolve();
        }
    }
}
