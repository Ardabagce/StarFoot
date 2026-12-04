# StarFoot R8 kuralları (yalnız release derlemesi; debug APK'da R8 çalışmaz).
#
# İlke: KÜÇÜLT ama ADLARI DEĞİŞTİRME ve OPTİMİZE ETME.
#  - Kullanılmayan kod/kaynak atılır (uygulama küçülür, açılış hızlanır).
#  - Sınıf/metot adları aynı kalır (-dontobfuscate): Capacitor, reklam arabuluculuğu (mediation) ve
#    satın alma SDK'ları sınıfları ADIYLA (reflection) yükler; ad değişirse bunlar sessizce bozulur.
#    Ayrıca Play Console çökme raporları eşleme (mapping) dosyası olmadan da okunur kalır.
#  - Optimizasyon kapalı: build.gradle'daki proguard-android.txt zaten -dontoptimize içerir.
#
# !!! UYARI: R8 açık bir sürüm Play'e çıkmadan önce GERÇEK CİHAZDA şunlar denenmeli:
#     reklamlar (ödüllü, geçiş, AdMob + Unity + Liftoff/Vungle), satın alma + geri yükleme (RevenueCat),
#     bildirimler, paylaşım, dosya kaydetme, Firebase olayları.

-dontobfuscate
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod,Exceptions,SourceFile,LineNumberTable

# ---------- WebView JS köprüsü (Capacitor MessageHandler.postMessage vb.) ----------
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# ---------- Capacitor çekirdeği ve eklentileri ----------
# Eklentiler assets/capacitor.plugins.json'daki sınıf adıyla yüklenir, metotları @PluginMethod ile bulunur.
-keep class com.getcapacitor.** { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin public class * { *; }
-keep public class * extends com.getcapacitor.Plugin { *; }
# Capacitor resmi eklentileri (App, Filesystem, Haptics, LocalNotifications, Share)
-keep class com.capacitorjs.plugins.** { *; }
# Filesystem eklentisinin kütüphanesi
-keep class io.ionic.libs.** { *; }
# AdMob eklentisi (@capacitor-community/admob): com.getcapacitor.community.admob.** (yukarıdaki com.getcapacitor.** kapsar)
# Firebase Analytics eklentisi (@capacitor-firebase/analytics)
-keep class io.capawesome.capacitorjs.plugins.** { *; }
# Cordova katmanı (Capacitor ile gelir)
-keep class org.apache.cordova.** { *; }
-keep public class * extends org.apache.cordova.CordovaPlugin { *; }

# ---------- Uygulamanın kendi sınıfları ----------
-keep class com.ardabagce.starfoot.** { *; }

# ---------- Satın alma: RevenueCat + Google Play Billing ----------
-keep class com.revenuecat.** { *; }
-keep class com.android.billingclient.** { *; }
-keep class com.android.vending.billing.** { *; }

# ---------- Reklam: Google Mobile Ads (AdMob), UMP onay formu ----------
-keep class com.google.android.gms.ads.** { *; }
-keep class com.google.android.ump.** { *; }
# Arabuluculuk adaptörleri AdMob sunucusundan gelen sınıf ADIYLA yüklenir (ör. com.google.ads.mediation.unity.UnityMediationAdapter)
-keep class com.google.ads.mediation.** { *; }
-keep class * implements com.google.android.gms.ads.mediation.Adapter { *; }
-keep class * extends com.google.android.gms.ads.mediation.rtb.RtbAdapter { *; }
# Unity Ads (sunucu iletişimi protobuf-lite: alanlar adıyla okunur)
-keep class com.unity3d.** { *; }
-keep class gatewayprotocol.** { *; }
-keep class com.google.protobuf.** { *; }
-keepclassmembers class * extends com.google.protobuf.GeneratedMessageLite { *; }
# Liftoff Monetize (Vungle)
-keep class com.vungle.** { *; }
# Open Measurement (reklam görünürlük ölçümü; Vungle/AdMob kullanır)
-keep class com.iab.omid.** { *; }

# ---------- Firebase Analytics ----------
-keep class com.google.firebase.analytics.** { *; }
-keep class * implements com.google.firebase.components.ComponentRegistrar { *; }

# ---------- Meta (Facebook) SDK: yalnız derlemeye eklendiğinde (META_APP_ID) ----------
-keep class com.facebook.** { *; }

# ---------- Genel güvenlik ----------
-keepclassmembers class * implements java.io.Serializable {
    static final long serialVersionUID;
    private static final java.io.ObjectStreamField[] serialPersistentFields;
    private void writeObject(java.io.ObjectOutputStream);
    private void readObject(java.io.ObjectInputStream);
    java.lang.Object writeReplace();
    java.lang.Object readResolve();
}
-keep class kotlin.Metadata { *; }

# Kütüphanelerin isteğe bağlı (uygulamada olmayan) bağımlılıklarına referansları derlemeyi düşürmesin.
# Bu sınıflar R8 olmadan da uygulamada yoktur; çalışma zamanı davranışı değişmez.
-ignorewarnings
