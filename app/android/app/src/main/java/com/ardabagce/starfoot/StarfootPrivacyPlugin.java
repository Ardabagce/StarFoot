package com.ardabagce.starfoot;

import android.app.Application;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Bundle;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.lang.reflect.Method;
import java.math.BigDecimal;
import java.util.Currency;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

// Google Play Aile politikası (karma kitle): Meta SDK'sı manifestte otomatik olay kaydı ve reklam kimliği
// toplama KAPALI başlar. Yaş ekranında (js/agegate.js) yaşı büyük olduğu anlaşılan oyuncuda JS adult()'u
// çağırır: reklam kimliği açılır, uygulama açılışı (kurulum dahil) kaydedilir ve oyuncu "yetişkin" diye
// işaretlenir. Yaşı küçük oyuncuda adult() hiç çağrılmaz; işaret olmadığı için purchase() da hiçbir şey göndermez.
//
// Satın almalar Meta'ya purchase() ile elle gönderilir (RevenueCat satın alma başarısında, js/premium.js).
// Otomatik satın alma kaydı kapalı tutulur (setAutoLogAppEventsEnabled(false)): uygulama açıldıktan sonra
// açılan otomatik kayıt satışları ancak sonraki ekrana dönüşte ve Meta'nın sunucu ayarına bağlı yakalıyordu;
// ikisi birden açık olsa aynı satış iki kez gidebilirdi. Aynı işlem numarası bir kez gönderilir.
// Meta SDK'sı derlemede yoksa (META_APP_ID boş) yansıtma ile çağrıldığı için hiçbir şey yapmadan döner.
@CapacitorPlugin(name = "StarfootPrivacy")
public class StarfootPrivacyPlugin extends Plugin {
    private static final String PREFS = "starfoot_meta";
    private static final String ADULT = "adult";
    private static final String SENT = "sent_tx";

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    @PluginMethod
    public void adult(PluginCall call) {
        try {
            prefs().edit().putBoolean(ADULT, true).apply();
        } catch (Throwable ignored) {
            // kayıt yazılamadı: purchase() göndermez (temkinli taraf)
        }
        try {
            Class<?> sdk = Class.forName("com.facebook.FacebookSdk");
            // otomatik olay kaydı kapalı kalır (önceki sürümler açıyordu; ayar cihazda saklandığı için açıkça kapatılır)
            Method auto = sdk.getMethod("setAutoLogAppEventsEnabled", boolean.class);
            auto.invoke(null, false);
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

    // Satın alma: { amount, currency, tx, item }. Yalnız yetişkin işaretli oyuncuda ve her işlem numarası için bir kez.
    @PluginMethod
    public void purchase(PluginCall call) {
        boolean sent = false;
        try {
            SharedPreferences sp = prefs();
            Double amount = call.getDouble("amount");
            String cur = call.getString("currency", "");
            String tx = call.getString("tx", "");
            String item = call.getString("item", "");
            Set<String> done = new HashSet<>(sp.getStringSet(SENT, new HashSet<String>()));
            boolean ok = sp.getBoolean(ADULT, false) && amount != null && amount > 0
                    && cur != null && cur.length() == 3 && (tx.isEmpty() || !done.contains(tx));
            if (ok) {
                Class<?> logger = Class.forName("com.facebook.appevents.AppEventsLogger");
                Object lg = logger.getMethod("newLogger", Context.class).invoke(null, getContext());
                Bundle b = new Bundle();
                if (!tx.isEmpty()) b.putString("fb_order_id", tx);
                if (!item.isEmpty()) {
                    b.putString("fb_content_id", item);
                    b.putString("fb_content_type", "product");
                }
                logger.getMethod("logPurchase", BigDecimal.class, Currency.class, Bundle.class)
                        .invoke(lg, BigDecimal.valueOf(amount), Currency.getInstance(cur.toUpperCase(Locale.ROOT)), b);
                sent = true;
                if (!tx.isEmpty()) {
                    if (done.size() > 200) done.clear();
                    done.add(tx);
                    sp.edit().putStringSet(SENT, done).apply();
                }
            }
        } catch (Throwable ignored) {
            // Meta SDK yok, para birimi geçersiz vb.: satın alma akışı etkilenmez
        }
        JSObject ret = new JSObject();
        ret.put("sent", sent);
        call.resolve(ret);
    }
}
