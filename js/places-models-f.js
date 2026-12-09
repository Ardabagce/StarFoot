/* StarFoot – model pack F for visitable places ("şehir hayatı"): bazaar, funfair, running park, food-truck yard.
 * Registered through PlaceModels.extend (js/places-models.js).
 * Same conventions as PlaceModels: origin = centre of the W x D footprint on the floor (y=0), local +z is the FRONT.
 * userData: seats [[x, z, face, h?]], seatH, lieH (see places-models.js header).
 * All keys (models, cached geometries, textures, materials) start with 'f_' so they never clash with other packs.
 * Ground covers (f_g*) are walkable, larger than their footprint and hide the engine's sand / sea behind row 0.
 * The ferris wheel and the carousel turn slowly (one rotation per frame from onBeforeRender, a few meshes only).
 * Plain script, no modules, no nullish-coalescing or optional-chaining operators (old Android WebViews). */
(function () {
  'use strict';
  if (typeof window === 'undefined' || !window.PlaceModels || !window.PlaceModels.extend) return;
  var PI = Math.PI;

  function rng(seed) {
    var s = (Math.abs(seed | 0) % 2147483646) + 1;
    return function () { s = s * 16807 % 2147483647; return (s - 1) / 2147483646; };
  }
  function now() { return (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now()) / 1000; }
  function noShadow(m) { m.castShadow = false; return m; }
  function flat(k, g, w, d, x, y, z, mat) { var m = k.add(g, new k.T.PlaneGeometry(w, d), '#fff', { mat: mat }, x, y, z); m.rotation.x = -PI / 2; m.castShadow = false; m.receiveShadow = true; return m; }
  function noise(c, w, h, n, a, b, al, sz) {
    for (var i = 0; i < n; i++) { c.fillStyle = 'rgba(' + (Math.random() < .5 ? a : b) + ',' + (Math.random() * al).toFixed(3) + ')'; c.fillRect(Math.random() * w, Math.random() * h, sz, sz); }
  }
  // tabela yazısı: oyuncunun diline çevrilir; çeviri sığmazsa yazı küçülür
  function tr(s) { try { return typeof I18N !== 'undefined' && I18N.t ? I18N.t(String(s)) : s; } catch (e) { return s; } }
  function txt(c, s, x, y, size, col, weight, font) {
    s = tr(s); var f = function (z) { c.font = (weight || '800') + ' ' + z + 'px ' + (font || 'Barlow, Arial, sans-serif'); };
    c.fillStyle = col; f(size);
    var mw = c.canvas.width * .94, w = c.measureText(s).width; if (w > mw) f(Math.max(8, Math.floor(size * mw / w)));
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, x, y);
  }
  // iki satırlık tabela: ifade bir bütün olarak çevrilir, sonra kelime sınırından ikiye bölünür
  function two(c, phrase, x, y1, y2, s1, s2, col, weight) {
    var t = String(tr(phrase)), w = t.split(' ');
    if (w.length < 2) { txt(c, t, x, (y1 + y2) / 2, Math.max(s1, s2), col, weight); return; }
    var best = 1, bd = 1e9;
    for (var i = 1; i < w.length; i++) { var d = Math.abs(w.slice(0, i).join(' ').length - w.slice(i).join(' ').length); if (d < bd) { bd = d; best = i; } }
    txt(c, w.slice(0, best).join(' '), x, y1, s1, col, weight); txt(c, w.slice(best).join(' '), x, y2, s2, col, weight);
  }
  /* textured thin panel (box), cached material */
  function panel(k, g, key, tex, w, h, d, x, y, z, extra) {
    var ex = { roughness: .7 }, n;
    if (extra) for (n in extra) ex[n] = extra[n];
    return k.B(g, w, h, d, x, y, z, '#fff', { mat: k.texMat('f_' + key + 'M', tex, ex), sharp: true });
  }
  function glowPanel(k, g, key, tex, w, h, d, x, y, z, ei) {
    return noShadow(panel(k, g, key, tex, w, h, d, x, y, z, { emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: ei || .6, roughness: .4 }));
  }
  function stripes(k, key, c1, c2, n, scallop) {
    return k.ctex(key, 256, 64, function (c, w, h) {
      c.fillStyle = c2; c.fillRect(0, 0, w, h); c.fillStyle = c1;
      for (var i = 0; i < n; i += 2) c.fillRect(i * w / n, 0, w / n, h);
      if (scallop) { c.globalCompositeOperation = 'destination-out'; for (var j = 0; j < n; j++) { c.beginPath(); c.arc((j + .5) * w / n, h + w / n * .2, w / n * .5, 0, PI * 2); c.fill(); } c.globalCompositeOperation = 'source-over'; }
    });
  }
  /* tree parts into two merged lists (trunk, leaves); kind: round | plane | pine */
  function treeParts(P, tr, lf, x, z, s, kind, r, cols) {
    var i, h;
    if (kind === 'pine') {
      h = (1.1 + r() * .4) * s;
      tr.push(P.cy(.07 * s, .11 * s, h, x, 0, z, '#5a3b26', 7));
      for (i = 0; i < 3; i++) lf.push(P.cy(0, (.8 - i * .2) * s, (1.15 - i * .15) * s, x, h * .55 + i * .62 * s, z, cols[i % cols.length], 9));
      return;
    }
    var big = kind === 'plane';
    h = (big ? 2.0 : 1.5) * s * (.9 + r() * .2);
    tr.push(P.cy(.08 * s, (big ? .17 : .12) * s, h, x, 0, z, '#6a4b33', 8));
    tr.push(P.tube([x, h * .7, z], [x + .45 * s, h + .35 * s, z + .1 * s], .05 * s, '#6a4b33', 6));
    tr.push(P.tube([x, h * .75, z], [x - .4 * s, h + .3 * s, z - .15 * s], .05 * s, '#6a4b33', 6));
    var n = big ? 7 : 5, R = (big ? 1.05 : .78) * s;
    lf.push(P.sp(R, x, h + R * .55, z, cols[0], 10, [1.15, .82, 1.1]));
    for (i = 0; i < n; i++) {
      var a = i * PI * 2 / n + r() * .5, rr = R * (.55 + r() * .25);
      lf.push(P.sp(R * (.5 + r() * .2), x + Math.cos(a) * rr, h + R * (.25 + r() * .6), z + Math.sin(a) * rr, cols[(i + 1) % cols.length], 9, [1, .85, 1]));
    }
    lf.push(P.sp(R * .55, x + (r() - .5) * .3, h + R * 1.15, z, cols[1 % cols.length], 9));
  }
  var LEAF = ['#2f6a28', '#3a7a2e', '#285e24', '#43822f'], PINE = ['#1f4a26', '#24552c', '#2b6032'];
  /* far skyline (fogged boxes) and a tree band; both merged */
  function skyline(k, g, key, x0, x1, z, seed) {
    var P = k.P;
    noShadow(k.mm(g, 'f_sky' + key, k.vc(.9), function () {
      var a = [], r = rng(seed), cs = ['#9fb3c6', '#b8c6d4', '#8ea2b6', '#c8d3de', '#a9b8c8'];
      for (var x = x0; x < x1; x += 1.6 + r() * 2.4) { var h = 4 + r() * 12, bw = 1.4 + r() * 2.2; a.push(P.box(bw, h, bw, x, 0, z - r() * 6, cs[Math.floor(r() * cs.length)])); if (r() < .18) a.push(P.cy(.05, .05, 2.5, x, h, z - 1, '#8d9aa8', 4)); }
      return a;
    }));
  }
  function treeBand(k, g, key, pts, s, seed, kinds) {
    var P = k.P, tr = [], lf = [], r = rng(seed);
    pts.forEach(function (p, i) { var kd = kinds ? kinds[i % kinds.length] : 'round'; treeParts(P, tr, lf, p[0], p[1], s * (.85 + r() * .35), kd, r, kd === 'pine' ? PINE : LEAF); });
    k.mm(g, 'f_tbT' + key, k.mat('#5e4330', .9), function () { return tr; });
    k.mm(g, 'f_tbL' + key, k.vc(.85), function () { return lf; });
  }

  var SIZES = {
    // zemin örtüleri (yürünür)
    f_gbazaar: [20, 14], f_gfair: [22, 16], f_gpark: [22, 16], f_gyard: [20, 14],
    // ortak
    f_tree: [1, 1], f_lamp: [1, 1], f_lpole: [1, 1],
    // çarşı
    f_stall: [3, 2], f_crates: [1, 1], f_cafet: [2, 2], f_cart: [2, 1],
    // lunapark
    f_wheel: [6, 3], f_carousel: [4, 4], f_bumper: [5, 4], f_shoot: [3, 2], f_toys: [3, 2], f_candy: [1, 1], f_ticket: [1, 1], f_balloons: [1, 1], f_hammer: [1, 1], f_ducks: [2, 2],
    // koşu parkı
    f_pbench: [2, 1], f_bars: [2, 1], f_ogym: [2, 1], f_gymmat: [5, 4], f_warm: [3, 1], f_dfount: [1, 1], f_board: [1, 1], f_flowers: [2, 1],
    // yemek kamyonları
    f_truck: [3, 2], f_picnic: [2, 2], f_busk: [1, 1], f_hbar: [1, 1], f_bins: [1, 1], f_aframe: [1, 1]
  };
  var M = {};

  /* ================= zemin örtüleri ================= */
  // ışık zinciri direkleri (yemek kamyonları meydanı): tanımda f_lpole bu karelere konur
  var YARD_POLES = [[0, 4], [19, 4], [0, 12], [19, 12]];

  function facadeTex(k) {
    return k.ctex('f_facTex', 256, 256, function (c, w, h) {
      c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h);
      noise(c, w, h, 1600, '120,110,100', '255,255,255', .09, 2);
      c.fillStyle = 'rgba(0,0,0,.12)'; c.fillRect(0, 0, w, 7); c.fillRect(0, 150, w, 6); c.fillRect(0, 76, w, 3);
      for (var r = 0; r < 2; r++) for (var i = 0; i < 3; i++) {
        var x = 26 + i * 76, y = 16 + r * 70;
        c.fillStyle = 'rgba(46,84,70,.9)'; c.fillRect(x - 12, y, 11, 50); c.fillRect(x + 41, y, 11, 50);
        c.fillStyle = '#26303c'; c.fillRect(x, y, 40, 50);
        c.fillStyle = 'rgba(160,200,230,.35)'; c.fillRect(x + 3, y + 3, 15, 20);
        c.fillStyle = '#f2ede2'; c.fillRect(x + 18, y, 3, 50); c.fillRect(x, y + 24, 40, 3); c.fillRect(x - 3, y + 50, 46, 5);
      }
      // zemin kat: dükkân camı ve kapı
      c.fillStyle = '#2b3036'; c.fillRect(14, 168, 140, 74); c.fillRect(176, 162, 62, 94);
      c.fillStyle = 'rgba(255,214,150,.55)'; c.fillRect(20, 174, 128, 62);
      var cols = ['#c8322b', '#f2a93a', '#2e6fd0', '#2fae6b', '#e86aa8'];
      for (var j = 0; j < 9; j++) { c.fillStyle = cols[j % 5]; c.fillRect(26 + j * 13, 212 - (j % 3) * 8, 9, 22 + (j % 3) * 8); }
      c.fillStyle = '#5a3b26'; c.fillRect(182, 168, 50, 88); c.fillStyle = '#d9a441'; c.fillRect(222, 210, 5, 5);
    });
  }
  function brickTex(k) {
    return k.ctex('f_brickTex', 256, 256, function (c, w, h) {
      c.fillStyle = '#e8e2da'; c.fillRect(0, 0, w, h);
      for (var y = 0; y < h; y += 16) for (var x = (y / 16) % 2 ? -16 : 0; x < w; x += 32) {
        var v = Math.random() * 40 - 20; c.fillStyle = 'rgb(' + (178 + v | 0) + ',' + (96 + v * .6 | 0) + ',' + (74 + v * .5 | 0) + ')'; c.fillRect(x + 1, y + 1, 30, 14);
      }
      noise(c, w, h, 1500, '40,20,10', '255,240,220', .12, 2);
    });
  }
  /* ortak örtü: geniş zemin, arkada kum/denizi örten set ve dekor */
  function cover(k, g, W, D, kind) {
    var T = k.T, P = k.P;
    var x0 = -W / 2 - 40, x1 = W / 2 + 40, z0 = -D / 2, z1 = D / 2 + 30, w = x1 - x0, cx = (x0 + x1) / 2;
    var base = { bazaar: '#cdbb9c', fair: '#8d9096', park: '#4f9a45', yard: '#aaa59c' }[kind];
    flat(k, g, w, z1 - z0 + 80, cx, -.03, (z0 - 80 + z1) / 2, k.mat(base, .95));
    var tex = k.ctex('f_gt' + kind, 256, 256, function (c, cw, ch) {
      var x, y;
      if (kind === 'bazaar') {
        c.fillStyle = '#b9aa90'; c.fillRect(0, 0, cw, ch);
        for (y = 0; y < ch; y += 32) for (x = (y / 32) % 2 ? -24 : 0; x < cw; x += 48) {
          var v = Math.random() * 26 - 13; c.fillStyle = 'rgb(' + (214 + v | 0) + ',' + (200 + v | 0) + ',' + (176 + v | 0) + ')'; c.fillRect(x + 2, y + 2, 44, 28);
        }
        noise(c, cw, ch, 4000, '110,90,60', '255,250,235', .1, 2);
      } else if (kind === 'fair') {
        c.fillStyle = '#9a8f82'; c.fillRect(0, 0, cw, ch);
        var ic = ['#b9877a', '#c9ad7a', '#8a9ab0', '#93a88a'];
        for (y = 0; y < ch; y += 32) for (x = 0; x < cw; x += 32) {
          var v2 = Math.random() * 24 - 12, sp = Math.random() < .025;
          c.fillStyle = sp ? ic[Math.floor(Math.random() * 4)] : 'rgb(' + (204 + v2 | 0) + ',' + (194 + v2 | 0) + ',' + (180 + v2 | 0) + ')'; c.fillRect(x + 2, y + 2, 28, 28);
        }
        noise(c, cw, ch, 4000, '90,80,70', '255,250,240', .1, 2);
      } else if (kind === 'park') {
        for (var i = 0; i < 4; i++) { c.fillStyle = i % 2 ? '#4a9a42' : '#52a347'; c.fillRect(0, i * ch / 4, cw, ch / 4); }
        noise(c, cw, ch, 9000, '20,60,15', '170,225,120', .13, 2);
        for (i = 0; i < 40; i++) { c.fillStyle = Math.random() < .5 ? 'rgba(255,255,255,.7)' : 'rgba(250,220,80,.75)'; c.beginPath(); c.arc(Math.random() * cw, Math.random() * ch, 1.6, 0, 7); c.fill(); }
      } else {
        c.fillStyle = '#b5b0a6'; c.fillRect(0, 0, cw, ch);
        noise(c, cw, ch, 7000, '90,85,78', '235,230,222', .12, 2);
        c.strokeStyle = 'rgba(80,75,68,.3)'; c.lineWidth = 2; c.strokeRect(1, 1, cw - 2, ch - 2); c.beginPath(); c.moveTo(cw / 2, 0); c.lineTo(cw / 2, ch); c.stroke();
        for (var q = 0; q < 6; q++) { c.strokeStyle = 'rgba(70,65,60,.12)'; c.lineWidth = 1; c.beginPath(); var sx = Math.random() * cw, sy = Math.random() * ch; c.moveTo(sx, sy); c.lineTo(sx + Math.random() * 40 - 20, sy + Math.random() * 40 - 20); c.stroke(); }
      }
    });
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    var rep = kind === 'yard' ? 4 : kind === 'bazaar' ? 2.6 : kind === 'fair' ? 3 : 4;
    tex.repeat.set(w / rep, (z1 - z0) / rep);
    flat(k, g, w, z1 - z0, cx, .02, (z0 + z1) / 2, k.texMat('f_gm' + kind, tex, { roughness: .93 }));
    // arka set: sahildeki kumu ve deniz köpüğünü örter
    var edge = { bazaar: '#9d8f7a', fair: '#d9d4c8', park: '#a9a293', yard: '#8a857c' }[kind];
    k.mm(g, 'f_gEdge' + kind, k.mat(edge, .85), function () { return [P.box(w, .32, .5, cx, -.04, z0 - .25)]; }).castShadow = false;
    var farCol = { bazaar: '#b7a98f', fair: '#5f8f4a', park: '#5c9b4c', yard: '#8f8a82' }[kind];
    var fs = kind === 'park' ? 16 : .4;
    flat(k, g, w + 40, 80, cx, .26, z0 - fs - 40, k.mat(farCol, .96));
    if (kind === 'bazaar') bazaarBack(k, g, W, D, z0);
    else if (kind === 'fair') fairBack(k, g, W, D, z0);
    else if (kind === 'park') parkBack(k, g, W, D, z0, x0, x1);
    else yardBack(k, g, W, D, z0);
  }
  /* çarşı: eski şehir cepheleri (arka ve sol), ortada kapalı çarşı kapısı (kubbeli) */
  function bazaarBack(k, g, W, D, z0) {
    var P = k.P, T = k.T, ft = facadeTex(k);
    var fm = k.tmat('f_facM', function () { return new T.MeshStandardMaterial({ map: ft, vertexColors: true, roughness: .9 }); });
    var cols = ['#e9c690', '#d98f5e', '#c9644a', '#e8b84a', '#9fbfa8', '#e2d6c2', '#a9bfd6', '#d99a7e'];
    var bl = [], r = rng(31), x = -W / 2 - 7, gate = -1.5;
    while (x < W / 2 + 7) {
      var bw = 2.8 + r() * 1.2;
      if (x + bw > gate - 3.2 && x < gate + 3.2) { x = gate + 3.2; continue; }
      bl.push([x + bw / 2, bw, 4.6 + r() * 2.6, cols[Math.floor(r() * cols.length)]]); x += bw + .02;
    }
    var lb = [], zz = z0 - .5;
    while (zz < D / 2 + 6) { var bd = 2.8 + r() * 1.2; lb.push([zz + bd / 2, bd, 4.4 + r() * 2.4, cols[Math.floor(r() * cols.length)]]); zz += bd + .02; }
    k.mm(g, 'f_bzFac', fm, function () {
      var a = [];
      bl.forEach(function (b) { a.push(P.box(b[1], b[2], 2.6, b[0], 0, z0 - 1.85, b[3])); });
      lb.forEach(function (b) { a.push(P.box(b[1], b[2], 2.6, -W / 2 - 1.85, 0, b[0], b[3], [0, PI / 2, 0])); });
      return a;
    });
    k.mm(g, 'f_bzRoof', k.vc(.8), function () {
      var a = [];
      bl.forEach(function (b, i) { a.push(P.box(b[1] + .12, .18, 2.8, b[0], b[2], z0 - 1.85, i % 3 ? '#a5523a' : '#8a8f96')); a.push(P.box(b[1] * .8, .5, 1.6, b[0], b[2] + .18, z0 - 2.1, i % 3 ? '#b55e42' : '#9aa0a8', [.0, 0, 0])); if (i % 2) a.push(P.box(.3, .7, .3, b[0] + b[1] * .3, b[2] + .2, z0 - 2.4, '#8a6a55')); });
      lb.forEach(function (b, i) { a.push(P.box(2.8, .18, b[1] + .12, -W / 2 - 1.85, b[2], b[0], i % 3 ? '#a5523a' : '#8a8f96')); a.push(P.box(1.6, .5, b[1] * .8, -W / 2 - 2.1, b[2] + .18, b[0], i % 3 ? '#b55e42' : '#9aa0a8')); });
      return a;
    });
    // zemin kat tenteleri
    k.mm(g, 'f_bzAwn', k.vc(.85), function () {
      var a = [], ac = ['#c8322b', '#2e6f5a', '#f2a93a', '#2e4f7a', '#8a3a6a'];
      bl.forEach(function (b, i) { a.push(P.box(b[1] * .72, .05, .85, b[0] - b[1] * .1, 2.2, z0 - .55 + .42, ac[i % 5], [.38, 0, 0])); });
      lb.forEach(function (b, i) { a.push(P.box(.85, .05, b[1] * .72, -W / 2 - .55 + .42, 2.2, b[0] - b[1] * .1, ac[(i + 2) % 5], [0, 0, -.38])); });
      return a;
    });
    // kapalı çarşı kapısı: taş yapı, büyük kemer, kubbeler, tabela
    var gx = gate;
    k.mm(g, 'f_bzGate', k.mat('#e4d6bb', .85), function () {
      return [P.box(6.2, 6.4, 3.4, gx, 0, z0 - 2.2), P.box(6.6, .35, 3.8, gx, 6.4, z0 - 2.2), P.box(1.1, 7.6, 1.1, gx - 3.2, 0, z0 - .9), P.box(1.1, 7.6, 1.1, gx + 3.2, 0, z0 - .9),
        P.cy(.65, .7, .3, gx - 3.2, 7.6, z0 - .9, '#fff', 12), P.cy(.65, .7, .3, gx + 3.2, 7.6, z0 - .9, '#fff', 12)];
    });
    k.mm(g, 'f_bzDome', k.mat('#9fb0b8', .45, .3), function () {
      return [P.geo(new T.SphereGeometry(2.2, 20, 10, 0, PI * 2, 0, PI / 2), gx, 6.75, z0 - 2.4), P.geo(new T.SphereGeometry(.6, 12, 6, 0, PI * 2, 0, PI / 2), gx - 3.2, 7.9, z0 - .9), P.geo(new T.SphereGeometry(.6, 12, 6, 0, PI * 2, 0, PI / 2), gx + 3.2, 7.9, z0 - .9),
        P.cy(.04, .06, .9, gx, 8.9, z0 - 2.4, '#fff', 6)];
    });
    var at = k.ctex('f_bzArch', 256, 256, function (c, w, h) {
      c.fillStyle = '#e4d6bb'; c.fillRect(0, 0, w, h); noise(c, w, h, 1200, '120,100,70', '255,250,235', .1, 2);
      c.fillStyle = '#c9b28a'; c.beginPath(); c.moveTo(38, h); c.lineTo(38, 110); c.arc(128, 110, 90, PI, 0); c.lineTo(218, h); c.fill();
      c.fillStyle = '#2a2420'; c.beginPath(); c.moveTo(52, h); c.lineTo(52, 112); c.arc(128, 112, 76, PI, 0); c.lineTo(204, h); c.fill();
      var gr = c.createLinearGradient(0, 120, 0, h); gr.addColorStop(0, 'rgba(255,190,110,.55)'); gr.addColorStop(1, 'rgba(255,190,110,.1)'); c.fillStyle = gr; c.fillRect(60, 120, 136, 136);
      for (var i = 0; i < 5; i++) { c.fillStyle = ['#ffcf6a', '#e86a4a', '#6ac0e8', '#7ae86a', '#ffcf6a'][i]; c.beginPath(); c.arc(82 + i * 23, 70 + (i % 2) * 12, 7, 0, 7); c.fill(); }
      c.strokeStyle = '#a8916a'; c.lineWidth = 6; for (i = 0; i < 9; i++) { var an = PI + i * PI / 8; c.beginPath(); c.moveTo(128 + Math.cos(an) * 80, 110 + Math.sin(an) * 80); c.lineTo(128 + Math.cos(an) * 92, 110 + Math.sin(an) * 92); c.stroke(); }
    });
    panel(k, g, 'bzArchP', at, 5.0, 5.0, .04, gx, 0, z0 - .48, { roughness: .85 });
    var st = k.ctex('f_bzSign', 512, 96, function (c, w, h) { c.fillStyle = '#1f3a5a'; c.fillRect(0, 0, w, h); c.strokeStyle = '#d9a441'; c.lineWidth = 6; c.strokeRect(5, 5, w - 10, h - 10); txt(c, 'KAPALI ÇARŞI', w / 2, h / 2 + 2, 52, '#f2d27a', '800', 'Georgia, serif'); });
    panel(k, g, 'bzSignP', st, 3.6, .66, .06, gx, 5.15, z0 - .45, { roughness: .5 });
    // tezgâhlar arası bayrak dizileri (koridorun üstünde)
    var fm2 = k.tmat('f_bzFlagM', function () { return new T.MeshStandardMaterial({ vertexColors: true, roughness: .8, side: T.DoubleSide }); });
    noShadow(k.mm(g, 'f_bzFlags' + W, fm2, function () {
      var a = [], c = ['#e04f4a', '#f2d24b', '#3fa9ff', '#3ddc84', '#ff8a3d', '#9b6bff'], lines = [[-W / 2 + .5, -D / 2 + 3.5, W / 2 - .5, -D / 2 + 3.5], [-W / 2 + 1, -D / 2 + 2.2, W / 2 - 4, -D / 2 + 5.8]];
      lines.forEach(function (L, li) {
        var n = 26;
        for (var i = 0; i < n; i++) {
          var t = (i + .5) / n, x = L[0] + (L[2] - L[0]) * t, z = L[1] + (L[3] - L[1]) * t, y = 3.55 - Math.sin(t * PI) * .5 - li * .15;
          a.push(P.geo(new T.CylinderGeometry(.17, 0, .3, 3, 1), x, y - .15, z, c[(i + li) % 6], [0, Math.atan2(L[2] - L[0], L[3] - L[1]) + PI / 6, 0], [1, 1, .08]));
        }
      });
      return a;
    }));
    noShadow(k.mm(g, 'f_bzLine' + W, k.mat('#3a3f46', .6), function () {
      var a = [], lines = [[-W / 2 + .5, -D / 2 + 3.5, W / 2 - .5, -D / 2 + 3.5], [-W / 2 + 1, -D / 2 + 2.2, W / 2 - 4, -D / 2 + 5.8]];
      lines.forEach(function (L, li) { var n = 12; for (var i = 0; i < n; i++) { var t0 = i / n, t1 = (i + 1) / n; a.push(P.tube([L[0] + (L[2] - L[0]) * t0, 3.58 - Math.sin(t0 * PI) * .5 - li * .15, L[1] + (L[3] - L[1]) * t0], [L[0] + (L[2] - L[0]) * t1, 3.58 - Math.sin(t1 * PI) * .5 - li * .15, L[1] + (L[3] - L[1]) * t1], .01, '#fff', 3)); } });
      return a;
    }));
    skyline(k, g, 'bz', -W / 2 - 30, W / 2 + 30, z0 - 26, 77);
  }
  /* lunapark: renkli çit, ağaç sırası, arkada hız treni iskeleti, uzakta şehir */
  function fairBack(k, g, W, D, z0) {
    var P = k.P;
    k.mm(g, 'f_frFence' + W, k.vc(.6), function () {
      var a = [], c = ['#d8322b', '#f2c21b', '#1f8fe8', '#1fbf64', '#ff7a1d', '#8a4bf0'], i = 0, x;
      for (x = -W / 2 - 6; x < W / 2 + 6; x += 1.2) { a.push(P.box(1.1, 1.3, .06, x + .6, .1, z0 - .7, c[i++ % 6])); a.push(P.cy(.05, .05, 1.6, x, 0, z0 - .7, '#f4f4f2', 6)); }
      for (x = z0; x < D / 2 + 6; x += 1.2) { a.push(P.box(.06, 1.3, 1.1, -W / 2 - .7, .1, x + .6, c[i++ % 6])); a.push(P.cy(.05, .05, 1.6, -W / 2 - .7, 0, x, '#f4f4f2', 6)); }
      return a;
    });
    var pts = [], x;
    for (x = -W / 2 - 8; x < W / 2 + 8; x += 1.7) pts.push([x, z0 - 2.4 - (Math.abs(Math.sin(x * 1.7)) * 1.4)]);
    for (x = z0 + 1; x < D / 2 + 6; x += 1.9) pts.push([-W / 2 - 2.4 - Math.abs(Math.sin(x)) * 1.2, x]);
    treeBand(k, g, 'fr' + W, pts, 1.25, 51, ['round', 'round', 'pine']);
    // hız treni (iskelet ve ray), arkada
    k.mm(g, 'f_frCoaster' + W, k.mat('#f4f1ea', .5, .2), function () {
      var a = [], zc = z0 - 11, xs = W / 2 + 4, xa = -W / 2 - 6, n = 34, prev = null;
      function hy(t) { return 2.5 + Math.abs(Math.sin(t * PI * 2.2)) * 6.5 + Math.sin(t * PI * 7) * .8; }
      for (var i = 0; i <= n; i++) {
        var t = i / n, x2 = xa + (xs - xa) * t, y = hy(t), p = [x2, y, zc + Math.sin(t * PI * 3) * 1.6];
        if (prev) { a.push(P.tube(prev, p, .08, '#fff', 6)); a.push(P.tube([prev[0], prev[1] - .5, prev[2]], [p[0], p[1] - .5, p[2]], .05, '#fff', 5)); }
        if (i % 2 === 0) { a.push(P.tube([p[0] - .4, 0, p[2]], [p[0], p[1] - .5, p[2]], .07, '#fff', 5)); a.push(P.tube([p[0] + .4, 0, p[2]], [p[0], p[1] - .5, p[2]], .07, '#fff', 5)); }
        prev = p;
      }
      return a;
    }).castShadow = false;
    k.mm(g, 'f_frTrain', k.vc(.5), function () { var a = [], c = ['#e04f4a', '#f2d24b', '#3fa9ff']; for (var i = 0; i < 3; i++) a.push(P.rb(1.1, .55, .8, .12, -W / 2 + 1.5 + i * 1.15, 6.4 + i * .5, z0 - 10.3, c[i])); return a; }).castShadow = false;
    skyline(k, g, 'fr', -W / 2 - 30, W / 2 + 30, z0 - 30, 79);
  }
  /* koşu parkı: arkada göl (taş kenar, nilüferler, ördekler, iskele), karşı kıyıda ağaçlar ve şehir; koşu parkuru 0. sırada */
  function parkBack(k, g, W, D, z0, x0, x1) {
    var P = k.P, T = k.T;
    // kauçuk koşu parkuru (arka sıra) ve sol kenar, çakıl yollar
    var tt = k.ctex('f_pkTrack', 256, 64, function (c, w, h) { c.fillStyle = '#b5523e'; c.fillRect(0, 0, w, h); noise(c, w, h, 2500, '90,30,20', '230,140,110', .2, 2); c.fillStyle = '#f4f1ea'; c.fillRect(0, 2, w, 3); c.fillRect(0, h - 5, w, 3); c.fillRect(0, h / 2 - 1, w, 2); });
    tt.wrapS = tt.wrapT = T.RepeatWrapping; tt.repeat.set((x1 - x0) / 2, 1);
    flat(k, g, x1 - x0, 1.0, (x0 + x1) / 2, .03, z0 + .5, k.texMat('f_pkTrackM', tt, { roughness: .9 }));
    var tt2 = k.ctex('f_pkTrack2', 64, 256, function (c, w, h) { c.fillStyle = '#b5523e'; c.fillRect(0, 0, w, h); noise(c, w, h, 2500, '90,30,20', '230,140,110', .2, 2); c.fillStyle = '#f4f1ea'; c.fillRect(2, 0, 3, h); c.fillRect(w - 5, 0, 3, h); c.fillRect(w / 2 - 1, 0, 2, h); });
    tt2.wrapS = tt2.wrapT = T.RepeatWrapping; tt2.repeat.set(1, (D + 30) / 2);
    flat(k, g, 1.0, D + 29, -W / 2 + .5, .031, z0 + 1 + (D + 29) / 2, k.texMat('f_pkTrack2M', tt2, { roughness: .9 }));
    var gv = k.ctex('f_pkGravel', 128, 128, function (c, w, h) { c.fillStyle = '#d8c9a8'; c.fillRect(0, 0, w, h); noise(c, w, h, 3000, '120,100,70', '255,250,235', .25, 2); });
    gv.wrapS = gv.wrapT = T.RepeatWrapping; gv.repeat.set(1, 12);
    var gm = k.texMat('f_pkGravelM', gv, { roughness: .95 });
    flat(k, g, 1.6, D + 28, .5, .028, z0 + 1 + (D + 28) / 2, gm);
    var gv2 = k.ctex('f_pkGravel2', 128, 128, function (c, w, h) { c.fillStyle = '#d8c9a8'; c.fillRect(0, 0, w, h); noise(c, w, h, 3000, '120,100,70', '255,250,235', .25, 2); });
    gv2.wrapS = gv2.wrapT = T.RepeatWrapping; gv2.repeat.set(14, 1);
    flat(k, g, W - 1, 1.4, .5, .029, z0 + 10.6, k.texMat('f_pkGravel2M', gv2, { roughness: .95 }));
    // göl: taş kenar, su, nilüferler, ördekler, iskele
    k.mm(g, 'f_pkRim', k.vc(.85), function () { var a = [P.box(x1 - x0, .3, .4, (x0 + x1) / 2, 0, z0 - .2, '#b9b2a4'), P.box(x1 - x0, .05, .46, (x0 + x1) / 2, .3, z0 - .2, '#d8d2c4')]; return a; }).castShadow = false;
    var wt = k.ctex('f_pkWater', 256, 256, function (c, w, h) {
      var gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#3d8fb8'); gr.addColorStop(1, '#5aaecb'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
      c.strokeStyle = 'rgba(255,255,255,.22)'; c.lineWidth = 2;
      for (var i = 0; i < 40; i++) { var x = Math.random() * w, y = Math.random() * h, l = 10 + Math.random() * 26; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + l / 2, y - 3, x + l, y); c.stroke(); }
    });
    wt.wrapS = wt.wrapT = T.RepeatWrapping; wt.repeat.set((x1 - x0) / 8, 2);
    var wm = k.texMat('f_pkWaterM', wt, { roughness: .12, metalness: .15, emissive: '#1f5a7a', emissiveIntensity: .25 });
    flat(k, g, x1 - x0, 15.6, (x0 + x1) / 2, .22, z0 - .4 - 7.8, wm);
    noShadow(k.mm(g, 'f_pkLily', k.vc(.7), function () {
      var a = [], r = rng(17);
      for (var i = 0; i < 26; i++) { var x = -W / 2 + r() * (W + 6), z = z0 - .9 - r() * 4.5; a.push(P.cy(.22 + r() * .14, .22, .015, x, .225, z, r() < .5 ? '#3f8a3a' : '#4f9a45', 10)); if (r() < .35) a.push(P.sp(.06, x + .05, .26, z, r() < .5 ? '#f6f1f4' : '#f2a0c0', 6, [1, .6, 1])); }
      return a;
    }));
    k.mm(g, 'f_pkDucks', k.vc(.6), function () {
      var a = [];
      [[-3, -2.2], [-2.3, -2.8], [-1.6, -2.4], [5.5, -5.5], [6.1, -5.1]].forEach(function (q, i) {
        var x = q[0], z = z0 + q[1], col = i === 0 ? '#3d6a3a' : '#f4f1ea';
        a.push(P.sp(.16, x, .27, z, i % 2 ? '#8a6a4a' : '#f4f1ea', 8, [1.4, .7, 1]));
        a.push(P.sp(.08, x + .17, .4, z, col, 8)); a.push(P.geo(new T.ConeGeometry(.03, .09, 6), x + .27, .4, z, '#f2a93a', [0, 0, -PI / 2]));
      });
      return a;
    });
    k.mm(g, 'f_pkPier', k.wood('#8a6a4a', .7), function () {
      var a = [], px = W / 2 - 4.5;
      for (var i = 0; i < 9; i++) a.push(P.box(1.4, .06, .3, px, .38, z0 - .6 - i * .34));
      for (i = 0; i < 4; i++) { a.push(P.cy(.06, .06, .7, px - .6, -.2, z0 - .7 - i * 1, '#fff', 6)); a.push(P.cy(.06, .06, .7, px + .6, -.2, z0 - .7 - i * 1, '#fff', 6)); }
      a.push(P.box(.05, .05, 3.0, px - .66, .8, z0 - 1.9)); a.push(P.box(.05, .05, 3.0, px + .66, .8, z0 - 1.9));
      for (i = 0; i < 4; i++) { a.push(P.box(.05, .45, .05, px - .66, .4, z0 - .6 - i * .95)); a.push(P.box(.05, .45, .05, px + .66, .4, z0 - .6 - i * .95)); }
      return a;
    });
    k.mm(g, 'f_pkBoat', k.vc(.6), function () { var px = W / 2 - 2.6; return [P.rb(1.5, .3, .62, .14, px, .2, z0 - 3.0, '#f4f1ea'), P.rb(1.36, .06, .5, .1, px, .44, z0 - 3.0, '#c8322b'), P.box(.08, .05, 1.2, px - .25, .5, z0 - 3.0, '#8a6a4a', [0, .4, 0])]; });
    // karşı kıyı: ağaç sırası
    var pts = [], x;
    for (x = -W / 2 - 10; x < W / 2 + 12; x += 1.6) pts.push([x, z0 - 16.8 - Math.abs(Math.sin(x * 1.3)) * 2.2]);
    treeBand(k, g, 'pkFar' + W, pts, 1.4, 61, ['round', 'pine', 'round', 'plane']);
    var pts2 = [];
    for (x = z0 + 1; x < D / 2 + 8; x += 1.8) pts2.push([-W / 2 - 1.8 - Math.abs(Math.sin(x * .9)) * 2, x]);
    treeBand(k, g, 'pkLeft' + W, pts2, 1.3, 63, ['round', 'plane', 'pine']);
    skyline(k, g, 'pk', -W / 2 - 30, W / 2 + 30, z0 - 34, 83);
  }
  /* yemek kamyonları: tuğla depo duvarları (arka ve sol), duvar resmi, kepenkler, direkler arası ışık zinciri */
  function yardBack(k, g, W, D, z0) {
    var P = k.P, T = k.T, bt = brickTex(k);
    var bm = k.tmat('f_brickM', function () { return new T.MeshStandardMaterial({ map: bt, vertexColors: true, roughness: .9 }); });
    k.mm(g, 'f_ydWalls' + W, bm, function () {
      var a = [], x;
      for (x = -W / 2 - 8; x < W / 2 + 8; x += 4) a.push(P.box(4, 5.2 + (Math.floor(x) % 3 === 0 ? .8 : 0), 3, x + 2, 0, z0 - 2.1, (Math.floor(x / 4) % 2) ? '#ffffff' : '#e8d8cc'));
      for (x = z0; x < D / 2 + 8; x += 4) a.push(P.box(3, 5, 4, -W / 2 - 2.1, 0, x + 2, (Math.floor(x / 4) % 2) ? '#ffffff' : '#e8d8cc'));
      return a;
    });
    k.mm(g, 'f_ydCap' + W, k.mat('#5a5f66', .6), function () { return [P.box(W + 16, .2, 3.2, 0, 5.2, z0 - 2.1), P.box(3.2, .2, D + 10, -W / 2 - 2.1, 5.0, z0 + (D + 10) / 2)]; });
    var mt = k.ctex('f_ydMural', 512, 256, function (c, w, h) {
      c.fillStyle = '#2b3a55'; c.fillRect(0, 0, w, h);
      var cs = ['#f2a93a', '#e86aa8', '#3fa9ff', '#3ddc84', '#f2d24b', '#e04f4a'];
      for (var i = 0; i < 14; i++) { c.fillStyle = cs[i % 6]; c.beginPath(); c.arc(Math.random() * w, Math.random() * h, 20 + Math.random() * 60, 0, 7); c.globalAlpha = .75; c.fill(); }
      c.globalAlpha = 1; c.lineWidth = 10; c.strokeStyle = '#f4f1ea';
      c.beginPath(); for (var x = 0; x <= w; x += 8) c.lineTo(x, h * .62 + Math.sin(x / 40) * 26); c.stroke();
      txt(c, 'LEZZET SOKAĞI', w / 2, h * .3, 64, '#ffffff', '900');
    });
    panel(k, g, 'ydMuralP', mt, 7.5, 3.6, .05, -1.5, .8, z0 - .58, { roughness: .8 });
    var dt = k.ctex('f_ydDoor', 128, 128, function (c, w, h) { c.fillStyle = '#7d848c'; c.fillRect(0, 0, w, h); for (var y = 0; y < h; y += 8) { c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(0, y, w, 2); } noise(c, w, h, 600, '40,40,40', '220,220,220', .15, 2); });
    panel(k, g, 'ydDoorA', dt, 3.0, 3.2, .05, W / 2 - 2.5, 0, z0 - .58);
    panel(k, g, 'ydDoorB', dt, 3.0, 3.2, .05, -W / 2 + 2.5, 0, z0 - .58);
    var lb = k.ctex('f_ydSideMural', 256, 256, function (c, w, h) { c.fillStyle = '#e8d8cc'; c.fillRect(0, 0, w, h); c.fillStyle = '#c8322b'; c.beginPath(); c.arc(w / 2, h / 2, 90, 0, 7); c.fill(); two(c, 'SOKAK LEZZETLERİ', w / 2, h / 2 - 22, h / 2 + 30, 50, 34, '#fff', '900'); });
    var sm = panel(k, g, 'ydSideP', lb, 3.0, 3.0, .05, -W / 2 - .58, 1.0, 1.0); sm.rotation.y = PI / 2;
    // ışık zinciri: direkler arasında sarkan kablo ve ampuller
    var pts = YARD_POLES.map(function (q) { return [q[0] + .5 - W / 2, 3.55, q[1] + .5 - D / 2]; });
    var pairs = [[0, 1], [2, 3], [0, 3], [1, 2], [0, 2], [1, 3]], wires = [], bulbs = [];
    pairs.forEach(function (pr) {
      var a = pts[pr[0]], b = pts[pr[1]], L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(6, Math.round(L / .7)), sag = Math.min(.8, L * .04), prev = null;
      for (var i = 0; i <= n; i++) {
        var t = i / n, p = [a[0] + (b[0] - a[0]) * t, a[1] - Math.sin(t * PI) * sag, a[2] + (b[2] - a[2]) * t];
        if (prev) wires.push(P.tube(prev, p, .008, '#fff', 3));
        if (i > 0 && i < n) bulbs.push(P.sp(.055, p[0], p[1] - .08, p[2], '#fff', 6));
        prev = p;
      }
    });
    noShadow(k.mm(g, 'f_ydWire' + W, k.mat('#2b2b2e', .6), function () { return wires; }));
    noShadow(k.mm(g, 'f_ydBulb' + W, k.emis('#fff1c8', '#ffcf6a', 1.5), function () { return bulbs; }));
    skyline(k, g, 'yd', -W / 2 - 30, W / 2 + 30, z0 - 24, 89);
  }
  M.f_gbazaar = function (k, g, W, D) { cover(k, g, W, D, 'bazaar'); };
  M.f_gfair = function (k, g, W, D) { cover(k, g, W, D, 'fair'); };
  M.f_gpark = function (k, g, W, D) { cover(k, g, W, D, 'park'); };
  M.f_gyard = function (k, g, W, D) { cover(k, g, W, D, 'yard'); };

  /* ================= ortak ================= */
  /* f_tree 1x1: o.kind round | plane | pine; o.col yaprak rengi */
  M.f_tree = function (k, g, W, D, o) {
    var P = k.P, kd = o.kind || 'round', cols = kd === 'pine' ? PINE : o.col ? [o.col, '#4a8a3c', o.col, '#3f7a35'] : LEAF, tr = [], lf = [];
    treeParts(P, tr, lf, 0, 0, kd === 'plane' ? 1.15 : 1, kd, rng(kd.length * 7 + 3), cols);
    k.mm(g, 'f_trT' + kd, k.mat('#5e4330', .9), function () { return tr; });
    k.mm(g, 'f_trL' + kd + (o.col || ''), k.vc(.85), function () { return lf; });
    k.mm(g, 'f_trBed', k.mat('#6a5a48', .95), function () { return [P.cy(.42, .45, .06, 0, 0, 0, '#fff', 14)]; }).castShadow = false;
  };
  /* f_lamp 1x1: klasik sokak lambası (dökme demir, iki fener) */
  M.f_lamp = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'f_lpIron', k.mat('#23282e', .45, .5), function () {
      return [P.cy(.14, .18, .35, 0, 0, 0, '#fff', 10), P.cy(.05, .07, 3.0, 0, .35, 0, '#fff', 8), P.box(.9, .05, .05, 0, 3.15, 0), P.sp(.06, 0, 3.42, 0, '#fff', 8),
        P.tube([-.42, 3.17, 0], [-.42, 3.05, 0], .02, '#fff', 4), P.tube([.42, 3.17, 0], [.42, 3.05, 0], .02, '#fff', 4),
        P.cy(.13, .07, .1, -.42, 3.2, 0, '#fff', 8), P.cy(.13, .07, .1, .42, 3.2, 0, '#fff', 8), P.cy(.06, .1, .06, -.42, 2.72, 0, '#fff', 8), P.cy(.06, .1, .06, .42, 2.72, 0, '#fff', 8)];
    });
    noShadow(k.mm(g, 'f_lpGlass', k.emis('#fff4d6', '#ffd58a', .8), function () { return [P.cy(.1, .07, .38, -.42, 2.78, 0, '#fff', 8), P.cy(.1, .07, .38, .42, 2.78, 0, '#fff', 8)]; }));
  };
  /* f_lpole 1x1: ışık direği. o.kind 'fair': ampul taçlı, flamalı lunapark direği; aksi hâlde ışık zinciri direği */
  M.f_lpole = function (k, g, W, D, o) {
    var P = k.P, T = k.T;
    if (o.kind === 'fair') {
      k.mm(g, 'f_lfPole', k.vc(.4, .3), function () {
        var a = [P.cy(.16, .2, .3, 0, 0, 0, '#2b2e33', 10), P.cy(.06, .07, 3.6, 0, .3, 0, '#e04f4a', 8), P.tor(.35, .025, 0, 3.4, 0, '#d9a441', [PI / 2, 0, 0], PI * 2, 20), P.sp(.12, 0, 4.0, 0, '#d9a441', 10)];
        for (var i = 0; i < 6; i++) { var an = i * PI / 3; a.push(P.tube([0, 3.25, 0], [Math.cos(an) * .35, 3.4, Math.sin(an) * .35], .015, '#d9a441', 4)); }
        return a;
      });
      noShadow(k.mm(g, 'f_lfBulbs', k.emis('#fff4d6', '#ffcf6a', 1.6), function () { var a = []; for (var i = 0; i < 10; i++) { var an = i * PI / 5; a.push(P.sp(.05, Math.cos(an) * .35, 3.42, Math.sin(an) * .35, '#fff', 6)); } a.push(P.sp(.1, 0, 3.6, 0, '#fff', 8)); return a; }));
      var fm = k.tmat('f_lfFlagM', function () { return new T.MeshStandardMaterial({ vertexColors: true, roughness: .8, side: T.DoubleSide }); });
      noShadow(k.mm(g, 'f_lfFlag', fm, function () { return [P.geo(new T.CylinderGeometry(.3, 0, .6, 3, 1), .25, 3.9, 0, '#f2d24b', [0, 0, PI / 2], [1, 1, .06]), P.geo(new T.CylinderGeometry(.22, 0, .45, 3, 1), -.2, 2.6, 0, '#3fa9ff', [0, 0, -PI / 2], [1, 1, .06])]; }));
      return;
    }
    k.mm(g, 'f_lsPole', k.vc(.6, .3), function () {
      return [P.cy(.2, .24, .45, 0, 0, 0, '#5a5f66', 10), P.cy(.06, .07, 3.25, 0, .45, 0, '#2b2e33', 8), P.cy(.09, .09, .08, 0, 3.6, 0, '#2b2e33', 8), P.box(.14, .25, .14, 0, .45, 0, '#c9a24a')];
    });
    k.mm(g, 'f_lsPlant', k.vc(.85), function () { var a = [P.cy(.32, .26, .38, 0, 0, 0, '#8a7a6a', 12)]; for (var i = 0; i < 6; i++) { var an = i * 1.05; a.push(P.sp(.13, Math.cos(an) * .18, .45, Math.sin(an) * .18, i % 2 ? '#3f7a35' : '#4f9040', 7)); } return a; });
  };

  /* ================= çarşı ================= */
  var STALL = {
    fruit: { c: '#b8211c', n: 'MEYVE' }, veg: { c: '#1f6a2a', n: 'SEBZE' }, spice: { c: '#c86410', n: 'BAHARAT' }, nuts: { c: '#7a4a1b', n: 'KURUYEMİŞ' },
    textile: { c: '#1f3f75', n: 'KUMAŞ' }, craft: { c: '#6a2a5a', n: 'EL SANATI' }, olive: { c: '#4a5a1a', n: 'ZEYTİN · PEYNİR' }
  };
  /* f_stall 3x2: tenteli pazar tezgâhı (müşteri +z'den gelir, satıcı arka orta karede durur); o.kind mal türü */
  M.f_stall = function (k, g, W, D, o) {
    var P = k.P, T = k.T, kd = STALL[o.kind] ? o.kind : 'fruit', S = STALL[kd], col = o.col || S.c, ty = .82, tz = .55;
    k.mm(g, 'f_stPosts', k.wood('#8a6a4a', .7), function () {
      return [P.box(.08, 2.42, .08, -1.4, 0, -.92), P.box(.08, 2.42, .08, 1.4, 0, -.92), P.box(.08, 2.12, .08, -1.4, 0, .92), P.box(.08, 2.12, .08, 1.4, 0, .92),
        P.box(2.9, .06, .06, 0, 2.08, .92), P.box(2.9, .06, .06, 0, 2.38, -.92),
        P.box(2.7, .06, .7, 0, ty - .06, tz), P.box(.06, ty - .06, .06, -1.3, 0, tz - .3), P.box(.06, ty - .06, .06, 1.3, 0, tz - .3), P.box(.06, ty - .06, .06, -1.3, 0, tz + .3), P.box(.06, ty - .06, .06, 1.3, 0, tz + .3),
        P.box(2.7, .05, .55, 0, .3, tz)];
    });
    // masa örtüsü / önlük
    var sk = stripes(k, 'f_stSkirt' + col, col, '#f4efe4', 12, false);
    panel(k, g, 'stSkirtP' + col, sk, 2.72, .5, .02, 0, .3, tz + .36);
    // eğimli tente ve fırfır
    var aw = stripes(k, 'f_stAwn' + col, col, '#f6f1e6', 12, false);
    var can = k.B(g, 3.1, .04, 2.1, 0, 2.18, 0, '#fff', { mat: k.texMat('f_stAwnM' + col, aw, { roughness: .9 }), sharp: true });
    can.rotation.x = .14; can.position.y = 2.28;
    var val = stripes(k, 'f_stVal' + col, col, '#f6f1e6', 12, true);
    var vm = k.tmat('f_stValM' + col, function () { return new T.MeshStandardMaterial({ map: val, transparent: true, alphaTest: .5, side: T.DoubleSide, roughness: .9 }); });
    var v1 = k.add(g, new T.PlaneGeometry(3.1, .26), '#fff', { mat: vm }, 0, 2.0, 1.06); v1.castShadow = false;
    // tabela
    var st = k.ctex('f_stSign' + kd, 256, 64, function (c, w, h) { c.fillStyle = '#f6efdc'; c.fillRect(0, 0, w, h); c.strokeStyle = col; c.lineWidth = 6; c.strokeRect(3, 3, w - 6, h - 6); txt(c, S.n, w / 2, h / 2 + 2, S.n.length > 10 ? 26 : 34, '#2b2420', '900'); });
    panel(k, g, 'stSignP' + kd, st, 1.3, .32, .03, 0, 2.1, 1.02);
    // arkada kasalar ve çuvallar (ortada satıcıya yer)
    k.mm(g, 'f_stBack' + kd, k.vc(.85), function () {
      var a = [P.box(.55, .35, .4, -1.05, 0, -.6, '#a8814f'), P.box(.55, .35, .4, -1.05, .36, -.62, '#9a7444'), P.box(.5, .3, .4, 1.05, 0, -.6, '#a8814f')];
      a.push(P.cy(.2, .22, .5, 1.05, .3, -.62, '#d9c49a', 10)); a.push(P.sp(.17, 1.05, .82, -.62, '#cbb68a', 8, [1, .45, 1]));
      return a;
    });
    // mallar
    var r = rng(kd.length * 13 + 5);
    k.mm(g, 'f_stGoods' + kd, k.vc(.6), function () {
      var a = [], i, j, x, cs;
      function crate(cx2, cz, w, col2) { a.push(P.box(w, .12, .42, cx2, ty, cz, '#b08a58')); return ty + .12; }
      if (kd === 'fruit' || kd === 'veg') {
        cs = kd === 'fruit' ? [['#f28c1a', .07], ['#c8322b', .065], ['#9ccf3a', .065], ['#f2d24b', .06], ['#6a2a6a', .045]] : [['#d93a2a', .065], ['#3a8a2a', .09], ['#5a2a6a', .08], ['#e8b030', .06], ['#2f6a2a', .11]];
        for (j = 0; j < 5; j++) {
          x = -1.08 + j * .54; var y0 = crate(x, tz, .48), rad = cs[j][1];
          for (i = 0; i < 9; i++) { var px = x + ((i % 3) - 1) * rad * 2.05, pz = tz + (Math.floor(i / 3) - 1) * rad * 2.05; a.push(P.sp(rad, px, y0 + rad, pz, cs[j][0], 8, kd === 'veg' && j === 2 ? [1, 1, 1.7] : null)); }
          for (i = 0; i < 4; i++) a.push(P.sp(rad, x + ((i % 2) - .5) * rad * 2, y0 + rad * 2.6, tz + (Math.floor(i / 2) - .5) * rad * 2, cs[j][0], 8));
          a.push(P.sp(rad, x, y0 + rad * 4.1, tz, cs[j][0], 8));
          a.push(P.box(.16, .1, .01, x, y0 + .02, tz + .25, '#f6f1e6'));
        }
        // önde karpuz / kabak yığını
        for (i = 0; i < 4; i++) a.push(P.sp(.17, -.8 + i * .5, .17, .78 + (i % 2) * .05, kd === 'fruit' ? '#2f6a2a' : '#e88a2a', 10, kd === 'fruit' ? [1.25, 1, 1] : [1, .8, 1]));
      } else if (kd === 'spice') {
        cs = ['#c8322b', '#e8a020', '#f2d24b', '#8a4a20', '#5a8a3a', '#7a1a2a', '#d9681a', '#a87a4a'];
        for (i = 0; i < 8; i++) {
          x = -1.14 + (i % 4) * .76; var z = tz + (i < 4 ? -.14 : .17), yb = ty + (i < 4 ? .1 : 0);
          if (i < 4) a.push(P.box(.62, .1, .3, x, ty, z, '#9a7444'));
          a.push(P.cy(.15, .12, .08, x, yb, z, '#b08a58', 12)); a.push(P.cy(0, .14, .2, x, yb + .08, z, cs[i], 12));
          a.push(P.box(.1, .07, .01, x, yb + .02, z + .16, '#f6f1e6'));
        }
        // asılı kurutulmuş biber ve sarımsak dizileri
        for (i = 0; i < 5; i++) for (j = 0; j < 6; j++) a.push(P.sp(.035, -1.0 + i * .5, 1.92 - j * .09, .9, i % 2 ? '#f0e6d2' : '#b02018', 6, i % 2 ? null : [1, 1.6, 1]));
        // arkada kavanoz rafı
        a.push(P.box(1.0, 1.2, .25, 0, .9, -.85, '#8a6a4a')); for (i = 0; i < 8; i++) a.push(P.cy(.05, .05, .14, -.36 + (i % 4) * .24, 1.2 + Math.floor(i / 4) * .4, -.75, cs[(i + 3) % 8], 8));
      } else if (kd === 'nuts') {
        cs = ['#c89a5a', '#8a5a2b', '#e8d0a0', '#6a3a1a', '#d9b070', '#a8c050'];
        for (i = 0; i < 6; i++) {
          x = -1.0 + (i % 3) * 1.0; var zz = tz + (i < 3 ? -.12 : .17), yy = i < 3 ? ty + .06 : ty;
          a.push(P.cy(.2, .17, .22, x, yy, zz, '#d9c49a', 12)); a.push(P.tor(.19, .035, x, yy + .22, zz, '#cbb68a', [PI / 2, 0, 0], PI * 2, 14));
          a.push(P.sp(.18, x, yy + .2, zz, cs[i], 10, [1, .35, 1])); a.push(P.box(.12, .08, .01, x, yy + .05, zz + .19, '#f6f1e6'));
        }
        a.push(P.box(.06, .03, .18, .3, ty + .3, tz + .1, '#c9ced4', [0, .5, .3]));
      } else if (kd === 'olive') {
        cs = ['#3a4a1a', '#1d1a1a', '#6a7a2a', '#4a2a2a'];
        for (i = 0; i < 4; i++) { x = -1.05 + i * .7; a.push(P.cy(.24, .2, .12, x, ty, tz - .05, '#e9e2d0', 14)); for (j = 0; j < 14; j++) a.push(P.sp(.03, x + (r() - .5) * .3, ty + .13 + r() * .04, tz - .05 + (r() - .5) * .3, cs[i], 5, [1, 1.3, 1])); }
        for (i = 0; i < 3; i++) { a.push(P.cy(.18, .18, .12, -.7 + i * .7, ty, tz + .28, '#f2d27a', 14)); }
        a.push(P.box(.3, .1, .2, .9, ty, tz + .28, '#f6f1e6'));
        for (i = 0; i < 4; i++) a.push(P.cy(.06, .07, .3, -.45 + i * .3, 1.0, -.8, i % 2 ? '#c9d070' : '#7a8a2a', 8));
        a.push(P.box(1.4, .05, .25, 0, .95, -.8, '#8a6a4a'));
      } else if (kd === 'textile') {
        cs = ['#c8322b', '#2e4f7a', '#e8b030', '#2f8f8a', '#8a3a6a', '#f4efe4', '#3a7a3a'];
        for (i = 0; i < 6; i++) { x = -1.05 + (i % 3) * .7 + (i < 3 ? 0 : .35); var zt = tz + (i < 3 ? -.12 : .16); for (j = 0; j < 5; j++) a.push(P.box(.48, .05, .26, x, ty + j * .052, zt, cs[(i + j) % 7], [0, (j % 2) * .06, 0])); }
        for (i = 0; i < 5; i++) a.push(P.cy(.09, .09, 1.1, -1.0 + i * .5, .1, -.82, cs[i], 10, [.15, 0, 0]));
      } else if (kd === 'craft') {
        cs = ['#2e5aa8', '#c8322b', '#2f8f8a', '#e8b030', '#f4efe4'];
        for (i = 0; i < 5; i++) { x = -1.08 + i * .54; a.push(P.box(.06, .06, .3, x, ty, tz - .2, '#6a4a30')); a.push(P.cy(.2, .2, .025, x, ty + .21, tz - .21, cs[i], 16, [PI / 2 - .25, 0, 0])); a.push(P.cy(.09, .09, .028, x, ty + .21, tz - .19, '#f4efe4', 12, [PI / 2 - .25, 0, 0])); }
        for (i = 0; i < 6; i++) { x = -1.1 + i * .44; a.push(P.geo(k.lathe('f_bowl', [[0, 0], [.06, 0], [.1, .03], [.12, .08], [.11, .085], [.08, .04], [0, .015]], 14), x, ty, tz + .18, cs[(i + 2) % 5])); }
        // arkada asılı kilimler
        a.push(P.box(.9, 1.2, .03, -.7, .8, -.95, '#a83a2a')); a.push(P.box(.75, .9, .03, -.7, .95, -.93, '#2e4f7a')); a.push(P.box(.9, 1.2, .03, .75, .8, -.95, '#2f6a5a')); a.push(P.box(.7, .95, .03, .75, .92, -.93, '#e8b030'));
      }
      return a;
    });
    if (kd === 'craft') {
      noShadow(k.mm(g, 'f_stLant', k.emis('#ffd27a', '#ff9a3a', 1.1), function () { var a = []; for (var i = 0; i < 4; i++) { a.push(P.sp(.11, -.9 + i * .6, 1.72, .7, '#fff', 8, [1, 1.3, 1])); } return a; }));
      k.mm(g, 'f_stLantC', k.vc(.4, .4), function () { var a = [], cs = ['#2e5aa8', '#c8322b', '#2f8f8a', '#8a3a6a']; for (var i = 0; i < 4; i++) { a.push(P.cy(.04, .09, .07, -.9 + i * .6, 1.85, .7, '#d9a441', 8)); a.push(P.tube([-.9 + i * .6, 1.92, .7], [-.9 + i * .6, 2.15, .7], .006, '#2b2b2e', 3)); a.push(P.cy(.115, .115, .04, -.9 + i * .6, 1.62, .7, cs[i], 10)); } return a; });
    }
    if (kd === 'textile') {
      var sm = k.tmat('f_stScarfM', function () { return new T.MeshStandardMaterial({ vertexColors: true, roughness: .85, side: T.DoubleSide }); });
      k.mm(g, 'f_stScarf', sm, function () { var a = [P.box(2.6, .03, .03, 0, 1.92, .82, '#8a6a4a')], cs = ['#c8322b', '#e8b030', '#2f8f8a', '#8a3a6a', '#2e4f7a', '#f2a0c0', '#3a7a3a']; for (var i = 0; i < 7; i++) a.push(P.box(.26, .8, .01, -1.08 + i * .36, 1.12, .84, cs[i], [0, (i % 2) * .2 - .1, 0])); return a; });
    }
  };
  /* f_crates 1x1: üst üste kasalar, hasır sepetler */
  M.f_crates = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'f_crWood', k.wood('#a8814f', .8), function () { return [P.box(.5, .3, .38, -.12, 0, -.1), P.box(.5, .3, .38, -.1, .31, -.12), P.box(.46, .28, .36, .18, 0, .22)]; });
    k.mm(g, 'f_crFill', k.vc(.6), function () {
      var a = [], i;
      for (i = 0; i < 6; i++) a.push(P.sp(.07, -.3 + (i % 3) * .16, .64, -.2 + Math.floor(i / 3) * .15, '#f28c1a', 7));
      for (i = 0; i < 6; i++) a.push(P.sp(.065, .03 + (i % 3) * .14, .32, .14 + Math.floor(i / 3) * .15, '#9ccf3a', 7));
      a.push(P.cy(.17, .13, .24, .28, 0, -.25, '#c9a46a', 12)); a.push(P.tor(.17, .02, .28, .24, -.25, '#a8814f', [PI / 2, 0, 0], PI * 2, 14));
      for (i = 0; i < 5; i++) a.push(P.sp(.06, .26 + (i % 2) * .06, .27, -.3 + i * .03, '#c8322b', 6));
      return a;
    });
  };
  /* f_cafet 2x2: çay bahçesi masası: alçak bakır tepsili masa, 4 tabure (seats yüzü masaya), ince belli bardaklar, demlik */
  M.f_cafet = function (k, g, W, D, o) {
    var P = k.P, c = .62, sh = .42, seats = [[0, -c, 0], [0, c, PI], [-c, 0, PI / 2], [c, 0, -PI / 2]];
    k.mm(g, 'f_ctTable', k.wood('#6a4a30', .55), function () { return [P.cy(.04, .05, .62, 0, 0, 0, '#fff', 8), P.cy(.22, .26, .04, 0, 0, 0, '#fff', 14), P.cy(.36, .36, .04, 0, .62, 0, '#fff', 18)]; });
    k.mm(g, 'f_ctTray', k.mat('#c87a3a', .35, .6), function () { return [P.cy(.3, .3, .015, 0, .66, 0, '#fff', 20), P.tor(.3, .012, 0, .675, 0, '#fff', [PI / 2, 0, 0], PI * 2, 20)]; });
    k.mm(g, 'f_ctStools', k.vc(.7), function () { var a = []; seats.forEach(function (s, i) { a.push(P.cy(.17, .19, .04, s[0], sh - .04, s[1], i % 2 ? '#c8322b' : '#2e4f7a', 12)); for (var j = 0; j < 4; j++) { var an = j * PI / 2 + PI / 4; a.push(P.tube([s[0] + Math.cos(an) * .12, sh - .04, s[1] + Math.sin(an) * .12], [s[0] + Math.cos(an) * .16, 0, s[1] + Math.sin(an) * .16], .015, '#6a4a30', 4)); } }); return a; });
    k.mm(g, 'f_ctGlass', k.vc(.15, .1), function () {
      var a = [], tg = k.lathe('f_tulip', [[0, 0], [.022, 0], [.026, .03], [.016, .05], [.026, .085], [.03, .1], [.025, .1], [0, .095]], 10);
      seats.forEach(function (s) { var x = s[0] * .38, z = s[1] * .38; a.push(P.cy(.045, .04, .008, x, .675, z, '#f4f4f2', 12)); a.push(P.geo(tg, x, .683, z, '#9a2a1a')); });
      a.push(P.cy(.07, .08, .14, .05, .675, -.05, '#d9dde2', 12)); a.push(P.cy(.05, .065, .1, .05, .815, -.05, '#d9dde2', 12)); a.push(P.sp(.02, .05, .93, -.05, '#2b2b2e', 6));
      a.push(P.box(.08, .03, .08, -.1, .675, .1, '#f4f1ea'));
      return a;
    });
    g.userData.seats = seats; g.userData.seatH = sh;
  };
  /* f_cart 2x1: simit arabası (büyük tekerlekli, camlı vitrin, şemsiye) */
  M.f_cart = function (k, g, W, D, o) {
    var P = k.P, T = k.T;
    k.mm(g, 'f_caBody', k.vc(.6), function () { return [P.box(1.2, .55, .6, -.1, .42, 0, '#c8322b'), P.box(1.26, .05, .66, -.1, .97, 0, '#f4f1ea'), P.box(.05, .05, .5, .62, .85, 0, '#2b2e33'), P.tube([.5, .9, -.25], [.8, .95, -.25], .02, '#2b2e33', 6), P.tube([.5, .9, .25], [.8, .95, .25], .02, '#2b2e33', 6), P.tube([.8, .95, -.25], [.8, .95, .25], .025, '#2b2e33', 6)]; });
    k.mm(g, 'f_caWheel', k.vc(.5, .3), function () { var a = []; [-.33, .33].forEach(function (z) { a.push(P.tor(.32, .03, -.35, .32, z * 1.05, '#2b2e33', [0, 0, 0], PI * 2, 18)); for (var i = 0; i < 6; i++) a.push(P.box(.02, .62, .02, -.35, .01, z * 1.05, '#d9a441', [0, 0, i * PI / 6])); a.push(P.cy(.05, .05, .08, -.35, .28, z * 1.05, '#d9a441', 8, [PI / 2, 0, 0])); }); a.push(P.box(.05, .42, .05, .4, 0, 0, '#2b2e33')); return a; });
    var gb = k.B(g, 1.0, .45, .5, -.1, 1.0, 0, '#fff', { mat: k.glass(), sharp: true }); gb.castShadow = false; gb.renderOrder = 2;
    k.mm(g, 'f_caSimit', k.mat('#b9732e', .7), function () { var a = []; for (var i = 0; i < 10; i++) a.push(P.tor(.09, .03, -.48 + (i % 5) * .19, 1.06 + Math.floor(i / 5) * .14, -.05 + (i % 2) * .08, '#fff', [PI / 2 + .3, 0, 0], PI * 2, 14)); return a; });
    k.mm(g, 'f_caSesame', k.mat('#e8d6a8', .7), function () { var a = []; for (var i = 0; i < 10; i++) a.push(P.tor(.09, .012, -.48 + (i % 5) * .19, 1.1 + Math.floor(i / 5) * .14, -.05 + (i % 2) * .08, '#fff', [PI / 2 + .3, 0, 0], PI * 2, 14)); return a; }).castShadow = false;
    k.mm(g, 'f_caUmb', k.vc(.6), function () { return [P.cy(.02, .02, 1.4, -.65, .97, .2, '#2b2e33', 6), P.cy(.04, .95, .3, -.65, 2.3, .2, '#c8322b', 12), P.cy(.01, .9, .05, -.65, 2.27, .2, '#f4f1ea', 12)]; });
  };

  /* ================= lunapark ================= */
  /* f_wheel 6x3: büyük dönme dolap (yavaşça döner, kabinler dik kalır); önde biniş platformu ve sabit kabin (seats 0-1, +z'ye bakar) */
  M.f_wheel = function (k, g, W, D, o) {
    var P = k.P, T = k.T, R = 4.1, cy = 5.25, zw = -.62, N = 10;
    k.mm(g, 'f_whLegs', k.mat('#eef0f2', .35, .5), function () {
      var a = [];
      [-1, 1].forEach(function (s) {
        var zf = zw + s * .78, za = zw + s * .36;
        a.push(P.tube([-2.4, 0, zf], [0, cy, za], .1, '#fff', 8)); a.push(P.tube([2.4, 0, zf], [0, cy, za], .1, '#fff', 8));
        a.push(P.tube([-1.45, cy * .4, zw + s * .6], [1.45, cy * .4, zw + s * .6], .05, '#fff', 6));
        a.push(P.tube([-.9, cy * .65, zw + s * .5], [.9, cy * .65, zw + s * .5], .04, '#fff', 6));
      });
      a.push(P.cy(.17, .17, .95, 0, cy - .475, zw, '#fff', 12, [PI / 2, 0, 0]));
      return a;
    });
    k.mm(g, 'f_whBase', k.mat('#a9a49b', .85), function () { return [P.box(.7, .15, .7, -2.4, 0, zw - .78), P.box(.7, .15, .7, 2.4, 0, zw - .78), P.box(.7, .15, .7, -2.4, 0, zw + .78), P.box(.7, .15, .7, 2.4, 0, zw + .78)]; }).castShadow = false;
    // biniş platformu, merdiven, korkuluk, sabit kabin
    k.mm(g, 'f_whDeck', k.vc(.7, .2), function () {
      return [P.box(3.3, .4, 1.15, 0, 0, .82, '#c9ced4'), P.box(3.34, .04, 1.19, 0, .4, .82, '#6f757d'), P.box(.8, .2, .35, 2.0, 0, 1.2, '#c9ced4'), P.box(.8, .04, .37, 2.0, .2, 1.2, '#6f757d'),
        P.tube([-1.62, .42, .3], [-1.62, 1.35, .3], .025, '#e04f4a', 6), P.tube([-1.62, 1.35, .3], [-1.62, 1.35, 1.35], .025, '#e04f4a', 6), P.tube([-1.62, .42, 1.35], [-1.62, 1.35, 1.35], .025, '#e04f4a', 6),
        P.tube([1.62, .42, .3], [1.62, 1.35, .3], .025, '#e04f4a', 6), P.tube([-1.62, 1.35, .3], [1.62, 1.35, .3], .025, '#e04f4a', 6)];
    });
    var seats = [[-.27, .86, 0, .84], [.27, .86, 0, .84]];
    k.mm(g, 'f_whGond', k.vc(.45, .2), function () {
      return [P.rb(1.15, .1, .75, .04, 0, .42, .82, '#3fa9ff'), P.rb(1.1, .06, .36, .03, 0, .78, .86, '#f4f1ea'), P.rb(1.1, .5, .08, .03, 0, .82, .62, '#3fa9ff'), P.rb(1.15, .3, .06, .03, 0, .52, 1.2, '#3fa9ff'),
        P.box(.06, .5, .7, -.56, .52, .87, '#3fa9ff'), P.box(.06, .5, .7, .56, .52, .87, '#3fa9ff'), P.tube([-.56, 1.0, .62], [-.56, 2.35, .7], .025, '#d9a441', 6), P.tube([.56, 1.0, .62], [.56, 2.35, .7], .025, '#d9a441', 6),
        P.tube([-.56, 2.35, .7], [.56, 2.35, .7], .03, '#d9a441', 6), P.tube([0, 2.35, .7], [0, 2.75, .62], .03, '#d9a441', 6)];
    });
    var sgt = k.ctex('f_whSign', 256, 64, function (c, w, h) { c.fillStyle = '#1d2b55'; c.fillRect(0, 0, w, h); txt(c, 'DÖNME DOLAP', w / 2, h / 2 + 2, 34, '#f2d24b', '900'); });
    glowPanel(k, g, 'whSignP', sgt, 1.6, .4, .04, -.2, 1.45, .3, .5);
    // dönen tekerlek
    var rot = new T.Group(); rot.position.set(0, cy, zw); g.add(rot);
    var rim = k.mm(rot, 'f_whRim', k.mat('#d42a24', .35, .4), function () {
      var a = [P.tor(R, .07, 0, 0, -.25, '#fff', [0, 0, 0], PI * 2, 56), P.tor(R, .07, 0, 0, .25, '#fff', [0, 0, 0], PI * 2, 56), P.tor(R * .62, .045, 0, 0, -.25, '#fff', [0, 0, 0], PI * 2, 40), P.tor(R * .62, .045, 0, 0, .25, '#fff', [0, 0, 0], PI * 2, 40)];
      for (var i = 0; i < N; i++) { var an = i * PI * 2 / N; a.push(P.tube([Math.cos(an) * R, Math.sin(an) * R, -.27], [Math.cos(an) * R, Math.sin(an) * R, .27], .04, '#fff', 6)); }
      return a;
    });
    k.mm(rot, 'f_whSpokes', k.mat('#f4f1ea', .4, .4), function () {
      var a = [P.cy(.42, .42, .62, 0, -.31, 0, '#fff', 16, [PI / 2, 0, 0])];
      for (var i = 0; i < N * 2; i++) { var an = i * PI / N; [-.25, .25].forEach(function (z) { a.push(P.tube([0, 0, z * .6], [Math.cos(an) * R, Math.sin(an) * R, z], .022, '#fff', 4)); }); }
      return a;
    });
    noShadow(k.mm(rot, 'f_whBulbs', k.emis('#fff1c8', '#ffd27a', 1.6), function () { var a = []; for (var i = 0; i < 40; i++) { var an = i * PI / 20; a.push(P.sp(.045, Math.cos(an) * R, Math.sin(an) * R, .33, '#fff', 5)); } for (i = 0; i < 12; i++) { var b = i * PI / 6; a.push(P.sp(.05, Math.cos(b) * .5, Math.sin(b) * .5, .33, '#fff', 5)); } return a; }));
    var cc = ['#e04f8a', '#f2d24b', '#3ddc84', '#ff8a3d', '#9b6bff'], cabs = [];
    for (var i = 0; i < N; i++) {
      var col = cc[i % cc.length];
      cabs.push(k.mm(g, 'f_whCab' + col, k.vc(.45, .15), (function (cl) { return function () {
        return [P.tube([0, 0, -.2], [0, 0, .2], .03, '#d9a441', 6), P.tube([-.2, -.02, 0], [0, 0, 0], .015, '#d9a441', 4), P.tube([0, 0, 0], [0, -.38, 0], .025, '#d9a441', 5),
          P.rb(.62, .08, .44, .04, 0, -.44, 0, '#f4f1ea'), P.rb(.6, .34, .42, .06, 0, -.95, 0, cl), P.rb(.66, .06, .46, .03, 0, -.62, 0, '#f4f1ea'),
          P.box(.04, .3, .04, -.27, -.62, .17, '#f4f1ea'), P.box(.04, .3, .04, .27, -.62, .17, '#f4f1ea'), P.box(.04, .3, .04, -.27, -.62, -.17, '#f4f1ea'), P.box(.04, .3, .04, .27, -.62, -.17, '#f4f1ea')];
      }; })(col)));
    }
    var last = -1;
    function spin() {
      var t = now() * .11;
      if (t === last) return; last = t;
      rot.rotation.z = t;
      for (var j = 0; j < N; j++) { var a = t + j * PI * 2 / N; cabs[j].position.set(Math.cos(a) * R, cy + Math.sin(a) * R, zw); }
    }
    spin(); rim.onBeforeRender = spin;
    g.userData.seats = seats; g.userData.seatH = .84;
  };
  /* f_carousel 4x4: atlıkarınca (döner; atlar inip kalkar), çizgili tente, pirinç direkler */
  M.f_carousel = function (k, g, W, D, o) {
    var P = k.P, T = k.T, Rr = 1.35, NH = 8;
    k.mm(g, 'f_caBase', k.vc(.6), function () { return [P.cy(1.95, 1.98, .18, 0, 0, 0, '#c9a24a', 28), P.cy(1.85, 1.85, .1, 0, .18, 0, '#f4f1ea', 28)]; });
    var rot = new T.Group(); g.add(rot);
    k.mm(rot, 'f_caFloor', k.vc(.5, .1), function () {
      var a = [P.cy(1.78, 1.78, .05, 0, .28, 0, '#7a1a2a', 28), P.cy(.32, .36, 2.55, 0, .3, 0, '#f4f1ea', 16)];
      for (var i = 0; i < 8; i++) a.push(P.box(.5, .9, .02, Math.cos(i * PI / 4) * .36, 1.2, Math.sin(i * PI / 4) * .36, i % 2 ? '#d9a441' : '#3a6ab8', [0, -i * PI / 4 + PI / 2, 0]));
      return a;
    });
    k.mm(rot, 'f_caPoles', k.mat('#d9a441', .3, .8), function () { var a = []; for (var i = 0; i < NH; i++) { var an = i * PI * 2 / NH; a.push(P.cy(.025, .025, 2.55, Math.cos(an) * Rr, .32, Math.sin(an) * Rr, '#fff', 6)); } return a; });
    var ct = stripes(k, 'f_caCanT', '#d42a24', '#f6f1e6', 16, false);
    var cm = k.tmat('f_caCanM', function () { return new T.MeshStandardMaterial({ map: ct, roughness: .85, side: T.DoubleSide }); });
    var cone = k.add(rot, new T.ConeGeometry(2.1, .8, 32, 1, true), '#fff', { mat: cm }, 0, 3.25, 0);
    k.mm(rot, 'f_caTop', k.vc(.4, .4), function () { return [P.cy(2.1, 2.1, .08, 0, 2.8, 0, '#d9a441', 32), P.sp(.12, 0, 3.75, 0, '#d9a441', 10), P.cy(.02, .02, .4, 0, 3.75, 0, '#d9a441', 5)]; });
    var vt = stripes(k, 'f_caValT', '#2a5ab0', '#f2c21b', 24, true);
    var vm = k.tmat('f_caValM', function () { return new T.MeshStandardMaterial({ map: vt, transparent: true, alphaTest: .5, side: T.DoubleSide, roughness: .85 }); });
    noShadow(k.add(rot, new T.CylinderGeometry(2.12, 2.12, .32, 32, 1, true), '#fff', { mat: vm }, 0, 2.66, 0));
    noShadow(k.mm(rot, 'f_caBulbs', k.emis('#fff1c8', '#ffd27a', 1.5), function () { var a = []; for (var i = 0; i < 24; i++) { var an = i * PI / 12; a.push(P.sp(.04, Math.cos(an) * 2.14, 2.86, Math.sin(an) * 2.14, '#fff', 5)); } return a; }));
    // atlar: çift/tek iki grup, ters fazda iner kalkar
    var hc = ['#f4f1ea', '#f2d6a0', '#e9e4f2', '#f4f1ea'];
    function horses(par) {
      var a = [];
      for (var i = par; i < NH; i += 2) {
        var an = i * PI * 2 / NH, cx = Math.cos(an) * Rr, cz = Math.sin(an) * Rr, yaw = -an - PI / 2 + PI / 2, c = hc[i % 4], y = 1.05;
        var cs = Math.cos(an + PI / 2), sn = Math.sin(an + PI / 2);
        var off = function (dx, dy, dz) { return [cx + dx * cs - dz * sn, y + dy, cz + dx * sn + dz * cs]; };
        var yr = -(an + PI / 2);
        var p0 = off(0, 0, 0); a.push(P.geo(new T.SphereGeometry(1, 10, 8), p0[0], p0[1], p0[2], c, [0, yr, 0], [.36, .16, .13]));
        var n0 = off(.25, .06, 0), n1 = off(.38, .3, 0); a.push(P.tube(n0, n1, .055, c, 6));
        var hd = off(.44, .3, 0); a.push(P.geo(new T.SphereGeometry(1, 8, 6), hd[0], hd[1], hd[2], c, [0, yr, -.5], [.15, .065, .07]));
        var mn0 = off(.22, .14, 0), mn1 = off(.36, .36, 0); a.push(P.tube(mn0, mn1, .03, '#8a5a2b', 5));
        [[.2, .06], [.2, -.06], [-.2, .06], [-.2, -.06]].forEach(function (q, j) { var l0 = off(q[0], -.05, q[1]), l1 = off(q[0] + (j < 2 ? .14 : -.12), -.36, q[1]); a.push(P.tube(l0, l1, .028, c, 5)); });
        var t0 = off(-.33, .03, 0), t1 = off(-.46, -.2, 0); a.push(P.tube(t0, t1, .03, '#8a5a2b', 5));
        var sd = off(-.02, .13, 0); a.push(P.geo(new T.BoxGeometry(.22, .05, .28), sd[0], sd[1], sd[2], i % 4 < 2 ? '#c8322b' : '#3a6ab8', [0, yr, 0]));
      }
      return a;
    }
    var hA = k.mm(rot, 'f_caHorseA', k.vc(.45, .1), function () { return horses(0); });
    var hB = k.mm(rot, 'f_caHorseB', k.vc(.45, .1), function () { return horses(1); });
    var last = -1;
    function spin() {
      var t = now();
      if (t === last) return; last = t;
      rot.rotation.y = t * .35;
      hA.position.y = Math.sin(t * 1.8) * .14; hB.position.y = -Math.sin(t * 1.8) * .14;
    }
    spin(); cone.onBeforeRender = spin;
  };
  /* f_bumper 5x4: çarpışan araba pisti (yükseltilmiş metal zemin, lastik kenar, tavan ızgarası); seats = 4 araba */
  M.f_bumper = function (k, g, W, D, o) {
    var P = k.P, T = k.T, hw = 2.4, hd = 1.9, fy = .14;
    var ft = k.ctex('f_bmFloor', 128, 128, function (c, w, h) { c.fillStyle = '#5d636b'; c.fillRect(0, 0, w, h); for (var y = 0; y < h; y += 8) for (var x = (y / 8) % 2 ? 4 : 0; x < w; x += 8) { c.fillStyle = 'rgba(255,255,255,.08)'; c.fillRect(x, y, 4, 2); } });
    ft.wrapS = ft.wrapT = T.RepeatWrapping; ft.repeat.set(4, 3);
    k.B(g, hw * 2, fy, hd * 2, 0, 0, 0, '#fff', { mat: k.texMat('f_bmFloorM', ft, { roughness: .45, metalness: .5 }), sharp: true }).castShadow = false;
    k.mm(g, 'f_bmRail', k.mat('#1d1d20', .8), function () { return [P.box(hw * 2, .32, .12, 0, fy, -hd + .06), P.box(.12, .32, hd * 2, -hw + .06, fy, 0), P.box(.12, .32, hd * 2, hw - .06, fy, 0), P.box(hw * 2 - 1.2, .32, .12, -.6, fy, hd - .06)]; });
    k.mm(g, 'f_bmFrame', k.vc(.4, .4), function () {
      var a = [], pc = '#c8231e', y2 = 2.7;
      [[-hw, -hd], [hw, -hd], [-hw, hd], [hw, hd]].forEach(function (q) { a.push(P.cy(.07, .08, y2, q[0] * .97, 0, q[1] * .97, pc, 8)); });
      a.push(P.box(hw * 2, .12, .12, 0, y2, -hd * .97, '#f2d24b')); a.push(P.box(hw * 2, .12, .12, 0, y2, hd * .97, '#f2d24b')); a.push(P.box(.12, .12, hd * 2, -hw * .97, y2, 0, '#f2d24b')); a.push(P.box(.12, .12, hd * 2, hw * .97, y2, 0, '#f2d24b'));
      for (var i = 1; i < 4; i++) a.push(P.box(.03, .03, hd * 2, -hw + i * hw / 2, y2 + .04, 0, '#2b2e33'));
      return a;
    });
    noShadow(k.mm(g, 'f_bmLights', k.emis('#fff1c8', '#ffcf6a', 1.4), function () { var a = []; for (var i = 0; i < 16; i++) { a.push(P.sp(.045, -hw + .15 + i * (hw * 2 - .3) / 15, 2.68, hd * .97 + .07, '#fff', 5)); a.push(P.sp(.045, -hw + .15 + i * (hw * 2 - .3) / 15, 2.68, -hd * .97 - .07, '#fff', 5)); } return a; }));
    var st = k.ctex('f_bmSign', 256, 64, function (c, w, h) { c.fillStyle = '#e04f4a'; c.fillRect(0, 0, w, h); txt(c, 'ÇARPIŞAN ARABALAR', w / 2, h / 2 + 2, 26, '#fff', '900'); });
    glowPanel(k, g, 'bmSignP', st, 2.4, .5, .04, 0, 2.85, hd * .97 + .08, .5);
    var seats = [[-1.25, -.6, .5, .36], [.8, -.75, -.4, .36], [-.3, .75, 2.5, .36], [1.5, .65, -2.3, .36]], cc = ['#3fa9ff', '#e04f8a', '#3ddc84', '#f2d24b'];
    seats.forEach(function (s, i) {
      var m = k.mm(g, 'f_bmCar' + cc[i], k.vc(.35, .3), function () {
        return [P.rb(.95, .16, 1.15, .07, 0, fy + .06, 0, '#1d1d20'), P.rb(.85, .28, 1.0, .12, 0, fy + .14, .02, cc[i]), P.rb(.5, .06, .42, .03, 0, fy + .22, -.02, '#2b2e33'), P.rb(.5, .36, .1, .04, 0, fy + .24, -.24, cc[i]),
          P.cy(.02, .02, .3, 0, fy + .36, .3, '#2b2e33', 5, [-.5, 0, 0]), P.tor(.09, .015, 0, fy + .52, .38, '#1d1d20', [-.9, 0, 0], PI * 2, 12), P.cy(.015, .015, 2.2, 0, fy + .3, -.4, '#c9ced4', 4), P.box(.08, .06, .02, 0, fy + .32, .53, '#f4f1ea')];
      });
      m.position.set(s[0], 0, s[1]); m.rotation.y = s[2];
    });
    g.userData.seats = seats; g.userData.seatH = .36;
  };
  /* f_shoot 3x2: nişan atma tezgâhı (arkada ördek ve hedef dizisi, önde tezgâh ve oyuncak tüfekler; görevli arka orta karede) */
  M.f_shoot = function (k, g, W, D, o) {
    var P = k.P, T = k.T;
    k.mm(g, 'f_shBooth', k.vc(.7), function () {
      return [P.box(3.0, 2.6, .1, 0, 0, -.95, '#1d2b55'), P.box(.1, 2.6, 1.9, -1.45, 0, 0, '#c8231e'), P.box(.1, 2.6, 1.9, 1.45, 0, 0, '#c8231e'), P.box(3.0, .06, 1.95, 0, 2.6, 0, '#f2c21b'),
        P.box(2.8, .95, .35, 0, 0, .78, '#c8231e'), P.box(2.9, .06, .45, 0, .95, .78, '#f4f1ea'), P.box(2.8, .08, .02, 0, .5, .96, '#f2d24b')];
    });
    var aw = stripes(k, 'f_shAwn', '#c8231e', '#f4f1ea', 14, true);
    var am = k.tmat('f_shAwnM', function () { return new T.MeshStandardMaterial({ map: aw, transparent: true, alphaTest: .5, side: T.DoubleSide, roughness: .9 }); });
    var a1 = k.add(g, new T.PlaneGeometry(3.1, .7), '#fff', { mat: am }, 0, 2.45, 1.15); a1.rotation.x = -.6; a1.castShadow = false;
    var tt = k.ctex('f_shTargets', 512, 256, function (c, w, h) {
      c.fillStyle = '#1d2b55'; c.fillRect(0, 0, w, h);
      for (var i = 0; i < 9; i++) { c.fillStyle = '#f4f1ea'; c.beginPath(); c.arc(30 + i * 56, 60, 22, 0, 7); c.fill(); c.fillStyle = '#e04f4a'; c.beginPath(); c.arc(30 + i * 56, 60, 14, 0, 7); c.fill(); c.fillStyle = '#f4f1ea'; c.beginPath(); c.arc(30 + i * 56, 60, 6, 0, 7); c.fill(); }
      for (i = 0; i < 7; i++) { c.fillStyle = '#f2d24b'; c.beginPath(); c.ellipse(40 + i * 72, 170, 26, 16, 0, 0, 7); c.fill(); c.beginPath(); c.arc(60 + i * 72, 152, 11, 0, 7); c.fill(); c.fillStyle = '#f2913a'; c.fillRect(68 + i * 72, 150, 10, 5); }
      c.fillStyle = '#c9a24a'; c.fillRect(0, 196, w, 8); c.fillStyle = '#3a6ab8'; c.fillRect(0, 216, w, 40);
      for (i = 0; i < 16; i++) { c.fillStyle = i % 2 ? '#f2d24b' : '#ffffff'; c.beginPath(); c.arc(16 + i * 32, 236, 5, 0, 7); c.fill(); }
    });
    panel(k, g, 'shTargetsP', tt, 2.8, 1.4, .02, 0, .95, -.89, { roughness: .6 });
    var sg = k.ctex('f_shSign', 256, 64, function (c, w, h) { c.fillStyle = '#f2d24b'; c.fillRect(0, 0, w, h); txt(c, 'NİŞAN AT · KAZAN', w / 2, h / 2 + 2, 28, '#c8322b', '900'); });
    glowPanel(k, g, 'shSignP', sg, 2.2, .5, .04, 0, 2.66, .98, .45);
    k.mm(g, 'f_shGuns', k.vc(.5, .3), function () {
      var a = [];
      [-.7, .7].forEach(function (x) { a.push(P.box(.08, .06, .62, x, 1.0, .72, '#5a3b26', [0, 0, 0])); a.push(P.cy(.018, .018, .5, x, 1.04, .32, '#2b2e33', 6, [PI / 2, 0, 0])); a.push(P.box(.05, .1, .06, x, .95, .75, '#5a3b26')); });
      for (var i = 0; i < 3; i++) a.push(P.sp(.08, -1.1 + i * .16, 1.05 + i % 2 * .04, .7, ['#e86aa8', '#3fa9ff', '#f2d24b'][i], 8));
      return a;
    });
    noShadow(k.mm(g, 'f_shBulbs', k.emis('#fff1c8', '#ffcf6a', 1.4), function () { var a = []; for (var i = 0; i < 12; i++) a.push(P.sp(.04, -1.35 + i * .245, 2.5, .95, '#fff', 5)); return a; }));
    k.mm(g, 'f_shPrizes', k.vc(.8), function () { var a = [], cs = ['#e86aa8', '#3fa9ff', '#f2d24b', '#9b6bff', '#3ddc84']; for (var i = 0; i < 5; i++) { var x = -1.1 + i * .55; a.push(P.sp(.16, x, 2.2, -.8, cs[i], 8)); a.push(P.sp(.1, x, 2.42, -.8, cs[i], 8)); a.push(P.sp(.04, x - .07, 2.5, -.78, cs[i], 6)); a.push(P.sp(.04, x + .07, 2.5, -.78, cs[i], 6)); } return a; });
  };
  /* f_toys 3x2: oyuncak / ödül tezgâhı: raflarda peluşlar, asılı büyük peluşlar, balonlu tezgâh; görevli arka orta karede */
  M.f_toys = function (k, g, W, D, o) {
    var P = k.P, T = k.T;
    k.mm(g, 'f_tyBooth', k.vc(.7), function () {
      return [P.box(3.0, 2.6, .1, 0, 0, -.95, '#1f6f6a'), P.box(.1, 2.6, 1.9, -1.45, 0, 0, '#6a2ac8'), P.box(.1, 2.6, 1.9, 1.45, 0, 0, '#6a2ac8'), P.box(3.0, .06, 1.95, 0, 2.6, 0, '#f4f1ea'),
        P.box(2.8, .95, .35, 0, 0, .78, '#6a2ac8'), P.box(2.9, .06, .45, 0, .95, .78, '#f4f1ea'), P.box(2.8, .05, .3, 0, 1.25, -.78, '#f4f1ea'), P.box(2.8, .05, .3, 0, 1.75, -.78, '#f4f1ea')];
    });
    var aw = stripes(k, 'f_tyAwn', '#6a2ac8', '#f4f1ea', 14, true);
    var am = k.tmat('f_tyAwnM', function () { return new T.MeshStandardMaterial({ map: aw, transparent: true, alphaTest: .5, side: T.DoubleSide, roughness: .9 }); });
    var a1 = k.add(g, new T.PlaneGeometry(3.1, .7), '#fff', { mat: am }, 0, 2.45, 1.15); a1.rotation.x = -.6; a1.castShadow = false;
    var sg = k.ctex('f_tySign', 256, 64, function (c, w, h) { c.fillStyle = '#f4f1ea'; c.fillRect(0, 0, w, h); txt(c, 'OYUNCAK DÜNYASI', w / 2, h / 2 + 2, 28, '#7a3ac8', '900'); });
    glowPanel(k, g, 'tySignP', sg, 2.2, .5, .04, 0, 2.66, .98, .45);
    k.mm(g, 'f_tyPlush', k.vc(.85), function () {
      var a = [], cs = ['#c89a6a', '#e86aa8', '#3fa9ff', '#f2d24b', '#f4f1ea', '#9b6bff', '#3ddc84'], i;
      function bear(x, y, z, s, c) { a.push(P.sp(.16 * s, x, y + .14 * s, z, c, 8, [1, 1.1, .9])); a.push(P.sp(.11 * s, x, y + .38 * s, z + .02, c, 8)); a.push(P.sp(.04 * s, x - .08 * s, y + .48 * s, z, c, 6)); a.push(P.sp(.04 * s, x + .08 * s, y + .48 * s, z, c, 6)); a.push(P.sp(.035 * s, x, y + .36 * s, z + .11 * s, '#3a2a20', 6)); }
      for (i = 0; i < 7; i++) bear(-1.2 + i * .4, 1.3, -.78, .8, cs[i]);
      for (i = 0; i < 7; i++) bear(-1.2 + i * .4, 1.8, -.78, .8, cs[(i + 3) % 7]);
      for (i = 0; i < 4; i++) bear(-1.05 + i * .7, .3, -.6, 1.25, cs[(i + 1) % 7]);
      bear(-1.2, 1.0, .74, .7, cs[2]); bear(1.2, 1.0, .74, .7, cs[1]);
      for (i = 0; i < 4; i++) { a.push(P.tube([-1.0 + i * .66, 2.6, .9], [-1.0 + i * .66, 2.2, .9], .008, '#2b2b2e', 3)); bear(-1.0 + i * .66, 1.68, .9, 1.1, cs[(i + 4) % 7]); }
      return a;
    });
    k.mm(g, 'f_tyBalls', k.vc(.3), function () { var a = [], cs = ['#e04f4a', '#3fa9ff', '#f2d24b', '#3ddc84']; for (var i = 0; i < 6; i++) a.push(P.sp(.1, -.5 + i * .2, 1.08, .7, cs[i % 4], 10)); return a; });
  };
  /* f_candy 1x1: pamuk şeker arabası (pembe, çizgili şemsiye, makine kazanı, çubuklarda pamuk şekerler) */
  M.f_candy = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'f_cdBody', k.vc(.5, .2), function () {
      return [P.rb(.8, .7, .5, .05, 0, .2, -.05, '#e0508e'), P.rb(.86, .05, .56, .02, 0, .9, -.05, '#f4f1ea'), P.cy(.15, .15, .06, -.3, .05, .22, '#2b2e33', 12, [0, 0, PI / 2]), P.cy(.15, .15, .06, .3, .05, .22, '#2b2e33', 12, [0, 0, PI / 2]),
        P.cy(.22, .14, .2, -.12, .95, -.12, '#c9ced4', 16), P.cy(.08, .08, .08, -.12, .95, -.12, '#e04f4a', 10), P.cy(.02, .02, 1.35, .33, .95, -.25, '#f4f1ea', 6), P.box(.6, .04, .04, 0, .55, .21, '#f4f1ea')];
    });
    k.mm(g, 'f_cdFloss', k.vc(.95), function () {
      var a = [], cs = ['#f6b8d2', '#b8dcf6', '#f6b8d2', '#f4f1ea'];
      a.push(P.sp(.16, -.12, 1.12, -.12, '#f9d2e4', 10, [1.1, .5, 1.1]));
      for (var i = 0; i < 4; i++) { var x = .2 + (i % 2) * .14, z = -.05 + Math.floor(i / 2) * .14; a.push(P.cy(.008, .008, .25, x, .95, z, '#f4f1ea', 4)); a.push(P.sp(.08, x, 1.25, z, cs[i], 8, [1, 1.25, 1])); }
      return a;
    });
    k.mm(g, 'f_cdUmb', k.vc(.6), function () { return [P.cy(.03, .62, .25, .33, 2.25, -.25, '#e0508e', 12), P.cy(.01, .6, .04, .33, 2.24, -.25, '#f4f1ea', 12), P.sp(.04, .33, 2.53, -.25, '#f4f1ea', 6)]; });
  };
  /* f_ticket 1x1: bilet gişesi */
  M.f_ticket = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'f_tkBox', k.vc(.6), function () {
      return [P.box(.8, .95, .7, 0, 0, -.05, '#2a5ab0'), P.box(.8, .9, .1, 0, 1.5, -.35, '#2a5ab0'), P.box(.08, .55, .7, -.36, .95, -.05, '#2a5ab0'), P.box(.08, .55, .7, .36, .95, -.05, '#2a5ab0'),
        P.box(.92, .1, .82, 0, 2.4, -.05, '#f2c21b'), P.box(.7, .04, .2, 0, .95, .3, '#f4f1ea'), P.cy(.05, .3, .35, 0, 2.5, -.05, '#e04f4a', 4, [0, PI / 4, 0])];
    });
    var t = k.ctex('f_tkSign', 128, 48, function (c, w, h) { c.fillStyle = '#e04f4a'; c.fillRect(0, 0, w, h); txt(c, 'BİLET', w / 2, h / 2 + 2, 28, '#fff', '900'); });
    glowPanel(k, g, 'tkSignP', t, .7, .26, .03, 0, 2.08, .31, .5);
    k.mm(g, 'f_tkWin', k.mat('#9fc3dd', .1, .2, '#ffe0a0', .3), function () { return [P.box(.62, .5, .02, 0, .97, -.3)]; }).castShadow = false;
  };
  /* f_balloons 1x1: balon standı */
  M.f_balloons = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'f_blStand', k.vc(.6), function () { return [P.cy(.22, .26, .1, 0, 0, 0, '#2b2e33', 12), P.cy(.025, .025, 1.0, 0, .1, 0, '#c9ced4', 6)]; });
    k.mm(g, 'f_blStr', k.mat('#e9e4da', .7), function () { var a = [], r = rng(9); for (var i = 0; i < 9; i++) { var an = i * .7, x = Math.cos(an) * (.15 + r() * .3), z = Math.sin(an) * (.15 + r() * .3), y = 1.7 + r() * .8; a.push(P.tube([0, 1.1, 0], [x, y - .17, z], .004, '#fff', 3)); } return a; }).castShadow = false;
    k.mm(g, 'f_blBall', k.vc(.25, .1), function () { var a = [], r = rng(9), cs = ['#e04f4a', '#3fa9ff', '#f2d24b', '#3ddc84', '#e86aa8', '#9b6bff', '#ff8a3d', '#f4f1ea', '#e04f4a']; for (var i = 0; i < 9; i++) { var an = i * .7, x = Math.cos(an) * (.15 + r() * .3), z = Math.sin(an) * (.15 + r() * .3), y = 1.7 + r() * .8; a.push(P.sp(.16, x, y, z, cs[i], 10, [1, 1.2, 1])); } return a; });
  };

  /* f_hammer 1x1: güç ölçer (çekiçle vur, zil çalsın): renkli ölçek direği, zil, hedef yastığı, yere dayalı çekiç */
  M.f_hammer = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'f_hmBase', k.vc(.5, .2), function () {
      return [P.box(.7, .15, .6, 0, 0, 0, '#2b2e33'), P.cy(.16, .18, .12, 0, .15, .12, '#c8231e', 12), P.cy(.12, .12, .03, 0, .27, .12, '#1d1d20', 12),
        P.box(.24, 3.6, .1, 0, .15, -.18, '#f4f1ea'), P.geo(k.lathe('f_bell', [[0, 0], [.16, 0], [.15, .05], [.1, .15], [.04, .2], [0, .2]], 14), 0, 3.85, -.12, '#d9a441'),
        P.box(.5, .1, .3, 0, 3.75, -.15, '#2b2e33'), P.cy(.02, .02, 3.5, .1, .2, -.1, '#c9ced4', 5), P.cy(.04, .04, .1, .1, 1.2, -.1, '#c8231e', 8)];
    });
    var t = k.ctex('f_hmScale', 64, 512, function (c, w, h) {
      var cs = ['#1fbf64', '#7ad02a', '#f2c21b', '#ff7a1d', '#d8322b', '#8a4bf0'];
      for (var i = 0; i < 6; i++) { c.fillStyle = cs[i]; c.fillRect(0, h - (i + 1) * h / 6, w, h / 6); c.fillStyle = 'rgba(255,255,255,.8)'; c.fillRect(0, h - (i + 1) * h / 6, w, 3); }
      txt(c, 'GÜÇ', w / 2, 30, 20, '#fff', '900');
    });
    panel(k, g, 'hmScaleP', t, .2, 3.3, .02, 0, .35, -.12, { roughness: .6 });
    k.mm(g, 'f_hmHammer', k.vc(.6), function () { return [P.cy(.025, .025, 1.0, .32, .02, .3, '#8a6a4a', 6, [0, 0, -.35]), P.rb(.26, .12, .12, .03, .5, .92, .3, '#c8231e')]; });
  };
  /* f_ducks 2x2: ördek yakalama havuzu (ördekler yavaşça döner), renkli kenar, oltalar */
  M.f_ducks = function (k, g, W, D, o) {
    var P = k.P, T = k.T;
    k.mm(g, 'f_dkRim', k.vc(.5, .1), function () { var a = [], cs = ['#d8322b', '#f2c21b', '#1f8fe8', '#1fbf64']; for (var i = 0; i < 12; i++) { var an = i * PI / 6; a.push(P.box(.48, .5, .12, Math.cos(an) * .86, 0, Math.sin(an) * .86, cs[i % 4], [0, -an + PI / 2, 0])); } a.push(P.cy(.92, .92, .04, 0, .5, 0, '#f4f1ea', 24)); return a; });
    var wm = k.tmat('f_dkWater', function () { return new T.MeshStandardMaterial({ color: '#2f9fd8', roughness: .1, metalness: .1, emissive: '#0f5a7a', emissiveIntensity: .3 }); });
    k.Cy(g, .82, .82, .02, 0, .4, 0, '#fff', { mat: wm, seg: 24 }).castShadow = false;
    var rot = new T.Group(); g.add(rot);
    var dk = k.mm(rot, 'f_dkDucks', k.vc(.45), function () {
      var a = [], cs = ['#f2c21b', '#f2c21b', '#ff7a1d', '#f2c21b', '#e0508e', '#f2c21b', '#1f8fe8', '#f2c21b'];
      for (var i = 0; i < 8; i++) { var an = i * PI / 4, x = Math.cos(an) * .55, z = Math.sin(an) * .55; a.push(P.sp(.09, x, .45, z, cs[i], 8, [1.3, .8, 1])); a.push(P.sp(.055, x + Math.cos(an + PI / 2) * .08, .54, z + Math.sin(an + PI / 2) * .08, cs[i], 8)); }
      return a;
    });
    k.mm(g, 'f_dkRods', k.vc(.6), function () { return [P.tube([.7, .55, .7], [.3, 1.3, .9], .012, '#8a6a4a', 4), P.tube([-.75, .55, .65], [-.4, 1.25, .95], .012, '#1f8fe8', 4), P.tube([.3, 1.3, .9], [.25, .7, .45], .003, '#2b2b2e', 3)]; });
    var last = -1;
    function spin() { var t = now(); if (t === last) return; last = t; rot.rotation.y = t * .4; }
    spin(); dk.onBeforeRender = spin;
  };

  /* ================= koşu parkı ================= */
  /* f_pbench 2x1: park bankı (dökme demir ayak, ahşap çıta), 2 kişi +z'ye bakar */
  M.f_pbench = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'f_pbIron', k.mat('#2f4a3a', .5, .5), function () {
      var a = [];
      [-.82, .82].forEach(function (x) { a.push(P.box(.06, .42, .06, x, 0, .18)); a.push(P.box(.06, .85, .06, x, 0, -.22, '#fff', [-.12, 0, 0])); a.push(P.box(.06, .05, .5, x, .4, -.02)); a.push(P.box(.06, .05, .4, x, .62, .08)); a.push(P.box(.06, .2, .05, x, .42, .28)); });
      return a;
    });
    k.mm(g, 'f_pbSlats', k.wood(o.col || '#a8784a', .6), function () {
      var a = [];
      for (var i = 0; i < 4; i++) a.push(P.box(1.8, .04, .1, 0, .42, -.18 + i * .12));
      for (i = 0; i < 3; i++) a.push(P.box(1.8, .1, .03, 0, .56 + i * .13, -.27 - i * .016, '#fff', [-.12, 0, 0]));
      return a;
    });
    g.userData.seats = [[-.45, .02, 0], [.45, .02, 0]]; g.userData.seatH = .45;
  };
  /* f_bars 2x1: açık hava barfiks ve paralel bar istasyonu */
  M.f_bars = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'f_brSteel', k.mat('#2f8a4a', .4, .5), function () {
      return [P.cy(.05, .05, 2.3, -.85, 0, -.2, '#fff', 8), P.cy(.05, .05, 2.3, 0, 0, -.2, '#fff', 8), P.cy(.05, .05, 2.0, .85, 0, -.2, '#fff', 8),
        P.cy(.035, .035, 1.0, .5, 0, .2, '#fff', 8), P.cy(.035, .035, 1.0, .5, 0, .1, '#fff', 8), P.cy(.035, .035, 1.0, .95, 0, .2, '#fff', 8), P.cy(.035, .035, 1.0, .95, 0, .1, '#fff', 8)];
    });
    k.mm(g, 'f_brBars', k.mat('#d9dde2', .25, .8), function () {
      return [P.cy(.022, .022, .9, -.42, 2.25, -.2, '#fff', 8, [0, 0, PI / 2]), P.cy(.022, .022, .9, .42, 1.95, -.2, '#fff', 8, [0, 0, PI / 2]), P.cy(.025, .025, .55, .725, .98, .2, '#fff', 8, [0, 0, PI / 2]), P.cy(.025, .025, .55, .725, .98, .1 - .0, '#fff', 8, [0, 0, PI / 2])];
    });
    k.mm(g, 'f_brPlate', k.vc(.6), function () { return [P.box(.5, .4, .03, -.85, 1.1, -.15, '#f4f1ea'), P.box(.4, .1, .035, -.85, 1.38, -.14, '#2f8a4a')]; });
  };
  /* f_ogym 2x1: hava yürüyüşü ve göğüs itme aleti (dekor) */
  M.f_ogym = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'f_ogFrame', k.mat('#e08a2e', .4, .5), function () {
      return [P.tube([-.95, 0, -.25], [-.5, 1.4, -.1], .045, '#fff', 8), P.tube([-.05, 0, -.25], [-.5, 1.4, -.1], .045, '#fff', 8), P.tube([-.75, 1.3, -.1], [-.25, 1.3, -.1], .04, '#fff', 8),
        P.cy(.05, .05, 1.5, .6, 0, -.3, '#fff', 8), P.box(.5, .06, .4, .6, .45, .05), P.box(.5, .5, .06, .6, .5, -.2)];
    });
    k.mm(g, 'f_ogMove', k.mat('#2b3a55', .4, .5), function () {
      return [P.tube([-.62, 1.32, -.1], [-.7, .35, .15], .03, '#fff', 6), P.tube([-.38, 1.32, -.1], [-.3, .35, -.25], .03, '#fff', 6), P.box(.2, .04, .3, -.72, .3, .18), P.box(.2, .04, .3, -.28, .3, -.22),
        P.tube([.6, 1.3, -.3], [.6, 1.1, .3], .03, '#fff', 6), P.tube([.3, 1.1, .3], [.9, 1.1, .3], .03, '#fff', 6)];
    });
  };
  /* f_gymmat 5x4 (yürünür): kauçuk karo zemin */
  M.f_gymmat = function (k, g, W, D, o) {
    var T = k.T;
    var t = k.ctex('f_gmTex', 128, 128, function (c, w, h) { c.fillStyle = '#2f6a4a'; c.fillRect(0, 0, w, h); c.fillStyle = '#3a7a56'; c.fillRect(0, 0, w / 2, h / 2); c.fillRect(w / 2, h / 2, w / 2, h / 2); noise(c, w, h, 1500, '10,30,20', '120,200,150', .15, 2); });
    t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(W / 2, D / 2);
    flat(k, g, W - .1, D - .1, 0, .035, 0, k.texMat('f_gmM', t, { roughness: .95 }));
    k.mm(g, 'f_gmEdge', k.mat('#e9e4da', .8), function () { var P = k.P; return [P.box(W, .06, .08, 0, 0, -D / 2 + .04), P.box(W, .06, .08, 0, 0, D / 2 - .04), P.box(.08, .06, D, -W / 2 + .04, 0, 0), P.box(.08, .06, D, W / 2 - .04, 0, 0)]; }).castShadow = false;
  };
  /* f_warm 3x1: koşu grubu buluşma / ısınma noktası (kauçuk zemin, dubalar, mini engeller, tabela); seats = 3 ayakta yer (+z'ye bakar) */
  M.f_warm = function (k, g, W, D, o) {
    var P = k.P;
    k.B(g, 2.9, .04, .9, 0, 0, 0, '#e07a3a', { r: .95, sharp: true }).castShadow = false;
    k.mm(g, 'f_wmLines', k.mat('#f4f1ea', .8), function () { return [P.box(2.9, .005, .04, 0, .04, -.3), P.box(2.9, .005, .04, 0, .04, .3)]; }).castShadow = false;
    k.mm(g, 'f_wmCones', k.vc(.6), function () { var a = []; [-1.35, 1.35].forEach(function (x) { a.push(P.cy(.02, .1, .25, x, .04, .35, '#f2a93a', 10)); a.push(P.cy(.11, .11, .02, x, .04, .35, '#f2a93a', 10)); }); a.push(P.box(.6, .03, .03, .9, .3, -.38, '#f4f1ea')); a.push(P.box(.03, .3, .03, .62, 0, -.38, '#f4f1ea')); a.push(P.box(.03, .3, .03, 1.18, 0, -.38, '#f4f1ea')); return a; });
    k.mm(g, 'f_wmPost', k.mat('#2b2e33', .5, .4), function () { return [P.cy(.04, .04, 2.1, -1.3, 0, -.4, '#fff', 8)]; });
    var t = k.ctex('f_wmSign', 256, 160, function (c, w, h) { c.fillStyle = '#e07a3a'; c.fillRect(0, 0, w, h); txt(c, 'KOŞU GRUBU', w / 2, 40, 34, '#fff', '900'); txt(c, '07:00 · 19:00', w / 2, 90, 30, '#fff', '700'); txt(c, '5 km parkur', w / 2, 132, 24, '#fff', '600'); });
    panel(k, g, 'wmSignP', t, .8, .5, .03, -1.3, 1.5, -.37, { roughness: .6 });
    g.userData.seats = [[-.9, .05, 0], [0, .05, 0], [.9, .05, 0]];
  };
  /* f_dfount 1x1: taş içme çeşmesi */
  M.f_dfount = function (k, g, W, D, o) {
    var P = k.P, T = k.T;
    k.mm(g, 'f_dfStone', k.mat('#c9c2b4', .8), function () { return [P.box(.5, .15, .5, 0, 0, 0), P.box(.3, .8, .3, 0, .15, 0), P.cy(.25, .2, .12, 0, .95, 0, '#fff', 14)]; });
    k.mm(g, 'f_dfTap', k.mat('#c9a24a', .3, .8), function () { return [P.cy(.02, .02, .14, 0, 1.07, -.1, '#fff', 6), P.tube([0, 1.2, -.1], [0, 1.22, -.02], .015, '#fff', 6)]; });
    var wm = k.tmat('f_dfWater', function () { return new T.MeshStandardMaterial({ color: '#9fd8f0', transparent: true, opacity: .7, roughness: .05, depthWrite: false }); });
    noShadow(k.add(g, new T.CylinderGeometry(.2, .2, .01, 14), '#fff', { mat: wm }, 0, 1.06, 0));
    noShadow(k.add(g, new T.TorusGeometry(.07, .01, 4, 10, PI), '#fff', { mat: wm }, 0, 1.18, .05)).rotation.y = PI / 2;
  };
  /* f_board 1x1: park haritası panosu */
  M.f_board = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'f_bdPosts', k.wood('#6a4a30', .7), function () { return [P.box(.08, 1.6, .08, -.42, 0, 0), P.box(.08, 1.6, .08, .42, 0, 0), P.box(1.0, .08, .2, 0, 1.6, 0, '#fff', [.2, 0, 0])]; });
    var t = k.ctex('f_bdMap', 256, 192, function (c, w, h) {
      c.fillStyle = '#e9e2cf'; c.fillRect(0, 0, w, h); c.fillStyle = '#7fbf6a'; c.fillRect(8, 30, w - 16, h - 38); c.fillStyle = '#5aaecb'; c.beginPath(); c.ellipse(w * .6, 70, 70, 30, 0, 0, 7); c.fill();
      c.strokeStyle = '#c8522b'; c.lineWidth = 6; c.beginPath(); c.ellipse(w / 2, h * .6, 100, 50, 0, 0, 7); c.stroke();
      c.fillStyle = '#c8322b'; c.beginPath(); c.arc(w * .35, h * .78, 8, 0, 7); c.fill(); txt(c, 'BURADASINIZ', w * .35, h * .9, 14, '#2b2420', '800');
      txt(c, 'KOŞU PARKI', w / 2, 16, 20, '#2b2420', '900');
    });
    panel(k, g, 'bdMapP', t, .78, .58, .03, 0, .9, .03, { roughness: .7 });
  };
  /* f_flowers 2x1: yükseltilmiş çiçek tarhı */
  M.f_flowers = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'f_flBed', k.vc(.85), function () { return [P.box(1.9, .3, .85, 0, 0, 0, '#b9b2a4'), P.box(1.8, .04, .75, 0, .28, 0, '#5a4030')]; });
    k.mm(g, 'f_flBloom', k.vc(.7), function () {
      var a = [], r = rng(27), cs = ['#e04f4a', '#f2d24b', '#e86aa8', '#9b6bff', '#f4f1ea', '#ff8a3d'];
      for (var i = 0; i < 34; i++) { var x = -.8 + r() * 1.6, z = -.3 + r() * .6; a.push(P.sp(.07, x, .4, z, '#3f7a35', 6, [1, .7, 1])); a.push(P.sp(.045, x + .02, .47 + r() * .06, z, cs[i % 6], 6)); }
      return a;
    });
  };

  /* ================= yemek kamyonları ================= */
  var TRUCK = {
    grill: { c: '#b81d17', n: 'IZGARA', s: 'köfte · ekmek arası', f: ['#8a4a2a', '#d9a85a'] },
    wrap: { c: '#17804a', n: 'DÜRÜM', s: 'lavaş · tavuk · et', f: ['#e8d0a0', '#c8822a'] },
    noodle: { c: '#e8920f', n: 'WOK', s: 'erişte · sebze', f: ['#f2d27a', '#3a8a2a'] },
    sweet: { c: '#d93f8a', n: 'TATLI & KAHVE', s: 'waffle · dondurma · kahve', f: ['#f4f1ea', '#8a5a2b'] }
  };
  /* f_truck 3x2: yemek kamyonu; servis penceresi +z'de; içi boş (görevli içeride, orta karede ayakta durur) */
  M.f_truck = function (k, g, W, D, o) {
    var P = k.P, T = k.T, kd = TRUCK[o.kind] ? o.kind : 'grill', S = TRUCK[kd], col = o.col || S.c;
    var xa = -1.45, xb = .72, zf = .8, zb = -.8, y0 = .1, wy0 = .98, wy1 = 2.15, yr = 2.68;
    k.mm(g, 'f_tkBody' + col, k.mat(col, .45, .15), function () {
      return [P.box(xb - xa, yr - y0, .06, (xa + xb) / 2, y0, zb + .03), P.box(.06, yr - y0, zf - zb, xa + .03, y0, 0), P.box(.06, yr - y0, zf - zb, xb - .03, y0, 0),
        P.box(xb - xa, wy0 - y0, .06, (xa + xb) / 2, y0, zf - .03), P.box(xb - xa, yr - wy1, .06, (xa + xb) / 2, wy1, zf - .03), P.box(.18, wy1 - wy0, .06, xa + .09, wy0, zf - .03), P.box(.18, wy1 - wy0, .06, xb - .09, wy0, zf - .03),
        P.rb(.75, 1.55, zf - zb, .12, xb + .37, .35, 0), P.rb(xb - xa + .1, .1, zf - zb + .1, .04, (xa + xb) / 2, yr, 0)];
    });
    k.mm(g, 'f_tkTrim', k.vc(.5, .2), function () {
      return [P.box(xb - xa, .14, .02, (xa + xb) / 2, .55, zf + .005, '#f4f1ea'), P.box(.7, .6, .02, xb + .37, 1.2, zf + .07, '#9fc3dd'), P.box(.02, .55, 1.3, xb + .75, 1.15, 0, '#9fc3dd'),
        P.box(xb - xa - .3, .05, .32, (xa + xb) / 2, wy0 - .02, zf + .13, '#c9ced4'), P.box(.25, .12, .05, xb + .37, .55, zf + .07, '#e9e4da'), P.box(.3, .1, .03, xb + .6, .9, zf + .06, '#f2d24b'),
        P.box(xb - xa + .1, .25, .02, (xa + xb) / 2, y0 - .05, zf - .0, '#2b2e33'), P.box(xb - xa, .05, 1.5, (xa + xb) / 2, .3, 0, '#2b2e33')];
    });
    k.mm(g, 'f_tkWheel', k.vc(.85), function () { var a = []; [[-.95, -.82], [-.95, .82], [1.05, -.82], [1.05, .82]].forEach(function (q) { a.push(P.cy(.3, .3, .2, q[0], .2, q[1], '#1d1d20', 14, [PI / 2, 0, 0])); a.push(P.cy(.14, .14, .21, q[0], .195, q[1], '#c9ced4', 10, [PI / 2, 0, 0])); }); return a; });
    // kepenk / tente (yukarı açık)
    var aw = stripes(k, 'f_tkAwn' + col, col, '#f4f1ea', 10, true);
    var am = k.tmat('f_tkAwnM' + col, function () { return new T.MeshStandardMaterial({ map: aw, transparent: true, alphaTest: .5, side: T.DoubleSide, roughness: .85 }); });
    var a1 = k.add(g, new T.PlaneGeometry(xb - xa + .2, .62), '#fff', { mat: am }, (xa + xb) / 2, wy1 + .2, zf + .3); a1.rotation.x = -PI / 2 + .22; a1.castShadow = false;
    // iç: arka raf, ocak, ekipman
    k.mm(g, 'f_tkIn' + kd, k.vc(.4, .4), function () {
      var a = [P.box(xb - xa - .2, .9, .4, (xa + xb) / 2, .1, zb + .26, '#c9ced4'), P.box(xb - xa - .2, .04, .3, (xa + xb) / 2, 1.5, zb + .2, '#c9ced4'), P.box(.5, .4, .3, xa + .5, 1.55, zb + .2, '#8a9098')];
      for (var i = 0; i < 6; i++) a.push(P.cy(.05, .05, .16, xa + .3 + i * .28, 1.54, zb + .18, ['#e04f4a', '#f2d24b', '#3a8a2a', '#f4f1ea', '#8a5a2b', '#3fa9ff'][i], 8));
      if (kd === 'sweet') { a.push(P.box(.42, .45, .32, xb - .45, 1.0, zb + .22, '#2b2e33')); a.push(P.cy(.04, .04, .1, xb - .45, 1.1, zb + .42, '#f4f1ea', 8)); }
      else { a.push(P.box(.8, .05, .35, -.3, 1.0, zb + .25, '#2b2e33')); a.push(P.box(.6, .03, .25, -.3, 1.05, zb + .25, '#4a4d53')); }
      return a;
    });
    // tezgâhta yiyecekler
    k.mm(g, 'f_tkFood' + kd, k.vc(.6), function () {
      var a = [], f = S.f, zc = zf + .15, yc = wy0 + .03;
      if (kd === 'sweet') { for (var i = 0; i < 3; i++) { a.push(P.cy(.04, .03, .12, -.9 + i * .3, yc, zc, '#f4f1ea', 8)); a.push(P.cy(.042, .042, .02, -.9 + i * .3, yc + .12, zc, '#3a2a20', 8)); } a.push(P.box(.24, .03, .16, .1, yc, zc, '#d9a85a')); a.push(P.cy(.03, 0, .12, .35, yc, zc, '#d9a85a', 8, [PI, 0, 0])); a.push(P.sp(.05, .35, yc + .14, zc, '#f2a0c0', 8)); }
      else { for (var j = 0; j < 3; j++) { a.push(P.box(.2, .04, .14, -.9 + j * .35, yc, zc, '#f4f1ea')); a.push(P.cy(.06, .06, .05, -.9 + j * .35, yc + .04, zc, f[0], 10)); a.push(P.cy(.065, .065, .02, -.9 + j * .35, yc + .09, zc, f[1], 10)); } a.push(P.cy(.03, .03, .14, .3, yc, zc, '#c8322b', 8)); a.push(P.cy(.03, .03, .14, .38, yc, zc, '#f2d24b', 8)); }
      return a;
    });
    // tabela (çatıda ışıklı kutu) ve menü panosu
    var st = k.ctex('f_tkSign' + kd, 512, 128, function (c, w, h) { c.fillStyle = '#1d1d20'; c.fillRect(0, 0, w, h); c.strokeStyle = col; c.lineWidth = 8; c.strokeRect(6, 6, w - 12, h - 12); txt(c, S.n, w / 2, h * .42, S.n.length > 8 ? 52 : 70, '#ffffff', '900'); txt(c, S.s, w / 2, h * .8, 24, col, '700'); });
    glowPanel(k, g, 'tkSignP' + kd, st, 2.0, .5, .06, (xa + xb) / 2, yr + .1, .1, .55);
    var mt = k.ctex('f_tkMenu' + kd, 256, 128, function (c, w, h) { c.fillStyle = '#26302b'; c.fillRect(0, 0, w, h); txt(c, 'MENÜ', w / 2, 18, 20, '#f4f1ea', '900'); c.font = '600 14px Barlow, Arial'; c.textAlign = 'left'; c.fillStyle = '#f4f1ea'; for (var i = 0; i < 4; i++) { c.fillRect(16, 40 + i * 22, 140, 3); c.fillRect(200, 40 + i * 22, 36, 3); } });
    panel(k, g, 'tkMenuP' + kd, mt, .7, .35, .02, xb - .45 + .1, wy1 + .1, zf + .01, { roughness: .7 });
    var lt = k.ctex('f_tkLogo' + kd, 128, 128, function (c, w, h) { c.fillStyle = '#f4f1ea'; c.beginPath(); c.arc(w / 2, h / 2, 60, 0, 7); c.fill(); c.fillStyle = col; c.beginPath(); c.arc(w / 2, h / 2, 50, 0, 7); c.fill(); txt(c, S.n.charAt(0), w / 2, h / 2 + 4, 64, '#fff', '900'); });
    panel(k, g, 'tkLogoP' + kd, lt, .55, .55, .02, xa + .5, .38, zf + .01);
  };
  /* f_picnic 2x2: piknik masası (iki uzun bank, 4 kişi; yiyecek tepsileri) */
  M.f_picnic = function (k, g, W, D, o) {
    var P = k.P, c = .62, seats = [[-.45, -c, 0], [.45, -c, 0], [-.45, c, PI], [.45, c, PI]];
    k.mm(g, 'f_pcWood', k.wood(o.col || '#a8784a', .65), function () {
      var a = [];
      for (var i = 0; i < 4; i++) a.push(P.box(1.8, .045, .19, 0, .7, -.29 + i * .195));
      [-1, 1].forEach(function (s) { a.push(P.box(1.8, .045, .3, 0, .4, s * c)); });
      [-.7, .7].forEach(function (x) { a.push(P.box(.07, .07, 1.55, x, .33, 0)); a.push(P.box(.06, .8, .08, x, 0, -.35, '#fff', [.45, 0, 0])); a.push(P.box(.06, .8, .08, x, 0, .35, '#fff', [-.45, 0, 0])); });
      return a;
    });
    k.mm(g, 'f_pcFood', k.vc(.6), function () {
      var a = [];
      seats.forEach(function (s, i) {
        var x = s[0], z = s[1] * .38;
        a.push(P.box(.3, .03, .22, x, .745, z, i % 2 ? '#c8322b' : '#2f8f5a')); a.push(P.box(.26, .005, .18, x, .775, z, '#f4f1ea'));
        if (i % 2) { a.push(P.cy(.07, .07, .03, x - .04, .78, z, '#d9a85a', 10)); a.push(P.cy(.075, .075, .025, x - .04, .81, z, '#8a4a2a', 10)); a.push(P.sp(.07, x - .04, .84, z, '#d9a85a', 8, [1, .55, 1])); }
        else { a.push(P.box(.08, .1, .05, x + .05, .78, z, '#e04f4a')); for (var j = 0; j < 5; j++) a.push(P.box(.015, .09, .015, x + .02 + j * .015, .85, z, '#f2c24b')); a.push(P.cy(.05, .04, .1, x - .07, .78, z, '#f2d27a', 8)); }
        a.push(P.cy(.035, .03, .13, x + .17 * (i < 2 ? 1 : -1), .745, z + .1 * (i < 2 ? 1 : -1), ['#3fa9ff', '#e86aa8', '#f2d24b', '#3ddc84'][i], 8));
      });
      a.push(P.box(.1, .1, .06, 0, .745, 0, '#c9ced4')); a.push(P.cy(.025, .03, .16, -.1, .745, .02, '#c8322b', 8)); a.push(P.cy(.025, .03, .16, .1, .745, .02, '#f2d24b', 8));
      return a;
    });
    g.userData.seats = seats; g.userData.seatH = .45;
  };
  /* f_busk 1x1: sokak müzisyeni köşesi (amfi, mikrofon sehpası, açık gitar kutusu, tabure) */
  M.f_busk = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'f_bkGear', k.vc(.6, .2), function () {
      return [P.rb(.42, .45, .28, .03, -.2, 0, -.2, '#1d1d20'), P.box(.34, .3, .01, -.2, .07, -.055, '#3a3a3e'), P.box(.36, .05, .02, -.2, .38, -.05, '#c9a24a'),
        P.cy(.12, .14, .03, .25, 0, .05, '#2b2e33', 10), P.cy(.012, .012, 1.4, .25, .03, .05, '#2b2e33', 6), P.cy(.025, .02, .12, .25, 1.43, .05, '#9aa0a8', 8), P.sp(.035, .25, 1.57, .05, '#3a3a3e', 8),
        P.cy(.16, .16, .03, .1, .5, -.3, '#5a3b26', 12), P.cy(.015, .015, .5, .02, 0, -.32, '#2b2e33', 4), P.cy(.015, .015, .5, .18, 0, -.32, '#2b2e33', 4)];
    });
    k.mm(g, 'f_bkCase', k.vc(.6, .3), function () {
      var a = [P.rb(.36, .08, .9, .04, .05, 0, .3, '#1d1d20'), P.rb(.3, .02, .82, .03, .05, .05, .3, '#8a1a2a')];
      for (var i = 0; i < 6; i++) a.push(P.cy(.02, .02, .006, -.02 + (i % 3) * .06, .075, .2 + Math.floor(i / 3) * .12, '#d9a441', 8));
      return a;
    });
    k.mm(g, 'f_bkGuitar', k.vc(.5, .1), function () { return [P.sp(.17, -.35, .2, .3, '#c87a3a', 10, [1, 1, .3]), P.sp(.13, -.35, .42, .3, '#c87a3a', 10, [1, 1, .3]), P.box(.05, .5, .03, -.35, .5, .3, '#3a2a20'), P.cy(.04, .04, .01, -.35, .25, .35, '#1d1d20', 10, [PI / 2, 0, 0])]; });
  };
  /* f_hbar 1x1: ayakta içecek fıçı masası */
  M.f_hbar = function (k, g, W, D, o) {
    var P = k.P;
    k.add(g, k.lathe('f_barrel', [[0, 0], [.27, 0], [.31, .25], [.32, .5], [.31, .75], [.27, 1.0], [0, 1.0]], 16), '#fff', { mat: k.wood('#8a5a2b', .7) }, 0, 0, 0);
    k.mm(g, 'f_hbHoops', k.mat('#2b2e33', .5, .6), function () { return [P.tor(.3, .015, 0, .2, 0, '#fff', [PI / 2, 0, 0], PI * 2, 18), P.tor(.31, .015, 0, .8, 0, '#fff', [PI / 2, 0, 0], PI * 2, 18)]; });
    k.mm(g, 'f_hbTop', k.vc(.5), function () { return [P.cy(.4, .4, .05, 0, 1.0, 0, '#6a4a30', 18), P.cy(.035, .03, .14, .1, 1.05, .05, '#f2a93a', 8), P.cy(.035, .03, .14, -.12, 1.05, -.05, '#c8322b', 8), P.box(.14, .03, .1, 0, 1.05, .2, '#f4f1ea')]; });
  };
  /* f_bins 1x1: geri dönüşüm kutuları */
  M.f_bins = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'f_bnBox', k.vc(.6), function () { return [P.rb(.3, .8, .4, .04, -.17, 0, 0, '#2f7a3a'), P.rb(.3, .8, .4, .04, .17, 0, 0, '#2e6fd0'), P.rb(.32, .05, .42, .02, -.17, .8, 0, '#1d1d20'), P.rb(.32, .05, .42, .02, .17, .8, 0, '#1d1d20'), P.box(.12, .12, .01, -.17, .5, .205, '#f4f1ea'), P.box(.12, .12, .01, .17, .5, .205, '#f4f1ea')]; });
  };

  /* f_aframe 1x1: kara tahta A tabela (günün menüsü) */
  M.f_aframe = function (k, g, W, D, o) {
    var P = k.P;
    var t = k.ctex('f_afTex', 128, 160, function (c, w, h) {
      c.fillStyle = '#2b302d'; c.fillRect(0, 0, w, h); c.strokeStyle = '#c9a24a'; c.lineWidth = 6; c.strokeRect(3, 3, w - 6, h - 6);
      two(c, 'GÜNÜN MENÜSÜ', w / 2, 24, 44, 18, 18, '#f4f1ea', '800');
      c.strokeStyle = 'rgba(244,241,234,.75)'; c.lineWidth = 2; for (var i = 0; i < 5; i++) { c.beginPath(); c.moveTo(16, 70 + i * 17); c.lineTo(80 + (i % 2) * 18, 70 + i * 17); c.stroke(); }
      c.fillStyle = '#f2a93a'; c.beginPath(); c.arc(100, 136, 10, 0, 7); c.fill();
    });
    var m = panel(k, g, 'afP', t, .5, .78, .03, 0, .05, .12, { roughness: .8 }); m.rotation.x = -.15; m.position.z = .16;
    var m2 = panel(k, g, 'afP', t, .5, .78, .03, 0, .05, -.12, { roughness: .8 }); m2.rotation.x = .15; m2.rotation.y = PI; m2.position.z = -.16;
    k.mm(g, 'f_afFrame', k.wood('#8a6a4a', .6), function () { return [P.box(.56, .05, .36, 0, .83, 0)]; });
  };

  window.PlaceModels.extend(SIZES, M);
})();
