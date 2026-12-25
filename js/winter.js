// Kış ve Yılbaşı Şenliği (15 Aralık – 7 Ocak, cihazın yerel tarihi): kendiliğinden başlar ve biter, yeni sürüm gerekmez.
//  • ana ekranda hafif kar (az tanecik; zayıf cihazda ve "hareketi azalt" ayarında hareketsiz),
//  • 31 Aralık – 7 Ocak arası bir kez açılan Yılbaşı hediye kutusu (+3 hediye Yıldız Token, +10 moral),
//  • 3D evde yılbaşı ağacı (js/home3d.js), Deneyim uygulamasında "Yılbaşı gecesi partisi" (js/xp.js).
// Hiçbir zaman kendiliğinden pencere açmaz.
const Winter = (() => {
  const K = 'sf_ny27';
  const T2 = (x) => (typeof I18N !== 'undefined' && I18N.t ? I18N.t(x) : x);
  const esc = (x) => (typeof U !== 'undefined' && U.esc ? U.esc(String(x)) : String(x));
  const md = () => { const d = new Date(); return (d.getMonth() + 1) * 100 + d.getDate(); }; // ör. 1231, 105
  const killed = () => (typeof Remote !== 'undefined' && Remote.off('winter')); // panelden kapatıldı
  const on = () => { const v = md(); return (v >= 1215 || v <= 107) && !killed(); };
  const giftOn = () => { const v = md(); return (v === 1231 || v <= 107) && !killed(); };
  const year = () => { const d = new Date(); return d.getMonth() === 11 ? d.getFullYear() + 1 : d.getFullYear(); }; // hangi yılın yılbaşı
  const got = () => { try { return localStorage.getItem(K + '_' + year()) === '1'; } catch (e) { return true; } };
  const lite = () => { try { return (typeof Perf !== 'undefined' && Perf.low) || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return true; } };
  function snow(show) {
    let el = document.getElementById('sf-snow');
    if (!show) { if (el) el.remove(); return; }
    if (el) return;
    el = document.createElement('div'); el.id = 'sf-snow'; el.setAttribute('aria-hidden', 'true');
    if (lite()) el.className = 'still';
    let h = '';
    for (let i = 0; i < 16; i++) { const x = (i * 61) % 100, d = 9 + ((i * 7) % 8), dl = -((i * 13) % 17), s = 3 + (i % 3) * 1.5; h += `<i style="left:${x}%;width:${s}px;height:${s}px;animation-duration:${d}s;animation-delay:${dl}s;top:${(i * 37) % 90}%"></i>`; }
    el.innerHTML = h;
    document.body.appendChild(el);
  }
  function claim() {
    if (!giftOn() || got() || typeof Tokens === 'undefined' || !Game.state || !Game.state.player) return;
    try { localStorage.setItem(K + '_' + year(), '1'); } catch (e) { return; }
    Tokens.addGift(3);
    try { Player.addMorale(Game.state.player, 10); Game.save(); } catch (e) { /* yok */ }
    try { Premium.track('ny_gift', { y: year() }); } catch (e) { /* yok */ }
    Game.modal(`<h3>${esc(T2('Mutlu yıllar!'))}</h3><p>${esc(T2('Yılbaşı hediyen: 3 Yıldız Token ve +10 moral.'))}</p><p class="muted">${esc(T2('Tokenlerini Deneyim uygulamasında ya da şehirde kullanabilirsin.'))}</p>`, [{ t: esc(T2('Harika!')), cls: 'btn-big' }]);
    hub();
  }
  function hub() {
    setTimeout(() => {
      try {
        const homeOn = typeof Game !== 'undefined' && Game.state && Game.tab === 'home';
        snow(on() && homeOn);
        const main = document.getElementById('main'), old = document.getElementById('ny-gift');
        const show = homeOn && main && giftOn() && !got() && typeof Tokens !== 'undefined';
        if (!show) { if (old) old.remove(); return; }
        if (old && main.contains(old)) return;
        const el = document.createElement('div'); el.id = 'ny-gift';
        el.innerHTML = `<button type="button" class="ny-card"><span class="ny-ic"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="9" width="18" height="12" rx="1.5"/><path d="M3 13h18M12 9v12M12 9c-2-4-6-4-6-1.5S9 9 12 9zm0 0c2-4 6-4 6-1.5S15 9 12 9z"/></svg></span><span class="ny-tx"><b>${esc(T2('Yılbaşı hediyen hazır'))}</b><small>${esc(T2('Aç ve 3 Yıldız Token kazan'))}</small></span><span class="ny-go">${esc(T2('Aç'))}</span></button>`;
        el.querySelector('button').onclick = claim;
        const ref = document.getElementById('quest-card') || document.getElementById('sale-band');
        if (ref && ref.parentNode === main) ref.insertAdjacentElement('afterend', el); else main.insertBefore(el, main.firstChild);
      } catch (e) { /* yok */ }
    }, 0);
  }
  return { on, giftOn, got, hub, claim, snow };
})();
if (typeof window !== 'undefined') window.Winter = Winter;
