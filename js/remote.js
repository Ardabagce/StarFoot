// Uzaktan ayar (1.0.40+): duel.bagce.dev/admin › Uygulama sekmesinden yönetilir; uygulama güncellemesi gerekmez.
//  • Açılışı hiç bekletmez: son bilinen ayar hemen kullanılır, yenisi açılıştan birkaç saniye sonra arka planda alınır
//    (en sık 30 dakikada bir; uygulama öne gelince süresi dolduysa yeniden). İnternet yoksa son bilinen ayar, o da yoksa
//    her özellik kendi varsayılanıyla çalışır (bugünkü davranış).
//  • Her değer burada da denetlenir ve güvenli aralıklara sıkıştırılır; bozuk ya da tanınmayan ayar yok sayılır.
//  • Satın alma akışına dokunmaz. Yalnız satın alma TAMAMLANDIKTAN sonra işlemin kısa özetini (ürün, işlem numarası) sunucuya
//    bildirir (arka planda, sonucunu beklemeden); RevenueCat kaydıyla eşleşmeyenler panelde şüpheli görünür.
//  • Kullanım: günde bir kez rastgele cihaz kodu, sürüm, platform, dil, bölge (cihaz dili), üyelik türü. Kişisel veri yok.
//  • Hatalar: oyundaki JS hataları (ScreenGuard.report) oturum başına en çok 15, aynısı bir kez.
const Remote = (() => {
  const CK = 'sf_rcfg', DK = 'sf_did', PK = 'sf_rping', QK = 'sf_riapq', VK = 'sf_appver';
  const TTL = 30 * 60e3, LANGS = ['tr', 'en', 'es', 'pt', 'de', 'fr', 'it', 'id', 'ar', 'ja', 'zh'];
  const ls = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* yok */ } };
  const obj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
  const num = (v, a, b) => { const n = Number(v); return Number.isFinite(n) && n >= a && n <= b ? n : null; };
  let S = ls(CK, null); if (!obj(S) || !obj(S.c)) S = { c: {}, t: 0, off: 0 };
  let busy = false;
  // yalnız mağaza uygulamasında (Android/iOS) sunucuya bağlanır; testlerde SF_REMOTE_API ile yerel sunucu verilir
  const API = () => (typeof window !== 'undefined' && window.SF_REMOTE_API) || 'https://duel.bagce.dev';
  const net = () => typeof fetch === 'function' && (plat() !== 'web' || !!(typeof window !== 'undefined' && window.SF_REMOTE_API));
  const subs = [];
  const C = () => S.c;
  // sunucu saatiyle düzeltilmiş şimdi (cihaz saati yanlışsa kampanya/hediye zamanı kaymasın; en çok 7 gün düzeltme)
  const now = () => Date.now() + (Math.abs(S.off || 0) < 7 * 864e5 ? S.off || 0 : 0);
  const inWin = (a) => obj(a) && (!a.from || now() >= a.from) && (!a.to || now() < a.to);
  const plat = () => { try { const c = window.Capacitor; return c && c.isNativePlatform && c.isNativePlatform() ? c.getPlatform() : 'web'; } catch (e) { return 'web'; } };
  const lang = () => (typeof I18N !== 'undefined' && I18N.lang) || 'tr';
  // çok dilli metin: oyuncunun dili, yoksa İngilizce, yoksa Türkçe
  function txt(o, def) {
    if (!obj(o)) return def || '';
    const l = lang(), v = o[l] || (l === 'tr' ? '' : o.en) || o.tr || o.en || '';
    return typeof v === 'string' && v ? v.slice(0, 200) : def || '';
  }
  function did() {
    let d = ls(DK, '');
    if (!/^[a-z0-9-]{8,40}$/i.test(String(d))) {
      const a = new Uint8Array(8); try { crypto.getRandomValues(a); } catch (e) { a.forEach((_, i) => { a[i] = Math.floor(Math.random() * 256); }); }
      d = 'd-' + Array.from(a, (x) => x.toString(16).padStart(2, '0')).join(''); lsSet(DK, d);
    }
    return d;
  }
  // uygulama sürümü: Capacitor'dan (gerçek mağaza sürümü), yoksa APP_VER
  let ver = ls(VK, '');
  function loadVer() {
    try {
      const A = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
      if (A && A.getInfo) A.getInfo().then((i) => { if (i && /^\d+\.\d+\.\d+$/.test(String(i.version))) { ver = String(i.version); lsSet(VK, ver); } }).catch(() => {});
    } catch (e) { /* yok */ }
  }
  const appVer = () => (/^\d+\.\d+\.\d+$/.test(String(ver)) ? ver : (typeof APP_VER !== 'undefined' ? APP_VER : ''));
  const cmpVer = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0) ? -1 : 1; } return 0; };

  // ---------- okuyucular (her biri denetler; geçersizse null) ----------
  const off = (k) => { const c = C(); return !!(obj(c.kill) && c.kill[k] === true); };
  function ann() {
    const a = C().ann;
    if (!obj(a) || off('ann') || !inWin(a) || !['info', 'gold', 'red'].includes(a.kind)) return null;
    if (a.plat && a.plat !== 'all' && a.plat !== plat()) return null;
    const t = txt(a.txt); if (!t) return null;
    return { id: String(a.from || 0) + ':' + t.length + ':' + t.slice(0, 12), kind: a.kind, link: typeof a.link === 'string' ? a.link : '', t };
  }
  // kampanya: panelde tanımlıysa o (kapalıysa kampanya yok), değilse null (uygulamanın kendi takvimi geçerli)
  const hasSale = () => obj(C().sale);
  function sale() {
    const a = C().sale;
    if (!obj(a) || !a.on || !num(a.from, 1, 4102444800000) || !num(a.to, 1, 4102444800000) || a.to <= a.from) return null;
    const items = Array.isArray(a.items) ? a.items.filter((x) => ['prem', 'plus', 'dia'].includes(x)) : [];
    const pct = num(a.pct, 5, 90);
    if (!items.length || pct == null) return null;
    return { start: a.from, end: a.to, pct: Math.round(pct), items, band: a.band !== false, remind: Math.round(num(a.remind, 0, 3) || 0), title: txt(a.txt) };
  }
  function card() {
    const a = C().card;
    if (!obj(a) || !a.on || off('card')) return null;
    return { hideDays: Math.round(num(a.hideDays, 1, 30) || 3), minApps: Math.round(num(a.minApps, 0, 100) || 0) };
  }
  function ads() {
    const a = C().ads;
    if (!obj(a)) return null;
    const gap = num(a.itGap, 60, 1800), en = num(a.energy, 5, 50);
    if (gap == null || en == null) return null;
    return { itGap: Math.round(gap), energy: Math.round(en), itStart: a.itStart !== false, itMid: a.itMid !== false, itFirst: a.itFirst === true, offA: a.offA === true, offI: a.offI === true, rwFirst: a.rwFirst === 'rwi' ? 'rwi' : 'rw' };
  }
  const adsOff = () => { const a = ads(); if (!a) return false; const p = plat(); return (p === 'android' && a.offA) || (p === 'ios' && a.offI); };
  function tok() {
    const a = C().tok;
    if (!obj(a) || typeof a.daily !== 'boolean') return null;
    const f = num(a.free, 1, 10), p = num(a.prem, 1, 20), d = num(a.dia, 1, 40), ad = num(a.ads, 0, 5);
    if (f == null || p == null || d == null || ad == null) return null;
    return { v: 1, daily: a.daily, free: f, prem: p, dia: d, ads: ad };
  }
  // etkinlik katı (görev ödülü / günlük giriş ödülü): süren etkinlik yoksa 1
  function evNow(kind) {
    const list = Array.isArray(C().ev) ? C().ev : [];
    const e = list.find((x) => obj(x) && x.kind === kind && num(x.from, 1, 4102444800000) && num(x.to, 1, 4102444800000) && inWin(x) && [1.5, 2, 3].includes(Number(x.mult)));
    return e ? { kind, mult: Number(e.mult), to: e.to, t: txt(e.txt) } : null;
  }
  const mult = (kind) => { const e = evNow(kind); return e ? e.mult : 1; };
  function upd() {
    const a = C().upd;
    if (!obj(a) || off('upd')) return null;
    const p = plat(), min = p === 'android' ? a.a : p === 'ios' ? a.i : '';
    const v = appVer();
    if (!/^\d+\.\d+\.\d+$/.test(String(min || '')) || !/^\d+\.\d+\.\d+$/.test(v) || cmpVer(v, min) >= 0) return null;
    return { min, t: txt(a.txt) };
  }
  function gift() {
    const a = C().gift;
    if (!obj(a) || off('gift') || !inWin(a) || !a.from || !a.to || !/^[a-z0-9]{6,16}$/.test(String(a.id || ''))) return null;
    const n = num(a.amount, 1, 20); if (n == null) return null;
    return { id: a.id, amount: Math.round(n), note: txt(a.txt) };
  }

  // reklam ayarlarını oyunun reklam ayar nesnesine uygular (oyun bu değerleri kullanım anında okur)
  const AD0 = (typeof AD_CONFIG !== 'undefined') ? { at: Object.assign({}, AD_CONFIG.interstitialAt || {}), gap: AD_CONFIG.interstitialGapSec, en: AD_CONFIG.energyReward } : null;
  function applyAds() {
    try {
      if (typeof AD_CONFIG === 'undefined' || !AD0) return;
      const a = ads();
      if (!a) { AD_CONFIG.interstitialAt = Object.assign({}, AD0.at); AD_CONFIG.interstitialGapSec = AD0.gap; AD_CONFIG.energyReward = AD0.en; return; }
      AD_CONFIG.interstitialAt = { seasonStart: a.itStart, midSeason: a.itMid, firstSeason: a.itFirst };
      AD_CONFIG.interstitialGapSec = a.itGap; AD_CONFIG.energyReward = a.energy;
    } catch (e) { /* yok */ }
  }
  applyAds();

  // ---------- sunucu ----------
  function post(ep, body) {
    try {
      if (!net()) return Promise.resolve(null);
      return fetch(API() + '/v1/' + ep, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive: true })
        .then((r) => (r && r.ok ? r.json().catch(() => ({})) : null)).catch(() => null);
    } catch (e) { return Promise.resolve(null); }
  }
  function changed() {
    applyAds();
    try { if (typeof TokMode !== 'undefined' && TokMode._reset) TokMode._reset(); } catch (e) { /* yok */ }
    subs.forEach((f) => { try { f(); } catch (e) { /* yok */ } });
    try {
      if (typeof Game !== 'undefined' && Game.state && Game.tab === 'home') {
        if (typeof Sale !== 'undefined') Sale.hub();
        if (typeof Quest !== 'undefined') Quest.hub();
        if (typeof Duel !== 'undefined') Duel.hub();
        if (typeof Winter !== 'undefined') Winter.hub();
        if (typeof Pano !== 'undefined') Pano.hub();
      }
      if (typeof Tokens !== 'undefined' && Tokens.refreshUI) Tokens.refreshUI();
    } catch (e) { /* yok */ }
  }
  function refresh(force) {
    if (busy || !net()) return Promise.resolve(false);
    if (!force && Date.now() - (S.t || 0) < TTL) return Promise.resolve(false);
    busy = true;
    const ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const to = setTimeout(() => { try { if (ac) ac.abort(); } catch (e) { /* yok */ } }, 6000);
    const t0 = Date.now();
    return fetch(API() + '/v1/app', { cache: 'no-store', signal: ac ? ac.signal : undefined })
      .then((r) => (r && r.ok ? r.json() : null))
      .then((j) => {
        if (!obj(j) || j.v !== 1) return false;
        const t1 = Date.now(), sn = Number(j.now);
        const c = {}; ['ann', 'sale', 'card', 'ads', 'tok', 'ev', 'upd', 'gift', 'kill'].forEach((k) => { if (j[k] != null) c[k] = j[k]; });
        const before = JSON.stringify(S.c);
        S = { c, t: t1, off: Number.isFinite(sn) && t1 - t0 < 5000 ? Math.round(sn - (t0 + t1) / 2) : 0 };
        lsSet(CK, S);
        if (JSON.stringify(c) !== before) changed();
        flushIap();
        return true;
      })
      .catch(() => false)
      .then((r) => { clearTimeout(to); busy = false; return r; });
  }
  // günlük kullanım kaydı (cihaz başına günde bir)
  function ping() {
    try {
      const d = new Date(), day = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`, last = ls(PK, null);
      if (last && last.d === day) return;
      const fresh = !last;
      const tier = (typeof Diamond !== 'undefined' && Diamond.active) ? 3 : (typeof Plus !== 'undefined' && Plus.active) ? 2 : (typeof Premium !== 'undefined' && Premium.active) ? 1 : 0;
      const reg = String((navigator.language || '').split('-')[1] || '').slice(0, 2).toUpperCase();
      post('ping', { did: did(), v: appVer(), plat: plat(), lang: lang(), reg, tier, fresh }).then((r) => { if (r) lsSet(PK, { d: day }); });
    } catch (e) { /* yok */ }
  }
  // JS hata bildirimi (oturumda en çok 15; aynısı bir kez)
  const errSeen = new Set(); let errN = 0;
  function err(msg, file, line, stack, scr, eng) {
    try {
      const m = String(msg || '').slice(0, 160); if (!m) return;
      const k = m + '|' + file + '|' + line;
      if (errSeen.has(k) || errN >= 15) return;
      errSeen.add(k); errN++;
      setTimeout(() => post('err', { did: did(), v: appVer(), plat: plat(), msg: m, file: String(file || '').split('/').pop().slice(0, 40), line: Number(line) || 0, stack: String(stack || '').slice(0, 120), scr: String(scr || '').slice(0, 30), eng: String(eng || '').slice(0, 30) }), 0);
    } catch (e) { /* yok */ }
  }
  // satın alma tamamlandı bildirimi: kuyruğa yazılır ve arka planda gönderilir (internet yoksa sonra)
  function iap(sku, tx, tx2, u, rec) {
    try {
      if (!sku || !tx) return;
      const q = ls(QK, []); const list = Array.isArray(q) ? q : [];
      if (list.some((x) => x && x.tx === String(tx))) return;
      list.push({ sku: String(sku).slice(0, 80), tx: String(tx).slice(0, 80), tx2: String(tx2 || '').slice(0, 80), u: String(u || '').slice(0, 120), rec: !!rec, v: appVer(), plat: plat() });
      lsSet(QK, list.slice(-20));
      setTimeout(flushIap, 1500);
    } catch (e) { /* yok */ }
  }
  let flushing = false;
  function flushIap() {
    if (flushing) return;
    const q = ls(QK, []); if (!Array.isArray(q) || !q.length) return;
    flushing = true;
    const x = q[0];
    post('iap', Object.assign({ did: did() }, x)).then((r) => {
      const q2 = ls(QK, []); if (r && Array.isArray(q2)) lsSet(QK, q2.filter((y) => !(y && y.tx === x.tx)));
      flushing = false;
      if (r && Array.isArray(q2) && q2.length > 1) setTimeout(flushIap, 300);
    });
  }
  function start() {
    loadVer();
    setTimeout(() => { refresh(false); ping(); flushIap(); }, 3000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(() => { refresh(false); ping(); }, 1200); });
  }
  if (typeof window !== 'undefined') { if (document.readyState === 'complete') start(); else window.addEventListener('load', start); }
  return { cfg: C, off, ann, hasSale, sale, card, ads, adsOff, tok, evNow, mult, upd, gift, txt, now, plat, appVer, did, refresh, err, iap, post, on: (f) => subs.push(f), LANGS, _set: (c) => { S = { c: obj(c) ? c : {}, t: Date.now(), off: 0 }; changed(); } };
})();
if (typeof window !== 'undefined') window.Remote = Remote;
