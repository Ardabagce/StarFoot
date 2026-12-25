// AdMob köprüsü (Android / Capacitor). Oyundaki Ads.show() bu nesneyi kullanır.
// Web'de Capacitor yoksa hiçbir şey yapmaz ve oyun temsili reklam ekranına düşer.
(function () {
  const Cap = window.Capacitor;
  if (!Cap || !Cap.isNativePlatform || !Cap.isNativePlatform() || !Cap.Plugins || !Cap.Plugins.AdMob) return;
  const AdMob = Cap.Plugins.AdMob;
  const ios = Cap.getPlatform && Cap.getPlatform() === 'ios';
  const base = typeof AD_CONFIG !== 'undefined' ? AD_CONFIG : {};
  const cfg = Object.assign({}, base, ios ? base.ios || {} : {});
  const testing = !!cfg.testing || !cfg.rewarded;
  const rwi = cfg.rewardedFormat === 'rewardedInterstitial';
  const TEST = ios
    ? { rewarded: rwi ? 'ca-app-pub-3940256099942544/6978759866' : 'ca-app-pub-3940256099942544/1712485313', interstitial: 'ca-app-pub-3940256099942544/4411468910' }
    : { rewarded: rwi ? 'ca-app-pub-3940256099942544/5354046379' : 'ca-app-pub-3940256099942544/5224354917', interstitial: 'ca-app-pub-3940256099942544/1033173712' };
  // Test modunda Google'ın test birimleri; gerçek modda boş birim kapalıdır
  const unit = (k) => (testing ? TEST[k] : cfg[k] || '');
  // Yeni "Ödüllü" (Rewarded) birim: ads-config.js › rewardedUnit (Android) / ios.rewardedUnit (iOS).
  // Yalnız o platformun kendi alanı okunur (Android kimliği iOS'a geçmez); geçerli bir kimlik değilse yok sayılır.
  const newRw = String((ios ? (base.ios || {}).rewardedUnit : base.rewardedUnit) || '').trim();
  const hasNewRw = /^ca-app-pub-\d+\/\d+$/.test(newRw);
  const TEST_RV = ios ? 'ca-app-pub-3940256099942544/1712485313' : 'ca-app-pub-3940256099942544/5224354917';
  // Denenecek ödüllü birimler (sırayla): yeni birim doluysa önce o ('rewarded' biçimi), yüklenemezse eski birim.
  // Yeni birim boşken liste yalnız eski birimdir: davranış önceki sürümle aynıdır.
  const rwUnits = [];
  if (hasNewRw) rwUnits.push({ id: testing ? TEST_RV : newRw, rwi: false });
  if (unit('rewarded')) rwUnits.push({ id: unit('rewarded'), rwi });
  // panelden (Remote): önce "Ödüllü geçiş" birimi denensin mi (varsayılan: önce Ödüllü). Açılışta bir kez okunur.
  try { const ra = typeof Remote !== 'undefined' ? Remote.ads() : null; if (ra && ra.rwFirst === 'rwi' && rwUnits.length > 1) rwUnits.reverse(); } catch (e) { /* yok */ }
  // panelden: iki geçiş reklamı arası en az süre (oyun anında okur) ve platformda bütün reklamları kapatma anahtarı
  const gapSec = () => { try { const v = typeof AD_CONFIG !== 'undefined' ? Number(AD_CONFIG.interstitialGapSec) : NaN; return Number.isFinite(v) && v >= 0 ? v : cfg.interstitialGapSec || 0; } catch (e) { return cfg.interstitialGapSec || 0; } };
  const adsOff = () => { try { return typeof Remote !== 'undefined' && Remote.adsOff(); } catch (e) { return false; } };
  const st = { ready: false, canAds: false, privacy: false, rw: false, it: false, matches: 0, lastIt: 0, rwi, rwAt: 0, itAt: 0, showAt: 0, rwFail: 0, itFail: 0, rwN: 0, itN: 0, rwNext: 0 };
  // Reklam dolmazsa (no-fill) arka planda üst üste istek gönderilmez: art arda başarısızlıkta bekleme 30 sn → 1 → 2 → 5 → 10 dk.
  // Oyuncu reklam düğmesine dokununca bekleme beklenmez, hemen denenir.
  const BACKOFF = [30, 60, 120, 300, 600];
  const waitOf = (n) => BACKOFF[Math.min(Math.max(n, 1), BACKOFF.length) - 1] * 1000;
  // AdMob'da yüklenmiş reklam ~1 saat sonra geçersiz olur: 50 dakikadan eski reklam yeniden yüklenir
  const MAX_AGE = 50 * 60 * 1000;
  let rwP = null, itP = null; // süren yükleme (aynı anda ikinci istek gönderilmez)
  // bir reklam ekrandayken yeni reklam yüklenmez (eklenti gösterilen reklamı bozmasın); 3 dk sonra kendiliğinden düşer
  const busy = () => !!st.showAt && Date.now() - st.showAt < 180000;
  const premium = () => typeof Premium !== 'undefined' && !!Premium.active;

  // all: oyuncu dokundu, bütün birimler sırayla denenir; arka planda (all=false) her denemede tek birim, sırayla dönüşümlü
  const prepRewarded = (all) => {
    if (st.rw && Date.now() - st.rwAt > MAX_AGE) st.rw = false;
    if (!st.canAds || st.rw || busy() || !rwUnits.length) return Promise.resolve(st.rw);
    if (rwP && Date.now() - rwP.t < 60000) return rwP.p;
    const first = all ? 0 : st.rwNext % rwUnits.length, last = all ? rwUnits.length - 1 : first;
    const tryAt = (i) => {
      const u = rwUnits[i];
      const prep = u.rwi ? AdMob.prepareRewardInterstitialAd : AdMob.prepareRewardVideoAd;
      return prep.call(AdMob, { adId: u.id, isTesting: testing })
        .then(() => { st.rw = true; st.rwi = u.rwi; st.rwAt = Date.now(); st.rwN = 0; st.rwNext = 0; return true; })
        .catch(() => { if (i < last) return tryAt(i + 1); st.rwFail = Date.now(); st.rwN++; if (!all) st.rwNext = first + 1; return (st.rw = false); });
    };
    const me = { t: Date.now() };
    me.p = tryAt(first).then((r) => { if (rwP === me) rwP = null; return r; });
    rwP = me;
    return me.p;
  };
  const prepInter = () => {
    if (st.it && Date.now() - st.itAt > MAX_AGE) st.it = false;
    if (!st.canAds || st.it || busy() || !unit('interstitial')) return Promise.resolve(st.it);
    if (itP && Date.now() - itP.t < 60000) return itP.p;
    const me = { t: Date.now() };
    me.p = AdMob.prepareInterstitial({ adId: unit('interstitial'), isTesting: testing })
      .then(() => { st.it = true; st.itAt = Date.now(); st.itN = 0; return true; })
      .catch(() => { st.itFail = Date.now(); st.itN++; return (st.it = false); })
      .then((r) => { if (itP === me) itP = null; return r; });
    itP = me;
    return me.p;
  };
  const withTimeout = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(() => r(false), ms))]);

  // Reklamlar açılışta değil, gösterilmesi yakınken yüklenir (boşa yüklenen reklam gösterim oranını düşürüyordu):
  // - ödüllü: ekranda ödüllü reklam düğmesi/teklifi varken (Ana sayfa +1 hak / +enerji / sakatlık, maç primi x2,
  //   maçta "tekrar dene", Ek İş uygulaması, hediye paketi, 3D mekânda aksiyon hakkı bitince ve reklam kartı)
  // - geçiş: sezon ortası / sezon başı geçiş reklamı yaklaşırken (Game.seasonAdSoon)
  // Yüklenen reklam gösterilene ya da süresi dolana kadar saklanır. Premium'da hiç yüklenmez.
  const RW_SEL = '[data-adreward],[data-adenergy],[data-bonusx2],[data-retry="1"],[data-sl^="job:"]:not([disabled]),[data-p3="ad"],.gift';
  const wantRw = () => {
    if (document.querySelector(RW_SEL)) return true;
    try { return !!document.querySelector('[data-p3act]') && typeof Game !== 'undefined' && !!Game.state && Game.state.ap <= 0; } catch (e) { return false; }
  };
  const wantIt = () => {
    if (cfg.interstitialEvery) return true; // maç sonu geçiş reklamı açıksa (şu an kapalı) her zaman hazır tutulur
    try { return typeof Game !== 'undefined' && typeof Game.seasonAdSoon === 'function' && !!Game.seasonAdSoon(); } catch (e) { return false; }
  };
  const scan = () => {
    if (!st.ready || !st.canAds || busy() || premium() || adsOff()) return;
    if (document.visibilityState && document.visibilityState !== 'visible') return;
    // yüklenemediyse (reklam yok) ekran değiştikçe üst üste istek gönderilmez: artan bekleme (dokunulunca yine hemen denenir)
    const now = Date.now();
    if (now - st.rwFail > waitOf(st.rwN) && wantRw()) prepRewarded(false);
    if (now - st.itFail > waitOf(st.itN) && wantIt()) prepInter();
  };
  let scanT = 0;
  const later = (ms) => { if (!scanT) scanT = setTimeout(() => { scanT = 0; scan(); }, ms); };
  const watch = () => {
    try {
      const mo = new MutationObserver(() => later(400));
      mo.observe(document.body, { childList: true, subtree: true });
    } catch (e) { /* yok */ }
    document.addEventListener('visibilitychange', () => later(400));
  };
  // Oyuncu reklam hazır olmadan dokunursa kısa "Yükleniyor…" ekranı (süre sınırı ve eski geri dönüşler aynen)
  const loadingOv = () => {
    try {
      const el = document.createElement('div');
      el.className = 'ad-ov';
      el.style.zIndex = '10000'; // 3D mekân/ev görünümünün (z-index 9000) de üstünde
      const t = typeof I18N !== 'undefined' && I18N.t ? I18N.t('Yükleniyor…') : 'Yükleniyor…';
      el.innerHTML = `<div class="ad-box"><div class="ad-cnt">${t}</div></div>`;
      document.body.appendChild(el);
      return () => el.remove();
    } catch (e) { return () => {}; }
  };

  // iOS: Apple'ın izleme izni (App Tracking Transparency) penceresi.
  // Reklam SDK'sı başlamadan ve hiçbir veri toplanmadan ÖNCE, uygulama ekranda ve etkinken istenir.
  // iOS, uygulama tam etkin olmadan gelen isteği sessizce yok sayar; bu yüzden kısa bir bekleme yapılır
  // ve durum hâlâ belirsizse uygulama öne geldiğinde bir kez daha denenir.
  const att = async () => {
    if (!ios || !AdMob.trackingAuthorizationStatus) return;
    const ask = async () => {
      try {
        const t = await AdMob.trackingAuthorizationStatus();
        if (t && t.status === 'notDetermined') await AdMob.requestTrackingAuthorization();
        const t2 = await AdMob.trackingAuthorizationStatus();
        return !(t2 && t2.status === 'notDetermined');
      } catch (e) { return true; }
    };
    const visible = () => new Promise((r) => {
      if (document.visibilityState === 'visible') return r();
      const on = () => { if (document.visibilityState === 'visible') { document.removeEventListener('visibilitychange', on); r(); } };
      document.addEventListener('visibilitychange', on);
    });
    await visible();
    await new Promise((r) => setTimeout(r, 900));
    if (await ask()) return;
    // ilk istek yok sayıldıysa: uygulama yeniden öne geldiğinde ya da 2 sn sonra tekrar dene
    await new Promise((r) => setTimeout(r, 2000));
    await visible();
    await ask();
  };
  const init = async () => {
    await att();
    try {
      await AdMob.initialize({ initializeForTesting: testing, maxAdContentRating: 'Teen' });
    } catch (e) { /* SDK başlatılamadı */ }
    try {
      // GDPR / ABD eyalet yasaları: Google UMP onay formu (AdMob › Gizlilik ve mesajlar'da oluşturulur)
      let info = await AdMob.requestConsentInfo();
      if (!info.canRequestAds && info.isConsentFormAvailable && info.status === 'REQUIRED') info = await AdMob.showConsentForm();
      st.canAds = !!info.canRequestAds;
      st.privacy = info.privacyOptionsRequirementStatus === 'REQUIRED';
    } catch (e) {
      st.canAds = true; // onay hizmetine ulaşılamadı: SDK kendi kurallarıyla devam eder
    }
    st.ready = true;
    // açılışta reklam yüklenmez; ekranda reklam teklifi varsa ya da geçiş reklamı yakınsa şimdi yüklenir
    watch();
    scan();
  };

  window.StarfootAds = {
    native: true,
    // Ödüllü reklam: izlenip ödül kazanılırsa true döner
    async show() {
      // 13 yaş ve altı (AgeGate): reklam yok, AdMob hiç başlatılmaz
      if ((!ios && typeof AgeGate !== 'undefined' && AgeGate.kid()) || adsOff()) { if (typeof Game !== 'undefined') Game.toast(I18N.t('Şu an reklam yok. Biraz sonra tekrar dene.'), 'bad'); return false; }
      start();
      if (st.rw && Date.now() - st.rwAt > MAX_AGE) st.rw = false; // süresi dolmuş reklam gösterilmez
      const done = !st.ready || !st.rw ? loadingOv() : () => {};
      try {
        if (!st.ready) await withTimeout(new Promise((r) => { const iv = setInterval(() => { if (st.ready) { clearInterval(iv); r(true); } }, 200); }), 6000);
        if (!st.canAds) return false;
        if (!st.rw) await withTimeout(prepRewarded(true), 8000);
      } finally { done(); }
      if (!st.rw) { if (typeof Game !== 'undefined') Game.toast(I18N.t('Şu an reklam yok. Biraz sonra tekrar dene.'), 'bad'); return false; }
      st.rw = false;
      st.showAt = Date.now();
      // bazı reklam ağları ödül sinyalini göndermiyor: reklam ekranda en az 15 sn kaldıysa izlenmiş sayılır
      // (yoksa oyuncu aynı ödül için reklamları baştan izliyordu)
      const t0 = Date.now();
      const watched = () => Date.now() - t0 >= 15000;
      try {
        const item = await (st.rwi ? AdMob.showRewardInterstitialAd() : AdMob.showRewardVideoAd());
        return !!item || watched();
      } catch (e) {
        return watched();
      } finally {
        st.showAt = 0;
        // ekranda hâlâ ödüllü reklam teklifi varsa (ör. Ek İş'te sıradaki reklam) yenisi yüklenir
        later(800);
      }
    },
    // Maç sonu geçiş reklamı (sıklık sınırlı)
    async afterMatch() {
      if (typeof Premium !== 'undefined' && Premium.active) return false; // Premium: geçiş reklamı yok
      if (!cfg.interstitialEvery || !st.canAds || !unit('interstitial') || adsOff()) return;
      st.matches++;
      const now = Date.now() / 1000;
      if (st.matches % cfg.interstitialEvery !== 0 || now - st.lastIt < gapSec()) return;
      if (st.it && Date.now() - st.itAt > MAX_AGE) st.it = false;
      if (!st.it) { prepInter(); return; }
      if (busy()) return;
      st.it = false;
      st.showAt = Date.now();
      try { await AdMob.showInterstitial(); st.lastIt = Date.now() / 1000; } catch (e) { /* gösterilemedi */ }
      st.showAt = 0;
      prepInter();
    },
    // Sezon başı / sezon ortası geçiş reklamı (oyun Game.seasonAd ile en fazla sezonda 2 kez çağırır)
    async interstitial() {
      if (typeof Premium !== 'undefined' && Premium.active) return false; // Premium: geçiş reklamı yok
      if (!st.ready || !st.canAds || !unit('interstitial') || adsOff()) return false;
      if (Date.now() / 1000 - st.lastIt < gapSec()) return false;
      if (st.it && Date.now() - st.itAt > MAX_AGE) st.it = false;
      if (!st.it) await withTimeout(prepInter(), 4000);
      if (!st.it || busy()) return false;
      st.it = false;
      st.showAt = Date.now();
      // gösterildikten sonra hemen yeniden yüklenmez (sezonda en fazla 2 kez); sıradaki an yaklaşınca yüklenir
      try { await AdMob.showInterstitial(); st.lastIt = Date.now() / 1000; return true; } catch (e) { return false; } finally { st.showAt = 0; later(800); }
    },
    // Ayarlarda "Reklam gizlilik seçenekleri" düğmesi gerekiyor mu?
    privacyRequired: () => st.privacy,
    privacyOptions: () => AdMob.showPrivacyOptionsForm().catch(() => {}),
  };
  // Android ANR: reklam SDK'sı ve arabuluculuk adaptörleri açılışta ana iş parçacığını meşgul etmesin.
  // Oyun açıldıktan ~8 sn sonra başlatılır; daha önce reklam istenirse hemen başlar.
  let started = false;
  // Android'de yaş ekranı (AgeGate) cevaplanmadan reklam SDK'sı başlatılmaz; 13 yaş ve altında hiç başlatılmaz
  // (yalnız Android; iOS'ta eskisi gibi hemen başlatılır)
  function start() {
    if (started) return; started = true;
    if (ios || typeof AgeGate === 'undefined' || !AgeGate.android) { init(); return; }
    AgeGate.ready.then((isKid) => { if (!isKid) init(); }).catch(() => {});
  }
  const go = () => (ios ? start() : setTimeout(start, 8000));
  if (document.readyState === 'complete') go(); else window.addEventListener('load', go);
})();
