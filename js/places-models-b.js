/* StarFoot – procedural models for the second batch of places (concert hall, TV / podcast studio, photo studio,
 * children's hospital, golf club, yacht club, neighbourhood pitch). Registered via PlaceModels.extend; all keys start with 'b_'.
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
  function glow(k, key, tex, ei) {
    return k.tmat(key, function () { return new k.T.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: ei, roughness: .3 }); });
  }
  function noShadow(m) { m.castShadow = false; return m; }
  // ince, yatay bir yüzey (zemin çıkartması): üst yüzü y'de
  function slab(k, g, w, d, x, y, z, mat) { var m = k.add(g, new k.T.BoxGeometry(w, .01, d), '#fff', { mat: mat }, x, y - .005, z); m.castShadow = false; return m; }

  // ---------- ortak parçalar ----------
  // softbox ya da şemsiye ışık; ışık yüzü +z
  function softbox(k, g, x, z, yaw, h) {
    var P = k.P, gg = new k.T.Group(); gg.position.set(x, 0, z); gg.rotation.y = yaw || 0; g.add(gg); h = h || 1.75;
    k.mm(gg, 'b_sbStand' + h, k.mat('#1d1d20', .4, .5), function () {
      var a = [P.cy(.016, .016, h, 0, 0, -.05, '#fff', 6)];
      for (var i = 0; i < 3; i++) { var an = i * PI * 2 / 3; a.push(P.tube([0, .32, -.05], [Math.sin(an) * .32, 0, -.05 + Math.cos(an) * .32], .012, '#fff', 5)); }
      a.push(P.rb(.66, .5, .3, .03, 0, h - .25, -.12, '#fff', [-.15, 0, 0]));
      return a;
    });
    noShadow(k.mm(gg, 'b_sbFace' + h, k.emis('#fffdf6', '#fff6e0', 1.3), function () { return [P.box(.6, .44, .01, 0, h - .23 - .03, .045, '#fff', [-.15, 0, 0])]; }));
  }
  // makyaj aynası (ampullü) – ayna arkada (-z)
  function vanity(k, g, x, z) {
    var P = k.P, B = k.B, z0 = z - .4;
    k.mm(g, 'b_vnDesk', k.mat('#f4f1ea', .5), function () { return [P.box(.86, .74, .4, x, 0, z0 + .2), P.box(.9, .04, .44, x, .74, z0 + .22)]; });
    B(g, .7, .82, .02, x, 1.0, z0 + .02, '#1d1d20', { r: .4, sharp: true });
    B(g, .62, .74, .01, x, 1.04, z0 + .035, '#c9d6de', { r: .1, m: .3, sharp: true });
    noShadow(k.mm(g, 'b_vnBulbs', k.emis('#fff4d6', '#ffd890', 1.8), function () {
      var a = [];
      for (var i = 0; i < 4; i++) { a.push(P.sp(.03, x - .35, 1.08 + i * .2, z0 + .05, '#fff', 8)); a.push(P.sp(.03, x + .35, 1.08 + i * .2, z0 + .05, '#fff', 8)); }
      for (var j = 0; j < 3; j++) a.push(P.sp(.03, x - .18 + j * .18, 1.86, z0 + .05, '#fff', 8));
      return a;
    }));
    k.mm(g, 'b_vnBits', k.vc(.35, .1), function () {
      return [P.cy(.03, .03, .12, x - .25, .78, z0 + .15, '#e05a7a', 10), P.cy(.025, .025, .09, x - .17, .78, z0 + .12, '#2b2b2e', 10), P.rb(.16, .03, .1, .01, x + .2, .78, z0 + .2, '#c9a24a'),
        P.cy(.012, .02, .14, x + .05, .78, z0 + .1, '#f4f1ea', 8), P.cy(.04, .04, .025, x - .05, .78, z0 + .24, '#e8c9a8', 12)];
    });
  }
  function dirChair(k, g, x, z, face, col) { // yönetmen / makyaj sandalyesi, oturan +z'ye (face) bakar
    var P = k.P, gg = new k.T.Group(); gg.position.set(x, 0, z); gg.rotation.y = face || 0; g.add(gg);
    k.mm(gg, 'b_dcFrame', k.wood('#2b211a', .5), function () {
      return [P.tube([-.22, 0, -.2], [-.22, .62, .18], .018, '#fff', 6), P.tube([.22, 0, -.2], [.22, .62, .18], .018, '#fff', 6), P.tube([-.22, 0, .18], [-.22, .62, -.2], .018, '#fff', 6), P.tube([.22, 0, .18], [.22, .62, -.2], .018, '#fff', 6),
        P.box(.04, .3, .04, -.22, .62, -.2), P.box(.04, .3, .04, .22, .62, -.2), P.box(.06, .03, .4, -.24, .66, 0), P.box(.06, .03, .4, .24, .66, 0)];
    });
    k.mm(gg, 'b_dcCloth' + (col || ''), k.mat(col || '#1d1d20', .9), function () { return [P.box(.42, .025, .36, 0, .58, 0), P.box(.44, .2, .02, 0, .72, -.2)]; });
  }

  var SIZES = {
    b_stage: [8, 3], b_barrier: [6, 1], b_merch: [2, 2], b_curtain: [1, 5],
    b_tvwall: [5, 1], b_tvdesk: [2, 1], b_camera: [1, 1], b_softbox: [1, 1], b_podtable: [2, 2], b_acoustic: [3, 1], b_makeup: [1, 1], b_control: [2, 1], b_tvfloor: [6, 3],
    b_backdrop: [3, 1], b_sweep: [3, 2], b_prints: [2, 1],
    b_kidbed: [1, 2], b_mural: [3, 1], b_nurse: [3, 1], b_donate: [1, 1], b_jerseys: [2, 1], b_toys: [1, 1],
    b_turf: [22, 13], b_green: [5, 4], b_flag: [1, 1], b_bunker: [3, 2], b_tee: [1, 1], b_float: [1, 1], b_cart: [1, 2], b_bag: [1, 1], b_tree: [1, 1], b_clubhouse: [5, 3],
    b_quay: [22, 10], b_pier: [1, 4], b_yacht: [2, 4], b_sail: [1, 4], b_bigyacht: [3, 4], b_lamp: [1, 1], b_deck: [5, 3],
    b_dirt: [3, 2], b_pave: [4, 2], b_mwall: [1, 5], b_tea: [2, 2]
  };
  var M = {};

  /* ================= konser salonu ================= */
  /* b_stage 8x3: zemin seviyesinde sahne (parlak siyah), LED duvar (3 panel, nabız gibi atar: userData.mats), yan truss kuleleri,
     davul seti (bateristin taburesi: seats[0]), mikrofon, monitör hoparlörleri, ön ışık şeridi */
  M.b_stage = function (k, g, W, D, o) {
    var P = k.P, T = k.T, hw = W / 2, hd = D / 2;
    slab(k, g, W - .06, D - .06, 0, .02, 0, k.mat('#141418', .32, .2));
    noShadow(k.mm(g, 'b_stEdge', k.emis('#000', '#ff3fa4', 1.4), function () { return [P.box(W - .1, .02, .03, 0, .005, hd - .05)]; }));
    // LED duvar
    var mats = [], cols = [['#2d1b69', '#ff3fa4', '#ffcf3f'], ['#0b2a5a', '#3fa9ff', '#ffffff'], ['#3a0b4a', '#9b5bff', '#3fffd2']];
    k.B(g, 6.0, 2.1, .1, 0, .5, -hd + .1, '#0a0a0e', { r: .5, sharp: true });
    cols.forEach(function (c, i) {
      var tx = k.ctex('b_ledT' + i, 256, 256, function (cx, w, h) {
        var gr = cx.createLinearGradient(0, 0, w, h); gr.addColorStop(0, c[0]); gr.addColorStop(1, '#05040a'); cx.fillStyle = gr; cx.fillRect(0, 0, w, h);
        var r = rng(31 + i * 7);
        for (var s = 0; s < 22; s++) { cx.fillStyle = r() < .5 ? c[1] : c[2]; cx.globalAlpha = .35 + r() * .6; var x = r() * w, y = r() * h, rr = 3 + r() * 16; cx.beginPath(); cx.arc(x, y, rr, 0, PI * 2); cx.fill(); }
        cx.globalAlpha = .55; cx.strokeStyle = c[1]; cx.lineWidth = 6;
        for (var l = 0; l < 5; l++) { cx.beginPath(); cx.moveTo(0, h * (.2 + l * .15)); cx.bezierCurveTo(w * .3, h * (.05 + l * .2), w * .7, h * (.35 + l * .1), w, h * (.15 + l * .17)); cx.stroke(); }
        cx.globalAlpha = 1; cx.fillStyle = 'rgba(0,0,0,.35)'; for (var q = 0; q < w; q += 8) cx.fillRect(q, 0, 2, h);
      });
      var m = k.tmat('b_ledM' + i, function () { return new T.MeshStandardMaterial({ map: tx, emissiveMap: tx, emissive: '#ffffff', emissiveIntensity: .8, roughness: .35 }); });
      mats.push(m);
      noShadow(k.add(g, new T.PlaneGeometry(1.92, 1.9), '#fff', { mat: m }, -1.96 + i * 1.96, 1.55, -hd + .156));
    });
    g.userData.mats = mats;
    // truss kuleleri + üst kiriş
    k.mm(g, 'b_stTruss', k.mat('#b9bec4', .3, .8), function () {
      var a = [];
      [-hw + .25, hw - .25].forEach(function (x) {
        [[-.12, -.12], [.12, -.12], [-.12, .12], [.12, .12]].forEach(function (q) { a.push(P.cy(.018, .018, 2.72, x + q[0], 0, -hd + .35 + q[1], '#fff', 6)); });
        for (var y = .3; y < 2.7; y += .45) { a.push(P.tube([x - .12, y, -hd + .23], [x + .12, y + .4, -hd + .23], .01, '#fff', 4)); a.push(P.tube([x - .12, y, -hd + .47], [x + .12, y + .4, -hd + .47], .01, '#fff', 4)); }
      });
      a.push(P.box(W - .3, .05, .05, 0, 2.62, -hd + .23)); a.push(P.box(W - .3, .05, .05, 0, 2.62, -hd + .47)); a.push(P.box(W - .3, .05, .05, 0, 2.38, -hd + .35));
      return a;
    });
    k.mm(g, 'b_stCans', k.mat('#1d1d20', .4, .5), function () { var a = []; for (var i = 0; i < 7; i++) a.push(P.cy(.07, .09, .2, -3 + i, 2.28, -hd + .5, '#fff', 10, [.6, 0, 0])); return a; });
    noShadow(k.mm(g, 'b_stLens', k.emis('#000', '#ffe9a8', 2.2), function () { var a = []; for (var i = 0; i < 7; i++) a.push(P.cy(.07, .07, .01, -3 + i, 2.27, -hd + .59, '#fff', 10, [.6 + PI / 2, 0, 0])); return a; }));
    // davul seti (orta arka) ve tabure
    var dz = -.35;
    k.mm(g, 'b_stDrums', k.vc(.35, .2), function () {
      return [P.cy(.27, .27, .36, 0, .1, dz, '#b02a38', 18, [PI / 2, 0, 0]), P.cy(.25, .25, .37, 0, .1, dz, '#f2f2ee', 18, [PI / 2, 0, 0]),
        P.cy(.16, .16, .18, -.38, .5, dz - .2, '#b02a38', 14), P.cy(.13, .13, .14, .3, .62, dz - .05, '#b02a38', 14), P.cy(.12, .12, .14, -.1, .62, dz + .05, '#b02a38', 14),
        P.cy(.2, .2, .32, .45, 0, dz - .25, '#b02a38', 16), P.cy(.022, .022, .5, -.38, 0, dz - .2, '#c9ced4', 6), P.cy(.015, .015, 1.0, .65, 0, dz + .1, '#c9ced4', 6), P.cy(.015, .015, 1.15, -.65, 0, dz + .05, '#c9ced4', 6)];
    });
    k.mm(g, 'b_stCymb', k.mat('#d8b25a', .25, .9), function () { return [P.cy(.22, .2, .01, .65, 1.0, dz + .1, '#fff', 18, [.2, 0, 0]), P.cy(.25, .23, .01, -.65, 1.15, dz + .05, '#fff', 18, [-.2, 0, 0]), P.cy(.17, .17, .01, -.38, .7, dz - .2, '#fff', 16)]; });
    k.mm(g, 'b_stStool', k.mat('#1d1d20', .5), function () { return [P.cy(.16, .16, .07, 0, .48, -1.05, '#fff', 14), P.cy(.025, .025, .48, 0, 0, -1.05, '#fff', 6), P.cy(.2, .2, .02, 0, 0, -1.05, '#fff', 12)]; });
    // mikrofon (şarkıcı yerinin önü) + monitörler
    k.mm(g, 'b_stMic', k.mat('#2b2b2e', .35, .6), function () { return [P.cy(.13, .13, .02, .5, 0, 1.36, '#fff', 14), P.cy(.012, .012, 1.42, .5, 0, 1.36, '#fff', 6), P.tube([.5, 1.42, 1.36], [.5, 1.52, 1.24], .01, '#fff', 5), P.sp(.035, .5, 1.54, 1.22, '#fff', 8, [1, 1.2, 1])]; });
    k.mm(g, 'b_stMon', k.mat('#17171b', .7), function () { var a = []; [-2.6, -.8, 2.6].forEach(function (x) { a.push(P.box(.6, .3, .36, x, 0, 1.3, '#fff', [-.5, 0, 0])); }); return a; });
    // yan ses kuleleri
    k.mm(g, 'b_stStack', k.mat('#121216', .8), function () { var a = []; [-hw + .35, hw - .35].forEach(function (x) { a.push(P.rb(.6, .8, .5, .02, x, 0, .9)); a.push(P.rb(.55, .6, .45, .02, x, .8, .9)); }); return a; });
    noShadow(k.mm(g, 'b_stStackR', k.emis('#000', '#3fa9ff', 1.2), function () { var a = []; [-hw + .35, hw - .35].forEach(function (x) { a.push(P.tor(.16, .012, x, .4, 1.16, '#fff', [0, 0, 0], PI * 2, 16)); a.push(P.tor(.14, .012, x, 1.1, 1.13, '#fff', [0, 0, 0], PI * 2, 16)); }); return a; }));
    // sahneden seyirciye renkli ışık (salonun geri kalanı karanlık)
    var L1 = new T.PointLight('#ff7ad0', .9, 11, 1.5); L1.position.set(-1.5, 2.5, hd + 2.2); g.add(L1);
    var L2 = new T.PointLight('#7ab8ff', .7, 10, 1.5); L2.position.set(2.5, 2.5, hd + 1.5); g.add(L2);
    g.userData.seats = [[0, -1.05, 0, .55]]; g.userData.seatH = .55;
  };

  /* b_barrier 6x1: seyirci bariyeri (galvaniz paneller) */
  M.b_barrier = function (k, g, W, D, o) {
    var P = k.P, n = Math.round(W / 1.2);
    k.mm(g, 'b_brPanels' + W, k.mat('#aeb4ba', .35, .75), function () {
      var a = [];
      for (var i = 0; i < n; i++) {
        var x0 = -W / 2 + .05 + i * (W - .1) / n, x1 = x0 + (W - .1) / n - .04;
        a.push(P.tube([x0, 0, -.1], [x0, 1.1, -.1], .022, '#fff', 6)); a.push(P.tube([x1, 0, -.1], [x1, 1.1, -.1], .022, '#fff', 6));
        a.push(P.tube([x0, 1.1, -.1], [x1, 1.1, -.1], .022, '#fff', 6)); a.push(P.tube([x0, .15, -.1], [x1, .15, -.1], .018, '#fff', 6));
        for (var j = 1; j < 6; j++) { var x = x0 + (x1 - x0) * j / 6; a.push(P.tube([x, .15, -.1], [x, 1.1, -.1], .008, '#fff', 4)); }
        a.push(P.tube([x0 + .1, 0, -.1], [x0 + .1, .3, .3], .016, '#fff', 5)); a.push(P.box(.5, .02, .06, x0 + .1, 0, .3));
      }
      return a;
    });
  };

  /* b_merch 2x2: hatıra standı: arkada tişört panosu, önde tezgâh (satıcı ortada durur) */
  M.b_merch = function (k, g, W, D, o) {
    var P = k.P, B = k.B;
    k.mm(g, 'b_mcFrame', k.mat('#1d1d20', .5, .3), function () { return [P.box(1.9, 2.1, .06, 0, 0, -.93), P.box(1.9, .9, .5, 0, 0, .55), P.box(1.96, .05, .58, 0, .9, .55)]; });
    var tx = k.ctex('b_mcSign', 256, 64, function (c, w, h) { c.fillStyle = '#ff3fa4'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; for (var i = 0; i < 9; i++) { c.beginPath(); c.arc(16 + i * 28, h / 2, 7, 0, PI * 2); c.fill(); } });
    noShadow(B(g, 1.86, .3, .01, 0, 1.78, -.895, '#fff', { mat: glow(k, 'b_mcSignM', tx, .9), sharp: true }));
    k.mm(g, 'b_mcShirts', k.vc(.85), function () {
      var a = [], cs = ['#1d1d20', '#f2f2ee', '#b02a38', '#2e4f7a', '#ffcf3f', '#9b5bff'];
      for (var i = 0; i < 6; i++) {
        var x = -.72 + (i % 3) * .72, y = i < 3 ? 1.1 : .45, c = cs[i];
        a.push(P.box(.36, .42, .02, x, y, -.88, c)); a.push(P.box(.56, .14, .02, x, y + .28, -.88, c)); a.push(P.box(.14, .08, .025, x, y + .2, -.875, i % 2 ? '#ff3fa4' : '#3fa9ff'));
      }
      a.push(P.box(.3, .12, .2, -.5, .95, .5, '#1d1d20')); a.push(P.box(.3, .12, .2, -.5, 1.07, .5, '#b02a38')); a.push(P.box(.24, .03, .24, .45, .95, .5, '#f2f2ee')); a.push(P.box(.24, .03, .24, .45, .98, .52, '#2e4f7a'));
      a.push(P.cy(.05, .05, .18, .05, .95, .55, '#ffcf3f', 10));
      return a;
    });
    noShadow(k.mm(g, 'b_mcGlow', k.emis('#000', '#3fa9ff', 1.3), function () { return [P.box(1.92, .02, .02, 0, .86, .85)]; }));
  };

  /* b_curtain 1x5: kulis perdesi (uzun kadife perde ve üst ray) */
  M.b_curtain = function (k, g, W, D, o) {
    var P = k.P, T = k.T, L = D - .1;
    k.mm(g, 'b_ctRail', k.mat('#1d1d20', .4, .6), function () { return [P.box(.08, .06, L, 0, 2.5, 0), P.cy(.02, .02, 2.5, 0, 0, -L / 2 + .02, '#fff', 6), P.cy(.02, .02, 2.5, 0, 0, L / 2 - .02, '#fff', 6)]; });
    var geo = new T.PlaneGeometry(L, 2.42, 40, 1), p = geo.attributes.position;
    for (var i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 9) * .06);
    geo.computeVertexNormals();
    var m = k.add(g, geo, '#fff', { mat: k.dbl('#3a0b2a', .95) }, 0, 1.25, 0); m.rotation.y = PI / 2;
  };

  /* ================= TV ve podcast stüdyosu ================= */
  /* b_tvwall 5x1: dekor duvarı: büyük ekran (şehir silueti), yan paneller, ışık şeritleri */
  M.b_tvwall = function (k, g, W, D, o) {
    var P = k.P, B = k.B, z0 = -D / 2;
    k.mm(g, 'b_twBack', k.mat('#1b2a4a', .6), function () { return [P.box(W - .1, 2.55, .12, 0, 0, z0 + .06), P.box(.6, 2.55, .25, -W / 2 + .35, 0, z0 + .12), P.box(.6, 2.55, .25, W / 2 - .35, 0, z0 + .12)]; });
    var tx = k.ctex('b_twScreen', 512, 256, function (c, w, h) {
      var gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0d2a6a'); gr.addColorStop(.6, '#3a6fd0'); gr.addColorStop(1, '#ff9a5a'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
      var r = rng(5); c.fillStyle = '#0a1530';
      for (var x = 0; x < w;) { var bw = 16 + r() * 34, bh = 40 + r() * 120; c.fillRect(x, h - bh, bw, bh); x += bw + 2; }
      c.fillStyle = 'rgba(255,230,150,.8)'; for (var i = 0; i < 160; i++) c.fillRect(r() * w, h - r() * 140, 3, 3);
      c.fillStyle = 'rgba(255,255,255,.9)'; c.beginPath(); c.arc(w * .5, h * .36, 34, 0, PI * 2); c.fill();
      c.fillStyle = '#0d2a6a'; c.beginPath(); c.moveTo(w * .5 - 14, h * .36 - 20); c.lineTo(w * .5 + 22, h * .36); c.lineTo(w * .5 - 14, h * .36 + 20); c.fill();
    });
    noShadow(B(g, 3.5, 1.75, .02, 0, .65, z0 + .13, '#fff', { mat: glow(k, 'b_twScreenM', tx, .85), sharp: true }));
    k.mm(g, 'b_twFrame', k.mat('#0c0c10', .4, .3), function () { return [P.box(3.62, .06, .05, 0, .6, z0 + .14), P.box(3.62, .06, .05, 0, 2.4, z0 + .14), P.box(.06, 1.86, .05, -1.78, .6, z0 + .14), P.box(.06, 1.86, .05, 1.78, .6, z0 + .14)]; });
    noShadow(k.mm(g, 'b_twStrip', k.emis('#000', '#3fc8ff', 1.5), function () { return [P.box(.04, 2.3, .02, -W / 2 + .66, .1, z0 + .26), P.box(.04, 2.3, .02, W / 2 - .66, .1, z0 + .26), P.box(W - .2, .03, .02, 0, .05, z0 + .14)]; }));
  };

  /* b_tvdesk 2x1: sunucu masası (kavisli ön yüz, ışıklı şerit), sunucu arkasında oturur (seats[0], +z'ye bakar) */
  M.b_tvdesk = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'b_tdBody', k.mat('#e9ecf2', .35), function () { return [P.rb(1.7, .74, .42, .05, 0, 0, .12), P.rb(.3, .74, .3, .05, -.75, 0, .02), P.rb(.3, .74, .3, .05, .75, 0, .02)]; });
    k.mm(g, 'b_tdTop', k.mat('#1b2a4a', .25, .3), function () { return [P.box(1.8, .04, .55, 0, .74, .08)]; });
    noShadow(k.mm(g, 'b_tdGlow', k.emis('#000', '#3fc8ff', 1.4), function () { return [P.box(1.5, .03, .02, 0, .5, .34)]; }));
    k.mm(g, 'b_tdBits', k.vc(.4, .2), function () { return [P.box(.28, .01, .2, -.35, .78, .1, '#f4f4f2', [0, .2, 0]), P.cy(.04, .035, .11, .4, .78, .05, '#f4f4f2', 10), P.rb(.3, .02, .2, .005, .1, .78, .02, '#2b2b2e')]; });
    k.mm(g, 'b_tdChair', k.mat('#1d1d20', .5, .2), function () { return [P.cy(.22, .24, .03, 0, 0, -.3, '#fff', 14), P.cy(.03, .03, .42, 0, .03, -.3, '#fff', 6), P.rb(.46, .08, .44, .03, 0, .44, -.3), P.rb(.46, .5, .08, .03, 0, .5, -.5, '#fff', [-.1, 0, 0])]; });
    g.userData.seats = [[0, -.3, 0, .5]]; g.userData.seatH = .5;
  };

  /* b_camera 1x1: stüdyo kamerası (pedestal) ya da tripodlu fotoğraf makinesi (o.kind === 'photo'); lens +z */
  M.b_camera = function (k, g, W, D, o) {
    var P = k.P;
    if (o.kind === 'photo') {
      k.mm(g, 'b_cmTri', k.mat('#1d1d20', .4, .5), function () {
        var a = [P.cy(.02, .02, .5, 0, .9, 0, '#fff', 6)];
        for (var i = 0; i < 3; i++) { var an = i * PI * 2 / 3 + .3; a.push(P.tube([0, .95, 0], [Math.sin(an) * .35, 0, Math.cos(an) * .35], .014, '#fff', 5)); }
        return a;
      });
      k.mm(g, 'b_cmBody', k.vc(.35, .3), function () {
        return [P.rb(.16, .11, .09, .02, 0, 1.38, -.02, '#1d1d20'), P.cy(.045, .05, .14, 0, 1.43, .1, '#2b2b2e', 14, [PI / 2, 0, 0]), P.cy(.046, .046, .01, 0, 1.43, .17, '#3a5a8a', 14, [PI / 2, 0, 0]),
          P.box(.05, .03, .04, -.05, 1.49, -.02, '#2b2b2e'), P.tube([0, 1.3, -.05], [0, 1.1, -.35], .01, '#2b2b2e', 4)];
      });
      return;
    }
    k.mm(g, 'b_cmPed', k.mat('#3a3d44', .4, .6), function () {
      var a = [P.cy(.07, .09, 1.0, 0, .12, 0, '#fff', 10), P.cy(.32, .34, .1, 0, .04, 0, '#fff', 14)];
      for (var i = 0; i < 3; i++) { var an = i * PI * 2 / 3; a.push(P.cy(.05, .05, .04, Math.sin(an) * .3, 0, Math.cos(an) * .3, '#fff', 8, [0, 0, PI / 2])); }
      a.push(P.tor(.25, .015, 0, .8, 0, '#fff', [PI / 2, 0, 0], PI * 2, 18));
      return a;
    });
    k.mm(g, 'b_cmHead', k.vc(.4, .3), function () {
      return [P.rb(.26, .26, .5, .03, 0, 1.12, -.05, '#2b2e36'), P.box(.32, .2, .04, 0, 1.18, .22, '#1d1d20'), P.cy(.1, .11, .14, 0, 1.25, .27, '#1d1d20', 14, [PI / 2, 0, 0]),
        P.box(.2, .14, .12, 0, 1.4, -.24, '#1d1d20'), P.tube([.13, 1.2, -.25], [.36, 1.0, -.45], .012, '#c9ced4', 5), P.tube([-.13, 1.2, -.25], [-.36, 1.0, -.45], .012, '#c9ced4', 5)];
    });
    noShadow(k.mm(g, 'b_cmTally', k.emis('#000', '#ff2a2a', 2.2), function () { return [P.box(.05, .03, .02, 0, 1.4, .245)]; }));
    noShadow(k.mm(g, 'b_cmView', k.emis('#000', '#7fb8ff', .9), function () { return [P.box(.14, .09, .005, 0, 1.43, -.305)]; }));
  };

  /* b_softbox 1x1: ışık standı (yüzü +z) */
  M.b_softbox = function (k, g, W, D, o) { softbox(k, g, 0, 0, 0, 1.75); };

  /* b_podtable 2x2: yuvarlak podcast masası, kollu mikrofonlar, kulaklıklar, 2 sandalye (seats 0: -x tarafı, 1: +x tarafı; karşılıklı) */
  M.b_podtable = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'b_ptTable', k.wood('#5a3b26', .45), function () { return [P.cy(.5, .5, .04, 0, .72, 0, '#fff', 24)]; });
    k.mm(g, 'b_ptLeg', k.mat('#1d1d20', .4, .5), function () { return [P.cy(.05, .05, .72, 0, 0, 0, '#fff', 8), P.cy(.3, .32, .03, 0, 0, 0, '#fff', 18)]; });
    k.mm(g, 'b_ptMics', k.mat('#2b2b2e', .35, .6), function () {
      var a = [];
      [-1, 1].forEach(function (s) {
        a.push(P.cy(.02, .02, .2, s * .12, .76, -.3, '#fff', 6)); a.push(P.tube([s * .12, .96, -.3], [s * .3, 1.08, -.12], .012, '#fff', 5)); a.push(P.tube([s * .3, 1.08, -.12], [s * .36, .98, 0], .012, '#fff', 5));
        a.push(P.cy(.035, .035, .14, s * .36, .9, 0, '#fff', 10, [0, 0, s * PI / 2.6]));
        a.push(P.tor(.07, .012, s * .25, .78, .18, '#fff', [PI / 2, 0, 0], PI, 10));
      });
      return a;
    });
    k.mm(g, 'b_ptBits', k.vc(.5, .1), function () { return [P.rb(.3, .02, .22, .01, 0, .76, .2, '#2b2b2e'), P.box(.26, .005, .16, 0, .78, .2, '#3fa9ff'), P.cy(.04, .035, .1, .2, .76, -.15, '#e9e2d6', 10), P.cy(.04, .035, .1, -.22, .76, .12, '#e9e2d6', 10)]; });
    [[-.75, 0, PI / 2], [.75, 0, -PI / 2]].forEach(function (s) {
      var gg = new k.T.Group(); gg.position.set(s[0], 0, s[1]); gg.rotation.y = s[2]; g.add(gg);
      k.mm(gg, 'b_ptChair', k.mat('#2b2e36', .6), function () { return [P.cy(.22, .24, .03, 0, 0, 0, '#fff', 14), P.cy(.03, .03, .42, 0, .03, 0, '#fff', 6), P.rb(.46, .08, .44, .03, 0, .44, 0), P.rb(.46, .5, .08, .03, 0, .5, -.21, '#fff', [-.1, 0, 0])]; });
    });
    g.userData.seats = [[-.75, 0, PI / 2], [.75, 0, -PI / 2]]; g.userData.seatH = .5;
  };

  /* b_acoustic 3x1: akustik köpük paneller ve "yayında" lambası (yazısız: kırmızı ışık) */
  M.b_acoustic = function (k, g, W, D, o) {
    var P = k.P, z0 = -D / 2;
    k.mm(g, 'b_acPanels', k.vc(.95), function () {
      var a = [], cs = ['#2b2e36', '#3a3f4a', '#5a3a6a'];
      for (var i = 0; i < 6; i++) for (var j = 0; j < 4; j++) {
        var x = -1.25 + i * .5, y = .5 + j * .5, c = cs[(i + j * 2) % 3];
        a.push(P.box(.46, .46, .05, x, y, z0 + .03, c));
        for (var q = 0; q < 3; q++) a.push(P.box(.12, .4, .05, x - .14 + q * .14, y + .03, z0 + .07, c));
      }
      return a;
    });
    k.B(g, .5, .18, .06, 0, 2.55, z0 + .05, '#1d1d20', { r: .4 });
    noShadow(k.mm(g, 'b_acLamp', k.emis('#3a0000', '#ff2a2a', 2.0), function () { return [P.rb(.42, .12, .02, .01, 0, 2.58, z0 + .085)]; }));
  };

  /* b_makeup 1x1: makyaj aynası + sandalye; oturan odaya (+z) bakar */
  M.b_makeup = function (k, g, W, D, o) {
    vanity(k, g, 0, 0);
    dirChair(k, g, 0, .25, 0, o.col || '#1d1d20');
    g.userData.seats = [[0, .25, 0, .6]]; g.userData.seatH = .6;
  };

  /* b_control 2x1: reji masası (monitörler, kanal mikseri), operatör sandalyesi -z tarafında (+z'ye, monitörlere bakar) */
  M.b_control = function (k, g, W, D, o) {
    var P = k.P, B = k.B;
    k.mm(g, 'b_coDesk', k.mat('#2b2e36', .5, .2), function () { return [P.box(1.8, .74, .5, 0, 0, .15), P.box(1.86, .04, .6, 0, .74, .12)]; });
    k.mm(g, 'b_coMix', k.vc(.4, .2), function () {
      var a = [P.rb(.9, .05, .3, .01, 0, .78, .05, '#1d1d20')];
      for (var i = 0; i < 10; i++) { a.push(P.box(.02, .012, .14, -.38 + i * .085, .83, .05, '#c9ced4')); a.push(P.box(.03, .02, .03, -.38 + i * .085, .835, .02 + (i % 3) * .04, i % 4 ? '#f4f4f2' : '#ff3fa4')); }
      return a;
    });
    var tx = k.ctex('b_coScr', 128, 64, function (c, w, h) { c.fillStyle = '#0b1530'; c.fillRect(0, 0, w, h); c.fillStyle = '#3a6fd0'; c.fillRect(6, 6, 54, 30); c.fillStyle = '#ff9a5a'; c.fillRect(68, 6, 54, 30); c.fillStyle = '#2fae6b'; for (var i = 0; i < 12; i++) c.fillRect(6 + i * 10, 56 - (i * 7 % 15), 6, i * 7 % 15 + 2); });
    var gm = glow(k, 'b_coScrM', tx, .9);
    [-.55, 0, .55].forEach(function (x, i) {
      k.mm(g, 'b_coMonF', k.mat('#1d1d20', .4, .3), function () { return [P.box(.5, .32, .03, 0, 0, 0), P.box(.04, .14, .04, 0, -.14, -.02)]; }).position.set(x, .92, .33);
      noShadow(B(g, .46, .28, .005, x, .94, .3, '#fff', { mat: gm, sharp: true })).rotation.y = PI;
    });
    var ch = new k.T.Group(); ch.position.set(0, 0, -.32); g.add(ch);
    k.mm(ch, 'b_coChair', k.mat('#1d1d20', .5, .2), function () { return [P.cy(.22, .24, .03, 0, 0, 0, '#fff', 14), P.cy(.03, .03, .42, 0, .03, 0, '#fff', 6), P.rb(.46, .08, .44, .03, 0, .44, 0), P.rb(.46, .5, .08, .03, 0, .5, -.21, '#fff', [-.1, 0, 0])]; });
    g.userData.seats = [[0, -.32, 0, .5]]; g.userData.seatH = .5;
  };

  /* b_tvfloor 6x3: parlak stüdyo platformu (yürünür çıkartma) ve kenar ışığı */
  M.b_tvfloor = function (k, g, W, D, o) {
    var P = k.P, tx = k.ctex('b_tfTex', 256, 128, function (c, w, h) { c.fillStyle = '#20283c'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(120,170,255,.25)'; c.lineWidth = 2; for (var i = 0; i < 8; i++) { c.beginPath(); c.arc(w / 2, h * 1.2, 30 + i * 22, PI, 0); c.stroke(); } });
    slab(k, g, W - .1, D - .1, 0, .012, 0, k.texMat('b_tfMat', tx, { roughness: .25, metalness: .2 }));
    noShadow(k.mm(g, 'b_tfEdge' + W, k.emis('#000', '#3fc8ff', 1.2), function () { return [P.box(W - .1, .012, .03, 0, .002, D / 2 - .06), P.box(.03, .012, D - .1, W / 2 - .06, .002, 0)]; }));
  };

  /* ================= fotoğraf stüdyosu ================= */
  /* b_backdrop 3x1: kâğıt fon rulosu (stand + duvara inen kâğıt, öne doğru kavis) */
  M.b_backdrop = function (k, g, W, D, o) {
    var P = k.P, T = k.T, z0 = -D / 2, col = o.col || '#e9e9ec', w = W - .3;
    k.mm(g, 'b_bdStand', k.mat('#1d1d20', .4, .5), function () { return [P.cy(.02, .02, 2.6, -W / 2 + .08, 0, z0 + .12, '#fff', 6), P.cy(.02, .02, 2.6, W / 2 - .08, 0, z0 + .12, '#fff', 6), P.box(.3, .02, .3, -W / 2 + .08, 0, z0 + .12), P.box(.3, .02, .3, W / 2 - .08, 0, z0 + .12)]; });
    k.rx(g, .06, W - .12, 0, 2.5, z0 + .12, '#c9c9cc', { r: .8, seg: 14 });
    // kâğıt: dikey düşüş + çeyrek daire kavis (yarıçap .5) + düz kısım arkaya, toplam D'ye sığar
    var pts = [], R = .5, n = 8, i;
    for (i = 0; i <= n; i++) { var a = i / n * PI / 2; pts.push([z0 + .12 + R - Math.cos(a) * R, R - Math.sin(a) * R]); }
    var geo = new T.BufferGeometry(), pos = [], idx = [], top = 2.5;
    var prof = [[z0 + .12, top]].concat(pts.map(function (q) { return [q[0], q[1] + .008]; })).concat([[D / 2 - .02, .008]]);
    prof.forEach(function (q) { pos.push(-w / 2, q[1], q[0], w / 2, q[1], q[0]); });
    for (i = 0; i < prof.length - 1; i++) { var b = i * 2; idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    k.add(g, geo, '#fff', { mat: k.dbl(col, .95) });
  };

  /* b_sweep 3x2: fonun zemine yayılan kâğıdı (yürünür) */
  M.b_sweep = function (k, g, W, D, o) {
    slab(k, g, W - .3, D, 0, .008, 0, k.mat(o.col || '#e9e9ec', .95));
    var P = k.P;
    k.mm(g, 'b_swTape', k.mat('#ffcf3f', .6), function () { return [P.box(.18, .004, .03, -.3, .008, .2), P.box(.03, .004, .18, -.3, .008, .2), P.box(.18, .004, .03, .7, .008, .2), P.box(.03, .004, .18, .7, .008, .2)]; }).castShadow = false;
  };

  /* b_prints 2x1: duvarda çerçeveli baskılar (soyut çekimler) */
  M.b_prints = function (k, g, W, D, o) {
    var P = k.P, B = k.B, z0 = -D / 2;
    var fr = [[-.55, 1.55, .6, .8], [.15, 1.7, .5, .5], [.15, 1.12, .5, .5], [.72, 1.4, .4, .9]];
    k.mm(g, 'b_prFrames', k.mat('#1d1d20', .4, .3), function () { return fr.map(function (f) { return P.box(f[2] + .06, f[3] + .06, .03, f[0], f[1] - f[3] / 2 - .03, z0 + .02); }); });
    fr.forEach(function (f, i) {
      var tx = k.ctex('b_prT' + i, 64, 96, function (c, w, h) {
        var r = rng(17 + i * 5), bg = ['#d9c9b0', '#2b3a55', '#e9e2d6', '#7a2e4a'][i];
        c.fillStyle = bg; c.fillRect(0, 0, w, h);
        c.fillStyle = ['#3a2a20', '#ffcf3f', '#1d1d20', '#f4d6c8'][i]; c.beginPath(); c.arc(w / 2, h * .34, w * .16, 0, PI * 2); c.fill();
        c.beginPath(); c.moveTo(w * .2, h); c.quadraticCurveTo(w / 2, h * .45, w * .8, h); c.fill();
        c.fillStyle = 'rgba(255,255,255,' + (.15 + r() * .2).toFixed(2) + ')'; c.fillRect(0, h * .8, w, h * .2);
      });
      B(g, f[2], f[3], .01, f[0], f[1] - f[3], z0 + .04, '#fff', { mat: k.texMat('b_prM' + i, tx, { roughness: .5 }), sharp: true });
    });
  };

  /* ================= çocuk hastanesi ================= */
  /* b_kidbed 1x2: çocuk hastane yatağı (başlık -z), korkuluklar, renkli battaniye, serum askısı ve monitör; lieH .62 */
  M.b_kidbed = function (k, g, W, D, o) {
    var P = k.P, top = .62, col = o.col || '#5fb8c9';
    k.mm(g, 'b_kbFrame', k.mat('#d5dade', .3, .6), function () {
      var a = [];
      [[-.36, -.85], [.36, -.85], [-.36, .85], [.36, .85]].forEach(function (q) { a.push(P.cy(.025, .025, .45, q[0], 0, q[1], '#fff', 6)); a.push(P.cy(.04, .04, .04, q[0], 0, q[1], '#fff', 8)); });
      a.push(P.box(.76, .06, 1.76, 0, .42, 0)); a.push(P.tube([-.38, .62, -.4], [-.38, .62, .35], .015, '#fff', 5)); a.push(P.tube([.38, .62, -.4], [.38, .62, .35], .015, '#fff', 5));
      a.push(P.tube([-.38, .48, -.4], [-.38, .62, -.4], .015, '#fff', 5)); a.push(P.tube([-.38, .48, .35], [-.38, .62, .35], .015, '#fff', 5)); a.push(P.tube([.38, .48, -.4], [.38, .62, -.4], .015, '#fff', 5)); a.push(P.tube([.38, .48, .35], [.38, .62, .35], .015, '#fff', 5));
      return a;
    });
    k.mm(g, 'b_kbHead', k.mat('#f2b84a', .6), function () { return [P.rb(.8, .62, .05, .02, 0, .42, -.9), P.rb(.8, .3, .05, .02, 0, .42, .9)]; });
    k.mm(g, 'b_kbMat', k.mat('#f4f4f2', .95), function () { return [P.rb(.7, .14, 1.7, .04, 0, .47, 0), P.rb(.44, .08, .26, .04, 0, top - .02, -.66)]; });
    k.mm(g, 'b_kbBlanket' + col, k.mat(col, .95), function () { return [P.rb(.74, .03, 1.0, .015, 0, top - .03, .3), P.box(.74, .14, .02, 0, top - .16, .8)]; });
    k.mm(g, 'b_kbIv', k.vc(.4, .3), function () {
      return [P.cy(.015, .015, 1.7, .5, 0, -.78, '#c9ced4', 6), P.cy(.16, .16, .02, .5, 0, -.78, '#c9ced4', 10), P.box(.2, .015, .015, .5, 1.68, -.78, '#c9ced4'),
        P.rb(.09, .14, .03, .02, .43, 1.52, -.78, '#cfe8f2'), P.tube([.43, 1.52, -.78], [.36, .7, -.5], .004, '#e9f0f2', 4),
        P.rb(.22, .16, .1, .02, .5, 1.1, -.74, '#e9ecf0'), P.cy(.02, .02, .2, .5, .9, -.8, '#c9ced4', 6)];
    });
    noShadow(k.mm(g, 'b_kbScreen', k.emis('#001a10', '#2fe07a', 1.2), function () { return [P.box(.17, .11, .005, .5, 1.125, -.69)]; }));
    g.userData.seats = [[0, -.05, 0]]; g.userData.lieH = top;
  };

  /* b_mural 3x1: duvar resmi (gökkuşağı, güneş, bulutlar, yıldızlar) */
  M.b_mural = function (k, g, W, D, o) {
    var z0 = -D / 2, tx = k.ctex('b_muT', 384, 192, function (c, w, h) {
      c.fillStyle = '#e8f4fb'; c.fillRect(0, 0, w, h);
      ['#e84a4a', '#f2913a', '#f2d24b', '#4caf6a', '#3a8fd6', '#8a5ad0'].forEach(function (cl, i) { c.strokeStyle = cl; c.lineWidth = 11; c.beginPath(); c.arc(w * .42, h * 1.05, 150 - i * 11, PI, 0); c.stroke(); });
      c.fillStyle = '#f2c94b'; c.beginPath(); c.arc(w * .86, h * .25, 26, 0, PI * 2); c.fill();
      c.strokeStyle = '#f2c94b'; c.lineWidth = 4; for (var i = 0; i < 10; i++) { var a = i * PI / 5; c.beginPath(); c.moveTo(w * .86 + Math.cos(a) * 32, h * .25 + Math.sin(a) * 32); c.lineTo(w * .86 + Math.cos(a) * 44, h * .25 + Math.sin(a) * 44); c.stroke(); }
      c.fillStyle = '#ffffff'; [[60, 40], [250, 30], [320, 110]].forEach(function (q) { c.beginPath(); c.arc(q[0], q[1], 16, 0, PI * 2); c.arc(q[0] + 18, q[1] - 6, 20, 0, PI * 2); c.arc(q[0] + 38, q[1], 15, 0, PI * 2); c.fill(); });
      c.fillStyle = '#4caf6a'; c.fillRect(0, h - 18, w, 18);
      c.fillStyle = '#e86a8a'; [[40, 150], [120, 160], [350, 150]].forEach(function (q) { c.beginPath(); c.arc(q[0], q[1], 7, 0, PI * 2); c.fill(); });
    });
    k.B(g, W - .2, 1.5, .02, 0, .9, z0 + .02, '#fff', { mat: k.texMat('b_muM', tx, { roughness: .8 }), sharp: true });
  };

  /* b_nurse 3x1: hemşire bankosu (kavisli tezgâh, dosyalar, monitör, kalp logosu) */
  M.b_nurse = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'b_nsDesk', k.mat('#f4f4f2', .5), function () { return [P.rb(W - .2, 1.0, .4, .03, 0, 0, .15), P.box(W - .2, .04, .5, 0, 1.0, .12), P.box(W - .3, .76, .3, 0, 0, -.2)]; });
    k.mm(g, 'b_nsTrim', k.mat('#5fb8c9', .5), function () { return [P.box(W - .18, .12, .02, 0, .7, .36)]; });
    k.mm(g, 'b_nsBits', k.vc(.5, .1), function () {
      return [P.box(.5, .32, .03, -.5, 1.04, -.2, '#1d1d20'), P.box(.46, .28, .005, -.5, 1.06, -.18, '#7fb8ff'), P.box(.06, .06, .04, -.5, .98, -.22, '#2b2b2e'),
        P.box(.24, .05, .32, .4, 1.04, .05, '#e9c95a'), P.box(.24, .05, .32, .42, 1.09, .05, '#5fb8c9'), P.box(.24, .05, .32, .39, 1.14, .05, '#e86a8a'),
        P.cy(.05, .04, .12, .9, 1.04, 0, '#f4f4f2', 10), P.sp(.04, -.95, 1.08, .05, '#e86a8a', 8)];
    });
    k.mm(g, 'b_nsHeart', k.mat('#e86a8a', .5), function () { return [P.sp(.07, -.05, .5, .38, '#fff', 10, [1, 1, .3]), P.sp(.07, .05, .5, .38, '#fff', 10, [1, 1, .3]), P.box(.1, .1, .02, 0, .38, .38, '#fff', [0, 0, PI / 4])]; });
  };

  /* b_donate 1x1: bağış kutusu standı (şeffaf kutu, içinde paralar, kalp) */
  M.b_donate = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'b_dnStand', k.mat('#e86a8a', .5), function () { return [P.rb(.36, .9, .36, .03, 0, 0, 0), P.rb(.42, .04, .42, .01, 0, .9, 0)]; });
    var gl = k.mm(g, 'b_dnBox', k.glass(), function () { return [P.box(.32, .3, .32, 0, .94, 0)]; }); gl.castShadow = false; gl.renderOrder = 2;
    k.mm(g, 'b_dnCoins', k.vc(.4, .5), function () { var a = [], r = rng(9); for (var i = 0; i < 9; i++) a.push(P.cy(.03, .03, .008, -.1 + r() * .2, .95 + i * .008, -.1 + r() * .2, i % 3 ? '#d8b25a' : '#c9ced4', 10)); a.push(P.box(.12, .005, .07, .02, 1.0, .02, '#4caf6a', [0, .3, .1])); a.push(P.box(.12, .005, .07, -.03, 1.02, -.04, '#4caf6a', [0, -.4, -.1])); return a; });
    k.mm(g, 'b_dnHeart', k.mat('#ffffff', .4), function () { return [P.sp(.05, -.035, .62, .185, '#fff', 10, [1, 1, .3]), P.sp(.05, .035, .62, .185, '#fff', 10, [1, 1, .3]), P.box(.07, .07, .02, 0, .54, .185, '#fff', [0, 0, PI / 4])]; });
  };

  /* b_jerseys 2x1: forma imza masası (kulüp renginde katlı formalar, kalemler, sandalye arkada) */
  M.b_jerseys = function (k, g, W, D, o) {
    var P = k.P, col = o.col || '#c8102e';
    k.mm(g, 'b_jsTable', k.wood('#c9a77a', .55), function () { return [P.box(1.7, .04, .7, 0, .72, 0), P.box(.06, .72, .06, -.78, 0, -.28), P.box(.06, .72, .06, .78, 0, -.28), P.box(.06, .72, .06, -.78, 0, .28), P.box(.06, .72, .06, .78, 0, .28)]; });
    k.mm(g, 'b_jsShirts' + col, k.mat(col, .85), function () { var a = []; for (var i = 0; i < 5; i++) a.push(P.rb(.36, .03, .3, .01, -.55, .76 + i * .032, -.05, '#fff', [0, (i % 2) * .08, 0])); a.push(P.rb(.5, .02, .44, .01, .2, .76, .05)); a.push(P.box(.16, .02, .12, .2 - .25, .76, .05 - .12)); a.push(P.box(.16, .02, .12, .2 + .25, .76, .05 - .12)); return a; });
    k.mm(g, 'b_jsBits', k.vc(.5, .1), function () { return [P.box(.12, .012, .012, .55, .765, .15, '#1d1d20', [0, .5, 0]), P.box(.12, .012, .012, .6, .765, .1, '#2a5fb8', [0, .2, 0]), P.box(.1, .03, .06, .2, .78, .05, '#ffffff'), P.cy(.05, .05, .2, .65, .76, -.15, '#ffcf3f', 10)]; });
  };

  /* b_toys 1x1: oyuncak kutusu (bloklar, top, ayıcık) */
  M.b_toys = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'b_tyBox', k.mat('#3a8fd6', .6), function () { return [P.rb(.6, .34, .44, .03, 0, 0, -.1)]; });
    k.mm(g, 'b_tyToys', k.vc(.6), function () {
      return [P.box(.12, .12, .12, -.15, .34, -.1, '#e84a4a', [0, .3, 0]), P.box(.12, .12, .12, .05, .34, -.15, '#f2d24b', [0, -.2, 0]), P.box(.12, .12, .12, -.05, .46, -.12, '#4caf6a'),
        P.sp(.1, .2, .1, .3, '#e86a8a', 12), P.sp(.09, -.25, .09, .3, '#c08a5a', 10), P.sp(.06, -.25, .23, .3, '#c08a5a', 10), P.sp(.025, -.3, .28, .3, '#c08a5a', 6), P.sp(.025, -.2, .28, .3, '#c08a5a', 6),
        P.box(.14, .14, .14, .25, 0, .1, '#8a5ad0', [0, .5, 0])];
    });
  };

  /* ================= golf kulübü ================= */
  function grassTex(k, key, a, b, stripe) {
    return k.ctex(key, 256, 256, function (c, w, h) {
      for (var i = 0; i < 4; i++) { c.fillStyle = i % 2 ? a : b; if (stripe) c.fillRect(i * w / 4, 0, w / 4, h); else c.fillRect(0, i * h / 4, w, h / 4); }
      for (var j = 0; j < 6000; j++) { c.fillStyle = 'rgba(' + (Math.random() < .5 ? '20,60,15' : '170,230,130') + ',' + (Math.random() * .1).toFixed(3) + ')'; c.fillRect(Math.random() * w, Math.random() * h, 1.5, 2.5); }
    }, 1, 1);
  }
  /* b_turf (W x D, yürünür): göl kıyısından öne geniş çim örtüsü, kıyıda taşlı set (dalga köpüğünü örter) ve ötesi.
     Model ayak izinden büyüktür: arka kenar kıyıdır (-D/2), yanlara ve öne taşar (sis içinde kaybolur). o.kind === 'quay': marina rıhtımı */
  M.b_turf = function (k, g, W, D, o) {
    var T = k.T, P = k.P, quay = o.kind === 'quay';
    var x0 = -W / 2 - 14, x1 = W / 2 + 34, z0 = -D / 2, z1 = D / 2 + 28, w = x1 - x0, d = z1 - z0;
    var mat;
    if (quay) {
      var tq = k.ctex('b_qyTex', 256, 256, function (c, cw, ch) {
        c.fillStyle = '#c9c3b6'; c.fillRect(0, 0, cw, ch);
        for (var y = 0; y < ch; y += 32) for (var x = (y / 32) % 2 ? -32 : 0; x < cw; x += 64) { c.fillStyle = 'rgba(0,0,0,' + (.03 + Math.random() * .05).toFixed(3) + ')'; c.fillRect(x + 1, y + 1, 62, 30); }
        c.strokeStyle = 'rgba(80,70,60,.25)'; c.lineWidth = 2; for (var yy = 0; yy <= ch; yy += 32) { c.beginPath(); c.moveTo(0, yy); c.lineTo(cw, yy); c.stroke(); }
      });
      tq.wrapS = tq.wrapT = T.RepeatWrapping; tq.repeat.set(w / 4, d / 4);
      mat = k.texMat('b_qyMat', tq, { roughness: .9 });
    } else {
      var tg = grassTex(k, 'b_tfGrass', '#3d8a33', '#46963b', false);
      tg.wrapS = tg.wrapT = T.RepeatWrapping; tg.repeat.set(w / 5, d / 5);
      mat = k.texMat('b_tfMat2', tg, { roughness: .92 });
    }
    var pl = k.add(g, new T.PlaneGeometry(w, d), '#fff', { mat: mat }, (x0 + x1) / 2, .02, (z0 + z1) / 2); pl.rotation.x = -PI / 2; pl.castShadow = false;
    // kıyı seti: köpüğü ve sığ suyu örter (üst yüzü .12)
    var key = quay ? 'b_tfEdgeQ' : 'b_tfEdgeG';
    k.mm(g, key + w, k.mat(quay ? '#9a958a' : '#8a8478', .85), function () { return [P.box(w, .5, .36, (x0 + x1) / 2, -.38, z0 + .18)]; }).castShadow = false;
    if (quay) {
      k.mm(g, 'b_qyCap' + w, k.mat('#e4dfd4', .7), function () { return [P.box(w, .02, .4, (x0 + x1) / 2, .12, z0 + .2)]; }).castShadow = false;
      k.mm(g, 'b_qyBoll' + W, k.mat('#2b2e33', .4, .5), function () { var a = []; for (var x = -W / 2 + 3; x < W / 2; x += 6) { a.push(P.cy(.09, .11, .22, x, .12, z0 + .17, '#fff', 10)); a.push(P.cy(.13, .13, .04, x, .32, z0 + .17, '#fff', 10)); } return a; });
    } else {
      k.mm(g, 'b_tfReeds' + W, k.vc(.8), function () {
        var a = [], r = rng(23);
        for (var x = x0 + 2; x < x1 - 2; x += 1.3 + r() * 2.5) for (var j = 0; j < 4; j++) a.push(P.tube([x + r() * .3, .1, z0 + .1 + r() * .2], [x + r() * .4 - .2, .5 + r() * .4, z0 + r() * .2], .008, r() < .5 ? '#5a7a2a' : '#7a8a3a', 3));
        return a;
      }).castShadow = false;
    }
  };

  M.b_quay = function (k, g, W, D, o) { o.kind = 'quay'; M.b_turf(k, g, W, D, o); };

  /* b_green 5x4 (yürünür): putting green (açık yeşil, düzgün) ve dış halka */
  M.b_green = function (k, g, W, D, o) {
    var T = k.T;
    var tx = k.ctex('b_grTex', 256, 256, function (c, w, h) {
      c.clearRect(0, 0, w, h);
      c.fillStyle = '#3f8f35'; c.beginPath(); c.ellipse(w / 2, h / 2, w * .49, h * .48, 0, 0, PI * 2); c.fill();
      var gr = c.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w * .44); gr.addColorStop(0, '#79c860'); gr.addColorStop(1, '#5fb24c');
      c.fillStyle = gr; c.beginPath(); c.ellipse(w / 2, h / 2, w * .44, h * .42, 0, 0, PI * 2); c.fill();
      c.strokeStyle = 'rgba(255,255,255,.08)'; c.lineWidth = 10; for (var i = 0; i < 12; i++) { c.beginPath(); c.moveTo(i * 24, 0); c.lineTo(i * 24 + 60, h); c.stroke(); }
    });
    var m = k.tmat('b_grMat', function () { return new T.MeshStandardMaterial({ map: tx, transparent: true, alphaTest: .5, roughness: .7 }); });
    var pl = k.add(g, new T.PlaneGeometry(W, D), '#fff', { mat: m }, 0, .032, 0); pl.rotation.x = -PI / 2; pl.castShadow = false;
  };

  /* b_flag 1x1: delik bayrağı (o.kind === 'float': suda yüzen hedef bayrağı) */
  M.b_flag = function (k, g, W, D, o) {
    var P = k.P, fl = o.kind === 'float', col = o.col || '#e84a4a';
    if (fl) {
      k.mm(g, 'b_flBuoy', k.mat('#f4f4f2', .5), function () { return [P.cy(.3, .34, .22, 0, -.06, 0, '#fff', 16)]; });
      k.mm(g, 'b_flRing' + col, k.mat(col, .5), function () { return [P.cy(.345, .345, .05, 0, .06, 0, '#fff', 16)]; });
    } else {
      k.mm(g, 'b_flCup', k.mat('#1d1d20', .8), function () { return [P.cy(.07, .07, .006, 0, .033, 0, '#fff', 14)]; }).castShadow = false;
    }
    k.mm(g, 'b_flPole', k.mat('#f4f4f2', .4), function () { return [P.cy(.012, .012, 1.9, 0, fl ? .1 : .02, 0, '#fff', 6)]; });
    var fg = k.add(g, new k.T.PlaneGeometry(.42, .28), '#fff', { mat: k.dbl(col, .7) }, .22, (fl ? 1.86 : 1.78), 0);
    fg.rotation.y = .3;
  };

  /* b_bunker 3x2 (yürünür): kum çukuru */
  M.b_bunker = function (k, g, W, D, o) {
    var T = k.T, tx = k.ctex('b_bkTex', 128, 128, function (c, w, h) {
      c.clearRect(0, 0, w, h); c.fillStyle = '#d9c48e'; c.beginPath(); c.ellipse(w / 2, h / 2, w * .48, h * .46, .2, 0, PI * 2); c.fill();
      c.fillStyle = '#eadba8'; c.beginPath(); c.ellipse(w / 2, h / 2, w * .42, h * .38, .2, 0, PI * 2); c.fill();
      for (var i = 0; i < 900; i++) { c.fillStyle = 'rgba(120,90,40,' + (Math.random() * .12).toFixed(3) + ')'; c.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5); }
    });
    var m = k.tmat('b_bkMat', function () { return new T.MeshStandardMaterial({ map: tx, transparent: true, alphaTest: .5, roughness: .95 }); });
    var pl = k.add(g, new T.PlaneGeometry(W, D), '#fff', { mat: m }, 0, .03, 0); pl.rotation.x = -PI / 2; pl.castShadow = false;
  };

  /* b_tee 1x1 (yürünür): driving range matı, top kovası, tee */
  M.b_tee = function (k, g, W, D, o) {
    var P = k.P;
    slab(k, g, .9, .9, 0, .035, 0, k.mat('#1f5a2a', .95));
    k.mm(g, 'b_teBits', k.vc(.5, .1), function () {
      var a = [P.cy(.13, .11, .2, .32, .035, .3, '#2b2e36', 12), P.cy(.008, .008, .05, 0, .035, -.2, '#ffffff', 6), P.sp(.022, 0, .095, -.2, '#ffffff', 8)];
      for (var i = 0; i < 8; i++) a.push(P.sp(.022, .26 + (i % 3) * .05, .24 + Math.floor(i / 3) * .02, .27 + (i % 2) * .05, '#ffffff', 6));
      a.push(P.box(.9, .012, .04, 0, .035, .43, '#f4f4f2'));
      return a;
    }).castShadow = false;
  };

  /* b_cart 1x2: golf arabası (ön +z), arkada sopa çantası */
  M.b_cart = function (k, g, W, D, o) {
    var P = k.P, col = o.col || '#f4f4f2';
    k.mm(g, 'b_caBody' + col, k.mat(col, .4, .1), function () {
      return [P.rb(.8, .3, 1.5, .08, 0, .2, 0), P.rb(.82, .25, .5, .1, 0, .45, .55), P.rb(.7, .4, .12, .04, 0, .5, -.12), P.rb(.82, .05, 1.3, .03, 0, 1.68, -.05),
        P.box(.04, 1.2, .04, -.37, .5, .5), P.box(.04, 1.2, .04, .37, .5, .5), P.box(.04, 1.2, .04, -.37, .5, -.62), P.box(.04, 1.2, .04, .37, .5, -.62)];
    });
    k.mm(g, 'b_caSeat', k.mat('#2b2e36', .7), function () { return [P.rb(.7, .1, .4, .04, 0, .5, .05), P.rb(.7, .35, .08, .03, 0, .6, -.16)]; });
    k.mm(g, 'b_caWheels', k.mat('#1d1d20', .8), function () { var a = []; [[-.4, .5], [.4, .5], [-.4, -.5], [.4, -.5]].forEach(function (q) { a.push(P.cy(.17, .17, .1, q[0], .17, q[1], '#fff', 14, [0, 0, PI / 2])); }); return a; });
    k.mm(g, 'b_caGlass', k.glass(), function () { return [P.box(.74, .6, .01, 0, 1.0, .52, '#fff', [-.1, 0, 0])]; }).castShadow = false;
    k.mm(g, 'b_caBag', k.vc(.6, .2), function () { return [P.cy(.13, .12, .7, 0, .5, -.6, '#2e4f7a', 12, [-.35, 0, 0]), P.cy(.02, .02, .3, -.05, 1.1, -.85, '#c9ced4', 5), P.cy(.02, .02, .3, .05, 1.12, -.82, '#c9ced4', 5), P.box(.06, .04, .1, -.05, 1.38, -.86, '#2b2b2e'), P.box(.06, .04, .1, .05, 1.4, -.83, '#2b2b2e')]; });
  };

  /* b_bag 1x1: ayaklı golf çantası ve top kovası */
  M.b_bag = function (k, g, W, D, o) {
    var P = k.P, col = o.col || '#7a2e2e';
    k.mm(g, 'b_bgBag' + col, k.mat(col, .6), function () { return [P.cy(.13, .12, .82, 0, .12, -.05, '#fff', 14, [-.25, 0, 0]), P.cy(.14, .14, .06, 0, .9, -.27, '#fff', 14, [-.25, 0, 0])]; });
    k.mm(g, 'b_bgClubs', k.vc(.4, .5), function () {
      var a = [];
      for (var i = 0; i < 5; i++) { var x = -.07 + i * .035; a.push(P.tube([x, .9, -.27], [x, 1.25, -.36], .009, '#c9ced4', 4)); a.push(P.rb(.05, .04, .08, .01, x, 1.22, -.37, i % 2 ? '#1d1d20' : '#d8dde3')); }
      a.push(P.tube([-.06, .1, .05], [-.12, 0, .25], .01, '#2b2b2e', 4)); a.push(P.tube([.06, .1, .05], [.12, 0, .25], .01, '#2b2b2e', 4));
      return a;
    });
  };

  /* b_tree 1x1: yapraklı ağaç (o.kind 'pine': çam) */
  M.b_tree = function (k, g, W, D, o) {
    var P = k.P, pine = o.kind === 'pine';
    k.mm(g, 'b_trTrunk', k.mat('#5a3e2a', .9), function () { return [P.cy(.09, .14, pine ? 1.2 : 1.6, 0, 0, 0, '#fff', 8)]; });
    if (pine) k.mm(g, 'b_trPine', k.vc(.85), function () { return [P.cy(0, .75, 1.3, 0, .8, 0, '#2f5a32', 10), P.cy(0, .62, 1.1, 0, 1.5, 0, '#356638', 10), P.cy(0, .45, .9, 0, 2.15, 0, '#3b7040', 10)]; });
    else k.mm(g, 'b_trLeaf', k.vc(.85), function () { return [P.sp(.75, 0, 2.1, 0, '#3f7a35', 10), P.sp(.55, .45, 1.85, .2, '#4a8a3c', 9), P.sp(.5, -.4, 1.95, -.2, '#376e30', 9), P.sp(.45, .1, 2.6, -.1, '#4f9040', 9)]; });
  };

  /* b_clubhouse 5x3: kulüp binası: arkada beyaz bina (camlı cephe, çatı saçağı), önde bar tezgâhı ve 3 tabure (seats; oturan binaya, -z'ye bakar) */
  M.b_clubhouse = function (k, g, W, D, o) {
    var P = k.P, z0 = -D / 2, bd = .85, bz = z0 + .05 + bd / 2;
    k.mm(g, 'b_chWalls', k.mat('#f2efe8', .8), function () { return [P.box(W - .1, 2.6, bd, 0, 0, bz), P.box(.25, 2.6, 1.9, -W / 2 + .18, 0, z0 + .95), P.box(.25, 2.6, 1.9, W / 2 - .18, 0, z0 + .95)]; });
    k.mm(g, 'b_chRoof', k.mat('#3a4a5a', .6), function () { return [P.box(W + .2, .12, D - .05, 0, 2.6, z0 + (D - .05) / 2), P.box(W + .3, .06, .1, 0, 2.56, z0 + D - .08)]; });
    k.mm(g, 'b_chPosts', k.wood('#8a6a4a', .6), function () { return [P.box(.12, 2.6, .12, -W / 2 + .2, 0, z0 + D - .15), P.box(.12, 2.6, .12, W / 2 - .2, 0, z0 + D - .15)]; });
    var fz = bz + bd / 2;
    k.mm(g, 'b_chWin', k.mat('#7fa8c8', .15, .3, '#355a7a', .35), function () { return [P.box(1.2, 1.3, .02, -1.4, .9, fz + .01), P.box(1.2, 1.3, .02, 1.4, .9, fz + .01)]; }).castShadow = false;
    k.mm(g, 'b_chShelf', k.wood('#5a3b26', .5), function () { return [P.box(1.0, .04, .2, 0, 1.3, fz + .1), P.box(1.0, .04, .2, 0, 1.7, fz + .1)]; });
    k.mm(g, 'b_chBottles', k.vc(.2, .1), function () { var a = [], cs = ['#2d5a2a', '#6b3a1a', '#c9d9e0', '#8a1e2c', '#d9a441']; for (var i = 0; i < 9; i++) a.push(P.cy(.03, .035, .2, -.42 + i * .1 - (i < 5 ? 0 : .45), i < 5 ? 1.34 : 1.74, fz + .1, cs[i % 5], 8)); return a; });
    // bar tezgâhı (barmen tezgâhla bina arasında, orta sırada durur)
    var cz = z0 + 2.0;
    k.mm(g, 'b_chBar', k.wood('#6b4a30', .5), function () { return [P.box(3.0, 1.0, .4, 0, 0, cz), P.box(3.1, .05, .56, 0, 1.0, cz + .03)]; });
    k.mm(g, 'b_chBarT', k.mat('#e9e2d0', .4), function () { return [P.box(3.0, .1, .02, 0, .8, cz + .21)]; });
    k.mm(g, 'b_chGlass', k.glass(), function () { return [P.cy(.035, .03, .12, -.6, 1.05, cz, '#fff', 10), P.cy(.035, .03, .12, .7, 1.05, cz + .05, '#fff', 10)]; }).castShadow = false;
    var seats = [[-.9, z0 + 2.62, PI], [0, z0 + 2.62, PI], [.9, z0 + 2.62, PI]];
    k.mm(g, 'b_chStools', k.mat('#2b2e36', .4, .5), function () { var a = []; seats.forEach(function (s) { a.push(P.cy(.16, .18, .03, s[0], 0, s[1], '#fff', 14)); a.push(P.cy(.025, .025, .66, s[0], .03, s[1], '#fff', 6)); a.push(P.cy(.17, .15, .07, s[0], .68, s[1], '#fff', 14)); }); return a; });
    g.userData.seats = seats; g.userData.seatH = .75;
  };

  /* ================= yat kulübü ================= */
  /* b_pier 1x4: ahşap iskele (suyun üstünde, kazıklı) */
  M.b_pier = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'b_piDeck' + D, k.wood('#9a7552', .7), function () { var a = []; for (var i = 0; i < D * 5; i++) a.push(P.box(.9, .04, .17, 0, .16, -D / 2 + .1 + i * .2)); return a; });
    k.mm(g, 'b_piPiles' + D, k.wood('#5a4632', .8), function () { var a = []; for (var z = -D / 2 + .2; z < D / 2; z += 1) { a.push(P.cy(.07, .07, 1.0, -.45, -.6, z, '#fff', 8)); a.push(P.cy(.07, .07, 1.0, .45, -.6, z, '#fff', 8)); } return a; });
    k.mm(g, 'b_piCleat', k.mat('#c9ced4', .3, .7), function () { return [P.box(.04, .04, .16, -.4, .2, -D / 2 + 1), P.box(.04, .04, .16, .4, .2, -D / 2 + 2.5)]; });
  };

  function hullGeo(k, key, L, Wd, H, bowL) {
    // tekne gövdesi: kıç (z=+L/2) düz, baş (z=-L/2) sivri; y=-.35'ten H'ye
    return k.merge(key, function () {
      var T = k.T, sh = new T.Shape(), hw = Wd / 2, zb = -L / 2, zs = L / 2;
      sh.moveTo(-hw, zs); sh.lineTo(hw, zs); sh.lineTo(hw, zb + bowL); sh.quadraticCurveTo(hw * .7, zb + bowL * .2, 0, zb); sh.quadraticCurveTo(-hw * .7, zb + bowL * .2, -hw, zb + bowL); sh.lineTo(-hw, zs);
      var geo = new T.ExtrudeGeometry(sh, { depth: H + .35, bevelEnabled: true, bevelSize: .05, bevelThickness: .05, bevelSegments: 2, curveSegments: 8 });
      geo.rotateX(PI / 2); geo.translate(0, H, 0); geo.scale(1, 1, 1);
      // ExtrudeGeometry: şekil xy düzleminde; rotateX(PI/2) ile y->z: şeklin y'si z olur, derinlik -y yönüne gider
      return [{ g: geo, p: [0, 0, 0], r: [0, 0, 0], s: [1, 1, 1], c: '#ffffff' }];
    });
  }
  /* b_yacht 2x4: motoryat: baş -z (deniz), kıç +z (rıhtım). Baş güvertesinde iki güneşlenme minderi (seats 0,1; lieH), kabin, kıç kokpit */
  M.b_yacht = function (k, g, W, D, o) {
    var P = k.P, col = o.col || '#f4f4f2', dh = .5;
    k.add(g, hullGeo(k, 'b_yaHull', 3.8, 1.7, dh, 1.6), '#fff', { mat: k.mat(col, .3, .1) });
    k.mm(g, 'b_yaStripe', k.mat('#1f3a5a', .4), function () { return [P.box(1.76, .08, 2.1, 0, .2, .85)]; });
    k.mm(g, 'b_yaDeck', k.wood('#c9a272', .55), function () { return [P.box(1.6, .03, 1.95, 0, dh + .05, .9), P.box(.9, .03, .9, 0, dh + .05, -1.3)]; });
    k.mm(g, 'b_yaCabin', k.mat('#f7f7f4', .3), function () { return [P.rb(1.3, .6, 1.25, .1, 0, dh + .05, -.62), P.rb(1.2, .05, .9, .03, 0, dh + .65, -.5)]; });
    k.mm(g, 'b_yaWin', k.mat('#1d2a3a', .1, .5), function () { return [P.box(1.16, .28, .02, 0, dh + .3, -1.26, '#fff', [.5, 0, 0]), P.box(.02, .22, .9, -.655, dh + .32, -.6), P.box(.02, .22, .9, .655, dh + .32, -.6)]; });
    k.mm(g, 'b_yaRail', k.mat('#c9ced4', .3, .7), function () { return [P.tube([-.8, dh + .4, -.2], [-.8, dh + .4, 1.85], .012, '#fff', 4), P.tube([.8, dh + .4, -.2], [.8, dh + .4, 1.85], .012, '#fff', 4), P.cy(.012, .012, .35, -.8, dh + .05, 1.0, '#fff', 4), P.cy(.012, .012, .35, .8, dh + .05, 1.0, '#fff', 4)]; });
    k.mm(g, 'b_yaPads', k.mat('#e9e2d0', .9), function () { return [P.rb(.6, .12, 1.7, .04, -.34, dh + .06, .98), P.rb(.6, .12, 1.7, .04, .34, dh + .06, .98), P.rb(1.3, .22, .22, .05, 0, dh + .06, .05)]; });
    k.mm(g, 'b_yaFend', k.mat('#1f3a5a', .6), function () { return [P.cy(.08, .08, .35, -.88, .05, .4, '#fff', 10), P.cy(.08, .08, .35, -.88, .05, 1.3, '#fff', 10)]; });
    // güneşlenenler kıç güvertesinde: baş kabine (-z) doğru
    g.userData.seats = [[-.34, 1.0, 0], [.34, 1.0, 0]]; g.userData.lieH = dh + .18;
  };

  /* b_sail 1x4: yelkenli (yelken sarılı, direk) */
  M.b_sail = function (k, g, W, D, o) {
    var P = k.P, dh = .35, col = o.col || '#f4f4f2';
    k.add(g, hullGeo(k, 'b_saHull', 3.6, .95, dh, 1.5), '#fff', { mat: k.mat(col, .35, .1) });
    k.mm(g, 'b_saDeck', k.wood('#c9a272', .55), function () { return [P.box(.8, .03, 1.8, 0, dh + .05, .8)]; });
    k.mm(g, 'b_saMast', k.mat('#c9ced4', .3, .7), function () { return [P.cy(.035, .04, 5.2, 0, dh, -.3, '#fff', 8), P.cy(.025, .025, 1.6, 0, dh + 1.0, .5, '#fff', 6, [PI / 2, 0, 0]), P.tube([0, dh + 5.1, -.3], [0, dh + .1, -1.7], .006, '#fff', 3), P.tube([0, dh + 5.1, -.3], [0, dh + .1, 1.7], .006, '#fff', 3)]; });
    k.mm(g, 'b_saCover', k.mat('#2e4f7a', .8), function () { return [P.cy(.1, .07, 1.5, 0, dh + 1.0, .45, '#fff', 10, [PI / 2, 0, 0])]; });
  };

  /* b_bigyacht 3x4: parti yatı: geniş kıç güvertesi (koltuklar: seats 0-3), üst güverte (flybridge), ışık zinciri */
  M.b_bigyacht = function (k, g, W, D, o) {
    var P = k.P, dh = .6;
    k.add(g, hullGeo(k, 'b_byHull', 3.9, 2.7, dh, 1.6), '#fff', { mat: k.mat('#1d2230', .3, .2) });
    k.mm(g, 'b_byStripe', k.mat('#c9a24a', .3, .7), function () { return [P.box(2.76, .05, 2.2, 0, dh - .05, .8)]; });
    k.mm(g, 'b_byDeck', k.wood('#c9a272', .55), function () { return [P.box(2.6, .03, 1.9, 0, dh + .05, .9), P.box(1.6, .03, 1.2, 0, dh + .05, -.7)]; });
    k.mm(g, 'b_byCabin', k.mat('#f4f4f2', .3), function () { return [P.rb(2.1, .9, 1.4, .1, 0, dh + .05, -.4), P.rb(2.3, .06, 2.0, .03, 0, dh + .95, .0), P.rb(1.4, .35, .6, .05, 0, dh + 1.0, -.5)]; });
    k.mm(g, 'b_byWin', k.mat('#14202e', .1, .5), function () { return [P.box(2.12, .45, .02, 0, dh + .35, .31), P.box(.02, .4, 1.2, -1.06, dh + .4, -.4), P.box(.02, .4, 1.2, 1.06, dh + .4, -.4)]; });
    k.mm(g, 'b_byRail', k.mat('#c9ced4', .3, .7), function () { return [P.tube([-1.2, dh + 1.3, -.9], [-1.2, dh + 1.3, .95], .012, '#fff', 4), P.tube([1.2, dh + 1.3, -.9], [1.2, dh + 1.3, .95], .012, '#fff', 4), P.tube([-1.2, dh + 1.3, .95], [1.2, dh + 1.3, .95], .012, '#fff', 4), P.cy(.02, .02, .35, -1.2, dh + .98, .95, '#fff', 5), P.cy(.02, .02, .35, 1.2, dh + .98, .95, '#fff', 5)]; });
    k.mm(g, 'b_bySofa', k.mat('#e9e2d0', .9), function () { return [P.rb(2.3, .4, .45, .06, 0, dh + .06, 1.65), P.rb(2.3, .35, .12, .05, 0, dh + .46, 1.84), P.rb(.45, .4, .8, .06, -1.05, dh + .06, 1.05), P.rb(.45, .4, .8, .06, 1.05, dh + .06, 1.05)]; });
    k.mm(g, 'b_byTable', k.wood('#5a3b26', .4), function () { return [P.cy(.35, .35, .04, 0, dh + .42, 1.05, '#fff', 18), P.cy(.04, .04, .38, 0, dh + .05, 1.05, '#fff', 6)]; });
    k.mm(g, 'b_byGlass', k.glass(), function () { return [P.cy(.03, .03, .12, -.12, dh + .46, 1.0, '#fff', 8), P.cy(.03, .03, .12, .1, dh + .46, 1.12, '#fff', 8)]; }).castShadow = false;
    noShadow(k.mm(g, 'b_byLights', k.emis('#fff4d6', '#ffd890', 1.8), function () { var a = []; for (var i = 0; i <= 10; i++) { var t = i / 10; a.push(P.sp(.03, -1.2 + t * 2.4, dh + 1.42 - Math.sin(t * PI) * .14, 1.0, '#fff', 6)); } return a; }));
    k.mm(g, 'b_byFend', k.mat('#c9a24a', .6), function () { return [P.cy(.09, .09, .4, -1.42, .1, .4, '#fff', 10), P.cy(.09, .09, .4, -1.42, .1, 1.4, '#fff', 10)]; });
    // oturanlar güvertedeki koltuklarda (koltuk üstü dh+.46)
    g.userData.seats = [[-.5, 1.55, PI, dh + .46], [.5, 1.55, PI, dh + .46], [-1.0, 1.0, PI / 2, dh + .46], [1.0, 1.0, -PI / 2, dh + .46]]; g.userData.seatH = dh + .46;
  };

  /* b_lamp 1x1: liman feneri tarzı direk lamba */
  M.b_lamp = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'b_lpPole', k.mat('#1f2a3a', .4, .6), function () { return [P.cy(.16, .2, .3, 0, 0, 0, '#fff', 12), P.cy(.05, .07, 3.0, 0, .3, 0, '#fff', 10), P.cy(.16, .12, .08, 0, 3.3, 0, '#fff', 12), P.cy(.04, .2, .18, 0, 3.6, 0, '#fff', 12)]; });
    noShadow(k.mm(g, 'b_lpGlass', k.emis('#fff4d6', '#ffd890', 1.2), function () { return [P.cy(.13, .13, .24, 0, 3.36, 0, '#fff', 12)]; }));
  };

  /* b_deck 5x3 (yürünür): tik güverte platformu (dinlenme alanı) */
  M.b_deck = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'b_dkPlanks' + W + 'x' + D, k.wood('#a8784a', .6), function () { var a = []; for (var i = 0; i < D * 6; i++) a.push(P.box(W - .1, .03, .155, 0, .012, -D / 2 + .09 + i * (D - .1) / (D * 6))); return a; }).castShadow = false;
  };

  /* ================= mahalle sahası ================= */
  /* b_dirt 3x2 (yürünür): kale ağzında aşınmış toprak */
  M.b_dirt = function (k, g, W, D, o) {
    var T = k.T, tx = k.ctex('b_dtTex', 128, 128, function (c, w, h) {
      c.clearRect(0, 0, w, h);
      for (var i = 0; i < 40; i++) { c.fillStyle = 'rgba(140,105,70,' + (.25 + Math.random() * .4).toFixed(2) + ')'; c.beginPath(); c.ellipse(w / 2 + (Math.random() - .5) * w * .6, h / 2 + (Math.random() - .5) * h * .5, 8 + Math.random() * 22, 6 + Math.random() * 14, Math.random() * PI, 0, PI * 2); c.fill(); }
    });
    var m = k.tmat('b_dtMat', function () { return new T.MeshStandardMaterial({ map: tx, transparent: true, depthWrite: false, roughness: .95 }); });
    var pl = k.add(g, new T.PlaneGeometry(W, D), '#fff', { mat: m }, 0, .012, 0); pl.rotation.x = -PI / 2; pl.castShadow = false; pl.renderOrder = 1;
  };

  /* b_pave (yürünür): eski parke taşı döşeme (çay ocağının altı) */
  M.b_pave = function (k, g, W, D, o) {
    var T = k.T, tx = k.ctex('b_pvTex', 128, 128, function (c, w, h) {
      c.fillStyle = '#a49a8a'; c.fillRect(0, 0, w, h);
      for (var y = 0; y < h; y += 16) for (var x = (y / 16) % 2 ? -8 : 0; x < w; x += 16) { c.fillStyle = 'rgba(' + (Math.random() < .5 ? '60,50,40' : '230,220,200') + ',' + (.08 + Math.random() * .14).toFixed(2) + ')'; c.fillRect(x + 1, y + 1, 14, 14); }
    }, W, D);
    slab(k, g, W, D, 0, .014, 0, k.texMat('b_pvMat' + W + 'x' + D, tx, { roughness: .9 }));
  };

  /* b_mwall 1x5: eski tuğla duvar (ön yüz +z), üzerinde renkli duvar resmi ve tebeşirle çizilmiş kale */
  M.b_mwall = function (k, g, W, D, o) {
    var T = k.T, L = D - .1;
    var tx = k.ctex('b_mwTex', 512, 128, function (c, w, h) {
      c.fillStyle = '#9a5a3e'; c.fillRect(0, 0, w, h);
      for (var y = 0; y < h; y += 12) for (var x = (y / 12) % 2 ? -12 : 0; x < w; x += 24) { c.fillStyle = 'rgba(' + (Math.random() < .5 ? '60,30,20' : '200,140,110') + ',' + (.1 + Math.random() * .15).toFixed(2) + ')'; c.fillRect(x + 1, y + 1, 22, 10); }
      c.globalAlpha = .9; ['#f2d24b', '#3a8fd6', '#e84a4a', '#4caf6a'].forEach(function (cl, i) { c.fillStyle = cl; c.beginPath(); c.ellipse(60 + i * 46, 60 + (i % 2) * 14, 34, 26, i * .4, 0, PI * 2); c.fill(); });
      c.fillStyle = '#ffffff'; c.beginPath(); c.arc(130, 62, 18, 0, PI * 2); c.fill(); c.fillStyle = '#1d1d20'; c.beginPath(); c.arc(130, 62, 6, 0, PI * 2); c.fill();
      c.globalAlpha = .85; c.strokeStyle = '#f4f4f2'; c.lineWidth = 4; c.strokeRect(300, 40, 150, 88);
      c.beginPath(); for (var i2 = 0; i2 < 6; i2++) { c.moveTo(300 + i2 * 30, 40); c.lineTo(300 + i2 * 30, 128); } c.stroke(); c.globalAlpha = 1;
    });
    var m = k.texMat('b_mwMat', tx, { roughness: .9 });
    var wall = k.add(g, new T.BoxGeometry(L, 1.9, .3), '#fff', { mat: m }, .2, .95, 0);
    wall.rotation.y = PI / 2;
    k.B(g, .36, .08, L, .2, 1.9, 0, '#7a7268', { r: .9 });
  };

  /* b_tea 2x2: çay ocağı: küçük tezgâh (semaver, bardaklar), iki tabure ve alçak masa; seats: 0 arkadaş, 1 oyuncu (karşılıklı) */
  M.b_tea = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'b_teaCounter', k.wood('#7a5234', .6), function () { return [P.box(1.7, .95, .4, 0, 0, -.75), P.box(1.8, .04, .5, 0, .95, -.73)]; });
    k.mm(g, 'b_teaAwning', k.vc(.8), function () { var a = []; for (var i = 0; i < 8; i++) a.push(P.box(.23, .03, .6, -.81 + i * .23, 2.1, -.6, i % 2 ? '#f4f4f2' : '#b02a24', [-.25, 0, 0])); a.push(P.box(.05, 2.1, .05, -.85, 0, -.92, '#5a3e2a')); a.push(P.box(.05, 2.1, .05, .85, 0, -.92, '#5a3e2a')); return a; });
    k.mm(g, 'b_teaSamovar', k.mat('#c9ced4', .25, .85), function () { return [P.cy(.12, .14, .32, -.5, .99, -.75, '#fff', 14), P.cy(.07, .1, .06, -.5, 1.31, -.75, '#fff', 12), P.cy(.06, .05, .1, -.5, 1.37, -.75, '#fff', 12)]; });
    k.mm(g, 'b_teaGlass', k.vc(.15, .1), function () { var a = []; for (var i = 0; i < 5; i++) { a.push(P.cy(.022, .018, .08, -.1 + i * .1, .99, -.68, '#b5482c', 8)); a.push(P.cy(.03, .03, .006, -.1 + i * .1, .99, -.68, '#f4f4f2', 10)); } return a; });
    k.mm(g, 'b_teaTable', k.wood('#a8784a', .6), function () { return [P.box(.5, .03, .5, 0, .5, .35), P.box(.04, .5, .04, -.2, 0, .15), P.box(.04, .5, .04, .2, 0, .15), P.box(.04, .5, .04, -.2, 0, .55), P.box(.04, .5, .04, .2, 0, .55)]; });
    k.mm(g, 'b_teaCups', k.vc(.15, .1), function () { return [P.cy(.022, .018, .08, -.1, .53, .3, '#b5482c', 8), P.cy(.022, .018, .08, .1, .53, .42, '#b5482c', 8), P.cy(.04, .04, .006, -.1, .53, .3, '#f4f4f2', 10), P.cy(.04, .04, .006, .1, .53, .42, '#f4f4f2', 10), P.box(.12, .02, .1, 0, .53, .5, '#1d1d20')]; });
    var seats = [[-.55, .35, PI / 2], [.55, .35, -PI / 2]];
    k.mm(g, 'b_teaStools', k.wood('#5a3e2a', .7), function () { var a = []; seats.forEach(function (s) { a.push(P.box(.3, .03, .3, s[0], .38, s[1])); [[-.12, -.12], [.12, -.12], [-.12, .12], [.12, .12]].forEach(function (q) { a.push(P.box(.03, .38, .03, s[0] + q[0], 0, s[1] + q[1])); }); }); return a; });
    g.userData.seats = seats; g.userData.seatH = .41;
  };

  window.PlaceModels.extend(SIZES, M);
})();
