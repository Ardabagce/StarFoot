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
  // günlük sistem (yalnız yeni oyuncular, js/tokmode.js): hak gerçek günde yenilenir, sayılar uzaktan ayarlanabilir
  daily() { try { return typeof TokMode !== 'undefined' && TokMode.on(); } catch (e) { return false; } },
  weekly() { if (Tokens.daily()) { const c = TokMode.cfg(), t = Tokens.tier(); return t === 'dia' ? c.dia : t === 'prem' ? c.prem : c.free; } return Tokens.WEEK[Tokens.tier()]; },
  adMax() { return Tokens.daily() ? TokMode.cfg().ads : Tokens.AD_MAX; },
  // metin: haftalık / günlük sürüm
  per(w, d) { return Tokens.daily() ? d : w; },
  DAY_KEY: 'sf_tokday',

  // bu haftanın kaydı (kariyere bağlı): used = harcanan haftalık, ads = reklamla kazanılan, adUsed = harcanan reklam tokeni
  wk() {
    if (Tokens.daily()) {
      // günlük kayıt tüm kariyerler için ortak (kariyer değiştirerek yeni hak alınmaz)
      const key = TokMode.day();
      let v = null; try { v = JSON.parse(localStorage.getItem(Tokens.DAY_KEY) || 'null'); } catch (e) { v = null; }
      if (!v || v.w !== key || typeof v.used !== 'number') { v = { w: key, used: 0, ads: 0, adUsed: 0 }; Tokens.saveWk(v); }
      return v;
    }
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
      if (v && typeof v.got === 'number' && typeof v.used === 'number') {
        v.tx = Array.isArray(v.tx) ? v.tx : []; v.pend = Array.isArray(v.pend) ? v.pend : [];
        // idv yok: önceki sürümün kaydı (yalnız mağaza numaraları); dolu ise ilk eşitlemede taşınır (IapTx.sync)
        if (!v.idv && !v.mig) { if (v.got > 0 || v.tx.length) v.mig = 1; else v.idv = 2; }
        return v;
      }
    } catch (e) { /* yok */ }
    // eski sürüm: yalnız bakiye sayısı vardı
    let old = 0; try { old = Math.max(0, parseInt(localStorage.getItem(Tokens.BUY_KEY) || '0', 10) || 0); } catch (e) { old = 0; }
    return old > 0 ? { got: old, used: 0, tx: [], pend: [], mig: 1 } : { got: 0, used: 0, tx: [], pend: [], idv: 2 };
  },
  putRec(v) {
    try { localStorage.setItem(Tokens.REC_KEY, JSON.stringify(v)); } catch (e) { /* yok */ }
    try {
      const F = typeof SaveBak !== 'undefined' && SaveBak.fs && SaveBak.fs();
      if (F) F.writeFile({ path: 'saves/tokens.txt', data: JSON.stringify(v), directory: SaveBak.DIR, encoding: 'utf8', recursive: true }).catch(() => {});
    } catch (e) { /* yok */ }
  },
  saveWk(w) { if (w && String(w.w).charAt(0) === 'D') { try { localStorage.setItem(Tokens.DAY_KEY, JSON.stringify(w)); } catch (e) { /* yok */ } } },
  bought() { const v = Tokens.rec(); return Math.max(0, Math.floor(v.got - v.used)); },
  setBought(n) { const v = Tokens.rec(); v.got = v.used + Math.max(0, Math.floor(n)); Tokens.putRec(v); },
  addBought(n) { const v = Tokens.rec(); v.got += Math.max(0, Math.floor(n || 0)); Tokens.putRec(v); },

  weekLeft() { return Math.max(0, Tokens.weekly() - Tokens.wk().used); },
  adLeft() { const w = Tokens.wk(); return Math.max(0, w.ads - w.adUsed); },
  // hediye tokenler (günlük görev ve seri ödülleri): satın alınanlardan ayrı tutulur, mağaza eşitlemesine/geri yüklemeye girmez,
  // tüm kariyerlerde geçerlidir; satın alınanlardan önce harcanır
  GIFT_KEY: 'sf_tokens_gift',
  gift() { try { return Math.max(0, parseInt(localStorage.getItem(Tokens.GIFT_KEY) || '0', 10) || 0); } catch (e) { return 0; } },
  addGift(n) { const v = Math.min(999, Tokens.gift() + Math.max(0, Math.floor(n || 0))); try { localStorage.setItem(Tokens.GIFT_KEY, String(v)); } catch (e) { /* yok */ } },
  left() { return Tokens.weekLeft() + Tokens.adLeft() + Tokens.gift() + Tokens.bought(); },
  has() { return Tokens.left() > 0; },

  // reklamla token: yalnız bedava oyuncu, haftada en fazla 2
  adsLeft() { return Tokens.paid() ? 0 : Math.max(0, Tokens.adMax() - Tokens.wk().ads); },
  canAd() { return Tokens.adsLeft() > 0 && typeof Ads !== 'undefined' && !!Ads.show; },

  // 1 token harcar: önce haftalık, sonra reklamla kazanılan, sonra hediye, en son satın alınan. Harcanamazsa false.
  // ctx: { k: mekân anahtarı ('home' = ev), a: aktivite } → 'sf:token' olayıyla diğer sistemlere (Yıldız Hayatı, görevler) bildirilir
  spend(ctx) {
    const w = Tokens.wk();
    let src = false;
    if (Tokens.weekLeft() > 0) { w.used += 1; Tokens.saveWk(w); src = 'week'; }
    else if (Tokens.adLeft() > 0) { w.adUsed += 1; Tokens.saveWk(w); src = 'ad'; }
    else if (Tokens.gift() > 0) { try { localStorage.setItem(Tokens.GIFT_KEY, String(Tokens.gift() - 1)); } catch (e) { /* yok */ } src = 'gift'; }
    else if (Tokens.bought() > 0) { const v = Tokens.rec(); v.used += 1; Tokens.putRec(v); src = 'buy'; }
    if (src) { try { document.dispatchEvent(new CustomEvent('sf:token', { detail: Object.assign({ src }, ctx || {}) })); } catch (e) { /* yok */ } }
    return src;
  },

  // reklam izlet, tamamlanırsa +1 token (Promise<boolean>)
  watchAd() {
    if (!Tokens.canAd()) return Promise.resolve(false);
    return Promise.resolve(Ads.show()).then((ok) => {
      if (!ok) return false;
      const w = Tokens.wk();
      if (w.ads >= Tokens.adMax()) return false;
      w.ads += 1; Tokens.saveWk(w);
      try { Game.save(); } catch (e) { /* yok */ }
      return true;
    }).catch(() => false);
  },

  // token bitince gösterilecek pencere: bedava oyuncuya reklam, ücretliye bilgi. after(): token kazanıldıysa
  // (reklamla ya da token mağazasından satın alınca) işlem kaldığı yerden sürer
  ask(after) {
    const T2 = (x) => (typeof I18N !== 'undefined' && I18N.t ? I18N.t(x) : x);
    const esc = (t) => (typeof U !== 'undefined' && U.esc ? U.esc(t) : String(t));
    const shopBtn = (big) => ({ t: big ? Paywall.cta(Icon('shop'), esc(T2('Token satın al'))) : esc(T2('Token satın al')), cls: big ? 'btn-big pw-cta' : 'btn-ghost', fn: () => setTimeout(() => Tokens.shop({ need: 1, after }), 60) });
    if (Tokens.canAd()) {
      Paywall.open({ kind: 'tok', mini: true, heroCls: 'pw-dim', title: esc(T2('Yıldız Tokenin bitti')), sub: esc(T2('Kısa bir reklam izleyerek 1 Yıldız Token kazanabilirsin.')),
        hero: `<span class="pw-pill">${esc(T2(Tokens.per('Bu hafta kalan reklam hakkı', 'Bugün kalan reklam hakkı')))}:<b>${Tokens.adsLeft()}/${Tokens.adMax()}</b></span>`,
        btns: [
          { t: Paywall.cta(Icon('play'), esc(T2('Reklam izle'))), cls: 'btn-big pw-cta', fn: () => { Tokens.watchAd().then((ok) => { if (ok) { if (after) after(); } else if (Game.toast) Game.toast(T2('Reklam tamamlanmadı'), 'bad'); }); } },
          shopBtn(false),
          { t: T2('Vazgeç'), cls: 'btn-ghost pw-link' },
        ] });
      return;
    }
    const msg = Tokens.daily() ? (Tokens.paid() ? 'Bugünkü Yıldız Tokenlerin bitti. Yarın yenilenir.' : 'Bugünkü Yıldız Tokenlerin ve reklam hakların bitti. Yarın yenilenir.')
      : Tokens.paid() ? 'Bu haftaki Yıldız Tokenlerin bitti. Yeni hafta başladığında yenilenir.' : 'Bu haftaki Yıldız Tokenlerin ve reklam hakların bitti. Yeni hafta başladığında yenilenir.';
    Paywall.open({ kind: 'tok', mini: true, heroCls: 'pw-dim', title: esc(T2('Yıldız Tokenin bitti')), sub: esc(T2(msg)),
      btns: [shopBtn(true), { t: T2('Tamam'), cls: 'btn-ghost pw-link' }] });
  },

  // ---------- token paketleri (tekrar alınabilir, App Store / Google Play) ----------
  PACKS: {
    s: { id: 'starfoot_tok_10', n: 15 },
    m: { id: 'starfoot_tok_25', n: 35 },
    l: { id: 'starfoot_tok_70', n: 100 },
    x: { id: 'starfoot_tok_160', n: 220 },
  },
  // başlangıç paketi: bir kerelik (kalıcı ürün) 40 token + her kariyerde 4 şık parça
  STARTER: { id: 'starfoot_starter', n: 40, items: ['tux', 'leather', 'sunglasses', 'chain'] },
  STARTER_KEY: 'sf_starter',
  // ilk token paketinde iki katı; Premium / Premium+ / Diamond sahiplerine her pakette +%20
  bonusOf(v, base) {
    let n = base, why = [];
    if (!v.first) { n += base; why.push('x2'); }
    if (Tokens.paid()) { const b = Math.ceil(base * 0.2); n += b; why.push('+20%'); }
    return { n, why };
  },
  price: {},
  loaded: false,
  plugin() { try { return typeof Premium !== 'undefined' && Premium.available() ? Premium.plugin() : null; } catch (e) { return null; } },
  async load() {
    const P = Tokens.plugin();
    if (!P) return false;
    try {
      const r = await P.getProducts({ productIdentifiers: Object.values(Tokens.PACKS).map((x) => x.id).concat([Tokens.STARTER.id]), productType: 'inapp' });
      (r && r.products || []).forEach((pr) => { const k = pr.identifier === Tokens.STARTER.id ? 'starter' : Object.keys(Tokens.PACKS).find((q) => Tokens.PACKS[q].id === pr.identifier); if (k) Tokens.price[k] = { s: pr.priceString, n: Number(pr.price) || 0, c: pr.currencyCode || '' }; });
      Tokens.loaded = true;
      return true;
    } catch (e) { return false; }
  },
  isMine(pid) { return pid === Tokens.STARTER.id || Object.values(Tokens.PACKS).some((q) => q.id === pid); },
  // dosya yedeği ve mağaza kayıtlarından alınan paketleri geri getirir (sayılmış işlem tekrar sayılmaz; bkz. IapTx)
  async restore() {
    let b = null;
    try {
      const F = typeof SaveBak !== 'undefined' && SaveBak.fs && SaveBak.fs();
      if (F) {
        const r = await F.readFile({ path: 'saves/tokens.txt', directory: SaveBak.DIR, encoding: 'utf8' });
        const x = JSON.parse(r.data);
        if (x && typeof x.got === 'number' && typeof x.used === 'number') b = x;
      }
    } catch (e) { /* yedek yok */ }
    // dosya okuması bitti: kayıt şimdi okunup aynı adımda yazılır (araya giren satın alma / harcama kaybolmaz)
    const v = Tokens.rec();
    if (b) {
      v.got = Math.max(v.got, b.got); v.used = Math.max(v.used, b.used);
      if (b.first) v.first = 1;
      IapTx.merge(v, b);
      if (IapTx.oldData(b, b.got)) { v.mig = 1; delete v.idv; }
    }
    try {
      const info = typeof RCStore !== 'undefined' && RCStore.info;
      IapTx.sync(v, info, Tokens.isMine, (pid, ids) => Tokens.credit(v, pid, ids), (pid) => pid === Tokens.STARTER.id);
    } catch (e) { /* yok */ }
    Tokens.putRec(v);
    Tokens.grantStarter();
  },
  // bir mağaza işlemini sayar (aynı işlem bir kez); tid: numara ya da numaralar (RevenueCat + mağaza).
  // eklenen token sayısını döner (0 = eklenmedi)
  credit(v, pid, tid) {
    IapTx.norm(v);
    const ids = (Array.isArray(tid) ? tid : [tid]).filter(Boolean).map(String);
    if (pid === Tokens.STARTER.id) {
      // başlangıç paketi tek seferlik: işlem numarası ne olursa olsun bir kez sayılır
      try { localStorage.setItem(Tokens.STARTER_KEY, '1'); } catch (e) { /* yok */ }
      IapTx.add(v, ids);
      if (v.tx.indexOf('starter') >= 0) return 0;
      IapTx.add(v, ['starter']);
      v.got += Tokens.STARTER.n;
      return Tokens.STARTER.n;
    }
    const x = Object.values(Tokens.PACKS).find((q) => q.id === pid);
    if (!x || !ids.length) return 0;
    if (ids.some((id) => IapTx.has(v, id))) { IapTx.add(v, ids); return 0; }
    IapTx.add(v, ids);
    const b = Tokens.bonusOf(v, x.n);
    v.first = 1;
    v.got += b.n;
    return b.n;
  },
  starterOwned() { try { return localStorage.getItem(Tokens.STARTER_KEY) === '1'; } catch (e) { return false; } },
  // başlangıç paketinin kıyafetleri: sahibi olunca her kariyerin gardırobuna eklenir
  grantStarter() {
    try {
      if (!Tokens.starterOwned() || typeof Game === 'undefined' || !Game.state || !Game.p) return;
      const p = Game.p;
      if (!p.wardrobe || typeof p.wardrobe !== 'object') p.wardrobe = { own: {}, wear: null, acc: {} };
      if (!p.wardrobe.own) p.wardrobe.own = {};
      let add = false;
      Tokens.STARTER.items.forEach((k) => { if (!p.wardrobe.own[k]) { p.wardrobe.own[k] = 1; add = true; } });
      if (add) Game.save();
    } catch (e) { /* yok */ }
  },
  async buy(k) {
    const P = Tokens.plugin(), x = k === 'starter' ? Tokens.STARTER : Tokens.PACKS[k];
    if (k === 'starter' && Tokens.starterOwned()) return false;
    const T2 = (q) => (typeof I18N !== 'undefined' && I18N.t ? I18N.t(q) : q);
    if (!P || !x || Premium.busy) return false;
    // meşgul işareti beklemeden önce: ürün yüklenirken ikinci dokunuş ikinci satın alma penceresi açmasın
    Premium.busy = true;
    if (!Tokens.price[k]) { await Tokens.load(); if (!Tokens.price[k]) { Premium.busy = false; Game.toast(T2('Token paketleri çok yakında!'), 'info'); return false; } }
    let ok = false;
    try {
      Premium.track('token_tap', { item_id: x.id });
      const t = await P.purchaseProduct({ productIdentifier: x.id, productType: 'inapp', quantity: 1 });
      if (t) {
        const v = IapTx.norm(Tokens.rec());
        // RevenueCat numarası (geri yüklemede görülen) + mağaza numarası birlikte kaydedilir
        const ids = [t.rcId, t.storeId || t.transactionId].filter(Boolean).map(String);
        const seen = ids.some((id) => IapTx.has(v, id));
        // RevenueCat numarası bilinmiyorsa: bekleyen işaret; geri yüklemede bu ürünün ilk yeni işlemi onu tüketir
        if (!t.rcId && k !== 'starter' && !seen) { if (!ids.length) ids.push('l' + Date.now()); v.pend.push({ pid: x.id, sid: ids[0], t: Date.now() }); }
        const added = Tokens.credit(v, x.id, ids);
        Tokens.putRec(v);
        if (k === 'starter') Tokens.grantStarter();
        ok = true;
        const pr = Tokens.price[k] || {};
        const m = { item_id: x.id, item_name: 'StarFoot Tokens ' + x.n };
        if (pr.n) m.value = pr.n;
        if (pr.c) m.currency = pr.c;
        if (t.transactionId) m.transaction_id = String(t.transactionId);
        Premium.track('token_purchase', m);
        Premium.track('purchase', m);
        Game.toast(`⭐ +${added || x.n} ${T2('Yıldız Token')}${k === 'starter' ? ' · ' + T2('Yeni kıyafetler gardırobunda') : ''}`, 'good');
      }
    } catch (e) {
      const msg = String((e && (e.message || e.code)) || e);
      if (!Premium.pendingMsg(msg, x.id) && !/cancel/i.test(msg)) { Premium.track('premium_fail', { reason: msg.slice(0, 90), item_id: x.id }); Game.toast(/not found|network|offline|internet|çevrimdışı/i.test(msg) ? T2('Mağazaya ulaşılamadı. İnternet bağlantını kontrol edip tekrar dene.') : T2('Satın alma tamamlanamadı. Biraz sonra tekrar dene.'), 'bad'); }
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
  // opts: { need: n, after: fn } — token yetmediği için açıldıysa, satın almadan sonra bakiye yeterse pencere kapanır
  // ve after() ile işlem (aktivite, seyahat) kaldığı yerden sürer; yetmezse pencere açık kalır ve kalan miktar gösterilir.
  _sess: 0,
  _opts: null,
  shop(opts) {
    opts = opts || {};
    const T2 = (q) => (typeof I18N !== 'undefined' && I18N.t ? I18N.t(q) : q);
    const esc = (t) => (typeof U !== 'undefined' && U.esc ? U.esc(t) : String(t));
    if (!opts._re) { Tokens._sess += 1; Tokens._opts = { need: Math.max(0, Math.floor(+opts.need || 0)), after: typeof opts.after === 'function' ? opts.after : null }; }
    const sess = Tokens._sess, o = Tokens._opts || {};
    const can = !!Tokens.plugin();
    const w = Tokens.wk();
    const rv = Tokens.rec();
    const left = Tokens.left();
    const BONUS = { m: 17, l: 33, x: 47 };
    const COINS = { s: 1, m: 2, l: 3, x: 4 };
    const cards = Object.keys(Tokens.PACKS).map((k) => {
      const x = Tokens.PACKS[k], pr = Tokens.price[k], bo = Tokens.bonusOf(rv, x.n);
      const rib = k === 'l' ? `<span class="pw-ribbon">${esc(T2('En popüler'))}</span>` : k === 'x' ? `<span class="pw-ribbon">${esc(T2('En iyi değer'))}</span>` : '';
      const get = bo.n > x.n ? `<span class="tk-get">${esc(T2('Sana'))}: ${bo.n}${bo.why.map((y) => `<i>${esc(y)}</i>`).join('')}</span>` : '';
      const btn = !can ? '' : `<button type="button" class="btn tk-buy" data-tkbuy="${k}"${pr ? '' : ' disabled'}>${pr ? esc(pr.s) : esc(T2('Yakında'))}</button>`;
      return `<div class="tk-pack k-${k}${k === 'l' ? ' pop' : ''}${k === 'x' ? ' best' : ''}">${rib}${Paywall.coins(COINS[k] || 1)}<b class="tk-amt">${x.n}</b><span class="tk-unit">${esc(T2('Yıldız Token'))}</span><span class="tk-use">${esc(T2('{n} aktivite').replace('{n}', bo.n))}</span>${get}<span class="tk-val">${BONUS[k] ? esc(T2('+%{p} bonus').replace('{p}', BONUS[k])) : ''}</span>${btn}</div>`;
    }).join('');
    const st = Tokens.STARTER, spr = Tokens.price.starter;
    const starter = Tokens.starterOwned() || !can || !spr ? '' : `<div class="tk-starter pw-feat"><span class="pw-ribbon">${esc(T2('Tek seferlik'))}</span><span class="tk-st-ic">${Icon('gift')}</span><span class="tk-st-t"><b>${esc(T2('Başlangıç paketi'))}</b><span>${Paywall.coin()}${st.n} ${esc(T2('Yıldız Token'))} <em class="tk-use">${esc(T2('{n} aktivite').replace('{n}', st.n))}</em></span></span><small>+ ${esc(T2('smokin, deri ceket, güneş gözlüğü ve zincir (her kariyerde)'))}</small><button type="button" class="btn tk-buy" data-tkbuy="starter">${esc(spr.s)}</button></div>`;
    const need = o.need && left < o.need ? Paywall.need(o.need, left) : '';
    const okb = opts._got > 0 ? `<div class="pw-ok" role="status">${Paywall.check}<span>${esc(T2('+{n} Yıldız Token hesabına eklendi').replace('{n}', opts._got))}${opts._st ? ' · ' + esc(T2('Yeni kıyafetler gardırobunda')) : ''}</span></div>` : '';
    const first = !rv.first ? `<div class="pw-perk">${Icon('gift')}<span>${esc(T2('İlk token alımında iki katı token!'))}</span></div>` : '';
    const prem = Tokens.paid() ? `<div class="pw-perk">${Icon('star')}<span>${esc(T2('Premium ayrıcalığı: her pakette +%20 token'))}</span></div>` : '';
    const bal = `<div class="tk-bal pw-bal${opts._got > 0 ? ' pulse' : ''}"><span>${esc(T2('Bakiyen'))}</span><b>${left}</b><small>${esc(T2(Tokens.per('Bu hafta', 'Bugün')))}: ${Tokens.weekLeft()}/${Tokens.weekly()}${w.ads - w.adUsed > 0 ? ` · ${esc(T2('Reklamla'))}: ${w.ads - w.adUsed}` : ''} · ${esc(T2('Satın alınan'))}: ${Tokens.bought()}</small></div>`;
    const m = Paywall.open({
      kind: 'tok', wide: true, title: esc(T2('Yıldız Token')), hero: bal + okb,
      body: `${need}${first}${prem}<div class="tk-grid">${cards}</div>${starter}
        <p class="pw-fine">${esc(T2(Tokens.per('Haritadaki mekânlarda ve evde her aktivite 1 token harcar. Haftalık tokenler her hafta yenilenir; satın aldığın tokenler kaybolmaz ve tüm kariyerlerinde geçerlidir.', 'Haritadaki mekânlarda ve evde her aktivite 1 token harcar. Günlük tokenler her gün yenilenir; satın aldığın tokenler kaybolmaz ve tüm kariyerlerinde geçerlidir.')))}</p>
        ${can ? '' : `<p class="pw-fine">${esc(T2('Token paketleri mağaza uygulamasında satın alınabilir.'))}</p>`}`,
      foot: can ? Paywall.trust([T2('Abonelik yok'), T2('Satın aldığın tokenler kaybolmaz'), T2('Tüm kariyerlerinde geçerli'), T2(Paywall.store())]) : '',
      btns: [{ t: T2('Kapat'), cls: 'btn-ghost pw-link' }],
    });
    const root = m && m.nodeType ? m : document.getElementById('modal');
    const card = root && root.querySelector && root.querySelector('.modal-card');
    if (card) card.dataset.tks = String(sess);
    // başlangıç paketi teklifi görüldü (token mağazasında; kaynak: mağaza)
    if (starter && !opts._re) { try { Premium.track('starter_view', { source: 'shop' }); } catch (e) { /* yok */ } }
    const bind = (r) => {
      if (!r || !r.querySelectorAll) return;
      r.querySelectorAll('[data-tkbuy]').forEach((b) => {
        b.onclick = () => {
          const k = b.dataset.tkbuy, before = Tokens.bought();
          b.classList.add('busy');
          // satın alma: önceki sürümle aynı çağrı (Tokens.buy(k)); yalnız sonuç pencereye yansıtılır
          Tokens.buy(b.dataset.tkbuy).then((ok) => { b.classList.remove('busy'); if (ok) Tokens.afterBuy(sess, k, Tokens.bought() - before); }, () => b.classList.remove('busy'));
        };
      });
    };
    bind(root);
    if (can && !Tokens.loaded) Tokens.load().then(() => {
      if (sess !== Tokens._sess) return;
      document.querySelectorAll('[data-tkbuy]').forEach((b) => { const pr = Tokens.price[b.dataset.tkbuy]; if (pr) { b.textContent = pr.s; b.disabled = false; } });
      // başlangıç paketi fiyatı sonradan geldiyse pencereyi yeniden çiz
      if (Tokens.price.starter && !Tokens.starterOwned() && !Premium.busy && !document.querySelector('[data-tkbuy="starter"]') && document.querySelector('#modal:not(.hidden) .tk-grid')) Tokens.shop({ _re: true });
    });
    return m;
  },
  // başarılı satın almadan sonra (pencere hâlâ açıksa): gereken token tamamlandıysa pencere kapanır ve işlem sürer,
  // değilse pencere yeni bakiye, kalan miktar ve teşekkür satırıyla yeniden çizilir
  afterBuy(sess, k, added) {
    const card = document.querySelector('#modal:not(.hidden) .pw-k-tok');
    if (!card || card.dataset.tks !== String(sess) || sess !== Tokens._sess) return;
    const o = Tokens._opts || {};
    if (o.need && o.after && Tokens.left() >= o.need) {
      const fn = o.after;
      Tokens._opts = null;
      Paywall.close();
      setTimeout(() => { try { fn(); } catch (e) { console.error(e); } }, 120);
      return;
    }
    Tokens.shop({ _re: true, _got: Math.max(0, added || 0), _st: k === 'starter' });
  },
};
// 3D ev ve mekânlardaki "⭐ N token" göstergesine dokununca token penceresi açılır
try {
  document.addEventListener('click', (e) => { const t = e.target && e.target.closest && e.target.closest('.h3-apb'); if (t && typeof Game !== 'undefined' && Game.state) Tokens.shop(); if (Tokens.starterOwned()) Tokens.grantStarter(); }, true);
  const css = document.createElement('style');
  css.textContent = '.h3-apb{cursor:pointer}'; // mağaza görünümü: css/paywall.css
  document.head.appendChild(css);
} catch (e) { /* yok */ }
// açılışta yedek ve mağaza kayıtlarından satın alınan tokenleri geri getir (mağaza bilgisi gelene kadar birkaç kez dener)
(function () {
  let n = 0;
  const go = () => { n += 1; if (typeof RCStore !== 'undefined' && RCStore.info) { Tokens.restore(); Tokens.load(); return; } if (n === 1) Tokens.restore(); if (n < 8) setTimeout(go, 5000); };
  setTimeout(go, 3000);
})();
