package com.ardabagce.starfoot;

import android.app.Application;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.lang.reflect.Method;

// Google Play Aile politikası (karma kitle): Meta SDK'sı manifestte otomatik olay kaydı ve reklam kimliği
// toplama KAPALI başlar. Yaş ekranında (js/agegate.js) yaşı büyük olduğu anlaşılan oyuncuda JS bu eklentiyi
// çağırır: Meta SDK'sının otomatik olay kaydı ve reklam kimliği açılır, uygulama açılışı kaydedilir.
// Meta SDK'sı derlemede yoksa (META_APP_ID boş) yansıtma ile çağrıldığı için hiçbir şey yapmadan döner.
@CapacitorPlugin(name = "StarfootPrivacy")
public class StarfootPrivacyPlugin extends Plugin {
    @PluginMethod
    public void adult(PluginCall call) {
        try {
            Class<?> sdk = Class.forName("com.facebook.FacebookSdk");
            Method auto = sdk.getMethod("setAutoLogAppEventsEnabled", boolean.class);
            auto.invoke(null, true);
            Method adid = sdk.getMethod("setAdvertiserIDCollectionEnabled", boolean.class);
            adid.invoke(null, true);
            if (getActivity() != null) {
                Application app = getActivity().getApplication();
                Class<?> logger = Class.forName("com.facebook.appevents.AppEventsLogger");
                Method activate = logger.getMethod("activateApp", Application.class);
                activate.invoke(null, app);
            }
        } catch (Throwable ignored) {
            // Meta SDK yok ya da başlatılmadı: oyun akışı etkilenmez
        }
        call.resolve();
    }
}
