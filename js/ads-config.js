// AdMob ayarları. Yalnız Android uygulamasında (Capacitor) gerçek reklam gösterilir;
// web sürümünde temsili reklam ekranı kullanılır.
// Kimlikleri AdMob panelinden (Uygulamalar › Reklam birimleri) kopyala.
// Boş bırakılan birimler için Google'ın TEST reklamları gösterilir.
const AD_CONFIG = {
  rewarded: 'ca-app-pub-7675764460364294/1053737887', // Ödüllü reklam birimi
  rewardedFormat: 'rewardedInterstitial', // Birimin türü: 'rewarded' (Ödüllü) ya da 'rewardedInterstitial' (Ödüllü geçiş)
  // YENİ "Ödüllü" (Rewarded) birim — ANDROID. AdMob'da Android uygulamasına "Ödüllü" biçimli yeni birim oluştur
  // ve kimliğini (ca-app-pub-.../...) buraya yapıştır. Doluyken Android'de bu birim 'rewarded' biçimiyle kullanılır
  // (Unity Ads vb. ağlar da teklif verir); yüklenemezse yukarıdaki eski birime düşer. Boşken eski davranış aynen sürer.
  rewardedUnit: 'ca-app-pub-7675764460364294/6020898573', // AndroidOdulluV2 (Ödüllü)
  interstitial: 'ca-app-pub-7675764460364294/9140416356', // Android geçiş reklamı birimi
  testing: false,          // true: Google'ın test reklamları (geliştirme sırasında)
  interstitialEvery: 0,    // Maç sonu geçiş reklamı kapalı (0); yerine sezonda en fazla 2 kez gösterilir:
  interstitialAt: { seasonStart: true, midSeason: true, firstSeason: false }, // sezon başı, sezon ortası; kariyerin ilk sezonunda hiç
  interstitialGapSec: 180, // İki geçiş reklamı arasında en az kaç saniye
  energyReward: 25,        // "Reklam izle, enerji kazan" ödülü (haftada bir)
  // iPhone (App Store) için ayrı AdMob birimleri. Boşken iOS'ta test reklamları gösterilir.
  ios: {
    rewarded: 'ca-app-pub-7675764460364294/5931404906', // Ödüllü geçiş
    rewardedFormat: 'rewardedInterstitial',
    // YENİ "Ödüllü" (Rewarded) birim — iOS. AdMob'da iOS uygulamasına "Ödüllü" biçimli yeni birim oluştur ve
    // kimliğini buraya yapıştır. Boşken iOS'ta eski Ödüllü geçiş birimi aynen kullanılır.
    rewardedUnit: 'ca-app-pub-7675764460364294/9744521164', // IosOdulluV2 (Ödüllü)
    interstitial: 'ca-app-pub-7675764460364294/5663669377', // Geçiş
  },
};
