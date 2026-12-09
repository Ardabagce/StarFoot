// 3D mekânlar (üçüncü paket): büyük deneyimler ve şehir etkinlikleri.
//   Özel jetle kaçamak (Havalimanı → Lavanta Koyu / Ayaz Tepe / Serap Vahası), evlilik teklifi → düğün → balayı (Yat kulübü),
//   moda haftası podyumu, krampon ve forma lansmanı, yardım vakfı galası; takvime bağlı şehir etkinlikleri (Etkinlik alanı: c_event).
// js/places.js'ten sonra yüklenir; tanımlar Places.addDefs ile, modeller js/places-models-c.js (PlaceModels.extend, 'c_' önekli) ile eklenir.
// Çok tokenli deneyimler motorun a.tok alanını kullanır (tek seferde, hepsi ya da hiçbiri); seyahat içindeki aktiviteler a.tok = 0 (önceden ödendi).
// Kayıt: Game.state.places.cx (seyahat, unvanlar, vakıf, duyurulan etkinlik) ve Life verisi (gf.engaged, life.wed, life.honey).
const PlacesC = (() => {
  if (typeof Places === 'undefined' || !Places.addDefs || !Places.util || !Places.tok) return null;
  const U2 = Places.util, { T2, S, life, gf, pro, adult, cost } = U2;
  const PI = Math.PI;
  const JET_TOK = 4, HONEY_TOK = 3, PROPOSE_TOK = 3, WED_TOK = 5;

  // ---------- ortak yardımcılar ----------
  const st = () => Game.state;
  const wk = () => `${st().season.year}-${st().season.round}`;
  const fame = () => (Game.p.fame || 0);
  function cx() {
    const h = S();
    if (!h.cx || typeof h.cx !== 'object') h.cx = {};
    const c = h.cx;
    if (!Array.isArray(c.titles)) c.titles = [];
    return c;
  }
  const money = (v) => (typeof U !== 'undefined' && U.money ? U.money(v) : String(v));
  const esc = (t) => (typeof U !== 'undefined' && U.esc ? U.esc(t) : String(t));
  const addFame = (r, v) => { try { Player.addFame(Game.p, v); } catch (e) { /* yok */ } r.push(`${T2('Ün')} +${v}`); };
  const fans = (r, v) => { try { Player.addRel(Game.p, 'fans', v); } catch (e) { /* yok */ } r.push(`${T2('Taraftar')} +${v}`); };
  const energy = (r, v) => { try { Player.addEnergy(Game.p, v); } catch (e) { /* yok */ } r.push(`${T2('Enerji')} ${v > 0 ? '+' : ''}${v}`); };
  const love = (r, v) => { const g = gf(); if (!g) return; g.rel = Math.min(100, (g.rel || 0) + v); r.push(`${T2('İlişki')} +${v}`); };
  const fam = (r, v) => { const p = Game.p; if (!p.rel) return; if (p.rel.family == null) p.rel.family = 72; p.rel.family = Math.min(100, p.rel.family + v); r.push(`${T2('Aile')} +${v}`); };
  const post = (kind, txt, boost) => { try { if (typeof Social !== 'undefined' && Social.post) Social.post(kind, txt, boost || 1); } catch (e) { /* yok */ } };
  const news = (txt, type) => { try { if (typeof Game.news === 'function') Game.news(txt, type || 'good'); } catch (e) { /* yok */ } };
  const pickOne = (a) => a[Math.floor(Math.random() * a.length) % a.length];
  const me = () => { try { return Player.fullName(Game.p); } catch (e) { return Game.p.name || ''; } };
  function earn(usd, k) {
    let g = usd; try { g = Home3D.priceOf(usd); } catch (e) { /* yok */ }
    try { g = Math.max(g, Math.round(Game.weeklyIncome() * k)); } catch (e) { /* yok */ }
    return g;
  }
  function ledger(where, amount, what) { try { if (typeof StarLife !== 'undefined' && StarLife.ledger) StarLife.ledger(T2(where), amount, T2(what)); } catch (e) { /* yok */ } }
  function gain(r, usd, k, where, what) { const g = earn(usd, k); Game.p.money += g; r.push(`+${money(g)}`); ledger(where, g, what); }
  function sponsor(r, ch) {
    try {
      const L = life(), n0 = (L.offers || []).length;
      if (n0 < 3 && Math.random() < ch && typeof Life !== 'undefined' && Life.newSponsorOffer) { Life.newSponsorOffer(Game.p); if ((L.offers || []).length > n0) r.push(T2('Yeni sponsor teklifi')); }
    } catch (e) { /* yok */ }
  }
  // gardıroba ücretsiz kıyafet (tüm renkleriyle) ve unvan: etkinliklerin özel ödülleri
  function reward(r, outfit, title) {
    const out = [];
    try {
      const w = Places.wardrobe(Game.p), o = Places.OUT && Places.OUT[outfit];
      if (o && !w.own[outfit]) { w.own[outfit] = 1; out.push(`${T2('Gardırobuna eklendi')}: ${T2(o[0])}`); }
    } catch (e) { /* yok */ }
    const c = cx();
    if (title && c.titles.indexOf(title) < 0) { c.titles.push(title); out.push(`${T2('Unvan')}: ${T2(title)}`); }
    out.forEach((x) => r.push(x));
    return out;
  }
  // hikâye anı: aktivitenin özeti gösterildikten biraz sonra açılan pencere
  function story(ic, title, body, extra) {
    setTimeout(() => {
      try {
        Game.modal(`<div class="ev-tag">${esc(T2('Unutulmaz an'))}</div><h2>${ic} ${esc(title)}</h2><p>${esc(body)}</p>${(extra || []).map((x) => `<p class="muted">${esc(x)}</p>`).join('')}`, [{ t: T2('Harika!'), cls: 'btn-big' }]);
      } catch (e) { /* yok */ }
    }, 1500);
  }

  // ---------- özel jet: varış noktaları ----------
  const DEST = {
    c_coast: { n: 'Lavanta Koyu', ic: '🏖️', d: 'Beyaz evler, limon ağaçları ve deniz feneri olan sakin bir Akdeniz kasabası.', usd: 6000, wk: 0.5 },
    c_snow: { n: 'Ayaz Tepe', ic: '🏔️', d: 'Karlı zirvelerde dağ evi, sıcak küvet ve ateş başında akşamlar.', usd: 8000, wk: 0.6 },
    c_desert: { n: 'Serap Vahası', ic: '🐪', d: 'Altın kumullar, lüks çadır, havuz ve gün batımında safari.', usd: 10000, wk: 0.7 },
  };
  function trip() { const t = cx().trip; return t && t.w === wk() ? t : null; }
  const tripTo = (k) => { const t = trip(); return !!(t && t.k === k); };
  const withGf = () => { const t = trip(); return !!(t && gf() && (t.gf === gf().name)); };
  const honey = () => { const t = trip(); return !!(t && t.honey); };
  // seyahatteki aktivitelerin ortak bonusu (balayında ilişki daha çok artar)
  function tripLove(r, v) { if (withGf()) love(r, honey() ? v + 4 : v); }

  // evlilik zinciri: teklif → düğün → balayı (Life verisi: gf.married; burada gf.engaged, life.wed, life.honey eklenir)
  function canPropose() {
    const g = gf(); if (!g || !adult()) return false;
    return !g.married && !g.engaged && (g.rel || 0) >= 85 && st().season.year > (g.since || 0);
  }
  function wedDone() { const g = gf(), L = life(); return !!(g && L.wed && L.wed.name === g.name); }
  function canWed() { const g = gf(); return !!(g && adult() && (g.engaged || g.married) && !wedDone()); }
  function wedThisWeek() { const L = life(); return wedDone() && L.wed.w === wk(); }
  function canHoney() { const g = gf(), L = life(); return !!(g && g.married && wedDone() && L.honey !== g.name); }

  // ---------- jet penceresi (Havalimanı / düğün / yat kulübü) ----------
  function jet(mode) {
    const hm = mode === 'honey';
    if (!adult()) { if (Game.toast) Game.toast(T2('Özel jet kaçamağı 18 yaşından sonra'), 'bad'); return; }
    if (hm && !canHoney()) return;
    const t = trip();
    if (t && DEST[t.k]) {
      Game.modal(`<h2>${DEST[t.k].ic} ${esc(T2(DEST[t.k].n))}</h2><p>${esc(T2('Bu hafta zaten kaçamaktasın. Uçağın seni bekliyor.'))}</p>`, [
        { t: T2('Vazgeç'), cls: 'btn-ghost' },
        { t: `🛩️ ${T2('Geri dön')}`, cls: 'btn-big', fn: () => setTimeout(() => Places.open(t.k), 60) },
      ]);
      return;
    }
    const n = hm ? HONEY_TOK : JET_TOK, g = gf();
    const btns = [{ t: T2('Vazgeç'), cls: 'btn-ghost' }];
    const rows = Object.keys(DEST).map((k) => {
      const d = DEST[k], c = cost(d.usd, d.wk), poor = Game.p.money < c;
      btns.push({ t: `${d.ic} ${T2(d.n)} · ${n} ${T2('token')}`, cls: poor ? 'btn-ghost' : '', fn: () => setTimeout(() => go(k, hm), 60) });
      return `<div class="cx-dest${poor ? ' poor' : ''}"><b>${d.ic} ${esc(T2(d.n))}</b><small>${esc(T2(d.d))}</small><span>${n} ⭐ ${esc(T2('token'))} · ${esc(money(c))}${poor ? ` · ${esc(T2('Yeterli paran yok'))}` : ''}</span></div>`;
    }).join('');
    const head = hm ? `💞 ${T2('Balayı')}` : `🛩️ ${T2('Özel jetle kaçamak')}`;
    const sub = hm ? T2('Düğünün ardından {n} ile unutulmaz bir balayı. Bir yer seç:').replace('{n}', g ? g.name : '')
      : T2('Bu hafta sonu için bir yer seç. Seyahat bir kerede {n} Yıldız Token harcar; oradaki her şey dahildir.').replace('{n}', n);
    Game.modal(`<h2>${esc(head)}</h2><p>${esc(sub)}</p><div class="cx-dests">${rows}</div><p class="muted">⭐ ${esc(T2('Kalan token'))}: ${typeof Tokens !== 'undefined' ? Tokens.left() : ''}${g && !hm ? ` · 💞 ${esc(T2('{n} de seninle geliyor').replace('{n}', g.name))}` : ''}</p>`, btns, { wide: true });
  }
  function go(k, hm) {
    const d = DEST[k]; if (!d) return;
    if (hm && !canHoney()) return;
    const n = hm ? HONEY_TOK : JET_TOK, c = cost(d.usd, d.wk), p = Game.p;
    if (p.money < c) { if (Game.toast) Game.toast(T2('Yeterli paran yok'), 'bad'); return; }
    if (!Places.tok.can(n)) { Places.tok.ask(n, () => go(k, hm)); return; }
    if (!Places.tok.spend(n, { k: 'airport', a: hm ? 'honey' : 'jet', to: k })) return;
    p.money -= c; ledger('Özel jet', -c, d.n);
    const g = gf();
    cx().trip = { k, w: wk(), honey: !!hm, gf: g ? g.name : null };
    if (hm && g) {
      life().honey = g.name;
      news(`💞 ${me()} ${T2('ve')} ${g.name} ${T2('balayı için')} ${T2(d.n)}${T2("'na uçtu!")}`, 'good');
      post('couple', `${T2('Balayı başladı!')} ${g.name} ❤️ ${T2(d.n)}`, 2.2);
    } else {
      news(`🛩️ ${me()} ${T2('özel jetle hafta sonu kaçamağına çıktı:')} ${T2(d.n)}`, 'world');
      post(g ? 'couple' : 'life', `${T2('Hafta sonu kaçamağı:')} ${T2(d.n)} ✈️`, 1.6);
    }
    try { Game.save(); } catch (e) { /* yok */ }
    setTimeout(() => Places.open(k), 80);
  }
  const tripDeny = (k) => () => (tripTo(k) ? null : 'Buraya Havalimanından özel jetle gidebilirsin');
  const FREE = 'Seyahate dahil';

  const DEFS = {
    // ---------- Lavanta Koyu: kıyı kasabası (deniz arkada) ----------
    c_coast: {
      k: 'c_coast', mk: 'c_coast', n: 'Lavanta Koyu', sub: 'Özel jet kaçamağı', W: 22, D: 14, outdoor: true, water: 4, spawn: [11, 13], zoom: 0.6,
      deny: tripDeny('c_coast'),
      items: [
        { id: 'town', m: 'c_town', x: 0, y: 4, walk: true },
        { id: 'h1', m: 'c_house', x: 0, y: 5, r: 1, col: '#2f6fb5', kind: 'b' }, { id: 'h2', m: 'c_house', x: 0, y: 8, r: 1, col: '#2a9a8a', kind: 'c' }, { id: 'h3', m: 'c_house', x: 0, y: 11, r: 1, col: '#c8742a' },
        { id: 'boat1', m: 'c_boat', x: 6, y: 1 }, { id: 'boat2', m: 'c_boat', x: 12, y: 0, col: '#c8322b' },
        { id: 'light', m: 'c_lighthouse', x: 19, y: 4 }, { id: 'view', m: 'c_view', x: 16, y: 4 },
        { id: 'cafe1', m: 'c_cafe', x: 5, y: 6 }, { id: 'cafe2', m: 'c_cafe', x: 8, y: 6, col: '#c8322b' }, { id: 'cafe3', m: 'c_cafe', x: 5, y: 9, col: '#2a9a8a' },
        { id: 'fount', m: 'fountain', x: 12, y: 6 }, { id: 'st1', m: 'c_stall', x: 12, y: 10, kind: 'fruit', col: '#e0a64a' }, { id: 'st2', m: 'c_stall', x: 15, y: 10, kind: 'gift', col: '#3a7ab5' },
        { id: 'lm1', m: 'c_lemon', x: 10, y: 5 }, { id: 'lm2', m: 'c_lemon', x: 17, y: 7 }, { id: 'lm3', m: 'c_lemon', x: 3, y: 10 },
        { id: 'palm1', m: 'palm', x: 21, y: 10, wide: true }, { id: 'palm2', m: 'palm', x: 14, y: 5, wide: true },
      ],
      get npcs() { return tripNpcs('c_coast', [
        { id: 'fish', seed: 2101, look: { skin: '#c68b5e', hair: '#e6dcc4', style: 'short', beard: 'full' }, opts: { outfit: 'shirt', shirt: '#2f5a7a', pants: '#3a3a3e', old: true }, x: 9, y: 4, face: PI, pose: 'watch' },
        { id: 'wait', seed: 2102, opts: { outfit: 'waiter' }, x: 7, y: 8, face: -PI / 2, pose: 'idle' },
        { id: 'c1', seed: 2103, female: true, opts: { outfit: 'dress', shirt: '#2a9a8a' }, on: 'cafe2', seat: 0, pose: 'drink' },
        { id: 'c2', seed: 2104, opts: { wear: { o: 'linen', c: '#e6dcc6' } }, on: 'cafe2', seat: 1, pose: 'sittalk' },
        { id: 'vend', seed: 2105, female: true, opts: { outfit: 'apron', shirt: '#e9e2d0' }, x: 12, y: 9, face: 0, pose: 'idle' },
        { id: 'k1', kind: 'kid', seed: 2106, x: 10, y: 9, face: 0.6, pose: 'cheer' },
      ], [14, 8]); },
      acts: [
        { id: 'cafe', t: 'Limonata keyfi', ic: '🍋', at: 'cafe1', seat: 0, pose: 'drink', with: [['gf', 1]], tok: 0, free: FREE, d: () => 'Enerji +6 · Moral +4',
          run: (r) => { r.en(6); r.mo(4); tripLove(r, 2); } },
        { id: 'view', t: 'Seyir terasında manzara', ic: '🌅', at: 'view', pose: 'look', tok: 0, free: FREE, d: () => 'Moral +6 · Enerji +3', run: (r) => { r.mo(6); r.en(3); tripLove(r, 2); } },
        { id: 'post', t: 'Kasaba sokaklarında fotoğraf', ic: '📸', at: 'h2', pose: 'selfie', tok: 0, free: FREE, d: () => 'Ün +0.4 · Taraftar +2 · Paylaşım',
          run: (r) => { addFame(r, 0.4); fans(r, 2); post('daily', pickOne([T2('Lavanta Koyu sokaklarında kaybolmak gibisi yok.'), T2('Beyaz evler, mavi kapılar. Hafta sonu kaçamağı!'), T2('Deniz, güneş ve limonata. Şarj olduk.')]), 1.6); } },
        { id: 'market', t: 'Pazardan hediye al', ic: '🎁', at: 'st2', pose: 'browse', tok: 0, free: FREE, usd: 60, wk: 0.01, d: () => 'Aile +5 · Moral +2', run: (r) => { fam(r, 5); r.mo(2); } },
        { id: 'dinner', t: 'Sevgilinle deniz kenarında akşam yemeği', ic: '🍽️', at: 'cafe3', seat: 0, pose: 'eat', with: [['gf', 1]], ok: withGf, tok: 0, free: FREE, d: () => 'İlişki +8 · Moral +5',
          run: (r) => { love(r, honey() ? 12 : 8); r.mo(5); const g = gf(); if (g) post('couple', T2('{} ile Lavanta Koyu’nda gün batımı yemeği.').replace('{}', () => g.name), 1.6); } },
      ],
    },
    // ---------- Ayaz Tepe: kar dağ evi ----------
    c_snow: {
      k: 'c_snow', mk: 'c_snow', n: 'Ayaz Tepe', sub: 'Özel jet kaçamağı', W: 20, D: 14, outdoor: true, water: 0, spawn: [10, 13], zoom: 0.6,
      deny: tripDeny('c_snow'),
      items: [
        { id: 'snow', m: 'c_snowfield', x: 0, y: 0, walk: true },
        { id: 'chalet', m: 'c_chalet', x: 1, y: 1 }, { id: 'tub', m: 'c_hottub', x: 8, y: 2 }, { id: 'fire', m: 'c_firepit', x: 12, y: 6 },
        { id: 'lift', m: 'c_lift', x: 16, y: 1 }, { id: 'skis', m: 'c_skirack', x: 15, y: 4 }, { id: 'man', m: 'c_snowman', x: 6, y: 8 },
        { id: 'p1', m: 'c_pine', x: 0, y: 6 }, { id: 'p2', m: 'c_pine', x: 0, y: 9, kind: 'b' }, { id: 'p3', m: 'c_pine', x: 7, y: 0, kind: 'b' }, { id: 'p4', m: 'c_pine', x: 11, y: 0 },
        { id: 'p5', m: 'c_pine', x: 19, y: 5, kind: 'b' }, { id: 'p6', m: 'c_pine', x: 19, y: 10 }, { id: 'p7', m: 'c_pine', x: 3, y: 12 },
      ],
      get npcs() { return tripNpcs('c_snow', [
        { id: 'ski', seed: 2201, opts: { wear: { o: 'puffer', c: '#b02a24' }, acc: { beanie: '#1d1f24', sunglasses: '#1c1c22' } }, x: 17, y: 4, face: -PI * 0.8, pose: 'idle' },
        { id: 'host', seed: 2202, look: { skin: '#e0ac7e', hair: '#5b3a1e', style: 'short', beard: 'full' }, opts: { wear: { o: 'sweater', c: '#7a3428' } }, x: 6, y: 4, face: 0.4, pose: 'wave' },
        { id: 'sk2', seed: 2203, female: true, opts: { wear: { o: 'puffer', c: '#2e4f7a' }, acc: { beanie: '#eeeeea' } }, x: 15, y: 7, face: -PI / 2, pose: 'talk' },
        { id: 'k1', kind: 'kid', seed: 2204, x: 8, y: 10, face: 0.5, pose: 'cheer' },
        { id: 'k2', kind: 'kid', seed: 2205, x: 5, y: 9, face: 1.2, pose: 'wave' },
      ], [10, 9]); },
      acts: [
        { id: 'ski', t: 'Kayak yap', ic: '⛷️', at: 'lift', pose: 'cheer', tok: 0, free: FREE, d: () => 'Moral +7 · Enerji -5',
          run: (r) => { r.mo(7); energy(r, -5); tripLove(r, 2); if (pro() && Math.random() < 0.15) { Player.addRel(Game.p, 'coach', -2); r.push(`${T2('Hoca')} -2`); } } },
        { id: 'tub', t: 'Sıcak küvette dinlen', ic: '♨️', at: 'tub', seat: 0, pose: 'sit', with: [['gf', 1]], tok: 0, free: FREE, d: () => 'Enerji +8 · Moral +4',
          run: (r) => { r.en(8); r.mo(4); tripLove(r, 3); } },
        { id: 'deck', t: 'Verandada sıcak çikolata', ic: '☕', at: 'chalet', seat: 0, pose: 'drink', with: [['gf', 1]], tok: 0, free: FREE, d: () => 'Enerji +5 · Moral +3', run: (r) => { r.en(5); r.mo(3); tripLove(r, 2); } },
        { id: 'man', t: 'Kardan adamla fotoğraf', ic: '⛄', at: 'man', pose: 'selfie', tok: 0, free: FREE, d: () => 'Ün +0.4 · Taraftar +2 · Paylaşım',
          run: (r) => { addFame(r, 0.4); fans(r, 2); post('daily', pickOne([T2('Ayaz Tepe’den kar manzarası!'), T2('Kardan adamımız hazır. Kim yaptı sence?'), T2('Karlı zirvelerde bir hafta sonu.')]), 1.6); } },
        { id: 'fire', t: 'Ateş başında sevgilinle', ic: '🔥', at: 'fire', seat: 0, pose: 'sittalk', with: [['gf', 1]], ok: withGf, tok: 0, free: FREE, d: () => 'İlişki +8 · Moral +5',
          run: (r) => { love(r, honey() ? 12 : 8); r.mo(5); const g = gf(); if (g) post('couple', T2('{} ile ateş başında, karlar altında.').replace('{}', () => g.name), 1.6); } },
      ],
    },
    // ---------- Serap Vahası: çöl ----------
    c_desert: {
      k: 'c_desert', mk: 'c_desert', n: 'Serap Vahası', sub: 'Özel jet kaçamağı', W: 20, D: 14, outdoor: true, water: 0, spawn: [10, 13], zoom: 0.6,
      deny: tripDeny('c_desert'),
      items: [
        { id: 'dunes', m: 'c_dunes', x: 0, y: 0, walk: true },
        { id: 'tent', m: 'c_tent', x: 2, y: 2 }, { id: 'pool', m: 'c_pool', x: 10, y: 3 },
        { id: 'l1', m: 'spalounger', x: 10, y: 6 }, { id: 'l2', m: 'spalounger', x: 12, y: 6 },
        { id: 'camel', m: 'c_camel', x: 16, y: 5 }, { id: 'buggy', m: 'c_buggy', x: 16, y: 1 },
        { id: 'pa1', m: 'palm', x: 9, y: 3, wide: true }, { id: 'pa2', m: 'palm', x: 14, y: 3, wide: true }, { id: 'pa3', m: 'palm', x: 7, y: 9, wide: true }, { id: 'pa4', m: 'palm', x: 18, y: 10, wide: true },
        { id: 'ln1', m: 'c_lantern', x: 1, y: 6 }, { id: 'ln2', m: 'c_lantern', x: 6, y: 6 }, { id: 'ln3', m: 'c_lantern', x: 14, y: 11 },
      ],
      get npcs() { return tripNpcs('c_desert', [
        { id: 'guide', seed: 2301, look: { skin: '#9a6440', hair: '#1d140e', style: 'short', beard: 'short' }, opts: { wear: { o: 'linen', c: '#eeeeea' }, acc: { sunglasses: '#1c1c22' } }, x: 18, y: 6, face: -PI / 2, pose: 'idle' },
        { id: 'wait', seed: 2302, opts: { outfit: 'waiter' }, x: 14, y: 6, face: -PI * 0.7, pose: 'idle' },
        { id: 'host', seed: 2303, female: true, opts: { outfit: 'dress', shirt: '#a83a2a' }, x: 6, y: 4, face: -0.6, pose: 'talk' },
        { id: 'sw', seed: 2304, female: true, opts: { outfit: 'swim', shirt: '#2f8f8a' }, on: 'l2', seat: 0, pose: 'sunbathe', lie: true },
      ], [9, 11]); },
      acts: [
        { id: 'safari', t: 'Kum arabasıyla safari', ic: '🏜️', at: 'buggy', pose: 'cheer', tok: 0, free: FREE, d: () => 'Moral +7 · Enerji -4', run: (r) => { r.mo(7); energy(r, -4); tripLove(r, 2); } },
        { id: 'camel', t: 'Deveyle fotoğraf', ic: '🐪', at: 'camel', pose: 'selfie', tok: 0, free: FREE, d: () => 'Ün +0.4 · Taraftar +2 · Paylaşım',
          run: (r) => { addFame(r, 0.4); fans(r, 2); post('daily', pickOne([T2('Serap Vahası’ndan selamlar!'), T2('Yeni arkadaşım çok sakin bir deve.'), T2('Çölde gün batımı bambaşka.')]), 1.6); } },
        { id: 'pool', t: 'Havuz başında dinlen', ic: '🏊', at: 'l1', seat: 0, pose: 'sunbathe', lie: true, tok: 0, free: FREE, d: () => 'Enerji +8 · Moral +3', run: (r) => { r.en(8); r.mo(3); } },
        { id: 'sunset', t: 'Kumulda gün batımı', ic: '🌇', at: [12, 1], face: PI, pose: 'look', tok: 0, free: FREE, d: () => 'Moral +6', run: (r) => { r.mo(6); tripLove(r, 3); } },
        { id: 'dinner', t: 'Çadırda akşam yemeği', ic: '🏕️', at: 'tent', seat: 0, pose: 'eat', with: [['gf', 1]], ok: withGf, tok: 0, free: FREE, d: () => 'İlişki +8 · Moral +5',
          run: (r) => { love(r, honey() ? 12 : 8); r.mo(5); const g = gf(); if (g) post('couple', T2('{} ile çölün ortasında yıldızların altında akşam yemeği.').replace('{}', () => g.name), 1.6); } },
      ],
    },
  };
  // seyahatte sevgili / eş de gelir (varsa): yürüyen bir NPC olarak
  const NPCC = {};
  function tripNpcs(k, base, at) {
    const g = withGf() ? gf().name : '', key = k + '|' + g + '|' + (honey() ? 1 : 0);
    if (!NPCC[key]) NPCC[key] = g ? base.concat([{ id: 'gf', seed: 2999, female: true, look: gfLook(), opts: { outfit: 'dress', shirt: honey() ? '#f4f1ea' : '#e04f8a' }, x: at[0], y: at[1], face: 0.5, pose: 'wave' }]) : base;
    return NPCC[key];
  }
  function gfLook() { try { return U2.gfLook ? U2.gfLook() : undefined; } catch (e) { return undefined; } }

  // ---------- düğün bahçesi ----------
  const WED_NPC = {};
  DEFS.c_wedding = {
    k: 'c_wedding', mk: 'c_wedding', n: 'Düğün bahçesi', sub: 'Hayatının en güzel günü', W: 22, D: 16, outdoor: true, water: 3, spawn: [11, 15], zoom: 0.6,
    deny: () => (canWed() || wedThisWeek() ? null : (gf() && gf().married ? 'Düğün geride kaldı' : 'Önce Yat kulübünde evlilik teklif etmelisin')),
    items: [
      { id: 'turf', m: 'b_turf', x: 0, y: 3, walk: true },
      { id: 'arch', m: 'c_arch', x: 10, y: 4 }, { id: 'aisle', m: 'c_aisle', x: 11, y: 5, walk: true },
      { id: 'cl1', m: 'c_wchairs', x: 7, y: 5 }, { id: 'cl2', m: 'c_wchairs', x: 7, y: 7 }, { id: 'cr1', m: 'c_wchairs', x: 12, y: 5 }, { id: 'cr2', m: 'c_wchairs', x: 12, y: 7 },
      { id: 'dance', m: 'c_dance', x: 2, y: 10, walk: true }, { id: 'spk1', m: 'speakers', x: 2, y: 14 }, { id: 'spk2', m: 'speakers', x: 5, y: 14 },
      { id: 'cake', m: 'c_cake', x: 17, y: 6 }, { id: 'champ', m: 'c_champ', x: 19, y: 6 }, { id: 'table', m: 'c_wtable', x: 16, y: 9 },
      { id: 'lg1', m: 'c_lights', x: 1, y: 5 }, { id: 'lg2', m: 'c_lights', x: 6, y: 10 }, { id: 'lg3', m: 'c_lights', x: 20, y: 5 }, { id: 'lg4', m: 'c_lights', x: 15, y: 13 },
      { id: 'tr1', m: 'b_tree', x: 0, y: 3, kind: 'pine' }, { id: 'tr2', m: 'b_tree', x: 21, y: 3 }, { id: 'tr3', m: 'b_tree', x: 21, y: 13, kind: 'pine' }, { id: 'tr4', m: 'b_tree', x: 0, y: 8 },
    ],
    get npcs() {
      const g = gf(), key = g ? g.name : '';
      if (!WED_NPC[key]) {
        const suit = (seed, c, x) => Object.assign({ seed, opts: { wear: { o: 'suit', c } } }, x);
        const dress = (seed, c, x) => Object.assign({ seed, female: true, opts: { outfit: 'dress', shirt: c } }, x);
        WED_NPC[key] = [
          { id: 'gf', seed: 2401, female: true, look: gfLook(), opts: { outfit: 'dress', shirt: '#f8f5ef' }, x: 10, y: 5, face: PI / 2, pose: 'idle' },
          { id: 'off', seed: 2402, look: { skin: '#e0ac7e', hair: '#7c7c7c', style: 'short' }, opts: { wear: { o: 'suit', c: '#2b2e36' }, old: true, glasses: true }, x: 11, y: 3, face: 0, pose: 'talk' },
          { id: 'mom', kind: 'mom', seed: 2403, on: 'cl1', seat: 2, pose: 'sit' },
          { id: 'dad', kind: 'dad', seed: 2404, on: 'cr1', seat: 0, pose: 'sit' },
          suit(2405, '#1f2a44', { id: 'g1', on: 'cl1', seat: 1, pose: 'sittalk' }), dress(2406, '#2f8f8a', { id: 'g2', on: 'cl1', seat: 0, pose: 'sit' }),
          dress(2407, '#d9a03a', { id: 'g3', on: 'cr1', seat: 1, pose: 'sit' }), suit(2408, '#4a3a2a', { id: 'g4', on: 'cr1', seat: 2, pose: 'sittalk' }),
          suit(2409, '#2b2e36', { id: 'g5', on: 'cl2', seat: 1, pose: 'sit' }), dress(2410, '#7a2e4a', { id: 'g6', on: 'cr2', seat: 0, pose: 'sit' }), suit(2411, '#5a2424', { id: 'g7', on: 'cr2', seat: 2, pose: 'sit' }),
          { id: 'band', seed: 2412, opts: { wear: { o: 'vest', c: '#3b3f4a' } }, x: 4, y: 14, face: 0.2, pose: 'play' },
          { id: 'wait', seed: 2413, opts: { outfit: 'waiter' }, x: 18, y: 8, face: -PI / 2, pose: 'idle' },
          { id: 'kid', kind: 'kid', seed: 2414, x: 9, y: 10, face: -0.4, pose: 'cheer' },
        ];
      }
      return WED_NPC[key];
    },
    acts: [
      { id: 'vows', t: 'Nikâh töreni', ic: '💒', at: 'arch', seat: 0, pose: 'talk', with: [['gf', 1]], tok: WED_TOK, usd: 15000, wk: 1.5, ok: canWed,
        d: () => 'Hayatının en güzel günü · Moral +20 · Ün +2 · Aile +10', run: (r) => wedding(r) },
      { id: 'dance', t: 'İlk dans', ic: '💃', at: 'dance', seat: 0, pose: 'dance', with: [['gf', 1]], ok: wedThisWeek, tok: 0, free: 'Düğüne dahil', d: () => 'İlişki +5 · Moral +6',
        run: (r) => { love(r, 5); r.mo(6); } },
      { id: 'cake', t: 'Pastayı kes', ic: '🎂', at: 'cake', seat: 0, pose: 'cut', with: [['gf', 1]], ok: wedThisWeek, tok: 0, free: 'Düğüne dahil', d: () => 'Moral +4 · Paylaşım',
        run: (r) => { r.mo(4); const g = gf(); post('couple', `${T2('Düğün pastamız!')} ${g ? g.name : ''} 🎂`, 1.8); } },
      { id: 'dinner', t: 'Ailenle düğün yemeği', ic: '🥂', at: 'table', seat: 0, pose: 'eat', with: [['gf', 1], ['mom', 2], ['dad', 3]], ok: wedThisWeek, tok: 0, free: 'Düğüne dahil', d: () => 'Aile +8 · Enerji +4',
        run: (r) => { fam(r, 8); r.en(4); post('family', T2('Ailemle, en sevdiklerimle aynı masada. Hayatımın en güzel günü.'), 1.6); } },
      { id: 'honey', t: 'Balayına uç', ic: '🛩️', at: [11, 12], pose: 'wave', ok: canHoney, open: () => jet('honey'), d: () => `${HONEY_TOK} ⭐ token · üç rüya rotası` },
    ],
  };
  function wedding(r) {
    const g = gf(), L = life(); if (!g) return;
    g.married = true; delete g.engaged; g.rel = 100;
    L.wed = { name: g.name, y: st().season.year, w: wk() };
    r.mo(20); addFame(r, 2); fam(r, 10); fans(r, 5);
    news(`💒 ${me()} ${T2('ile')} ${g.name} ${T2('evlendi! Düğüne aileleri ve en yakın dostları katıldı.')}`, 'good');
    post('couple', `${T2('Bugün evlendik!')} ${g.name}, ${T2('iyi ki varsın.')} 💍`, 2.6);
    story('💒', T2('Evlendiniz!'), `${g.name} ${T2('ile hayatınızı birleştirdiniz. Aileniz ve dostlarınız gözyaşları içinde sizi alkışladı.')}`, [T2('Sırada balayı var: Havalimanından ya da buradan balayına uçabilirsin.')]);
  }

  // ---------- moda haftası podyumu ----------
  DEFS.c_runway = {
    k: 'c_runway', mk: 'c_runway', n: 'Moda haftası', sub: 'Podyum ve ön sıra', W: 14, D: 12, neon: true, spawn: [6, 1],
    floor: ['tile', '#141218', 'rgba(255,255,255,.05)'], wall: '#1a1722', wain: '#2b1f3d', win: [],
    deny: () => (pro() ? null : 'Önce bir kulübe katılmalısın'),
    items: [
      { id: 'logo', m: 'c_logo', x: 4, y: 0 }, { id: 'floor', m: 'c_runway', x: 5, y: 1, walk: true },
      { id: 'fl1', m: 'c_frow', x: 4, y: 2, r: 1 }, { id: 'fl2', m: 'c_frow', x: 3, y: 2, r: 1 }, { id: 'fr1', m: 'c_frow', x: 8, y: 2, r: 3 }, { id: 'fr2', m: 'c_frow', x: 9, y: 2, r: 3 },
      { id: 'pit', m: 'c_pit', x: 5, y: 11, r: 2 },
      { id: 'spk1', m: 'speakers', x: 1, y: 0 }, { id: 'spk2', m: 'speakers', x: 10, y: 0 },
      { id: 'rack', m: 'crack', x: 11, y: 0, kind: 'a' }, { id: 'mk', m: 'b_makeup', x: 13, y: 0 }, { id: 'man', m: 'mannequin', x: 13, y: 3, col: '#7a2e4a' }, { id: 'sb', m: 'b_softbox', x: 12, y: 5, r: 3 },
      { id: 'pl1', m: 'plant2', x: 0, y: 11 }, { id: 'pl2', m: 'plant2', x: 13, y: 11 },
    ],
    npcs: [
      { id: 'm1', seed: 2501, female: true, look: { skin: '#9a6440', hair: '#1d140e', style: 'bun' }, opts: { outfit: 'dress', shirt: '#15161a' }, x: 11, y: 2, face: PI * 0.8, pose: 'idle' },
      { id: 'm2', seed: 2502, opts: { wear: { o: 'turtle', c: '#2a2c33' } }, x: 12, y: 2, face: -PI * 0.7, pose: 'talk' },
      { id: 'des', seed: 2503, look: { skin: '#f1c8a4', hair: '#c8a25a', style: 'slick' }, opts: { wear: { o: 'blazer', c: '#d9d2bf' }, acc: { glasses: '#1c1c22' } }, x: 10, y: 7, face: -PI / 2, pose: 'watch' },
      { id: 'a1', seed: 2504, female: true, opts: { outfit: 'dress', shirt: '#d63a8a' }, on: 'fl1', seat: 0, pose: 'sit' },
      { id: 'a2', seed: 2505, opts: { wear: { o: 'suit', c: '#101216' } }, on: 'fl1', seat: 3, pose: 'sittalk' },
      { id: 'a3', seed: 2506, female: true, opts: { outfit: 'dress', shirt: '#e9e6dc' }, on: 'fr1', seat: 1, pose: 'sit' },
      { id: 'a4', seed: 2507, opts: { wear: { o: 'leather', c: '#1c1a1a' }, acc: { sunglasses: '#1c1c22' } }, on: 'fr1', seat: 3, pose: 'sit' },
      { id: 'a5', seed: 2508, female: true, opts: { outfit: 'dress', shirt: '#3fa9ff' }, on: 'fl2', seat: 1, pose: 'sittalk' },
      { id: 'a6', seed: 2509, opts: { wear: { o: 'tux', c: '#1a2238' } }, on: 'fr2', seat: 2, pose: 'sit' },
      { id: 'ph1', seed: 2510, opts: { outfit: 'casual', shirt: '#1d1f24' }, x: 5, y: 10, face: PI, pose: 'selfie' },
      { id: 'ph2', seed: 2511, female: true, opts: { outfit: 'casual', shirt: '#2b2e36' }, x: 7, y: 10, face: PI, pose: 'selfie' },
    ],
    acts: [
      { id: 'walk', t: 'Podyumda yürü', ic: '👠', at: [6, 9], face: 0, pose: 'wave', tok: 3, once: 'season', ok: () => fame() >= 30,
        d: () => 'Ün +1.2 · Taraftar +4 · Ücret · Sponsor şansı',
        run: (r) => {
          addFame(r, 1.2); fans(r, 4); r.mo(8); gain(r, 1500, 0.4, 'Moda haftası', 'Podyum');
          sponsor(r, 0.5);
          news(`👠 ${me()} ${T2('moda haftasında podyuma çıktı! Kıyafeti sosyal medyada en çok konuşulan oldu.')}`, 'world');
          post('daily', pickOne([T2('Moda haftasında podyumdaydım. Sahada da, podyumda da!'), T2('Bu akşam podyumun yıldızı bizdik.'), T2('Flaşlar, alkışlar ve unutulmaz bir yürüyüş.')]), 2.0);
          story('👠', T2('Podyumun yıldızı!'), T2('Flaşlar patladı, ön sıra ayağa kalktı. Bu sezonun en çok konuşulan yürüyüşü seninkiydi.'), r.filter((x) => /sponsor/i.test(x)));
        } },
      { id: 'cast', t: 'Seçmelere katıl', ic: '📝', at: 'npc:des', pose: 'talk', ok: () => fame() < 30, d: () => 'Ün +0.2 · Ün 30 olunca podyum seni bekliyor', run: (r) => { addFame(r, 0.2); r.mo(2); } },
      { id: 'front', t: 'Ön sırada defileyi izle', ic: '🪑', at: 'fl1', seat: 2, pose: 'sitclap', d: () => 'Moral +3 · Ün +0.2', run: (r) => { r.mo(3); addFame(r, 0.2); } },
      { id: 'makeup', t: 'Kuliste hazırlan', ic: '💄', at: 'mk', seat: 0, pose: 'sit', d: () => 'Moral +2 · Enerji +2', run: (r) => { r.mo(2); r.en(2); } },
      { id: 'press', t: 'Fotoğrafçılara poz ver', ic: '📸', at: [6, 8], face: 0, pose: 'selfie', d: () => 'Ün +0.3 · Paylaşım', run: (r) => { addFame(r, 0.3); post('daily', T2('Moda haftasından kareler.'), 1.3); } },
    ],
  };

  // ---------- krampon ve forma lansmanı ----------
  const LAUNCH_IT = {};
  DEFS.c_launch = {
    k: 'c_launch', mk: 'c_launch', n: 'Lansman salonu', sub: 'Kendi krampon ve forma koleksiyonun', W: 16, D: 11, spawn: [8, 10],
    floor: ['marble', '#e4e6ea'], wall: '#f2f3f5', wain: '#2b2f36', win: [],
    deny: () => (pro() ? null : 'Önce bir kulübe katılmalısın'),
    get items() {
      const num = String((Game.p && Game.p.shirt) || 10);
      if (!LAUNCH_IT[num]) LAUNCH_IT[num] = [
        { id: 'stage', m: 'c_lstage', x: 5, y: 0, club: true, kind: num }, { id: 'spk1', m: 'speakers', x: 3, y: 0 }, { id: 'spk2', m: 'speakers', x: 10, y: 0 },
        { id: 'boot', m: 'c_boot', x: 1, y: 1, club: true }, { id: 'jw', m: 'c_jwall', x: 12, y: 0, club: true },
        { id: 'r1', m: 'c_rope', x: 3, y: 4 }, { id: 'r2', m: 'c_rope', x: 9, y: 4 },
        { id: 'sign', m: 'c_signt', x: 12, y: 5, club: true }, { id: 'cam', m: 'b_camera', x: 1, y: 7, r: 1 }, { id: 'sb', m: 'b_softbox', x: 1, y: 5, r: 1 },
        { id: 'pl1', m: 'plant2', x: 0, y: 10 }, { id: 'pl2', m: 'plant2', x: 15, y: 10 }, { id: 'pl3', m: 'plant2', x: 15, y: 3 },
      ];
      return LAUNCH_IT[num];
    },
    npcs: [
      { id: 'mc', seed: 2601, look: { skin: '#c68b5e', hair: '#1d140e', style: 'fade' }, opts: { wear: { o: 'blazer', c: '#1f2a44' } }, x: 5, y: 2, face: 0.4, pose: 'talk' },
      { id: 'rep', seed: 2602, female: true, opts: { wear: { o: 'suit', c: '#2b2e36' } }, x: 10, y: 2, face: -0.4, pose: 'idle' },
      { id: 'f1', seed: 2603, opts: { outfit: 'casual', shirt: '#c8102e' }, x: 3, y: 5, face: PI, pose: 'cheer' },
      { id: 'f2', seed: 2604, female: true, opts: { outfit: 'casual', shirt: '#ffffff' }, x: 5, y: 5, face: PI, pose: 'cheer' },
      { id: 'f3', seed: 2605, opts: { wear: { o: 'hoodie', c: '#1d1f24' } }, x: 10, y: 5, face: PI, pose: 'wave' },
      { id: 'f4', seed: 2606, kind: 'kid', x: 4, y: 6, face: PI, pose: 'cheer' },
      { id: 'q1', seed: 2607, opts: { outfit: 'casual', shirt: '#2e6fd0' }, x: 12, y: 7, face: PI, pose: 'idle' },
      { id: 'q2', seed: 2608, female: true, opts: { outfit: 'casual', shirt: '#f2d24b' }, x: 13, y: 8, face: PI, pose: 'idle' },
      { id: 'press', seed: 2609, opts: { outfit: 'casual', shirt: '#3a3d44' }, x: 2, y: 8, face: PI * 0.75, pose: 'watch' },
    ],
    acts: [
      { id: 'launch', t: 'Koleksiyonunu tanıt', ic: '👟', at: [7, 2], face: 0, pose: 'mic', tok: 4, once: 'season', ok: () => fame() >= 25,
        d: () => 'Para · Taraftar +6 · Ün +1 · Sponsor şansı',
        run: (r) => {
          gain(r, 5000, 0.9, 'Lansman salonu', 'Koleksiyon lansmanı'); fans(r, 6); addFame(r, 1); r.mo(6); sponsor(r, 0.6);
          news(`👟 ${me()} ${T2('kendi krampon ve forma koleksiyonunu tanıttı! İlk seri saatler içinde tükendi.')}`, 'good');
          post('fans', T2('Kendi koleksiyonum çıktı! Krampon ve forma şimdi mağazalarda. Desteğiniz için teşekkürler!'), 2.2);
          story('👟', T2('Koleksiyonun tükendi!'), T2('Sahneye çıktığında salon alkıştan inledi. İlk seri saatler içinde satıldı; markalar kapında sıraya girdi.'));
        } },
      { id: 'pitch', t: 'Markalarla görüş', ic: '🤝', at: 'npc:rep', pose: 'shake', ok: () => fame() < 25, d: () => 'Sponsor şansı · Ün 25 olunca kendi koleksiyonun', run: (r) => { r.mo(2); sponsor(r, 0.15); } },
      { id: 'sign', t: 'Taraftarlara imza dağıt', ic: '✍️', at: 'sign', seat: 0, pose: 'sitsign', d: () => 'Taraftar +3 · Ün +0.2', run: (r) => { fans(r, 3); addFame(r, 0.2); } },
      { id: 'press', t: 'Basın toplantısı', ic: '🎙️', at: 'cam', pose: 'mic', d: () => 'Ün +0.3 · Moral +2', run: (r) => { addFame(r, 0.3); r.mo(2); } },
      { id: 'boot', t: 'Dev kramponla fotoğraf', ic: '🤳', at: 'boot', pose: 'selfie', d: () => 'Taraftar +2 · Paylaşım', run: (r) => { fans(r, 2); post('daily', T2('Bu kramponun bir benzeri yok!'), 1.3); } },
    ],
  };

  // ---------- gala salonu (yardım vakfı; etkinliklerde gala gecesi ve yılbaşı partisi) ----------
  function ballroom(kind) {
    const yr = kind === 'ny' ? String(st().season.year + 1) : '';
    const items = [
      { id: 'banner', m: 'c_banner', x: 6, y: 0, kind, style: yr }, { id: 'lect', m: 'c_lectern', x: 7, y: 2 },
      { id: 'carpet', m: 'c_rcarpet', x: 7, y: 5, walk: true },
      { id: 't1', m: 'c_rtable', x: 2, y: 3 }, { id: 't2', m: 'c_rtable', x: 2, y: 7, col: '#d8dde3' }, { id: 't3', m: 'c_rtable', x: 11, y: 3 }, { id: 't4', m: 'c_rtable', x: 11, y: 7, col: '#d8dde3' },
      { id: 'piano', m: 'c_piano', x: 13, y: 0 }, { id: 'ch1', m: 'c_champ', x: 5, y: 9 }, { id: 'ch2', m: 'c_champ', x: 10, y: 10 },
      { id: 'pl1', m: 'plant2', x: 0, y: 0 }, { id: 'pl2', m: 'plant2', x: 15, y: 4 },
    ];
    if (kind === 'ny') items.push({ id: 'tree', m: 'c_xtree', x: 0, y: 10 }, { id: 'bl1', m: 'c_balloons', x: 5, y: 2, col: '#3fa9ff' }, { id: 'bl2', m: 'c_balloons', x: 9, y: 2, col: '#ffcf3f' }, { id: 'bl3', m: 'c_balloons', x: 14, y: 10, col: '#e04f8a' });
    if (kind === 'gala') items.push({ id: 'cam', m: 'b_camera', x: 10, y: 8, r: 3 }, { id: 'sb', m: 'b_softbox', x: 5, y: 7, r: 1 });
    if (kind === 'found') items.push({ id: 'bl1', m: 'c_balloons', x: 5, y: 2, col: '#e04f6a' }, { id: 'bl2', m: 'c_balloons', x: 9, y: 2, col: '#f6f3ec' });
    return items;
  }
  const BALL_NPCS = [
    { id: 'host', seed: 2701, female: true, opts: { outfit: 'dress', shirt: '#7a2e4a' }, x: 5, y: 1, face: 0.5, pose: 'talk' },
    { id: 'pian', seed: 2702, look: { skin: '#e0ac7e', hair: '#1d140e', style: 'slick' }, opts: { wear: { o: 'tux', c: '#15161a' } }, on: 'piano', seat: 0, pose: 'play' },
    { id: 'wait', seed: 2703, opts: { outfit: 'waiter' }, x: 6, y: 6, face: PI / 2, pose: 'idle' },
    { id: 'g1', seed: 2704, opts: { wear: { o: 'tux', c: '#1a2238' } }, on: 't1', seat: 2, pose: 'sittalk' },
    { id: 'g2', seed: 2705, female: true, opts: { outfit: 'dress', shirt: '#d9a03a' }, on: 't1', seat: 3, pose: 'sit' },
    { id: 'g3', seed: 2706, female: true, opts: { outfit: 'dress', shirt: '#2f8f8a' }, on: 't2', seat: 2, pose: 'sit' },
    { id: 'g4', seed: 2707, opts: { wear: { o: 'suit', c: '#2b2e36' }, old: true }, on: 't3', seat: 0, pose: 'sittalk' },
    { id: 'g5', seed: 2708, female: true, opts: { outfit: 'dress', shirt: '#15161a' }, on: 't3', seat: 1, pose: 'sit' },
    { id: 'g6', seed: 2709, opts: { wear: { o: 'vest', c: '#5a2424' } }, on: 't4', seat: 0, pose: 'sit' },
    { id: 'g7', seed: 2710, female: true, opts: { outfit: 'dress', shirt: '#e04f8a' }, on: 't4', seat: 2, pose: 'sittalk' },
  ];
  const BALL_BASE = { W: 16, D: 12, night: true, spawn: [7, 11], floor: ['marble', '#e9e2d4'], wall: '#3a1f2a', wain: '#c9a24a', win: [] };
  const found = () => cx().found || null;
  const FOUND_IT = ballroom('found');
  DEFS.c_gala = Object.assign({}, BALL_BASE, {
    k: 'c_gala', mk: 'c_gala', n: 'Gala salonu', sub: 'Yardım vakfı ve bağış gecesi',
    deny: () => (adult() ? null : '18 yaşından küçükler giremez'),
    items: FOUND_IT, npcs: BALL_NPCS,
    acts: [
      { id: 'found', t: 'Yardım vakfını kur', ic: '💝', at: [7, 1], face: 0, pose: 'mic', tok: 5, once: true, usd: 25000, wk: 2.5, ok: () => !found(),
        d: () => 'Kalıcı taraftar desteği · Taraftar +10 · Ün +1.5',
        run: (r) => {
          const c = cx(); c.found = { y: st().season.year, n: `${Game.p.surname || Game.p.name || ''}`.trim() }; c.fw = wk(); // kalıcı destek bir sonraki haftadan başlar
          fans(r, 10); addFame(r, 1.5); r.mo(8);
          news(`💝 ${me()} ${T2('kendi adını taşıyan yardım vakfını kurdu! Çocukların spor eğitimi için burs verecek.')}`, 'good');
          post('life', T2('Bugün yardım vakfımızı kurduk. Her çocuğun spor yapma hakkı var.'), 2.4);
          story('💝', T2('Vakfın kuruldu!'), T2('Salondaki herkes ayakta alkışladı. Vakfın, çocukların spor eğitimi için burs verecek.'), [T2('Bundan sonra taraftarların seni her hafta biraz daha çok sevecek.')]);
        } },
      { id: 'annual', t: 'Yıllık bağış galası', ic: '🎗️', at: [7, 1], face: 0, pose: 'mic', tok: 2, once: 'season', usd: 4000, wk: 0.4, ok: () => !!found(),
        d: () => 'Taraftar +4 · Ün +0.6 · Paylaşım',
        run: (r) => { fans(r, 4); addFame(r, 0.6); r.mo(4); post('life', T2('Vakfımızın yıllık galasında rekor bağış topladık. Teşekkürler!'), 1.8); } },
      { id: 'dine', t: 'Gala yemeği', ic: '🍽️', at: 't1', seat: 0, pose: 'eat', with: [['gf', 1]], usd: 120, wk: 0.02, d: () => 'Moral +4 · Enerji +3', run: (r) => { r.mo(4); r.en(3); love(r, 3); } },
      { id: 'piano', t: 'Piyano dinle', ic: '🎹', at: 't3', seat: 2, pose: 'sit', d: () => 'Moral +3 · Enerji +2', run: (r) => { r.mo(3); r.en(2); } },
    ],
  });

  // ---------- şehir etkinlikleri: sezon takvimi ----------
  // f: sezonun hangi noktasında başlar (tur oranı), len: kaç hafta sürer. Takvim yıl ve lig uzunluğuna göre hep aynı çıkar.
  const EVENTS = [
    { id: 'fest', n: 'Şehir festivali', ic: '🎪', f: 0.1, len: 3, d: 'Sahne, dönme dolap ve sokak lezzetleri' },
    { id: 'cmatch', n: 'Yardım maçı', ic: '💚', f: 0.32, len: 2, d: 'Ünlüler ve futbolcular iyilik için sahada' },
    { id: 'ny', n: 'Yılbaşı partisi', ic: '🎆', f: 0.5, len: 3, d: 'Geri sayım, dans ve aileyle kutlama' },
    { id: 'gala', n: 'Gala gecesi', ic: '🌟', f: 0.76, len: 2, d: 'Kırmızı halı, şıklık ve açık artırma' },
  ];
  const SCH = {};
  function rounds() { let R = 34; try { R = Game.rounds() || 34; } catch (e) { /* yok */ } return Math.max(6, R); }
  function schedule(year) {
    const R = rounds(), key = year + ':' + R;
    if (SCH[key]) return SCH[key];
    const out = []; let last = 1;
    EVENTS.forEach((e, i) => {
      const s = Math.max(last, Math.floor(R * e.f) + ((year + i) % 2)), end = s + e.len;
      if (end > R) return;
      out.push({ id: e.id, s, e: end }); last = end + 1;
    });
    SCH[key] = out; return out;
  }
  function current() {
    try { const s = st(); if (!s || !s.season) return null; const r = s.season.round; return schedule(s.season.year).find((x) => r >= x.s && r < x.e) || null; } catch (e) { return null; }
  }
  function upcoming() {
    try { const s = st(), r = s.season.round; return schedule(s.season.year).find((x) => x.s > r) || null; } catch (e) { return null; }
  }
  const evOf = (id) => EVENTS.find((e) => e.id === id) || null;

  // etkinlik mekânları
  const FEST = {
    W: 22, D: 14, outdoor: true, water: 4, spawn: [11, 13], zoom: 0.6,
    items: [
      { id: 'town', m: 'c_town', x: 0, y: 4, walk: true },
      { id: 'wheel', m: 'c_wheel', x: 1, y: 5 }, { id: 'stage', m: 'b_stage', x: 12, y: 4 }, { id: 'bunt1', m: 'c_bunting', x: 7, y: 5 }, { id: 'bunt2', m: 'c_bunting', x: 2, y: 8 },
      { id: 's1', m: 'c_stall', x: 6, y: 8, kind: 'food', col: '#e0663a' }, { id: 's2', m: 'c_stall', x: 9, y: 8, kind: 'gift', col: '#3a7ab5' }, { id: 's3', m: 'c_stall', x: 2, y: 11, kind: 'fruit', col: '#2fae6b' },
      { id: 'truck', m: 'c_truck', x: 17, y: 10, col: '#e04f8a' }, { id: 'fount', m: 'fountain', x: 13, y: 9 },
      { id: 'bl1', m: 'c_balloons', x: 0, y: 12, col: '#3fa9ff' }, { id: 'bl2', m: 'c_balloons', x: 21, y: 8, col: '#f2d24b' }, { id: 'bl3', m: 'c_balloons', x: 11, y: 4, col: '#e04f8a' },
      { id: 'pa1', m: 'palm', x: 21, y: 12, wide: true }, { id: 'pa2', m: 'palm', x: 5, y: 12, wide: true },
    ],
    npcs: [
      { id: 'sing', seed: 2801, female: true, look: { skin: '#c68b5e', hair: '#1d140e', style: 'long' }, opts: { outfit: 'dress', shirt: '#f2d24b' }, x: 15, y: 5, face: 0, pose: 'cheer' },
      { id: 'gtr', seed: 2802, opts: { outfit: 'casual', shirt: '#1d1f24' }, x: 13, y: 5, face: 0.3, pose: 'play' },
      { id: 'c1', seed: 2803, female: true, opts: { outfit: 'casual', shirt: '#9b6bff' }, x: 14, y: 8, face: PI, pose: 'dance' },
      { id: 'c2', seed: 2804, opts: { outfit: 'casual', shirt: '#2fae6b' }, x: 16, y: 8, face: PI, pose: 'cheer' },
      { id: 'c3', seed: 2805, female: true, opts: { wear: { o: 'denimjk', c: '#3f6496' } }, x: 18, y: 8, face: PI, pose: 'dance' },
      { id: 'v1', seed: 2806, opts: { outfit: 'apron', shirt: '#eeeeea' }, x: 6, y: 7, face: 0, pose: 'cook' },
      { id: 'v2', seed: 2807, female: true, opts: { outfit: 'apron', shirt: '#e9e2d0' }, x: 9, y: 7, face: 0, pose: 'idle' },
      { id: 'k1', kind: 'kid', seed: 2808, x: 3, y: 7, face: 0.4, pose: 'cheer' },
      { id: 'k2', kind: 'kid', seed: 2809, x: 5, y: 7, face: -0.4, pose: 'wave' },
    ],
    acts: [
      { id: 'fest_star', t: 'Festivalin yıldızı ol', ic: '🎪', at: [11, 11], face: 0.6, pose: 'selfie', tok: 2, once: 'season', d: () => 'Özel ödül: unvan ve yazlık gömlek · Taraftar +4',
        run: (r) => {
          fans(r, 4); addFame(r, 0.5); r.mo(5); const got = reward(r, 'floral', 'Festival Yıldızı');
          post('daily', T2('Şehir festivalinde harika bir gün! Herkese teşekkürler.'), 1.8);
          story('🎪', T2('Festivalin yıldızı sensin!'), T2('Festival boyunca herkes seninle fotoğraf çekilmek için sıraya girdi.'), got);
        } },
      { id: 'fest_stage', t: 'Sahnede taraftarları selamla', ic: '🎤', at: [15, 7], face: PI, pose: 'wave', ok: pro, d: () => 'Taraftar +3 · Ün +0.3', run: (r) => { fans(r, 3); addFame(r, 0.3); } },
      { id: 'fest_wheel', t: 'Dönme dolaba bin', ic: '🎡', at: 'wheel', pose: 'cheer', d: () => 'Moral +5', run: (r) => { r.mo(5); love(r, 3); } },
      { id: 'fest_food', t: 'Sokak lezzetlerini tat', ic: '🌭', at: 's1', pose: 'snack', usd: 10, wk: 0.002, d: () => 'Enerji +5 · Moral +2', run: (r) => { r.en(5); r.mo(2); } },
    ],
  };
  const CMATCH = {
    W: 22, D: 16, outdoor: true, grass: true, spawn: [11, 15], zoom: 0.5,
    items: [
      { id: 'goal', m: 'tgoal', x: 9, y: 0 }, { id: 'sA', m: 'c_stands', x: 1, y: 13, r: 2, club: true }, { id: 'sB', m: 'c_stands', x: 20, y: 4, r: 3, col: '#2fae6b' },
      { id: 'ban', m: 'c_banner', x: 15, y: 0, kind: 'cm' }, { id: 'don', m: 'b_donate', x: 17, y: 13 }, { id: 'cones', m: 'cones', x: 4, y: 3 }, { id: 'balls', m: 'ballcart', x: 16, y: 3 },
      { id: 'fl1', m: 'floodlight', x: 0, y: 0 }, { id: 'fl2', m: 'floodlight', x: 21, y: 0 },
    ],
    npcs: [
      { id: 'gk', seed: 2901, opts: { outfit: 'kit', shirt: '#f2d24b', shirt2: '#1d1f24', number: 1 }, x: 10, y: 1, face: 0, pose: 'idle' },
      { id: 'p1', kind: 'matekit', seed: 2902, x: 8, y: 7, face: 0.8, pose: 'kick' },
      { id: 'p2', kind: 'matekit', seed: 2903, x: 14, y: 6, face: -0.8, pose: 'cheer' },
      { id: 'cel', seed: 2904, opts: { outfit: 'kit', shirt: '#f4f4f2', shirt2: '#2fae6b', number: 7 }, x: 12, y: 9, face: PI * 0.9, pose: 'wave' },
      { id: 'ref', seed: 2905, opts: { outfit: 'casual', shirt: '#1d1f24', pants: '#1d1f24' }, x: 6, y: 9, face: 0.6, pose: 'watch' },
      { id: 'k1', kind: 'kid', seed: 2906, x: 13, y: 4, face: PI, pose: 'cheer' },
      { id: 'f1', seed: 2907, female: true, opts: { outfit: 'casual', shirt: '#2fae6b' }, on: 'sA', seat: 1, pose: 'sit' },
      { id: 'f2', seed: 2908, opts: { outfit: 'casual', shirt: '#c8102e' }, on: 'sA', seat: 3, pose: 'sit' },
      { id: 'f3', seed: 2909, opts: { wear: { o: 'hoodie', c: '#2e4f7a' } }, on: 'sB', seat: 2, pose: 'sit' },
      { id: 'f4', seed: 2910, female: true, opts: { outfit: 'casual', shirt: '#f2d24b' }, on: 'sB', seat: 4, pose: 'sit' },
    ],
    acts: [
      { id: 'cm_play', t: 'Yardım maçında oyna', ic: '💚', at: [11, 6], face: PI, pose: 'kick', tok: 2, once: 'season', d: () => 'Özel ödül: unvan ve eşofman · Taraftar +5 · Enerji -8',
        run: (r) => {
          fans(r, 5); addFame(r, 0.6); r.mo(6); energy(r, -8); const got = reward(r, 'track', 'Gönül Elçisi');
          news(`💚 ${me()} ${T2('yardım maçında sahaya çıktı. Toplanan bağışlar çocuk hastanesine gidecek.')}`, 'good');
          post('fans', T2('Yardım maçında top koşturduk. İyilik için sahadaydık!'), 1.8);
          story('💚', T2('İyilik için sahadaydın!'), T2('Tribünler doluydu; toplanan bağışlar çocuk hastanesine gidecek.'), got);
        } },
      { id: 'cm_pen', t: 'Çocuklarla penaltı at', ic: '⚽', at: [11, 3], face: PI, pose: 'kick', d: () => 'Taraftar +2 · Moral +3', run: (r) => { fans(r, 2); r.mo(3); } },
      { id: 'cm_sign', t: 'Tribünde imza dağıt', ic: '✍️', at: 'sA', pose: 'sign', d: () => 'Taraftar +3', run: (r) => { fans(r, 3); } },
      { id: 'cm_donate', t: 'Bağış yap', ic: '💝', at: 'don', pose: 'shake', usd: 500, wk: 0.1, ok: adult, d: () => 'Taraftar +3 · Ün +0.3', run: (r) => { fans(r, 3); addFame(r, 0.3); post('life', T2('Yardım maçı için bağışımı yaptım. Birlikte daha güçlüyüz.'), 1.4); } },
    ],
  };
  const NY = Object.assign({}, BALL_BASE, {
    npcs: BALL_NPCS,
    acts: [
      { id: 'ny_count', t: 'Geri sayıma katıl', ic: '🎆', at: [7, 6], face: 0, pose: 'cheer', tok: 2, once: 'season', d: () => 'Özel ödül: unvan ve örgü kazak · Moral +8',
        run: (r) => {
          r.mo(8); fans(r, 2); love(r, 4); const got = reward(r, 'sweater', 'Yılbaşı Ruhu');
          post(gf() ? 'couple' : 'life', T2('Mutlu yıllar! Yeni yılda bol gol ve bol sağlık.'), 1.8);
          story('🎆', T2('Mutlu yıllar!'), T2('Geri sayım bitti, havai fişekler gökyüzünü aydınlattı. Yeni yıla en güzel şekilde girdin.'), got);
        } },
      { id: 'ny_dance', t: 'Dans et', ic: '💃', at: [8, 8], face: 0, pose: 'dance', d: () => 'Moral +4', run: (r) => { r.mo(4); love(r, 3); } },
      { id: 'ny_dine', t: 'Yılbaşı yemeği', ic: '🍽️', at: 't1', seat: 0, pose: 'eat', with: [['gf', 1]], usd: 80, wk: 0.01, d: () => 'Enerji +4 · Moral +3', run: (r) => { r.en(4); r.mo(3); love(r, 3); } },
      { id: 'ny_family', t: 'Ailenle kutla', ic: '👨‍👩‍👦', at: 't2', seat: 0, pose: 'sittalk', with: [['mom', 1], ['dad', 3]], d: () => 'Aile +6 · Moral +3', run: (r) => { fam(r, 6); r.mo(3); } },
    ],
  });
  const GALA = Object.assign({}, BALL_BASE, {
    npcs: BALL_NPCS,
    acts: [
      { id: 'gala_carpet', t: 'Kırmızı halıda poz ver', ic: '🌟', at: [7, 8], face: 0, pose: 'wave', tok: 2, once: 'season', d: () => 'Özel ödül: unvan ve smokin · Ün +0.8',
        run: (r) => {
          addFame(r, 0.8); fans(r, 3); r.mo(5); const got = reward(r, 'tux', 'Gala Yıldızı');
          news(`🌟 ${me()} ${T2('gala gecesinde kırmızı halının en şık ismi seçildi.')}`, 'world');
          post('daily', T2('Gala gecesinden. Şıklık da bir disiplin!'), 1.9);
          story('🌟', T2('Gecenin en şık ismi!'), T2('Kırmızı halıda flaşlar senin için patladı. Ertesi sabah tüm magazin sayfalarındaydın.'), got);
        } },
      { id: 'gala_auction', t: 'Açık artırmaya katıl', ic: '🔨', at: [7, 1], face: 0, pose: 'bid', usd: 2000, wk: 0.3, ok: adult, d: () => 'Taraftar +4 · Ün +0.4', run: (r) => { fans(r, 4); addFame(r, 0.4); } },
      { id: 'gala_dine', t: 'Gala yemeği', ic: '🍽️', at: 't1', seat: 0, pose: 'eat', with: [['gf', 1]], usd: 120, wk: 0.02, d: () => 'Moral +4 · Enerji +3', run: (r) => { r.mo(4); r.en(3); love(r, 3); } },
    ],
  });
  const ITEMS_BY = {};
  function venue(id) {
    const v = id === 'fest' ? FEST : id === 'cmatch' ? CMATCH : id === 'ny' ? NY : id === 'gala' ? GALA : null;
    if (!v) return null;
    if ((id === 'ny' || id === 'gala') && !v.items) {
      Object.defineProperty(v, 'items', { enumerable: true, get() { const k2 = id + ':' + st().season.year; if (!ITEMS_BY[k2]) ITEMS_BY[k2] = ballroom(id); return ITEMS_BY[k2]; } });
    }
    return v;
  }
  // Etkinlik alanı: içeriği o haftanın etkinliğine göre değişen tek mekân (haritadaki yer için 'c_event')
  const EV_KEYS = ['W', 'D', 'spawn', 'floor', 'wall', 'wain', 'win', 'zones', 'items', 'npcs', 'acts', 'outdoor', 'grass', 'water', 'neon', 'night', 'zoom', 'outfit'];
  const evDef = {
    k: 'c_event', mk: 'c_event',
    deny: () => {
      const c = current();
      if (!c) { const u = upcoming(), e = u && evOf(u.id); return e ? `${T2('Şu an etkinlik yok. Sıradaki')}: ${T2(e.n)} (${u.s - st().season.round} ${T2('hafta sonra')})` : 'Şu an şehirde bir etkinlik yok'; }
      if (c.id === 'gala' && !adult()) return '18 yaşından küçükler giremez';
      return null;
    },
  };
  Object.defineProperty(evDef, 'n', { enumerable: true, get() { const c = current(), e = c && evOf(c.id); return e ? e.n : 'Etkinlik alanı'; } });
  Object.defineProperty(evDef, 'sub', {
    enumerable: true,
    get() {
      const c = current();
      if (c) { const e = evOf(c.id), left = c.e - st().season.round; return `${e.ic} ${T2(e.d)} · ${left} ${T2('hafta kaldı')}`; }
      const u = upcoming(), e2 = u && evOf(u.id);
      return e2 ? `${T2('Sıradaki')}: ${e2.ic} ${T2(e2.n)}` : T2('Şehrin etkinlik takvimi');
    },
  });
  EV_KEYS.forEach((key) => Object.defineProperty(evDef, key, { enumerable: true, get() { const c = current(), v = venue(c ? c.id : 'fest'); return v ? v[key] : undefined; } }));
  DEFS.c_event = evDef;

  // ---------- haftalık işler: etkinlik duyurusu, vakfın kalıcı taraftar desteği ----------
  function tick() {
    const s = st(); if (!s || !s.player || !s.season) return;
    const c = cx(); let ch = false;
    const cur = current();
    if (cur) {
      const key = `${s.season.year}:${cur.id}`;
      if (c.evSeen !== key) {
        c.evSeen = key; ch = true;
        const e = evOf(cur.id), len = cur.e - cur.s;
        const txt = `${e.ic} ${T2(e.n)} ${T2('başladı!')} ${len} ${T2('hafta sürecek. Etkinlik alanında seni özel ödüller bekliyor.')}`;
        news(txt, 'good');
        try { if (typeof Game.toast === 'function' && document.getElementById('toasts')) Game.toast(`${e.ic} ${T2(e.n)} ${T2('başladı!')}`, 'good'); } catch (x) { /* yok */ }
      }
    }
    if (c.found && c.fw !== wk()) {
      c.fw = wk(); ch = true;
      try { Player.addRel(s.player, 'fans', 0.3); } catch (x) { /* yok */ }
    }
    if (ch) { try { Game.save(); } catch (x) { /* yok */ } }
  }
  try {
    const aw = Game.advanceWeek;
    if (typeof aw === 'function' && !aw.cxWrap) {
      const wrapped = function () { const r = aw.apply(this, arguments); try { tick(); } catch (e) { /* yok */ } return r; };
      wrapped.cxWrap = true;
      Game.advanceWeek = wrapped;
    }
  } catch (e) { /* yok */ }

  // etkinlik alanında afiş (mekân açıldığında görünümün sol altında)
  function banner() {
    const c = current(); if (!c) return;
    const v = document.querySelector('.pl3 .h3-view'); if (!v || v.querySelector('.cx-ban')) return;
    const e = evOf(c.id), left = c.e - st().season.round, t = cx().titles;
    const d = document.createElement('div'); d.className = 'cx-ban';
    d.innerHTML = `<b>${e.ic} ${esc(T2(e.n))}</b><small>${left} ${esc(T2('hafta kaldı'))}${t.length ? ` · 🏅 ${esc(t.map((x) => T2(x)).join(', '))}` : ''}</small>`;
    v.appendChild(d);
  }
  try {
    const open0 = Places.open;
    if (typeof open0 === 'function' && !open0.cxWrap) {
      const o2 = function (k) { if (k === 'c_event') { try { tick(); } catch (e) { /* yok */ } } const r = open0.apply(this, arguments); if (k === 'c_event') { try { banner(); } catch (e) { /* yok */ } } return r; };
      o2.cxWrap = true; Places.open = o2;
    }
  } catch (e) { /* yok */ }

  // ---------- var olan mekânlara giriş noktaları ----------
  function inject(k, acts) {
    const d = Places.DEFS[k]; if (!d || !Array.isArray(d.acts)) return;
    acts.forEach((a) => { if (!d.acts.some((x) => x.id === a.id)) d.acts.push(a); });
  }
  inject('airport', [
    { id: 'c_jet', t: 'Özel jetle kaçamak', ic: '🛩️', at: 'win1', pose: 'idle', ok: adult, open: () => jet(), d: () => `${JET_TOK} ⭐ token · üç rüya rotası` },
    { id: 'c_honey', t: 'Balayına uç', ic: '💞', at: 'win2', pose: 'wave', ok: canHoney, open: () => jet('honey'), d: () => `${HONEY_TOK} ⭐ token · eşinle unutulmaz bir kaçamak` },
  ]);
  inject('marina', [
    { id: 'c_propose', t: 'Gün batımında evlilik teklif et', ic: '💍', at: 't1', seat: 0, pose: 'talk', with: [['gf', 1]], tok: PROPOSE_TOK, ok: canPropose,
      d: () => 'Hayatının sorusu · İlişki +8 · Moral +12', run: (r) => propose(r) },
    { id: 'c_wedplan', t: 'Düğününü yap', ic: '💒', at: 'lp3', pose: 'wave', ok: canWed, open: () => Places.open('c_wedding'), d: () => 'Düğün bahçesine gider' },
    { id: 'c_honey', t: 'Balayına uç', ic: '💞', at: 'lp2', pose: 'wave', ok: canHoney, open: () => jet('honey'), d: () => `${HONEY_TOK} ⭐ token · eşinle unutulmaz bir kaçamak` },
  ]);
  inject('photo', [{ id: 'c_runway', t: 'Moda haftasına git', ic: '👠', at: 'man', pose: 'idle', ok: pro, open: () => Places.open('c_runway'), d: () => 'Podyum ve ön sıra' }]);
  inject('mall', [
    { id: 'c_launch', t: 'Lansman salonuna git', ic: '👟', at: 'f3', pose: 'idle', ok: pro, open: () => Places.open('c_launch'), d: () => 'Kendi krampon ve forma koleksiyonun' },
    { id: 'c_event', t: 'Şehir etkinliğine git', ic: '🎉', at: 'dir', pose: 'idle', ok: () => !!current(), open: () => Places.open('c_event'), d: () => { const c = current(), e = c && evOf(c.id); return e ? `${e.ic} ${e.n}` : 'Etkinlik alanı'; } },
  ]);
  inject('charity', [{ id: 'c_gala', t: 'Vakıf galasına git', ic: '💝', at: 'nurse', pose: 'idle', ok: adult, open: () => Places.open('c_gala'), d: () => 'Gala salonu' }]);

  function propose(r) {
    const g = gf(); if (!g) return;
    g.engaged = { y: st().season.year, w: wk() }; g.rel = Math.min(100, (g.rel || 0) + 8);
    r.push(`${T2('İlişki')} +8`); r.mo(12); addFame(r, 1); fam(r, 5);
    news(`💍 ${me()} ${T2('gün batımında')} ${g.name}${T2('’a evlilik teklif etti ve “Evet!” cevabını aldı!')}`, 'good');
    post('couple', `${T2('“Evet!” dedi!')} ${g.name} 💍`, 2.4);
    story('💍', T2('“Evet!” dedi!'), `${T2('Güneş denize batarken diz çöktün.')} ${g.name} ${T2('gözyaşları içinde “Evet!” dedi.')}`, [T2('Düğün hazırlıkları başlasın: Yat kulübünden düğününü yapabilirsin.')]);
  }

  if (!document.getElementById('cxcss')) {
    const s = document.createElement('style'); s.id = 'cxcss';
    s.textContent = '.cx-dests{display:flex;flex-direction:column;gap:8px;margin:8px 0}'
      + '.cx-dest{display:flex;flex-direction:column;gap:2px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.1);border-radius:12px;padding:9px 11px;text-align:left}'
      + '.cx-dest b{font-size:14px}.cx-dest small{font-size:12px;opacity:.8}.cx-dest span{font-size:12px;color:#ffcf3f;font-weight:700}.cx-dest.poor span{color:#ff7a7f}'
      + '.cx-ban{position:absolute;left:10px;bottom:10px;max-width:calc(100% - 70px);z-index:2;display:flex;flex-direction:column;gap:1px;background:linear-gradient(135deg,rgba(255,138,61,.92),rgba(224,79,138,.92));color:#fff;border-radius:12px;padding:7px 11px;box-shadow:0 4px 14px rgba(0,0,0,.35);pointer-events:none}'
      + '.cx-ban b{font-size:13px}.cx-ban small{font-size:11px;opacity:.95;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}';
    document.head.appendChild(s);
  }

  Places.addDefs(DEFS, {
    c_coast: 'Lavanta Koyu’na iniyorsun…', c_snow: 'Ayaz Tepe’ye iniyorsun…', c_desert: 'Serap Vahası’na iniyorsun…',
    c_wedding: 'Düğün bahçesi hazırlanıyor…', c_runway: 'Moda haftasına gidiyorsun…', c_launch: 'Lansman salonuna gidiyorsun…',
    c_gala: 'Gala salonuna gidiyorsun…', c_event: 'Etkinlik alanına gidiyorsun…',
  });
  Places.addPack('js/places-models-c.js');
  try { if (Game.state && Game.state.player) tick(); } catch (e) { /* yok */ }

  return { jet, tick, current, upcoming, schedule, EVENTS, DEST, trip, canPropose, canWed, canHoney, wedDone, TOK: { jet: JET_TOK, honey: HONEY_TOK, propose: PROPOSE_TOK, wed: WED_TOK } };
})();
if (typeof window !== 'undefined') window.PlacesC = PlacesC;
