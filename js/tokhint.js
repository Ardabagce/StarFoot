// 3D ev ve mekânlarda Yıldız Token'a kolay ulaşım (satın alma mantığına dokunmaz; yalnız mevcut Tokens.shop / Tokens.watchAd'ı açar):
//  • sağ üstteki "⭐ N token" yazısı dokunulabilir, yanında küçük "+" var → token penceresi
//  • son token harcanınca, gerçek günde en fazla bir kez, oyunu kesmeyen ince bir kart (reklam +1 / token paketleri); 10 sn'de kaybolur
const TokHint = (() => {
  const K = 'sf_tokout_day';
  const T2 = (x) => (typeof I18N !== 'undefined' && I18N.t ? I18N.t(x) : x);
  const esc = (x) => (typeof U !== 'undefined' && U.esc ? U.esc(String(x)) : String(x));
  const pad = (n) => String(n).padStart(2, '0');
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const on = () => typeof Tokens !== 'undefined' && typeof Tokens.shop === 'function';
  const track = (n, p) => { try { Premium.track(n, p || {}); } catch (e) { /* yok */ } };
  function sync() {
    try {
      const n = Tokens.left();
      document.querySelectorAll('.h3 .h3-ap').forEach((e) => { e.textContent = n; });
      if (typeof Places !== 'undefined' && Places.refresh) Places.refresh();
      if (Tokens.refreshUI) Tokens.refreshUI();
    } catch (e) { /* yok */ }
  }
  function shop(src) { track('tok_hint', { src }); try { Tokens.shop({ src, after: sync }); } catch (e) { console.error(e); } }
  function hide() { const c = document.querySelector('.tk-out'); if (c) c.remove(); }
  function card() {
    if (!on() || Tokens.left() > 0) return;
    const v = document.querySelector('.h3 .h3-view');
    if (!v || v.querySelector('.tk-out') || v.querySelector('.p3-ask')) return;
    try { if (localStorage.getItem(K) === today()) return; localStorage.setItem(K, today()); } catch (e) { return; }
    const ad = Tokens.canAd && Tokens.canAd();
    const d = document.createElement('div'); d.className = 'tk-out';
    d.innerHTML = `<div class="tk-t"><b>⭐ ${esc(T2('Tokenlerin bitti'))}</b><small>${esc(T2(Tokens.per('Haftalık tokenlerin bir sonraki oyun haftasında yenilenir.', 'Günlük tokenlerin yarın yenilenir.')))}</small></div>
      <div class="tk-b">${ad ? `<button type="button" data-tko="ad">📺 ${esc(T2('Reklam izle'))} (+1)</button>` : ''}<button type="button" data-tko="shop" class="${ad ? 'gh' : ''}">🛒 ${esc(T2('Token paketleri'))}</button></div>
      <button type="button" class="tk-x" data-tko="x" aria-label="${esc(T2('Kapat'))}">×</button>`;
    v.appendChild(d);
    track('tok_out_view', { ad: ad ? 1 : 0 });
    setTimeout(() => { if (d.parentNode) d.remove(); }, 10000);
  }
  function install() {
    if (!on()) return;
    document.documentElement.classList.add('sf-tk');
    const st = document.createElement('style');
    st.textContent = '.sf-tk .h3 .h3-apb{cursor:pointer;position:relative;padding-right:30px;-webkit-tap-highlight-color:transparent}'
      + '.sf-tk .h3 .h3-apb::after{content:"+";position:absolute;right:5px;top:50%;margin-top:-10px;width:20px;height:20px;border-radius:50%;background:#ffcf3f;color:#1b1400;font:800 16px/20px system-ui,sans-serif;text-align:center}'
      + '.sf-tk .h3 .h3-apb:active{transform:scale(.96)}'
      + '.tk-out{position:absolute;left:10px;right:10px;top:10px;z-index:4;display:flex;flex-wrap:wrap;align-items:center;gap:8px;background:rgba(14,19,44,.94);border:1px solid rgba(255,207,63,.45);border-radius:14px;padding:10px 34px 10px 12px;color:#fff;box-shadow:0 6px 18px rgba(0,0,0,.35);animation:tkin .25s ease-out}'
      + '.tk-t{flex:1 1 180px;min-width:0}.tk-t b{display:block;font-size:14px;color:#ffcf3f}.tk-t small{display:block;font-size:12px;opacity:.85;line-height:1.3}'
      + '.tk-b{display:flex;gap:6px;flex-wrap:wrap}.tk-b button{border:0;border-radius:10px;padding:8px 11px;font-family:inherit;font-weight:700;font-size:12.5px;background:#ffcf3f;color:#1b1400}'
      + '.tk-b button.gh{background:rgba(255,255,255,.1);color:#fff;border:1px solid rgba(255,255,255,.2)}'
      + '.tk-x{position:absolute;right:6px;top:6px;width:26px;height:26px;border:0;border-radius:50%;background:rgba(255,255,255,.1);color:#fff;font-size:17px;line-height:26px;padding:0}'
      + '@keyframes tkin{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}@media (prefers-reduced-motion:reduce){.tk-out{animation:none}}';
    document.head.appendChild(st);
    document.addEventListener('click', (e) => {
      const t = e.target && e.target.closest;
      if (!t) return;
      const pill = e.target.closest('.h3 .h3-apb');
      if (pill) { e.stopPropagation(); shop('h3_pill'); return; }
      const b = e.target.closest('[data-tko]');
      if (!b) return;
      e.stopPropagation();
      const k = b.dataset.tko;
      hide();
      if (k === 'shop') shop('tok_out');
      else if (k === 'ad') {
        track('tok_out_ad');
        Promise.resolve(Tokens.watchAd()).then((ok) => { if (ok) sync(); else if (Game.toast) Game.toast(T2('Reklam tamamlanmadı'), 'bad'); }).catch(() => {});
      }
    }, true);
    document.addEventListener('sf:token', (e) => { try { const n = Tokens.left(); document.querySelectorAll('.h3 .h3-ap').forEach((x) => { x.textContent = n; }); } catch (x) { /* yok */ } if (e && e.detail && e.detail.k === 'xp') return; setTimeout(() => { try { card(); } catch (e) { /* yok */ } }, 1800); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install); else install();
  return { card, sync };
})();
if (typeof window !== 'undefined') window.TokHint = TokHint;
