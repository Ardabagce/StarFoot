/* StarFoot – procedural models for the third batch of places (big experiences and city events):
 * jet getaway destinations (coastal town, snow chalet, desert oasis), wedding garden, fashion-week runway,
 * jersey / boots launch, gala ballroom (charity foundation, gala night, new-year party), city festival, charity match.
 * Registered via PlaceModels.extend; all keys start with 'c_'.
 * Same conventions as js/places-models.js: origin = centre of the W x D footprint on the floor, local +z is the FRONT.
 * userData.seats: [[x, z, faceOffset, seatH?], ...], userData.seatH / lieH as in the base pack.
 * Plain script, no modules, no nullish-coalescing or optional-chaining operators (old Android WebViews). */
(function () {
  'use strict';
  if (typeof window === 'undefined' || !window.PlaceModels || !window.PlaceModels.extend) return;
  var PI = Math.PI;

  function rng(seed) {
    var s = (Math.abs(seed | 0) % 2147483646) + 1;
    return function () { s = s * 16807 % 2147483647; return (s - 1) / 2147483646; };
  }
  function noShadow(m) { m.castShadow = false; return m; }
  function flat(k, g, w, d, x, y, z, mat) { var m = k.add(g, new k.T.PlaneGeometry(w, d), '#fff', { mat: mat }, x, y, z); m.rotation.x = -PI / 2; m.castShadow = false; return m; }
  function glowMat(k, key, tex, ei) {
    return k.tmat(key, function () { return new k.T.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: ei, roughness: .35 }); });
  }
  function noise(c, w, h, n, a, b, al, sz) {
    for (var i = 0; i < n; i++) { c.fillStyle = 'rgba(' + (Math.random() < .5 ? a : b) + ',' + (Math.random() * al).toFixed(3) + ')'; c.fillRect(Math.random() * w, Math.random() * h, sz, sz); }
  }
  function star(c, x, y, r, col) {
    c.fillStyle = col; c.beginPath();
    for (var i = 0; i < 10; i++) { var rr = i % 2 ? r * .45 : r, an = -PI / 2 + i * PI / 5; c.lineTo(x + Math.cos(an) * rr, y + Math.sin(an) * rr); }
    c.closePath(); c.fill();
  }
  function heart(c, x, y, s, col) {
    c.fillStyle = col; c.beginPath(); c.moveTo(x, y + s * .35);
    c.bezierCurveTo(x - s * .9, y - s * .25, x - s * .45, y - s * .95, x, y - s * .45);
    c.bezierCurveTo(x + s * .45, y - s * .95, x + s * .9, y - s * .25, x, y + s * .35); c.fill();
  }

  var SIZES = {
    // örtüler (yürünür)
    c_town: [22, 10], c_snowfield: [20, 14], c_dunes: [20, 14],
    // kıyı kasabası
    c_house: [2, 2], c_cafe: [2, 2], c_lighthouse: [2, 2], c_boat: [2, 3], c_stall: [2, 1], c_lemon: [1, 1], c_view: [2, 1],
    // kar dağ evi
    c_chalet: [5, 3], c_pine: [1, 1], c_hottub: [2, 2], c_firepit: [2, 2], c_lift: [2, 2], c_snowman: [1, 1], c_skirack: [1, 1],
    // çöl vahası
    c_tent: [4, 3], c_pool: [4, 2], c_camel: [2, 1], c_buggy: [2, 2], c_lantern: [1, 1],
    // düğün
    c_arch: [3, 1], c_aisle: [1, 5], c_wchairs: [3, 2], c_cake: [1, 1], c_wtable: [3, 2], c_lights: [1, 1], c_dance: [4, 3],
    // podyum
    c_runway: [3, 9], c_logo: [5, 1], c_frow: [5, 1], c_pit: [3, 1],
    // lansman
    c_lstage: [5, 2], c_boot: [2, 2], c_jwall: [3, 1], c_rope: [3, 1], c_signt: [2, 1],
    // gala salonu
    c_rtable: [2, 2], c_lectern: [1, 1], c_piano: [2, 2], c_champ: [1, 1], c_rcarpet: [2, 6], c_xtree: [2, 2], c_balloons: [1, 1], c_banner: [3, 1],
    // festival ve yardım maçı
    c_wheel: [4, 2], c_bunting: [4, 1], c_truck: [3, 2], c_stands: [6, 2]
  };
  var M = {};

  /* ================= örtüler ================= */
  // ortak: oynanan alanı örten geniş zemin (model ayak izinden büyüktür; sis içinde kaybolur). Arka kenar -D/2.
  function cover(k, g, W, D, kind) {
    var T = k.T, P = k.P;
    var x0 = -W / 2 - 40, x1 = W / 2 + 40, z0 = -D / 2, z1 = D / 2 + 30, w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2;
    // alt örtü: motorun kumu bitince (sol ve ön uzaklar) boşluk görünmesin
    var under = k.tmat('c_under' + kind, function () { return new T.MeshStandardMaterial({ color: kind === 'snow' ? '#e9eff6' : kind === 'cobble' ? '#d6cbb6' : '#e6cf9c', roughness: .95 }); });
    flat(k, g, w, d, cx, -.02, (z0 + z1) / 2, under).receiveShadow = true;
    var mat = null;
    if (kind === 'cobble') {
      var tq = k.ctex('c_cbTex', 256, 256, function (c, cw, ch) {
        c.fillStyle = '#d6cbb6'; c.fillRect(0, 0, cw, ch);
        for (var y = 0; y < ch; y += 21) for (var x = (y / 21) % 2 ? -12 : 0; x < cw; x += 24) {
          c.fillStyle = 'rgba(' + (Math.random() < .5 ? '120,100,80' : '255,250,240') + ',' + (.08 + Math.random() * .16).toFixed(3) + ')';
          c.beginPath(); c.ellipse(x + 12, y + 10, 10.5, 8.5, 0, 0, PI * 2); c.fill();
        }
        c.strokeStyle = 'rgba(110,95,75,.18)'; c.lineWidth = 1.5; for (var yy = 0; yy <= ch; yy += 21) { c.beginPath(); c.moveTo(0, yy); c.lineTo(cw, yy); c.stroke(); }
      });
      tq.wrapS = tq.wrapT = T.RepeatWrapping; tq.repeat.set(w / 3, d / 3);
      mat = k.texMat('c_cbMat', tq, { roughness: .9 });
    } else if (kind === 'snow') {
      var ts = k.ctex('c_snTex', 256, 256, function (c, cw, ch) {
        c.fillStyle = '#eef3f8'; c.fillRect(0, 0, cw, ch);
        noise(c, cw, ch, 5000, '150,175,205', '255,255,255', .14, 2);
        c.strokeStyle = 'rgba(150,175,205,.12)'; c.lineWidth = 3;
        for (var j = 0; j < 6; j++) { c.beginPath(); var y0 = j * 44 + 12; c.moveTo(0, y0); for (var x2 = 0; x2 <= cw; x2 += 16) c.lineTo(x2, y0 + Math.sin(x2 / 26 + j) * 6); c.stroke(); }
      });
      ts.wrapS = ts.wrapT = T.RepeatWrapping; ts.repeat.set(w / 5, d / 5);
      mat = k.texMat('c_snMat', ts, { roughness: .95 });
    }
    if (mat) { var pl = flat(k, g, w, d, cx, .02, (z0 + z1) / 2, mat); pl.receiveShadow = true; }
    if (kind === 'cobble') {
      // rıhtım seti: köpüğü ve sığ suyu örter
      k.mm(g, 'c_cbEdge' + w, k.mat('#b9ae9a', .85), function () { return [P.box(w, .5, .36, cx, -.38, z0 + .18)]; }).castShadow = false;
      k.mm(g, 'c_cbCap' + w, k.mat('#efe8da', .7), function () { return [P.box(w, .03, .42, cx, .12, z0 + .2)]; }).castShadow = false;
      k.mm(g, 'c_cbBoll' + W, k.mat('#3a3f46', .45, .4), function () { var a = []; for (var x = -W / 2 + 2; x < W / 2; x += 5) { a.push(P.cy(.08, .1, .22, x, .12, z0 + .18, '#fff', 10)); a.push(P.cy(.12, .12, .04, x, .32, z0 + .18, '#fff', 10)); } return a; });
      return;
    }
    // kar / kum: arkada denizi örten yükselti, tepeler / kumullar
    var col = kind === 'snow' ? '#e9eff6' : '#e6cf9c', far = kind === 'snow' ? '#dfe7f0' : '#dcc28c';
    var back = k.tmat('c_bk' + kind, function () { return new T.MeshStandardMaterial({ color: far, roughness: .96 }); });
    var bp = flat(k, g, w + 40, 60, cx, .3, z0 - 31, back); bp.receiveShadow = true;
    k.mm(g, 'c_bank' + kind + w, k.mat(col, .95), function () {
      var a = [P.box(w, .5, 2.0, cx, -.14, z0 - .65)];
      var r = rng(kind === 'snow' ? 7 : 11);
      for (var x = x0; x < x1; x += 1.4 + r() * 1.8) a.push(P.sp(.7 + r() * .5, x, .2, z0 - .7 - r() * .3, '#fff', 10, [1.4, .38 + r() * .2, 1]));
      return a;
    }).castShadow = false;
    var r2 = rng(kind === 'snow' ? 41 : 43);
    if (kind === 'snow') {
      k.mm(g, 'c_mtRock' + w, k.vc(.92), function () {
        var a = [];
        for (var i = 0; i < 9; i++) {
          var x = x0 + 4 + i * (w - 8) / 8 + (r2() - .5) * 3, z = z0 - 14 - r2() * 16, h = 7 + r2() * 9, rad = 5 + r2() * 4;
          a.push(P.cy(0, rad, h, x, .3, z, i % 2 ? '#7d8796' : '#6f7988', 9));
          a.push(P.cy(0, rad * .52, h * .52, x, .3 + h * .48 + .02, z, '#f4f8fc', 9)); // karlı tepe
        }
        return a;
      }).castShadow = false;
      // uzak çam ormanı
      k.mm(g, 'c_mtPines' + w, k.vc(.9), function () {
        var a = [];
        for (var x = x0 + 1; x < x1 - 1; x += .9 + r2() * 1.2) { var z = z0 - 3 - r2() * 6, h = 1.6 + r2() * 1.6; a.push(P.cy(0, .45 + r2() * .2, h, x, .34, z, r2() < .5 ? '#2c4a3a' : '#355a44', 7)); a.push(P.cy(0, .25, h * .35, x, .34 + h * .66, z, '#f2f6fa', 7)); }
        return a;
      }).castShadow = false;
    } else {
      k.mm(g, 'c_dnHills' + w, k.vc(.95), function () {
        var a = [];
        for (var i = 0; i < 16; i++) { var x = x0 + i * w / 15 + (r2() - .5) * 3, z = z0 - 6 - r2() * 20; a.push(P.sp(4 + r2() * 4, x, .3, z, i % 2 ? '#e2c48a' : '#d8b877', 12, [1.6, .32 + r2() * .22, 1])); }
        return a;
      }).castShadow = false;
      // uzakta çöl şehri silüeti (gökdelenler)
      k.mm(g, 'c_dnTowers' + w, k.vc(.25, .5), function () {
        var a = [], xs = [-8, -6.5, -5, -3, -1.2, .6, 2.4, 4.5, 6.2];
        xs.forEach(function (x, i) { var h = 6 + r2() * 12, bw = .9 + r2() * .8; a.push(P.box(bw, h, bw, cx * .2 + x * 1.4, .3, z0 - 34 - r2() * 4, i % 3 ? '#9fb3c6' : '#c8d3de')); if (i === 4) a.push(P.cy(0, .45, 6, cx * .2 + x * 1.4, .3 + h, z0 - 36, '#c8d3de', 8)); });
        return a;
      }).castShadow = false;
    }
  }
  M.c_town = function (k, g, W, D) { cover(k, g, W, D, 'cobble'); };
  M.c_snowfield = function (k, g, W, D) { cover(k, g, W, D, 'snow'); };
  M.c_dunes = function (k, g, W, D) { cover(k, g, W, D, 'dune'); };

  /* ================= kıyı kasabası ================= */
  /* c_house 2x2: badanalı ev (ön +z): renkli kapı ve panjurlar, begonvil; kind 'b' iki katlı, 'c' kubbeli */
  M.c_house = function (k, g, W, D, o) {
    var P = k.P, col = o.col || '#2f6fb5', kd = o.kind || 'a', h = kd === 'b' ? 2.5 : 2.0;
    k.mm(g, 'c_hsBody' + kd, k.mat('#f7f4ee', .85), function () {
      var a = [P.rb(1.84, h, 1.6, .04, 0, 0, -.12), P.box(1.92, .1, 1.68, 0, h, -.12)];
      if (kd === 'b') { a.push(P.rb(1.0, .85, 1.0, .04, -.38, h + .1, -.35)); a.push(P.box(1.06, .08, 1.06, -.38, h + .95, -.35)); }
      a.push(P.box(.8, .12, .3, .38, 0, .82)); // basamak
      return a;
    });
    k.mm(g, 'c_hsTrim' + col + kd, k.mat(col, .55), function () {
      var a = [P.box(.52, 1.12, .05, .38, .12, .69), P.box(.2, .52, .04, -.78, 1.0, .69), P.box(.2, .52, .04, -.14, 1.0, .69)];
      if (kd === 'b') { a.push(P.box(.18, .45, .04, -.62, h + .25, .16)); a.push(P.box(.18, .45, .04, -.14, h + .25, .16)); }
      return a;
    });
    k.mm(g, 'c_hsWin' + kd, k.mat('#24303e', .2, .3), function () {
      var a = [P.box(.42, .5, .03, -.46, 1.0, .685)];
      if (kd === 'b') a.push(P.box(.28, .42, .03, -.38, h + .27, .155));
      return a;
    });
    if (kd === 'c') k.mm(g, 'c_hsDome' + col, k.mat(col, .4), function () { return [P.sp(.55, .2, h + .1, -.2, '#fff', 16, [1, .8, 1]), P.cy(.02, .02, .3, .2, h + .5, -.2, '#fff', 6)]; });
    // begonvil (pembe çiçek kümeleri) ve saksı
    k.mm(g, 'c_hsFlow' + kd, k.vc(.8), function () {
      var a = [], r = rng(kd.charCodeAt(0) * 13);
      for (var i = 0; i < 22; i++) a.push(P.sp(.1 + r() * .08, .72 + r() * .2, .9 + r() * (h - .9), -.6 + r() * 1.25, r() < .75 ? '#d6337f' : '#3f8a3a', 7));
      a.push(P.cy(.14, .1, .26, -.85, 0, .82, '#b5653c', 10)); a.push(P.sp(.2, -.85, .4, .82, '#4f9a3c', 8));
      return a;
    });
  };
  /* c_cafe 2x2: bistro masası, iki sandalye (seats 0: -x, 1: +x; karşılıklı), çizgili şemsiye */
  M.c_cafe = function (k, g, W, D, o) {
    var P = k.P, col = o.col || '#2f6fb5';
    k.mm(g, 'c_cfTable', k.mat('#2b2e33', .4, .5), function () { return [P.cy(.2, .22, .03, 0, 0, 0, '#fff', 12), P.cy(.03, .03, .7, 0, .03, 0, '#fff', 8), P.cy(.36, .36, .03, 0, .72, 0, '#fff', 18)]; });
    k.mm(g, 'c_cfTop', k.mat('#f1ede4', .5), function () { return [P.cy(.37, .37, .012, 0, .75, 0, '#fff', 18)]; });
    var seats = [[-.62, 0, PI / 2], [.62, 0, -PI / 2]];
    k.mm(g, 'c_cfChairs', k.wood('#8a5a34', .6), function () {
      var a = [];
      seats.forEach(function (s, i) {
        var bx = s[0] + (i ? .2 : -.2);
        a.push(P.box(.38, .04, .38, s[0], .44, 0)); a.push(P.box(.04, .48, .38, bx, .46, 0));
        [[-.15, -.15], [.15, -.15], [-.15, .15], [.15, .15]].forEach(function (q) { a.push(P.box(.03, .44, .03, s[0] + q[0], 0, q[1])); });
      });
      return a;
    });
    k.mm(g, 'c_cfCups', k.vc(.3), function () { return [P.cy(.035, .03, .07, -.12, .76, .05, '#f4f4f2', 10), P.cy(.035, .03, .07, .12, .76, -.05, '#f4f4f2', 10), P.cy(.04, .04, .15, 0, .76, .14, '#cfe7f0', 8), P.sp(.06, 0, .96, .14, '#e0c23a', 8)]; });
    k.mm(g, 'c_cfPole', k.mat('#e9e4da', .5), function () { return [P.cy(.025, .025, 2.3, 0, .76, -.02, '#fff', 8)]; });
    k.mm(g, 'c_cfUmb' + col, k.tmat('c_cfUmbM', function () { return new k.T.MeshStandardMaterial({ vertexColors: true, roughness: .8, side: k.T.DoubleSide }); }), function () {
      var a = [];
      for (var i = 0; i < 8; i++) a.push(P.geo(new k.T.CylinderGeometry(0, 1.05, .42, 2, 1, true, i * PI / 4, PI / 4), 0, 2.85, 0, i % 2 ? '#f6f3ec' : col));
      return a;
    });
    g.userData.seats = seats; g.userData.seatH = .46;
  };
  /* c_lighthouse 2x2: kayalık üstünde çizgili deniz feneri (ışık odası parlar) */
  M.c_lighthouse = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'c_lhRocks', k.vc(.95), function () { var a = [], r = rng(5); for (var i = 0; i < 9; i++) { var an = i * PI * 2 / 9; a.push(P.sp(.35 + r() * .2, Math.cos(an) * .7, .1, Math.sin(an) * .7, r() < .5 ? '#7d7a74' : '#8f8b83', 8, [1, .6, 1])); } return a; });
    k.mm(g, 'c_lhTower', k.vc(.6), function () {
      var a = [];
      for (var i = 0; i < 6; i++) { var y = .25 + i * .55, r0 = .55 - i * .05, r1 = .55 - (i + 1) * .05; a.push(P.cy(r1, r0, .55, 0, y, 0, i % 2 ? '#c8322b' : '#f6f3ec', 18)); }
      a.push(P.cy(.42, .42, .06, 0, 3.55, 0, '#2b2e33', 18)); a.push(P.cy(.12, .3, .3, 0, 4.12, 0, '#c8322b', 14)); a.push(P.cy(.02, .02, .2, 0, 4.42, 0, '#2b2e33', 6));
      a.push(P.box(.28, .4, .04, 0, .3, .52, '#2b3f6b'));
      return a;
    });
    noShadow(k.mm(g, 'c_lhLamp', k.emis('#fff6d0', '#ffd95a', 1.8), function () { return [P.cy(.24, .24, .5, 0, 3.61, 0, '#fff', 14)]; }));
    k.mm(g, 'c_lhRail', k.mat('#2b2e33', .4, .5), function () { var a = []; for (var i = 0; i < 12; i++) { var an = i * PI / 6; a.push(P.cy(.012, .012, .3, Math.cos(an) * .4, 3.61, Math.sin(an) * .4, '#fff', 4)); } a.push(P.tor(.4, .012, 0, 3.9, 0, '#fff', [PI / 2, 0, 0])); return a; });
  };
  /* c_boat 2x3: ahşap balıkçı teknesi (suda; baş -z) */
  M.c_boat = function (k, g, W, D, o) {
    var P = k.P, col = o.col || '#2f6fb5';
    k.mm(g, 'c_btHull' + col, k.vc(.55), function () {
      return [P.box(1.2, .45, 2.0, 0, -.05, .25, '#f6f3ec'), P.box(.85, .45, .85, 0, -.05, -1.0, '#f6f3ec', [0, PI / 4, 0]), P.box(1.22, .1, 2.02, 0, .25, .25, col), P.box(.86, .1, .86, 0, .25, -1.0, col, [0, PI / 4, 0])];
    });
    k.mm(g, 'c_btDeck', k.wood('#a8784a', .6), function () { return [P.box(1.04, .04, 1.9, 0, .38, .3), P.box(.5, .5, .5, 0, .4, .3)]; });
    k.mm(g, 'c_btBits', k.vc(.7), function () { return [P.box(.56, .06, .56, 0, .9, .3, '#c8322b'), P.cy(.02, .02, 1.3, 0, .4, -.5, '#5a3e2a', 6), P.box(.3, .12, .2, .3, .42, .95, '#e6a23a'), P.box(.25, .1, .18, -.3, .42, 1.0, '#3a7ab5'), P.tor(.12, .03, .5, .6, .9, '#f2913a', [0, PI / 2, 0])]; });
  };
  /* c_stall 2x1: pazar tezgâhı (ön +z), çizgili tente; kind: 'fruit' limon-portakal, 'food' sokak lezzeti, 'gift' hediyelik */
  M.c_stall = function (k, g, W, D, o) {
    var P = k.P, col = o.col || '#d6337f', kd = o.kind || 'fruit';
    k.mm(g, 'c_stBody', k.wood('#9a6a40', .6), function () { return [P.box(1.8, .85, .55, 0, 0, .05), P.box(1.9, .05, .65, 0, .85, .08), P.box(.06, 2.1, .06, -.9, 0, -.38), P.box(.06, 2.1, .06, .9, 0, -.38), P.box(.06, 1.75, .06, -.9, 0, .35), P.box(.06, 1.75, .06, .9, 0, .35)]; });
    k.mm(g, 'c_stAwn' + col, k.vc(.8), function () { var a = []; for (var i = 0; i < 8; i++) a.push(P.box(.24, .03, .95, -.84 + i * .24, 1.92, -.02, i % 2 ? '#f6f3ec' : col, [-.36, 0, 0])); return a; });
    k.mm(g, 'c_stGoods' + kd, k.vc(.6), function () {
      var a = [], r = rng(kd.length * 9);
      var cols = kd === 'food' ? ['#c8742a', '#e0a64a', '#8a3a1a'] : kd === 'gift' ? ['#3a7ab5', '#e0c23a', '#d6337f', '#2fae6b'] : ['#f2d43a', '#f28c1a', '#e6c42a'];
      [-.55, 0, .55].forEach(function (x) { a.push(P.box(.46, .12, .4, x, .9, .08, '#7a5234')); for (var j = 0; j < 7; j++) a.push(kd === 'gift' ? P.box(.08 + r() * .05, .08 + r() * .1, .08, x - .15 + r() * .3, 1.02, -.05 + r() * .25, cols[j % cols.length]) : P.sp(.06 + r() * .02, x - .15 + r() * .3, 1.07, -.05 + r() * .25, cols[j % cols.length], 7)); });
      return a;
    });
  };
  /* c_lemon 1x1: saksıda limon ağacı */
  M.c_lemon = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'c_lmPot', k.mat('#b5653c', .8), function () { return [P.cy(.24, .18, .4, 0, 0, 0, '#fff', 12), P.cy(.26, .26, .05, 0, .38, 0, '#fff', 12)]; });
    k.mm(g, 'c_lmTree', k.vc(.75), function () {
      var a = [P.cy(.04, .05, .8, 0, .4, 0, '#6b4a2a', 6), P.sp(.48, 0, 1.45, 0, '#3f7a34', 12, [1, .9, 1]), P.sp(.3, .2, 1.75, .1, '#4f8a3c', 10)], r = rng(3);
      for (var i = 0; i < 14; i++) { var an = r() * PI * 2, y = 1.1 + r() * .7; a.push(P.sp(.06, Math.cos(an) * .44, y, Math.sin(an) * .44, '#f2d43a', 6, [1, 1.2, 1])); }
      return a;
    });
  };
  /* c_view 2x1: seyir terası: taş korkuluk ve dürbün (ön +z oyuncuya, manzara -z) */
  M.c_view = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'c_vwRail', k.mat('#efe8da', .8), function () { var a = [P.box(1.9, .1, .3, 0, .9, -.3), P.box(1.9, .12, .32, 0, 0, -.3)]; for (var i = 0; i < 7; i++) a.push(P.cy(.06, .08, .78, -.84 + i * .28, .12, -.3, '#fff', 8)); return a; });
    k.mm(g, 'c_vwScope', k.mat('#2f5a7a', .35, .6), function () { return [P.cy(.03, .05, 1.0, .5, 0, .15, '#fff', 8), P.cy(.07, .07, .4, .5, .9, .1, '#fff', 10, [PI / 2 - .2, 0, 0]), P.box(.16, .1, .1, .5, .98, .18)]; });
  };

  /* ================= kar dağ evi ================= */
  /* c_chalet 5x3: kütük dağ evi (arka), karlı çatı, sıcak ışıklı pencereler; önde güverte ve bank (seats 0,1; oturan +z'ye bakar) */
  M.c_chalet = function (k, g, W, D, o) {
    var P = k.P, T = k.T;
    k.mm(g, 'c_chWall', k.wood('#8a5a34', .7), function () { return [P.box(4.3, 2.1, 1.4, 0, 0, -.8)]; });
    k.mm(g, 'c_chLogs', k.wood('#7a4a2a', .7), function () {
      var a = [];
      for (var i = 0; i < 9; i++) {
        var y = .1 + i * .23;
        a.push(P.cy(.1, .1, 4.5, 0, y - 2.25, -.08, '#fff', 8, [0, 0, PI / 2]));
        a.push(P.cy(.1, .1, 1.5, -2.17, y - .75, -.8, '#fff', 8, [PI / 2, 0, 0])); a.push(P.cy(.1, .1, 1.5, 2.17, y - .75, -.8, '#fff', 8, [PI / 2, 0, 0]));
      }
      return a;
    });
    // çatı: iki eğimli yüz (sırt z=-.8) + kar
    var roofW = 5.2, rl = 1.5;
    k.mm(g, 'c_chRoof', k.wood('#4a2e1c', .7), function () { return [P.box(roofW, .12, rl, 0, 2.48, -1.39, '#fff', [-.62, 0, 0]), P.box(roofW, .12, rl, 0, 2.48, -.21, '#fff', [.62, 0, 0])]; });
    k.mm(g, 'c_chSnow', k.mat('#f4f8fc', .9), function () { return [P.box(roofW + .1, .12, rl + .04, 0, 2.58, -1.39, '#fff', [-.62, 0, 0]), P.box(roofW + .1, .12, rl + .04, 0, 2.58, -.21, '#fff', [.62, 0, 0]), P.box(.5, .12, .5, 1.4, 3.66, -1.1)]; });
    k.mm(g, 'c_chChim', k.mat('#6f6a62', .9), function () { return [P.box(.42, 1.4, .42, 1.4, 2.3, -1.1)]; });
    noShadow(k.mm(g, 'c_chWin', k.emis('#ffd9a0', '#ffb45a', 1.3), function () { return [P.box(.8, .7, .04, -1.3, .9, .03), P.box(.8, .7, .04, 1.3, .9, .03)]; }));
    k.mm(g, 'c_chFrame', k.mat('#f4efe6', .6), function () { return [P.box(.04, .74, .06, -1.3, .88, .05), P.box(.84, .04, .06, -1.3, 1.23, .05), P.box(.04, .74, .06, 1.3, .88, .05), P.box(.84, .04, .06, 1.3, 1.23, .05)]; });
    k.mm(g, 'c_chDoor', k.wood('#5a3420', .6), function () { return [P.box(.7, 1.45, .05, 0, .2, .03)]; });
    // güverte ve bank
    k.mm(g, 'c_chDeck', k.wood('#a8784a', .65), function () { var a = []; for (var i = 0; i < 6; i++) a.push(P.box(4.9, .2, .23, 0, 0, .12 + i * .24)); return a; });
    var seats = [[-1.2, .95, 0, .66], [-.5, .95, 0, .66]];
    k.mm(g, 'c_chBench', k.wood('#6b4a2a', .7), function () { return [P.box(1.6, .06, .42, -.85, .62, .95), P.box(1.6, .45, .06, -.85, .68, .74), P.box(.06, .42, .4, -1.6, .2, .95), P.box(.06, .42, .4, -.1, .2, .95)]; });
    k.mm(g, 'c_chRail', k.wood('#6b4a2a', .7), function () { var a = [P.box(1.3, .06, .06, 1.75, .95, 1.42)]; for (var i = 0; i < 4; i++) a.push(P.box(.06, .75, .06, 1.15 + i * .4, .2, 1.42)); return a; });
    k.mm(g, 'c_chLantern', k.vc(.4), function () { return [P.box(.16, .24, .16, .6, .2, .4, '#2b2e33'), P.box(.12, .18, .12, .6, .23, .4, '#ffd27a')]; });
    var L = new T.PointLight('#ffb45a', .5, 6, 1.6); L.position.set(0, 1.4, .8); g.add(L);
    g.userData.seats = seats; g.userData.seatH = .66;
  };
  /* c_pine 1x1: karlı çam; kind 'b' daha uzun */
  M.c_pine = function (k, g, W, D, o) {
    var P = k.P, tall = o.kind === 'b', s = tall ? 1.3 : 1;
    k.mm(g, 'c_pnTree' + (tall ? 'b' : 'a'), k.vc(.85), function () {
      var a = [P.cy(.07, .09, .5 * s, 0, 0, 0, '#5a3e2a', 6)];
      [[.62, .4], [.5, 1.0], [.36, 1.55], [.22, 2.0]].forEach(function (q, i) {
        a.push(P.cy(0, q[0] * s, .8 * s, 0, q[1] * s, 0, i % 2 ? '#2f5a42' : '#2a4f3a', 9));
        a.push(P.cy(0, q[0] * s * .7, .38 * s, 0, (q[1] + .48) * s, 0, '#f2f6fa', 9));
      });
      return a;
    });
  };
  /* c_hottub 2x2: ahşap sıcak küvet, buhar; seats 0: -x, 1: +x (karşılıklı, suyun içinde) */
  M.c_hottub = function (k, g, W, D, o) {
    var P = k.P, T = k.T;
    k.mm(g, 'c_htWood', k.wood('#8a5a34', .65), function () { var a = []; for (var i = 0; i < 20; i++) { var an = i * PI / 10; a.push(P.box(.26, .72, .08, Math.cos(an) * .84, 0, Math.sin(an) * .84, '#fff', [0, -an + PI / 2, 0])); } a.push(P.tor(.84, .05, 0, .72, 0, '#fff', [PI / 2, 0, 0], PI * 2, 24)); return a; });
    k.mm(g, 'c_htBand', k.mat('#2b2e33', .4, .6), function () { return [P.tor(.88, .015, 0, .2, 0, '#fff', [PI / 2, 0, 0], PI * 2, 24), P.tor(.88, .015, 0, .55, 0, '#fff', [PI / 2, 0, 0], PI * 2, 24)]; });
    var wm = k.tmat('c_htWater', function () { return new T.MeshStandardMaterial({ color: '#6fd0e6', emissive: '#2a8fb0', emissiveIntensity: .35, roughness: .1, metalness: .1 }); });
    var wt = k.add(g, new T.CircleGeometry(.78, 24), '#fff', { mat: wm }, 0, .62, 0); wt.rotation.x = -PI / 2; wt.castShadow = false;
    var sm = k.tmat('c_htSteam', function () { return new T.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: .22, depthWrite: false, roughness: 1 }); });
    noShadow(k.mm(g, 'c_htSteamG', sm, function () { var a = [], r = rng(9); for (var i = 0; i < 7; i++) a.push(P.sp(.2 + r() * .15, (r() - .5) * .9, .95 + r() * .6, (r() - .5) * .9, '#fff', 8)); return a; }));
    g.userData.seats = [[-.42, 0, PI / 2, .34], [.42, 0, -PI / 2, .34]]; g.userData.seatH = .34;
  };
  /* c_firepit 2x2: taş ateş çukuru (alev parlar), iki kütük bank; seats 0: -x, 1: +x (ateşe bakar) */
  M.c_firepit = function (k, g, W, D, o) {
    var P = k.P, T = k.T;
    k.mm(g, 'c_fpStones', k.vc(.95), function () { var a = [], r = rng(17); for (var i = 0; i < 12; i++) { var an = i * PI / 6; a.push(P.sp(.1 + r() * .04, Math.cos(an) * .32, .06, Math.sin(an) * .32, r() < .5 ? '#7d7a74' : '#5f5c57', 7, [1, .7, 1])); } return a; });
    k.mm(g, 'c_fpLogs', k.wood('#5a3e2a', .8), function () { return [P.cy(.05, .05, .5, 0, -.17, 0, '#fff', 7, [0, .5, PI / 2]), P.cy(.05, .05, .5, 0, -.17, 0, '#fff', 7, [0, -.7, PI / 2]), P.cy(.17, .17, 1.3, -.78, -.48, 0, '#fff', 10, [PI / 2, 0, 0]), P.cy(.17, .17, 1.3, .78, -.48, 0, '#fff', 10, [PI / 2, 0, 0])]; });
    noShadow(k.mm(g, 'c_fpFlame', k.emis('#ffcf6a', '#ff8a1a', 2.4), function () { return [P.cy(0, .13, .45, 0, .1, 0, '#fff', 8), P.cy(0, .09, .32, .08, .1, .05, '#fff', 7), P.cy(0, .08, .3, -.07, .1, -.05, '#fff', 7)]; }));
    var L = new T.PointLight('#ff9a3a', .9, 5, 1.6); L.position.set(0, .7, 0); g.add(L);
    g.userData.seats = [[-.78, 0, PI / 2, .36], [.78, 0, -PI / 2, .36]]; g.userData.seatH = .36;
  };
  /* c_lift 2x2: telesiyej direği; halat ve sandalyeler dağa (-z) doğru uzanır */
  M.c_lift = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'c_lfPole', k.mat('#c9ced4', .35, .7), function () { return [P.cy(.12, .16, 4.2, 0, 0, 0, '#fff', 10), P.box(2.2, .14, .14, 0, 4.1, 0), P.cy(.12, .12, .06, -1.0, 4.0, 0, '#fff', 10, [0, 0, PI / 2]), P.cy(.12, .12, .06, 1.0, 4.0, 0, '#fff', 10, [0, 0, PI / 2])]; });
    k.mm(g, 'c_lfCable', k.mat('#2b2e33', .5, .4), function () { return [P.tube([-1.0, 4.0, 4], [-1.0, 7.5, -22], .015, '#fff', 4), P.tube([1.0, 4.0, 4], [1.0, 7.5, -22], .015, '#fff', 4)]; });
    k.mm(g, 'c_lfChairs', k.vc(.5, .3), function () {
      var a = [];
      [[-1.0, -3], [1.0, -8], [-1.0, -13], [1.0, -1]].forEach(function (q, i) {
        var t = (4 - q[1]) / 26, y = 4.0 + t * 3.5;
        a.push(P.cy(.012, .012, .9, q[0], y - .9, q[1], '#2b2e33', 4)); a.push(P.box(.6, .06, .35, q[0], y - 1.0, q[1], i % 2 ? '#c8322b' : '#2f6fb5')); a.push(P.box(.6, .4, .05, q[0], y - .95, q[1] - .17, i % 2 ? '#c8322b' : '#2f6fb5'));
      });
      return a;
    });
  };
  /* c_snowman 1x1 */
  M.c_snowman = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'c_smBody', k.mat('#f6f9fc', .9), function () { return [P.sp(.32, 0, .3, 0, '#fff', 12), P.sp(.24, 0, .78, 0, '#fff', 12), P.sp(.17, 0, 1.12, 0, '#fff', 12)]; });
    k.mm(g, 'c_smBits', k.vc(.6), function () { return [P.cy(0, .035, .2, 0, 1.08, .25, '#f28c1a', 6, [PI / 2, 0, 0]), P.sp(.025, -.06, 1.17, .15, '#1d1d20', 6), P.sp(.025, .06, 1.17, .15, '#1d1d20', 6), P.tor(.16, .045, 0, .97, 0, '#c8322b', [PI / 2, 0, 0]), P.box(.08, .35, .06, .12, .9, .16, '#c8322b', [0, 0, .2]), P.cy(.13, .13, .2, 0, 1.26, 0, '#1d1d20', 12), P.cy(.2, .2, .02, 0, 1.26, 0, '#1d1d20', 12), P.tube([.22, .8, 0], [.5, 1.0, 0], .015, '#5a3e2a', 4), P.tube([-.22, .8, 0], [-.5, 1.05, 0], .015, '#5a3e2a', 4)]; });
  };
  /* c_skirack 1x1: kayak ve batonlar rafı */
  M.c_skirack = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'c_skFrame', k.wood('#6b4a2a', .7), function () { return [P.box(.9, .06, .1, 0, .9, -.2), P.box(.9, .06, .1, 0, .2, -.2), P.box(.06, 1.05, .08, -.42, 0, -.2), P.box(.06, 1.05, .08, .42, 0, -.2)]; });
    k.mm(g, 'c_skSkis', k.vc(.4), function () { var a = [], c = ['#c8322b', '#2f6fb5', '#f2d43a']; for (var i = 0; i < 3; i++) { a.push(P.box(.07, 1.55, .02, -.28 + i * .26, .05, -.13, c[i], [-.12, 0, 0])); a.push(P.box(.07, 1.55, .02, -.2 + i * .26, .05, -.13, c[i], [-.12, 0, 0])); } return a; });
  };

  /* ================= çöl vahası ================= */
  /* c_tent 4x3: lüks çadır: dört direk, kumaş tavan, halı, minderler, alçak masa ve fenerler; seats 0: -x, 1: +x (masaya bakar) */
  M.c_tent = function (k, g, W, D, o) {
    var P = k.P, T = k.T;
    k.mm(g, 'c_tnPoles', k.wood('#6b4a2a', .6), function () { return [P.cy(.05, .05, 2.4, -1.8, 0, -1.3, '#fff', 8), P.cy(.05, .05, 2.4, 1.8, 0, -1.3, '#fff', 8), P.cy(.05, .05, 2.1, -1.8, 0, 1.3, '#fff', 8), P.cy(.05, .05, 2.1, 1.8, 0, 1.3, '#fff', 8), P.cy(.06, .06, 2.9, 0, 0, -1.3, '#fff', 8)]; });
    var cloth = k.dbl('#f1e4c8', .9);
    var c1 = k.add(g, new T.PlaneGeometry(3.9, 2.75), '#fff', { mat: cloth }, 0, 2.55, 0); c1.rotation.x = -PI / 2 + .1;
    k.mm(g, 'c_tnTrim', k.vc(.8), function () { var a = []; for (var i = 0; i < 13; i++) a.push(P.box(.3, .22, .02, -1.8 + i * .3, 2.0, 1.36, i % 2 ? '#a83a2a' : '#e0a64a')); return a; });
    var rug = k.ctex('c_tnRug', 128, 128, function (c, w, h) {
      c.fillStyle = '#8a2a22'; c.fillRect(0, 0, w, h); c.strokeStyle = '#e0a64a'; c.lineWidth = 6; c.strokeRect(8, 8, w - 16, h - 16);
      c.fillStyle = '#1f3a6a'; c.beginPath(); c.moveTo(w / 2, 22); c.lineTo(w - 22, h / 2); c.lineTo(w / 2, h - 22); c.lineTo(22, h / 2); c.fill();
      c.fillStyle = '#e0a64a'; c.beginPath(); c.arc(w / 2, h / 2, 12, 0, PI * 2); c.fill();
    });
    flat(k, g, 3.4, 2.4, 0, .015, 0, k.texMat('c_tnRugM', rug, { roughness: .95 })).receiveShadow = true;
    var seats = [[-.85, -.1, PI / 2, .26], [.85, -.1, -PI / 2, .26]];
    k.mm(g, 'c_tnCush', k.vc(.9), function () { var a = []; seats.forEach(function (s, i) { a.push(P.rb(.55, .22, .55, .08, s[0], .02, s[1], i ? '#2f5a7a' : '#a83a2a')); a.push(P.rb(.5, .4, .14, .06, s[0] + (i ? .3 : -.3), .12, s[1], '#e0a64a', [0, PI / 2, 0])); }); a.push(P.rb(.5, .18, .5, .08, 0, .02, -.95, '#6a2a5a')); return a; });
    k.mm(g, 'c_tnTable', k.mat('#c9a24a', .3, .8), function () { return [P.cy(.36, .36, .03, 0, .3, -.1, '#fff', 18), P.cy(.05, .1, .3, 0, 0, -.1, '#fff', 10), P.cy(.05, .04, .16, -.12, .33, -.1, '#fff', 10), P.sp(.05, -.12, .52, -.1, '#fff', 8), P.cy(.03, .025, .06, .1, .33, -.02, '#fff', 8), P.cy(.03, .025, .06, .14, .33, -.2, '#fff', 8)]; });
    noShadow(k.mm(g, 'c_tnLamps', k.emis('#ffd27a', '#ffaa3a', 1.6), function () { return [P.sp(.09, -1.8, 1.7, 1.3, '#fff', 8), P.sp(.09, 1.8, 1.7, 1.3, '#fff', 8), P.sp(.08, 0, 2.0, -.1, '#fff', 8)]; }));
    g.userData.seats = seats; g.userData.seatH = .26;
  };
  /* c_pool 4x2: sonsuzluk havuzu: taş kenar, turkuaz su */
  M.c_pool = function (k, g, W, D, o) {
    var P = k.P, T = k.T;
    k.mm(g, 'c_plEdge', k.mat('#efe6d4', .8), function () { return [P.box(4, .18, .18, 0, 0, -.91), P.box(4, .18, .18, 0, 0, .91), P.box(.18, .18, 1.64, -1.91, 0, 0), P.box(.18, .18, 1.64, 1.91, 0, 0)]; });
    var wm = k.tmat('c_plWater', function () { return new T.MeshStandardMaterial({ color: '#4fd0e0', emissive: '#1a90b0', emissiveIntensity: .3, roughness: .08, metalness: .1 }); });
    flat(k, g, 3.64, 1.64, 0, .12, 0, wm);
    k.mm(g, 'c_plLadder', k.mat('#d8dde3', .25, .9), function () { return [P.tube([1.45, .1, .78], [1.45, .7, .95], .02, '#fff', 6), P.tube([1.7, .1, .78], [1.7, .7, .95], .02, '#fff', 6)]; });
  };
  /* c_camel 2x1: süslü eyerli deve (sağ, +x yönüne bakar) */
  M.c_camel = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'c_cmBody', k.mat('#c89a5a', .85), function () {
      var a = [P.sp(.42, -.05, 1.25, 0, '#fff', 12, [1.6, .9, .9]), P.sp(.26, -.1, 1.62, 0, '#fff', 10, [1, .9, .9]), P.tube([.5, 1.3, 0], [.78, 1.9, 0], .1, '#fff', 8, .14), P.sp(.14, .88, 1.95, 0, '#fff', 8, [1.5, .9, .9])];
      [[-.45, -.15], [-.45, .15], [.35, -.15], [.35, .15]].forEach(function (q) { a.push(P.tube([q[0], 1.05, q[1]], [q[0], 0, q[1]], .055, '#fff', 6, .045)); });
      return a;
    });
    k.mm(g, 'c_cmSaddle', k.vc(.8), function () { return [P.box(.7, .06, .9, -.1, 1.68, 0, '#a83a2a'), P.box(.72, .05, .92, -.1, 1.66, 0, '#e0a64a'), P.box(.5, .25, .04, -.1, 1.45, .44, '#1f3a6a'), P.box(.5, .25, .04, -.1, 1.45, -.44, '#1f3a6a'), P.sp(.025, .98, 1.98, .07, '#1d1d20', 6), P.sp(.025, .98, 1.98, -.07, '#1d1d20', 6)]; });
  };
  /* c_buggy 2x2: kum arabası (çelik kafes, büyük tekerler) */
  M.c_buggy = function (k, g, W, D, o) {
    var P = k.P, col = o.col || '#f28c1a';
    k.mm(g, 'c_bgBody' + col, k.mat(col, .45, .3), function () { return [P.box(.9, .25, 1.4, 0, .35, 0), P.box(.8, .15, .4, 0, .55, .6, '#fff', [-.3, 0, 0])]; });
    k.mm(g, 'c_bgCage', k.mat('#2b2e33', .4, .6), function () { return [P.tube([-.42, .6, -.45], [-.35, 1.35, -.2], .025, '#fff', 6), P.tube([.42, .6, -.45], [.35, 1.35, -.2], .025, '#fff', 6), P.tube([-.42, .6, .35], [-.35, 1.35, .05], .025, '#fff', 6), P.tube([.42, .6, .35], [.35, 1.35, .05], .025, '#fff', 6), P.tube([-.35, 1.35, -.2], [.35, 1.35, -.2], .025, '#fff', 6), P.tube([-.35, 1.35, .05], [.35, 1.35, .05], .025, '#fff', 6), P.box(.5, .4, .08, 0, .6, -.3), P.box(.5, .06, .4, 0, .6, -.1)]; });
    k.mm(g, 'c_bgWheels', k.vc(.85), function () { var a = []; [[-.55, -.5], [.55, -.5], [-.55, .55], [.55, .55]].forEach(function (q) { a.push(P.cy(.32, .32, .26, q[0], .32 - .13, q[1], '#1d1d20', 14, [0, 0, PI / 2])); a.push(P.cy(.14, .14, .27, q[0], .32 - .135, q[1], '#c9ced4', 10, [0, 0, PI / 2])); }); return a; });
  };
  /* c_lantern 1x1: pirinç ayaklı fener */
  M.c_lantern = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'c_ltPost', k.mat('#9a7a3a', .35, .8), function () { return [P.cy(.16, .2, .06, 0, 0, 0, '#fff', 12), P.cy(.03, .03, 1.4, 0, .06, 0, '#fff', 8), P.cy(.16, .12, .06, 0, 1.46, 0, '#fff', 10), P.cy(0, .18, .22, 0, 1.92, 0, '#fff', 8)]; });
    noShadow(k.mm(g, 'c_ltGlow', k.emis('#ffd9a0', '#ffaa3a', 1.8), function () { return [P.cy(.12, .12, .4, 0, 1.52, 0, '#fff', 8)]; }));
  };

  /* ================= düğün ================= */
  /* c_arch 3x1: çiçekli düğün kemeri (arka), önünde küçük masa; seats 0: -x, 1: +x (çift kemerin altında karşılıklı durur) */
  M.c_arch = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'c_arFrame', k.mat('#f6f3ec', .5), function () { return [P.cy(.05, .06, 2.2, -1.1, 0, -.2, '#fff', 8), P.cy(.05, .06, 2.2, 1.1, 0, -.2, '#fff', 8), P.tor(1.1, .05, 0, 2.2, -.2, '#fff', [0, 0, 0], PI, 18), P.box(.7, .75, .35, 0, 0, .1)]; });
    k.mm(g, 'c_arFlow', k.vc(.8), function () {
      var a = [], r = rng(77), cols = ['#f6f3ec', '#f2b6c8', '#e86a8a', '#f6f3ec', '#6aa84f'];
      for (var i = 0; i < 46; i++) { var t = r(), an = PI * t, x, y; if (i < 26) { x = Math.cos(an) * 1.1; y = 2.2 + Math.sin(an) * 1.1; } else { x = (i % 2 ? -1.1 : 1.1); y = .2 + r() * 2.0; } a.push(P.sp(.09 + r() * .07, x + (r() - .5) * .12, y, -.2 + (r() - .5) * .15, cols[i % cols.length], 7)); }
      a.push(P.sp(.1, -.15, .8, .1, '#e86a8a', 7)); a.push(P.sp(.1, .12, .82, .12, '#f6f3ec', 7)); a.push(P.cy(.04, .04, .14, .2, .75, .05, '#f6f3ec', 8));
      return a;
    });
    g.userData.seats = [[-.6, .32, PI / 2], [.6, .32, -PI / 2]];
  };
  /* c_aisle 1x5 (yürünür): beyaz yol halısı ve gül yaprakları */
  M.c_aisle = function (k, g, W, D, o) {
    var P = k.P;
    flat(k, g, .8, D - .1, 0, .025, 0, k.mat('#f7f4ee', .8));
    noShadow(k.mm(g, 'c_alPetals' + D, k.vc(.8), function () { var a = [], r = rng(5); for (var i = 0; i < 40; i++) a.push(P.box(.05, .006, .04, (r() - .5) * .9, .03, (r() - .5) * (D - .2), r() < .6 ? '#e86a8a' : '#f2b6c8', [0, r() * 3, 0])); return a; }));
  };
  /* c_wchairs 3x2: iki sıra üçer beyaz sandalye (konuklar kemere, -z'ye bakar); seats 0-2 ön sıra, 3-5 arka sıra */
  M.c_wchairs = function (k, g, W, D, o) {
    var P = k.P, seats = [];
    [-.5, .5].forEach(function (z) { [-1, 0, 1].forEach(function (x) { seats.push([x * .95, z, PI]); }); });
    k.mm(g, 'c_wcChairs', k.mat('#f6f3ec', .5), function () {
      var a = [];
      seats.forEach(function (s) { a.push(P.box(.4, .04, .38, s[0], .44, s[1])); a.push(P.box(.4, .5, .04, s[0], .47, s[1] + .18)); [[-.17, -.16], [.17, -.16], [-.17, .16], [.17, .16]].forEach(function (q) { a.push(P.cy(.015, .015, .44, s[0] + q[0], 0, s[1] + q[1], '#fff', 5)); }); });
      return a;
    });
    k.mm(g, 'c_wcBows', k.vc(.7), function () { var a = []; seats.forEach(function (s) { a.push(P.sp(.07, s[0] - .14, .82, s[1] + .21, '#e86a8a', 6, [1.4, .7, .5])); a.push(P.sp(.07, s[0] + .14, .82, s[1] + .21, '#e86a8a', 6, [1.4, .7, .5])); a.push(P.sp(.045, s[0], .82, s[1] + .22, '#d6337f', 6)); }); return a; });
    g.userData.seats = seats; g.userData.seatH = .46;
  };
  /* c_cake 1x1: düğün pastası (3 kat) masada; seats 0, 1: önde yan yana (pastaya, -z'ye bakar) */
  M.c_cake = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'c_ckTable', k.mat('#f7f4ee', .8), function () { return [P.cy(.42, .45, .76, 0, 0, 0, '#fff', 16)]; });
    k.mm(g, 'c_ckCake', k.vc(.6), function () { return [P.cy(.26, .26, .2, 0, .76, 0, '#fbf6ee', 18), P.cy(.19, .19, .18, 0, .96, 0, '#fbf6ee', 18), P.cy(.12, .12, .16, 0, 1.14, 0, '#fbf6ee', 16), P.tor(.26, .015, 0, .78, 0, '#e8c9a8', [PI / 2, 0, 0]), P.tor(.19, .015, 0, .98, 0, '#e8c9a8', [PI / 2, 0, 0]), P.sp(.04, -.05, 1.33, 0, '#e86a8a', 6), P.sp(.035, .05, 1.33, .02, '#f2b6c8', 6), P.box(.25, .01, .04, .2, .77, .3, '#c9ced4', [0, .5, 0])]; });
    g.userData.seats = [[-.32, .72, PI], [.32, .72, PI]];
  };
  /* c_wtable 3x2: uzun ziyafet masası (beyaz örtü, mumlar); seats 0,1 arka (+z'ye bakar), 2,3 ön (-z'ye bakar) */
  M.c_wtable = function (k, g, W, D, o) {
    var P = k.P, seats = [[-.7, -.68, 0], [.7, -.68, 0], [-.7, .68, PI], [.7, .68, PI]];
    k.mm(g, 'c_wtCloth', k.mat('#f7f4ee', .85), function () { return [P.box(2.6, .74, .9, 0, 0, 0)]; });
    k.mm(g, 'c_wtRun', k.mat('#c9a24a', .4, .5), function () { return [P.box(2.62, .01, .3, 0, .74, 0)]; });
    k.mm(g, 'c_wtSet', k.vc(.4, .2), function () { var a = []; seats.forEach(function (s) { a.push(P.cy(.12, .12, .015, s[0], .745, s[1] * .45, '#f4f4f2', 14)); a.push(P.cy(.03, .02, .12, s[0] + .18, .745, s[1] * .45, '#dfe7ef', 8)); }); [-1, 0, 1].forEach(function (x) { a.push(P.cy(.025, .025, .22, x * .9, .75, 0, '#fbf6ee', 8)); a.push(P.sp(.08, x * .9 + .25, .82, 0, '#e86a8a', 7)); }); return a; });
    noShadow(k.mm(g, 'c_wtFlames', k.flame(), function () { return [-1, 0, 1].map(function (x) { return P.sp(.022, x * .9, 1.0, 0, '#fff', 6, [1, 1.6, 1]); }); }));
    k.mm(g, 'c_wtChairs', k.mat('#f6f3ec', .5), function () { var a = []; seats.forEach(function (s) { var bz = s[1] < 0 ? s[1] - .18 : s[1] + .18; a.push(P.box(.4, .04, .38, s[0], .44, s[1])); a.push(P.box(.4, .5, .04, s[0], .47, bz)); [[-.17, -.16], [.17, -.16], [-.17, .16], [.17, .16]].forEach(function (q) { a.push(P.cy(.015, .015, .44, s[0] + q[0], 0, s[1] + q[1], '#fff', 5)); }); }); return a; });
    g.userData.seats = seats; g.userData.seatH = .46;
  };
  /* c_lights 1x1: ahşap direk ve asılı sıcak ampuller */
  M.c_lights = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'c_lgPost', k.wood('#6b4a2a', .7), function () { return [P.box(.1, 2.5, .1, 0, 0, 0), P.box(.5, .06, .06, .2, 2.35, 0)]; });
    noShadow(k.mm(g, 'c_lgBulbs', k.emis('#fff1c8', '#ffd27a', 1.8), function () { var a = []; for (var i = 0; i < 6; i++) a.push(P.sp(.045, .42 - i * .12, 2.25 - Math.sin(i / 5 * PI) * .25, .05, '#fff', 7)); return a; }));
  };
  /* c_dance 4x3 (yürünür): ahşap dans pisti, kenarlarda ışık; seats 0: -x, 1: +x (çift ortada karşılıklı dans eder) */
  M.c_dance = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'c_dnFloor' + W + 'x' + D, k.wood('#b88a5a', .45), function () { var a = []; for (var i = 0; i < W * 4; i++) a.push(P.box(.235, .03, D - .1, -W / 2 + .14 + i * .25, .005, 0)); return a; }).castShadow = false;
    noShadow(k.mm(g, 'c_dnEdge' + W + 'x' + D, k.emis('#fff1c8', '#ffd27a', 1.2), function () { return [P.box(W, .02, .04, 0, .02, -D / 2 + .02), P.box(W, .02, .04, 0, .02, D / 2 - .02), P.box(.04, .02, D, -W / 2 + .02, .02, 0), P.box(.04, .02, D, W / 2 - .02, .02, 0)]; }));
    g.userData.seats = [[-.36, 0, PI / 2], [.36, 0, -PI / 2]];
  };

  /* ================= podyum (moda haftası) ================= */
  /* c_runway 3x9 (yürünür): parlak siyah podyum, LED kenarlar (userData.mats: neon mekânda nabız gibi atar) */
  M.c_runway = function (k, g, W, D, o) {
    var P = k.P, T = k.T;
    k.mm(g, 'c_rwTop' + D, k.mat('#0e0e12', .15, .3), function () { return [P.box(W - .9, .04, D - .05, 0, 0, 0)]; }).castShadow = false;
    var m1 = new T.MeshStandardMaterial({ color: '#000000', emissive: '#ffffff', emissiveIntensity: 1, roughness: .4 });
    var m2 = new T.MeshStandardMaterial({ color: '#000000', emissive: '#ff3fa4', emissiveIntensity: 1, roughness: .4 });
    var e1 = k.add(g, new T.BoxGeometry(.05, .03, D - .1), '#fff', { mat: m1 }, -(W - .9) / 2, .02, 0); e1.castShadow = false;
    var e2 = k.add(g, new T.BoxGeometry(.05, .03, D - .1), '#fff', { mat: m1 }, (W - .9) / 2, .02, 0); e2.castShadow = false;
    var c1 = k.add(g, new T.BoxGeometry(.03, .01, D - .4), '#fff', { mat: m2 }, 0, .045, 0); c1.castShadow = false;
    g.userData.mats = [m1, m2];
  };
  /* c_logo 5x1: podyum başındaki ışıklı dev ekran (yıldızlı monogram), ortasında perdeli giriş */
  M.c_logo = function (k, g, W, D, o) {
    var P = k.P, T = k.T;
    k.B(g, 4.9, 2.6, .14, 0, 0, -.35, '#0a0a0e', { r: .5, sharp: true });
    var tx = k.ctex('c_lgTex', 512, 256, function (c, w, h) {
      var gr = c.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#1a0b2e'); gr.addColorStop(.5, '#3a0b4a'); gr.addColorStop(1, '#0b1a3a'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
      var r = rng(21); for (var i = 0; i < 60; i++) { c.globalAlpha = .3 + r() * .7; star(c, r() * w, r() * h, 2 + r() * 5, r() < .5 ? '#ffffff' : '#ffcf3f'); }
      c.globalAlpha = 1; star(c, w / 2, h * .42, 58, '#ffcf3f');
      c.strokeStyle = '#ff3fa4'; c.lineWidth = 5; c.strokeRect(14, 14, w - 28, h - 28);
      c.fillStyle = '#ffffff'; c.font = '800 34px Barlow, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('S  ★  F', w / 2, h * .82);
    });
    noShadow(k.add(g, new T.PlaneGeometry(4.6, 2.3), '#fff', { mat: glowMat(k, 'c_lgMat', tx, .9) }, 0, 1.4, -.27));
    k.mm(g, 'c_lgCurt', k.mat('#14141a', .9), function () { var a = []; for (var i = 0; i < 9; i++) a.push(P.cy(.05, .05, 2.25, -.42 + i * .105, 0, -.18 + (i % 2) * .03, '#fff', 6)); return a; });
  };
  /* c_frow 5x1: ön sıra bankı (oturanlar +z'ye bakar); seats 0-4 */
  M.c_frow = function (k, g, W, D, o) {
    var P = k.P, seats = [];
    for (var i = 0; i < 5; i++) seats.push([-2 + i, 0, 0]);
    k.mm(g, 'c_frBench', k.mat('#f4f4f2', .45), function () { return [P.rb(4.8, .1, .44, .03, 0, .36, -.02), P.box(4.8, .36, .06, 0, 0, -.2)]; });
    k.mm(g, 'c_frCush', k.mat('#1d1d20', .8), function () { return [P.rb(4.7, .06, .4, .02, 0, .46, -.02)]; });
    k.mm(g, 'c_frCards', k.vc(.6), function () { return seats.map(function (s) { return P.box(.16, .005, .1, s[0] + .15, .52, .05, '#f6f3ec', [0, .3, 0]); }); });
    g.userData.seats = seats; g.userData.seatH = .5;
  };
  /* c_pit 3x1: fotoğrafçı platformu: alçak kürsü, tripodlar ve flaşlar (podyuma, -z'ye bakar) */
  M.c_pit = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'c_ptRiser', k.mat('#1d1d20', .7), function () { return [P.box(2.9, .2, .9, 0, 0, 0)]; });
    k.mm(g, 'c_ptCams', k.mat('#2b2b2e', .35, .6), function () { var a = []; [-1, 0, 1].forEach(function (x) { a.push(P.tube([x, .2, .2], [x - .15, 1.2, .1], .012, '#fff', 4)); a.push(P.tube([x, .2, .2], [x + .15, 1.2, .1], .012, '#fff', 4)); a.push(P.tube([x, .2, -.05], [x, 1.2, .1], .012, '#fff', 4)); a.push(P.box(.2, .14, .14, x, 1.2, .1)); a.push(P.cy(.05, .05, .14, x, 1.27, -.02, '#fff', 10, [PI / 2, 0, 0])); }); return a; });
    noShadow(k.mm(g, 'c_ptFlash', k.emis('#ffffff', '#e8f0ff', 1.6), function () { return [-1, 0, 1].map(function (x) { return P.box(.1, .05, .03, x, 1.36, .06); }); }));
  };

  /* ================= lansman ================= */
  function jerseyTex(k, col, num) {
    return k.ctex('c_jsT' + col + num, 256, 256, function (c, w, h) {
      c.fillStyle = '#0d1020'; c.fillRect(0, 0, w, h);
      var r = rng(num.length * 7 + 3); for (var i = 0; i < 40; i++) { c.globalAlpha = .25 + r() * .5; star(c, r() * w, r() * h, 1.5 + r() * 3, '#ffffff'); }
      c.globalAlpha = 1; c.fillStyle = col;
      c.beginPath(); c.moveTo(78, 46); c.lineTo(104, 36); c.quadraticCurveTo(128, 52, 152, 36); c.lineTo(178, 46); c.lineTo(214, 84); c.lineTo(190, 106); c.lineTo(176, 94); c.lineTo(176, 214); c.lineTo(80, 214); c.lineTo(80, 94); c.lineTo(66, 106); c.lineTo(42, 84); c.closePath(); c.fill();
      c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 4; c.stroke();
      c.fillStyle = '#ffffff'; c.font = '800 64px Barlow, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(num, 128, 140);
      star(c, 128, 236, 10, '#ffcf3f');
    });
  }
  /* c_lstage 5x2: lansman sahnesi: alçak platform, formalı dev ekran (kulüp rengi, o.kind = forma numarası), spot ışıkları */
  M.c_lstage = function (k, g, W, D, o) {
    var P = k.P, T = k.T, col = o.col || '#c8102e', num = String(o.kind || '10').slice(0, 2);
    k.mm(g, 'c_lsDeck', k.mat('#17171c', .3, .2), function () { return [P.box(4.9, .22, 1.9, 0, 0, 0)]; });
    noShadow(k.mm(g, 'c_lsEdge', k.emis('#000', '#ffcf3f', 1.3), function () { return [P.box(4.9, .03, .04, 0, .2, .96)]; }));
    k.B(g, 3.2, 2.3, .12, 0, .22, -.85, '#0a0a0e', { r: .5, sharp: true });
    noShadow(k.add(g, new T.PlaneGeometry(3.0, 2.1), '#fff', { mat: glowMat(k, 'c_lsScr' + col + num, jerseyTex(k, col, num), .85) }, 0, 1.37, -.78));
    k.mm(g, 'c_lsBanners' + col, k.vc(.7), function () { return [P.box(.7, 2.4, .05, -2.1, .22, -.85, col), P.box(.7, 2.4, .05, 2.1, .22, -.85, col), P.box(.72, .3, .06, -2.1, 2.3, -.84, '#ffcf3f'), P.box(.72, .3, .06, 2.1, 2.3, -.84, '#ffcf3f')]; });
    k.mm(g, 'c_lsCans', k.mat('#1d1d20', .4, .5), function () { var a = []; [-1.6, -.6, .6, 1.6].forEach(function (x) { a.push(P.cy(.06, .08, .18, x, .22, .75, '#fff', 10, [-.6, 0, 0])); }); return a; });
    var L = new T.PointLight('#fff1d0', .6, 8, 1.6); L.position.set(0, 2.6, 1.8); g.add(L);
  };
  /* c_boot 2x2: kaide üzerinde dev krampon heykeli (kulüp rengi) */
  M.c_boot = function (k, g, W, D, o) {
    var P = k.P, col = o.col || '#c8102e';
    k.mm(g, 'c_btPed', k.mat('#f4f4f2', .35, .1), function () { return [P.rb(1.3, .8, 1.3, .06, 0, 0, 0)]; });
    k.mm(g, 'c_btPlate', k.mat('#c9a24a', .3, .8), function () { return [P.box(.6, .14, .02, 0, .35, .66)]; });
    k.mm(g, 'c_btUpper' + col, k.mat(col, .35, .2), function () { return [P.sp(.42, .1, 1.18, 0, '#fff', 14, [1.5, .7, .75]), P.cy(.26, .3, .5, -.38, 1.1, 0, '#fff', 14), P.sp(.27, -.38, 1.58, 0, '#fff', 12, [1, .35, 1])]; });
    k.mm(g, 'c_btSole', k.vc(.5), function () { var a = [P.box(1.35, .08, .55, .02, .9, 0, '#1d1d20')]; for (var i = 0; i < 6; i++) a.push(P.cy(.04, .03, .1, -.5 + i * .22, .8, i % 2 ? .16 : -.16, '#d8dde3', 6)); return a; });
    k.mm(g, 'c_btLace', k.vc(.6), function () { var a = [P.box(.8, .05, .06, .05, 1.38, 0, '#f4f4f2', [0, 0, -.25])]; for (var i = 0; i < 5; i++) a.push(P.box(.04, .04, .26, -.25 + i * .14, 1.36 - i * .035, 0, '#f4f4f2')); a.push(P.box(.9, .1, .02, .12, 1.12, .31, '#ffcf3f', [0, 0, .18])); a.push(P.box(.9, .1, .02, .12, 1.12, -.31, '#ffcf3f', [0, 0, .18])); return a; });
  };
  /* c_jwall 3x1: duvar paneli, üç çerçeveli forma (kulüp rengi) */
  M.c_jwall = function (k, g, W, D, o) {
    var P = k.P, col = o.col || '#c8102e';
    k.mm(g, 'c_jwPanel', k.mat('#ecebe8', .6), function () { return [P.box(2.9, 2.2, .12, 0, 0, -.38)]; });
    k.mm(g, 'c_jwFrames', k.mat('#1d1d20', .4, .3), function () { return [-1, 0, 1].map(function (x) { return P.box(.78, .9, .05, x * .95, .95, -.3); }); });
    k.mm(g, 'c_jwShirts' + col, k.vc(.7), function () {
      var a = [];
      [-1, 0, 1].forEach(function (x, i) { var c = i === 1 ? '#f4f4f2' : col; a.push(P.box(.4, .6, .02, x * .95, 1.08, -.27, c)); a.push(P.box(.2, .16, .02, x * .95 - .27, 1.48, -.27, c, [0, 0, .5])); a.push(P.box(.2, .16, .02, x * .95 + .27, 1.48, -.27, c, [0, 0, -.5])); a.push(P.box(.12, .14, .021, x * .95, 1.3, -.265, i === 1 ? col : '#ffffff')); });
      return a;
    });
    k.mm(g, 'c_jwSpots', k.mat('#2b2e33', .4, .6), function () { return [-1, 0, 1].map(function (x) { return P.cy(.04, .06, .14, x * .95, 2.1, -.25, '#fff', 8, [.8, 0, 0]); }); });
  };
  /* c_rope 3x1: kadife ip ve pirinç direkler */
  M.c_rope = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'c_rpPosts', k.mat('#c9a24a', .25, .9), function () { var a = []; [-1.35, 0, 1.35].forEach(function (x) { a.push(P.cy(.14, .16, .04, x, 0, 0, '#fff', 12)); a.push(P.cy(.03, .03, .9, x, .04, 0, '#fff', 8)); a.push(P.sp(.05, x, .97, 0, '#fff', 8)); }); return a; });
    k.mm(g, 'c_rpRope', k.mat('#8a1a2a', .7), function () { var a = []; [[-1.35, 0], [0, 1.35]].forEach(function (q) { for (var i = 0; i < 6; i++) { var t0 = i / 6, t1 = (i + 1) / 6, x0 = q[0] + (q[1] - q[0]) * t0, x1 = q[0] + (q[1] - q[0]) * t1; a.push(P.tube([x0, .88 - Math.sin(t0 * PI) * .18, 0], [x1, .88 - Math.sin(t1 * PI) * .18, 0], .025, '#fff', 5)); } }); return a; });
  };
  /* c_signt 2x1: imza masası (arkasında sandalye, oturan +z'ye bakar; seats 0), formalar ve kalemler */
  M.c_signt = function (k, g, W, D, o) {
    var P = k.P, col = o.col || '#c8102e';
    k.mm(g, 'c_sgTable', k.mat('#1d1d20', .5), function () { return [P.box(1.7, .74, .5, 0, 0, .1)]; });
    k.mm(g, 'c_sgTop', k.mat('#f4f4f2', .5), function () { return [P.box(1.74, .03, .54, 0, .74, .1)]; });
    k.mm(g, 'c_sgJer' + col, k.vc(.7), function () { return [P.box(.5, .06, .36, -.5, .77, .12, col), P.box(.5, .02, .36, -.5, .83, .12, '#f4f4f2'), P.box(.45, .04, .3, .5, .77, .14, col), P.cy(.012, .012, .14, .15, .72, .2, '#1d1d20', 6, [0, 0, PI / 2]), P.box(.25, .1, .02, .55, .77, .34, '#ffcf3f')]; });
    k.mm(g, 'c_sgChair', k.mat('#2b2e33', .5), function () { return [P.box(.42, .05, .4, 0, .44, -.3), P.box(.42, .5, .05, 0, .46, -.5), P.cy(.025, .025, .44, 0, 0, -.3, '#fff', 6), P.cy(.2, .2, .03, 0, 0, -.3, '#fff', 12)]; });
    g.userData.seats = [[0, -.3, 0, .48]]; g.userData.seatH = .48;
  };

  /* ================= gala salonu ================= */
  /* c_rtable 2x2: yuvarlak gala masası (beyaz örtü, çiçek ve mumlar), 4 sandalye; seats: 0 arka (+z'ye bakar), 1 sağ, 2 ön, 3 sol (masaya bakar) */
  M.c_rtable = function (k, g, W, D, o) {
    var P = k.P, col = o.col || '#c9a24a', seats = [[0, -.72, 0], [.72, 0, -PI / 2], [0, .72, PI], [-.72, 0, PI / 2]];
    k.mm(g, 'c_rtCloth', k.mat('#f7f4ee', .85), function () { return [P.cy(.56, .62, .74, 0, 0, 0, '#fff', 22)]; });
    k.mm(g, 'c_rtCenter' + col, k.vc(.6), function () { var a = [P.cy(.04, .07, .28, 0, .74, 0, '#dfe7ef', 10)], r = rng(31); for (var i = 0; i < 9; i++) a.push(P.sp(.07, (r() - .5) * .22, 1.05 + r() * .12, (r() - .5) * .22, i % 3 ? '#f6f3ec' : '#e86a8a', 7)); seats.forEach(function (s) { a.push(P.cy(.12, .12, .012, s[0] * .55, .745, s[1] * .55, '#f4f4f2', 14)); a.push(P.cy(.025, .02, .12, s[0] * .55 + .12, .745, s[1] * .55 + .1, '#dfe7ef', 8)); }); a.push(P.cy(.015, .015, .17, .25, .745, -.2, col, 6)); a.push(P.cy(.015, .015, .17, -.25, .745, .2, col, 6)); return a; });
    noShadow(k.mm(g, 'c_rtFlame', k.flame(), function () { return [P.sp(.02, .25, .94, -.2, '#fff', 6, [1, 1.6, 1]), P.sp(.02, -.25, .94, .2, '#fff', 6, [1, 1.6, 1])]; }));
    k.mm(g, 'c_rtChairs' + col, k.mat(col, .35, .6), function () {
      var a = [];
      seats.forEach(function (s) { var bx = Math.sin(s[2]) * -.19, bz = Math.cos(s[2]) * -.19; a.push(P.box(.4, .05, .4, s[0], .44, s[1])); a.push(P.box(Math.abs(bx) > .1 ? .05 : .4, .52, Math.abs(bz) > .1 ? .05 : .4, s[0] + bx, .46, s[1] + bz)); [[-.16, -.16], [.16, -.16], [-.16, .16], [.16, .16]].forEach(function (q) { a.push(P.cy(.016, .016, .44, s[0] + q[0], 0, s[1] + q[1], '#fff', 5)); }); });
      return a;
    });
    g.userData.seats = seats; g.userData.seatH = .48;
  };
  /* c_lectern 1x1: konuşma kürsüsü (konuşmacı arkada, -z tarafında durur ve +z'ye bakar) */
  M.c_lectern = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'c_lcBody', k.wood('#3a2418', .5), function () { return [P.box(.55, 1.05, .4, 0, 0, 0), P.box(.62, .05, .5, 0, 1.05, -.02, '#fff', [-.25, 0, 0])]; });
    k.mm(g, 'c_lcMic', k.mat('#2b2b2e', .35, .6), function () { return [P.tube([0, 1.08, -.12], [0, 1.32, -.22], .01, '#fff', 5), P.sp(.03, 0, 1.34, -.23, '#fff', 8, [1, 1.3, 1])]; });
    k.mm(g, 'c_lcBadge', k.mat('#c9a24a', .3, .8), function () { return [P.cy(.12, .12, .02, 0, .6, .2, '#fff', 16, [PI / 2, 0, 0])]; });
  };
  /* c_piano 2x2: kuyruklu piyano, piyanist taburesi (seats 0: önde, -z'ye bakar) */
  M.c_piano = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'c_piBody', k.mat('#0e0e12', .15, .3), function () { return [P.rb(1.4, .32, 1.1, .1, 0, .62, -.15), P.rb(.9, .3, .55, .1, .2, .62, -.65), P.box(1.36, .03, 1.0, -.1, 1.25, -.35, '#fff', [-.5, 0, .1]), P.cy(.04, .05, .62, -.55, 0, -.55, '#fff', 8), P.cy(.04, .05, .62, .55, 0, -.55, '#fff', 8), P.cy(.04, .05, .62, 0, 0, .3, '#fff', 8), P.tube([.6, .94, .25], [.6, 1.3, -.2], .012, '#fff', 4)]; });
    k.mm(g, 'c_piKeys', k.vc(.4), function () { var a = [P.box(1.3, .03, .16, 0, .9, .42, '#f6f3ec')]; for (var i = 0; i < 18; i++) if (i % 7 !== 2 && i % 7 !== 6) a.push(P.box(.035, .03, .09, -.6 + i * .072, .925, .38, '#141418')); return a; });
    k.mm(g, 'c_piBench', k.mat('#0e0e12', .3, .2), function () { return [P.rb(.7, .08, .32, .03, 0, .42, .82), P.box(.05, .42, .05, -.3, 0, .72), P.box(.05, .42, .05, .3, 0, .72), P.box(.05, .42, .05, -.3, 0, .92), P.box(.05, .42, .05, .3, 0, .92)]; });
    g.userData.seats = [[0, .82, PI, .5]]; g.userData.seatH = .5;
  };
  /* c_champ 1x1: şampanya kulesi masada */
  M.c_champ = function (k, g, W, D, o) {
    var P = k.P, T = k.T;
    k.mm(g, 'c_chTable', k.mat('#f7f4ee', .8), function () { return [P.cy(.36, .4, .76, 0, 0, 0, '#fff', 16)]; });
    var gm = k.tmat('c_chGlass', function () { return new T.MeshStandardMaterial({ color: '#f2dc8a', emissive: '#c9a24a', emissiveIntensity: .25, roughness: .1, metalness: .3, transparent: true, opacity: .8 }); });
    k.mm(g, 'c_chGlasses', gm, function () { var a = []; [[0, 4, .2], [1, 3, .14], [2, 1, 0]].forEach(function (L) { var n = L[1], rr = L[2]; for (var i = 0; i < n; i++) { var an = i * PI * 2 / n; a.push(P.cy(.07, .03, .12, Math.cos(an) * rr, .76 + L[0] * .2, Math.sin(an) * rr, '#fff', 10)); a.push(P.cy(.008, .008, .08, Math.cos(an) * rr, .76 + L[0] * .2 - .0, Math.sin(an) * rr, '#fff', 4)); } }); return a; });
  };
  /* c_rcarpet 2x6 (yürünür): kırmızı halı, altın kenar */
  M.c_rcarpet = function (k, g, W, D, o) {
    var P = k.P;
    flat(k, g, W - .3, D - .1, 0, .022, 0, k.mat('#a3141e', .85)).receiveShadow = true;
    noShadow(k.mm(g, 'c_rcEdge' + D, k.mat('#c9a24a', .35, .7), function () { return [P.box(.05, .012, D - .1, -(W - .3) / 2, .02, 0), P.box(.05, .012, D - .1, (W - .3) / 2, .02, 0)]; }));
  };
  /* c_xtree 2x2: yılbaşı ağacı: ışıklar, süsler, yıldız, altında hediyeler */
  M.c_xtree = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'c_xtTree', k.vc(.85), function () { return [P.cy(.08, .1, .3, 0, 0, 0, '#5a3e2a', 8), P.cy(0, .8, 1.0, 0, .3, 0, '#2a5a3a', 12), P.cy(0, .62, .9, 0, .9, 0, '#2f6a42', 12), P.cy(0, .44, .8, 0, 1.45, 0, '#2a5a3a', 12)]; });
    k.mm(g, 'c_xtBalls', k.vc(.25, .4), function () { var a = [], r = rng(12), c = ['#c8322b', '#e0c23a', '#2f6fb5', '#d8dde3']; for (var i = 0; i < 24; i++) { var y = .45 + r() * 1.5, rad = (2.25 - y) / 1.95 * .78 + .02, an = r() * PI * 2; a.push(P.sp(.06, Math.cos(an) * rad, y, Math.sin(an) * rad, c[i % 4], 8)); } return a; });
    noShadow(k.mm(g, 'c_xtLights', k.emis('#fff1c8', '#ffd27a', 2), function () { var a = [], r = rng(19); for (var i = 0; i < 30; i++) { var y = .4 + r() * 1.6, rad = (2.25 - y) / 1.95 * .8 + .03, an = r() * PI * 2; a.push(P.sp(.025, Math.cos(an) * rad, y, Math.sin(an) * rad, '#fff', 5)); } a.push(P.sp(.13, 0, 2.3, 0, '#fff', 8, [1, 1, .4])); return a; }));
    k.mm(g, 'c_xtGifts', k.vc(.6), function () { return [P.box(.3, .25, .3, .55, 0, .45, '#c8322b'), P.box(.32, .04, .06, .55, .25, .45, '#e0c23a'), P.box(.25, .32, .25, -.5, 0, .5, '#2f6fb5'), P.box(.06, .33, .26, -.5, 0, .5, '#f4f4f2'), P.box(.35, .2, .25, .1, 0, .7, '#2fae6b')]; });
  };
  /* c_balloons 1x1: uçan balon demeti (o.col ana renk) */
  M.c_balloons = function (k, g, W, D, o) {
    var P = k.P, col = o.col || '#e86a8a';
    k.mm(g, 'c_blWeight', k.mat('#c9a24a', .3, .8), function () { return [P.box(.18, .12, .18, 0, 0, 0)]; });
    k.mm(g, 'c_blStrings', k.mat('#f4f4f2', .6), function () { return [[-.25, 2.0, .05], [.2, 2.2, -.1], [0, 2.45, .15], [.3, 1.85, .2], [-.15, 2.3, -.2]].map(function (q) { return P.tube([0, .12, 0], [q[0], q[1] - .2, q[2]], .004, '#fff', 3); }); });
    k.mm(g, 'c_blBalls' + col, k.vc(.25, .15), function () { var c = [col, '#f6f3ec', '#e0c23a', col, '#d8dde3']; return [[-.25, 2.0, .05], [.2, 2.2, -.1], [0, 2.45, .15], [.3, 1.85, .2], [-.15, 2.3, -.2]].map(function (q, i) { return P.sp(.2, q[0], q[1], q[2], c[i], 12, [1, 1.2, 1]); }); });
  };
  /* c_banner 3x1: iki direk arasında ışıklı afiş; o.kind: 'gala' yıldızlar, 'ny' yıl ve havai fişek (o.style yıl), 'found' kalp ve eller, 'cm' kalp ve top, 'fest' renkli */
  M.c_banner = function (k, g, W, D, o) {
    var P = k.P, T = k.T, kd = o.kind || 'gala', yr = String(o.style || '');
    k.mm(g, 'c_bnPosts', k.mat('#2b2e33', .4, .6), function () { return [P.cy(.04, .05, 2.7, -1.4, 0, 0, '#fff', 8), P.cy(.04, .05, 2.7, 1.4, 0, 0, '#fff', 8), P.cy(.16, .18, .05, -1.4, 0, 0, '#fff', 10), P.cy(.16, .18, .05, 1.4, 0, 0, '#fff', 10)]; });
    var tx = k.ctex('c_bnT' + kd + yr, 512, 192, function (c, w, h) {
      var bg = { gala: ['#140a24', '#3a1a4a'], ny: ['#0b1a3a', '#1a0b3a'], found: ['#f7f1e8', '#efe2d0'], cm: ['#0f5a2f', '#1f7a3f'], fest: ['#e04f8a', '#f2a93b'] }[kd] || ['#222', '#444'];
      var gr = c.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, bg[0]); gr.addColorStop(1, bg[1]); c.fillStyle = gr; c.fillRect(0, 0, w, h);
      var r = rng(kd.length * 11 + 5);
      c.textAlign = 'center'; c.textBaseline = 'middle';
      if (kd === 'gala') { for (var i = 0; i < 30; i++) star(c, r() * w, r() * h, 2 + r() * 6, r() < .5 ? '#ffcf3f' : '#ffffff'); c.fillStyle = '#ffcf3f'; c.font = '800 86px Barlow, sans-serif'; c.fillText('GALA', w / 2, h / 2 + 4); }
      else if (kd === 'ny') {
        for (var j = 0; j < 5; j++) { var fx = 40 + r() * (w - 80), fy = 30 + r() * 70, fc = ['#ffcf3f', '#ff3fa4', '#3fa9ff', '#3ddc84'][j % 4]; c.strokeStyle = fc; c.lineWidth = 3; for (var q = 0; q < 12; q++) { var an = q * PI / 6; c.beginPath(); c.moveTo(fx + Math.cos(an) * 8, fy + Math.sin(an) * 8); c.lineTo(fx + Math.cos(an) * 26, fy + Math.sin(an) * 26); c.stroke(); } }
        c.fillStyle = '#ffffff'; c.font = '800 92px Barlow, sans-serif'; c.fillText(yr || '★', w / 2, h / 2 + 18);
      } else if (kd === 'found') { heart(c, w / 2, h / 2 + 10, 70, '#e04f6a'); c.fillStyle = '#c9a24a'; for (var s2 = 0; s2 < 8; s2++) star(c, 60 + s2 * 56, 26 + (s2 % 2) * 140, 9, '#c9a24a'); }
      else if (kd === 'cm') { heart(c, w / 2 - 70, h / 2 + 10, 60, '#ff6f8a'); c.fillStyle = '#ffffff'; c.beginPath(); c.arc(w / 2 + 70, h / 2, 50, 0, PI * 2); c.fill(); c.fillStyle = '#1d1d20'; c.beginPath(); for (var p5 = 0; p5 < 5; p5++) { var a5 = -PI / 2 + p5 * PI * 2 / 5; c.lineTo(w / 2 + 70 + Math.cos(a5) * 18, h / 2 + Math.sin(a5) * 18); } c.fill(); }
      else { for (var f = 0; f < 14; f++) { c.fillStyle = ['#ffffff', '#ffcf3f', '#3fa9ff', '#3ddc84'][f % 4]; c.beginPath(); c.arc(r() * w, r() * h, 8 + r() * 18, 0, PI * 2); c.fill(); } star(c, w / 2, h / 2, 60, '#ffffff'); }
    });
    var lit = kd !== 'found';
    var m = lit ? glowMat(k, 'c_bnM' + kd + yr, tx, .7) : k.texMat('c_bnM' + kd, tx, { roughness: .7 });
    k.B(g, 2.76, 1.12, .06, 0, 1.45, -.02, '#1d1d20', { r: .6, sharp: true });
    noShadow(k.add(g, new T.PlaneGeometry(2.66, 1.0), '#fff', { mat: m }, 0, 2.01, .015));
  };

  /* ================= festival ve yardım maçı ================= */
  /* c_wheel 4x2: dönme dolap (renkli kabinler) */
  M.c_wheel = function (k, g, W, D, o) {
    var P = k.P, R = 2.6, cy = 3.0;
    k.mm(g, 'c_whLegs', k.mat('#e9e4da', .4, .4), function () { return [P.tube([-1.5, 0, -.5], [0, cy, -.5], .07, '#fff', 8), P.tube([1.5, 0, -.5], [0, cy, -.5], .07, '#fff', 8), P.tube([-1.5, 0, .5], [0, cy, .5], .07, '#fff', 8), P.tube([1.5, 0, .5], [0, cy, .5], .07, '#fff', 8), P.cy(.12, .12, 1.1, 0, cy - .55, 0, '#fff', 10, [PI / 2, 0, 0])]; });
    k.mm(g, 'c_whRim', k.mat('#3fa9ff', .35, .5), function () { var a = [P.tor(R, .04, 0, cy, -.25, '#fff', [0, 0, 0], PI * 2, 40), P.tor(R, .04, 0, cy, .25, '#fff', [0, 0, 0], PI * 2, 40)]; for (var i = 0; i < 12; i++) { var an = i * PI / 6; a.push(P.tube([0, cy, -.25], [Math.cos(an) * R, cy + Math.sin(an) * R, -.25], .02, '#fff', 4)); a.push(P.tube([0, cy, .25], [Math.cos(an) * R, cy + Math.sin(an) * R, .25], .02, '#fff', 4)); } return a; });
    k.mm(g, 'c_whCabs', k.vc(.5), function () { var a = [], c = ['#e04f8a', '#f2d24b', '#3ddc84', '#ff8a3d', '#9b6bff', '#3fa9ff']; for (var i = 0; i < 12; i++) { var an = i * PI / 6, x = Math.cos(an) * R, y = cy + Math.sin(an) * R; a.push(P.rb(.42, .38, .4, .06, x, y - .52, 0, c[i % 6])); a.push(P.cy(.012, .012, .16, x, y - .16, 0, '#2b2e33', 4)); } return a; });
    noShadow(k.mm(g, 'c_whBulbs', k.emis('#fff1c8', '#ffd27a', 1.6), function () { var a = []; for (var i = 0; i < 24; i++) { var an = i * PI / 12; a.push(P.sp(.04, Math.cos(an) * R, cy + Math.sin(an) * R, .3, '#fff', 5)); } return a; }));
  };
  /* c_bunting 4x1: iki direk arası renkli bayrak dizisi */
  M.c_bunting = function (k, g, W, D, o) {
    var P = k.P, T = k.T;
    k.mm(g, 'c_buPosts', k.mat('#e9e4da', .5), function () { return [P.cy(.04, .05, 2.8, -1.9, 0, 0, '#fff', 8), P.cy(.04, .05, 2.8, 1.9, 0, 0, '#fff', 8)]; });
    k.mm(g, 'c_buLine', k.mat('#3a3f46', .6), function () { var a = []; for (var i = 0; i < 10; i++) { var t0 = i / 10, t1 = (i + 1) / 10; a.push(P.tube([-1.9 + 3.8 * t0, 2.7 - Math.sin(t0 * PI) * .45, 0], [-1.9 + 3.8 * t1, 2.7 - Math.sin(t1 * PI) * .45, 0], .008, '#fff', 3)); } return a; });
    var fm = k.tmat('c_buFlagM', function () { return new T.MeshStandardMaterial({ vertexColors: true, roughness: .8, side: T.DoubleSide }); });
    k.mm(g, 'c_buFlags', fm, function () {
      var a = [], c = ['#e04f8a', '#f2d24b', '#3fa9ff', '#3ddc84', '#ff8a3d', '#9b6bff'];
      for (var i = 0; i < 11; i++) { var t = (i + .5) / 11.5, x = -1.9 + 3.8 * t, y = 2.7 - Math.sin(t * PI) * .45; a.push(P.geo(new T.CylinderGeometry(.16, 0, .32, 3, 1), x, y - .16, 0, c[i % 6], [0, PI / 6, 0], [1, 1, .08])); }
      return a;
    });
  };
  /* c_truck 3x2: yiyecek kamyoneti (servis penceresi +z) */
  M.c_truck = function (k, g, W, D, o) {
    var P = k.P, col = o.col || '#3fa9ff';
    k.mm(g, 'c_tkBody' + col, k.mat(col, .5, .2), function () { return [P.rb(2.8, 1.7, 1.6, .12, 0, .35, 0), P.rb(.8, 1.0, 1.5, .1, 1.5, .35, 0)]; });
    k.mm(g, 'c_tkTrim', k.vc(.6), function () { return [P.box(1.5, .7, .04, -.3, 1.05, .8, '#1d1d20'), P.box(1.6, .06, .3, -.3, 1.78, .93, '#f6f3ec', [-.3, 0, 0]), P.box(1.6, .05, .25, -.3, 1.0, .9, '#c9ced4'), P.box(.5, .5, .04, 1.55, .9, .76, '#9fc3dd'), P.box(1.2, .35, .05, -.3, 2.0, .81, '#f2d24b')]; });
    k.mm(g, 'c_tkWheels', k.vc(.85), function () { var a = []; [[-.9, -.72], [-.9, .72], [1.3, -.72], [1.3, .72]].forEach(function (q) { a.push(P.cy(.3, .3, .2, q[0], .3 - .1, q[1], '#1d1d20', 14, [PI / 2, 0, 0])); a.push(P.cy(.13, .13, .21, q[0], .3 - .105, q[1], '#c9ced4', 10, [PI / 2, 0, 0])); }); return a; });
    k.mm(g, 'c_tkFood', k.vc(.6), function () { return [P.cy(.05, .04, .14, -.7, 1.03, .92, '#f6f3ec', 8), P.sp(.06, -.7, 1.2, .92, '#e86a8a', 8), P.cy(.05, .04, .14, -.45, 1.03, .92, '#f6f3ec', 8), P.sp(.06, -.45, 1.2, .92, '#f2d24b', 8), P.box(.2, .06, .12, .1, 1.03, .92, '#c8742a')]; });
  };
  /* c_stands 6x2: iki basamaklı küçük tribün (oturanlar +z'ye bakar); seats 0-5 ön sıra, 6-11 arka sıra */
  M.c_stands = function (k, g, W, D, o) {
    var P = k.P, col = o.col || '#c8102e', seats = [];
    for (var i = 0; i < 6; i++) seats.push([-2.5 + i, .35, 0, .45]);
    for (var j = 0; j < 6; j++) seats.push([-2.5 + j, -.5, 0, .95]);
    k.mm(g, 'c_sdFrame', k.mat('#9aa4b2', .4, .6), function () { return [P.box(5.9, .4, .8, 0, 0, .35), P.box(5.9, .9, .8, 0, 0, -.5), P.box(5.9, 1.2, .08, 0, .9, -.95)]; });
    k.mm(g, 'c_sdSeats' + col, k.vc(.5), function () { var a = []; seats.forEach(function (s, i) { a.push(P.rb(.42, .06, .36, .02, s[0], s[3] - .05, s[1] + .02, i % 2 ? col : '#f4f4f2')); a.push(P.rb(.42, .3, .05, .02, s[0], s[3] - .02, s[1] - .17, i % 2 ? col : '#f4f4f2')); }); return a; });
    g.userData.seats = seats; g.userData.seatH = .45;
  };

  window.PlaceModels.extend(SIZES, M);
})();
