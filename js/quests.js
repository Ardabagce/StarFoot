// Günlük görevler: her gerçek gün 3 küçük görev; ödüller hediye Yıldız Token (js/tokens.js, satın alınanlardan ayrı).
// Ana sayfada tek satırlık, sessiz bir kart: hiçbir zaman kendiliğinden pencere açmaz. (Giriş serisi js/meta.js'teki Daily'de; ona dokunulmaz.)
// Kayıt (tüm kariyerler için ortak): localStorage 'sf_quests' = { d: 'YYYY-MM-DD', m: [{ k, p, c }] }
const Quest = (() => {
  const K = 'sf_quests';
  const POOL = [
    { k: 'week', n: 1, t: 'Bir hafta oyna' },
    { k: 'tok', n: 2, t: '2 Yıldız Token harca' },
    { k: 'place', n: 1, t: 'Şehirde bir mekâna git' },
    { k: 'home', n: 1, t: 'Evinde bir aktivite yap' },
    { k: 'phone', n: 3, t: 'Telefonda 3 uygulama aç' },
    { k: 'xp', n: 1, t: 'Bir Yıldız Deneyimi yaşa' },
  ];
  const T2 = (x) => (typeof I18N !== 'undefined' && I18N.t ? I18N.t(x) : x);
  const esc = (x) => (typeof U !== 'undefined' && U.esc ? U.esc(String(x)) : String(x));
  const pad = (n) => String(n).padStart(2, '0');
  const today = (dt) => { const d = dt || new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const get = () => { try { const v = JSON.parse(localStorage.getItem(K) || '{}'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } };
  const put = (v) => { try { localStorage.setItem(K, JSON.stringify(v)); } catch (e) { /* yok */ } };
  const on = () => { try { return typeof Tokens !== 'undefined' && !!(Game.state && Game.state.player) && !(typeof Remote !== 'undefined' && Remote.off('quests')); } catch (e) { return false; } };
  function D() {
    const v = get(), d = today();
    if (v.d !== d || !Array.isArray(v.m)) {
      // günün görevleri: biri her zaman "bir hafta oyna", diğer ikisi tarihe göre (herkes için aynı gün aynı görevler)
      const rest = POOL.filter((x) => x.k !== 'week'), h = hash(d);
      const a = rest[h % rest.length], b = rest.filter((x) => x !== a)[(h >>> 8) % (rest.length - 1)];
      v.d = d; v.m = [POOL[0], a, b].map((x) => ({ k: x.k, p: 0, c: 0 }));
      put(v);
    }
    return v;
  }
  const def = (k) => POOL.find((x) => x.k === k);
  const done = (m) => m.p >= (def(m.k) || { n: 1 }).n;
  // ilerleme: yalnız oyun gerçekten açıkken (kariyer varken) sayılır
  function bump(k, n) {
    if (!on()) return;
    const v = D(); let ch = false;
    v.m.forEach((m) => { if (m.k === k && !done(m)) { m.p = Math.min((def(k) || { n: 1 }).n, m.p + (n || 1)); ch = true; if (done(m)) { try { Premium.track('mission_done', { k }); } catch (e) { /* yok */ } } } });
    if (ch) { put(v); refresh(); }
  }
  const unclaimed = () => { const v = D(); return v.m.filter((m) => done(m) && !m.c).length; };
  const allDone = () => D().m.every(done);
  const pending = () => unclaimed();

  function claimMission(i) {
    const v = D(), m = v.m[i];
    if (!on() || !m || !done(m) || m.c) return 0;
    m.c = 1;
    let r = 1;
    if (v.m.every((x) => x.c)) r += 1; // üç görevin hepsi: +1 bonus
    // panelden etkinlik: görev ödülü katlama (×1,5 / ×2 / ×3)
    try { if (typeof Remote !== 'undefined') r = Math.max(r, Math.round(r * Remote.mult('quest'))); } catch (e) { /* yok */ }
    put(v); Tokens.addGift(r);
    try { Premium.track('mission_claim', { k: m.k, tokens: r }); } catch (e) { /* yok */ }
    return r;
  }
  const tok = (n) => `<span class="qs-tok"><svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9z" fill="#ffd84a"/></svg>${n}</span>`;
  function sheet() {
    if (!on()) return;
    const v = D();
    const rows = v.m.map((m, i) => {
      const d = def(m.k) || { n: 1, t: m.k }, ok = done(m);
      const right = m.c ? `<span class="qs-ok">✓</span>` : ok ? `<button class="btn btn-big qs-claim" data-qs="m:${i}" type="button">${esc(T2('Al'))} ${tok(1)}</button>` : `<span class="qs-pr">${m.p}/${d.n}</span>`;
      return `<div class="qs-row${ok ? ' ok' : ''}"><span>${esc(T2(d.t))}</span>${right}</div>`;
    }).join('');
    Game.modal(`<h3>${esc(T2('Günlük görevler'))}</h3>
      <div class="qs-sec">${esc(T2('Bugünün görevleri'))}</div>${rows}
      <p class="muted qs-note">${esc(T2('Üç görevin hepsini tamamlarsan +1 token daha. Görevler her gün yenilenir.'))}</p>`, [{ t: esc(T2('Kapat')), cls: 'btn-ghost' }], { cls: 'qs-modal' });
  }
  function card() {
    const v = D(), n = pending(), dn = v.m.filter(done).length;
    return `<button type="button" class="qs-card${n ? ' due' : ''}" data-qs="open"><span class="qs-ic"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#ffd84a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4M9 15l2 2 4-4"/></svg></span><span class="qs-tx"><b>${esc(T2('Günlük görevler'))}</b><small>${esc(T2('{n}/3 tamamlandı').replace('{n}', dn))} · ${esc(T2('Ödül: Yıldız Token'))}</small></span>${n ? `<span class="qs-badge">${esc(T2('Ödül var'))}</span>` : '<span class="qs-go">›</span>'}</button>`;
  }
  function hub() {
    setTimeout(() => {
      try {
        const main = document.getElementById('main'), old = document.getElementById('quest-card');
        const ok = on() && Game.tab === 'home' && main;
        if (!ok) { if (old) old.remove(); return; }
        const html = card();
        if (old && main.contains(old)) { if (old.innerHTML !== html) old.innerHTML = html; return; }
        if (old) old.remove();
        const el = document.createElement('div'); el.id = 'quest-card'; el.innerHTML = html;
        const band = document.getElementById('sale-band');
        if (band && band.parentNode === main) band.insertAdjacentElement('afterend', el); else main.insertBefore(el, main.firstChild);
      } catch (e) { /* yok */ }
    }, 0);
  }
  function refresh() { try { const el = document.getElementById('quest-card'); if (el) el.innerHTML = card(); } catch (e) { /* yok */ } }
  function toast(r) { try { Game.toast(`+${r} ${T2('Yıldız Token')}`, 'good'); } catch (e) { /* yok */ } }
  function install() {
    if (typeof document === 'undefined') return;
    document.addEventListener('click', (e) => {
      const b = e.target && e.target.closest && e.target.closest('[data-qs]');
      if (!b) return;
      e.stopPropagation();
      const a = b.dataset.qs;
      try {
        if (a === 'open') return sheet();
        let r = 0;
        if (a.startsWith('m:')) r = claimMission(+a.slice(2));
        if (r) { toast(r); sheet(); refresh(); if (typeof Tokens !== 'undefined' && Tokens.refreshUI) Tokens.refreshUI(); }
      } catch (err) { console.error(err); }
    }, true);
    document.addEventListener('sf:token', (e) => {
      const d = (e && e.detail) || {}, n = Math.max(1, d.n | 0);
      bump('tok', n);
      if (d.k === 'home') bump('home', 1);
      if (d.k === 'xp') bump('xp', 1);
    });
    const wrap = () => {
      if (typeof Game !== 'undefined' && Game.advanceWeek && !Game.advanceWeek.__qs) {
        const aw = Game.advanceWeek;
        Game.advanceWeek = function () { const r = aw.apply(this, arguments); try { bump('week', 1); } catch (e) { /* yok */ } return r; };
        Game.advanceWeek.__qs = 1;
      }
      if (typeof Places !== 'undefined' && Places.open && !Places.open.__qs) {
        const po = Places.open;
        Places.open = function () { const r = po.apply(this, arguments); try { bump('place', 1); } catch (e) { /* yok */ } return r; };
        Places.open.__qs = 1;
      }
      if (typeof Phone !== 'undefined' && Phone.show && !Phone.show.__qs) {
        const ps = Phone.show;
        Phone.show = function (app) { const r = ps.apply(this, arguments); try { if (app && app !== 'home') bump('phone', 1); } catch (e) { /* yok */ } return r; };
        Phone.show.__qs = 1;
      }
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wrap); else wrap();
  }
  install();
  return { D, bump, claimMission, pending, hub, sheet, POOL, today };
})();
if (typeof window !== 'undefined') window.Quest = Quest;
