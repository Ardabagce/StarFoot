// Yılbaşı indirimi duyurusu (yalnız görünüm ve yönlendirme; satın alma mantığına ve fiyatlara dokunmaz).
// Mağazalarda Premium, Premium+, Diamond ve yükseltmeleri %30 indirimli (1 Ocak 2027'ye kadar). Bu dosya:
//  • Premium / Premium+ / Diamond satın alma pencerelerine "Yılbaşı indirimi · %30 · 1 Ocak'a kadar · n gün kaldı" rozeti,
//  • ana sayfada (Ev sekmesi) kapatılabilir ince bir bant (kapatılınca 1 gün görünmez; son 3 günde bir kez daha),
//  • kampanya boyunca en fazla ÜÇ kez hatırlatma penceresi (ilk, son 7 gün ve son 3 gün): günün tek hatırlatması sayılır,
//    o gün başka bir tanıtım görüldüyse açılmaz, yalnız ana ekranda, başka pencere açık değilken, en az bir maç oynamış oyuncuya.
// Diamond sahibine hiçbir şey gösterilmez. Satın alma yapılamayan yerde (web) hiçbir şey gösterilmez.
// 1 Ocak 2027 00:00 (TR) itibarıyla hepsi kendiliğinden kaybolur; yeni sürüm gerekmez.
// 1.0.41+: panelde (duel.bagce.dev/admin › Uygulama › Kampanya) kampanya tanımlıysa tarih, oran, ürünler, başlık ve hatırlatma
// sayısı oradan gelir (panelde kapalıysa kampanya yoktur); tanımlı değilse yukarıdaki yılbaşı takvimi aynen geçerlidir.
// Fiyatlar her zaman mağazadan okunur; burada yalnız duyuru ve yönlendirme vardır.
const Sale = {
  START0: Date.parse('2026-12-12T00:00:00+03:00'),
  END0: Date.parse('2027-01-01T00:00:00+03:00'),
  K0: 'starfoot_sale26',
  DAY: 86400000,
  T(x) { return typeof I18N !== 'undefined' && I18N.t ? I18N.t(x) : x; },
  // geçerli kampanya: panelden (remote) ya da uygulamanın kendi yılbaşı takvimi; panelde kapalıysa null
  cur() {
    try {
      if (typeof Remote !== 'undefined' && Remote.hasSale()) { const r = Remote.sale(); return r ? Object.assign({ remote: true }, r) : null; }
    } catch (e) { /* yok */ }
    return { remote: false, start: Sale.START0, end: Sale.END0, pct: 30, items: ['prem', 'plus', 'dia'], band: true, remind: 3, title: '' };
  },
  get START() { const c = Sale.cur(); return c ? c.start : 0; },
  get END() { const c = Sale.cur(); return c ? c.end : 0; },
  get K() { const c = Sale.cur(); return c && c.remote ? 'sf_sale_' + c.start : Sale.K0; },
  now() { return typeof Remote !== 'undefined' && Remote.hasSale() ? Remote.now() : Date.now(); },
  items() { const c = Sale.cur(); return c ? c.items : []; },
  title() { const c = Sale.cur(); return c && c.remote ? (c.title || Sale.T('İndirim')) : Sale.T('Yılbaşı indirimi'); },
  emo() { const c = Sale.cur(); return c && c.remote ? '🏷️' : '🎄'; },
  pctTxt() { const c = Sale.cur(), n = c ? c.pct : 30; return n === 30 ? Sale.T('%30 indirim') : Sale.T('%{n} indirim').replace('{n}', n); },
  get() { try { return JSON.parse(localStorage.getItem(Sale.K) || '{}') || {}; } catch (e) { return {}; } },
  put(o) { try { localStorage.setItem(Sale.K, JSON.stringify(o)); } catch (e) { /* yok */ } },
  on() {
    const c = Sale.cur();
    if (!c || (typeof Remote !== 'undefined' && Remote.off('sale'))) return false;
    const n = Sale.now();
    return n >= c.start && n < c.end && typeof Premium !== 'undefined' && Premium.available();
  },
  // geri sayım: "12 gün 04:31:20" (son gün yalnız saat); her saniye yalnız ekrandaki [data-sale-cd] metinleri güncellenir
  clock() {
    const ms = Math.max(0, Sale.END - Sale.now()), t = Math.floor(ms / 1000), d = Math.floor(t / 86400);
    const p2 = (n) => String(n).padStart(2, '0'), hms = `${p2(Math.floor(t % 86400 / 3600))}:${p2(Math.floor(t % 3600 / 60))}:${p2(t % 60)}`;
    return d >= 1 ? `${Sale.T('{n} gün').replace('{n}', d)} ${hms}` : hms;
  },
  tick() {
    if (Sale._iv) return;
    Sale._iv = setInterval(() => {
      const els = document.querySelectorAll('[data-sale-cd]');
      if (!els.length || !Sale.on()) { clearInterval(Sale._iv); Sale._iv = 0; return; }
      const c = Sale.clock();
      els.forEach((e) => { if (e.textContent !== c) e.textContent = c; });
    }, 1000);
  },
  daysLeft() { return Math.max(1, Math.ceil((Sale.END - Sale.now()) / Sale.DAY)); },
  leftTxt() { const d = Sale.daysLeft(); return d <= 1 ? Sale.T('Son gün!') : Sale.T('{n} gün kaldı').replace('{n}', d); },
  // oyuncunun alabileceği bir sonraki indirimli ürün: Premium yoksa Premium, Premium+ yoksa Premium+, yoksa Diamond
  next() {
    if (typeof Diamond !== 'undefined' && Diamond.active) return null;
    const plus = typeof Plus !== 'undefined' && Plus.active;
    if (!plus && !Premium.active) return 'prem';
    if (!plus) return 'plus';
    return typeof Diamond !== 'undefined' ? 'dia' : null;
  },
  // kampanyadaki ürünlerden oyuncunun alabileceği ilki (yılbaşı takviminde next() ile aynı)
  nextIn() {
    const k = Sale.next(); if (!k) return null;
    const it = Sale.items(), order = ['prem', 'plus', 'dia'];
    return order.slice(order.indexOf(k)).find((x) => it.includes(x) && (x !== 'dia' || typeof Diamond !== 'undefined')) || null;
  },
  remote() { const c = Sale.cur(); return !!(c && c.remote); },
  txt() { return Sale.remote() ? Sale.T('Sınırlı süre indirim! Kampanya bitince fiyatlar normale dönüyor.') : Sale.T('Yılbaşına özel %30 indirim! İndirim 1 Ocak’ta bitiyor, fiyatlar sonra normale dönüyor.'); },
  // satın alma pencerelerindeki rozet
  badge() {
    const e = (x) => (typeof U !== 'undefined' && U.esc ? U.esc(x) : String(x));
    setTimeout(Sale.tick, 0);
    return `<div class="pw-sale" role="note"><b>${Sale.emo()} ${e(Sale.title())} · ${e(Sale.pctTxt())}</b><span>${e(Sale.T('Bitmesine'))} <i class="sale-cd" data-sale-cd>${e(Sale.clock())}</i></span></div>`;
  },
  // Paywall.open bu pencereye rozet eklensin mi: indirimdeki ürünler ve gerçekten satın alma düğmesi olan pencere
  wants(o) {
    if (o && o.kind === 'sale3') return Sale.on(); // üç seçenekli indirim penceresi: rozet üstte
    if (!Sale.on() || !o || ['prem', 'plus', 'dia'].indexOf(o.kind) < 0 || Sale.items().indexOf(o.kind) < 0) return false;
    return (o.btns || []).some((b) => b && typeof b.fn === 'function' && /pw-cta/.test(b.cls || ''));
  },
  // Hatırlatma ve bant: oyuncunun alabileceği kampanya ürünleri tek pencerede (Premium yoksa Premium · Premium+ · Diamond;
  // Premium varsa Premium+ ve Diamond yükseltmeleri). Yalnız Premium+ sahibine (tek seçenek Diamond) Diamond penceresi açılır.
  open(src) {
    try {
      const it = Sale.items(), opts = Sale.opts().filter((k) => it.includes(k));
      if (!opts.length) return;
      if (opts.length === 1 && opts[0] === 'dia' && typeof Diamond !== 'undefined') { Diamond.pitch(src); return; }
      Sale.choose(src, opts);
    } catch (e) { /* pencere açılamadı */ }
  },
  // oyuncunun alabileceği ürünler (sahip olduğu kapsama göre; Diamond sahibine hiçbiri)
  opts() {
    if (typeof Diamond !== 'undefined' && Diamond.active) return [];
    const plus = typeof Plus !== 'undefined' && Plus.active, prem = typeof Premium !== 'undefined' && Premium.active;
    const r = [];
    if (!plus && !prem) r.push('prem');
    if (!plus && typeof Plus !== 'undefined') r.push('plus');
    if (typeof Diamond !== 'undefined') r.push('dia');
    return r;
  },
  // ürünün mağazadan gelen güncel fiyatı (yükseltme fiyatı dahil); gelmediyse '' (o ürün gösterilmez)
  priceOf(k) {
    try {
      if (k === 'prem') return Premium.loaded ? Premium.price || '' : '';
      if (k === 'plus') return Plus.priceOf(Plus.key()) || '';
      if (k === 'dia') return Diamond.priceOf(Diamond.key()) || '';
    } catch (e) { /* yok */ }
    return '';
  },
  // fiyatı henüz gelmeyen ürünler için mağazadan yükleme (her ürünün kendi yükleyicisi)
  loadPrices(opts) {
    const L = [];
    try {
      if (opts.includes('prem') && !Sale.priceOf('prem')) L.push(Premium.loadProduct());
      if (opts.includes('plus') && !Sale.priceOf('plus')) L.push(Plus.load());
      if (opts.includes('dia') && !Sale.priceOf('dia')) L.push(Diamond.load());
    } catch (e) { /* yok */ }
    const all = Promise.all(L.map((p) => Promise.resolve(p).catch(() => false)));
    return Promise.race([all, new Promise((r) => setTimeout(r, 8000))]);
  },
  // üç seçenekli pencere: her ürün kendi fiyatı, tek satırlık farkı ve kendi satın alma düğmesiyle.
  // Satın alma mevcut fonksiyonlarla (Premium.buy / Plus.buy / Diamond.buy): çift satın alma koruması, bekleyen ödeme ve geri yükleme aynen.
  // sub: isteğe bağlı alt başlık (ör. hatırlatma metni). Diamond satırı yoksa altta Diamond tanıtım kartı (eskisi gibi).
  // Kurucu Destekçi rozeti: dönem bitene kadar Diamond satırında gerçek bitiş tarihiyle (geri sayım yok)
  founderLine() {
    try {
      if (typeof FOUNDER_END === 'undefined' || !(Date.now() < FOUNDER_END)) return '';
      const T = Sale.T, e = (x) => (typeof U !== 'undefined' && U.esc ? U.esc(String(x)) : String(x));
      const lang = (typeof I18N !== 'undefined' && I18N.lang) || 'tr';
      let d = '';
      try { d = new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(FOUNDER_END - 864e5)); } catch (x) { d = new Date(FOUNDER_END - 864e5).toISOString().slice(0, 10); }
      return `<p class="sl3-fnd">${typeof Diamond !== 'undefined' && Diamond.gem ? Diamond.gem(13) : '◆'}<span>${e(T('Kurucu Destekçi rozeti: {d} tarihine kadar Diamond alanlara özel, kalıcı')).replace('{d}', `<b data-noi18n>${e(d)}</b>`)}</span></p>`;
    } catch (x) { return ''; }
  },
  choose(src, opts, sub, top) {
    const T = Sale.T, e = (x) => (typeof U !== 'undefined' && U.esc ? U.esc(String(x)) : String(x));
    const can = typeof Premium !== 'undefined' && Premium.available();
    if (!can || !opts || !opts.length) return null;
    const prem = Premium.active, plus = typeof Plus !== 'undefined' && Plus.active;
    const tok = 'sl' + Date.now().toString(36);
    const row = (k) => {
      const pr = Sale.priceOf(k);
      if (!pr) return '';
      if (k === 'prem') return `<div class="sl3-r prem"><div class="sl3-h"><b lang="en">Premium</b></div><p>${e(T('Reklamsız oyun, altın rozet, Starpedia ve lüks yaşam'))}</p><button type="button" class="btn btn-big pw-cta sl3-b" data-sl3="prem">${Paywall.cta(Icon('star'), 'Premium al', pr)}</button></div>`;
      if (k === 'plus') return `<div class="sl3-r plus"><div class="sl3-h"><b lang="en">Premium+</b><small class="pw-best">${e(T('En iyi değer'))}</small></div><p>${e(prem ? T("Premium'una ekle: kaleci kariyeri, 10 kariyer slotu, geri al ve 2 oyun modu") : T("Premium'un tamamı + kaleci kariyeri, 10 kariyer slotu, geri al ve 2 oyun modu"))}</p><button type="button" class="btn btn-big pw-plusalt sl3-b" data-sl3="plus">${Paywall.cta(Icon('star'), prem ? "Premium+'a yükselt" : 'Premium+ al', pr)}</button></div>`;
      const up = typeof Diamond !== 'undefined' && Diamond.key() !== 'full';
      return `<div class="sl3-r dia"><div class="sl3-h"><b lang="en">Diamond</b></div><p>${e(plus ? T("Premium+'ına ekle: Teknik Direktör modu ve altın koleksiyon") : T("Her şey: Premium+'ın tamamı, 3 oyun modu ve altın koleksiyon"))}</p>${Sale.founderLine()}<button type="button" class="btn btn-big dia-btn sl3-b" data-sl3="dia">${Paywall.cta(Diamond.gem(18), up ? "Diamond'a yükselt" : 'Diamond al', pr)}</button></div>`;
    };
    const rows = () => {
      const h = opts.map(row).join('');
      return h || `<p class="sl3-wait">${e(T(Sale._fail ? 'Mağazaya şu an ulaşılamıyor. İnternet bağlantını kontrol edip tekrar dene.' : 'Fiyatlar yükleniyor…'))}</p>`;
    };
    const buy = (k) => {
      Paywall.close();
      if (k === 'prem') { Premium.src = src; const was = Premium.active; Promise.resolve(Premium.buy()).then(() => { if (!was && Premium.active) Paywall.thanks('prem'); }); }
      else if (k === 'plus') { const was = Plus.active; Plus.buy(src).then((ok) => { if (ok && !was && Plus.active) Paywall.thanks('plus'); }); }
      else if (k === 'dia') Diamond.buy(src).then((ok) => { if (ok) Paywall.thanks('dia'); });
    };
    const bind = (m) => { if (m && m.querySelectorAll) m.querySelectorAll('[data-sl3]').forEach((b) => { b.onclick = () => buy(b.dataset.sl3); }); };
    Sale._fail = false;
    if (typeof Nudge !== 'undefined' && Nudge.seen) Nudge.seen();
    const m = Paywall.open({
      // üst kısım kısa tutulur (küçük ekranda Premium ilk bakışta görünsün): indirim rozeti ve başlık
      kind: 'sale3', wide: true, heroCls: top ? 'pw-haspv' : '', title: e(T('Hangisi sana uygun?')), sub: sub ? e(T(sub)) : '',
      body: `${top || ''}<div class="sl3" data-sl3tok="${tok}">${rows()}</div>${!opts.includes('dia') && typeof Diamond !== 'undefined' && Diamond.upsell ? Diamond.upsell(src) : ''}`,
      foot: Paywall.trustOnce(),
      btns: [{ t: 'Satın alımları geri yükle', cls: 'btn-ghost pw-link', fn: () => Premium.restore() }, { t: 'Kapat', cls: 'btn-ghost pw-link' }],
    });
    bind(m);
    if (!opts.includes('dia') && typeof Diamond !== 'undefined' && Diamond.bindUp) Diamond.bindUp(m);
    Premium.track('sale_view', { source: src, items: opts.filter((k) => Sale.priceOf(k)).join(',') || 'none' });
    // fiyatı gelmeyen ürün: mağazadan yüklenir, pencere hâlâ açıksa yerinde güncellenir
    if (opts.some((k) => !Sale.priceOf(k))) {
      Sale.loadPrices(opts).then(() => {
        const box = document.querySelector(`#modal:not(.hidden) [data-sl3tok="${tok}"]`);
        if (!box) return;
        if (!opts.some((k) => Sale.priceOf(k))) Sale._fail = true;
        box.innerHTML = rows();
        try { if (typeof UI !== 'undefined' && UI.strip) UI.strip(box); } catch (x) { /* yok */ }
        bind(box);
      });
    }
    return m;
  },
  // ana sayfa bandı: kapatılınca 1 gün görünmez; son 3 güne girilince (önceden kapatılmışsa) bir kez daha görünür
  bandHidden() {
    const x = Sale.get().x;
    if (!x) return false;
    const last3 = Sale.daysLeft() <= 3 && x < Sale.END - 3 * Sale.DAY;
    return !last3 && Date.now() - x < Sale.DAY;
  },
  hub() {
    setTimeout(() => {
      try {
        const old = document.getElementById('sale-band');
        const main = document.getElementById('main');
        const c0 = Sale.cur();
        const ok = Sale.on() && c0 && c0.band && Sale.nextIn() && typeof Game !== 'undefined' && Game.state && Game.tab === 'home' && !Game.inStreet() && !Sale.bandHidden();
        if (!ok || !main) { if (old) old.remove(); }
        else if (!old || !main.contains(old)) {
          if (old) old.remove();
          const el = document.createElement('div');
          el.id = 'sale-band';
          el.className = 'sale-band';
          const plus = typeof Plus !== 'undefined' && Plus.active, dia = typeof Diamond !== 'undefined', it = Sale.items();
          const prem = it.includes('prem') && !plus && !(typeof Premium !== 'undefined' && Premium.active);
          const cta = (prem ? `<span class="sb-c" data-sb="prem">Premium</span>` : '') + (plus || !it.includes('plus') ? '' : `<span class="sb-c" data-sb="plus">Premium+</span>`) + (dia && it.includes('dia') ? `<span class="sb-c dia" data-sb="dia">💎 Diamond</span>` : '');
          el.innerHTML = `<button type="button" class="sb-go"><b>${Sale.emo()} ${U.esc(Sale.title())} · ${U.esc(Sale.pctTxt())}</b><span class="sb-cd">${U.esc(Sale.T('Bitmesine'))} <em data-sale-cd>${U.esc(Sale.clock())}</em></span><span class="sb-cs">${cta}</span></button><button type="button" class="sb-x" aria-label="${U.esc(Sale.T('Kapat'))}">${typeof Icon === 'function' ? Icon('close') : '×'}</button>`;
          el.querySelector('.sb-go').onclick = (ev) => {
            const c = ev.target && ev.target.closest && ev.target.closest('[data-sb]'), k = c ? c.dataset.sb : '';
            Premium.track('sale_band', { days: Sale.daysLeft(), pick: k || 'band' });
            const txt = Sale.txt();
            try { if (k === 'prem') return Sale.open('sale_band_prem'); if (k === 'dia' && typeof Diamond !== 'undefined') return Diamond.pitch('sale_band_dia'); if (k === 'plus' && typeof Plus !== 'undefined') return Plus.pitch(null, 'sale_band_plus', txt); } catch (e) { /* yok */ }
            Sale.open('sale_band');
          };
          el.querySelector('.sb-x').onclick = () => { const o = Sale.get(); o.x = Date.now(); Sale.put(o); el.remove(); };
          main.insertBefore(el, main.firstChild);
          Sale.tick();
        }
      } catch (e) { /* bant gösterilemedi */ }
      Sale.pop();
    }, 0);
  },
  // hatırlatma penceresi: ilk (a) ve son 3 gün (z); günün tek hatırlatması
  pop() {
    try {
      if (!Sale.on() || !Sale.next() || typeof Nudge === 'undefined' || !Game.state || Game.inStreet()) return;
      const p = Game.state.player;
      if (!p || !p.totals || !(p.totals.apps > 0)) return; // yeni başlayan oyuncuya ilk dakikalarda gösterilmez
      const o = Sale.get(), dl = Sale.daysLeft(), ph = dl <= 3 ? 'z' : dl <= 7 ? 'm' : 'a';
      if (o[ph]) return;
      // panel kampanyası: hatırlatma sayısı 0-3 (yılbaşı takviminde 3: ilk, son 7 gün, son 3 gün)
      const rem = (Sale.cur() || {}).remind;
      if (rem === 0 || (rem === 1 && (o.a || o.m || o.z)) || (rem === 2 && ph === 'm' && o.a)) return;
      if (!Sale.nextIn()) return;
      const n = Nudge.get(), d = Nudge.day();
      if (n.v === d || n.s === d) return;
      clearTimeout(Sale._t);
      Sale._t = setTimeout(() => {
        const o2 = Sale.get(), n2 = Nudge.get();
        if (o2[ph] || n2.v === d || n2.s === d || !Nudge.free() || !Sale.nextIn()) return;
        o2[ph] = Date.now(); if (ph !== 'a') o2.a = o2.a || Date.now(); if (ph === 'z') o2.m = o2.m || Date.now(); Sale.put(o2);
        n2.v = d; Nudge.put(n2);
        Premium.track('sale_pop', { phase: ph, days: Sale.daysLeft() });
        Sale.open('sale_pop_' + ph);
      }, 1500);
    } catch (e) { /* yok */ }
  },
};
if (typeof window !== 'undefined') window.Sale = Sale;
