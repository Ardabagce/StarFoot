// StarFoot Premium: tek seferlik satın alma (App Store / Google Play).
// Geçiş reklamlarını kaldırır; ödüllü reklam ödülleri reklam izlemeden verilir. Tüm kariyerlerde geçerli.
const PREMIUM_ID = 'starfoot_premium';
// Premium açık; şimdilik yalnız iPhone'da (Google Play'de ürün tanımlanınca 'android' eklenir)
const PREMIUM_ENABLED = true;
const PREMIUM_PLATFORMS = ['ios', 'android'];
// Test önizlemesi (yalnız web, uygulamada çalışmaz): adresin sonuna #sfplus eklenince Premium ve Premium+
// özellikleri açılır; #sfplus-off ile kapanır. Satın alma yoktur, yalnız deneme içindir.
(() => {
  try {
    const C = window.Capacitor;
    if (C && C.isNativePlatform && C.isNativePlatform()) return;
    const h = location.hash || '';
    if (/sfplus-off/.test(h)) localStorage.removeItem('starfoot_plus_preview');
    else if (/sfplus/.test(h)) localStorage.setItem('starfoot_plus_preview', '1');
    if (localStorage.getItem('starfoot_plus_preview') === '1') { window.SF_PREVIEW = true; window.SF_PLUS_PREVIEW = true; }
  } catch (e) { /* yok */ }
})();

// RevenueCat (App Store ve Google Play satın almaları). Herkese açık SDK anahtarı; gizli değildir.
const RC_KEYS = { ios: 'appl_tpkurfIlsSGEYVvWSdgVWMUUnDt', android: 'goog_injpbDCbJOyLjBavTaPEdfWSDRT' };
const RC_ENT = { starfoot_football_career_pro: 'starfoot_premium', wc: 'starfoot_wc', legends: 'starfoot_legends', plus: 'starfoot_plus' };
// Premium+ : 'full' herkese (Premium dahil), 'upg' Premium sahiplerine yükseltme
const PLUS_IDS = { full: 'starfoot_plus2', upg: 'starfoot_plus2_upg' };
// ilk ürünler (Apple incelemesinde takılı kaldı); onaylanırsa yedek olarak kullanılır, sahipleri her zaman tanınır
const PLUS_OLD = { full: 'starfoot_plus', upg: 'starfoot_plus_upg' };
const PLUS_ALL = [...Object.values(PLUS_IDS), ...Object.values(PLUS_OLD)];
// Oyunun geri kalanı eski eklentinin (getProducts / getPurchases / purchaseProduct / restorePurchases)
// biçimini kullanır; bu katman aynı biçimi RevenueCat üzerinden verir.
const RCStore = {
  cfg: null, info: null, prods: {},
  rc() { return window.Capacitor.Plugins.Purchases; },
  ready() {
    if (!RCStore.cfg) {
      RCStore.cfg = (async () => {
        const R = RCStore.rc();
        const key = RC_KEYS[window.Capacitor.getPlatform()];
        if (!key) throw new Error('no key');
        const c = await R.isConfigured().catch(() => ({ isConfigured: false }));
        if (!c || !c.isConfigured) await R.configure({ apiKey: key });
        // RevenueCat'ten önce yapılmış satın almalar bir kez aktarılır (StoreKit 2'de giriş istemez)
        let synced = false;
        try { synced = localStorage.getItem('starfoot_rc_synced') === '1'; } catch (e) { /* yok */ }
        if (!synced) {
          try { await R.syncPurchases(); localStorage.setItem('starfoot_rc_synced', '1'); } catch (e) { /* sonra yeniden denenir */ }
        }
        RCStore.listen();
      })();
      RCStore.cfg.catch(() => { RCStore.cfg = null; });
    }
    return RCStore.cfg;
  },
  // satın almadan sonra / sonradan tamamlanan satın almalarda (Android bekleyen ödeme, iOS "Satın Almayı Sor")
  // RevenueCat yeni müşteri bilgisini bildirir: sahiplik ve tüketilebilir ürünler yeniden eşitlenir.
  // Tokenler ve destek puanları işlem numarasıyla tek kez sayıldığı için bu eşitleme ikinci kez eklemez.
  listening: false,
  listen() {
    if (RCStore.listening) return;
    const R = RCStore.rc();
    if (!R || !R.addCustomerInfoUpdateListener) return;
    RCStore.listening = true;
    try { Promise.resolve(R.addCustomerInfoUpdateListener((ci) => RCStore.onInfo(ci))).catch(() => { RCStore.listening = false; }); } catch (e) { RCStore.listening = false; }
  },
  onInfo(ci) {
    const info = ci && ci.customerInfo ? ci.customerInfo : ci;
    if (!info || typeof info !== 'object') return;
    RCStore.info = info;
    clearTimeout(RCStore._t);
    RCStore._t = setTimeout(function run() {
      // satın alma sürerken bekle: o akış kendi kaydını yazar, sonra eşitlenir
      if (Premium.busy) { RCStore._t = setTimeout(run, 3000); return; }
      try {
        Premium.grant(RCStore.list(RCStore.info));
        if (typeof Tokens !== 'undefined') Tokens.restore();
        if (typeof Support !== 'undefined') Support.restore();
        if (typeof Game !== 'undefined' && Game.state && !document.getElementById('hub').classList.contains('hidden')) Game.render();
      } catch (e) { /* yok */ }
    }, 400);
  },
  // sahiplik ürünleri (tek seferlik, kalıcı). Tokenler ve destek paketleri (tüketilebilir) bu listede yoktur.
  ownIds() {
    return [PREMIUM_ID].concat(PLUS_ALL, Object.values(PACKS).map((x) => x.id), typeof DIA_ALL !== 'undefined' ? DIA_ALL : [], ['starfoot_starter']);
  },
  // CustomerInfo -> eski biçimde satın alma listesi
  list(info) {
    const out = [];
    const seen = new Set();
    const own = RCStore.ownIds();
    const add = (id, date) => { if (id && own.indexOf(id) >= 0 && !seen.has(id)) { seen.add(id); out.push({ productIdentifier: id, purchaseState: 'purchased', date: date || null }); } };
    ((info && info.nonSubscriptionTransactions) || []).forEach((t) => {
      if (t && t.productIdentifier && !seen.has(t.productIdentifier)) { seen.add(t.productIdentifier); out.push({ productIdentifier: t.productIdentifier, transactionId: t.transactionIdentifier, purchaseState: 'purchased', date: t.purchaseDate || null }); }
    });
    // iOS'ta Teknik Direktör "abonelik", Premium+ yükseltmesi "yenilenmeyen abonelik" türünde kaldı: işlem listesinde
    // görünmeyebilirler. Satın alınmış ürün kimlikleri yalnız sahiplik ürünleri için okunur (token / destek asla).
    const dates = (info && info.allPurchaseDates) || {};
    ((info && info.allPurchasedProductIdentifiers) || []).forEach((raw) => { const id = String(raw || '').split(':')[0]; add(id, dates[raw] || dates[id]); });
    // RevenueCat yetkileri: yetkiyi açan gerçek ürün kullanılır (yanlışlıkla bağlanmış bir bahşiş ya da token Premium açmaz);
    // yalnız panelden verilen promosyon yetkisi (rc_promo_...) eşlenen ürüne çevrilir
    const act = (info && info.entitlements && info.entitlements.active) || {};
    Object.entries(RC_ENT).forEach(([ent, pid]) => {
      const e = act[ent];
      if (!e) return;
      const p = String(e.productIdentifier || '');
      add(/^rc_promo/.test(p) ? pid : p.split(':')[0], e.latestPurchaseDate || null);
    });
    return out;
  },
  // ödeme onay bekliyor mu (Android bekleyen ödeme kodu 20, iOS "Satın Almayı Sor" / ertelenen ödeme)
  isPending(e) {
    const d = (e && e.data) || {};
    return String(e && e.code) === '20' || String(d.code) === '20' || /PAYMENT_PENDING/i.test(String(d.readableErrorCode || d.readable_error_code || '')) || /pending|deferred/i.test(String((e && e.message) || ''));
  },
  // satın almanın RevenueCat işlem numarası: önceki ve sonraki müşteri bilgisi farkından (geri yüklemede görülen numara budur;
  // satın alma sonucundaki numara mağazanınkidir ve geri yüklemede görünmez)
  newTx(info, productIdentifier, before) {
    const l = ((info && info.nonSubscriptionTransactions) || []).filter((t) => t && t.productIdentifier === productIdentifier && t.transactionIdentifier && !before.has(t.transactionIdentifier));
    return l.length ? l[l.length - 1] : null;
  },
  async getProducts({ productIdentifiers }) {
    await RCStore.ready();
    const r = await RCStore.rc().getProducts({ productIdentifiers, type: 'NON_SUBSCRIPTION' });
    const products = ((r && r.products) || []).map((p) => {
      RCStore.prods[p.identifier] = p;
      return { identifier: p.identifier, priceString: p.priceString, price: p.price, currencyCode: p.currencyCode, title: p.title };
    });
    return { products };
  },
  // Satın alma düğmesinde, ödeme penceresi açılmadan hemen önce: RevenueCat'e canlı sorulur, oyuncunun gerçekte
  // sahip olduğu sahiplik ürünleri döner (yerel hafıza eskimiş olabilir: ödeme geçti ama cevap hata döndü, bekleyen
  // ödeme sonradan tamamlandı, yeniden kurulum, aynı hesapla başka cihaz). Ulaşılamazsa null: satın alma eskisi gibi sürer.
  async ownedNow() {
    try {
      const run = (async () => {
        await RCStore.ready();
        const R = RCStore.rc();
        if (R.invalidateCustomerInfoCache) { try { await R.invalidateCustomerInfoCache(); } catch (e) { /* önbellek kalsın */ } }
        const ci = await R.getCustomerInfo();
        const info = ci && ci.customerInfo;
        if (!info) return null;
        RCStore.info = info;
        return RCStore.list(info);
      })();
      return await Promise.race([run, new Promise((r) => setTimeout(() => r(null), 5000))]);
    } catch (e) { return null; }
  },
  async getPurchases() {
    await RCStore.ready();
    const r = await RCStore.rc().getCustomerInfo();
    RCStore.info = r && r.customerInfo;
    return { purchases: RCStore.list(RCStore.info) };
  },
  // Satın alma tamamlandıktan SONRA panel için kısa özet (ürün, işlem numarası, RevenueCat kullanıcı kodu): js/remote.js
  // kuyruğa yazar ve arka planda gönderir. Sonucu beklenmez; burada çıkan hiçbir hata satın almayı etkilemez.
  note(pid, sid, rid, rec) {
    try {
      const u = (RCStore.info && RCStore.info.originalAppUserId) || '';
      setTimeout(() => {
        try {
          if (typeof Remote === 'undefined' || !Remote.iap) return;
          const tx = sid || rid || ('notx-' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36));
          Remote.iap(pid, tx, sid && rid && sid !== rid ? rid : '', u, rec);
        } catch (e) { /* yok */ }
      }, 0);
    } catch (e) { /* yok */ }
  },
  async purchaseProduct({ productIdentifier }) {
    await RCStore.ready();
    if (!RCStore.prods[productIdentifier]) await RCStore.getProducts({ productIdentifiers: [productIdentifier] }).catch(() => {});
    // bağlantı zayıfsa ya da ürün mağazaya yeni yayıldıysa ilk sorgu boş dönebilir: kısa bekleyip bir kez daha sor
    for (const ms of [1500, 3500]) {
      if (RCStore.prods[productIdentifier]) break;
      await new Promise((r) => setTimeout(r, ms));
      await RCStore.getProducts({ productIdentifiers: [productIdentifier] }).catch(() => {});
    }
    const product = RCStore.prods[productIdentifier];
    if (!product) throw new Error('product not found: ' + productIdentifier);
    // satın almadan önceki işlemler: hata sonrası "ödeme aslında geçti mi" kontrolünde yeni işlemi ayırt etmek için
    const txIds = (info) => new Set(((info && info.nonSubscriptionTransactions) || []).map((t) => t && t.transactionIdentifier).filter(Boolean));
    if (!RCStore.info) { try { const ci = await RCStore.rc().getCustomerInfo(); RCStore.info = ci && ci.customerInfo; } catch (e) { /* yok */ } }
    const before = RCStore.info ? txIds(RCStore.info) : null;
    try {
      const r = await RCStore.rc().purchaseStoreProduct({ product });
      if (r && r.customerInfo) RCStore.info = r.customerInfo;
      const t = r && r.transaction;
      const sid = t && t.transactionIdentifier ? String(t.transactionIdentifier) : '';
      // iki numara birlikte döner: rcId (geri yüklemede görülen) ve storeId (mağaza); tokenler ikisini de kaydeder
      const nt = before && r && r.customerInfo ? RCStore.newTx(r.customerInfo, productIdentifier, before) : null;
      const rid = nt ? String(nt.transactionIdentifier) : '';
      RCStore.note(productIdentifier, sid, rid, false);
      return { productIdentifier, transactionId: sid || rid, storeId: sid, rcId: rid };
    } catch (e) {
      if (e && (e.userCancelled || (e.data && e.data.userCancelled) || String(e.code) === '1' || /cancel/i.test(String(e.message || '')))) throw new Error('cancelled');
      // ödeme onay bekliyor: satın alma başarısız sayılmaz, tamamlanınca dinleyici (listen) ürünü ekler
      if (RCStore.isPending(e)) throw new Error('pending');
      // Ödeme mağazada geçmiş ama RevenueCat'e bildirilememiş olabilir (ör. "Error performing request."):
      // kısa aralıklarla müşteri bilgisini yenile; bu ürün için yeni bir işlem görünürse satın alma başarılıdır
      if (before) {
        for (const ms of [1500, 3000, 5000]) {
          await new Promise((r) => setTimeout(r, ms));
          try {
            const ci = await RCStore.rc().getCustomerInfo();
            const info = ci && ci.customerInfo;
            if (info) RCStore.info = info;
            const nt = ((info && info.nonSubscriptionTransactions) || []).find((t) => t && t.productIdentifier === productIdentifier && t.transactionIdentifier && !before.has(t.transactionIdentifier));
            if (nt) { try { Premium.track('purchase_recovered', { item_id: productIdentifier }); } catch (e3) { /* yok */ } RCStore.note(productIdentifier, '', String(nt.transactionIdentifier), true); return { productIdentifier, transactionId: nt.transactionIdentifier, rcId: String(nt.transactionIdentifier), storeId: '', recovered: true }; }
          } catch (e2) { /* bir sonraki denemede */ }
        }
      }
      // teşhis için hata kodunu ve alttaki mağaza mesajını ekle (ör. NETWORK_ERROR, STORE_PROBLEM)
      const d = (e && e.data) || {};
      const code = d.readableErrorCode || d.readable_error_code || (e && e.code) || '';
      const under = d.underlyingErrorMessage || d.underlying_error_message || '';
      const base = String((e && e.message) || e);
      throw new Error(`${base}${code ? ' [' + code + ']' : ''}${under ? ' ' + String(under).slice(0, 60) : ''}`);
    }
  },
  async restorePurchases() {
    await RCStore.ready();
    const r = await RCStore.rc().restorePurchases();
    RCStore.info = r && r.customerInfo;
    return { purchases: RCStore.list(RCStore.info) };
  },
};
// Tüketilebilir ürünlerin (token, destek puanı) işlemleri tek kez sayılır. Kayıt: { tx: [numaralar], pend: [işaretler], idv: 2 }
//  • satın almada RevenueCat ve mağaza numarası birlikte kaydedilir; geri yüklemede ikisinden biri kayıtlıysa işlem atlanır
//  • RevenueCat numarası satın almada bulunamadıysa bekleyen işaret { pid, sid, t } yazılır: geri yüklemede o ürünün
//    kayıtsız ilk RevenueCat işlemi işareti tüketir (yeniden sayılmaz)
//  • eski sürümün kaydı (mig: yalnız mağaza numaraları tutuyordu) ilk eşitlemede taşınır: mağazadaki mevcut işlemler
//    eklenmeden "sayıldı" olarak işaretlenir (önceki sürüm onları zaten saymıştı)
const IapTx = {
  MAX: 5000,
  has(v, id) { return !!id && v.tx.indexOf(String(id)) >= 0; },
  add(v, ids) {
    (ids || []).forEach((id) => { if (id && !IapTx.has(v, id)) v.tx.push(String(id)); });
    // çok uzun listede en eskiler düşer; tek seferlik 'starter' işareti asla düşmez
    if (v.tx.length > IapTx.MAX) { const keep = v.tx.filter((x) => x === 'starter'); v.tx = keep.concat(v.tx.filter((x) => x !== 'starter').slice(-(IapTx.MAX - keep.length))); }
  },
  norm(v) { v.tx = Array.isArray(v.tx) ? v.tx : []; v.pend = Array.isArray(v.pend) ? v.pend : []; return v; },
  // eski yedek (idv yok) birleştirildiyse taşıma gerekir
  oldData(b, n) { return !!b && !b.idv && (n > 0 || (Array.isArray(b.tx) && b.tx.length > 0)); },
  merge(v, b) { IapTx.add(v, b.tx || []); (Array.isArray(b.pend) ? b.pend : []).forEach((p) => { if (p && !v.pend.some((q) => q.sid === p.sid)) v.pend.push(p); }); },
  // info: RevenueCat müşteri bilgisi; mine(pid): bu kayda ait ürün mü; credit(pid, ids): yeni işlemi sayar;
  // always(pid): taşımada bile sayılacak ürün (tek seferlik başlangıç paketi kendi işaretiyle korunur)
  sync(v, info, mine, credit, always) {
    IapTx.norm(v);
    const list = (info && info.nonSubscriptionTransactions) || null;
    if (!list) return; // mağaza bilgisi yok: taşıma da beklenir
    const mig = !!v.mig && !v.idv;
    delete v.mig; v.idv = 2;
    list.forEach((t) => {
      if (!t || !t.transactionIdentifier || !mine(t.productIdentifier)) return;
      const ids = [String(t.transactionIdentifier)].concat(t.storeTransactionIdentifier ? [String(t.storeTransactionIdentifier)] : []);
      if (ids.some((id) => IapTx.has(v, id))) { IapTx.add(v, ids); v.pend = v.pend.filter((p) => ids.indexOf(p.sid) < 0); return; }
      if (mig && !(always && always(t.productIdentifier))) { IapTx.add(v, ids); return; }
      const pi = v.pend.findIndex((p) => p && p.pid === t.productIdentifier);
      if (pi >= 0) { v.pend.splice(pi, 1); IapTx.add(v, ids); return; }
      credit(t.productIdentifier, ids);
    });
    if (mig) v.pend = [];
  },
};
const Premium = {
  active: !!window.SF_PLUS_PREVIEW || (PREMIUM_ENABLED && (() => { try { return localStorage.getItem('starfoot_premium') === '1'; } catch (e) { return false; } })()),
  price: '',
  plugin() {
    const C = window.Capacitor;
    if (!C || !C.isNativePlatform || !C.isNativePlatform() || !PREMIUM_PLATFORMS.includes(C.getPlatform && C.getPlatform())) return null;
    // yalnız RevenueCat (eski NativePurchases eklentisi kaldırıldı: satın alma durumları farklı biçimdeydi)
    return C.Plugins && C.Plugins.Purchases ? RCStore : null;
  },
  available() { return PREMIUM_ENABLED && !!Premium.plugin(); },
  // Firebase Analytics'e olay gönderir (Realtime ekranında anında görünür). Hata oyunu etkilemez.
  track(name, params = {}) {
    try {
      // satın alma hatalarında teşhis bilgisi: platform ve mağazadan alınabilen ürün sayısı (0 = mağazaya hiç ulaşılamadı)
      if (name === 'premium_fail') {
        params = Object.assign({}, params);
        try { params.platform = (window.Capacitor && window.Capacitor.getPlatform && window.Capacitor.getPlatform()) || 'web'; } catch (e) { /* yok */ }
        try { params.store_products = Object.keys((typeof RCStore !== 'undefined' && RCStore.prods) || {}).length; } catch (e) { /* yok */ }
        try { params.online = navigator.onLine ? 1 : 0; } catch (e) { /* yok */ }
      }
      // hangi ekrandan satın alındı: son açılan satın alma penceresinin kaynağı satın alma olaylarına da yazılır
      if (/_view$/.test(name) && params.source) Premium.lastSrc = String(params.source);
      if ((name === 'purchase' || /_purchase$/.test(name)) && !params.source) params = Object.assign({}, params, { source: Premium.lastSrc || 'unknown' });
      const F = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.FirebaseAnalytics;
      if (F && F.logEvent) F.logEvent({ name, params }).catch(() => {});
      if (name === 'purchase') Premium.meta(params);
    } catch (e) { /* analytics yok */ }
  },
  // Meta'ya satın alma (yalnız Android, yalnız yaş ekranında yaşı büyük çıkan oyuncu). Yerel eklenti de yetişkin
  // işareti olmadan göndermez ve aynı işlem numarasını bir kez gönderir. iOS'ta hiçbir şey yapılmaz.
  meta(params) {
    try {
      const C = window.Capacitor;
      if (!(C && C.getPlatform && C.getPlatform() === 'android')) return;
      if (typeof AgeGate === 'undefined' || !AgeGate.known() || AgeGate.kid()) return;
      const v = Number(params && params.value), cur = String((params && params.currency) || '');
      if (!(v > 0) || !/^[A-Za-z]{3}$/.test(cur)) return;
      const P = C.registerPlugin ? C.registerPlugin('StarfootPrivacy') : C.Plugins && C.Plugins.StarfootPrivacy;
      if (!P || !P.purchase) return;
      setTimeout(() => { try { P.purchase({ amount: v, currency: cur, tx: String(params.transaction_id || ''), item: String(params.item_id || '') }).catch(() => {}); } catch (e) { /* yok */ } }, 0);
    } catch (e) { /* yok */ }
  },
  // Ürünün sayısal fiyatı ve para birimi (gelir olarak raporlanır)
  money() {
    const o = { item_id: PREMIUM_ID, item_name: 'StarFoot Premium', source: Premium.src || 'card' };
    if (Premium.amount > 0) o.value = Premium.amount;
    if (Premium.currency) o.currency = Premium.currency;
    return o;
  },
  set(v) {
    Premium.active = !!v;
    try { localStorage.setItem('starfoot_premium', v ? '1' : '0'); } catch (e) { /* yok */ }
  },
  owned(list) {
    return (list || []).some((t) => t && (t.productIdentifier === PREMIUM_ID || PLUS_ALL.includes(t.productIdentifier)) && !/pending|refund|revok/i.test(String(t.purchaseState || '')));
  },
  // Açılışta fiyatı ve önceki satın alımı mağazadan okur (yeniden kurulumda Premium kendiliğinden geri gelir)
  // Ürün bilgisini (yerel fiyatıyla) mağazadan yükler; başarısız olursa false
  async loadProduct() {
    const P = Premium.plugin();
    if (!P) return false;
    try {
      const r = await P.getProducts({ productIdentifiers: [PREMIUM_ID], productType: 'inapp' });
      const pr = r && r.products && r.products[0];
      if (pr) {
        Premium.price = pr.priceString || Premium.price; Premium.loaded = true; Premium.err = '';
        Premium.amount = Number(pr.price) || 0;
        Premium.currency = pr.currencyCode || '';
      }
      else Premium.err = 'empty';
    } catch (e) { Premium.err = String((e && (e.message || e.code)) || e).slice(0, 80); /* bağlantı yok */ }
    return !!Premium.loaded;
  },
  async init() {
    const P = Premium.plugin();
    if (!P || !PREMIUM_ENABLED) return;
    if (!(await Premium.loadProduct())) setTimeout(() => Premium.loadProduct().then((ok) => { if (ok && Game.state) Game.render(); }), 8000);
    try {
      const r = await P.getPurchases({ productType: 'inapp' });
      Premium.grant(r && r.purchases);
      // iade / geri alma denetimi yalnız açılışta (her açılış bir sayım)
      Premium.audit(r && r.purchases);
    } catch (e) { /* yok */ }
    if (typeof Diamond !== 'undefined') Diamond.load();
    if (typeof Support !== 'undefined') Support.restore();
    Packs.load();
    Plus.load();
    if (typeof Game !== 'undefined' && Game.state && !document.getElementById('hub').classList.contains('hidden')) Game.render();
  },
  // satın almadan önce canlı sahiplik (RCStore.ownedNow): sahip olunanı hemen açar ve { prem, plus, dia } döner; ulaşılamazsa null.
  // Olay kaydı: owned_guard (hangi ürün satılmadı, hangi kapsam zaten vardı)
  async ownedLive(want) {
    const P = Premium.plugin();
    if (!P || typeof P.ownedNow !== 'function') return null;
    const list = await P.ownedNow();
    if (!list) return null;
    const g = Premium.grant(list);
    const o = { prem: Premium.owned(list), plus: Plus.owned(list), dia: !!g.dia };
    if (o.prem || o.plus || o.dia) Premium.track('owned_guard', { item_id: want || '', has: o.dia ? 'diamond' : o.plus ? 'plus' : 'premium' });
    return o;
  },
  // mağaza listesine göre sahiplik verir (yalnız açar; kapatma audit'te)
  grant(list) {
    if (Premium.owned(list)) Premium.set(true);
    if (Plus.owned(list)) Plus.set(true);
    const packs = Packs.sync(list);
    const dia = typeof Diamond !== 'undefined' && Diamond.owned(list);
    if (dia) Diamond.set(true);
    return { packs, dia };
  },
  // ---------- iade / geri alma ----------
  // Mağazada en az bir kez görülmüş bir sahiplik ürünü, ayrı açılışlardaki iki güvenilir (boş olmayan, RevenueCat
  // eşitlemesi yapılmış) listede üst üste yoksa iade edilmiş sayılır ve yalnız onun tek başına verdiği kapsam kapanır.
  // Mağazada hiç görülmemiş bir sahiplik (ör. eski sürümün hataen verdiği Diamond) asla kapatılmaz.
  SEEN_KEY: 'sf_seen_own',
  MISS_KEY: 'sf_own_miss',
  jget(k) { try { const v = JSON.parse(localStorage.getItem(k) || '{}'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } },
  jput(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* yok */ } },
  audit(list) {
    if (!Array.isArray(list) || !list.length) return;
    try { if (localStorage.getItem('starfoot_rc_synced') !== '1') return; } catch (e) { return; }
    const has = new Set(list.filter((t) => t && !/pending|refund|revok/i.test(String(t.purchaseState || ''))).map((t) => t.productIdentifier));
    const seen = Premium.jget(Premium.SEEN_KEY), miss = Premium.jget(Premium.MISS_KEY);
    RCStore.ownIds().forEach((id) => { if (has.has(id)) { seen[id] = 1; delete miss[id]; } else if (seen[id]) miss[id] = (miss[id] || 0) + 1; });
    Premium.jput(Premium.SEEN_KEY, seen); Premium.jput(Premium.MISS_KEY, miss);
    const gone = (id) => !!seen[id] && (miss[id] || 0) >= 2;
    // kapsamı veren ürünlerden biri iade edildi ve hiçbiri listede değil
    const lost = (ids) => ids.some(gone) && !ids.some((id) => has.has(id));
    const DIA = typeof DIA_ALL !== 'undefined' ? DIA_ALL : [];
    const out = [];
    if (typeof Diamond !== 'undefined' && Diamond.active && lost(DIA)) {
      Diamond.set(false);
      try { localStorage.removeItem('starfoot_founder'); } catch (e) { /* yok */ }
      out.push('diamond');
    }
    const dia = typeof Diamond !== 'undefined' && Diamond.active;
    if (Plus.active && !dia && lost(PLUS_ALL.concat(DIA))) { Plus.set(false); out.push('plus'); }
    if (Premium.active && !dia && !Plus.active && lost([PREMIUM_ID].concat(PLUS_ALL, DIA))) { Premium.set(false); out.push('premium'); }
    if (!dia) Object.entries(PACKS).forEach(([k, x]) => { if (Packs.bought(k) && lost([x.id].concat(DIA))) { try { localStorage.removeItem(Packs.key(k)); } catch (e) { /* yok */ } out.push(k); } });
    if (out.length) Premium.track('entitlement_revoked', { items: out.join(',') });
    return out;
  },
  // satın alma onay bekliyor (Android bekleyen ödeme, iOS "Satın Almayı Sor"): başarısız denmez; tamamlanınca dinleyici ekler
  pendingMsg(msg, id) {
    if (msg !== 'pending') return false;
    Premium.track('purchase_pending', { item_id: id });
    Game.toast('Ödeme onay bekliyor. Onaylanınca otomatik eklenecek.', 'info');
    return true;
  },
  async buy() {
    // zaten sahip olunan kapsam bir daha satın alınmasın (Premium+ ve Diamond, Premium'u içerir)
    if (Premium.active || Plus.active || (typeof Diamond !== 'undefined' && Diamond.active)) { Game.toast('⭐ Premium zaten sende.', 'good'); if (Game.state) Game.render(); return; }
    const P = Premium.plugin();
    if (!P || Premium.busy) return;
    Premium.busy = true;
    try {
      // satın almadan önce ürün yüklenmediyse yeniden dene (StoreKit ürünü tanımadan satın alma başlatılamaz)
      if (!Premium.loaded && !(await Premium.loadProduct())) {
        Game.toast('Mağazaya şu an ulaşılamıyor. İnternet bağlantını kontrol edip tekrar dene.', 'bad');
        Premium.busy = false;
        return;
      }
      // RevenueCat'e göre Premium (ya da onu içeren Premium+/Diamond) zaten alınmışsa: açılır, bir daha satılmaz
      const own = await Premium.ownedLive();
      if (own && (own.prem || own.plus || own.dia)) { Premium.busy = false; Game.toast(own.dia ? '💎 Diamond zaten sende.' : own.plus ? '⭐ Premium+ zaten sende.' : '⭐ Premium zaten sende.', 'good'); if (Game.state) Game.render(); return; }
      Premium.track('premium_tap', Premium.money());
      const t = await P.purchaseProduct({ productIdentifier: PREMIUM_ID, productType: 'inapp', quantity: 1 });
      if (t) {
        Premium.set(true);
        Game.toast('⭐ Premium aktif! Desteğin için teşekkürler.', 'good');
        const m = Premium.money();
        if (t.transactionId) m.transaction_id = String(t.transactionId);
        Premium.track('premium_purchase', m);
        Premium.track('purchase', m); // Firebase'in standart gelir olayı
      }
    } catch (e) {
      const msg = String((e && (e.message || e.code)) || e);
      if (Premium.pendingMsg(msg, PREMIUM_ID)) { /* onay bekliyor */ } else if (/cancel/i.test(msg)) Premium.track('premium_cancel');
      else { Premium.track('premium_fail', { reason: msg.slice(0, 90), item_id: PREMIUM_ID }); Game.toast(/not found|network|offline|internet|çevrimdışı/i.test(msg) ? 'Mağazaya ulaşılamadı. İnternet bağlantını kontrol edip tekrar dene.' : 'Satın alma tamamlanamadı. Biraz sonra tekrar dene.', 'bad'); }
    }
    Premium.busy = false;
    if (Game.state) Game.render();
  },
  async restore() {
    const P = Premium.plugin();
    if (!P || Premium.busy) return;
    Premium.busy = true;
    try {
      await P.restorePurchases();
      const r = await P.getPurchases({ productType: 'inapp' });
      const packs = Packs.sync(r && r.purchases);
      if (typeof Support !== 'undefined') Support.restore();
      const plus = Plus.owned(r && r.purchases);
      if (plus) Plus.set(true);
      if (typeof Diamond !== 'undefined' && Diamond.owned(r && r.purchases)) { Diamond.set(true); Premium.busy = false; Game.toast('💎 Diamond geri yüklendi.', 'good'); if (Game.state) Game.render(); return; }
      if (Premium.owned(r && r.purchases)) { Premium.set(true); Premium.track('premium_restore'); Game.toast(plus ? '⭐ Premium+ geri yüklendi.' : '⭐ Premium geri yüklendi.', 'good'); }
      else if (packs) Game.toast('Satın aldığın paketler geri yüklendi.', 'good');
      else Game.toast('Bu hesapta Premium satın alımı bulunamadı.', 'info');
    } catch (e) {
      Game.toast('Geri yükleme yapılamadı. İnternet bağlantını kontrol et.', 'bad');
    }
    Premium.busy = false;
    if (Game.state) Game.render();
  },
  // Ödüllü reklam düğmelerindeki ön ek
  lbl() { return Premium.active ? '⭐ Premium' : 'Reklam izle'; },
  // Mağaza ve Profil'de gösterilen kart (yalnız App Store / Google Play uygulamasında)
  card() {
    if (!Premium.available()) return '';
    if (Plus.active) {
      return `<section class="card prem on"><div class="prem-h"><i>⭐</i><span><b>Premium+ aktif</b><small>Tüm Premium ayrıcalıkları, 10 kariyer slotu, geri al, hızlı ilerleme, istatistikler, kaleci kariyeri</small></span></div></section>`;
    }
    if (Premium.active) {
      return `<section class="card prem on"><div class="prem-h"><i>⭐</i><span><b>Premium aktif</b><small>Yıldız gibi yaşa: rozet, Starpedia, lüks vitrin, reklamsız</small></span></div>
        ${Plus.perksHtml(false)}
        <button class="btn btn-play" data-plus-buy>${Icon('star')} Premium+'a yükselt${Plus.priceOf() ? ` · ${U.esc(Plus.priceOf())}` : ''}</button></section>`;
    }
    return `<section class="card prem">
      <div class="prem-h"><i>⭐</i><span><b>Yıldız gibi yaşa</b><small>StarFoot Premium · tek seferlik satın alma, tüm kariyerlerinde geçerli</small></span></div>
      ${typeof Star !== 'undefined' ? Star.perksHtml() : `<ul class="prem-l">
        <li>Geçiş reklamları tamamen kalkar</li>
        <li>Hediye paketi ×2/×3, +1 aksiyon hakkı, enerji, sakatlık −1 hafta ve "tekrar dene" ödülleri <b>reklam izlemeden</b></li>
      </ul>`}
      <button class="btn btn-play" data-prem-buy>${Icon('star')} Premium al${Premium.price ? ` · ${U.esc(Premium.price)}` : ''}</button>
      <button class="btn btn-ghost plus-up" data-plus-buy>${Icon('star')} Premium+ · her şey dahil${Plus.priceOf() ? ` · ${U.esc(Plus.priceOf())}` : ''}</button>
      <button class="btn btn-ghost prem-restore" data-prem-restore>Satın alımları geri yükle</button>
      ${!Premium.loaded && Premium.err ? `<p class="prem-err">${Premium.err === 'empty' ? 'Ürün bilgisi App Store\'dan alınamadı (ürün bulunamadı).' : `Mağazaya ulaşılamadı: ${U.esc(Premium.err)}`}</p>` : ''}
    </section>`;
  },
};

// ---------- Premium+ ----------
// Premium'un tamamı + 10 kariyer slotu, geri al, hızlı ilerleme, detaylı istatistikler, kaleci kariyeri.
// Premium sahipleri 'upg' ürünüyle daha ucuza yükseltir.
const Plus = {
  active: PREMIUM_ENABLED && (() => { try { return localStorage.getItem('starfoot_plus') === '1'; } catch (e) { return false; } })(),
  prices: {},
  set(v) {
    Plus.active = !!v;
    try { localStorage.setItem('starfoot_plus', v ? '1' : '0'); } catch (e) { /* yok */ }
    if (v) Premium.set(true);
  },
  owned(list) {
    return (list || []).some((t) => t && PLUS_ALL.includes(t.productIdentifier) && !/pending|refund|revok/i.test(String(t.purchaseState || '')));
  },
  // Android: Premium+ zaten alınmışsa yükseltme ürünü bir daha satın alınmasın
  ownedAndroid() {
    try { return Plus.active && !!window.Capacitor && window.Capacitor.getPlatform && window.Capacitor.getPlatform() === 'android'; } catch (e) { return false; }
  },
  // Premium+ özellikleri: sahibi ya da (tanıtım için) satın alınabildiği yerde görünür
  has() { return Plus.active || !!window.SF_PLUS_PREVIEW; },
  on() { return Plus.has() || Premium.available() || !!window.SF_PREVIEW; },
  // satılacak ürün: Premium sahibine yükseltme
  key() { return Premium.active ? 'upg' : 'full'; },
  priceOf(k) { const x = Plus.prices[k || Plus.key()]; return x ? x.s : ''; },
  async load() {
    const P = Premium.plugin();
    if (!P) return false;
    try {
      const r = await P.getProducts({ productIdentifiers: PLUS_ALL, productType: 'inapp' });
      const got = {};
      ((r && r.products) || []).forEach((pr) => { got[pr.identifier] = pr; });
      // her tür için önce yeni ürün, yoksa eski ürün (App Store'da satışta olan)
      Object.keys(PLUS_IDS).forEach((k) => {
        const id = got[PLUS_IDS[k]] ? PLUS_IDS[k] : got[PLUS_OLD[k]] ? PLUS_OLD[k] : '';
        if (!id) { delete Plus.prices[k]; return; }
        const pr = got[id];
        Plus.prices[k] = { id, s: pr.priceString, n: Number(pr.price) || 0, c: pr.currencyCode || '' };
      });
      Plus.loaded = true;
      return true;
    } catch (e) { return false; }
  },
  async buy(src) {
    // Premium+ (ya da onu içeren Diamond) zaten alınmışsa hiçbir platformda bir daha satın alınmasın
    if (Plus.active || (typeof Diamond !== 'undefined' && Diamond.active)) { Game.toast('⭐ Premium+ zaten sende.', 'good'); return true; }
    const P = Premium.plugin();
    if (!P || Premium.busy) return false;
    Premium.busy = true;
    const k = Plus.key();
    let ok = false;
    if (!Plus.prices[k]) await Plus.load();
    // ürün App Store'da henüz yoksa satın alma denenmez (hata yerine bilgi)
    if (!Plus.prices[k]) {
      Premium.busy = false;
      Game.toast('Premium+ çok yakında! Şimdilik Premium\'u alabilirsin.', 'info');
      return false;
    }
    const id = Plus.prices[k].id;
    // RevenueCat'e göre Premium+ ya da Diamond zaten alınmışsa: açılır, bir daha satılmaz
    const own = await Premium.ownedLive(id);
    if (own && (own.plus || own.dia)) {
      Premium.busy = false;
      Game.toast(own.dia ? '💎 Diamond zaten sende.' : '⭐ Premium+ zaten sende.', 'good');
      if (typeof Game !== 'undefined' && Game.render) { if (Game.state) Game.render(); else if (Game.init) Game.init(); }
      return true;
    }
    // Premium bu sırada ortaya çıktıysa (ör. başka cihazda alınmış) normal ürün yerine yükseltme ürünü satılır
    if (own && own.prem && Plus.key() !== k) { Premium.busy = false; return Plus.buy(src); }
    try {
      Premium.track('plus_tap', { item_id: id, source: src || Plus.src || 'card' });
      const t = await P.purchaseProduct({ productIdentifier: id, productType: 'inapp', quantity: 1 });
      if (t) {
        Plus.set(true); ok = true;
        const pr = Plus.prices[k] || {};
        const m = { item_id: id, item_name: 'StarFoot Premium+', source: src || Plus.src || 'card' };
        if (pr.n) m.value = pr.n;
        if (pr.c) m.currency = pr.c;
        if (t.transactionId) m.transaction_id = String(t.transactionId);
        Premium.track('plus_purchase', m);
        Premium.track('purchase', m);
        Game.toast('⭐ Premium+ aktif! Desteğin için teşekkürler.', 'good');
      }
    } catch (e) {
      const msg = String((e && (e.message || e.code)) || e);
      if (Premium.pendingMsg(msg, id)) { /* onay bekliyor */ } else if (/cancel/i.test(msg)) Premium.track('plus_cancel');
      else { Premium.track('premium_fail', { reason: msg.slice(0, 90), item_id: id }); Game.toast(/not found|network|offline|internet|çevrimdışı/i.test(msg) ? 'Mağazaya ulaşılamadı. İnternet bağlantını kontrol edip tekrar dene.' : 'Satın alma tamamlanamadı. Biraz sonra tekrar dene.', 'bad'); }
    }
    Premium.busy = false;
    if (typeof Game !== 'undefined' && Game.render) { if (Game.state) Game.render(); else if (Game.init) Game.init(); }
    return ok;
  },
  perksHtml(withPremium) {
    return `<ul class="prem-l star-perks plus-perks">
      <li><b>10 kariyer slotu</b><small>5 yerine 10 kariyeri aynı anda sürdür</small></li>
      <li><b>Geri al</b><small>Her sezon bir kez, kötü giden son maçı geri al ve yeniden oyna</small></li>
      <li><b>Hızlı ilerleme</b><small>Seçtiğin haftaya kadar maçları simüle et</small></li>
      <li><b>Detaylı kariyer istatistikleri</b><small>Kafa, penaltı, frikik golleri; hangi takıma kaç gol</small></li>
      <li><b>Kaleci kariyeri</b><small>Kaleci olarak oyna: kurtarışlar, penaltılar, gol yememe</small></li>
      <li><b>2 oyun modu dahil</b><small>Dünya Şampiyonası Rüyası · Efsanelerin İzinde</small></li>
      ${withPremium ? '<li><b>Premium\'un tamamı</b><small>Reklamsız, altın rozet, Starpedia, lüks yaşam, transfer talebi</small></li>' : ''}
    </ul>`;
  },
  // Premium+ tanıtımı (yalnız oyuncu dokununca ya da günlük hatırlatma kuralıyla açılır)
  pitch(feat, src, after) {
    const can = Premium.available();
    src = src || 'plus';
    Premium.track('plus_view', { source: src });
    if (typeof Nudge !== 'undefined') Nudge.seen();
    // Premium+ (ya da onu içeren Diamond) zaten sende: satın alma yok, yalnız bilgi (tüm platformlar)
    if (Plus.active || (typeof Diamond !== 'undefined' && Diamond.active)) { Paywall.open({ kind: 'plus', tag: 'Premium+', title: 'Premium+', sub: 'Premium+ sende! Tüm özellikler açık.', body: Plus.perksHtml(false), btns: [{ t: 'Harika!', cls: 'btn-big pw-cta pw-c' }] }); return; }
    const up = Premium.active;
    const pr = Plus.priceOf();
    const btns = [];
    // ürün bilgisi geldi ama Premium+ App Store'da yoksa: hata veren düğme yerine "Yakında" ve Premium seçeneği
    const soon = can && Plus.loaded && !pr;
    if (soon) {
      if (!up) btns.push({ t: Paywall.cta(Icon('star'), 'Premium al', Premium.price), cls: 'btn-big pw-cta', fn: () => { Premium.src = src + '_prem'; const was = Premium.active; Promise.resolve(Premium.buy()).then(() => { if (!was && Premium.active) Paywall.thanks('prem'); }); } });
      else btns.push({ t: 'Premium+ çok yakında', cls: 'btn-ghost', fn: () => {} });
    } else if (can) btns.push({ t: Paywall.cta(Icon('star'), up ? 'Yükselt' : 'Premium+ al', pr), cls: 'btn-big pw-cta', fn: () => { const was = Plus.active; Plus.buy(src).then((ok) => { if (ok && !was && Plus.active) Paywall.thanks('plus'); }); } });
    // Premium'u olmayana: ana düğmenin altında yalnız Premium (mağazadan fiyatı geldiyse; fiyatsız düğme gösterilmez)
    if (can && !up && !soon && Premium.loaded && Premium.price) btns.push({ t: Paywall.cta(Icon('star'), 'Yalnız Premium al', Premium.price), cls: 'btn-ghost pw-premonly', fn: () => { Premium.src = src + '_prem'; const was = Premium.active; Promise.resolve(Premium.buy()).then(() => { if (!was && Premium.active) Paywall.thanks('prem'); }); } });
    if (can) btns.push({ t: 'Satın alımları geri yükle', cls: 'btn-ghost pw-link', fn: () => Premium.restore() });
    btns.push({ t: 'Kapat', cls: 'btn-ghost pw-link' });
    const pmod = Paywall.open({
      kind: 'plus', wide: true, tag: 'Premium+', title: 'Premium+',
      sub: after ? after : feat ? `<b>${U.esc(feat)}</b> Premium+'a özel.` : 'Premium’un tamamı ve daha fazlası, tek seferde.',
      hero: can && up && !soon ? '<p class="pw-note">Premium sahibi olduğun için yükseltme fiyatı uygulanır. Tek seferlik.</p>' : '',
      body: `${Plus.perksHtml(!up)}${typeof Diamond !== 'undefined' && Diamond.upsell ? Diamond.upsell(src) : ''}`,
      foot: can ? Paywall.trustOnce() : '<p class="pw-fine">Premium+ App Store uygulamasında satın alınabilir.</p>',
      btns,
    });
    if (typeof Diamond !== 'undefined' && Diamond.bindUp) Diamond.bindUp(pmod);
  },
  // Premium+ özelliği kapısı: varsa true, yoksa tanıtımı açar
  gate(feat, src) {
    if (Plus.has()) return true;
    Plus.pitch(feat, src);
    return false;
  },
};

// İçerik paketleri: tek seferlik satın alınan oyun modları (App Store)
const PACKS = {
  wc: { id: 'starfoot_wc', ic: 'star', t: 'Dünya Şampiyonası Rüyası', d: '18 yaşında seçtiğin milli takımla tek bir Dünya Şampiyonası\'na odaklanan, kendi kaydı olan ayrı bir mod.',
    f: ['65 milli takım arasından ülkeni seç, 48 takımlı turnuvada oyna', 'Hazırlık kampı, hazırlık maçları ve kadro açıklaması', 'Maçlar arası günler: antrenman, taktik, röportaj, kamp olayları', 'Eleme turlarında penaltı atışları: penaltını sen atarsın', 'Gol Kralı Kupası, Altın Yıldız ve En İyi Genç Oyuncu ödülleri', 'Aynı oyuncuyla 4 turnuvalık milli takım kariyeri (2026–2038)', 'Rakip analizi, taktik seçimi ve 26 çıkartmalık hedef albümü'] },
  coach: { id: 'starfoot_coach', ic: 'whistle', t: 'Teknik Direktör', d: 'Kulübün başına geç: kadroyu kur, taktiği seç, maçı kenardan canlı yönet. Futbolculuk kariyerinden emekli olunca da devam edebilirsin.',
    f: ['30 ligden kulüp teklifleri: alt ligden devlere uzanan kariyer', 'Diziliş, oyun anlayışı ve antrenman yoğunluğu', 'Canlı maç: taktik değiştir, oyuncu değiştir, devre arasında takıma konuş', 'Transfer dönemleri, bütçe, altyapıdan yetişen gençler', 'Lig, kupa, küme düşme ve yükselme; yönetimin hedefi tutmazsa kovulma', 'Futbolcu kariyerinden emeklilikte doğrudan geçiş'] },
  legends: { id: 'starfoot_legends', ic: 'fire', t: 'Efsanelerin İzinde', d: 'Futbol tarihinin efsanelerinden esinlenen 6 kurgusal kariyer: onların doğduğu yılda, onların altyapısında ve yetenekleriyle başla.',
    f: ['6 efsane hikâyesi: Arjantin, Portekiz, Brezilya ve Fransa\'dan', 'Efsanenin kulüplerinden gelen hikâye transferleri ve dönüm noktaları', 'Başlangıçta özel yetenek ve efsanenin oyun tarzına uygun özellikler', 'Efsanenin başarılarına göre hedefler ve emeklilikte karşılaştırma'] },
};
const Packs = {
  price: {},
  key(k) { return 'starfoot_pack_' + k; },
  // Premium+ sahiplerinde iki mod da dahil (önceden alanlar dahil)
  owns(k) { if (typeof Diamond !== 'undefined' && Diamond.active) return true; if (k !== 'coach' && typeof Plus !== 'undefined' && Plus.active) return true; try { return localStorage.getItem(Packs.key(k)) === '1'; } catch (e) { return false; } },
  bought(k) { try { return localStorage.getItem(Packs.key(k)) === '1'; } catch (e) { return false; } },
  set(k) { try { localStorage.setItem(Packs.key(k), '1'); } catch (e) { /* yok */ } },
  // mağazadaki satın alımlara göre sahiplik; yeni paket bulunduysa true
  sync(list) {
    let got = false;
    Object.entries(PACKS).forEach(([k, x]) => {
      const has = (list || []).some((t) => t && t.productIdentifier === x.id && !/pending|refund|revok/i.test(String(t.purchaseState || '')));
      if (has && !Packs.owns(k)) { Packs.set(k); got = true; }
    });
    return got;
  },
  async load() {
    const P = Premium.plugin();
    if (!P) return false;
    try {
      const r = await P.getProducts({ productIdentifiers: Object.values(PACKS).map((x) => x.id), productType: 'inapp' });
      (r && r.products || []).forEach((pr) => { const k = Object.keys(PACKS).find((x) => PACKS[x].id === pr.identifier); if (k) Packs.price[k] = { s: pr.priceString, n: Number(pr.price) || 0, c: pr.currencyCode || '' }; });
      return true;
    } catch (e) { return false; }
  },
  async buy(k) {
    // mod zaten açıksa (kendisi, Premium+ ya da Diamond ile) bir daha satın alınmasın; çağıran modu açar
    if (Packs.owns(k)) return true;
    const P = Premium.plugin(), x = PACKS[k];
    if (!P || Premium.busy) return false;
    Premium.busy = true;
    let ok = false;
    try {
      if (!Packs.price[k]) await Packs.load();
      Premium.track('pack_tap', { item_id: x.id });
      const t = await P.purchaseProduct({ productIdentifier: x.id, productType: 'inapp', quantity: 1 });
      if (t) {
        Packs.set(k); ok = true;
        const pr = Packs.price[k] || {};
        const m = { item_id: x.id, item_name: x.t };
        if (pr.n) m.value = pr.n;
        if (pr.c) m.currency = pr.c;
        if (t.transactionId) m.transaction_id = String(t.transactionId);
        Premium.track('pack_purchase', m);
        Premium.track('purchase', m);
        Game.toast(`${x.t} açıldı! İyi eğlenceler.`, 'good');
      }
    } catch (e) {
      const msg = String((e && (e.message || e.code)) || e);
      if (!Premium.pendingMsg(msg, x.id) && !/cancel/i.test(msg)) { Premium.track('premium_fail', { reason: msg.slice(0, 90), item_id: x.id }); Game.toast(/not found|network|offline|internet|çevrimdışı/i.test(msg) ? 'Mağazaya ulaşılamadı. İnternet bağlantını kontrol edip tekrar dene.' : 'Satın alma tamamlanamadı. Biraz sonra tekrar dene.', 'bad'); }
    }
    Premium.busy = false;
    return ok;
  },
  // Paket tanıtımı ve satın alma penceresi
  offer(k) {
    const x = PACKS[k];
    Premium.track('pack_view', { source: 'pack_' + k });
    const can = Premium.available();
    const pr = Packs.price[k];
    const btns = [];
    if (can) btns.push({ t: Paywall.cta(Icon(x.ic), 'Satın al', pr ? pr.s : ''), cls: 'btn-big pw-cta', fn: () => { const was = Packs.owns(k); Packs.buy(k).then((ok) => { if (ok) { Packs.open(k); if (!was) Paywall.thanks('pack', k); } }); } });
    if (can && !Plus.active && k !== 'coach') btns.push({ t: `${Icon('star')} Premium+ ile dahil`, cls: 'btn-ghost', fn: () => Plus.pitch('', 'pack_' + k) });
    if (can && typeof Diamond !== 'undefined' && Diamond.enabled()) btns.push({ t: `${Diamond.gem(18)} <span lang="en">Diamond'da var</span>`, cls: 'btn-ghost', fn: () => Diamond.pitch('pack_' + k) });
    if (can) btns.push({ t: 'Satın alımları geri yükle', cls: 'btn-ghost pw-link', fn: () => Premium.restore().then(() => { if (Packs.owns(k)) Packs.open(k); }) });
    btns.push({ t: 'Kapat', cls: 'btn-ghost pw-link' });
    Paywall.open({
      kind: 'pack', wide: true, tag: 'Yeni mod', title: x.t, emblem: Icon(x.ic, 'pw-st'), sub: x.d,
      body: `<ul class="prem-l">${x.f.map((t) => `<li>${t}</li>`).join('')}</ul>`,
      foot: can ? Paywall.trustOnce() : '<p class="pw-fine">Bu mod App Store uygulamasında satın alınabilir.</p>',
      btns,
    });
  },
  open(k) { if (k === 'wc') WC.menu(); else if (k === 'coach') Coach.menu(); else LPath.menu(); },
};

// Premium'da ödüllü reklam gösterilmez, ödül doğrudan verilir
if (typeof Ads !== 'undefined') {
  const show = Ads.show;
  Ads.show = function () {
    if (Premium.active) return Promise.resolve(true);
    const r = show.apply(this, arguments);
    if (r && r.then && typeof Nudge !== 'undefined') r.then((ok) => { if (ok) Nudge.ad(); }).catch(() => {});
    return r;
  };
}
if (document.readyState === 'complete') Premium.init(); else window.addEventListener('load', () => Premium.init());
