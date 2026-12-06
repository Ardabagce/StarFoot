/* StarFoot – model pack A for visitable places: private gym, yoga studio, nutritionist, tattoo studio,
 * gaming lounge, cinema, basketball arena. Registered through PlaceModels.extend (js/places-models.js).
 * Same conventions as PlaceModels: origin = centre of the W x D footprint on the floor (y=0), local +z is the FRONT.
 * userData: seats [[x, z, face, h?]], seatH, lieH (see places-models.js header).
 * All keys (models, cached geometries, textures, materials) start with 'a_' so they never clash with other packs.
 * Plain script, no modules, no nullish-coalescing or optional-chaining operators (old Android WebViews). */
(function () {
  'use strict';
  if (typeof window === 'undefined' || !window.PlaceModels || !window.PlaceModels.extend) return;
  var PI = Math.PI;

  function rng(seed) {
    var s = (Math.abs(seed | 0) % 2147483646) + 1;
    return function () { s = s * 16807 % 2147483647; return (s - 1) / 2147483646; };
  }
  function legs4(hx, hz, fn) { [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (p) { fn(p[0] * hx, p[1] * hz); }); }
  /* textured thin panel (box), cached material */
  function panel(k, g, key, tex, w, h, d, x, y, z, extra) {
    var ex = { roughness: .7 }, n;
    if (extra) for (n in extra) ex[n] = extra[n];
    return k.B(g, w, h, d, x, y, z, '#fff', { mat: k.texMat('a_' + key + 'M', tex, ex), sharp: true });
  }
  /* glowing textured screen (box): emissive uses the same texture */
  function screen(k, g, key, tex, w, h, d, x, y, z, ei) {
    var m = panel(k, g, key, tex, w, h, d, x, y, z, { emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: ei || .85, roughness: .35 });
    m.castShadow = false; return m;
  }
  function txt(c, s, x, y, size, col, weight, font) {
    c.fillStyle = col; c.font = (weight || '800') + ' ' + size + 'px ' + (font || 'Barlow, Arial, sans-serif');
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, x, y);
  }
  /* simple padded office chair (merged), sitter faces +z, seat top ~.5 */
  function officeChair(k, g, key, x, z, face, col) {
    var P = k.P;
    var a = k.mm(g, 'a_ocF' + key, k.mat('#2b2d31', .4, .4), function () {
      var r = [P.cy(.03, .03, .4, 0, .06, 0, '#fff', 8)];
      for (var i = 0; i < 5; i++) { var t = i * PI * 2 / 5; r.push(P.box(.04, .03, .3, Math.sin(t) * .14, .04, Math.cos(t) * .14, '#fff', [0, t, 0])); r.push(P.sp(.03, Math.sin(t) * .28, .03, Math.cos(t) * .28, '#fff', 6)); }
      return r;
    });
    var b = k.mm(g, 'a_ocP' + key + col, k.mat(col, .85), function () { return [P.rb(.48, .08, .46, .03, 0, .44, 0), P.rb(.44, .5, .07, .03, 0, .56, -.22, '#fff', [-.1, 0, 0])]; });
    [a, b].forEach(function (m) { m.position.set(x, 0, z); m.rotation.y = face; });
  }
  function plantPot(P, a, x, y0, z, r, h, pot, leaf) {
    a.push(P.cy(r, r * .8, h, x, y0, z, pot, 10));
    for (var i = 0; i < 6; i++) { var t = i * 1.05; a.push(P.sp(r * .9, x + Math.sin(t) * r * .6, y0 + h + r * .7 + (i % 2) * r * .5, z + Math.cos(t) * r * .6, leaf, 7, [1, .8, 1])); }
  }

  /* wall mirror: cool grey glass with soft diagonal highlights (reads as a mirror without reflections) */
  function mirrorMat(k) {
    var t = k.ctex('a_mirrorTex', 256, 128, function (c, w, h) {
      var gr = c.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#8fa2b0'); gr.addColorStop(.5, '#b9c8d2'); gr.addColorStop(1, '#7f92a0'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(255,255,255,.28)';
      [[.18, 22], [.3, 8], [.62, 30], [.74, 10]].forEach(function (b) { c.beginPath(); c.moveTo(w * b[0], 0); c.lineTo(w * b[0] + b[1], 0); c.lineTo(w * b[0] + b[1] - h * .6, h); c.lineTo(w * b[0] - h * .6, h); c.fill(); });
    });
    return k.texMat('a_mirrorM', t, { roughness: .15, metalness: .2, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: .25 });
  }

  var SIZES = {
    a_rack: [2, 2], a_dbrack: [3, 1], a_mirror: [2, 1], a_tread: [1, 2], a_row: [1, 2], a_bag: [1, 1], a_kbell: [1, 1], a_turf: [5, 1], a_gsign: [2, 1],
    a_ymat: [1, 2], a_ymat2: [2, 2], a_cush: [1, 1], a_yprops: [2, 1], a_zen: [2, 1], a_ytea: [2, 1],
    a_ddesk: [2, 2], a_smbar: [3, 2], a_scan: [1, 1], a_dshelf: [2, 1], a_dposter: [1, 1],
    a_tchair: [1, 1], a_tcart: [1, 1], a_flash: [3, 1], a_tdesk: [2, 1],
    a_gsofa: [3, 2], a_bigtv: [3, 1], a_arcade: [1, 1], a_racer: [1, 2], a_ahockey: [2, 1], a_gwall: [2, 1],
    a_screen: [8, 1], a_crow: [4, 1], a_vip: [2, 2], a_popcorn: [2, 1], a_press: [3, 1], a_rcarpet: [3, 2], a_mposter: [1, 1],
    a_court: [18, 9], a_hoop: [1, 2], a_cside: [4, 1], a_bleach: [8, 2], a_score: [2, 1]
  };
  var M = {};

  /* ======================= GYM ======================= */
  /* a_rack 2x2: power rack with loaded barbell, plate pegs and a lifting platform (flat, no step) */
  M.a_rack = function (k, g, W, D, o) {
    var P = k.P, T = k.T;
    var pt = k.ctex('a_platTex', 128, 128, function (c, w, h) {
      c.fillStyle = '#1b1c1f'; c.fillRect(0, 0, w, h); c.fillStyle = '#9a7048'; c.fillRect(w * .25, 0, w * .5, h);
      c.fillStyle = 'rgba(0,0,0,.28)'; for (var i = 0; i <= 4; i++) c.fillRect(w * .25 + i * w * .125 - 1, 0, 1.5, h);
      c.fillStyle = 'rgba(255,255,255,.05)'; for (i = 0; i < 300; i++) c.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    });
    var pl = new T.Mesh(new T.PlaneGeometry(1.9, 1.9), k.texMat('a_platM', pt, { roughness: .8 }));
    pl.rotation.x = -PI / 2; pl.position.y = .009; pl.receiveShadow = true; g.add(pl);
    k.mm(g, 'a_rkFrame', k.mat('#26282c', .45, .5), function () {
      var a = [];
      legs4(.62, .5, function (x, z) { a.push(P.box(.07, 2.25, .07, x, 0, z)); });
      [-.62, .62].forEach(function (x) { a.push(P.box(.07, .07, 1.07, x, 2.2, 0)); a.push(P.box(.08, .05, 1.1, x, 0, 0)); });
      [-.5, .5].forEach(function (z) { a.push(P.box(1.31, .07, .07, 0, 2.2, z)); });
      a.push(P.box(1.31, .05, .07, 0, 0, -.5));
      [-.62, .62].forEach(function (x) { for (var i = 0; i < 14; i++) a.push(P.box(.075, .012, .075, x, .35 + i * .12, .5)); });
      return a;
    });
    k.mm(g, 'a_rkHook', k.mat('#c8322b', .5, .3), function () { return [P.box(.06, .1, .12, -.62, 1.3, .44), P.box(.06, .1, .12, .62, 1.3, .44), P.box(.06, .06, .3, -.62, .7, .3), P.box(.06, .06, .3, .62, .7, .3)]; });
    k.mm(g, 'a_rkBar', k.mat('#c0c4ca', .25, .85), function () {
      return [P.tube([-.98, 1.42, .44], [.98, 1.42, .44], .016, '#fff', 8), P.tube([-.82, .5, -.62], [-.82, .5, -.3], .025, '#fff', 8), P.tube([.82, .5, -.62], [.82, .5, -.3], .025, '#fff', 8)];
    });
    k.mm(g, 'a_rkPlates', k.vc(.55, .1), function () {
      var a = [], cols = ['#c8322b', '#2e6fd0', '#e8c23a'];
      [-1, 1].forEach(function (s) {
        [[.74, .22, '#c8322b'], [.8, .2, '#2e6fd0'], [.85, .16, '#e8c23a']].forEach(function (p) { a.push(P.cy(p[1], p[1], .045, s * p[0], 1.42 - .0225, .44, p[2], 16, [0, 0, PI / 2])); });
        for (var i = 0; i < 3; i++) a.push(P.cy(.22 - i * .03, .22 - i * .03, .045, s * .82, .5 - .0225, -.36 - i * .07, cols[i], 16, [PI / 2, 0, 0]));
      });
      return a;
    });
    k.mm(g, 'a_rkPad', k.mat('#1d1d20', .9), function () { return [P.rb(.5, .06, .3, .02, 0, 2.27, -.5)]; });
    g.userData.seats = [[0, -.12, 0]]; g.userData.seatH = .45;
  };

  /* a_dbrack 3x1: two-tier dumbbell rack, full wall mirror behind */
  M.a_dbrack = function (k, g, W, D, o) {
    var P = k.P;
    var mir = mirrorMat(k);
    k.B(g, 2.8, 1.7, .02, 0, .95, -.43, '#fff', { mat: mir, sharp: true });
    k.mm(g, 'a_dbMirF', k.mat('#1d1f24', .5, .4), function () { return [P.box(2.86, .04, .04, 0, .93, -.42), P.box(2.86, .04, .04, 0, 2.65, -.42), P.box(.04, 1.76, .04, -1.42, .93, -.42), P.box(.04, 1.76, .04, 1.42, .93, -.42)]; });
    k.mm(g, 'a_dbFrame', k.mat('#2b2d31', .45, .5), function () {
      var a = [];
      [-1.3, 0, 1.3].forEach(function (x) { a.push(P.box(.06, .72, .06, x, 0, -.18)); a.push(P.box(.06, .38, .06, x, 0, .2)); a.push(P.box(.06, .06, .5, x, 0, 0)); });
      a.push(P.box(2.7, .04, .36, 0, .34, .14, '#fff', [.25, 0, 0])); a.push(P.box(2.7, .04, .3, 0, .7, -.14, '#fff', [.25, 0, 0]));
      return a;
    });
    k.mm(g, 'a_dbBells', k.vc(.5, .3), function () {
      var a = [];
      for (var t = 0; t < 2; t++) for (var i = 0; i < 10; i++) {
        var x = -1.2 + i * .267, sz = .045 + (i + t * 10) * .0022, y = t ? .76 : .4, z = t ? -.12 : .15, c = '#1f2023';
        a.push(P.cy(sz, sz, .07, x, y + sz - .035, z - .1, c, 6, [PI / 2, 0, 0])); a.push(P.cy(sz, sz, .07, x, y + sz - .035, z + .1, c, 6, [PI / 2, 0, 0]));
        a.push(P.cy(.014, .014, .14, x, y + sz - .07, z, '#c0c4ca', 6, [PI / 2, 0, 0]));
      }
      return a;
    });
  };

  /* a_mirror 2x1: wall mirror with a motivational sign above and a plyo box */
  M.a_mirror = function (k, g, W, D, o) {
    var P = k.P;
    var mir = mirrorMat(k);
    k.B(g, 1.7, 1.55, .02, 0, .3, -.43, '#fff', { mat: mir, sharp: true });
    k.mm(g, 'a_mrF', k.mat('#1d1f24', .5, .4), function () { return [P.box(1.76, .04, .04, 0, .28, -.42), P.box(1.76, .04, .04, 0, 1.85, -.42), P.box(.04, 1.6, .04, -.86, .28, -.42), P.box(.04, 1.6, .04, .86, .28, -.42)]; });
    var t = k.ctex('a_gymSign', 512, 96, function (c, w, h) { c.fillStyle = '#1d1f24'; c.fillRect(0, 0, w, h); c.fillStyle = '#e8743b'; c.fillRect(0, h - 8, w, 8); txt(c, 'GÜÇ · DİSİPLİN · SABIR', w / 2, h / 2 - 2, 44, '#f4f4f2'); });
    panel(k, g, 'gymSign', t, 1.7, .32, .03, 0, 2.0, -.43);
    k.mm(g, 'a_mrBox', k.wood('#a8754b', .6), function () { return [P.rb(.5, .45, .4, .03, .55, 0, .15)]; });
  };

  /* a_tread 1x2: low-deck treadmill, console at -z; runner faces the console */
  M.a_tread = function (k, g, W, D, o) {
    var P = k.P, acc = o.col || '#e8743b';
    k.mm(g, 'a_tdBody', k.mat('#2b2d31', .5, .3), function () {
      return [P.box(.76, .022, 1.62, 0, 0, .08), P.box(.1, .05, 1.5, -.33, 0, .14), P.box(.1, .05, 1.5, .33, 0, .14), P.rb(.78, .17, .32, .04, 0, 0, -.74)];
    });
    k.B(g, .5, .012, 1.4, 0, .022, .16, '#0e0e10', { r: .95, sharp: true });
    k.mm(g, 'a_tdAcc' + acc, k.mat(acc, .45, .3), function () { return [P.box(.03, .052, 1.5, -.385, 0, .14), P.box(.03, .052, 1.5, .385, 0, .14), P.box(.6, .03, .01, 0, .1, -.575)]; });
    k.mm(g, 'a_tdPost', k.mat('#5c6068', .3, .7), function () {
      var a = [];
      [-1, 1].forEach(function (s) { a.push(P.tube([s * .33, .15, -.78], [s * .33, 1.22, -.58], .026, '#fff', 8)); a.push(P.tube([s * .33, 1.02, -.6], [s * .33, 1.02, -.22], .02, '#fff', 8)); });
      return a;
    });
    var con = k.B(g, .7, .26, .08, 0, 1.08, -.55, '#2b2d31', { r: .4 }); con.rotation.x = -.5;
    var scr = k.B(g, .34, .14, .006, 0, 1.16, -.505, '#000', { mat: k.emis('#06202a', '#3fd2c7', .9), sharp: true }); scr.rotation.x = -.5; scr.castShadow = false;
    g.userData.seats = [[0, .2, PI]]; g.userData.seatH = .45;
  };

  /* a_row 1x2: rowing machine, flywheel at -z; rower faces the flywheel */
  M.a_row = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'a_rwFrame', k.vc(.5, .3), function () {
      return [P.box(.09, .06, 1.5, 0, .19, .06, '#c0c4ca'), P.box(.5, .19, .07, 0, 0, .78, '#2b2d31'), P.box(.07, .2, .07, 0, 0, -.6, '#2b2d31'), P.box(.5, .05, .1, 0, 0, -.62, '#2b2d31'),
        P.box(.12, .02, .26, -.11, .13, -.3, '#1d1d20', [-.8, 0, 0]), P.box(.12, .02, .26, .11, .13, -.3, '#1d1d20', [-.8, 0, 0]),
        P.box(.06, .2, .06, 0, .06, -.32, '#2b2d31'), P.box(.04, .1, .1, -.11, .04, -.3, '#2b2d31'), P.box(.04, .1, .1, .11, .04, -.3, '#2b2d31')];
    });
    k.rc(g, .25, .25, .16, 0, .32, -.74, '#1d1f24', { r: .4, m: .3, seg: 20 }, 0, 0, PI / 2);
    k.rc(g, .2, .2, .17, 0, .32, -.74, '#2e6fd0', { r: .4, m: .2, seg: 20 }, 0, 0, PI / 2);
    k.mm(g, 'a_rwTop', k.vc(.6, .2), function () {
      return [P.rb(.3, .06, .3, .02, 0, .25, .28, '#1d1d20'), P.box(.04, .04, .04, 0, .5, -.6, '#2b2d31'), P.box(.06, .48, .06, 0, .3, -.66, '#2b2d31'),
        P.box(.24, .16, .03, 0, .78, -.66, '#1d1d20', [-.3, 0, 0]), P.box(.46, .03, .03, 0, .45, -.48, '#1d1d20'), P.box(.012, .012, .12, 0, .45, -.56, '#3a3a3e')];
    });
    var s = k.B(g, .18, .1, .006, 0, .82, -.64, '#000', { mat: k.emis('#06202a', '#7fb6ff', .8), sharp: true }); s.rotation.x = -.3; s.castShadow = false;
    g.userData.seats = [[0, .32, PI]]; g.userData.seatH = .36;
  };

  /* a_bag 1x1: heavy punching bag on a floor stand (post at the back) */
  M.a_bag = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'a_bgStand', k.mat('#26282c', .45, .5), function () {
      return [P.box(.6, .04, .6, 0, 0, -.1), P.box(.08, 2.4, .08, 0, 0, -.4), P.box(.06, .06, .5, 0, 2.34, -.17), P.box(.3, .3, .03, 0, .1, -.4, '#fff', [0, 0, 0])];
    });
    k.mm(g, 'a_bgPlates', k.mat('#1d1d20', .6), function () { return [P.cy(.2, .2, .05, -.2, .04, -.3, '#fff', 14), P.cy(.2, .2, .05, .2, .04, -.3, '#fff', 14), P.cy(.17, .17, .05, .2, .09, -.3, '#fff', 14)]; });
    k.mm(g, 'a_bgChain', k.mat('#c0c4ca', .3, .8), function () { return [P.tube([0, 2.34, .06], [0, 1.78, .06], .008, '#fff', 6), P.tube([-.08, 1.62, .06], [0, 1.78, .06], .006, '#fff', 5), P.tube([.08, 1.62, .06], [0, 1.78, .06], .006, '#fff', 5)]; });
    var col = o.col || '#a8262b';
    k.mm(g, 'a_bgBag' + col, k.mat(col, .55), function () { return [P.cy(.17, .17, 1.0, 0, .62, .06, '#fff', 16), P.sp(.17, 0, .62, .06, '#fff', 14, [1, .35, 1]), P.sp(.17, 0, 1.62, .06, '#fff', 14, [1, .2, 1])]; });
    k.mm(g, 'a_bgBand', k.mat('#1d1d20', .6), function () { return [P.cy(.175, .175, .06, 0, .9, .06, '#fff', 16), P.cy(.175, .175, .06, 0, 1.36, .06, '#fff', 16)]; });
  };

  /* a_kbell 1x1: kettlebell rack */
  M.a_kbell = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'a_kbRack', k.mat('#2b2d31', .45, .5), function () { return [P.box(.05, .7, .4, -.4, 0, -.1), P.box(.05, .7, .4, .4, 0, -.1), P.box(.85, .03, .4, 0, .3, -.1), P.box(.85, .03, .4, 0, .66, -.1), P.box(.85, .03, .4, 0, .03, -.1)]; });
    k.mm(g, 'a_kbBells', k.vc(.5, .2), function () {
      var a = [], cols = ['#1d1d20', '#c8322b', '#2e6fd0', '#e8c23a'];
      [[.06, .33], [.69, .33]].forEach(function (row, j) {
        for (var i = 0; i < 3; i++) { var x = -.26 + i * .26, r = .085 - j * .015 + i * .008, c = cols[(i + j) % 4]; a.push(P.sp(r, x, row[0] + r * .9, -.1, c, 10, [1, .92, 1])); a.push(P.tor(r * .55, .016, x, row[0] + r * 1.85, -.1, c, [0, 0, 0], PI, 10)); }
      });
      return a;
    });
  };

  /* a_turf 5x1: walkable artificial-turf sprint lane with lines */
  M.a_turf = function (k, g, W, D, o) {
    var t = k.ctex('a_turfTex', 512, 104, function (c, w, h) {
      c.fillStyle = '#3f8f3a'; c.fillRect(0, 0, w, h);
      for (var i = 0; i < 2500; i++) { c.fillStyle = 'rgba(' + (Math.random() < .5 ? '20,60,15' : '160,220,120') + ',' + (Math.random() * .15).toFixed(3) + ')'; c.fillRect(Math.random() * w, Math.random() * h, 1.5, 2.5); }
      c.fillStyle = 'rgba(255,255,255,.85)'; c.fillRect(0, 4, w, 3); c.fillRect(0, h - 7, w, 3);
      for (i = 1; i < 5; i++) c.fillRect(i * w / 5, 4, 3, h - 8);
    });
    k.B(g, 4.9, .01, .94, 0, 0, 0, '#fff', { mat: k.texMat('a_turfM', t, { roughness: .95 }), sharp: true }).castShadow = false;
  };

  /* a_gsign 2x1: gym wall graphics + water station */
  M.a_gsign = function (k, g, W, D, o) {
    var P = k.P;
    var t = k.ctex('a_gymWall', 512, 256, function (c, w, h) {
      c.fillStyle = '#1d1f24'; c.fillRect(0, 0, w, h); c.fillStyle = '#e8743b';
      c.beginPath(); c.moveTo(0, h); c.lineTo(w * .35, 0); c.lineTo(w * .5, 0); c.lineTo(w * .15, h); c.fill();
      txt(c, 'BUGÜN', w * .66, h * .34, 58, '#f4f4f2'); txt(c, 'DAHA İYİ', w * .66, h * .64, 58, '#e8743b');
    });
    panel(k, g, 'gymWallP', t, 1.8, .9, .03, 0, 1.2, -.43);
    k.mm(g, 'a_gsBench', k.vc(.6, .2), function () {
      return [P.box(1.4, .06, .36, 0, .42, -.15, '#1d1d20'), P.box(.06, .42, .3, -.62, 0, -.15, '#2b2d31'), P.box(.06, .42, .3, .62, 0, -.15, '#2b2d31'),
        P.cy(.035, .035, .2, -.3, .48, -.15, '#2e6fd0', 10), P.cy(.035, .035, .2, -.2, .48, -.12, '#e8743b', 10), P.rb(.3, .05, .2, .02, .35, .48, -.15, '#f4f4f2')];
    });
  };

  /* ======================= YOGA ======================= */
  function matTex(k, col) {
    return k.ctex('a_matTex' + col, 64, 128, function (c, w, h) {
      c.fillStyle = col; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(255,255,255,.18)'; c.fillRect(0, 10, w, 2); c.fillRect(0, h - 12, w, 2);
      for (var i = 0; i < 400; i++) { c.fillStyle = 'rgba(0,0,0,' + (Math.random() * .06).toFixed(3) + ')'; c.fillRect(Math.random() * w, Math.random() * h, 1, 1); }
    });
  }
  /* a_ymat 1x2: thick exercise mat (col), block and bottle beside; lie: head toward -z */
  M.a_ymat = function (k, g, W, D, o) {
    var P = k.P, col = o.col || '#7a6ab8';
    k.B(g, .64, .045, 1.76, 0, 0, 0, '#fff', { mat: k.texMat('a_matM' + col, matTex(k, col), { roughness: .9 }), rd: .02 });
    k.mm(g, 'a_ymAcc', k.vc(.7), function () { return [P.rb(.1, .08, .2, .02, .4, 0, -.72, '#d9c8e8'), P.cy(.03, .03, .2, .41, 0, -.45, '#7fb3bf', 8), P.cy(.018, .018, .03, .41, .2, -.45, '#f4f4f2', 8)]; });
    g.userData.seats = [[0, .02, 0]]; g.userData.lieH = .06;
  };
  /* a_ymat2 2x2: two mats side by side for a couple session */
  M.a_ymat2 = function (k, g, W, D, o) {
    var P = k.P, c1 = '#d97a8a', c2 = '#6aa8b8';
    k.B(g, .64, .045, 1.76, -.45, 0, 0, '#fff', { mat: k.texMat('a_matM' + c1, matTex(k, c1), { roughness: .9 }), rd: .02 });
    k.B(g, .64, .045, 1.76, .45, 0, 0, '#fff', { mat: k.texMat('a_matM' + c2, matTex(k, c2), { roughness: .9 }), rd: .02 });
    k.mm(g, 'a_ym2Acc', k.vc(.8), function () { return [P.tube([-.15, .05, -.95], [.15, .05, -.95], .045, '#f4efe4', 10), P.rb(.1, .08, .2, .02, .9, 0, -.7, '#e8d9c4')]; });
    g.userData.seats = [[-.45, .02, 0], [.45, .02, 0]]; g.userData.lieH = .06;
  };
  /* a_cush 1x1: meditation cushion on a flat mat, candle and singing bowl; sitter faces +z */
  M.a_cush = function (k, g, W, D, o) {
    var P = k.P, col = o.col || '#6a4a8a';
    k.mm(g, 'a_csMat', k.mat('#3a3a4a', .95), function () { return [P.rb(.7, .04, .72, .02, 0, 0, 0)]; });
    k.mm(g, 'a_csZafu' + col, k.mat(col, .95), function () { return [P.cy(.2, .21, .14, 0, .04, -.08, '#fff', 18)]; });
    k.mm(g, 'a_csDeco', k.vc(.5, .2), function () {
      return [P.cy(.05, .05, .08, -.28, .04, -.28, '#f4efe4', 10), P.cy(.07, .045, .06, .28, .04, -.28, '#b08a3a', 14), P.cy(.08, .08, .015, .28, .04, -.28, '#5a4a3a', 14)];
    });
    k.mm(g, 'a_csFlame', k.flame(), function () { return [P.sp(.012, -.28, .14, -.28, '#fff', 6, [1, 2, 1])]; }).castShadow = false;
    g.userData.seats = [[0, -.06, 0]]; g.userData.seatH = .19;
  };
  /* a_yprops 2x1: shelf with rolled mats, blocks, straps and bolsters */
  M.a_yprops = function (k, g, W, D, o) {
    var P = k.P, z0 = -.42;
    k.mm(g, 'a_ypCase', k.wood('#c9a77c', .6), function () {
      var a = [P.box(.04, 1.4, .36, -.86, 0, z0 + .18), P.box(.04, 1.4, .36, .86, 0, z0 + .18), P.box(.04, 1.4, .36, 0, 0, z0 + .18)];
      [.04, .7, 1.36].forEach(function (y) { a.push(P.box(1.76, .04, .36, 0, y, z0 + .18)); });
      return a;
    });
    k.mm(g, 'a_ypItems', k.vc(.85), function () {
      var a = [], cols = ['#7a6ab8', '#d97a8a', '#6aa8b8', '#8ab86a', '#e8b84a'];
      for (var i = 0; i < 5; i++) a.push(P.cy(.065, .065, .56, -.72 + i * .145, .08, z0 + .2, cols[i], 12));
      for (i = 0; i < 3; i++) a.push(P.rb(.22, .1, .14, .02, .2 + i * .24, .74, z0 + .2, '#d9c8e8'));
      for (i = 0; i < 2; i++) a.push(P.rb(.22, .1, .14, .02, .3 + i * .24, .84, z0 + .2, '#c9b8d8'));
      a.push(P.tube([.12, 1.48, z0 + .2], [.8, 1.48, z0 + .2], .1, '#6a4a8a', 14));
      a.push(P.tube([-.8, 1.48, z0 + .2], [-.12, 1.48, z0 + .2], .1, '#4a6a5a', 14));
      for (i = 0; i < 3; i++) a.push(P.tor(.07, .015, -.6 + i * .2, .8, z0 + .2, ['#e8b84a', '#6aa8b8', '#d97a8a'][i], [PI / 2, 0, 0], PI * 2, 12));
      return a;
    });
  };
  /* a_zen 2x1: low console with candles, stones and plants, painted circle art above */
  M.a_zen = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'a_znTable', k.wood('#6b4a30', .55), function () { return [P.box(1.6, .06, .4, 0, .38, -.2), P.box(.06, .38, .36, -.74, 0, -.2), P.box(.06, .38, .36, .74, 0, -.2)]; });
    var t = k.ctex('a_ensoTex', 256, 256, function (c, w, h) {
      c.fillStyle = '#f4efe4'; c.fillRect(0, 0, w, h); c.strokeStyle = '#2b2b30'; c.lineCap = 'round';
      for (var i = 0; i < 26; i++) { c.lineWidth = 14 + Math.sin(i * .4) * 5; c.beginPath(); c.arc(w / 2, h / 2, 78, -PI * .4 + i * .2, -PI * .4 + (i + 1) * .2); c.stroke(); }
    });
    panel(k, g, 'ensoP', t, .8, .8, .03, 0, 1.15, -.43);
    k.mm(g, 'a_znFrame', k.wood('#6b4a30', .55), function () { return [P.box(.86, .03, .04, 0, 1.13, -.42), P.box(.86, .03, .04, 0, 1.95, -.42), P.box(.03, .86, .04, -.43, 1.12, -.42), P.box(.03, .86, .04, .43, 1.12, -.42)]; });
    k.mm(g, 'a_znDeco', k.vc(.6, .1), function () {
      var a = [P.cy(.05, .05, .12, -.55, .44, -.2, '#f4efe4', 10), P.cy(.05, .05, .18, -.42, .44, -.15, '#f4efe4', 10), P.cy(.05, .05, .08, -.3, .44, -.25, '#f4efe4', 10),
        P.sp(.06, .05, .48, -.2, '#5a5a5e', 8, [1.4, .5, 1.1]), P.sp(.045, .1, .53, -.2, '#7a7a7e', 8, [1.3, .5, 1.1]), P.sp(.03, .13, .57, -.2, '#9a9a9e', 8, [1.2, .5, 1])];
      plantPot(P, a, .55, .44, -.2, .1, .14, '#e9e2d6', '#3f7a3a');
      return a;
    });
    k.mm(g, 'a_znFlame', k.flame(), function () { return [P.sp(.012, -.55, .6, -.2, '#fff', 6, [1, 2, 1]), P.sp(.012, -.42, .66, -.15, '#fff', 6, [1, 2, 1]), P.sp(.012, -.3, .56, -.25, '#fff', 6, [1, 2, 1])]; }).castShadow = false;
  };
  /* a_ytea 2x1: herbal tea counter with teapot and cups */
  M.a_ytea = function (k, g, W, D, o) {
    var P = k.P, ty = .95;
    k.mm(g, 'a_ytBody', k.wood('#c9a77c', .6), function () { return [P.box(1.7, ty - .05, .5, 0, 0, -.12)]; });
    k.B(g, 1.76, .05, .56, 0, ty - .05, -.12, '#efe9dc', { r: .4 });
    k.mm(g, 'a_ytItems', k.vc(.4, .1), function () {
      var a = [P.sp(.1, -.45, ty + .08, -.15, '#e9e2d6', 12, [1, .8, 1]), P.tube([-.36, ty + .08, -.15], [-.28, ty + .14, -.15], .015, '#e9e2d6', 6), P.cy(.03, .03, .03, -.45, ty + .16, -.15, '#c9a77c', 8)];
      for (var i = 0; i < 4; i++) a.push(P.cy(.035, .03, .07, -.1 + i * .12, ty, -.05, '#f4efe4', 10));
      for (i = 0; i < 3; i++) a.push(P.cy(.06, .06, .18, .35 + i * .14, ty, -.28, ['#b08a3a', '#6a8a4a', '#8a4a3a'][i], 10));
      a.push(P.box(.3, .02, .2, .55, ty, .02, '#6b4a30'));
      return a;
    });
    var t = k.ctex('a_teaSign', 256, 128, function (c, w, h) { c.fillStyle = '#4a6a5a'; c.fillRect(0, 0, w, h); txt(c, 'BİTKİ ÇAYI', w / 2, h * .4, 36, '#f4efe4', '700', 'Georgia, serif'); txt(c, 'nane · ıhlamur · zencefil', w / 2, h * .72, 20, '#e9e2d6', '400', 'Georgia, serif'); });
    panel(k, g, 'teaSignP', t, .8, .4, .03, 0, 1.5, -.43);
  };

  /* ======================= NUTRITIONIST ======================= */
  /* a_ddesk 2x2: consultation desk (back half) with nutritionist chair behind, two client chairs in front (facing -z) */
  M.a_ddesk = function (k, g, W, D, o) {
    var P = k.P, ty = .76;
    k.mm(g, 'a_ddDesk', k.vc(.5, .1), function () {
      return [P.box(1.7, .05, .74, 0, ty - .05, -.32, '#f4f4f0'), P.box(.05, ty - .05, .7, -.82, 0, -.32, '#d9dde2'), P.box(.05, ty - .05, .7, .82, 0, -.32, '#d9dde2'), P.box(1.7, .05, .02, 0, ty - .05, .06, '#7cc35a'), P.box(1.6, .3, .03, 0, .4, -.64, '#d9dde2')];
    });
    k.mm(g, 'a_ddItems', k.vc(.5, .1), function () {
      return [P.box(.34, .015, .24, -.35, ty, -.45, '#2b2b2e'), P.box(.32, .22, .01, -.35, ty + .015, -.56, '#3a3d42', [-.2, 0, 0]),
        P.cy(.15, .15, .015, .2, ty, -.25, '#f4f4f2', 20), P.cy(.07, .07, .02, .15, ty + .015, -.3, '#8ac35a', 10), P.cy(.06, .06, .02, .26, ty + .015, -.3, '#e8a04a', 10), P.cy(.06, .06, .02, .2, ty + .015, -.18, '#c8604a', 10),
        P.sp(.04, .55, ty + .04, -.5, '#c8322b', 10), P.sp(.04, .62, ty + .04, -.45, '#8ac35a', 10), P.box(.22, .01, .3, -.05, ty, -.12, '#f4f4f0', [0, .2, 0]), P.cy(.04, .04, .1, .7, ty, -.2, '#f4f4f0', 10)];
    });
    officeChair(k, g, 'diet', 0, -.82, 0, '#4a6a3a');
    officeChair(k, g, 'dietc', -.42, .42, PI, '#d9dde2');
    officeChair(k, g, 'dietc', .42, .42, PI, '#d9dde2');
    g.userData.seats = [[0, -.82, 0], [-.42, .42, PI], [.42, .42, PI]]; g.userData.seatH = .5;
  };
  /* a_smbar 3x2: smoothie bar — menu + fridge at the back, staff lane, counter with blenders, stools at the front (facing -z) */
  M.a_smbar = function (k, g, W, D, o) {
    var P = k.P, ty = 1.02;
    var t = k.ctex('a_smMenu', 512, 160, function (c, w, h) {
      c.fillStyle = '#2f4a2a'; c.fillRect(0, 0, w, h); txt(c, 'SMOOTHIE BAR', w / 2, 34, 40, '#f4f4ea');
      ['Yeşil detoks', 'Muz · yulaf', 'Protein kakao', 'Orman meyvesi'].forEach(function (s, i) { txt(c, s, (i % 2 ? .73 : .27) * w, 86 + Math.floor(i / 2) * 42, 26, i % 2 ? '#f2d24b' : '#bfe39a', '600'); });
    });
    panel(k, g, 'smMenuP', t, 1.9, .6, .03, -.35, 1.65, -.93);
    k.mm(g, 'a_smFridge', k.vc(.35, .3), function () {
      return [P.box(.8, 1.5, .03, 1.0, 0, -.935, '#d9dde2'), P.box(.04, 1.5, .3, .62, 0, -.8, '#d9dde2'), P.box(.04, 1.5, .3, 1.38, 0, -.8, '#d9dde2'), P.box(.8, .08, .3, 1.0, 1.42, -.8, '#d9dde2'),
        P.box(.8, .14, .3, 1.0, 0, -.8, '#d9dde2'), P.box(.72, .02, .26, 1.0, .58, -.8, '#f4f4f0'), P.box(.72, .02, .26, 1.0, 1.0, -.8, '#f4f4f0')];
    });
    k.mm(g, 'a_smBottles', k.vc(.4), function () {
      var a = [], cols = ['#8ac35a', '#f2a03a', '#c8322b', '#f2d24b', '#9b6bff'];
      for (var r = 0; r < 3; r++) for (var i = 0; i < 5; i++) a.push(P.cy(.035, .035, .2, .76 + i * .12, [.14, .6, 1.02][r], -.8, cols[(i + r) % 5], 8));
      return a;
    });
    var fg = k.B(g, .72, 1.28, .01, 1.0, .14, -.645, '#fff', { mat: k.glass(), sharp: true }); fg.castShadow = false; fg.renderOrder = 2;
    var fl = k.B(g, .7, .02, .02, 1.0, 1.38, -.68, '#000', { mat: k.emis('#ffffff', '#e8f6ff', 1.2), sharp: true }); fl.castShadow = false;
    k.mm(g, 'a_smBack', k.wood('#8a6446', .6), function () { return [P.box(1.7, .9, .3, -.55, 0, -.8), P.box(1.72, .04, .32, -.55, .9, -.8)]; });
    k.mm(g, 'a_smCounter', k.vc(.6, .1), function () { return [P.box(2.7, ty - .05, .5, 0, 0, -.05, '#f4f4f0'), P.box(2.72, .08, .02, 0, .3, .205, '#7cc35a'), P.box(2.8, .05, .58, 0, ty - .05, -.05, '#d9cdb4')]; });
    k.mm(g, 'a_smBlend', k.vc(.3, .2), function () {
      var a = [];
      [[-.9, '#8ac35a'], [-.6, '#e86a8a'], [.6, '#f2d24b']].forEach(function (b) { a.push(P.box(.16, .12, .16, b[0], ty, -.2, '#2b2b2e')); a.push(P.cy(.065, .055, .22, b[0], ty + .12, -.2, b[1], 10)); a.push(P.cy(.07, .07, .03, b[0], ty + .34, -.2, '#1d1d20', 10)); });
      a.push(P.cy(.16, .1, .1, .05, ty, -.15, '#e9e2d6', 14)); a.push(P.sp(.05, 0, ty + .1, -.15, '#f2d24b', 8, [1.6, .7, .7])); a.push(P.sp(.045, .08, ty + .1, -.12, '#c8322b', 8)); a.push(P.sp(.045, .1, ty + .1, -.2, '#8ac35a', 8));
      for (var i = 0; i < 3; i++) a.push(P.cy(.04, .03, .14, -.25 + i * .1, ty, .08, '#f4f4f0', 8));
      return a;
    });
    k.mm(g, 'a_smStools', k.vc(.5, .4), function () {
      var a = [];
      [-.95, 0, .95].forEach(function (x) { a.push(P.cy(.18, .18, .05, x, .72, .55, '#4a6a3a', 16)); a.push(P.cy(.025, .025, .72, x, 0, .55, '#9aa0a8', 8)); a.push(P.cy(.17, .19, .02, x, 0, .55, '#9aa0a8', 14)); a.push(P.tor(.14, .012, x, .3, .55, '#9aa0a8', [PI / 2, 0, 0], PI * 2, 14)); });
      return a;
    });
    g.userData.seats = [[-.95, .55, PI], [0, .55, PI], [.95, .55, PI]]; g.userData.seatH = .77;
  };
  /* a_scan 1x1: body composition analyser (stand-on plate + column with screen) */
  M.a_scan = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'a_scBody', k.vc(.35, .3), function () {
      return [P.rb(.46, .05, .5, .02, 0, 0, .05, '#e9ecef'), P.box(.12, .012, .16, -.1, .05, .1, '#9aa0a8'), P.box(.12, .012, .16, .1, .05, .1, '#9aa0a8'),
        P.rb(.16, 1.0, .12, .03, 0, 0, -.28, '#e9ecef'), P.rb(.34, .26, .08, .02, 0, 1.0, -.24, '#d9dde2', [-.35, 0, 0]),
        P.tube([-.08, .95, -.22], [-.26, .9, -.05], .018, '#9aa0a8', 8), P.tube([.08, .95, -.22], [.26, .9, -.05], .018, '#9aa0a8', 8)];
    });
    var t = k.ctex('a_scScreen', 128, 96, function (c, w, h) {
      c.fillStyle = '#07202a'; c.fillRect(0, 0, w, h); c.fillStyle = '#3fd2c7';
      [[.62, '#3fd2c7'], [.48, '#f2d24b'], [.3, '#e86a6a']].forEach(function (b, i) { c.fillStyle = b[1]; c.fillRect(14, 22 + i * 24, (w - 28) * b[0], 12); });
    });
    var s = screen(k, g, 'scScreenP', t, .26, .18, .006, 0, 1.04, -.19, .9); s.rotation.x = -.35;
  };
  /* a_dshelf 2x1: healthy pantry shelf (jars, grains, fruit) */
  M.a_dshelf = function (k, g, W, D, o) {
    var P = k.P, z0 = -.42;
    k.mm(g, 'a_dsCase', k.vc(.6), function () {
      var a = [P.box(.04, 1.8, .36, -.86, 0, z0 + .18, '#f4f4f0'), P.box(.04, 1.8, .36, .86, 0, z0 + .18, '#f4f4f0'), P.box(1.76, 1.8, .02, 0, 0, z0, '#e4ead8')];
      [.04, .5, .96, 1.42, 1.78].forEach(function (y) { a.push(P.box(1.76, .03, .36, 0, y, z0 + .18, '#f4f4f0')); });
      return a;
    });
    k.mm(g, 'a_dsItems', k.vc(.5, .05), function () {
      var a = [], r = rng(61), cols = ['#e8a04a', '#c8604a', '#8ac35a', '#f2d24b', '#a86a3a', '#e9e2d6'];
      [.07, .53, .99, 1.45].forEach(function (y, j) {
        for (var i = 0; i < 6; i++) {
          var x = -.72 + i * .29, c = cols[(i + j * 2) % 6];
          if ((i + j) % 3 === 0) { a.push(P.cy(.07, .07, .2, x, y, z0 + .2, '#dfe6ea', 10)); a.push(P.cy(.06, .06, .12, x, y + .01, z0 + .2, c, 10)); a.push(P.cy(.072, .072, .03, x, y + .2, z0 + .2, '#8a6446', 10)); }
          else if ((i + j) % 3 === 1) { for (var q = 0; q < 4; q++) a.push(P.sp(.04, x + (r() - .5) * .12, y + .05 + (q > 2 ? .05 : 0), z0 + .18 + (r() - .5) * .12, c, 8)); a.push(P.cy(.12, .09, .05, x, y, z0 + .18, '#b08a5a', 12)); }
          else a.push(P.box(.16, .24, .1, x, y, z0 + .2, c));
        }
      });
      return a;
    });
  };
  /* a_dposter 1x1: wall poster (balanced plate) above a small stand with a weighing scale */
  M.a_dposter = function (k, g, W, D, o) {
    var P = k.P;
    var t = k.ctex('a_plateTex', 256, 320, function (c, w, h) {
      c.fillStyle = '#f4f7ee'; c.fillRect(0, 0, w, h); txt(c, 'DENGELİ TABAK', w / 2, 34, 26, '#2f4a2a');
      var cx = w / 2, cy = 175, R = 90, parts = [[.5, '#8ac35a', 'Sebze'], [.25, '#e8a04a', 'Tahıl'], [.25, '#c8604a', 'Protein']], a0 = -PI / 2;
      parts.forEach(function (p) { c.fillStyle = p[1]; c.beginPath(); c.moveTo(cx, cy); c.arc(cx, cy, R, a0, a0 + p[0] * PI * 2); c.fill(); var am = a0 + p[0] * PI; txt(c, p[2], cx + Math.cos(am) * R * .55, cy + Math.sin(am) * R * .55, 18, '#ffffff', '700'); a0 += p[0] * PI * 2; });
      c.strokeStyle = '#ffffff'; c.lineWidth = 6; c.beginPath(); c.arc(cx, cy, R, 0, PI * 2); c.stroke();
      txt(c, 'Su · Uyku · Hareket', w / 2, h - 26, 20, '#2f4a2a', '600');
    });
    panel(k, g, 'plateP', t, .64, .8, .03, 0, 1.2, -.43);
    k.mm(g, 'a_dpStand', k.vc(.5, .1), function () { return [P.box(.5, .7, .34, 0, 0, -.25, '#f4f4f0'), P.box(.3, .04, .26, 0, .7, -.25, '#d9dde2'), P.box(.12, .02, .06, 0, .74, -.18, '#3fd2c7')]; });
  };

  /* ======================= TATTOO ======================= */
  /* a_tchair 1x1: black tattoo chair with an arm rest (to the +x side); sitter faces +z */
  M.a_tchair = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'a_tcBase', k.mat('#9aa0a8', .3, .7), function () { return [P.cy(.26, .28, .04, 0, 0, -.05, '#fff', 18), P.cy(.05, .05, .42, 0, .04, -.05, '#fff', 10), P.tube([.25, .4, -.05], [.36, .62, .05], .02, '#fff', 8)]; });
    k.mm(g, 'a_tcPad', k.mat('#1d1d20', .4), function () {
      return [P.rb(.56, .1, .52, .04, 0, .46, -.02), P.rb(.54, .7, .1, .04, 0, .52, -.32, '#fff', [-.22, 0, 0]), P.rb(.3, .14, .1, .04, 0, 1.18, -.42, '#fff', [-.22, 0, 0]),
        P.rb(.12, .06, .5, .02, .4, .62, .12), P.rb(.08, .2, .08, .02, -.3, .5, -.05)];
    });
    g.userData.seats = [[0, -.02, 0]]; g.userData.seatH = .56;
  };
  /* a_tcart 1x1: artist stool + rolling cart (machine, ink caps, towels) + arc lamp */
  M.a_tcart = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'a_ttCart', k.mat('#2b2d31', .4, .5), function () {
      var a = [P.box(.44, .03, .34, .12, .78, -.2), P.box(.44, .03, .34, .12, .42, -.2)];
      legs4(.2, .15, function (x, z) { a.push(P.box(.025, .78, .025, .12 + x, .03, -.2 + z)); a.push(P.sp(.025, .12 + x, .025, -.2 + z, '#fff', 6)); });
      a.push(P.tube([-.3, .02, -.35], [-.3, 1.7, -.35], .018, '#fff', 8)); a.push(P.tube([-.3, 1.7, -.35], [.1, 1.85, .1], .014, '#fff', 8)); a.push(P.cy(.2, .22, .02, -.3, 0, -.35, '#fff', 14));
      return a;
    });
    k.mm(g, 'a_ttItems', k.vc(.4, .2), function () {
      var a = [P.box(.08, .05, .14, .02, .81, -.2, '#3a3a40'), P.cy(.12, .12, .02, .22, .81, -.25, '#f4f4f2', 14), P.box(.18, .1, .12, .2, .45, -.2, '#f4f4f2')];
      var cols = ['#1d1d20', '#c8322b', '#2e6fd0', '#2fae6b', '#f2d24b'];
      for (var i = 0; i < 5; i++) a.push(P.cy(.015, .015, .02, .14 + (i % 3) * .05, .83, -.3 + Math.floor(i / 3) * .05, cols[i], 8));
      a.push(P.cy(.06, .06, .16, .3, .81, -.1, '#f4f4f2', 10));
      return a;
    });
    var sh = k.rc(g, .06, .14, .12, .1, 1.78, .1, '#fff', { mat: k.emis('#f4f4f2', '#fff6e0', 1.2), seg: 14 }); sh.castShadow = false;
    k.mm(g, 'a_ttStool', k.vc(.5, .3), function () { return [P.cy(.17, .17, .07, -.15, .52, .25, '#1d1d20', 16), P.cy(.025, .025, .5, -.15, .03, .25, '#9aa0a8', 8), P.cy(.2, .2, .03, -.15, 0, .25, '#2b2d31', 14)]; });
  };
  /* a_flash 3x1: wall of framed flash designs + low bench with portfolio books */
  M.a_flash = function (k, g, W, D, o) {
    var P = k.P;
    var t = k.ctex('a_flashTex', 768, 256, function (c, w, h) {
      c.fillStyle = '#efe6d2'; c.fillRect(0, 0, w, h);
      var cw = w / 6, red = '#b8322a', blk = '#1d1d20', grn = '#2f7a4a', yel = '#e8b83a', blu = '#2e5fb0';
      for (var i = 0; i < 6; i++) { c.strokeStyle = '#2b2b30'; c.lineWidth = 6; c.strokeRect(i * cw + 6, 6, cw - 12, h - 12); }
      function star(cx, cy, r, col) { c.fillStyle = col; c.beginPath(); for (var j = 0; j < 10; j++) { var a = -PI / 2 + j * PI / 5, rr = j % 2 ? r * .45 : r; c.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } c.closePath(); c.fill(); c.strokeStyle = blk; c.lineWidth = 4; c.stroke(); }
      star(cw * .5, h * .45, 60, yel);
      c.fillStyle = red; c.beginPath(); var x = cw * 1.5, y = h * .5; c.moveTo(x, y + 55); c.bezierCurveTo(x - 90, y - 10, x - 40, y - 70, x, y - 30); c.bezierCurveTo(x + 40, y - 70, x + 90, y - 10, x, y + 55); c.fill(); c.strokeStyle = blk; c.lineWidth = 5; c.stroke();
      c.strokeStyle = blk; c.lineWidth = 10; x = cw * 2.5; c.beginPath(); c.moveTo(x, h * .2); c.lineTo(x, h * .78); c.moveTo(x - 32, h * .32); c.lineTo(x + 32, h * .32); c.stroke(); c.beginPath(); c.arc(x, h * .58, 44, .2, PI - .2); c.stroke();
      c.fillStyle = blu; x = cw * 3.5; for (var j = 0; j < 3; j++) { c.beginPath(); c.arc(x - 40 + j * 40, h * .6, 22, PI, 0); c.fill(); } c.fillStyle = '#ffffff'; c.beginPath(); c.arc(x, h * .4, 18, 0, PI * 2); c.fill(); c.strokeStyle = blk; c.lineWidth = 4; c.stroke();
      c.fillStyle = grn; x = cw * 4.5; c.beginPath(); c.moveTo(x, h * .18); c.lineTo(x + 20, h * .7); c.lineTo(x - 20, h * .7); c.fill(); c.fillStyle = yel; c.fillRect(x - 36, h * .66, 72, 14); c.fillStyle = blk; c.fillRect(x - 7, h * .7, 14, 42);
      x = cw * 5.5; c.fillStyle = red; for (j = 0; j < 5; j++) { c.beginPath(); c.ellipse(x + Math.cos(j * 1.26) * 26, h * .45 + Math.sin(j * 1.26) * 26, 26, 18, j * 1.26, 0, PI * 2); c.fill(); } c.fillStyle = yel; c.beginPath(); c.arc(x, h * .45, 16, 0, PI * 2); c.fill(); c.fillStyle = grn; c.fillRect(x - 4, h * .58, 8, 60);
    });
    panel(k, g, 'flashP', t, 2.7, .9, .03, 0, 1.15, -.43);
    k.mm(g, 'a_flFrame', k.mat('#2b2b30', .5), function () { return [P.box(2.78, .04, .05, 0, 1.13, -.42), P.box(2.78, .04, .05, 0, 2.05, -.42)]; });
    k.mm(g, 'a_flBench', k.wood('#3a2a22', .55), function () { return [P.box(2.4, .05, .4, 0, .45, -.2), P.box(.06, .45, .36, -1.1, 0, -.2), P.box(.06, .45, .36, 1.1, 0, -.2)]; });
    k.mm(g, 'a_flBooks', k.vc(.7), function () { return [P.box(.36, .05, .28, -.6, .5, -.2, '#1d1d20', [0, .2, 0]), P.box(.34, .04, .26, -.6, .55, -.2, '#7a2e2e', [0, -.1, 0]), P.box(.36, .05, .28, .3, .5, -.2, '#2b3a55', [0, .3, 0]), P.box(.3, .3, .02, .75, .5, -.33, '#efe6d2', [-.2, 0, 0])]; });
  };
  /* a_tdesk 2x1: reception counter with a neon sign on the wall behind; receptionist chair at -z */
  M.a_tdesk = function (k, g, W, D, o) {
    var P = k.P, ty = 1.0;
    k.mm(g, 'a_tkBody', k.vc(.6, .1), function () { return [P.box(1.7, ty, .2, 0, 0, .28, '#2b2b30'), P.box(.2, ty, .5, -.75, 0, .1, '#2b2b30'), P.box(1.3, .04, .36, 0, .7, .0, '#3a3a40'), P.box(1.76, .05, .32, 0, ty, .26, '#8a6446')]; });
    var t = k.ctex('a_inkNeon', 512, 160, function (c, w, h) {
      c.fillStyle = '#0d0d12'; c.fillRect(0, 0, w, h); c.shadowColor = '#ff3fa4'; c.shadowBlur = 18;
      txt(c, 'DÖVME', w / 2, h * .42, 82, '#ff6ac0', '800'); c.shadowColor = '#3fd2ff'; txt(c, '· STÜDYO ·', w / 2, h * .8, 34, '#7fe6ff', '700');
    });
    screen(k, g, 'inkNeonP', t, 1.3, .42, .03, 0, 1.7, -.43, 1.1);
    k.mm(g, 'a_tdItems', k.vc(.5, .1), function () { return [P.box(.3, .2, .02, -.4, ty + .05, .25, '#efe6d2', [-.3, 0, 0]), P.cy(.06, .05, .12, .5, ty + .05, .25, '#2f7a4a', 10), P.sp(.09, .5, ty + .24, .25, '#3f8a3a', 8)]; });
    officeChair(k, g, 'tat', 0, -.25, 0, '#1d1d20');
    g.userData.seats = [[0, -.25, 0]]; g.userData.seatH = .5;
  };

  /* ======================= GAMING LOUNGE ======================= */
  /* a_gsofa 3x2: big three-seat sofa, sitters face +z; controllers on the arms */
  M.a_gsofa = function (k, g, W, D, o) {
    var P = k.P, col = o.col || '#3a3d6a';
    k.mm(g, 'a_gsBody' + col, k.mat(col, .9), function () {
      return [P.rb(2.8, .24, .9, .06, 0, .1, -.1), P.rb(2.8, .62, .22, .08, 0, .2, -.48, '#fff', [-.08, 0, 0]), P.rb(.22, .42, .9, .08, -1.32, .1, -.1), P.rb(.22, .42, .9, .08, 1.32, .1, -.1)];
    });
    k.mm(g, 'a_gsCush' + col, k.mat(k.sh(col, 1.15), .9), function () { return [P.rb(.78, .12, .66, .05, -.85, .34, -.02), P.rb(.78, .12, .66, .05, 0, .34, -.02), P.rb(.78, .12, .66, .05, .85, .34, -.02)]; });
    k.mm(g, 'a_gsFeet', k.mat('#1d1d20', .5), function () { var a = []; legs4(1.3, .45, function (x, z) { a.push(P.box(.07, .1, .07, x, 0, z - .1)); }); return a; });
    k.mm(g, 'a_gsPads', k.vc(.5), function () { return [P.box(.14, .03, .09, -1.32, .52, .05, '#1d1d20'), P.box(.14, .03, .09, 1.32, .52, .05, '#f4f4f2'), P.rb(.3, .24, .08, .03, -1.0, .48, -.3, '#ff6ac0', [-.3, .1, 0])]; });
    g.userData.seats = [[-.85, .05, 0], [0, .05, 0], [.85, .05, 0]]; g.userData.seatH = .46;
  };
  /* a_bigtv 3x1: wall-mounted TV with a football game, media console, LED strip */
  M.a_bigtv = function (k, g, W, D, o) {
    var P = k.P;
    var t = k.ctex('a_tvGame', 512, 288, function (c, w, h) {
      for (var i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#3f9a3a' : '#47a842'; c.fillRect(i * w / 8, 0, w / 8, h); }
      c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 3; c.strokeRect(18, 22, w - 36, h - 44); c.beginPath(); c.moveTo(w / 2, 22); c.lineTo(w / 2, h - 22); c.stroke();
      c.beginPath(); c.arc(w / 2, h / 2, 36, 0, PI * 2); c.stroke(); c.strokeRect(18, h / 2 - 60, 60, 120); c.strokeRect(w - 78, h / 2 - 60, 60, 120);
      [[150, 100], [200, 170], [260, 130], [120, 200]].forEach(function (p) { c.fillStyle = '#e04040'; c.beginPath(); c.arc(p[0], p[1], 7, 0, PI * 2); c.fill(); });
      [[330, 120], [380, 180], [300, 210], [420, 140]].forEach(function (p) { c.fillStyle = '#3a6ae0'; c.beginPath(); c.arc(p[0], p[1], 7, 0, PI * 2); c.fill(); });
      c.fillStyle = '#ffffff'; c.beginPath(); c.arc(275, 150, 4, 0, PI * 2); c.fill();
      c.fillStyle = 'rgba(10,12,24,.85)'; c.fillRect(14, 4, 150, 24); txt(c, 'EV 2 - 1 DEP  78\'', 89, 16, 16, '#ffffff', '700');
    });
    screen(k, g, 'tvGameP', t, 2.4, 1.35, .03, 0, 1.05, -.41, .95);
    k.B(g, 2.48, 1.43, .05, 0, 1.01, -.45, '#0d0d10', { r: .4, sharp: true });
    k.mm(g, 'a_btCons', k.vc(.5, .2), function () {
      return [P.box(2.2, .42, .4, 0, 0, -.25, '#1d1f2e'), P.box(.36, .08, .26, -.5, .42, -.25, '#f4f4f2'), P.box(.3, .06, .22, .3, .42, -.25, '#1d1d20'), P.box(.1, .04, .07, .6, .42, -.15, '#1d1d20'), P.box(.1, .04, .07, .75, .42, -.15, '#f4f4f2')];
    });
    var led = k.B(g, 2.2, .02, .02, 0, .02, -.04, '#000', { mat: k.emis('#9b5bff', '#9b5bff', 2.0), sharp: true }); led.castShadow = false;
  };
  /* a_arcade 1x1: arcade cabinet (variant by col), player stands in front */
  M.a_arcade = function (k, g, W, D, o) {
    var P = k.P, col = o.col || '#c8322b';
    k.mm(g, 'a_arBody' + col, k.mat(col, .5, .1), function () {
      return [P.box(.08, 1.85, .7, -.31, 0, -.1), P.box(.08, 1.85, .7, .31, 0, -.1), P.box(.62, .9, .5, 0, 0, -.18), P.box(.62, .2, .45, 0, 1.65, -.2), P.box(.62, 1.85, .05, 0, 0, -.43)];
    });
    k.mm(g, 'a_arPanel', k.vc(.5, .1), function () {
      var a = [P.box(.62, .07, .34, 0, .9, .08, '#1d1d20', [.25, 0, 0]), P.box(.62, .9, .02, 0, 0, .07, '#1d1d20')];
      a.push(P.cy(.012, .012, .08, -.12, .97, .08, '#1d1d20', 6)); a.push(P.sp(.03, -.12, 1.06, .08, '#e04040', 8));
      [['#f2d24b', .05], ['#3a6ae0', .12], ['#2fae6b', .19]].forEach(function (b) { a.push(P.cy(.024, .024, .02, b[1], .975, .08, b[0], 10)); });
      return a;
    });
    var t = k.ctex('a_arScr' + col, 128, 128, function (c, w, h) {
      c.fillStyle = '#05060e'; c.fillRect(0, 0, w, h); var r = rng(col.length * 7 + col.charCodeAt(2));
      for (var i = 0; i < 26; i++) { c.fillStyle = 'rgba(255,255,255,' + (.2 + r() * .6).toFixed(2) + ')'; c.fillRect(r() * w, r() * h, 1.5, 1.5); }
      c.fillStyle = col; for (i = 0; i < 4; i++) for (var j = 0; j < 6; j++) c.fillRect(14 + j * 17, 16 + i * 14, 11, 8);
      c.fillStyle = '#3fd2c7'; c.fillRect(56, 104, 18, 8); c.fillRect(62, 98, 6, 6);
    });
    var s = screen(k, g, 'arScrP' + col, t, .5, .46, .02, 0, 1.12, -.06, 1.0); s.rotation.x = -.15;
    var mq = k.ctex('a_arMq', 256, 64, function (c, w, h) { c.fillStyle = '#1d1d20'; c.fillRect(0, 0, w, h); txt(c, 'ATARİ', w / 2, h / 2 + 2, 40, '#f2d24b'); });
    screen(k, g, 'arMqP', mq, .56, .14, .02, 0, 1.68, .03, 1.2);
  };
  /* a_racer 1x2: racing simulator rig — bucket seat at +z (sitter faces -z), wheel, pedals, curved triple screen at -z */
  M.a_racer = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'a_rcFrame', k.mat('#1d1d20', .4, .5), function () {
      return [P.box(.08, .06, 1.7, -.3, 0, 0), P.box(.08, .06, 1.7, .3, 0, 0), P.box(.68, .06, .08, 0, 0, -.6), P.box(.68, .06, .08, 0, 0, .6), P.box(.06, .62, .06, 0, .06, -.28), P.box(.4, .05, .25, 0, .08, -.05, '#fff', [-.5, 0, 0])];
    });
    k.mm(g, 'a_rcSeat', k.vc(.6), function () {
      return [P.rb(.5, .14, .5, .05, 0, .24, .4, '#c8322b'), P.rb(.5, .7, .12, .05, 0, .3, .66, '#c8322b', [.25, 0, 0]), P.rb(.1, .3, .4, .04, -.24, .3, .42, '#1d1d20'), P.rb(.1, .3, .4, .04, .24, .3, .42, '#1d1d20'), P.box(.36, .24, .3, 0, 0, .4, '#2b2b2e')];
    });
    k.torus(g, .14, .02, 0, .72, -.25, '#1d1d20', { r: .5, seg: 20 }, -.4, 0, 0);
    k.mm(g, 'a_rcScreens', k.vc(.4, .2), function () {
      return [P.box(.06, 1.0, .06, 0, 0, -.82), P.box(.6, .36, .04, 0, .9, -.84, '#0d0d10'), P.box(.5, .34, .04, -.5, .9, -.72, '#0d0d10', [0, .6, 0]), P.box(.5, .34, .04, .5, .9, -.72, '#0d0d10', [0, -.6, 0])];
    });
    var t = k.ctex('a_rcRoad', 256, 160, function (c, w, h) {
      var gr = c.createLinearGradient(0, 0, 0, h * .5); gr.addColorStop(0, '#5fb8f0'); gr.addColorStop(1, '#bfe6fa'); c.fillStyle = gr; c.fillRect(0, 0, w, h * .5);
      c.fillStyle = '#3f8f3a'; c.fillRect(0, h * .5, w, h * .5); c.fillStyle = '#3a3d45'; c.beginPath(); c.moveTo(w * .45, h * .5); c.lineTo(w * .55, h * .5); c.lineTo(w, h); c.lineTo(0, h); c.fill();
      c.fillStyle = '#f4f4f2'; for (var i = 0; i < 4; i++) c.fillRect(w / 2 - 2 - i, h * .55 + i * 18, 4 + i * 2, 10);
      c.fillStyle = '#e04040'; c.fillRect(w / 2 - 20, h - 34, 40, 22);
    });
    screen(k, g, 'rcRoadP', t, .56, .32, .01, 0, .92, -.815, .9);
    g.userData.seats = [[0, .42, PI]]; g.userData.seatH = .38;
  };
  /* a_ahockey 2x1: air hockey table with glowing rim */
  M.a_ahockey = function (k, g, W, D, o) {
    var P = k.P, ty = .8;
    k.mm(g, 'a_ahBody', k.vc(.4, .2), function () {
      var a = [P.box(1.8, .2, .8, 0, ty - .2, 0, '#1d1f2e')];
      legs4(.75, .3, function (x, z) { a.push(P.box(.08, ty - .2, .08, x, 0, z, '#2b2b2e')); });
      a.push(P.box(1.7, .01, .7, 0, ty, 0, '#e9f2f8'));
      a.push(P.cy(.05, .05, .03, -.5, ty + .01, 0, '#e04040', 12)); a.push(P.cy(.025, .025, .05, -.5, ty + .04, 0, '#e04040', 8));
      a.push(P.cy(.05, .05, .03, .55, ty + .01, .1, '#3a6ae0', 12)); a.push(P.cy(.025, .025, .05, .55, ty + .04, .1, '#3a6ae0', 8));
      a.push(P.cy(.03, .03, .01, .1, ty + .01, -.1, '#1d1d20', 12)); a.push(P.box(.01, .002, .7, 0, ty + .01, 0, '#e04040'));
      return a;
    });
    var rim = k.mm(g, 'a_ahRim', k.emis('#3fd2ff', '#3fd2ff', 1.6), function () { return [P.box(1.8, .05, .05, 0, ty, -.4), P.box(1.8, .05, .05, 0, ty, .4), P.box(.05, .05, .75, -.9, ty, 0), P.box(.05, .05, .75, .9, ty, 0)]; });
    rim.castShadow = false;
  };
  /* a_gwall 2x1: neon controller sign + figure shelf + snack fridge */
  M.a_gwall = function (k, g, W, D, o) {
    var P = k.P;
    var t = k.ctex('a_gNeon', 512, 200, function (c, w, h) {
      c.fillStyle = '#0d0d16'; c.fillRect(0, 0, w, h); c.shadowBlur = 16; c.shadowColor = '#3fd2ff'; c.strokeStyle = '#7fe6ff'; c.lineWidth = 8;
      c.beginPath(); c.moveTo(150, 70); c.lineTo(362, 70); c.arc(362, 105, 35, -PI / 2, PI / 2); c.lineTo(150, 140); c.arc(150, 105, 35, PI / 2, PI * 1.5); c.stroke();
      c.shadowColor = '#ff3fa4'; c.strokeStyle = '#ff6ac0'; c.beginPath(); c.moveTo(135, 105); c.lineTo(175, 105); c.moveTo(155, 85); c.lineTo(155, 125); c.stroke();
      c.fillStyle = '#ff6ac0'; [[350, 92], [372, 112]].forEach(function (p) { c.beginPath(); c.arc(p[0], p[1], 8, 0, PI * 2); c.fill(); });
      c.shadowBlur = 0; txt(c, 'OYUN SALONU', w / 2, 178, 26, '#f2d24b', '800');
    });
    screen(k, g, 'gNeonP', t, 1.5, .6, .03, -.15, 1.55, -.43, 1.2);
    k.mm(g, 'a_gwFridge', k.vc(.3, .3), function () { return [P.box(.5, 1.3, .44, .65, 0, -.22, '#1d1d20'), P.box(.42, 1.1, .01, .65, .12, .005, '#2a3a5a')]; });
    var fl = k.mm(g, 'a_gwCans', k.emis('#9b5bff', '#6a3aff', .6), function () { var a = []; for (var r = 0; r < 3; r++) for (var i = 0; i < 3; i++) a.push(P.cy(.03, .03, .11, .53 + i * .12, .2 + r * .34, -.1, '#fff', 8)); return a; });
    fl.castShadow = false;
    k.mm(g, 'a_gwShelf', k.vc(.5, .1), function () {
      var a = [P.box(.9, .03, .22, -.3, .95, -.38, '#2b2b30')];
      ['#e04040', '#3a6ae0', '#2fae6b', '#f2d24b'].forEach(function (c, i) { a.push(P.box(.08, .14, .06, -.62 + i * .2, .98, -.36, c)); a.push(P.sp(.045, -.62 + i * .2, 1.17, -.36, '#f1c8a4', 8)); });
      return a;
    });
  };

  /* ======================= CINEMA ======================= */
  /* a_screen 8x1: large glowing screen, frame, red curtains, low stage lip */
  M.a_screen = function (k, g, W, D, o) {
    var P = k.P;
    var t = k.ctex('a_movieTex', 1024, 280, function (c, w, h) {
      var gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#f2a65a'); gr.addColorStop(.55, '#e86a5a'); gr.addColorStop(1, '#3a2a4a'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
      c.fillStyle = '#ffe2a0'; c.beginPath(); c.arc(w * .62, h * .55, 46, 0, PI * 2); c.fill();
      c.fillStyle = '#2a1d34'; c.beginPath(); c.moveTo(0, h * .72); for (var x = 0; x <= w; x += 32) c.lineTo(x, h * .72 - Math.abs(Math.sin(x * .011)) * 70 - Math.sin(x * .031) * 14); c.lineTo(w, h); c.lineTo(0, h); c.fill();
      c.fillStyle = '#140e1c'; c.fillRect(0, h * .86, w, h * .14);
      c.fillRect(w * .3, h * .62, 10, 70); c.beginPath(); c.arc(w * .3 + 5, h * .6, 9, 0, PI * 2); c.fill();
      c.fillRect(w * .33, h * .64, 9, 64); c.beginPath(); c.arc(w * .33 + 4, h * .62, 8, 0, PI * 2); c.fill();
    });
    screen(k, g, 'movieP', t, 7.2, 1.97, .02, 0, .62, -.41, 1.0);
    k.mm(g, 'a_scFrame', k.mat('#0d0d10', .8), function () { return [P.box(7.5, .14, .08, 0, .5, -.42), P.box(7.5, .14, .08, 0, 2.58, -.42), P.box(.14, 2.22, .08, -3.68, .5, -.42), P.box(.14, 2.22, .08, 3.68, .5, -.42)]; });
    k.mm(g, 'a_scCurt', k.mat('#7a1424', .85), function () {
      var a = [];
      [-1, 1].forEach(function (s) { for (var i = 0; i < 5; i++) a.push(P.cy(.07, .07, 2.6, s * (3.62 + i * .08), .05, -.35 + (i % 2) * .05, '#fff', 8)); });
      a.push(P.box(7.9, .22, .14, 0, 2.55, -.36));
      return a;
    });
    k.mm(g, 'a_scStage', k.mat('#1d1418', .8), function () { return [P.box(7.6, .12, .34, 0, 0, -.28)]; });
  };
  /* a_crow 4x1: row of four cinema seats with cup holders, sitters face +z (place with r:2 to face the screen at -z) */
  M.a_crow = function (k, g, W, D, o) {
    var P = k.P, col = o.col || '#8a1c2a';
    k.mm(g, 'a_crBase', k.mat('#1d1d20', .6, .2), function () {
      var a = [P.box(3.9, .08, .5, 0, 0, -.12)];
      for (var i = 0; i < 5; i++) { var x = -1.95 + i * .975; a.push(P.box(.08, .62, .5, x, .05, -.12)); a.push(P.cy(.04, .04, .05, x, .67, .06, '#fff', 10)); }
      return a;
    });
    k.mm(g, 'a_crPad' + col, k.mat(col, .9), function () {
      var a = [];
      for (var i = 0; i < 4; i++) { var x = -1.46 + i * .975; a.push(P.rb(.82, .14, .52, .05, x, .3, -.02)); a.push(P.rb(.82, .75, .14, .06, x, .38, -.36, '#fff', [-.2, 0, 0])); }
      return a;
    });
    g.userData.seats = [[-1.46, .02, 0], [-.49, .02, 0], [.49, .02, 0], [1.46, .02, 0]]; g.userData.seatH = .46;
  };
  /* a_vip 2x2: two wide leather recliners with a side table, sitters face +z */
  M.a_vip = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'a_vpBody', k.mat('#2b1d1a', .45), function () {
      var a = [];
      [-.55, .55].forEach(function (x) { a.push(P.rb(.8, .34, .8, .08, x, .06, -.1)); a.push(P.rb(.8, .8, .18, .08, x, .3, -.5, '#fff', [-.25, 0, 0])); a.push(P.rb(.76, .12, .45, .05, x, .2, .45, '#fff', [.3, 0, 0])); });
      a.push(P.rb(.16, .5, .8, .06, -1.0, .06, -.1)); a.push(P.rb(.16, .5, .8, .06, 1.0, .06, -.1));
      return a;
    });
    k.mm(g, 'a_vpTable', k.vc(.4, .3), function () { return [P.box(.24, .56, .6, 0, 0, -.1, '#1d1d20'), P.cy(.04, .04, .14, 0, .56, 0, '#e04040', 10), P.cy(.07, .05, .12, 0, .56, -.25, '#f2d24b', 10)]; });
    var led = k.mm(g, 'a_vpLed', k.emis('#ffcf8a', '#ffb860', 1.4), function () { return [P.box(1.9, .02, .02, 0, .02, .3)]; }); led.castShadow = false;
    g.userData.seats = [[-.55, -.05, 0], [.55, -.05, 0]]; g.userData.seatH = .46;
  };
  /* a_popcorn 2x1: concession counter with popcorn machine and drinks, menu sign */
  M.a_popcorn = function (k, g, W, D, o) {
    var P = k.P, T = k.T, ty = 1.0;
    k.mm(g, 'a_pcBody', k.vc(.6, .1), function () { return [P.box(1.8, ty - .05, .5, 0, 0, -.1, '#7a1424'), P.box(1.84, .05, .56, 0, ty - .05, -.1, '#efe6d2'), P.box(1.8, .06, .02, 0, .5, .155, '#f2d24b')]; });
    k.mm(g, 'a_pcMach', k.vc(.4, .3), function () { return [P.box(.56, .1, .44, -.45, ty, -.15, '#c8322b'), P.box(.56, .08, .44, -.45, ty + .62, -.15, '#c8322b'), P.box(.04, .62, .04, -.71, ty + .08, .05, '#c8322b'), P.box(.04, .62, .04, -.19, ty + .08, .05, '#c8322b')]; });
    var pop = k.mm(g, 'a_pcPop', k.emis('#f6e3a0', '#ffcf6a', .55, .9), function () { var a = [], r = rng(81); for (var i = 0; i < 26; i++) a.push(P.sp(.045, -.45 + (r() - .5) * .44, ty + .14 + r() * .12, -.15 + (r() - .5) * .3, '#fff', 6)); return a; });
    pop.castShadow = false;
    var gm = k.tmat('a_pcGlass', function () { return new T.MeshStandardMaterial({ color: '#fff6e0', transparent: true, opacity: .22, roughness: .05, depthWrite: false }); });
    var gl = k.B(g, .5, .52, .4, -.45, ty + .1, -.15, '#fff', { mat: gm, sharp: true }); gl.castShadow = false; gl.renderOrder = 2;
    k.mm(g, 'a_pcCups', k.vc(.5), function () {
      var a = [];
      for (var i = 0; i < 3; i++) { a.push(P.cy(.07, .05, .2, .15 + i * .17, ty, .02, i % 2 ? '#c8322b' : '#f4f4f2', 10)); a.push(P.sp(.06, .15 + i * .17, ty + .21, .02, '#f6e3a0', 8, [1, .5, 1])); }
      a.push(P.box(.36, .5, .3, .65, ty, -.2, '#2b2b30')); for (i = 0; i < 3; i++) a.push(P.box(.06, .08, .03, .55 + i * .1, ty + .3, -.04, ['#e04040', '#3a6ae0', '#f2d24b'][i]));
      return a;
    });
    var t = k.ctex('a_pcSign', 512, 128, function (c, w, h) { c.fillStyle = '#1d1418'; c.fillRect(0, 0, w, h); txt(c, 'MISIR · İÇECEK', w / 2, h * .42, 46, '#f2d24b'); txt(c, 'film keyfi burada başlar', w / 2, h * .8, 24, '#efe6d2', '500'); });
    screen(k, g, 'pcSignP', t, 1.6, .4, .03, 0, 2.05, -.43, .7);
  };
  /* a_press 3x1: premiere backdrop (step-and-repeat) with stanchions and a strip of red carpet */
  M.a_press = function (k, g, W, D, o) {
    var P = k.P;
    var t = k.ctex('a_pressTex', 512, 256, function (c, w, h) {
      c.fillStyle = '#1b1d2e'; c.fillRect(0, 0, w, h);
      for (var y = 0; y < 4; y++) for (var x = 0; x < 6; x++) {
        var cx = x * 90 + (y % 2) * 45 + 20, cy = y * 64 + 34;
        if ((x + y) % 2) { c.fillStyle = '#f2d24b'; c.beginPath(); for (var j = 0; j < 10; j++) { var a = -PI / 2 + j * PI / 5, rr = j % 2 ? 7 : 16; c.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } c.closePath(); c.fill(); }
        else txt(c, 'GALA', cx, cy, 22, '#efe6d2', '800');
      }
    });
    panel(k, g, 'pressP', t, 2.8, 1.4, .04, 0, .75, -.4);
    k.mm(g, 'a_prLegs', k.mat('#1d1d20', .5, .4), function () { return [P.box(.05, .75, .05, -1.3, 0, -.36), P.box(.05, .75, .05, 1.3, 0, -.36), P.box(.5, .03, .3, -1.3, 0, -.3), P.box(.5, .03, .3, 1.3, 0, -.3)]; });
    k.mm(g, 'a_prPosts', k.vc(.3, .7), function () {
      var a = [];
      [-1.35, 1.35].forEach(function (x) { a.push(P.cy(.14, .14, .03, x, 0, .38, '#c9a24a', 14)); a.push(P.cy(.025, .025, .9, x, .03, .38, '#c9a24a', 8)); a.push(P.sp(.04, x, .96, .38, '#c9a24a', 8)); });
      return a;
    });
  };
  /* a_rcarpet 3x2: walkable red carpet */
  M.a_rcarpet = function (k, g, W, D, o) {
    var t = k.ctex('a_rcTex', 64, 64, function (c, w, h) { c.fillStyle = '#9a1424'; c.fillRect(0, 0, w, h); c.fillStyle = '#c9a24a'; c.fillRect(0, 0, 3, h); c.fillRect(w - 3, 0, 3, h); for (var i = 0; i < 300; i++) { c.fillStyle = 'rgba(0,0,0,' + (Math.random() * .12).toFixed(3) + ')'; c.fillRect(Math.random() * w, Math.random() * h, 1, 1); } });
    k.B(g, 2.0, .012, 1.96, 0, 0, 0, '#fff', { mat: k.texMat('a_rcM', t, { roughness: .95 }), sharp: true }).castShadow = false;
  };
  /* a_mposter 1x1: standing lightbox with a fictional movie poster (kind a|b|c) */
  M.a_mposter = function (k, g, W, D, o) {
    var P = k.P, v = o.kind || 'a';
    var spec = { a: ['#1b2a4a', '#5fb8f0', 'GECE YARISI', 'GOLÜ'], b: ['#3a1a1a', '#f2a65a', 'SON', 'DÜDÜK'], c: ['#1a3a2a', '#8ac35a', 'YEŞİL', 'ORMAN'] }[v] || ['#1b2a4a', '#5fb8f0', 'FİLM', ''];
    var t = k.ctex('a_mpTex' + v, 160, 240, function (c, w, h) {
      var gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, spec[1]); gr.addColorStop(1, spec[0]); c.fillStyle = gr; c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(0,0,0,.55)'; c.beginPath(); c.arc(w / 2, h * .42, 34, 0, PI * 2); c.fill(); c.fillRect(w / 2 - 26, h * .5, 52, 70);
      txt(c, spec[2], w / 2, h * .12, 22, '#ffffff', '800'); txt(c, spec[3], w / 2, h * .21, 22, '#ffffff', '800'); txt(c, 'YAKINDA', w / 2, h * .92, 16, '#f2d24b', '700');
    });
    screen(k, g, 'mpP' + v, t, .62, .94, .04, 0, .72, -.05, .7);
    k.mm(g, 'a_mpStand', k.mat('#1d1d20', .4, .5), function () { return [P.box(.7, .04, .3, 0, 0, -.05), P.box(.05, .72, .05, -.3, .04, -.05), P.box(.05, .72, .05, .3, .04, -.05), P.box(.72, .04, .07, 0, 1.68, -.05), P.box(.72, .04, .07, 0, .68, -.05)]; });
  };

  /* ======================= BASKETBALL ARENA ======================= */
  /* a_court 18x9: walkable hardwood court with lines and painted keys (baskets 0.85 m inside each baseline) */
  M.a_court = function (k, g, W, D, o) {
    var t = k.ctex('a_courtTex', 1024, 512, function (c, w, h) {
      var sx = w / 18, sy = h / 9;
      for (var i = 0; i < 64; i++) { c.fillStyle = 'hsl(30,' + (48 + (i * 7) % 9) + '%,' + (54 + (i * 13) % 7) + '%)'; c.fillRect(0, i * h / 64, w, h / 64 + 1); }
      c.fillStyle = 'rgba(0,0,0,.06)'; for (i = 0; i < 64; i++) c.fillRect(((i * 97) % 11) * w / 11, i * h / 64, 1, h / 64);
      c.fillStyle = '#c86a2a'; c.fillRect(0, h / 2 - 1.2 * sy, 4.4 * sx, 2.4 * sy); c.fillRect(w - 4.4 * sx, h / 2 - 1.2 * sy, 4.4 * sx, 2.4 * sy);
      c.strokeStyle = '#ffffff'; c.lineWidth = 5; c.strokeRect(4, 4, w - 8, h - 8);
      c.beginPath(); c.moveTo(w / 2, 4); c.lineTo(w / 2, h - 4); c.stroke();
      c.beginPath(); c.arc(w / 2, h / 2, 1.5 * sy, 0, PI * 2); c.stroke();
      c.strokeRect(4, h / 2 - 1.2 * sy, 4.4 * sx, 2.4 * sy); c.strokeRect(w - 4.4 * sx - 4, h / 2 - 1.2 * sy, 4.4 * sx, 2.4 * sy);
      c.beginPath(); c.arc(4.4 * sx, h / 2, 1.2 * sy, -PI / 2, PI / 2); c.stroke(); c.beginPath(); c.arc(w - 4.4 * sx, h / 2, 1.2 * sy, PI / 2, PI * 1.5); c.stroke();
      c.beginPath(); c.moveTo(4, h / 2 - 3.6 * sy); c.lineTo(1.4 * sx, h / 2 - 3.6 * sy); c.arc(.85 * sx, h / 2, 3.6 * sy, -1.42, 1.42); c.lineTo(4, h / 2 + 3.6 * sy); c.stroke();
      c.beginPath(); c.moveTo(w - 4, h / 2 - 3.6 * sy); c.lineTo(w - 1.4 * sx, h / 2 - 3.6 * sy); c.arc(w - .85 * sx, h / 2, 3.6 * sy, PI + 1.42, PI - 1.42, true); c.lineTo(w - 4, h / 2 + 3.6 * sy); c.stroke();
      c.fillStyle = '#e08a2e'; c.beginPath(); c.arc(w / 2, h / 2, 1.0 * sy, 0, PI * 2); c.fill();
      c.fillStyle = '#ffffff'; c.beginPath(); for (var j = 0; j < 10; j++) { var a = -PI / 2 + j * PI / 5, rr = j % 2 ? .3 * sy : .7 * sy; c.lineTo(w / 2 + Math.cos(a) * rr, h / 2 + Math.sin(a) * rr); } c.closePath(); c.fill();
    });
    k.B(g, 18, .012, 9, 0, 0, 0, '#fff', { mat: k.texMat('a_courtM', t, { roughness: .45 }), sharp: true }).castShadow = false;
  };
  /* a_hoop 1x2: basket stand (padded base at -z), arm reaching over the court, rim at z +.85 */
  M.a_hoop = function (k, g, W, D, o) {
    var P = k.P, T = k.T;
    k.mm(g, 'a_hpBase', k.vc(.6, .2), function () {
      return [P.rb(.9, .7, .8, .06, 0, 0, -.6, '#1b2a4a'), P.rb(.94, .5, .1, .04, 0, .1, -.16, '#e08a2e'),
        P.box(.16, 2.2, .16, 0, .7, -.7, '#1b2a4a'), P.tube([0, 2.8, -.7], [0, 3.15, .45], .07, '#1b2a4a', 10), P.tube([0, 2.4, -.7], [0, 2.95, .45], .05, '#1b2a4a', 10)];
    });
    var bm = k.tmat('a_hpBoard', function () { return new T.MeshStandardMaterial({ color: '#e6f4ff', transparent: true, opacity: .45, roughness: .05, depthWrite: false }); });
    var bb = k.B(g, 1.8, 1.05, .04, 0, 2.6, .5, '#fff', { mat: bm, sharp: true }); bb.castShadow = false; bb.renderOrder = 2;
    k.mm(g, 'a_hpLines', k.mat('#ffffff', .4), function () { return [P.box(1.8, .04, .05, 0, 2.6, .5), P.box(1.8, .04, .05, 0, 3.61, .5), P.box(.04, 1.05, .05, -.88, 2.6, .5), P.box(.04, 1.05, .05, .88, 2.6, .5), P.box(.6, .03, .05, 0, 2.95, .53), P.box(.03, .45, .05, -.29, 2.85, .53), P.box(.03, .45, .05, .29, 2.85, .53)]; });
    k.mm(g, 'a_hpRim', k.mat('#e0502a', .4, .5), function () { return [P.tor(.23, .015, 0, 3.05, .78, '#fff', [PI / 2, 0, 0], PI * 2, 20), P.box(.1, .03, .15, 0, 3.03, .56)]; });
    var nm = k.tmat('a_hpNet', function () { return new T.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: .55, roughness: .9, side: T.DoubleSide, depthWrite: false, wireframe: true }); });
    var net = new T.Mesh(new T.CylinderGeometry(.23, .15, .4, 12, 3, true), nm); net.position.set(0, 2.85, .78); g.add(net);
  };
  /* a_cside 4x1: courtside padded chairs (col), sitters face +z */
  M.a_cside = function (k, g, W, D, o) {
    var P = k.P, col = o.col || '#e08a2e';
    k.mm(g, 'a_csFrame', k.mat('#1d1d20', .4, .5), function () {
      var a = [];
      for (var i = 0; i < 4; i++) { var x = -1.5 + i; legs4(.2, .18, function (dx, dz) { a.push(P.box(.035, .44, .035, x + dx, 0, -.04 + dz)); }); a.push(P.box(.035, .5, .035, x - .2, .44, -.24)); a.push(P.box(.035, .5, .035, x + .2, .44, -.24)); }
      return a;
    });
    k.mm(g, 'a_csPad' + col, k.mat(col, .85), function () {
      var a = [];
      for (var i = 0; i < 4; i++) { var x = -1.5 + i; a.push(P.rb(.48, .08, .44, .03, x, .42, -.04)); a.push(P.rb(.46, .36, .06, .03, x, .58, -.26)); }
      return a;
    });
    g.userData.seats = [[-1.5, 0, 0], [-.5, 0, 0], [.5, 0, 0], [1.5, 0, 0]]; g.userData.seatH = .48;
  };
  /* a_bleach 8x2: three-tier bleacher (rising toward -z) full of a merged low-poly crowd */
  M.a_bleach = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'a_blTiers', k.vc(.7, .1), function () {
      var a = [];
      for (var i = 0; i < 3; i++) { a.push(P.box(7.9, .4 + i * .4, .62, 0, 0, .64 - i * .62, i % 2 ? '#2a3550' : '#33405e')); a.push(P.box(7.9, .05, .1, 0, .4 + i * .4, .92 - i * .62, '#e08a2e')); }
      return a;
    });
    k.mm(g, 'a_blCrowd', k.vc(.8), function () {
      var a = [], r = rng(97), shirts = ['#e08a2e', '#1b2a4a', '#f4f4f2', '#e08a2e', '#c8322b', '#2e6fd0', '#e08a2e', '#3a3d45'], skins = ['#f1c8a4', '#e0ac7e', '#c68b5e', '#9a6440', '#6e4428'];
      for (var t = 0; t < 3; t++) for (var i = 0; i < 13; i++) {
        if (r() < .18) continue;
        var x = -3.6 + i * .6 + (r() - .5) * .12, y = .4 + t * .4, z = .6 - t * .62, up = r() < .2 ? .12 : 0;
        a.push(P.rb(.32, .46 + up, .22, .06, x, y, z, shirts[Math.floor(r() * shirts.length)]));
        a.push(P.sp(.11, x, y + .6 + up, z, skins[Math.floor(r() * skins.length)], 7));
        if (up) a.push(P.box(.06, .3, .06, x + .14, y + .5, z, skins[0]));
      }
      return a;
    });
  };
  /* a_score 2x1: scoreboard on legs against the wall */
  M.a_score = function (k, g, W, D, o) {
    var P = k.P;
    var t = k.ctex('a_scoreTex', 512, 256, function (c, w, h) {
      c.fillStyle = '#07080e'; c.fillRect(0, 0, w, h);
      txt(c, 'EV', w * .22, 40, 34, '#f4f4f2', '800'); txt(c, 'DEP', w * .78, 40, 34, '#f4f4f2', '800');
      c.shadowBlur = 10; c.shadowColor = '#ff4a3a'; txt(c, '78', w * .22, 128, 110, '#ff6a4a', '800'); txt(c, '74', w * .78, 128, 110, '#ff6a4a', '800');
      c.shadowColor = '#f2d24b'; txt(c, '4.Ç  02:15', w / 2, 214, 44, '#f2d24b', '800');
    });
    screen(k, g, 'scoreP', t, 1.7, .85, .04, 0, 1.6, -.29, 1.0);
    k.mm(g, 'a_scBox', k.mat('#1d1d20', .5, .3), function () { return [P.box(1.8, .95, .1, 0, 1.55, -.37), P.box(.08, 1.6, .08, -.6, 0, -.35), P.box(.08, 1.6, .08, .6, 0, -.35)]; });
  };

  window.PlaceModels.extend(SIZES, M);
})();
