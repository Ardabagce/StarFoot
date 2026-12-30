// 3D mekânlar (haritadan gidilir): Restoran, Sahil, Ailenin evi, ..., Berber, Terzi, Spa, Spor psikoloğu.
// Görünüm sistemi (saç / sakal / kıyafet / aksesuar) de buradadır: Places.charExtras(p) 3D karakter için, Places.ward* gardırop arayüzü.
// Ortak araçları 3D evden alır (Home3D.kit), modeller: HomeModels + PlaceModels, karakterler: HomeChar.
// Her mekân ayrı bir veri tanımıdır; motor yürüme, oturma, NPC ve aktiviteleri ortak çalıştırır.
const Places = (() => {
  const SRCP = 'js/places-models.js';
  // ek model paketleri (yeni mekân dosyaları Places.addPack ile ekler; PlaceModels.extend ile kayıt olur)
  const PACKS = [], PACK_OK = {};
  let K = null, T = null, P = null, loadingP = null; // K: Home3D.kit(), P: açık mekânın durumu
  const T2 = (x) => (typeof I18N !== 'undefined' && I18N.t ? I18N.t(x) : x);
  const FACES = [[0, 1], [1, 0], [0, -1], [-1, 0]];

  function addScript(src) {
    return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.async = true; s.onload = res; s.onerror = () => rej(new Error(src + ' yüklenemedi')); document.head.appendChild(s); });
  }
  function load() {
    if (window.PlaceModels && window.THREE && window.HomeModels && PACKS.every((src) => PACK_OK[src])) return Promise.resolve();
    if (!loadingP) {
      loadingP = Home3D.kit().load().then(() => (window.PlaceModels ? null : addScript(SRCP)))
        .then(() => Promise.all(PACKS.filter((src) => !PACK_OK[src]).map((src) => addScript(src).then(() => { PACK_OK[src] = 1; }))));
      loadingP.catch(() => { loadingP = null; });
    }
    return loadingP;
  }

  // ---------- kayıt: haftada bir ----------
  function S() {
    const s = Game.state;
    if (!s.places || typeof s.places !== 'object') s.places = { used: { w: '', k: {} }, visits: 0 };
    if (!s.places.used) s.places.used = { w: '', k: {} };
    return s.places;
  }
  const weekKey = () => `${Game.state.season.year}-${Game.state.season.round}`;
  function used() { const h = S(); if (h.used.w !== weekKey()) h.used = { w: weekKey(), k: {} }; return h.used.k; }
  const life = () => { try { return typeof Life !== 'undefined' ? Life.ensure(Game.p) : {}; } catch (e) { return {}; } };
  const gf = () => life().gf || null;
  const pro = () => { try { return !Game.inStreet() && !Game.isYouth(); } catch (e) { return false; } };
  const adult = () => (Game.p.age || 0) >= 18;
  const hasCar = () => { try { if (typeof Phone !== 'undefined' && Phone.rides) return Phone.rides().car === 'Araba'; const own = (Game.p.mall && Game.p.mall.own) || {}; return Object.values(own).some((x) => x && x.t === 'car'); } catch (e) { return false; } };
  // gece hayatı riski: magazine düşebilir, profesyonelse hocayla ilişki zedelenir
  function risk(r, ch) {
    const p = Game.p, L = life();
    try { L.nights = (L.nights || 0) + 1; } catch (e) { /* yok */ }
    if (Math.random() >= ch) return;
    try { if (typeof Game.news === 'function') Game.news(`Magazin: ${Player.fullName(p)} gece kulübünde görüntülendi.`, 'world'); } catch (e) { /* yok */ }
    if (pro()) { Player.addRel(p, 'coach', -3); r.push(`${T2('Hoca')} -3`); }
    r.push(T2('Magazine düştün'));
  }
  function cost(usd, wk) {
    let c = Home3D.priceOf(usd);
    try { c = Math.max(c, Math.round(Game.weeklyIncome() * (wk || 0))); } catch (e) { /* yok */ }
    return c;
  }
  const money = (v) => (typeof U !== 'undefined' && U.money ? U.money(v) : String(v));

  // ---------- görünüşler ----------
  const SKINS = ['#f1c8a4', '#e0ac7e', '#c68b5e', '#9a6440', '#6e4428', '#f5d5b8'];
  const HAIRS = ['#1d140e', '#3a2414', '#5b3a1e', '#8a5a2b', '#c8a25a', '#2b2b2b', '#6b2f1a'];
  const MSTY = ['short', 'buzz', 'side', 'curly'], FSTY = ['long', 'bun', 'long', 'pony'];
  const SHIRTS = ['#2e6fd0', '#e0663a', '#2fae6b', '#f2d24b', '#ffffff', '#9b6bff', '#d64561', '#3a3d44', '#5fb8c9'];
  function rnd(seed) { let s = seed >>> 0 || 7; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  const pick = (r, a) => a[Math.floor(r() * a.length) % a.length];
  function randLook(r, female) { return { skin: pick(r, SKINS), hair: pick(r, HAIRS), style: female ? pick(r, FSTY) : pick(r, MSTY), beard: !female && r() < 0.25 }; }
  function meLook() { const p = Game.p; return (typeof Sprites !== 'undefined' && Sprites.me) ? Sprites.me(p) : { skin: '#dda67d', hair: '#2b1d14' }; }
  function ageScale() {
    const age = Math.max(8, Math.min(18, +Game.p.age || 18));
    return { kid: age <= 13, scale: age >= 18 ? 1 : age <= 13 ? 0.68 + (age - 8) * 0.028 : 0.82 + (age - 13) * 0.036, head: age >= 18 ? 1.05 : age <= 13 ? 1.24 - (age - 8) * 0.014 : 1.17 - (age - 13) * 0.024 };
  }
  function clubCols() {
    try { const c = Game.inStreet() ? null : Game.club(); if (c && c.c1) return [c.c1, c.c2 || '#ffffff']; } catch (e) { /* yok */ }
    return ['#c8102e', '#ffffff'];
  }
  // karakter üret; HomeChar yoksa ya da hata verirse 3D evin karakterine düş
  function mkChar(look, opts) {
    if (typeof HomeChar !== 'undefined' && HomeChar.make) {
      try { const c = HomeChar.make(look, opts, T); c.hc = true; return c; } catch (e) { /* düş */ }
    }
    return null;
  }
  // forced: mekânın zorunlu kıyafeti ('kit' antrenman, 'swim' sahil / spa); yoksa gardıroptaki kıyafet, o da yoksa kulüp renkleri
  // over: önizleme ({ look, wear, acc })
  function playerChar(forced, over) {
    const a = ageScale(), cc = clubCols();
    let ex = null; try { ex = charExtras(Game.p, over); } catch (e) { ex = null; }
    const bare = !!(over && over.bare); // dövme önizlemesi: üst çıplak (kayıtlı kıyafet değişmez)
    const outfit = bare ? 'swim' : forced || 'casual';
    const opts = { shirt: outfit === 'kit' ? cc[0] : outfit === 'swim' ? (bare ? '#2d3a55' : '#2e6fd0') : cc[0], shirt2: cc[1], number: outfit === 'kit' ? (Game.p.shirt || 10) : null, kid: a.kid, scale: a.scale, head: a.head, outfit, pants: '#2d3a55' };
    if (ex && !forced && !bare && ex.wear) opts.wear = ex.wear;
    if (ex && (!forced || forced === 'swim' || bare)) opts.acc = ex.acc;
    const c = mkChar(ex ? ex.look : meLook(), opts);
    if (c) return c;
    const f = K.makeChar(); return f;
  }
  // aile: oyuncunun ten rengini taşır
  function parentLook(kind) {
    const L = meLook();
    return kind === 'mom' ? { skin: L.skin, hair: L.hair || '#3a2414', style: 'bun' } : { skin: L.skin, hair: L.hair || '#3a2414', style: L.bald ? 'buzz' : 'short', beard: true };
  }
  function gfLook() { const g = gf(); const r = rnd(((g && g.name) || 'x').split('').reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7)); return randLook(r, true); }
  function companion(kind, i) {
    const r = rnd(1234 + i * 77), cc = clubCols();
    if (kind === 'mom') return mkChar(parentLook('mom'), { female: true, old: true, outfit: 'apron', shirt: '#b5543c', number: null });
    if (kind === 'dad') return mkChar(parentLook('dad'), { old: true, glasses: true, outfit: 'shirt', shirt: '#6f8fae', number: null });
    if (kind === 'gf') return mkChar(gfLook(), { female: true, outfit: P && P.def.k === 'beach' ? 'swim' : 'dress', shirt: P && P.def.k === 'beach' ? '#e04f8a' : '#7a2e4a', number: null });
    if (kind === 'kid') return mkChar(randLook(r, r() < 0.5), { kid: true, scale: 0.8 + r() * 0.06, head: 1.15, outfit: 'casual', shirt: pick(r, SHIRTS), number: null });
    if (kind === 'coach') return mkChar({ skin: pick(r, SKINS), hair: '#3a3a3a', style: 'short', beard: true }, { old: true, outfit: 'casual', shirt: cc[0], pants: '#1d2028', number: null });
    if (kind === 'matekit') return mkChar(randLook(r, false), { outfit: 'kit', shirt: cc[0], shirt2: cc[1], number: 2 + (i % 20) });
    if (kind === 'mate') return mkChar(randLook(r, false), { outfit: P && P.def.k === 'beach' ? 'swim' : 'casual', shirt: i % 2 ? cc[0] : pick(r, SHIRTS), number: null });
    return mkChar(randLook(r, r() < 0.5), { outfit: 'casual', shirt: pick(r, SHIRTS), number: null });
  }


  // ---------- görünüm sistemi: berber (saç / renk / sakal) + gardırop (kıyafet, aksesuar) ----------
  // p.look: 2D alanlar (style, hair, beard...) her zaman Sprites'ın bildiği değerlerdir; 3D'ye özel olanlar:
  //   h3: 3D saç modeli, h3s: onun 2D karşılığı (stüdyoda 2D model değişirse h3 yok sayılır), b3 / b3s: sakal için aynısı, tips: boyalı uçlar
  // p.wardrobe: { own: { anahtar: 1 }, wear: { o, c } | null, acc: { anahtar: '#renk' } }  (wear yoksa kulüp renkleri / forma)
  const HAIRC = [ // [3D anahtar, ad, en yakın 2D model]
    ['short', 'Kısa klasik', 'short'], ['buzz', 'Asker tıraşı', 'buzz'], ['crew', 'Kısa üst (crew cut)', 'short'], ['fade', 'Fade', 'fade'],
    ['undercut', 'Undercut', 'slick'], ['quiff', 'Kabarık perçem', 'side'], ['pompadour', 'Pompadur', 'slick'], ['slick', 'Geriye taranmış', 'slick'],
    ['side', 'Yandan ayrık', 'side'], ['crop', 'Kısa kesim (crop)', 'short'], ['curly', 'Kıvırcık', 'curly'], ['curltop', 'Üstü kıvırcık', 'curly'],
    ['afro', 'Afro', 'afro'], ['dreads', 'Rasta', 'dreads'], ['braids', 'Örgü (cornrow)', 'braids'], ['bun', 'Topuz', 'bun'],
    ['topknot', 'Tepe topuzu', 'bun'], ['long', 'Uzun', 'long'], ['pony', 'At kuyruğu', 'long'], ['mohawk', 'Mohikan', 'mohawk'],
    ['fauxhawk', 'Sahte mohikan', 'mohawk'], ['spiky', 'Dikleştirilmiş', 'spiky'], ['mullet', 'Mullet', 'long'], ['bowl', 'Kâse kesim', 'short'],
    ['wavy', 'Dalgalı', 'side'], ['flattop', 'Düz üst (flat top)', 'short'], ['design', 'Desenli kazıma', 'buzz'], ['bald', 'Kel', 'bald'],
  ];
  const HAIRMAP = {}; HAIRC.forEach((h) => { HAIRMAP[h[0]] = h; });
  const HCOLS = [['#1d140e', 'Siyah'], ['#3a2414', 'Koyu kahve'], ['#5b3a1e', 'Kahve'], ['#8a5a2b', 'Açık kahve'], ['#c8a25a', 'Altın sarısı'], ['#e6dcc4', 'Platin'],
    ['#b5482c', 'Kızıl'], ['#7c7c7c', 'Gri'], ['#2e5fb0', 'Mavi'], ['#a8262b', 'Kırmızı'], ['#6a3aa0', 'Mor'], ['#e04f8a', 'Pembe']];
  const TIPS = [['', 'Yok'], ['#e9e2cf', 'Platin uçlar'], ['#e8c64a', 'Sarı uçlar'], ['#2e7fd0', 'Mavi uçlar'], ['#c8322b', 'Kırmızı uçlar'], ['#e86aa8', 'Pembe uçlar']];
  const BEARDC = [ // [3D anahtar, ad, 2D karşılığı]
    ['0', 'Yok', '0'], ['stubble', 'Kirli sakal', 'stubble'], ['full', 'Tam sakal', 'full'], ['short', 'Kısa sakal', 'full'], ['long', 'Uzun sakal', 'full'],
    ['goatee', 'Keçi sakal', 'goatee'], ['vandyke', 'Sivri keçi sakal', 'goatee'], ['mustache', 'Bıyık', 'mustache'], ['handlebar', 'Pala bıyık', 'mustache'],
    ['chinstrap', 'Çene sakalı', 'stubble'], ['chops', 'Favori', 'full'], ['circle', 'Çember sakal', 'goatee'], ['soul', 'Dudak altı sakal', 'goatee'],
  ];
  const BEARDMAP = {}; BEARDC.forEach((b) => { BEARDMAP[b[0]] = b; });
  // kıyafetler: [ad, fiyat (USD), kategori, renkler]
  const OUT = {
    suit: ['Takım elbise', 600, 'formal', ['#1f2a44', '#2b2e36', '#4a4f5a', '#4a3a2a', '#101216']],
    tux: ['Smokin', 900, 'formal', ['#15161a', '#1a2238', '#3a1018', '#e9e6dc']],
    vest: ['Yelekli takım', 450, 'formal', ['#3b3f4a', '#4a3a2a', '#1f2a44', '#5a2424']],
    blazer: ['Blazer ceket', 320, 'formal', ['#7a2e2e', '#1f2a44', '#2f4a3a', '#6b5a48', '#d9d2bf']],
    coat: ['Kaban', 380, 'outer', ['#2b2f3a', '#4a3a2c', '#5a5f6b', '#1a1b1f']],
    trench: ['Trençkot', 420, 'outer', ['#b89b6e', '#5a4a36', '#2b2f3a']],
    leather: ['Deri ceket', 350, 'outer', ['#1c1a1a', '#4a2a1a', '#5a3b26']],
    bomber: ['Bomber ceket', 180, 'outer', ['#4a5a3a', '#1d1f24', '#6a1a24', '#2b3a55']],
    denimjk: ['Kot ceket', 140, 'outer', ['#3f6496', '#24375a', '#7a8fa8']],
    puffer: ['Şişme mont', 260, 'outer', ['#b02a24', '#1d1f24', '#2e4f7a', '#d9d6cf']],
    varsity: ['Kolej ceketi', 190, 'outer', ['#6a1a24', '#1f2a44', '#2f5a3a', '#1d1f24']],
    hoodie: ['Kapüşonlu sweatshirt', 90, 'casual', ['#5a5f6b', '#1d1f24', '#6a1a24', '#2e4f7a', '#b9a47a']],
    track: ['Eşofman takımı', 120, 'casual', ['#1d2b55', '#1d1f24', '#6a1a24', '#2f5a3a']],
    street: ['Sokak stili', 110, 'casual', ['#141518', '#e9e8e2', '#5b5a44', '#6a1a24']],
    tee: ['Tişört ve kot', 50, 'casual', ['#eeeeea', '#141518', '#2a5fb8', '#b0322a', '#2a9a5e']],
    polo: ['Polo tişört', 70, 'casual', ['#2a5fb8', '#eeeeea', '#1f2a44', '#2f5a3a', '#b0322a']],
    shirt: ['Gömlek ve pantolon', 85, 'casual', ['#9ab8da', '#eeeeea', '#d9b9b9', '#2b2e36']],
    sweater: ['Örgü kazak', 110, 'casual', ['#7a3428', '#2b3a55', '#5a5f3a', '#d9d2bf']],
    turtle: ['Balıkçı yaka kazak', 130, 'casual', ['#2a2c33', '#d9d2bf', '#4a3a2a', '#6a1a24']],
    cardigan: ['Hırka', 100, 'casual', ['#6b5a48', '#2b2e36', '#8a7a62', '#3a4a5a']],
    linen: ['Keten yazlık takım', 160, 'summer', ['#e6dcc6', '#eeeeea', '#b9c8d4', '#cbb994']],
    floral: ['Desenli yazlık gömlek', 70, 'summer', ['#2f8f8a', '#1f2a44', '#b0322a', '#d9a03a']],
  };
  const ACCS = {
    sunglasses: ['Güneş gözlüğü', 120, ['#1c1c22', '#c9a24a', '#6a1a24']],
    glasses: ['Gözlük', 90, ['#1c1c22', '#8a6a45', '#c9ced4']],
    cap: ['Kasket', 35, ['#1d1f24', '#b02a24', '#2e4f7a', '#eeeeea', '#2f5a3a']],
    beanie: ['Bere', 30, ['#1d1f24', '#6a1a24', '#5a5f6b', '#b9a47a', '#2e4f7a']],
    headband: ['Saç bandı', 15, ['#eeeeea', '#1d1f24', '#b02a24', '#2a5fb8']],
    chain: ['Zincir kolye', 400, ['#d8b25a', '#d8dde3']],
    watch: ['Kol saati', 800, ['#d8b25a', '#d8dde3', '#2b2b2e']],
    earrings: ['Küpe', 150, ['#d8b25a', '#d8dde3']],
  };
  const ACC_GROUP = { sunglasses: 'eye', glasses: 'eye', cap: 'head', beanie: 'head', headband: 'head' }; // aynı gruptan tek parça
  const WCATS = [['formal', 'Şık'], ['outer', 'Ceket ve mont'], ['casual', 'Günlük'], ['summer', 'Yazlık'], ['acc', 'Aksesuar']];
  const HEX = /^#[0-9a-f]{6}$/i;
  function beardKey(b) { return b === true || b === 1 || b === '1' ? 'full' : typeof b === 'string' && b && b !== '0' ? b : '0'; }
  // 3D'de kullanılacak görünüm (2D değerleri bozulmaz)
  function look3(L) {
    const o = Object.assign({}, L || {});
    if (o.h3 && HAIRMAP[o.h3] && o.h3s === o.style) { o.style = o.h3; o.bald = o.h3 === 'bald'; }
    if (o.b3 && BEARDMAP[o.b3] && o.b3s === beardKey(o.beard)) o.beard = o.b3 === '0' ? false : o.b3;
    if (o.tips && !HEX.test(o.tips)) delete o.tips;
    return o;
  }
  function WD(p) {
    p = p || Game.p;
    if (!p.wardrobe || typeof p.wardrobe !== 'object') p.wardrobe = { own: {}, wear: null, acc: {} };
    const w = p.wardrobe;
    if (!w.own || typeof w.own !== 'object') w.own = {};
    if (!w.acc || typeof w.acc !== 'object') w.acc = {};
    if (w.wear && !(typeof w.wear === 'object' && OUT[w.wear.o])) w.wear = null;
    return w;
  }
  function cleanWear(x) { return x && OUT[x.o] ? { o: x.o, c: HEX.test(x.c || '') ? x.c : OUT[x.o][3][0] } : null; }
  function cleanAcc(a) { const o = {}; Object.keys(a || {}).forEach((k) => { if (ACCS[k] && HEX.test(a[k] || '')) o[k] = a[k]; }); return o; }
  // oyuncunun 3D karakteri için görünüm + kıyafet + aksesuar; over: önizleme ({ look, wear, acc })
  function charExtras(p, over) {
    p = p || Game.p; over = over || {};
    const L = over.look || ((typeof Sprites !== 'undefined' && Sprites.me) ? Sprites.me(p) : { skin: '#dda67d', hair: '#2b1d14' });
    let w = null; try { w = WD(p); } catch (e) { w = { wear: null, acc: {} }; }
    const lk = look3(L);
    if (lk.fs == null && p && p.name) lk.fs = String(p.name) + ' ' + String(p.surname || ''); // 3D yüz tohumu: saç / kıyafet değişse de yüz aynı kalır
    return { look: lk, wear: cleanWear(over.wear !== undefined ? over.wear : w.wear), acc: cleanAcc(over.acc !== undefined ? over.acc : w.acc) };
  }
  const usdOf = (k) => (OUT[k] ? OUT[k][1] : ACCS[k] ? ACCS[k][1] : 0);
  const itemPrice = (k) => cost(usdOf(k), 0);
  const itemName = (k) => (OUT[k] ? OUT[k][0] : ACCS[k] ? ACCS[k][0] : k);
  const itemCols = (k) => (OUT[k] ? OUT[k][3] : ACCS[k] ? ACCS[k][2] : []);
  const sameJ = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  // ----- arayüz simgeleri: saç / sakal / dövme / kıyafet küçük çizimleri (canvas, ağ yok; önbellekli) -----
  const ICO = new Map();
  function icon(key, draw) {
    if (ICO.has(key)) return ICO.get(key);
    let u = '';
    try { const c = document.createElement('canvas'); c.width = 96; c.height = 96; const g = c.getContext('2d'); if (g) { draw(g); u = c.toDataURL(); } } catch (e) { u = ''; }
    if (ICO.size > 600) ICO.clear();
    ICO.set(key, u); return u;
  }
  function tone(h, f) {
    const n = parseInt(String(h || '#888888').slice(1, 7), 16); if (isNaN(n)) return h;
    const ch = (v) => Math.max(0, Math.min(255, Math.round(f < 1 ? v * f : v + (255 - v) * (f - 1))));
    return '#' + [n >> 16 & 255, n >> 8 & 255, n & 255].map((v) => ch(v).toString(16).padStart(2, '0')).join('');
  }
  const ell = (g, x, y, rx, ry, r) => { g.beginPath(); g.ellipse(x, y, rx, ry, r || 0, 0, Math.PI * 2); g.fill(); };
  // baş ve omuzlar (önden)
  function bust(g, skin, big) {
    const hy = big ? 46 : 52, ry = big ? 27 : 23, rx = big ? 23 : 19;
    if (!big) { g.fillStyle = '#3a4566'; ell(g, 48, 100, 36, 20); g.fillStyle = tone(skin, 0.88); g.fillRect(41, 68, 14, 16); }
    g.fillStyle = skin; ell(g, 48 - rx, hy + 2, 4, 6); ell(g, 48 + rx, hy + 2, 4, 6); ell(g, 48, hy, rx, ry);
    g.fillStyle = '#20232b'; ell(g, 48 - rx * 0.4, hy + 1, 2.2, 2.6); ell(g, 48 + rx * 0.4, hy + 1, 2.2, 2.6);
    g.strokeStyle = tone(skin, 0.6); g.lineWidth = 1.6; g.beginPath(); g.moveTo(48 - 5, hy + ry * 0.55); g.quadraticCurveTo(48, hy + ry * 0.62, 48 + 5, hy + ry * 0.55); g.stroke();
    return { hy, rx, ry };
  }
  // saçın kafa üstü kısmı: t = tepe, s = yan alt, f = perçem, e = yan genişlik
  function cap(g, t, s, f, e) {
    e = e || 0;
    g.beginPath(); g.moveTo(28 - e, s);
    g.bezierCurveTo(26 - e, t + 4, 36, t, 48, t); g.bezierCurveTo(60, t, 70 + e, t + 4, 68 + e, s);
    g.quadraticCurveTo(64, f - 3, 56, f); g.quadraticCurveTo(48, f + 1.5, 40, f); g.quadraticCurveTo(32, f - 3, 28 - e, s);
    g.closePath(); g.fill();
  }
  function hairIcon(st, hc, skin, tips) {
    return icon(['h', st, hc, skin, tips || ''].join('|'), (g) => {
      const H = hc, D = tone(hc, 0.72), Lt = tone(hc, 1.35);
      g.translate(48, 50); g.scale(1.28, 1.28); g.translate(-48, -50); // baş simgeyi doldursun
      // arkada kalan saç
      g.fillStyle = D;
      if (st === 'long') { g.beginPath(); g.moveTo(26, 40); g.lineTo(22, 86); g.quadraticCurveTo(48, 94, 74, 86); g.lineTo(70, 40); g.fill(); }
      if (st === 'mullet') { g.beginPath(); g.moveTo(29, 52); g.lineTo(30, 80); g.quadraticCurveTo(48, 86, 66, 80); g.lineTo(67, 52); g.fill(); }
      if (st === 'afro') { g.fillStyle = H; ell(g, 48, 42, 33, 30); }
      if (st === 'bun') { g.fillStyle = H; ell(g, 48, 20, 10, 9); }
      if (st === 'topknot') { g.fillStyle = H; ell(g, 48, 18, 7, 7); }
      if (st === 'pony') { g.fillStyle = H; g.beginPath(); g.moveTo(64, 34); g.quadraticCurveTo(84, 44, 76, 82); g.quadraticCurveTo(70, 60, 62, 46); g.fill(); }
      bust(g, skin);
      g.fillStyle = H;
      const fade = (a) => { g.globalAlpha = a; cap(g, 28, 56, 36, 1); g.globalAlpha = 1; };
      switch (st) {
        case 'buzz': g.globalAlpha = 0.6; cap(g, 28, 50, 34); g.globalAlpha = 1; break;
        case 'crew': cap(g, 25, 48, 35); g.fillRect(36, 25, 24, 5); break;
        case 'fade': fade(0.4); cap(g, 24, 40, 35, -3); break;
        case 'undercut': fade(0.35); g.beginPath(); g.moveTo(30, 42); g.bezierCurveTo(28, 18, 60, 12, 70, 28); g.quadraticCurveTo(68, 38, 60, 38); g.quadraticCurveTo(44, 30, 30, 42); g.fill(); break;
        case 'quiff': cap(g, 26, 48, 36); ell(g, 46, 27, 15, 9, -0.25); g.fillStyle = Lt; ell(g, 44, 24, 6, 2.5, -0.3); break;
        case 'pompadour': cap(g, 26, 48, 36); ell(g, 48, 24, 21, 12); g.fillStyle = Lt; ell(g, 46, 19, 9, 3, -0.15); break;
        case 'slick': cap(g, 25, 48, 33); g.strokeStyle = Lt; g.lineWidth = 1.5; [40, 48, 56].forEach((x) => { g.beginPath(); g.moveTo(x, 34); g.quadraticCurveTo(x, 27, x + 2, 25); g.stroke(); }); break;
        case 'side': cap(g, 26, 50, 37); g.strokeStyle = tone(skin, 0.95); g.lineWidth = 1.6; g.beginPath(); g.moveTo(38, 29); g.lineTo(37, 37); g.stroke(); break;
        case 'crop': cap(g, 26, 48, 40); g.fillRect(34, 36, 28, 5); break;
        case 'curly': case 'curltop':
          if (st === 'curly') cap(g, 27, 52, 37); else fade(0.4);
          for (let i = 0; i < 11; i++) { const a = Math.PI * (1.05 + i * 0.09), r = 20; ell(g, 48 + Math.cos(a) * r, 46 + Math.sin(a) * r * 1.05, 6.5, 6.5); }
          if (st === 'curltop') ell(g, 48, 28, 14, 8);
          break;
        case 'afro': cap(g, 22, 54, 37, 4); break;
        case 'dreads': cap(g, 27, 50, 36); g.strokeStyle = H; g.lineWidth = 5; g.lineCap = 'round'; [27, 32, 64, 69].forEach((x, i) => { g.beginPath(); g.moveTo(x, 44); g.lineTo(x + (i < 2 ? -3 : 3), 82); g.stroke(); }); break;
        case 'braids': cap(g, 27, 50, 35); g.strokeStyle = D; g.lineWidth = 1.6; [36, 42, 48, 54, 60].forEach((x) => { g.beginPath(); g.moveTo(x, 35); g.lineTo(x + (x - 48) * 0.3, 28); g.stroke(); }); break;
        case 'bun': cap(g, 27, 48, 35); break;
        case 'topknot': cap(g, 27, 48, 34); break;
        case 'long': cap(g, 26, 58, 38, 3); break;
        case 'pony': cap(g, 27, 50, 35); break;
        case 'mohawk': g.globalAlpha = 0.35; cap(g, 29, 52, 35); g.globalAlpha = 1; g.beginPath(); g.moveTo(42, 36); g.lineTo(41, 18); g.quadraticCurveTo(48, 8, 55, 18); g.lineTo(54, 36); g.fill(); break;
        case 'fauxhawk': cap(g, 27, 48, 35); g.beginPath(); g.moveTo(36, 32); g.quadraticCurveTo(48, 6, 60, 32); g.fill(); break;
        case 'spiky': cap(g, 27, 48, 35); for (let i = 0; i < 6; i++) { const x = 31 + i * 7; g.beginPath(); g.moveTo(x - 4, 31); g.lineTo(x + 1, 15 + (i % 2) * 4); g.lineTo(x + 6, 31); g.fill(); } break;
        case 'mullet': cap(g, 26, 52, 35); break;
        case 'bowl': cap(g, 24, 56, 42, 2); g.fillRect(31, 38, 34, 5); break;
        case 'wavy': cap(g, 26, 50, 37, 1); for (let i = 0; i < 5; i++) ell(g, 34 + i * 7, 27 + (i % 2) * 2, 6, 5); break;
        case 'flattop': cap(g, 26, 48, 35); g.fillRect(30, 17, 36, 14); break;
        case 'design': g.globalAlpha = 0.6; cap(g, 28, 50, 34); g.globalAlpha = 1; g.strokeStyle = tone(skin, 1.1); g.lineWidth = 1.6; g.beginPath(); g.moveTo(30, 40); g.lineTo(34, 34); g.lineTo(38, 40); g.lineTo(42, 34); g.stroke(); break;
        case 'bald': g.fillStyle = 'rgba(255,255,255,.35)'; ell(g, 42, 36, 7, 4, -0.4); break;
        default: cap(g, 25, 50, 37);
      }
      if (tips && st !== 'bald' && st !== 'buzz' && st !== 'design') { g.fillStyle = tips; g.globalAlpha = 0.85; ell(g, 48, 27, 13, 4); g.globalAlpha = 1; }
    });
  }
  function beardIcon(b, hc, skin) {
    return icon(['b', b, hc, skin].join('|'), (g) => {
      g.translate(48, 52); g.scale(1.12, 1.12); g.translate(-48, -52);
      const o = bust(g, skin, true), H = hc, cy = o.hy, rx = o.rx, ry = o.ry;
      g.fillStyle = tone(hc, 0.95);
      cap(g, 16, 36, 24, 4);
      g.fillStyle = H;
      const jaw = (y0, a) => { g.save(); g.beginPath(); g.ellipse(48, cy, rx + 0.5, ry + 0.5, 0, 0, Math.PI * 2); g.clip(); g.globalAlpha = a; g.fillStyle = H; g.fillRect(0, y0, 96, 96); g.restore(); g.globalAlpha = 1; };
      const mouth = () => { g.strokeStyle = tone(skin, 0.55); g.lineWidth = 1.8; g.beginPath(); g.moveTo(43, cy + 15); g.quadraticCurveTo(48, cy + 17, 53, cy + 15); g.stroke(); };
      const mus = (w) => { g.fillStyle = H; g.beginPath(); g.moveTo(48 - w, cy + 14); g.quadraticCurveTo(48, cy + 7, 48 + w, cy + 14); g.quadraticCurveTo(48, cy + 11, 48 - w, cy + 14); g.fill(); };
      const lip = () => { g.fillStyle = skin; ell(g, 48, cy + 15.5, 6, 2.6); mouth(); };
      switch (b) {
        case 'stubble': jaw(cy + 6, 0.35); mouth(); break;
        case 'full': jaw(cy + 4, 1); lip(); break;
        case 'short': jaw(cy + 8, 0.8); lip(); break;
        case 'long': jaw(cy + 4, 1); g.fillStyle = H; ell(g, 48, cy + 30, 13, 12); lip(); break;
        case 'goatee': g.fillStyle = H; ell(g, 48, cy + 22, 7, 6); mus(9); mouth(); break;
        case 'vandyke': g.fillStyle = H; g.beginPath(); g.moveTo(42, cy + 18); g.lineTo(54, cy + 18); g.lineTo(48, cy + 32); g.fill(); mus(10); mouth(); break;
        case 'mustache': mus(10); mouth(); break;
        case 'handlebar': mus(11); g.strokeStyle = H; g.lineWidth = 2.4; g.beginPath(); g.arc(37, cy + 11, 3, 0.3, Math.PI * 1.4); g.stroke(); g.beginPath(); g.arc(59, cy + 11, 3, -0.4, Math.PI * 0.7, true); g.stroke(); mouth(); break;
        case 'chinstrap': g.strokeStyle = H; g.lineWidth = 3.5; g.beginPath(); g.ellipse(48, cy, rx - 1.5, ry - 1.5, 0, 0.15, Math.PI - 0.15); g.stroke(); mouth(); break;
        case 'chops': g.fillStyle = H; g.fillRect(48 - rx, cy - 8, 6, 20); g.fillRect(48 + rx - 6, cy - 8, 6, 20); mouth(); break;
        case 'circle': g.strokeStyle = H; g.lineWidth = 3.4; g.beginPath(); g.ellipse(48, cy + 17, 8.5, 7, 0, 0, Math.PI * 2); g.stroke(); mus(9); g.fillStyle = H; ell(g, 48, cy + 24, 5, 3.5); mouth(); break;
        case 'soul': mouth(); g.fillStyle = H; g.fillRect(45.5, cy + 19, 5, 5); break;
        default: mouth();
      }
    });
  }
  function tatIcon(k, skin) {
    return icon(['t', k, skin].join('|'), (g) => {
      g.fillStyle = skin; ell(g, 48, 48, 44, 44);
      if (!k) { g.strokeStyle = 'rgba(30,34,48,.55)'; g.lineWidth = 4; g.beginPath(); g.arc(48, 48, 20, 0, Math.PI * 2); g.moveTo(34, 62); g.lineTo(62, 34); g.stroke(); return; }
      if (typeof HomeChar !== 'undefined' && HomeChar.drawTat) HomeChar.drawTat(g, k, 48, 48, 66, 66);
    });
  }
  // kıyafet / aksesuar simgesi (önden siluet, ürünün rengiyle)
  function wearIcon(k, c) {
    return icon(['w', k, c].join('|'), (g) => {
      const D = tone(c, 0.7), Lt = tone(c, 1.25);
      g.lineJoin = 'round'; g.lineCap = 'round';
      if (ACCS[k]) {
        g.fillStyle = c; g.strokeStyle = c; g.lineWidth = 4;
        if (k === 'sunglasses' || k === 'glasses') { g.lineWidth = 3.5; g.beginPath(); g.ellipse(32, 48, 13, 11, 0, 0, Math.PI * 2); g.moveTo(77, 48); g.ellipse(64, 48, 13, 11, 0, 0, Math.PI * 2); g.moveTo(45, 46); g.quadraticCurveTo(48, 42, 51, 46); g.moveTo(19, 44); g.lineTo(10, 40); g.moveTo(77, 44); g.lineTo(86, 40); g.stroke(); if (k === 'sunglasses') { g.fillStyle = 'rgba(20,22,30,.85)'; ell(g, 32, 48, 11, 9); ell(g, 64, 48, 11, 9); } }
        else if (k === 'cap') { g.beginPath(); g.moveTo(20, 58); g.bezierCurveTo(20, 20, 76, 20, 76, 58); g.fill(); g.fillStyle = D; ell(g, 62, 60, 26, 7); g.fillStyle = Lt; ell(g, 48, 26, 4, 3); }
        else if (k === 'beanie') { g.beginPath(); g.moveTo(20, 62); g.bezierCurveTo(20, 16, 76, 16, 76, 62); g.fill(); g.fillStyle = D; g.fillRect(18, 56, 60, 14); g.fillStyle = c; ell(g, 48, 18, 7, 7); }
        else if (k === 'headband') { g.fillStyle = 'rgba(255,255,255,.12)'; ell(g, 48, 50, 28, 30); g.fillStyle = c; g.fillRect(18, 36, 60, 13); }
        else if (k === 'chain') { g.lineWidth = 3; for (let i = 0; i <= 12; i++) { const a = Math.PI * (0.12 + i * 0.063); g.beginPath(); g.ellipse(48 + Math.cos(a) * 30, 30 + Math.sin(a) * 34, 3.5, 2.5, a, 0, Math.PI * 2); g.stroke(); } }
        else if (k === 'watch') { g.fillStyle = '#2b2b2e'; g.fillRect(38, 8, 20, 80); g.fillStyle = c; ell(g, 48, 48, 17, 17); g.fillStyle = '#e9edf2'; ell(g, 48, 48, 12, 12); g.strokeStyle = '#333'; g.lineWidth = 2; g.beginPath(); g.moveTo(48, 48); g.lineTo(48, 40); g.moveTo(48, 48); g.lineTo(54, 50); g.stroke(); }
        else if (k === 'earrings') { g.lineWidth = 3; g.beginPath(); g.arc(32, 50, 9, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.arc(64, 50, 9, 0, Math.PI * 2); g.stroke(); ell(g, 32, 38, 3, 3); ell(g, 64, 38, 3, 3); }
        return;
      }
      const F = (typeof HomeChar !== 'undefined' && HomeChar.FASH && HomeChar.FASH[k]) || {}, ls = !!F.ls, lo = F.coat ? 92 : 84;
      g.fillStyle = c; g.strokeStyle = D; g.lineWidth = 2.2;
      g.beginPath(); g.moveTo(38, 12); g.lineTo(26, 18); g.lineTo(14, 26);
      if (ls) { g.lineTo(8, 74); g.lineTo(19, 76); g.lineTo(26, 40); } else { g.lineTo(8, 44); g.lineTo(20, 50); g.lineTo(27, 40); }
      g.lineTo(27, lo); g.lineTo(69, lo); g.lineTo(69, 40);
      if (ls) { g.lineTo(77, 76); g.lineTo(88, 74); g.lineTo(82, 26); } else { g.lineTo(76, 50); g.lineTo(88, 44); g.lineTo(82, 26); }
      g.lineTo(70, 18); g.lineTo(58, 12); g.quadraticCurveTo(48, 18, 38, 12); g.closePath(); g.fill(); g.stroke();
      if (F.puff) { g.strokeStyle = D; g.lineWidth = 1.6; [30, 44, 58, 72].forEach((y) => { g.beginPath(); g.moveTo(28, y); g.lineTo(68, y); g.stroke(); }); }
      if (F.stripe) { g.strokeStyle = '#ffffff'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(16, 28); g.lineTo(10, 72); g.moveTo(80, 28); g.lineTo(86, 72); g.stroke(); }
      if (F.col === 'lapel') {
        g.fillStyle = F.in || '#f2f2ee'; g.beginPath(); g.moveTo(39, 13); g.lineTo(48, 40); g.lineTo(57, 13); g.quadraticCurveTo(48, 18, 39, 13); g.fill();
        if (F.tie) { g.fillStyle = F.tie; g.beginPath(); g.moveTo(46, 18); g.lineTo(50, 18); g.lineTo(51, 34); g.lineTo(48, 38); g.lineTo(45, 34); g.fill(); }
        if (F.bow) { g.fillStyle = F.bow; g.beginPath(); g.moveTo(42, 16); g.lineTo(48, 19); g.lineTo(54, 16); g.lineTo(54, 23); g.lineTo(48, 20); g.lineTo(42, 23); g.fill(); }
        g.strokeStyle = D; g.lineWidth = 2; g.beginPath(); g.moveTo(39, 13); g.lineTo(44, 30); g.lineTo(48, 40); g.moveTo(57, 13); g.lineTo(52, 30); g.lineTo(48, 40); g.stroke();
        g.fillStyle = D; ell(g, 48, 52, 1.8, 1.8); ell(g, 48, 62, 1.8, 1.8);
      } else if (F.col === 'hood') { g.fillStyle = D; g.beginPath(); g.moveTo(36, 13); g.quadraticCurveTo(48, 30, 60, 13); g.quadraticCurveTo(48, 6, 36, 13); g.fill(); g.strokeStyle = Lt; g.lineWidth = 1.5; g.beginPath(); g.moveTo(45, 22); g.lineTo(45, 34); g.moveTo(51, 22); g.lineTo(51, 34); g.stroke(); }
      else if (F.col === 'shirt' || F.col === 'polo') { g.fillStyle = F.in || Lt; g.beginPath(); g.moveTo(38, 12); g.lineTo(46, 22); g.lineTo(40, 24); g.closePath(); g.moveTo(58, 12); g.lineTo(50, 22); g.lineTo(56, 24); g.closePath(); g.fill(); g.strokeStyle = D; g.lineWidth = 1.4; g.beginPath(); g.moveTo(48, 18); g.lineTo(48, F.col === 'polo' ? 32 : lo); g.stroke(); }
      else if (F.col === 'turtle') { g.fillStyle = D; g.fillRect(39, 6, 18, 10); }
      else if (F.col === 'rib') { g.strokeStyle = Lt; g.lineWidth = 1.6; g.beginPath(); g.moveTo(48, 16); g.lineTo(48, lo); g.stroke(); g.fillStyle = D; g.fillRect(27, lo - 6, 42, 6); }
      else { g.strokeStyle = D; g.lineWidth = 3; g.beginPath(); g.moveTo(39, 13); g.quadraticCurveTo(48, 21, 57, 13); g.stroke(); }
      if (F.tex === 'graphic') { g.fillStyle = Lt; ell(g, 48, 48, 10, 10); }
      if (F.tex === 'floral') { g.fillStyle = Lt; [[38, 40], [56, 52], [42, 66], [60, 74], [34, 78]].forEach(([x, y]) => ell(g, x, y, 4, 4)); }
    });
  }

  // ----- gardırop arayüzü (terzi: satın al / dene / giy; ev: yalnız sahip olunanlar, ücretsiz) -----
  // hooks: { preview(over), done(saved), tok(cb) (yalnız terzi: ziyaret başına 1 token), say(msg, type) }
  function wardOpen(mode, hooks) {
    // Vitrin'den alınan kıyafet ve aksesuarlar da gardıropta (eski alımlar dahil)
    try { if (typeof Mall !== 'undefined' && Mall.syncWard) Mall.syncWard(Game.p); } catch (e) { /* yok */ }
    const w = WD(Game.p);
    const st = { mode, cat: mode === 'home' ? 'own' : 'formal', sel: w.wear ? w.wear.o : null, paid: false, hooks: hooks || {} };
    st.o = { wear: cleanWear(w.wear), acc: cleanAcc(w.acc) };
    st.d = JSON.parse(JSON.stringify(st.o));
    return st;
  }
  function wardHTML(st) {
    const p = Game.p, w = WD(p), own = (k) => !!w.own[k], home = st.mode === 'home';
    const worn = (k) => (OUT[k] ? !!(st.d.wear && st.d.wear.o === k) : !!st.d.acc[k]);
    const colOf = (k) => (worn(k) ? (OUT[k] ? st.d.wear.c : st.d.acc[k]) : OUT[k] ? (w.wear && w.wear.o === k ? w.wear.c : itemCols(k)[0]) : (w.acc[k] || itemCols(k)[0]));
    const cats = home ? [['own', 'Kıyafetlerim'], ['acc', 'Aksesuar']] : WCATS;
    let keys;
    if (st.cat === 'acc') keys = Object.keys(ACCS).filter((k) => !home || own(k));
    else if (st.cat === 'own') keys = Object.keys(OUT).filter(own);
    else keys = Object.keys(OUT).filter((k) => OUT[k][2] === st.cat);
    const cards = keys.map((k) => {
      const on = worn(k), have = own(k);
      return `<button type="button" class="p3-card p3-wc${on ? ' on' : ''}${st.sel === k ? ' sel' : ''}" data-wd="${on ? 'sel' : 'on'}:${k}" aria-pressed="${on}"><img src="${wearIcon(k, colOf(k))}" alt=""><span>${esc(T2(itemName(k)))}</span><small class="${have ? 'own' : ''}">${have ? '✓ ' + esc(T2('Sende var')) : esc(money(itemPrice(k)))}</small></button>`;
    }).join('');
    const body = cards ? `<div class="p3-grid p3-wg">${cards}</div>` : `<p class="p3-note">${esc(T2(home ? 'Gardırobun boş. Terziden kıyafet ve aksesuar alabilirsin.' : 'Bu bölümde ürün yok.'))}</p>`;
    // seçili ürün: renk seçimi, çıkar / giy / satın al
    const sk = st.sel && keys.indexOf(st.sel) >= 0 ? st.sel : null;
    let panel = '';
    if (sk) {
      const on = worn(sk), have = own(sk), pr = itemPrice(sk), col = colOf(sk);
      panel = `<div class="p3-selp"><div class="p3-selh"><b>${esc(T2(itemName(sk)))}</b>`
        + (on ? `<button type="button" class="h3-btn ghost" data-wd="off:${sk}">${esc(T2('Çıkar'))}</button>` : `<button type="button" class="h3-btn ghost" data-wd="on:${sk}">${esc(T2(have ? 'Giy' : 'Dene'))}</button>`)
        + (!have && !home ? `<button type="button" class="h3-btn" data-wd="buy:${sk}" ${p.money < pr ? 'disabled' : ''}>${esc(T2('Satın al'))} · ${esc(money(pr))}</button>` : '') + '</div>'
        + (on ? `<div class="p3-sws sm">${itemCols(sk).map((c) => `<button type="button" class="p3-swc${c === col ? ' on' : ''}" style="--c:${c}" data-wd="col:${sk}:${c}" aria-label="${c}"></button>`).join('')}</div>` : '') + '</div>';
    }
    const changed = !sameJ(st.d, st.o);
    const unowned = (st.d.wear && !own(st.d.wear.o)) || Object.keys(st.d.acc).some((k) => !own(k));
    const note = unowned ? T2('Denediğin ürünleri kaydetmek için önce satın al.') : home ? T2('Evde kıyafet değiştirmek ücretsiz.') : st.paid ? T2('Bu ziyaretin tokeni ödendi: dilediğin kadar alışveriş yap.') : T2('İlk alışverişte ya da kayıtta bu ziyaret için 1 ⭐ Yıldız Token harcanır.');
    const tabs = cats.map(([k, n]) => [k, n]);
    return `<div class="p3-ui p3x">${home ? `<div class="p3-uh"><b>👔 ${esc(T2('Gardırop'))}</b></div>` : `<div class="p3-uh"><b>🧵 ${esc(T2('Terzi'))}</b><small>${esc(T2('Bakiye'))}: ${esc(money(p.money))}</small></div>`}
      <div class="p3-seg" role="tablist">${tabs.map(([k, n]) => `<button type="button" role="tab" aria-selected="${st.cat === k}" class="${st.cat === k ? 'on' : ''}" data-wd="cat:${k}">${esc(T2(n))}</button>`).join('')}<button type="button" class="p3-kit${st.d.wear ? '' : ' on'}" data-wd="kit" aria-pressed="${!st.d.wear}">⚽ ${esc(T2('Kulüp kıyafeti'))}</button></div>
      <div class="p3-body" data-keep="w-${st.cat}">${body}</div>
      <div class="p3-foot">${panel}<div class="p3-sum"><span class="p3-hint${unowned ? ' bad' : ''}">${esc(note)}</span></div>
      <div class="h3-tools"><button type="button" class="h3-btn ghost" data-wd="cancel">${esc(T2('Vazgeç'))}</button><button type="button" class="h3-btn" data-wd="save" ${!changed || unowned ? 'disabled' : ''}>${esc(T2('Kaydet'))}</button></div></div></div>`;
  }
  // bir düğme: true dönerse arayüz yeniden çizilmeli
  function wardClick(st, v) {
    const p = Game.p, w = WD(p), H = st.hooks, prev = () => { if (H.preview) H.preview({ wear: st.d.wear, acc: st.d.acc }); };
    const [cmd, k, c] = String(v || '').split(':');
    if (cmd === 'cat') { st.cat = k; return true; }
    if (cmd === 'sel') { if (!(OUT[k] || ACCS[k])) return false; st.sel = k; return true; }
    if (cmd === 'kit') { st.d.wear = null; prev(); return true; }
    if (cmd === 'on' || cmd === 'col') {
      if (st.mode === 'home' && !w.own[k]) return false;
      const cols = itemCols(k), cc = cmd === 'col' && cols.indexOf(c) >= 0 ? c : (OUT[k] ? (w.wear && w.wear.o === k ? w.wear.c : cols[0]) : (w.acc[k] || cols[0]));
      if (OUT[k]) st.d.wear = { o: k, c: cc };
      else if (ACCS[k]) { const g = ACC_GROUP[k]; if (g) Object.keys(st.d.acc).forEach((x) => { if (ACC_GROUP[x] === g && x !== k) delete st.d.acc[x]; }); st.d.acc[k] = cc; }
      st.sel = k; prev(); return true;
    }
    if (cmd === 'off') { if (OUT[k]) st.d.wear = null; else delete st.d.acc[k]; prev(); return true; }
    if (cmd === 'buy') {
      if (st.mode === 'home' || w.own[k] || !(OUT[k] || ACCS[k])) return false;
      const pr = itemPrice(k);
      if (p.money < pr) { if (H.say) H.say('Yeterli paran yok', 'bad'); return false; }
      const go = () => {
        if (w.own[k] || p.money < pr) return;
        p.money -= pr; w.own[k] = 1;
        try { if (typeof StarLife !== 'undefined' && StarLife.ledger) StarLife.ledger(T2('Terzi'), -pr, T2(itemName(k))); } catch (e) { /* yok */ }
        const tried = OUT[k] ? !!(st.d.wear && st.d.wear.o === k) : !!st.d.acc[k];
        if (!tried) wardClick(st, 'on:' + k); // denenmekteyse seçilen renk korunur
        Game.save();
        if (H.say) H.say(`${T2(itemName(k))}: ${T2('gardırobuna eklendi')} · -${money(pr)}`, 'good');
        if (H.redraw) H.redraw();
      };
      if (H.tok && !st.paid) H.tok(() => { st.paid = true; go(); }); else go();
      return true;
    }
    if (cmd === 'save') {
      const ownAll = (!st.d.wear || w.own[st.d.wear.o]) && Object.keys(st.d.acc).every((x) => w.own[x]);
      if (!ownAll || sameJ(st.d, st.o)) return false;
      const go = () => {
        w.wear = cleanWear(st.d.wear); w.acc = cleanAcc(st.d.acc); st.o = JSON.parse(JSON.stringify(st.d));
        Game.save();
        if (H.say) H.say('Yeni kıyafetin hazır', 'good');
        if (H.done) H.done(true);
      };
      if (H.tok && !st.paid) H.tok(() => { st.paid = true; go(); }); else go();
      return true;
    }
    if (cmd === 'cancel') { if (H.done) H.done(false); return true; }
    return false;
  }
  // ---------- mekân tanımları ----------
  // it: { m, x, y, r, lib:'H'|'P', walk, col, id }   npc: { id, kind/look, x, y, face, pose, on:'itemId', seat }
  // act: { id, t, d, ic, at:'itemId'|'npc:id'|[x,y], seat, pose, face, with:[kinds], cost, ok(), run(res) }
  const DEFS = {
    rest: {
      k: 'rest', mk: 'food', n: 'Restoran', sub: 'Akşam yemeği zamanı', W: 10, D: 8, night: true,
      floor: ['wood', '#6b4630'], wall: '#e7d6bf', wain: '#5a3a28', spawn: [8, 7],
      win: [['x', 3.1, 1.6], ['x', 6.1, 1.6], ['z', 4.4, 1.2]],
      items: [
        { id: 'plantA', m: 'rplant', x: 0, y: 0 }, { id: 'pass', m: 'rpass', x: 1, y: 1 }, { id: 'plantB', m: 'rplant', x: 4, y: 0 },
        { id: 'shelf', m: 'rshelf', x: 6, y: 0 }, { id: 'bar', m: 'rbar', x: 6, y: 2 }, { id: 'plantC', m: 'rplant', x: 9, y: 0 },
        { id: 'booth1', m: 'rbooth', x: 0, y: 3, r: 1 }, { id: 'booth2', m: 'rbooth', x: 0, y: 6, r: 1 },
        { id: 't2', m: 'rtable2', x: 3, y: 4 }, { id: 't2b', m: 'rtable2', x: 3, y: 7, r: 1 },
        { id: 't4', m: 'rtable4', x: 5, y: 4 }, { id: 't4b', m: 'rtable4', x: 8, y: 4 },
        { id: 'host', m: 'rhost', x: 9, y: 7 }, { id: 'plantD', m: 'rplant', x: 9, y: 2 },
      ],
      npcs: [
        { id: 'chef', look: { skin: '#e0ac7e', hair: '#1d140e', style: 'buzz' }, opts: { outfit: 'apron', shirt: '#ffffff' }, x: 2, y: 0, face: 0, pose: 'cook' },
        { id: 'bartender', seed: 3, opts: { outfit: 'waiter' }, x: 7, y: 1, face: 0, pose: 'idle' },
        { id: 'waiter', seed: 9, female: true, opts: { outfit: 'waiter' }, x: 8, y: 6, face: -2.4, pose: 'idle' },
        { id: 'd1', seed: 21, on: 't4b', seat: 0, pose: 'eat' }, { id: 'd2', seed: 22, female: true, on: 't4b', seat: 2, pose: 'eat' },
        { id: 'd3', seed: 31, female: true, on: 'booth2', seat: 0, pose: 'sittalk' }, { id: 'd4', seed: 32, on: 'booth2', seat: 1, pose: 'eat' },
      ],
      acts: [
        { id: 'date', t: 'Sevgilinle akşam yemeği', ic: '🕯️', at: 't2', seat: 0, pose: 'eat', with: [['gf', 1]], ok: () => !!gf(), usd: 90, wk: 0.05, d: () => 'İlişki +5 · Moral +4',
          run: (r) => { const g = gf(); g.rel = Math.min(100, (g.rel || 0) + 5); r.push(`${T2('İlişki')} +5`); r.mo(4); if (Math.random() < 0.4 && typeof Social !== 'undefined') Social.post('couple', `${g.name} ile güzel bir akşam.`, 1.3); } },
        { id: 'team', t: 'Takım arkadaşlarınla yemek', ic: '🍝', at: 't4', seat: 0, pose: 'eat', with: [['mate', 1], ['mate', 2], ['mate', 3]], ok: pro, usd: 140, wk: 0.06, d: () => 'Takım +3 · Moral +3',
          run: (r) => { Player.addRel(Game.p, 'team', 3); r.push(`${T2('Takım')} +3`); r.mo(3); } },
        { id: 'fam', t: 'Ailenle yemek', ic: '👨‍👩‍👦', at: 't4', seat: 1, pose: 'eat', with: [['mom', 3], ['dad', 0]], usd: 110, wk: 0.05, d: () => 'Aile +4 · Moral +2',
          run: (r) => { r.fam(4); r.mo(2); } },
        { id: 'chef', t: 'Şefin sağlıklı menüsü', ic: '🥗', at: 'booth1', seat: 0, pose: 'eat', usd: 45, wk: 0.02, d: () => 'Enerji +7',
          run: (r) => { r.en(7); } },
        { id: 'coffee', t: 'Barda kahve iç', ic: '☕', at: 'bar', seat: 1, pose: 'drink', seatH: 0.75, usd: 8, d: () => 'Enerji +3 · Moral +1',
          run: (r) => { r.en(3); r.mo(1); } },
      ],
    },
    beach: {
      // geniş sahil: 24×20 kare, deniz arkada (ilk 3 sıra), kıyı boyu koşu yolu, aralarda geniş yürüme alanları
      k: 'beach', mk: 'beach', n: 'Sahil', sub: 'Güneşli bir gün', W: 24, D: 20, outdoor: true, water: 3, spawn: [12, 19], zoom: 0.4,
      floor: ['sand', '#e9d3a0'],
      items: [
        { id: 'palm1', m: 'palm', x: 1, y: 6, wide: true }, { id: 'palm2', m: 'palm', x: 12, y: 6, wide: true }, { id: 'palm3', m: 'palm', x: 22, y: 8, wide: true },
        { id: 'palm4', m: 'palm', x: 2, y: 17, wide: true }, { id: 'palm5', m: 'palm', x: 21, y: 18, wide: true }, { id: 'palm6', m: 'palm', x: 9, y: 15, wide: true }, { id: 'palm7', m: 'palm', x: 16, y: 12, wide: true },
        { id: 'umb1', m: 'umbrella', x: 3, y: 6, col: '#e0663a' }, { id: 'umb2', m: 'umbrella', x: 7, y: 6, col: '#2e9bd6' },
        { id: 'umb3', m: 'umbrella', x: 14, y: 6, col: '#f2d24b' }, { id: 'umb4', m: 'umbrella', x: 18, y: 6, col: '#2fae6b' },
        { id: 'kiosk', m: 'kiosk', x: 19, y: 14 },
        { id: 'goal', m: 'bgoal', x: 2, y: 10, r: 1 }, { id: 'goal2', m: 'bgoal', x: 11, y: 10, r: 3 },
        { id: 'net', m: 'volley', x: 14, y: 16 },
        { id: 'guard', m: 'lifeguard', x: 22, y: 4 }, { id: 'towel', m: 'towel', x: 10, y: 6 }, { id: 'towel2', m: 'towel', x: 16, y: 9 },
        { id: 'castle', m: 'sandcastle', x: 6, y: 4 }, { id: 'rocks', m: 'rocks', x: 0, y: 3 }, { id: 'kayak', m: 'kayak', x: 15, y: 3, r: 1 },
      ],
      npcs: [
        { id: 's1', seed: 41, female: true, opts: { outfit: 'swim' }, on: 'umb2', seat: 0, pose: 'sunbathe', lie: true },
        { id: 's2', seed: 42, opts: { outfit: 'swim' }, on: 'umb2', seat: 1, pose: 'sitlook', sitLounger: true },
        { id: 's3', seed: 43, female: true, opts: { outfit: 'swim', shirt: '#9b6bff' }, on: 'umb4', seat: 1, pose: 'sunbathe', lie: true },
        { id: 'v1', seed: 51, opts: { outfit: 'swim' }, x: 15, y: 15, face: 0, pose: 'cheer' },
        { id: 'v2', seed: 52, female: true, opts: { outfit: 'swim' }, x: 15, y: 17, face: Math.PI, pose: 'idle' },
        { id: 'f1', seed: 81, opts: { outfit: 'swim', shirt: '#e0663a' }, x: 7, y: 11, face: -1.6, pose: 'kick' },
        { id: 'f2', seed: 82, opts: { outfit: 'swim', shirt: '#2e6fd0' }, x: 9, y: 10, face: 1.6, pose: 'idle' },
        { id: 'lg', seed: 61, opts: { outfit: 'swim', shirt: '#d63a2f' }, x: 21, y: 5, face: -0.6, pose: 'idle' },
        { id: 'k1', seed: 71, female: true, opts: { outfit: 'casual' }, x: 20, y: 16, face: Math.PI, pose: 'drink' },
      ],
      acts: [
        { id: 'run', t: 'Sahilde koş', ic: '🏃', at: 'shore', train: 'pace', d: () => 'Hız ve kondisyon', run: (r) => { r.train('pace'); } },
        { id: 'sun', t: 'Güneşlen', ic: '😎', at: 'umb1', seat: 0, pose: 'sunbathe', lie: true, d: () => 'Enerji +5 · Moral +2', with: [['gf', 1]], run: (r) => { r.en(5); r.mo(2); const g = gf(); if (g) { g.rel = Math.min(100, (g.rel || 0) + 3); r.push(`${T2('İlişki')} +3`); } } },
        { id: 'ball', t: 'Plaj futbolu', ic: '⚽', at: 'goal', pose: 'kick', d: () => 'Moral +3', run: (r) => { r.mo(3); if (pro()) { Player.addRel(Game.p, 'team', 1); r.push(`${T2('Takım')} +1`); } } },
        { id: 'selfie', t: 'Fotoğraf çek ve paylaş', ic: '📸', at: [12, 4], face: Math.PI * 0.25, pose: 'selfie', d: () => 'Ün +0.3 · Moral +1',
          run: (r) => { try { Player.addFame(Game.p, 0.3); } catch (e) { /* yok */ } r.push(`${T2('Ün')} +0.3`); r.mo(1); if (typeof Social !== 'undefined') Social.post('daily', U.pick(['Sahilde güzel bir gün.', 'Biraz deniz, biraz güneş.', 'Dinlenme günü.']), 1.2); } },
        { id: 'juice', t: 'Meyve suyu iç', ic: '🥤', at: 'kiosk', pose: 'drink', usd: 6, d: () => 'Enerji +3', run: (r) => { r.en(3); } },
      ],
    },
    family: {
      k: 'family', mk: 'family', n: 'Ailenin evi', sub: 'Annenle babanın evi', W: 9, D: 8, spawn: [7, 7],
      floor: ['wood', '#a8754b'], wall: '#eadcbc', wain: '#8a6a45', win: [['x', 3.4, 1.6], ['z', 7.4, 1.0]],
      items: [
        { id: 'kitchen', m: 'kitchen', lib: 'H', x: 0, y: 0 }, { id: 'fridge', m: 'fridge', lib: 'H', x: 3, y: 0 }, { id: 'kidtr', m: 'kidtrophies', x: 4, y: 0 },
        { id: 'cab', m: 'cabinet', x: 5, y: 0 }, { id: 'photos', m: 'familywall', x: 7, y: 0 },
        { id: 'table', m: 'dtable6', x: 1, y: 3 }, { id: 'tv', m: 'oldtv', x: 6, y: 2 },
        { id: 'rug', m: 'rug', lib: 'H', x: 5, y: 3, walk: true, col: '#8a3b2e' },
        { id: 'coffee', m: 'coffeetable', lib: 'H', x: 6, y: 4 }, { id: 'sofa', m: 'sofa', lib: 'H', x: 5, y: 6, r: 2, col: '#7a6a4e' },
        { id: 'arm', m: 'armchair', lib: 'H', x: 8, y: 4, r: 3, col: '#6b4a3a' }, { id: 'radio', m: 'radio', x: 8, y: 5 },
        { id: 'fire', m: 'fireplace', lib: 'H', x: 0, y: 6, r: 1 }, { id: 'lamp', m: 'lamp', lib: 'H', x: 4, y: 6 },
        { id: 'plant', m: 'plant', lib: 'H', x: 4, y: 7 }, { id: 'coat', m: 'coatrack', x: 8, y: 7 },
      ],
      npcs: [
        { id: 'mom', kind: 'mom', x: 1, y: 1, face: Math.PI, pose: 'cook' },
        { id: 'dad', kind: 'dad', on: 'arm', seat: 0, pose: 'sit' },
      ],
      acts: [
        { id: 'talk', t: 'Annenle sohbet et', ic: '💬', at: 'npc:mom', pose: 'talk', d: () => 'Aile +3 · Moral +2', run: (r) => { r.fam(3); r.mo(2); } },
        { id: 'tv', t: 'Babanla maç izle', ic: '📺', at: 'sofa', seat: 0, pose: 'sit', d: () => 'Aile +3 · Moral +2', run: (r) => { r.fam(3); r.mo(2); } },
        { id: 'meal', t: 'Ev yemeği', ic: '🍲', at: 'table', seat: 0, pose: 'eat', with: [['mom', 1], ['dad', 2]], d: () => 'Enerji +6 · Aile +2', run: (r) => { r.en(6); r.fam(2); } },
        { id: 'trophy', t: 'Çocukluk kupalarına bak', ic: '🏅', at: 'kidtr', pose: 'look', d: () => 'Moral +3', run: (r) => { r.mo(3); } },
        { id: 'gift', t: 'Ailene harçlık ver', ic: '💝', at: 'npc:dad', pose: 'talk', ok: () => adult() && pro(), usd: 150, wk: 0.25, d: () => 'Aile +5 · Moral +2', run: (r) => { r.fam(5); r.mo(2); } },
      ],
    },
    train: {
      // kulübün antrenman sahası: yarı saha, kale, koniler, merdiven, baraj mankenleri
      k: 'train', mk: 'train', n: 'Antrenman tesisi', sub: 'Antrenman günü', W: 22, D: 16, outdoor: true, grass: true, outfit: 'kit', spawn: [15, 15], zoom: 0.5,
      items: [
        { id: 'goal', m: 'tgoal', x: 9, y: 0 }, { id: 'wall', m: 'mannequins', x: 10, y: 5 }, { id: 'balls', m: 'ballcart', x: 14, y: 4 },
        { id: 'cones', m: 'cones', x: 3, y: 6 }, { id: 'ladder', m: 'ladder', x: 6, y: 6 }, { id: 'sled', m: 'sled', x: 17, y: 7 },
        { id: 'bench', m: 'tbench', x: 9, y: 14, r: 2 }, { id: 'board', m: 'tboard', x: 13, y: 13 }, { id: 'water', m: 'wateresk', x: 7, y: 14 },
        { id: 'fl1', m: 'floodlight', x: 0, y: 0 }, { id: 'fl2', m: 'floodlight', x: 21, y: 0 }, { id: 'fl3', m: 'floodlight', x: 0, y: 15 }, { id: 'fl4', m: 'floodlight', x: 21, y: 15 },
      ],
      npcs: [
        { id: 'coach', kind: 'coach', x: 12, y: 12, face: Math.PI, pose: 'talk' },
        { id: 'gk', seed: 91, opts: { outfit: 'kit', shirt: '#f2d24b', number: 1 }, x: 11, y: 1, face: 0, pose: 'idle' },
        { id: 'm1', kind: 'matekit', seed: 92, x: 8, y: 7, face: Math.PI * 0.9, pose: 'kick' },
        { id: 'm2', kind: 'matekit', seed: 93, x: 4, y: 9, face: 0.3, pose: 'run' },
        { id: 'm3', kind: 'matekit', seed: 94, x: 18, y: 10, face: -2.2, pose: 'idle' },
      ],
      acts: [
        { id: 'shoot', t: 'Şut antrenmanı', ic: '🎯', at: [11, 6], face: Math.PI, pose: 'kick', train: 'shooting', d: () => 'Şut antrenmanı', run: (r) => { r.train('shooting'); } },
        { id: 'fk', t: 'Serbest vuruş çalış', ic: '🧱', at: [11, 8], face: Math.PI, pose: 'kick', train: 'technique', d: () => 'Teknik antrenmanı', run: (r) => { r.train('technique'); } },
        { id: 'drib', t: 'Koni slalomu', ic: '🔶', at: 'cones', pose: 'run', train: 'dribbling', d: () => 'Top sürme antrenmanı', run: (r) => { r.train('dribbling'); } },
        { id: 'agil', t: 'Çeviklik merdiveni', ic: '🪜', at: 'ladder', pose: 'run', train: 'pace', d: () => 'Hız antrenmanı', run: (r) => { r.train('pace'); } },
        { id: 'sled', t: 'Kuvvet kızağı', ic: '🏋️', at: 'sled', pose: 'run', train: 'physical', d: () => 'Fizik antrenmanı', run: (r) => { r.train('physical'); } },
        { id: 'coach', t: 'Hocayla görüş', ic: '🗣️', at: 'npc:coach', pose: 'talk', ok: pro, d: () => 'Hocanla ilişki +3', run: (r) => { Player.addRel(Game.p, 'coach', 3); r.push(`${T2('Hoca')} +3`); } },
      ],
    },
    physio: {
      // toparlanma merkezi: masaj, buz banyosu, kriyoterapi, rehabilitasyon, sakatlık tedavisi
      k: 'physio', mk: 'physio', n: 'Fizyoterapi merkezi', sub: 'Toparlanma ve tedavi', W: 10, D: 8, spawn: [5, 7],
      floor: ['tile', '#e3ecef', 'rgba(110,140,150,.35)'], wall: '#eef3f5', wain: '#7fb3bf', win: [['x', 4.6, 1.4], ['z', 6.2, 1.2]],
      items: [
        { id: 'rack', m: 'foamrack', x: 0, y: 0 }, { id: 'skel', m: 'skeleton', x: 2, y: 0 }, { id: 'cryo', m: 'cryo', x: 3, y: 0 },
        { id: 'tub', m: 'icetub', x: 5, y: 0 }, { id: 'pool', m: 'hydropool', x: 7, y: 0 },
        { id: 'bed1', m: 'treatbed', x: 1, y: 3 }, { id: 'bed2', m: 'treatbed', x: 3, y: 3 }, { id: 'mass', m: 'massage', x: 5, y: 3 },
        { id: 'bike1', m: 'rehabbike', x: 8, y: 4 }, { id: 'bike2', m: 'rehabbike', x: 9, y: 4 },
        { id: 'desk', m: 'physiodesk', x: 1, y: 7, r: 2 }, { id: 'plant', m: 'plant', lib: 'H', x: 9, y: 7 },
      ],
      npcs: [
        { id: 'physio', seed: 101, female: true, opts: { outfit: 'shirt', shirt: '#ffffff', pants: '#2b6f7a' }, x: 6, y: 4, face: -Math.PI / 2, pose: 'idle' },
        { id: 'doc', seed: 102, opts: { outfit: 'shirt', shirt: '#dfeff3', glasses: true }, on: 'desk', seat: 0, pose: 'sittalk' },
        { id: 'pat', kind: 'matekit', seed: 103, on: 'bike2', seat: 0, pose: 'sit' },
      ],
      acts: [
        { id: 'massage', t: 'Spor masajı', ic: '💆', at: 'mass', seat: 0, pose: 'lie', lie: true, usd: 40, wk: 0.02, d: () => 'Enerji +8', run: (r) => { r.en(8); } },
        { id: 'ice', t: 'Buz banyosu', ic: '🧊', at: 'tub', seat: 0, pose: 'sit', d: () => 'Enerji +6', run: (r) => { r.en(6); } },
        { id: 'cryo', t: 'Kriyoterapi', ic: '❄️', at: 'cryo', pose: 'cold', usd: 60, wk: 0.03, d: () => 'Enerji +5 · Moral +1', run: (r) => { r.en(5); r.mo(1); } },
        { id: 'rehab', t: 'Rehabilitasyon bisikleti', ic: '🚴', at: 'bike1', seat: 0, pose: 'sit', train: 'stamina', d: () => 'Dayanıklılık antrenmanı', run: (r) => { r.train('stamina'); } },
        { id: 'treat', t: 'Sakatlık tedavisi', ic: '🩺', at: 'bed1', seat: 0, pose: 'lie', lie: true, ok: () => (Game.p.injuryWeeks || 0) > 0, usd: 200, wk: 0.2, d: () => 'Sakatlık süresi -1 hafta',
          run: (r) => { const p = Game.p; p.injuryWeeks = Math.max(0, (p.injuryWeeks || 0) - 1); r.push(`${T2('Sakatlık')} -1 ${T2('hafta')}`); } },
      ],
    },
    agent: {
      // menajer ofisi: görüşme, sözleşme, sponsorlar, reklam çekimi
      k: 'agent', mk: 'agent', n: 'Menajer ofisi', sub: 'Kariyerini konuş', W: 9, D: 7, spawn: [7, 6],
      floor: ['carpet', '#5b4a3d'], wall: '#d9d2c5', wain: '#3b2a20',
      items: [
        { id: 'shelf', m: 'shelfwall', x: 0, y: 0 }, { id: 'window', m: 'citywindow', x: 3, y: 0 }, { id: 'plantA', m: 'plant2', x: 6, y: 0 }, { id: 'cooler', m: 'watercooler', x: 8, y: 0 },
        { id: 'desk', m: 'execdesk', x: 3, y: 2 }, { id: 'v1', m: 'visitchair', x: 3, y: 4, r: 2 }, { id: 'v2', m: 'visitchair', x: 5, y: 4, r: 2 },
        { id: 'sofa', m: 'leathersofa', x: 0, y: 4, r: 1 }, { id: 'glass', m: 'glasstable', x: 1, y: 4 }, { id: 'box', m: 'contractbox', x: 8, y: 3 }, { id: 'plantB', m: 'plant2', x: 8, y: 6 },
      ],
      npcs: [
        { id: 'agent', seed: 111, opts: { outfit: 'shirt', shirt: '#2a2f3a', pants: '#1d2028' }, on: 'desk', seat: 0, pose: 'sittalk' },
      ],
      acts: [
        { id: 'talk', t: 'Menajerinle görüş', ic: '🤝', at: 'v1', seat: 0, pose: 'sittalk', ok: () => !!life().manager, d: () => 'Moral +3 · Ün +0.2',
          run: (r) => { r.mo(3); try { Player.addFame(Game.p, 0.2); } catch (e) { /* yok */ } r.push(`${T2('Ün')} +0.2`); } },
        { id: 'ad', t: 'Reklam çekimi', ic: '🎬', at: [6, 5], face: Math.PI * 0.25, pose: 'selfie', ok: () => !!life().manager && pro() && (Game.p.fame || 0) >= 15, d: () => 'Para · Ün +0.4 · Enerji -6',
          run: (r) => { const p = Game.p; let g = Home3D.priceOf(500); try { g = Math.max(g, Math.round(Game.weeklyIncome() * 0.4)); } catch (e) { /* yok */ } p.money += g; r.push(`+${money(g)}`); try { Player.addFame(p, 0.4); } catch (e) { /* yok */ } r.push(`${T2('Ün')} +0.4`); Player.addEnergy(p, -6); r.push(`${T2('Enerji')} -6`); } },
        { id: 'contract', t: 'Sözleşmeni incele', ic: '📄', at: 'v2', pose: 'read', ok: () => pro() && typeof Contract !== 'undefined', open: () => Contract.open(), d: () => 'Sözleşmem ekranını açar' },
        { id: 'offers', t: 'Sponsor tekliflerine bak', ic: '💼', at: 'box', pose: 'read', ok: () => !!life().manager, open: () => Phone.show('agent'), d: () => 'Menajer uygulamasını açar' },
        { id: 'find', t: 'Menajer bul', ic: '🔎', at: 'v1', pose: 'shake', ok: () => !life().manager, open: () => Phone.show('agent'), d: () => 'Menajer uygulamasını açar' },
      ],
    },
    stadium: {
      // stadyumun içi: soyunma odası (sol), oyuncu tüneli (orta), kupa müzesi (sağ)
      k: 'stadium', mk: 'stadium', n: 'Stadyum', sub: 'Soyunma odası ve kupa müzesi', W: 14, D: 10, spawn: [12, 9],
      deny: () => (Game.inStreet() ? 'Önce bir kulübe katılmalısın' : null),
      floor: ['marble', '#e6e2da'], wall: '#e9e4da', wain: '#3a3f4a', win: [],
      zones: [{ x: 0, y: 0, w: 7, d: 10, floor: ['rubber', '#2c3038'] }],
      items: [
        { id: 'lock1', m: 'lockers', x: 0, y: 0, club: true }, { id: 'lock2', m: 'lockers', x: 3, y: 0, club: true }, { id: 'tunnel', m: 'tunnel', x: 7, y: 0 },
        { id: 'case1', m: 'showcase', x: 10, y: 0 }, { id: 'shirt', m: 'shirtframe', x: 12, y: 0 }, { id: 'photos', m: 'photowall', x: 0, y: 6, r: 1 },
        { id: 'bench1', m: 'lbench', x: 0, y: 2 }, { id: 'bench2', m: 'lbench', x: 3, y: 2 }, { id: 'tact', m: 'tactwall', x: 0, y: 4, r: 1 },
        { id: 'cup', m: 'bigcup', x: 11, y: 4 }, { id: 'bed', m: 'treatbed', x: 4, y: 7, r: 1 },
      ],
      npcs: [
        { id: 'tm1', kind: 'matekit', seed: 201, on: 'bench1', seat: 0, pose: 'sit' }, { id: 'tm2', kind: 'matekit', seed: 202, on: 'bench2', seat: 2, pose: 'sittalk' },
        { id: 'coach', kind: 'coach', x: 2, y: 5, face: -Math.PI / 2, pose: 'talk' },
        { id: 'fan', seed: 203, opts: { outfit: 'casual' }, x: 10, y: 3, face: Math.PI * 0.85, pose: 'idle' },
      ],
      acts: [
        { id: 'prep', t: 'Soyunma odasında hazırlan', ic: '👕', at: 'bench1', seat: 1, pose: 'sit', ok: pro, d: () => 'Moral +3 · Takım +2', run: (r) => { r.mo(3); Player.addRel(Game.p, 'team', 2); r.push(`${T2('Takım')} +2`); } },
        { id: 'tact', t: 'Taktik tahtasını incele', ic: '📋', at: 'tact', pose: 'think', ok: pro, d: () => 'Hocanla ilişki +2', run: (r) => { Player.addRel(Game.p, 'coach', 2); r.push(`${T2('Hoca')} +2`); } },
        { id: 'tunnel', t: 'Tünelden sahaya bak', ic: '🏟️', at: [8, 1], face: Math.PI, pose: 'look', d: () => 'Moral +4', run: (r) => { r.mo(4); } },
        { id: 'museum', t: 'Kupa müzesini gez', ic: '🏆', at: 'cup', pose: 'look', d: () => 'Moral +3', run: (r) => { r.mo(3); const n = (Game.p.trophies || []).length; r.push(`${T2('Kupaların')}: ${n}`); } },
        { id: 'sign', t: 'Taraftarlara imza dağıt', ic: '✍️', at: 'npc:fan', pose: 'sign', ok: pro, d: () => 'Taraftar +3 · Ün +0.3', run: (r) => { Player.addRel(Game.p, 'fans', 3); r.push(`${T2('Taraftar')} +3`); try { Player.addFame(Game.p, 0.3); } catch (e) { /* yok */ } r.push(`${T2('Ün')} +0.3`); } },
      ],
    },
    mall: {
      // alışveriş merkezi: vitrinler, fıskiye, banklar, kahve büfesi
      k: 'mall', mk: 'mall', n: 'Alışveriş merkezi', sub: 'Vitrinler ve kafeler', W: 16, D: 12, spawn: [8, 11],
      floor: ['marble', '#ebe7df'], wall: '#f1eee8', wain: '#c9c1b2', win: [],
      items: [
        { id: 'f1', m: 'storefront', x: 0, y: 0, kind: 'fashion' }, { id: 'f2', m: 'storefront', x: 3, y: 0, kind: 'tech' }, { id: 'f3', m: 'storefront', x: 6, y: 0, kind: 'shoes' },
        { id: 'f4', m: 'storefront', x: 9, y: 0, kind: 'jewel' }, { id: 'esc', m: 'escalator', x: 13, y: 0 }, { id: 'f5', m: 'storefront', x: 0, y: 4, r: 1, kind: 'shoes' },
        { id: 'fount', m: 'fountain', x: 7, y: 5 }, { id: 'b1', m: 'mbench', x: 4, y: 8 }, { id: 'b2', m: 'mbench', x: 10, y: 8 },
        { id: 'p1', m: 'planter', x: 4, y: 4 }, { id: 'p2', m: 'planter', x: 11, y: 4 }, { id: 'kiosk', m: 'mkiosk', x: 13, y: 9 }, { id: 'dir', m: 'directory', x: 14, y: 5 },
      ],
      npcs: [
        { id: 's1', seed: 301, female: true, opts: { outfit: 'dress' }, x: 5, y: 2, face: Math.PI, pose: 'idle' },
        { id: 's2', seed: 302, opts: { outfit: 'casual' }, x: 10, y: 2, face: Math.PI, pose: 'talk' },
        { id: 's3', seed: 303, female: true, opts: { outfit: 'casual' }, on: 'b2', seat: 0, pose: 'sittalk' },
        { id: 'bar', seed: 304, opts: { outfit: 'apron', shirt: '#2fae6b' }, x: 14, y: 9, face: -Math.PI / 2, pose: 'idle' },
      ],
      acts: [
        { id: 'shop', t: 'Mağazalarda alışveriş', ic: '🛍️', at: 'f1', pose: 'browse', open: () => Phone.show('shop'), d: () => 'Alışveriş uygulamasını açar' },
        { id: 'sport', t: 'Spor mağazası', ic: '👟', at: 'f3', pose: 'browse', open: () => Phone.show('sport'), d: () => 'Spor Mağazası uygulamasını açar' },
        { id: 'window', t: 'Vitrinleri gez', ic: '👀', at: [7, 2], face: Math.PI, pose: 'browse', d: () => 'Moral +2', run: (r) => { r.mo(2); } },
        { id: 'coffee', t: 'Kahve molası', ic: '☕', at: 'kiosk', pose: 'drink', usd: 5, d: () => 'Enerji +3', run: (r) => { r.en(3); } },
        { id: 'fans', t: 'Taraftarlarla karşılaş', ic: '🤳', at: 'fount', pose: 'wave', ok: () => (Game.p.fame || 0) >= 10, d: () => 'Taraftar +2 · Ün +0.3', run: (r) => { Player.addRel(Game.p, 'fans', 2); r.push(`${T2('Taraftar')} +2`); try { Player.addFame(Game.p, 0.3); } catch (e) { /* yok */ } r.push(`${T2('Ün')} +0.3`); } },
      ],
    },
    cars: {
      // araba galerisi: sergilenen arabalar, satış masası
      k: 'cars', mk: 'cars', n: 'Araba galerisi', sub: 'Yeni modeller burada', W: 14, D: 10, spawn: [7, 9],
      floor: ['marble', '#dfe2e6'], wall: '#eceff2', wain: '#2b2f36', win: [['z', 5, 2.2]],
      items: [
        { id: 'tires', m: 'tirerack', x: 0, y: 0 }, { id: 'sign', m: 'carsign', x: 5, y: 0 }, { id: 'pl', m: 'planter', x: 13, y: 0 },
        { id: 'c1', m: 'showcar', x: 1, y: 2, col: '#c8322b', style: 'sport' }, { id: 'c2', m: 'showcar', x: 5, y: 4, col: '#1d1f24', style: 'suv' }, { id: 'c3', m: 'showcar', x: 9, y: 2, col: '#2e6fd0', style: 'sedan' },
        { id: 'desk', m: 'salesdesk', x: 11, y: 7, r: 2 }, { id: 'keys', m: 'keybox', x: 8, y: 7 },
      ],
      npcs: [
        { id: 'sales', seed: 401, opts: { outfit: 'shirt', shirt: '#1f2a44', pants: '#1d2028' }, on: 'desk', seat: 0, pose: 'sittalk' },
        { id: 'cust', seed: 402, female: true, opts: { outfit: 'casual' }, x: 4, y: 3, face: Math.PI / 2, pose: 'idle' },
      ],
      acts: [
        { id: 'browse', t: 'Arabalara bak', ic: '🚗', at: 'c1', pose: 'look', open: () => Phone.show('cars'), d: () => 'Araba uygulamasını açar' },
        { id: 'test', t: 'Test sürüşü', ic: '🏁', at: 'c2', pose: 'cheer', ok: adult, d: () => 'Moral +3', run: (r) => { r.mo(3); } },
        { id: 'service', t: 'Arabanı bakıma ver', ic: '🔧', at: 'desk', pose: 'shake', ok: () => hasCar(), usd: 120, wk: 0.03, d: () => 'Moral +2', run: (r) => { r.mo(2); } },
      ],
    },
    club: {
      // gece kulübü: dans pisti, DJ, bar, VIP; moral verir ama risklidir
      k: 'club', mk: 'club', n: 'Gece kulübü', sub: 'Gece hayatı · 18+', W: 12, D: 10, night: true, neon: true, spawn: [10, 9],
      deny: () => ((Game.p.age || 0) < 18 ? '18 yaşından küçükler giremez' : null),
      floor: ['tile', '#16121d', 'rgba(255,255,255,.05)'], wall: '#1b1726', wain: '#2b1f3d', win: [],
      items: [
        { id: 'floor', m: 'dancefloor', x: 4, y: 3, walk: true }, { id: 'dj', m: 'djbooth', x: 5, y: 1 }, { id: 'sp1', m: 'speakers', x: 3, y: 0 }, { id: 'sp2', m: 'speakers', x: 8, y: 0 },
        { id: 'bar', m: 'clubbar', x: 1, y: 4, r: 1 }, { id: 'vip', m: 'vipbooth', x: 9, y: 5 }, { id: 'truss', m: 'truss', x: 10, y: 0 },
      ],
      npcs: [
        { id: 'djp', seed: 501, opts: { outfit: 'casual', shirt: '#1d1f24' }, x: 6, y: 0, face: 0, pose: 'dance' },
        { id: 'd1', seed: 502, female: true, opts: { outfit: 'dress', shirt: '#e04f8a' }, x: 4, y: 4, face: 0.6, pose: 'dance' },
        { id: 'd2', seed: 503, opts: { outfit: 'shirt', shirt: '#2e6fd0' }, x: 6, y: 5, face: -2.4, pose: 'dance' },
        { id: 'd3', seed: 504, female: true, opts: { outfit: 'dress', shirt: '#9b6bff' }, x: 7, y: 3, face: 2.2, pose: 'dance' },
        { id: 'bt', seed: 505, opts: { outfit: 'waiter' }, x: 0, y: 5, face: Math.PI / 2, pose: 'idle' },
        { id: 'v1', seed: 506, female: true, opts: { outfit: 'dress', shirt: '#f2d24b' }, on: 'vip', seat: 1, pose: 'sittalk' },
      ],
      acts: [
        { id: 'dance', t: 'Dans et', ic: '💃', at: [5, 5], pose: 'dance', d: () => 'Moral +5 · Enerji -8 · Riskli', run: (r) => { r.mo(5); Player.addEnergy(Game.p, -8); r.push(`${T2('Enerji')} -8`); risk(r, 0.25); } },
        { id: 'vip', t: 'VIP masası', ic: '🍾', at: 'vip', seat: 0, pose: 'sittalk', usd: 300, wk: 0.15, d: () => 'Moral +4 · Ün +0.3 · Riskli', run: (r) => { r.mo(4); try { Player.addFame(Game.p, 0.3); } catch (e) { /* yok */ } r.push(`${T2('Ün')} +0.3`); risk(r, 0.35); } },
        { id: 'bar', t: 'Barda takıl', ic: '🍹', at: 'bar', seat: 1, pose: 'drink', seatH: 0.75, usd: 20, d: () => 'Moral +2 · Enerji -3', run: (r) => { r.mo(2); Player.addEnergy(Game.p, -3); r.push(`${T2('Enerji')} -3`); risk(r, 0.1); } },
        { id: 'gf', t: 'Sevgilinle dans et', ic: '💞', at: [6, 4], pose: 'dance', ok: () => !!gf(), d: () => 'İlişki +4 · Moral +3', run: (r) => { const g = gf(); g.rel = Math.min(100, (g.rel || 0) + 4); r.push(`${T2('İlişki')} +4`); r.mo(3); } },
      ],
    },
    school: {
      // okul: sınıf, kara tahta, sıralar; yalnız okul çağında
      k: 'school', mk: 'school', n: 'Okul', sub: 'Ders ve teneffüs', W: 11, D: 9, spawn: [9, 8],
      deny: () => (typeof School !== 'undefined' && School.on && !School.on() ? 'Okulu bitirdin' : null),
      floor: ['wood', '#c79b6a'], wall: '#f3ead8', wain: '#5f8fbf', win: [['z', 4.5, 2.4]],
      items: [
        { id: 'lockers', m: 'slockers', x: 0, y: 0 }, { id: 'board', m: 'blackboard', x: 4, y: 0 }, { id: 'poster', m: 'poster', x: 8, y: 0 }, { id: 'balls', m: 'ballbin', x: 10, y: 0 },
        { id: 'tdesk', m: 'tdesk', x: 4, y: 2 },
        { id: 'sd1', m: 'sdesk', x: 2, y: 4 }, { id: 'sd2', m: 'sdesk', x: 4, y: 4 }, { id: 'sd3', m: 'sdesk', x: 6, y: 4 }, { id: 'sd4', m: 'sdesk', x: 8, y: 4 },
        { id: 'sd5', m: 'sdesk', x: 2, y: 6 }, { id: 'sd6', m: 'sdesk', x: 4, y: 6 }, { id: 'sd7', m: 'sdesk', x: 6, y: 6 }, { id: 'sd8', m: 'sdesk', x: 8, y: 6 },
        { id: 'plant', m: 'plant', lib: 'H', x: 0, y: 8 },
      ],
      npcs: [
        { id: 'teacher', seed: 601, female: true, opts: { outfit: 'shirt', shirt: '#7a2e4a', glasses: true }, x: 7, y: 1, face: 0, pose: 'talk' },
        { id: 'k1', kind: 'kid', seed: 602, on: 'sd1', seat: 0, pose: 'sit' }, { id: 'k2', kind: 'kid', seed: 603, on: 'sd3', seat: 0, pose: 'sit' },
        { id: 'k3', kind: 'kid', seed: 604, on: 'sd6', seat: 0, pose: 'sittalk' }, { id: 'k4', kind: 'kid', seed: 605, x: 9, y: 2, face: Math.PI, pose: 'idle' },
      ],
      acts: [
        { id: 'lesson', t: 'Derse katıl', ic: '📚', at: 'sd2', seat: 0, pose: 'sit', d: () => 'Zeka +1.5 · Moral +1', run: (r) => { try { School.addIq(Game.p, 1.5); } catch (e) { /* yok */ } r.push(`${T2('Zeka')} +1.5`); r.mo(1); } },
        { id: 'hw', t: 'Ödev yap', ic: '✏️', at: 'sd7', seat: 0, pose: 'sitsign', d: () => 'Zeka +1', run: (r) => { try { School.addIq(Game.p, 1); } catch (e) { /* yok */ } r.push(`${T2('Zeka')} +1`); } },
        { id: 'yard', t: 'Teneffüste top oyna', ic: '⚽', at: 'balls', pose: 'kick', d: () => 'Moral +3', run: (r) => { r.mo(3); } },
        { id: 'friends', t: 'Arkadaşlarınla sohbet et', ic: '💬', at: 'npc:k4', pose: 'talk', d: () => 'Moral +2', run: (r) => { r.mo(2); } },
        { id: 'app', t: 'Okul uygulaması', ic: '🎒', at: 'tdesk', pose: 'phone', open: () => Phone.show('school'), d: () => 'Okul uygulamasını açar' },
      ],
    },
    airport: {
      // havalimanı terminali: check-in, kalkış tablosu, bekleme salonu, kafe
      k: 'airport', mk: 'airport', n: 'Havalimanı', sub: 'Kalkışlar ve seyahat', W: 16, D: 10, spawn: [14, 9],
      floor: ['marble', '#dfe3e8'], wall: '#eef1f4', wain: '#9aa4b2', win: [],
      items: [
        { id: 'dep', m: 'departures', x: 3, y: 0 }, { id: 'win1', m: 'planewindow', x: 6, y: 0 }, { id: 'win2', m: 'planewindow', x: 10, y: 0 }, { id: 'pl', m: 'planter', x: 15, y: 0 },
        { id: 'check', m: 'checkin', x: 1, y: 3, r: 1 },
        { id: 'g1', m: 'gateseats', x: 6, y: 3, r: 2 }, { id: 'g2', m: 'gateseats', x: 10, y: 3, r: 2 }, { id: 'g3', m: 'gateseats', x: 6, y: 6, r: 2 }, { id: 'g4', m: 'gateseats', x: 10, y: 6, r: 2 },
        { id: 'cafe', m: 'cafecart', x: 13, y: 7, r: 3 }, { id: 'lug1', m: 'luggage', x: 4, y: 7 }, { id: 'lug2', m: 'luggage', x: 9, y: 9 },
      ],
      npcs: [
        { id: 'agent', seed: 701, female: true, opts: { outfit: 'shirt', shirt: '#2b3f6b' }, x: 0, y: 4, face: Math.PI / 2, pose: 'idle' },
        { id: 't1', seed: 702, opts: { outfit: 'casual' }, on: 'g1', seat: 1, pose: 'sit' }, { id: 't2', seed: 703, female: true, opts: { outfit: 'casual' }, on: 'g2', seat: 2, pose: 'sittalk' },
        { id: 't3', seed: 704, opts: { outfit: 'shirt', shirt: '#dfe7ef' }, x: 4, y: 8, face: -0.6, pose: 'idle' },
        { id: 'fan', seed: 705, opts: { outfit: 'casual' }, x: 9, y: 8, face: 2.4, pose: 'wave' },
      ],
      acts: [
        { id: 'travel', t: 'Seyahat planla', ic: '✈️', at: 'dep', pose: 'phone', open: () => Phone.show('travel'), d: () => 'Seyahat uygulamasını açar' },
        { id: 'rest', t: 'Bekleme salonunda dinlen', ic: '💺', at: 'g3', seat: 1, pose: 'sit', d: () => 'Enerji +4', run: (r) => { r.en(4); } },
        { id: 'coffee', t: 'Kafede kahve', ic: '☕', at: 'cafe', pose: 'drink', usd: 6, d: () => 'Enerji +3', run: (r) => { r.en(3); } },
        { id: 'fans', t: 'Taraftarlarla fotoğraf', ic: '🤳', at: 'npc:fan', pose: 'selfie', ok: () => (Game.p.fame || 0) >= 10, d: () => 'Ün +0.3 · Moral +2', run: (r) => { try { Player.addFame(Game.p, 0.3); } catch (e) { /* yok */ } r.push(`${T2('Ün')} +0.3`); r.mo(2); } },
      ],
    },
    barber: {
      // berber: 3 koltuk (aynalar arkada, müşteri odaya bakar), saç yıkama, bekleme koltuğu, resepsiyon
      k: 'barber', mk: 'barber', n: 'Berber', sub: 'Saç, sakal ve bakım', W: 12, D: 9, spawn: [10, 8],
      floor: ['checker', '#e9e4da', '#2b2a2f'], wall: '#e8e1d4', wain: '#2b2f36', win: [['z', 6.5, 1.6]],
      items: [
        { id: 'plantA', m: 'plant2', x: 0, y: 0 },
        { id: 'st1', m: 'bstation', x: 1, y: 0 }, { id: 'tw1', m: 'bposter', x: 2, y: 0 }, { id: 'st2', m: 'bstation', x: 3, y: 0 }, { id: 'plantC', m: 'plant2', x: 4, y: 0 }, { id: 'st3', m: 'bstation', x: 5, y: 0 },
        { id: 'ch1', m: 'bchair', x: 1, y: 1 }, { id: 'ch2', m: 'bchair', x: 3, y: 1, col: '#1d1d20' }, { id: 'ch3', m: 'bchair', x: 5, y: 1, col: '#1d1d20' },
        { id: 'shelf', m: 'bshelf', x: 7, y: 0 }, { id: 'chart', m: 'bposter', x: 10, y: 0 }, { id: 'pole', m: 'bpole', x: 11, y: 0 },
        { id: 'wash', m: 'bwash', x: 0, y: 3, r: 1 },
        { id: 'sofa', m: 'bsofa', x: 11, y: 3, r: 3 }, { id: 'mag', m: 'glasstable', x: 10, y: 4 },
        { id: 'desk', m: 'bdesk', x: 4, y: 7 }, { id: 'plantB', m: 'plant2', x: 11, y: 7 }, { id: 'coat', m: 'coatrack', x: 0, y: 8 },
      ],
      npcs: [
        { id: 'b0', seed: 801, look: { skin: '#c68b5e', hair: '#1d140e', style: 'fade', beard: 'full' }, opts: { outfit: 'apron', shirt: '#1d1f24', pants: '#1d1f24' }, x: 0, y: 1, face: Math.PI / 2, pose: 'idle' },
        { id: 'b1', seed: 802, look: { skin: '#e0ac7e', hair: '#3a2414', style: 'slick', beard: 'short' }, opts: { outfit: 'apron', shirt: '#2b2e36', pants: '#1d1f24' }, x: 2, y: 1, face: Math.PI / 2, pose: 'cook' },
        { id: 'b2', seed: 803, look: { skin: '#9a6440', hair: '#1d140e', style: 'buzz', beard: 'goatee' }, opts: { outfit: 'apron', shirt: '#1d1f24', pants: '#1d1f24' }, x: 4, y: 1, face: Math.PI / 2, pose: 'cook' },
        { id: 'c1', seed: 804, look: { skin: '#f1c8a4', hair: '#5b3a1e', style: 'quiff' }, opts: { outfit: 'casual' }, on: 'ch2', seat: 0, pose: 'sit' },
        { id: 'c2', seed: 805, look: { skin: '#6e4428', hair: '#1d140e', style: 'curltop', beard: 'stubble' }, opts: { outfit: 'casual' }, on: 'ch3', seat: 0, pose: 'sittalk' },
        { id: 'w1', seed: 806, opts: { wear: { o: 'bomber', c: '#1d1f24' } }, on: 'sofa', seat: 1, pose: 'sit' },
        { id: 'rc', seed: 807, female: true, opts: { outfit: 'shirt', shirt: '#2b2e36' }, on: 'desk', seat: 0, pose: 'sittalk' },
      ],
      acts: [
        { id: 'cut', t: 'Saç ve sakal tıraşı', ic: '💈', at: 'ch1', seat: 0, pose: 'sit', ui: 'barber', npc: 'b0', npcPose: 'cook', d: () => 'Saç modeli, renk, sakal · Moral +3' },
        { id: 'wash', t: 'Saç yıkama ve masaj', ic: '🧴', at: 'wash', seat: 0, pose: 'sit', usd: 15, wk: 0.003, d: () => 'Enerji +2 · Moral +2', run: (r) => { r.en(2); r.mo(2); } },
        { id: 'towel', t: 'Sıcak havlu bakımı', ic: '♨️', at: 'wash', seat: 1, pose: 'sit', usd: 20, wk: 0.003, d: () => 'Moral +3', run: (r) => { r.mo(3); } },
        { id: 'chat', t: 'Berberle sohbet et', ic: '💬', at: 'npc:b1', pose: 'talk', d: () => 'Moral +2', run: (r) => { r.mo(2); } },
      ],
    },
    tailor: {
      // terzi / butik: askılar, mankenler, prova kabini, kesim masası, prova kürsüsü (üç kanatlı ayna)
      k: 'tailor', mk: 'tailor', n: 'Terzi', sub: 'Kıyafet ve aksesuar', W: 12, D: 9, spawn: [9, 8],
      floor: ['wood', '#8a6446'], wall: '#efe8dc', wain: '#4a2f1e', win: [['z', 7.5, 1.4]],
      items: [
        { id: 'plantA', m: 'plant2', x: 0, y: 0 }, { id: 'man1', m: 'mannequin', x: 1, y: 0, col: '#1f2a44' }, { id: 'man2', m: 'mannequin', x: 2, y: 0, col: '#4a3a2a' },
        { id: 'wall', m: 'suitwall', x: 3, y: 0 }, { id: 'podium', m: 'tpodium', x: 6, y: 0 }, { id: 'fit', m: 'fitting', x: 8, y: 0 }, { id: 'shoes', m: 'shoeshelf', x: 10, y: 0 },
        { id: 'rack1', m: 'crack', x: 0, y: 2, r: 1, kind: 'a' }, { id: 'rack2', m: 'crack', x: 0, y: 5, r: 1, kind: 'b' },
        { id: 'rack3', m: 'crack', x: 3, y: 3, kind: 'c' }, { id: 'rack4', m: 'crack', x: 3, y: 6, kind: 'b' },
        { id: 'table', m: 'mtable', x: 7, y: 4 }, { id: 'man3', m: 'mannequin', x: 11, y: 3, col: '#6a1a24' },
        { id: 'counter', m: 'tcounter', x: 9, y: 6 }, { id: 'plantB', m: 'plant2', x: 11, y: 8 },
      ],
      npcs: [
        { id: 'tl', seed: 811, look: { skin: '#e0ac7e', hair: '#8a8a8a', style: 'side', beard: 'mustache' }, opts: { outfit: 'waiter', glasses: true, old: true }, x: 7, y: 3, face: 0, pose: 'idle' },
        { id: 'cu1', seed: 812, look: { skin: '#c68b5e', hair: '#1d140e', style: 'pompadour' }, opts: { wear: { o: 'suit', c: '#2b2e36' } }, x: 5, y: 3, face: -Math.PI / 2, pose: 'idle' },
        { id: 'cu2', seed: 813, female: true, opts: { outfit: 'dress', shirt: '#2b3a55' }, x: 1, y: 6, face: -Math.PI / 2, pose: 'idle' },
        { id: 'cs', seed: 814, female: true, opts: { outfit: 'shirt', shirt: '#eeeeea', pants: '#1d1f24' }, on: 'counter', seat: 0, pose: 'sittalk' },
      ],
      acts: [
        { id: 'shop', t: 'Gardırop ve aksesuar', ic: '🧵', at: 'podium', seat: 0, pose: 'idle', ui: 'tailor', npc: 'tl', npcPose: 'talk', d: () => 'Kıyafet al, dene ve giy · Moral +2' },
        { id: 'fit', t: 'Özel dikim için ölçü aldır', ic: '📏', at: 'npc:tl', pose: 'talk', usd: 60, wk: 0.004, d: () => 'Moral +2 · Ün +0.1', run: (r) => { r.mo(2); try { Player.addFame(Game.p, 0.1); } catch (e) { /* yok */ } r.push(`${T2('Ün')} +0.1`); } },
        { id: 'window', t: 'Mankenlerdeki kombinlere bak', ic: '👀', at: 'man1', pose: 'look', d: () => 'Moral +1', run: (r) => { r.mo(1); } },
      ],
    },
    spa: {
      // spa: masaj masaları, sauna, buz banyosu, dalma havuzu, şezlonglar; içeride mayo ile
      k: 'spa', mk: 'spa', n: 'Spa merkezi', sub: 'Masaj, sauna ve buz banyosu', W: 14, D: 10, spawn: [12, 9], outfit: 'swim',
      floor: ['tile', '#d8d0c2', 'rgba(120,100,80,.25)'], wall: '#eee6d8', wain: '#8a7458', win: [['z', 6, 1.6]],
      items: [
        { id: 'plantA', m: 'bamboo', x: 0, y: 0 }, { id: 'sauna', m: 'sauna', x: 1, y: 0 }, { id: 'towels', m: 'towelshelf', x: 5, y: 0 },
        { id: 'ice', m: 'icetub', x: 7, y: 0 }, { id: 'plantB', m: 'bamboo', x: 8, y: 0 }, { id: 'plunge', m: 'plunge', x: 9, y: 0 }, { id: 'plantC', m: 'bamboo', x: 13, y: 0 },
        { id: 'bed1', m: 'spabed', x: 2, y: 4 }, { id: 'bed2', m: 'spabed', x: 4, y: 4 },
        { id: 'lng1', m: 'spalounger', x: 8, y: 4 }, { id: 'lng2', m: 'spalounger', x: 10, y: 4 }, { id: 'lng3', m: 'spalounger', x: 12, y: 4 },
        { id: 'desk', m: 'spadesk', x: 5, y: 8 }, { id: 'plantD', m: 'planter', x: 0, y: 9 },
      ],
      npcs: [
        { id: 'th1', seed: 821, female: true, opts: { outfit: 'shirt', shirt: '#f4f1ea', pants: '#e9e2d0' }, x: 3, y: 4, face: -Math.PI / 2, pose: 'idle' },
        { id: 'th2', seed: 822, opts: { outfit: 'shirt', shirt: '#f4f1ea', pants: '#e9e2d0' }, x: 5, y: 4, face: -Math.PI / 2, pose: 'cook' },
        { id: 'c1', seed: 823, opts: { outfit: 'swim' }, on: 'bed2', seat: 0, pose: 'lie', lie: true },
        { id: 'c2', seed: 824, female: true, opts: { outfit: 'swim', shirt: '#2f8f8a' }, on: 'lng2', seat: 0, pose: 'sunbathe', lie: true },
        { id: 'c3', seed: 825, opts: { outfit: 'swim', shirt: '#1d1f24' }, on: 'sauna', seat: 2, pose: 'sit' },
        { id: 'rc', seed: 826, female: true, opts: { outfit: 'shirt', shirt: '#e9e2d0' }, on: 'desk', seat: 0, pose: 'sittalk' },
      ],
      acts: [
        { id: 'massage', t: 'Rahatlatıcı masaj', ic: '💆', at: 'bed1', seat: 0, pose: 'lie', lie: true, usd: 70, wk: 0.01, d: () => 'Enerji +10', run: (r) => { r.en(10); } },
        { id: 'sauna', t: 'Sauna', ic: '🧖', at: 'sauna', seat: 0, pose: 'sit', usd: 40, wk: 0.005, d: () => 'Enerji +5 · Moral +3', run: (r) => { r.en(5); r.mo(3); } },
        { id: 'ice', t: 'Buz banyosu', ic: '🧊', at: 'ice', seat: 0, pose: 'sit', usd: 30, wk: 0.004, d: () => ((Game.p.injuryWeeks || 0) >= 3 ? 'Sakatlık süresi -1 hafta · Enerji +4' : 'Toparlanma · Enerji +6'),
          run: (r) => { const p = Game.p; if ((p.injuryWeeks || 0) >= 3) { p.injuryWeeks -= 1; r.push(`${T2('Sakatlık')} -1 ${T2('hafta')}`); r.en(4); } else r.en(6); } },
        { id: 'plunge', t: 'Dalma havuzu', ic: '🌊', at: 'plunge', seat: 0, pose: 'sit', usd: 25, wk: 0.003, d: () => 'Enerji +3 · Moral +2', run: (r) => { r.en(3); r.mo(2); } },
        { id: 'lounge', t: 'Şezlongda dinlen', ic: '🛋️', at: 'lng1', seat: 0, pose: 'lie', lie: true, d: () => 'Enerji +3 · Moral +2', run: (r) => { r.en(3); r.mo(2); } },
      ],
    },
    psych: {
      // spor psikoloğu: karşılıklı koltuklar, divan, çalışma masası, kitaplık
      k: 'psych', mk: 'psych', n: 'Spor psikoloğu', sub: 'Zihinsel hazırlık ve moral', W: 10, D: 8, spawn: [8, 7],
      floor: ['wood', '#8a6a4a'], wall: '#e4ddd0', wain: '#5a6a5a', win: [['x', 6.6, 1.8]],
      items: [
        { id: 'plantA', m: 'pplant', x: 0, y: 0 }, { id: 'books1', m: 'pbooks', x: 1, y: 0, kind: 'a' }, { id: 'books2', m: 'pbooks', x: 3, y: 0, kind: 'b' },
        { id: 'desk', m: 'pdesk', x: 6, y: 1 }, { id: 'lamp', m: 'plamp', x: 9, y: 0 },
        { id: 'couch', m: 'pcouch', x: 0, y: 3 },
        { id: 'rug', m: 'prug', x: 2, y: 3, walk: true },
        { id: 'arm1', m: 'parm', x: 2, y: 4, r: 1, col: '#6b7a5a' }, { id: 'side', m: 'ptable', x: 3, y: 4 }, { id: 'arm2', m: 'parm', x: 4, y: 4, r: 3, col: '#7a6a52' },
        { id: 'arm3', m: 'parm', x: 9, y: 4, r: 3, col: '#5a6a7a' }, { id: 'water', m: 'watercooler', x: 9, y: 2 }, { id: 'plantB', m: 'pplant', x: 9, y: 7 },
      ],
      npcs: [
        { id: 'th', seed: 831, female: true, look: { skin: '#e0ac7e', hair: '#5b3a1e', style: 'bun' }, opts: { outfit: 'shirt', shirt: '#7a6a8a', pants: '#2b2e36', glasses: true }, on: 'arm2', seat: 0, pose: 'sittalk' },
        { id: 'cl', seed: 832, opts: { wear: { o: 'hoodie', c: '#2e4f7a' } }, on: 'arm3', seat: 0, pose: 'sit' },
      ],
      acts: [
        { id: 'session', t: 'Terapi seansı', ic: '🧠', at: 'arm1', seat: 0, pose: 'sittalk', usd: 120, wk: 0.02, d: () => 'Moral +6 · Hoca +1',
          run: (r) => { r.mo((Game.p.morale || 0) < 45 ? 9 : 6); if (pro()) { Player.addRel(Game.p, 'coach', 1); r.push(`${T2('Hoca')} +1`); } } },
        { id: 'pressure', t: 'Baskıyla başa çıkma egzersizi', ic: '🎯', at: 'npc:th', pose: 'talk', ok: pro, usd: 60, wk: 0.01, d: () => 'Moral +3 · Takım +1',
          run: (r) => { r.mo(3); Player.addRel(Game.p, 'team', 1); r.push(`${T2('Takım')} +1`); } },
        { id: 'couch', t: 'Divanda nefes ve rahatlama', ic: '🛋️', at: 'couch', seat: 0, pose: 'lie', lie: true, usd: 80, wk: 0.01, d: () => 'Moral +3 · Enerji +3', run: (r) => { r.mo(3); r.en(3); } },
        { id: 'read', t: 'Spor psikolojisi kitabı oku', ic: '📖', at: 'books1', pose: 'read', d: () => 'Moral +2', run: (r) => { r.mo(2); } },
      ],
    },
  };

  // ---------- 3D sahne ----------
  function libOf(it) { return it.lib === 'H' ? window.HomeModels : window.PlaceModels; }
  function sizeOf(it) {
    const L = libOf(it), sz = (L && L.sizes && L.sizes[it.m]) || [1, 1];
    return (it.r || 0) % 2 ? [sz[1], sz[0]] : [sz[0], sz[1]];
  }
  function fpOf(it) { const s = sizeOf(it); return { x: it.x, y: it.y, w: s[0], d: s[1] }; }
  function centerOf(it) { const f = fpOf(it); return [f.x + f.w / 2, f.y + f.d / 2]; }
  // modelin yerel koltuk noktasını dünyaya çevir
  function seatWorld(it, i) {
    const o = P.objs[it.id]; if (!o) return null;
    const seats = (o.model && o.model.userData && o.model.userData.seats) || [];
    const sv = seats[i] || seats[0];
    const c = centerOf(it), th = (it.r || 0) * Math.PI / 2;
    if (!sv) { const fc = FACES[it.r || 0]; return { x: c[0] + fc[0] * 0.1, z: c[1] + fc[1] * 0.1, face: th, h: 0.45 }; }
    const sx = sv[0], sz = sv[1];
    return { x: c[0] + sx * Math.cos(th) + sz * Math.sin(th), z: c[1] - sx * Math.sin(th) + sz * Math.cos(th), face: th + (sv[2] || 0), h: sv[3] || (o.model.userData.seatH) || null };
  }
  function lieH(it) { const o = P.objs[it.id]; return (o && o.model && o.model.userData && o.model.userData.lieH) || 0.38; }

  let GRASST = null;
  function grassMat(w, d) {
    if (!GRASST) {
      GRASST = K.ctex(256, 256, (g, cw, ch) => {
        for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#3f8f3a' : '#47a042'; g.fillRect(0, i * ch / 4, cw, ch / 4); } // biçilmiş çim şeritleri
        for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '20,60,15' : '160,220,120'},${(Math.random() * 0.12).toFixed(3)})`; g.fillRect(Math.random() * cw, Math.random() * ch, 1.5, 2.5); }
      });
      GRASST.wrapS = GRASST.wrapT = T.RepeatWrapping;
    }
    const t = GRASST.clone(); t.needsUpdate = true; t.repeat.set(w / 4, d / 4); t.wrapS = t.wrapT = T.RepeatWrapping;
    return new T.MeshStandardMaterial({ map: t, roughness: 0.92 });
  }
  function line(g, x, z, w, d) { const m = new T.Mesh(new T.PlaneGeometry(w, d), K.mat('#f4f6f0', 0.8)); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.006, z); m.receiveShadow = true; g.add(m); }
  function ground(def) {
    const g = new T.Group(), W = def.W, D = def.D;
    if (def.outdoor && def.grass) {
      // antrenman sahası: geniş çim, yarı saha çizgileri, arkada file çit
      const gr = new T.Mesh(new T.PlaneGeometry(W + 40, D + 30), grassMat(W + 40, D + 30));
      gr.rotation.x = -Math.PI / 2; gr.position.set(W / 2 + 10, 0, D / 2 + 8); gr.receiveShadow = true; gr.userData.floor = true; g.add(gr);
      const L = 0.1, x0 = 1, x1 = W - 1, cx = W / 2, z1 = D - 1.5;
      line(g, cx, 0.6, x1 - x0, L); line(g, x0, (0.6 + z1) / 2, L, z1 - 0.6); line(g, x1, (0.6 + z1) / 2, L, z1 - 0.6); line(g, cx, z1, x1 - x0, L); // dış çizgiler + orta çizgi
      line(g, cx, 0.6 + 4.5, 11, L); line(g, cx - 5.5, 0.6 + 2.25, L, 4.5); line(g, cx + 5.5, 0.6 + 2.25, L, 4.5); // ceza sahası
      line(g, cx, 0.6 + 1.8, 5, L); line(g, cx - 2.5, 0.6 + 0.9, L, 1.8); line(g, cx + 2.5, 0.6 + 0.9, L, 1.8); // kale alanı
      const spot = new T.Mesh(new T.CircleGeometry(0.12, 12), K.mat('#f4f6f0', 0.8)); spot.rotation.x = -Math.PI / 2; spot.position.set(cx, 0.007, 0.6 + 3.4); g.add(spot);
      const arc = new T.Mesh(new T.RingGeometry(2.9, 3.0, 40, 1, Math.PI, Math.PI), K.mat('#f4f6f0', 0.8)); arc.rotation.x = -Math.PI / 2; arc.position.set(cx, 0.007, z1); g.add(arc);
      // file çit: arka ve sol kenar
      const net = new T.MeshStandardMaterial({ color: '#1f3b2a', transparent: true, opacity: 0.55, roughness: 0.9, side: T.DoubleSide });
      const f1 = new T.Mesh(new T.PlaneGeometry(W + 6, 3), net); f1.position.set(W / 2, 1.5, -1.2); g.add(f1);
      const f2 = new T.Mesh(new T.PlaneGeometry(D + 6, 3), net); f2.rotation.y = Math.PI / 2; f2.position.set(-1.2, 1.5, D / 2); g.add(f2);
      for (let x = -1; x <= W + 2; x += 3) K.Cy(g, 0.04, 0.04, 3.1, x, 0, -1.2, '#2b2f33', { r: 0.5, seg: 6 });
      for (let z = 2; z <= D + 2; z += 3) K.Cy(g, 0.04, 0.04, 3.1, -1.2, 0, z, '#2b2f33', { r: 0.5, seg: 6 });
      return g;
    }
    if (def.outdoor) {
      // kum: oynanan alandan geniş; deniz: arka tarafta (düşük z)
      const wl = def.water, sd = D + 24 - (wl - 0.6); // kum yalnız kıyıdan öne: denizin altına girmez
      const sand = new T.Mesh(new T.PlaneGeometry(W + 40, sd), sandMat(W + 40, sd));
      sand.rotation.x = -Math.PI / 2; sand.position.set(W / 2 + 10, 0, wl - 0.6 + sd / 2); sand.receiveShadow = true; sand.userData.floor = true; g.add(sand);
      const wet = new T.Mesh(new T.PlaneGeometry(W + 40, 1.4), new T.MeshStandardMaterial({ color: '#cdb27c', roughness: 0.5 }));
      wet.rotation.x = -Math.PI / 2; wet.position.set(W / 2 + 10, 0.004, wl + 0.3); wet.receiveShadow = true; g.add(wet);
      const seaG = new T.PlaneGeometry(W + 60, 60, 60, 30);
      const sea = new T.Mesh(seaG, new T.MeshStandardMaterial({ color: '#2a8fc4', roughness: 0.25, metalness: 0.1, transparent: true, opacity: 0.94 }));
      sea.rotation.x = -Math.PI / 2; sea.position.set(W / 2 + 10, 0.03, wl - 30); g.add(sea);
      const foam = new T.Mesh(new T.PlaneGeometry(W + 60, 0.35), new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.75 }));
      foam.rotation.x = -Math.PI / 2; foam.position.set(W / 2 + 10, 0.045, wl); g.add(foam);
      const shallow = new T.Mesh(new T.PlaneGeometry(W + 60, 1.6), new T.MeshBasicMaterial({ color: '#7fd3e6', transparent: true, opacity: 0.55 }));
      shallow.rotation.x = -Math.PI / 2; shallow.position.set(W / 2 + 10, 0.04, wl - 0.8); g.add(shallow);
      P.sea = { geo: seaG, base: seaG.attributes.position.array.slice(), foam, shallow, wl };
      return g;
    }
    // bölge zeminleri (ör. stadyumda soyunma odası kauçuk, müze mermer)
    (def.zones || []).forEach((z) => { const zm = new T.Mesh(new T.PlaneGeometry(z.w, z.d), K.floorMat(z.floor[0], z.floor[1], z.floor[2], z.w, z.d)); zm.rotation.x = -Math.PI / 2; zm.position.set(z.x + z.w / 2, 0.003, z.y + z.d / 2); zm.receiveShadow = true; zm.userData.floor = true; g.add(zm); });
    const fm = K.floorMat(def.floor[0], def.floor[1], def.floor[2], W, D);
    const fl = new T.Mesh(new T.PlaneGeometry(W, D), fm); fl.rotation.x = -Math.PI / 2; fl.position.set(W / 2, 0, D / 2); fl.receiveShadow = true; fl.userData.floor = true; g.add(fl);
    const base = K.B(g, W + 0.2, 0.12, D + 0.2, W / 2, -0.14, D / 2, '#3b3530', { r: 0.9 }); base.castShadow = false; // zeminle aynı yükseklikte olunca zemine gölge düşürüyordu
    // arka duvarlar (z=0 ve x=0), önde alçak kenar
    const wm = K.mat(def.wall, 0.9), wn = K.mat(def.wain, 0.6), H = 2.8;
    const wall = (w, d, x, z) => { const m = K.mesh(new T.BoxGeometry(w, H, d), wm, x, H / 2, z); g.add(m); return m; };
    wall(W + 0.12, 0.12, W / 2 - 0.06, -0.06); wall(0.12, D, -0.06, D / 2);
    g.add(K.mesh(new T.BoxGeometry(W, 0.9, 0.03), wn, W / 2, 0.45, 0.015), K.mesh(new T.BoxGeometry(0.03, 0.9, D), wn, 0.015, 0.45, D / 2));
    g.add(K.mesh(new T.BoxGeometry(W, 0.05, 0.05), K.mat('#f4ecdc', 0.5), W / 2, 0.92, 0.03), K.mesh(new T.BoxGeometry(0.05, 0.05, D), K.mat('#f4ecdc', 0.5), 0.03, 0.92, D / 2));
    K.B(g, W, 0.32, 0.12, W / 2, 0, D + 0.06, def.wall, { r: 0.9 }); K.B(g, 0.12, 0.32, D, W + 0.06, 0, D / 2, def.wall, { r: 0.9 });
    // pencereler: ['x'|'z', konum, genişlik]  x: arka duvar (z=0), z: sol duvar (x=0)
    (def.win || []).forEach((w) => {
      const glass = new T.MeshStandardMaterial({ color: def.night ? '#1c2c52' : '#bfe3ff', emissive: def.night ? '#24386e' : '#9fd0ff', emissiveIntensity: def.night ? 0.5 : 0.45, roughness: 0.15 });
      const fr = K.mat('#f4efe6', 0.5), wd = w[2];
      if (w[0] === 'x') { g.add(K.mesh(new T.BoxGeometry(wd, 1.2, 0.04), glass, w[1], 1.75, 0.03)); K.B(g, wd + 0.12, 0.08, 0.1, w[1], 1.11, 0.05, '#f4efe6'); K.B(g, wd + 0.12, 0.06, 0.06, w[1], 2.35, 0.04, '#f4efe6'); g.add(K.mesh(new T.BoxGeometry(0.05, 1.2, 0.06), fr, w[1], 1.75, 0.05)); }
      else { g.add(K.mesh(new T.BoxGeometry(0.04, 1.2, wd), glass, 0.03, 1.75, w[1])); K.B(g, 0.1, 0.08, wd + 0.12, 0.05, 1.11, w[1], '#f4efe6'); K.B(g, 0.06, 0.06, wd + 0.12, 0.04, 2.35, w[1], '#f4efe6'); g.add(K.mesh(new T.BoxGeometry(0.06, 1.2, 0.05), fr, 0.05, 1.75, w[1])); }
    });
    return g;
  }
  let SANDT = null;
  function sandMat(w, d) {
    if (!SANDT) {
      SANDT = K.ctex(256, 256, (g, cw, ch) => {
        g.fillStyle = '#e9d3a0'; g.fillRect(0, 0, cw, ch);
        for (let i = 0; i < 6000; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '120,90,40' : '255,250,235'},${(Math.random() * 0.12).toFixed(3)})`; g.fillRect(Math.random() * cw, Math.random() * ch, 2, 2); }
        g.strokeStyle = 'rgba(150,115,60,.10)'; g.lineWidth = 2;
        for (let k = 0; k < 7; k++) { g.beginPath(); const y = k * 38 + 10; g.moveTo(0, y); for (let x = 0; x <= cw; x += 16) g.lineTo(x, y + Math.sin(x / 30 + k) * 5); g.stroke(); }
      });
      SANDT.wrapS = SANDT.wrapT = T.RepeatWrapping;
    }
    const t = SANDT.clone(); t.needsUpdate = true; t.repeat.set(w / 3, d / 3); t.wrapS = t.wrapT = T.RepeatWrapping;
    return new T.MeshStandardMaterial({ map: t, roughness: 0.95 });
  }
  function buildItem(it) {
    const L = libOf(it), f = fpOf(it), g = new T.Group();
    const sz = (L && L.sizes && L.sizes[it.m]) || [1, 1];
    let model = null;
    try { model = L ? L.build(it.m, sz[0], sz[1], { col: it.club ? clubCols()[0] : it.col, tier: 2, lit: !!P.def.night || !!it.lit, wide: !!it.wide, kind: it.kind, style: it.style }, K.H()) : null; } catch (e) { model = null; }
    if (!model) { model = new T.Group(); K.B(model, sz[0] * 0.8, 0.6, sz[1] * 0.8, 0, 0, 0, '#8a7a6a'); }
    model.rotation.y = (it.r || 0) * Math.PI / 2;
    if (!it.walk) g.add(K.blob(f.w * 1.05 + 0.25, f.d * 1.05 + 0.25, 0.4));
    g.add(model);
    g.position.set(f.x + f.w / 2, 0, f.y + f.d / 2);
    g.userData.item = it;
    model.traverse((m) => { if (m.isMesh) { m.castShadow = !P.lite; m.receiveShadow = true; } });
    P.objs[it.id] = { g, model, it };
    return g;
  }
  // restoranın sarkıt lambaları
  function pendant(g, x, z) {
    const parts = [K.Cy(g, 0.006, 0.006, 0.9, x, 1.9, z, '#222', { r: 0.5, seg: 6 }), K.Cy(g, 0.05, 0.2, 0.18, x, 1.72, z, '#2b2b2b', { r: 0.4, m: 0.5, seg: 16 }), K.Sp(g, 0.06, x, 1.72, z, '#ffd9a0', { em: '#ffcf8a', ei: 2.2, seg: 10 })];
    parts.forEach((m) => { m.castShadow = false; }); // ince gölgeler yerde basamak gibi görünüyordu
  }

  // ---------- ızgara ve yol bulma ----------
  function buildGrid() {
    const d = P.def, occ = new Set();
    d.items.forEach((it) => { if (it.walk) return; const f = fpOf(it); for (let x = f.x; x < f.x + f.w; x++) for (let y = f.y; y < f.y + f.d; y++) occ.add(x + ',' + y); });
    if (d.water) for (let x = 0; x < d.W; x++) for (let y = 0; y < d.water; y++) occ.add(x + ',' + y);
    P.npcs.forEach((n) => { if (n.tile) occ.add(n.tile[0] + ',' + n.tile[1]); });
    P.occ = occ;
  }
  const free = (x, y) => x >= 0 && y >= 0 && x < P.def.W && y < P.def.D && !P.occ.has(x + ',' + y);
  function findPath(sx, sy, tx, ty) {
    if (sx === tx && sy === ty) return [];
    const key = (x, y) => y * 64 + x, prev = new Map([[key(sx, sy), null]]), q = [[sx, sy]];
    while (q.length) {
      const [x, y] = q.shift();
      if (x === tx && y === ty) { const out = []; let k = key(x, y); while (k !== key(sx, sy)) { out.unshift([k % 64, Math.floor(k / 64)]); k = prev.get(k); } return out; }
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy, k = key(nx, ny); if (prev.has(k) || !free(nx, ny)) continue; prev.set(k, key(x, y)); q.push([nx, ny]); }
    }
    return null;
  }
  // hedefe en yakın, yürünebilir komşu kare
  function approach(tiles, px, pz) {
    const sx = Math.round(P.pl.x), sy = Math.round(P.pl.y);
    const c = [];
    tiles.forEach(([x, y]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => { const nx = x + dx, ny = y + dy; if (free(nx, ny) || (nx === sx && ny === sy)) c.push([nx, ny]); }));
    c.sort((a, b) => Math.hypot(a[0] + 0.5 - px, a[1] + 0.5 - pz) - Math.hypot(b[0] + 0.5 - px, b[1] + 0.5 - pz));
    for (const t of c) { if (t[0] === sx && t[1] === sy) return t; if (findPath(sx, sy, t[0], t[1])) return t; }
    return null;
  }

  // ---------- NPC ----------
  function placeNpc(n) {
    const d = P.def;
    let look = n.look, opts = Object.assign({ number: null }, n.opts || {});
    if (n.kind) { const c = companion(n.kind, n.seed || 0); if (!c) return; n.ch = c; }
    else {
      const r = rnd(1000 + (n.seed || 1) * 97 + d.k.length * 13);
      look = look || randLook(r, !!n.female); if (n.female) opts.female = true;
      if (!opts.shirt) opts.shirt = pick(r, SHIRTS);
      n.ch = mkChar(look, opts);
      if (!n.ch) return;
    }
    if (n.on) {
      const it = d.items.find((x) => x.id === n.on), sw = it && seatWorld(it, n.seat || 0);
      if (sw) {
        n.x = sw.x; n.z = sw.z; n.face = sw.face;
        if (n.lie && n.ch.setLieHeight) n.ch.setLieHeight(lieH(it));
        if (!n.lie && sw.h && n.ch.setSeatHeight) n.ch.setSeatHeight(sw.h);
        if (n.sitLounger && n.ch.setSeatHeight) n.ch.setSeatHeight(lieH(it));
        if (n.pose === 'sitlook') n.pose = 'sit';
      }
    } else { n.x = n.x + 0.5; n.z = n.y + 0.5; n.tile = [Math.floor(n.x), Math.floor(n.z)]; }
    n.ch.g.position.set(n.x, 0, n.z); n.ch.g.rotation.y = n.face || 0;
    n.ch.setPose(n.pose || 'idle'); n.cur = n.pose || 'idle';
    n.home = { x: n.x, z: n.z, face: n.face || 0, pose: n.pose || 'idle' };
    P.scene.add(n.ch.g);
  }
  function setPose(ch, p) { if (!ch || ch.cur === p) return; ch.cur = p; if (ch.setPose) ch.setPose(p); }

  // ---------- yaşayan NPC'ler ----------
  // Mekândaki NPC'ler sabit durmaz: garson masalar arasında tepsiyle dolaşır, barmen tezgâhta hazırlık yapar, oturanlar
  // yemek/içecek/sohbet arasında geçer, ayaktakiler etrafa bakar; mekân başına en çok bir müşteri gezinir.
  // Aktivite hedefi olan ya da oyuncuya eşlik eden NPC'lere (aile, takım, sevgili, npc: hedefleri) dokunulmaz.
  // Hafif modda (zayıf telefon) kimse yürümez, yalnız poz değişir.
  const LIFE_NOSEAT = { barber: 1, tattoo: 1, physio: 1, spa: 1, psych: 1, gym: 1, yoga: 1, charity: 1, arena: 1, concert: 1, photo: 1 };
  const LIFE_DESK = /^(desk|ctrl|counter|pod|piano|floor|tea)$/;
  // gezinmenin doğal olduğu mekânlar (sahada, podyumda, kuyrukta ya da tezgâhta duranlar yerinden ayrılmaz)
  const LIFE_STROLL = { mall: 1, cars: 1, tailor: 1, airport: 1, beach: 1, golf: 1, marina: 1, c_coast: 1, c_snow: 1, c_desert: 1, c_event: 1 };
  const LIFE_SEAT = { cinema: ['sit', 'sit', 'sitsnack'], school: ['sit', 'sitsign', 'sit'], airport: ['sit', 'sittalk', 'sitread', 'sit'], c_runway: ['sit', 'sitclap', 'sittalk', 'sit'] };
  const lrand = (a, b) => a + Math.random() * (b - a);
  const lpick = (a) => a[Math.floor(Math.random() * a.length)];
  function lifeTargets() {
    const t = new Set();
    (P.def.acts || []).forEach((a) => { if (String(a.at).indexOf('npc:') === 0) t.add(a.at.slice(4)); if (a.npc) t.add(a.npc); (a.with || []).forEach((w) => t.add(w[0])); });
    return t;
  }
  function lifeInit() {
    // ANR (1.0.42): Android'de NPC'ler yürümez (gezinen müşteri ve dolaşan garson yok), yalnız poz değiştirir
    const still = P.lite || !!K.android;
    const d = P.def, tg = lifeTargets(); let walker = !still;
    P.npcs.forEach((n) => {
      if (!n.ch || n.kind || n.lie || n.sitLounger || tg.has(n.id)) return;
      const base = n.pose || 'idle', outfit = (n.opts && n.opts.outfit) || '';
      if (n.on) {
        if (LIFE_NOSEAT[d.k] || LIFE_DESK.test(n.on)) return;
        const set = LIFE_SEAT[d.k] || (base === 'eat' ? ['eat', 'eat', 'sitdrink', 'sittalk'] : base === 'sittalk' ? ['sittalk', 'sittalk', 'sitdrink', 'sit'] : base === 'sit' ? ['sit', 'sittalk', 'sitdrink'] : null);
        if (set) n.life = { k: 'seat', set, t: lrand(3, 12) };
        return;
      }
      if ((outfit === 'waiter' || outfit === 'apron') && /^(bt|bart|bartender|bar|barista)$/.test(n.id)) { n.life = { k: 'bar', set: ['barista', 'barista', 'idle', 'tray'], t: lrand(2, 6) }; return; }
      if (outfit === 'waiter') { n.life = { k: 'waiter', t: lrand(2, 6), walk: !still }; return; }
      if (base === 'idle' || base === 'talk') {
        const staff = outfit === 'shirt' || outfit === 'apron', sporty = outfit === 'kit' || outfit === 'swim';
        const set = base === 'talk' ? ['talk', 'talk', 'idle', 'look'] : staff ? ['idle', 'look', 'idle', 'think'] : sporty ? ['idle', 'look', 'idle'] : ['idle', 'look', 'phone', 'idle'];
        n.life = { k: 'stand', set, t: lrand(3, 10) };
        // gezinen müşteri: mekân başına bir kişi, personel değil, kalabalık mekânların dışında da olur
        if (walker && LIFE_STROLL[d.k] && !staff && outfit !== 'kit' && base === 'idle' && !/^(seller|vend|guide|host|lg|cad|cap|agent|q\d)$/.test(n.id)) { n.life.k = 'stroll'; n.life.walk = true; walker = false; }
      }
    });
  }
  // masaların / oturakların yanındaki boş kareler (garsonun servis noktaları)
  function lifeSpots() {
    if (P.lifeSpots) return P.lifeSpots;
    const out = [];
    P.def.items.forEach((it) => {
      const o = P.objs[it.id]; if (!o || !o.model || !o.model.userData || !o.model.userData.seats || LIFE_DESK.test(it.id)) return;
      const f = fpOf(it);
      for (let x = f.x - 1; x <= f.x + f.w; x++) for (let y = f.y - 1; y <= f.y + f.d; y++) {
        const inside = x >= f.x && x < f.x + f.w && y >= f.y && y < f.y + f.d, edge = (x === f.x - 1 || x === f.x + f.w) !== (y === f.y - 1 || y === f.y + f.d);
        if (!inside && edge && free(x, y)) out.push({ x, y, cx: f.x + f.w / 2, cz: f.y + f.d / 2 });
      }
    });
    P.lifeSpots = out;
    return out;
  }
  function lifeGo(n, tx, ty) {
    const sx = Math.floor(n.x), sy = Math.floor(n.z);
    const path = findPath(sx, sy, tx, ty);
    if (!path || !path.length || path.length > 14) return false;
    if (n.tile) { P.occ.delete(n.tile[0] + ',' + n.tile[1]); n.tile = null; }
    n.life.path = path.map(([x, y]) => [x + 0.5, y + 0.5]);
    return true;
  }
  function lifeTick(n, dt) {
    const L = n.life;
    if (L.path && L.path.length) {
      const [tx, tz] = L.path[0], dx = tx - n.x, dz = tz - n.z, d = Math.hypot(dx, dz), sp = (L.k === 'waiter' ? 1.25 : 1.0) * dt;
      if (d > 0.001) n.face = Math.atan2(dx, dz);
      if (d <= sp) { n.x = tx; n.z = tz; L.path.shift(); } else { n.x += dx / d * sp; n.z += dz / d * sp; }
      n.ch.g.position.set(n.x, 0, n.z);
      n.pose = L.k === 'waiter' ? 'traywalk' : 'walk';
      if (!L.path.length) {
        L.path = null;
        if (L.face != null) n.face = L.face;
        n.pose = L.stopPose || 'idle'; L.t = lrand(L.k === 'waiter' ? 3 : 4, L.k === 'waiter' ? 6 : 8);
        if (L.home) { L.home = false; n.face = n.home.face; n.pose = n.home.pose; n.tile = [Math.floor(n.home.x), Math.floor(n.home.z)]; P.occ.add(n.tile[0] + ',' + n.tile[1]); L.t = lrand(6, 14); }
      }
      return;
    }
    L.t -= dt;
    if (L.t > 0) return;
    if (L.k === 'seat' || L.k === 'bar' || L.k === 'stand') {
      const p = lpick(L.set); n.pose = p;
      if (L.k === 'stand') n.face = n.home.face + (p === 'look' ? lrand(-0.7, 0.7) : lrand(-0.25, 0.25));
      L.t = lrand(5, 12);
      return;
    }
    // yürüyenler: dışarıdayken eve dön, evdeyken bir hedef seç
    const atHome = Math.hypot(n.x - n.home.x, n.z - n.home.z) < 0.05;
    if (!L.walk) { n.pose = L.k === 'waiter' ? lpick(['idle', 'tray', 'idle']) : lpick(L.set || ['idle', 'look']); L.t = lrand(5, 10); return; }
    if (!atHome) {
      if (lifeGo(n, Math.floor(n.home.x), Math.floor(n.home.z))) { L.home = true; L.stopPose = n.home.pose; L.face = null; } else L.t = lrand(2, 4);
      return;
    }
    if (L.k === 'waiter') {
      const s = lifeSpots().filter((q) => Math.hypot(q.x - n.home.x, q.y - n.home.z) < 9);
      const q = s.length ? lpick(s) : null;
      if (q && lifeGo(n, q.x, q.y)) { L.stopPose = 'tray'; L.face = Math.atan2(q.cx - (q.x + 0.5), q.cz - (q.y + 0.5)); return; }
      n.pose = lpick(['idle', 'tray']); L.t = lrand(4, 8); return;
    }
    // gezinen müşteri: evin 2–4 kare çevresinde boş bir kare
    for (let i = 0; i < 8; i++) {
      const tx = Math.floor(n.home.x) + Math.round(lrand(-4, 4)), ty = Math.floor(n.home.z) + Math.round(lrand(-4, 4));
      if (Math.abs(tx - n.home.x) + Math.abs(ty - n.home.z) < 2.5 || !free(tx, ty)) continue;
      if (lifeGo(n, tx, ty)) { L.stopPose = lpick(L.set.filter((p) => p !== 'idle').concat('idle')); L.face = n.face + lrand(-1.2, 1.2); return; }
    }
    L.t = lrand(4, 8);
  }
  function lifeStep(dt) {
    if (!P.lifeOn) { P.lifeOn = true; try { lifeInit(); } catch (e) { console.error(e); } }
    if (P.ui) return; // berber/terzi yakın çekiminde herkes yerinde kalır
    P.npcs.forEach((n) => { if (n.life && n.ch && !n.busy) { try { lifeTick(n, dt); } catch (e) { n.life = null; } } });
  }

  // ---------- aç ----------
  const LOADT = { barber: 'Berbere gidiyorsun…', tailor: 'Terziye gidiyorsun…', spa: 'Spa merkezine gidiyorsun…', psych: 'Spor psikoloğuna gidiyorsun…', stadium: 'Stadyuma gidiyorsun…', mall: 'Alışveriş merkezine gidiyorsun…', cars: 'Galeriye gidiyorsun…', club: 'Gece kulübüne gidiyorsun…', school: 'Okula gidiyorsun…', airport: 'Havalimanına gidiyorsun…', rest: 'Masan hazırlanıyor…', beach: 'Sahile gidiyorsun…', family: 'Ailenin evine gidiyorsun…', train: 'Sahaya çıkıyorsun…', physio: 'Fizyoterapi merkezine gidiyorsun…', agent: 'Menajerinin ofisine gidiyorsun…' };
  function open(k) {
    const def = DEFS[k];
    if (P || !def || !Game.state || !Game.state.player || typeof Home3D === 'undefined' || !Home3D.kit) return;
    const no = def.deny && def.deny(); if (no) { if (Game.toast) Game.toast(T2(no), 'bad'); return; }
    if (Home3D.isOpen && Home3D.isOpen()) Home3D.close();
    try { S().loc = def.mk || k; } catch (x) { /* yok */ }
    K = Home3D.kit(); T = K.T;
    const el = document.createElement('div');
    el.className = 'h3 pl3';
    el.innerHTML = `<div class="h3-top"><button type="button" class="h3-x" data-p3="map" aria-label="Kapat">←</button><span class="h3-tt"><b>${esc(T2(def.n))}</b><span class="h3-sub">${esc(T2(def.sub))}</span></span><span class="h3-apb">${typeof Tokens !== 'undefined' ? `⭐ <span class="h3-ap">${Tokens.left()}</span> ${esc(T2('token'))}` : `⚡ <span class="h3-ap">${Game.state.ap}</span> ${esc(T2('aksiyon'))}`}</span></div>
      <div class="h3-view"><canvas></canvas><div class="h3-zm"><button type="button" data-p3="zin" aria-label="+">+</button><button type="button" data-p3="zout" aria-label="−">−</button><button type="button" class="p3-rot" data-p3="rl" aria-label="⟲">⟲</button><button type="button" class="p3-rot" data-p3="rr" aria-label="⟳">⟳</button></div><div class="h3-load"><div class="h3-ld"><div class="sf-ldlogo">STAR<span>FOOT</span></div><svg class="sf-ball" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17" fill="#fff" stroke="#1b2246" stroke-width="2"/><path d="M20 11l7 5-2.7 8.2h-8.6L13 16z" fill="#1b2246"/><path d="M20 11V4M27 16l7-2M24.3 24.2l4.2 6M15.7 24.2l-4.2 6M13 16l-7-2" stroke="#1b2246" stroke-width="2"/></svg><b class="h3-lt"></b><div class="h3-pb"><i></i></div></div></div><div class="h3-toast"></div></div>
      <div class="h3-bar"></div>`;
    document.body.appendChild(el);
    el.addEventListener('click', onClick);
    if (K.fitTabs) { K.fitTabs(el); K.lockPage(true); }
    window.addEventListener('resize', onWinResize);
    P = { def, el, cv: el.querySelector('canvas'), alive: true, last: performance.now(), objs: {}, npcs: [], comp: [], pops: [], pl: { x: def.spawn[0], y: def.spawn[1], face: Math.PI, path: [], cb: null, anchor: null, speed: 2.6, runPose: null }, zoom: def.zoom || 1, lite: K.lite() };
    prog(15, LOADT[k]);
    if (typeof Premium !== 'undefined' && Premium.track) Premium.track('place_open', { k });
    load().then(() => {
      if (!P) return;
      K = Home3D.kit(); T = K.T; // three.js artık yüklü
      prog(60, LOADT[k]);
      setTimeout(() => { if (!P) return; try { start(); } catch (e) { fail(e); } }, 60);
    }).catch(fail);
  }
  const esc = (t) => (typeof U !== 'undefined' && U.esc ? U.esc(t) : String(t));
  function prog(v, txt) {
    if (!P) return;
    const l = P.el.querySelector('.h3-load'); if (!l) return;
    const i = l.querySelector('.h3-pb i'); if (i) i.style.width = v + '%';
    if (txt) { const b = l.querySelector('.h3-lt'); if (b) b.textContent = T2(txt); }
  }
  function fail(e) {
    try { console.error('places', e && (e.stack || e.message)); } catch (x) { /* yok */ }
    try { if (typeof ScreenGuard !== 'undefined' && ScreenGuard.report) ScreenGuard.report((e && e.message) || 'places', 'places', 0, e); } catch (x) { /* yok */ }
    if (P) { const l = P.el.querySelector('.h3-lt'); if (l) l.textContent = T2('Bu cihazda 3D mekân açılamadı.'); const pb = P.el.querySelector('.h3-pb'); if (pb) pb.remove(); }
  }
  function start() {
    const d = P.def;
    if (P.glTry) P.lite = true;
    const lt = P.lite;
    if (K.glEnter && !P.gl) { K.glEnter(); P.gl = 1; }
    // iPhone'da çizim alanı bazen geçici olarak oluşturulamıyor: kısa beklemeyle ve daha hafif ayarlarla en fazla 2 kez daha denenir
    let ren;
    try {
      ren = new T.WebGLRenderer(P.glTry ? { canvas: P.cv, antialias: false, powerPreference: 'default' } : { canvas: P.cv, antialias: !lt, powerPreference: 'low-power' });
    } catch (e) {
      if ((P.glTry || 0) < 2 && P.alive !== false) {
        P.glTry = (P.glTry || 0) + 1;
        try { if (typeof Premium !== 'undefined' && Premium.track) Premium.track('gl_retry', { k: 'places', n: P.glTry }); } catch (x) { /* yok */ }
        const me = P;
        setTimeout(() => { if (P !== me) return; try { start(); } catch (x) { fail(x); } }, 450 * P.glTry);
        return;
      }
      throw e;
    }
    if (P.glTry) { try { if (typeof Premium !== 'undefined' && Premium.track) Premium.track('gl_retry_ok', { k: 'places', n: P.glTry }); } catch (x) { /* yok */ } }
    ren.setPixelRatio(K.pixelRatio ? K.pixelRatio(lt) : lt ? 1 : Math.min(2, window.devicePixelRatio || 1));
    ren.outputEncoding = T.sRGBEncoding; ren.toneMapping = T.ACESFilmicToneMapping; ren.toneMappingExposure = d.outdoor ? 1.0 : 1.05;
    const shOn = K.shadowsOn ? K.shadowsOn(lt) : !lt;
    ren.shadowMap.enabled = shOn; ren.shadowMap.type = T.PCFSoftShadowMap;
    const scene = new T.Scene();
    const cam = new T.PerspectiveCamera(30, 1, 0.8, 160); // yakın sınır 0.8: derinlik hassasiyeti artar, yüzey titremesi azalır
    const N = Math.max(d.W, d.D);
    let sun;
    if (d.outdoor) {
      scene.background = new T.Color('#9fd6f5'); scene.fog = new T.Fog('#bfe6fa', 26, 60);
      scene.add(new T.HemisphereLight('#d9f0ff', '#e6cf9a', 0.75));
      sun = new T.DirectionalLight('#fff4de', 1.6); sun.position.set(d.W / 2 + 7, 14, d.D / 2 + 5);
    } else if (d.neon) {
      scene.background = new T.Color('#07060c');
      scene.add(new T.HemisphereLight('#b9a6ff', '#1a1026', 0.32));
      sun = new T.DirectionalLight('#c9b8ff', 0.35); sun.position.set(d.W / 2 + 6, 11, d.D / 2 + 4);
    } else if (d.night) {
      scene.background = new T.Color('#0d1020');
      scene.add(new T.HemisphereLight('#ffe9cf', '#4a3424', 0.42));
      sun = new T.DirectionalLight('#ffd7a8', 0.7); sun.position.set(d.W / 2 + 6, 11, d.D / 2 + 4);
    } else {
      scene.background = new T.Color('#0d1020');
      scene.add(new T.HemisphereLight('#fff3e0', '#6b5846', 0.62));
      sun = new T.DirectionalLight('#fff1dc', 1.25); sun.position.set(d.W / 2 + 6.5, 12, d.D / 2 + 3);
    }
    sun.target.position.set(d.W / 2, 0, d.D / 2); scene.add(sun, sun.target);
    if (shOn) { sun.castShadow = true; sun.shadow.mapSize.set(K.shadowSize ? K.shadowSize() : 1024, K.shadowSize ? K.shadowSize() : 1024); Object.assign(sun.shadow.camera, { left: -N, right: N, top: N, bottom: -N, near: 1, far: 60 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; }
    Object.assign(P, { ren, scene, cam, ray: new T.Raycaster(), camAt: new T.Vector3(d.W / 2 - 0.3, 0.55, d.D / 2 - 0.3) });
    const room = new T.Group(); P.room = room; scene.add(room);
    // sahne parça parça kurulur: her karede ~12 ms iş, arada ekran ve dokunmalar yanıt verir (ANR/donma olmasın)
    const tasks = [() => room.add(ground(d))];
    d.items.forEach((it) => tasks.push(() => room.add(buildItem(it))));
    tasks.push(() => {
      if (d.neon) {
        // gece kulübü: renkli, nabız gibi atan ışıklar
        P.neon = [['#ff3fa4', 3, 3], ['#3fa9ff', 9, 4], ['#9b5bff', 6, 7]].map((q) => { const L = new T.PointLight(q[0], 1.1, 9, 1.4); L.position.set(q[1], 2.4, q[2]); room.add(L); return L; });
        const df = P.objs.floor; P.floorMats = (df && df.model && df.model.userData && df.model.userData.mats) || [];
      } else if (d.night) {
        [[4, 5], [6, 5], [3.5, 8]].forEach((q) => { const L = new T.PointLight('#ffcf9a', 0.55, 6, 1.6); L.position.set(q[0], 2.2, q[1]); room.add(L); });
        [[3.5, 5], [6, 5], [9, 5], [1, 4], [1, 7]].forEach((q) => pendant(room, q[0], q[1]));
      } else if (!d.outdoor) {
        const L = new T.PointLight('#ffe2b8', 0.35, 12, 1.6); L.position.set(d.W / 2, 2.5, d.D / 2); room.add(L);
      }
    });
    // NPC'ler: hafif modda kalabalığı azalt
    const list = lt ? d.npcs.filter((n, i) => n.kind || i < 3) : d.npcs;
    P.npcs = list.map((n) => Object.assign({}, n));
    P.npcs.forEach((n) => tasks.push(() => { try { placeNpc(n); } catch (e) { n.ch = null; } }));
    // kış etkinliği (15 Aralık – 7 Ocak): açık hava mekânlarında hafif 3D kar (tek çizim çağrısı; hafif modda az tanecik)
    tasks.push(() => { try { if (d.outdoor && typeof Winter !== 'undefined' && Winter.on() && !/^(beach|c_desert|c_coast)$/.test(d.k)) snowFx(room, d, lt); } catch (e) { /* yok */ } });
    tasks.push(() => { buildGrid(); P.char = playerChar(forcedOutfit()); scene.add(P.char.g); });
    tasks.push(() => { try { if (ren.compile) ren.compile(scene, cam); } catch (e) { /* yok */ } }); // gölgelendiriciler önceden derlensin, ilk karede takılmasın
    tasks.push(() => {
      P.ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
      if (P.ro) P.ro.observe(P.cv); else window.addEventListener('resize', resize);
      resize(); placeCam(1);
      P.pan = { x: 0, z: 0 };
      K.gesture(P.cv, P, () => Math.max(P.def.W, P.def.D), onTap);
      prog(100);
      const l = P.el.querySelector('.h3-load'); if (l) { setTimeout(() => l.classList.add('out'), 150); setTimeout(() => l.remove(), 600); }
      renderBar();
      const h = S(); h.visits = (h.visits || 0) + 1;
      P.cap = K.fpsCap ? K.fpsCap(lt) : lt ? 30 : 60; P.last = performance.now();
      P.raf = requestAnimationFrame(loop);
    });
    let i = 0;
    const step = () => {
      if (!P || !P.alive || P.ren !== ren) return;
      const t0 = performance.now();
      while (i < tasks.length && performance.now() - t0 < 12) { try { tasks[i++](); } catch (e) { fail(e); return; } }
      if (i < tasks.length) { prog(60 + 38 * i / tasks.length); setTimeout(step, 0); }
    };
    step();
  }
  function resize() { if (!P || !P.ren) return; const w = P.cv.clientWidth, h = P.cv.clientHeight; if (!w || !h) return; P.ren.setSize(w, h, false); P.cam.aspect = w / h; P.cam.updateProjectionMatrix(); }
  function placeCam(t) {
    const d = P.def, cam = P.cam;
    if (P.focus) { focusCam(t); return; }
    const vf = cam.fov * Math.PI / 180, hf = 2 * Math.atan(Math.tan(vf / 2) * cam.aspect);
    const wd = (d.W + d.D) * 0.72 + 0.8, ht = (d.W + d.D) / 2 * 0.95 + 1.6;
    const fit = Math.max(wd / 2 / Math.tan(hf / 2), ht / 2 / Math.tan(vf / 2));
    const z = P.zoom || 1;
    const tt = P.gest ? 1 : t; // parmakla sürüklerken/yakınlaştırırken gecikmesiz
    P.dist = P.dist == null ? fit * z : P.dist + (Math.max(4, fit * z) - P.dist) * tt;
    const [tx, tz] = K.camAim(P, { cx: d.W / 2 - 0.2, cz: d.D / 2 - 0.2, x0: 0, z0: 0, x1: d.W, z1: d.D, base: 0.08, t, hf });
    P.camAt.x += (tx - P.camAt.x) * tt; P.camAt.z += (tz - P.camAt.z) * tt;
    const k = P.dist / 17.62;
    cam.position.set(P.camAt.x + 10 * k, 10.6 * k + 0.4, P.camAt.z + 10 * k); cam.lookAt(P.camAt);
    if (P.fout) { // yakın çekimden oda görünümüne yumuşak geçiş
      const f = P.fout, w = Math.min(1, (performance.now() - f.t0) / 650), e = w * w * (3 - 2 * w);
      const q2 = cam.quaternion.clone(); cam.position.lerpVectors(f.p, cam.position, e); cam.quaternion.copy(f.q).slerp(q2, e);
      if (w >= 1) P.fout = null;
    }
    if (P.scene.fog) { P.scene.fog.near = P.dist * 1.15; P.scene.fog.far = P.dist * 2.6; }
  }
  // ----- yakın çekim (berber: baş, dövme: seçilen yer, terzi: tüm vücut) -----
  // P.focus = { k: 'head'|'body'|dövme yeri }; P.zoom yakınlık çarpanı, P.yaw / P.pitch parmakla ya da düğmeyle döndürme
  const FZ = [0.5, 1.35];
  const FOC = { head: [1.45, 0.5, 0.1], body: [3.7, 0.45, 0.08], arm: [0.95, 1.3, 0.3], arm2: [0.95, 1.3, 0.3], up: [1.25, 1.35, 0.18], neck: [1.05, 0.85, 0.1], chest: [1.35, 0.25, 0.05] }; // [uzaklık, açı, eğim]
  let V1 = null, V2 = null, RAY = null;
  function focusPoint(k, out) {
    const ch = P.char, J = ch && ch.joints;
    if (!J) { return out.set(ch.g.position.x, ch.g.position.y + (k === 'body' ? 0.9 : 1.1), ch.g.position.z); }
    ch.g.updateMatrixWorld(true);
    if (k === 'head') return J.head.localToWorld(out.set(0, 0.09, 0.01));
    if (k === 'neck') return J.neck.localToWorld(out.set(0, 0.02, 0.02));
    if (k === 'chest') return J.spine.localToWorld(out.set(0, 0.3, 0.06));
    if (k === 'arm') return J.elbows[1].localToWorld(out.set(0, -0.12, 0));
    if (k === 'arm2') return J.elbows[0].localToWorld(out.set(0, -0.12, 0));
    if (k === 'up') return J.shoulders[1].localToWorld(out.set(0, -0.15, 0));
    return J.spine.localToWorld(out.set(0, 0.12, 0));
  }
  // kolun hangi yanda olduğu (karakterin kendi ekseninde): kamera o yana döner
  function armSide(k) {
    const J = P.char && P.char.joints; if (!J) return 1;
    const v = (k === 'arm2' ? J.elbows[0] : J.elbows[1]).getWorldPosition(new T.Vector3());
    P.char.g.worldToLocal(v); return v.x >= 0 ? 1 : -1;
  }
  function setFocus(k) {
    if (!P || !P.focus) return;
    const f = P.focus; if (f.k === k && f.side != null) return;
    f.k = FOC[k] ? k : 'head'; f.side = f.k === 'arm' || f.k === 'arm2' || f.k === 'up' ? armSide(f.k) : 1;
    P.yaw = 0; P.pitch = 0;
  }
  function focusIn(k) {
    const cam = P.cam;
    P.zoomRoom = P.zoom; P.zoom = 1; P.yaw = 0; P.pitch = 0; P.orbit = true; P.fout = null;
    P.focus = { k: 'head' }; setFocus(k);
    P.fpos = cam.position.clone(); P.flook = P.camAt.clone();
    cam.near = 0.05; cam.far = 60; cam.updateProjectionMatrix();
    // kamerayla karakter arasına giren eşya ve kişiler yakın çekimde gizlenir
    const sat = P.ui && P.ui.act && P.ui.act.at;
    P.hideOcc = [];
    Object.keys(P.objs).forEach((id) => { if (id === sat) return; const o = P.objs[id]; o.g.updateMatrixWorld(true); P.hideOcc.push({ o: o.g, box: new T.Box3().setFromObject(o.g) }); });
    P.npcs.concat(P.comp.map((c) => c.npc || c)).forEach((n) => { const g = n && n.ch && n.ch.g; if (g && !P.hideOcc.some((x) => x.o === g)) { g.updateMatrixWorld(true); P.hideOcc.push({ o: g, box: new T.Box3().setFromObject(g) }); } });
    P.el.classList.add('p3-focus');
  }
  function focusOut() {
    const cam = P.cam;
    if (P.hideOcc) P.hideOcc.forEach((x) => { x.o.visible = true; });
    P.hideOcc = null; P.orbit = false; P.yaw = 0; P.pitch = 0;
    if (P.zoomRoom != null) P.zoom = P.zoomRoom; P.zoomRoom = null;
    if (P.focus) { P.fout = { p: cam.position.clone(), q: cam.quaternion.clone(), t0: performance.now() }; }
    P.focus = null; P.fpos = null; P.flook = null;
    cam.near = 0.8; cam.far = 160; cam.updateProjectionMatrix();
    P.recenter = true;
    P.el.classList.remove('p3-focus');
  }
  function focusCam(t) {
    const cam = P.cam, f = P.focus, d = P.def, ch = P.char;
    if (!V1) { V1 = new T.Vector3(); V2 = new T.Vector3(); RAY = new T.Ray(); }
    P.zoom = Math.max(FZ[0], Math.min(FZ[1], P.zoom || 1));
    const c = FOC[f.k] || FOC.head, tgt = focusPoint(f.k, V1);
    const yaw = (ch ? ch.g.rotation.y : 0) + c[1] * (f.side || 1) + (P.yaw || 0), pitch = Math.max(-0.35, Math.min(0.75, c[2] + (P.pitch || 0)));
    let dist = c[0] * P.zoom;
    const pos = V2.set(tgt.x + Math.sin(yaw) * Math.cos(pitch) * dist, tgt.y + Math.sin(pitch) * dist, tgt.z + Math.cos(yaw) * Math.cos(pitch) * dist);
    if (!d.outdoor) { pos.x = Math.max(0.25, Math.min(d.W - 0.25, pos.x)); pos.z = Math.max(0.25, Math.min(d.D - 0.25, pos.z)); }
    pos.y = Math.max(0.3, Math.min(2.6, pos.y));
    const k2 = P.gest ? Math.min(1, t * 4) : Math.min(1, t * 1.6);
    P.fpos.lerp(pos, k2); P.flook.lerp(tgt, Math.min(1, t * 2.2));
    cam.position.copy(P.fpos); cam.lookAt(P.flook);
    // araya giren eşyaları gizle
    if (P.hideOcc) {
      const L = P.fpos.distanceTo(tgt); RAY.origin.copy(tgt); RAY.direction.copy(P.fpos).sub(tgt).normalize();
      P.hideOcc.forEach((x) => {
        if (x.o === ch.g) return;
        const hit = x.box.containsPoint(P.fpos) || (!x.box.containsPoint(tgt) && RAY.intersectBox(x.box, V2) && V2.distanceTo(tgt) < L + 0.15);
        x.o.visible = !hit;
      });
    }
    if (P.scene.fog) { P.scene.fog.near = 30; P.scene.fog.far = 80; }
  }

  // ---------- hareket ----------
  function walkTo(tx, ty, cb) {
    release();
    const sx = Math.round(P.pl.x), sy = Math.round(P.pl.y);
    const path = findPath(sx, sy, tx, ty);
    if (path === null) { toast('Oraya yol yok', 'bad'); return false; }
    P.pl.path = path; P.pl.cb = cb || null; P.pl.speed = 3.1; P.pl.runPose = null;
    if (path.length) P.recenter = true; // yürürken kamera oyuncuya döner (kaydırma yavaşça sıfırlanır)
    if (!path.length && cb) { P.pl.cb = null; cb(); }
    return true;
  }
  // yanındakiler eski yerlerine döner, oyuncu kalkar
  function release() {
    P.pl.anchor = null;
    if (P.char && P.char.setSeatHeight) P.char.setSeatHeight(0.45);
    if (P.char && P.char.setLieHeight) P.char.setLieHeight(0.55);
    P.comp.forEach((c) => {
      if (c.npc) { const n = c.npc; n.x = n.home.x; n.z = n.home.z; n.face = n.home.face; n.pose = n.home.pose; n.ch.g.position.set(n.x, 0, n.z); n.ch.g.rotation.y = n.face; if (n.ch.setSeatHeight) n.ch.setSeatHeight(n.sh0 || 0.45); pop(n.ch.g); }
      else if (c.ch) { P.scene.remove(c.ch.g); try { if (c.ch.dispose) c.ch.dispose(); } catch (e) { /* yok */ } }
    });
    P.comp = [];
  }
  function pop(g) { g.userData.pop = 0; g.scale.setScalar(0.01); if (P && P.pops.indexOf(g) < 0) P.pops.push(g); }
  const lerpAng = (a, b, t) => { const d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * t; };
  function snowFx(room, d, lt) {
    const n = lt ? 140 : 380, H = 7, pos = new Float32Array(n * 3), sp = new Float32Array(n);
    for (let i = 0; i < n; i++) { pos[i * 3] = Math.random() * (d.W + 4) - 2; pos[i * 3 + 1] = Math.random() * H; pos[i * 3 + 2] = Math.random() * (d.D + 4) - 2; sp[i] = 0.5 + Math.random() * 0.6; }
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    const cv = document.createElement('canvas'); cv.width = cv.height = 32;
    const g = cv.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
    const tex = new T.CanvasTexture(cv);
    const mat = new T.PointsMaterial({ size: 0.75, map: tex, transparent: true, depthWrite: false, opacity: 0.95, sizeAttenuation: true, fog: false });
    const pts = new T.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 5; pts.name = 'snowfx';
    room.add(pts);
    P.snow = { geo, sp, n, H, W: d.W, D: d.D, tex };
  }
  function snowStep(dt, now) {
    const s = P.snow, a = s.geo.attributes.position, p = a.array, t = now / 1000;
    for (let i = 0; i < s.n; i++) {
      const j = i * 3;
      p[j + 1] -= s.sp[i] * dt;
      p[j] += Math.sin(t * 0.8 + i) * 0.12 * dt;
      if (p[j + 1] < 0) { p[j + 1] = s.H; p[j] = Math.random() * (s.W + 4) - 2; p[j + 2] = Math.random() * (s.D + 4) - 2; }
    }
    a.needsUpdate = true;
  }
  function loop(now) {
    if (!P || !P.alive) return;
    // kare hızı sınırı (hafif modda 30): pil ve ısınma, düşük cihazda takılma olmasın
    if (P.cap && now - P.last < 1000 / P.cap - 2) { P.raf = requestAnimationFrame(loop); return; }
    const dt = Math.min(0.05, (now - P.last) / 1000); P.last = now;
    const pl = P.pl, moving = pl.path.length > 0, ch = P.char;
    if (moving) {
      const [tx, ty] = pl.path[0], dx = tx - pl.x, dy = ty - pl.y, d = Math.hypot(dx, dy), sp = pl.speed * dt;
      if (d > 0.001) pl.face = Math.atan2(dx, dy);
      if (d <= sp) { pl.x = tx; pl.y = ty; pl.path.shift(); if (!pl.path.length) { const c = pl.cb; pl.cb = null; if (c) c(); } } else { pl.x += dx / d * sp; pl.y += dy / d * sp; }
    }
    const still = pl.path.length === 0;
    if (!pl.anchor || !still) {
      ch.g.position.set(pl.x + 0.5, 0, pl.y + 0.5);
      ch.g.rotation.y = lerpAng(ch.g.rotation.y, pl.face, Math.min(1, dt * 12));
    } else { ch.g.position.set(pl.anchor.x, pl.anchor.y || 0, pl.anchor.z); ch.g.rotation.y = lerpAng(ch.g.rotation.y, pl.anchor.face, Math.min(1, dt * 14)); }
    if (ch.hc) {
      const want = !still ? (pl.runPose || 'walk') : pl.anchor ? pl.anchor.pose : 'idle';
      setPose(ch, want);
      if (pl.anchor && pl.anchor.t != null && still) { pl.anchor.t -= dt; if (pl.anchor.t <= 0) pl.anchor = null; }
      ch.update(dt);
    }
    lifeStep(dt);
    P.npcs.forEach((n) => { if (!n.ch) return; setPose(n.ch, n.pose || 'idle'); n.ch.g.rotation.y = lerpAng(n.ch.g.rotation.y, n.face || 0, Math.min(1, dt * 8)); n.ch.update(dt); });
    P.comp.forEach((c) => { if (c.ch && c.ch.update && !c.npc) { setPose(c.ch, c.pose); c.ch.update(dt); } });
    // beliren karakterler: küçükten büyür
    P.pops = P.pops.filter((o) => { o.userData.pop = Math.min(1, (o.userData.pop || 0) + dt * 4); const e = 1 - Math.pow(1 - o.userData.pop, 3); o.scale.setScalar(Math.max(0.01, e)); if (o.userData.pop >= 1) { delete o.userData.pop; return false; } return true; });
    if (P.sea) {
      const t = now / 1000, a = P.sea.geo.attributes.position, b = P.sea.base;
      for (let i = 0; i < a.count; i++) { const x = b[i * 3], y = b[i * 3 + 1]; a.array[i * 3 + 2] = Math.sin(x * 0.7 + t * 1.3) * 0.05 + Math.cos(y * 0.9 + t * 1.1) * 0.05; }
      a.needsUpdate = true;
      const w = Math.sin(t * 0.9) * 0.18;
      P.sea.foam.position.z = P.sea.wl + w; P.sea.foam.material.opacity = 0.55 + Math.sin(t * 0.9 + 1) * 0.25; P.sea.shallow.position.z = P.sea.wl - 0.8 + w * 0.6;
    }
    if (P.neon) {
      const t = now / 1000;
      P.neon.forEach((L, i) => { L.intensity = 0.7 + 0.6 * Math.max(0, Math.sin(t * 2.2 + i * 2.1)); });
      P.floorMats.forEach((m, i) => { if (m && m.emissiveIntensity != null) m.emissiveIntensity = 0.4 + 0.8 * Math.max(0, Math.sin(t * 3 + i * 1.3)); });
    }
    if (P.snow) { try { snowStep(dt, now); } catch (e) { P.snow = null; } }
    placeCam(Math.min(1, dt * 3));
    P.ren.render(P.scene, P.cam);
    P.raf = requestAnimationFrame(loop);
  }

  // ---------- aktiviteler ----------
  function actsNow() { return P.def.acts.filter((a) => !a.ok || a.ok()); }
  function actCost(a) { return a.usd ? cost(a.usd, a.wk) : 0; }
  function useAct(a) {
    const u = used(), p = Game.p, st = Game.state;
    if (P.ui) return;
    if (!a.open && !a.ui && onceDone(a)) return toast('Bunu zaten yaptın', 'bad');
    if (!a.open && !a.ui && u[P.def.k + '.' + a.id]) return toast('Bunu bu hafta zaten yaptın', 'bad');
    // her aktivite 1 Yıldız Token harcar (enerji/moral sınırsız doldurulamasın); arayüzlü olanlar (berber, terzi) uygularken harcar
    // özel deneyimler a.tok kadar (ör. 3) harcar; a.tok === 0 ise ücretsizdir (ör. önceden ödenmiş seyahatin içindekiler)
    const n = tokN(a);
    if (!a.open && !a.ui && n > 0 && !canDo(n)) return n > 1 ? askTok(a, n) : askAd(a); // token yetmiyor: bedava oyuncuya reklamla +1
    if (a.train && p.injuryWeeks > 0) return toast('Sakatken antrenman yapamazsın', 'bad');
    if (a.train && p.energy < 12) return toast('Enerjin yetersiz', 'bad');
    const c = actCost(a);
    if (c && p.money < c) return toast('Yeterli paran yok', 'bad');
    if (a.at === 'shore') return shoreRun(a);
    const d = P.def;
    let target = null, tiles = null, face = null;
    if (Array.isArray(a.at)) { tiles = [a.at]; target = [a.at[0] + 0.5, a.at[1] + 0.5]; }
    else if (String(a.at).indexOf('npc:') === 0) {
      const n = P.npcs.find((x) => x.id === a.at.slice(4)); if (!n || !n.ch) return;
      tiles = [[Math.floor(n.x), Math.floor(n.z)]]; target = [n.x, n.z];
    } else {
      const it = d.items.find((x) => x.id === a.at); if (!it) return;
      const f = fpOf(it); tiles = []; for (let x = f.x; x < f.x + f.w; x++) for (let y = f.y; y < f.y + f.d; y++) tiles.push([x, y]);
      const sw = a.seat != null ? seatWorld(it, a.seat) : null;
      target = sw ? [sw.x, sw.z] : centerOf(it);
    }
    let t = null;
    if (Array.isArray(a.at)) { t = free(a.at[0], a.at[1]) ? a.at : null; if (t && !findPath(Math.round(P.pl.x), Math.round(P.pl.y), t[0], t[1])) t = null; } else t = approach(tiles, target[0], target[1]);
    if (!t) return toast('Oraya yol yok', 'bad');
    walkTo(t[0], t[1], () => {
      if (!P) return;
      face = a.face != null ? a.face : Math.atan2(target[0] - (P.pl.x + 0.5), target[1] - (P.pl.y + 0.5));
      P.pl.face = face;
      if (a.ui) { openUI(a); return; }
      if (a.open) { // bir ekran açan aktivite: mekândan çıkıp o ekranı açar (aksiyon harcamaz)
        P.pl.anchor = { x: P.pl.x + 0.5, z: P.pl.y + 0.5, y: 0, face, pose: a.pose || 'talk', t: 2 };
        setTimeout(() => { if (!P) return; const fn = a.open; close(); setTimeout(() => { try { fn(); } catch (e) { console.error(e); } }, 80); }, 900);
        return;
      }
      finish(a, face);
    });
  }
  // aktivitenin bedeli ve etkileri; poz ve yanındakiler
  // Deneyim sahnesi (js/xp.js): mekânı açar, karakter aktivitenin yerine yürür ve pozunu alır, ~2,5 sn sonra cb.
  // Ödül vermez, token ya da para harcamaz, haftalık kullanım sayacına yazmaz (bunları çağıran zaten yaptı).
  // Mekân açılamazsa / yol yoksa da cb mutlaka bir kez çağrılır.
  function stage(k, id, cb) {
    let done = false;
    const fin = () => { if (done) return; done = true; clearTimeout(guard); try { if (cb) cb(); } catch (e) { console.error(e); } };
    const guard = setTimeout(fin, 15000);
    try { if (P) close(); open(k); } catch (e) { console.error(e); return fin(); }
    if (!P || !P.def || P.def.k !== k) return fin();
    const def = P.def, t0 = Date.now();
    const after = () => setTimeout(fin, 2600);
    const cheer = () => { P.pl.anchor = { x: P.pl.x + 0.5, z: P.pl.y + 0.5, y: 0, face: P.pl.face || 0, pose: 'cheer', t: 3 }; after(); };
    const run = () => {
      if (!P || P.def !== def) return fin();
      if (!P.raf || !P.char || !P.pl) { if (Date.now() - t0 > 12000) return fin(); setTimeout(run, 250); return; }
      let a = null; try { a = actsNow().find((x) => x.id === id) || null; } catch (e) { a = null; }
      if (!a || a.ui || a.open || a.at === 'shore' || P.ui) return cheer();
      let tiles = null, target = null;
      if (Array.isArray(a.at)) { tiles = [a.at]; target = [a.at[0] + 0.5, a.at[1] + 0.5]; }
      else if (String(a.at).indexOf('npc:') === 0) { const n = P.npcs.find((x) => x.id === a.at.slice(4)); if (!n || !n.ch) return cheer(); tiles = [[Math.floor(n.x), Math.floor(n.z)]]; target = [n.x, n.z]; }
      else {
        const it = def.items.find((x) => x.id === a.at); if (!it) return cheer();
        const f = fpOf(it); tiles = []; for (let x = f.x; x < f.x + f.w; x++) for (let y = f.y; y < f.y + f.d; y++) tiles.push([x, y]);
        const sw = a.seat != null ? seatWorld(it, a.seat) : null; target = sw ? [sw.x, sw.z] : centerOf(it);
      }
      let t = null;
      if (Array.isArray(a.at)) { t = free(a.at[0], a.at[1]) ? a.at : null; if (t && !findPath(Math.round(P.pl.x), Math.round(P.pl.y), t[0], t[1])) t = null; } else t = approach(tiles, target[0], target[1]);
      if (!t) return cheer();
      // yürümeden doğrudan aktivitenin yanına (kart 2–3 sn içinde gelsin)
      P.pl.path = []; P.pl.cb = null; P.pl.x = t[0]; P.pl.y = t[1];
      const face = a.face != null ? a.face : Math.atan2(target[0] - (P.pl.x + 0.5), target[1] - (P.pl.y + 0.5));
      P.pl.face = face; P.zoom = Math.min(P.zoom || 1, 0.42); // karaktere yakınlaş (kamera oyuncuyu izler)
      try { poseAct(a, face); } catch (e) { console.error(e); }
      after();
    };
    setTimeout(run, 300);
  }
  // aktivitenin pozu (oturak, uzanma, eşlik edenler); finish() ve deneyim sahnesi kullanır
  function poseAct(a, face) {
    const d = P.def;
    if (a.seat != null && typeof a.at === 'string' && a.at.indexOf('npc:') !== 0) {
      const it = d.items.find((x) => x.id === a.at), sw = seatWorld(it, a.seat);
      if (a.lie && P.char.setLieHeight) P.char.setLieHeight(lieH(it));
      else if (P.char.setSeatHeight) P.char.setSeatHeight(a.seatH || sw.h || 0.45);
      // oturakta (sandalye/tabure) yapılan aktivitede ayakta pozlar oturarak sürümüne geçer: karakter oturağın içinde dik durmaz
      const SEATED = { drink: 'sitdrink', snack: 'sitsnack', read: 'sitread', sign: 'sitsign', clap: 'sitclap' };
      const ppose = !a.lie && SEATED[a.pose] ? SEATED[a.pose] : a.pose;
      P.pl.anchor = { x: sw.x, z: sw.z, y: 0, face: sw.face, pose: ppose };
      (a.with || []).forEach(([kind, seat], i) => {
        if (kind === 'gf' && !gf()) return;
        const n = P.npcs.find((x) => x.kind === kind || x.id === kind);
        const s2 = seatWorld(it, seat); if (!s2) return;
        // eşlik eden kişi oyuncunun eşyalı hareketini kopyalamaz: uygun tepki pozu
        const CP = { drink: 'sittalk', cut: 'clap', mic: 'clap', sign: 'look', sitsign: 'sittalk', bid: 'look', read: 'look', browse: 'look' };
        const pose = a.lie ? a.pose : CP[a.pose] || a.pose;
        if (n && n.ch) {
          n.sh0 = 0.45; n.x = s2.x; n.z = s2.z; n.face = s2.face; n.pose = pose;
          if (a.lie && n.ch.setLieHeight) n.ch.setLieHeight(lieH(it)); else if (n.ch.setSeatHeight) n.ch.setSeatHeight(s2.h || 0.45);
          n.ch.g.position.set(n.x, 0, n.z); n.ch.g.rotation.y = n.face; pop(n.ch.g); P.comp.push({ npc: n });
        } else {
          const ch = companion(kind, i + 1); if (!ch) return;
          if (a.lie && ch.setLieHeight) ch.setLieHeight(lieH(it)); else if (ch.setSeatHeight) ch.setSeatHeight(s2.h || 0.45);
          ch.g.position.set(s2.x, 0, s2.z); ch.g.rotation.y = s2.face; ch.setPose(pose); ch.cur = pose; pop(ch.g); P.scene.add(ch.g); P.comp.push({ ch, pose });
        }
      });
    } else {
      P.pl.anchor = { x: P.pl.x + 0.5, z: P.pl.y + 0.5, y: 0, face, pose: a.pose || 'idle', t: 6 };
      if (String(a.at).indexOf('npc:') === 0) { const n = P.npcs.find((x) => x.id === a.at.slice(4)); if (n && n.ch) { const f0 = n.face, p0 = n.pose; n.face = Math.atan2(P.pl.x + 0.5 - n.x, P.pl.y + 0.5 - n.z); if (!n.on) n.pose = 'talk'; setTimeout(() => { if (P && n) { n.face = f0; n.pose = p0; } }, 6000); } }
    }
  }
  function finish(a, face) {
    const d = P.def, p = Game.p, st = Game.state, res = [];
    const c = actCost(a);
    // önce hak ve para kontrolü (biri yoksa hiçbir şey harcanmaz); çok tokenli deneyimde ya hepsi ya hiçbiri harcanır
    const n = tokN(a);
    if (n > 0 && !canDo(n)) return toast(TK() ? 'Yıldız Tokenin kalmadı' : 'Bu hafta aksiyon hakkın kalmadı', 'bad');
    if (c && p.money < c) return toast('Yeterli paran yok', 'bad');
    P.curAct = a.id;
    if (n > 0 && !spend(res, n)) return toast(TK() ? 'Yıldız Tokenin kalmadı' : 'Bu hafta aksiyon hakkın kalmadı', 'bad');
    if (c) { if (p.money < c) return toast('Yeterli paran yok', 'bad'); p.money -= c; res.push(`-${money(c)}`); try { if (typeof StarLife !== 'undefined' && StarLife.ledger) StarLife.ledger(T2(d.n), -c, T2(a.t)); } catch (e) { /* yok */ } }
    res.en = (v) => { Player.addEnergy(p, v); res.push(`${T2('Enerji')} +${v}`); };
    res.mo = (v) => { Player.addMorale(p, v); res.push(`${T2('Moral')} +${v}`); };
    res.fam = (v) => { if (p.rel.family == null) p.rel.family = 72; p.rel.family = Math.min(100, p.rel.family + v); res.push(`${T2('Aile')} +${v}`); };
    res.train = (stat) => {
      Player.addEnergy(p, -10); res.push(`${T2('Enerji')} -10`);
      let g = 0; try { g = Player.train(p, stat, 0.9, Game.facility()) || 0; } catch (e) { g = 0; }
      const lbl = (typeof STATS !== 'undefined' && STATS.find((x) => x.k === stat)) || { l: '' };
      res.push(`${T2(lbl.l)} +${g.toFixed(2)}`);
    };
    try { a.run(res); } catch (e) { console.error(e); }
    used()[d.k + '.' + a.id] = 1;
    if (a.once) { const h = S(); if (!h.once || typeof h.once !== 'object') h.once = {}; h.once[d.k + '.' + a.id] = a.once === 'season' ? Game.state.season.year : 1; }
    poseAct(a, face);
    toast(`${T2(a.t)}: ${res.join(' · ')}`, 'good');
    Game.save();
    renderBar();
  }
  // sahil koşusu: kıyı boyunca gidip gelir
  function shoreRun(a) {
    const d = P.def, y = d.water;
    let x0 = 1, x1 = d.W - 2;
    while (x0 < x1 && !free(x0, y)) x0++;
    while (x1 > x0 && !free(x1, y)) x1--;
    // oyuncuya yakın ~12 karelik bir parça koşulur
    const px = Math.round(P.pl.x); if (x1 - x0 > 12) { x0 = Math.max(x0, Math.min(px - 6, x1 - 12)); while (x0 < x1 && !free(x0, y)) x0++; x1 = Math.min(x1, x0 + 12); while (x1 > x0 && !free(x1, y)) x1--; }
    // kıyı boyunca engellerin etrafından dolaşan gerçek yol (gidiş + dönüş)
    const go = x1 - x0 >= 3 ? findPath(x0, y, x1, y) : null;
    if (!go || !go.length) { toast('Oraya yol yok', 'bad'); return; }
    const back = findPath(x1, y, x0, y) || [];
    walkTo(x0, y, () => {
      if (!P) return;
      P.pl.path = go.concat(back); P.pl.speed = 5.2; P.pl.runPose = 'run'; P.recenter = true;
      P.pl.cb = () => { if (!P) return; P.pl.speed = 3.1; P.pl.runPose = null; P.pl.face = Math.PI * 0.25; finish(Object.assign({}, a, { pose: 'cheer' }), Math.PI * 0.25); };
    });
  }

  // ---------- mekân içi arayüzler: berber koltuğu, terzi aynası (canlı 3D önizleme) ----------
  function forcedOutfit() { return P.def.outfit || (P.def.k === 'beach' ? 'swim' : null); }
  // oyuncunun karakterini (önizleme ya da kayıtlı görünümle) yeniden kur; yeri ve pozu korunur
  function rebuildChar(over) {
    if (!P || !P.scene || !P.char) return;
    const old = P.char, nc = playerChar(forcedOutfit(), over);
    if (!nc || !nc.g) return;
    nc.g.position.copy(old.g.position); nc.g.rotation.y = old.g.rotation.y;
    const a = P.pl.anchor;
    if (a && a.sh && nc.setSeatHeight) nc.setSeatHeight(a.sh);
    if (nc.hc) { const want = a ? a.pose : 'idle'; nc.setPose(want); nc.cur = want; for (let i = 0; i < 6; i++) nc.update(0.1); }
    P.scene.add(nc.g); P.char = nc;
    P.scene.remove(old.g);
    try { if (old.dispose) old.dispose(); else K.disposeTree(old.g); } catch (e) { /* yok */ }
  }
  function queuePreview(over) { if (!P) return; clearTimeout(P.pvT); P.pvT = setTimeout(() => { if (P && P.ui) rebuildChar(over); }, 60); }
  function openUI(a) {
    const d = P.def, it = d.items.find((x) => x.id === a.at); if (!it) return;
    const sw = seatWorld(it, a.seat || 0); if (!sw) return;
    const o = P.objs[it.id], ud = (o && o.model && o.model.userData) || {};
    const stand = a.pose !== 'sit', h = stand ? (ud.standH || 0) : (sw.h || 0.45);
    if (!stand && P.char.setSeatHeight) P.char.setSeatHeight(h);
    P.pl.anchor = { x: sw.x, z: sw.z, y: stand ? h : 0, face: sw.face, pose: a.pose || 'idle', sh: stand ? null : h };
    if (a.npc) { const n = P.npcs.find((x) => x.id === a.npc); if (n && n.ch) { P.uiNpc = { n, face: n.face, pose: n.pose }; n.face = Math.atan2(sw.x - n.x, sw.z - n.z); n.pose = a.npcPose || 'talk'; } }
    if (a.ui === 'barber') { const c = barberCur(); P.ui = { k: 'barber', act: a, tab: 'hair', cat: hairCat(c.style), o: c, d: Object.assign({}, c) }; }
    else if (a.ui === 'tattoo') { const c = tatCur(); P.ui = { k: 'tattoo', act: a, slot: 'arm', o: c, d: Object.assign({}, c) }; queuePreview(tatOver(c)); }
    else {
      const u = { k: 'ward', act: a };
      u.st = wardOpen('tailor', { preview: (over) => queuePreview(over), done: (saved) => closeUI(saved), tok: (cb) => uiTok(u, cb), say: (m, t) => toast(m, t), redraw: () => { if (P && P.ui === u) renderBar(); } });
      P.ui = u;
    }
    focusIn(P.ui.k === 'barber' ? 'head' : P.ui.k === 'tattoo' ? P.ui.slot : 'body');
    renderBar();
  }
  function closeUI(applied) {
    if (!P || !P.ui) return;
    P.ui = null; clearTimeout(P.pvT); clearTimeout(P.doneT);
    focusOut();
    if (P.uiNpc) { const q = P.uiNpc; q.n.face = q.face; q.n.pose = q.pose; P.uiNpc = null; }
    rebuildChar();
    if (P.pl.anchor) P.pl.anchor.t = applied ? 3 : 0.5;
    renderBar();
  }
  // uygulandıktan sonra kısa bir onay görünümü: kamera yakında kalır, sonra arayüz kapanır
  function showDone(u, ms) {
    u.done = true; renderBar();
    clearTimeout(P.doneT); P.doneT = setTimeout(() => { if (P && P.ui === u) closeUI(true); }, ms || 2600);
  }
  // mekân arayüzünde 1 Yıldız Token: bitmişse Tokens.ask (reklam / bilgi), kazanılırsa işlem kaldığı yerden sürer
  function uiTok(u, cb) {
    if (!P || P.ui !== u) return;
    if (!canDo()) { if (TK()) Tokens.ask(() => { if (P && P.ui === u) uiTok(u, cb); }); else toast('Bu hafta aksiyon hakkın kalmadı', 'bad'); return; }
    const res = []; P.curAct = u.act.id;
    if (!spend(res)) return;
    const key = P.def.k + '.' + u.act.id, wk = used();
    if (!wk[key]) { wk[key] = 1; Player.addMorale(Game.p, 2); res.push(`${T2('Moral')} +2`); }
    toast(res.join(' · '), 'good');
    cb();
  }
  // ----- ortak parçalar: sekmeler, kartlar, renk yuvarlakları, sabit alt çubuk -----
  function uiTag() { return canDo() ? `1 ⭐ ${T2('token')}` : TK() && Tokens.canAd() ? `📺 ${T2('Reklam izle')}` : T2('Token kalmadı'); }
  function uiHead(ic, title) { return `<div class="p3-uh"><b>${ic} ${esc(T2(title))}</b><small>${esc(T2('Bakiye'))}: ${esc(money(Game.p.money))}</small></div>`; }
  function uiTabs(list, cur, pre, attr) { return `<div class="p3-seg" role="tablist">${list.map(([k, n, dot]) => `<button type="button" role="tab" aria-selected="${cur === k}" class="${cur === k ? 'on' : ''}" ${attr || 'data-p3ui'}="${pre}${k}">${esc(T2(n))}${dot ? '<i class="p3-dot"></i>' : ''}</button>`).join('')}</div>`; }
  function uiCard(key, on, img, label, attr) { return `<button type="button" class="p3-card${on ? ' on' : ''}" ${attr || 'data-p3ui'}="${key}" aria-pressed="${on}">${img ? `<img src="${img}" alt="">` : ''}<span>${esc(T2(label))}</span></button>`; }
  function uiSwatches(list, cur, pre) {
    const sel = list.find((x) => x[0] === cur);
    return `<div class="p3-sel">${esc(T2('Seçili'))}: <b>${esc(T2(sel ? sel[1] : '-'))}</b></div><div class="p3-sws">${list.map(([c, n]) => `<button type="button" class="p3-swc${c === cur ? ' on' : ''}${c ? '' : ' none'}"${c ? ` style="--c:${c}"` : ''} data-p3ui="${pre}${c}" aria-label="${esc(T2(n))}" title="${esc(T2(n))}"></button>`).join('')}</div>`;
  }
  function uiFoot(changes, c, extra, hint) {
    const poor = c > 0 && Game.p.money < c, on = changes.length > 0;
    const sum = on ? `<span>${esc(changes.join(' · '))}${extra ? `<small>${esc(extra)}</small>` : ''}</span><b class="${poor ? 'bad' : ''}">${poor ? esc(T2('Yeterli paran yok')) : `${esc(uiTag())}${c ? ' · ' + esc(money(c)) : ''}`}</b>`
      : `<span class="p3-hint">${esc(T2(hint))}</span>`;
    return `<div class="p3-foot"><div class="p3-sum">${sum}</div><div class="h3-tools"><button type="button" class="h3-btn ghost" data-p3ui="cancel">${esc(T2('Vazgeç'))}</button><button type="button" class="h3-btn" data-p3ui="ok" ${on && !poor ? '' : 'disabled'}>${esc(T2('Uygula'))}</button></div></div>`;
  }
  function uiDone(ic, title, sub) {
    return `<div class="p3-ui p3x"><div class="p3-done"><i>${ic}</i><b>✓ ${esc(T2(title))}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div><div class="p3-foot"><div class="h3-tools"><button type="button" class="h3-btn" data-p3ui="close">${esc(T2('Tamam'))}</button></div></div></div>`;
  }
  // ----- berber -----
  const HCAT = [
    ['short', 'Kısa', ['short', 'buzz', 'crew', 'fade', 'crop', 'flattop', 'undercut']],
    ['mid', 'Orta', ['quiff', 'pompadour', 'slick', 'side', 'bowl', 'wavy', 'spiky']],
    ['long', 'Uzun', ['long', 'pony', 'mullet', 'bun', 'topknot']],
    ['curl', 'Kıvırcık & Örgü', ['curly', 'curltop', 'afro', 'dreads', 'braids']],
    ['spec', 'Özel', ['mohawk', 'fauxhawk', 'design', 'bald']],
  ];
  const hairCat = (st) => (HCAT.find((c) => c[2].indexOf(st) >= 0) || HCAT[0])[0];
  function barberCur() {
    const L = look3(meLook()), b = beardKey(L.beard);
    return { style: HAIRMAP[L.style] ? L.style : 'short', hair: HEX.test(L.hair || '') ? L.hair : '#2b1d14', tips: L.tips || '', beard: BEARDMAP[b] ? b : '0' };
  }
  function barberPrice(u) {
    const d = u.d, o = u.o;
    const usd = (d.style !== o.style ? 25 : 0) + (d.hair !== o.hair ? 35 : 0) + (d.tips !== o.tips ? (d.tips ? 30 : 10) : 0) + (d.beard !== o.beard ? 12 : 0);
    return usd ? cost(usd, 0.004) : 0;
  }
  function barberLook(d) { const L = meLook(); return { skin: L.skin, hair: d.hair, style: d.style, bald: d.style === 'bald', beard: d.beard === '0' ? false : d.beard, tips: d.tips || undefined, tat: L.tat }; }
  function barberHTML(u) {
    const d = u.d, skin = HEX.test(meLook().skin || '') ? meLook().skin : '#dda67d';
    if (u.done) return uiDone('💈', 'Yeni görünümün hazır', `${T2(HAIRMAP[d.style][1])}${d.beard !== '0' ? ' · ' + T2(BEARDMAP[d.beard][1]) : ''}`);
    let body = '';
    if (u.tab === 'hair') {
      const cat = HCAT.find((c) => c[0] === u.cat) || HCAT[0];
      body = `<div class="p3-pills">${HCAT.map((c) => `<button type="button" class="${c[0] === cat[0] ? 'on' : ''}" data-p3ui="cat:${c[0]}">${esc(T2(c[1]))}${c[0] !== cat[0] && c[2].indexOf(d.style) >= 0 ? '<i class="p3-dot"></i>' : ''}</button>`).join('')}</div>
        <div class="p3-grid">${cat[2].map((k) => uiCard('st:' + k, d.style === k, hairIcon(k, d.hair, skin, d.tips), HAIRMAP[k][1])).join('')}</div>`;
    } else if (u.tab === 'col') body = uiSwatches(HCOLS, d.hair, 'hc:');
    else if (u.tab === 'tips') body = uiSwatches(TIPS, d.tips, 'tp:') + (d.style === 'bald' ? `<p class="p3-note">${esc(T2('Kel modelde uç boyası görünmez.'))}</p>` : '');
    else body = `<div class="p3-grid">${BEARDC.map((b) => uiCard('bd:' + b[0], d.beard === b[0], beardIcon(b[0], d.hair, skin), b[1])).join('')}</div>`;
    const o = u.o, ch = [['style', 'Saç modeli'], ['hair', 'Renk'], ['beard', 'Sakal'], ['tips', 'Uç boyası']].filter(([k]) => d[k] !== o[k]).map((x) => T2(x[1]));
    const tabs = [['hair', 'Saç modeli', d.style !== o.style], ['col', 'Renk', d.hair !== o.hair], ['beard', 'Sakal', d.beard !== o.beard], ['tips', 'Uç boyası', d.tips !== o.tips]];
    return `<div class="p3-ui p3x">${uiHead('💈', 'Berber koltuğu')}${uiTabs(tabs, u.tab, 'tab:')}
      <div class="p3-body" data-keep="b-${u.tab}-${u.cat}">${body}</div>
      ${uiFoot(ch, barberPrice(u), used()[P.def.k + '.' + u.act.id] ? '' : T2('Moral +3'), 'Bir model, renk ya da sakal seç; önizleme karakterinde görünür.')}</div>`;
  }
  function barberClick(v) {
    const u = P && P.ui; if (!u || u.k !== 'barber') return;
    const i = v.indexOf(':'), cmd = i < 0 ? v : v.slice(0, i), val = i < 0 ? '' : v.slice(i + 1);
    if (u.done) { if (cmd === 'close' || cmd === 'cancel') closeUI(true); return; }
    if (cmd === 'tab' && ['hair', 'col', 'beard', 'tips'].indexOf(val) >= 0) { u.tab = val; renderBar(); return; }
    if (cmd === 'cat' && HCAT.some((c) => c[0] === val)) { u.cat = val; renderBar(); return; }
    if (cmd === 'cancel') { closeUI(false); return; }
    if (cmd === 'ok') { barberApply(); return; }
    if (cmd === 'st' && HAIRMAP[val]) u.d.style = val;
    else if (cmd === 'hc' && HCOLS.some((h) => h[0] === val)) u.d.hair = val;
    else if (cmd === 'tp' && TIPS.some((t) => t[0] === val)) u.d.tips = val;
    else if (cmd === 'bd' && BEARDMAP[val]) u.d.beard = val;
    else return;
    queuePreview({ look: barberLook(u.d) });
    renderBar();
  }
  function barberApply() {
    const u = P && P.ui; if (!u || u.k !== 'barber' || u.done || sameJ(u.d, u.o)) return;
    const p = Game.p, c = barberPrice(u);
    if (c && p.money < c) return toast('Yeterli paran yok', 'bad');
    if (!canDo()) { if (TK()) Tokens.ask(() => { if (P && P.ui === u) barberApply(); }); else toast('Bu hafta aksiyon hakkın kalmadı', 'bad'); return; }
    const res = []; P.curAct = u.act.id;
    if (!spend(res)) return;
    if (c) { p.money -= c; res.push(`-${money(c)}`); try { if (typeof StarLife !== 'undefined' && StarLife.ledger) StarLife.ledger(T2(P.def.n), -c, T2(u.act.t)); } catch (e) { /* yok */ } }
    // 2D görünüm (Sprites) en yakın modelle güncellenir; 3D model h3/b3 alanlarında saklanır
    const L = Object.assign({}, p.look || ((typeof Sprites !== 'undefined' && Sprites.look) ? Sprites.look(7) : {}));
    const s2 = HAIRMAP[u.d.style][2];
    L.style = s2; L.bald = s2 === 'bald'; L.h3 = u.d.style; L.h3s = s2; L.hair = u.d.hair;
    if (u.d.tips) L.tips = u.d.tips; else delete L.tips;
    const b2 = BEARDMAP[u.d.beard][2];
    L.beard = b2 === '0' ? false : b2; L.b3 = u.d.beard; L.b3s = beardKey(L.beard);
    p.look = L;
    try { if (typeof SocialArt !== 'undefined' && SocialArt.cache) SocialArt.cache.clear(); } catch (e) { /* yok */ }
    const key = P.def.k + '.' + u.act.id, wk = used();
    if (!wk[key]) {
      wk[key] = 1; Player.addMorale(p, 3); res.push(`${T2('Moral')} +3`);
      if (pro()) { Player.addRel(p, 'fans', 1); res.push(`${T2('Taraftar')} +1`); }
      try { if (typeof Social !== 'undefined' && Social.post) Social.post('daily', T2('Yeni tarz, yeni enerji.'), 1.1); } catch (e) { /* yok */ }
    }
    u.o = Object.assign({}, u.d);
    toast(`${T2(u.act.t)}: ${res.join(' · ')}`, 'good');
    Game.save();
    P.yaw = 0; P.pitch = 0;
    showDone(u, 2600);
  }
  // ----- dövme stüdyosu: yer + desen seç, karakterde canlı önizleme; p.look.tat'ta saklanır -----
  const TATS = [['', 'Yok'], ['rose', 'Gül'], ['lion', 'Aslan başı'], ['script', 'Yazı'], ['roman', 'Roma rakamı'], ['tribal', 'Tribal'], ['star', 'Yıldız deseni'], ['ball', 'Futbol topu'], ['crown', 'Taç'], ['anchor', 'Çapa']];
  const TSLOTS = [['arm', 'Sağ ön kol'], ['arm2', 'Sol ön kol'], ['up', 'Üst kol'], ['neck', 'Boyun'], ['chest', 'Göğüs']];
  function tatCur() {
    const t = (Game.p.look && Game.p.look.tat) || {}, o = {};
    TSLOTS.forEach(([k]) => { o[k] = TATS.some((d) => d[0] && d[0] === t[k]) ? t[k] : ''; });
    return o;
  }
  function tatClean(d) { const o = {}; TSLOTS.forEach(([k]) => { if (d[k]) o[k] = d[k]; }); return o; }
  // önizlemede üst çıplak (kol, boyun, göğüs görünsün); kayıtlı kıyafet değişmez, arayüz kapanınca geri gelir
  function tatOver(d) { return { look: Object.assign({}, meLook(), { tat: tatClean(d) }), bare: true }; }
  function tatPrice(u) {
    let usd = 0;
    TSLOTS.forEach(([k]) => { if (u.d[k] !== u.o[k]) usd += u.d[k] ? (u.act.usd || 150) : 60; });
    return usd ? cost(usd, u.act.wk || 0.01) : 0;
  }
  const tatName = (k) => (TATS.find((t) => t[0] === k) || TATS[0])[1];
  const slotName = (k) => (TSLOTS.find((t) => t[0] === k) || TSLOTS[0])[1];
  function tatHTML(u) {
    const d = u.d, skin = HEX.test(meLook().skin || '') ? meLook().skin : '#dda67d';
    if (u.done) return uiDone('🖋️', u.added ? 'Dövmen hazır' : 'Dövme kaldırıldı', u.added ? `${T2(tatName(d[u.slot]))} · ${T2(slotName(u.slot))}` : '');
    const tabs = TSLOTS.map(([k, n]) => [k, n, !!d[k]]);
    const body = `<div class="p3-grid">${TATS.map((t) => uiCard('td:' + t[0], d[u.slot] === t[0], tatIcon(t[0], skin), t[1])).join('')}</div>`
      + (u.slot === 'chest' ? `<p class="p3-note">${esc(T2('Göğüs dövmesi yalnız üstün çıplakken (sahil, havuz) görünür.'))}</p>` : '');
    const ch = TSLOTS.filter(([k]) => d[k] !== u.o[k]).map(([k, n]) => `${T2(n)}: ${T2(tatName(d[k]))}`);
    return `<div class="p3-ui p3x">${uiHead('🖋️', 'Dövme koltuğu')}${uiTabs(tabs, u.slot, 'ts:')}
      <div class="p3-body" data-keep="t-${u.slot}">${body}</div>
      ${uiFoot(ch, tatPrice(u), used()[P.def.k + '.' + u.act.id] ? '' : T2('Moral +4'), 'Bir yer ve desen seç; önizleme karakterinde görünür.')}</div>`;
  }
  function tatClick(v) {
    const u = P && P.ui; if (!u || u.k !== 'tattoo') return;
    const i = v.indexOf(':'), cmd = i < 0 ? v : v.slice(0, i), val = i < 0 ? '' : v.slice(i + 1);
    if (u.done) { if (cmd === 'close' || cmd === 'cancel') closeUI(true); return; }
    if (cmd === 'ts' && TSLOTS.some((x) => x[0] === val)) { u.slot = val; setFocus(val); renderBar(); return; }
    if (cmd === 'cancel') { closeUI(false); return; }
    if (cmd === 'ok') { tatApply(); return; }
    if (cmd !== 'td' || !TATS.some((t) => t[0] === val)) return;
    u.d[u.slot] = val;
    queuePreview(tatOver(u.d));
    renderBar();
  }
  function tatApply() {
    const u = P && P.ui; if (!u || u.k !== 'tattoo' || u.done || sameJ(u.d, u.o)) return;
    const p = Game.p, c = tatPrice(u);
    if (c && p.money < c) return toast('Yeterli paran yok', 'bad');
    if (!canDo()) { if (TK()) Tokens.ask(() => { if (P && P.ui === u) tatApply(); }); else toast('Bu hafta aksiyon hakkın kalmadı', 'bad'); return; }
    const res = []; P.curAct = u.act.id;
    if (!spend(res)) return;
    if (c) { p.money -= c; res.push(`-${money(c)}`); try { if (typeof StarLife !== 'undefined' && StarLife.ledger) StarLife.ledger(T2(P.def.n), -c, T2(u.act.t)); } catch (e) { /* yok */ } }
    const L = Object.assign({}, p.look || ((typeof Sprites !== 'undefined' && Sprites.look) ? Sprites.look(7) : {}));
    const t = tatClean(u.d);
    if (Object.keys(t).length) L.tat = t; else delete L.tat;
    p.look = L;
    const key = P.def.k + '.' + u.act.id, wk = used();
    const newly = TSLOTS.find(([k]) => u.d[k] && u.d[k] !== u.o[k]), added = !!newly;
    if (!wk[key] && added) {
      wk[key] = 1;
      res.mo = (v) => { Player.addMorale(p, v); res.push(`${T2('Moral')} +${v}`); };
      try { if (u.act.run) u.act.run(res); } catch (e) { console.error(e); }
    }
    u.o = Object.assign({}, u.d);
    toast(`${T2(u.act.t)}: ${res.join(' · ')}`, 'good');
    Game.save();
    // onay görünümü: yeni dövmenin olduğu yere yakın çekim
    u.added = added; if (newly) { u.slot = newly[0]; setFocus(newly[0]); }
    P.yaw = 0; P.pitch = 0;
    queuePreview(tatOver(u.d));
    showDone(u, 3200);
  }
  // ---------- arayüz ----------
  function toast(msg, type) {
    if (!P) return;
    const t = P.el.querySelector('.h3-toast'); if (!t) return;
    const d = document.createElement('div'); d.className = 'h3-t ' + (type || ''); d.textContent = T2(msg);
    t.appendChild(d); setTimeout(() => d.remove(), 2600);
  }
  // ---------- Yıldız Token: her aktivite 1 token (js/tokens.js). Bitince bedava oyuncu reklamla +1 alır (haftada 2) ----------
  const TK = () => typeof Tokens !== 'undefined';
  // aktivitenin token bedeli: a.tok (varsayılan 1, 0 = ücretsiz)
  function tokN(a) { if (!a || a.tok == null) return 1; const v = Math.floor(+a.tok); return v > 0 ? v : 0; }
  function canDo(n) { n = n == null ? 1 : n; if (n <= 0) return true; return TK() ? (n === 1 ? Tokens.has() : Tokens.left() >= n) : Game.state.ap >= n; }
  // bir kez yapılan deneyim (a.once: true = kariyerde bir kez, 'season' = sezonda bir kez)
  function onceDone(a) {
    if (!a || !a.once || !P) return false;
    const h = S(), v = h.once && h.once[P.def.k + '.' + a.id];
    return a.once === 'season' ? v === Game.state.season.year : !!v;
  }
  // n token harcar: ya hepsi ya hiçbiri; tek bir 'sf:token' olayı ({ n }) gönderilir
  let MUTE = false;
  try { window.addEventListener('sf:token', (e) => { if (MUTE) e.stopImmediatePropagation(); }, true); } catch (e) { /* yok */ }
  function spendN(n, ctx) {
    n = Math.max(1, Math.floor(+n) || 1);
    if (!TK()) { if (Game.state.ap < n) return false; Game.state.ap -= n; return 'ap'; }
    if (n === 1) return Tokens.spend(ctx);
    if (Tokens.left() < n) return false;
    const srcs = {}; let first = false, got = 0;
    MUTE = true;
    try { for (let i = 0; i < n; i++) { const s = Tokens.spend(ctx); if (!s) break; got++; srcs[s] = (srcs[s] || 0) + 1; if (!first) first = s; } } finally { MUTE = false; }
    if (!got) return false;
    try { document.dispatchEvent(new CustomEvent('sf:token', { detail: Object.assign({ src: first, n: got, srcs }, ctx || {}) })); } catch (e) { /* yok */ }
    return first;
  }
  function spend(res, n) {
    n = n == null ? 1 : n;
    if (!TK()) { if (Game.state.ap < n) return false; Game.state.ap -= n; res.unshift(`-${n} ${T2('aksiyon')}`); return true; }
    const src = spendN(n, { k: P ? P.def.k : '', a: P ? P.curAct : '' });
    if (!src) return false;
    res.unshift(`-${n} ⭐ ${T2('Yıldız Token')}`);
    return true;
  }
  // çok tokenli deneyim için token yetmiyor: kaç token gerektiği, reklam (varsa) ve token mağazası
  function tokAskHTML(n) {
    const have = TK() ? Tokens.left() : Game.state.ap, ad = TK() && Tokens.canAd();
    return `<b>⭐ ${esc(T2('Bu deneyim için {n} Yıldız Token gerekiyor').replace('{n}', n))}</b><p>${esc(T2('Sende {h} token var. {m} token daha gerekiyor.').replace('{h}', have).replace('{m}', Math.max(0, n - have)))}</p>${ad ? `<small>${esc(T2(Tokens.per('Bu hafta kalan reklam hakkı', 'Bugün kalan reklam hakkı')))}: ${Tokens.adsLeft()}/${Tokens.adMax()}</small>` : ''}`;
  }
  function askTok(a, n) {
    const v = P.el.querySelector('.h3-view'); const old = v.querySelector('.p3-ask'); if (old) old.remove();
    const ad = TK() && Tokens.canAd(), shop = TK() && typeof Tokens.shop === 'function';
    const d = document.createElement('div'); d.className = 'p3-ask';
    d.innerHTML = `<div class="p3-card">${tokAskHTML(n)}${ad ? `<button type="button" class="h3-btn" data-p3="ad">📺 ${esc(T2('Reklam izle'))} (+1)</button>` : ''}${shop ? `<button type="button" class="h3-btn${ad ? ' ghost' : ''}" data-p3="shop">🛒 ${esc(T2('Token satın al'))}</button>` : ''}<button type="button" class="h3-btn ghost" data-p3="noad">${esc(T2('Vazgeç'))}</button></div>`;
    v.appendChild(d); P.askAct = a.id;
  }
  // mekân dışında (ör. havalimanından açılan seyahat penceresi) çok tokenli harcama; after(): token kazanıldıysa
  // (reklamla ya da token mağazasından satın alınca) işlem kaldığı yerden sürer
  function askTokModal(n, after) {
    if (!TK()) { if (Game.toast) Game.toast(T2('Bu hafta aksiyon hakkın kalmadı'), 'bad'); return; }
    const ad = Tokens.canAd(), btns = [];
    if (ad) btns.push({ t: Paywall.cta(Icon('play'), `${esc(T2('Reklam izle'))} (+1)`), cls: 'btn-big pw-cta', fn: () => { Tokens.watchAd().then((ok) => { if (ok) { if (after) after(); } else if (Game.toast) Game.toast(T2('Reklam tamamlanmadı'), 'bad'); }); } });
    if (typeof Tokens.shop === 'function') btns.push({ t: ad ? esc(T2('Token satın al')) : Paywall.cta(Icon('shop'), esc(T2('Token satın al'))), cls: ad ? 'btn-ghost' : 'btn-big pw-cta', fn: () => setTimeout(() => Tokens.shop({ need: n, after }), 60) });
    btns.push({ t: T2('Vazgeç'), cls: 'btn-ghost pw-link' });
    Paywall.open({ kind: 'tok', mini: true, title: esc(T2('Yıldız Token yetmiyor')), hero: ad ? `<span class="pw-pill">${esc(T2(Tokens.per('Bu hafta kalan reklam hakkı', 'Bugün kalan reklam hakkı')))}:<b>${Tokens.adsLeft()}/${Tokens.adMax()}</b></span>` : '', body: Paywall.need(n, Tokens.left()), btns });
  }
  // token alındıktan sonra aynı mekândaki aktiviteye kaldığı yerden devam (mekân hâlâ açıksa)
  function resumeAct(id, def) {
    return () => { if (!P || P.def !== def || !P.ren || P.ui) return; const a = actsNow().find((z) => z.id === id); if (a) useAct(a); };
  }
  function askAd(a) {
    if (!TK() || !Tokens.canAd()) { if (TK()) Tokens.ask(resumeAct(a.id, P.def)); else toast('Bu hafta aksiyon hakkın kalmadı', 'bad'); return; }
    const v = P.el.querySelector('.h3-view'); const old = v.querySelector('.p3-ask'); if (old) old.remove();
    const d = document.createElement('div'); d.className = 'p3-ask';
    d.innerHTML = `<div class="p3-card"><b>⭐ ${esc(T2('Yıldız Tokenin bitti'))}</b><p>${esc(T2('Kısa bir reklam izleyerek 1 Yıldız Token kazanabilirsin.'))}</p><small>${esc(T2(Tokens.per('Bu hafta kalan reklam hakkı', 'Bugün kalan reklam hakkı')))}: ${Tokens.adsLeft()}/${Tokens.adMax()}</small><button type="button" class="h3-btn" data-p3="ad">📺 ${esc(T2('Reklam izle'))}</button>${typeof Tokens.shop === 'function' ? `<button type="button" class="h3-btn ghost" data-p3="shop">🛒 ${esc(T2('Token satın al'))}</button>` : ''}<button type="button" class="h3-btn ghost" data-p3="noad">${esc(T2('Vazgeç'))}</button></div>`;
    v.appendChild(d); P.askAct = a.id;
  }
  function watchAd() {
    const q = P.el.querySelector('.p3-ask'); if (q) q.remove();
    const id = P.askAct; P.askAct = null;
    if (!TK() || !Tokens.canAd()) return toast('Reklam şu an hazır değil', 'bad');
    Tokens.watchAd().then((ok) => {
      if (!P) return;
      if (!ok) return toast('Reklam tamamlanmadı', 'bad');
      renderBar();
      const a = actsNow().find((z) => z.id === id); if (a) useAct(a);
    });
  }
  // yeniden çizimde kaydırılan listeler yerinde kalsın (aynı sekmede)
  function keepScroll(root, fn) {
    const m = {}; root.querySelectorAll('[data-keep]').forEach((e) => { m[e.dataset.keep] = [e.scrollLeft, e.scrollTop]; });
    fn();
    root.querySelectorAll('[data-keep]').forEach((e) => { const v = m[e.dataset.keep]; if (v) { e.scrollLeft = v[0]; e.scrollTop = v[1]; } });
  }
  function renderBar() {
    if (!P) return;
    const st = Game.state, u = used(), ap = P.el.querySelector('.h3-ap'); if (ap) ap.textContent = TK() ? Tokens.left() : st.ap;
    const bar = P.el.querySelector('.h3-bar');
    bar.classList.toggle('p3-uibar', !!P.ui);
    if (P.ui) { keepScroll(bar, () => { bar.innerHTML = P.ui.k === 'barber' ? barberHTML(P.ui) : P.ui.k === 'tattoo' ? tatHTML(P.ui) : wardHTML(P.ui.st); }); return; }
    const acts = actsNow().map((a) => {
      const od = !a.open && !a.ui && onceDone(a), done = od || (!a.open && !a.ui && !!u[P.def.k + '.' + a.id]), c = actCost(a), n = tokN(a);
      const tag = n === 0 ? T2(a.free || 'Ücretsiz') : canDo(n) ? (TK() ? `${n} ⭐ ${T2('token')}` : n === 1 ? T2('1 aksiyon') : `${n} ${T2('aksiyon')}`) : n > 1 ? `${n} ⭐ ${T2('token gerekli')}` : TK() && Tokens.canAd() ? `📺 ${T2('Reklam izle')}` : T2('Token kalmadı');
      const sub = a.open ? `<small>${esc(T2(a.d()))}</small>` : done ? `<small>${esc(T2(od ? (a.once === 'season' ? 'Bu sezon yapıldı' : 'Tamamlandı') : 'Bu hafta yapıldı'))}</small>` : `<small class="h3-cost">${esc(tag)}${c ? ' · ' + esc(money(c)) : ''}</small><small>${esc(T2(a.d()))}</small>`;
      return `<button type="button" class="h3-act${done ? ' done' : ''}${n > 1 && !done && !a.open && !a.ui ? ' p3-big' : ''}" data-p3act="${a.id}"><i>${a.ic}</i><b>${esc(T2(a.t))}</b>${sub}</button>`;
    }).join('');
    bar.innerHTML = `<div class="h3-acts">${acts}</div><div class="h3-tools"><button type="button" class="h3-btn ghost" data-p3="map">🗺️ ${esc(T2('Haritaya dön'))}</button><button type="button" class="h3-btn ghost" data-p3="home">🏠 ${esc(T2('Eve git'))}</button></div>`;
  }
  function onTap(e) {
    if (!P || !P.ren || P.ui) return;
    const b = P.cv.getBoundingClientRect();
    const v2 = new T.Vector2((e.clientX - b.left) / b.width * 2 - 1, -(e.clientY - b.top) / b.height * 2 + 1);
    P.ray.setFromCamera(v2, P.cam);
    const hits = P.ray.intersectObjects(P.room.children, true);
    for (const h of hits) {
      let ob = h.object; while (ob && !ob.userData.item && !ob.userData.floor) ob = ob.parent;
      if (!ob) continue;
      if (ob.userData.item && !ob.userData.item.walk) {
        const a = actsNow().find((x) => x.at === ob.userData.item.id);
        if (a) useAct(a);
        return;
      }
      const tx = Math.floor(h.point.x), ty = Math.floor(h.point.z);
      if (free(tx, ty)) walkTo(tx, ty);
      return;
    }
  }
  function onClick(e) {
    const t = e.target.closest && e.target.closest('[data-p3],[data-p3act],[data-p3ui],[data-wd]');
    if (!t || !P) return;
    if (t.dataset.wd != null) { if (P.ui && P.ui.k === 'ward' && wardClick(P.ui.st, t.dataset.wd) && P && P.ui) renderBar(); return; }
    if (t.dataset.p3ui != null) { if (P.ui && P.ui.k === 'tattoo') tatClick(t.dataset.p3ui); else barberClick(t.dataset.p3ui); return; }
    if (t.dataset.p3act) { const a = actsNow().find((x) => x.id === t.dataset.p3act); if (a && P.ren) useAct(a); return; }
    const k = t.dataset.p3;
    if (k === 'ad') return watchAd();
    if (k === 'noad') { const q = P.el.querySelector('.p3-ask'); if (q) q.remove(); P.askAct = null; return; }
    if (k === 'shop') {
      const q = P.el.querySelector('.p3-ask'); if (q) q.remove();
      const id = P.askAct, a0 = actsNow().find((z) => z.id === id); P.askAct = null;
      // satın alma bakiyeyi yeterli kılarsa mağaza kapanır ve aynı aktivite kaldığı yerden sürer
      if (TK() && typeof Tokens.shop === 'function') { const need = a0 ? Math.max(1, tokN(a0)) : 1, after = a0 ? resumeAct(id, P.def) : null; setTimeout(() => Tokens.shop({ need, after }), 60); }
      return;
    }
    if (k === 'close') return close();
    if (k === 'map') { close(); K.backToPhone('map'); return; }
    if (k === 'home') { close(); setTimeout(() => { if (typeof Home3D !== 'undefined') Home3D.open({ from: 'map' }); }, 40); return; }
    if (k === 'zin' || k === 'zout') P.zoom = Math.max(K.ZMIN, Math.min(K.ZMAX, (P.zoom || 1) + (k === 'zin' ? -0.15 : 0.15)));
    if ((k === 'rl' || k === 'rr') && P.focus) P.yaw = (P.yaw || 0) + (k === 'rl' ? -0.7 : 0.7);
  }
  function onWinResize() { if (P && K.fitTabs) K.fitTabs(P.el); }
  function close() {
    if (!P) return;
    P.alive = false;
    if (P.gl && K && K.glLeave) { P.gl = 0; K.glLeave(); }
    clearTimeout(P.pvT);
    if (P.raf) cancelAnimationFrame(P.raf);
    try { if (P.ro) P.ro.disconnect(); else window.removeEventListener('resize', resize); } catch (e) { /* yok */ }
    try {
      P.comp.forEach((c) => { if (c.ch && c.ch.dispose) c.ch.dispose(); });
      P.npcs.forEach((n) => { if (n.ch && n.ch.dispose) n.ch.dispose(); });
      if (P.char) { if (P.char.dispose) P.char.dispose(); else K.disposeTree(P.char.g); }
      if (P.snow && P.snow.tex) P.snow.tex.dispose();
      if (P.room) K.disposeTree(P.room);
      if (P.ren) { P.ren.dispose(); if (P.ren.forceContextLoss) P.ren.forceContextLoss(); }
      if (K.releaseShared) K.releaseShared(P.scene);
    } catch (e) { /* yok */ }
    window.removeEventListener('resize', onWinResize);
    P.el.remove();
    P = null;
    if (K.lockPage && !document.querySelector('.h3')) K.lockPage(false);
    Game.save();
    Game.render();
  }
  if (!document.getElementById('p3css')) {
    const st = document.createElement('style'); st.id = 'p3css';
    st.textContent = '.pl3 .h3-tools .h3-btn{flex:1}.pl3 .h3-house{stroke:#4a9bff}.pl3 .h3-pb i{background:#4a9bff}'
      + '.p3-ask{position:absolute;inset:0;z-index:4;display:grid;place-items:center;background:rgba(6,9,20,.55);padding:16px}'
      + '.p3-card{width:100%;max-width:320px;background:#161c36;border:1px solid rgba(255,255,255,.12);border-radius:16px;padding:16px;display:flex;flex-direction:column;gap:8px;text-align:center}'
      + '.p3-card b{font-size:17px}.p3-card p{margin:0;font-size:13px;opacity:.85}.p3-card small{font-size:12px;color:#ffcf3f}.p3-card .h3-btn{flex:none;padding:11px}'
      + '.ad-ov{z-index:9600}.p3-askm b{display:block;font-size:16px;margin-bottom:6px}.p3-askm p{margin:0 0 4px}.p3-askm small{color:#ffcf3f;font-size:12px}'
      + '.h3-act.p3-big{box-shadow:inset 0 0 0 1.5px rgba(255,207,63,.55)}.h3-act.p3-big .h3-cost{color:#ffcf3f;font-weight:700}'
      // 3D görünüm açıkken oyun pencereleri (ör. token bitti / reklam) görünümün üstünde kalsın
      + 'html.h3-lock #modal{z-index:9500}'
      // berber / gardırop arayüzü
      + '.h3-bar.p3-uibar{max-height:52vh}.p3-ui{display:flex;flex-direction:column;gap:7px}'
      // yakın çekim: döndürme düğmeleri yalnız arayüz açıkken
      + '.p3-rot{display:none}.pl3.p3-focus .p3-rot{display:block}.pl3.p3-focus .h3-zm{top:10px;bottom:auto}.pl3.p3-focus .h3-zm button{width:36px;height:36px;font-size:18px}'
      // düzenli arayüz: sekmeler, kart ızgarası, renk yuvarlakları, sabit alt çubuk
      + '.h3-bar.p3-uibar{overflow:hidden;padding-top:8px;height:50vh}.p3x{flex:1;min-height:0;gap:8px}'
      + '@media (max-height:700px){.h3-bar.p3-uibar{height:54vh;max-height:54vh}.p3x .p3-uh{display:none}.p3x{gap:6px}.p3-card img{width:38px;height:38px}.p3-foot .h3-btn{padding:9px 12px}}'
      + '.p3x .p3-uh b{font-size:14px}'
      + '.p3-seg{display:flex;gap:3px;background:rgba(255,255,255,.06);border-radius:11px;padding:3px;overflow-x:auto;scrollbar-width:none;flex:none}.p3-seg::-webkit-scrollbar{display:none}'
      + '.p3-seg button{flex:1 0 auto;position:relative;background:transparent;color:rgba(255,255,255,.78);border:0;border-radius:8px;padding:7px 9px;font-size:12px;font-weight:700;white-space:nowrap}'
      + '.p3-seg button.on{background:#ffcf3f;color:#1b1400}.p3-seg button.p3-kit{flex:none;margin-left:2px}.p3-seg button.p3-kit.on{background:transparent;color:#3ddc84;box-shadow:inset 0 0 0 1.5px #3ddc84}'
      + '.p3-dot{display:inline-block;width:6px;height:6px;border-radius:50%;background:#3ddc84;margin-left:5px;vertical-align:middle}'
      + '.p3-body{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;display:flex;flex-direction:column;gap:8px;padding:1px}'
      + '.p3-pills{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;flex:none;padding-bottom:1px}.p3-pills::-webkit-scrollbar{display:none}'
      + '.p3-pills button{flex:none;background:transparent;color:#fff;border:1px solid rgba(255,255,255,.2);border-radius:999px;padding:5px 11px;font-size:12px;white-space:nowrap}'
      + '.p3-pills button.on{border-color:#ffcf3f;color:#ffcf3f;background:rgba(255,207,63,.1)}'
      + '.p3-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(74px,1fr));gap:6px}'
      + '.p3-card{display:flex;flex-direction:column;align-items:center;gap:3px;background:#1b2246;border:1.5px solid rgba(255,255,255,.08);border-radius:12px;padding:6px 4px 7px;color:#fff;min-width:0;position:relative}'
      + '.p3-card img{width:44px;height:44px;display:block}.p3-card span{font-size:11px;line-height:1.2;text-align:center;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:anywhere;min-height:2.4em}'
      + '.p3-card.on{border-color:#ffcf3f;background:rgba(255,207,63,.12)}.p3-card.on::after{content:"✓";position:absolute;top:3px;right:5px;font-size:11px;font-weight:800;color:#ffcf3f}'
      + '.p3-card small{font-size:10.5px;opacity:.75;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}.p3-card small.own{color:#3ddc84;opacity:1}.p3-wc.sel{box-shadow:0 0 0 2px rgba(255,207,63,.45)}'
      + '.p3-wg{grid-template-columns:repeat(auto-fill,minmax(96px,1fr))}.p3-wg .p3-card span{min-height:0}'
      + '.p3-sel{font-size:12px;opacity:.85}.p3-sel b{color:#ffcf3f}'
      + '.p3-sws{display:flex;flex-wrap:wrap;gap:10px;padding:2px}.p3-swc{width:38px;height:38px;border-radius:50%;border:2px solid rgba(255,255,255,.25);padding:0;background:var(--c,#333);position:relative}'
      + '.p3-swc.on{border-color:#fff;box-shadow:0 0 0 3px #ffcf3f}.p3-swc.on::after{content:"✓";position:absolute;inset:0;display:grid;place-items:center;font-weight:800;font-size:15px;color:#fff;text-shadow:0 0 3px #000}'
      + '.p3-swc.none{background:repeating-linear-gradient(135deg,#2a3150 0 6px,#1b2246 6px 12px)}.p3-sws.sm{gap:8px}.p3-sws.sm .p3-swc{width:30px;height:30px}.p3-sws.sm .p3-swc.on::after{font-size:12px}'
      + '.p3-foot{flex:none;display:flex;flex-direction:column;gap:7px;border-top:1px solid rgba(255,255,255,.08);padding-top:8px}'
      + '.p3-sum{display:flex;justify-content:space-between;align-items:center;gap:10px;font-size:12px;min-height:18px}.p3-sum>span{min-width:0;overflow-wrap:anywhere}.p3-sum small{display:block;opacity:.65;font-size:11px}'
      + '.p3-sum b{white-space:nowrap;color:#ffd76a;font-size:12.5px}.p3-sum b.bad,.p3-hint.bad{color:#ff7a7f}.p3-hint{opacity:.7;font-size:11.5px}'
      + '.p3-foot .h3-tools{flex-wrap:nowrap}.p3-foot .h3-btn{padding:11px 12px;font-size:14px}'
      + '.p3-selp{display:flex;flex-direction:column;gap:7px;background:#1b2246;border-radius:12px;padding:8px}.p3-selh{display:flex;align-items:center;gap:6px}.p3-selh b{flex:1;min-width:0;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.p3-selh .h3-btn{flex:none;padding:7px 10px;font-size:12px}'
      + '.p3-done{flex:1;justify-content:center;display:flex;flex-direction:column;align-items:center;gap:3px;padding:6px 0 2px;text-align:center}.p3-done i{font-style:normal;font-size:26px}.p3-done b{font-size:16px;color:#3ddc84}.p3-done small{font-size:12px;opacity:.8}'
      + '.p3-uh{display:flex;justify-content:space-between;align-items:baseline;gap:8px}.p3-uh b{font-size:15px}.p3-uh small{font-size:12px;opacity:.75}'
      + '.p3-tabs{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;padding-bottom:2px}.p3-tabs::-webkit-scrollbar{display:none}'
      + '.p3-tabs button{flex:none;background:rgba(255,255,255,.08);color:#fff;border:1px solid rgba(255,255,255,.14);border-radius:999px;padding:6px 11px;font-size:12px;font-weight:600}'
      + '.p3-tabs button.on{background:#ffcf3f;color:#1b1400;border-color:#ffcf3f}'
      + '.p3-chips{display:flex;flex-wrap:wrap;gap:6px}.p3-chip{background:#1b2246;border:1px solid rgba(255,255,255,.14);color:#fff;border-radius:9px;padding:6px 9px;font-size:12px}'
      + '.p3-chip.on{border-color:#ffcf3f;color:#ffcf3f;background:rgba(255,207,63,.12)}'
      + '.p3-sw{display:flex;flex-wrap:wrap;gap:8px}.p3-sw button{width:30px;height:30px;border-radius:50%;border:2px solid rgba(255,255,255,.3);padding:0}.p3-sw button.on{border-color:#ffcf3f;box-shadow:0 0 0 2px #ffcf3f}'
      + '.p3-list{display:flex;flex-direction:column;gap:5px}.p3-it{display:flex;flex-wrap:wrap;align-items:center;gap:6px;background:#1b2246;border-radius:10px;padding:7px 9px;border:1px solid transparent}'
      + '.p3-it.on{border-color:#ffcf3f}.p3-it>span{flex:1;min-width:0}.p3-it b{display:block;font-size:13px}.p3-it small{display:block;font-size:11px;opacity:.7}'
      + '.p3-it .h3-btn{flex:none;padding:7px 10px;font-size:12px;min-width:0}.p3-it .p3-sw{width:100%}.p3-note{margin:0;font-size:11px;opacity:.75}'
      + '.p3-ui>.h3-tools{position:sticky;bottom:0;z-index:1;background:#121732;padding:6px 0 2px;margin-top:2px}';
    document.head.appendChild(st);
  }
  // test/geliştirme: başlangıçtan her aktivite hedefine yol var mı
  function check() {
    if (!P || !P.ren) return null;
    const out = {};
    P.def.acts.forEach((a) => {
      if (a.at === 'shore') { const y = P.def.water; let x0 = 1, x1 = P.def.W - 2; while (x0 < x1 && !free(x0, y)) x0++; while (x1 > x0 && !free(x1, y)) x1--; out[a.id] = !!findPath(P.def.spawn[0], P.def.spawn[1], x0, y) && !!findPath(x0, y, x1, y); return; }
      if (Array.isArray(a.at)) { out[a.id] = !!findPath(P.def.spawn[0], P.def.spawn[1], a.at[0], a.at[1]); return; }
      let tiles;
      if (String(a.at).indexOf('npc:') === 0) { const n = P.npcs.find((x) => x.id === a.at.slice(4)); tiles = n ? [[Math.floor(n.x), Math.floor(n.z)]] : []; }
      else { const it = P.def.items.find((x) => x.id === a.at), f = fpOf(it); tiles = []; for (let x = f.x; x < f.x + f.w; x++) for (let y = f.y; y < f.y + f.d; y++) tiles.push([x, y]); }
      const sx = P.pl.x, sy = P.pl.y; P.pl.x = P.def.spawn[0]; P.pl.y = P.def.spawn[1];
      out[a.id] = !!approach(tiles, tiles[0][0] + 0.5, tiles[0][1] + 0.5);
      P.pl.x = sx; P.pl.y = sy;
    });
    return out;
  }
  // yeni mekân dosyaları (js/places-*.js) için: tanım, yükleme yazısı ve model paketi kaydı
  const util = { T2, S, life, gf, pro, adult, hasCar, risk, cost, money, gfLook, esc: (t) => (typeof U !== 'undefined' && U.esc ? U.esc(t) : String(t)) };
  // çok tokenli harcama (mekân dışında da): need(a) bedel, can(n) yeterli mi, spend(n, ctx) hepsi ya da hiçbiri (tek 'sf:token' olayı), ask(n, after) pencere
  const tok = { need: tokN, can: (n) => canDo(n), spend: (n, ctx) => spendN(n, ctx), ask: (n, after) => askTokModal(n, after) };
  function addDefs(defs, loadt) {
    Object.keys(defs || {}).forEach((k) => { if (DEFS[k]) return; DEFS[k] = defs[k]; if (API.keys.indexOf(k) < 0) API.keys.push(k); });
    Object.assign(LOADT, loadt || {});
  }
  function addPack(src) { if (PACKS.indexOf(src) < 0) { PACKS.push(src); loadingP = null; } }
  const API = {
    addDefs, addPack, util, tok,
    open, close, stage, refresh: () => { try { if (P && P.ren) renderBar(); } catch (e) { /* yok */ } }, isOpen: () => !!P, snowOn: () => !!(P && P.snow), DEFS,
    // test/teşhis: NPC'lerin anlık yeri, pozu ve yaşam türü (yalnız okur)
    npcState: () => (P ? P.npcs.map((n) => ({ id: n.id, x: +(n.x || 0).toFixed(2), z: +(n.z || 0).toFixed(2), pose: n.pose, life: n.life ? n.life.k : '' })) : []), keys: Object.keys(DEFS), check, view: () => (P ? { zoom: P.zoom, pan: P.pan && { x: P.pan.x, z: P.pan.z }, dist: P.dist } : null),
    // görünüm sistemi (3D ev ve diğer 3D görünümler de kullanır)
    charExtras, look3, wardOpen, wardHTML, wardClick, keepScroll, wardrobe: WD, HAIRC, BEARDC, OUT, ACCS, ui: () => (P && P.ui ? P.ui.k : null),
  };
  return API;
})();
