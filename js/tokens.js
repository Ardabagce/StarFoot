// Yıldız Token ⭐: haritadaki mekânlar ve evdeki aktiviteler aksiyon hakkı yerine token harcar.
// Haftalık token (her oyun haftası yenilenir, birikmez): bedava 3, Premium / Premium+ 5, Diamond 10.
// Bedava oyuncu haftada en fazla 2 reklamla +1 token alır; ücretli paket sahiplerine hiç reklam gösterilmez.
// Satın alınan tokenler (ileride paketlerle) kalıcıdır, tüm kariyerlerde geçerlidir ve önce haftalıklar harcanır.
const Tokens = {
  WEEK: { free: 3, prem: 5, dia: 10 },
  AD_MAX: 2,
  BUY_KEY: 'sf_tokens_bought',

  tier() {
    if (typeof Diamond !== 'undefined' && Diamond.active) return 'dia';
    if ((typeof Premium !== 'undefined' && Premium.active) || (typeof Plus !== 'undefined' && Plus.active)) return 'prem';
    return 'free';
  },
  paid() { return Tokens.tier() !== 'free'; },
  weekly() { return Tokens.WEEK[Tokens.tier()]; },

  // bu haftanın kaydı (kariyere bağlı): used = harcanan haftalık, ads = reklamla kazanılan, adUsed = harcanan reklam tokeni
  wk() {
    const s = Game.state;
    if (!s || !s.season) return { w: '', used: 0, ads: 0, adUsed: 0 };
    const key = `${s.season.year}-${s.season.round}`;
    if (!s.tokens || s.tokens.w !== key) s.tokens = { w: key, used: 0, ads: 0, adUsed: 0 };
    return s.tokens;
  },
  // satın alınan tokenler: { got: alınan toplam, used: harcanan toplam, tx: sayılmış işlem numaraları }
  // (aynı mağaza işlemi iki kez sayılmaz; harcanan miktar ayrı tutulduğu için geri yükleme harcananları geri vermez)
  REC_KEY: 'sf_tokens_v2',
  rec() {
    try {
      const v = JSON.parse(localStorage.getItem(Tokens.REC_KEY) || 'null');
      if (v && typeof v.got === 'number' && typeof v.used === 'number') { v.tx = Array.isArray(v.tx) ? v.tx : []; return v; }
    } catch (e) { /* yok */ }
    // eski sürüm: yalnız bakiye sayısı vardı
    let old = 0; try { old = Math.max(0, parseInt(localStorage.getItem(Tokens.BUY_KEY) || '0', 10) || 0); } catch (e) { old = 0; }
    return { got: old, used: 0, tx: [] };
  },
  putRec(v) {
    try { localStorage.setItem(Tokens.REC_KEY, JSON.stringify(v)); } catch (e) { /* yok */ }
    try {
      const F = typeof SaveBak !== 'undefined' && SaveBak.fs && SaveBak.fs();
      if (F) F.writeFile({ path: 'saves/tokens.txt', data: JSON.stringify(v), directory: SaveBak.DIR, encoding: 'utf8', recursive: true }).catch(() => {});
    } catch (e) { /* yok */ }
  },
  bought() { const v = Tokens.rec(); return Math.max(0, Math.floor(v.got - v.used)); },
  setBought(n) { const v = Tokens.rec(); v.got = v.used + Math.max(0, Math.floor(n)); Tokens.putRec(v); },
  addBought(n) { const v = Tokens.rec(); v.got += Math.max(0, Math.floor(n || 0)); Tokens.putRec(v); },

  weekLeft() { return Math.max(0, Tokens.weekly() - Tokens.wk().used); },
  adLeft() { const w = Tokens.wk(); return Math.max(0, w.ads - w.adUsed); },
  left() { return Tokens.weekLeft() + Tokens.adLeft() + Tokens.bought(); },
  has() { return Tokens.left() > 0; },

  // reklamla token: yalnız bedava oyuncu, haftada en fazla 2
  adsLeft() { return Tokens.paid() ? 0 : Math.max(0, Tokens.AD_MAX - Tokens.wk().ads); },
  canAd() { return Tokens.adsLeft() > 0 && typeof Ads !== 'undefined' && !!Ads.show; },

  // 1 token harcar: önce haftalık, sonra reklamla kazanılan, en son satın alınan. Harcanamazsa false.
  spend() {
    const w = Tokens.wk();
    if (Tokens.weekLeft() > 0) { w.used += 1; return 'week'; }
    if (Tokens.adLeft() > 0) { w.adUsed += 1; return 'ad'; }
    if (Tokens.bought() > 0) { const v = Tokens.rec(); v.used += 1; Tokens.putRec(v); return 'buy'; }
    return false;
  },

  // reklam izlet, tamamlanırsa +1 token (Promise<boolean>)
  watchAd() {
    if (!Tokens.canAd()) return Promise.resolve(false);
    return Promise.resolve(Ads.show()).then((ok) => {
      if (!ok) return false;
      const w = Tokens.wk();
      if (w.ads >= Tokens.AD_MAX) return false;
      w.ads += 1;
      try { Game.save(); } catch (e) { /* yok */ }
      return true;
    }).catch(() => false);
  },

  // token bitince gösterilecek pencere: bedava oyuncuya reklam, ücretliye bilgi. after(): token kazanıldıysa
  ask(after) {
    const T2 = (x) => (typeof I18N !== 'undefined' && I18N.t ? I18N.t(x) : x);
    if (Tokens.canAd()) {
      Game.modal(`<h2>⭐ ${T2('Yıldız Tokenin bitti')}</h2><p>${T2('Kısa bir reklam izleyerek 1 Yıldız Token kazanabilirsin.')}</p><p class="muted">${T2('Bu hafta kalan reklam hakkı')}: ${Tokens.adsLeft()}/${Tokens.AD_MAX}</p>`, [
        { t: T2('Vazgeç'), cls: 'btn-ghost' },
        { t: `🛒 ${T2('Token satın al')}`, cls: 'btn-ghost', fn: () => setTimeout(() => Tokens.shop(), 60) },
        { t: `📺 ${T2('Reklam izle')}`, cls: 'btn-big', fn: () => { Tokens.watchAd().then((ok) => { if (ok) { if (after) after(); } else if (Game.toast) Game.toast(T2('Reklam tamamlanmadı'), 'bad'); }); } },
      ]);
      return;
    }
    const msg = Tokens.paid() ? 'Bu haftaki Yıldız Tokenlerin bitti. Yeni hafta başladığında yenilenir.' : 'Bu haftaki Yıldız Tokenlerin ve reklam hakların bitti. Yeni hafta başladığında yenilenir.';
    Game.modal(`<h2>⭐ ${T2('Yıldız Tokenin bitti')}</h2><p>${T2(msg)}</p>`, [{ t: T2('Tamam'), cls: 'btn-ghost' }, { t: `🛒 ${T2('Token satın al')}`, cls: 'btn-big', fn: () => setTimeout(() => Tokens.shop(), 60) }]);
  },

  // ---------- token paketleri (tekrar alınabilir, App Store / Google Play) ----------
  PACKS: {
    s: { id: 'starfoot_tok_10', n: 10 },
    m: { id: 'starfoot_tok_25', n: 25 },
    l: { id: 'starfoot_tok_70', n: 70 },
    x: { id: 'starfoot_tok_160', n: 160 },
  },
  price: {},
  loaded: false,
  plugin() { try { return typeof Premium !== 'undefined' && Premium.available() ? Premium.plugin() : null; } catch (e) { return null; } },
  async load() {
    const P = Tokens.plugin();
    if (!P) return false;
    try {
      const r = await P.getProducts({ productIdentifiers: Object.values(Tokens.PACKS).map((x) => x.id), productType: 'inapp' });
      (r && r.products || []).forEach((pr) => { const k = Object.keys(Tokens.PACKS).find((q) => Tokens.PACKS[q].id === pr.identifier); if (k) Tokens.price[k] = { s: pr.priceString, n: Number(pr.price) || 0, c: pr.currencyCode || '' }; });
      Tokens.loaded = true;
      return true;
    } catch (e) { return false; }
  },
  // dosya yedeği ve mağaza kayıtlarından alınan paketleri geri getirir (sayılmış işlem tekrar sayılmaz)
  async restore() {
    let v = Tokens.rec();
    try {
      const F = typeof SaveBak !== 'undefined' && SaveBak.fs && SaveBak.fs();
      if (F) {
        const r = await F.readFile({ path: 'saves/tokens.txt', directory: SaveBak.DIR, encoding: 'utf8' });
        const b = JSON.parse(r.data);
        if (b && typeof b.got === 'number' && typeof b.used === 'number') {
          v = { got: Math.max(v.got, b.got), used: Math.max(v.used, b.used), tx: Array.from(new Set((v.tx || []).concat(b.tx || []))) };
        }
      }
    } catch (e) { /* yedek yok */ }
    try {
      const info = typeof RCStore !== 'undefined' && RCStore.info;
      ((info && info.nonSubscriptionTransactions) || []).forEach((t) => Tokens.credit(v, t && t.productIdentifier, t && t.transactionIdentifier));
    } catch (e) { /* yok */ }
    if (v.tx.length > 400) v.tx = v.tx.slice(-400);
    Tokens.putRec(v);
  },
  credit(v, pid, tid) {
    const x = Object.values(Tokens.PACKS).find((q) => q.id === pid);
    if (!x || !tid) return false;
    if (v.tx.indexOf(String(tid)) >= 0) return false;
    v.tx.push(String(tid));
    v.got += x.n;
    return true;
  },
  async buy(k) {
    const P = Tokens.plugin(), x = Tokens.PACKS[k];
    const T2 = (q) => (typeof I18N !== 'undefined' && I18N.t ? I18N.t(q) : q);
    if (!P || !x || Premium.busy) return false;
    if (!Tokens.price[k]) { await Tokens.load(); if (!Tokens.price[k]) { Game.toast(T2('Token paketleri çok yakında!'), 'info'); return false; } }
    Premium.busy = true;
    let ok = false;
    try {
      Premium.track('token_tap', { item_id: x.id });
      const t = await P.purchaseProduct({ productIdentifier: x.id, productType: 'inapp', quantity: 1 });
      if (t) {
        const v = Tokens.rec();
        // işlem numarası yoksa (çok nadir) yine de bir kez sayılsın
        if (!Tokens.credit(v, x.id, t.transactionId || ('l' + Date.now()))) { /* zaten sayılmış */ }
        Tokens.putRec(v);
        ok = true;
        const pr = Tokens.price[k] || {};
        const m = { item_id: x.id, item_name: 'StarFoot Tokens ' + x.n };
        if (pr.n) m.value = pr.n;
        if (pr.c) m.currency = pr.c;
        if (t.transactionId) m.transaction_id = String(t.transactionId);
        Premium.track('token_purchase', m);
        Premium.track('purchase', m);
        Game.toast(`⭐ +${x.n} ${T2('Yıldız Token')}`, 'good');
      }
    } catch (e) {
      const msg = String((e && (e.message || e.code)) || e);
      if (!/cancel/i.test(msg)) { Premium.track('premium_fail', { reason: msg.slice(0, 90), item_id: x.id }); Game.toast(/not found|network|offline|internet|çevrimdışı/i.test(msg) ? T2('Mağazaya ulaşılamadı. İnternet bağlantını kontrol edip tekrar dene.') : T2('Satın alma tamamlanamadı. Biraz sonra tekrar dene.'), 'bad'); }
    }
    Premium.busy = false;
    Tokens.refreshUI();
    return ok;
  },
  // açık 3D ekrandaki ve mağaza penceresindeki bakiyeyi günceller
  refreshUI() {
    try { document.querySelectorAll('.h3-ap').forEach((el) => { el.textContent = Tokens.left(); }); } catch (e) { /* yok */ }
    try { const b = document.querySelector('.tk-bal b'); if (b) b.textContent = Tokens.left(); } catch (e) { /* yok */ }
  },
  shop() {
    const T2 = (q) => (typeof I18N !== 'undefined' && I18N.t ? I18N.t(q) : q);
    const esc = (t) => (typeof U !== 'undefined' && U.esc ? U.esc(t) : String(t));
    const can = !!Tokens.plugin();
    const w = Tokens.wk();
    const rows = Object.keys(Tokens.PACKS).map((k) => {
      const x = Tokens.PACKS[k], pr = Tokens.price[k];
      const tag = k === 'l' ? `<span class="tk-tag">${esc(T2('En popüler'))}</span>` : k === 'x' ? `<span class="tk-tag">${esc(T2('En iyi değer'))}</span>` : '';
      const btn = !can ? '' : `<button type="button" class="btn btn-play tk-buy" data-tkbuy="${k}"${pr ? '' : ' disabled'}>${pr ? esc(pr.s) : esc(T2('Yakında'))}</button>`;
      return `<div class="tk-row"><span class="tk-n">⭐ ${x.n}</span><span class="tk-l">${esc(T2('Yıldız Token'))}${tag}</span>${btn}</div>`;
    }).join('');
    const m = Game.modal(`<h2>⭐ ${esc(T2('Yıldız Token'))}</h2>
      <p class="tk-bal">${esc(T2('Bakiye'))}: <b>${Tokens.left()}</b> · <small>${esc(T2('Bu hafta'))}: ${Tokens.weekLeft()}/${Tokens.weekly()}${w.ads - w.adUsed > 0 ? ` · ${esc(T2('Reklamla'))}: ${w.ads - w.adUsed}` : ''} · ${esc(T2('Satın alınan'))}: ${Tokens.bought()}</small></p>
      <p class="muted">${esc(T2('Haritadaki mekânlarda ve evde her aktivite 1 token harcar. Haftalık tokenler her hafta yenilenir; satın aldığın tokenler kaybolmaz ve tüm kariyerlerinde geçerlidir.'))}</p>
      <div class="tk-list">${rows}</div>
      ${can ? '' : `<p class="muted">${esc(T2('Token paketleri mağaza uygulamasında satın alınabilir.'))}</p>`}`, [{ t: T2('Kapat'), cls: 'btn-ghost' }]);
    const bind = (root) => {
      if (!root || !root.querySelectorAll) return;
      root.querySelectorAll('[data-tkbuy]').forEach((b) => { b.onclick = () => { Tokens.buy(b.dataset.tkbuy); }; });
    };
    bind(m && m.nodeType ? m : document.getElementById('modal'));
    if (can && !Tokens.loaded) Tokens.load().then(() => {
      document.querySelectorAll('[data-tkbuy]').forEach((b) => { const pr = Tokens.price[b.dataset.tkbuy]; if (pr) { b.textContent = pr.s; b.disabled = false; } });
    });
  },
};
// 3D ev ve mekânlardaki "⭐ N token" göstergesine dokununca token penceresi açılır
try {
  document.addEventListener('click', (e) => { const t = e.target && e.target.closest && e.target.closest('.h3-apb'); if (t && typeof Game !== 'undefined' && Game.state) Tokens.shop(); }, true);
  const css = document.createElement('style');
  css.textContent = '.h3-apb{cursor:pointer}.tk-list{display:flex;flex-direction:column;gap:8px;margin:10px 0}.tk-row{display:flex;align-items:center;gap:10px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.1);border-radius:12px;padding:10px 12px}.tk-n{font-weight:800;color:#ffcf3f;min-width:64px}.tk-l{flex:1;min-width:0;display:flex;flex-direction:column}.tk-tag{font-size:11px;color:#7fe0a5}.tk-buy{flex:none;min-width:92px}.tk-bal b{color:#ffcf3f}';
  document.head.appendChild(css);
} catch (e) { /* yok */ }
// açılışta yedek ve mağaza kayıtlarından satın alınan tokenleri geri getir (mağaza bilgisi gelene kadar birkaç kez dener)
(function () {
  let n = 0;
  const go = () => { n += 1; if (typeof RCStore !== 'undefined' && RCStore.info) { Tokens.restore(); Tokens.load(); return; } if (n === 1) Tokens.restore(); if (n < 8) setTimeout(go, 5000); };
  setTimeout(go, 3000);
})();
