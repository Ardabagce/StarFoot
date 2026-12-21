// Teke Tek: eşzamansız online maç ve haftalık 20 kişilik ligler (sunucu: server/duel, duel.bagce.dev).
// İnternetsiz oyun hiç etkilenmez; internet yoksa yalnız bu bölüm "İnternet gerekli" der.
// Maç 5 pozisyon; iki oyuncu aynı tohumla aynı pozisyonları oynar. Her şut 0-100 puan: gol 50 + yerleşim 30 + hız 20.
// Ücret (günde en fazla 10 maç): 1, 1, 1, 5, 10, 20, 30, 40, 50, 60 token (sunucudan gelir). Satın alma koduna dokunmaz.
// Android'de 13 yaş ve altına (AgeGate) kapalı; serbest yazışma yok; rakibe yalnız ad ve soyadın baş harfi görünür.
const Duel = (() => {
  const T2 = (x) => (typeof I18N !== 'undefined' && I18N.t ? I18N.t(x) : x);
  const esc = (x) => (typeof U !== 'undefined' && U.esc ? U.esc(String(x)) : String(x));
  const API = () => { try { return localStorage.getItem('sf_duel_api') || 'https://duel.bagce.dev'; } catch (e) { return 'https://duel.bagce.dev'; } };
  const KID = 'sf_duel_id', CUR = 'sf_duel_cur';
  const SCENES = ['open', 'deep', 'freekick', 'close', 'penalty'];
  const SKILL = [0.25, 0.38, 0.5, 0.62];
  const TIER = ['Amatör', 'Profesyonel', 'Yıldız', 'Efsane'];
  let st = null, busy = false;
  const P = () => Game.state && Game.state.player;
  function on() {
    try {
      const s = Game.state;
      if (!s || !s.player || Game.inStreet() || s.mode === 'wc' || s.player.position === 'GK') return false;
      if (typeof AgeGate !== 'undefined' && AgeGate.kid && AgeGate.kid()) return false;
      return true;
    } catch (e) { return false; }
  }
  function ident() {
    try {
      const v = JSON.parse(localStorage.getItem(KID) || 'null');
      if (v && v.id && v.sk) return v;
    } catch (e) { /* yok */ }
    const hex = (n) => { const a = new Uint8Array(n); (window.crypto || {}).getRandomValues ? crypto.getRandomValues(a) : a.forEach((_, i) => { a[i] = Math.floor(Math.random() * 256); }); return Array.from(a, (x) => x.toString(16).padStart(2, '0')).join(''); };
    const v = { id: 'sf-' + hex(12), sk: hex(24) };
    try { localStorage.setItem(KID, JSON.stringify(v)); } catch (e) { /* yok */ }
    return v;
  }
  function card() {
    const p = P(), c = (Game.club && Game.club()) || {};
    const nm = `${p.name || ''} ${(p.surname || '').charAt(0)}.`.trim();
    return { nm, ovr: Player.overall(p, true), pos: p.position, c1: c.c1, c2: c.c2, nat: p.nation || '' };
  }
  async function call(ep, body) {
    const ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const to = setTimeout(() => { try { if (ac) ac.abort(); } catch (e) { /* yok */ } }, 9000);
    try {
      const r = await fetch(`${API()}/v1/${ep}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({}, ident(), body || {})), signal: ac ? ac.signal : undefined });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { const e = new Error(j.err || 'http_' + r.status); e.code = j.err || r.status; throw e; }
      return j;
    } finally { clearTimeout(to); }
  }
  const track = (n, p) => { try { Premium.track(n, p || {}); } catch (e) { /* yok */ } };

  // ---------- telefon uygulaması ----------
  function shell(inner) {
    const top = Phone.ui && Phone.ui.top ? Phone.ui.top(T2('Teke Tek')) : '';
    return `<div class="ph-appv sl duel">${top}<div class="ph-body" id="duel-ph">${inner}</div></div>`;
  }
  const offline = () => `<div class="ttk-off"><b>${esc(T2('Teke Tek için internet gerekli'))}</b><small>${esc(T2('Bağlantını kontrol edip tekrar dene. Oyunun geri kalanı internetsiz çalışır.'))}</small><button class="sl-btn" data-duel="retry" type="button">${esc(T2('Tekrar dene'))}</button></div>`;
  const loading = () => `<p class="ttk-note">${esc(T2('Bağlanıyor…'))}</p>`;
  // lig adı: tam adla çevrilir ("Yıldız" tek başına kişi adı sayılıp çevrilmiyor)
  // milli takım bayrağı (oyunun kendi ülke listesinden; bilinmeyen kodda boş)
  function flag(code) {
    if (!code || typeof Game === 'undefined' || !Game.nat) return '';
    try { const n = Game.nat(String(code)); return n && n.flag ? `<span class="ttk-flag" data-emo>${esc(n.flag)}</span>` : ''; } catch (e) { return ''; }
  }
  // yüzde: Türkçede %40, diğer dillerde 40%
  const pc = (v) => ((typeof I18N === 'undefined' || !I18N.lang || I18N.lang === 'tr') ? '%' + v : v + '%');
  const tn = (i) => T2((TIER[i] || TIER[0]) + ' Ligi');
  // G/B/M harfleri var olan "G-B-M" çevirisinden alınır (tek harfli anahtar başka metinleri değiştirmesin)
  function letter(res) {
    const p = String(T2('G-B-M')).split('-');
    const q = p.length === 3 && p.every((x) => x && x.length <= 3) ? p : ['G', 'B', 'M'];
    return res === 'W' ? q[0] : res === 'L' ? q[2] : q[1];
  }
  function left(t) {
    const ms = Math.max(0, t - Date.now()), d = Math.floor(ms / 864e5), h = Math.ceil(ms / 36e5);
    return d >= 2 ? `${d} ${T2('gün')}` : h >= 2 ? `${h} ${T2('saat')}` : T2('Son saat');
  }
  function viewHtml(L, inbox) {
    const cost = st.cost, can = st.today < st.max && cost != null;
    const rows = L.rows.map((r, i) => {
      const n = L.rows.length, zone = i < L.up ? 'up' : (L.down && i >= n - L.down && n >= 4) ? 'down' : '';
      return `<tr class="${r.me ? 'me' : ''} ${zone}"><td>${i + 1}</td><td><i style="background:${esc(r.c1 || '#888')}"></i>${flag(r.nat)}${esc(r.nm)}</td><td>${r.played}</td><td>${r.w}-${r.d}-${r.l}</td><td><b>${r.pts}</b></td></tr>`;
    }).join('');
    const rw = st.reward ? `<div class="ttk-rw"><div><b>${esc(T2('Haftalık ödül'))}</b><small>${esc(tn(st.reward.tier))} · ${st.reward.moved > 0 ? esc(T2('Üst lige yükseldin!')) : st.reward.moved < 0 ? esc(T2('Bir alt lige düştün.')) : esc(T2('Ligde kaldın.'))}</small></div>${st.reward.amount > 0 ? `<button class="sl-btn" data-duel="claim" type="button">+${st.reward.amount} ⭐ ${esc(T2('Ödülü al'))}</button>` : `<button class="sl-btn ghost" data-duel="claim" type="button">${esc(T2('Tamam'))}</button>`}</div>` : '';
    const ib = (inbox || []).length ? `<div class="ttk-ib"><b>${esc(T2('Senin kaydınla oynananlar'))}</b>${inbox.slice(0, 5).map((x) => `<div class="ttk-ibr ${x.res}"><span>${flag(x.nat)}${esc(x.nm)}</span><span>${x.mine} – ${x.theirs}</span><em>${esc(T2(x.res === 'W' ? 'Kazandın!' : x.res === 'L' ? 'Kaybettin' : 'Berabere'))}</em></div>`).join('')}</div>` : '';
    return `${rw}
      <div class="ttk-head"><div><b>${esc(tn(L.tier))} ${L.grp}</b><small>${esc(T2('Lig bitimine'))}: ${esc(left(L.weekEnd))}</small></div><div class="ttk-day">${st.today}/${st.max}<small>${esc(T2('bugün'))}</small></div></div>
      <button class="btn btn-big ttk-play" data-duel="play" type="button"${can ? '' : ' disabled'}>${can ? `${esc(T2('Maç yap'))} · ${cost} ⭐` : esc(T2('Bugünkü maçların bitti'))}</button>
      <p class="ttk-note">${esc(T2('Aynı ligdeki gerçek bir oyuncunun aynı 5 pozisyondaki oyununa karşı oynarsın. Gol 50, köşeye yakınlık 30, hız 20 puan.'))}</p>
      ${ib}
      <div class="ttk-tw"><table class="ttk-t"><thead><tr><th>#</th><th>${esc(T2('Oyuncu'))}</th><th>${esc(T2('Maç'))}</th><th>${esc(T2('G-B-M'))}</th><th>${esc(T2('puan'))}</th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="ttk-note">${esc(T2('Her hafta ilk 3 üst lige çıkar, son 3 alta düşer. Grup birincisine ligine göre hediye token.'))}</p>`;
  }
  async function load() {
    if (document.querySelector('#duel-page:not(.hidden)')) return page();
    const root = document.getElementById('duel-ph');
    if (!root) return;
    root.innerHTML = loading();
    try {
      st = await call('hello', card());
      const [L, I] = await Promise.all([call('league'), call('inbox')]);
      if (!document.getElementById('duel-ph')) return;
      document.getElementById('duel-ph').innerHTML = viewHtml(L, I.items);
      await resume();
    } catch (e) {
      const r = document.getElementById('duel-ph');
      if (r) r.innerHTML = offline();
    }
  }

  // ---------- maç ----------
  function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  // pozisyon ve kaleci davranışı tohumdan: iki oyuncu birebir aynı pozisyonu oynar
  async function seeded(seed, fn) {
    const r0 = Math.random; Math.random = mulberry(seed);
    try { return await fn(); } finally { Math.random = r0; }
  }
  function score(r) {
    if (!r) return { o: 'auto', s: 0 };
    if (r.outcome === 'goal') {
      const gx = Math.abs(+r.gx || 0), kx = +r.kx || 0, kt = +r.kt || 4;
      const place = Math.round(18 * Math.min(1, gx / 3.4) + 12 * Math.min(1, Math.abs((+r.gx || 0) - kx) / 2.5));
      const speed = Math.round(20 * Math.max(0, Math.min(1, (6 - kt) / 4.5)));
      return { o: 'goal', s: Math.max(50, Math.min(100, 50 + place + speed)) };
    }
    if (r.outcome === 'post' || r.outcome === 'bar') return { o: r.outcome, s: 5 };
    return { o: String(r.outcome || 'miss'), s: 0 };
  }
  const saveCur = (v) => { try { if (v) localStorage.setItem(CUR, JSON.stringify(v)); else localStorage.removeItem(CUR); } catch (e) { /* yok */ } };
  const getCur = () => { try { return JSON.parse(localStorage.getItem(CUR) || 'null'); } catch (e) { return null; } };
  // yarıda kalan maç (uygulama kapandı ya da bağlantı koptu): oynanan şutlarla bitir
  async function resume() {
    const c = getCur();
    if (!c || !c.mid) return;
    try { const r = await call('finish', { mid: c.mid, rounds: c.rounds || [] }); saveCur(null); if (r && r.res) Game.toast(`${T2('Yarım kalan Teke Tek maçı tamamlandı')}: ${r.my} – ${r.opp}`, r.res === 'W' ? 'good' : ''); } catch (e) { if (e && e.code === 'no_match') saveCur(null); }
  }
  function host() {
    let el = document.getElementById('duel-ov');
    if (!el) { el = document.createElement('div'); el.id = 'duel-ov'; el.className = 'mt-moment drill hidden'; document.body.appendChild(el); }
    return el;
  }
  async function play() {
    if (busy || !st || !on()) return;
    const cost = st.cost;
    if (cost == null) return;
    if (typeof Tokens !== 'undefined' && Tokens.left() < cost) {
      track('duel_need', { cost });
      Tokens.shop({ src: 'duel', need: cost });
      return;
    }
    busy = true;
    let m;
    try { m = await call('start'); } catch (e) {
      busy = false;
      Game.toast(T2(e && e.code === 'daily_limit' ? 'Bugünkü maçların bitti' : 'Teke Tek için internet gerekli'), 'bad');
      return;
    }
    if (!m.resumed) {
      const ok = typeof Places !== 'undefined' && Places.tok && Places.tok.spend ? Places.tok.spend(m.cost || cost, { k: 'duel' }) : true;
      if (!ok) { busy = false; Tokens.shop({ src: 'duel', need: m.cost || cost }); return; }
      track('duel_start', { n: m.n, cost: m.cost, tier: m.tier, bot: m.opp && m.opp.bot ? 1 : 0 });
    }
    const prev = getCur();
    const cur = { mid: m.mid, rounds: prev && prev.mid === m.mid ? prev.rounds || [] : [] };
    saveCur(cur);
    try { if (Phone.open && Phone.close) Phone.close(); } catch (e) { /* yok */ }
    { const pgEl = document.getElementById('duel-page'); if (pgEl) pgEl.classList.add('hidden'); }
    const el = host(), p = P();
    const oppNm = m.opp && m.opp.nm ? m.opp.nm : '?';
    el.innerHTML = `<div class="mm-head"><div class="mm-min dr-tag">${esc(T2('TEKE TEK'))}</div>
      <div class="mm-tt"><div class="mm-title"><span id="ttk-me">0</span> – <span id="ttk-op">0</span></div><div class="mm-desc" id="ttk-desc">${esc(T2('Sen'))} · ${flag(m.opp.nat)}${esc(oppNm)} (${m.opp.ovr})${m.opp.bot ? ' · ' + esc(T2('yapay rakip')) : ''}</div></div></div>
      <div class="dr-host" id="ttk-host"></div>`;
    el.classList.remove('hidden');
    let me = cur.rounds.reduce((a, r) => a + r.s, 0), op = 0;
    try {
      const stt = Player.effStats(p), skill = SKILL[m.tier] || 0.3;
      const own = Game.club() || { id: 'X', c1: '#1f6feb', c2: '#ffffff' };
      const kits = Sprites.kits(own, { id: 'OPP', c1: m.opp.c1 || '#5b6b8c', c2: m.opp.c2 || '#ffffff' });
      const narrow = window.innerWidth / window.innerHeight < 0.9;
      const hostEl = el.querySelector('#ttk-host');
      for (let i = 0; i < SCENES.length; i++) {
        if (i < cur.rounds.length) { op += (m.oppRounds[i] || {}).s || 0; continue; }
        el.querySelector('#ttk-desc').textContent = `${T2('Pozisyon')} ${i + 1}/5 · ${oppNm}`;
        // pozisyon (savunmacılar, top, kaleci) tohumdan kurulur; oyun sırasındaki çizim efektleri tohumu etkilemesin diye yalnız kurulumda
        const scene = await seeded((m.seed * 31 + i * 7919) | 0, async () => Scenes.make(SCENES[i], { skill, mates: [], number: p.shirt, position: p.position, pace: stt.pace, narrow }));
        const r = await MiniGame.play(hostEl, scene, { stats: stt, skill, cond: 0.8, kits, number: p.shirt, mateChance: () => 0 });
        if (r && r.outcome === 'auto') break;
        const sc = score(r);
        cur.rounds.push(sc); saveCur(cur);
        me += sc.s; op += (m.oppRounds[i] || {}).s || 0;
        el.querySelector('#ttk-me').textContent = me; el.querySelector('#ttk-op').textContent = op;
      }
    } catch (e) { console.error(e); }
    let res = null;
    for (let k = 0; k < 3 && !res; k++) {
      try { res = await call('finish', { mid: cur.mid, rounds: cur.rounds }); } catch (e) { if (e && e.code === 'no_match') break; await new Promise((r) => setTimeout(r, 1500)); }
    }
    el.classList.add('hidden'); el.innerHTML = '';
    MiniGame._abort = null;
    busy = false;
    if (res) {
      saveCur(null);
      track('duel_end', { res: res.res, my: res.my, opp: res.opp, tier: m.tier });
      const pts = res.res === 'W' ? 3 : res.res === 'D' ? 1 : 0;
      const rows = cur.rounds.map((r, i) => `<tr><td>${i + 1}</td><td>${r.s}</td><td>${(m.oppRounds[i] || {}).s || 0}</td></tr>`).join('');
      Game.modal(`<div class="ev-tag">${esc(T2('Teke Tek'))}</div><h2>${esc(T2(res.res === 'W' ? 'Kazandın!' : res.res === 'L' ? 'Kaybettin' : 'Berabere'))}</h2>
        <p class="ttk-res"><b>${res.my}</b> – <b>${res.opp}</b> · ${flag(m.opp && m.opp.nat)}${esc(oppNm)}</p>
        <div class="ttk-tw"><table class="ttk-t sm"><thead><tr><th>#</th><th>${esc(T2('Sen'))}</th><th>${esc(T2('Rakip'))}</th></tr></thead><tbody>${rows}</tbody></table></div>
        <p class="muted">+${pts} ${esc(T2('puan'))}</p>`, [{ t: esc(T2('Tabloya dön')), cls: 'btn-big', fn: () => page() }]);
    } else {
      Game.toast(T2('Sonuç gönderilemedi; bağlantı gelince otomatik tamamlanacak.'), 'bad');
    }
  }
  async function claim() {
    if (!st || !st.reward) return;
    try {
      const r = await call('claim', { week: st.reward.week });
      if (r.amount > 0 && typeof Tokens !== 'undefined' && Tokens.addGift) { Tokens.addGift(r.amount); Game.toast(`+${r.amount} ⭐ ${T2('hediye token')}`, 'good'); try { if (Tokens.refreshUI) Tokens.refreshUI(); } catch (e) { /* yok */ } }
      track('duel_reward', { amount: r.amount, tier: r.tier, moved: r.moved });
    } catch (e) { /* sonra yeniden */ }
    load();
  }

  // ---------- Teke Tek sayfası (ana menüden) ----------
  const LAST = 'sf_duel_last'; // son bilinen özet (internetsiz ana menü kartı için)
  const form = (list) => (list || []).slice(0, 5).map((m) => `<i class="ttk-f ${m.res}">${esc(letter(m.res))}</i>`).join('');
  function pct(a, b) { return b ? Math.round((100 * a) / b) : 0; }
  function cardHtml(me) {
    const p = P(), c = (Game.club && Game.club()) || {};
    const c1 = me.c1 || c.c1 || '#1f6feb', c2 = me.c2 || c.c2 || '#ffffff';
    const pos = (typeof POSITIONS !== 'undefined' && POSITIONS[p.position] && POSITIONS[p.position].short) || p.position;
    return `<div class="ttk-card" style="--c1:${esc(c1)};--c2:${esc(c2)}">
      <div class="ttk-card-top"><div class="ttk-ovr"><b>${me.ovr}</b><small>${esc(pos)}</small></div><div class="ttk-tier">${esc(tn(me.tier))} ${me.grp}</div></div>
      <div class="ttk-name">${flag(me.nat || (P() || {}).nation)}${esc(me.nm)}</div>
      <div class="ttk-wdl"><div><b>${me.w}</b><small>${esc(letter('W'))}</small></div><span>-</span><div><b>${me.d}</b><small>${esc(letter('D'))}</small></div><span>-</span><div><b>${me.l}</b><small>${esc(letter('L'))}</small></div></div>
      <div class="ttk-stats">
        <div><b>${me.played}</b><small>${esc(T2('Maç'))}</small></div>
        <div><b>${pc(pct(me.w, me.played))}</b><small>${esc(T2('Galibiyet'))}</small></div>
        <div><b>${me.avg}</b><small>${esc(T2('Ort. puan'))}</small></div>
        <div><b>${me.best}</b><small>${esc(T2('En iyi'))}</small></div>
        <div><b>${pc(pct(me.goals, me.shots))}</b><small>${esc(T2('Gol isabeti'))}</small></div>
      </div></div>
      <div class="ttk-form"><span>${esc(T2('Son 5 maç'))}</span><div>${me.last.length ? form(me.last) : `<small>${esc(T2('Henüz maç yok'))}</small>`}</div></div>`;
  }
  function lastHtml(me) {
    if (!me.last.length) return `<p class="ttk-note">${esc(T2('Henüz maç yok'))}</p>`;
    return me.last.map((m) => {
      const d = new Date(m.t), dd = `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`;
      return `<div class="ttk-lr"><i class="ttk-f ${m.res}">${esc(letter(m.res))}</i><span class="ttk-lr-n">${flag(m.nat)}${esc(m.nm || '?')}${m.ovr ? ` <small>(${m.ovr})</small>` : ''}</span><b>${m.my} – ${m.opp}</b><small>${dd}</small></div>`;
    }).join('');
  }
  function howHtml() {
    return `<ul class="ttk-how">
      <li>${esc(T2('Maç 5 pozisyondan oluşur: açık alan, savunma arası, serbest vuruş, yakın mesafe ve penaltı.'))}</li>
      <li>${esc(T2('Rakibin aynı ligdeki gerçek bir oyuncudur; ikiniz birebir aynı pozisyonları oynarsınız.'))}</li>
      <li>${esc(T2('Gol 50 puan. Köşeye ve kaleciden uzağa vurursan +30, çabuk vurursan +20 puan. Direk 5, kaçan şut 0.'))}</li>
      <li>${esc(T2('5 şutun toplamı yüksek olan kazanır. Galibiyet 3, beraberlik 1 puan.'))}</li>
      <li>${esc(T2('Ligler 20 kişiliktir. Her pazartesi ilk 3 üst lige çıkar, son 3 alta düşer.'))}</li>
      <li>${esc(T2('Haftayı grubunda birinci bitirene (en az 3 maç) hediye token: Amatör 2, Profesyonel 4, Yıldız 8, Efsane 10.'))}</li>
      <li>${esc(T2('Günde en fazla 10 maç. Ücret: ilk 3 maç 1 token, sonra 5, 10, 20, 30, 40, 50, 60.'))}</li>
    </ul>`;
  }
  function pageEl() {
    let el = document.getElementById('duel-page');
    if (!el) { el = document.createElement('div'); el.id = 'duel-page'; el.className = 'ttk-page duel hidden'; document.body.appendChild(el); }
    return el;
  }
  function closePage() { const el = document.getElementById('duel-page'); if (el) { el.classList.add('hidden'); el.innerHTML = ''; } try { Game.render(); } catch (e) { /* yok */ } }
  async function page() {
    if (!on()) return;
    try { if (Phone.open && Phone.close) Phone.close(); } catch (e) { /* yok */ }
    const el = pageEl();
    el.classList.remove('hidden');
    el.innerHTML = `<div class="ttk-pt"><button type="button" class="ttk-back" data-duel="back" aria-label="${esc(T2('Geri'))}">←</button><b>${esc(T2('Teke Tek'))}</b><span></span></div><div class="ttk-pb" id="duel-pg">${loading()}</div>`;
    try {
      st = await call('hello', card());
      const [me, L, I] = await Promise.all([call('me'), call('league'), call('inbox')]);
      try { localStorage.setItem(LAST, JSON.stringify({ tier: me.tier, grp: me.grp, w: me.w, d: me.d, l: me.l, last: me.last.slice(0, 5).map((m) => ({ res: m.res })) })); } catch (e) { /* yok */ }
      const root = el.querySelector('#duel-pg');
      if (!root || el.classList.contains('hidden')) return;
      root.innerHTML = `${cardHtml(me)}${viewHtml(L, I.items)}
        <details class="ttk-sec"><summary>${esc(T2('Son 10 maç'))}</summary>${lastHtml(me)}</details>
        <details class="ttk-sec"><summary>${esc(T2('Puanlama nasıl yapılır?'))}</summary>${howHtml()}</details>`;
      await resume();
    } catch (e) {
      const r = el.querySelector('#duel-pg');
      if (r) r.innerHTML = offline();
    }
  }
  // ana menüde (Merkez) sessiz kart
  function hub() {
    setTimeout(() => {
      try {
        const main = document.getElementById('main'), old = document.getElementById('duel-card');
        if (!(on() && Game.tab === 'home' && main)) { if (old) old.remove(); return; }
        let last = null; try { last = JSON.parse(localStorage.getItem(LAST) || 'null'); } catch (e) { last = null; }
        const sub = last ? `${tn(last.tier)} ${last.grp} · ${last.w}-${last.d}-${last.l}` : T2('Online maç · haftalık ligler');
        const html = `<button type="button" class="ttk-hub" data-duel="page"><span class="ttk-hub-ic">⚔️</span><span class="ttk-hub-t"><b>${esc(T2('Teke Tek'))}</b><small>${esc(sub)}</small></span><span class="ttk-hub-f">${last ? form(last.last) : ''}</span><span class="qs-go">›</span></button>`;
        if (old && main.contains(old)) { if (old.innerHTML !== html) old.innerHTML = html; return; }
        if (old) old.remove();
        const el = document.createElement('div'); el.id = 'duel-card'; el.innerHTML = html;
        const ref = document.getElementById('quest-card') || document.getElementById('sale-band');
        if (ref && ref.parentNode === main) ref.insertAdjacentElement('afterend', el); else main.insertBefore(el, main.firstChild);
      } catch (e) { /* yok */ }
    }, 0);
  }
  function install() {
    if (typeof Phone === 'undefined' || typeof Game === 'undefined') return;
    Phone.ext = Phone.ext || []; Phone.views = Phone.views || {};
    const ic = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="7" cy="8" r="3"/><circle cx="17" cy="8" r="3"/><path d="M2 20c0-3 2.2-5 5-5s5 2 5 5M12 20c0-3 2.2-5 5-5s5 2 5 5"/></svg>';
    Phone.ext.push({ k: 'duel', n: 'Teke Tek', bg: 'linear-gradient(135deg,#00b894,#0a3d62)', ic, on, badge: () => (st && (st.inbox > 0 || st.reward) ? 1 : 0) });
    Phone.views.duel = () => { setTimeout(page, 0); return shell(loading()); };
    document.addEventListener('click', (e) => {
      const b = e.target && e.target.closest && e.target.closest('[data-duel]');
      if (!b) return;
      e.stopPropagation();
      const k = b.dataset.duel;
      if (k === 'play') play(); else if (k === 'claim') claim(); else if (k === 'retry') load(); else if (k === 'page') page(); else if (k === 'back') closePage();
    }, true);
    // yarım kalan maçı açılışta sessizce tamamla
    setTimeout(() => { try { if (getCur() && on()) resume(); } catch (e) { /* yok */ } }, 6000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install); else install();
  return { on, load, play, page, hub, score, ident, _st: () => st };
})();
if (typeof window !== 'undefined') window.Duel = Duel;
