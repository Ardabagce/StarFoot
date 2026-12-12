// Yılbaşı indirimi duyurusu (yalnız görünüm ve yönlendirme; satın alma mantığına ve fiyatlara dokunmaz).
// Mağazalarda Premium, Premium+, Diamond ve yükseltmeleri %30 indirimli (1 Ocak 2027'ye kadar). Bu dosya:
//  • Premium / Premium+ / Diamond satın alma pencerelerine "Yılbaşı indirimi · %30 · 1 Ocak'a kadar · n gün kaldı" rozeti,
//  • ana sayfada (Ev sekmesi) kapatılabilir ince bir bant (kapatılınca 3 gün görünmez; son 3 günde bir kez daha),
//  • kampanya boyunca en fazla İKİ kez hatırlatma penceresi (ilk ve son 3 gün): günün tek hatırlatması sayılır,
//    o gün başka bir tanıtım görüldüyse açılmaz, yalnız ana ekranda, başka pencere açık değilken, en az bir maç oynamış oyuncuya.
// Diamond sahibine hiçbir şey gösterilmez. Satın alma yapılamayan yerde (web) hiçbir şey gösterilmez.
// 1 Ocak 2027 00:00 (TR) itibarıyla hepsi kendiliğinden kaybolur; yeni sürüm gerekmez.
const Sale = {
  START: Date.parse('2026-12-12T00:00:00+03:00'),
  END: Date.parse('2027-01-01T00:00:00+03:00'),
  K: 'starfoot_sale26',
  DAY: 86400000,
  T(x) { return typeof I18N !== 'undefined' && I18N.t ? I18N.t(x) : x; },
  get() { try { return JSON.parse(localStorage.getItem(Sale.K) || '{}') || {}; } catch (e) { return {}; } },
  put(o) { try { localStorage.setItem(Sale.K, JSON.stringify(o)); } catch (e) { /* yok */ } },
  on() {
    const n = Date.now();
    return n >= Sale.START && n < Sale.END && typeof Premium !== 'undefined' && Premium.available();
  },
  daysLeft() { return Math.max(1, Math.ceil((Sale.END - Date.now()) / Sale.DAY)); },
  leftTxt() { const d = Sale.daysLeft(); return d <= 1 ? Sale.T('Son gün!') : Sale.T('{n} gün kaldı').replace('{n}', d); },
  // oyuncunun alabileceği bir sonraki indirimli ürün: Premium yoksa Premium, Premium+ yoksa Premium+, yoksa Diamond
  next() {
    if (typeof Diamond !== 'undefined' && Diamond.active) return null;
    const plus = typeof Plus !== 'undefined' && Plus.active;
    if (!plus && !Premium.active) return 'prem';
    if (!plus) return 'plus';
    return typeof Diamond !== 'undefined' ? 'dia' : null;
  },
  // satın alma pencerelerindeki rozet
  badge() {
    const e = (x) => (typeof U !== 'undefined' && U.esc ? U.esc(x) : String(x));
    return `<div class="pw-sale" role="note"><b>🎄 ${e(Sale.T('Yılbaşı indirimi'))} · ${e(Sale.T('%30 indirim'))}</b><span>${e(Sale.T('1 Ocak’a kadar'))} · ${e(Sale.leftTxt())}</span></div>`;
  },
  // Paywall.open bu pencereye rozet eklensin mi: indirimdeki ürünler ve gerçekten satın alma düğmesi olan pencere
  wants(o) {
    if (!Sale.on() || !o || ['prem', 'plus', 'dia'].indexOf(o.kind) < 0) return false;
    return (o.btns || []).some((b) => b && typeof b.fn === 'function' && /pw-cta/.test(b.cls || ''));
  },
  open(src) {
    const k = Sale.next();
    const txt = Sale.T('Yılbaşına özel %30 indirim! İndirim 1 Ocak’ta bitiyor, fiyatlar sonra normale dönüyor.');
    try {
      if (k === 'prem' && typeof Star !== 'undefined') Star.pitch(null, src, txt);
      else if (k === 'plus' && typeof Plus !== 'undefined') Plus.pitch(null, src, txt);
      else if (k === 'dia' && typeof Diamond !== 'undefined') Diamond.pitch(src);
    } catch (e) { /* pencere açılamadı */ }
  },
  // ana sayfa bandı: kapatılınca 3 gün görünmez; son 3 güne girilince (önceden kapatılmışsa) bir kez daha görünür
  bandHidden() {
    const x = Sale.get().x;
    if (!x) return false;
    const last3 = Sale.daysLeft() <= 3 && x < Sale.END - 3 * Sale.DAY;
    return !last3 && Date.now() - x < 3 * Sale.DAY;
  },
  hub() {
    setTimeout(() => {
      try {
        const old = document.getElementById('sale-band');
        const main = document.getElementById('main');
        const ok = Sale.on() && Sale.next() && typeof Game !== 'undefined' && Game.state && Game.tab === 'home' && !Game.inStreet() && !Sale.bandHidden();
        if (!ok || !main) { if (old) old.remove(); }
        else if (!old || !main.contains(old)) {
          if (old) old.remove();
          const el = document.createElement('div');
          el.id = 'sale-band';
          el.className = 'sale-band';
          el.innerHTML = `<button type="button" class="sb-go"><b>🎄 ${U.esc(Sale.T('Yılbaşı indirimi'))}</b><span>${U.esc(Sale.T('Premium, Premium+ ve Diamond yılbaşına kadar %30 indirimli.'))} <em>${U.esc(Sale.leftTxt())}</em></span></button><button type="button" class="sb-x" aria-label="${U.esc(Sale.T('Kapat'))}">${typeof Icon === 'function' ? Icon('close') : '×'}</button>`;
          el.querySelector('.sb-go').onclick = () => { Premium.track('sale_band', { days: Sale.daysLeft() }); Sale.open('sale_band'); };
          el.querySelector('.sb-x').onclick = () => { const o = Sale.get(); o.x = Date.now(); Sale.put(o); el.remove(); };
          main.insertBefore(el, main.firstChild);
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
      const o = Sale.get(), ph = Sale.daysLeft() <= 3 ? 'z' : 'a';
      if (o[ph]) return;
      const n = Nudge.get(), d = Nudge.day();
      if (n.v === d || n.s === d) return;
      clearTimeout(Sale._t);
      Sale._t = setTimeout(() => {
        const o2 = Sale.get(), n2 = Nudge.get();
        if (o2[ph] || n2.v === d || n2.s === d || !Nudge.free() || !Sale.next()) return;
        o2[ph] = Date.now(); if (ph === 'z') o2.a = o2.a || Date.now(); Sale.put(o2);
        n2.v = d; Nudge.put(n2);
        Premium.track('sale_pop', { phase: ph, days: Sale.daysLeft() });
        Sale.open('sale_pop_' + ph);
      }, 1500);
    } catch (e) { /* yok */ }
  },
};
if (typeof window !== 'undefined') window.Sale = Sale;
