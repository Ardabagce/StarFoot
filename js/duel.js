// Teke Tek: eşzamansız online maç ve haftalık 20 kişilik ligler (sunucu: server/duel, duel.bagce.dev).
// İnternetsiz oyun hiç etkilenmez; internet yoksa yalnız bu bölüm "İnternet gerekli" der.
// Maç 10 bölüm: 5 şut (aynı tohumla aynı pozisyon; gol 50 + yerleşim 30 + hız 20) ve 5 mini oyun (başarılı 80, yarım 40).
// Ücret (günde en fazla 10 maç, sunucudan gelir): ilk 3 ücretsiz, 4-5. maç 1 token ya da reklam, sonra 1-2-3-4-5 token.
// Teke Tek kaydı tek karaktere bağlıdır (kariyer kimliği). Satın alma koduna dokunmaz; token penceresi Tokens.shop ile açılır.
// Android'de 13 yaş ve altına (AgeGate) kapalı; serbest yazışma yok; rakibe yalnız ad ve soyadın baş harfi görünür.
const Duel = (() => {
  const T2 = (x) => (typeof I18N !== 'undefined' && I18N.t ? I18N.t(x) : x);
  const esc = (x) => (typeof U !== 'undefined' && U.esc ? U.esc(String(x)) : String(x));
  const API = () => { try { return localStorage.getItem('sf_duel_api') || 'https://duel.bagce.dev'; } catch (e) { return 'https://duel.bagce.dev'; } };
  const KID = 'sf_duel_id', CUR = 'sf_duel_cur';
  const SCENES = ['open', 'deep', 'freekick', 'close', 'penalty'];
  // bölüm sırası sunucudakiyle aynı (sunucu hello'da da gönderir)
  const KINDS = ['shot', 'dribble', 'shot', 'header', 'shot', 'onetwo', 'shot', 'tackle', 'sprint', 'shot'];
  const KNAME = { shot: 'Şut', dribble: 'Çalım', header: 'Kafa topu', onetwo: 'Verkaç', tackle: 'Top kapma', sprint: 'Hız koşusu' };
  const KDRILL = { dribble: 'dribbling', header: 'heading', onetwo: 'passing', tackle: 'defending', sprint: 'pace' };
  const MINI_PTS = { success: 80, partial: 40 };
  const SKILL = [0.25, 0.38, 0.5, 0.62];
  const TIER = ['Amatör', 'Profesyonel', 'Yıldız', 'Efsane'];
  let st = null, busy = false;
  const P = () => Game.state && Game.state.player;
  function on() {
    try {
      const s = Game.state;
      if (!s || !s.player || Game.inStreet() || s.mode === 'wc' || s.player.position === 'GK') return false;
      if (typeof AgeGate !== 'undefined' && AgeGate.kid && AgeGate.kid()) return false;
      if ((typeof Remote !== 'undefined' && Remote.off('duel'))) return false; // panelden kapatıldı
      return true;
    } catch (e) { return false; }
  }
  const hex = (n) => { const a = new Uint8Array(n); (window.crypto || {}).getRandomValues ? crypto.getRandomValues(a) : a.forEach((_, i) => { a[i] = Math.floor(Math.random() * 256); }); return Array.from(a, (x) => x.toString(16).padStart(2, '0')).join(''); };
  // bu kariyerin Teke Tek kimliği (kayıtta saklanır; her karakterin kendi kimliği olur)
  function cid() {
    const p = P();
    if (!p) return '';
    if (!p.ttkCid) { p.ttkCid = 'c-' + hex(10); try { Game.save(); } catch (e) { /* yok */ } }
    return p.ttkCid;
  }
  function ident() {
    try {
      const v = JSON.parse(localStorage.getItem(KID) || 'null');
      if (v && v.id && v.sk) return v;
    } catch (e) { /* yok */ }
    const v = { id: 'sf-' + hex(12), sk: hex(24) };
    try { localStorage.setItem(KID, JSON.stringify(v)); } catch (e) { /* yok */ }
    return v;
  }
  function card() {
    const p = P(), c = (Game.club && Game.club()) || {};
    const nm = `${p.name || ''} ${(p.surname || '').charAt(0)}.`.trim();
    return { nm, ovr: Player.overall(p, true), pos: p.position, c1: c.c1, c2: c.c2, nat: p.nation || '', cid: cid() };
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
  // yükleniyor: son bilinen ligin arması nabız atar, kart ve tablo yer tutucuları parlar
  const loading = () => {
    let t = 0; try { const l = JSON.parse(localStorage.getItem('sf_duel_last') || 'null'); if (l && l.tier != null) t = Math.max(0, Math.min(3, l.tier | 0)); } catch (e) { t = 0; }
    return `<div class="ttk-load ttk-m${t}">${emblem(t, 74, 'pulse')}<b>${esc(T2('Arenaya bağlanıyor…'))}</b><div class="ttk-sk"><i class="c"></i><i></i><i></i><i></i></div></div>`;
  };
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
  // lig arması (SVG): Amatör bronz · Profesyonel gümüş · Yıldız altın · Efsane mor-elmas
  const METAL = [['#f3c08f', '#b06a33', '#5c2f12'], ['#f4f8fc', '#a9b6c8', '#4b5870'], ['#fff1a6', '#e5b22b', '#7a5208'], ['#f2d6ff', '#a45cf0', '#3a1170']];
  let emN = 0;
  function emblem(t, size, mode) {
    t = Math.max(0, Math.min(3, t | 0)); const m = METAL[t], id = 'ttkg' + (emN++);
    const star = (x, y, r) => { let d = ''; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r; d += (i ? 'L' : 'M') + (x + rr * Math.cos(a)).toFixed(1) + ' ' + (y + rr * Math.sin(a)).toFixed(1); } return `<path d="${d}Z" fill="url(#${id}s)"/>`; };
    const mark = t === 0 ? star(50, 56, 17) : t === 1 ? star(38, 58, 12) + star(62, 58, 12) : t === 2 ? star(50, 46, 12) + star(33, 66, 10) + star(67, 66, 10)
      : `<path d="M28 66 L24 40 L38 52 L50 32 L62 52 L76 40 L72 66 Z" fill="url(#${id}s)"/><circle cx="50" cy="76" r="5" fill="#7ff3ff"/>`;
    return `<svg class="ttk-em ttk-m${t}${mode ? ' ' + mode : ''}" viewBox="0 0 100 112" width="${size}" height="${Math.round(size * 1.12)}" aria-hidden="true"><defs>
      <linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${m[0]}"/><stop offset=".5" stop-color="${m[1]}"/><stop offset="1" stop-color="${m[2]}"/></linearGradient>
      <linearGradient id="${id}i" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a2240"/><stop offset="1" stop-color="#070b18"/></linearGradient>
      <linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="${m[0]}"/></linearGradient></defs>
      <path d="M50 3 L94 17 V52 C94 82 72 100 50 109 C28 100 6 82 6 52 V17 Z" fill="url(#${id})"/>
      <path d="M50 12 L85 23 V52 C85 76 68 91 50 99 C32 91 15 76 15 52 V23 Z" fill="url(#${id}i)"/>
      <path d="M50 12 L85 23 V34 C70 28 30 28 15 34 V23 Z" fill="#fff" opacity=".08"/>${mark}</svg>`;
  }
  function left(t) {
    const ms = Math.max(0, t - Date.now()), d = Math.floor(ms / 864e5), h = Math.ceil(ms / 36e5);
    return d >= 2 ? `${d} ${T2('gün')}` : h >= 2 ? `${h} ${T2('saat')}` : T2('Son saat');
  }
  const myIdx = (L) => (L && L.rows ? L.rows.findIndex((r) => r.me) : -1);
  // sunucudan gelen ayarlar (uygulama güncellemesi gerekmeden değişebilir); eski sunucuda varsayılanlar
  const feat = () => Object.assign({ live: false, rematch: false, report: false, block: false, waitMin: 120, poll: 2500 }, (st && st.feat) || {});
  // bölüm sonucu etiketi (rakibin bölümü için)
  function outLabel(k, r) {
    if (!r || r.o === 'quit') return T2('Oynanmadı');
    if (k === 'shot') return r.o === 'goal' ? T2('Gol') : r.o === 'post' || r.o === 'bar' ? T2('Direk') : T2('Kaçtı');
    return T2(r.o === 'success' ? 'Başarılı' : r.o === 'partial' ? 'Yarım' : 'Başarısız');
  }
  const kindAt = (i) => (Array.isArray(st && st.kinds) ? st.kinds : KINDS)[i] || 'shot';
  // kalan süre: "1 sa 20 dk" / "35 dk"
  function mins(t) {
    const m = Math.max(1, Math.ceil((t - Date.now()) / 60e3)), h = Math.floor(m / 60);
    return h ? (m % 60 ? `${h} ${T2('sa')} ${m % 60} ${T2('dk')}` : `${h} ${T2('sa')}`) : `${m} ${T2('dk')}`;
  }
  // rakip adı: bot ise "antrenman rakibi" etiketi; gerçek oyuncuya dokununca bildir/engelle
  function whoHtml(o, cls) {
    if (!o) return `<span class="${cls || ''}">?</span>`;
    const tag = o.bot ? ` <em class="ttk-botg">${esc(T2('antrenman rakibi'))}</em>` : '';
    const tap = !o.bot && o.rk && (feat().report || feat().block) ? ` data-duel="who" data-rk="${esc(o.rk)}" data-nm="${esc(o.nm || '')}" role="button" tabindex="0"` : '';
    return `<span class="${cls || ''}${tap ? ' ttk-tap' : ''}"${tap}>${flag(o.nat)}${esc(o.nm || '?')}</span>${tag}`;
  }
  // duyuru şeridi (panelden): dile göre Türkçe ya da İngilizce metin, düz yazı
  function annHtml() {
    const a = st && st.ann;
    if (!a || !(a.tr || a.en)) return '';
    const lang = typeof I18N !== 'undefined' && I18N.lang ? I18N.lang : 'tr';
    const txt = lang === 'tr' ? a.tr || a.en : a.en || a.tr;
    const k = ['info', 'gold', 'red'].includes(a.kind) ? a.kind : 'info';
    return `<div class="ttk-ann ${k}" role="status"><span data-emo>${k === 'gold' ? '🏆' : k === 'red' ? '⚠️' : '📣'}</span><p>${esc(txt)}</p></div>`;
  }
  // rövanş davetleri
  function invitesHtml(I) {
    const inv = (I && I.invites) || [];
    if (!inv.length || !feat().rematch) return '';
    const can = st.today < st.max && st.cost != null;
    return `<div class="ttk-inv"><b>${esc(T2('Rövanş davetleri'))}</b>${inv.slice(0, 3).map((x) => `<div class="ttk-invr"><span>${flag(x.nat)}${esc(x.nm || '?')}<small>${esc(T2(x.playing ? 'Şu an oynuyor — katılırsan canlı!' : 'Rövanş istiyor'))}</small></span>${can ? `<button class="sl-btn" type="button" data-duel="accept" data-id="${esc(x.id)}">${esc(T2('Kabul et'))}<em>${st.cost === 0 ? esc(T2('Ücretsiz')) : st.cost + ' ⭐'}</em></button>` : ''}</div>`).join('')}</div>`;
  }
  // rakip bekleyen maçlar
  function waitingHtml(I) {
    const w = (I && I.waiting) || [];
    if (!w.length) return '';
    return `<div class="ttk-ib ttk-wl"><b>${esc(T2('Rakip bekleyen maçların'))}</b>${w.slice(0, 5).map((x) => `<div class="ttk-ibr"><span>${esc(T2('Senin puanın'))}: <b>${x.my}</b></span><em>${x.playing ? `<i class="ttk-dotlive"></i>${esc(T2('Rakibin şu an oynuyor'))}` : esc(T2(x.rematch ? 'Rövanş bekleniyor' : 'Rakip aranıyor')) + ' · ' + esc(T2('en geç')) + ' ' + esc(mins(x.until))}</em></div>`).join('')}
      <p class="ttk-note">${esc(T2('Biri senin maçına karşı oynayınca ikiniz de puanınızı alırsınız. Süre dolarsa maçın antrenman rakibiyle sonuçlanır.'))}</p></div>`;
  }
  // etkinlikler (panelden): ad, kalan süre, ödüller, senin yerin; dokununca ilk 10
  const EVM = { best: 'En yüksek tek maç puanı', wins: 'En çok galibiyet', points: 'En çok puan', goals: 'En çok gol', matches: 'En çok maç' };
  let evCache = [];
  const evName = (e) => { const tr = (typeof I18N === 'undefined' || !I18N.lang || I18N.lang === 'tr'); return (tr ? e.tr || e.en : e.en || e.tr) || ''; };
  function eventsHtml(E) {
    const items = ((E && E.items) || []).filter((e) => e && e.id && Array.isArray(e.prizes));
    evCache = items;
    if (!items.length) return '';
    return items.slice(0, 3).map((e, i) => {
      const now = Date.now(), soon = e.from > now;
      const when = soon ? `${T2('Etkinlik başlıyor')}: ${mins(e.from)}` : e.ended ? T2(e.paid ? 'Bitti · ödüller dağıtıldı' : 'Bitti · ödüller dağıtılıyor') : `⏱ ${mins(e.to)}`;
      const me = e.me ? `${esc(T2('Sıran'))} #${e.me.rank}/${e.players} · ${e.me.v}` : e.eligible === false ? esc(T2('Bu etkinlik başka bir lig için')) : esc(T2('Henüz sıralamada değilsin')) + (e.minMatches > 1 ? ` (${esc(T2('en az'))} ${e.minMatches} ${esc(T2('maç'))})` : '');
      return `<button type="button" class="ttk-ev${e.ended ? ' end' : ''}" data-duel="event" data-i="${i}"><span class="ttk-ev-ic" data-emo>🏅</span><span class="ttk-ev-t"><b>${esc(evName(e))}</b><small>${esc(T2(EVM[e.metric] || 'Teke Tek etkinliği'))} · ${esc(when)}</small><small class="me">${me}</small></span><span class="ttk-ev-p">${e.prizes.slice(0, 3).map((p, k) => `<i>${k + 1}. ${p}⭐</i>`).join('')}</span></button>`;
    }).join('');
  }
  function eventSheet(i) {
    const e = evCache[i]; if (!e) return;
    track('duel_event_view', {});
    const rows = (e.top || []).map((r, k) => `<div class="ttk-lr${r.me ? ' me' : ''}"><b class="ttk-evk">${k + 1}</b><span class="ttk-lr-n">${flag(r.nat)}${esc(r.nm || '?')}</span><b>${r.v}</b><small>${r.prize ? '+' + r.prize + ' ⭐' : ''}</small></div>`).join('') || `<p class="ttk-note">${esc(T2('Henüz kimse yok. İlk sen ol!'))}</p>`;
    const meRow = e.me && e.me.rank > 10 ? `<div class="ttk-lr me"><b class="ttk-evk">${e.me.rank}</b><span class="ttk-lr-n">${esc(T2('Sen'))}</span><b>${e.me.v}</b><small></small></div>` : '';
    Game.modal(`<h3>${esc(evName(e))}</h3><p class="ttk-note">${esc(T2(EVM[e.metric] || 'Teke Tek etkinliği'))}${e.minMatches > 1 ? ` · ${esc(T2('en az'))} ${e.minMatches} ${esc(T2('maç'))}` : ''} · ${esc(T2('Ödüller'))}: ${e.prizes.map((p, k) => `${k + 1}. ${p} ⭐`).join(', ')}</p><div class="ttk-evl">${rows}${meRow}</div><p class="ttk-note">${esc(T2('Etkinlik süresince oynadığın Teke Tek maçları sayılır. Bitince ödüller kendiliğinden hediye olarak gelir.'))}</p>`, [{ t: esc(T2('Tamam')), cls: 'btn-big' }]);
  }
  // sonuçlanan maçlar: tekrar izle, rövanş
  let recentCache = [];
  function recentHtml(I) {
    const r = (I && (I.recent || I.items)) || [];
    recentCache = r.slice(0, 6);
    if (!r.length) return '';
    return `<div class="ttk-ib"><b>${esc(T2('Sonuçlanan maçların'))}</b>${recentCache.map((x, i) => `<div class="ttk-ibr ${esc(x.res || '')}${x.nw ? ' nw' : ''}"><span>${whoHtml({ nm: x.nm, nat: x.nat, bot: x.bot, rk: x.rk })}${x.nw ? ` <i class="ttk-new">${esc(T2('Yeni'))}</i>` : ''}${x.live ? ` <i class="ttk-livetag">${esc(T2('CANLI'))}</i>` : ''}</span><span>${x.mine} – ${x.theirs}</span><em>${esc(T2(x.res === 'W' ? 'Kazandın!' : x.res === 'L' ? 'Kaybettin' : 'Berabere'))}</em>
      <span class="ttk-ibb">${Array.isArray(x.myRounds) && x.myRounds.length ? `<button type="button" class="sl-btn ghost" data-duel="replay" data-i="${i}">▶ ${esc(T2('İzle'))}</button>` : ''}${x.canRm && feat().rematch && st.today < st.max && st.cost != null ? `<button type="button" class="sl-btn" data-duel="rematch" data-mid="${esc(x.mid)}">${esc(T2('Rövanş'))}</button>` : ''}</span></div>`).join('')}</div>`;
  }
  // yükselme yolu: dört arma; bulunduğun lig parlar, üsttekiler kilitli
  function ladderHtml(t) {
    const items = TIER.map((_, i) => `<div class="ttk-step${i === t ? ' now' : i > t ? ' lock' : ' done'}">${emblem(i, i === t ? 46 : 34, i > t ? 'lock' : '')}<small>${esc(tn(i))}</small></div>`).join('<i class="ttk-link"></i>');
    const tip = t < 3 ? T2("İlk 3'e gir, üst lige çık") : T2('Zirvedesin! Grubunda birinci ol, ödülü kap');
    return `<div class="ttk-ladder"><div class="ttk-steps">${items}</div><p>${esc(tip)}</p></div>`;
  }
  function tableHtml(L) {
    const n = L.rows.length, prizes = L.prizes || [], on2 = !!L.prizeOn;
    // ödül çipi: gerçek oyuncular arasındaki ilk 3 sıraya (botlar sayılmaz)
    const realRank = new Map(); L.rows.filter((r) => r.real !== false && r.played > 0).forEach((r, k) => realRank.set(r, k));
    const rows = L.rows.map((r, i) => {
      const zone = i < L.up ? 'up' : (L.down && i >= n - L.down && n >= 4) ? 'down' : '';
      const cut = (i === L.up - 1 && n > L.up) ? ' cut-up' : (L.down && n >= 4 && i === n - L.down - 1) ? ' cut-down' : '';
      const rank = i === 0 ? `<span class="ttk-cup" data-emo>🏆</span>` : `${i + 1}`;
      return `<tr class="${r.me ? 'me' : ''} ${zone}${cut}"><td class="ttk-rk">${rank}</td><td class="ttk-pl"><i style="background:${esc(r.c1 || '#888')}"></i>${r.me ? `${flag(r.nat)}<span>${esc(r.nm)}</span>` : whoHtml({ nm: r.nm, nat: r.nat, bot: r.real === false, rk: r.rk })}${on2 && realRank.has(r) && realRank.get(r) < 3 && prizes[realRank.get(r)] ? `<em class="ttk-gift">+${prizes[realRank.get(r)]} ⭐</em>` : ''}</td><td>${r.played}</td><td>${r.w}-${r.d}-${r.l}</td><td><b>${r.pts}</b></td></tr>`;
    }).join('');
    return `<div class="ttk-box"><div class="ttk-box-h"><b>${esc(T2('Lig tablosu'))}</b><span class="ttk-key">${L.up ? `<i class="up"></i>${esc(T2('Yükselme'))}` : ''}${L.down ? `<i class="down"></i>${esc(T2('Düşme'))}` : ''}</span></div>
      ${L.prizes && !L.prizeOn && (L.need || 10) > 1 ? `<p class="ttk-pz">${esc(T2('Haftalık token ödülü, grubunda en az 10 aktif oyuncu olunca başlar'))} (${L.realActive || 0}/${L.need || 10})</p>` : ''}
      <div class="ttk-tw"><table class="ttk-t"><thead><tr><th>#</th><th>${esc(T2('Oyuncu'))}</th><th>${esc(T2('Maç'))}</th><th>${esc(T2('G-B-M'))}</th><th>${esc(T2('puan'))}</th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
  }
  function viewHtml(L, I, withHero, E) {
    const cost = st.cost, can = st.today < st.max && cost != null, mi = myIdx(L);
    const R = st.reward || {}, gift = +R.gift || 0, onlyGift = gift > 0 && !R.place && !R.moved && R.amount <= gift;
    const rw = st.reward ? `<div class="ttk-rw${gift ? ' gift' : ''}">${onlyGift ? '<span class="ttk-gift-ic" data-emo>🎁</span>' : emblem(R.tier, 34)}<div>${onlyGift ? '' : `<b>${esc(T2('Haftalık ödül'))}${R.place ? ` · #${R.place}` : ''}</b><small>${esc(tn(R.tier))} · ${R.moved > 0 ? esc(T2('Üst lige yükseldin!')) : R.moved < 0 ? esc(T2('Bir alt lige düştün.')) : esc(T2('Ligde kaldın.'))}</small>`}${gift ? `<b>${onlyGift ? '' : '🎁 '}${esc(T2('Hediye'))}: +${gift} ⭐</b>${R.note ? `<small>${esc(R.note)}</small>` : ''}` : ''}</div>${st.reward.amount > 0 ? `<button class="sl-btn" data-duel="claim" type="button">+${st.reward.amount} ⭐ ${esc(T2('Ödülü al'))}</button>` : `<button class="sl-btn ghost" data-duel="claim" type="button">${esc(T2('Tamam'))}</button>`}</div>` : '';
    const ib = invitesHtml(I) + waitingHtml(I) + recentHtml(I);
    const hero = `<div class="ttk-hero ttk-m${L.tier}"><div class="ttk-beams"></div>${emblem(L.tier, 92, 'big')}
      <div class="ttk-hero-t"><small>${esc(T2('Teke Tek'))} · ${esc(T2('Arena'))}</small><b>${esc(tn(L.tier))} ${L.grp}</b>
      <div class="ttk-pills"><span class="ttk-pill">⏱ ${esc(T2('Lig bitimine'))}: ${esc(left(L.weekEnd))}</span>${mi >= 0 ? `<span class="ttk-pill rk">${esc(T2('Sıran'))} #${mi + 1}/${L.rows.length}</span>` : ''}</div></div></div>`;
    const price = cost === 0 ? esc(T2('Ücretsiz')) : `${cost} ⭐`;
    const adBtn = can && st.ad ? `<button class="btn ttk-adplay" data-duel="playad" type="button">▶ ${esc(T2('Reklam izle'))}<small>${esc(T2('Ücretsiz'))}</small></button>` : '';
    const playBox = `<div class="ttk-playbox"><div class="ttk-day"><b>${st.today}/${st.max}</b><small>${esc(T2('bugün'))}</small></div>
      <button class="btn btn-big ttk-play${can ? '' : ' off'}" data-duel="play" type="button"${can ? '' : ' disabled'}>${can ? `<span>${esc(T2('Maç yap'))}</span><em>${price}</em>` : esc(T2('Bugünkü maçların bitti'))}</button>${adBtn}</div>`;
    const mine = mi >= 8 ? `<div class="ttk-mine"><span>${esc(T2('Sen'))}</span><b>#${mi + 1}</b><span>${L.rows[mi].pts} ${esc(T2('puan'))}</span></div>` : '';
    return `${annHtml()}${withHero === false ? '' : hero}${rw}${playBox}${eventsHtml(E)}${ib}${ladderHtml(L.tier)}${tableHtml(L)}${mine}`;
  }
  async function load() {
    if (document.querySelector('#duel-page:not(.hidden)')) return page();
    const root = document.getElementById('duel-ph');
    if (!root) return;
    root.innerHTML = loading();
    try {
      st = await call('hello', card());
      if (st && st.wrongChar) return page();
      const [L, I] = await Promise.all([call('league'), call('inbox')]);
      if (!document.getElementById('duel-ph')) return;
      document.getElementById('duel-ph').innerHTML = viewHtml(L, I);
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
    if (busy) return; // bu oturumda oynanan maç yarım sayılmaz
    const c = getCur();
    if (!c || !c.mid) return;
    try { const r = await call('finish', { mid: c.mid, rounds: c.rounds || [] }); saveCur(null); if (r && r.res) Game.toast(`${T2('Yarım kalan Teke Tek maçı tamamlandı')}: ${r.my} – ${r.opp}`, r.res === 'W' ? 'good' : ''); else if (r && r.pending) Game.toast(`${T2('Yarım kalan Teke Tek maçın kaydedildi')}: ${r.my}`, ''); } catch (e) { if (e && e.code === 'no_match') saveCur(null); }
  }
  function host() {
    let el = document.getElementById('duel-ov');
    if (!el) { el = document.createElement('div'); el.id = 'duel-ov'; el.className = 'mt-moment drill hidden'; document.body.appendChild(el); }
    return el;
  }
  // maç katmanında bekleme ekranları (rakip aranıyor, sonuç hesaplanıyor)
  function waitScreen(el, txt, kind, sub, btn) {
    const t = st && st.tier != null ? st.tier : 0;
    let box = el.querySelector('.ttk-wait');
    if (!box) { box = document.createElement('div'); el.appendChild(box); }
    box.className = `ttk-wait ttk-m${t} ${kind || ''}`;
    box.innerHTML = `<div class="ttk-beams"></div><div class="ttk-radar">${emblem(t, 64)}<i></i><i></i></div><b>${esc(txt)}</b>${sub ? `<small class="ttk-wsub">${sub}</small>` : ''}${btn ? `<button type="button" class="sl-btn ghost ttk-wbtn">${esc(btn)}</button>` : ''}`;
    return box;
  }
  // bölüm geçiş kartı: "Bölüm 3/10 · Kafa topu" ve kısa talimat
  function stepCard(el, i, n, k, d) {
    const t = st && st.tier != null ? st.tier : 0;
    const box = document.createElement('div');
    box.className = `ttk-stepov ttk-m${t}`;
    box.innerHTML = `<small>${esc(T2('Bölüm'))} ${i + 1}/${n}</small><b>${esc(T2(KNAME[k] || 'Şut'))}</b>${d ? `<p>${esc(T2(d.d))}</p>` : ''}<div class="ttk-dots">${Array.from({ length: n }, (_, j) => `<i class="${j < i ? 'done' : j === i ? 'now' : ''}"></i>`).join('')}</div>`;
    el.appendChild(box);
    const ms = calm() ? 500 : d ? 1500 : 900;
    return new Promise((res) => setTimeout(() => { box.classList.add('out'); setTimeout(() => { box.remove(); res(); }, calm() ? 0 : 220); }, ms));
  }
  const calm = () => { try { return window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  // maç öncesi VS girişi: iki kart karşılıklı kayar
  function vs(el, m) {
    const me = card(), t = st && st.tier != null ? st.tier : m.tier;
    const side = (cls, o, tier, extra) => `<div class="ttk-vs-c ${cls} ttk-m${tier}"><b class="o">${o.ovr}</b>${emblem(tier, 44)}<span class="n">${flag(o.nat)}${esc(o.nm || '?')}</span><small>${esc(tn(tier))}${extra || ''}</small></div>`;
    const box = document.createElement('div');
    box.className = 'ttk-vs';
    const foe = m.opp || { nm: '?', ovr: '?' };
    box.innerHTML = `<div class="ttk-beams"></div>${side('l', me, t)}<div class="ttk-vs-x">VS${m.live ? `<i class="ttk-livetag">${esc(T2('CANLI'))}</i>` : ''}</div>${side('r', foe, m.tier, m.opp && m.opp.bot ? ' · ' + esc(T2('antrenman rakibi')) : m.wait ? ' · ' + esc(T2('rakip aranıyor')) : '')}`;
    el.appendChild(box);
    return new Promise((res) => setTimeout(() => { box.classList.add('out'); setTimeout(() => { box.remove(); res(); }, calm() ? 0 : 260); }, calm() ? 1100 : 2300));
  }
  async function rankNow() {
    try { const L = await Promise.race([call('league'), new Promise((_, rj) => setTimeout(() => rj(new Error('t')), 5000))]); const i = myIdx(L); return i >= 0 ? i + 1 : 0; } catch (e) { return 0; }
  }
  function resultHtml(res, m, rounds, before, after) {
    const pts = res.res === 'W' ? 3 : res.res === 'D' ? 1 : 0, oppNm = m.opp && m.opp.nm ? m.opp.nm : '?';
    const orr = Array.isArray(m.oppRounds) ? m.oppRounds : [];
    const rows = rounds.map((r, i) => { const o = (orr[i] || {}).s || 0; const kk = (Array.isArray(st && st.kinds) ? st.kinds : KINDS)[i] || 'shot'; return `<div class="ttk-rr" style="animation-delay:${(0.35 + i * 0.16).toFixed(2)}s"><span>${i + 1}<em>${esc(T2(KNAME[kk] || 'Şut'))}</em></span><b class="${r.s > o ? 'win' : ''}">${r.s}</b><i></i><b class="${o > r.s ? 'win' : ''}">${o}</b></div>`; }).join('');
    const mv = before && after ? (after < before ? `<span class="ttk-mv up">▲ ${before}. → ${after}.</span>` : after > before ? `<span class="ttk-mv down">▼ ${before}. → ${after}.</span>` : `<span class="ttk-mv">${after}.</span>`) : '';
    const cf = res.res === 'W' && !calm() ? `<div class="ttk-cf">${Array.from({ length: 14 }, (_, i) => `<i style="left:${(i * 7 + 3) % 100}%;animation-delay:${(i % 7) * 0.12}s"></i>`).join('')}</div>` : '';
    return `<div class="ttk-result ${res.res}">${cf}<div class="ev-tag">${esc(T2('Teke Tek'))}</div>
      <h2>${esc(T2(res.res === 'W' ? 'Kazandın!' : res.res === 'L' ? 'Kaybettin' : 'Berabere'))}</h2>
      ${m.replay ? `<p class="ttk-note">${esc(T2('Maç tekrarı'))}</p>` : ''}
      <div class="ttk-score"><div><small>${esc(T2('Sen'))}</small><b>${res.my}</b></div><span>–</span><div><small>${m.opp ? whoHtml(m.opp) : esc(oppNm)}</small><b>${res.opp}</b></div></div>
      <div class="ttk-rrs">${rows}</div>
      <div class="ttk-gain"><b>+${pts} ${esc(T2('puan'))}</b>${mv}</div>${m.live ? `<p class="ttk-note">${esc(T2('İkiniz de aynı anda oynadınız; ikiniz de puanınızı aldınız.'))}</p>` : ''}</div>`;
  }
  // mini oyun bölümü (antrenmandaki oyunlar; sonuç: success / partial / fail)
  function mini(k, hostEl, o) {
    const st2 = o.stt, base = { skill: o.skill, kits: o.kits, number: o.number };
    if (k === 'dribble') return MiniGame.dribble(hostEl, Object.assign(base, { dribbling: st2.dribbling, rounds: 2 }));
    if (k === 'header') return MiniGame.header(hostEl, Object.assign(base, { heading: st2.heading, physical: st2.physical }));
    if (k === 'onetwo') return MiniGame.onetwo(hostEl, Object.assign(base, { passing: st2.passing, mates: o.mates }));
    if (k === 'sprint') return MiniGame.sprint(hostEl, Object.assign(base, { pace: st2.pace }));
    if (k === 'tackle') {
      const cfg = o.d && o.d.cfg ? o.d.cfg : { title: 'Topu kap!', button: 'MÜDAHALE!', okText: 'TERTEMİZ!', partialText: 'Faul olurdu', failText: 'Geçildin', rounds: 1 };
      return MiniGame.timing(hostEl, Object.assign({ kind: 'tackle', desc: o.d ? o.d.d : '', green: Math.max(0.1, 0.26 - o.skill * 0.12), yellow: 0.07, speed: 0.75 + 0.6 * o.skill, kits: o.kits, number: o.number }, cfg, { rounds: 1 }));
    }
    return Promise.resolve({ result: 'fail' });
  }
  // canlı durum yoklayıcı: rakip katıldı mı, rakibin bölümleri (canlı maçta ve rakip bekleyen maçta)
  function poller(m, onUpd) {
    let busyP = false, stop = false, iv = 0;
    const tickP = async () => {
      if (busyP || stop) return; busyP = true;
      try { const L = await call('live', { mid: m.mid }); if (!stop && L) onUpd(L); } catch (e) { /* ağ: sonraki turda */ } finally { busyP = false; }
    };
    iv = setInterval(tickP, Math.max(1500, +feat().poll || 2500));
    return { stop() { stop = true; clearInterval(iv); }, now: tickP };
  }
  const errText = (c) => T2(c === 'daily_limit' ? 'Bugünkü maçların bitti' : c === 'rematch_gone' ? 'Bu rövanş artık geçerli değil' : c === 'rematch_sent' ? 'Bu oyuncuya bugün zaten rövanş istedin' : /^rematch/.test(String(c)) ? 'Rövanş şu an yapılamıyor' : c === 'rate' ? 'Çok sık denendi, biraz sonra tekrar dene' : 'Teke Tek için internet gerekli');
  // useAd: 4. ve 5. maç token yerine ödüllü reklamla (reklam tamamlanmazsa maç başlamaz, hak harcanmaz)
  // extra: { rm: davet } rövanşı kabul, { rmOf: maç } rövanş iste
  async function play(useAd, extra) {
    if (busy || !st || !on()) return;
    const cost = st.cost;
    if (cost == null) return;
    const viaAd = !!useAd && !!st.ad;
    if (!viaAd && cost > 0 && typeof Tokens !== 'undefined' && Tokens.left() < cost) {
      track('duel_need', { cost });
      Tokens.shop({ src: 'duel', need: cost });
      return;
    }
    busy = true;
    if (viaAd) {
      let ok = false;
      try { ok = typeof Ads !== 'undefined' && Ads.show ? await Ads.show() : false; } catch (e) { ok = false; }
      if (!ok) { busy = false; Game.toast(T2('Reklam tamamlanmadı'), 'bad'); return; }
      track('duel_ad', { n: st.today + 1 });
    }
    let m;
    const el0 = host();
    el0.innerHTML = ''; el0.classList.remove('hidden');
    waitScreen(el0, T2('Rakip aranıyor…'), 'search');
    try { m = await call('start', Object.assign({ v: 3, cid: cid(), ad: viaAd ? 1 : 0 }, extra || {})); } catch (e) {
      busy = false;
      el0.classList.add('hidden'); el0.innerHTML = '';
      const c = e && e.code;
      if (c === 'wrong_char') { page(); return; }
      Game.toast(errText(c), 'bad');
      if (/^rematch/.test(String(c))) page();
      return;
    }
    if (!m.resumed) {
      // reklamla açıldıysa ve sunucu da bu maç için reklamı kabul ediyorsa token alınmaz; değilse ücret tokenden
      const fee = viaAd && m.ad ? 0 : (m.cost != null ? m.cost : cost);
      if (fee > 0) {
        const ok = typeof Places !== 'undefined' && Places.tok && Places.tok.spend ? Places.tok.spend(fee, { k: 'duel' }) : true;
        if (!ok) { busy = false; el0.classList.add('hidden'); el0.innerHTML = ''; Tokens.shop({ src: 'duel', need: fee }); return; }
      }
      track('duel_start', { n: m.n, cost: fee, ad: viaAd ? 1 : 0, tier: m.tier, bot: m.opp && m.opp.bot ? 1 : 0, live: m.live ? 1 : 0, wait: m.wait ? 1 : 0, rm: extra ? 1 : 0 });
    }
    if (!Array.isArray(m.oppRounds)) m.oppRounds = [];
    const prev = getCur();
    const cur = { mid: m.mid, rounds: prev && prev.mid === m.mid ? prev.rounds || [] : [] };
    saveCur(cur);
    try { if (Phone.open && Phone.close) Phone.close(); } catch (e) { /* yok */ }
    { const pgEl = document.getElementById('duel-page'); if (pgEl) pgEl.classList.add('hidden'); }
    const el = host(), p = P();
    // canlı/eşzamanlı: rakibin bölümleri geldikçe skor ve akış güncellenir; rakibi bitmiş maçta bölümler sen oynadıkça açılır
    const together = () => !!(m.wait || m.live);
    const oppName = () => (m.opp && m.opp.nm ? m.opp.nm : T2('Rakip'));
    const descLine = () => `${esc(T2('Sen'))} · ${m.opp ? `${flag(m.opp.nat)}${esc(m.opp.nm || '?')} (${m.opp.ovr || '?'})${m.opp.bot ? ' · ' + esc(T2('antrenman rakibi')) : ''}` : esc(T2('Rakip aranıyor… sen başla, biri katılabilir'))}`;
    el.innerHTML = `<div class="mm-head"><div class="mm-min dr-tag">${esc(T2('TEKE TEK'))}</div>
      <div class="mm-tt"><div class="mm-title"><span id="ttk-me">0</span> – <span id="ttk-op">0</span></div><div class="mm-desc" id="ttk-desc">${descLine()}</div></div><i class="ttk-livetag${m.live ? '' : ' hidden'}" id="ttk-lv">${esc(T2('CANLI'))}</i></div>
      <div class="ttk-feed" id="ttk-feed" aria-live="polite"></div>
      <div class="dr-host" id="ttk-host"></div>`;
    el.classList.remove('hidden');
    if (!cur.rounds.length) await vs(el, m);
    let me = cur.rounds.reduce((a, r) => a + r.s, 0), op = 0, seenOpp = together() ? m.oppRounds.length : 0;
    const setScore = () => { const a = el.querySelector('#ttk-me'), b = el.querySelector('#ttk-op'); if (a) a.textContent = me; if (b) b.textContent = op; };
    const feed = (html) => { const f = el.querySelector('#ttk-feed'); if (!f) return; f.innerHTML = html; f.classList.remove('pop'); void f.offsetWidth; f.classList.add('pop'); };
    const oppLine = (i, r) => `<b>${esc(oppName())}</b> · ${i + 1}. ${esc(T2(KNAME[kindAt(i)] || 'Şut'))}: ${esc(outLabel(kindAt(i), r))}${r && r.s ? ` <em>+${r.s}</em>` : ''}`;
    if (together()) { op = m.oppRounds.reduce((a, r) => a + (r.s || 0), 0); setScore(); }
    const pol = together() ? poller(m, (L) => {
      if (L.opp && !m.opp) {
        m.opp = L.opp; m.live = true;
        const d = el.querySelector('#ttk-desc'), lv = el.querySelector('#ttk-lv');
        if (lv) lv.classList.remove('hidden');
        if (d && !d.dataset.step) d.innerHTML = descLine();
        feed(`<i class="ttk-dotlive"></i>${esc(T2('Rakip bulundu'))}: <b>${esc(m.opp.nm || '?')}</b> · ${esc(T2('CANLI'))}`);
        track('duel_live_found', {});
      }
      if (Array.isArray(L.oppRounds) && L.oppRounds.length >= m.oppRounds.length) {
        m.oppRounds = L.oppRounds;
        op = m.oppRounds.reduce((a, r) => a + (r.s || 0), 0); setScore();
        if (m.oppRounds.length > seenOpp) { const k = m.oppRounds.length - 1; feed(oppLine(k, m.oppRounds[k])); seenOpp = m.oppRounds.length; }
      }
    }) : null;
    try {
      const stt = Player.effStats(p), skill = SKILL[m.tier] || 0.3;
      const own = Game.club() || { id: 'X', c1: '#1f6feb', c2: '#ffffff' };
      const oc = m.opp || {};
      const kits = Sprites.kits(own, { id: 'OPP', c1: oc.c1 || '#5b6b8c', c2: oc.c2 || '#ffffff' });
      const narrow = window.innerWidth / window.innerHeight < 0.9;
      const hostEl = el.querySelector('#ttk-host');
      const kinds = Array.isArray(st.kinds) && st.kinds.length === KINDS.length ? st.kinds : KINDS;
      const N = kinds.length;
      const mates = (() => { try { return (Game.teamRoster(Game.state.clubId) || []).filter((x) => x.pos !== 'GK').map((x) => x.n); } catch (e) { return []; } })();
      let si = 0;
      for (let i = 0; i < N; i++) {
        const k = kinds[i], shotI = k === 'shot' ? si++ : -1;
        if (i < cur.rounds.length) { if (!together()) op += (m.oppRounds[i] || {}).s || 0; continue; }
        const d = KDRILL[k] && typeof DRILLS !== 'undefined' && DRILLS[KDRILL[k]] ? DRILLS[KDRILL[k]] : null;
        const dl = el.querySelector('#ttk-desc'); dl.dataset.step = '1';
        dl.textContent = `${T2('Bölüm')} ${i + 1}/${N} · ${T2(KNAME[k] || 'Şut')}${d ? ' · ' + T2(d.d) : ' · ' + oppName()}`;
        // telefonda açıklama satırı gizli: bölüm bilgisi her zaman görünen etikette
        { const tg = el.querySelector('.dr-tag'); if (tg) tg.textContent = `${i + 1}/${N} · ${T2(KNAME[k] || 'Şut')}`; }
        await stepCard(el, i, N, k, d);
        let sc;
        if (k === 'shot') {
          // pozisyon (savunmacılar, top, kaleci) tohumdan kurulur; oyun sırasındaki çizim efektleri tohumu etkilemesin diye yalnız kurulumda
          const scene = await seeded((m.seed * 31 + i * 7919) | 0, async () => Scenes.make(SCENES[shotI % SCENES.length], { skill, mates: [], number: p.shirt, position: p.position, pace: stt.pace, narrow }));
          const r = await MiniGame.play(hostEl, scene, { stats: stt, skill, cond: 0.8, kits, number: p.shirt, mateChance: () => 0 });
          if (r && r.outcome === 'auto') break;
          sc = score(r);
        } else {
          const r = await mini(k, hostEl, { skill, kits, number: p.shirt, stt, mates, d });
          if (!r || r.result === 'auto') break;
          sc = { o: String(r.result), s: MINI_PTS[r.result] || 0 };
        }
        cur.rounds.push(sc); saveCur(cur);
        // ilerleme sunucuya da (uygulama kapanırsa maç o ana kadarki puanla biter); hata olursa maç sürer
        call('progress', { mid: cur.mid, rounds: cur.rounds }).catch(() => {});
        me += sc.s;
        if (!together()) { const o = m.oppRounds[i]; op += (o || {}).s || 0; if (o) feed(oppLine(i, o)); }
        else if (pol) pol.now();
        setScore();
      }
    } catch (e) { console.error(e); }
    let res = null;
    { const hostEl = el.querySelector('#ttk-host'); if (hostEl) hostEl.innerHTML = ''; }
    waitScreen(el, T2('Sonuç hesaplanıyor…'), 'calc');
    for (let k = 0; k < 3 && !res; k++) {
      try { res = await call('finish', { mid: cur.mid, rounds: cur.rounds }); } catch (e) { if (e && e.code === 'no_match') break; await new Promise((r) => setTimeout(r, 1500)); }
    }
    if (pol) pol.stop();
    MiniGame._abort = null;
    if (res) saveCur(null);
    // canlı: rakip hâlâ oynuyor → sonucu birlikte bekle (istersen arka planda)
    if (res && res.pending && res.live) {
      const L = await waitLive(el, m, res);
      if (L && L.status === 'done') res = { mid: m.mid, res: L.res, my: L.my, opp: L.oppTotal };
      else { busy = false; el.classList.add('hidden'); el.innerHTML = ''; Game.toast(T2('Rakibin bitirince sonucu Teke Tek\'te göreceksin.'), ''); page(); return; }
    }
    busy = false;
    if (res && res.res) {
      track('duel_end', { res: res.res, my: res.my, opp: res.opp, tier: m.tier, live: m.live ? 1 : 0 });
      // eşzamanlı maçta rakibin son hâli (bölümler, ad) sonuçtan önce alınır
      if (together() || !m.oppRounds.length) { try { const L = await call('live', { mid: m.mid, seen: 1 }); if (L) { if (L.opp) m.opp = L.opp; if (Array.isArray(L.oppRounds)) m.oppRounds = L.oppRounds; } } catch (e) { /* yok */ } }
      const before = st && st.rank ? st.rank : 0, after = before ? await rankNow() : 0;
      if (after && st) st.rank = after;
      el.classList.add('hidden'); el.innerHTML = '';
      const btns = [{ t: esc(T2('Tabloya dön')), cls: 'btn-big', fn: () => page() }];
      if (feat().rematch && m.opp && !m.opp.bot && m.opp.rk) btns.unshift({ t: esc(T2('Rövanş')), cls: 'btn-ghost', fn: () => rematch(m.mid) });
      Game.modal(resultHtml(res, m, cur.rounds, before, after), btns);
    } else if (res && res.pending) {
      track('duel_end', { res: 'wait', my: res.my, tier: m.tier });
      el.classList.add('hidden'); el.innerHTML = '';
      Game.modal(pendingHtml(res, cur.rounds), [{ t: esc(T2('Tabloya dön')), cls: 'btn-big', fn: () => page() }]);
    } else {
      el.classList.add('hidden'); el.innerHTML = '';
      Game.toast(T2('Sonuç gönderilemedi; bağlantı gelince otomatik tamamlanacak.'), 'bad');
    }
  }
  // canlı maçta önce bitiren: rakibin ilerlemesini izleyerek sonucu bekler (en çok ~7 dk; "arka planda bekle" ile çıkılabilir)
  function waitLive(el, m, res) {
    return new Promise((resolve) => {
      let done = false, iv = 0, n = 0;
      const fin = (v) => { if (done) return; done = true; clearInterval(iv); resolve(v); };
      const draw = (L) => {
        const rr = (L && L.oppRounds) || m.oppRounds || [], tot = rr.reduce((a, r) => a + (r.s || 0), 0);
        const sub = `${esc((L && L.opp && L.opp.nm) || (m.opp && m.opp.nm) || '?')} · ${rr.length}/10 ${esc(T2('bölüm'))} · ${tot} ${esc(T2('puan'))}<br>${esc(T2('Senin puanın'))}: <b>${res.my}</b>`;
        const box = waitScreen(el, T2('Rakibin hâlâ oynuyor…'), 'calc live', sub, T2('Arka planda bekle'));
        const b = box.querySelector('.ttk-wbtn'); if (b) b.onclick = () => fin(null);
      };
      draw(null);
      const tickW = async () => {
        if (done) return;
        if (++n > 170) return fin(null); // ~7 dk
        try { const L = await call('live', { mid: m.mid, seen: 1 }); if (done) return; if (L.status === 'done') return fin(L); draw(L); } catch (e) { /* sonraki tur */ }
      };
      iv = setInterval(tickW, Math.max(1500, +feat().poll || 2500));
      tickW();
    });
  }
  // rakip bekleyen maç: puan kaydedildi, sonuç gelince bildirilecek
  function pendingHtml(res, rounds) {
    const wm = +res.waitMin || feat().waitMin || 120;
    const tm = wm >= 60 ? `${Math.round(wm / 60)} ${T2('saat')}` : `${wm} ${T2('dk')}`;
    return `<div class="ttk-result P"><div class="ev-tag">${esc(T2('Teke Tek'))}</div>
      <h2>${esc(T2('Maçın kaydedildi!'))}</h2>
      <div class="ttk-score one"><div><small>${esc(T2('Senin puanın'))}</small><b>${res.my}</b></div></div>
      <p>${esc(T2('Ligindeki bir oyuncu aynı pozisyonları oynayınca maç sonuçlanır ve ikiniz de puanınızı alırsınız. Sonucu Teke Tek sayfasında göreceksin.'))}</p>
      <p class="ttk-note">${esc(T2('En geç'))} ${esc(tm)}. ${esc(T2('Gerçek rakip çıkmazsa maçın antrenman rakibiyle sonuçlanır.'))}</p></div>`;
  }
  // tekrar izle: iki tarafın bölümleri karşılıklı
  function replay(i) {
    const x = recentCache[i];
    if (!x) return;
    track('duel_replay', {});
    const m = { opp: { nm: x.nm, nat: x.nat, bot: x.bot, rk: x.rk }, oppRounds: x.oppRounds || [], replay: true, live: x.live };
    const btns = [{ t: esc(T2('Tamam')), cls: 'btn-big' }];
    if (x.canRm && feat().rematch && st && st.today < st.max && st.cost != null) btns.unshift({ t: esc(T2('Rövanş')), cls: 'btn-ghost', fn: () => rematch(x.mid) });
    Game.modal(resultHtml({ res: x.res, my: x.mine, opp: x.theirs }, m, x.myRounds || [], 0, 0), btns);
  }
  function rematch(mid) {
    if (!st || st.today >= st.max || st.cost == null) { Game.toast(T2('Bugünkü maçların bitti'), 'bad'); return; }
    track('duel_rematch', {});
    play(false, { rmOf: mid });
  }
  // bildir / engelle (sohbet yok: engelleme adı gizler ve rövanş davetlerini kapatır; eşleşmeyi etkilemez)
  function whoSheet(rk, nm) {
    const f = feat(), btns = [];
    if (f.report) btns.push({ t: esc(T2('Adı bildir')), cls: 'btn-ghost', fn: async () => { try { await call('report', { rk }); Game.toast(T2('Teşekkürler, bildirimin alındı.'), 'good'); track('duel_report', {}); } catch (e) { Game.toast(T2('Teke Tek için internet gerekli'), 'bad'); } } });
    if (f.block) btns.push({ t: esc(T2('Engelle')), cls: 'btn-ghost', fn: async () => { try { await call('block', { rk }); Game.toast(T2('Engellendi. Adı sana gizlenir ve rövanş daveti gelmez.'), 'good'); track('duel_block', {}); page(); } catch (e) { Game.toast(T2(e && e.code === 'too_many' ? 'Engelleme sınırına ulaştın' : 'Teke Tek için internet gerekli'), 'bad'); } } });
    btns.push({ t: esc(T2('Vazgeç')), cls: 'btn-big' });
    Game.modal(`<h3>${esc(nm || '?')}</h3><p>${esc(T2('Uygunsuz bir ad mı? Bildirebilir ya da engelleyebilirsin. Engellediğin oyuncunun adı sana gizlenir ve senden rövanş isteyemez.'))}</p>`, btns);
  }
  // ödül alma: tek seferlik kodla; bağlantı koparsa kod saklanır ve sonra aynı kodla yeniden istenir,
  // tokenler cihaza yalnız bir kez eklenir (kayıp ya da çift ödeme olmaz)
  const PEND = 'sf_duel_claim', DONE = 'sf_duel_claimed';
  const lsGet = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } };
  const lsSet = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* yok */ } };
  async function claim(silent) {
    let pend = lsGet(PEND, null);
    if (!pend && !(st && st.reward)) return;
    if (!pend) { pend = { n: 'r-' + hex(10), w: st.reward.week }; lsSet(PEND, pend); }
    try {
      const r = await call('claim', { n: pend.n, week: pend.w });
      const done = lsGet(DONE, []);
      if (!done.includes(pend.n)) {
        if (r.amount > 0 && typeof Tokens !== 'undefined' && Tokens.addGift) { Tokens.addGift(r.amount); Game.toast(`+${r.amount} ⭐ ${T2('hediye token')}`, 'good'); try { if (Tokens.refreshUI) Tokens.refreshUI(); } catch (e) { /* yok */ } }
        done.push(pend.n); lsSet(DONE, done.slice(-30));
        track('duel_reward', { amount: r.amount, tier: r.tier, moved: r.moved, place: r.place || 0 });
      }
      lsSet(PEND, null);
    } catch (e) {
      if (!silent) Game.toast(T2('Teke Tek için internet gerekli'), 'bad');
      return;
    }
    if (!silent) load();
  }

  // ---------- Teke Tek sayfası (ana menüden) ----------
  const LAST = 'sf_duel_last'; // son bilinen özet (internetsiz ana menü kartı için)
  const form = (list) => (list || []).slice(0, 5).map((m) => `<i class="ttk-f ${m.res}">${esc(letter(m.res))}</i>`).join('');
  function pct(a, b) { return b ? Math.round((100 * a) / b) : 0; }
  function cardHtml(me, rank, total) {
    const p = P(), c = (Game.club && Game.club()) || {};
    const c1 = me.c1 || c.c1 || '#1f6feb';
    const pos = (typeof POSITIONS !== 'undefined' && POSITIONS[p.position] && POSITIONS[p.position].short) || p.position;
    return `<div class="ttk-card ttk-m${me.tier}" style="--c1:${esc(c1)}"><i class="ttk-shine"></i>
      <div class="ttk-card-top"><div class="ttk-ovr"><b>${me.ovr}</b><small>${esc(pos)}</small></div>${emblem(me.tier, 40)}${rank ? `<div class="ttk-rank"><b>#${rank}</b><small>/${total}</small></div>` : ''}</div>
      <div class="ttk-name">${flag(me.nat || (P() || {}).nation)}<span>${esc(me.nm)}</span></div>
      <div class="ttk-tier">${esc(tn(me.tier))} · ${me.grp}</div>
      <div class="ttk-wdl"><div class="w"><b>${me.w}</b><small>${esc(letter('W'))}</small></div><span>-</span><div class="d"><b>${me.d}</b><small>${esc(letter('D'))}</small></div><span>-</span><div class="l"><b>${me.l}</b><small>${esc(letter('L'))}</small></div></div>
      <div class="ttk-stats">
        <div><b>${me.played}</b><small>${esc(T2('Maç'))}</small></div>
        <div><b>${pc(pct(me.w, me.played))}</b><small>${esc(T2('Galibiyet'))}</small></div>
        <div><b>${me.avg}</b><small>${esc(T2('Ort. puan'))}</small></div>
        <div><b>${me.best}</b><small>${esc(T2('En iyi'))}</small></div>
        <div><b>${pc(pct(me.goals, me.shots))}</b><small>${esc(T2('Gol isabeti'))}</small></div>
      </div>
      <div class="ttk-form"><span>${esc(T2('Son 5 maç'))}</span><div>${me.last.length ? form(me.last) : `<small>${esc(T2('Henüz maç yok'))}</small>`}</div></div></div>`;
  }
  function lastHtml(me) {
    if (!me.last.length) return `<p class="ttk-note">${esc(T2('Henüz maç yok'))}</p>`;
    return me.last.map((m) => {
      const d = new Date(m.t), dd = `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`;
      return `<div class="ttk-lr"><i class="ttk-f ${m.res}">${esc(letter(m.res))}</i><span class="ttk-lr-n">${flag(m.nat)}${esc(m.nm || '?')}${m.ovr ? ` <small>(${m.ovr})</small>` : ''}</span><b>${m.my} – ${m.opp}</b><small>${dd}</small></div>`;
    }).join('');
  }
  // ödüller: bu haftanın ilk 3 ödülü ve oyuncunun ödül geçmişi
  const MEDAL = ['🥇', '🥈', '🥉'];
  function prizesHtml(me) {
    const pz = me.prizes || [];
    if (!pz.length) return '';
    return `<div class="ttk-prz"><div class="ttk-box-h"><b>${esc(T2('Bu haftanın ödülleri'))}</b><small>${esc(tn(me.tier))}</small></div>
      <div class="ttk-prz-row">${pz.slice(0, 3).map((n, i) => `<div class="p${i + 1}"><span data-emo>${MEDAL[i]}</span><b>${n} ⭐</b><small>${i + 1}.</small></div>`).join('')}</div>
      <p>${esc(T2('Ödül, grubundaki gerçek oyuncular arasındaki sıraya göre verilir; botlar ödül almaz. O hafta 1 maç oynaman yeterli.'))}</p></div>`;
  }
  function rewardsHtml(me) {
    const rs = me.rewards || [];
    if (!rs.length) return `<p class="ttk-note">${esc(T2('Henüz ödül kazanmadın. Haftayı grubunda ilk 3\'te bitir, ödülü kap!'))}</p>`;
    return rs.map((r) => {
      if (r.gift) { const g = new Date(r.t || Date.now()), gd = `${String(g.getDate()).padStart(2, '0')}.${String(g.getMonth() + 1).padStart(2, '0')}`;
        return `<div class="ttk-lr"><span data-emo class="ttk-md">🎁</span><span class="ttk-lr-n">${esc(T2('Hediye'))}${r.note ? ' · ' + esc(r.note) : ''} · ${gd}</span><b>+${r.amount} ⭐</b><small class="${r.claimed ? '' : 'pend'}">${esc(T2(r.claimed ? 'Ödül alındı' : 'Alınmayı bekliyor'))}</small></div>`; }
      const d = new Date(Date.parse(r.week + 'T00:00:00Z')), dd = `${String(d.getUTCDate()).padStart(2, '0')}.${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
      return `<div class="ttk-lr"><span data-emo class="ttk-md">${MEDAL[(r.place || 1) - 1] || '🏅'}</span><span class="ttk-lr-n">${esc(tn(r.tier))} · ${dd}</span><b>+${r.amount} ⭐</b><small class="${r.claimed ? '' : 'pend'}">${esc(T2(r.claimed ? 'Ödül alındı' : 'Alınmayı bekliyor'))}</small></div>`;
    }).join('');
  }
  // kurallar: sayılar sunucudan (ödüller, ücretler, maç sayısı, bekleme süresi panelden değişebilir)
  function howHtml() {
    const S0 = st || {}, f = feat();
    const pz = Array.isArray(S0.prizes) && S0.prizes.length === 3 ? S0.prizes : [[50, 80, 110, 140], [25, 40, 55, 70], [13, 20, 28, 35]];
    const costs = Array.isArray(S0.costs) && S0.costs.length ? S0.costs : [0, 0, 0, 1, 1, 1, 2, 3, 4, 5];
    const wm = +f.waitMin || 120, wt = wm >= 60 && wm % 60 === 0 ? `${wm / 60} ${T2('saat')}` : `${wm} ${T2('dk')}`;
    const prizeRows = TIER.map((_, t) => `${esc(tn(t))}: ${pz.map((row) => row[t]).join(' / ')} ⭐`).join('<br>');
    const costTxt = costs.map((c) => (c === 0 ? T2('Ücretsiz') : c + ' ⭐')).join(', ');
    return `<ul class="ttk-how">
      <li>${esc(T2('Maç 10 bölümden oluşur: 5 şut (açık alan, savunma arası, serbest vuruş, yakın mesafe, penaltı) ve 5 mini oyun (çalım, kafa topu, verkaç, top kapma, hız koşusu).'))}</li>
      <li>${esc(T2('Rakibin ligindeki gerçek bir oyuncudur ve o da bu maçı oynar; ikiniz birebir aynı pozisyonları oynarsınız. İkiniz de puanınızı kendiniz kazanırsınız.'))}</li>
      ${f.live ? `<li>${esc(T2('Biri maça yeni başlamışsa canlı katılırsın: rakibin her bölümdeki puanını anında görürsün.'))}</li>` : ''}
      <li>${esc(T2('Rakip yoksa maçını oynarsın ve maç rakip bekler. Ligindeki biri aynı maçı oynayınca sonuçlanır.'))} ${esc(T2('Bekleme süresi'))}: ${esc(wt)}. ${esc(T2('Gerçek rakip çıkmazsa maçın antrenman rakibiyle sonuçlanır.'))}</li>
      ${f.rematch ? `<li>${esc(T2('Sonuçlanan maçlarında rakibine rövanş isteyebilirsin; o kabul edip oynayınca sonuçlanır.'))}</li>` : ''}
      <li>${esc(T2('Gol 50 puan. Köşeye ve kaleciden uzağa vurursan +30, çabuk vurursan +20 puan. Direk 5, kaçan şut 0.'))}</li>
      <li>${esc(T2('Mini oyunlar: başarılı 80, yarım 40, başarısız 0 puan.'))}</li>
      <li>${esc(T2('10 bölümün toplamı yüksek olan kazanır. Galibiyet 3, beraberlik 1 puan.'))}</li>
      <li>${esc(T2('Ligler 20 kişiliktir. Her pazartesi ilk 3 üst lige çıkar, son 3 alta düşer.'))}</li>
      <li>${esc(T2('Hafta sonunda her grupta ilk 3 token kazanır (1. / 2. / 3.):'))}<br>${prizeRows}</li>
      <li>${esc(T2('Ödül, grubundaki gerçek oyuncular arasındaki sıraya göre verilir; botlar ödül almaz. O hafta 1 maç oynaman yeterli.'))}</li>
      <li>${esc(T2('Günlük maç sayısı'))}: ${costs.length}. ${esc(T2('Maç ücretleri sırayla'))}: ${esc(costTxt)}. ${esc(T2('Bazı maçlar reklam izleyerek de açılabilir.'))}</li>
      <li>${esc(T2('Teke Tek tek karakterle oynanır. Karakter değişikliği 7 günde bir yapılabilir; o haftanın puanı sıfırlanır.'))}</li>
      ${f.report || f.block ? `<li>${esc(T2('Uygunsuz bir ad görürsen adına dokunup bildirebilir ya da engelleyebilirsin.'))}</li>` : ''}
    </ul>`;
  }
  // token göstergesi: bakiye + "+" (satın alma penceresi; satın alma koduna dokunmaz)
  const tokLeft = () => { try { return typeof Tokens !== 'undefined' ? Tokens.left() : 0; } catch (e) { return 0; } };
  const tokPill = () => (typeof Tokens !== 'undefined' && Tokens.shop ? `<button type="button" class="ttk-tok" data-duel="shop" aria-label="${esc(T2('Yıldız Token'))}"><span>⭐</span><b id="ttk-tokn">${tokLeft()}</b><i>+</i></button>` : '');
  let tokIv = 0;
  function tokWatch() {
    clearInterval(tokIv);
    tokIv = setInterval(() => {
      const el = document.getElementById('ttk-tokn'), pg = document.getElementById('duel-page');
      if (!el || !pg || pg.classList.contains('hidden')) { clearInterval(tokIv); tokIv = 0; return; }
      const n = String(tokLeft()); if (el.textContent !== n) el.textContent = n;
    }, 1000);
  }
  // başka karakterle açıldı: Teke Tek tek karaktere bağlı; değişiklik 7 günde bir
  function wrongHtml(w) {
    const b = w.bound || {}, days = Math.max(1, Math.ceil(((w.nextSwitch || 0) - Date.now()) / 864e5));
    return `<div class="ttk-wrong">${emblem(b.tier || 0, 64)}
      <h3>${esc(T2('Teke Tek başka bir karakterine kayıtlı'))}</h3>
      <div class="ttk-wc"><small>${esc(T2('Kayıtlı karakterin'))}</small><b>${esc(b.nm || '?')}</b><span>${esc(T2('Güç'))} ${b.ovr || '?'} · ${esc(tn(b.tier || 0))}</span></div>
      <p>${esc(T2('Ligde yalnız tek karakterle oynayabilirsin. O karakterle oynamak için kariyerler ekranından ona geç.'))}</p>
      ${w.canSwitch ? `<button class="btn btn-big" data-duel="bind" type="button">${esc(T2('Bu karakterle değiştir'))}</button><p class="ttk-note">${esc(T2('Değiştirirsen bu haftanın puanın sıfırlanır ve ligin yeni karakterinin gücüne göre belirlenir. Sonraki değişiklik 7 gün sonra yapılabilir.'))}</p>`
        : `<p class="ttk-note">${esc(T2('Karakterini değiştirmek için kalan süre'))}: ${days} ${esc(T2('gün'))}</p>`}</div>`;
  }
  function bindAsk() {
    Game.modal(`<h3>${esc(T2('Bu karakterle değiştir'))}</h3><p>${esc(T2('Değiştirirsen bu haftanın puanın sıfırlanır ve ligin yeni karakterinin gücüne göre belirlenir. Sonraki değişiklik 7 gün sonra yapılabilir.'))}</p>`,
      [{ t: esc(T2('Vazgeç')), cls: 'btn-ghost' }, { t: esc(T2('Değiştir')), cls: 'btn-big', fn: async () => {
        try { await call('bind', card()); track('duel_bind', {}); } catch (e) { Game.toast(T2(e && e.code === 'too_soon' ? 'Karakterini değiştirmek için kalan süre' : 'Teke Tek için internet gerekli'), 'bad'); }
        page();
      } }]);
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
    setTimeout(tokWatch, 0);
    el.innerHTML = `<div class="ttk-pt"><button type="button" class="ttk-back" data-duel="back" aria-label="${esc(T2('Geri'))}">←</button><b>${esc(T2('Teke Tek'))}</b><span class="ttk-live"><i></i>${esc(T2('Online'))}</span>${tokPill()}</div><div class="ttk-pb" id="duel-pg">${loading()}</div>`;
    try {
      st = await call('hello', card());
      if (st && st.wrongChar) { const r0 = el.querySelector('#duel-pg'); if (r0) r0.innerHTML = wrongHtml(st); return; }
      // önceki ödül alma isteği yarıda kaldıysa aynı kodla tamamla
      if (lsGet(PEND, null)) { await claim(true); st = await call('hello', card()); }
      const [me, L, I, E] = await Promise.all([call('me'), call('league'), call('inbox'), st.events > 0 ? call('events').catch(() => null) : Promise.resolve(null)]);
      const root = el.querySelector('#duel-pg');
      if (!root || el.classList.contains('hidden')) return;
      const mi = myIdx(L); st.rank = mi >= 0 ? mi + 1 : 0;
      // sen yokken sonuçlanan maçlar: ilkini kısa bildirimle göster
      { const nw = (I.items || [])[0]; if (nw) Game.toast(`${nw.nm || '?'}: ${nw.mine} – ${nw.theirs} · ${T2(nw.res === 'W' ? 'Kazandın!' : nw.res === 'L' ? 'Kaybettin' : 'Berabere')}`, nw.res === 'W' ? 'good' : ''); }
      try { localStorage.setItem(LAST, JSON.stringify({ tier: me.tier, grp: me.grp, w: me.w, d: me.d, l: me.l, rank: st.rank, n: L.rows.length, today: st.today, max: st.max, end: L.weekEnd, last: me.last.slice(0, 5).map((m) => ({ res: m.res })) })); } catch (e) { /* yok */ }
      root.innerHTML = `${viewHtml(L, I, true, E).replace('<div class="ttk-playbox"', cardHtml(me, st.rank, L.rows.length) + '<div class="ttk-playbox"').replace('<div class="ttk-ladder">', prizesHtml(me) + '<div class="ttk-ladder">')}
        <details class="ttk-sec"><summary>${esc(T2('Son 10 maç'))}</summary>${lastHtml(me)}</details>
        <details class="ttk-sec"><summary>${esc(T2('Ödül geçmişin'))}</summary>${rewardsHtml(me)}</details>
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
        const t = last ? Math.max(0, Math.min(3, last.tier | 0)) : -1;
        const sub = last ? `${tn(last.tier)} ${last.grp}${last.rank ? ' · #' + last.rank : ''}` : T2('Online maç · haftalık ligler');
        const meta = last && last.max ? `<span class="ttk-hub-m">${last.end && last.end > Date.now() ? `⏱ ${esc(left(last.end))} · ` : ''}${esc(T2('bugün'))} ${last.today | 0}/${last.max}</span>` : '';
        const html = `<button type="button" class="ttk-hub${t >= 0 ? ' ttk-m' + t : ''}" data-duel="page"><span class="ttk-hub-ic">${t >= 0 ? emblem(t, 30).replace(/ttkg\d+/g, 'ttkhub') : '<span data-emo>⚔️</span>'}</span><span class="ttk-hub-t"><b>${esc(T2('Teke Tek'))}</b><small>${esc(sub)}</small>${meta}</span><span class="ttk-hub-f">${last ? form(last.last) : ''}</span><span class="qs-go">›</span></button>`;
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
    Phone.ext.push({ k: 'duel', n: 'Teke Tek', bg: 'linear-gradient(135deg,#00b894,#0a3d62)', ic, on, badge: () => (st && (st.inbox > 0 || st.reward || st.invites > 0) ? 1 : 0) });
    Phone.views.duel = () => { setTimeout(page, 0); return shell(loading()); };
    document.addEventListener('click', (e) => {
      const b = e.target && e.target.closest && e.target.closest('[data-duel]');
      if (!b) return;
      e.stopPropagation();
      const k = b.dataset.duel;
      if (k === 'who') { if (b.dataset.rk) whoSheet(b.dataset.rk, b.dataset.nm); return; }
      if (k === 'replay') { replay(+b.dataset.i); return; }
      if (k === 'event') { eventSheet(+b.dataset.i); return; }
      if (k === 'rematch') { rematch(b.dataset.mid); return; }
      if (k === 'accept') { track('duel_rm_accept', {}); play(false, { rm: b.dataset.id }); return; }
      if (k === 'play') play(false); else if (k === 'playad') play(true); else if (k === 'shop') { track('duel_tokshop', {}); try { Tokens.shop({ src: 'duel' }); } catch (x) { /* yok */ } } else if (k === 'bind') bindAsk(); else if (k === 'claim') claim(); else if (k === 'retry') load(); else if (k === 'page') page(); else if (k === 'back') closePage();
    }, true);
    // yarım kalan maçı açılışta sessizce tamamla
    setTimeout(() => { try { if (getCur() && on()) resume(); } catch (e) { /* yok */ } }, 6000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install); else install();
  return { on, load, play, page, hub, score, ident, _st: () => st, _resume: () => resume() };
})();
if (typeof window !== 'undefined') window.Duel = Duel;
