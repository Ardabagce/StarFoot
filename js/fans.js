// Taraftar seni tanıyor: ünün arttıkça şehirdeki mekânlarda insanlar seni tanır; selfie, imza ya da kısa bir sohbet ister.
// Ücretsizdir (token harcamaz), mekân başına en fazla bir kez, günde (gerçek gün) en fazla 3 kez; maç kaybedildiyse bazen takılırlar.
// Kabul: taraftar ve ün biraz artar, moral +2. Kibarca geçiştirme: taraftar -1. Hiçbir zaman sıkıştırmaz, kart kendiliğinden kaybolur.
const Fans = (() => {
  const K = 'sf_fans_day';
  const T2 = (x) => (typeof I18N !== 'undefined' && I18N.t ? I18N.t(x) : x);
  const esc = (x) => (typeof U !== 'undefined' && U.esc ? U.esc(String(x)) : String(x));
  const pad = (n) => String(n).padStart(2, '0');
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const get = () => { try { const v = JSON.parse(localStorage.getItem(K) || '{}'); return v && v.d === today() ? v : { d: today(), n: 0 }; } catch (e) { return { d: today(), n: 0 }; } };
  const put = (v) => { try { localStorage.setItem(K, JSON.stringify(v)); } catch (e) { /* yok */ } };
  const ASKS = [
    { k: 'selfie', t: 'Bir taraftar seni tanıdı!', q: 'Abi, bir selfie çekebilir miyiz? Arkadaşlarım inanmayacak!', ok: 'Selfie çek' },
    { k: 'sign', t: 'İmza isteği', q: 'Formamı imzalar mısın? Çocukluğumdan beri bu kulübü tutuyorum.', ok: 'İmzala' },
    { k: 'kid', t: 'Minik bir hayran', q: 'Bir çocuk sana doğru koşuyor: "Büyüyünce senin gibi olacağım!"', ok: 'Topla birkaç numara göster' },
    { k: 'chat', t: 'Sohbet', q: 'Geçen maçtaki golün harikaydı! Bu sezon şampiyon olur muyuz sence?', ok: 'Sohbet et' },
  ];
  const LOSS = { k: 'tease', t: 'Rakip taraftar', q: 'Dünkü maçta neydi o hâl? Neyse, yine de bir fotoğraf alalım!', ok: 'Gülerek fotoğraf çektir' };
  function lostLast() { try { const s = Game.state, lg = Game.league(), rs = (lg && lg.results) || []; for (let i = rs.length - 1; i >= 0; i--) { const r = rs[i]; if (r.h === s.clubId) return r.hs < r.as; if (r.a === s.clubId) return r.as < r.hs; } return false; } catch (e) { return false; } }
  function chance() { const f = +((Game.state && Game.state.player && Game.state.player.fame) || 0); return f < 15 ? 0 : Math.min(0.55, 0.12 + f / 220); }
  function show() {
    try {
      if (typeof Places === 'undefined' || !Places.isOpen || !Places.isOpen() || !Game.state || Game.inStreet()) return;
      const el = document.querySelector('.h3 .h3-view');
      if (!el || el.querySelector('.p3-ask')) return;
      const v = get(); if (v.n >= 3) return;
      if (Math.random() >= chance()) return;
      const a = lostLast() && Math.random() < 0.4 ? LOSS : ASKS[Math.floor(Math.random() * ASKS.length)];
      v.n += 1; put(v);
      const d = document.createElement('div'); d.className = 'p3-ask fan-ask';
      d.innerHTML = `<div class="p3-card"><b>${esc(T2(a.t))}</b><p>${esc(T2(a.q))}</p><button type="button" class="h3-btn" data-fan="y">${esc(T2(a.ok))}</button><button type="button" class="h3-btn ghost" data-fan="n">${esc(T2('Kibarca geçiştir'))}</button></div>`;
      d.addEventListener('click', (e) => {
        const b = e.target && e.target.closest && e.target.closest('[data-fan]'); if (!b) return;
        e.stopPropagation();
        const p = Game.state && Game.state.player; if (!p) { d.remove(); return; }
        if (b.dataset.fan === 'y') { Player.addRel(p, 'fans', 2); Player.addFame(p, 0.1); Player.addMorale(p, 2); toastIn(`${T2('Taraftar')} +2 · ${T2('Ün')} +0.1 · ${T2('Moral')} +2`, 'good'); try { if (typeof Album !== 'undefined') Album.mark('selfie'); } catch (err) { /* yok */ } }
        else { Player.addRel(p, 'fans', -1); toastIn(`${T2('Taraftar')} -1`, ''); }
        try { Premium.track('fan_ask', { k: a.k, ok: b.dataset.fan === 'y' ? 1 : 0 }); } catch (err) { /* yok */ }
        try { Game.save(); } catch (err) { /* yok */ }
        d.remove();
      });
      el.appendChild(d);
      setTimeout(() => { try { d.remove(); } catch (e) { /* yok */ } }, 15000);
    } catch (e) { /* yok */ }
  }
  function toastIn(msg, type) {
    try {
      const t = document.querySelector('.h3 .h3-toast');
      if (!t) return Game.toast(msg, type);
      const x = document.createElement('div'); x.className = 'h3-t ' + (type || ''); x.textContent = msg; t.appendChild(x); setTimeout(() => x.remove(), 2600);
    } catch (e) { /* yok */ }
  }
  function install() {
    const wrap = () => {
      if (typeof Places === 'undefined' || !Places.open || Places.open.__fan) return;
      const po = Places.open;
      Places.open = function () {
        const r = po.apply(this, arguments);
        // mekân yüklendikten birkaç saniye sonra, oyuncu etrafa bakarken
        try { clearTimeout(Fans._t); Fans._t = setTimeout(show, 6500); } catch (e) { /* yok */ }
        return r;
      };
      Places.open.__fan = 1;
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wrap); else wrap();
  }
  install();
  return { show, chance, _lost: lostLast };
})();
if (typeof window !== 'undefined') window.Fans = Fans;
