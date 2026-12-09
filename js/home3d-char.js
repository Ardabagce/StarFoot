/* StarFoot – animated 3D player character for the 3D apartment (three.js r149, global THREE).
 *
 * HomeChar.make(look, opts, T) -> controller
 *   look: { skin, hair, style: HomeChar.HAIR (28 modeller; bilinmeyen -> 'short'), bald, beard: true|HomeChar.BEARDS, tips:'#hex' (boyalı uçlar),
 *           tat: { arm|arm2|up|neck|chest: HomeChar.TATTOOS anahtarı } (dövmeler; yoksa dövme yok), fs: yüz tohumu (sayı, isteğe bağlı) }
 *   opts: { shirt:'#hex', shirt2:'#hex' (trim/number), number:int, kid:bool, female:bool, scale, head,
 *           outfit:'kit'|'casual'|'shirt'|'dress'|'waiter'|'swim'|'apron', pants:'#hex', old:bool, glasses:bool,
 *           seatH (default 0.45), lieH (default 0.55), lite (bool; verilmezse Perf.low / FX.lite),
 *           wear: { o: HomeChar.OUTFITS anahtarı, c: '#hex' } (verilirse outfit'in yerine geçer),
 *           acc: { sunglasses|glasses|cap|beanie|headband|chain|watch|earrings: '#hex' } }
 *   T   : THREE namespace (defaults to window.THREE)
 * controller: { g, setPose(name), update(dt), dispose(), setSpeed(walkHz), pose(), setSeatHeight(h), setLieHeight(h) }
 *   setSpeed verilmezse yürüme / koşu adım frekansı ve uzunluğu g.position'ın kare başına yer değiştirmesinden kendiliğinden
 *   ayarlanır (destek ayağı yerde kayamaz); NPC'lerin bekleme / konuşma / dans vb. döngüleri kişiye özel evre ve hızla oynar.
 *   g: THREE.Group, origin = feet centre on the floor, character faces +z. ~1.8 m tall (kid ~1.48 m).
 *   Poses: idle walk sit lie run lift play cheer cook watch kick wave eat talk sittalk selfie sunbathe dance drink
 *          (0.2-0.42 s cross-fade between poses).
 *   sit/eat/sittalk : origin = floor point under the seat centre, seat top at y = seatH; pelvis rests on the seat,
 *         feet on the floor ~0.43 m in front (+z). The figure faces +z (away from the backrest). eat: table top ~seatH+0.30.
 *   lie/sunbathe : origin = floor point under the mattress/lounger centre, top surface at y = lieH; body lies along
 *         local z, head toward -z (top of head ~ z -0.92, feet ~ z +0.96), face up.
 * Görünüm tamamen yordamsal: şekillendirilmiş kafa (çene, elmacık, kaş kemiği), göz küresi + iris dokusu + kırpışan göz
 * kapakları, burun / dudak / kulak; saç ve sakal kafa yüzeyini izleyen tek bir kabukta (tel dokulu, alfa kesimli saç çizgisi),
 * uzun saç / atkuyruğu / rasta / örgü için tel kartları ve tüpler; kazıma, fade ve kirli sakal ten dokusuna boyanır.
 * Hafif modda (Perf.low) daha az poligon, daha küçük dokular, normal haritası yok.
 * Plain script, no modules, no nullish-coalescing or optional-chaining operators (old Android WebViews). */
(function () {
  'use strict';

  var PI = Math.PI;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function sstep(x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }
  function gs(v, c, w) { var t = (v - c) / w; return Math.exp(-t * t); }
  // piecewise smooth keyframes: keys = [[u, v], ...] (u ascending, 0..1)
  function kf(u, keys) {
    if (u <= keys[0][0]) return keys[0][1];
    for (var i = 1; i < keys.length; i++) {
      if (u <= keys[i][0]) { var a = keys[i - 1], b = keys[i]; return a[1] + (b[1] - a[1]) * sstep((u - a[0]) / (b[0] - a[0])); }
    }
    return keys[keys.length - 1][1];
  }
  // piecewise linear
  function pl(u, keys) {
    if (u <= keys[0][0]) return keys[0][1];
    for (var i = 1; i < keys.length; i++) {
      if (u <= keys[i][0]) { var a = keys[i - 1], b = keys[i]; return a[1] + (b[1] - a[1]) * (u - a[0]) / (b[0] - a[0]); }
    }
    return keys[keys.length - 1][1];
  }
  function hashStr(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { var s = (seed >>> 0) || 7; return function () { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
  var _fs = 12345;
  function frnd() { _fs = (Math.imul(_fs, 1664525) + 1013904223) >>> 0; return _fs / 4294967296; }
  // kafa dokusu pikselleri için yön tabloları ve karakterden bağımsız ten tonlamaları (çözünürlük başına bir kez)
  var PIXT = {};
  function pixTab(W, H) {
    var key = W + 'x' + H, P = PIXT[key]; if (P) return P;
    P = { cosP: new Float32Array(W), sinP: new Float32Array(W), az: new Float32Array(W), st: new Float32Array(H), dy: new Float32Array(H), red: new Float32Array(W * H), redF: new Float32Array(W * H), dark: new Float32Array(W * H), darkF: new Float32Array(W * H), ao: new Float32Array(W * H) };
    var px, py;
    for (px = 0; px < W; px++) { var ph = (px + 0.5) / W * 2 * PI; P.cosP[px] = Math.cos(ph); P.sinP[px] = Math.sin(ph); P.az[px] = Math.abs(Math.atan2(-P.cosP[px], P.sinP[px])); }
    for (py = 0; py < H; py++) { var th = (py + 0.5) / H * PI; P.st[py] = Math.sin(th); P.dy[py] = Math.cos(th); }
    for (py = 0; py < H; py++) for (px = 0; px < W; px++) {
      var j = py * W + px, dy = P.dy[py], dx = -P.cosP[px] * P.st[py], dz = P.sinP[px] * P.st[py], ax = Math.abs(dx);
      if (dz > 0.1) {
        var k0 = gs(dy, -0.12, 0.2) * gs(ax, 0.52, 0.2), k1 = 0.1 * gs(dy, -0.17, 0.11) * gs(dx, 0, 0.12) + 0.07 * gs(dy, -0.45, 0.12) * gs(ax, 0, 0.28) + 0.05 * gs(dy, 0.5, 0.2) * gs(ax, 0, 0.4);
        P.red[j] = (0.12 * k0 + k1) * dz; P.redF[j] = (0.2 * k0 + k1) * dz;
        P.dark[j] = (0.15 * gs(dy, 0.18, 0.08) * gs(ax, 0.33, 0.15) + 0.09 * gs(dy, 0.0, 0.05) * gs(ax, 0.35, 0.12) + 0.05 * gs(dy, -0.25, 0.08) * gs(ax, 0.2, 0.06)) * dz;
        P.darkF[j] = P.dark[j] + 0.08 * gs(dy, 0.17, 0.05) * gs(ax, 0.34, 0.12) * dz;
      }
      P.ao[j] = 0.2 * sstep((-dy - 0.72) / 0.25) * sstep((0.75 - dz) / 0.6) + 0.06 * sstep((-dz - 0.3) / 0.7) * sstep((0.3 - dy) / 0.6);
    }
    PIXT[key] = P; return P;
  }
  function rgb(h) { h = String(h || '#000000').replace('#', ''); if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]; var n = parseInt(h, 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }

  var SIDES = [1, -1]; // index 0 = left (+x), index 1 = right (-x)
  var KEYS = ['rpx', 'rpy', 'rpz', 'rrx', 'rry', 'rrz', 'px', 'py', 'pz', 'sx', 'sy', 'sz', 'nx', 'ny', 'nz', 'hx', 'hy', 'hz', 'gtr', 'ball', 'fork', 'cup', 'phone',
    // ek eşyalar (aktiviteye göre elde / önde görünür)
    'book', 'bag', 'pen', 'paper', 'club', 'knife', 'mic', 'paddle', 'tray', 'snack', 'db', 'jug', 'lcup', 'racket'];
  var OUTFITS = { kit: 1, casual: 1, shirt: 1, dress: 1, waiter: 1, swim: 1, apron: 1 };
  var MALE_ONLY = { short: 1, buzz: 1, side: 1, mohawk: 1, bald: 1 };
  // 3D saç modelleri (2D'dekiler de dahil; bilinmeyen -> short)
  var HAIR3 = ['short', 'buzz', 'crew', 'fade', 'undercut', 'quiff', 'pompadour', 'slick', 'side', 'crop', 'curly', 'curltop', 'afro', 'dreads', 'braids',
    'bun', 'topknot', 'long', 'pony', 'mohawk', 'fauxhawk', 'spiky', 'mullet', 'bowl', 'wavy', 'flattop', 'design', 'bald'];
  var HAIRSET = {}; HAIR3.forEach(function (k) { HAIRSET[k] = 1; });
  // sakal: true/1/'1' = full; '0'/false/null = yok
  var BEARD3 = ['stubble', 'full', 'short', 'long', 'goatee', 'vandyke', 'mustache', 'handlebar', 'chinstrap', 'chops', 'circle', 'soul'];
  var BEARDSET = {}; BEARD3.forEach(function (k) { BEARDSET[k] = 1; });
  function beardOf(b) { if (b === true || b === 1 || b === '1') return 'full'; return typeof b === 'string' && BEARDSET[b] ? b : null; }
  // dövmeler: desenler ve yerler (arm = sağ ön kol, arm2 = sol ön kol, up = sağ üst kol, neck = boyun, chest = göğüs)
  var TAT3 = ['rose', 'lion', 'script', 'roman', 'tribal', 'star', 'ball', 'crown', 'anchor'];
  var TATSET = {}; TAT3.forEach(function (k) { TATSET[k] = 1; });
  var TATSLOTS = ['arm', 'arm2', 'up', 'neck', 'chest'];
  function tatOf(t) {
    var o = {}, n = 0;
    if (t && typeof t === 'object') TATSLOTS.forEach(function (k) { if (typeof t[k] === 'string' && TATSET[t[k]]) { o[k] = t[k]; n++; } });
    return n ? o : null;
  }
  // kıyafetler (opts.wear = { o: anahtar, c: '#renk' }): ls uzun kol, lp uzun pantolon, tex gövde deseni, col yaka,
  // c varsayılan renk, p pantolon (yoksa üstle aynı), in iç gömlek, tie kravat, bow papyon, sl kol rengi, c2 ikinci renk, shoe ayakkabı
  var FASH = {
    suit: { ls: 1, lp: 1, tex: 'suit', col: 'lapel', c: '#1f2a44', in: '#f4f4f2', tie: '#7a1f2b', shoe: 'dress' },
    tux: { ls: 1, lp: 1, tex: 'tux', col: 'lapel', c: '#15161a', in: '#fafaf8', bow: '#0b0b0d', shoe: 'dress' },
    vest: { ls: 1, lp: 1, tex: 'vest', col: 'shirt', c: '#3b3f4a', sl: '#f2f2ee', in: '#f2f2ee', tie: '#2b4a7a', shoe: 'dress' },
    blazer: { ls: 1, lp: 1, tex: 'blazer', col: 'lapel', c: '#7a2e2e', in: '#f1efe9', p: '#3b5a86', shoe: 'loafer' },
    leather: { ls: 1, lp: 1, tex: 'leather', col: 'lapel', c: '#1c1a1a', in: '#d9d5cc', p: '#22252e', shoe: 'boot', rough: 0.42 },
    bomber: { ls: 1, lp: 1, tex: 'bomber', col: 'rib', c: '#4a5a3a', p: '#1f2128', shoe: 'sneaker' },
    denimjk: { ls: 1, lp: 1, tex: 'denim', col: 'shirt', c: '#3f6496', in: '#f4f4f0', p: '#26282e', shoe: 'sneaker' },
    hoodie: { ls: 1, lp: 1, tex: 'hoodie', col: 'hood', c: '#5a5f6b', p: '#2b2e36', shoe: 'sneaker' },
    track: { ls: 1, lp: 1, tex: 'track', col: 'rib', c: '#1d2b55', c2: '#ffffff', stripe: 1, shoe: 'sneaker' },
    polo: { ls: 0, lp: 1, tex: 'polo', col: 'polo', c: '#2e6fd0', p: '#c9b48a', shoe: 'loafer' },
    tee: { ls: 0, lp: 1, tex: 'tee', col: 'crew', c: '#f4f4f2', p: '#3b5a86', shoe: 'sneaker' },
    street: { ls: 0, lp: 1, tex: 'graphic', col: 'crew', c: '#141518', p: '#5b5a44', shoe: 'sneaker' },
    turtle: { ls: 1, lp: 1, tex: 'knit', col: 'turtle', c: '#2a2c33', p: '#3a3d45', shoe: 'dress' },
    sweater: { ls: 1, lp: 1, tex: 'sweater', col: 'crew', c: '#8a3b2e', p: '#3b5a86', shoe: 'boot' },
    cardigan: { ls: 1, lp: 1, tex: 'cardigan', col: 'crew', c: '#6b5a48', in: '#efe9dc', p: '#2e3440', shoe: 'loafer' },
    shirt: { ls: 1, lp: 1, tex: 'oxford', col: 'shirt', c: '#a9c6e8', p: '#2d3a55', shoe: 'loafer' },
    linen: { ls: 0, lp: 0, tex: 'linen', col: 'shirt', c: '#efe6d2', p: '#d9cdb4', shoe: 'sandal' },
    floral: { ls: 0, lp: 0, tex: 'floral', col: 'shirt', c: '#2f8f8a', p: '#e9dfc8', shoe: 'sandal' },
    coat: { ls: 1, lp: 1, tex: 'coat', col: 'lapel', c: '#2b2f3a', in: '#3a3d45', p: '#22252e', shoe: 'dress', coat: 1 },
    trench: { ls: 1, lp: 1, tex: 'trench', col: 'lapel', c: '#b89b6e', in: '#2a2c33', p: '#2a2c33', shoe: 'boot', coat: 1 },
    puffer: { ls: 1, lp: 1, tex: 'puffer', col: 'rib', c: '#c8322b', p: '#22252e', shoe: 'boot', puff: 1 },
    varsity: { ls: 1, lp: 1, tex: 'varsity', col: 'rib', c: '#7a1f2b', c2: '#f1efe9', p: '#2b2e36', shoe: 'sneaker' },
  };
  var SHOES = { sneaker: ['#efeee9', '#c9c8c2'], dress: ['#141416', '#2a1d16'], loafer: ['#5a3b26', '#1d1a18'], boot: ['#4a3423', '#1b1714'], sandal: ['', '#6b4a32'] };
  // aksesuarlar (opts.acc = { anahtar: '#renk' })
  var ACC3 = ['sunglasses', 'glasses', 'cap', 'beanie', 'headband', 'chain', 'watch', 'earrings'];
  ['ax', 'ay', 'az', 'ex', 'wx', 'wz', 'lx', 'ly', 'lz', 'kx', 'fx'].forEach(function (k) { KEYS.push(k + '0', k + '1'); });
  var FANCY = { '#2e5fb0': 1, '#a8262b': 1, '#6a3aa0': 1, '#e04f8a': 1, '#2e7fd0': 1, '#c8322b': 1, '#e86aa8': 1 };

  // hafif mod: oyunun düşük performans ayarı ya da efekt hafif modu
  function isLite() {
    try { if (typeof Perf !== 'undefined' && Perf && Perf.low) return true; } catch (e) { /* yok */ }
    try { if (typeof FX !== 'undefined' && FX && FX.lite && FX.lite()) return true; } catch (e) { /* yok */ }
    return false;
  }

  // ---------- paylaşılan dokular / geometriler (karakterler arasında; dispose edilmez, LRU ile sınırlı) ----------
  var TEXC = {}, TEXK = [], TEXMAX = 40, GEOC = {};
  function cachedTex(T, key, w, h, fn, opt) {
    var t = TEXC[key];
    if (t) { var i = TEXK.indexOf(key); if (i >= 0) { TEXK.splice(i, 1); TEXK.push(key); } return t; }
    var c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h);
    t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding;
    if (opt && opt.rep) { t.wrapS = t.wrapT = T.RepeatWrapping; }
    if (opt && opt.lin) t.encoding = T.LinearEncoding;
    t.userData.shared = 1;
    TEXC[key] = t; TEXK.push(key);
    while (TEXK.length > TEXMAX) { var k = TEXK.shift(), o = TEXC[k]; delete TEXC[k]; try { o.dispose(); } catch (e) { /* yok */ } }
    return t;
  }
  function sharedGeo(key, fn) { var g = GEOC[key]; if (!g) { g = fn(); g.userData.shared = 1; GEOC[key] = g; } return g; }

  // ---------- dövme desenleri: birim kare içinde (-0.5..0.5), mürekkep rengi ink ----------
  var INK = '#1c2230';
  var TATD = {
    rose: function (c) {
      c.strokeStyle = INK; c.lineWidth = 0.035; c.lineJoin = 'round';
      c.fillStyle = '#2f5a3a'; [[-0.2, 0.18, -0.6], [0.2, 0.26, 0.6]].forEach(function (l) { c.save(); c.translate(l[0], l[1]); c.rotate(l[2]); c.beginPath(); c.ellipse(0, 0, 0.17, 0.07, 0, 0, 2 * PI); c.fill(); c.stroke(); c.restore(); });
      c.beginPath(); c.moveTo(0, 0.05); c.quadraticCurveTo(-0.04, 0.3, 0.02, 0.48); c.stroke();
      c.fillStyle = '#a3202e'; c.beginPath(); c.arc(0, -0.12, 0.25, 0, 2 * PI); c.fill(); c.stroke();
      c.fillStyle = '#c23a44';
      for (var i = 0; i < 3; i++) { var r = 0.18 - i * 0.055; c.beginPath(); c.arc(0.02 * i, -0.12 - 0.02 * i, r, PI * (0.15 + i * 0.3), PI * (1.35 + i * 0.3)); c.stroke(); }
      c.beginPath(); c.arc(0.03, -0.15, 0.05, 0, 2 * PI); c.stroke();
    },
    lion: function (c) {
      c.fillStyle = INK; c.beginPath();
      for (var i = 0; i < 26; i++) { var a = i / 26 * 2 * PI, r = i % 2 ? 0.34 : 0.47; c.lineTo(Math.sin(a) * r, -Math.cos(a) * r * 1.05); }
      c.closePath(); c.fill();
      c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.ellipse(0, 0.02, 0.24, 0.29, 0, 0, 2 * PI); c.fill(); c.globalCompositeOperation = 'source-over';
      c.strokeStyle = INK; c.lineWidth = 0.035; c.beginPath(); c.ellipse(0, 0.02, 0.24, 0.29, 0, 0, 2 * PI); c.stroke();
      c.fillStyle = INK;
      [-1, 1].forEach(function (s) { c.beginPath(); c.moveTo(s * 0.04, -0.06); c.lineTo(s * 0.17, -0.1); c.lineTo(s * 0.13, -0.03); c.closePath(); c.fill(); });
      c.beginPath(); c.moveTo(-0.07, 0.08); c.lineTo(0.07, 0.08); c.lineTo(0, 0.15); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(0, 0.15); c.lineTo(0, 0.2); c.moveTo(-0.08, 0.24); c.quadraticCurveTo(0, 0.2, 0.08, 0.24); c.stroke();
      c.beginPath(); c.moveTo(-0.02, -0.2); c.lineTo(-0.02, 0.05); c.moveTo(0.02, -0.2); c.lineTo(0.02, 0.05); c.lineWidth = 0.02; c.stroke();
    },
    script: function (c) {
      c.strokeStyle = INK; c.lineWidth = 0.04; c.lineCap = 'round';
      c.beginPath(); c.moveTo(-0.45, 0.08);
      var x = -0.45;
      for (var i = 0; i < 6; i++) { c.bezierCurveTo(x + 0.06, -0.3 + (i % 2) * 0.12, x + 0.16, -0.25, x + 0.12, 0.08); x += 0.14; c.bezierCurveTo(x - 0.02, 0.14, x + 0.04, 0.12, x + 0.02, 0.06); }
      c.stroke();
      c.lineWidth = 0.025; c.beginPath(); c.moveTo(-0.42, 0.22); c.bezierCurveTo(-0.1, 0.32, 0.2, 0.12, 0.44, 0.26); c.stroke();
      c.fillStyle = '#a3202e'; c.beginPath(); c.moveTo(0.36, -0.2); c.bezierCurveTo(0.3, -0.3, 0.2, -0.2, 0.36, -0.08); c.bezierCurveTo(0.52, -0.2, 0.42, -0.3, 0.36, -0.2); c.fill();
    },
    roman: function (c) {
      c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.save(); c.scale(0.01, 0.01); c.font = 'bold 36px Georgia, "Times New Roman", serif'; c.fillText('XXIV', 0, 2, 92); c.restore();
      c.fillRect(-0.44, -0.2, 0.88, 0.025); c.fillRect(-0.44, 0.22, 0.88, 0.025);
    },
    tribal: function (c) {
      c.fillStyle = INK;
      [-1, 1].forEach(function (s) {
        c.beginPath(); c.moveTo(0, -0.45); c.bezierCurveTo(s * 0.35, -0.3, s * 0.42, 0.05, s * 0.12, 0.45);
        c.bezierCurveTo(s * 0.25, 0.05, s * 0.2, -0.18, 0, -0.2); c.closePath(); c.fill();
        c.beginPath(); c.moveTo(s * 0.05, -0.05); c.bezierCurveTo(s * 0.45, -0.1, s * 0.5, 0.2, s * 0.48, 0.3); c.bezierCurveTo(s * 0.35, 0.1, s * 0.2, 0.05, s * 0.05, 0.08); c.closePath(); c.fill();
      });
      c.beginPath(); c.moveTo(0, -0.12); c.lineTo(0.06, 0.1); c.lineTo(0, 0.32); c.lineTo(-0.06, 0.1); c.closePath(); c.fill();
    },
    star: function (c) {
      var pts = []; for (var i = 0; i < 10; i++) { var a = i / 10 * 2 * PI, r = i % 2 ? 0.19 : 0.47; pts.push([Math.sin(a) * r, -Math.cos(a) * r]); }
      for (i = 0; i < 10; i += 2) { // nautical: yarı dolu kollar
        var p = pts[i], q = pts[(i + 1) % 10], o = pts[(i + 9) % 10];
        c.fillStyle = INK; c.beginPath(); c.moveTo(0, 0); c.lineTo(p[0], p[1]); c.lineTo(q[0], q[1]); c.closePath(); c.fill();
        c.fillStyle = '#7a1f2b'; c.beginPath(); c.moveTo(0, 0); c.lineTo(p[0], p[1]); c.lineTo(o[0], o[1]); c.closePath(); c.fill();
      }
      c.strokeStyle = INK; c.lineWidth = 0.03; c.beginPath(); pts.forEach(function (p, i2) { if (i2) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); }); c.closePath(); c.stroke();
    },
    ball: function (c) {
      c.strokeStyle = INK; c.fillStyle = INK; c.lineWidth = 0.035;
      c.beginPath(); c.arc(0, 0, 0.42, 0, 2 * PI); c.stroke();
      function pent(cx, cy, r, rot) { c.beginPath(); for (var k = 0; k < 5; k++) { var a = rot + k * 2 * PI / 5; c.lineTo(cx + Math.sin(a) * r, cy - Math.cos(a) * r); } c.closePath(); c.fill(); }
      pent(0, 0, 0.13, 0);
      for (var k = 0; k < 5; k++) { var a = k * 2 * PI / 5; c.beginPath(); c.moveTo(Math.sin(a) * 0.13, -Math.cos(a) * 0.13); c.lineTo(Math.sin(a) * 0.3, -Math.cos(a) * 0.3); c.stroke(); pent(Math.sin(a + PI / 5) * 0.36, -Math.cos(a + PI / 5) * 0.36, 0.08, a + PI / 5 + PI); }
    },
    crown: function (c) {
      c.fillStyle = INK; c.strokeStyle = INK; c.lineWidth = 0.035; c.lineJoin = 'round';
      c.beginPath(); c.moveTo(-0.4, 0.25); c.lineTo(-0.44, -0.2); c.lineTo(-0.2, 0.0); c.lineTo(0, -0.34); c.lineTo(0.2, 0.0); c.lineTo(0.44, -0.2); c.lineTo(0.4, 0.25); c.closePath(); c.stroke();
      c.fillRect(-0.4, 0.2, 0.8, 0.09);
      [[-0.44, -0.24], [0, -0.38], [0.44, -0.24]].forEach(function (p) { c.beginPath(); c.arc(p[0], p[1], 0.05, 0, 2 * PI); c.fill(); });
      c.fillStyle = '#a3202e'; c.beginPath(); c.arc(0, 0.08, 0.06, 0, 2 * PI); c.fill();
    },
    anchor: function (c) {
      c.strokeStyle = INK; c.lineWidth = 0.06; c.lineCap = 'round';
      c.beginPath(); c.arc(0, -0.36, 0.07, 0, 2 * PI); c.stroke();
      c.beginPath(); c.moveTo(0, -0.29); c.lineTo(0, 0.38); c.moveTo(-0.17, -0.16); c.lineTo(0.17, -0.16); c.stroke();
      c.beginPath(); c.arc(0, 0.04, 0.34, PI * 0.15, PI * 0.85); c.stroke();
      c.fillStyle = INK; [-1, 1].forEach(function (s) { c.beginPath(); c.moveTo(s * 0.37, 0.12); c.lineTo(s * 0.26, 0.2); c.lineTo(s * 0.4, 0.26); c.closePath(); c.fill(); });
      c.lineWidth = 0.025; c.beginPath(); c.moveTo(0.06, -0.33); c.bezierCurveTo(0.35, -0.2, -0.3, 0.0, 0.2, 0.22); c.stroke();
    },
  };
  // (cx, cy) piksel merkezli, sw x sh piksel kutusuna desen çiz
  function drawTat(c, key, cx, cy, sw, sh) {
    var f = TATD[key]; if (!f) return;
    c.save(); c.translate(cx, cy); c.scale(sw, sh); c.globalAlpha = 0.9; f(c); c.restore();
  }

  function make(look, opts, T) {
    T = T || window.THREE;
    look = look || {}; opts = opts || {};
    var LT = opts.lite != null ? !!opts.lite : isLite();
    var kid = !!opts.kid, K = opts.scale > 0.4 && opts.scale <= 1.2 ? +opts.scale : kid ? 0.82 : 1;
    var female = !!opts.female, old = !!opts.old;
    var WR = opts.wear && FASH[opts.wear.o] ? opts.wear : null, F = WR ? FASH[WR.o] : null;
    var outfit = F ? (F.ls ? 'shirt' : 'casual') : OUTFITS[opts.outfit] ? opts.outfit : 'kit';
    if (outfit === 'dress' && !female) outfit = 'casual';
    var style = look.bald ? 'bald' : HAIRSET[look.style] ? look.style : 'short';
    if (female && MALE_ONLY[style]) style = 'long';
    var beard = female || kid ? null : beardOf(look.beard);
    var tat = kid ? null : tatOf(look.tat);
    var acc = {};
    if (opts.acc) ACC3.forEach(function (k) { if (opts.acc[k] && typeof opts.acc[k] === 'string') acc[k] = opts.acc[k]; });
    var hat = !!(acc.cap || acc.beanie);
    var seatH = opts.seatH > 0.1 && opts.seatH < 1.2 ? +opts.seatH : 0.45;
    var lieH = opts.lieH > 0.05 && opts.lieH < 1.5 ? +opts.lieH : 0.55;
    var geos = [], mats = [], texs = [];
    var col = function (h) { return new T.Color(h); };
    var hex = function (c) { return '#' + c.getHexString(); };
    function shade(h, f) { var c = col(h); c.multiplyScalar(f); return hex(c); }
    function mix(a, b, t) { var c = col(a); c.lerp(col(b), t); return hex(c); }
    function lum(h) { var c = col(h); return 0.3 * c.r + 0.59 * c.g + 0.11 * c.b; }
    function lc(h) { return new T.Color(h).convertSRGBToLinear(); } // renkler sRGB olarak doğru görünsün
    // yüz tohumu: aynı kişi her kurulumda aynı yüzü taşır
    var R = rng(hashStr(look.fs != null ? 'fs:' + look.fs : [look.skin, look.hair, look.style, look.beard, opts.shirt, female ? 'f' : 'm', kid ? 'k' : '', opts.number, opts.seed].join('|')));

    function MAT(color, rough, o) {
      o = o || {};
      var m = new T.MeshStandardMaterial({ color: lc(color), roughness: rough, metalness: o.metal || 0 });
      if (o.map) m.map = o.map;
      if (o.side) m.side = o.side;
      if (o.vc) m.vertexColors = true;
      if (o.at) m.alphaTest = o.at;
      if (o.nm) { m.normalMap = o.nm; m.normalScale = new T.Vector2(o.ns || 0.6, o.ns || 0.6); }
      if (o.po) { m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = o.po; }
      if (o.at && !LT) m.alphaToCoverage = true; // MSAA açıkken saç teli kenarları yumuşar (kapalıysa alphaTest gibi davranır)
      mats.push(m); return m;
    }
    function ctex(w, h, fn) {
      var c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h);
      var t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; texs.push(t); return t;
    }
    function G(parent, x, y, z) { var q = new T.Group(); q.position.set(x, y, z); parent.add(q); return q; }
    function M(geo, mat, parent, x, y, z, sx, sy, sz) {
      if (!geo.userData.shared && geos.indexOf(geo) < 0) geos.push(geo);
      var m = new T.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0);
      if (sx != null) m.scale.set(sx, sy, sz);
      m.castShadow = !LT; m.receiveShadow = !LT; parent.add(m); return m;
    }
    var _m = new T.Matrix4(), _q = new T.Quaternion(), _e = new T.Euler(), _p = new T.Vector3(), _s = new T.Vector3(), _n3 = new T.Matrix3(), _v = new T.Vector3();
    function mtx(x, y, z, rx, ry, rz, sx, sy, sz) {
      _e.set(rx || 0, ry || 0, rz || 0); _q.setFromEuler(_e); _p.set(x || 0, y || 0, z || 0);
      _s.set(sx == null ? 1 : sx, sy == null ? 1 : sy, sz == null ? 1 : sz);
      return new T.Matrix4().compose(_p, _q, _s);
    }
    // birkaç (geometri, matris, [renk], [uvFn]) parçasını tek indekssiz geometride birleştir (position + normal [+ uv] [+ color])
    function merge(parts, withUv, withCol) {
      var pos = [], nor = [], uvs = [], cols = [];
      parts.forEach(function (pt) {
        var g0 = pt[0], gg = g0.index ? g0.toNonIndexed() : g0;
        if (pt[1]) gg.applyMatrix4(pt[1]);
        var a = gg.attributes.position.array, n = gg.attributes.normal.array, u = gg.attributes.uv ? gg.attributes.uv.array : null, i;
        for (i = 0; i < a.length; i++) { pos.push(a[i]); nor.push(n[i]); }
        if (withUv) for (i = 0; i < a.length / 3; i++) { if (u) { var uv = pt[3] ? pt[3](u[i * 2], u[i * 2 + 1]) : [u[i * 2], u[i * 2 + 1]]; uvs.push(uv[0], uv[1]); } else uvs.push(0, 0); }
        if (withCol) for (i = 0; i < a.length / 3; i++) { var cc = typeof pt[2] === 'function' ? pt[2](u ? u[i * 2 + 1] : 0, a[i * 3 + 1]) : pt[2] || _white; cols.push(cc.r, cc.g, cc.b); }
        if (gg !== g0) gg.dispose(); g0.dispose();
      });
      var out = new T.BufferGeometry();
      out.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      out.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
      if (withUv) out.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
      if (withCol) out.setAttribute('color', new T.Float32BufferAttribute(cols, 3));
      return out;
    }
    var _white = new T.Color(1, 1, 1);
    function lathe(pts, seg, v0, v1) {
      var geo = new T.LatheGeometry(pts.map(function (p) { return new T.Vector2(p[0], p[1]); }), seg || 16);
      if (v0 != null) { // re-map v linearly to height so canvas textures are not distorted
        var p = geo.attributes.position, uv = geo.attributes.uv;
        for (var i = 0; i < p.count; i++) uv.setY(i, (p.getY(i) - v0) / (v1 - v0));
      }
      return geo;
    }
    // smooth normals across seams / poles after a vertex edit
    function weld(geo) {
      geo.computeVertexNormals();
      var p = geo.attributes.position, n = geo.attributes.normal, map = {}, i, k;
      for (i = 0; i < p.count; i++) {
        k = Math.round(p.getX(i) * 1e4) + ',' + Math.round(p.getY(i) * 1e4) + ',' + Math.round(p.getZ(i) * 1e4);
        (map[k] = map[k] || []).push(i);
      }
      Object.keys(map).forEach(function (kk) {
        var l = map[kk]; if (l.length < 2) return;
        var v = new T.Vector3();
        l.forEach(function (j) { v.x += n.getX(j); v.y += n.getY(j); v.z += n.getZ(j); }); if (v.lengthSq() < 1e-12) return; v.normalize();
        l.forEach(function (j) { n.setXYZ(j, v.x, v.y, v.z); });
      });
    }
    // küre ızgarası (three.js SphereGeometry düzeni): fn(dx,dy,dz,out) noktayı verir; uv = (φ/2π, 1-θ/π) — yüz, saç ve sakal dokuları aynı uzayda
    // thMax(φ): sütun başına en büyük θ (şapka kenarı); capUV: v = satır oranı
    function grid(ws, hs, thMax, fn, capUV) {
      var pos = new Float32Array((ws + 1) * (hs + 1) * 3), uv = new Float32Array((ws + 1) * (hs + 1) * 2), idx = [], o = { x: 0, y: 0, z: 0 }, i = 0;
      for (var iy = 0; iy <= hs; iy++) {
        for (var ix = 0; ix <= ws; ix++) {
          var u = ix / ws, ph = u * 2 * PI, tm = typeof thMax === 'function' ? thMax(ph) : thMax, th = iy / hs * tm;
          var st = Math.sin(th), dx = -Math.cos(ph) * st, dy = Math.cos(th), dz = Math.sin(ph) * st;
          fn(dx, dy, dz, o);
          pos[i * 3] = o.x; pos[i * 3 + 1] = o.y; pos[i * 3 + 2] = o.z;
          uv[i * 2] = u; uv[i * 2 + 1] = capUV ? 1 - iy / hs : 1 - th / PI; i++;
        }
      }
      for (iy = 0; iy < hs; iy++) for (ix = 0; ix < ws; ix++) {
        var a = iy * (ws + 1) + ix + 1, b = iy * (ws + 1) + ix, c = (iy + 1) * (ws + 1) + ix, d = (iy + 1) * (ws + 1) + ix + 1;
        idx.push(a, b, d, b, c, d);
      }
      var geo = new T.BufferGeometry();
      geo.setIndex(idx);
      geo.setAttribute('position', new T.BufferAttribute(pos, 3));
      geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
      geo.computeVertexNormals();
      // dikiş (u = 0 / 1) ve kutup normallerini ortala (genel weld'den çok daha hızlı)
      var n = geo.attributes.normal.array, row = ws + 1, q, x, y, z, l;
      for (iy = 0; iy <= hs; iy++) {
        var i0 = iy * row * 3, i1 = (iy * row + ws) * 3;
        x = n[i0] + n[i1]; y = n[i0 + 1] + n[i1 + 1]; z = n[i0 + 2] + n[i1 + 2]; l = Math.sqrt(x * x + y * y + z * z) || 1;
        n[i0] = n[i1] = x / l; n[i0 + 1] = n[i1 + 1] = y / l; n[i0 + 2] = n[i1 + 2] = z / l;
      }
      [0, hs].forEach(function (ry) {
        var tm0 = typeof thMax === 'function' ? -1 : thMax;
        if (ry === hs && !(tm0 > PI - 1e-6)) return; // alt satır kutup değil (şapka kenarı / kesik kabuk)
        x = y = z = 0;
        for (q = 0; q <= ws; q++) { var k3 = (ry * row + q) * 3; x += n[k3]; y += n[k3 + 1]; z += n[k3 + 2]; }
        l = Math.sqrt(x * x + y * y + z * z) || 1;
        for (q = 0; q <= ws; q++) { var k4 = (ry * row + q) * 3; n[k4] = x / l; n[k4 + 1] = y / l; n[k4 + 2] = z / l; }
      });
      return geo;
    }
    // tüp / şerit kurucuları (saç kartları, rasta, örgü, atkuyruğu): renkler köşe rengiyle (uçlar boyalı olabilir)
    function Acc() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
    Acc.prototype.v = function (x, y, z, nx, ny, nz, u, v, c) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, v); this.c.push(c.r, c.g, c.b); return this.p.length / 3 - 1; };
    Acc.prototype.geo = function (g0, m, cf, flipV, vfix) {
      var g = g0.index ? g0 : g0, base = this.p.length / 3, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, k;
      _n3.getNormalMatrix(m);
      for (k = 0; k < P.count; k++) {
        _v.set(P.getX(k), P.getY(k), P.getZ(k)).applyMatrix4(m); var x = _v.x, y = _v.y, z = _v.z;
        _v.set(N.getX(k), N.getY(k), N.getZ(k)).applyMatrix3(_n3).normalize();
        var vv = U ? U.getY(k) : 0; if (flipV) vv = 1 - vv; if (vfix != null) vv = vfix;
        this.v(x, y, z, _v.x, _v.y, _v.z, U ? U.getX(k) : 0, vv, cf(1 - vv));
      }
      if (g.index) for (k = 0; k < g.index.count; k++) this.i.push(base + g.index.getX(k));
      else for (k = 0; k < P.count; k++) this.i.push(base + k);
      g0.dispose();
    };
    // pts: Vector3 dizisi; r0 -> r1 yarıçap; rep: dokunun çevre tekrarı; cf(s): s=0 kök, 1 uç
    Acc.prototype.tube = function (pts, r0, r1, radial, segs, rep, cf, flat) {
      var curve = new T.CatmullRomCurve3(pts), base = this.p.length / 3, fr = curve.computeFrenetFrames(segs, false);
      for (var j = 0; j <= segs; j++) {
        var s = j / segs, P0 = curve.getPointAt(s), r = r0 + (r1 - r0) * Math.pow(s, 1.3), Nn = fr.normals[j], B = fr.binormals[j], cc = cf(s);
        for (var k = 0; k <= radial; k++) {
          var a = k / radial * 2 * PI, ca = Math.cos(a), sa = Math.sin(a) * (flat || 1);
          var nx = ca * Nn.x + sa * B.x, ny = ca * Nn.y + sa * B.y, nz = ca * Nn.z + sa * B.z;
          this.v(P0.x + r * nx, P0.y + r * ny, P0.z + r * nz, nx, ny, nz, rep < 0 ? 0.36 + 0.28 * k / radial : k / radial * rep, 1 - s, cc); // rep < 0: kart dokusunun opak orta sütunları
        }
      }
      for (j = 0; j < segs; j++) for (k = 0; k < radial; k++) {
        var a0 = base + j * (radial + 1) + k, b0 = a0 + radial + 1;
        this.i.push(a0, a0 + 1, b0, b0, a0 + 1, b0 + 1);
      }
    };
    // şerit (saç kartı): pts merkez çizgisi, out(i) dışa doğru normal, w0 -> w1 genişlik; 3 sütun, ortası hafif dışarıda (kavisli kart)
    Acc.prototype.card = function (pts, w0, w1, segs, cf, bulge) {
      var curve = new T.CatmullRomCurve3(pts), base = this.p.length / 3, tg = new T.Vector3(), out = new T.Vector3(), side = new T.Vector3(), q = new T.Vector3();
      for (var j = 0; j <= segs; j++) {
        var s = j / segs, P0 = curve.getPointAt(s); curve.getTangentAt(s, tg);
        out.set(P0.x, 0, P0.z); if (out.lengthSq() < 1e-8) out.set(0, 0, -1); out.normalize(); // dışa (yatay)
        side.crossVectors(tg, out).normalize(); q.crossVectors(side, tg).normalize(); // q: kartın normali
        var w = (w0 + (w1 - w0) * s) / 2, cc = cf(s), bl = (bulge || 0.004) * (1 - s * 0.5);
        for (var k = 0; k < 3; k++) {
          var t = k - 1, x = P0.x + side.x * w * t + q.x * bl * (1 - t * t), y = P0.y + side.y * w * t + q.y * bl * (1 - t * t), z = P0.z + side.z * w * t + q.z * bl * (1 - t * t);
          this.v(x, y, z, q.x + side.x * t * 0.35, q.y + side.y * t * 0.35, q.z + side.z * t * 0.35, k / 2, 1 - s, cc);
        }
      }
      for (j = 0; j < segs; j++) for (k = 0; k < 2; k++) { var a0 = base + j * 3 + k, b0 = a0 + 3; this.i.push(a0, a0 + 1, b0, b0, a0 + 1, b0 + 1); }
    };
    Acc.prototype.build = function () {
      if (!this.i.length) return null;
      var g = new T.BufferGeometry();
      g.setIndex(this.i);
      g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
      g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(this.u, 2));
      g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3));
      return g;
    };

    // ---------- colours / materials ----------
    var skinC = look.skin || '#d9a27a', hairC = look.hair || '#2b1d14';
    if (!/^#[0-9a-f]{6}$/i.test(skinC)) skinC = '#d9a27a';
    if (!/^#[0-9a-f]{6}$/i.test(hairC)) hairC = '#2b1d14';
    if (old) hairC = mix(hairC, '#c9c9c9', 0.72);
    var beardC = FANCY[String(look.hair).toLowerCase()] && !old ? '#3a2414' : hairC;
    var browC = FANCY[String(look.hair).toLowerCase()] && !old ? '#3a2414' : shade(hairC, old ? 0.95 : 0.9);
    var shirtC = opts.shirt || (outfit === 'waiter' ? '#ffffff' : '#c8102e');
    if (outfit === 'waiter') shirtC = '#f4f4f2';
    if (F) shirtC = WR.c || F.c;
    var c2C = F ? (WR.c2 || F.c2 || '#ffffff') : '#ffffff', inC = F ? F.in || '#f4f4f2' : '#ffffff';
    var trimC = opts.shirt2 || (lum(shirtC) > 0.62 ? '#1c2233' : '#ffffff');
    if (Math.abs(lum(trimC) - lum(shirtC)) < 0.18) trimC = lum(shirtC) > 0.5 ? '#151a26' : '#ffffff';
    var num = outfit === 'kit' && opts.number != null ? String(opts.number) : '';
    var pantsC = F ? (F.p || shirtC) : opts.pants || (outfit === 'shirt' ? '#b39a72' : outfit === 'waiter' ? '#17181c' : '#2d3a55');
    var longPants = F ? !!F.lp : outfit === 'casual' || outfit === 'shirt' || outfit === 'waiter' || outfit === 'apron';
    var longSleeves = F ? !!F.ls : outfit === 'shirt' || outfit === 'waiter';
    var bareArms = !F && (outfit === 'swim' || outfit === 'dress');
    var bareFeet = outfit === 'swim' || (F && F.shoe === 'sandal');
    var vestC = '#15161a', apronC = outfit === 'waiter' ? '#fbfbf8' : '#efe9dc';
    var lipC = female ? mix(shade(skinC, 0.8), '#b03a4a', 0.55) : mix(shade(skinC, 0.78), '#a24a44', 0.32);
    var mSkin = MAT(skinC, 0.6);
    var mFeat = MAT('#ffffff', 0.55, { vc: true }); // burun, kulak, dudak (köşe renkli)

    // kumaş normal haritası (paylaşılan): ince dokuma + gövde kıvrımları; hafif modda yok
    function normalFrom(c, w, h, hf, k) {
      var img = c.createImageData(w, h), D = img.data, x, y;
      for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
        var l = hf[y * w + ((x - 1 + w) % w)], r = hf[y * w + ((x + 1) % w)], u = hf[Math.max(0, y - 1) * w + x], d = hf[Math.min(h - 1, y + 1) * w + x];
        var nx = (l - r) * k, ny = (d - u) * k, nz = 1, L = Math.sqrt(nx * nx + ny * ny + 1), i = (y * w + x) * 4;
        D[i] = (nx / L * 0.5 + 0.5) * 255; D[i + 1] = (ny / L * 0.5 + 0.5) * 255; D[i + 2] = (nz / L * 0.5 + 0.5) * 255; D[i + 3] = 255;
      }
      c.putImageData(img, 0, 0);
    }
    var nmTorso = LT ? null : cachedTex(T, 'nm:torso', 256, 128, function (c, w, h) {
      var hf = new Float32Array(w * h), x, y;
      for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
        var u = x / w, v = y / h, side = Math.min(Math.abs(u - 0.25), Math.abs(u - 0.75));
        var weave = ((x >> 1) + (y >> 1)) % 2 ? 0.25 : -0.25;
        var waist = Math.sin(u * 2 * PI * 9 + Math.sin(u * 37) * 1.5) * gs(v, 0.78, 0.09) * 1.6; // bel kıvrımları
        var pit = Math.sin((u * 60 + v * 30)) * gs(side, 0, 0.06) * gs(v, 0.3, 0.12) * 1.4; // koltuk altı
        var drape = Math.sin(u * 2 * PI * 5 + v * 4) * 0.5 * gs(v, 0.55, 0.3);
        hf[y * w + x] = weave * 0.12 + waist + pit + drape;
      }
      normalFrom(c, w, h, hf, 0.9);
    }, { lin: 1 });
    var nmCloth = LT ? null : cachedTex(T, 'nm:cloth', 128, 128, function (c, w, h) {
      var hf = new Float32Array(w * h);
      for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) hf[y * w + x] = (((x >> 1) + (y >> 1)) % 2 ? 0.1 : -0.1) + Math.sin(y / h * 2 * PI * 6 + Math.sin(x / w * 2 * PI) * 2) * 0.5;
      normalFrom(c, w, h, hf, 0.9);
    }, { lin: 1 });
    var clothO = function (o) { o = o || {}; if (nmCloth) { o.nm = nmCloth; o.ns = 0.3; } return o; };

    var mSleeve = bareArms ? mSkin : MAT(F ? (F.sl || (F.tex === 'varsity' ? c2C : shirtC)) : shirtC, F && F.rough ? F.rough : 0.85, clothO());
    var mTrim = MAT(outfit === 'kit' ? trimC : F && F.tex === 'varsity' ? c2C : shade(shirtC, 0.9), 0.85);
    var mShorts = F && F.stripe ? MAT('#ffffff', 0.8, { map: ctex(128, 64, function (c, w, h) { // eşofman altı: yan şeritler (u = .25 / .75)
      c.fillStyle = pantsC; c.fillRect(0, 0, w, h); c.fillStyle = c2C; c.fillRect(w * 0.25 - 4, 0, 3, h); c.fillRect(w * 0.25 + 1, 0, 3, h); c.fillRect(w * 0.75 - 4, 0, 3, h); c.fillRect(w * 0.75 + 1, 0, 3, h);
    }) }) : MAT(outfit === 'kit' ? '#22252d' : outfit === 'swim' ? shirtC : outfit === 'dress' ? shirtC : pantsC, 0.85, clothO());
    var mThigh = outfit === 'dress' || (outfit === 'swim' && female) ? mSkin : mShorts;
    var mShin = longPants ? mShorts : mSkin;
    var mSock = MAT('#f1f1ee', 0.9, clothO());
    var shoeK = outfit === 'swim' ? 'bare' : outfit === 'dress' ? 'flat' : outfit === 'waiter' || outfit === 'shirt' ? 'dress' : 'sneaker';
    var shoeC = outfit === 'swim' ? skinC : outfit === 'dress' ? shade(shirtC, 0.55) : outfit === 'waiter' ? '#101012' : outfit === 'shirt' ? '#5a3b26' : lum(shirtC) > 0.6 ? '#2b2f3a' : '#30343f';
    var soleC = outfit === 'swim' ? '#2f7fd0' : outfit === 'waiter' || outfit === 'shirt' ? '#1d1a18' : outfit === 'dress' ? shade(shirtC, 0.4) : '#f7f7f4';
    if (F) { var SH = SHOES[F.shoe] || SHOES.sneaker; shoeC = F.shoe === 'sandal' ? skinC : SH[0]; soleC = SH[1]; shoeK = F.shoe === 'sandal' ? 'bare' : F.shoe; }
    var TY0 = -0.14, TY1 = 0.468;
    function cyOf(y, h) { return (1 - (y - TY0) / (TY1 - TY0)) * h; }
    var SW = LT ? 256 : 512, SHh = LT ? 128 : 256, SCL = SW / 512;
    var shirtTex = ctex(SW, SHh, function (c, w, h) {
      c.save(); c.scale(SCL, SCL); w = 512; h = 256;
      function front(hw, y0, y1, colr) { c.fillStyle = colr; c.fillRect(0, cyOf(y1, h), hw, cyOf(y0, h) - cyOf(y1, h)); c.fillRect(w - hw, cyOf(y1, h), hw, cyOf(y0, h) - cyOf(y1, h)); }
      function dots(x, ys, r, colr) { c.fillStyle = colr; ys.forEach(function (y) { c.beginPath(); c.arc(x, cyOf(y, h), r, 0, 2 * PI); c.fill(); }); }
      var fabric = true;
      if (F) paintFashion(c, w, h);
      else if (outfit === 'kit') {
        c.fillStyle = shirtC; c.fillRect(0, 0, w, h);
        // forma: yan paneller, ince şerit deseni, delikli kumaş, yaka bandı, sırtta numara (marka / sponsor yok)
        c.fillStyle = 'rgba(0,0,0,0.06)'; for (var sx = 0; sx < w; sx += 16) c.fillRect(sx, 0, 7, h);
        c.fillStyle = trimC; c.globalAlpha = 0.85; c.fillRect(w * 0.235, 0, w * 0.03, h); c.fillRect(w * 0.735, 0, w * 0.03, h); c.globalAlpha = 1;
        if (!LT) { c.fillStyle = 'rgba(255,255,255,0.05)'; for (var my = 0; my < h; my += 4) for (var mx = (my % 8) ? 2 : 0; mx < w; mx += 4) c.fillRect(mx, my, 1, 1); }
        c.fillStyle = trimC; c.fillRect(0, 0, w, 10); c.fillRect(0, h - 7, w, 7);
        if (num) {
          c.font = 'bold 92px Arial, Helvetica, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
          c.lineWidth = 6; c.strokeStyle = 'rgba(0,0,0,0.25)'; c.strokeText(num, w / 2, 100);
          c.fillStyle = trimC; c.fillText(num, w / 2, 100);
          c.font = 'bold 26px Arial, Helvetica, sans-serif'; c.fillText(num, 44, cyOf(0.31, h)); // önde göğüste küçük numara
        }
        // arma yerine sade bir kalkan
        c.fillStyle = trimC; c.beginPath(); c.moveTo(w - 52, cyOf(0.34, h)); c.lineTo(w - 30, cyOf(0.34, h)); c.lineTo(w - 30, cyOf(0.29, h)); c.lineTo(w - 41, cyOf(0.26, h)); c.lineTo(w - 52, cyOf(0.29, h)); c.closePath(); c.fill();
      } else if (outfit === 'swim') {
        fabric = false;
        c.fillStyle = skinC; c.fillRect(0, 0, w, h);
        if (female) {
          c.fillStyle = shirtC; c.fillRect(0, cyOf(0.3, h), w, h);
          c.fillRect(w / 2 - 60, cyOf(0.3, h), 120, cyOf(0.16, h) - cyOf(0.3, h) + 1);
          c.fillStyle = skinC; c.beginPath(); c.ellipse(w / 2, cyOf(0.3, h), 46, 44, 0, 0, 2 * PI); c.fill(); // open back
          c.fillStyle = shirtC; [26, w - 34, w / 2 - 34, w / 2 + 26].forEach(function (x) { c.fillRect(x, 0, 8, cyOf(0.28, h)); });
        } else {
          // çıplak gövde: göğüs / karın kası gölgeleri
          c.fillStyle = 'rgba(0,0,0,0.07)'; c.beginPath(); c.ellipse(0, cyOf(0.27, h), 60, 8, 0, 0, 2 * PI); c.fill();
          c.beginPath(); c.ellipse(w, cyOf(0.27, h), 60, 8, 0, 0, 2 * PI); c.fill();
          c.fillRect(0, cyOf(0.12, h), 2, 60); c.fillRect(w - 2, cyOf(0.12, h), 2, 60);
          c.fillStyle = 'rgba(0,0,0,0.035)'; [0.16, 0.09, 0.02].forEach(function (y) { c.fillRect(0, cyOf(y, h), 16, 2); c.fillRect(w - 16, cyOf(y, h), 16, 2); });
          c.fillStyle = 'rgba(120,60,50,0.25)'; [34, w - 34].forEach(function (x) { c.beginPath(); c.arc(x, cyOf(0.255, h), 2.4, 0, 2 * PI); c.fill(); });
          if (tat && tat.chest) drawTat(c, tat.chest, 40, cyOf(0.31, h), 60, 54);
        }
      } else if (outfit === 'waiter') {
        c.fillStyle = vestC; c.fillRect(0, 0, w, h);
        c.fillStyle = shirtC;
        c.beginPath(); c.moveTo(0, 0); c.lineTo(52, 0); c.lineTo(0, cyOf(0.17, h)); c.fill();
        c.beginPath(); c.moveTo(w, 0); c.lineTo(w - 52, 0); c.lineTo(w, cyOf(0.17, h)); c.fill();
        c.fillRect(0, 0, w, 6);
        dots(5, [0.12, 0.05, -0.02], 3, '#55565c'); dots(w - 5, [0.12, 0.05, -0.02], 3, '#55565c');
      } else {
        c.fillStyle = shirtC; c.fillRect(0, 0, w, h);
        c.fillStyle = 'rgba(0,0,0,0.08)'; c.fillRect(0, h - 8, w, 8);
        if (outfit === 'dress') {
          c.fillStyle = skinC; c.beginPath(); c.ellipse(0, 0, 46, cyOf(0.36, h), 0, 0, 2 * PI); c.fill();
          c.beginPath(); c.ellipse(w, 0, 46, cyOf(0.36, h), 0, 0, 2 * PI); c.fill();
          c.fillStyle = 'rgba(0,0,0,0.12)'; c.fillRect(0, cyOf(0.02, h), w, 7); // waist seam
        } else if (outfit === 'shirt') {
          c.fillStyle = 'rgba(0,0,0,0.14)'; c.fillRect(7, 0, 2, h); c.fillRect(w - 9, 0, 2, h);
          dots(2, [0.36, 0.26, 0.16, 0.06, -0.04], 2.6, 'rgba(255,255,255,0.8)'); dots(w - 2, [0.36, 0.26, 0.16, 0.06, -0.04], 2.6, 'rgba(255,255,255,0.8)');
          c.strokeStyle = 'rgba(0,0,0,0.18)'; c.lineWidth = 2; c.strokeRect(22, cyOf(0.33, h), 36, cyOf(0.25, h) - cyOf(0.33, h));
        } else if (outfit === 'apron') {
          front(54, TY0, 0.33, apronC);
          c.strokeStyle = apronC; c.lineWidth = 6;
          c.beginPath(); c.moveTo(50, cyOf(0.33, h)); c.lineTo(36, 0); c.stroke();
          c.beginPath(); c.moveTo(w - 50, cyOf(0.33, h)); c.lineTo(w - 36, 0); c.stroke();
          c.fillStyle = apronC; c.fillRect(0, cyOf(0.02, h), w, 6); // waist tie
          c.fillStyle = 'rgba(0,0,0,0.1)'; c.fillRect(12, cyOf(0.2, h), 34, 3); c.fillRect(w - 46, cyOf(0.2, h), 34, 3);
        }
      }
      if (fabric) fabricShade(c, w, h);
      c.restore();
    });
    // kumaş gölgeleri: yan dikişler, omuz dikişi, bel kıvrımları, koltuk altı, etek dikişi, ince doku
    function fabricShade(c, w, h) {
      var i;
      c.fillStyle = 'rgba(0,0,0,0.13)'; c.fillRect(w * 0.25 - 1, 0, 2, h); c.fillRect(w * 0.75 - 1, 0, 2, h);
      c.fillStyle = 'rgba(255,255,255,0.05)'; c.fillRect(w * 0.25 + 1, 0, 1, h); c.fillRect(w * 0.75 + 1, 0, 1, h);
      [0.25, 0.75].forEach(function (u) { // yanlara doğru hafif koyulaşma + koltuk altı kıvrımları
        var gr = c.createLinearGradient(w * (u - 0.12), 0, w * (u + 0.12), 0);
        gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, 'rgba(0,0,0,0.09)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = gr; c.fillRect(w * (u - 0.12), 0, w * 0.24, h);
        c.strokeStyle = 'rgba(0,0,0,0.07)'; c.lineWidth = 3;
        for (i = 0; i < 3; i++) { c.beginPath(); c.moveTo(w * u, cyOf(0.36 - i * 0.03, h)); c.quadraticCurveTo(w * (u + (u < 0.5 ? -0.05 : 0.05)), cyOf(0.3 - i * 0.03, h), w * (u + (u < 0.5 ? -0.09 : 0.09)), cyOf(0.31 - i * 0.04, h)); c.stroke(); }
      });
      c.strokeStyle = 'rgba(0,0,0,0.06)'; c.lineWidth = 4; // bel kıvrımları
      for (i = 0; i < 9; i++) { var x0 = (i * 57) % w, y0 = cyOf(-0.06 + (i % 3) * 0.025, h); c.beginPath(); c.moveTo(x0, y0); c.bezierCurveTo(x0 + 20, y0 - 6, x0 + 40, y0 + 6, x0 + 62, y0 - 2); c.stroke(); }
      c.strokeStyle = 'rgba(0,0,0,0.12)'; c.lineWidth = 1; c.setLineDash([4, 3]); // etek dikişi
      c.beginPath(); c.moveTo(0, h - 12); c.lineTo(w, h - 12); c.stroke(); c.setLineDash([]);
      c.fillStyle = 'rgba(0,0,0,0.08)'; c.fillRect(0, 0, w, 3); // omuz / yaka dikişi
      if (!LT) { c.fillStyle = 'rgba(255,255,255,0.025)'; for (i = 0; i < 1600; i++) c.fillRect((i * 97) % w, (i * 61 + (i >> 3)) % h, 1, 1); }
    }
    var mShirt = MAT('#ffffff', F && F.rough ? F.rough : 0.85, nmTorso && outfit !== 'swim' ? { map: shirtTex, nm: nmTorso, ns: 0.3 } : { map: shirtTex });

    // kıyafet deseni: ön dikiş u = 0 (tuvalde x = 0 ve x = w), sırt ortası x = w/2
    function paintFashion(c, w, h) {
      var t = F.tex, base = shirtC, dk = shade(base, 0.7), lt = mix(base, '#ffffff', 0.22);
      var cy = function (y) { return cyOf(y, h); };
      function both(fn) { fn(0, 1); fn(w, -1); }
      function poly(pts, colr, one) { (one ? function (fn) { fn(0, 1); } : both)(function (x0, d) { c.fillStyle = colr; c.beginPath(); pts.forEach(function (q, i) { var x = x0 + d * q[0], y = cy(q[1]); if (i) c.lineTo(x, y); else c.moveTo(x, y); }); c.closePath(); c.fill(); }); }
      function line(x, y0, x2, y1, colr, lw) { both(function (x0, d) { c.strokeStyle = colr; c.lineWidth = lw || 2; c.beginPath(); c.moveTo(x0 + d * x, cy(y0)); c.lineTo(x0 + d * x2, cy(y1)); c.stroke(); }); }
      function dots(x, ys, r, colr) { both(function (x0, d) { ys.forEach(function (y) { c.fillStyle = colr; c.beginPath(); c.arc(x0 + d * x, cy(y), r, 0, 2 * PI); c.fill(); c.fillStyle = 'rgba(255,255,255,0.25)'; c.beginPath(); c.arc(x0 + d * x - r * 0.3, cy(y) - r * 0.3, r * 0.35, 0, 2 * PI); c.fill(); }); }); }
      function band(y0, y1, colr) { c.fillStyle = colr; c.fillRect(0, cy(y1), w, cy(y0) - cy(y1)); }
      function zip() { poly([[0, -0.14], [2.5, -0.14], [2.5, 0.47], [0, 0.47]], '#b9bcc2'); }
      function ribs(a) { c.fillStyle = 'rgba(0,0,0,' + a + ')'; for (var x = 3; x < w; x += 7) c.fillRect(x, 0, 2, h); }
      c.fillStyle = base; c.fillRect(0, 0, w, h);
      if (t === 'suit' || t === 'tux' || t === 'blazer' || t === 'coat' || t === 'trench' || t === 'leather' || t === 'cardigan') {
        var vy = t === 'tux' ? 0.06 : t === 'suit' ? 0.11 : t === 'cardigan' ? 0.14 : 0.18;
        if (t === 'cardigan') ribs(0.06);
        if (t === 'leather') { c.fillStyle = 'rgba(255,255,255,0.06)'; for (var lx = 0; lx < w; lx += 23) c.fillRect(lx, 0, 9, h); }
        if (t !== 'cardigan') poly([[48, 0.47], [66, 0.47], [12, vy + 0.07], [0, vy]], t === 'tux' ? '#2e3036' : dk); // yaka (revers)
        if (t !== 'cardigan') line(48, 0.47, 0, vy, 'rgba(0,0,0,0.25)', 1.5);
        poly([[0, 0.47], [48, 0.47], [0, vy]], inC); // iç gömlek / tişört
        if (F.tie) { poly([[0, 0.455], [9, 0.455], [7, 0.42], [12, 0.13], [0, 0.09]], F.tie); line(0, 0.42, 7, 0.42, 'rgba(0,0,0,0.25)', 1.5); }
        if (t === 'suit' || t === 'tux' || t === 'blazer') {
          dots(3.5, t === 'tux' ? [0.02] : [0.06, -0.03], 3.2, dk);
          line(52, -0.02, 92, -0.02, dk, 3); // cep kapağı
          line(64, 0.3, 88, 0.31, dk, 2);
          if (t === 'suit') poly([[66, 0.31], [82, 0.31], [80, 0.335], [68, 0.34]], '#f4f4f2', true); // mendil
        }
        if (t === 'coat' || t === 'trench') { dots(20, [0.17, 0.07, -0.03], 3.6, t === 'trench' ? '#4a3a26' : '#111216'); line(70, 0.1, 96, -0.06, dk, 3); }
        if (t === 'trench') { band(-0.005, 0.03, shade(base, 0.8)); poly([[0, -0.01], [9, -0.01], [9, 0.035], [0, 0.035]], '#3a2c1c'); }
        if (t === 'cardigan') dots(5, [0.1, 0.03, -0.04, -0.11], 3, shade(base, 0.55));
        if (t === 'leather') { line(26, 0.2, 18, -0.14, '#9aa0a8', 2.5); line(60, 0.06, 86, 0.06, '#9aa0a8', 2); }
      } else if (t === 'vest') {
        c.fillStyle = inC; [w * 0.25, w * 0.75].forEach(function (x) { c.beginPath(); c.ellipse(x, cy(0.4), 46, cy(0.3) - cy(0.47), 0, 0, 2 * PI); c.fill(); });
        c.fillStyle = mix(base, '#9aa0a8', 0.3); c.fillRect(w * 0.34, cy(0.3), w * 0.32, h - cy(0.3)); // sırt astarı
        poly([[0, 0.47], [40, 0.47], [0, 0.18]], inC);
        poly([[0, 0.455], [8, 0.455], [6, 0.42], [10, 0.2], [0, 0.17]], F.tie || '#2b4a7a');
        dots(3.5, [0.13, 0.07, 0.01, -0.05], 2.8, dk);
      } else if (t === 'bomber' || t === 'track' || t === 'puffer' || t === 'varsity') {
        if (t === 'puffer') { [0.34, 0.22, 0.1, -0.02].forEach(function (y) { band(y - 0.006, y + 0.006, dk); var gr = c.createLinearGradient(0, cy(y + 0.06), 0, cy(y)); gr.addColorStop(0, 'rgba(255,255,255,0.12)'); gr.addColorStop(1, 'rgba(0,0,0,0.1)'); c.fillStyle = gr; c.fillRect(0, cy(y + 0.06), w, cy(y) - cy(y + 0.06)); }); band(0.36, 0.47, lt); }
        if (t === 'track') { c.fillStyle = c2C; [w * 0.25, w * 0.75].forEach(function (x) { c.fillRect(x - 7, 0, 5, h); c.fillRect(x + 2, 0, 5, h); }); }
        if (t === 'varsity') { band(-0.14, -0.1, c2C); band(-0.095, -0.085, c2C); poly([[30, 0.33], [48, 0.36], [62, 0.31], [56, 0.24], [36, 0.24]], c2C, true); }
        else band(-0.14, -0.105, dk);
        zip();
        if (t === 'bomber') line(40, 0.24, 70, 0.3, '#b9bcc2', 2.5);
      } else if (t === 'denim') {
        c.fillStyle = 'rgba(255,255,255,0.05)'; for (var dy = 0; dy < h; dy += 3) c.fillRect(0, dy, w, 1);
        poly([[0, 0.47], [24, 0.47], [0, 0.37]], inC);
        poly([[26, 0.33], [70, 0.33], [70, 0.25], [48, 0.23], [26, 0.25]], dk);
        line(14, 0.47, 14, -0.14, shade(base, 0.85), 3); line(0, 0.2, 110, 0.2, shade(base, 0.85), 2);
        dots(7, [0.38, 0.27, 0.16, 0.05, -0.06], 2.8, '#c9a24a'); dots(48, [0.29], 2.4, '#c9a24a');
        band(-0.14, -0.1, shade(base, 0.85));
      } else if (t === 'hoodie') {
        poly([[0, 0.12], [58, 0.12], [76, -0.1], [0, -0.1]], shade(base, 0.86));
        line(58, 0.12, 76, -0.1, 'rgba(0,0,0,0.2)', 1.5);
        poly([[8, 0.43], [11, 0.43], [11, 0.27], [8, 0.27]], '#e9e6df'); band(-0.14, -0.105, shade(base, 0.8));
      } else if (t === 'polo') {
        poly([[0, 0.47], [7, 0.47], [7, 0.31], [0, 0.31]], shade(base, 0.88)); dots(3.5, [0.43, 0.36], 2.4, '#f4f4f2');
        poly([[58, 0.32], [70, 0.32], [70, 0.3], [58, 0.3]], lum(base) > 0.5 ? '#1c2233' : '#f4f4f2', true);
        band(-0.14, -0.12, shade(base, 0.9));
      } else if (t === 'tee' || t === 'graphic') {
        band(-0.14, -0.125, 'rgba(0,0,0,0.12)');
        var ac = lum(base) > 0.55 ? '#20242e' : '#f2f1ec';
        if (t === 'tee') poly([[56, 0.33], [66, 0.35], [72, 0.3], [62, 0.28]], ac, true);
        else {
          both(function (x0) {
            c.strokeStyle = ac; c.lineWidth = 7; c.beginPath(); c.arc(x0, cy(0.2), 44, 0, 2 * PI); c.stroke();
            c.fillStyle = '#f2b134'; c.beginPath(); c.moveTo(x0 - 12, cy(0.32)); c.lineTo(x0 + 10, cy(0.32)); c.lineTo(x0 - 2, cy(0.21)); c.lineTo(x0 + 14, cy(0.21)); c.lineTo(x0 - 14, cy(0.06)); c.lineTo(x0 - 4, cy(0.18)); c.lineTo(x0 - 18, cy(0.18)); c.closePath(); c.fill();
          });
        }
      } else if (t === 'knit' || t === 'sweater') {
        ribs(0.07);
        if (t === 'sweater') { band(0.2, 0.3, lt); c.fillStyle = dk; for (var x = 0; x < w; x += 18) { c.beginPath(); c.moveTo(x, cy(0.25)); c.lineTo(x + 9, cy(0.29)); c.lineTo(x + 18, cy(0.25)); c.lineTo(x + 9, cy(0.21)); c.fill(); } }
        band(-0.14, -0.11, shade(base, 0.85));
      } else if (t === 'oxford' || t === 'linen' || t === 'floral') {
        if (t === 'floral') {
          var r0 = 7;
          for (var i = 0; i < 90; i++) { r0 = (r0 * 16807) % 2147483647; var fx = r0 % w; r0 = (r0 * 16807) % 2147483647; var fy = r0 % h; c.fillStyle = ['#f2d24b', '#f4f1ea', '#e0663a'][i % 3]; for (var kk = 0; kk < 5; kk++) { c.beginPath(); c.arc(fx + Math.cos(kk * 1.26) * 5, fy + Math.sin(kk * 1.26) * 5, 3.6, 0, 2 * PI); c.fill(); } }
        }
        if (t === 'linen') { c.fillStyle = 'rgba(0,0,0,0.04)'; for (var yy = 0; yy < h; yy += 5) c.fillRect(0, yy, w, 1); }
        if (t === 'oxford') { c.fillStyle = 'rgba(255,255,255,0.06)'; for (var ox = 0; ox < w; ox += 4) c.fillRect(ox, 0, 1, h); }
        if (t !== 'oxford') poly([[0, 0.47], [26, 0.47], [0, 0.31]], skinC);
        line(8, t === 'oxford' ? 0.47 : 0.31, 8, -0.14, 'rgba(0,0,0,0.14)', 2);
        dots(3, t === 'oxford' ? [0.38, 0.28, 0.18, 0.08, -0.02, -0.11] : [0.24, 0.14, 0.04, -0.06], 2.6, 'rgba(255,255,255,0.85)');
        if (t === 'oxford') { c.strokeStyle = 'rgba(0,0,0,0.18)'; c.lineWidth = 2; c.strokeRect(24, cy(0.33), 36, cy(0.25) - cy(0.33)); }
      }
    }

    // ---------- rig ----------
    var g = new T.Group(); g.name = 'HomeChar';
    var body = G(g, 0, 0, 0); body.scale.setScalar(K);
    var root = G(body, 0, 0, 0);
    var pelvis = G(root, 0, 0.95, 0);
    var spine = G(pelvis, 0, 0.08, 0);
    var neck = G(spine, 0, 0.44, 0);
    var head = G(neck, 0, 0.066, 0);
    head.scale.setScalar((opts.head > 0.8 && opts.head < 1.5 ? +opts.head : kid ? 1.17 : female ? 1.0 : 1.05) * 0.93); // yeni kafa biraz daha gerçekçi oranda
    var sh = [], el = [], wr = [], hp = [], kn = [], an = [];
    var SHX = female ? 0.163 : 0.178, SHY = female ? 0.392 : 0.398, L1 = 0.29, L2 = 0.26, HPX = female ? 0.084 : 0.078;
    var SEG = LT ? 12 : 18; // gövde / kol / bacak çevre bölmeleri

    // front-only bulge (bust / belly): amt metres at height yc (gaussian width ys)
    function bulge(geo, yc, ys, amt) {
      var p = geo.attributes.position;
      for (var i = 0; i < p.count; i++) {
        var x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.sqrt(x * x + z * z);
        if (r < 1e-4 || z <= 0) continue;
        var c = z / r, f = Math.exp(-Math.pow((y - yc) / ys, 2)) * c * c;
        if (female) f *= Math.min(1, Math.pow(Math.abs(x) / 0.06 + 0.25, 1.2)); // two soft lobes for a bust
        p.setZ(i, z + amt * f);
      }
    }
    // dövme dokusu: ten rengi + desen; u merkezi uc (0 = ön), v merkezi vc (0 alt, 1 üst); çevre / boy (m)
    function tatTex(key, uc, vc, circ, len, size) {
      var tw = LT ? 64 : 128, th = LT ? 128 : 256;
      return cachedTex(T, ['tat', key, skinC, uc, vc, LT].join('|'), tw, th, function (c, w, h) {
        c.fillStyle = skinC; c.fillRect(0, 0, w, h);
        [-1, 0, 1].forEach(function (k) { drawTat(c, key, (uc + k) * w, (1 - vc) * h, size / circ * w, size / len * h); }); // dikiş (u = 0/1) üzerinden sarılır
      });
    }

    // torso (shirt) – lathe with the outfit painted on (number on the back at u = 0.5)
    var hem = outfit === 'swim' || outfit === 'dress' ? [[0, -0.14], [0.13, -0.14], [0.142, -0.09]] : null;
    var torsoGeo = lathe(hem ? hem.concat(female ? [[0.140, -0.02], [0.137, 0.06], [0.143, 0.15], [0.158, 0.23], [0.166, 0.30], [0.168, 0.355], [0.16, 0.40], [0.135, 0.436], [0.08, 0.458], [0, 0.468]]
      : [[0.150, -0.02], [0.150, 0.06], [0.158, 0.15], [0.172, 0.23], [0.183, 0.30], [0.186, 0.355], [0.176, 0.40], [0.145, 0.436], [0.085, 0.458], [0, 0.468]]) : female ? [[0, -0.14], [0.195, -0.14], [0.182, -0.09], [0.152, -0.02], [0.137, 0.06], [0.143, 0.15], [0.158, 0.23],
      [0.166, 0.30], [0.168, 0.355], [0.16, 0.40], [0.135, 0.436], [0.08, 0.458], [0, 0.468]]
      : [[0, -0.14], [0.19, -0.14], [0.175, -0.09], [0.154, -0.02], [0.150, 0.06], [0.158, 0.15], [0.172, 0.23],
      [0.183, 0.30], [0.186, 0.355], [0.176, 0.40], [0.145, 0.436], [0.085, 0.458], [0, 0.468]], SEG + 2, TY0, TY1);
    if (female) { bulge(torsoGeo, 0.27, 0.055, 0.045); weld(torsoGeo); } else if (old) { bulge(torsoGeo, 0.04, 0.1, 0.05); weld(torsoGeo); }
    else if (outfit === 'swim') { bulge(torsoGeo, 0.27, 0.07, 0.012); weld(torsoGeo); } // göğüs kası
    var puff = F && F.puff ? 1.07 : 1;
    M(torsoGeo, mShirt, spine, 0, 0, 0, puff, puff > 1 ? 1.01 : 1, puff > 1 ? 0.75 : 0.68);
    // collar
    if (F) {
      var fc = F.col;
      if (fc === 'shirt' || fc === 'polo' || fc === 'lapel') {
        var fcl = M(new T.CylinderGeometry(fc === 'polo' ? 0.064 : 0.062, fc === 'polo' ? 0.08 : 0.075, 0.045, SEG, 1, true), MAT(fc === 'lapel' ? inC : F.sl || shirtC, 0.8, { side: T.DoubleSide }), spine, 0, 0.452, 0.004);
        fcl.rotation.x = 0.28;
        if (fc === 'lapel') { // ceketin yakası ensede
          var jcl = M(new T.CylinderGeometry(0.074, 0.094, 0.055, SEG, 1, true, PI - 1.7, 3.4), MAT(shirtC, 0.75, { side: T.DoubleSide }), spine, 0, 0.445, -0.004);
          jcl.rotation.x = 0.3;
        }
      } else if (fc === 'turtle') {
        M(new T.CylinderGeometry(0.058, 0.066, 0.085, SEG, 1, true), MAT(shirtC, 0.9, clothO({ side: T.DoubleSide })), spine, 0, 0.472, 0.002);
      } else {
        var fco = M(new T.TorusGeometry(0.06, fc === 'rib' ? 0.018 : 0.014, 6, SEG), mTrim, spine, 0, 0.45, 0.006, 1.1, 0.92, 1);
        fco.rotation.x = PI / 2 + 0.28;
        if (fc === 'hood') { var hd = M(new T.SphereGeometry(0.11, 14, 8, 0, 2 * PI, 0, PI * 0.55), MAT(shirtC, 0.85, { side: T.DoubleSide }), spine, 0, 0.43, -0.1, 1.05, 0.55, 0.75); hd.rotation.x = -0.6; }
      }
      if (F.bow) M(merge([[new T.SphereGeometry(1, 8, 6), mtx(-0.022, 0, 0, 0, 0, 0, 0.024, 0.016, 0.009)], [new T.SphereGeometry(1, 8, 6), mtx(0.022, 0, 0, 0, 0, 0, 0.024, 0.016, 0.009)]]), MAT(F.bow, 0.5), spine, 0, 0.434, 0.1);
    } else if (outfit === 'shirt' || outfit === 'waiter') {
      var cl = M(new T.CylinderGeometry(0.062, 0.075, 0.045, SEG, 1, true), MAT(shirtC, 0.8, { side: T.DoubleSide }), spine, 0, 0.452, 0.004);
      cl.rotation.x = 0.28;
      if (outfit === 'waiter') M(merge([[new T.SphereGeometry(1, 8, 6), mtx(-0.022, 0, 0, 0, 0, 0, 0.024, 0.016, 0.009)], [new T.SphereGeometry(1, 8, 6), mtx(0.022, 0, 0, 0, 0, 0, 0.024, 0.016, 0.009)]]), MAT('#101014', 0.6), spine, 0, 0.432, 0.09);
    } else if (outfit !== 'swim' && outfit !== 'dress') {
      var collar = M(new T.TorusGeometry(female ? 0.06 : 0.058, 0.014, 6, SEG), mTrim, spine, 0, 0.45, 0.006, 1.1, 0.92, 1);
      collar.rotation.x = PI / 2 + 0.28;
    }
    // shorts / pelvis
    M(lathe(outfit === 'swim' ? [[0, -0.14], [0.09, -0.148], [0.152, -0.11], [0.162, -0.06], [0.16, 0.0], [0.156, 0.03], [0, 0.034]] : [[0, -0.14], [0.09, -0.148], [0.152, -0.11], [0.162, -0.06], [0.152, 0.0], [0.125, 0.04], [0, 0.05]], SEG), mShorts, pelvis, 0, 0, 0, female ? 1.08 : 1, 1, outfit === 'swim' ? 0.7 : female ? 0.64 : 0.6);
    // skirt (dress) / apron panel: follow the thighs a bit (see apply)
    var skirt = null;
    if (outfit === 'dress') {
      skirt = G(pelvis, 0, 0.04, 0);
      M(lathe([[0.146, 0.07], [0.16, 0.0], [0.19, -0.08], [0.212, -0.19], [0.24, -0.37], [0.255, -0.47]], SEG), MAT(shirtC, 0.8, clothO({ side: T.DoubleSide })), skirt, 0, 0, 0, 1, 1, 0.78);
    } else if (F && F.coat) { // palto / trençkot etekleri: önü açık
      skirt = G(pelvis, 0, 0.05, 0);
      M(new T.LatheGeometry([[0.168, 0.05], [0.172, 0.0], [0.184, -0.1], [0.196, -0.24], [0.206, -0.4]].map(function (q) { return new T.Vector2(q[0], q[1]); }), SEG, 0.34, 2 * PI - 0.68),
        MAT(shirtC, F.rough || 0.8, clothO({ side: T.DoubleSide })), skirt, 0, 0, 0, 1, 1, 0.8);
    } else if (outfit === 'apron' || outfit === 'waiter') {
      var al = outfit === 'waiter' ? 0.32 : 0.42, ag = new T.CylinderGeometry(0.2, 0.215, al, 12, 1, true, -1.15, 2.3); ag.translate(0, -al / 2, 0);
      skirt = G(pelvis, 0, -0.035, 0);
      M(ag, MAT(apronC, 0.85, { side: T.DoubleSide }), skirt, 0, 0, 0, 1, 1, 0.72);
    }

    // arms
    var sleeveGeo = merge([[new T.SphereGeometry(0.06, SEG, LT ? 5 : 8, 0, 2 * PI, 0, PI / 2), null], [new T.CylinderGeometry(0.06, 0.054, 0.17, SEG, 1, true), mtx(0, -0.085, 0)]]);
    var upperGeo = new T.CapsuleGeometry(0.043, 0.2, LT ? 3 : 5, LT ? 8 : 14);
    (function () { // biceps / deltoid hafifçe
      var p = upperGeo.attributes.position;
      for (var i = 0; i < p.count; i++) { var y = p.getY(i), f = 1 + 0.09 * gs(y, 0.03, 0.07) * (female ? 0.4 : 1); p.setX(i, p.getX(i) * f); p.setZ(i, p.getZ(i) * (1 + (f - 1) * 1.2)); }
      upperGeo.computeVertexNormals();
      // dokunun v'si yüksekliğe göre (kapsülün kendi v'si nokta sırasına göre: düz kısım v .45–.55'e sıkışıyordu,
      // üst kol dövmesi dirseğe düşüyordu)
      var uv = upperGeo.attributes.uv, h = 0.2 / 2 + 0.043;
      for (var k = 0; k < p.count; k++) uv.setY(k, (p.getY(k) + h) / (2 * h));
      uv.needsUpdate = true;
    })();
    // noktalar alttan üste: yukarıdan aşağı verilince yüzler içe bakıyor, kolun arka iç duvarı görünüyordu (dövmeler kolun arkasında, aynalı)
    var foreGeo = lathe([[0, 0.035], [0.034, 0.028], [0.042, -0.03], [0.040, -0.11], [0.030, -0.235], [0.026, -0.262], [0, -0.27]].reverse(), LT ? 8 : 14, -0.27, 0.035);
    // el: avuç + parmaklar + başparmak (bilek çerçevesi: el -y boyunca, başparmak +z, avuç içi +x)
    var handGeo = sharedGeo('hand' + (LT ? 'L' : 'H'), function () {
      var s = LT ? 6 : 10, parts = [[new T.SphereGeometry(1, s + 2, s), mtx(0.001, -0.05, -0.002, 0, 0, 0, 0.0175, 0.044, 0.039)]];
      if (LT) parts.push([new T.CapsuleGeometry(1, 1, 2, 6), mtx(0.006, -0.094, -0.003, 0, 0, 0.22, 0.011, 0.016, 0.03)]);
      else [[-0.021, 0.034], [-0.0075, 0.042], [0.0065, 0.045], [0.02, 0.039]].forEach(function (f) {
        parts.push([new T.CapsuleGeometry(0.0074, f[1] - 0.014, 2, 6), mtx(0.007, -0.082 - f[1] * 0.42, f[0] * 0.95, 0, 0, 0.26)]);
      });
      parts.push([new T.CapsuleGeometry(0.0088, 0.03, 2, s - 2), mtx(0.009, -0.05, 0.036, 0.55, 0, -0.35)]);
      return merge(parts);
    });
    var tArm = tat && !longSleeves;
    SIDES.forEach(function (s, i) {
      var q = G(spine, s * SHX, SHY, -0.005); q.rotation.order = 'XZY';
      M(sleeveGeo, mSleeve, q, 0, 0, 0, (female ? 0.86 : 0.92) * puff, 0.9, (female ? 0.86 : 0.92) * puff);
      var upMat = longSleeves ? mSleeve : mSkin, foMat = longSleeves ? mSleeve : mSkin;
      // dövmeler: sağ kol (i = 1) dışı u ≈ .82, sol kol (i = 0) u ≈ .18
      if (tArm && i === 1 && tat.up) upMat = MAT('#ffffff', 0.6, { map: tatTex(tat.up, 0.8, 0.3, 0.27, 0.29, 0.1) });
      var fk = i === 1 ? tat && tat.arm : tat && tat.arm2;
      if (tArm && fk) foMat = MAT('#ffffff', 0.6, { map: tatTex(fk, i === 1 ? 0.92 : 0.08, 0.55, 0.24, 0.305, 0.12) });
      M(upperGeo, upMat, q, 0, -0.165, 0, female ? 0.9 : 1, 1, female ? 0.9 : 1);
      var e = G(q, 0, -L1, 0);
      M(foreGeo, foMat, e, 0, 0, 0, female ? 0.9 : 1, 1, female ? 0.9 : 1);
      if (longSleeves) M(new T.TorusGeometry(0.036, 0.006, 4, LT ? 8 : 14), mSleeve, e, 0, -0.236, 0, female ? 0.9 : 1, 1, female ? 0.9 : 1).rotation.x = PI / 2; // manşet
      var w = G(e, 0, -L2, 0);
      var hm = M(handGeo, mSkin, w, 0, 0, 0); hm.scale.x = s; // mirror so the thumb sits in front for both hands
      sh.push(q); el.push(e); wr.push(w);
    });

    // legs
    var thighGeo = lathe([[0, 0.2], [0.05, 0.195], [0.07, 0.15], [0.072, 0.06], [0.068, -0.05], [0.06, -0.15], [0.055, -0.19], [0, -0.2]], SEG - 2);
    var shinGeo = lathe([[0, 0.07], [0.04, 0.06], [0.052, 0.025], [0.057, -0.05], [0.056, -0.13], [0.046, -0.24], [0.036, -0.34], [0.034, -0.40], [0, -0.41]], SEG - 2);
    var sockGeo = new T.CylinderGeometry(0.0395, 0.037, 0.1, SEG - 2), ankleGeo = sharedGeo('ankle' + LT, function () { return new T.SphereGeometry(0.035, LT ? 8 : 12, LT ? 6 : 8); });
    // ayakkabı: düz tabanlı, burnu alçak üst kısım + bağcık / dikiş dokusu; ayrı taban
    var shoeGeo = sharedGeo('shoe' + (LT ? 'L' : 'H'), function () {
      var geo = new T.SphereGeometry(1, LT ? 12 : 18, LT ? 8 : 12), p = geo.attributes.position;
      for (var k = 0; k < p.count; k++) {
        var x = p.getX(k), y = p.getY(k), z = p.getZ(k);
        if (y < 0) y *= 0.3;
        if (z > 0 && y > 0) y *= 1 - 0.42 * z * z;
        if (z < -0.6 && y > 0) y *= 1 + 0.2 * (-z - 0.6);
        x *= 1 + 0.08 * z;
        p.setXYZ(k, x, y, z);
      }
      geo.computeVertexNormals(); return geo;
    });
    var soleGeo = sharedGeo('sole' + (LT ? 'L' : 'H'), function () {
      var geo = new T.CylinderGeometry(1, 1, 0.026, LT ? 14 : 22), p = geo.attributes.position;
      for (var k = 0; k < p.count; k++) { var z = p.getZ(k); p.setX(k, p.getX(k) * (1 + 0.1 * z)); if (z > 0.75 && p.getY(k) < 0) p.setY(k, p.getY(k) + 0.006 * (z - 0.75) * 4); }
      geo.computeVertexNormals(); return geo;
    });
    var mShoe = shoeK === 'bare' ? mSkin : MAT('#ffffff', shoeK === 'dress' ? 0.32 : shoeK === 'flat' ? 0.45 : 0.6, { map: cachedTex(T, ['shoe', shoeK, shoeC, soleC, LT].join('|'), LT ? 64 : 128, LT ? 32 : 64, function (c, w, h) {
      c.fillStyle = shoeC; c.fillRect(0, 0, w, h);
      var X = function (u) { return u * w; }, Y = function (t) { return t / PI * h; };
      c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.ellipse(X(0.75), Y(0.25), w * 0.09, h * 0.12, 0, 0, 2 * PI); c.fill(); // bilek ağzı
      if (shoeK === 'sneaker') {
        c.fillStyle = 'rgba(255,255,255,0.9)'; c.fillRect(0, Y(1.5), w, Y(0.2)); // orta taban şeridi
        c.strokeStyle = lum(shoeC) > 0.6 ? 'rgba(40,40,46,0.85)' : 'rgba(240,240,236,0.9)'; c.lineWidth = Math.max(1, w / 64);
        for (var k = 0; k < 5; k++) { var t0 = 0.2 + k * 0.13; c.beginPath(); c.moveTo(X(0.25) - w * 0.035, Y(t0)); c.lineTo(X(0.25) + w * 0.035, Y(t0 + 0.06)); c.moveTo(X(0.25) + w * 0.035, Y(t0)); c.lineTo(X(0.25) - w * 0.035, Y(t0 + 0.06)); c.stroke(); }
        c.fillStyle = 'rgba(0,0,0,0.12)'; c.fillRect(X(0.4), Y(0.75), w * 0.2, Y(0.5)); c.fillRect(X(0.9), Y(0.75), w * 0.2, Y(0.5)); // yan panel
        c.fillRect(0, Y(1.05), w, Math.max(1, h / 32)); // burun dikişi
      } else if (shoeK === 'boot') {
        c.fillStyle = 'rgba(0,0,0,0.18)'; c.fillRect(0, Y(1.35), w, Y(0.15));
        c.strokeStyle = 'rgba(220,200,160,0.7)'; c.lineWidth = 1; for (var b = 0; b < 4; b++) { c.beginPath(); c.moveTo(X(0.22), Y(0.25 + b * 0.12)); c.lineTo(X(0.28), Y(0.25 + b * 0.12)); c.stroke(); }
      } else {
        c.fillStyle = 'rgba(255,255,255,0.14)'; c.beginPath(); c.ellipse(X(0.25), Y(1.0), w * 0.06, h * 0.12, 0, 0, 2 * PI); c.fill(); // parlak burun
        c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = 1; c.beginPath(); c.moveTo(0, Y(1.15)); c.lineTo(w, Y(1.15)); c.stroke();
      }
    }) });
    var mSole = MAT(soleC, 0.7);
    SIDES.forEach(function (s, i) {
      var q = G(pelvis, s * HPX, -0.02, 0);
      if (outfit === 'swim' && !female) M(thighGeo, mShorts, q, 0, -0.12, 0, 1.06, 0.5, 1.06); // short swim trunks
      if (outfit !== 'swim' || female) M(thighGeo, mThigh, q, 0, -0.21, 0, mThigh === mSkin ? 0.92 : 1, 1, mThigh === mSkin ? 0.92 : 1);
      if (outfit === 'swim' && !female) M(thighGeo, mSkin, q, 0, -0.3, 0, 0.9, 0.5, 0.9);
      var k = G(q, 0, -0.43, 0);
      M(shinGeo, mShin, k, 0, 0, 0, longPants ? 1.14 : 1, 1, longPants ? 1.14 : 1);
      if (outfit === 'kit') M(sockGeo, mSock, k, 0, -0.36, 0);
      var a = G(k, 0, -0.42, 0);
      if (bareFeet) M(shoeGeo, mShoe, a, 0, -0.0525, 0.045, 0.042, 0.045, 0.12); // bare foot + flip-flop sole
      else if (outfit === 'dress') M(shoeGeo, mShoe, a, 0, -0.054, 0.045, 0.045, 0.04, 0.125); // flats
      else M(shoeGeo, mShoe, a, 0, -0.041, 0.045, 0.054, 0.055, 0.135);
      if (bareFeet || outfit === 'dress') M(ankleGeo, mShin === mSkin || bareFeet ? mSkin : mShin, a, 0, -0.008, -0.004, 1, 1.2, 1); // ayak bileği
      if (shoeK === 'boot' && !bareFeet) M(new T.CylinderGeometry(0.047, 0.05, 0.09, SEG - 4), mShoe, a, 0, -0.005, -0.005);
      var thin = bareFeet || outfit === 'dress';
      M(soleGeo, mSole, a, 0, thin ? -0.072 : -0.067, 0.046, thin ? 0.05 : 0.058, thin ? 0.6 : 1, 0.14);
      hp.push(q); kn.push(k); an.push(a);
    });

    // ---------- baş: şekillendirilmiş kafa ----------
    var HC = 0.115;
    var fw = (kid ? 1.0 : 0.97 + R() * 0.06) - (female ? 0.02 : 0), jawK = (female ? 0.3 : 0.23) + (R() - 0.5) * 0.08 - (kid ? 0.08 : 0);
    var chinK = kid ? 0.002 : 0.003 + R() * 0.006 - (female ? 0.002 : 0), cheekK = 0.003 + R() * 0.004 + (kid ? 0.003 : 0);
    var noseS = (female ? 0.88 : 1) * (0.9 + R() * 0.22) * (kid ? 0.78 : 1), noseW = 0.88 + R() * 0.26, lipF = (female ? 1.1 : 0.95) + R() * 0.18;
    var faceL = kid ? 0.97 : 0.98 + R() * 0.05, browY = R() * 0.004;
    var RX = 0.0935 * fw, RY = 0.1205 * faceL, RZ = 0.106;
    // birim yön -> kafa merkezine göre yüzey noktası (m)
    function hpt(dx, dy, dz, o) {
      var x = dx * RX, y = dy * RY, z = dz * RZ, ax = Math.abs(dx), sg = dx < 0 ? -1 : 1;
      if (dz < 0) z *= 1.05 + 0.04 * Math.max(0, dy); // ense yuvarlaklığı
      if (dy < 0) { var t = -dy, f = 1 - jawK * Math.pow(t, 1.6); x *= f; if (dz < 0) z *= 1 - 0.32 * t * t; }
      if (dz > 0) {
        z *= 1 - 0.07 * dz * dz * (1 - Math.abs(dy)); // daha düz yüz
        var ch = cheekK * gs(dy, -0.08, 0.2) * gs(ax, 0.58, 0.2) * dz; z += ch; x += sg * ch * 0.6; // elmacık
        z -= 0.0062 * gs(dy, 0.1, 0.13) * gs(ax, 0.34, 0.14) * dz; // göz çukuru
        z += 0.0042 * gs(dy, 0.3 + browY, 0.1) * gs(ax, 0.3, 0.3) * dz; // kaş kemiği
        z += 0.004 * gs(dy, -0.42, 0.18) * gs(ax, 0, 0.3); // ağız çevresi
        var cz = chinK * gs(dy, -0.83, 0.12) * gs(ax, 0, 0.24); z += cz; y -= cz * 0.5; // çene ucu
        z -= 0.003 * gs(dy, 0.1, 0.25) * gs(ax, 0.82, 0.15); // şakak
        x += sg * 0.0025 * gs(dy, -0.55, 0.15) * gs(ax, 0.75, 0.2) * (female ? 0.3 : 1); // çene köşesi
      }
      o.x = x; o.y = y; o.z = z; return o;
    }
    var _o = { x: 0, y: 0, z: 0 };
    // ön yüzeyde (x, y) noktasının z'si
    function surfZ(x, y) {
      var dx = x / RX, dy = y / RY, dz;
      for (var it = 0; it < 6; it++) {
        dz = Math.sqrt(Math.max(0.02, 1 - dx * dx - dy * dy)); var l = Math.sqrt(dx * dx + dy * dy + dz * dz);
        hpt(dx / l, dy / l, dz / l, _o); dx += (x - _o.x) / RX; dy += (y - _o.y) / RY;
      }
      dz = Math.sqrt(Math.max(0.02, 1 - dx * dx - dy * dy)); var L = Math.sqrt(dx * dx + dy * dy + dz * dz);
      return hpt(dx / L, dy / L, dz / L, _o).z;
    }
    // yerel nokta -> doku pikseli (yaklaşık; özellikler ekvatora yakın olduğu için yeterli)
    function uvPx(x, y, z, W, H) {
      var dx = x / RX, dy = y / RY, dz = z / RZ, l = Math.sqrt(dx * dx + dy * dy + dz * dz); dx /= l; dy /= l; dz /= l;
      var th = Math.acos(clamp(dy, -1, 1)), ph = Math.atan2(dz, -dx); if (ph < 0) ph += 2 * PI;
      return [ph / (2 * PI) * W, th / PI * H];
    }
    function fp(x, y, W, H) { return uvPx(x, y, surfZ(x, y), W, H); }

    // ---------- saç / sakal parametreleri ----------
    var HS = {
      short: { T0: 0.01, T1: 0.0025, sc: 'full', fl: 'side' }, buzz: { sh: 0, sc: 'buzz' }, crew: { T0: 0.009, T1: 0.002, top: 0.5, sc: 'fade', fl: 'up' },
      fade: { T0: 0.012, T1: 0, top: 0.6, sc: 'fade', fl: 'up', b: [[0, 0.72, 0.68, 0.006, 0.3]] }, undercut: { T0: 0.019, T1: 0.006, top: 0.56, sc: 'shaved', fl: 'back', b: [[0, 0.72, 0.68, 0.012, 0.3]], gl: 1 },
      quiff: { T0: 0.012, T1: 0.004, top: 0.45, sc: 'fade', fl: 'up', b: [[0, 0.74, 0.66, 0.034, 0.27]] },
      pompadour: { T0: 0.02, T1: 0.006, top: 0.4, sc: 'fade', fl: 'back', gl: 1, b: [[0, 0.7, 0.7, 0.04, 0.32], [0, 0.95, 0.2, 0.012, 0.4]] },
      slick: { T0: 0.008, T1: 0.003, sc: 'full', fl: 'back', gl: 1 }, side: { T0: 0.012, T1: 0.003, sc: 'full', fl: 'side', b: [[0.35, 0.78, 0.5, 0.012, 0.3]] },
      crop: { T0: 0.01, T1: 0.003, top: 0.45, sc: 'fade', fr: 0.5, fl: 'down' }, curly: { T0: 0.026, T1: 0.012, sc: 'full', fl: 'curl', cu: 0.008, rp: 0.2 },
      curltop: { T0: 0.03, T1: 0, top: 0.52, sc: 'fade', fl: 'curl', cu: 0.009 }, afro: { T0: 0.065, T1: 0.042, sc: 'full', fl: 'curl', cu: 0.01, rp: 0.35 },
      dreads: { T0: 0.012, T1: 0.01, sc: 'full', fl: 'twist' }, braids: { T0: 0.004, T1: 0.004, sc: 'full', fl: 'rows' }, bun: { T0: 0.008, T1: 0.003, sc: 'full', fl: 'back' },
      topknot: { T0: 0.01, T1: 0, top: 0.55, sc: 'fade', fl: 'up' }, long: { T0: 0.013, T1: 0.012, sc: 'full', ear: 1, fl: 'down' }, pony: { T0: 0.008, T1: 0.003, sc: 'full', fl: 'back' },
      mohawk: { T0: 0.012, T1: 0, strip: 0.2, sc: 'shaved', fl: 'up' }, fauxhawk: { T0: 0.012, T1: 0.003, top: 0.5, sc: 'fade', fl: 'up', ridge: 0.024 },
      spiky: { T0: 0.012, T1: 0.005, sc: 'full', fl: 'up' }, mullet: { T0: 0.012, T1: 0.006, sc: 'full', fl: 'down' }, bowl: { T0: 0.016, T1: 0.01, sc: 'full', fr: 0.4, fl: 'down' },
      wavy: { T0: 0.016, T1: 0.012, sc: 'full', ear: 1, fl: 'wave' }, flattop: { T0: 0.01, T1: 0, top: 0.45, sc: 'fade', fl: 'up', flat: 1 }, design: { sh: 0, sc: 'buzz' }, bald: { sh: 0, sc: 'none' },
    };
    var HSp = HS[style] || HS.short;
    var hasShell = HSp.sh !== 0;
    // saç çizgisi: azimut |a| (0 = ön, π = arka) için dy eşiği
    var HLK = female ? [[0, 0.58], [0.5, 0.58], [0.8, 0.48], [1.1, 0.3], [1.25, 0.05], [1.34, 0.0], [1.45, 0.2], [1.8, 0.2], [2.0, -0.2], [2.4, -0.5], [3.2, -0.55]]
      : old ? [[0, 0.74], [0.4, 0.74], [0.62, 0.72], [0.95, 0.45], [1.12, 0.3], [1.22, 0.05], [1.3, -0.12], [1.38, -0.12], [1.45, 0.2], [1.8, 0.2], [2.0, -0.2], [2.4, -0.48], [3.2, -0.52]]
        : [[0, 0.6], [0.42, 0.6], [0.62, 0.54], [0.95, 0.42], [1.12, 0.3], [1.22, 0.05], [1.3, -0.16], [1.38, -0.16], [1.45, 0.2], [1.8, 0.2], [2.0, -0.2], [2.4, -0.5], [3.2, -0.56]];
    if (HSp.ear) HLK = HLK.map(function (k) { return k[0] >= 1.2 && k[0] <= 2.0 ? [k[0], Math.min(k[1], k[0] < 1.4 ? 0.0 : -0.38)] : k; });
    function hlY(dx, dz) { return hlA(Math.abs(Math.atan2(dx, dz))); }
    function hlA(a) {
      var y = pl(a, HLK);
      if (HSp.fr && a < 0.95) y = Math.min(y, HSp.fr + (a > 0.6 ? (a - 0.6) * 0.4 : 0));
      return y;
    }
    // şapka kenarı (dy eşiği)
    var capF = acc.cap ? 0.5 : 0.48, capB = acc.cap ? 0.1 : -0.06;
    function capEdge(dx, dz) { var a = Math.atan2(dx, dz); return capF + (capB - capF) * (1 - Math.cos(a)) / 2; }
    // saç kapsaması (0..1), jag: uç dalgalanması
    function hairCov(dx, dy, dz, jag) {
      if (!hasShell) return 0;
      var c = sstep((dy + jag - hlY(dx, dz)) / 0.05);
      if (HSp.top != null) c *= sstep((dy + jag * 0.6 - HSp.top) / 0.07);
      if (HSp.strip) c *= sstep((HSp.strip - Math.abs(dx) + jag * 0.15) / 0.05) * sstep((dy + 0.3) / 0.1);
      return c;
    }
    function hairTh(dx, dy, dz, p) {
      if (!hasShell) return 0;
      var a = sstep((dy - hlY(dx, dz)) / (HSp.rp || (HSp.fr ? 0.12 : 0.22)));
      if (HSp.top != null) a *= sstep((dy - HSp.top + 0.02) / 0.26);
      if (HSp.strip) a *= sstep((HSp.strip - Math.abs(dx)) / 0.06);
      if (a <= 0) return 0;
      var t = HSp.T1 + (HSp.T0 - HSp.T1) * sstep((dy - 0.1) / 0.7);
      if (HSp.ear) t = Math.max(t, 0.02 * gs(Math.abs(Math.atan2(dx, dz)), 1.6, 0.35) * sstep((dy + 0.4) / 0.2));
      if (style === 'afro') t *= 1 - 0.3 * sstep(-dz) * sstep(-dy * 2);
      if (HSp.b && !hat) HSp.b.forEach(function (b) { var ddx = dx - b[0], ddy = dy - b[1], ddz = dz - b[2]; t += b[3] * Math.exp(-(ddx * ddx + ddy * ddy + ddz * ddz) / (b[4] * b[4])); });
      if (HSp.ridge && !hat) t += HSp.ridge * gs(dx, 0, 0.16) * sstep((dy - 0.4) / 0.3);
      if (HSp.cu) t += HSp.cu * (0.6 + 0.4 * Math.sin(dx * 23 + 1.3) * Math.sin(dy * 29 + 0.7) * Math.sin(dz * 31 + 2.1) + 0.3 * Math.sin(dx * 53 + dz * 47) * Math.sin(dy * 61));
      if (HSp.flat && !hat) t = Math.max(t, clamp((0.152 - p.y) / Math.max(0.45, dy), 0.004, 0.05) * sstep((dy - 0.5) / 0.15));
      t *= a;
      if (hat) t = Math.min(t, dy > capEdge(dx, dz) - 0.1 ? 0.0045 : 0.012);
      return t;
    }
    // sakal bölgeleri (yerel m: x = |x|, y, z)
    var BJ = [[0, -0.031], [0.022, -0.036], [0.04, -0.036], [0.06, -0.03], [0.08, -0.016], [0.095, 0.006]];
    var JAW = [[0, -0.106], [0.05, -0.092], [0.075, -0.066], [0.088, -0.03], [0.096, 0.012]];
    function bFull(x, y, z, soft) { var zm = -0.03 + 0.045 * sstep((y + 0.075) / 0.03); return sstep((pl(x, BJ) - y) / (soft || 0.006)) * sstep((z - zm) / 0.012) * sstep((y + 0.13) / 0.01); }
    function bLip(x, y, z) { return gs(y, -0.0525, 0.0085) * sstep((0.029 - x) / 0.006) * sstep((z - 0.05) / 0.01); }
    function bMou(x, y, z) { return sstep((-0.0315 - y) / 0.004) * sstep((y + 0.0475) / 0.003) * sstep((0.031 - x) / 0.005) * sstep((z - 0.06) / 0.01); }
    function bChin(x, y, z, w) { return sstep((-0.064 - y) / 0.004) * sstep(((w || 0.022) - x) / 0.004) * sstep((z - 0.045) / 0.012) * sstep((y + 0.108) / 0.006); }
    // yumuşak elips bölge (çene / ağız çevresi), yalnız yüzün önünde
    function bEll(x, y, z, rx, ry) { var e = (x / rx) * (x / rx) + (y / ry) * (y / ry); return sstep((1 - e) / 0.25) * sstep((z - 0.045) / 0.012); }
    function beardCov(x, y, z, b) {
      switch (b) {
        case 'stubble': case 'full': case 'short': case 'long': return Math.max(bFull(x, y, z) * (1 - bLip(x, y, z)), bMou(x, y, z));
        case 'goatee': return Math.max(bMou(x, y, z), bEll(x, y + 0.084, z, 0.021, 0.024), bEll(x, y + 0.058, z, 0.03, 0.02) * (1 - bLip(x, y, z)) * sstep((x - 0.018) / 0.004));
        case 'vandyke': return Math.max(bMou(x, y, z), bEll(x, y + 0.088, z, 0.016 * clamp((0.115 + y) / 0.03, 0.2, 1), 0.024));
        case 'mustache': case 'handlebar': return bMou(x, y, z);
        case 'chinstrap': return sstep((0.011 - Math.abs(y - pl(x, JAW))) / 0.004) * sstep((z + 0.03) / 0.02);
        case 'chops': return Math.max(bMou(x, y, z), bFull(x, y, z, 0.012) * sstep((x - 0.05) / 0.018) * sstep((y + 0.085) / 0.02));
        case 'circle': return Math.max(bMou(x, y, z), bEll(x, y + 0.062, z, 0.031, 0.04) * (1 - bLip(x, y, z)));
        case 'soul': return gs(x, 0, 0.0065) * gs(y, -0.069, 0.0045) * sstep((z - 0.05) / 0.01);
      }
      return 0;
    }
    var BT = { full: 0.0055, short: 0.003, long: 0.007, goatee: 0.0045, vandyke: 0.0045, mustache: 0.0055, handlebar: 0.0055, chinstrap: 0.004, chops: 0.007, circle: 0.005, soul: 0.004 };
    var beardShell = beard && beard !== 'stubble';
    function beardTh(p, dz) {
      if (!beardShell) return 0;
      var x = Math.abs(p.x), c = beardCov(x, p.y, p.z, beard);
      if (c <= 0) return 0;
      var t = BT[beard] || 0.006;
      if (beard === 'full') t += 0.004 * gs(p.y, -0.1, 0.02) * sstep((0.05 - x) / 0.02);
      if (beard === 'long') t += 0.032 * sstep((-0.07 - p.y) / 0.035) * sstep((0.06 - x) / 0.03) * sstep((p.z + 0.01) / 0.03);
      if (beard === 'vandyke') t += 0.008 * sstep((-0.09 - p.y) / 0.015) * sstep((0.012 - x) / 0.01);
      if (beard === 'mustache' || beard === 'handlebar') t += 0.002 * sstep((-0.04 - p.y) / 0.006);
      return t * c;
    }

    // ---------- dokular: yüz (ten + kaş + dudak + kazıma saç + kirli sakal) ve saç kabuğu (alfa) ----------
    var FW = LT ? 256 : 512, FH = LT ? 128 : 256;
    var freck = lum(skinC) > 0.72 && R() < 0.18;
    var stubD = beard === 'stubble' ? 0.45 : beardShell ? 0.72 : !female && !kid ? 0.06 : 0;
    var faceKey = ['face', FW, skinC, hairC, browC, beardC, style, beard, female ? 1 : 0, old ? 1 : 0, kid ? 1 : 0, freck ? 1 : 0, hat ? 1 : 0, Math.round(lipF * 20), Math.round(browY * 1000), Math.round(fw * 100), Math.round(jawK * 100), Math.round(faceL * 100)].join('|');
    var faceTex = cachedTex(T, faceKey, FW, FH, function (c, W, H) {
      var W0 = W, H0 = H; W = W0 >> 1; H = H0 >> 1;
      var cv2 = document.createElement('canvas'); cv2.width = W; cv2.height = H; var c2 = cv2.getContext('2d');
      var img = c2.createImageData(W, H), D = img.data, S = rgb(skinC), HR = rgb(shade(hairC, 0.85)), BR = rgb(shade(beardC, 0.9)), RED = [196, 74, 70];
      var P = pixTab(W, H), px, py, i = 0, o = { x: 0, y: 0, z: 0 }, hlC = new Float32Array(W), capC = new Float32Array(W);
      for (px = 0; px < W; px++) { hlC[px] = hlA(P.az[px]); capC[px] = capF + (capB - capF) * (1 - P.sinP[px]) / 2; }
      var sc = HSp.sc, top = HSp.top != null ? HSp.top : 0.55, red = female ? P.redF : P.red, dark = female && !kid ? P.darkF : P.dark, ao = P.ao, strip = HSp.strip || 0;
      for (py = 0; py < H; py++) {
        var st = P.st[py], dy = P.dy[py];
        for (px = 0; px < W; px++, i += 4) {
          var j = i >> 2, r = S[0], gg = S[1], b = S[2], k = red[j], rn = frnd(), dz = P.sinP[px] * st, adx = Math.abs(P.cosP[px] * st);
          if (k > 0.002) { r += (RED[0] - r) * k; gg += (RED[1] - gg) * k; b += (RED[2] - b) * k; }
          k = dark[j]; if (k > 0.002) { r *= 1 - k; gg *= 1 - k * 1.08; b *= 1 - k * 1.02; }
          k = ao[j]; if (k > 0.002) { r *= 1 - k; gg *= 1 - k; b *= 1 - k; }
          // kafa derisindeki saç (kazıma, fade, kabuk altı)
          var hl = hlC[px], d = 0, cov = sc !== 'none' && dy > hl - 0.06 ? sstep((dy - hl) / 0.04 + (rn - 0.5) * 0.4) : 0;
          if (cov > 0) {
            if (sc === 'full') d = strip ? (adx < strip + 0.03 ? 0.9 : 0.2 * (0.6 + 0.4 * rn)) : 0.9;
            else if (sc === 'buzz') d = 0.62 * (0.72 + 0.28 * rn);
            else if (sc === 'shaved') d = strip ? (adx < strip + 0.03 ? 0.9 : 0.2 * (0.6 + 0.4 * rn)) : dy > top ? 0.9 : 0.2 * (0.6 + 0.4 * rn);
            else d = dy > top ? 0.9 : (0.1 + 0.7 * sstep((dy - hl - 0.05) / Math.max(0.1, top - hl))) * (0.75 + 0.25 * rn);
            if (hat && dy > capC[px]) d = Math.min(d, 0.5);
            d *= cov;
            r += (HR[0] - r) * d; gg += (HR[1] - gg) * d; b += (HR[2] - b) * d;
          }
          // sakal izi / kirli sakal / sakal altı
          if (stubD > 0 && dy < 0.35 && dz > -0.2) {
            hpt(-P.cosP[px] * st, dy, dz, o);
            var ox = Math.abs(o.x), bc = beard === 'stubble' ? Math.max(bFull(ox, o.y - 0.003, o.z, 0.014) * (1 - bLip(ox, o.y, o.z)), bMou(ox, o.y, o.z)) : beard ? beardCov(ox, o.y, o.z, beard) : bFull(ox, o.y - 0.006, o.z, 0.02) * (1 - bLip(ox, o.y, o.z));
            if (bc > 0) {
              d = stubD * bc * (beard === 'stubble' ? 0.55 + 0.45 * rn : stubD < 0.1 ? 1 : 0.85 + 0.15 * rn);
              r += (BR[0] - r) * d; gg += (BR[1] - gg) * d; b += (BR[2] - b) * d;
            }
          }
          if (!LT) { var n = (rn - 0.5) * 7; r += n; gg += n; b += n; }
          D[i] = r; D[i + 1] = gg; D[i + 2] = b; D[i + 3] = 255;
        }
      }
      c2.putImageData(img, 0, 0); c.drawImage(cv2, 0, 0, W0, H0); W = W0; H = H0;
      var s = W / 512;
      // çiller
      if (freck) { c.fillStyle = 'rgba(160,90,60,0.22)'; for (var f = 0; f < 60; f++) { var fx = (Math.random() - 0.5) * 0.08, fy = -0.014 + (Math.random() - 0.5) * 0.026, q = fp(fx, fy, W, H); c.beginPath(); c.arc(q[0], q[1], 0.6 * s + Math.random() * 0.6 * s, 0, 2 * PI); c.fill(); } }
      // yaşlılık çizgileri
      if (old) {
        c.strokeStyle = 'rgba(80,40,30,0.18)'; c.lineWidth = 1.6 * s;
        [0.056, 0.064, 0.072].forEach(function (y) { c.beginPath(); for (var t = -1; t <= 1; t += 0.1) { var q = fp(t * 0.032, y + Math.cos(t * 2) * 0.002, W, H); if (t === -1) c.moveTo(q[0], q[1]); else c.lineTo(q[0], q[1]); } c.stroke(); });
        [-1, 1].forEach(function (sd) {
          c.beginPath(); var q0 = fp(sd * 0.016, -0.028, W, H), q1 = fp(sd * 0.028, -0.06, W, H), qm = fp(sd * 0.027, -0.042, W, H); c.moveTo(q0[0], q0[1]); c.quadraticCurveTo(qm[0], qm[1], q1[0], q1[1]); c.stroke();
          for (var k2 = 0; k2 < 3; k2++) { var a0 = fp(sd * 0.05, 0.012 + (k2 - 1) * 0.005, W, H), a1 = fp(sd * 0.06, 0.016 + (k2 - 1) * 0.009, W, H); c.beginPath(); c.moveTo(a0[0], a0[1]); c.lineTo(a1[0], a1[1]); c.stroke(); }
        });
      }
      // dudaklar (geometrinin çevresini renklendirir) + ağız çizgisi
      var lc0 = rgb(lipC);
      c.fillStyle = 'rgba(' + lc0[0] + ',' + lc0[1] + ',' + lc0[2] + ',0.7)';
      var mc = fp(0, -0.0525, W, H), mr = fp(0.024 * lipF, -0.0525, W, H), mt = fp(0, -0.045, W, H);
      c.beginPath(); c.ellipse(mc[0], mc[1], Math.abs(mr[0] - mc[0]), Math.abs(mc[1] - mt[1]) * 1.25 * lipF, 0, 0, 2 * PI); c.fill();
      c.strokeStyle = 'rgba(70,25,25,0.75)'; c.lineWidth = 1.6 * s; c.beginPath();
      for (var t = -1; t <= 1.001; t += 0.125) { var q = fp(t * 0.021 * lipF, -0.0515 - t * t * 0.0015, W, H); if (t === -1) c.moveTo(q[0], q[1]); else c.lineTo(q[0], q[1]); } c.stroke();
      // kaşlar: tel tel
      var bw = female ? 0.0032 : 0.0052 + (old ? 0.001 : 0), brc = rgb(browC);
      [-1, 1].forEach(function (sd) {
        var A = [sd * 0.012, 0.035 + browY], B = [sd * 0.034, 0.045 + browY + (female ? 0.003 : 0)], C = [sd * 0.056, 0.036 + browY];
        function bz(t) { var u = 1 - t; return [u * u * A[0] + 2 * u * t * B[0] + t * t * C[0], u * u * A[1] + 2 * u * t * B[1] + t * t * C[1]]; }
        c.fillStyle = 'rgba(' + brc[0] + ',' + brc[1] + ',' + brc[2] + ',0.35)';
        c.beginPath();
        for (var t2 = 0; t2 <= 1.001; t2 += 0.1) { var pp = bz(t2), q2 = fp(pp[0], pp[1] + bw * (1 - t2 * 0.6) * 0.5, W, H); if (!t2) c.moveTo(q2[0], q2[1]); else c.lineTo(q2[0], q2[1]); }
        for (t2 = 1; t2 >= -0.001; t2 -= 0.1) { var pq = bz(t2), q3 = fp(pq[0], pq[1] - bw * (1 - t2 * 0.6) * 0.5, W, H); c.lineTo(q3[0], q3[1]); }
        c.closePath(); c.fill();
        c.strokeStyle = 'rgba(' + brc[0] + ',' + brc[1] + ',' + brc[2] + ',0.8)'; c.lineWidth = 1.1 * s;
        var nS = LT ? 18 : 46;
        for (var j = 0; j < nS; j++) {
          var tt = j / nS, p0 = bz(tt), off = (Math.random() - 0.5) * bw * (1 - tt * 0.6), ang = tt < 0.25 ? 1.2 : 0.35;
          var a0 = fp(p0[0], p0[1] + off - bw * 0.3, W, H), a1 = fp(p0[0] + sd * Math.cos(ang) * 0.004, p0[1] + off + Math.sin(ang) * 0.0035 - bw * 0.3, W, H);
          c.beginPath(); c.moveTo(a0[0], a0[1]); c.lineTo(a1[0], a1[1]); c.stroke();
        }
        // kirpik çizgisi / eyeliner
        c.strokeStyle = female && !kid ? 'rgba(20,12,10,0.85)' : 'rgba(40,22,18,0.45)'; c.lineWidth = (female ? 2 : 1.2) * s;
        c.beginPath();
        for (var t3 = 0; t3 <= 1.001; t3 += 0.1) { var ea = PI * (1.12 - t3 * 0.24), q4 = fp(sd * 0.034 + Math.cos(ea) * 0.0125 * sd, 0.0125 + Math.sin(ea) * 0.0075 + 0.003, W, H); if (!t3) c.moveTo(q4[0], q4[1]); else c.lineTo(q4[0], q4[1]); }
        c.stroke();
      });
      // desenli kazıma: yanlarda açık çizgiler
      if (style === 'design') {
        c.strokeStyle = mix(skinC, '#ffffff', 0.12); c.lineWidth = 2.4 * s;
        [[0.52, 1], [0.98, -1]].forEach(function (q) {
          var x0 = q[0] * W, y0 = H * 0.36;
          c.beginPath(); c.moveTo(x0 - q[1] * 24 * s, y0); c.lineTo(x0 - q[1] * 10 * s, y0 - 8 * s); c.lineTo(x0 + q[1] * 4 * s, y0); c.lineTo(x0 + q[1] * 18 * s, y0 - 8 * s); c.stroke();
          c.beginPath(); c.moveTo(x0 - q[1] * 20 * s, y0 + 8 * s); c.lineTo(x0 + q[1] * 16 * s, y0 + 8 * s); c.stroke();
          if (q[0] > 0.9) { c.beginPath(); c.moveTo(0, y0); c.lineTo(10 * s, y0 - 4 * s); c.stroke(); }
        });
      }
    });
    var mHead = MAT('#ffffff', 0.58, { map: faceTex });

    // saç kabuğu dokusu (alfa = saç / sakal kapsaması, renk = tel tel)
    var needShell = hasShell || beardShell;
    var tipC = typeof look.tips === 'string' && /^#[0-9a-f]{6}$/i.test(look.tips) && !old ? look.tips : null;
    var gloss = !!HSp.gl;
    var hairKey = ['hair', FW, style, hairC, beardC, tipC, beard, female ? 1 : 0, old ? 1 : 0, kid ? 1 : 0, Math.round(fw * 100), Math.round(jawK * 100), Math.round(faceL * 100), Math.round(chinK * 1000)].join('|');
    var hairTex = needShell ? cachedTex(T, hairKey, FW, FH, function (c, W, H) {
      var W0 = W, H0 = H; W = W0 >> 1; H = H0 >> 1;
      var cv2 = document.createElement('canvas'); cv2.width = W; cv2.height = H; var c2 = cv2.getContext('2d');
      var img = c2.createImageData(W, H), D = img.data, HCc = rgb(hairC), BCc = rgb(beardC), TPc = tipC ? rgb(tipC) : null;
      var P = pixTab(W, H), colJ = new Float32Array(W), colV = new Float32Array(W), hlC = new Float32Array(W), px, py, i = 0, o = { x: 0, y: 0, z: 0 }, prev = 0;
      for (px = 0; px < W; px++) { prev = prev * 0.45 + (frnd() - 0.5) * 1.1; colJ[px] = prev; colV[px] = (frnd() - 0.5) * 0.24; hlC[px] = hlA(P.az[px]); }
      var jagA = HSp.even ? 0.008 : HSp.fl === 'curl' ? 0.045 : HSp.T0 < 0.015 ? 0.02 : 0.03, strip = HSp.strip || 0, tp = HSp.top;
      for (py = 0; py < H; py++) {
        var st = P.st[py], dy = P.dy[py], hiL = (gloss ? 0.36 : 0.22) * gs(dy, 0.8, 0.08), lowL = 0.72 + 0.28 * sstep((dy + 0.5) / 1.3), tipM = TPc ? sstep((dy - 0.55) / 0.3) : 0;
        for (px = 0; px < W; px++, i += 4) {
          var jg = colJ[px] * jagA, hc = 0, bc = 0;
          if (hasShell && dy + jg > hlC[px] - 0.05) {
            hc = sstep((dy + jg - hlC[px]) / 0.05);
            if (tp != null) hc *= sstep((dy + jg * 0.6 - tp) / 0.07);
            if (strip) { var adx = Math.abs(P.cosP[px] * st); hc *= sstep((strip - adx + jg * 0.15) / 0.05) * sstep((dy + 0.3) / 0.1); }
          }
          var dz = P.sinP[px] * st;
          if (beardShell && dy < 0.35 && dz > -0.2) { hpt(-P.cosP[px] * st, dy, dz, o); bc = beardCov(Math.abs(o.x), o.y + colJ[px] * 0.0025, o.z, beard); }
          var cv = hc > bc ? hc : bc;
          if (cv < 0.3) { D[i + 3] = 0; D[i] = HCc[0]; D[i + 1] = HCc[1]; D[i + 2] = HCc[2]; continue; }
          var isH = hc >= bc, base = isH ? HCc : BCc, L = 0.86 + colV[px] + (frnd() - 0.5) * 0.12;
          if (isH) L = (L + hiL) * lowL; else L *= 0.95;
          var r = base[0] * L, gg = base[1] * L, b = base[2] * L;
          if (tipM > 0 && isH) { var tm = tipM * (0.7 + 0.3 * frnd()); r += (TPc[0] - r) * tm; gg += (TPc[1] - gg) * tm; b += (TPc[2] - b) * tm; }
          if (base[0] + base[1] + base[2] < 90) { r += 12 * L; gg += 10 * L; b += 9 * L; } // siyah saçta hafif parlaklık
          D[i] = r; D[i + 1] = gg; D[i + 2] = b; D[i + 3] = sstep((cv - 0.42) / 0.16) * 255;
        }
      }
      c2.putImageData(img, 0, 0); c.drawImage(cv2, 0, 0, W0, H0);
      var w2 = W, h2 = H; W = W0; H = H0;
      // teller
      c.globalCompositeOperation = 'source-atop';
      var s = W / 512, N = LT ? 700 : 2600, fl = HSp.fl;
      for (var n = 0; n < N; n++) {
        var x = frnd() * W, y = frnd() * H, a = D[((y * h2 / H | 0) * w2 + (x * w2 / W | 0)) * 4 + 3];
        if (a < 100) continue;
        var ddy = Math.cos(y / H * PI), isB = beardShell && ddy < 0.35 && ddy < hlY(-Math.cos(x / W * 2 * PI), Math.sin(x / W * 2 * PI)) - 0.05;
        var base2 = isB ? BCc : HCc, f = 0.55 + Math.random() * 0.8, al = 0.25 + Math.random() * 0.35;
        if (TPc && !isB && ddy > 0.55 && Math.random() < 0.6) base2 = TPc;
        c.strokeStyle = 'rgba(' + Math.min(255, base2[0] * f + 8) + ',' + Math.min(255, base2[1] * f + 6) + ',' + Math.min(255, base2[2] * f + 5) + ',' + al + ')';
        c.lineWidth = (0.8 + Math.random() * 0.7) * s;
        c.beginPath();
        if (fl === 'curl' && !isB) { c.arc(x, y, (2 + Math.random() * 3) * s, Math.random() * 6, Math.random() * 6 + 3.5); }
        else if (fl === 'twist' && !isB) { c.moveTo(x, y); c.lineTo(x + 3 * s, y + 4 * s); }
        else {
          var ang = PI / 2 + (Math.random() - 0.5) * 0.25, len = (isB ? 4 + Math.random() * 5 : 9 + Math.random() * 18) * s;
          if (fl === 'side' && !isB && ddy > 0.55) ang = (x / W < 0.5 ? 0 : PI) + (Math.random() - 0.5) * 0.3 + 0.25;
          var wv = fl === 'wave' ? 3 * s : 0;
          c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(ang) * len * 0.5 + wv, y + Math.sin(ang) * len * 0.5, x + Math.cos(ang) * len, y + Math.sin(ang) * len);
        }
        c.stroke();
      }
      c.globalCompositeOperation = 'source-over';
    }) : null;

    // ---------- kafa, kabuk, gözler, yüz parçaları ----------
    var HWS = LT ? 22 : 34, HHS = LT ? 16 : 26;
    var headGeo = grid(HWS, HHS, PI, function (dx, dy, dz, o) { return hpt(dx, dy, dz, o); });
    M(headGeo, mHead, head, 0, HC, 0);
    if (needShell) {
      var mShell = MAT('#ffffff', gloss ? 0.36 : style === 'afro' || HSp.fl === 'curl' ? 0.85 : 0.6, { map: hairTex, at: 0.5, side: T.DoubleSide, po: -2 });
      var shellGeo = grid(HWS, beardShell ? HHS : Math.round(HHS * 0.8), beardShell ? PI : PI * 0.8, function (dx, dy, dz, o) {
        hpt(dx, dy, dz, o);
        var t = Math.max(hairTh(dx, dy, dz, o), beardTh(o, dz)) + 0.0012, L = Math.sqrt(o.x * o.x + o.y * o.y + o.z * o.z), k = 1 + t / L;
        o.x *= k; o.y *= k; o.z *= k; return o;
      });
      M(shellGeo, mShell, head, 0, HC, 0);
    }
    // gözler: iris dokusu, parlak kornea, kırpışan kapaklar
    var irisC = kid || lum(skinC) < 0.5 ? ['#3a2416', '#2a1a10', '#4a2e18'][Math.floor(R() * 3)] : ['#3a2416', '#5a3a1c', '#4a6a3a', '#3e6a8a', '#6a5030', '#2a1a10'][Math.floor(R() * 6)];
    var eyeTex = cachedTex(T, 'eye|' + irisC + '|' + LT, LT ? 64 : 128, LT ? 32 : 64, function (c, w, h) {
      c.fillStyle = '#eee8e2'; c.fillRect(0, 0, w, h);
      var gr0 = c.createRadialGradient(w * 0.25, h * 0.5, w * 0.06, w * 0.25, h * 0.5, w * 0.3); gr0.addColorStop(0, 'rgba(0,0,0,0)'); gr0.addColorStop(1, 'rgba(200,120,110,0.35)');
      c.fillStyle = gr0; c.fillRect(0, 0, w, h);
      var cx = w * 0.25, cy = h * 0.5, rx = w * 0.085, ry = h * 0.17, ic = rgb(irisC);
      var gr = c.createRadialGradient(cx, cy, 0, cx, cy, rx);
      gr.addColorStop(0, 'rgb(' + ic.map(function (v) { return Math.min(255, v * 1.6 + 20) | 0; }).join(',') + ')'); gr.addColorStop(0.75, irisC); gr.addColorStop(1, 'rgb(' + ic.map(function (v) { return v * 0.4 | 0; }).join(',') + ')');
      c.fillStyle = gr; c.beginPath(); c.ellipse(cx, cy, rx, ry, 0, 0, 2 * PI); c.fill();
      c.strokeStyle = 'rgba(255,255,255,0.12)'; c.lineWidth = 0.6;
      for (var k = 0; k < 20; k++) { var a = k / 20 * 2 * PI; c.beginPath(); c.moveTo(cx + Math.cos(a) * rx * 0.4, cy + Math.sin(a) * ry * 0.4); c.lineTo(cx + Math.cos(a) * rx * 0.9, cy + Math.sin(a) * ry * 0.9); c.stroke(); }
      c.fillStyle = '#060404'; c.beginPath(); c.ellipse(cx, cy, rx * 0.42, ry * 0.42, 0, 0, 2 * PI); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.9)'; c.beginPath(); c.ellipse(cx + rx * 0.3, cy - ry * 0.32, rx * 0.16, ry * 0.16, 0, 0, 2 * PI); c.fill();
    });
    var mEye = MAT('#ffffff', 0.12, { map: eyeTex });
    var RE = 0.0126, EX = 0.0335, EY = 0.012, ez = surfZ(EX, EY + 0.002) - RE + 0.0056;
    var eSeg = LT ? 10 : 14;
    var eyeGeo = merge(SIDES.map(function (s) { return [new T.SphereGeometry(RE, eSeg, LT ? 8 : 12), mtx(s * EX, HC + EY, ez, 0, s * 0.04, 0)]; }), true);
    M(eyeGeo, mEye, head, 0, 0, 0).castShadow = false;
    // göz kapakları: üst kapak (kirpik çizgili) döner -> kırpma; alt kapak sabit
    var lidGeo = sharedGeo('lid' + (LT ? 'L' : 'H') + (female ? 'f' : 'm'), function () {
      var lc2 = new T.Color(1, 1, 1), lash = new T.Color(female ? 0.05 : 0.12, female ? 0.04 : 0.09, female ? 0.04 : 0.08);
      var up = new T.SphereGeometry(RE * 1.1, eSeg, 6, 0, 2 * PI, 0, PI * 0.56), lo = new T.SphereGeometry(RE * 1.07, eSeg, 4, 0, 2 * PI, PI * 0.66, PI * 0.34);
      return merge([[up, null, function (v) { return v < 0.2 ? lash : lc2; }], [lo, mtx(0, 0, 0, 0.12)]], false, true);
    });
    var mLid = MAT(skinC, 0.6, { vc: true });
    var lids = [], LID0 = -0.6, LID1 = 0.5;
    SIDES.forEach(function (s) { var lm = M(lidGeo, mLid, head, s * EX, HC + EY, ez); lm.rotation.x = LID0; lids.push(lm); lm.castShadow = false; });
    function blinkSet(bl) { var cl2 = clamp((1 - bl) / 0.88, 0, 1); for (var e = 0; e < lids.length; e++) { lids[e].rotation.x = LID0 + (LID1 - LID0) * cl2; } }
    // burun, kulaklar, dudaklar (tek ağ, köşe renkli)
    var cSkin = lc(skinC), cNose = lc(mix(skinC, '#c86a5a', 0.12)), cLip = lc(lipC), cEar = lc(mix(skinC, '#b0503f', 0.12)), cEarIn = lc(shade(skinC, 0.78));
    var fparts = [], fs2 = LT ? 7 : 10;
    var nz0 = surfZ(0, -0.004), nzt = surfZ(0, -0.024);
    fparts.push([new T.SphereGeometry(1, fs2, fs2 - 2), mtx(0, HC - 0.0045, surfZ(0, -0.0045) - 0.0022, -0.42, 0, 0, 0.0072 * noseW, 0.021 * noseS, 0.0085 * noseS), cSkin]); // burun sırtı
    fparts.push([new T.SphereGeometry(1, fs2, fs2 - 2), mtx(0, HC - 0.0205, nzt + 0.0015 + 0.004 * noseS, 0.2, 0, 0, 0.0074 * noseW, 0.0068, 0.0072 * noseS), cNose]); // burun ucu
    SIDES.forEach(function (s) { fparts.push([new T.SphereGeometry(1, fs2 - 2, fs2 - 4), mtx(s * 0.0082 * noseW, HC - 0.0245, surfZ(0.0082, -0.0245) - 0.0008, 0, s * 0.35, s * 0.3, 0.0046, 0.0042, 0.0058 * noseS), cNose]); }); // burun kanatları
    var lz = surfZ(0, -0.047), lz2 = surfZ(0, -0.058);
    fparts.push([new T.SphereGeometry(1, fs2 + 2, fs2 - 4), mtx(0, HC - 0.0465, lz - 0.0048, 0.15, 0, 0, 0.019 * (female ? 1 : 1.04), 0.0041 * lipF, 0.005), cLip]);
    fparts.push([new T.SphereGeometry(1, fs2 + 2, fs2 - 4), mtx(0, HC - 0.0572, lz2 - 0.0052, -0.2, 0, 0, 0.017, 0.005 * lipF, 0.0058), cLip]);
    var earX = hpt(1, -0.04, -0.06, { x: 0, y: 0, z: 0 }).x, ES = female || kid ? 0.88 : 1;
    SIDES.forEach(function (s) {
      fparts.push([new T.SphereGeometry(1, fs2, fs2 - 2), mtx(s * (earX + 0.003), HC - 0.006, -0.008, 0, s * 0.42, s * 0.08, 0.0085 * ES, 0.029 * ES, 0.0185 * ES), cEar]);
      fparts.push([new T.SphereGeometry(1, fs2 - 2, fs2 - 4), mtx(s * (earX + 0.0075), HC - 0.009, -0.004, 0, s * 0.42, 0, 0.004 * ES, 0.017 * ES, 0.011 * ES), cEarIn]);
      fparts.push([new T.SphereGeometry(1, fs2 - 2, fs2 - 4), mtx(s * (earX + 0.002), HC - 0.006 - 0.026 * ES, -0.0, 0, 0, 0, 0.006 * ES, 0.0085 * ES, 0.0075 * ES), cEar]);
    });
    M(merge(fparts, false, true), mFeat, head, 0, 0, 0).castShadow = false;
    // boyun: omuzlara açılan, başa doğru incelen
    var neckMat = mSkin;
    if (tat && tat.neck && !(F && F.col === 'turtle')) neckMat = MAT('#ffffff', 0.6, { map: tatTex(tat.neck, 0.27, 0.5, 0.3, 0.13, 0.06) });
    M(lathe([[0, -0.03], [0.07, -0.03], [0.058, 0.0], [0.052, 0.05], [0.05, 0.09], [0.046, 0.11], [0, 0.112]], LT ? 10 : 16, -0.03, 0.112), neckMat, neck, 0, 0.0, 0.0, female ? 0.9 : 1, 1, female ? 0.88 : 0.95);

    // ---------- saç ekleri: kartlar, tüpler, topuz, dikenler ----------
    var cardTex = cachedTex(T, 'card' + LT, LT ? 32 : 64, LT ? 128 : 256, function (c, w, h) {
      var img = c.createImageData(w, h), D = img.data, ends = [], vals = [];
      for (var x = 0; x < w; x++) { var ed = Math.min(x, w - 1 - x) / (w / 2); ends.push((0.7 + Math.random() * 0.3) * (0.55 + 0.45 * Math.sqrt(ed))); vals.push(0.78 + Math.random() * 0.22); }
      for (var y = 0; y < h; y++) for (x = 0; x < w; x++) {
        var v = y / h, i = (y * w + x) * 4, e = Math.min(x, w - 1 - x) / w, L = vals[x] * (0.9 + 0.25 * gs(v, 0.22, 0.08)) * (0.92 + Math.random() * 0.1);
        L *= 0.8 + 0.2 * sstep(v / 0.3);
        D[i] = D[i + 1] = D[i + 2] = Math.min(255, L * 235);
        D[i + 3] = (v < ends[x] ? 255 : 0) * (e < 0.3 ? (Math.random() < Math.pow(e / 0.3, 1.5) ? 1 : 0) : 1); // kart kenarları tel tel incelir
      }
      c.putImageData(img, 0, 0);
    }, { rep: 1 });
    var twistTex = cachedTex(T, 'twist' + LT, 32, 64, function (c, w, h) {
      var img = c.createImageData(w, h), D = img.data;
      for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) { var i = (y * w + x) * 4, L = 0.84 + 0.12 * Math.sin((x / w + y / h * 4) * 2 * PI * 2) + (Math.random() - 0.5) * 0.18; D[i] = D[i + 1] = D[i + 2] = clamp(L, 0, 1) * 230; D[i + 3] = 255; }
      c.putImageData(img, 0, 0);
    }, { rep: 1 });
    var cH = lc(mix(hairC, '#ffffff', 0.07)), cT = tipC ? lc(tipC) : null, cHd = lc(shade(hairC, 0.8));
    function hcol(s) { var c0 = cHd.clone().lerp(cH, sstep(s / 0.25)); if (cT) c0.lerp(cT, sstep((s - 0.55) / 0.35)); return c0; }
    var aCard = new Acc(), aTw = new Acc();
    // kafa yüzeyinde (dy yükseklikte, a azimutta) kabuğun biraz dışında bir nokta
    function onHead(a, dy, extra) {
      var r = Math.sqrt(Math.max(0, 1 - dy * dy)), dx = Math.sin(a) * r, dz = Math.cos(a) * r, o = hpt(dx, dy, dz, { x: 0, y: 0, z: 0 });
      var t = hairTh(dx, dy, dz, o) + (extra || 0), L = Math.sqrt(o.x * o.x + o.y * o.y + o.z * o.z), k = 1 + t / L;
      return new T.Vector3(o.x * k, o.y * k + HC, o.z * k);
    }
    // uzun saç kartları: kökten kafa çevresinden dışarı ve aşağı
    function hangCards(n, aMin, endY, width, wave, segs) {
      for (var j = 0; j < n; j++) {
        var sgn = j % 2 ? -1 : 1, a = sgn * (aMin + (PI - aMin) * (Math.floor(j / 2) / Math.max(1, Math.ceil(n / 2) - 1)));
        if (Math.abs(a) > PI) a = sgn * PI;
        var e0 = hat ? Math.min(0.3, capEdge(Math.sin(a), Math.cos(a)) - 0.06) : 0.66;
        var r0 = onHead(a, e0, -0.003), out = new T.Vector3(Math.sin(a), 0, Math.cos(a));
        var back = Math.cos(a) < -0.3, ey = (back ? endY : Math.max(endY, -0.15)) + (R() - 0.5) * 0.03, ox = back ? 0.0 : 0.012;
        var R1 = Math.max(0.09, Math.abs(Math.sin(a)) * 0.115 + Math.max(0, -Math.cos(a)) * 0.125 + 0.01);
        var pts = [r0];
        pts.push(onHead(a, e0 - 0.3, 0.001));
        pts.push(new T.Vector3(out.x * (R1 + ox), HC - 0.07, out.z * (R1 + ox) - 0.008));
        pts.push(new T.Vector3(out.x * (R1 + ox + 0.012) + (wave ? Math.sin(j) * 0.01 : 0), HC + ey * 0.6, out.z * (R1 + ox + 0.012) - 0.02));
        pts.push(new T.Vector3(out.x * (R1 + ox + 0.02) + (wave ? Math.cos(j) * 0.012 : 0), HC + ey, out.z * (R1 + ox + 0.02) - 0.012));
        aCard.card(pts, width, width * 0.7, segs, hcol, 0.005);
      }
    }
    var pony = null, LS = LT ? 5 : 9;
    switch (style) {
      case 'long': hangCards(LT ? 12 : 24, 1.2, -0.3, 0.055, false, LS); break;
      case 'wavy': hangCards(LT ? 10 : 20, 1.2, -0.16, 0.055, true, LS); break;
      case 'mullet': hangCards(LT ? 6 : 10, 2.1, -0.22, 0.055, false, LS); break;
      case 'pony': {
        var pa = hat ? onHead(PI, 0.02, 0.004) : onHead(PI, 0.32, 0.004);
        pony = G(head, pa.x, pa.y, pa.z);
        var pt = [new T.Vector3(0, 0, 0), new T.Vector3(0, -0.015, -0.03), new T.Vector3(0, -0.08, -0.05), new T.Vector3(0, -0.16, -0.045), new T.Vector3(0, -0.24, -0.03)];
        var aP = new Acc();
        aP.tube(pt, 0.021, 0.007, LT ? 6 : 10, LS, -1, hcol);
        aP.geo(new T.TorusGeometry(0.014, 0.005, 4, LT ? 8 : 12), mtx(0, -0.006, -0.012, 1.2, 0, 0), function () { return lc('#1c1c22'); }, false, 0.5);
        var pg = aP.build(); if (pg) M(pg, MAT('#ffffff', 0.6, { map: cardTex, vc: true, at: 0.4, side: T.DoubleSide }), pony, 0, 0, 0);
        break;
      }
      case 'bun': case 'topknot': {
        if (hat) break;
        var bp = style === 'bun' ? onHead(PI, 0.55, 0.026) : onHead(PI, 0.96, 0.024), br = style === 'bun' ? 0.042 : 0.034;
        aCard.geo(new T.SphereGeometry(br, LT ? 10 : 16, LT ? 8 : 12), mtx(bp.x, bp.y, bp.z, style === 'bun' ? -0.9 : -0.2, 0, 0, 1, 0.92, 1), function (s) { return hcol(s * 0.5); });
        var bv = aCard.u; for (var bi = aCard.u.length - (LT ? 11 * 9 : 17 * 13) * 2 + 1; bi < aCard.u.length; bi += 2) { bv[bi] = 0.75 + bv[bi] * 0.2; bv[bi - 1] = 0.36 + bv[bi - 1] * 0.28; } // dokunun opak kök / orta kısmı: şeffaf uç ve kenarlar topuzu delmesin
        aCard.geo(new T.TorusGeometry(br * 0.62, 0.005, 4, LT ? 8 : 12), mtx(bp.x * 0.9, bp.y - (style === 'bun' ? 0.01 : 0.022), bp.z * 0.9 - (style === 'bun' ? -0.012 : 0), style === 'bun' ? -0.9 + PI / 2 : PI / 2 - 0.2, 0, 0), function () { return lc('#1c1c22'); }, false, 0.5);
        break;
      }
      case 'dreads': {
        var nd = LT ? 12 : 24;
        for (var di = 0; di < nd; di++) {
          var dsg = di % 2 ? -1 : 1, da = dsg * (1.0 + (PI - 1.0) * (Math.floor(di / 2) / (nd / 2 - 1))), de = hat ? Math.min(0.28, capEdge(Math.sin(da), Math.cos(da)) - 0.06) : (di % 4 < 2 ? 0.5 : 0.3);
          var d0 = onHead(da, de, 0.002), dout = new T.Vector3(Math.sin(da), 0, Math.cos(da)), front = Math.cos(da) > 0.1;
          var dR = Math.abs(Math.sin(da)) * 0.108 + Math.max(0, -Math.cos(da)) * 0.118 + 0.01, dl = front ? -0.04 : -0.2 - (di % 3) * 0.04;
          aTw.tube([d0, onHead(da, de - 0.3, 0.01), new T.Vector3(dout.x * dR, HC - 0.06, dout.z * dR - 0.01), new T.Vector3(dout.x * (dR + 0.008), HC + dl, dout.z * (dR + 0.008) - 0.02)], 0.0085, 0.0068, LT ? 4 : 6, LT ? 5 : 9, 1, hcol);
        }
        break;
      }
      case 'braids': {
        var rows = LT ? 6 : 9;
        if (!hat) for (var ri = 0; ri < rows; ri++) {
          var xk = (ri - (rows - 1) / 2) * (0.62 / (rows - 1)), bpts = [];
          for (var gi = 0; gi <= 10; gi++) {
            var ga = 0.72 + gi / 10 * (3.55 - 0.72), dv = new T.Vector3(xk * 1.35 * (1 - 0.25 * Math.abs(Math.cos(ga))), Math.sin(ga), Math.cos(ga)).normalize(), o2 = hpt(dv.x, dv.y, dv.z, { x: 0, y: 0, z: 0 }), Lb = Math.sqrt(o2.x * o2.x + o2.y * o2.y + o2.z * o2.z), kb = 1 + 0.0075 / Lb;
            bpts.push(new T.Vector3(o2.x * kb, o2.y * kb + HC, o2.z * kb));
          }
          aTw.tube(bpts, 0.0056, 0.0048, LT ? 4 : 6, LT ? 10 : 18, 1, function () { return cH; });
        }
        [-0.03, 0.03].forEach(function (x) { var b0 = onHead(PI - x * 3, -0.42, 0.003); aTw.tube([b0, new T.Vector3(b0.x, b0.y - 0.06, b0.z - 0.015), new T.Vector3(b0.x * 1.2, b0.y - 0.16, b0.z - 0.02)], 0.009, 0.006, LT ? 4 : 6, LT ? 5 : 8, 1, hcol); });
        break;
      }
      case 'mohawk': case 'fauxhawk': case 'spiky': {
        if (hat) break;
        var spk = [];
        if (style === 'spiky') { for (var si = 0; si < (LT ? 14 : 30); si++) { var sy = 1 - (si + 0.5) / (LT ? 14 : 30) * 0.6, sr = Math.sqrt(1 - sy * sy), sa = si * 2.39996; if (Math.cos(sa) * sr < 0.55 || sy > 0.8) spk.push([Math.sin(sa) * sr, sy, Math.cos(sa) * sr, 0.03 + R() * 0.016, 0.014]); } }
        else { var nf = style === 'mohawk' ? (LT ? 6 : 9) : (LT ? 4 : 6); for (var fi = 0; fi < nf; fi++) { var fa = 0.75 + fi / (nf - 1) * (style === 'mohawk' ? 2.2 : 1.5); spk.push([0, Math.sin(fa), Math.cos(fa), style === 'mohawk' ? 0.07 - Math.abs(fi / (nf - 1) - 0.4) * 0.04 : 0.035, style === 'mohawk' ? 0.03 : 0.022]); } }
        spk.forEach(function (q) {
          var dvv = new T.Vector3(q[0], q[1], q[2]).normalize(), o3 = hpt(dvv.x, dvv.y, dvv.z, { x: 0, y: 0, z: 0 }), t0 = hairTh(dvv.x, dvv.y, dvv.z, o3), L3 = Math.sqrt(o3.x * o3.x + o3.y * o3.y + o3.z * o3.z);
          var base3 = new T.Vector3(o3.x, o3.y, o3.z).multiplyScalar((L3 + t0 * 0.15) / L3), dir = dvv.clone().add(new T.Vector3(0, 0.15, -0.3)).normalize();
          if (style !== 'mohawk') { // diken: kafa derisinden çıkan, uca doğru incelen tel demeti (kavisli tüp)
            var rootP = new T.Vector3(o3.x, o3.y + HC, o3.z).multiplyScalar(1).add(dvv.clone().multiplyScalar(t0 * 0.05)), side = new T.Vector3().crossVectors(dir, dvv).normalize();
            [-1, 0, 1].forEach(function (k2) {
              if (LT && k2) return;
              var r0 = rootP.clone().addScaledVector(side, k2 * 0.006), L4 = q[3] * (k2 ? 0.8 : 1);
              aCard.tube([r0, r0.clone().addScaledVector(dvv, L4 * 0.4).addScaledVector(dir, L4 * 0.15), r0.clone().addScaledVector(dir, L4 * 0.75).addScaledVector(side, k2 * 0.004), r0.clone().addScaledVector(dir, L4).addScaledVector(new T.Vector3(0, -1, 0), L4 * 0.08)], q[4] * 0.45, 0.0012, LT ? 4 : 5, LT ? 3 : 5, -1, function (t) { return hcol(0.35 + t * 0.65); });
            });
            return;
          }
          var qq = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir), cone = new T.ConeGeometry(q[4], q[3], LT ? 5 : 7, 1, true);
          cone.translate(0, q[3] / 2, 0);
          var mm = new T.Matrix4().compose(new T.Vector3(base3.x, base3.y + HC, base3.z), qq, new T.Vector3(0.4, 1, 1));
          aCard.geo(cone, mm, function (t) { return hcol(0.3 + t * 0.7); }, true);
        });
        break;
      }
    }
    if (beard === 'handlebar') SIDES.forEach(function (s) {
      var mz = surfZ(0.026, -0.046) + 0.004;
      aCard.tube([new T.Vector3(s * 0.022, HC - 0.044, mz + 0.002), new T.Vector3(s * 0.034, HC - 0.047, mz - 0.004), new T.Vector3(s * 0.043, HC - 0.04, mz - 0.01), new T.Vector3(s * 0.045, HC - 0.03, mz - 0.012)], 0.0045, 0.0012, LT ? 4 : 6, LT ? 4 : 8, -1, function () { return lc(beardC); });
    });
    var cg = aCard.build(); if (cg) M(cg, MAT('#ffffff', gloss ? 0.4 : 0.62, { map: cardTex, vc: true, at: 0.4, side: T.DoubleSide }), head, 0, 0, 0);
    var tg = aTw.build(); if (tg) M(tg, MAT('#ffffff', 0.85, { map: twistTex, vc: true }), head, 0, 0, 0);

    // gözlük / güneş gözlüğü
    var gCol = acc.sunglasses || acc.glasses || (opts.glasses ? '#1c1c22' : null);
    if (gCol) {
      var gp = [], gy = HC + EY + 0.001, gz = Math.max(surfZ(EX, EY + 0.03), surfZ(EX, EY)) + 0.012;
      SIDES.forEach(function (s) {
        gp.push([new T.TorusGeometry(0.0195, 0.0024, 4, LT ? 12 : 18), mtx(s * EX, gy, gz, 0, 0, 0, 1.1, 0.85, 1)]);
        var p0 = new T.Vector3(s * (EX + 0.021), gy + 0.004, gz - 0.003), p1 = new T.Vector3(s * (earX + 0.004), HC + 0.004, -0.012), mid = p0.clone().add(p1).multiplyScalar(0.5), len = p0.distanceTo(p1);
        var bq = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), p1.clone().sub(p0).normalize());
        gp.push([new T.BoxGeometry(0.0032, 0.0032, len), new T.Matrix4().compose(mid, bq, new T.Vector3(1, 1, 1))]);
      });
      gp.push([new T.BoxGeometry(0.02, 0.003, 0.003), mtx(0, gy + 0.004, gz + 0.001)]);
      M(merge(gp), MAT(gCol, 0.35, { metal: 0.4 }), head, 0, 0, 0);
      if (acc.sunglasses) M(merge(SIDES.map(function (s) { return [new T.SphereGeometry(1, 12, 8), mtx(s * EX, gy, gz - 0.001, 0, 0, 0, 0.021, 0.016, 0.005)]; })), MAT('#101216', 0.08, { metal: 0.6 }), head, 0, 0, 0);
      else { var gl = M(merge(SIDES.map(function (s) { return [new T.CircleGeometry(0.019, 14), mtx(s * EX, gy, gz, 0, 0, 0, 1.1, 0.85, 1)]; })), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.12, depthWrite: false }), head, 0, 0, 0); mats.push(gl.material); gl.castShadow = false; }
    }
    // kasket / bere: kafa yüzeyini izleyen kabuk; saç bandı
    if (acc.cap || acc.beanie) {
      var isCap = !!acc.cap, hcC = acc.cap || acc.beanie;
      var capTex = cachedTex(T, (isCap ? 'capT' : 'beanT') + LT, 128, 64, function (c, w, h) {
        c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h);
        if (isCap) {
          c.strokeStyle = 'rgba(0,0,0,0.22)'; c.lineWidth = 1.2;
          for (var k = 0; k < 6; k++) { var x = (k / 6 + 0.25 + 1 / 12) % 1 * w; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
          c.setLineDash([2, 2]); c.strokeStyle = 'rgba(0,0,0,0.2)'; c.beginPath(); c.moveTo(0, h - 5); c.lineTo(w, h - 5); c.stroke(); c.setLineDash([]);
          c.fillStyle = 'rgba(0,0,0,0.35)'; [0.7, 0.8].forEach(function (u) { c.beginPath(); c.arc(u * w, h * 0.6, 1.5, 0, 2 * PI); c.fill(); }); // havalandırma delikleri
        } else {
          for (var x2 = 0; x2 < w; x2 += 3) { c.fillStyle = 'rgba(0,0,0,0.16)'; c.fillRect(x2, 0, 1, h); }
          c.fillStyle = 'rgba(0,0,0,0.12)'; c.fillRect(0, h * 0.62, w, h * 0.38); c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(0, h * 0.62, w, 2);
        }
      }, { rep: 1 });
      var mCapM = MAT(hcC, isCap ? 0.75 : 0.95, { map: capTex, side: T.DoubleSide });
      var capGeo = grid(LT ? 18 : 32, LT ? 6 : 12, function (ph) { var dx = -Math.cos(ph), dz = Math.sin(ph); return Math.acos(clamp(capEdge(dx, dz), -1, 1)); }, function (dx, dy, dz, o) {
        hpt(dx, dy, dz, o);
        var t = isCap ? 0.0115 + 0.006 * sstep(dz) * sstep((dy - 0.45) / 0.4) : 0.014 + 0.02 * sstep((dy - 0.55) / 0.4) * (0.6 + 0.4 * sstep(-dz + 0.3)), L = Math.sqrt(o.x * o.x + o.y * o.y + o.z * o.z), k = 1 + t / L;
        o.x *= k; o.y *= k; o.z *= k; return o;
      }, true);
      M(capGeo, mCapM, head, 0, HC, 0);
      if (isCap) {
        var ce = onHead(0, capF + 0.06, 0.0115);
        var brimG = new T.CylinderGeometry(0.092, 0.092, 0.006, LT ? 12 : 20, 1, false, -PI / 2, PI), bpz = brimG.attributes.position;
        for (var bk = 0; bk < bpz.count; bk++) bpz.setY(bk, bpz.getY(bk) - 0.22 * bpz.getX(bk) * bpz.getX(bk));
        brimG.computeVertexNormals();
        var brim = M(brimG, MAT(shade(hcC, 0.92), 0.7), head, 0, ce.y - 0.001, ce.z - 0.024, 1, 1, 0.82); brim.rotation.x = 0.12;
        var top0 = onHead(0.0, 0.999, 0.0115 + 0.004); M(new T.SphereGeometry(0.008, 8, 6), mCapM, head, 0, top0.y, top0.z - 0.004, 1, 0.6, 1);
      } else {
        var bt = onHead(PI * 0.9, 0.97, 0.03); M(new T.SphereGeometry(0.02, LT ? 6 : 10, LT ? 5 : 8), MAT(shade(hcC, 0.9), 1), head, bt.x, bt.y, bt.z); // ponpon
      }
    } else if (acc.headband) {
      var hbp = [];
      for (var hk = 0; hk < 24; hk++) { var ha = hk / 24 * 2 * PI, hy = 0.6 - 0.25 * (1 - Math.cos(ha)) / 2, ho = onHead(ha, hy, 0.006); hbp.push(ho); }
      M(new T.TubeGeometry(new T.CatmullRomCurve3(hbp, true), LT ? 24 : 48, 0.0065, 5, true), MAT(acc.headband, 0.85), head, 0, 0, 0, 1, 1, 1);
    }
    if (acc.earrings) { var mEr = MAT(acc.earrings, 0.25, { metal: 0.85 }); SIDES.forEach(function (s) { M(new T.SphereGeometry(0.0065, 8, 6), mEr, head, s * (earX + 0.004), HC - 0.041, 0.0); }); }
    // zincir (göğüs üstünde) ve saat (sol bilek)
    if (acc.chain) {
      var mCh = MAT(acc.chain, 0.25, { metal: 0.85 }), zk = puff > 1 ? 1.1 : 1;
      var cvp = [[-0.066, 0.447, 0.079], [-0.05, 0.385, 0.126], [-0.026, 0.362, 0.134], [0, 0.352, 0.137], [0.026, 0.362, 0.134], [0.05, 0.385, 0.126], [0.066, 0.447, 0.079]];
      M(new T.TubeGeometry(new T.CatmullRomCurve3(cvp.map(function (q) { return new T.Vector3(q[0], q[1], q[2] * zk); })), 20, 0.0045, 5, false), mCh, spine, 0, 0, 0);
      M(new T.SphereGeometry(0.013, 8, 6), mCh, spine, 0, 0.338, 0.138 * zk, 1, 1.2, 0.6);
    }
    if (acc.watch) {
      M(new T.CylinderGeometry(0.036, 0.036, 0.022, 12), MAT('#1d1e22', 0.5), el[0], 0, -0.226, 0);
      var wfc = M(new T.CylinderGeometry(0.017, 0.017, 0.008, 12), MAT(acc.watch, 0.25, { metal: 0.8 }), el[0], 0.037, -0.226, 0); wfc.rotation.z = PI / 2;
    }

    // props: guitar (play) + football (kick)
    var guitar = G(spine, -0.03, 0.02, 0.17); guitar.rotation.set(0, 0, 0.42);
    var mWood = MAT('#b5763d', 0.5), mDark = MAT('#2a1b12', 0.6);
    M(merge([[new T.CylinderGeometry(0.125, 0.125, 0.075, 16), mtx(0, 0, 0, PI / 2)], [new T.CylinderGeometry(0.095, 0.095, 0.075, 16), mtx(0.13, 0, 0, PI / 2)]]), mWood, guitar, 0, 0, 0);
    M(merge([[new T.CylinderGeometry(0.034, 0.034, 0.004, 14), mtx(0.075, 0, 0.038, PI / 2)], [new T.BoxGeometry(0.40, 0.042, 0.022), mtx(0.38, 0, 0.026)],
      [new T.BoxGeometry(0.09, 0.058, 0.02), mtx(0.61, 0, 0.022, 0, 0, 0.1)], [new T.BoxGeometry(0.03, 0.08, 0.008), mtx(-0.06, 0, 0.04)]]), mDark, guitar, 0, 0, 0);
    guitar.visible = false;
    // hand props in the right hand (wrist frame: hand along -y, thumb toward +z, palm toward +x)
    var hold = G(wr[1], 0, -0.065, 0);
    var fork = M(merge([[new T.BoxGeometry(0.008, 0.004, 0.15), mtx(0, 0, 0.05)], [new T.BoxGeometry(0.022, 0.003, 0.035), mtx(0, 0, 0.135)]]), MAT('#c8ccd2', 0.3, { metal: 0.7 }), hold, 0.01, 0, 0);
    var cup = M(new T.CylinderGeometry(0.038, 0.032, 0.1, 14), MAT('#f4f1ea', 0.35), hold, 0.045, -0.005, 0.01); cup.rotation.x = PI / 2;
    var phone = M(new T.BoxGeometry(0.075, 0.008, 0.15), MAT('#141518', 0.3, { metal: 0.3 }), hold, 0.022, -0.01, 0.045); phone.rotation.z = PI / 2;
    fork.visible = cup.visible = phone.visible = false;
    // --- ek eşyalar: sağ el (hold) ve sol el (hold0) tutucuları; büyük eşyalar gövde (spine) önünde ---
    var hold0 = G(wr[0], 0, -0.065, 0);
    var PROPS = {};
    (function () {
      var mPaper = MAT('#f3efe4', 0.8), mInk = MAT('#1d2b5a', 0.6), mMetal = MAT('#c8ccd2', 0.3, { metal: 0.7 }), mBlack = MAT('#18191c', 0.5);
      var mGold = MAT('#d8b25a', 0.35, { metal: 0.6 }), mRed = MAT('#c8102e', 0.6), mWhite = MAT('#f4f1ea', 0.4);
      // kitap: gövdenin önünde, yüze doğru eğik açık kitap (iki kapak + sayfalar)
      var book = G(spine, 0, 0.3, 0.33); book.rotation.x = -1.0; book.scale.setScalar(1.3);
      M(merge([[new T.BoxGeometry(0.115, 0.165, 0.008), mtx(0.058, 0, 0, 0, 0.18)], [new T.BoxGeometry(0.115, 0.165, 0.008), mtx(-0.058, 0, 0, 0, -0.18)]]), MAT('#1f4f86', 0.6), book, 0, 0, 0);
      M(merge([[new T.BoxGeometry(0.105, 0.155, 0.012), mtx(0.055, 0, 0.008, 0, 0.18)], [new T.BoxGeometry(0.105, 0.155, 0.012), mtx(-0.055, 0, 0.008, 0, -0.18)]]), mPaper, book, 0, 0, 0);
      PROPS.book = book;
      // alışveriş poşeti: sol elden aşağı sarkar (sap + gövde)
      var bag = G(hold0, 0, 0, 0);
      M(new T.BoxGeometry(0.2, 0.23, 0.08), MAT('#e8c26a', 0.7), bag, 0, -0.17, 0);
      M(new T.TorusGeometry(0.035, 0.006, 6, 12, PI), mBlack, bag, 0, -0.055, 0);
      PROPS.bag = bag;
      // kalem (sağ el) ve kâğıt (gövde önünde, sol elin üstünde)
      var pen = G(hold, 0.01, 0, 0.0); M(new T.CylinderGeometry(0.006, 0.004, 0.13, 6), mInk, pen, 0, 0, 0.02).rotation.x = PI / 2; PROPS.pen = pen;
      var paper = G(spine, 0.05, 0.24, 0.36); paper.rotation.x = -1.15; M(new T.BoxGeometry(0.18, 0.24, 0.004), mPaper, paper, 0, 0, 0); PROPS.paper = paper;
      // golf sopası: başparmak yönünde (+z) uzanır
      var club = G(hold, 0.012, 0, 0);
      M(new T.CylinderGeometry(0.009, 0.006, 0.9, 6), mMetal, club, 0, 0, -0.42).rotation.x = PI / 2;
      M(new T.CylinderGeometry(0.013, 0.013, 0.2, 6), mBlack, club, 0, 0, -0.04).rotation.x = PI / 2;
      M(new T.BoxGeometry(0.1, 0.03, 0.05), mMetal, club, 0.03, 0, -0.87);
      PROPS.club = club;
      // pasta bıçağı
      var knife = G(hold, 0.012, 0, 0);
      M(new T.BoxGeometry(0.02, 0.02, 0.1), mWhite, knife, 0, 0, 0.0);
      M(new T.BoxGeometry(0.004, 0.035, 0.2), mMetal, knife, 0, 0.005, -0.15);
      PROPS.knife = knife;
      // mikrofon
      var mic = G(hold, 0.015, 0, 0);
      M(new T.CylinderGeometry(0.016, 0.012, 0.16, 8), mBlack, mic, 0, 0, 0.03).rotation.x = PI / 2;
      M(new T.SphereGeometry(0.026, 10, 8), MAT('#3a3d44', 0.4, { metal: 0.5 }), mic, 0, 0, 0.12);
      PROPS.mic = mic;
      // açık artırma küreği
      var paddle = G(hold, 0.012, 0, 0);
      M(new T.CylinderGeometry(0.008, 0.008, 0.16, 6), MAT('#8a5a2b', 0.6), paddle, 0, 0, 0.05).rotation.x = PI / 2;
      var pd = M(new T.CylinderGeometry(0.075, 0.075, 0.008, 16), mWhite, paddle, 0, 0, 0.19); pd.rotation.z = PI / 2;
      M(new T.CylinderGeometry(0.05, 0.05, 0.01, 16), mRed, paddle, 0, 0, 0.19).rotation.z = PI / 2;
      PROPS.paddle = paddle;
      // tenis raketi: sap başparmak yönünde (+z), oval baş avuç düzlemine dik
      var racket = G(hold, 0.012, 0, 0);
      M(new T.CylinderGeometry(0.014, 0.012, 0.2, 8), mBlack, racket, 0, 0, 0.04).rotation.x = PI / 2;
      M(new T.CylinderGeometry(0.008, 0.008, 0.1, 6), MAT('#2b6cd6', 0.4), racket, 0, 0, 0.18).rotation.x = PI / 2;
      var rh = M(new T.TorusGeometry(0.11, 0.009, 6, 22), MAT('#2b6cd6', 0.4), racket, 0, 0, 0.34); rh.rotation.y = PI / 2; rh.scale.set(1, 1, 1);
      rh.scale.x = 1.3; // baş, sap doğrultusunda biraz uzun (oval)
      var rs = M(new T.CircleGeometry(0.104, 20), new T.MeshStandardMaterial({ color: '#f2f2e8', transparent: true, opacity: 0.35, side: T.DoubleSide, roughness: 0.9 }), racket, 0, 0, 0.34); rs.rotation.y = PI / 2; rs.scale.x = 1.3;
      PROPS.racket = racket;
      // tepsi: sol el üstünde, gövde önünde düz (garson)
      var tray = G(spine, 0.2, 0.43, 0.25);
      M(new T.CylinderGeometry(0.15, 0.15, 0.012, 18), MAT('#b9bcc2', 0.3, { metal: 0.6 }), tray, 0, 0, 0);
      M(new T.CylinderGeometry(0.022, 0.018, 0.08, 10), MAT('#d9eef5', 0.1), tray, 0.05, 0.045, 0.03);
      M(new T.CylinderGeometry(0.022, 0.018, 0.08, 10), MAT('#e8a23a', 0.3), tray, -0.05, 0.045, -0.02);
      PROPS.tray = tray;
      // mısır / atıştırmalık kutusu (sol el önünde)
      var snack = G(hold0, -0.075, -0.01, 0.0);
      M(new T.CylinderGeometry(0.05, 0.038, 0.1, 10), mRed, snack, 0, 0, 0);
      M(new T.SphereGeometry(0.048, 10, 6, 0, 2 * PI, 0, PI / 2), MAT('#f6e3a1', 0.8), snack, 0, 0.045, 0);
      PROPS.snack = snack;
      // dambıllar (iki el)
      PROPS.db = [hold, hold0].map(function (h) {
        var d = G(h, 0.01, 0, 0);
        M(new T.CylinderGeometry(0.011, 0.011, 0.16, 6), mMetal, d, 0, 0, 0).rotation.x = PI / 2;
        [-0.065, 0.065].forEach(function (z) { M(new T.CylinderGeometry(0.035, 0.035, 0.03, 10), mBlack, d, 0, 0, z).rotation.x = PI / 2; });
        return d;
      });
      // sürahi (sağ el) ve tezgâhtaki bardak (barista)
      var jug = G(hold, 0.08, -0.01, 0.0);
      M(new T.CylinderGeometry(0.034, 0.038, 0.11, 12), mMetal, jug, 0, 0, 0);
      M(new T.BoxGeometry(0.012, 0.03, 0.03), mMetal, jug, 0, 0.04, 0.04);
      PROPS.jug = jug;
      var lcup = G(hold0, -0.065, -0.005, 0.0);
      M(new T.CylinderGeometry(0.036, 0.03, 0.085, 12), mWhite, lcup, 0, 0, 0);
      PROPS.lcup = lcup;
    })();
    var _ha = new T.Vector3(), _hb = new T.Vector3();
    // kitap/kâğıt her karede ellerin gerçek konumuna göre yerleşir: eller kenarı tutar, sayfaların içine girmez
    var _q0 = new T.Quaternion();
    // elde tutulan kap (mısır kutusu, bardak) elin açısı ne olursa olsun dik durur
    function upright(obj) { obj.parent.getWorldQuaternion(_q0); obj.quaternion.copy(_q0.invert()); g.getWorldQuaternion(_q0); obj.quaternion.multiply(_q0); }
    function propFit(o) {
      if (o.snack > 0.5 || o.lcup > 0.5 || o.jug > 0.5) { g.updateMatrixWorld(true); if (o.snack > 0.5) upright(PROPS.snack); if (o.lcup > 0.5) upright(PROPS.lcup); if (o.jug > 0.5) upright(PROPS.jug); }
      if (o.book <= 0.5 && o.paper <= 0.5) return;
      g.updateMatrixWorld(true);
      hold0.getWorldPosition(_ha); hold.getWorldPosition(_hb); spine.worldToLocal(_ha); spine.worldToLocal(_hb);
      if (o.book > 0.5) {
        var bk = PROPS.book, dx = _ha.x - _hb.x, dy = _ha.y - _hb.y, dz = _ha.z - _hb.z, dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
        var w = clamp(dist - 0.012, 0.12, 0.36); // iki sayfanın toplam genişliği (eller kenarın hemen dışında)
        bk.position.set((_ha.x + _hb.x) / 2, (_ha.y + _hb.y) / 2 + 0.035, (_ha.z + _hb.z) / 2 + 0.01);
        bk.rotation.set(-1.0, 0, Math.atan2(dy, dx) * 0.5);
        bk.scale.set(w / 0.23, 1.3, 1.3);
      }
      if (o.paper > 0.5) PROPS.paper.position.set(_ha.x - 0.11, _ha.y + 0.025, _ha.z + 0.01);
    }
    function propVis(o) {
      Object.keys(PROPS).forEach(function (k) {
        var on = o[k] > 0.5, p = PROPS[k];
        if (Array.isArray(p)) p.forEach(function (x) { x.visible = on; }); else p.visible = on;
      });
    }
    var ballTex = ctex(128, 64, function (c, w, h) {
      c.fillStyle = '#f4f4f4'; c.fillRect(0, 0, w, h); c.fillStyle = '#1b1b1f';
      for (var yy = 0; yy < 3; yy++) for (var xx = 0; xx < 5; xx++) {
        var cx = (xx + (yy % 2) * 0.5) * w / 5 + 6, cy = 8 + yy * 24, rr = 8;
        c.beginPath(); for (var k = 0; k < 5; k++) { var a = k * 2 * PI / 5 - PI / 2; c.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } c.fill();
      }
    });
    var ball = M(new T.SphereGeometry(0.11, 16, 12), MAT('#ffffff', 0.45, { map: ballTex }), root, -0.12, 0.11, 0.38);
    ball.visible = false;

    // soft blob shadow
    var blobTex = ctex(64, 64, function (c, w, h) {
      var gr = c.createRadialGradient(32, 32, 2, 32, 32, 32);
      gr.addColorStop(0, 'rgba(0,0,0,.5)'); gr.addColorStop(0.6, 'rgba(0,0,0,.2)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
    });
    var blobGeo = new T.PlaneGeometry(0.75 * K, 0.75 * K); geos.push(blobGeo);
    var blobMat = new T.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, opacity: 0.75 }); mats.push(blobMat);
    var blob = new T.Mesh(blobGeo, blobMat);
    blob.rotation.x = -PI / 2; blob.position.y = 0.006; blob.renderOrder = 1; blob.castShadow = false; blob.receiveShadow = false;
    g.add(blob);

    // ---------- arm IK (target in spine space) ----------
    var vS = new T.Vector3(), vD = new T.Vector3(), vP = new T.Vector3(), vU = new T.Vector3(), vE = new T.Vector3(), vW = new T.Vector3(), vX = new T.Vector3(), vY = new T.Vector3();
    var mR = new T.Matrix4(), qR = new T.Quaternion(), eR = new T.Euler(0, 0, 0, 'XZY');
    // i: 0 left / 1 right; (tx,ty,tz): wrist target in spine space; pole: direction the elbow points to
    function ik(o, i, tx, ty, tz, px, py, pz) {
      var s = SIDES[i];
      vS.set(s * SHX, SHY, -0.005); vD.set(tx, ty, tz).sub(vS);
      var len = clamp(vD.length(), Math.abs(L1 - L2) + 0.01, L1 + L2 - 0.002); vD.normalize();
      var cosA = clamp((L1 * L1 + len * len - L2 * L2) / (2 * L1 * len), -1, 1), A = Math.acos(cosA);
      var cosE = clamp((L1 * L1 + L2 * L2 - len * len) / (2 * L1 * L2), -1, 1);
      vP.set(px, py, pz); vP.addScaledVector(vD, -vP.dot(vD)); if (vP.lengthSq() < 1e-6) vP.set(0, -1, 0); vP.normalize();
      vU.copy(vD).multiplyScalar(Math.cos(A)).addScaledVector(vP, Math.sin(A)).normalize(); // upper-arm direction
      vE.copy(vS).addScaledVector(vU, L1);
      vW.set(tx, ty, tz).sub(vS).normalize().multiplyScalar(len).add(vS).sub(vE); // forearm vector
      vW.addScaledVector(vU, -vW.dot(vU)); if (vW.lengthSq() < 1e-8) vW.set(0, 0, 1).addScaledVector(vU, -vU.z); vW.normalize();
      vY.copy(vU).negate(); vX.crossVectors(vY, vW).normalize();
      mR.makeBasis(vX, vY, vW); qR.setFromRotationMatrix(mR); eR.setFromQuaternion(qR, 'XZY');
      o['ax' + i] = eR.x; o['ay' + i] = eR.y; o['az' + i] = eR.z; o['ex' + i] = -(PI - Math.acos(cosE));
    }

    // ---------- poses ----------
    function base(o) {
      for (var i = 0; i < KEYS.length; i++) o[KEYS[i]] = 0;
      SIDES.forEach(function (s, i) { o['az' + i] = s * 0.1; o['ex' + i] = -0.14; o['lz' + i] = s * 0.015; });
    }
    var walkHz = 1.75, walkPh = 0, kickT = 0, stride = 1, manualHz = false, autoHz = 1.75, lastPos = null;
    // kişiye özel hız / evre farkı: NPC'ler aynı anda aynı hareketi yapmasın
    var tOff = R() * 50, tSpd = 0.9 + R() * 0.2, dAmp = 0.85 + R() * 0.3;
    // yürüme / koşu döngüsü: q = adım evresi (0 = topuk basışı, bacak önde; SF = parmak itişi, bacak arkada; SF..1 salınım)
    // destek fazında ayak yerde sabit (kalça açısı ayak konumu doğrusal olacak şekilde), topuk-parmak ayak yuvarlanması,
    // salınımda diz bükülmesi, kalça yüksekliği destek bacağına göre (ayak yere gömülmez / havada kalmaz), karşıt omuz, gevşek kol
    var LEG = 0.85, SFW = 0.6, SFR = 0.38;
    function legAng(q, A, sf) {
      var D = Math.sin(A), rz;
      if (q < sf) rz = D * (1 - 2 * q / sf);
      else { var u = (q - sf) / (1 - sf); rz = -D + 2 * D * u * u * (3 - 2 * u); }
      return -Math.asin(clamp(rz, -1, 1));
    }
    function strideLen(run, st) { return 2 * LEG * Math.sin((run ? 0.75 : 0.42) * st) / (run ? SFR : SFW); } // bir döngüde alınan yol (m, K = 1)
    function walkCycle(o, ph, amp, run) {
      var sf = run ? SFR : SFW, A = (run ? 0.75 : 0.42) * stride, hipY = -1;
      SIDES.forEach(function (s, i) {
        var p = ph + i * PI, sw = Math.sin(p), q = ((p - PI / 2) / (2 * PI)) % 1; if (q < 0) q += 1;
        var lx = legAng(q, A, sf), stance = q < sf;
        var u = stance ? 0 : (q - sf) / (1 - sf);
        var ld = stance ? Math.sin(PI * q / sf) * gs(q / sf, 0.22, 0.2) * (run ? 0.35 : 0.16) : 0; // basışta yük karşılama
        var kx = (run ? 0.2 : 0.04) + ld + (stance ? 0 : Math.pow(Math.sin(PI * Math.min(1, u * 1.12)), 2) * (run ? 1.75 : 1.05));
        o['lx' + i] = lx - (run ? 0.18 : 0);
        o['kx' + i] = kx;
        var flat = -(o['lx' + i] + kx), roll;
        if (stance) { var r = q / sf; roll = r < 0.12 ? -0.2 * (1 - r / 0.12) : r > 0.7 ? 0.42 * sstep((r - 0.7) / 0.3) : 0; }
        else roll = 0.42 * (1 - sstep(u / 0.45)) - 0.15 * sstep((u - 0.7) / 0.3);
        o['fx' + i] = flat + roll;
        if (stance) hipY = Math.max(hipY, Math.cos(lx) - ld * 0.12);
        o['ax' + i] = sw * (run ? 0.72 : 0.42) * stride + (run ? 0.05 : 0.04);
        o['az' + i] = s * (run ? 0.16 : 0.09);
        o['ex' + i] = run ? -1.45 - sw * 0.15 : -0.32 + Math.max(0, sw) * 0.22 * stride; // öne gelen kolda dirsek daha bükük
        o['wx' + i] = run ? -0.2 : -0.1 + sw * 0.08;
      });
      var b = Math.abs(Math.cos(ph)), b2 = Math.cos(2 * ph);
      if (run) o.rpy = -0.035 + b * 0.07;
      else o.rpy = hipY > 0 ? (hipY - 1) * LEG + 0.006 : -0.02; // destek bacağının boyu kadar: ayak yerde kalır
      o.rpx = Math.sin(ph) * (run ? 0.012 : 0.018); // ağırlık aktarımıyla yan salınım
      o.py = Math.sin(ph) * (run ? 0.12 : 0.085); o.sy = -o.py * 1.15; o.ny = -o.sy * 0.55; // karşıt omuz, baş sabit kalır
      o.pz = Math.cos(ph) * (run ? 0.025 : 0.04); o.sz = -o.pz * 0.6;
      o.px = run ? 0.13 : 0.035; o.sx = run ? 0.08 : 0.02 + 0.012 * b2; o.nx = run ? -0.1 : -0.03;
      o.hx = run ? 0 : -0.01 * b2;
      for (var j = 0; j < 2; j++) o['lx' + j] -= o.px;
    }
    // oturan pelvisin oturak yüzeyinin üstündeki yüksekliği (gövde biriminde): kalça altı tam oturak yüzeyine gelir, içine gömülmez
    var SIT_UP = 0.13;
    function sitLegs(o) {
      // yüksek oturak (bar taburesi, veranda bankı): uyluk oturağın ön kenarından aşağı inmez, baldır sarkar
      var d = (seatH / K + SIT_UP), th = Math.asin(clamp((0.5 - d) / 0.43, -0.3, 0.9));
      o.rpy = d - 0.93; o.rpz = 0; o.px = 0;
      SIDES.forEach(function (s, i) {
        o['lx' + i] = -PI / 2 - th; o['kx' + i] = PI / 2 + th; o['fx' + i] = d > 0.5 ? Math.min(0.35, (d - 0.5) * 2) : 0;
        o['lz' + i] = s * 0.04; o['ly' + i] = s * 0.06;
      });
    }
    function handOnThigh(o, i) { var s = SIDES[i]; ik(o, i, s * 0.1, -0.015, 0.23, s * 0.8, -0.2, -0.5); o['wx' + i] = 0.25; }
    function tableY() { return (seatH + 0.33 - (seatH + SIT_UP * K) - 0.1 * K) / K; } // wrist y (spine space) just above a table at seatH+0.30
    function lieBase(o, t) {
      o.rrx = -PI / 2; o.rpy = lieH / K + 0.122; o.rpz = (kid ? 0.74 : 0.9) / K;
      var br = Math.sin(t * 1.3);
      o.sx = br * 0.015; o.nx = 0.22; o.hy = Math.sin(t * 0.2) * 0.15;
      SIDES.forEach(function (s, i) { o['lz' + i] = s * 0.04; o['fx' + i] = 0.35; o['ly' + i] = s * 0.12; });
    }
    // conversational hand gesture; w: 0 = arm resting, 1 = gesturing
    function gesture(o, i, t, w) {
      var s = SIDES[i], f = t * (1.7 + i * 0.4) + i * 1.3;
      w = clamp(w, 0, 1);
      var gx = s * 0.19 + Math.sin(f) * 0.05, gy = 0.17 + Math.sin(f * 1.37) * 0.06, gz = 0.3 + Math.cos(f * 0.9) * 0.04;
      var rx = s * 0.2, ry = -0.14, rz = 0.06;
      ik(o, i, rx + (gx - rx) * w, ry + (gy - ry) * w, rz + (gz - rz) * w, s * (0.15 + 0.45 * w), -1, -0.9 + 0.6 * w);
      o['wx' + i] = -0.3 * w + Math.sin(f * 2) * 0.15 * w; o['wz' + i] = s * 0.3 * w;
    }
    var POSES = {
      idle: function (o, t) {
        var br = Math.sin(t * 1.7);
        o.sx = br * 0.012; o.nx = -br * 0.01;
        var ws = Math.sin(t * 0.42), ws3 = ws * ws * ws;
        o.rpx = ws3 * 0.025; o.pz = -ws3 * 0.04; o.sz = ws3 * 0.035; o.nz = ws3 * 0.01;
        o.lz0 = 0.015 + ws3 * 0.04; o.lz1 = -0.015 + ws3 * 0.04; o.kx0 = 0.03 + Math.max(0, -ws3) * 0.12; o.kx1 = 0.03 + Math.max(0, ws3) * 0.12;
        o.lx0 = -o.kx0 * 0.5; o.lx1 = -o.kx1 * 0.5; o.fx0 = -o.kx0 * 0.5; o.fx1 = -o.kx1 * 0.5;
        var look = Math.sin(t * 0.31) + Math.sin(t * 0.83) * 0.4;
        o.hy = clamp(look, -1, 1) * 0.35; o.hx = Math.sin(t * 0.53) * 0.05;
        o.az0 = 0.11 + br * 0.01; o.az1 = -0.11 - br * 0.01; o.ax0 = br * 0.02; o.ax1 = br * 0.02;
        o.ex0 = -0.18; o.ex1 = -0.18;
      },
      walk: function (o) { walkCycle(o, walkPh, 1, false); },
      run: function (o) { walkCycle(o, walkPh * 1.45, 1, true); },
      sit: function (o, t) {
        sitLegs(o);
        o.sx = -0.08 + Math.sin(t * 1.5) * 0.01; o.nx = 0.08; o.hy = Math.sin(t * 0.27) * 0.25;
        SIDES.forEach(function (s, i) { handOnThigh(o, i); });
      },
      lie: function (o, t) {
        lieBase(o, t);
        SIDES.forEach(function (s, i) { o['az' + i] = s * 0.16; o['ex' + i] = -0.12; o['ax' + i] = 0.02 + Math.sin(t * 1.3) * 0.01; });
      },
      sunbathe: function (o, t) {
        lieBase(o, t);
        o.nx = 0.3; o.hy = Math.sin(t * 0.25) * 0.1;
        SIDES.forEach(function (s, i) { ik(o, i, s * 0.075, 0.6, -0.09, s, 0.15, -0.1); o['wx' + i] = 0.6; });
        o.lx1 = -0.32; o.kx1 = 0.7; o.fx1 = 0.0; o.ly1 = -0.05; // one knee up
      },
      eat: function (o, t) {
        sitLegs(o);
        var u = (t % 3.4) / 3.4, m = kf(u, [[0, 0], [0.3, 0], [0.45, 1], [0.6, 1], [0.78, 0], [1, 0]]);
        var ty = tableY(), chew = m > 0.9 ? 0 : Math.max(0, Math.sin(t * 9)) * 0.03;
        o.sx = 0.12 - m * 0.05; o.nx = 0.1; o.hx = 0.22 - m * 0.2 + chew;
        ik(o, 0, 0.13, ty, 0.33, 0.8, -0.6, -0.2); o.wx0 = -0.4;
        ik(o, 1, -0.11 + m * 0.08, ty + m * (0.43 - ty), 0.33 - m * 0.12, -0.8, -0.7, -0.1); o.wx1 = -0.3 - m * 0.4;
        o.fork = 1;
      },
      talk: function (o, t) {
        POSES.idle(o, t);
        o.hy *= 0.4; o.hx = Math.pow(Math.max(0, Math.sin(t * 2.6)), 2) * 0.1 - 0.02;
        SIDES.forEach(function (s, i) { gesture(o, i, t, 0.6 + 0.4 * Math.sin(t * 0.45 + i * 2.2)); });
      },
      sittalk: function (o, t) {
        sitLegs(o);
        o.sx = -0.04; o.nx = 0.06; o.hy = Math.sin(t * 0.3) * 0.25; o.hx = Math.pow(Math.max(0, Math.sin(t * 2.4)), 2) * 0.1;
        handOnThigh(o, 0);
        gesture(o, 1, t, 0.55 + 0.45 * Math.sin(t * 0.5));
      },
      selfie: function (o, t) {
        POSES.idle(o, t);
        o.hy = -0.18; o.hz = -0.12 + Math.sin(t * 0.9) * 0.05; o.hx = -0.06; o.sz = 0.04;
        ik(o, 1, -0.24, 0.64, 0.46, -1, -0.8, 0); o.wx1 = 0.3; o.wz1 = -0.3;
        o.ax0 = -0.25; o.az0 = 0.95; o.ay0 = PI / 2; o.ex0 = -2.15 + Math.sin(t * 2.2) * 0.12; o.wz0 = 0.2;
        o.phone = 1;
      },
      dance: function (o, t) {
        var beat = t * 2 * PI * 1.0, b = Math.abs(Math.sin(beat)), sw = Math.sin(beat * 0.5);
        o.rpy = -0.045 * b; o.pz = sw * 0.09 * dAmp; o.sz = -sw * 0.12 * dAmp; o.sy = Math.sin(beat * 0.5 + 1) * 0.1; o.py = -o.sy * 0.5;
        o.nx = 0.06 * b; o.nz = sw * 0.08; o.hy = sw * 0.15;
        SIDES.forEach(function (s, i) {
          var a = Math.sin(beat + i * PI);
          o['kx' + i] = 0.12 + 0.35 * b + (a > 0 ? a * 0.2 : 0); o['lx' + i] = -o['kx' + i] * 0.5; o['fx' + i] = -o['kx' + i] * 0.45;
          o['lz' + i] = s * 0.06 + sw * 0.08;
          o['ax' + i] = (-0.55 - a * 0.45) * dAmp; o['az' + i] = s * (0.35 + 0.1 * b) * dAmp; o['ex' + i] = -1.5 + a * 0.35 * dAmp;
        });
      },
      drink: function (o, t) {
        POSES.idle(o, t);
        var u = (t % 4.2) / 4.2, m = kf(u, [[0, 0], [0.45, 0], [0.6, 1], [0.78, 1], [0.92, 0], [1, 0]]);
        o.hx = -0.22 * m + 0.02; o.hy *= 1 - m; o.sx -= 0.04 * m;
        ik(o, 1, -0.16 + m * 0.12, 0.08 + m * 0.4, 0.26 - m * 0.06, -0.7, -0.7, -0.2); o.wx1 = -0.1 - m * 0.5;
        o.cup = 1;
      },
      lift: function (o, t) {
        var u = (t % 2.4) / 2.4, c = kf(u, [[0, 0], [0.4, 1], [0.55, 1], [0.95, 0], [1, 0]]);
        var sq = kf(u, [[0, 0], [0.15, 1], [0.35, 0], [1, 0]]);
        o.rpy = -0.05 * sq; o.sx = 0.08 * sq - 0.03 * c; o.nx = -0.05;
        SIDES.forEach(function (s, i) {
          o['lx' + i] = -0.32 * sq; o['kx' + i] = 0.62 * sq + 0.04; o['fx' + i] = -0.3 * sq; o['lz' + i] = s * 0.1;
          o['ax' + i] = -0.12 - 0.15 * c; o['az' + i] = s * 0.22; o['ay' + i] = 0;
          o['ex' + i] = -0.25 - 2.05 * c; o['wx' + i] = -0.25 * c;
        });
        o.db = 1;
      },
      play: function (o, t) {
        o.gtr = 1; o.nx = 0.3; o.hy = -0.15 + Math.sin(t * 2.2) * 0.04; o.hz = 0.1; o.sx = 0.05;
        var strum = Math.sin(t * 9);
        ik(o, 1, 0.02, 0.09 + strum * 0.04, 0.27, -0.8, -0.4, -0.5); o.wx1 = -0.3 + strum * 0.25;
        var fret = Math.sin(t * 1.3) > 0 ? 0 : 0.03;
        ik(o, 0, 0.35 - fret, 0.22 + fret * 0.4, 0.22, 0.7, -0.6, -0.2); o.wz0 = 0.4; o.wx0 = -0.6;
        o.lz0 = 0.06; o.lz1 = -0.06; o.kx0 = 0.05; o.kx1 = 0.05;
        o.kx0 += Math.max(0, Math.sin(t * 4.5)) * 0.08; o.rpy = -Math.max(0, Math.sin(t * 4.5)) * 0.008;
      },
      cheer: function (o, t) {
        var ph = t * 2 * PI * 1.25, j = Math.max(0, Math.sin(ph)), land = Math.max(0, -Math.sin(ph));
        o.rpy = j * 0.13 - land * 0.05; o.sx = -0.1; o.nx = -0.25; o.hx = -0.05;
        SIDES.forEach(function (s, i) {
          o['ax' + i] = -2.85 + Math.sin(ph + i) * 0.15; o['az' + i] = s * (0.35 + Math.cos(ph * 2 + i) * 0.08);
          o['ex' + i] = -0.25; o['lx' + i] = -0.35 * land - 0.05 * j; o['kx' + i] = 0.7 * land + 0.25 * j; o['fx' + i] = -0.35 * land + 0.35 * j;
          o['lz' + i] = s * 0.05;
        });
      },
      cook: function (o, t) {
        o.sx = 0.12; o.nx = 0.15; o.hx = 0.3;
        var which = Math.floor(t / 3.2) % 2, a = t * 5.5;
        SIDES.forEach(function (s, i) {
          var act = i === which ? 1 : 0;
          var tx = s * 0.13 + act * Math.cos(a) * 0.06 - s * act * 0.04, tz = 0.3 + act * Math.sin(a) * 0.05;
          ik(o, i, tx, 0.1 + act * 0.02, tz + 0.13, s * 0.35, -1, -0.2);
          o['wx' + i] = -0.3;
          o['lz' + i] = s * 0.06; o['kx' + i] = 0.05; o['lx' + i] = -0.03;
        });
      },
      watch: function (o, t) {
        var nod = Math.max(0, Math.sin(t * 1.6)); nod = nod * nod;
        o.hx = nod * 0.12 - 0.02; o.sx = -0.04; o.nx = 0.02 + Math.sin(t * 1.4) * 0.008;
        ik(o, 0, -0.05, 0.2, 0.2, 1, -0.3, -0.5); o.wx0 = 0.15;
        ik(o, 1, 0.06, 0.165, 0.175, -1, -0.3, -0.5); o.wx1 = 0.15;
        o.lz0 = 0.07; o.lz1 = -0.07; o.ly0 = 0.1; o.ly1 = -0.1;
        var ws = Math.sin(t * 0.35); o.pz = ws * 0.03; o.rpx = ws * 0.015;
      },
      kick: function (o, t) {
        var u = (t % 1.6) / 1.6;
        o.ball = 1;
        // right leg (index 1) kicks
        o.lx1 = kf(u, [[0, 0], [0.3, 0.75], [0.47, -0.35], [0.6, -1.15], [0.72, -1.0], [1, 0]]);
        o.kx1 = kf(u, [[0, 0.05], [0.3, 1.55], [0.47, 0.55], [0.6, 0.05], [0.72, 0.15], [1, 0.05]]);
        o.fx1 = kf(u, [[0, 0], [0.3, 0.5], [0.47, 0.6], [0.6, 0.3], [1, 0]]);
        o.lx0 = kf(u, [[0, 0], [0.3, -0.25], [0.6, -0.1], [1, 0]]);
        o.kx0 = kf(u, [[0, 0.04], [0.3, 0.35], [0.6, 0.15], [1, 0.04]]);
        o.fx0 = -o.kx0 * 0.5 - o.lx0;
        o.rpy = -0.04 * kf(u, [[0, 0], [0.3, 1], [0.6, 0.4], [1, 0]]);
        o.rpx = kf(u, [[0, 0], [0.3, 0.05], [1, 0]]);
        o.sx = kf(u, [[0, 0], [0.3, 0.18], [0.6, -0.2], [0.8, -0.1], [1, 0]]); o.nx = -o.sx * 0.5 + 0.12; o.hx = 0.1;
        o.sy = kf(u, [[0, 0], [0.3, 0.12], [0.6, -0.12], [1, 0]]); o.py = -o.sy;
        o.ax0 = kf(u, [[0, 0], [0.3, 0.4], [0.6, -0.7], [1, 0]]); o.az0 = kf(u, [[0, 0.1], [0.3, 0.9], [0.6, 0.6], [1, 0.1]]);
        o.ax1 = kf(u, [[0, 0], [0.3, -0.5], [0.6, 0.5], [1, 0]]); o.az1 = -kf(u, [[0, 0.1], [0.3, 0.7], [0.6, 0.5], [1, 0.1]]);
        o.ex0 = -0.4; o.ex1 = -0.4;
        kickT = u;
      },
      wave: function (o, t) {
        o.ax1 = -0.2; o.az1 = -1.32; o.ay1 = -PI / 2; o.ex1 = -1.45 + Math.sin(t * 8) * 0.38; o.wz1 = Math.sin(t * 8 - 0.5) * 0.2;
        o.hy = -0.12; o.hz = -0.06; o.sz = 0.04; o.nx = 0.05;
        o.az0 = 0.12; o.ex0 = -0.2; o.lz0 = 0.04; o.kx1 = 0.12; o.lx1 = -0.06;
      },
      // ---------- aktivite pozları (eşyalarla) ----------
      // kitap okuma: iki el kitabı tutar, baş aşağı, arada sayfa çevirir
      read: function (o, t) {
        POSES.idle(o, t);
        var pg = kf((t % 6) / 6, [[0, 0], [0.82, 0], [0.88, 1], [0.95, 0], [1, 0]]);
        o.hy *= 0.15; o.hx = 0.32; o.nx = 0.12; o.sx += 0.03;
        ik(o, 0, 0.16, 0.22, 0.29, 1, -1, -0.4); o.wx0 = -0.3; o.wz0 = 0.5;
        ik(o, 1, -0.16 + pg * 0.15, 0.22 + pg * 0.06, 0.29 + pg * 0.03, -1, -1, -0.4); o.wx1 = -0.3; o.wz1 = -0.5;
        o.book = 1;
      },
      sitread: function (o, t) {
        sitLegs(o);
        var pg = kf((t % 6) / 6, [[0, 0], [0.82, 0], [0.88, 1], [0.95, 0], [1, 0]]);
        o.sx = 0.06; o.nx = 0.12; o.hx = 0.32; o.hy = Math.sin(t * 0.2) * 0.05;
        ik(o, 0, 0.16, 0.22, 0.29, 1, -1, -0.4); o.wx0 = -0.3; o.wz0 = 0.5;
        ik(o, 1, -0.16 + pg * 0.15, 0.22 + pg * 0.06, 0.29 + pg * 0.03, -1, -1, -0.4); o.wx1 = -0.3; o.wz1 = -0.5;
        o.book = 1;
      },
      // oturarak içme ve atıştırma (kafe sandalyesi, bar taburesi)
      sitdrink: function (o, t) {
        sitLegs(o);
        var u = (t % 4.2) / 4.2, m = kf(u, [[0, 0], [0.45, 0], [0.6, 1], [0.78, 1], [0.92, 0], [1, 0]]);
        o.sx = -0.04 - 0.04 * m; o.nx = 0.06; o.hx = -0.22 * m + 0.02; o.hy = Math.sin(t * 0.3) * 0.2 * (1 - m);
        handOnThigh(o, 0);
        ik(o, 1, -0.13 + m * 0.09, 0.12 + m * 0.36, 0.28 - m * 0.08, -0.7, -0.7, -0.2); o.wx1 = -0.1 - m * 0.5;
        o.cup = 1;
      },
      sitsnack: function (o, t) {
        sitLegs(o);
        var u = (t % 3.2) / 3.2, m = kf(u, [[0, 0], [0.3, 0], [0.48, 1], [0.62, 1], [0.8, 0], [1, 0]]);
        o.sx = -0.02; o.nx = 0.06; o.hx = 0.12 - m * 0.1;
        ik(o, 0, 0.11, 0.13, 0.3, 1, -1, -0.3); o.wx0 = -0.5;
        ik(o, 1, -0.02 + (1 - m) * 0.1, 0.22 + m * 0.24, 0.33 - m * 0.13, -1, -0.8, -0.3); o.wx1 = -0.4 - m * 0.4;
        o.snack = 1;
      },
      // alışveriş: rafları süzer, arada bir ürüne uzanır; sol elde poşet
      browse: function (o, t) {
        POSES.idle(o, t);
        var u = (t % 5) / 5, r = kf(u, [[0, 0], [0.45, 0], [0.6, 1], [0.8, 1], [0.95, 0], [1, 0]]);
        o.hy = Math.sin(t * 0.5) * 0.45 * (1 - r) - r * 0.25; o.hx = 0.08 + r * 0.06; o.sy = -r * 0.12;
        ik(o, 1, -0.16 + r * 0.04, -0.07 + r * 0.39, 0.07 + r * 0.41, -0.4, -1, 0); o.wx1 = -0.2 * r;
        o.az0 = 0.16; o.ex0 = -0.12; o.ax0 = 0.02;
        o.bag = 1;
      },
      // seyretme: eller arkada bağlı, yavaşça etrafa bakar
      look: function (o, t) {
        POSES.idle(o, t);
        o.hy = Math.sin(t * 0.35) * 0.5; o.hx = -0.04 + Math.sin(t * 0.6) * 0.03; o.sx = -0.03;
        ik(o, 0, 0.07, -0.04, -0.13, 1, 0, -1); o.wx0 = 0.2;
        ik(o, 1, -0.07, -0.04, -0.13, -1, 0, -1); o.wx1 = 0.2;
      },
      // düşünme: el çenede, diğer kol göğüste
      think: function (o, t) {
        POSES.idle(o, t);
        var tap = Math.max(0, Math.sin(t * 1.1)) * 0.015;
        o.hx = 0.08; o.hy = Math.sin(t * 0.3) * 0.15; o.hz = 0.06;
        ik(o, 1, -0.02, 0.47 + tap, 0.17, -1, -1, 0); o.wx1 = -0.6;
        ik(o, 0, -0.06, 0.25, 0.17, 1, -1, 0.2); o.wx0 = 0.1;
      },
      // telefona bakma: iki elle tutar, başparmakla dokunur
      phone: function (o, t) {
        POSES.idle(o, t);
        var tap = Math.max(0, Math.sin(t * 6)) * 0.012;
        o.hy *= 0.15; o.hx = 0.3; o.nx = 0.1;
        ik(o, 1, -0.03, 0.27 + tap, 0.3, -1, -1, -0.3); o.wx1 = -0.9; o.wz1 = -0.4;
        ik(o, 0, 0.06, 0.25, 0.29, 1, -1, -0.3); o.wx0 = -0.5;
        o.phone = 1;
      },
      // imza: sol el kâğıdı tutar, sağ el kalemle yazar
      sign: function (o, t) {
        POSES.idle(o, t);
        var w = t * 7, wr2 = Math.floor(t / 2.6) % 2;
        o.hy *= 0.1; o.hx = 0.35; o.nx = 0.1; o.sx += 0.08;
        ik(o, 0, 0.1, 0.23, 0.36, 1, -1, -0.3); o.wx0 = -0.3;
        ik(o, 1, -0.0 + Math.sin(w) * 0.03 + wr2 * 0.02, 0.27 + Math.cos(w * 1.3) * 0.012, 0.37, -1, -1, -0.2); o.wx1 = -0.8;
        o.pen = 1; o.paper = 1;
      },
      sitsign: function (o, t) {
        sitLegs(o);
        var w = t * 7, ty = tableY();
        o.sx = 0.12; o.nx = 0.1; o.hx = 0.3;
        ik(o, 0, 0.12, ty + 0.02, 0.34, 1, -1, -0.3); o.wx0 = -0.3;
        ik(o, 1, -0.03 + Math.sin(w) * 0.03, ty + 0.04 + Math.cos(w * 1.3) * 0.012, 0.36, -1, -1, -0.2); o.wx1 = -0.8;
        o.pen = 1;
      },
      // pasta kesme: bıçak aşağı iner, sol el destek
      cut: function (o, t) {
        var u = (t % 2.6) / 2.6, d = kf(u, [[0, 0], [0.25, 0], [0.5, 1], [0.7, 1], [0.9, 0], [1, 0]]);
        o.sx = 0.18 + d * 0.06; o.nx = 0.08; o.hx = 0.3;
        ik(o, 1, -0.06, 0.26 - d * 0.14, 0.4, -1, -0.6, -0.2); o.wx1 = -0.4; o.wz1 = -0.2;
        ik(o, 0, 0.13, 0.17, 0.36, 1, -1, -0.3); o.wx0 = -0.2;
        SIDES.forEach(function (s, i) { o['lz' + i] = s * 0.06; o['kx' + i] = 0.06; o['lx' + i] = -0.04; });
        o.knife = 1;
      },
      // golf vuruşu: hazırlık, geri savuruş, vuruş, takip
      golf: function (o, t) {
        var u = (t % 4) / 4;
        var sw = kf(u, [[0, 0], [0.2, 0], [0.45, 1], [0.55, 1], [0.62, 0], [0.7, -1], [0.92, -1], [1, 0]]); // -1 takip, 1 geri savuruş
        var hx = sw > 0 ? -0.3 * sw : -0.3 * sw, hy = -0.02 + Math.abs(sw) * 0.52, hz = 0.3 - Math.abs(sw) * 0.2;
        o.sy = -sw * 0.3; o.py = -sw * 0.34; o.sx = 0.32 - Math.abs(sw) * 0.18; o.nx = 0.05; o.hx = 0.25 - Math.min(0, sw) * -0.15;
        o.hy = sw * 0.45;
        ik(o, 1, hx - 0.02, hy, hz, -0.5, -1, -0.2); ik(o, 0, hx + 0.03, hy + 0.01, hz, 0.5, -1, -0.2);
        o.wx0 = o.wx1 = -0.3; o.wz1 = 0.4; o.wz0 = -0.4;
        SIDES.forEach(function (s, i) { o['lz' + i] = s * 0.12; o['kx' + i] = 0.18; o['lx' + i] = -0.12; o['fx' + i] = -0.06; });
        o.rpy = -0.03;
        o.club = 1;
      },
      // tenis: hazır duruş, geri çekiş, forehand vuruş, takip; sol kol denge için önde
      tennis: function (o, t) {
        var u = (t % 2.8) / 2.8;
        // sağ el yolu: hazır (yanda, bel) -> geri çekiş (arkada) -> vuruş (önde) -> takip (sol omuz)
        var K = [[0, [-0.38, 0.04, 0.3, 0]], [0.25, [-0.38, 0.04, 0.3, 0]], [0.5, [-0.5, 0.12, 0.08, 0.7]], [0.6, [-0.32, 0.06, 0.38, -0.1]], [0.72, [0.16, 0.3, 0.3, -0.7]], [0.86, [0.16, 0.3, 0.3, -0.7]], [1, [-0.38, 0.04, 0.3, 0]]];
        var a = K[0], b = K[K.length - 1];
        for (var q = 0; q < K.length - 1; q++) if (u >= K[q][0] && u <= K[q + 1][0]) { a = K[q]; b = K[q + 1]; break; }
        var f = b[0] > a[0] ? (u - a[0]) / (b[0] - a[0]) : 0; f = f * f * (3 - 2 * f);
        var P = [0, 1, 2, 3].map(function (k) { return a[1][k] + (b[1][k] - a[1][k]) * f; });
        var turn = P[3]; // gövde dönüşü: geri çekişte sağa, takipte sola
        o.sy = turn * 0.55; o.py = turn * 0.25; o.sx = 0.16; o.nx = 0.06; o.hy = -turn * 0.4;
        ik(o, 1, P[0], P[1], P[2], -1, -0.4, -0.4);
        o.wx1 = 0.9; o.wz1 = 0.3;
        ik(o, 0, 0.26, 0.12 + Math.max(0, turn) * 0.1, 0.3, 1, -0.8, -0.3); o.wx0 = 0.1;
        SIDES.forEach(function (s, i) { o['lz' + i] = s * 0.14; o['kx' + i] = 0.32; o['lx' + i] = -0.2; o['fx' + i] = -0.1; });
        o.rpy = -0.05;
        o.racket = 1;
      },
      // esneme: yukarı uzan, yanlara eğil, öne eğil
      stretch: function (o, t) {
        var u = (t % 9) / 9;
        var up = kf(u, [[0, 0], [0.08, 1], [0.6, 1], [0.7, 0], [1, 0]]), side = kf(u, [[0, 0], [0.15, 0], [0.27, 1], [0.38, 0], [0.47, -1], [0.58, 0], [1, 0]]);
        var fold = kf(u, [[0, 0], [0.68, 0], [0.78, 1], [0.93, 1], [1, 0]]);
        o.sz = side * 0.32; o.pz = -side * 0.05; o.sx = fold * 0.95; o.px = fold * 0.25; o.nx = fold * 0.3; o.hx = -0.05 + fold * 0.2;
        SIDES.forEach(function (s, i) {
          o['ax' + i] = -2.9 * up - 0.6 * fold; o['az' + i] = s * (0.12 + 0.1 * up); o['ex' + i] = -0.1;
          o['lz' + i] = s * 0.05; o['kx' + i] = 0.03; o['lx' + i] = -fold * 0.15;
        });
      },
      // atari / hava hokeyi: sol el joystick, sağ el tuşlar
      arcade: function (o, t) {
        POSES.idle(o, t);
        var a = t * 4.2, tap = Math.max(0, Math.sin(t * 11)) * 0.025;
        o.hy *= 0.1; o.hx = 0.24; o.sx += 0.1; o.nx = 0.08;
        ik(o, 0, 0.12 + Math.cos(a) * 0.025, 0.12, 0.38 + Math.sin(a * 1.3) * 0.025, 1, -1, -0.2); o.wx0 = -0.4;
        ik(o, 1, -0.1, 0.12 + tap, 0.4, -1, -1, -0.2); o.wx1 = -0.5;
      },
      // mikrofonla konuşma: mikrofon ağıza yakın, diğer el anlatır
      mic: function (o, t) {
        POSES.idle(o, t);
        o.hy *= 0.5; o.hx = Math.pow(Math.max(0, Math.sin(t * 2.6)), 2) * 0.08 - 0.03;
        ik(o, 1, -0.06, 0.42, 0.27, -1, -0.6, -0.4); o.wx1 = -0.9; o.wz1 = -0.3;
        gesture(o, 0, t, 0.65 + 0.35 * Math.sin(t * 0.5));
        o.mic = 1;
      },
      // el sıkışma: sağ el ileri, kısa salınım; arada sohbet
      shake: function (o, t) {
        POSES.idle(o, t);
        var u = (t % 4) / 4, on = kf(u, [[0, 0], [0.1, 1], [0.55, 1], [0.65, 0], [1, 0]]), sh = Math.sin(t * 9) * 0.03 * on;
        o.hy *= 0.3; o.sx += 0.04 * on;
        ik(o, 1, -0.07, 0.12 + sh + (1 - on) * -0.1, 0.48 - (1 - on) * 0.25, -1, -1, 0); o.wx1 = 0.1; o.wz1 = -1.3 * on;
        if (on < 0.5) gesture(o, 0, t, 0.5); else { o.az0 = 0.1; o.ex0 = -0.2; }
      },
      // alkış
      clap: function (o, t) {
        POSES.idle(o, t);
        var op = Math.abs(Math.sin(t * 6.5));
        o.hy *= 0.3;
        SIDES.forEach(function (s, i) { ik(o, i, s * (0.025 + 0.075 * op), 0.33, 0.28, s, -1, -0.3); o['wz' + i] = s * 0.9; });
      },
      sitclap: function (o, t) {
        sitLegs(o);
        var on = Math.sin(t * 0.4) > 0 ? 1 : 0, op = Math.abs(Math.sin(t * 6.5));
        o.sx = -0.04; o.nx = 0.06; o.hy = Math.sin(t * 0.3) * 0.2;
        if (on) SIDES.forEach(function (s, i) { ik(o, i, s * (0.025 + 0.075 * op), 0.3, 0.28, s, -1, -0.3); o['wz' + i] = s * 0.9; });
        else SIDES.forEach(function (s, i) { handOnThigh(o, i); });
      },
      // atıştırma: sol elde kutu, sağ el kutudan ağza
      snack: function (o, t) {
        POSES.idle(o, t);
        var u = (t % 3.2) / 3.2, m = kf(u, [[0, 0], [0.3, 0], [0.48, 1], [0.62, 1], [0.8, 0], [1, 0]]);
        var chew = m > 0.9 ? 0 : Math.max(0, Math.sin(t * 9)) * 0.02;
        o.hy *= 0.3; o.hx = 0.12 - m * 0.1 + chew;
        ik(o, 0, 0.11, 0.16, 0.31, 1, -1, -0.3); o.wx0 = -0.5;
        ik(o, 1, -0.02 + (1 - m) * 0.1, 0.26 + m * 0.21, 0.34 - m * 0.13, -1, -0.8, -0.3); o.wx1 = -0.4 - m * 0.4;
        o.snack = 1;
      },
      // üşüme (kriyoterapi / buz): kollar kenetli, titreme
      cold: function (o, t) {
        POSES.idle(o, t);
        var sh = Math.sin(t * 38) * 0.012;
        o.hy *= 0.2; o.hx = 0.14; o.sx += 0.06; o.sz += sh; o.nz = -sh;
        ik(o, 0, -0.1, 0.36 + sh, 0.14, 1, -1, 0.3); o.wx0 = 0.2;
        ik(o, 1, 0.1, 0.33 - sh, 0.16, -1, -1, 0.3); o.wx1 = 0.2;
        SIDES.forEach(function (s, i) { o['lz' + i] = s * 0.005; o['kx' + i] = 0.08 + Math.abs(sh) * 2; });
      },
      // barista / kokteyl: sürahiyle bardağa döker, sonra karıştırır
      barista: function (o, t) {
        var u = (t % 5) / 5, pour = kf(u, [[0, 0], [0.1, 1], [0.45, 1], [0.55, 0], [1, 0]]), st = u > 0.6 && u < 0.95 ? 1 : 0;
        o.sx = 0.1; o.nx = 0.12; o.hx = 0.3;
        ik(o, 1, 0.03 - st * 0.01 + st * Math.cos(t * 9) * 0.02, 0.17 + pour * 0.06, 0.44 + st * Math.sin(t * 9) * 0.02, -1, -1, -0.2);
        o.wx1 = -0.2; o.wz1 = -pour * 0.9;
        ik(o, 0, 0.1, 0.07, 0.43, 1, -1, -0.2); o.wx0 = -0.2;
        SIDES.forEach(function (s, i) { o['lz' + i] = s * 0.06; o['kx' + i] = 0.05; o['lx' + i] = -0.03; });
        o.jug = 1; o.lcup = 1;
      },
      // garson: tepsi sol elde (ayakta / yürürken)
      tray: function (o, t) {
        POSES.idle(o, t);
        ik(o, 0, 0.2, 0.4, 0.22, 1, -1, -0.8); o.wx0 = 1.2; o.wz0 = 0.2;
        o.az1 = -0.12; o.ex1 = -0.25;
        o.tray = 1;
      },
      traywalk: function (o) {
        walkCycle(o, walkPh, 1, false);
        ik(o, 0, 0.2, 0.4, 0.22, 1, -1, -0.8); o.wx0 = 1.2; o.wz0 = 0.2;
        o.tray = 1;
      },
      // giyinme / ayna: yaka ve kravat düzeltir, ceketi düzler
      dress: function (o, t) {
        POSES.idle(o, t);
        var u = (t % 5) / 5, a = kf(u, [[0, 1], [0.5, 1], [0.6, 0], [0.9, 0], [1, 1]]);
        o.hy *= 0.2; o.hx = 0.1 * a - 0.05;
        SIDES.forEach(function (s, i) {
          var jig = Math.sin(t * 6 + i) * 0.012 * a;
          // a=1: yaka/kravat; a=0: ceketin önünü aşağı doğru düzler (eller gövdenin önünde, kollar yana açılmaz)
          var sm = Math.sin(t * 2.2 + i) * 0.05 * (1 - a);
          ik(o, i, s * (0.04 + (1 - a) * 0.06), 0.44 * a + (0.12 + sm) * (1 - a) + jig, 0.16 + (1 - a) * 0.02, s * 0.5, -1, 0.3);
          o['wx' + i] = -0.6 * a + 0.2 * (1 - a);
        });
      },
      // duş / banyo: eller başta, şampuan köpürtür
      shower: function (o, t) {
        POSES.idle(o, t);
        o.hx = -0.12; o.hy = Math.sin(t * 0.8) * 0.1;
        SIDES.forEach(function (s, i) {
          var a = t * 7 + i * PI;
          ik(o, i, s * (0.1 + Math.cos(a) * 0.02), 0.64 + Math.sin(a) * 0.02, 0.04, s, 1, -0.3); o['wx' + i] = 0.4;
        });
      },
      // açık artırma: kürek kaldırır
      bid: function (o, t) {
        POSES.idle(o, t);
        var u = (t % 4.5) / 4.5, up = kf(u, [[0, 0], [0.4, 0], [0.5, 1], [0.75, 1], [0.85, 0], [1, 0]]);
        o.hy *= 0.3;
        ik(o, 1, -0.2 + up * 0.04, 0.0 + up * 0.74, 0.2 + up * 0.08, -1, -0.5, -0.3); o.wx1 = 1.1 * (1 - up) - up * 1.2;
        o.paddle = 1;
      },
    };

    var cur = {}, prev = {}, tgt = {};
    function apply(o) {
      root.position.set(o.rpx, o.rpy, o.rpz); root.rotation.set(o.rrx, o.rry, o.rrz);
      pelvis.rotation.set(o.px, o.py, o.pz); spine.rotation.set(o.sx, o.sy, o.sz);
      neck.rotation.set(o.nx, o.ny, o.nz); head.rotation.set(o.hx, o.hy, o.hz);
      for (var i = 0; i < 2; i++) {
        sh[i].rotation.set(o['ax' + i], o['ay' + i], o['az' + i]);
        el[i].rotation.set(o['ex' + i], 0, 0);
        wr[i].rotation.set(o['wx' + i], 0, o['wz' + i]);
        hp[i].rotation.set(o['lx' + i], o['ly' + i], o['lz' + i]);
        kn[i].rotation.x = o['kx' + i]; an[i].rotation.x = o['fx' + i];
      }
      if (old) { // stoop (fades out when lying)
        var lw = clamp(-o.rrx / (PI / 2), 0, 1), hu = 0.14 * (1 - lw);
        spine.rotation.x += hu; neck.rotation.x -= hu * 0.45; head.rotation.x -= hu * 0.3;
      }
      if (skirt) {
        var al = (o.lx0 + o.lx1) * 0.5, sq = Math.min(1, Math.abs(al) / 1.4);
        skirt.rotation.x = al * 0.9; skirt.scale.set(1 - 0.08 * sq, 1 - Math.min(0.25, Math.abs(o.lx0 - o.lx1) * 0.12) - 0.3 * sq, 1 - 0.15 * sq);
      }
      fork.visible = o.fork > 0.5; cup.visible = o.cup > 0.5; phone.visible = o.phone > 0.5;
      propVis(o); propFit(o);
      guitar.visible = o.gtr > 0.02; guitar.scale.setScalar(Math.max(0.02, o.gtr));
      ball.visible = o.ball > 0.02;
      if (ball.visible) {
        var u = kickT, bz = 0.38, by = 0.11, bs = 1;
        if (u > 0.47) { var f = (u - 0.47) / 0.25; bz += f * 0.9; by += Math.sin(Math.min(1, f) * PI) * 0.25; bs = 1 - sstep((f - 0.6) / 0.4); }
        if (u > 0.85) { bz = 0.38; by = 0.11; bs = sstep((u - 0.85) / 0.15); }
        ball.position.set(-0.12, by, bz); ball.rotation.x = u > 0.47 ? (u - 0.47) * 25 : 0;
        ball.scale.setScalar(Math.max(0.01, bs * o.ball));
      }
    }

    var pose = 'idle', time = 0, poseT = 0, blend = 1, blendDur = 0.22, blinkT = 2.5;
    base(cur); POSES.idle(cur, 0); apply(cur);

    function copy(a, b) { for (var i = 0; i < KEYS.length; i++) b[KEYS[i]] = a[KEYS[i]]; }
    function reblend() { copy(cur, prev); blend = 0; blendDur = 0.25; }
    var ctl = {
      g: g,
      kind: 'homechar',
      hc: true,
      joints: { root: root, pelvis: pelvis, spine: spine, neck: neck, head: head, shoulders: sh, elbows: el, wrists: wr, hips: hp, knees: kn, ankles: an },
      setPose: function (name) {
        if (!POSES[name]) name = 'idle';
        if (name === pose) return;
        copy(cur, prev); pose = name; poseT = 0; blend = 0; blendDur = -1;
      },
      pose: function () { return pose; },
      setSpeed: function (hz) { walkHz = hz > 0 ? hz : 1.75; manualHz = hz > 0; stride = 1; },
      // top of the seat / lying surface above the origin (metres); the body is re-anchored smoothly
      setSeatHeight: function (h) { h = +h; if (h > 0.1 && h < 1.2 && h !== seatH) { seatH = h; reblend(); } },
      setLieHeight: function (h) { h = +h; if (h > 0.05 && h < 1.5 && h !== lieH) { lieH = h; reblend(); } },
      update: function (dt) {
        dt = clamp(+dt || 0, 0, 0.1);
        time += dt; poseT += dt;
        var mv = pose === 'walk' || pose === 'run' || pose === 'traywalk';
        // adım frekansı ve uzunluğu gerçek yer değiştirme hızına uyar: ayak kayması olmaz (setSpeed verilmişse o kullanılır)
        if (!manualHz && dt > 0) {
          var gp = g.position;
          if (lastPos && mv) {
            var ddx = gp.x - lastPos.x, ddz = gp.z - lastPos.z, v = Math.sqrt(ddx * ddx + ddz * ddz) / dt / Math.max(0.3, g.scale.x);
            if (v > 0.15 && v < 12) {
              var rn = pose === 'run', rate = rn ? 1.45 : 1, st = 1, hz = v / (strideLen(rn, 1) * K * rate);
              if (hz > 2.0) { st = Math.min(1.35, 1 + (hz - 2.0) * 0.4); hz = v / (strideLen(rn, st) * K * rate); }
              else if (hz < 1.2) { st = Math.max(0.65, hz / 1.2); hz = v / (strideLen(rn, st) * K * rate); }
              var kk = Math.min(1, dt * 5); autoHz += (hz - autoHz) * kk; stride += (st - stride) * kk;
            }
          } else if (!mv) stride += (1 - stride) * Math.min(1, dt * 3);
          if (!lastPos) lastPos = new T.Vector3();
          lastPos.copy(gp);
          walkHz = autoHz;
        }
        walkPh += dt * 2 * PI * walkHz;
        if (walkPh > 2000 * PI) walkPh -= 2000 * PI;
        base(tgt); POSES[pose](tgt, mv || pose === 'kick' ? poseT : poseT * tSpd + tOff, dt);
        if (blend < 1) {
          if (blendDur < 0) { // longer cross-fade for big pose changes (e.g. arms up -> run, stand -> lie)
            var md = 0;
            for (var j = 0; j < KEYS.length; j++) md = Math.max(md, Math.abs(tgt[KEYS[j]] - prev[KEYS[j]]));
            blendDur = clamp(0.22 + md * 0.16, 0.25, 0.65); // otur / kalk / uzan geçişleri yumuşak
          }
          blend = Math.min(1, blend + dt / blendDur);
          var w = sstep(blend);
          for (var i = 0; i < KEYS.length; i++) { var k = KEYS[i]; cur[k] = prev[k] + (tgt[k] - prev[k]) * w; }
        } else copy(tgt, cur);
        apply(cur);
        // blinking
        blinkT -= dt;
        var bl = blinkT < 0.12 && blinkT > 0 ? 0.12 : 1;
        if ((pose === 'lie' || pose === 'sunbathe') && Math.sin(time * 0.15) > 0.3) bl = 0.1; // dozing
        if (pony) pony.rotation.x = 0.15 + Math.sin(time * 2.1) * 0.06 + (pose === 'walk' || pose === 'run' || pose === 'dance' ? Math.sin(walkPh * 2) * 0.12 : 0) + clamp(cur.rrx, -PI / 2, 0) * -0.8;
        blinkSet(bl);
        if (blinkT <= 0) blinkT = 2.5 + Math.random() * 3;
      },
      dispose: function () {
        if (g.parent) g.parent.remove(g);
        geos.forEach(function (x) { x.dispose(); });
        mats.forEach(function (x) { x.dispose(); });
        texs.forEach(function (x) { x.dispose(); });
        geos = []; mats = []; texs = [];
      },
    };
    return ctl;
  }

  var HomeChar = { make: make, HAIR: HAIR3.slice(), BEARDS: BEARD3.slice(), OUTFITS: Object.keys(FASH), FASH: FASH, ACC: ACC3.slice(), TATTOOS: TAT3.slice(), TAT_SLOTS: TATSLOTS.slice(), tat: tatOf, drawTat: drawTat };
  window.HomeChar = HomeChar;
})();
