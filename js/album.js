// Anı Albümü: kariyerin önemli anları kart olarak toplanır (telefonda "Albüm" uygulaması).
// Kartlar kendiliğinden açılır; satın alınmaz. Bir set tamamlanınca bir kez hediye Yıldız Token alınır
// (ödül cihaz başına bir kez: yeni kariyerle tekrar alınamaz; satın alma mantığına dokunulmaz).
// Kayıt: player.album = { got: { k: 'yıl' }, pl: { mekân: 1 }, f: { bayrak: 1 }, seen: n }
//        localStorage 'sf_album_cl' = { set: 1 }  (alınmış set ödülleri)
const Album = (() => {
  const CL = 'sf_album_cl', PRIZE = 2;
  const T2 = (x) => (typeof I18N !== 'undefined' && I18N.t ? I18N.t(x) : x);
  const esc = (x) => (typeof U !== 'undefined' && U.esc ? U.esc(String(x)) : String(x));
  const P = () => Game.state && Game.state.player;
  const on = () => { try { const s = Game.state; return !!(s && s.player && !Game.inStreet()) && !(typeof Remote !== 'undefined' && Remote.off('album')); } catch (e) { return false; } };
  const tot = (p) => p.totals || {};
  const gfOf = (p) => (p.life && p.life.gf) || null;
  const nPl = (p) => Object.keys((p.album && p.album.pl) || {}).length;
  const flag = (p, k) => !!(p.album && p.album.f && p.album.f[k]);
  const SETS = [
    { k: 'car', n: 'Kariyer', c: ['#1e88e5', '#0d47a1'], cards: [
      { k: 'debut', n: 'İlk resmi maç', h: 'Bir resmi maça çık.', ok: (p) => (tot(p).apps || 0) >= 1 },
      { k: 'goal1', n: 'İlk gol', h: 'İlk golünü at.', ok: (p) => (tot(p).goals || 0) >= 1 },
      { k: 'goal50', n: '50 gol', h: 'Kariyerinde 50 gole ulaş.', ok: (p) => (tot(p).goals || 0) >= 50 },
      { k: 'cup', n: 'İlk kupa', h: 'Bir kupa kaldır.', ok: (p) => Array.isArray(p.trophies) && p.trophies.length >= 1 },
    ] },
    { k: 'star', n: 'Şöhret', c: ['#ffb300', '#e65100'], cards: [
      { k: 'known', n: 'Tanınan yüz', h: 'Ününü 25’e çıkar.', ok: (p) => (p.fame || 0) >= 25 },
      { k: 'icon', n: 'Şehrin yıldızı', h: 'Ününü 60’a çıkar.', ok: (p) => (p.fame || 0) >= 60 },
      { k: 'motm', n: 'Maçın adamı', h: '5 kez maçın adamı seçil.', ok: (p) => (tot(p).motm || 0) >= 5 },
      { k: 'nat', n: 'Milli forma', h: 'Milli takımda forma giy.', ok: (p) => ((p.intl || {}).caps || 0) >= 1 },
    ] },
    { k: 'life', n: 'Hayat', c: ['#ec407a', '#880e4f'], cards: [
      { k: 'love', n: 'Aşk', h: 'Bir ilişkiye başla.', ok: (p) => !!gfOf(p) },
      { k: 'wed', n: 'Evlilik', h: 'Evlen.', ok: (p) => !!(gfOf(p) && gfOf(p).married) },
      { k: 'selfie', n: 'İlk selfie', h: 'Bir taraftarla fotoğraf çektir.', ok: (p) => flag(p, 'selfie') },
      { k: 'xp', n: 'Unutulmaz an', h: 'Bir Yıldız Deneyimi yaşa.', ok: (p) => flag(p, 'xp') },
    ] },
    { k: 'city', n: 'Şehir', c: ['#26a69a', '#004d40'], cards: [
      { k: 'pl3', n: 'Şehri keşfet', h: '3 farklı mekâna git.', ok: (p) => nPl(p) >= 3 },
      { k: 'pl8', n: 'Şehrin müdavimi', h: '8 farklı mekâna git.', ok: (p) => nPl(p) >= 8 },
      { k: 'legend', n: 'Efsaneden ders', h: 'Efsane bir hocayla antrenman yap.', ok: (p) => flag(p, 'legend') },
      { k: 'ny', n: 'Yeni yıl', h: 'Yılbaşı gecesini kutla.', ok: (p) => flag(p, 'nyparty') },
    ] },
  ];
  const ALL = SETS.reduce((a, s) => a.concat(s.cards.map((c) => Object.assign({ set: s.k }, c))), []);
  function D() {
    const p = P(); if (!p.album || typeof p.album !== 'object') p.album = { got: {}, pl: {}, f: {}, seen: 0 };
    const a = p.album; a.got = a.got || {}; a.pl = a.pl || {}; a.f = a.f || {}; a.seen = a.seen || 0;
    return a;
  }
  const claimed = () => { try { const v = JSON.parse(localStorage.getItem(CL) || '{}'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } };
  const count = () => { try { return Object.keys(D().got).length; } catch (e) { return 0; } };
  const full = (s) => s.cards.every((c) => D().got[c.k]);
  // yeni açılan kartları işler; sessizdir (yalnız haber satırı), pencere açmaz
  function check() {
    if (!on()) return [];
    const p = P(), a = D(), out = [];
    ALL.forEach((c) => { if (!a.got[c.k]) { let ok = false; try { ok = c.ok(p); } catch (e) { ok = false; } if (ok) { a.got[c.k] = Game.state.season.year; out.push(c); } } });
    out.forEach((c) => { try { Game.news(`${T2('Albüme yeni anı')}: ${T2(c.n)}`, 'good'); } catch (e) { /* yok */ } });
    if (out.length) { try { Premium.track('album_card', { n: count() }); } catch (e) { /* yok */ } }
    return out;
  }
  function mark(k) { try { if (!on()) return; D().f[k] = 1; check(); } catch (e) { /* yok */ } }
  function place(k) { try { if (!on() || !k || typeof k !== 'string') return; D().pl[k] = 1; check(); } catch (e) { /* yok */ } }
  function claim(sk) {
    const s = SETS.find((x) => x.k === sk);
    if (!s || !on() || !full(s) || typeof Tokens === 'undefined' || !Tokens.addGift) return false;
    const cl = claimed(); if (cl[sk]) return false;
    cl[sk] = 1; try { localStorage.setItem(CL, JSON.stringify(cl)); } catch (e) { return false; }
    Tokens.addGift(PRIZE);
    try { Premium.track('album_set', { set: sk }); } catch (e) { /* yok */ }
    try { if (typeof Review !== 'undefined' && Review.maybe) Review.maybe(1500); } catch (e) { /* yok */ }
    try { if (Tokens.refreshUI) Tokens.refreshUI(); } catch (e) { /* yok */ }
    try { Game.save(); } catch (e) { /* yok */ }
    return true;
  }
  const ICON = {
    car: '<path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 4l3 2.2-1.1 3.5h-3.8L9 9.2z" fill="currentColor"/>',
    star: '<path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9z" fill="currentColor"/>',
    life: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" fill="currentColor"/>',
    city: '<path d="M3 20V9l5-3v4l5-3v4l5-3v12z" fill="currentColor"/>',
  };
  const ic = (k) => `<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">${ICON[k]}</svg>`;
  function view() {
    const a = D(), cl = claimed();
    const card = (s, c) => {
      const got = !!a.got[c.k];
      return got
        ? `<div class="al-c got" style="background:linear-gradient(150deg,${s.c[0]},${s.c[1]})">${ic(s.k)}<b>${esc(T2(c.n))}</b><small>${esc(a.got[c.k])}</small></div>`
        : `<div class="al-c"><span class="al-q">?</span><b>${esc(T2(c.n))}</b><small>${esc(T2(c.h))}</small></div>`;
    };
    const set = (s) => {
      const n = s.cards.filter((c) => a.got[c.k]).length, done = n === s.cards.length;
      const foot = cl[s.k] ? `<span class="sl-tag own">${esc(T2('Ödül alındı'))}</span>`
        : done ? `<button class="sl-btn" data-al="${s.k}" type="button">${esc(T2('Ödülü al'))} +${PRIZE}</button>`
          : `<span class="al-pr">${esc(T2('Set ödülü'))}: +${PRIZE} ${esc(T2('Yıldız Token'))}</span>`;
      return `<div class="al-set"><div class="al-sh"><b>${esc(T2(s.n))}</b><span>${n}/${s.cards.length}</span></div><div class="al-g">${s.cards.map((c) => card(s, c)).join('')}</div><div class="al-f">${foot}</div></div>`;
    };
    const top = Phone.ui && Phone.ui.top ? Phone.ui.top(T2('Albüm')) : '';
    return `<div class="ph-appv sl al">${top}<div class="ph-body">
      <div class="xp-head"><div><b>${esc(T2('Anı Albümü'))}</b><small>${esc(T2('Kariyerinin unutulmaz anları burada birikir.'))}</small></div><div class="al-n">${count()}/${ALL.length}</div></div>
      ${SETS.map(set).join('')}
    </div></div>`;
  }
  function install() {
    if (typeof Phone === 'undefined' || typeof Game === 'undefined') return;
    Phone.ext = Phone.ext || []; Phone.views = Phone.views || {};
    const svg = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 3v18M11 8h6M11 12h6"/></svg>';
    Phone.ext.push({ k: 'album', n: 'Albüm', bg: 'linear-gradient(135deg,#7e57c2,#311b92)', ic: svg, on, badge: () => { try { return on() && count() > D().seen ? 1 : 0; } catch (e) { return 0; } } });
    Phone.views.album = () => { try { check(); D().seen = count(); } catch (e) { /* yok */ } return view(); };
    document.addEventListener('click', (e) => {
      const b = e.target && e.target.closest && e.target.closest('[data-al]');
      if (!b) return;
      e.stopPropagation();
      try { if (claim(b.dataset.al) && Phone.open) Phone.render(); } catch (err) { console.error(err); }
    }, true);
    document.addEventListener('sf:token', (e) => { try { const d = e.detail || {}; if (d.k === 'xp') { D().f.xp = 1; if (d.a === 'legend' || d.a === 'nyparty') D().f[d.a] = 1; check(); } } catch (err) { /* yok */ } });
    const hook = () => {
      try {
        if (typeof Places !== 'undefined' && Places.open && !Places.open.alWrap) {
          const po = Places.open;
          const w = function (k) { const r = po.apply(this, arguments); place(k); return r; };
          w.alWrap = true; Places.open = w;
        }
        if (Game.advanceWeek && !Game.advanceWeek.alWrap) {
          const aw = Game.advanceWeek;
          const w = function () { const r = aw.apply(this, arguments); try { check(); } catch (e) { /* yok */ } return r; };
          w.alWrap = true; Game.advanceWeek = w;
        }
      } catch (e) { /* yok */ }
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hook); else hook();
  }
  install();
  return { SETS, ALL, check, mark, place, claim, count, view };
})();
if (typeof window !== 'undefined') window.Album = Album;
