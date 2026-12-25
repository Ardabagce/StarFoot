// Yılbaşı indirimi duyurusu (yalnız görünüm ve yönlendirme; satın alma mantığına ve fiyatlara dokunmaz).
// Mağazalarda Premium, Premium+, Diamond ve yükseltmeleri %30 indirimli (1 Ocak 2027'ye kadar). Bu dosya:
//  • Premium / Premium+ / Diamond satın alma pencerelerine "Yılbaşı indirimi · %30 · 1 Ocak'a kadar · n gün kaldı" rozeti,
//  • ana sayfada (Ev sekmesi) kapatılabilir ince bir bant (kapatılınca 1 gün görünmez; son 3 günde bir kez daha),
//  • kampanya boyunca en fazla ÜÇ kez hatırlatma penceresi (ilk, son 7 gün ve son 3 gün): günün tek hatırlatması sayılır,
//    o gün başka bir tanıtım görüldüyse açılmaz, yalnız ana ekranda, başka pencere açık değilken, en az bir maç oynamış oyuncuya.
// Diamond sahibine hiçbir şey gösterilmez. Satın alma yapılamayan yerde (web) hiçbir şey gösterilmez.
// 1 Ocak 2027 00:00 (TR) itibarıyla hepsi kendiliğinden kaybolur; yeni sürüm gerekmez.
// 1.0.40+: panelde (duel.bagce.dev/admin › Uygulama › Kampanya) kampanya tanımlıysa tarih, oran, ürünler, başlık ve hatırlatma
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
    if (!Sale.on() || !o || ['prem', 'plus', 'dia'].indexOf(o.kind) < 0 || Sale.items().indexOf(o.kind) < 0) return false;
    return (o.btns || []).some((b) => b && typeof b.fn === 'function' && /pw-cta/.test(b.cls || ''));
  },
  open(src) {
    const txt = Sale.txt();
    if (Sale.remote()) {
      // panel kampanyası: kampanyadaki ürünlerden oyuncunun alabileceği ilki
      const k2 = Sale.nextIn();
      try {
        if (k2 === 'prem' && typeof Star !== 'undefined') Star.pitch(null, src, txt);
        else if (k2 === 'plus' && typeof Plus !== 'undefined') Plus.pitch(null, src, txt);
        else if (k2 === 'dia' && typeof Diamond !== 'undefined') Diamond.pitch(src);
      } catch (e) { /* pencere açılamadı */ }
      return;
    }
    const k = Sale.next();
    try {
      // Premium'u olmayana da Premium+ önerilir (Diamond seçeneği aynı pencerede); Premium+ yoksa Premium yedek
      if ((k === 'prem' || k === 'plus') && typeof Plus !== 'undefined') Plus.pitch(null, src, txt);
      else if (k === 'prem' && typeof Star !== 'undefined') Star.pitch(null, src, txt);
      else if (k === 'dia' && typeof Diamond !== 'undefined') Diamond.pitch(src);
    } catch (e) { /* pencere açılamadı */ }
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
          const prem = Sale.remote() && it.includes('prem') && !plus && !(typeof Premium !== 'undefined' && Premium.active);
          const cta = (prem ? `<span class="sb-c" data-sb="prem">Premium</span>` : '') + (plus || !it.includes('plus') ? '' : `<span class="sb-c" data-sb="plus">Premium+</span>`) + (dia && it.includes('dia') ? `<span class="sb-c dia" data-sb="dia">💎 Diamond</span>` : '');
          el.innerHTML = `<button type="button" class="sb-go"><b>${Sale.emo()} ${U.esc(Sale.title())} · ${U.esc(Sale.pctTxt())}</b><span class="sb-cd">${U.esc(Sale.T('Bitmesine'))} <em data-sale-cd>${U.esc(Sale.clock())}</em></span><span class="sb-cs">${cta}</span></button><button type="button" class="sb-x" aria-label="${U.esc(Sale.T('Kapat'))}">${typeof Icon === 'function' ? Icon('close') : '×'}</button>`;
          el.querySelector('.sb-go').onclick = (ev) => {
            const c = ev.target && ev.target.closest && ev.target.closest('[data-sb]'), k = c ? c.dataset.sb : '';
            Premium.track('sale_band', { days: Sale.daysLeft(), pick: k || 'band' });
            const txt = Sale.txt();
            try { if (k === 'prem' && typeof Star !== 'undefined') return Star.pitch(null, 'sale_band_prem', txt); if (k === 'dia' && typeof Diamond !== 'undefined') return Diamond.pitch('sale_band_dia'); if (k === 'plus' && typeof Plus !== 'undefined') return Plus.pitch(null, 'sale_band_plus', txt); } catch (e) { /* yok */ }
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
