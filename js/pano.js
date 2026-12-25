// Ana ekran panoları (1.0.40+), hepsi panelden (Remote) yönetilir ve hiçbiri kendiliğinden pencere açmaz:
//  • duyuru şeridi (kapatılabilir; dokununca Premium/Teke Tek/görevler/mağaza vb.)
//  • güncelleme kartı (eski sürümdekilere; kapatılınca 1 gün görünmez)
//  • hediye kartı: "herkese hediye" (cihaz başına bir kez) ve panelden kişiye gönderilen Teke Tek hediyeleri
//    (kayıpsız alma: tek seferlik kodla; bağlantı koparsa aynı kodla tamamlanır, tokenler bir kez eklenir)
//  • etkinlik rozeti (görev ödülü / günlük giriş ödülü katlama)
//  • Premium kartı: oyuncunun alabileceği bir sonraki paket ve fiyatı (Diamond sahibine ve satın alma olmayan yerde görünmez)
// Satın alma kodu değişmez; kart yalnız var olan satın alma pencerelerini açar.
const Pano = (() => {
  const T2 = (x) => (typeof I18N !== 'undefined' && I18N.t ? I18N.t(x) : x);
  const esc = (x) => (typeof U !== 'undefined' && U.esc ? U.esc(String(x)) : String(x));
  const ls = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } };
  const lsSet = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* yok */ } };
  const R = () => (typeof Remote !== 'undefined' ? Remote : null);
  const home = () => { try { return typeof Game !== 'undefined' && !!Game.state && !!Game.state.player && Game.tab === 'home' && !Game.inStreet(); } catch (e) { return false; } };
  const track = (n, p) => { try { Premium.track(n, p || {}); } catch (e) { /* yok */ } };
  const tokIc = '<span class="rc-tok" aria-hidden="true">⭐</span>';
  function place(id, html, after, cls) {
    const main = document.getElementById('main'); if (!main) return null;
    let el = document.getElementById(id);
    if (el && main.contains(el)) { if (el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; } return el; }
    if (el) el.remove();
    el = document.createElement('div'); el.id = id; if (cls) el.className = cls; el.innerHTML = html; el.dataset.h = html;
    const ref = after.map((x) => document.getElementById(x)).find((x) => x && x.parentNode === main);
    if (ref) ref.insertAdjacentElement('afterend', el); else main.insertBefore(el, main.firstChild);
    return el;
  }
  const drop = (id) => { const el = document.getElementById(id); if (el) el.remove(); };
  const left = (t) => { const ms = Math.max(0, t - (R() ? R().now() : Date.now())), d = Math.floor(ms / 864e5), h = Math.ceil(ms / 36e5); return d >= 2 ? T2('{n} gün kaldı').replace('{n}', d) : h >= 2 ? `${h} ${T2('saat')}` : T2('Son saat'); };

  // ---------- bağlantılar (duyuru ve kartlar) ----------
  function storeUrl() {
    const p = R() ? R().plat() : 'web';
    return p === 'ios' ? 'https://apps.apple.com/app/id6819292902' : p === 'android' ? 'https://play.google.com/store/apps/details?id=app.vercel.starfoot.twa' : '';
  }
  function go(link, src) {
    try {
      if (link === 'premium' && typeof Star !== 'undefined') return Star.pitch(null, src);
      if (link === 'plus' && typeof Plus !== 'undefined') return Plus.pitch(null, src);
      if (link === 'dia' && typeof Diamond !== 'undefined') return Diamond.pitch(src);
      if (link === 'tokens' && typeof Tokens !== 'undefined') return Tokens.shop({ src });
      if (link === 'duel' && typeof Duel !== 'undefined' && Duel.on()) return Duel.page();
      if (link === 'quests' && typeof Quest !== 'undefined') return Quest.sheet();
      if (link === 'update') { const u = storeUrl(); if (u) { const a = document.createElement('a'); a.href = u; a.target = '_blank'; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove(); } }
    } catch (e) { /* pencere açılamadı */ }
    return null;
  }

  // ---------- duyuru ----------
  function annHub() {
    const a = R() && R().ann();
    const hid = ls('sf_rann', []);
    if (!a || (Array.isArray(hid) && hid.includes(a.id))) return drop('rc-ann');
    const html = `<div class="rc-ann ${a.kind}${a.link ? ' tap' : ''}" role="note"><span class="rc-ann-t" ${a.link ? 'data-rc="ann"' : ''}>${esc(a.t)}${a.link ? ' <b aria-hidden="true">›</b>' : ''}</span><button type="button" class="rc-x" data-rc="annx" aria-label="${esc(T2('Kapat'))}">×</button></div>`;
    const el = place('rc-ann', html, []);
    if (el) el.dataset.id = a.id, el.dataset.link = a.link;
  }
  // ---------- güncelleme ----------
  function updHub() {
    const u = R() && R().upd();
    if (!u || !storeUrl() || Date.now() - (ls('sf_rupd', 0) || 0) < 864e5) return drop('rc-upd');
    const html = `<div class="rc-card rc-upd"><span class="rc-ic" aria-hidden="true">⬆️</span><span class="rc-tx"><b>${esc(u.t || T2('Yeni sürüm hazır! Güncelleyip yeniliklere göz at.'))}</b></span><a class="btn btn-big rc-go" href="${esc(storeUrl())}" target="_blank" rel="noopener" data-rc="upd">${esc(T2('Güncelle'))}</a><button type="button" class="rc-x" data-rc="updx" aria-label="${esc(T2('Kapat'))}">×</button></div>`;
    place('rc-upd', html, ['rc-ann']);
  }
  // ---------- hediye ----------
  const GPEND = 'sf_gclaim', GDONE = 'sf_gclaimed';
  let duelGift = null, duelAt = 0, duelBusy = false;
  const duelId = () => { const v = ls('sf_duel_id', null); return v && v.id && v.sk ? v : null; };
  function duelGiftCheck() {
    if (duelBusy || Date.now() - duelAt < 10 * 60e3 || !R() || !duelId()) return;
    if (typeof Duel === 'undefined' || !Duel.on() || R().off('gift') || R().off('duel')) return;
    duelBusy = true; duelAt = Date.now();
    R().post('gifts', duelId()).then((r) => {
      duelBusy = false;
      const t = r && Number(r.total) > 0 ? Math.min(999, Math.round(r.total)) : 0;
      const note = r && Array.isArray(r.items) && r.items[0] && typeof r.items[0].note === 'string' ? r.items[0].note.slice(0, 80) : '';
      duelGift = t ? { amount: t, note } : null;
      if (home()) giftHub();
    });
    // yarıda kalmış alma isteği varsa aynı kodla tamamla
    if (ls(GPEND, null)) claimDuel(true);
  }
  function giftHub() {
    const g = R() && R().gift();
    const got = ls('sf_rgifts', []);
    const glob = g && !(Array.isArray(got) && got.includes(g.id)) ? g : null;
    const d = duelGift && !(R() && R().off('gift')) ? duelGift : null;
    const show = glob || d;
    if (!show || typeof Tokens === 'undefined' || !Tokens.addGift) return drop('rc-gift');
    const note = show.note || T2('Hediye');
    const html = `<button type="button" class="rc-card rc-gift" data-rc="${glob ? 'gift' : 'dgift'}"><span class="rc-ic" aria-hidden="true">🎁</span><span class="rc-tx"><b>${esc(note)}</b><small>+${show.amount} ${esc(T2('Yıldız Token'))}</small></span><span class="btn btn-big rc-go">${esc(T2('Al'))} ${tokIc}</span></button>`;
    place('rc-gift', html, ['rc-upd', 'rc-ann']);
  }
  function claimGlobal() {
    const g = R() && R().gift(); if (!g || typeof Tokens === 'undefined' || !Tokens.addGift) return;
    const got = ls('sf_rgifts', []), list = Array.isArray(got) ? got : [];
    if (list.includes(g.id)) return giftHub();
    list.push(g.id); lsSet('sf_rgifts', list.slice(-40));
    if (!ls('sf_rgifts', []).includes(g.id)) return; // kaydedilemediyse verilmez (tekrar tekrar alınmasın)
    Tokens.addGift(g.amount);
    try { Game.toast(`+${g.amount} ⭐ ${T2('hediye token')}`, 'good'); if (typeof Sfx !== 'undefined') Sfx.play('coin'); } catch (e) { /* yok */ }
    try { if (Tokens.refreshUI) Tokens.refreshUI(); } catch (e) { /* yok */ }
    track('rc_gift', { amount: g.amount });
    giftHub();
  }
  async function claimDuel(silent) {
    const id = duelId(); if (!id || !R()) return;
    let pend = ls(GPEND, null);
    if (!pend) {
      const a = new Uint8Array(6); try { crypto.getRandomValues(a); } catch (e) { a.forEach((_, i) => { a[i] = Math.floor(Math.random() * 256); }); }
      pend = { n: 'g-' + Array.from(a, (x) => x.toString(16).padStart(2, '0')).join('') }; lsSet(GPEND, pend);
    }
    const r = await R().post('claimg', Object.assign({ n: pend.n }, id));
    if (!r || typeof r.amount !== 'number') { if (!silent) try { Game.toast(T2('İnternet bağlantısı gerekli'), 'bad'); } catch (e) { /* yok */ } return; }
    const done = ls(GDONE, []), list = Array.isArray(done) ? done : [];
    if (!list.includes(pend.n)) {
      list.push(pend.n); lsSet(GDONE, list.slice(-30));
      if (r.amount > 0 && typeof Tokens !== 'undefined' && Tokens.addGift) {
        Tokens.addGift(Math.min(999, Math.round(r.amount)));
        try { Game.toast(`+${Math.round(r.amount)} ⭐ ${T2('hediye token')}`, 'good'); if (typeof Sfx !== 'undefined') Sfx.play('coin'); if (Tokens.refreshUI) Tokens.refreshUI(); } catch (e) { /* yok */ }
        track('rc_dgift', { amount: r.amount });
      }
    }
    lsSet(GPEND, null);
    duelGift = null; giftHub();
  }
  // ---------- etkinlik ----------
  function evHub() {
    if (!R()) return drop('rc-ev');
    const list = [R().evNow('quest'), R().evNow('daily')].filter(Boolean);
    if (!list.length) return drop('rc-ev');
    const def = (e) => (e.kind === 'quest' ? T2('Görev ödülleri ×{n}!') : T2('Günlük giriş ödülü ×{n}!')).replace('{n}', String(e.mult).replace('.', typeof I18N !== 'undefined' && I18N.lang === 'tr' ? ',' : '.'));
    const html = list.map((e) => `<button type="button" class="rc-ev${e.kind === 'quest' ? ' tap' : ''}" data-rc="ev:${e.kind}"><span aria-hidden="true">🎉</span><b>${esc(e.t || def(e))}</b><small>${esc(left(e.to))}</small></button>`).join('');
    place('rc-ev', html, ['quest-card', 'rc-gift', 'rc-upd', 'rc-ann'], 'rc-evs');
  }
  // ---------- Premium kartı ----------
  function cardHub() {
    const c = R() && R().card();
    const ok = c && typeof Premium !== 'undefined' && Premium.available() && typeof Sale !== 'undefined' && !(typeof Diamond !== 'undefined' && Diamond.active);
    const p = ok ? Game.state.player : null;
    // kampanya sürerken oyuncunun alabileceği indirimli ürün öne çıkar; yoksa sıradaki paket (Premium → Premium+ → Diamond)
    const k = ok ? ((Sale.on() && Sale.nextIn()) || Sale.next()) : null;
    if (!ok || !k || !p || ((p.totals && p.totals.apps) || 0) < c.minApps || Date.now() - (ls('sf_rcard', 0) || 0) < c.hideDays * 864e5) return drop('rc-card');
    const price = k === 'prem' ? Premium.price : k === 'plus' ? (typeof Plus !== 'undefined' ? Plus.priceOf() : '') : (typeof Diamond !== 'undefined' ? Diamond.priceOf() : '');
    const nm = k === 'prem' ? 'Premium' : k === 'plus' ? 'Premium+' : 'Diamond';
    const sub = k === 'prem' ? T2('Reklamsız oyna, ayrıcalıkları aç') : k === 'plus' ? T2('Her şey dahil, tek seferlik') : T2('En üst seviye: hepsi bir arada');
    const sale = Sale.on() && Sale.items().includes(k);
    const html = `<button type="button" class="rc-card rc-prem ${k}" data-rc="card:${k}"><span class="rc-ic" aria-hidden="true">${k === 'dia' ? '💎' : '⭐'}</span><span class="rc-tx"><b><span lang="en" dir="ltr">${nm}</span>${sale ? ` <em class="rc-sale">${esc(Sale.pctTxt())}</em>` : ''}</b><small>${esc(sub)}</small></span><span class="btn btn-big rc-go">${price ? esc(price) : esc(T2('İncele'))}</span><span class="rc-x" data-rc="cardx" role="button" aria-label="${esc(T2('Kapat'))}">×</span></button>`;
    place('rc-card', html, ['duel-card', 'ny-gift', 'rc-ev', 'quest-card', 'sale-band', 'rc-gift', 'rc-upd', 'rc-ann']);
    // fiyat henüz yüklenmediyse arka planda yükle (bir kez)
    if (!price && !cardHub.ld) {
      cardHub.ld = 1;
      try { const L = k === 'plus' ? Plus.load() : k === 'dia' ? Diamond.load() : Premium.loadProduct ? Premium.loadProduct() : null; if (L && L.then) L.then(() => { if (home()) cardHub(); }).catch(() => {}); } catch (e) { /* yok */ }
    }
  }

  function hub() {
    setTimeout(() => {
      try {
        if (!home() || !R()) { ['rc-ann', 'rc-upd', 'rc-gift', 'rc-ev', 'rc-card'].forEach(drop); return; }
        annHub(); updHub(); duelGiftCheck(); giftHub(); evHub(); cardHub();
      } catch (e) { /* yok */ }
    }, 0);
  }
  function install() {
    document.addEventListener('click', (e) => {
      const b = e.target && e.target.closest && e.target.closest('[data-rc]');
      if (!b) return;
      const k = b.dataset.rc;
      try {
        if (k === 'annx') { e.stopPropagation(); const el = document.getElementById('rc-ann'); const h = ls('sf_rann', []); const l = Array.isArray(h) ? h : []; if (el && el.dataset.id) { l.push(el.dataset.id); lsSet('sf_rann', l.slice(-30)); } drop('rc-ann'); return; }
        if (k === 'ann') { const el = document.getElementById('rc-ann'); const link = el && el.dataset.link; if (link) { track('rc_ann', { link }); go(link, 'rc_ann'); } return; }
        if (k === 'updx') { lsSet('sf_rupd', Date.now()); drop('rc-upd'); return; }
        if (k === 'upd') { track('rc_upd', {}); return; }
        if (k === 'gift') return claimGlobal();
        if (k === 'dgift') return claimDuel(false);
        if (k === 'ev:quest') { if (typeof Quest !== 'undefined') Quest.sheet(); return; }
        if (k === 'cardx') { e.stopPropagation(); lsSet('sf_rcard', Date.now()); track('rc_card_x', {}); drop('rc-card'); return; }
        if (k.startsWith('card:')) { const p = k.slice(5); track('rc_card', { k: p }); go(p === 'prem' ? 'premium' : p, 'rc_card'); }
      } catch (x) { /* yok */ }
    }, true);
  }
  if (typeof document !== 'undefined') install();
  return { hub, go, claimGlobal, claimDuel, _dreset: () => { duelAt = 0; } };
})();
if (typeof window !== 'undefined') window.Pano = Pano;
