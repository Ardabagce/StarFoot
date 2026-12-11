package com.ardabagce.starfoot;

import android.content.res.Configuration;
import android.graphics.Color;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Window;
import androidx.activity.EdgeToEdge;
import androidx.activity.SystemBarStyle;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // yerel eklentiler super.onCreate'ten önce kaydedilmeli
        registerPlugin(StarfootReviewPlugin.class);
        registerPlugin(StarfootPrivacyPlugin.class);
        super.onCreate(savedInstanceState);
        // Kenardan kenara (edge-to-edge) görünüm: Android 15+ (targetSdk 35+) zaten zorunlu kılıyor;
        // eski sürümlerde de aynı düzen olsun diye AndroidX ile açılır (uygulama kodu eski
        // setStatusBarColor/setNavigationBarColor çağrılarını kullanmaz). Çubuklar saydam, simgeler açık renk.
        // Kenar boşlukları Capacitor'ın SystemBars eklentisinde WindowInsets ile çözülür:
        // WebView 140+ ise env(safe-area-inset-*) web'e geçer, eski WebView'de içerik çubukların altına itilir.
        // super.onCreate'ten SONRA çağrılır: pencere düzeni Capacitor'ın teması ve içeriğiyle kurulmuş olur.
        try {
            EdgeToEdge.enable(this, SystemBarStyle.dark(Color.TRANSPARENT), SystemBarStyle.dark(Color.TRANSPARENT));
        } catch (Throwable ignored) {
            // olmazsa varsayılan görünüm kalır
        }
        // SystemBars eklentisi açılışta simge rengini telefonun açık/koyu temasına göre ayarlıyor (ana iş
        // parçacığına sıraya koyarak). Oyun her zaman koyu olduğu için ondan SONRA açık simgeye çekilir.
        new Handler(Looper.getMainLooper()).post(this::lightSystemBarIcons);
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        // tema/yön değişince SystemBars simgeleri yeniden ayarlıyor: koyu arka plan için açık simgeye geri al
        lightSystemBarIcons();
    }

    private void lightSystemBarIcons() {
        try {
            Window window = getWindow();
            WindowInsetsControllerCompat c = WindowCompat.getInsetsController(window, window.getDecorView());
            c.setAppearanceLightStatusBars(false);
            c.setAppearanceLightNavigationBars(false);
        } catch (Throwable ignored) {
            // yok
        }
    }
}
