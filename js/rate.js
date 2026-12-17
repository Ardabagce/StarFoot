// "Bu oyunu değerlendir" penceresi için ek güzel anlar (Review.maybe kendi aralık/oturum sınırlarını uygular; pencere hiç zorlanmaz).
//  • ilk profesyonel sözleşme (madalya 'pro') • satın alma sonrası teşekkür ekranı • Anı Albümü'nde set ödülü
//  • Yıldız Hayatı seviye atlama • sezonu ilk 3'te bitirme (altyapı hariç)
(() => {
  const ask = (ms) => { try { if (typeof Review !== 'undefined' && Review.maybe) Review.maybe(ms); } catch (e) { /* yok */ } };
  function hook() {
    try {
      if (typeof Ach !== 'undefined' && Ach.check && !Ach.check.__rt) {
        const f = Ach.check;
        Ach.check = function () { const got = f.apply(this, arguments); try { if (Array.isArray(got) && got.some((a) => a && a.id === 'pro')) ask(3000); } catch (e) { /* yok */ } return got; };
        Ach.check.__rt = 1;
      }
    } catch (e) { /* yok */ }
    try {
      if (typeof Paywall !== 'undefined' && Paywall.thanks && !Paywall.thanks.__rt) {
        const f = Paywall.thanks;
        Paywall.thanks = function () { const r = f.apply(this, arguments); ask(3500); return r; };
        Paywall.thanks.__rt = 1;
      }
    } catch (e) { /* yok */ }
    try {
      if (typeof SeasonEnd !== 'undefined' && SeasonEnd.show && !SeasonEnd.show.__rt) {
        const f = SeasonEnd.show;
        SeasonEnd.show = function () {
          const r = f.apply(this, arguments);
          try { const h = ((Game.p && Game.p.history) || []).slice(-1)[0]; if (h && !h.yth && h.pos >= 1 && h.pos <= 3) ask(2500); } catch (e) { /* yok */ }
          return r;
        };
        SeasonEnd.show.__rt = 1;
      }
    } catch (e) { /* yok */ }
    // Yıldız Hayatı seviye kartı (body'ye eklenir): yalnız body'nin doğrudan çocukları izlenir, hafif
    try {
      new MutationObserver((ms) => {
        for (const m of ms) for (const n of m.addedNodes) { if (n && n.classList && n.classList.contains('slv-lvup')) { ask(2500); return; } }
      }).observe(document.body, { childList: true });
    } catch (e) { /* yok */ }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hook); else hook();
})();
