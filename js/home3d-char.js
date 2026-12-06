/* StarFoot – animated 3D player character for the 3D apartment (three.js r149, global THREE).
 *
 * HomeChar.make(look, opts, T) -> controller
 *   look: { skin, hair, style: HomeChar.HAIR (28 modeller; bilinmeyen -> 'short'), bald, beard: true|HomeChar.BEARDS, tips:'#hex' (boyalı uçlar) }
 *   opts: { shirt:'#hex', shirt2:'#hex' (trim/number), number:int, kid:bool, female:bool, scale, head,
 *           outfit:'kit'|'casual'|'shirt'|'dress'|'waiter'|'swim'|'apron', pants:'#hex', old:bool, glasses:bool,
 *           seatH (default 0.45), lieH (default 0.55),
 *           wear: { o: HomeChar.OUTFITS anahtarı, c: '#hex' } (verilirse outfit'in yerine geçer),
 *           acc: { sunglasses|glasses|cap|beanie|headband|chain|watch|earrings: '#hex' } }
 *   T   : THREE namespace (defaults to window.THREE)
 * controller: { g, setPose(name), update(dt), dispose(), setSpeed(walkHz), pose(), setSeatHeight(h), setLieHeight(h) }
 *   g: THREE.Group, origin = feet centre on the floor, character faces +z. ~1.8 m tall (kid ~1.48 m).
 *   Poses: idle walk sit lie run lift play cheer cook watch kick wave eat talk sittalk selfie sunbathe dance drink
 *          (0.2-0.42 s cross-fade between poses).
 *   sit/eat/sittalk : origin = floor point under the seat centre, seat top at y = seatH; pelvis rests on the seat,
 *         feet on the floor ~0.43 m in front (+z). The figure faces +z (away from the backrest). eat: table top ~seatH+0.30.
 *   lie/sunbathe : origin = floor point under the mattress/lounger centre, top surface at y = lieH; body lies along
 *         local z, head toward -z (top of head ~ z -0.92, feet ~ z +0.96), face up.
 * Plain script, no modules, no nullish-coalescing or optional-chaining operators (old Android WebViews). */
(function () {
  'use strict';

  var PI = Math.PI;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function sstep(x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }
  // piecewise smooth keyframes: keys = [[u, v], ...] (u ascending, 0..1)
  function kf(u, keys) {
    if (u <= keys[0][0]) return keys[0][1];
    for (var i = 1; i < keys.length; i++) {
      if (u <= keys[i][0]) { var a = keys[i - 1], b = keys[i]; return a[1] + (b[1] - a[1]) * sstep((u - a[0]) / (b[0] - a[0])); }
    }
    return keys[keys.length - 1][1];
  }

  var SIDES = [1, -1]; // index 0 = left (+x), index 1 = right (-x)
  var KEYS = ['rpx', 'rpy', 'rpz', 'rrx', 'rry', 'rrz', 'px', 'py', 'pz', 'sx', 'sy', 'sz', 'nx', 'ny', 'nz', 'hx', 'hy', 'hz', 'gtr', 'ball', 'fork', 'cup', 'phone'];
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

  function make(look, opts, T) {
    T = T || window.THREE;
    look = look || {}; opts = opts || {};
    var kid = !!opts.kid, K = opts.scale > 0.4 && opts.scale <= 1.2 ? +opts.scale : kid ? 0.82 : 1;
    var female = !!opts.female, old = !!opts.old;
    var WR = opts.wear && FASH[opts.wear.o] ? opts.wear : null, F = WR ? FASH[WR.o] : null;
    var outfit = F ? (F.ls ? 'shirt' : 'casual') : OUTFITS[opts.outfit] ? opts.outfit : 'kit';
    if (outfit === 'dress' && !female) outfit = 'casual';
    var style = look.bald ? 'bald' : HAIRSET[look.style] ? look.style : 'short';
    if (female && MALE_ONLY[style]) style = 'long';
    var beard = female || kid ? null : beardOf(look.beard);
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

    function MAT(color, rough, o) {
      o = o || {};
      var m = new T.MeshStandardMaterial({ color: color, roughness: rough, metalness: o.metal || 0 });
      if (o.map) m.map = o.map;
      if (o.side) m.side = o.side;
      mats.push(m); return m;
    }
    function ctex(w, h, fn) {
      var c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h);
      var t = new T.CanvasTexture(c); texs.push(t); return t; // linear, to match the engine's legacy hex colours
    }
    function G(parent, x, y, z) { var q = new T.Group(); q.position.set(x, y, z); parent.add(q); return q; }
    function M(geo, mat, parent, x, y, z, sx, sy, sz) {
      if (geos.indexOf(geo) < 0) geos.push(geo);
      var m = new T.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0);
      if (sx != null) m.scale.set(sx, sy, sz);
      m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
    }
    var _m = new T.Matrix4(), _q = new T.Quaternion(), _e = new T.Euler(), _p = new T.Vector3(), _s = new T.Vector3();
    function mtx(x, y, z, rx, ry, rz, sx, sy, sz) {
      _e.set(rx || 0, ry || 0, rz || 0); _q.setFromEuler(_e); _p.set(x || 0, y || 0, z || 0);
      _s.set(sx == null ? 1 : sx, sy == null ? 1 : sy, sz == null ? 1 : sz);
      return new T.Matrix4().compose(_p, _q, _s);
    }
    // merge several (geometry, matrix) parts into one non-indexed geometry (position + normal)
    function merge(parts) {
      var pos = [], nor = [];
      parts.forEach(function (pt) {
        var g0 = pt[0], gg = g0.index ? g0.toNonIndexed() : g0;
        if (pt[1]) gg.applyMatrix4(pt[1]);
        var a = gg.attributes.position.array, n = gg.attributes.normal.array, i;
        for (i = 0; i < a.length; i++) { pos.push(a[i]); nor.push(n[i]); }
        if (gg !== g0) gg.dispose(); g0.dispose();
      });
      var out = new T.BufferGeometry();
      out.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      out.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
      return out;
    }
    function lathe(pts, seg, v0, v1) {
      var geo = new T.LatheGeometry(pts.map(function (p) { return new T.Vector2(p[0], p[1]); }), seg || 16);
      if (v0 != null) { // re-map v linearly to height so canvas textures are not distorted
        var p = geo.attributes.position, uv = geo.attributes.uv;
        for (var i = 0; i < p.count; i++) uv.setY(i, (p.getY(i) - v0) / (v1 - v0));
      }
      return geo;
    }

    // ---------- colours / materials ----------
    var skinC = look.skin || '#d9a27a', hairC = look.hair || '#2b1d14';
    if (old) hairC = mix(hairC, '#c9c9c9', 0.72);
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
    var mSkin = MAT(skinC, 0.55);
    var mLip = MAT(female ? mix(shade(skinC, 0.78), '#b8434f', 0.5) : mix(shade(skinC, 0.72), '#a0443c', 0.35), 0.5);
    var mHair = MAT(hairC, style === 'buzz' ? 0.95 : 0.62, { side: T.DoubleSide });
    var mBuzz = MAT(mix(hairC, skinC, 0.38), 0.95, { side: T.DoubleSide });
    var mBrow = MAT(look.bald && !beard ? shade(skinC, 0.55) : shade(hairC, old ? 0.95 : 0.85), 0.8);
    var mEye = MAT('#f3efe9', 0.3), mIris = MAT('#2a1c14', 0.25);
    var mSleeve = bareArms ? mSkin : MAT(F ? (F.sl || (F.tex === 'varsity' ? c2C : shirtC)) : shirtC, F && F.rough ? F.rough : 0.85);
    var mTrim = MAT(outfit === 'kit' ? trimC : F && F.tex === 'varsity' ? c2C : shade(shirtC, 0.9), 0.85);
    var mShorts = F && F.stripe ? MAT('#ffffff', 0.8, { map: ctex(128, 64, function (c, w, h) { // eşofman altı: yan şeritler (u = .25 / .75)
      c.fillStyle = pantsC; c.fillRect(0, 0, w, h); c.fillStyle = c2C; c.fillRect(w * 0.25 - 4, 0, 3, h); c.fillRect(w * 0.25 + 1, 0, 3, h); c.fillRect(w * 0.75 - 4, 0, 3, h); c.fillRect(w * 0.75 + 1, 0, 3, h);
    }) }) : MAT(outfit === 'kit' ? '#22252d' : outfit === 'swim' ? (female ? shirtC : shirtC) : outfit === 'dress' ? shirtC : pantsC, 0.85);
    var mThigh = outfit === 'dress' || (outfit === 'swim' && female) ? mSkin : mShorts;
    var mShin = longPants ? mShorts : mSkin;
    var mSock = MAT('#f1f1ee', 0.85);
    var shoeC = outfit === 'swim' ? skinC : outfit === 'dress' ? shade(shirtC, 0.55) : outfit === 'waiter' ? '#101012' : outfit === 'shirt' ? '#5a3b26' : lum(shirtC) > 0.6 ? '#2b2f3a' : '#30343f';
    var soleC = outfit === 'swim' ? '#2f7fd0' : outfit === 'waiter' || outfit === 'shirt' ? '#1d1a18' : outfit === 'dress' ? shade(shirtC, 0.4) : '#f7f7f4';
    if (F) { var SH = SHOES[F.shoe] || SHOES.sneaker; shoeC = F.shoe === 'sandal' ? skinC : SH[0]; soleC = SH[1]; }
    var mShoe = MAT(shoeC, 0.55), mSole = MAT(soleC, 0.6);
    var TY0 = -0.14, TY1 = 0.468;
    function cyOf(y, h) { return (1 - (y - TY0) / (TY1 - TY0)) * h; }
    var shirtTex = ctex(512, 256, function (c, w, h) {
      function front(hw, y0, y1, col) { c.fillStyle = col; c.fillRect(0, cyOf(y1, h), hw, cyOf(y0, h) - cyOf(y1, h)); c.fillRect(w - hw, cyOf(y1, h), hw, cyOf(y0, h) - cyOf(y1, h)); }
      function dots(x, ys, r, col) { c.fillStyle = col; ys.forEach(function (y) { c.beginPath(); c.arc(x, cyOf(y, h), r, 0, 2 * PI); c.fill(); }); }
      if (F) paintFashion(c, w, h);
      else if (outfit === 'kit') {
        c.fillStyle = shirtC; c.fillRect(0, 0, w, h);
        c.fillStyle = 'rgba(0,0,0,0.07)'; c.fillRect(w * 0.2, 0, w * 0.06, h); c.fillRect(w * 0.74, 0, w * 0.06, h);
        c.fillStyle = trimC; c.fillRect(0, 0, w, 10);
        if (num) {
          c.font = 'bold 92px Arial, Helvetica, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
          c.lineWidth = 6; c.strokeStyle = 'rgba(0,0,0,0.25)'; c.strokeText(num, w / 2, 100);
          c.fillStyle = trimC; c.fillText(num, w / 2, 100);
        }
      } else if (outfit === 'swim') {
        c.fillStyle = skinC; c.fillRect(0, 0, w, h);
        if (female) {
          c.fillStyle = shirtC; c.fillRect(0, cyOf(0.3, h), w, h);
          c.fillRect(w / 2 - 60, cyOf(0.3, h), 120, cyOf(0.16, h) - cyOf(0.3, h) + 1);
          c.fillStyle = skinC; c.beginPath(); c.ellipse(w / 2, cyOf(0.3, h), 46, 44, 0, 0, 2 * PI); c.fill(); // open back
          c.fillStyle = shirtC; [26, w - 34, w / 2 - 34, w / 2 + 26].forEach(function (x) { c.fillRect(x, 0, 8, cyOf(0.28, h)); });
        } else {
          c.fillStyle = 'rgba(0,0,0,0.06)'; c.beginPath(); c.ellipse(0, cyOf(0.27, h), 60, 8, 0, 0, 2 * PI); c.fill();
          c.beginPath(); c.ellipse(w, cyOf(0.27, h), 60, 8, 0, 0, 2 * PI); c.fill();
          c.fillRect(0, cyOf(0.12, h), 2, 60); c.fillRect(w - 2, cyOf(0.12, h), 2, 60);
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
    });
    var mShirt = MAT('#ffffff', F && F.rough ? F.rough : 0.85, { map: shirtTex });

    // kıyafet deseni: ön dikiş u = 0 (tuvalde x = 0 ve x = w), sırt ortası x = w/2
    function paintFashion(c, w, h) {
      var t = F.tex, base = shirtC, dk = shade(base, 0.7), lt = mix(base, '#ffffff', 0.22);
      var cy = function (y) { return cyOf(y, h); };
      function both(fn) { fn(0, 1); fn(w, -1); }
      function poly(pts, col, one) { (one ? function (fn) { fn(0, 1); } : both)(function (x0, d) { c.fillStyle = col; c.beginPath(); pts.forEach(function (q, i) { var x = x0 + d * q[0], y = cy(q[1]); if (i) c.lineTo(x, y); else c.moveTo(x, y); }); c.closePath(); c.fill(); }); }
      function line(x, y0, x2, y1, col, lw) { both(function (x0, d) { c.strokeStyle = col; c.lineWidth = lw || 2; c.beginPath(); c.moveTo(x0 + d * x, cy(y0)); c.lineTo(x0 + d * x2, cy(y1)); c.stroke(); }); }
      function dots(x, ys, r, col) { both(function (x0, d) { c.fillStyle = col; ys.forEach(function (y) { c.beginPath(); c.arc(x0 + d * x, cy(y), r, 0, 2 * PI); c.fill(); }); }); }
      function band(y0, y1, col) { c.fillStyle = col; c.fillRect(0, cy(y1), w, cy(y0) - cy(y1)); }
      function zip() { poly([[0, -0.14], [2.5, -0.14], [2.5, 0.47], [0, 0.47]], '#b9bcc2'); }
      function ribs(a) { c.fillStyle = 'rgba(0,0,0,' + a + ')'; for (var x = 3; x < w; x += 7) c.fillRect(x, 0, 2, h); }
      c.fillStyle = base; c.fillRect(0, 0, w, h);
      if (t === 'suit' || t === 'tux' || t === 'blazer' || t === 'coat' || t === 'trench' || t === 'leather' || t === 'cardigan') {
        var vy = t === 'tux' ? 0.06 : t === 'suit' ? 0.11 : t === 'cardigan' ? 0.14 : 0.18;
        if (t === 'cardigan') ribs(0.06);
        if (t !== 'cardigan') poly([[48, 0.47], [66, 0.47], [12, vy + 0.07], [0, vy]], t === 'tux' ? '#2e3036' : dk); // yaka (revers)
        poly([[0, 0.47], [48, 0.47], [0, vy]], inC); // iç gömlek / tişört
        if (F.tie) poly([[0, 0.455], [9, 0.455], [7, 0.42], [12, 0.13], [0, 0.09]], F.tie);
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
        if (t === 'puffer') { [0.34, 0.22, 0.1, -0.02].forEach(function (y) { band(y - 0.006, y + 0.006, dk); }); band(0.36, 0.47, lt); }
        if (t === 'track') { c.fillStyle = c2C; [w * 0.25, w * 0.75].forEach(function (x) { c.fillRect(x - 7, 0, 5, h); c.fillRect(x + 2, 0, 5, h); }); }
        if (t === 'varsity') { band(-0.14, -0.1, c2C); band(-0.095, -0.085, c2C); poly([[30, 0.33], [48, 0.36], [62, 0.31], [56, 0.24], [36, 0.24]], c2C, true); }
        else band(-0.14, -0.105, dk);
        zip();
        if (t === 'bomber') line(40, 0.24, 70, 0.3, '#b9bcc2', 2.5);
      } else if (t === 'denim') {
        poly([[0, 0.47], [24, 0.47], [0, 0.37]], inC);
        poly([[26, 0.33], [70, 0.33], [70, 0.25], [48, 0.23], [26, 0.25]], dk);
        line(14, 0.47, 14, -0.14, shade(base, 0.85), 3); line(0, 0.2, 110, 0.2, shade(base, 0.85), 2);
        dots(7, [0.38, 0.27, 0.16, 0.05, -0.06], 2.8, '#c9a24a'); dots(48, [0.29], 2.4, '#c9a24a');
        band(-0.14, -0.1, shade(base, 0.85));
      } else if (t === 'hoodie') {
        poly([[0, 0.12], [58, 0.12], [76, -0.1], [0, -0.1]], shade(base, 0.86));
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
    head.scale.setScalar(opts.head > 0.8 && opts.head < 1.5 ? +opts.head : kid ? 1.17 : female ? 1.0 : 1.05);
    var sh = [], el = [], wr = [], hp = [], kn = [], an = [];
    var SHX = female ? 0.163 : 0.178, SHY = female ? 0.392 : 0.398, L1 = 0.29, L2 = 0.26, HPX = female ? 0.084 : 0.078;

    // smooth normals across the lathe seam after a vertex edit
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
        l.forEach(function (j) { v.x += n.getX(j); v.y += n.getY(j); v.z += n.getZ(j); }); v.normalize();
        l.forEach(function (j) { n.setXYZ(j, v.x, v.y, v.z); });
      });
    }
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

    // torso (shirt) – lathe with the outfit painted on (number on the back at u = 0.5)
    var hem = outfit === 'swim' || outfit === 'dress' ? [[0, -0.14], [0.13, -0.14], [0.142, -0.09]] : null;
    var torsoGeo = lathe(hem ? hem.concat(female ? [[0.140, -0.02], [0.137, 0.06], [0.143, 0.15], [0.158, 0.23], [0.166, 0.30], [0.168, 0.355], [0.16, 0.40], [0.135, 0.436], [0.08, 0.458], [0, 0.468]]
      : [[0.150, -0.02], [0.150, 0.06], [0.158, 0.15], [0.172, 0.23], [0.183, 0.30], [0.186, 0.355], [0.176, 0.40], [0.145, 0.436], [0.085, 0.458], [0, 0.468]]) : female ? [[0, -0.14], [0.195, -0.14], [0.182, -0.09], [0.152, -0.02], [0.137, 0.06], [0.143, 0.15], [0.158, 0.23],
      [0.166, 0.30], [0.168, 0.355], [0.16, 0.40], [0.135, 0.436], [0.08, 0.458], [0, 0.468]]
      : [[0, -0.14], [0.19, -0.14], [0.175, -0.09], [0.154, -0.02], [0.150, 0.06], [0.158, 0.15], [0.172, 0.23],
      [0.183, 0.30], [0.186, 0.355], [0.176, 0.40], [0.145, 0.436], [0.085, 0.458], [0, 0.468]], 16, TY0, TY1);
    if (female) { bulge(torsoGeo, 0.27, 0.055, 0.045); weld(torsoGeo); } else if (old) { bulge(torsoGeo, 0.04, 0.1, 0.05); weld(torsoGeo); }
    var puff = F && F.puff ? 1.07 : 1;
    M(torsoGeo, mShirt, spine, 0, 0, 0, puff, puff > 1 ? 1.01 : 1, puff > 1 ? 0.75 : 0.68);
    // collar
    if (F) {
      var fc = F.col;
      if (fc === 'shirt' || fc === 'polo' || fc === 'lapel') {
        var fcl = M(new T.CylinderGeometry(fc === 'polo' ? 0.064 : 0.062, fc === 'polo' ? 0.08 : 0.075, 0.045, 16, 1, true), MAT(fc === 'lapel' ? inC : F.sl || shirtC, 0.8, { side: T.DoubleSide }), spine, 0, 0.452, 0.004);
        fcl.rotation.x = 0.28;
        if (fc === 'lapel') { // ceketin yakası ensede
          var jcl = M(new T.CylinderGeometry(0.074, 0.094, 0.055, 16, 1, true, PI - 1.7, 3.4), MAT(shirtC, 0.75, { side: T.DoubleSide }), spine, 0, 0.445, -0.004);
          jcl.rotation.x = 0.3;
        }
      } else if (fc === 'turtle') {
        M(new T.CylinderGeometry(0.058, 0.066, 0.085, 16, 1, true), MAT(shirtC, 0.9, { side: T.DoubleSide }), spine, 0, 0.472, 0.002);
      } else {
        var fco = M(new T.TorusGeometry(0.06, fc === 'rib' ? 0.018 : 0.014, 6, 16), mTrim, spine, 0, 0.45, 0.006, 1.1, 0.92, 1);
        fco.rotation.x = PI / 2 + 0.28;
        if (fc === 'hood') { var hd = M(new T.SphereGeometry(0.11, 12, 8, 0, 2 * PI, 0, PI * 0.55), MAT(shirtC, 0.85, { side: T.DoubleSide }), spine, 0, 0.43, -0.1, 1.05, 0.55, 0.75); hd.rotation.x = -0.6; }
      }
      if (F.bow) M(merge([[new T.SphereGeometry(1, 8, 6), mtx(-0.022, 0, 0, 0, 0, 0, 0.024, 0.016, 0.009)], [new T.SphereGeometry(1, 8, 6), mtx(0.022, 0, 0, 0, 0, 0, 0.024, 0.016, 0.009)]]), MAT(F.bow, 0.5), spine, 0, 0.434, 0.1);
    } else if (outfit === 'shirt' || outfit === 'waiter') {
      var cl = M(new T.CylinderGeometry(0.062, 0.075, 0.045, 16, 1, true), MAT(shirtC, 0.8, { side: T.DoubleSide }), spine, 0, 0.452, 0.004);
      cl.rotation.x = 0.28;
      if (outfit === 'waiter') M(merge([[new T.SphereGeometry(1, 8, 6), mtx(-0.022, 0, 0, 0, 0, 0, 0.024, 0.016, 0.009)], [new T.SphereGeometry(1, 8, 6), mtx(0.022, 0, 0, 0, 0, 0, 0.024, 0.016, 0.009)]]), MAT('#101014', 0.6), spine, 0, 0.432, 0.09);
    } else if (outfit !== 'swim' && outfit !== 'dress') {
      var collar = M(new T.TorusGeometry(female ? 0.06 : 0.058, 0.014, 6, 16), mTrim, spine, 0, 0.45, 0.006, 1.1, 0.92, 1);
      collar.rotation.x = PI / 2 + 0.28;
    }
    // shorts / pelvis
    M(lathe(outfit === 'swim' ? [[0, -0.14], [0.09, -0.148], [0.152, -0.11], [0.162, -0.06], [0.16, 0.0], [0.156, 0.03], [0, 0.034]] : [[0, -0.14], [0.09, -0.148], [0.152, -0.11], [0.162, -0.06], [0.152, 0.0], [0.125, 0.04], [0, 0.05]], 16), mShorts, pelvis, 0, 0, 0, female ? 1.08 : 1, 1, outfit === 'swim' ? 0.7 : female ? 0.64 : 0.6);
    // skirt (dress) / apron panel: follow the thighs a bit (see apply)
    var skirt = null;
    if (outfit === 'dress') {
      skirt = G(pelvis, 0, 0.04, 0);
      M(lathe([[0.146, 0.07], [0.16, 0.0], [0.19, -0.08], [0.212, -0.19], [0.24, -0.37], [0.255, -0.47]], 16), MAT(shirtC, 0.8, { side: T.DoubleSide }), skirt, 0, 0, 0, 1, 1, 0.78);
    } else if (F && F.coat) { // palto / trençkot etekleri: önü açık
      skirt = G(pelvis, 0, 0.05, 0);
      M(new T.LatheGeometry([[0.168, 0.05], [0.172, 0.0], [0.184, -0.1], [0.196, -0.24], [0.206, -0.4]].map(function (q) { return new T.Vector2(q[0], q[1]); }), 16, 0.34, 2 * PI - 0.68),
        MAT(shirtC, F.rough || 0.8, { side: T.DoubleSide }), skirt, 0, 0, 0, 1, 1, 0.8);
    } else if (outfit === 'apron' || outfit === 'waiter') {
      var al = outfit === 'waiter' ? 0.32 : 0.42, ag = new T.CylinderGeometry(0.2, 0.215, al, 12, 1, true, -1.15, 2.3); ag.translate(0, -al / 2, 0);
      skirt = G(pelvis, 0, -0.035, 0);
      M(ag, MAT(apronC, 0.85, { side: T.DoubleSide }), skirt, 0, 0, 0, 1, 1, 0.72);
    }

    // arms
    var sleeveGeo = merge([[new T.SphereGeometry(0.06, 14, 8, 0, 2 * PI, 0, PI / 2), null], [new T.CylinderGeometry(0.06, 0.054, 0.17, 14, 1, true), mtx(0, -0.085, 0)]]);
    var upperGeo = new T.CapsuleGeometry(0.043, 0.2, 4, 10);
    var foreGeo = lathe([[0, 0.035], [0.034, 0.028], [0.042, -0.03], [0.040, -0.11], [0.030, -0.235], [0.026, -0.262], [0, -0.27]], 12);
    var handGeo = merge([
      [new T.SphereGeometry(1, 12, 8), mtx(0, -0.05, -0.002, 0, 0, 0, 0.019, 0.052, 0.04)],
      [new T.SphereGeometry(1, 8, 6), mtx(0, -0.032, 0.034, 0.5, 0, 0, 0.012, 0.03, 0.012)]]);
    SIDES.forEach(function (s, i) {
      var q = G(spine, s * SHX, SHY, -0.005); q.rotation.order = 'XZY';
      M(sleeveGeo, mSleeve, q, 0, 0, 0, (female ? 0.9 : 1) * puff, 1, (female ? 0.9 : 1) * puff);
      M(upperGeo, longSleeves ? mSleeve : mSkin, q, 0, -0.165, 0, female ? 0.9 : 1, 1, female ? 0.9 : 1);
      var e = G(q, 0, -L1, 0);
      M(foreGeo, longSleeves ? mSleeve : mSkin, e, 0, 0, 0, female ? 0.9 : 1, 1, female ? 0.9 : 1);
      var w = G(e, 0, -L2, 0);
      var hm = M(handGeo, mSkin, w, 0, 0, 0); hm.scale.x = s; // mirror so the thumb sits in front for both hands
      sh.push(q); el.push(e); wr.push(w);
    });

    // legs
    var thighGeo = new T.CylinderGeometry(0.066, 0.066, 0.36, 14);
    var shinGeo = lathe([[0, 0.07], [0.04, 0.06], [0.052, 0.025], [0.057, -0.05], [0.056, -0.13], [0.046, -0.24], [0.036, -0.34], [0.034, -0.40], [0, -0.41]], 12);
    var sockGeo = new T.CylinderGeometry(0.0395, 0.037, 0.1, 12);
    var shoeGeo = new T.SphereGeometry(1, 14, 10);
    var soleGeo = new T.CylinderGeometry(1, 1, 0.026, 16);
    SIDES.forEach(function (s, i) {
      var q = G(pelvis, s * HPX, -0.02, 0);
      if (outfit === 'swim' && !female) M(thighGeo, mShorts, q, 0, -0.12, 0, 1.06, 0.5, 1.06); // short swim trunks
      if (outfit !== 'swim' || female) M(thighGeo, mThigh, q, 0, -0.21, 0, mThigh === mSkin ? 0.92 : 1, 1, mThigh === mSkin ? 0.92 : 1);
      if (outfit === 'swim' && !female) M(thighGeo, mSkin, q, 0, -0.3, 0, 0.9, 0.5, 0.9);
      var k = G(q, 0, -0.43, 0);
      M(shinGeo, mShin, k, 0, 0, 0, longPants ? 1.14 : 1, 1, longPants ? 1.14 : 1);
      if (outfit === 'kit') M(sockGeo, mSock, k, 0, -0.36, 0);
      var a = G(k, 0, -0.42, 0);
      if (bareFeet) M(shoeGeo, mShoe, a, 0, -0.035, 0.045, 0.042, 0.034, 0.12); // bare foot + flip-flop sole
      else if (outfit === 'dress') M(shoeGeo, mShoe, a, 0, -0.03, 0.045, 0.045, 0.04, 0.125); // flats
      else M(shoeGeo, mShoe, a, 0, -0.022, 0.045, 0.052, 0.046, 0.135);
      var thin = bareFeet || outfit === 'dress';
      M(soleGeo, mSole, a, 0, thin ? -0.072 : -0.067, 0.046, thin ? 0.05 : 0.056, thin ? 0.6 : 1, 0.138);
      hp.push(q); kn.push(k); an.push(a);
    });

    // neck + head
    M(new T.CylinderGeometry(0.046, 0.052, 0.12, 12), mSkin, neck, 0, 0.045, 0);
    var HC = 0.115, RX = 0.112 * 0.88, RY = 0.112 * 1.07, RZ = 0.112 * 0.98;
    var headGeo = new T.SphereGeometry(0.112, 16, 14);
    (function () { // jaw taper + flatter face
      var p = headGeo.attributes.position;
      for (var i = 0; i < p.count; i++) {
        var x = p.getX(i), y = p.getY(i), z = p.getZ(i), f = 1;
        if (y < 0) f = 1 - (female ? 0.27 : 0.22) * Math.pow(-y / 0.112, female ? 1.35 : 1.6);
        x *= f; if (y < 0 && z < 0) z *= 1 - 0.25 * (-y / 0.112);
        if (z > 0.06 && y > -0.03 && y < 0.05) z *= 0.985;
        p.setXYZ(i, x, y, z);
      }
      headGeo.computeVertexNormals();
    })();
    M(headGeo, mSkin, head, 0, HC, 0, 0.88, 1.07, 0.98);
    var earGeo = new T.SphereGeometry(0.028, 10, 8);
    var eyeGeo = new T.SphereGeometry(0.017, 10, 8), irisGeo = new T.SphereGeometry(0.0095, 8, 6);
    var browGeo = new T.BoxGeometry(0.036, 0.009, 0.012);
    var eyes = [];
    SIDES.forEach(function (s) {
      var er = M(earGeo, mSkin, head, s * 0.096, HC - 0.004, -0.008, 0.45, 1, 0.72); er.rotation.y = s * 0.3;
      var ew = M(eyeGeo, mEye, head, s * 0.037, HC + 0.012, 0.094, 1, 0.72, 0.5);
      var ir = M(irisGeo, mIris, head, s * 0.037, HC + 0.011, 0.1005, 1, 1, 0.5);
      var bw = M(browGeo, mBrow, head, s * 0.038, HC + 0.042, 0.097, 1, female ? 0.6 : 1, 1); bw.rotation.z = -s * (female ? 0.2 : 0.12); bw.rotation.x = -0.15;
      eyes.push(ew, ir);
    });
    M(new T.SphereGeometry(0.019, 10, 8), mSkin, head, 0, HC - 0.012, 0.104, 0.78, 1.15, 0.95);
    var mouth = M(new T.BoxGeometry(0.038, 0.008, 0.012), mLip, head, 0, HC - 0.05, 0.094);
    mouth.rotation.x = -0.1;

    // ---------- saç (HAIR3), boyalı uçlar (look.tips), sakal (BEARD3), aksesuarlar ----------
    // hat: kasket / bere varken üstteki hacimli parçalar çizilmez (şapkanın içinden taşmasın)
    function cap(r, theta, tilt, mat, sx, sy, sz) {
      var m = M(new T.SphereGeometry(r, 16, 10, 0, 2 * PI, 0, theta), mat, head, 0, HC, 0, sx || 0.9, sy || 1.08, sz || 1.02);
      m.rotation.x = tilt; return m;
    }
    var SPH = new T.SphereGeometry(1, 12, 8), BZ = 0.1158; // BZ: kısa kazıma kabuğu (deri tepeden taşmasın)
    function blobH(mat, x, y, z, sx, sy, sz, rx, ry, rz) { var m = M(SPH, mat, head, x, HC + y, z, sx, sy, sz); m.rotation.set(rx || 0, ry || 0, rz || 0); return m; }
    var tipC = typeof look.tips === 'string' && /^#[0-9a-f]{6}$/i.test(look.tips) && !old ? look.tips : null;
    var mTop = tipC ? MAT(tipC, 0.6, { side: T.DoubleSide }) : mHair;
    function crown(r) { if (tipC && !hat) cap(r || 0.1235, PI * 0.2, -0.45, mTop); }
    // hacimli saç parçası; boyalı uçlarda üst kısmı uç rengiyle kaplanır
    function vol(mat, x, y, z, sx, sy, sz, rx, ry) {
      blobH(mat, x, y, z, sx, sy, sz, rx, ry);
      if (tipC) blobH(mTop, x, y + sy * 0.34, z, sx * 0.84, sy * 0.72, sz * 0.84, rx, ry);
    }
    var _up = new T.Vector3(0, 1, 0);
    // kafa merkezinden d yönünde, dist uzaklıkta, d'ye bakan parça (koni vb.)
    function along(geo, dx, dy, dz, dist) {
      var d = new T.Vector3(dx, dy, dz).normalize(), q = new T.Quaternion().setFromUnitVectors(_up, d);
      return [geo, new T.Matrix4().compose(d.clone().multiplyScalar(dist), q, new T.Vector3(1, 1, 1))];
    }
    function lathePart(pts, seg, p0, pl) { return new T.LatheGeometry(pts.map(function (q) { return new T.Vector2(q[0], q[1]); }), seg, p0, pl); }
    var mGl = null;
    function gloss() { if (!mGl) mGl = MAT(hairC, 0.3, { side: T.DoubleSide }); return mGl; }
    function curls(base, onlyTop, mat) {
      var parts = base ? [[new T.SphereGeometry(0.122, 14, 10, 0, 2 * PI, 0, PI * 0.5), mtx(0, 0, 0, -0.58)]] : [], ax = new T.Vector3(1, 0, 0);
      for (var ci = 0; ci < 40; ci++) { // fibonacci points over the cap -> small curls
        var yy = 1 - (ci + 0.5) / 40 * 1.15, rr = Math.sqrt(Math.max(0, 1 - yy * yy)), ph = ci * 2.39996;
        var d = new T.Vector3(rr * Math.cos(ph), yy, rr * Math.sin(ph)).applyAxisAngle(ax, -0.58);
        if (d.y < 0.02 && d.z > -0.3) continue;
        if (d.z > 0.5 && d.y < 0.62) continue;
        if (onlyTop && d.y < 0.5) continue;
        parts.push([new T.SphereGeometry(0.03, 7, 5), mtx(d.x * 0.122, d.y * 0.122, d.z * 0.122)]);
      }
      if (parts.length) M(merge(parts), mat, head, 0, HC, 0, 0.92, 1.06, 1.02);
    }
    var pony = null;
    switch (style) {
      case 'bald': break;
      case 'buzz': cap(BZ, PI * 0.5, -0.58, mBuzz); crown(0.1195); break;
      case 'design': { // kısa kazıma + yanlarda çizgi deseni
        var dT = ctex(128, 64, function (c, w, h) {
          c.fillStyle = mix(hairC, skinC, 0.38); c.fillRect(0, 0, w, h); c.strokeStyle = mix(skinC, '#ffffff', 0.2); c.lineWidth = 3;
          [0.25, 0.75].forEach(function (u) { c.beginPath(); c.moveTo(w * u - 16, 22); c.lineTo(w * u - 6, 14); c.lineTo(w * u + 4, 22); c.lineTo(w * u + 14, 14); c.stroke(); c.beginPath(); c.moveTo(w * u - 14, 28); c.lineTo(w * u + 12, 28); c.stroke(); });
        });
        cap(BZ, PI * 0.5, -0.58, MAT('#ffffff', 0.95, { map: dT, side: T.DoubleSide })); break;
      }
      case 'crew': cap(BZ, PI * 0.5, -0.58, mBuzz); cap(0.121, PI * 0.3, -0.3, mTop); break;
      case 'fade': cap(BZ, PI * 0.5, -0.58, mBuzz); cap(0.12, PI * 0.36, -0.42, mTop); break;
      case 'undercut': cap(BZ, PI * 0.5, -0.58, mBuzz); cap(0.119, PI * 0.36, -0.45, mHair); if (!hat) vol(mHair, 0, 0.08, 0.0, 0.08, 0.04, 0.108, -0.22); break;
      case 'quiff': cap(0.117, PI * 0.5, -0.62, mHair); if (!hat) vol(mHair, 0, 0.098, 0.045, 0.07, 0.05, 0.075, -0.5); break;
      case 'pompadour': cap(0.119, PI * 0.5, -0.7, gloss()); if (!hat) vol(gloss(), 0, 0.1, 0.02, 0.088, 0.058, 0.105, -0.35); break;
      case 'slick': cap(0.1205, PI * 0.54, -0.8, gloss()); crown(0.1245); break;
      case 'side': {
        cap(0.118, PI * 0.5, -0.6, mHair);
        if (!hat) { var fr = M(new T.SphereGeometry(0.07, 12, 8), mTop, head, 0.025, HC + 0.088, 0.045, 1.25, 0.42, 0.95); fr.rotation.z = -0.32; fr.rotation.x = 0.25; }
        break;
      }
      case 'crop': cap(BZ, PI * 0.5, -0.58, mBuzz); cap(0.1205, PI * 0.42, -0.2, mTop, 0.91, 1.06, 1.03); break;
      case 'curly': if (hat) cap(0.12, PI * 0.5, -0.6, mHair); else { curls(true, false, mHair); if (tipC) curls(false, true, mTop); } break;
      case 'curltop': cap(BZ, PI * 0.5, -0.58, mBuzz); cap(0.119, PI * 0.36, -0.4, mHair); if (!hat) curls(false, true, mTop); break;
      case 'afro': {
        if (hat) { cap(0.12, PI * 0.52, -0.6, mHair); break; }
        var af = M(new T.SphereGeometry(0.165, 16, 10, 0, 2 * PI, 0, PI * 0.6), mHair, head, 0, HC + 0.035, -0.012, 0.95, 1, 1); af.rotation.x = -0.55;
        var bp = [];
        for (var bi = 0; bi < 18; bi++) {
          var by = 1 - (bi + 0.5) / 18 * 1.1, br = Math.sqrt(Math.max(0, 1 - by * by)), bph = bi * 2.39996;
          var bd = new T.Vector3(br * Math.cos(bph), by, br * Math.sin(bph)).applyAxisAngle(new T.Vector3(1, 0, 0), -0.55);
          if (bd.y < 0.1 || (bd.z > 0.45 && bd.y < 0.55)) continue;
          bp.push([new T.SphereGeometry(0.05, 8, 6), mtx(bd.x * 0.15, bd.y * 0.155 + 0.035, bd.z * 0.155 - 0.012)]);
        }
        if (bp.length) M(merge(bp), mTop, head, 0, HC, 0, 0.95, 1, 1);
        break;
      }
      case 'dreads': {
        cap(0.12, PI * 0.52, -0.6, mHair);
        var dp = [];
        for (var di = 0; di < 18; di++) {
          var da = di / 18 * 2 * PI, dsx = Math.sin(da), dcz = Math.cos(da);
          if (dcz > 0.45) continue; // yüzün önü açık
          var dl = 0.2 + (di % 3) * 0.035;
          dp.push([new T.CylinderGeometry(0.0135, 0.0105, dl, 5), mtx(dsx * 0.108, -dl / 2 + 0.03, dcz * 0.104 - 0.012, -dcz * 0.18, 0, dsx * 0.18)]);
        }
        M(merge(dp), mTop, head, 0, HC, 0);
        break;
      }
      case 'braids': {
        cap(0.117, PI * 0.5, -0.6, mHair);
        var rp = [];
        if (!hat) [-0.06, -0.03, 0, 0.03, 0.06].forEach(function (x) { var R = Math.sqrt(0.1235 * 0.1235 - x * x); rp.push([new T.TorusGeometry(R, 0.0085, 4, 14, PI - 0.2), mtx(x, 0, 0, -0.6, -PI / 2, 0)]); });
        [-0.03, 0.03].forEach(function (x) { rp.push([new T.CylinderGeometry(0.011, 0.008, 0.16, 5), mtx(x, -0.1, -0.1, 0.12, 0, 0)]); });
        M(merge(rp), mTop, head, 0, HC, 0, 0.9, 1.06, 1);
        break;
      }
      case 'bun': cap(0.118, PI * 0.52, -0.58, mHair); if (!hat) M(new T.SphereGeometry(0.052, 12, 8), mTop, head, 0, HC + 0.098, -0.085); break;
      case 'topknot': cap(BZ, PI * 0.5, -0.58, mBuzz); cap(0.119, PI * 0.34, -0.3, mHair); if (!hat) M(new T.SphereGeometry(0.046, 12, 8), mTop, head, 0, HC + 0.128, -0.03); break;
      case 'long': // straight, shoulder length; open in front of the face
        cap(0.12, PI * 0.54, -0.55, mHair);
        M(lathePart([[0.121, 0.035], [0.124, -0.02], [0.12, -0.09], [0.121, -0.16], [0.13, -0.215], [0.118, -0.225]], 16, 1.12, 2 * PI - 2.24), mTop, head, 0, HC, -0.008, 0.95, 1, 0.98);
        break;
      case 'pony':
        cap(0.118, PI * 0.52, -0.6, mHair);
        pony = G(head, 0, HC + 0.045, -0.112);
        M(merge([[new T.SphereGeometry(0.026, 10, 8), null], [new T.SphereGeometry(1, 12, 8), mtx(0, -0.1, -0.02, 0.25, 0, 0, 0.036, 0.11, 0.032)]]), mTop, pony, 0, 0, 0);
        break;
      case 'mohawk':
        cap(BZ, PI * 0.5, -0.58, mBuzz);
        if (!hat) vol(mHair, 0, 0.1, -0.012, 0.028, 0.06, 0.125, -0.25);
        break;
      case 'fauxhawk': {
        cap(0.116, PI * 0.5, -0.6, mHair);
        if (hat) break;
        var fp = [];
        [0.55, 0.25, -0.05, -0.35].forEach(function (t, i) { fp.push(along(new T.ConeGeometry(0.03 - i * 0.002, 0.075, 6), 0, Math.cos(t), Math.sin(t), 0.112)); });
        M(merge(fp), mTop, head, 0, HC, 0, 0.9, 1.06, 1.02);
        break;
      }
      case 'spiky': {
        cap(0.118, PI * 0.5, -0.6, mHair);
        if (hat) break;
        var sp = [];
        for (var si = 0; si < 26; si++) {
          var ssy = 1 - (si + 0.5) / 26 * 1.2, sr = Math.sqrt(Math.max(0, 1 - ssy * ssy)), sph = si * 2.39996;
          var sd = new T.Vector3(sr * Math.cos(sph), ssy, sr * Math.sin(sph)).applyAxisAngle(new T.Vector3(1, 0, 0), -0.4);
          if (sd.y < 0.45) continue;
          sp.push(along(new T.ConeGeometry(0.026, 0.07, 5), sd.x, sd.y + 0.25, sd.z - 0.1, 0.108));
        }
        M(merge(sp), mTop, head, 0, HC, 0, 0.92, 1.05, 1.02);
        break;
      }
      case 'mullet':
        cap(0.118, PI * 0.5, -0.6, mHair);
        M(lathePart([[0.12, 0.03], [0.123, -0.03], [0.12, -0.1], [0.118, -0.17], [0.11, -0.19]], 12, 2.1, 2 * PI - 4.2), mTop, head, 0, HC, -0.008, 0.95, 1, 0.98);
        break;
      case 'bowl': cap(0.123, PI * 0.5, -0.36, mHair, 0.94, 1.05, 1.04); crown(0.127); break;
      case 'wavy': {
        cap(0.12, PI * 0.52, -0.62, mHair);
        M(lathePart([[0.121, 0.035], [0.124, -0.01], [0.121, -0.05]], 14, 1.2, 2 * PI - 2.4), mHair, head, 0, HC, -0.008, 0.95, 1, 0.98);
        if (!hat) [[-0.035, 0.098, 0.035, 0.4], [0.035, 0.102, 0.005, -0.3], [0, 0.104, -0.04, 0.1]].forEach(function (q) { vol(mHair, q[0], q[1], q[2], 0.05, 0.02, 0.056, 0, q[3]); });
        break;
      }
      case 'flattop': cap(BZ, PI * 0.5, -0.58, mBuzz); if (!hat) M(new T.CylinderGeometry(0.084, 0.096, 0.07, 12), mTop, head, 0, HC + 0.095, -0.006, 0.95, 1, 1.05); break;
      default: cap(0.118, PI * 0.5, -0.6, mHair); crown(); // short
    }

    if (beard) {
      var mStub = MAT(mix(hairC, skinC, 0.5), 0.95);
      var shell = function (t0, tl, r, mat) { return M(new T.SphereGeometry(r, 16, 8, 0.15, PI - 0.3, t0, tl), mat, head, 0, HC, 0.002, 0.9, 1.07, 0.99); };
      var stache = function (w, mat) { blobH(mat || mHair, 0, -0.034, 0.1, w || 0.03, 0.009, 0.012, -0.15); };
      var goat = function (s) { blobH(mHair, 0, -0.098, 0.078, 0.024 * s, 0.027 * s, 0.016); };
      switch (beard) {
        case 'stubble': shell(PI * 0.6, PI * 0.33, 0.1145, mStub); blobH(mStub, 0, -0.034, 0.098, 0.03, 0.008, 0.008, -0.15); break;
        case 'short': shell(PI * 0.63, PI * 0.28, 0.1158, mHair); stache(); break;
        case 'long': shell(PI * 0.6, PI * 0.33, 0.117, mHair); stache(); blobH(mHair, 0, -0.132, 0.058, 0.046, 0.046, 0.036, 0.35); break;
        case 'goatee': goat(1); stache(0.026); break;
        case 'vandyke': blobH(mHair, 0, -0.108, 0.072, 0.02, 0.036, 0.016, -0.4); stache(0.034); break;
        case 'mustache': stache(0.036); break;
        case 'handlebar': stache(0.034); SIDES.forEach(function (s) { blobH(mHair, s * 0.04, -0.023, 0.088, 0.008, 0.014, 0.008, 0, 0, s * 0.6); }); break;
        case 'chinstrap': shell(PI * 0.72, PI * 0.12, 0.1175, mHair); break;
        case 'chops': stache(0.03); SIDES.forEach(function (s) { blobH(mHair, s * 0.088, -0.035, 0.02, 0.012, 0.04, 0.026); }); break;
        case 'circle': stache(0.03); goat(0.8); SIDES.forEach(function (s) { blobH(mHair, s * 0.03, -0.062, 0.09, 0.007, 0.025, 0.008); }); break;
        case 'soul': blobH(mHair, 0, -0.075, 0.093, 0.01, 0.012, 0.006); break;
        default: shell(PI * 0.6, PI * 0.33, 0.117, mHair); stache(); // full
      }
    }

    // gözlük / güneş gözlüğü
    var gCol = acc.sunglasses || acc.glasses || (opts.glasses ? '#1c1c22' : null);
    if (gCol) {
      var gp = [], gy = HC + 0.012;
      SIDES.forEach(function (s) {
        gp.push([new T.TorusGeometry(0.021, 0.0028, 4, 14), mtx(s * 0.037, gy, 0.111)]);
        gp.push([new T.BoxGeometry(0.0035, 0.0035, 0.1), mtx(s * 0.083, gy + 0.004, 0.06, 0, s * 0.12, 0)]);
      });
      gp.push([new T.BoxGeometry(0.022, 0.0035, 0.0035), mtx(0, gy + 0.004, 0.113)]);
      M(merge(gp), MAT(gCol, 0.35, { metal: 0.4 }), head, 0, 0, 0);
      if (acc.sunglasses) M(merge(SIDES.map(function (s) { return [new T.SphereGeometry(1, 12, 8), mtx(s * 0.037, gy, 0.109, 0, 0, 0, 0.021, 0.017, 0.005)]; })), MAT('#101216', 0.12, { metal: 0.6 }), head, 0, 0, 0);
    }
    // kasket / bere / saç bandı
    if (acc.cap) {
      var hc = G(head, 0, HC + 0.012, 0); hc.rotation.x = -0.15;
      var mCap = MAT(acc.cap, 0.75, { side: T.DoubleSide });
      M(new T.SphereGeometry(0.127, 16, 8, 0, 2 * PI, 0, PI * 0.5), mCap, hc, 0, 0, 0, 0.95, 1.12, 1.05);
      var brim = M(new T.CylinderGeometry(0.1, 0.1, 0.008, 16, 1, false, -PI / 2, PI), mCap, hc, 0, 0.004, 0.1, 1, 1, 1.05); brim.rotation.x = 0.1;
      M(new T.SphereGeometry(0.012, 8, 6), mCap, hc, 0, 0.142, 0);
    } else if (acc.beanie) {
      var hb = G(head, 0, HC + 0.034, -0.006); hb.rotation.x = -0.34;
      var mBe = MAT(acc.beanie, 0.95, { side: T.DoubleSide });
      M(new T.SphereGeometry(0.127, 16, 8, 0, 2 * PI, 0, PI * 0.56), mBe, hb, 0, 0, 0, 0.95, 1.18, 1.06);
      M(new T.CylinderGeometry(0.131, 0.131, 0.045, 18, 1, true), MAT(shade(acc.beanie, 0.85), 0.95, { side: T.DoubleSide }), hb, 0, -0.004, 0, 0.95, 1, 1.06);
    } else if (acc.headband) {
      var hbd = M(new T.TorusGeometry(0.113, 0.01, 6, 24), MAT(acc.headband, 0.8), head, 0, HC + 0.045, -0.004, 0.93, 1.02, 1); hbd.rotation.x = PI / 2 - 0.1;
    }
    if (acc.earrings) { var mEr = MAT(acc.earrings, 0.25, { metal: 0.85 }); SIDES.forEach(function (s) { M(new T.SphereGeometry(0.0085, 8, 6), mEr, head, s * 0.099, HC - 0.038, -0.004); }); }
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
    var walkHz = 1.75, walkPh = 0, kickT = 0;
    function walkCycle(o, ph, amp, run) {
      SIDES.forEach(function (s, i) {
        var p = ph + i * PI, sw = Math.sin(p);
        o['lx' + i] = -sw * (run ? 0.75 : 0.42) - (run ? 0.18 : 0);
        o['kx' + i] = (run ? 0.25 : 0.06) + Math.pow(Math.max(0, -Math.cos(p - 0.35)), 1.4) * (run ? 1.55 : 0.75);
        o['fx' + i] = sw * (run ? 0.15 : 0.18) + (run ? 0.1 : 0);
        o['ax' + i] = sw * (run ? 0.75 : 0.45) + (run ? 0.0 : 0);
        o['az' + i] = s * (run ? 0.16 : 0.1);
        o['ex' + i] = run ? -1.45 - sw * 0.15 : -0.25 + sw * 0.15;
      });
      var b = Math.abs(Math.cos(ph));
      o.rpy = run ? -0.035 + b * 0.07 : -0.008 + b * 0.022;
      o.py = Math.sin(ph) * (run ? 0.12 : 0.09); o.sy = -o.py; o.ny = o.py * 0.4;
      o.pz = Math.cos(ph) * 0.03;
      o.px = run ? 0.13 : 0.03; o.sx = run ? 0.08 : 0.02; o.nx = run ? -0.1 : -0.02;
      for (var j = 0; j < 2; j++) o['lx' + j] -= o.px;
    }
    function sitLegs(o) {
      var d = (seatH / K + 0.08), th = Math.asin(clamp((0.5 - d) / 0.43, -0.55, 0.9));
      o.rpy = d - 0.93; o.rpz = 0; o.px = 0;
      SIDES.forEach(function (s, i) {
        o['lx' + i] = -PI / 2 - th; o['kx' + i] = PI / 2 + th; o['fx' + i] = d > 0.5 ? Math.min(0.35, (d - 0.5) * 2) : 0;
        o['lz' + i] = s * 0.04; o['ly' + i] = s * 0.06;
      });
    }
    function handOnThigh(o, i) { var s = SIDES[i]; ik(o, i, s * 0.1, -0.015, 0.23, s * 0.8, -0.2, -0.5); o['wx' + i] = 0.25; }
    function tableY() { return (seatH + 0.33 - (seatH + 0.08 * K) - 0.1 * K) / K; } // wrist y (spine space) just above a table at seatH+0.30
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
        o.rpy = -0.045 * b; o.pz = sw * 0.09; o.sz = -sw * 0.12; o.sy = Math.sin(beat * 0.5 + 1) * 0.1; o.py = -o.sy * 0.5;
        o.nx = 0.06 * b; o.nz = sw * 0.08; o.hy = sw * 0.15;
        SIDES.forEach(function (s, i) {
          var a = Math.sin(beat + i * PI);
          o['kx' + i] = 0.12 + 0.35 * b + (a > 0 ? a * 0.2 : 0); o['lx' + i] = -o['kx' + i] * 0.5; o['fx' + i] = -o['kx' + i] * 0.45;
          o['lz' + i] = s * 0.06 + sw * 0.08;
          o['ax' + i] = -0.55 - a * 0.45; o['az' + i] = s * (0.35 + 0.1 * b); o['ex' + i] = -1.5 + a * 0.35;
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
      setSpeed: function (hz) { walkHz = hz > 0 ? hz : 1.75; },
      // top of the seat / lying surface above the origin (metres); the body is re-anchored smoothly
      setSeatHeight: function (h) { h = +h; if (h > 0.1 && h < 1.2 && h !== seatH) { seatH = h; reblend(); } },
      setLieHeight: function (h) { h = +h; if (h > 0.05 && h < 1.5 && h !== lieH) { lieH = h; reblend(); } },
      update: function (dt) {
        dt = clamp(+dt || 0, 0, 0.1);
        time += dt; poseT += dt; walkPh += dt * 2 * PI * walkHz;
        if (walkPh > 2000 * PI) walkPh -= 2000 * PI;
        base(tgt); POSES[pose](tgt, poseT, dt);
        if (blend < 1) {
          if (blendDur < 0) { // longer cross-fade for big pose changes (e.g. arms up -> run, stand -> lie)
            var md = 0;
            for (var j = 0; j < KEYS.length; j++) md = Math.max(md, Math.abs(tgt[KEYS[j]] - prev[KEYS[j]]));
            blendDur = clamp(0.18 + md * 0.07, 0.2, 0.42);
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
        for (var e = 0; e < eyes.length; e++) eyes[e].scale.y = (e % 2 ? 1 : 0.72) * bl;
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

  var HomeChar = { make: make, HAIR: HAIR3.slice(), BEARDS: BEARD3.slice(), OUTFITS: Object.keys(FASH), FASH: FASH, ACC: ACC3.slice() };
  window.HomeChar = HomeChar;
})();
