/* StarFoot – procedural models for the social responsibility places: animal shelter (g_shelter) and children's football school (g_fschool).
 * Registered via PlaceModels.extend; all keys start with 'g_'.
 * Same conventions as js/places-models.js: origin = centre of the W x D footprint on the floor, local +z is the FRONT.
 * userData.seats: [[x, z, faceOffset, seatH?], ...], userData.seatH as in the base pack.
 * Animals (dogs, cats) are low-poly and built from code; their tails wag and heads turn slowly
 * (the body mesh's onBeforeRender moves the tail / head pivots, so it only runs while the animal is drawn).
 * Plain script, no modules, no nullish-coalescing or optional-chaining operators (old Android WebViews). */
(function () {
  'use strict';
  if (typeof window === 'undefined' || !window.PlaceModels || !window.PlaceModels.extend) return;
  var PI = Math.PI, GG = {};

  function rng(seed) {
    var s = (Math.abs(seed | 0) % 2147483646) + 1;
    return function () { s = s * 16807 % 2147483647; return (s - 1) / 2147483646; };
  }
  function now() { return (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now()) / 1000; }
  function dk(hex, f) { // rengi koyulaştır / aç
    var n = parseInt(String(hex).slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    function c(v) { v = Math.round(f < 1 ? v * f : v + (255 - v) * (f - 1)); return Math.max(0, Math.min(255, v)); }
    return '#' + ((1 << 24) + (c(r) << 16) + (c(g) << 8) + c(b)).toString(16).slice(1);
  }
  // gölge düşürmesin (motor modeli kurduktan sonra her parçaya gölge açar; ilk çizimde kapatılır)
  function noShadow(m) { m.onBeforeRender = function () { this.castShadow = false; }; return m; }
  // elipsoid parça (birleştirilmiş geometri için)
  function ell(k, r, x, y, z, c, sx, sy, sz, rx, ry, rz) { return k.P.geo(new k.T.SphereGeometry(r, 12, 9), x, y, z, c, [rx || 0, ry || 0, rz || 0], [sx, sy, sz]); }
  // dörtgenlerden geometri, UV metre başına s hücre (ağ ve tel örgü dokuları için)
  function quads(T, key, polys, s) {
    if (GG[key]) return GG[key];
    var pos = [], uv = [];
    polys.forEach(function (pl) {
      var a = new T.Vector3().fromArray(pl[0]), b = new T.Vector3().fromArray(pl[1]), c = new T.Vector3().fromArray(pl[2]);
      var n = b.clone().sub(a).cross(c.clone().sub(a)), ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
      function push(p) {
        pos.push(p[0], p[1], p[2]);
        if (ax >= ay && ax >= az) uv.push(p[2] * s, p[1] * s); else if (ay >= az) uv.push(p[0] * s, p[2] * s); else uv.push(p[0] * s, p[1] * s);
      }
      for (var i = 1; i < pl.length - 1; i++) { push(pl[0]); push(pl[i]); push(pl[i + 1]); }
    });
    var geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geo.computeVertexNormals(); geo.computeBoundingSphere(); geo.userData.cached = true; GG[key] = geo; return geo;
  }
  // tel örgü (baklava desenli, saydam aralıklı)
  function chainMat(k, col) {
    col = col || '#b9c0c7';
    return k.tmat('g_chain' + col, function () {
      var t = k.ctex('g_chainT' + col, 64, 64, function (c, w, h) {
        c.clearRect(0, 0, w, h); c.strokeStyle = col; c.lineWidth = 4;
        c.beginPath(); c.moveTo(0, h / 2); c.lineTo(w / 2, 0); c.lineTo(w, h / 2); c.lineTo(w / 2, h); c.closePath(); c.stroke();
      });
      t.wrapS = t.wrapT = k.T.RepeatWrapping;
      return new k.T.MeshStandardMaterial({ map: t, alphaTest: .5, side: k.T.DoubleSide, roughness: .45, metalness: .55 });
    });
  }
  // kale ağı (kare gözlü)
  function netMat(k, col) {
    col = col || '#f4f4f4';
    return k.tmat('g_net' + col, function () {
      var t = k.ctex('g_netT' + col, 64, 64, function (c, w, h) { c.clearRect(0, 0, w, h); c.strokeStyle = col; c.lineWidth = 7; c.strokeRect(0, 0, w, h); });
      t.wrapS = t.wrapT = k.T.RepeatWrapping;
      return new k.T.MeshStandardMaterial({ map: t, alphaTest: .5, side: k.T.DoubleSide, roughness: .9 });
    });
  }
  // düz yüzey üstüne kanvas resmi (tabela, poster): yüzü +z
  function pic(k, g, key, w, h, pw, ph, draw, x, y, z, ry, o) {
    var tex = k.ctex(key, pw, ph, draw);
    var mat = k.tmat(key + 'M', function () { var p = { map: tex, roughness: (o && o.r) || .6 }; if (o && o.glow) { p.emissiveMap = tex; p.emissive = '#ffffff'; p.emissiveIntensity = o.glow; } if (o && o.alpha) { p.alphaTest = .5; p.side = k.T.DoubleSide; } return new k.T.MeshStandardMaterial(p); });
    var m = k.add(g, new k.T.PlaneGeometry(w, h), '#fff', { mat: mat }, x, y, z);
    m.rotation.y = ry || 0; return m;
  }
  // pati izi çizimi (kanvas)
  function paw(c, x, y, s, col) {
    c.fillStyle = col;
    c.beginPath(); c.ellipse(x, y + s * .25, s * .42, s * .34, 0, 0, PI * 2); c.fill();
    [[-.42, -.2], [-.15, -.45], [.15, -.45], [.42, -.2]].forEach(function (p) { c.beginPath(); c.ellipse(x + p[0] * s, y + p[1] * s, s * .14, s * .18, p[0] * .6, 0, PI * 2); c.fill(); });
  }
  function heart(c, x, y, s, col) {
    c.fillStyle = col; c.beginPath(); c.moveTo(x, y + s * .35);
    c.bezierCurveTo(x - s * .9, y - s * .2, x - s * .35, y - s * .85, x, y - s * .3);
    c.bezierCurveTo(x + s * .35, y - s * .85, x + s * .9, y - s * .2, x, y + s * .35); c.fill();
  }
  function ballPic(c, x, y, r) {
    c.fillStyle = '#fafafa'; c.beginPath(); c.arc(x, y, r, 0, PI * 2); c.fill();
    c.strokeStyle = '#17171b'; c.lineWidth = r * .08; c.stroke();
    c.fillStyle = '#17171b'; c.beginPath();
    for (var i = 0; i < 5; i++) { var a = -PI / 2 + i * PI * 2 / 5; var px = x + Math.cos(a) * r * .32, py = y + Math.sin(a) * r * .32; if (i) c.lineTo(px, py); else c.moveTo(px, py); }
    c.closePath(); c.fill();
  }

  /* ================= hayvanlar ================= */
  var DOGS = {
    lab: { c1: '#d9a75a', c2: '#f0d6a2', ear: 'flop', tail: 'long', sc: 1 },
    terrier: { c1: '#f3efe4', c2: '#f3efe4', c3: '#9a6a3e', ear: 'up', tail: 'short', sc: .72, patch: 1 },
    husky: { c1: '#6f7782', c2: '#f3f1ea', ear: 'up', tail: 'curl', sc: 1.02 },
    spot: { c1: '#f5f3ee', c2: '#f5f3ee', c3: '#1d1d20', ear: 'flop', tail: 'long', sc: .95, spots: 1 },
    mutt: { c1: '#6b4a30', c2: '#d1a473', ear: 'flop', tail: 'long', sc: .9 },
    beagle: { c1: '#c27c3c', c2: '#f5f0e6', c3: '#2e2622', ear: 'flop', tail: 'long', sc: .8, saddle: 1 }
  };
  // köpek: o = { breed, pose: 'stand'|'sit'|'lie', col, collar, sc, y }; yüzü +z
  function dog(k, par, x, z, yaw, o) {
    var T = k.T, P = k.P, bn = DOGS[o.breed] ? o.breed : 'lab', br = DOGS[bn], pose = o.pose || 'stand';
    var c1 = o.col || br.c1, c2 = o.col && !br.c3 ? dk(o.col, 1.45) : br.c2, c3 = br.c3 || dk(c1, .72), cl = o.collar || '#d8423a';
    var gg = new T.Group(); gg.position.set(x, o.y || 0, z); gg.rotation.y = yaw || 0; gg.scale.setScalar((o.sc || 1) * br.sc); par.add(gg);
    var key = 'g_dg' + bn + pose + c1 + cl;
    var hp = new T.Group(), tp = new T.Group();
    var body = k.mm(gg, key + 'B', k.vc(.85), function () {
      var a = [];
      if (pose === 'stand') {
        [[-.085, .16], [.085, .16], [-.085, -.16], [.085, -.16]].forEach(function (q) { a.push(P.cy(.042, .036, .3, q[0], 0, q[1], c1, 8)); a.push(ell(k, .045, q[0], .025, q[1] + .02, c2, 1, .6, 1.3)); });
        a.push(ell(k, .2, 0, .4, 0, c1, .78, .72, 1.4)); a.push(ell(k, .17, 0, .35, .02, c2, .7, .6, 1.2));
        a.push(ell(k, .13, 0, .43, .17, c2, 1, 1.05, .9)); a.push(ell(k, .1, 0, .52, .22, c1, 1, 1.2, 1));
        a.push(P.tor(.08, .018, 0, .53, .235, cl, [PI / 2 - .45, 0, 0]));
        if (br.saddle) a.push(ell(k, .19, 0, .45, -.04, c3, .74, .5, 1.1));
        if (br.patch) a.push(ell(k, .1, .05, .5, -.1, c3, .9, .5, 1.1));
        if (br.spots) { var r = rng(11); for (var i = 0; i < 14; i++) { var zz = -.22 + r() * .4, f = Math.sqrt(Math.max(0, 1 - (zz / .28) * (zz / .28))), an = -.2 + r() * (PI + .4); a.push(ell(k, .03, Math.cos(an) * .155 * f, .4 + Math.sin(an) * .143 * f, zz, c3, 1, 1, 1)); } }
        hp.position.set(0, .6, .26); tp.position.set(0, .47, -.27);
      } else if (pose === 'sit') {
        [-.08, .08].forEach(function (lx) { a.push(P.cy(.04, .034, .34, lx, 0, .12, c1, 8)); a.push(ell(k, .045, lx, .025, .145, c2, 1, .6, 1.3)); });
        [-.095, .095].forEach(function (lx) { a.push(ell(k, .11, lx, .12, -.1, c1, .8, 1, 1.2)); a.push(ell(k, .045, lx, .025, .03, c2, 1, .6, 1.4)); });
        a.push(ell(k, .19, 0, .3, -.04, c1, .8, .75, 1.25, -.9)); a.push(ell(k, .13, 0, .42, .1, c2, 1, 1.15, .85));
        a.push(ell(k, .1, 0, .53, .12, c1, 1, 1.2, 1)); a.push(P.tor(.08, .018, 0, .55, .13, cl, [PI / 2 - .2, 0, 0]));
        if (br.saddle) a.push(ell(k, .17, 0, .35, -.1, c3, .72, .7, .7, -.9));
        if (br.patch) a.push(ell(k, .09, .05, .38, -.12, c3, .9, .9, .6));
        if (br.spots) { var r2 = rng(7); for (var j = 0; j < 10; j++) a.push(ell(k, .028, (r2() - .5) * .25, .2 + r2() * .25, -.12 + r2() * .1, c3, 1, 1, .6)); }
        hp.position.set(0, .62, .15); tp.position.set(0, .06, -.24);
      } else {
        [-.08, .08].forEach(function (lx) { a.push(P.rb(.07, .06, .22, .03, lx, 0, .25, c1)); a.push(ell(k, .045, lx, .03, .37, c2, 1, .65, 1.2)); });
        [-.12, .12].forEach(function (lx) { a.push(ell(k, .09, lx, .1, -.16, c1, .7, .8, 1.3)); });
        a.push(ell(k, .2, 0, .17, -.02, c1, .85, .6, 1.45)); a.push(ell(k, .12, 0, .2, .16, c2, 1, .9, .9));
        a.push(P.tor(.075, .017, 0, .27, .22, cl, [PI / 2 - .9, 0, 0]));
        if (br.saddle) a.push(ell(k, .18, 0, .23, -.05, c3, .78, .45, 1.1));
        if (br.patch) a.push(ell(k, .1, .06, .24, -.12, c3, .85, .5, 1));
        if (br.spots) { var r3 = rng(5); for (var m = 0; m < 10; m++) { var z3 = -.22 + r3() * .38, an3 = .2 + r3() * (PI - .4); a.push(ell(k, .03, Math.cos(an3) * .16, .17 + Math.sin(an3) * .115, z3, c3, 1, 1, 1)); } }
        hp.position.set(0, .3, .3); tp.position.set(0, .1, -.3);
      }
      return a;
    });
    gg.add(hp); gg.add(tp);
    k.mm(hp, key + 'H', k.vc(.8), function () {
      var a = [ell(k, .12, 0, .05, .04, c1, 1, .95, 1.05), ell(k, .07, 0, 0, .15, c2, .95, .78, 1.25), P.sp(.028, 0, .03, .235, '#1b1716', 8),
        P.sp(.02, -.052, .09, .135, '#141212', 8), P.sp(.02, .052, .09, .135, '#141212', 8), P.sp(.007, -.046, .097, .152, '#ffffff', 5), P.sp(.007, .058, .097, .152, '#ffffff', 5),
        P.box(.04, .008, .055, 0, -.045, .17, '#e66a7a', [.35, 0, 0])];
      if (bn === 'husky') { a.push(ell(k, .06, 0, .06, .1, c2, 1.2, .9, .9)); a.push(P.sp(.03, -.05, .14, .11, c2, 8)); a.push(P.sp(.03, .05, .14, .11, c2, 8)); }
      if (br.patch) a.push(ell(k, .05, .05, .09, .1, c3, 1, 1, .6));
      if (br.spots) { a.push(P.sp(.02, -.08, .1, .02, c3, 6)); a.push(P.sp(.018, .06, .14, -.02, c3, 6)); }
      if (br.saddle) a.push(ell(k, .06, 0, .13, .06, c2, .6, .5, 1.4));
      if (br.ear === 'flop') {
        var ec = br.saddle ? dk(c1, .8) : br.spots ? c3 : dk(c1, .82);
        a.push(P.rb(.055, .14, .035, .016, -.115, -.05, .02, ec, [0, 0, -.3])); a.push(P.rb(.055, .14, .035, .016, .115, -.05, .02, ec, [0, 0, .3]));
      } else {
        var eu = br.patch ? c3 : c1;
        a.push(P.cy(0, .045, .11, -.065, .12, .0, eu, 4, [0, 0, .25])); a.push(P.cy(0, .045, .11, .065, .12, .0, eu, 4, [0, 0, -.25]));
        a.push(P.cy(0, .025, .07, -.062, .13, .012, '#e8a8a8', 4, [0, 0, .25])); a.push(P.cy(0, .025, .07, .062, .13, .012, '#e8a8a8', 4, [0, 0, -.25]));
      }
      return a;
    });
    k.mm(tp, key + 'T', k.vc(.85), function () {
      var tc = br.spots ? c1 : br.saddle ? c2 : c1;
      if (pose !== 'stand') return [P.tube([0, 0, 0], [.07, .0, -.2], .028, tc, 6, .018), P.sp(.02, .07, 0, -.2, tc, 6)];
      if (br.tail === 'curl') return [P.tor(.065, .028, 0, .06, -.03, c1, [0, PI / 2, 0], PI * 1.5, 10), P.sp(.03, 0, .125, -.03, c2, 8)];
      if (br.tail === 'short') return [P.tube([0, 0, 0], [0, .09, -.05], .028, tc, 6, .02), P.sp(.022, 0, .09, -.05, tc, 6)];
      return [P.tube([0, 0, 0], [0, .1, -.12], .03, tc, 6, .022), P.tube([0, .1, -.12], [0, .16, -.2], .022, tc, 6, .014), P.sp(.015, 0, .16, -.2, br.saddle ? '#f5f0e6' : tc, 6)];
    });
    var ph = (x * 7.3 + z * 3.1 + (o.ph || 0)) % 6.28, amp = pose === 'stand' ? .6 : pose === 'sit' ? .45 : .22, fq = pose === 'stand' ? 9 : pose === 'sit' ? 6.5 : 2.5;
    var ha = pose === 'lie' ? .15 : .35;
    body.onBeforeRender = function () {
      var t = now();
      tp.rotation.y = Math.sin(t * fq + ph) * amp * (.7 + .3 * Math.sin(t * .5 + ph));
      hp.rotation.y = Math.sin(t * .55 + ph) * ha; hp.rotation.x = Math.sin(t * 1.1 + ph * 2) * .06;
    };
    return gg;
  }
  var CATS = {
    tabby: { c1: '#e0913a', c2: '#f6e6cc', st: '#b4652a', eye: '#9ccf4a' }, grey: { c1: '#8d9096', c2: '#d9dadc', st: '#6b6e74', eye: '#e8c23a' },
    black: { c1: '#26262b', c2: '#26262b', eye: '#e8c23a' }, white: { c1: '#f4f1ea', c2: '#f4f1ea', eye: '#6fb6e8' },
    tux: { c1: '#232327', c2: '#f4f1ea', eye: '#9ccf4a' }, calico: { c1: '#f4f1ea', c2: '#f4f1ea', p1: '#e0913a', p2: '#2a2a2e', eye: '#e8c23a' }
  };
  // kedi: o = { pat, pose: 'sit'|'loaf'|'curl' }; yüzü +z
  function cat(k, par, x, y, z, yaw, o) {
    var T = k.T, P = k.P, pn = CATS[o.pat] ? o.pat : 'tabby', ct = CATS[pn], pose = o.pose || 'sit', c1 = ct.c1, c2 = ct.c2;
    var gg = new T.Group(); gg.position.set(x, y, z); gg.rotation.y = yaw || 0; gg.scale.setScalar(o.sc || 1); par.add(gg);
    var key = 'g_ct' + pn + pose, hp = new T.Group(), tp = new T.Group();
    var body = k.mm(gg, key + 'B', k.vc(.9), function () {
      var a = [];
      if (pose === 'sit') {
        [-.05, .05].forEach(function (lx) { a.push(ell(k, .07, lx, .06, -.05, c1, .8, 1, 1.2)); a.push(P.cy(.018, .016, .15, lx * .65, 0, .06, c1, 6)); a.push(ell(k, .022, lx * .65, .01, .075, c2, 1, .6, 1.3)); });
        a.push(ell(k, .09, 0, .13, -.02, c1, .85, 1.3, 1, .25)); a.push(ell(k, .055, 0, .15, .045, c2, 1, 1.3, .8));
        if (ct.st) for (var i = 0; i < 3; i++) a.push(ell(k, .05, 0, .1 + i * .045, -.07, ct.st, 1.4, .18, .9, .25));
        if (ct.p1) { a.push(ell(k, .05, .04, .16, -.05, ct.p1, 1, 1, 1)); a.push(ell(k, .045, -.05, .08, -.06, ct.p2, 1, 1, 1)); }
        hp.position.set(0, .27, .04); tp.position.set(0, .02, -.1);
      } else if (pose === 'loaf') {
        a.push(ell(k, .11, 0, .085, 0, c1, .95, .72, 1.35)); a.push(ell(k, .06, 0, .075, .11, c2, 1.1, .8, .6));
        a.push(ell(k, .02, -.03, .012, .16, c2, 1, .6, 1.2)); a.push(ell(k, .02, .03, .012, .16, c2, 1, .6, 1.2));
        if (ct.st) for (var j = 0; j < 4; j++) a.push(ell(k, .06, 0, .13, -.1 + j * .055, ct.st, 1.6, .2, .3));
        if (ct.p1) { a.push(ell(k, .06, .05, .12, -.04, ct.p1, 1, .6, 1.2)); a.push(ell(k, .05, -.05, .12, .06, ct.p2, 1, .6, 1)); }
        hp.position.set(0, .17, .12); tp.position.set(.04, .02, -.13);
      } else {
        a.push(P.tor(.075, .055, 0, .055, 0, c1, [PI / 2, 0, .4], PI * 1.75, 14));
        if (ct.st) a.push(P.tor(.075, .057, 0, .057, 0, ct.st, [PI / 2, 0, 1.3], PI * .3, 6));
        if (ct.p1) { a.push(ell(k, .05, -.06, .08, -.04, ct.p1, 1, .6, 1)); a.push(ell(k, .045, .05, .08, -.06, ct.p2, 1, .6, 1)); }
        hp.position.set(.07, .07, .05); tp.position.set(-.06, .03, .07);
      }
      return a;
    });
    gg.add(hp); gg.add(tp);
    var sleep = pose === 'curl';
    k.mm(hp, key + 'H', k.vc(.85), function () {
      var a = [ell(k, .068, 0, 0, 0, c1, 1.15, .95, 1), ell(k, .036, 0, -.025, .052, c2, 1.25, .75, .7), P.sp(.009, 0, -.006, .072, '#e48a9a', 6),
        P.cy(0, .032, .06, -.042, .035, -.005, c1, 3, [0, 0, .2]), P.cy(0, .032, .06, .042, .035, -.005, c1, 3, [0, 0, -.2]),
        P.cy(0, .018, .04, -.04, .04, .006, '#e8a0a8', 3, [0, 0, .2]), P.cy(0, .018, .04, .04, .04, .006, '#e8a0a8', 3, [0, 0, -.2])];
      if (sleep) { a.push(P.box(.026, .004, .004, -.03, .012, .062, '#1d1d20', [0, 0, .25])); a.push(P.box(.026, .004, .004, .03, .012, .062, '#1d1d20', [0, 0, -.25])); }
      else { a.push(ell(k, .016, -.03, .015, .055, ct.eye, 1, 1, .6)); a.push(ell(k, .016, .03, .015, .055, ct.eye, 1, 1, .6)); a.push(ell(k, .009, -.03, .015, .064, '#111111', .45, 1, .5)); a.push(ell(k, .009, .03, .015, .064, '#111111', .45, 1, .5)); }
      if (ct.st) { a.push(ell(k, .03, 0, .05, .0, ct.st, .3, .3, 1.2)); a.push(ell(k, .03, -.03, .05, 0, ct.st, .25, .3, 1)); a.push(ell(k, .03, .03, .05, 0, ct.st, .25, .3, 1)); }
      if (ct.p1) { a.push(ell(k, .04, -.035, .02, .01, ct.p1, 1, 1, .9)); a.push(P.cy(0, .033, .062, .042, .035, -.004, ct.p2, 3, [0, 0, -.2])); }
      if (pn === 'tux') a.push(ell(k, .03, 0, -.04, .045, c2, 1.2, .6, .6));
      for (var s = -1; s <= 1; s += 2) for (var w = 0; w < 2; w++) a.push(P.box(.07, .002, .002, s * .06, -.02 + w * .012, .055, '#f4f4f0', [0, 0, s * (w ? .15 : -.1)]));
      return a;
    });
    k.mm(tp, key + 'T', k.vc(.9), function () {
      var tc = ct.st || ct.p2 || c1;
      if (pose === 'sit') return [P.tube([0, 0, 0], [.09, .005, -.03], .017, c1, 6, .016), P.tube([.09, .005, -.03], [.12, .01, .07], .016, c1, 6, .013), P.sp(.014, .12, .01, .07, tc, 6)];
      if (pose === 'loaf') return [P.tube([0, 0, 0], [.08, 0, .04], .017, c1, 6, .015), P.tube([.08, 0, .04], [.08, .005, .14], .015, c1, 6, .012), P.sp(.013, .08, .005, .14, tc, 6)];
      return [P.tube([0, 0, 0], [.04, .01, .07], .02, c1, 6, .016), P.sp(.016, .04, .01, .07, tc, 6)];
    });
    var ph = (x * 5.1 + z * 2.7 + y * 3.3) % 6.28;
    body.onBeforeRender = function () {
      var t = now();
      tp.rotation.y = Math.sin(t * (sleep ? .6 : 1.6) + ph) * (sleep ? .08 : .35);
      hp.rotation.y = sleep ? 0 : Math.sin(t * .4 + ph) * .35; hp.rotation.z = sleep ? 0 : Math.sin(t * .23 + ph) * .1;
    };
    return gg;
  }

  var SIZES = {
    // barınak
    g_kennel: [2, 2], g_food: [2, 1], g_glass: [4, 1], g_catdoor: [1, 1], g_cattree: [1, 1], g_catwall: [2, 1], g_cushion: [1, 1], g_cat: [1, 1], g_catbed: [1, 1],
    g_dog: [1, 1], g_turf: [5, 6], g_fence: [6, 1], g_fence4: [4, 1], g_gate: [1, 1], g_doghouse: [1, 1], g_agility: [2, 1], g_leash: [1, 1], g_wash: [2, 1],
    g_vettable: [2, 1], g_vetcab: [2, 1], g_rdesk: [2, 2], g_puppen: [2, 2], g_adopt: [2, 1], g_plant: [1, 1],
    // futbol okulu
    g_kgoal: [3, 1], g_mgoal: [2, 1], g_slalom: [1, 5], g_ballbag: [1, 1], g_bleach: [3, 1], g_hut: [4, 2], g_stable: [2, 1], g_cere: [4, 2], g_ssign: [1, 1],
    g_bibs: [1, 1], g_tree: [1, 1], g_kbench: [2, 1]
  };
  var M = {};

  /* ================= hayvan barınağı ================= */
  /* g_kennel 2x2: köpek bölmesi (beton zemin, alçak duvarlar + tel örgü, ön kapı aralık), yükseltilmiş yatak, kaplar, oyuncak, isim levhası.
     İçinde bir köpek: o.kind = poz (stand/sit/lie), o.style = cins, o.col = tasma rengi; o.wide olursa arka duvar yok */
  var KNAMES = { lab: 'KARAMEL', terrier: 'BONCUK', husky: 'PAŞA', spot: 'BENEK', mutt: 'ZEYTİN', beagle: 'FINDIK' };
  M.g_kennel = function (k, g, W, D, o) {
    var T = k.T, P = k.P, br = DOGS[o.style] ? o.style : 'lab', h0 = .85, h1 = 1.75;
    k.mm(g, 'g_knFloor', k.mat('#aeb2ad', .85), function () { return [P.box(1.94, .03, 1.94, 0, 0, 0), P.box(1.94, .02, .12, 0, .03, .88)]; });
    k.mm(g, 'g_knWall', k.mat('#ece6d6', .8), function () { return [P.box(.08, h0, 1.9, -.93, 0, 0), P.box(.08, h0, 1.9, .93, 0, 0), P.box(1.9, h0, .08, 0, 0, -.93)]; });
    k.mm(g, 'g_knCap', k.mat('#e0a24a', .6), function () { return [P.box(.1, .05, 1.94, -.93, h0, 0), P.box(.1, .05, 1.94, .93, h0, 0), P.box(1.94, .05, .1, 0, h0, -.93)]; });
    var gx = .32;
    k.mm(g, 'g_knFrame', k.mat('#8c939b', .35, .7), function () {
      var a = [];
      [[-.95, .95], [.95, .95], [-.95, -.95], [.95, -.95], [gx, .95]].forEach(function (q) { a.push(P.cy(.028, .028, h1, q[0], 0, q[1], '#fff', 8)); });
      a.push(P.tube([-.95, h1, .95], [.95, h1, .95], .022, '#fff', 6)); a.push(P.tube([-.95, h1, -.95], [-.95, h1, .95], .022, '#fff', 6)); a.push(P.tube([.95, h1, -.95], [.95, h1, .95], .022, '#fff', 6));
      a.push(P.tube([-.95, .05, .95], [gx, .05, .95], .018, '#fff', 6));
      // kapı (az aralık)
      var ex = gx + Math.cos(.35) * .6, ez = .95 + Math.sin(.35) * .6;
      a.push(P.tube([gx + .03, .08, .97], [ex, .08, ez], .018, '#fff', 6)); a.push(P.tube([gx + .03, 1.6, .97], [ex, 1.6, ez], .018, '#fff', 6)); a.push(P.tube([ex, .08, ez], [ex, 1.6, ez], .018, '#fff', 6));
      a.push(P.box(.08, .05, .04, ex - .03, .95, ez, '#fff', [0, -.35, 0]));
      return a;
    });
    var ex2 = gx + Math.cos(.35) * .6, ez2 = .95 + Math.sin(.35) * .6;
    k.add(g, quads(T, 'g_knChain', [
      [[-.95, .05, .95], [gx, .05, .95], [gx, h1, .95], [-.95, h1, .95]],
      [[-.95, h0 + .05, -.95], [-.95, h0 + .05, .95], [-.95, h1, .95], [-.95, h1, -.95]],
      [[.95, h0 + .05, .95], [.95, h0 + .05, -.95], [.95, h1, -.95], [.95, h1, .95]],
      [[gx + .03, .08, .97], [ex2, .08, ez2], [ex2, 1.6, ez2], [gx + .03, 1.6, .97]]], 6), '#fff', { mat: chainMat(k) });
    // yükseltilmiş yatak, battaniye, kaplar, oyuncak
    var bc = br === 'husky' ? '#3a7ab5' : br === 'terrier' ? '#d9577a' : br === 'spot' ? '#4caf6a' : '#c8742a';
    k.mm(g, 'g_knCot', k.mat('#5a6068', .4, .6), function () { return [P.box(1.0, .04, .04, .1, .2, -.38), P.box(1.0, .04, .04, .1, .2, -.86), P.box(.04, .04, .5, -.38, .2, -.62), P.box(.04, .04, .5, .58, .2, -.62), P.box(.04, .2, .04, -.38, 0, -.4), P.box(.04, .2, .04, .58, 0, -.4), P.box(.04, .2, .04, -.38, 0, -.84), P.box(.04, .2, .04, .58, 0, -.84)]; });
    k.mm(g, 'g_knBed' + bc, k.mat(bc, .9), function () { return [P.rb(.98, .04, .48, .015, .1, .22, -.62), P.rb(.5, .05, .36, .02, .28, .25, -.6, '#fff', [0, .2, 0])]; });
    k.mm(g, 'g_knBowl', k.mat('#c9ced4', .25, .85), function () { return [P.cy(.09, .07, .06, .55, .03, .55, '#fff', 14), P.cy(.09, .07, .06, .75, .03, .5, '#fff', 14)]; });
    k.mm(g, 'g_knBits', k.vc(.6), function () {
      return [P.cy(.072, .072, .005, .55, .085, .55, '#8a5a32', 12), P.cy(.072, .072, .005, .75, .085, .5, '#7fc0e0', 12),
        P.tube([-.6, .03, .55], [-.3, .03, .62], .025, '#e6d2a8', 6), P.sp(.04, -.6, .03, .55, '#e6d2a8', 6), P.sp(.04, -.3, .03, .62, '#e6d2a8', 6),
        P.sp(.05, .3, .05, .2, '#d6e84a', 10)];
    });
    var nm = KNAMES[br] || 'DOST';
    pic(k, g, 'g_knName' + br, .42, .16, 192, 72, function (c, w, h) {
      c.fillStyle = '#f7f1e2'; c.fillRect(0, 0, w, h); c.strokeStyle = '#e0a24a'; c.lineWidth = 6; c.strokeRect(3, 3, w - 6, h - 6);
      paw(c, 26, 38, 26, '#e0a24a'); c.fillStyle = '#3a2a1e'; c.font = 'bold 30px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(nm, 110, 38);
    }, -.45, 1.3, .965, 0);
    dog(k, g, -.25, -.05, .35, { breed: br, pose: o.kind || 'sit', collar: o.col || '#d8423a' });
  };

  /* g_food 2x1: mama dolabı (açık raflar: mama çuvalları, konserveler, kap yığını), üstte pati tabelası, yanında mama kovası ve kepçe */
  M.g_food = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'g_fdCab', k.mat('#f2efe6', .55), function () {
      return [P.box(1.7, .05, .45, 0, 0, -.22), P.box(.04, 1.9, .45, -.85, 0, -.22), P.box(.04, 1.9, .45, .85, 0, -.22), P.box(1.74, .04, .47, 0, 1.9, -.22), P.box(1.7, 1.9, .02, 0, 0, -.44),
        P.box(1.7, .03, .44, 0, .62, -.22), P.box(1.7, .03, .44, 0, 1.24, -.22), P.box(.03, 1.9, .44, 0, 0, -.22)];
    });
    k.mm(g, 'g_fdSacks', k.vc(.85), function () {
      var a = [], cols = ['#c8322b', '#2f6fb5', '#2fae6b', '#e8b83a'];
      for (var i = 0; i < 3; i++) { a.push(P.rb(.36, .5, .26, .05, -.62 + i * .27, .06, -.24, cols[i], [0, (i - 1) * .15, 0])); a.push(P.box(.2, .14, .005, -.62 + i * .27, .25, -.105, '#f4f1ea', [0, (i - 1) * .15, 0])); }
      a.push(P.rb(.5, .32, .3, .05, .4, .06, -.22, cols[3], [0, .1, .1])); a.push(P.rb(.5, .24, .3, .05, .42, .38, -.24, cols[1], [0, -.1, 0]));
      for (var c = 0; c < 6; c++) for (var r = 0; r < 2; r++) a.push(P.cy(.05, .05, .1, -.75 + c * .12, .655 + r * .1, -.2, r ? '#e0a24a' : '#c9ced4', 10));
      for (var s = 0; s < 5; s++) a.push(P.cy(.12 - s * .005, .09, .05, .35 + (s % 2) * .01, .655 + s * .03, -.22, '#c9ced4', 12));
      a.push(P.rb(.3, .3, .22, .03, .62, .655, -.24, '#2fae6b')); a.push(P.rb(.3, .3, .22, .03, -.5, 1.27, -.24, '#d9577a'));
      a.push(P.rb(.28, .22, .22, .03, -.18, 1.27, -.24, '#8a5ad0')); a.push(P.cy(.09, .09, .26, .3, 1.27, -.22, '#c8742a', 12)); a.push(P.cy(.09, .09, .26, .56, 1.27, -.22, '#c8742a', 12));
      // kova ve kepçe (önde)
      a.push(P.cy(.17, .14, .38, .62, 0, .22, '#2f6fb5', 16)); a.push(P.cy(.15, .15, .02, .62, .36, .22, '#8a5a32', 14)); a.push(P.tube([.62, .38, .22], [.7, .5, .3], .015, '#c9ced4', 6)); a.push(P.cy(.05, .045, .06, .7, .48, .3, '#c9ced4', 10));
      a.push(P.cy(.14, .12, .3, -.62, 0, .22, '#e8b83a', 14));
      return a;
    });
    pic(k, g, 'g_fdSign', .9, .3, 300, 100, function (c, w, h) {
      c.fillStyle = '#e0a24a'; c.fillRect(0, 0, w, h); paw(c, 60, 52, 46, '#ffffff'); heart(c, 150, 58, 46, '#ffffff'); paw(c, 240, 52, 46, '#ffffff');
    }, 0, 2.12, -.43, 0);
  };

  /* g_glass 4x1: kedi odası cam bölmesi (alüminyum çerçeve, cam, alt pervaz), pati çıkartmaları; cam z=0 düzleminde */
  M.g_glass = function (k, g, W, D, o) {
    var P = k.P, hw = 1.98, h = 2.2;
    k.mm(g, 'g_glFrame', k.mat('#d9dde1', .35, .6), function () {
      var a = [P.box(3.96, .3, .08, 0, 0, 0), P.box(3.96, .05, .08, 0, h - .05, 0)];
      for (var i = 0; i <= 4; i++) a.push(P.box(.05, h, .08, -hw + i * .99, 0, 0));
      a.push(P.box(3.96, .03, .08, 0, 1.1, 0));
      return a;
    });
    var gl = k.add(g, new k.T.BoxGeometry(3.94, h - .35, .02), '#fff', { mat: k.glass() }, 0, .3 + (h - .35) / 2, 0); gl.renderOrder = 2; noShadow(gl);
    for (var j = 0; j < 3; j++) {
      pic(k, g, 'g_glPaw', .26, .26, 96, 96, function (c, w, h2) { c.clearRect(0, 0, w, h2); paw(c, 48, 52, 40, '#e0913a'); }, -1.4 + j * 1.3, .75 + (j % 2) * .25, .016, 0, { alpha: 1 });
    }
    pic(k, g, 'g_glCat', .5, .36, 160, 116, function (c, w, h2) {
      c.clearRect(0, 0, w, h2); c.fillStyle = '#2a2a2e';
      c.beginPath(); c.ellipse(80, 78, 34, 30, 0, 0, PI * 2); c.fill(); c.beginPath(); c.arc(80, 40, 24, 0, PI * 2); c.fill();
      c.beginPath(); c.moveTo(60, 30); c.lineTo(62, 4); c.lineTo(76, 20); c.fill(); c.beginPath(); c.moveTo(100, 30); c.lineTo(98, 4); c.lineTo(84, 20); c.fill();
      c.strokeStyle = '#2a2a2e'; c.lineWidth = 9; c.beginPath(); c.moveTo(112, 96); c.quadraticCurveTo(150, 96, 140, 60); c.stroke();
      heart(c, 80, 84, 22, '#e86a8a');
    }, .5, 1.55, .016, 0, { alpha: 1 });
  };
  /* g_catdoor 1x1 (yürünür): açık cam kapı, üstünde kedi tabelası */
  M.g_catdoor = function (k, g, W, D, o) {
    var P = k.P, h = 2.2;
    k.mm(g, 'g_cdFrame', k.mat('#d9dde1', .35, .6), function () { return [P.box(.06, h, .1, -.47, 0, 0), P.box(.06, h, .1, .47, 0, 0), P.box(1.0, .2, .1, 0, h - .2, 0)]; });
    var dg = new k.T.Group(); dg.position.set(.44, 0, .02); dg.rotation.y = -1.25; g.add(dg);
    k.mm(dg, 'g_cdDoor', k.mat('#d9dde1', .35, .6), function () { return [P.box(.04, 1.95, .05, -.02, .02, 0), P.box(.04, 1.95, .05, -.84, .02, 0), P.box(.86, .05, .05, -.43, .02, 0), P.box(.86, .05, .05, -.43, 1.92, 0), P.box(.04, .3, .04, -.78, .95, .05)]; });
    var gl = k.add(dg, new k.T.BoxGeometry(.78, 1.85, .015), '#fff', { mat: k.glass() }, -.43, 1.0, 0); gl.renderOrder = 2; noShadow(gl);
    pic(k, g, 'g_cdSign', .8, .17, 240, 52, function (c, w, h2) {
      c.fillStyle = '#e0913a'; c.fillRect(0, 0, w, h2); c.fillStyle = '#fff';
      for (var i = 0; i < 3; i++) paw(c, 50 + i * 70, 28, 22, '#fff');
    }, 0, h - .1, .052, 0);
  };
  /* g_cattree 1x1: kedi tırmalama ağacı (sisal direkler, peluş platformlar, yuva kutusu, sallanan oyuncak); üstünde kediler (o.kind 'b' farklı dizilim) */
  M.g_cattree = function (k, g, W, D, o) {
    var P = k.P, plush = o.col || '#c9b8a6', kb = o.kind === 'b';
    var sis = k.tmat('g_sisal', function () {
      var t = k.ctex('g_sisalT', 32, 64, function (c, w, h) { c.fillStyle = '#cbb38a'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(90,70,40,.35)'; c.lineWidth = 2; for (var y = 0; y < h; y += 5) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y + 2); c.stroke(); } });
      t.wrapS = t.wrapT = k.T.RepeatWrapping; t.repeat.set(1, 6);
      return new k.T.MeshStandardMaterial({ map: t, roughness: .95 });
    });
    k.mm(g, 'g_ctPosts', sis, function () { return [P.cy(.05, .05, 1.5, -.2, 0, -.2, '#fff', 12), P.cy(.05, .05, 1.0, .22, 0, .05, '#fff', 12), P.cy(.045, .045, .45, -.15, 1.5, -.15, '#fff', 12)]; });
    k.mm(g, 'g_ctPlush' + plush, k.mat(plush, .98), function () {
      return [P.rb(.8, .06, .8, .02, 0, 0, 0), P.rb(.5, .05, .42, .03, -.12, .55, -.15), P.rb(.44, .05, .4, .03, .18, 1.0, .05), P.rb(.48, .05, .48, .03, -.15, 1.5, -.15),
        P.cy(.2, .17, .08, -.15, 1.95, -.15, '#fff', 16), P.rb(.36, .3, .32, .04, .2, .06, .15)];
    });
    k.mm(g, 'g_ctHole', k.mat('#3a3028', .9), function () { return [P.cy(.09, .09, .01, .2, .2, .315, '#fff', 14, [PI / 2, 0, 0])]; });
    k.mm(g, 'g_ctToy', k.vc(.6), function () { return [P.tube([.36, 1.0, .2], [.36, .75, .2], .004, '#f4f4f0', 4), P.sp(.04, .36, .73, .2, '#e86a8a', 8), P.box(.01, .06, .02, .36, .66, .2, '#f2d24b')]; });
    if (kb) { cat(k, g, .18, 1.03, .05, .4, { pat: 'black', pose: 'loaf' }); cat(k, g, -.15, 1.99, -.15, .6, { pat: 'white', pose: 'curl' }); }
    else { cat(k, g, -.15, 1.53, -.12, .5, { pat: 'grey', pose: 'sit' }); cat(k, g, -.12, .58, -.12, .8, { pat: 'calico', pose: 'loaf' }); }
  };
  /* g_catwall 2x1: duvara monte kedi basamakları, hamak (içinde kedi), köprü ve tırmalama tahtası */
  M.g_catwall = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'g_cwWood', k.wood('#c9a06a', .6), function () {
      return [P.box(.4, .04, .3, -.65, .5, -.32), P.box(.4, .04, .3, -.15, .95, -.32), P.box(.4, .04, .3, .4, 1.4, -.32), P.box(.5, .04, .3, .5, 1.85, -.32),
        P.box(.04, .16, .3, -.65, .34, -.32), P.box(.04, .16, .3, -.15, .79, -.32), P.box(.04, .16, .3, .4, 1.24, -.32), P.box(.04, .16, .3, .5, 1.69, -.32),
        P.box(.25, .55, .03, -.75, .05, -.46)];
    });
    k.mm(g, 'g_cwCloth', k.mat('#7a9aa8', .95), function () { return [P.cy(.18, .12, .1, .4, 1.45, -.3, '#fff', 14)]; });
    k.mm(g, 'g_cwSisal', k.mat('#cbb38a', .95), function () { return [P.box(.22, .5, .02, -.75, .07, -.44)]; });
    cat(k, g, .4, 1.5, -.3, .5, { pat: 'tabby', pose: 'curl' });
    cat(k, g, -.15, .99, -.3, .3, { pat: 'tux', pose: 'sit', sc: .95 });
  };
  /* g_cushion 1x1: kedi odasında yer minderi (oturan oyuncu için), yanında oyuncak çubuğu ve top */
  M.g_cushion = function (k, g, W, D, o) {
    var P = k.P, col = o.col || '#d9577a';
    k.mm(g, 'g_cuRug', k.mat('#e9dcc4', .98), function () { return [P.cy(.46, .46, .02, 0, 0, 0, '#fff', 24)]; });
    k.mm(g, 'g_cuPad' + col, k.mat(col, .95), function () { return [P.rb(.5, .14, .5, .06, 0, .02, -.06)]; });
    k.mm(g, 'g_cuToys', k.vc(.6), function () { return [P.tube([.25, .03, .2], [.4, .35, -.1], .008, '#8a5a32', 4), P.sp(.03, .4, .35, -.1, '#9b5bff', 6), P.sp(.035, -.3, .035, .28, '#f2d24b', 8), P.sp(.03, .32, .03, .32, '#e86a8a', 8)]; });
    g.userData.seats = [[0, -.06, 0]]; g.userData.seatH = .17;
  };
  /* g_cat 1x1: yerde tek kedi (o.kind poz, o.style desen) ve küçük yatak / kap */
  M.g_cat = function (k, g, W, D, o) {
    var P = k.P;
    if (o.kind === 'curl') k.mm(g, 'g_caBed', k.vc(.95), function () { return [P.cy(.24, .2, .08, 0, 0, 0, '#8a6aa8', 18), P.cy(.2, .2, .03, 0, .05, 0, '#efe6f2', 18)]; });
    else k.mm(g, 'g_caBowl', k.vc(.4, .3), function () { return [P.cy(.06, .05, .04, .25, 0, .25, '#e86a8a', 12), P.cy(.05, .05, .004, .25, .04, .25, '#8a5a32', 12)]; });
    cat(k, g, 0, o.kind === 'curl' ? .08 : 0, 0, o.r0 || .4, { pat: o.style || 'tabby', pose: o.kind || 'sit' });
  };
  /* g_catbed 1x1: sepet kedi yatağı + mama kabı */
  M.g_catbed = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'g_cbBasket', k.wood('#b5875a', .8), function () { return [P.cy(.32, .28, .16, 0, 0, -.05, '#fff', 18)]; });
    k.mm(g, 'g_cbPad', k.mat('#e8d9c2', .98), function () { return [P.cy(.28, .28, .04, 0, .12, -.05, '#fff', 18)]; });
    cat(k, g, 0, .16, -.05, 1.2, { pat: 'grey', pose: 'curl' });
  };

  /* g_dog 1x1: serbest köpek (o.kind poz, o.style cins, o.col tasma) */
  M.g_dog = function (k, g, W, D, o) { dog(k, g, 0, 0, 0, { breed: o.style || 'lab', pose: o.kind || 'stand', collar: o.col || '#2f6fb5' }); };

  /* g_turf 5x6 (yürünür): köpek oyun avlusu, suni çim, beyaz kenar; oyuncaklar */
  M.g_turf = function (k, g, W, D, o) {
    var T = k.T, P = k.P;
    var tex = k.ctex('g_turfT', 128, 128, function (c, w, h) {
      c.fillStyle = '#5aa84a'; c.fillRect(0, 0, w, h);
      var r = rng(3); for (var i = 0; i < 2600; i++) { c.fillStyle = 'rgba(' + (r() < .5 ? '30,80,25' : '170,225,130') + ',' + (r() * .2).toFixed(3) + ')'; c.fillRect(r() * w, r() * h, 1.2, 2.5); }
    }, 5, 6);
    var m = k.add(g, new T.BoxGeometry(5, .03, 6), '#fff', { mat: k.texMat('g_turfM', tex, { roughness: .95 }) }, 0, .015, 0); m.castShadow = false;
    k.mm(g, 'g_tfEdge', k.mat('#f4f4ee', .6), function () { return [P.box(5, .035, .06, 0, 0, -2.97), P.box(5, .035, .06, 0, 0, 2.97), P.box(.06, .035, 6, -2.47, 0, 0), P.box(.06, .035, 6, 2.47, 0, 0)]; });
    k.mm(g, 'g_tfToys', k.vc(.6), function () {
      return [P.sp(.045, .6, .07, 1.3, '#d6e84a', 10), P.sp(.045, -1.2, .07, -.9, '#d6e84a', 10), P.cy(.12, .12, .02, -.6, .03, 1.9, '#e8432b', 16),
        P.tube([1.3, .06, -1.8], [1.6, .06, -1.6], .028, '#3a7ab5', 6), P.sp(.045, 1.3, .06, -1.8, '#3a7ab5', 6), P.sp(.045, 1.6, .06, -1.6, '#e8b83a', 6),
        P.cy(.16, .14, .07, -1.9, .03, 2.4, '#c9ced4', 14)];
    });
  };
  /* g_fence 6x1, g_fence4 4x1: avlu çiti (ahşap direkler, yeşil tel örgü), çizgi z=0 boyunca */
  function fence(k, g, n) {
    var T = k.T, P = k.P, hw = n / 2, h = 1.15;
    k.mm(g, 'g_fnPosts' + n, k.wood('#9a6a42', .7), function () {
      var a = [];
      for (var i = 0; i <= n; i++) a.push(P.box(.09, h + .1, .09, -hw + i, 0, 0));
      a.push(P.box(n, .06, .05, 0, h, 0)); a.push(P.box(n, .05, .04, 0, .08, 0));
      return a;
    });
    k.add(g, quads(T, 'g_fnNet' + n, [[[-hw, .1, 0], [hw, .1, 0], [hw, h, 0], [-hw, h, 0]]], 9), '#fff', { mat: chainMat(k, '#4a8a3a') });
  }
  M.g_fence = function (k, g, W, D, o) { fence(k, g, 6); };
  M.g_fence4 = function (k, g, W, D, o) { fence(k, g, 4); };
  /* g_gate 1x1 (yürünür): açık avlu kapısı (iki direk, içeri açılmış kanat) */
  M.g_gate = function (k, g, W, D, o) {
    var T = k.T, P = k.P;
    k.mm(g, 'g_gtPosts', k.wood('#9a6a42', .7), function () { return [P.box(.1, 1.3, .1, -.5, 0, 0), P.box(.1, 1.3, .1, .5, 0, 0)]; });
    var dg = new T.Group(); dg.position.set(-.46, 0, 0); dg.rotation.y = -1.45; g.add(dg);
    k.mm(dg, 'g_gtLeaf', k.wood('#b98a5a', .7), function () { return [P.box(.05, 1.0, .05, .02, .08, 0), P.box(.05, 1.0, .05, .88, .08, 0), P.box(.9, .05, .05, .45, 1.05, 0), P.box(.9, .05, .05, .45, .1, 0), P.tube([.04, .12, 0], [.86, 1.04, 0], .02, '#fff', 4)]; });
  };
  /* g_doghouse 1x1: ahşap köpek kulübesi (kırmızı çatı, kapı üstünde kemik levha), önünde yatan köpek kafası görünür */
  M.g_doghouse = function (k, g, W, D, o) {
    var T = k.T, P = k.P;
    k.mm(g, 'g_dhBody', k.wood('#d6a46a', .7), function () { return [P.box(.8, .62, .72, 0, 0, -.1)]; });
    k.mm(g, 'g_dhRoof', k.mat('#c8322b', .6), function () { return [P.box(.5, .04, .86, -.2, .72, -.1, '#fff', [0, 0, .6]), P.box(.5, .04, .86, .2, .72, -.1, '#fff', [0, 0, -.6])]; });
    k.add(g, quads(T, 'g_dhGable', [[[-.4, .62, .261], [.4, .62, .261], [0, .9, .261]], [[.4, .62, -.461], [-.4, .62, -.461], [0, .9, -.461]]], 1), '#d6a46a', { r: .7 });
    k.mm(g, 'g_dhDoor', k.mat('#2a2018', .95), function () { return [P.box(.34, .4, .01, 0, 0, .262), P.cy(.17, .17, .01, 0, .4, .262, '#fff', 14, [PI / 2, 0, 0])]; });
    k.mm(g, 'g_dhBone', k.vc(.6), function () { return [P.box(.2, .05, .01, 0, .7, .27, '#f4f1ea'), P.sp(.025, -.1, .71, .27, '#f4f1ea', 6), P.sp(.025, -.1, .74, .27, '#f4f1ea', 6), P.sp(.025, .1, .71, .27, '#f4f1ea', 6), P.sp(.025, .1, .74, .27, '#f4f1ea', 6)]; });
    dog(k, g, 0, .1, 0, { breed: 'mutt', pose: 'lie', collar: '#2fae6b', sc: .85 });
  };
  /* g_agility 2x1: köpek engel parkuru: çizgili atlama çubuğu ve tünel */
  M.g_agility = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'g_agPosts', k.vc(.5), function () {
      var a = [P.cy(.03, .03, .7, -.9, 0, 0, '#f4f4f0', 8), P.cy(.03, .03, .7, -.25, 0, 0, '#f4f4f0', 8), P.cy(.12, .12, .03, -.9, 0, 0, '#3a7ab5', 12), P.cy(.12, .12, .03, -.25, 0, 0, '#3a7ab5', 12)];
      for (var i = 0; i < 4; i++) a.push(P.tube([-.9 + i * .1625, .4, 0], [-.9 + (i + 1) * .1625, .4, 0], .02, i % 2 ? '#f4f4f0' : '#e8432b', 6));
      return a;
    });
    var tun = k.add(g, new k.T.CylinderGeometry(.3, .3, 1.0, 16, 1, true), '#e8b83a', { r: .7 }, .45, .3, 0); tun.rotation.z = PI / 2; tun.material = k.dbl('#e8b83a', .7);
    k.mm(g, 'g_agRings', k.mat('#2f6fb5', .5), function () { var a = []; for (var i = 0; i < 5; i++) a.push(P.tor(.305, .015, -.05 + i * .25, .3, 0, '#fff', [0, PI / 2, 0])); return a; });
  };
  /* g_leash 1x1: duvar askılığı (tasmalar, göğüs tasmaları), top sepeti, dışkı poşeti kutusu; arkası -z duvarda */
  M.g_leash = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'g_lsBoard', k.wood('#9a6a42', .6), function () { return [P.box(.86, .2, .04, 0, 1.45, -.46), P.box(.86, .04, .2, 0, 1.43, -.38)]; });
    k.mm(g, 'g_lsLeads', k.vc(.6), function () {
      var a = [], cols = ['#e8432b', '#2f6fb5', '#2fae6b', '#e8b83a', '#9b5bff'];
      for (var i = 0; i < 5; i++) {
        var x = -.34 + i * .17, c = cols[i];
        a.push(P.cy(.012, .012, .06, x, 1.48, -.42, '#c9ced4', 6, [PI / 2, 0, 0]));
        a.push(P.box(.025, .7 - (i % 2) * .15, .01, x - .03, .78 + (i % 2) * .15, -.39, c)); a.push(P.box(.025, .7 - (i % 2) * .15, .01, x + .03, .78 + (i % 2) * .15, -.39, c));
        if (i % 2) a.push(P.tor(.07, .014, x, .7, -.39, c, [0, 0, 0]));
      }
      a.push(P.rb(.36, .28, .3, .03, -.2, 0, -.25, '#7a5234')); for (var j = 0; j < 6; j++) a.push(P.sp(.04, -.3 + (j % 3) * .09, .3, -.3 + Math.floor(j / 3) * .09, '#d6e84a', 8));
      a.push(P.rb(.16, .26, .1, .02, .3, .9, -.43, '#2fae6b'));
      return a;
    });
  };
  /* g_wash 2x1: köpek yıkama küveti (paslanmaz, rampalı), duş başlığı, katlı havlular */
  M.g_wash = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'g_wsTub', k.mat('#c9ced4', .25, .85), function () {
      return [P.box(1.2, .06, .55, -.2, .55, -.15), P.box(1.2, .3, .04, -.2, .6, -.42), P.box(1.2, .3, .04, -.2, .6, .12), P.box(.04, .3, .55, -.8, .6, -.15), P.box(.04, .3, .55, .4, .6, -.15),
        P.box(.05, .55, .05, -.75, 0, -.38), P.box(.05, .55, .05, .35, 0, -.38), P.box(.05, .55, .05, -.75, 0, .08), P.box(.05, .55, .05, .35, 0, .08),
        P.box(.5, .04, .5, .68, .25, -.15, '#fff', [0, 0, .5])];
    });
    k.mm(g, 'g_wsBits', k.vc(.5, .3), function () {
      return [P.cy(.012, .012, .7, -.2, .9, -.44, '#c9ced4', 6), P.tube([-.2, 1.6, -.44], [-.2, 1.65, -.3], .015, '#c9ced4', 6), P.cy(.04, .05, .03, -.2, 1.6, -.28, '#c9ced4', 10),
        P.rb(.3, .06, .22, .02, .75, 0, .2, '#5fb8c9'), P.rb(.3, .06, .22, .02, .75, .06, .2, '#f4f1ea'), P.rb(.3, .06, .22, .02, .75, .12, .2, '#e86a8a'),
        P.cy(.035, .035, .16, -.65, .86, .05, '#2fae6b', 8), P.cy(.035, .035, .14, -.56, .86, .05, '#e8b83a', 8)];
    });
  };
  /* g_vettable 2x1: veteriner muayene masası (paslanmaz), üzerinde yatan köpek; muayene lambası, tartı, ilaç arabası */
  M.g_vettable = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'g_vtTable', k.mat('#d3d8dc', .2, .85), function () { return [P.box(1.1, .04, .6, -.15, .85, 0), P.cy(.05, .05, .85, -.15, 0, 0, '#fff', 10), P.cy(.25, .28, .04, -.15, 0, 0, '#fff', 18), P.box(1.1, .06, .02, -.15, .8, .3)]; });
    k.mm(g, 'g_vtMat', k.mat('#5fb8c9', .9), function () { return [P.rb(.9, .02, .5, .01, -.15, .89, 0)]; });
    k.mm(g, 'g_vtLamp', k.mat('#f4f4f2', .4, .3), function () { return [P.cy(.2, .22, .03, -.75, 0, -.35, '#fff', 14), P.cy(.018, .018, 1.7, -.75, 0, -.35, '#fff', 8), P.tube([-.75, 1.7, -.35], [-.3, 1.75, -.1], .016, '#fff', 6), P.cy(.1, .16, .1, -.3, 1.68, -.1, '#fff', 16)]; });
    noShadow(k.mm(g, 'g_vtBulb', k.emis('#fffbe8', '#fff3cc', 1.4), function () { return [P.cy(.13, .13, .01, -.3, 1.675, -.1, '#fff', 16)]; }));
    k.mm(g, 'g_vtCart', k.vc(.4, .3), function () {
      return [P.box(.4, .03, .35, .65, .75, -.05, '#c9ced4'), P.box(.4, .03, .35, .65, .35, -.05, '#c9ced4'), P.cy(.015, .015, .75, .47, .02, -.2, '#c9ced4', 6), P.cy(.015, .015, .75, .83, .02, -.2, '#c9ced4', 6), P.cy(.015, .015, .75, .47, .02, .1, '#c9ced4', 6), P.cy(.015, .015, .75, .83, .02, .1, '#c9ced4', 6),
        P.cy(.03, .03, .1, .55, .78, -.1, '#f4f4f0', 8), P.cy(.025, .025, .12, .63, .78, -.1, '#e8b83a', 8), P.cy(.03, .03, .08, .72, .78, -.02, '#5fb8c9', 8), P.box(.14, .03, .09, .73, .78, -.16, '#2fae6b'),
        P.tor(.06, .006, .6, .79, .06, '#1d1d20', [PI / 2, 0, 0]), P.cy(.012, .012, .02, .66, .78, .06, '#c9ced4', 8),
        P.rb(.3, .12, .2, .02, .65, .38, -.05, '#f4f4f0')];
    });
    k.mm(g, 'g_vtScale', k.vc(.5, .3), function () { return [P.box(.5, .05, .4, .55, 0, .3, '#5a6068'), P.box(.12, .02, .06, .55, .05, .48, '#9fe0a0')]; });
    dog(k, g, -.2, 0, PI / 2 - .2, { breed: 'beagle', pose: 'lie', collar: '#e8b83a', y: .9, sc: .9 });
  };
  /* g_vetcab 2x1: veteriner dolabı (cam kapaklı üst raf, ilaçlar), lavabo, artı işareti; arkası -z */
  M.g_vetcab = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'g_vcLow', k.mat('#f4f4f2', .5), function () {
      return [P.box(1.8, .85, .5, 0, 0, -.22), P.box(1.84, .04, .54, 0, .85, -.22),
        P.box(1.8, 1.0, .03, 0, 1.25, -.455), P.box(.04, 1.0, .3, -.88, 1.25, -.32), P.box(.04, 1.0, .3, .88, 1.25, -.32), P.box(1.8, .04, .3, 0, 2.23, -.32), P.box(1.8, .03, .3, 0, 1.25, -.32)];
    });
    k.mm(g, 'g_vcHandles', k.vc(.3, .6), function () { var a = []; for (var i = 0; i < 4; i++) a.push(P.box(.12, .02, .02, -.67 + i * .45, .7, .04, '#9aa0a6')); a.push(P.box(.8, .4, .3, -.4, .45, -.22, '#d9dde1')); return a; });
    k.mm(g, 'g_vcMeds', k.vc(.4, .1), function () {
      var a = [], cols = ['#e8432b', '#2f6fb5', '#f4f4f0', '#e8b83a', '#2fae6b', '#9b5bff'], r = rng(4);
      for (var s = 0; s < 2; s++) for (var i = 0; i < 9; i++) a.push(P.cy(.035, .035, .1 + r() * .08, -.8 + i * .18, 1.3 + s * .45, -.3, cols[(i + s) % 6], 8));
      a.push(P.box(1.8, .02, .28, 0, 1.72, -.32, '#d9dde1'));
      return a;
    });
    var gl = k.add(g, new k.T.BoxGeometry(1.76, .96, .02), '#fff', { mat: k.glass() }, 0, 1.73, -.16); gl.renderOrder = 2; noShadow(gl);
    k.mm(g, 'g_vcSink', k.mat('#c9ced4', .2, .85), function () { return [P.box(.42, .04, .32, .5, .82, -.2), P.tube([.5, .87, -.4], [.5, 1.08, -.4], .015, '#fff', 6), P.tube([.5, 1.08, -.4], [.5, 1.08, -.28], .015, '#fff', 6)]; });
    pic(k, g, 'g_vcCross', .34, .34, 96, 96, function (c, w, h) {
      c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h); c.fillStyle = '#2fae6b'; c.fillRect(34, 12, 28, 72); c.fillRect(12, 34, 72, 28); paw(c, 48, 52, 18, '#ffffff');
    }, -.6, 2.45, -.165, 0);
  };
  /* g_rdesk 2x2: barınak danışma ve sahiplenme masası: arkada görevli sandalyesi, önde iki ziyaretçi sandalyesi; tezgâhta ekran, formlar, bağış kumbarası */
  M.g_rdesk = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'g_rdBody', k.wood('#c9a06a', .55), function () { return [P.box(1.8, .74, .55, 0, 0, -.35), P.box(1.9, .04, .65, 0, .74, -.35)]; });
    k.mm(g, 'g_rdFront', k.mat('#e0a24a', .6), function () { return [P.box(1.8, .5, .02, 0, .12, -.07)]; });
    pic(k, g, 'g_rdLogo', .6, .4, 150, 100, function (c, w, h) { c.fillStyle = '#e0a24a'; c.fillRect(0, 0, w, h); heart(c, 75, 56, 62, '#ffffff'); paw(c, 75, 52, 30, '#e0a24a'); }, 0, .37, -.055, 0);
    k.mm(g, 'g_rdTop', k.vc(.4, .2), function () {
      return [P.box(.5, .3, .03, -.45, .78, -.5, '#1d1d20', [-.1, .25, 0]), P.box(.46, .26, .01, -.45, .8, -.482, '#5fb8c9', [-.1, .25, 0]), P.box(.06, .06, .06, -.45, .76, -.52, '#1d1d20'),
        P.box(.24, .005, .32, .15, .78, -.3, '#f4f4f0', [0, .2, 0]), P.box(.24, .005, .32, .2, .786, -.32, '#f4f4f0', [0, -.1, 0]), P.box(.14, .01, .012, .3, .79, -.25, '#2f6fb5', [0, .5, 0]),
        P.cy(.07, .07, .16, .7, .76, -.4, '#e6f4ff'), P.cy(.072, .072, .02, .7, .92, -.4, '#e0a24a'), P.box(.1, .005, .06, .7, .8, -.4, '#4caf6a', [0, .4, .2])];
    });
    var seats = [[-.4, -.85, 0, .47], [-.42, .42, PI, .47], [.42, .42, PI, .47]];
    k.mm(g, 'g_rdChairs', k.vc(.6, .2), function () {
      var a = [];
      seats.forEach(function (s, i) {
        var f = i ? 1 : -1, c = i ? '#3a7ab5' : '#1d1d20';
        a.push(P.rb(.42, .06, .42, .02, s[0], .41, s[1], c)); a.push(P.rb(.42, .4, .05, .02, s[0], .47, s[1] + f * .2, c));
        [[-.17, -.17], [.17, -.17], [-.17, .17], [.17, .17]].forEach(function (q) { a.push(P.box(.03, .41, .03, s[0] + q[0], 0, s[1] + q[1], '#5a6068')); });
      });
      return a;
    });
    g.userData.seats = seats; g.userData.seatH = .47;
  };
  /* g_puppen 2x2: yavru köpek parkı (sekizgen tel çit, battaniye, üç yavru, oyuncaklar), ön tarafta küçük tabela */
  M.g_puppen = function (k, g, W, D, o) {
    var T = k.T, P = k.P, R = .85, h = .6, pts = [];
    for (var i = 0; i < 8; i++) { var a0 = i * PI / 4 + PI / 8; pts.push([Math.cos(a0) * R, Math.sin(a0) * R]); }
    k.mm(g, 'g_ppFrame', k.mat('#5a6068', .35, .7), function () {
      var a = [];
      pts.forEach(function (p, i) { var q = pts[(i + 1) % 8]; a.push(P.cy(.018, .018, h, p[0], 0, p[1], '#fff', 6)); a.push(P.tube([p[0], h, p[1]], [q[0], h, q[1]], .014, '#fff', 5)); a.push(P.tube([p[0], .03, p[1]], [q[0], .03, q[1]], .012, '#fff', 5)); });
      return a;
    });
    var polys = pts.map(function (p, i) { var q = pts[(i + 1) % 8]; return [[p[0], .03, p[1]], [q[0], .03, q[1]], [q[0], h, q[1]], [p[0], h, p[1]]]; });
    k.add(g, quads(T, 'g_ppNet', polys, 10), '#fff', { mat: chainMat(k, '#8c939b') });
    k.mm(g, 'g_ppBlanket', k.vc(.95), function () { return [P.cy(.78, .78, .02, 0, 0, 0, '#f2d6a8', 8, [0, PI / 8, 0]), P.rb(.6, .05, .45, .02, -.25, .02, -.25, '#7fc0e0', [0, .4, 0])]; });
    k.mm(g, 'g_ppToys', k.vc(.6), function () { return [P.sp(.05, .35, .05, -.2, '#e8432b', 8), P.tube([.1, .03, .35], [.35, .03, .25], .025, '#e8b83a', 6), P.cy(.07, .06, .04, -.45, .02, .35, '#c9ced4', 12)]; });
    dog(k, g, -.25, -.25, .6, { breed: 'lab', pose: 'lie', collar: '#e86a8a', sc: .55, y: .05, ph: 1 });
    dog(k, g, .2, .15, -.5, { breed: 'spot', pose: 'sit', collar: '#3a7ab5', sc: .55, ph: 2 });
    dog(k, g, -.15, .35, 1.6, { breed: 'mutt', pose: 'stand', collar: '#2fae6b', sc: .5, ph: 3, col: '#b5793e' });
    pic(k, g, 'g_ppSign', .36, .24, 120, 80, function (c, w, h2) { c.fillStyle = '#f7f1e2'; c.fillRect(0, 0, w, h2); heart(c, 40, 44, 34, '#e86a8a'); paw(c, 86, 42, 34, '#e0a24a'); }, 0, .45, .86, 0);
  };
  /* g_adopt 2x1: "yuva arıyoruz" panosu: ayaklı mantar pano, hayvan resimleri, kalpler */
  M.g_adopt = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'g_adLegs', k.wood('#7a5234', .6), function () { return [P.box(.06, 1.9, .06, -.8, 0, 0), P.box(.06, 1.9, .06, .8, 0, 0), P.box(.06, .04, .4, -.8, 0, 0), P.box(.06, .04, .4, .8, 0, 0)]; });
    k.mm(g, 'g_adBoard', k.mat('#c49a6a', .9), function () { return [P.box(1.5, 1.0, .04, 0, .75, 0)]; });
    pic(k, g, 'g_adPics', 1.44, .94, 432, 282, function (c, w, h) {
      c.fillStyle = '#c49a6a'; c.fillRect(0, 0, w, h);
      var bg = ['#f7e3c0', '#d8ecf4', '#f6d6de', '#e2f0d6', '#efe4f6', '#fbefc8'], fur = ['#d9a75a', '#2a2a2e', '#f3efe4', '#e0913a', '#6b4a30', '#8d9096'];
      for (var i = 0; i < 6; i++) {
        var x = 18 + (i % 3) * 138, y = 14 + Math.floor(i / 3) * 134, cx = x + 60, cy = y + 62, dogp = i % 2 === 0;
        c.save(); c.translate(cx, cy); c.rotate((i % 2 ? 1 : -1) * .05); c.translate(-cx, -cy);
        c.fillStyle = '#fafafa'; c.fillRect(x, y, 122, 122); c.fillStyle = bg[i]; c.fillRect(x + 7, y + 7, 108, 92);
        c.fillStyle = fur[i]; c.beginPath(); c.ellipse(cx, cy - 2, 30, 27, 0, 0, PI * 2); c.fill();
        if (dogp) { c.beginPath(); c.ellipse(cx - 28, cy - 4, 9, 18, .3, 0, PI * 2); c.fill(); c.beginPath(); c.ellipse(cx + 28, cy - 4, 9, 18, -.3, 0, PI * 2); c.fill(); }
        else { c.beginPath(); c.moveTo(cx - 26, cy - 14); c.lineTo(cx - 20, cy - 40); c.lineTo(cx - 6, cy - 24); c.fill(); c.beginPath(); c.moveTo(cx + 26, cy - 14); c.lineTo(cx + 20, cy - 40); c.lineTo(cx + 6, cy - 24); c.fill(); }
        c.fillStyle = '#141212'; c.beginPath(); c.arc(cx - 10, cy - 6, 3.5, 0, PI * 2); c.arc(cx + 10, cy - 6, 3.5, 0, PI * 2); c.fill();
        c.fillStyle = dogp ? '#1b1716' : '#e48a9a'; c.beginPath(); c.ellipse(cx, cy + 6, 5, 3.5, 0, 0, PI * 2); c.fill();
        heart(c, x + 106, y + 112, 14, '#e86a8a');
        c.fillStyle = '#d8423a'; c.beginPath(); c.arc(cx, y + 4, 5, 0, PI * 2); c.fill();
        c.restore();
      }
    }, 0, 1.25, .022, 0);
    k.mm(g, 'g_adTop', k.mat('#e0a24a', .6), function () { return [P.rb(1.6, .2, .06, .02, 0, 1.77, 0)]; });
    pic(k, g, 'g_adTopPic', 1.0, .16, 300, 48, function (c, w, h) { c.fillStyle = '#e0a24a'; c.fillRect(0, 0, w, h); for (var i = 0; i < 5; i++) { if (i % 2) heart(c, 30 + i * 60, 28, 26, '#fff'); else paw(c, 30 + i * 60, 24, 24, '#fff'); } }, 0, 1.87, .032, 0);
  };
  /* g_plant 1x1: saksıda kauçuk bitkisi (barınakta sıcak köşeler) */
  M.g_plant = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'g_plPot', k.mat(o.col || '#e0a24a', .7), function () { return [P.cy(.2, .15, .38, 0, 0, 0, '#fff', 14)]; });
    k.mm(g, 'g_plLeaves', k.vc(.7), function () {
      var a = [P.cy(.02, .02, .7, 0, .35, 0, '#5a3e2a', 6)], r = rng(21);
      for (var i = 0; i < 11; i++) { var an = i * 2.4, y = .5 + i * .07, rr = .16 + r() * .08; a.push(ell(k, .1, Math.cos(an) * rr, y, Math.sin(an) * rr, i % 3 ? '#3f7a3a' : '#4f9a45', 1, .3, 1.8, .3, -an + PI / 2, 0)); }
      return a;
    });
  };

  /* ================= çocuk futbol okulu ================= */
  /* g_kgoal 3x1: alüminyum çocuk kalesi (2.8 x 1.6), ağ; ağız +z */
  M.g_kgoal = function (k, g, W, D, o) {
    var T = k.T, P = k.P, hx = 1.4, Hh = 1.6, fz = .3, bz = -.4, r = .045;
    k.mm(g, 'g_kgF', k.mat('#f7f7f5', .35), function () { return [P.cy(r, r, Hh, -hx, 0, fz, '#fff', 12), P.cy(r, r, Hh, hx, 0, fz, '#fff', 12), P.tube([-hx - r, Hh, fz], [hx + r, Hh, fz], r, '#fff', 12), P.sp(r, -hx, Hh, fz, '#fff', 8), P.sp(r, hx, Hh, fz, '#fff', 8)]; });
    k.mm(g, 'g_kgB', k.mat('#c9ced4', .35, .5), function () {
      var a = [];
      [-hx, hx].forEach(function (x) { a.push(P.tube([x, Hh - .02, fz], [x, 1.25, bz], .022, '#fff', 6)); a.push(P.tube([x, 1.25, bz], [x, .03, bz], .022, '#fff', 6)); a.push(P.tube([x, .03, fz], [x, .03, bz], .02, '#fff', 6)); });
      a.push(P.tube([-hx, .03, bz], [hx, .03, bz], .02, '#fff', 6)); a.push(P.tube([-hx, 1.25, bz], [hx, 1.25, bz], .02, '#fff', 6));
      return a;
    });
    k.add(g, quads(T, 'g_kgNet', [
      [[-hx, Hh, fz], [hx, Hh, fz], [hx, 1.25, bz], [-hx, 1.25, bz]], [[-hx, 1.25, bz], [hx, 1.25, bz], [hx, 0, bz], [-hx, 0, bz]],
      [[-hx, 0, fz], [-hx, Hh, fz], [-hx, 1.25, bz], [-hx, 0, bz]], [[hx, 0, bz], [hx, 1.25, bz], [hx, Hh, fz], [hx, 0, fz]]], 7), '#fff', { mat: netMat(k) });
    k.mm(g, 'g_kgBalls', k.ballMat(), function () { return [P.sp(.09, .6, .09, -.2, '#fff', 12), P.sp(.09, -.8, .09, -.1, '#fff', 12)]; });
  };
  /* g_mgoal 2x1: açılır mini kale (turuncu yay çerçeve, ağ), önünde iki top */
  M.g_mgoal = function (k, g, W, D, o) {
    var T = k.T, P = k.P, col = o.col || '#ff7a1a', hx = .7, H = .8;
    k.mm(g, 'g_mgFrame' + col, k.mat(col, .5), function () {
      var a = [], n = 10;
      for (var i = 0; i < n; i++) { var a0 = PI * i / n, a1 = PI * (i + 1) / n; a.push(P.tube([-Math.cos(a0) * hx, Math.sin(a0) * H, .15], [-Math.cos(a1) * hx, Math.sin(a1) * H, .15], .02, '#fff', 6)); }
      a.push(P.tube([-hx, .02, .15], [-hx * .8, .02, -.3], .018, '#fff', 6)); a.push(P.tube([hx, .02, .15], [hx * .8, .02, -.3], .018, '#fff', 6)); a.push(P.tube([-hx * .8, .02, -.3], [hx * .8, .02, -.3], .018, '#fff', 6));
      return a;
    });
    var polys = [], n2 = 10;
    for (var j = 0; j < n2; j++) { var b0 = PI * j / n2, b1 = PI * (j + 1) / n2; polys.push([[-Math.cos(b0) * hx, Math.sin(b0) * H, .15], [-Math.cos(b1) * hx, Math.sin(b1) * H, .15], [-Math.cos(b1) * hx * .8, .02, -.3]]); polys.push([[-Math.cos(b0) * hx, Math.sin(b0) * H, .15], [-Math.cos(b1) * hx * .8, .02, -.3], [-Math.cos(b0) * hx * .8, .02, -.3]]); }
    k.add(g, quads(T, 'g_mgNet', polys, 9), '#fff', { mat: netMat(k) });
    k.mm(g, 'g_mgBalls', k.ballMat(), function () { return [P.sp(.09, .3, .09, .4, '#fff', 12), P.sp(.09, -.45, .09, .35, '#fff', 12)]; });
  };
  /* g_slalom 1x5 (yürünür): slalom direkleri (sarı/kırmızı, ağırlıklı taban) ve aralarında tabak huniler */
  M.g_slalom = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'g_slPoles', k.vc(.55), function () {
      var a = [];
      for (var i = 0; i < 5; i++) {
        var x = (i % 2 ? .2 : -.2), z = -2 + i, c = i % 2 ? '#e8432b' : '#f2d24b';
        a.push(P.cy(.12, .14, .05, x, 0, z, '#2b2f33', 12)); a.push(P.cy(.018, .018, 1.5, x, .05, z, c, 8)); a.push(P.cy(.02, .02, .25, x, .7, z, '#2b2f33', 8));
      }
      for (var j = 0; j < 4; j++) a.push(P.cy(.03, .1, .06, (j % 2 ? -.25 : .25), 0, -1.5 + j, j % 2 ? '#ff7a1a' : '#3fa9ff', 12));
      return a;
    });
  };
  /* g_ballbag 1x1: file top torbası (dolu), yanında iki top */
  M.g_ballbag = function (k, g, W, D, o) {
    var P = k.P, T = k.T;
    k.mm(g, 'g_bbBalls', k.ballMat(), function () {
      var a = [];
      [[-.08, .11, -.05], [.1, .11, -.08], [0, .11, .1], [-.02, .3, -.02], [.08, .3, .06], [-.09, .3, .08], [.0, .48, .02], [.32, .11, .28], [-.3, .11, .3]].forEach(function (p) { a.push(P.sp(.11, p[0], p[1], p[2], '#fff', 12)); });
      return a;
    });
    var bag = k.add(g, new T.CylinderGeometry(.2, .24, .6, 12, 1, true), '#fff', { mat: netMat(k, '#1f3b7a') }, 0, .3, 0); noShadow(bag);
    k.mm(g, 'g_bbTop', k.vc(.7), function () { return [P.cy(.08, .2, .12, 0, .58, 0, '#1f3b7a', 10), P.tube([0, .7, 0], [.08, .9, .02], .01, '#f4f4f0', 4), P.tube([.08, .9, .02], [.14, .72, .04], .01, '#f4f4f0', 4)]; });
  };
  /* g_bleach 3x1: alçak alüminyum veli tribünü (iki sıra); oturanlar +z'ye bakar */
  M.g_bleach = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'g_blFrame', k.mat('#8c939b', .35, .7), function () {
      var a = [];
      [-1.35, 0, 1.35].forEach(function (x) { a.push(P.box(.05, .42, .05, x, 0, .22)); a.push(P.box(.05, .82, .05, x, 0, -.25)); a.push(P.tube([x, .03, .22], [x, .03, -.25], .02, '#fff', 4)); a.push(P.tube([x, .42, .22], [x, .82, -.25], .02, '#fff', 4)); });
      a.push(P.tube([-1.45, 1.15, -.42], [1.45, 1.15, -.42], .02, '#fff', 6)); a.push(P.cy(.02, .02, 1.15, -1.45, 0, -.42, '#fff', 6)); a.push(P.cy(.02, .02, 1.15, 1.45, 0, -.42, '#fff', 6));
      return a;
    });
    k.mm(g, 'g_blSeats', k.mat('#d9dde1', .3, .8), function () { return [P.box(2.96, .05, .3, 0, .42, .15), P.box(2.96, .05, .3, 0, .82, -.3), P.box(2.96, .3, .02, 0, .12, .0), P.box(2.96, .38, .02, 0, .44, -.15)]; });
    k.mm(g, 'g_blBits', k.vc(.6), function () { return [P.cy(.035, .035, .2, -1.1, .85, -.3, '#3fa9ff', 8), P.rb(.3, .2, .2, .03, 1.15, .85, -.3, '#e8432b'), P.box(.3, .02, .25, -.4, .47, .15, '#f2d24b')]; });
    g.userData.seats = [[-1, .12, 0, .47], [0, .12, 0, .47], [1, .12, 0, .47], [-.6, -.3, 0, .87], [.6, -.3, 0, .87]]; g.userData.seatH = .47;
  };
  /* g_hut 4x2: futbol okulu ofisi (boyalı konteyner): oluklu duvar, kapı, pencere, top ve yıldızlı tabela, tente, önünde kit çantaları */
  M.g_hut = function (k, g, W, D, o) {
    var P = k.P, col = o.col || '#2f6fb5', L = 3.8, H = 2.55, z0 = -.25;
    k.mm(g, 'g_htBody' + col, k.mat(col, .55, .2), function () {
      var a = [P.box(L, H, 1.3, 0, 0, z0)];
      for (var i = 0; i < 24; i++) a.push(P.box(.06, H - .2, .04, -L / 2 + .12 + i * (L - .24) / 23, .1, z0 + .66));
      return a;
    });
    k.mm(g, 'g_htTrim', k.mat('#f4f4f0', .5), function () { return [P.box(L + .06, .1, 1.36, 0, H, z0), P.box(L + .06, .08, 1.36, 0, 0, z0), P.box(.9, 2.0, .04, -1.1, .08, z0 + .68)]; });
    k.mm(g, 'g_htDoor', k.mat('#f2b632', .5), function () { return [P.box(.8, 1.94, .03, -1.1, .1, z0 + .7), P.box(.06, .2, .04, -.8, 1.0, z0 + .73)]; });
    k.mm(g, 'g_htWin', k.mat('#24303e', .15, .3), function () { return [P.box(1.0, .7, .03, .9, 1.1, z0 + .69)]; });
    k.mm(g, 'g_htWinF', k.mat('#f4f4f0', .5), function () { return [P.box(1.1, .06, .05, .9, 1.04, z0 + .7), P.box(1.1, .06, .05, .9, 1.8, z0 + .7), P.box(.05, .76, .05, .9, 1.07, z0 + .7)]; });
    k.mm(g, 'g_htAwn', k.vc(.7), function () { var a = []; for (var i = 0; i < 10; i++) a.push(P.box(.38, .03, .75, -1.71 + i * .38, 2.2, z0 + 1.0, i % 2 ? '#f4f4f0' : '#f2b632', [-.22, 0, 0])); a.push(P.cy(.025, .025, 2.12, -1.85, 0, z0 + 1.3, '#8c939b', 6)); a.push(P.cy(.025, .025, 2.12, 1.85, 0, z0 + 1.3, '#8c939b', 6)); return a; });
    pic(k, g, 'g_htSign', 2.4, .42, 480, 84, function (c, w, h) {
      c.fillStyle = '#f2b632'; c.fillRect(0, 0, w, h); c.fillStyle = '#1f3b7a'; c.fillRect(0, 0, w, 8); c.fillRect(0, h - 8, w, 8);
      ballPic(c, 60, 42, 30); ballPic(c, w - 60, 42, 30);
      c.fillStyle = '#1f3b7a'; for (var i = 0; i < 5; i++) { var x = 140 + i * 50, y = 42; c.beginPath(); for (var j = 0; j < 10; j++) { var a = -PI / 2 + j * PI / 5, r = j % 2 ? 9 : 20; if (j) c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); else c.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } c.closePath(); c.fill(); }
    }, .2, 2.35, z0 + .67, 0);
    k.mm(g, 'g_htBags', k.vc(.7), function () { return [P.rb(.5, .28, .28, .08, .5, 0, z0 + 1.0, '#1f3b7a'), P.rb(.5, .28, .28, .08, 1.05, 0, z0 + .95, '#e8432b'), P.rb(.5, .28, .28, .08, .75, .28, z0 + .98, '#2fae6b'), P.box(.04, .3, .02, .5, .2, z0 + 1.15, '#f4f4f0')]; });
  };
  /* g_stable 2x1: imza masası (beyaz örtü), imza kartları ve posterler, kalemler, küçük kupa; önde balon */
  M.g_stable = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'g_stLegs', k.mat('#5a6068', .4, .6), function () { return [P.box(.04, .72, .04, -.75, 0, -.2), P.box(.04, .72, .04, .75, 0, -.2), P.box(.04, .72, .04, -.75, 0, .2), P.box(.04, .72, .04, .75, 0, .2)]; });
    k.mm(g, 'g_stCloth', k.mat('#f4f4f0', .9), function () { return [P.box(1.7, .03, .6, 0, .72, 0), P.box(1.7, .4, .02, 0, .35, .3)]; });
    k.mm(g, 'g_stBits', k.vc(.5, .2), function () {
      var a = [];
      for (var i = 0; i < 6; i++) a.push(P.box(.16, .004, .22, -.55 + (i % 3) * .05, .75 + i * .004, -.05, i % 2 ? '#f2b632' : '#1f3b7a', [0, .1 - i * .03, 0]));
      a.push(P.box(.5, .004, .36, .05, .75, 0, '#f2b632', [0, -.1, 0])); a.push(P.box(.42, .002, .28, .05, .755, 0, '#1f3b7a', [0, -.1, 0]));
      a.push(P.box(.14, .012, .012, .35, .76, .12, '#1d1d20', [0, .5, 0])); a.push(P.box(.14, .012, .012, .38, .76, .05, '#e8432b', [0, .2, 0]));
      a.push(P.cy(.06, .05, .05, .62, .75, -.1, '#c9a24a', 12)); a.push(P.cy(.015, .015, .1, .62, .8, -.1, '#c9a24a', 6)); a.push(P.cy(.07, .03, .12, .62, .9, -.1, '#e8c14a', 12));
      a.push(P.tube([-.8, .4, .32], [-.85, 1.4, .3], .004, '#f4f4f0', 3)); a.push(P.sp(.13, -.85, 1.5, .3, '#f2b632', 12, [1, 1.15, 1])); a.push(P.tube([-.7, .4, .32], [-.6, 1.3, .28], .004, '#f4f4f0', 3)); a.push(P.sp(.12, -.6, 1.4, .28, '#3fa9ff', 12, [1, 1.15, 1]));
      return a;
    });
    pic(k, g, 'g_stBan', 1.0, .3, 300, 90, function (c, w, h) { c.fillStyle = '#1f3b7a'; c.fillRect(0, 0, w, h); ballPic(c, 45, 45, 30); c.strokeStyle = '#f2b632'; c.lineWidth = 8; c.lineCap = 'round'; c.beginPath(); c.moveTo(100, 55); c.bezierCurveTo(130, 10, 150, 80, 175, 40); c.bezierCurveTo(195, 10, 215, 75, 260, 35); c.stroke(); }, .1, .45, .315, 0);
  };
  /* g_cere 4x2: mezuniyet / kupa töreni: balonlu kemer, flamalar, arkada pano, önde kupa ve madalya masası, kırmızı halı */
  M.g_cere = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'g_ceArch', k.mat('#f4f4f0', .5), function () { return [P.box(.08, 2.5, .08, -1.8, 0, -.7), P.box(.08, 2.5, .08, 1.8, 0, -.7), P.box(3.7, .08, .08, 0, 2.5, -.7), P.box(.4, .04, .4, -1.8, 0, -.7), P.box(.4, .04, .4, 1.8, 0, -.7)]; });
    pic(k, g, 'g_ceBoard', 3.3, 1.5, 528, 240, function (c, w, h) {
      var gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#1f3b7a'); gr.addColorStop(1, '#2f6fb5'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
      c.fillStyle = '#f2b632';
      c.beginPath(); c.moveTo(w / 2 - 50, 50); c.lineTo(w / 2 + 50, 50); c.quadraticCurveTo(w / 2 + 45, 130, w / 2 + 8, 140); c.lineTo(w / 2 + 8, 170); c.lineTo(w / 2 + 30, 185); c.lineTo(w / 2 - 30, 185); c.lineTo(w / 2 - 8, 170); c.lineTo(w / 2 - 8, 140); c.quadraticCurveTo(w / 2 - 45, 130, w / 2 - 50, 50); c.fill();
      c.lineWidth = 10; c.strokeStyle = '#f2b632'; c.beginPath(); c.arc(w / 2 - 52, 80, 22, PI / 2, PI * 1.5); c.stroke(); c.beginPath(); c.arc(w / 2 + 52, 80, 22, -PI / 2, PI / 2); c.stroke();
      c.fillRect(w / 2 - 40, 188, 80, 18);
      ballPic(c, 90, 120, 42); ballPic(c, w - 90, 120, 42);
      var r = rng(8); for (var i = 0; i < 26; i++) { c.fillStyle = ['#f2b632', '#ffffff', '#e8432b', '#3fa9ff'][i % 4]; c.save(); c.translate(r() * w, r() * h); c.rotate(r() * 3); c.fillRect(-4, -8, 8, 16); c.restore(); }
    }, 0, 1.55, -.66, 0);
    k.mm(g, 'g_ceBunt', k.vc(.7), function () {
      var a = [], cols = ['#e8432b', '#f2b632', '#3fa9ff', '#2fae6b', '#9b5bff'];
      for (var i = 0; i < 12; i++) { var x = -1.65 + i * .3; a.push(P.geo(new k.T.ConeGeometry(.1, .2, 3), x, 2.36, -.64, cols[i % 5], [PI, 0, 0], [1, 1, .2])); }
      return a;
    });
    k.mm(g, 'g_ceBalloons', k.vc(.35), function () {
      var a = [], cols = ['#e8432b', '#f2b632', '#3fa9ff', '#f4f4f0', '#2fae6b'];
      [-1.8, 1.8].forEach(function (x, s) { for (var i = 0; i < 7; i++) { var an = i * 2.1 + s; a.push(P.sp(.16, x + Math.cos(an) * .18, 2.55 + Math.sin(i * 1.7) * .2 + (i % 3) * .1, -.7 + Math.sin(an) * .18, cols[(i + s) % 5], 12, [1, 1.15, 1])); } });
      [-1.8, 1.8].forEach(function (x) { for (var j = 0; j < 4; j++) a.push(P.sp(.15, x, .4 + j * .28, -.55, cols[j % 5], 12, [1, 1.1, 1])); });
      return a;
    });
    k.mm(g, 'g_ceCarpet', k.mat('#b02a24', .95), function () { return [P.box(1.2, .015, 1.6, 0, 0, .2)]; });
    k.mm(g, 'g_ceTable', k.mat('#1f3b7a', .8), function () { return [P.box(1.4, .7, .5, 0, 0, -.15), P.box(1.46, .03, .56, 0, .7, -.15)]; });
    k.mm(g, 'g_ceCups', k.mat('#e8c14a', .25, .85), function () {
      var a = [];
      [[0, .42], [-.45, .3], [.45, .3]].forEach(function (q) { var s = q[1] / .42; a.push(P.cy(.08 * s, .1 * s, .06 * s, q[0], .73, -.2, '#fff', 12)); a.push(P.cy(.02 * s, .03 * s, .12 * s, q[0], .79, -.2, '#fff', 8)); a.push(P.cy(.12 * s, .04 * s, .2 * s, q[0], .79 + .12 * s, -.2, '#fff', 14)); a.push(P.tor(.05 * s, .012 * s, q[0] - .12 * s, .79 + .24 * s, -.2, '#fff', [0, 0, 0], PI, 8)); a.push(P.tor(.05 * s, .012 * s, q[0] + .12 * s, .79 + .24 * s, -.2, '#fff', [0, 0, PI], PI, 8)); });
      for (var i = 0; i < 6; i++) a.push(P.cy(.04, .04, .01, -.55 + i * .22, .735, .03, '#fff', 12));
      return a;
    });
    k.mm(g, 'g_ceRib', k.vc(.8), function () { var a = []; for (var i = 0; i < 6; i++) { a.push(P.box(.03, .005, .14, -.57 + i * .22, .735, -.06, i % 2 ? '#3fa9ff' : '#e8432b', [0, .3, 0])); a.push(P.box(.03, .005, .14, -.53 + i * .22, .735, -.06, i % 2 ? '#3fa9ff' : '#e8432b', [0, -.3, 0])); } return a; });
  };
  /* g_ssign 1x1: giriş tabelası (iki direk, top ve yıldızlı pano) */
  M.g_ssign = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'g_ssPosts', k.mat('#5a6068', .4, .6), function () { return [P.cy(.035, .035, 2.0, -.4, 0, 0, '#fff', 8), P.cy(.035, .035, 2.0, .4, 0, 0, '#fff', 8)]; });
    k.mm(g, 'g_ssBoard', k.mat('#1f3b7a', .6), function () { return [P.rb(.96, .62, .05, .02, 0, 1.3, 0)]; });
    pic(k, g, 'g_ssPic', .88, .54, 264, 162, function (c, w, h) {
      c.fillStyle = '#f2b632'; c.fillRect(0, 0, w, h); c.fillStyle = '#2fae6b'; c.fillRect(0, h - 40, w, 40);
      c.fillStyle = '#f4f4f0'; c.fillRect(0, h - 42, w, 4);
      ballPic(c, w / 2, 70, 44);
      c.fillStyle = '#1f3b7a'; [[40, 40], [w - 40, 40], [60, 100], [w - 60, 100]].forEach(function (p) { c.beginPath(); for (var j = 0; j < 10; j++) { var a = -PI / 2 + j * PI / 5, r = j % 2 ? 6 : 14; if (j) c.lineTo(p[0] + Math.cos(a) * r, p[1] + Math.sin(a) * r); else c.moveTo(p[0] + Math.cos(a) * r, p[1] + Math.sin(a) * r); } c.closePath(); c.fill(); });
    }, 0, 1.61, .03, 0);
  };
  /* g_bibs 1x1: renkli antrenman yeleği askılığı, yanında kit çantası */
  M.g_bibs = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'g_biRack', k.mat('#8c939b', .35, .7), function () { return [P.cy(.02, .02, 1.4, -.4, 0, 0, '#fff', 6), P.cy(.02, .02, 1.4, .4, 0, 0, '#fff', 6), P.tube([-.4, 1.38, 0], [.4, 1.38, 0], .018, '#fff', 6), P.box(.1, .03, .5, -.4, 0, 0), P.box(.1, .03, .5, .4, 0, 0)]; });
    k.mm(g, 'g_biBibs', k.vc(.85), function () { var a = [], cols = ['#ff7a1a', '#c8f04a', '#ff7a1a', '#3fa9ff', '#c8f04a']; for (var i = 0; i < 5; i++) a.push(P.rb(.2, .5, .03, .01, -.28 + i * .14, .86, .01 * i, cols[i], [0, .2, 0])); return a; });
    k.mm(g, 'g_biBag', k.mat('#1f3b7a', .7), function () { return [P.rb(.6, .3, .3, .1, .05, 0, .3)]; });
  };
  /* g_tree 1x1: yapraklı ağaç */
  M.g_tree = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'g_trTrunk', k.mat('#6b4a30', .9), function () { return [P.cy(.09, .13, 1.6, 0, 0, 0, '#fff', 8)]; });
    k.mm(g, 'g_trLeaves', k.vc(.85), function () {
      var a = [], r = rng(31);
      for (var i = 0; i < 7; i++) { var an = i * 2.1; a.push(P.sp(.55 + r() * .2, Math.cos(an) * .35, 2.1 + r() * .7, Math.sin(an) * .35, i % 2 ? '#4f9a45' : '#3f8a3a', 10)); }
      a.push(P.sp(.6, 0, 2.8, 0, '#56a64a', 10));
      return a;
    });
  };
  /* g_kbench 2x1: çocuk yedek kulübesi bankı (renkli plastik oturaklar), altında su şişeleri */
  M.g_kbench = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'g_kbFrame', k.mat('#8c939b', .35, .7), function () { return [P.box(1.8, .04, .06, 0, .38, -.1), P.box(.04, .38, .3, -.85, 0, -.05), P.box(.04, .38, .3, .85, 0, -.05)]; });
    var seats = [[-.6, 0, 0, .42], [0, 0, 0, .42], [.6, 0, 0, .42]];
    k.mm(g, 'g_kbSeats', k.vc(.5), function () { var a = [], cols = ['#f2b632', '#1f3b7a', '#f2b632']; seats.forEach(function (s, i) { a.push(P.rb(.5, .05, .36, .02, s[0], .38, -.05, cols[i])); a.push(P.rb(.5, .32, .04, .02, s[0], .44, -.24, cols[i], [-.15, 0, 0])); }); return a; });
    k.mm(g, 'g_kbBottles', k.vc(.3), function () { return [P.cy(.035, .035, .2, -.3, 0, .2, '#3fa9ff', 8), P.cy(.035, .035, .2, -.2, 0, .22, '#e8432b', 8), P.cy(.035, .035, .2, .4, 0, .2, '#2fae6b', 8)]; });
    g.userData.seats = seats; g.userData.seatH = .43;
  };

  window.PlaceModels.extend(SIZES, M);
})();
