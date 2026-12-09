/* StarFoot – model pack E for visitable places (culture & art): city museum, bookshop café, art gallery, theatre.
 * Registered through PlaceModels.extend (js/places-models.js).
 * Same conventions as PlaceModels: origin = centre of the W x D footprint on the floor (y=0), local +z is the FRONT.
 * userData: seats [[x, z, face, h?]], seatH, lieH (see places-models.js header).
 * All keys (models, cached geometries, textures, materials) start with 'e_' so they never clash with other packs.
 * Every artwork, poster and exhibit is fictional and drawn in code; textures carry no words (years and icons only).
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
    return k.B(g, w, h, d, x, y, z, '#fff', { mat: k.texMat('e_' + key + 'M', tex, ex), sharp: true });
  }
  /* softly self-lit textured panel (keeps artworks readable in darker rooms) */
  function glow(k, g, key, tex, w, h, d, x, y, z, ei) {
    var m = panel(k, g, key, tex, w, h, d, x, y, z, { emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: ei || .35, roughness: .55 });
    m.castShadow = false; return m;
  }
  /* soft additive light pool on a wall (fake spotlight wash) */
  function wash(k, g, w, h, x, y, z, op) {
    var T = k.T;
    var t = k.ctex('e_washTex', 128, 128, function (c, cw, ch) {
      var gr = c.createRadialGradient(cw / 2, ch * .35, 2, cw / 2, ch * .45, cw * .55);
      gr.addColorStop(0, 'rgba(255,240,210,1)'); gr.addColorStop(.55, 'rgba(255,236,200,.35)'); gr.addColorStop(1, 'rgba(255,236,200,0)');
      c.fillStyle = gr; c.fillRect(0, 0, cw, ch);
    });
    var key = 'e_washM' + (op || .5);
    var m = new T.Mesh(new T.PlaneGeometry(w, h), k.tmat(key, function () {
      return new T.MeshBasicMaterial({ map: t, transparent: true, opacity: op || .5, depthWrite: false, blending: T.AdditiveBlending });
    }));
    m.position.set(x, y, z); m.renderOrder = 3; m.castShadow = false; m.receiveShadow = false; g.add(m); return m;
  }
  function plantPot(P, a, x, y0, z, r, h, pot, leaf) {
    a.push(P.cy(r, r * .8, h, x, y0, z, pot, 10));
    for (var i = 0; i < 6; i++) { var t = i * 1.05; a.push(P.sp(r * .9, x + Math.sin(t) * r * .6, y0 + h + r * .7 + (i % 2) * r * .5, z + Math.cos(t) * r * .6, leaf, 7, [1, .8, 1])); }
  }
  function noise(c, w, h, a, n, sz, seed) {
    var r = rng(seed || 7);
    for (var i = 0; i < n; i++) { c.fillStyle = (r() < .5 ? 'rgba(0,0,0,' : 'rgba(255,255,255,') + (r() * a).toFixed(3) + ')'; c.fillRect(r() * w, r() * h, sz || 2, sz || 2); }
  }

  /* ---------- human figure for statues (merged parts, s = scale, ~1.75 m at s = 1) ---------- */
  function fig(P, s, pose, col) {
    var a = [];
    function v(p) { return [p[0] * s, p[1] * s, p[2] * s]; }
    function limb(p, q, r1, r2) { a.push(P.tube(v(p), v(q), r1 * s, col, 9, r2 * s)); a.push(P.sp(r2 * s * 1.08, q[0] * s, q[1] * s, q[2] * s, col, 8)); }
    var J;
    if (pose === 'kick') {
      J = { lh: [-.09, .92, 0], lk: [-.1, .5, .03], la: [-.11, .09, 0], rh: [.09, .92, 0], rk: [.12, .66, .26], ra: [.13, .36, .42],
        ls: [-.2, 1.37, 0], le: [-.36, 1.24, .12], lw: [-.5, 1.16, .2], rs: [.2, 1.37, 0], re: [.37, 1.27, -.12], rw: [.52, 1.2, -.2], ball: [.14, .12, .62] };
    } else if (pose === 'think') {
      J = { lh: [-.1, .92, 0], lk: [-.1, .5, .02], la: [-.11, .09, 0], rh: [.1, .92, 0], rk: [.12, .5, .05], ra: [.14, .09, .03],
        ls: [-.2, 1.37, 0], le: [-.22, 1.1, .1], lw: [-.05, 1.12, .2], rs: [.2, 1.37, 0], re: [.24, 1.12, .12], rw: [.06, 1.5, .14] };
    } else {
      J = { lh: [-.1, .92, 0], lk: [-.11, .5, .02], la: [-.12, .09, 0], rh: [.1, .92, 0], rk: [.14, .5, -.04], ra: [.16, .09, -.06],
        ls: [-.2, 1.37, 0], le: [-.25, 1.12, .04], lw: [-.24, .88, .07], rs: [.2, 1.37, 0], re: [.3, 1.62, 0], rw: [.32, 1.88, 0], ball: [.32, 2.0, 0] };
    }
    limb(J.lh, J.lk, .075, .06); limb(J.lk, J.la, .06, .042); limb(J.rh, J.rk, .075, .06); limb(J.rk, J.ra, .06, .042);
    a.push(P.rb(.09 * s, .06 * s, .24 * s, .025 * s, J.la[0] * s, 0, (J.la[2] + .05) * s, col));
    a.push(P.rb(.09 * s, .06 * s, .24 * s, .025 * s, J.ra[0] * s, (J.ra[1] - .08) * s, (J.ra[2] + .05) * s, col));
    a.push(P.rb(.32 * s, .18 * s, .2 * s, .06 * s, 0, .84 * s, 0, col));
    a.push(P.rb(.38 * s, .48 * s, .22 * s, .08 * s, 0, .96 * s, 0, col));
    a.push(P.sp(.075 * s, J.ls[0] * s, J.ls[1] * s, 0, col, 8)); a.push(P.sp(.075 * s, J.rs[0] * s, J.rs[1] * s, 0, col, 8));
    limb(J.ls, J.le, .05, .042); limb(J.le, J.lw, .042, .034); limb(J.rs, J.re, .05, .042); limb(J.re, J.rw, .042, .034);
    a.push(P.cy(.048 * s, .055 * s, .12 * s, 0, 1.42 * s, 0, col, 8));
    a.push(P.sp(.112 * s, 0, 1.62 * s, .01 * s, col, 12, [1, 1.15, 1.05]));
    if (J.ball) a.push(P.sp(.11 * s, J.ball[0] * s, J.ball[1] * s, J.ball[2] * s, col, 12));
    return a;
  }

  /* ---------- painted artworks (all fictional, drawn in code) ---------- */
  var ARTDIM = { port: [192, 256], tri: [192, 256], splash: [192, 256] };
  function artTex(k, kind) {
    var d = ARTDIM[kind] || [256, 184];
    return k.ctex('e_art_' + kind, d[0], d[1], function (c, w, h) {
      var r = rng(kind.length * 977 + kind.charCodeAt(0) * 31), i, x, y, gr;
      if (kind === 'land') {
        gr = c.createLinearGradient(0, 0, 0, h * .6); gr.addColorStop(0, '#7fa6c8'); gr.addColorStop(1, '#f1dcb0'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
        c.fillStyle = 'rgba(255,240,200,.85)'; c.beginPath(); c.arc(w * .72, h * .28, 16, 0, PI * 2); c.fill();
        [['#7d8f5a', .52, 22], ['#5d7444', .62, 16], ['#465a33', .74, 12]].forEach(function (L, j) {
          c.fillStyle = L[0]; c.beginPath(); c.moveTo(0, h);
          for (x = 0; x <= w; x += 8) c.lineTo(x, h * L[1] + Math.sin(x / (40 + j * 13) + j) * L[2]);
          c.lineTo(w, h); c.closePath(); c.fill();
        });
        for (i = 0; i < 14; i++) { x = r() * w; y = h * (.6 + r() * .25); c.fillStyle = '#2f3f24'; c.fillRect(x - 1, y, 2, 10); c.beginPath(); c.arc(x, y - 3, 6 + r() * 4, 0, PI * 2); c.fill(); }
        c.fillStyle = '#c9b48a'; c.beginPath(); c.moveTo(w * .45, h); c.quadraticCurveTo(w * .5, h * .78, w * .62, h * .66); c.lineTo(w * .64, h * .67); c.quadraticCurveTo(w * .56, h * .8, w * .55, h); c.fill();
      } else if (kind === 'port') {
        gr = c.createRadialGradient(w * .5, h * .35, 10, w * .5, h * .45, h * .7); gr.addColorStop(0, '#5a4630'); gr.addColorStop(1, '#1f1710'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
        c.fillStyle = '#2a1e18'; c.beginPath(); c.moveTo(w * .12, h); c.quadraticCurveTo(w * .2, h * .58, w * .5, h * .56); c.quadraticCurveTo(w * .8, h * .58, w * .88, h); c.fill();
        c.fillStyle = '#efe6d2'; c.beginPath(); c.moveTo(w * .36, h * .6); c.lineTo(w * .5, h * .74); c.lineTo(w * .64, h * .6); c.closePath(); c.fill();
        c.fillStyle = '#d9a982'; c.beginPath(); c.ellipse(w * .5, h * .4, w * .16, h * .15, 0, 0, PI * 2); c.fill(); c.fillRect(w * .44, h * .48, w * .12, h * .1);
        c.fillStyle = '#3a2618'; c.beginPath(); c.ellipse(w * .5, h * .3, w * .18, h * .09, 0, PI, PI * 2); c.fill();
        c.fillStyle = 'rgba(60,35,20,.55)'; c.fillRect(w * .43, h * .39, 6, 3); c.fillRect(w * .54, h * .39, 6, 3);
      } else if (kind === 'sea') {
        gr = c.createLinearGradient(0, 0, 0, h * .55); gr.addColorStop(0, '#5b6f86'); gr.addColorStop(1, '#c9cfd0'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
        c.fillStyle = '#2f5866'; c.fillRect(0, h * .55, w, h * .45);
        c.strokeStyle = 'rgba(240,245,245,.55)'; c.lineWidth = 2;
        for (i = 0; i < 26; i++) { x = r() * w; y = h * (.58 + r() * .4); c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 8, y - 4, x + 18, y); c.stroke(); }
        c.fillStyle = '#4a3226'; c.beginPath(); c.moveTo(w * .3, h * .62); c.lineTo(w * .48, h * .62); c.lineTo(w * .45, h * .67); c.lineTo(w * .33, h * .67); c.fill();
        c.fillStyle = '#efe7d6'; c.beginPath(); c.moveTo(w * .39, h * .6); c.lineTo(w * .39, h * .3); c.lineTo(w * .48, h * .6); c.fill();
        c.fillStyle = 'rgba(255,255,255,.35)'; for (i = 0; i < 5; i++) { c.beginPath(); c.ellipse(r() * w, h * (.1 + r() * .2), 26, 7, 0, 0, PI * 2); c.fill(); }
      } else if (kind === 'city') {
        gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#2b2f55'); gr.addColorStop(.6, '#c76f4f'); gr.addColorStop(1, '#e9b26a'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
        for (i = 0; i < 16; i++) {
          x = i * 17 - 6; var bw = 14 + r() * 10, bh = h * (.25 + r() * .45);
          c.fillStyle = i % 2 ? '#1c1d33' : '#24253f'; c.fillRect(x, h - bh, bw, bh);
          if (i % 4 === 1) { c.beginPath(); c.arc(x + bw / 2, h - bh, bw / 2, PI, 0); c.fill(); c.fillRect(x + bw / 2 - 1, h - bh - bw / 2 - 12, 2, 12); }
          c.fillStyle = 'rgba(255,214,120,.8)';
          for (var yy = h - bh + 6; yy < h - 6; yy += 9) for (var xx = x + 3; xx < x + bw - 3; xx += 5) if (r() < .35) c.fillRect(xx, yy, 2, 3);
        }
      } else if (kind === 'still') {
        c.fillStyle = '#3c2e22'; c.fillRect(0, 0, w, h); c.fillStyle = '#6b4a2e'; c.fillRect(0, h * .66, w, h * .34);
        c.fillStyle = '#8a9db0'; c.beginPath(); c.ellipse(w * .42, h * .52, 22, 30, 0, 0, PI * 2); c.fill(); c.fillRect(w * .42 - 8, h * .28, 16, 14);
        ['#c8322b', '#f2d24b', '#e9e2d0', '#d96a8a', '#7a5ac0'].forEach(function (cc, j) { c.fillStyle = cc; c.beginPath(); c.arc(w * .42 + (j - 2) * 12, h * .22 - (j % 2) * 10, 9, 0, PI * 2); c.fill(); });
        c.fillStyle = '#d88a2a'; c.beginPath(); c.arc(w * .66, h * .64, 12, 0, PI * 2); c.fill();
        c.fillStyle = '#8fb04a'; c.beginPath(); c.arc(w * .76, h * .66, 10, 0, PI * 2); c.fill();
        c.fillStyle = '#7a1c2a'; c.beginPath(); c.arc(w * .58, h * .68, 8, 0, PI * 2); c.fill();
      } else if (kind === 'grid') {
        c.fillStyle = '#f3f0e8'; c.fillRect(0, 0, w, h);
        c.fillStyle = '#c8322b'; c.fillRect(0, 0, w * .42, h * .55); c.fillStyle = '#2a4aa8'; c.fillRect(w * .78, h * .7, w * .22, h * .3); c.fillStyle = '#f2c21b'; c.fillRect(w * .42, h * .82, w * .2, h * .18);
        c.fillStyle = '#141414'; [.42, .78, .62].forEach(function (p) { c.fillRect(w * p - 3, 0, 6, h); }); [.55, .82, .3].forEach(function (p, j) { c.fillRect(j === 2 ? w * .62 : 0, h * p - 3, j === 2 ? w * .38 : w, 6); });
      } else if (kind === 'circles') {
        c.fillStyle = '#16213e'; c.fillRect(0, 0, w, h);
        [['#e8743b', .3, .45, 48], ['#f2d24b', .32, .42, 30], ['#c8322b', .32, .4, 14], ['#4ab0c8', .7, .55, 40], ['#e9e2d0', .72, .5, 18], ['#9b5bff', .55, .25, 22], ['#7cc35a', .15, .8, 16]].forEach(function (q) {
          c.globalAlpha = .9; c.fillStyle = q[0]; c.beginPath(); c.arc(w * q[1], h * q[2], q[3], 0, PI * 2); c.fill();
        });
        c.globalAlpha = 1; c.strokeStyle = '#e9e2d0'; c.lineWidth = 2; c.beginPath(); c.moveTo(w * .1, h * .15); c.lineTo(w * .9, h * .85); c.stroke();
        c.beginPath(); c.moveTo(w * .2, h * .9); c.quadraticCurveTo(w * .5, h * .55, w * .9, h * .2); c.stroke();
      } else if (kind === 'blocks') {
        c.fillStyle = '#7a1f22'; c.fillRect(0, 0, w, h);
        c.filter = 'blur(3px)';
        c.fillStyle = '#e8743b'; c.fillRect(w * .08, h * .08, w * .84, h * .4);
        c.fillStyle = '#3b0f14'; c.fillRect(w * .08, h * .56, w * .84, h * .34);
        c.filter = 'none';
        noise(c, w, h, .08, 1400, 2, 11);
      } else if (kind === 'waves') {
        var cols = ['#0f4c5c', '#2a7f8a', '#6bb3a8', '#e9d8a6', '#ee9b00', '#ca6702'];
        for (i = 0; i < cols.length; i++) {
          c.fillStyle = cols[i]; c.beginPath(); c.moveTo(0, h);
          for (x = 0; x <= w; x += 6) c.lineTo(x, h * (i / cols.length) + Math.sin(x / 26 + i * 1.3) * 12);
          c.lineTo(w, h); c.closePath(); c.fill();
        }
      } else if (kind === 'splash') {
        c.fillStyle = '#f4f1ea'; c.fillRect(0, 0, w, h);
        ['#141414', '#c8322b', '#2a4aa8', '#f2c21b', '#7a7a7a'].forEach(function (cc, j) {
          c.strokeStyle = cc; c.fillStyle = cc;
          for (i = 0; i < 9; i++) {
            c.lineWidth = .8 + r() * 2.5; c.beginPath(); x = r() * w; y = r() * h; c.moveTo(x, y);
            for (var q = 0; q < 5; q++) { x += (r() - .5) * 90; y += (r() - .5) * 90; c.lineTo(x, y); } c.stroke();
            c.beginPath(); c.arc(r() * w, r() * h, 1 + r() * 4 + (j === 0 ? 2 : 0), 0, PI * 2); c.fill();
          }
        });
      } else if (kind === 'stripes') {
        var sc = ['#f2c21b', '#e8743b', '#c8322b', '#7a2e4a', '#2a4aa8', '#2a7f8a', '#e9e2d0'];
        c.save(); c.translate(w / 2, h / 2); c.rotate(-.5);
        for (i = -12; i < 12; i++) { c.fillStyle = sc[(i + 24) % sc.length]; c.fillRect(i * 22, -h, 22, h * 2); }
        c.restore();
      } else if (kind === 'dots') {
        c.fillStyle = '#f2c21b'; c.fillRect(0, 0, w, h); c.fillStyle = '#141414';
        for (x = 8; x < w; x += 16) for (y = 8; y < h; y += 16) { var rr = 1 + 6 * Math.abs(Math.sin(x / 40) * Math.cos(y / 50)); c.beginPath(); c.arc(x, y, rr, 0, PI * 2); c.fill(); }
        c.fillStyle = '#c8322b'; c.beginPath(); c.arc(w * .68, h * .4, 26, 0, PI * 2); c.fill();
      } else if (kind === 'tri') {
        c.fillStyle = '#e9e2d0'; c.fillRect(0, 0, w, h);
        var tc = ['#1f3b5a', '#e8743b', '#2a7f8a', '#c8322b', '#f2c21b', '#141414'];
        for (i = 0; i < 16; i++) {
          c.fillStyle = tc[i % tc.length]; c.globalAlpha = .85; c.beginPath();
          x = r() * w; y = r() * h; c.moveTo(x, y); c.lineTo(x + (r() - .5) * 120, y + (r() - .2) * 120); c.lineTo(x + (r() - .5) * 120, y + (r() - .5) * 60); c.closePath(); c.fill();
        }
        c.globalAlpha = 1;
      } else {
        c.fillStyle = '#ddd'; c.fillRect(0, 0, w, h);
      }
      if (kind === 'land' || kind === 'port' || kind === 'sea' || kind === 'city' || kind === 'still') {
        c.fillStyle = 'rgba(120,80,20,.12)'; c.fillRect(0, 0, w, h); // eski vernik
        noise(c, w, h, .06, 1800, 2, kind.length);
        var vg = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * .3, w / 2, h / 2, Math.max(w, h) * .75); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.35)'); c.fillStyle = vg; c.fillRect(0, 0, w, h);
      }
    });
  }

  var SIZES = {
    // müze
    e_mpaint: [2, 1], e_statue: [1, 1], e_bigstatue: [2, 2], e_vitrine: [1, 1], e_wcase: [2, 1], e_fcorner: [3, 1], e_ticket: [3, 2], e_gift: [2, 1], e_mbench: [2, 1], e_info: [1, 1],
    // kitapçı-kafe
    e_bshelf: [3, 1], e_counter: [3, 2], e_ctable: [2, 2], e_armchair: [1, 1], e_btable: [2, 1], e_sdesk: [2, 1], e_ltable: [1, 1],
    // galeri
    e_art: [2, 1], e_part: [3, 1], e_sculpt: [1, 1], e_bigsculpt: [2, 2], e_cbar: [2, 2], e_htable: [1, 1], e_gbench: [2, 1], e_cdesk: [2, 1],
    // tiyatro
    e_stage: [8, 3], e_wing: [1, 3], e_trow: [4, 1], e_box: [2, 2], e_buffet: [3, 2], e_poster: [1, 1]
  };
  var M = {};

  /* ======================= MÜZE ======================= */
  /* e_mpaint 2x1: gilded frame on the wall, picture light above, small label; kind = land|port|sea|city|still */
  M.e_mpaint = function (k, g, W, D, o) {
    var P = k.P, kind = o.kind || 'land', port = kind === 'port';
    var cw = port ? .95 : 1.5, ch = port ? 1.3 : 1.05, cy = 1.55, z = -.45, fw = .1;
    wash(k, g, cw + 1.2, ch + 1.1, 0, cy + .15, -.468, .32);
    k.mm(g, 'e_mpFr' + (port ? 'P' : 'L'), k.mat('#b8913a', .32, .65), function () {
      var a = [], hw = cw / 2 + fw / 2, hh = ch / 2 + fw / 2;
      a.push(P.box(cw + fw * 2, fw, .07, 0, cy + hh - fw / 2, z + .01), P.box(cw + fw * 2, fw, .07, 0, cy - hh - fw / 2, z + .01));
      a.push(P.box(fw, ch, .07, -hw, cy - ch / 2, z + .01), P.box(fw, ch, .07, hw, cy - ch / 2, z + .01));
      a.push(P.box(cw + .04, .02, .03, 0, cy + ch / 2, z + .04), P.box(cw + .04, .02, .03, 0, cy - ch / 2 - .02, z + .04));
      a.push(P.box(.02, ch, .03, -cw / 2 - .01, cy - ch / 2, z + .04), P.box(.02, ch, .03, cw / 2 + .01, cy - ch / 2, z + .04));
      [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(function (q) { a.push(P.sp(.04, q[0] * hw, cy + q[1] * hh, z + .05, '#fff', 8)); });
      return a;
    });
    glow(k, g, 'mp' + kind, artTex(k, kind), cw, ch, .02, 0, cy - ch / 2, z, .18);
    k.mm(g, 'e_mpLampA' + (port ? 'P' : 'L'), k.mat('#8a6a2a', .3, .8), function () {
      var y = cy + ch / 2 + fw + .12;
      return [P.tube([0, y - .06, -.47], [0, y + .04, -.3], .012), P.cy(.03, .03, .1, 0, y + .04 - .05, -.3, '#fff', 8, [0, 0, PI / 2]), P.box(.06, .08, .02, 0, y - .1, -.46)];
    });
    var lt = k.mm(g, 'e_mpLampB' + (port ? 'P' : 'L'), k.emis('#fff3d0', '#ffe2a0', 1.6), function () {
      var y = cy + ch / 2 + fw + .12;
      return [P.box(cw * .55, .02, .025, 0, y - .01, -.3)];
    });
    lt.castShadow = false;
    k.mm(g, 'e_mpLbl', k.vc(.6), function () { return [P.box(.16, .1, .015, cw / 2 + .26, 1.18, -.46, '#efe9dc'), P.box(.12, .01, .016, cw / 2 + .26, 1.24, -.452, '#6a5a48'), P.box(.1, .008, .016, cw / 2 + .25, 1.21, -.452, '#8a7a68')]; });
    // alçak kadife bariyer
    k.mm(g, 'e_mpRope', k.vc(.4, .5), function () {
      var a = [];
      [-.75, .75].forEach(function (x) { a.push(P.cy(.12, .13, .03, x, 0, .2, '#b8913a', 12), P.cy(.022, .022, .82, x, .03, .2, '#b8913a', 8), P.sp(.04, x, .88, .2, '#b8913a', 8)); });
      for (var i = 0; i <= 10; i++) { var t = i / 10, x0 = -.75 + t * 1.5, y0 = .8 - Math.sin(t * PI) * .14; a.push(P.sp(.022, x0, y0, .2, '#8a1c2a', 6)); }
      a.push(P.tube([-.75, .8, .2], [-.38, .7, .2], .02, '#8a1c2a', 6), P.tube([-.38, .7, .2], [0, .66, .2], .02, '#8a1c2a', 6), P.tube([0, .66, .2], [.38, .7, .2], .02, '#8a1c2a', 6), P.tube([.38, .7, .2], [.75, .8, .2], .02, '#8a1c2a', 6));
      return a;
    });
  };

  /* plinth (marble pedestal with darker base and cap), returns top height */
  function plinth(k, g, w, h, col) {
    var P = k.P;
    k.mm(g, 'e_plinth' + w + h + col, k.mat(col, .35, .05), function () { return [P.rb(w, h - .08, w, .02, 0, .04, 0), P.box(w + .06, .04, w + .06, 0, 0, 0), P.box(w + .05, .04, w + .05, 0, h - .04, 0)]; });
    return h;
  }
  /* e_statue 1x1: statue on a plinth; kind = bust|kick|think|vase */
  M.e_statue = function (k, g, W, D, o) {
    var P = k.P, T = k.T, kind = o.kind || 'bust';
    var top = plinth(k, g, .5, .95, kind === 'kick' ? '#3a3633' : '#e4ded3');
    var bronze = k.mat('#8a6a3a', .35, .75), marble = k.mat('#f1ede6', .38, .02);
    if (kind === 'bust') {
      k.mm(g, 'e_bust', marble, function () {
        return [P.cy(.08, .1, .08, 0, top, 0, '#fff', 12), P.sp(.2, 0, top + .2, 0, '#fff', 14, [1.25, .62, .7]), P.cy(.05, .06, .12, 0, top + .26, .01, '#fff', 10),
          P.sp(.1, 0, top + .44, .02, '#fff', 14, [1, 1.18, 1.08]), P.sp(.105, 0, top + .48, -.01, '#fff', 12, [1.04, .9, 1.06]), P.box(.025, .045, .03, 0, top + .41, .12, '#fff', [-.3, 0, 0])];
      });
    } else if (kind === 'vase') {
      var vg = k.lathe('e_amph', [[0, 0], [.07, 0], [.08, .02], [.06, .06], [.13, .18], [.15, .3], [.12, .42], [.05, .5], [.045, .56], [.07, .58], [.06, .6], [0, .6]], 18);
      k.mm(g, 'e_vaseS', k.mat('#b5653a', .55), function () { return [P.geo(vg, 0, top, 0)]; });
      k.mm(g, 'e_vaseH', k.mat('#b5653a', .55), function () { return [P.tor(.07, .012, .11, top + .47, 0, '#fff', [0, PI / 2, 0], PI), P.tor(.07, .012, -.11, top + .47, 0, '#fff', [0, -PI / 2, 0], PI)]; });
      k.mm(g, 'e_vaseB', k.mat('#1d1714', .6), function () { return [P.cy(.151, .151, .05, 0, top + .24, 0, '#fff', 18), P.cy(.131, .131, .03, 0, top + .38, 0, '#fff', 18)]; });
    } else {
      var f = k.mm(g, 'e_fig' + kind, kind === 'kick' ? bronze : marble, function () { return fig(P, .5, kind, '#fff'); });
      f.position.y = top; f.rotation.y = kind === 'kick' ? -.5 : .3;
      if (kind === 'kick') k.mm(g, 'e_figBase', k.mat('#2b2622', .5, .3), function () { return [P.cy(.2, .22, .04, 0, top, 0, '#fff', 14)]; });
    }
    k.mm(g, 'e_stLbl', k.vc(.5, .4), function () { return [P.box(.18, .07, .01, 0, .5, .256, '#c9a24a'), P.box(.12, .008, .012, 0, .53, .26, '#3a2a18')]; });
    void T;
  };

  /* e_bigstatue 2x2: hero statue (bronze athlete holding a ball high) on a round stepped plinth with brass stanchions */
  M.e_bigstatue = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'e_bsPl', k.mat('#e4ded3', .35, .05), function () { return [P.cy(.62, .66, .14, 0, 0, 0, '#fff', 28), P.cy(.48, .5, .62, 0, .14, 0, '#fff', 24), P.cy(.53, .53, .06, 0, .76, 0, '#fff', 24)]; });
    k.mm(g, 'e_bsPlaque', k.mat('#b8913a', .3, .7), function () { return [P.box(.3, .14, .02, 0, .38, .49)]; });
    var f = k.mm(g, 'e_bsFig', k.mat('#7d5f34', .32, .78), function () { return fig(P, .86, 'raise', '#fff'); });
    f.position.y = .82; f.rotation.y = -.35;
    k.mm(g, 'e_bsRope', k.vc(.4, .5), function () {
      var a = [], pts = [[-.85, -.85], [.85, -.85], [.85, .85], [-.85, .85]];
      pts.forEach(function (p) { a.push(P.cy(.1, .11, .03, p[0], 0, p[1], '#b8913a', 12), P.cy(.02, .02, .78, p[0], .03, p[1], '#b8913a', 8), P.sp(.035, p[0], .84, p[1], '#b8913a', 8)); });
      for (var i = 0; i < 4; i++) {
        var p0 = pts[i], p1 = pts[(i + 1) % 4], m = [(p0[0] + p1[0]) / 2, .64, (p0[1] + p1[1]) / 2];
        a.push(P.tube([p0[0], .76, p0[1]], m, .018, '#8a1c2a', 6), P.tube(m, [p1[0], .76, p1[1]], .018, '#8a1c2a', 6), P.sp(.02, m[0], m[1], m[2], '#8a1c2a', 6));
      }
      return a;
    });
  };

  /* e_vitrine 1x1: museum display case (wood base, glass box, brass edges); kind = vase|coins|helmet|ball */
  M.e_vitrine = function (k, g, W, D, o) {
    var P = k.P, T = k.T, kind = o.kind || 'vase', top = .88;
    k.mm(g, 'e_vtBase', k.wood('#4a2f22', .5), function () { return [P.rb(.62, .84, .62, .02, 0, .02, 0), P.box(.66, .04, .66, 0, 0, 0)]; });
    k.mm(g, 'e_vtVel', k.mat('#1f2a44', .95), function () { return [P.box(.6, .04, .6, 0, top - .04, 0)]; });
    k.mm(g, 'e_vtEdge', k.mat('#b8913a', .3, .7), function () {
      var a = [], h = .52;
      legs4(.3, .3, function (x, z) { a.push(P.box(.02, h, .02, x, top, z)); });
      [-.3, .3].forEach(function (z) { a.push(P.box(.62, .02, .02, 0, top + h, z)); }); [-.3, .3].forEach(function (x) { a.push(P.box(.02, .02, .62, x, top + h, 0)); });
      return a;
    });
    var gl = k.B(g, .6, .52, .6, 0, top, 0, '#fff', { mat: k.glass(), sharp: true }); gl.castShadow = false; gl.renderOrder = 2;
    var y = top;
    if (kind === 'coins') {
      k.mm(g, 'e_vtCoins', k.mat('#d6b24a', .3, .85), function () {
        var a = [], r = rng(44);
        for (var i = 0; i < 11; i++) a.push(P.cy(.035, .035, .008, (r() - .5) * .4, y + (i % 3) * .008, (r() - .5) * .35, '#fff', 14));
        a.push(P.cy(.06, .06, .01, .05, y, .05, '#fff', 18));
        return a;
      });
      k.mm(g, 'e_vtCoinsS', k.mat('#9aa3ad', .3, .85), function () { return [P.cy(.03, .03, .008, -.15, y, .1, '#fff', 14), P.cy(.03, .03, .008, .17, y, -.12, '#fff', 14), P.cy(.03, .03, .008, -.02, y, -.16, '#fff', 14)]; });
      k.mm(g, 'e_vtStand', k.mat('#e9e2d0', .6), function () { return [P.box(.14, .1, .02, 0, y, -.22, '#fff', [-.4, 0, 0])]; });
    } else if (kind === 'helmet') {
      k.mm(g, 'e_vtHelm', k.mat('#8a6a3a', .35, .75), function () {
        return [P.cy(.03, .05, .16, 0, y, 0, '#fff', 10), P.sp(.13, 0, y + .26, 0, '#fff', 14, [1, 1.1, 1.15]), P.box(.2, .08, .02, 0, y + .17, .13), P.box(.03, .12, .03, 0, y + .14, .145), P.box(.02, .1, .26, 0, y + .37, -.02)];
      });
      k.mm(g, 'e_vtCrest', k.mat('#8a1c2a', .8), function () { return [P.box(.03, .07, .3, 0, y + .43, -.03)]; });
    } else if (kind === 'ball') {
      k.mm(g, 'e_vtBall', k.mat('#7a4a28', .65), function () { return [P.sp(.11, 0, y + .17, 0, '#fff', 16), P.cy(.05, .07, .06, 0, y, 0, '#fff', 10)]; });
      k.mm(g, 'e_vtLace', k.mat('#e9dcc0', .7), function () { return [P.tor(.11, .004, 0, y + .17, 0, '#fff', [0, 0, 0], PI * 2, 20), P.tor(.11, .004, 0, y + .17, 0, '#fff', [PI / 2, 0, 0], PI * 2, 20), P.box(.012, .05, .02, 0, y + .26, .06)]; });
    } else {
      var vg = k.lathe('e_vtv', [[0, 0], [.05, 0], [.06, .02], [.1, .12], [.11, .2], [.07, .3], [.04, .34], [.05, .37], [0, .37]], 16);
      k.mm(g, 'e_vtVase', k.mat('#2e5f86', .35), function () { return [P.geo(vg, 0, y, 0)]; });
      k.mm(g, 'e_vtVaseB', k.mat('#efe9dc', .35), function () { return [P.cy(.111, .111, .03, 0, y + .15, 0, '#fff', 16), P.cy(.081, .081, .015, 0, y + .26, 0, '#fff', 16)]; });
    }
    void T;
  };

  /* e_wcase 2x1: wall cabinet with lit glass shelves of pottery */
  M.e_wcase = function (k, g, W, D, o) {
    var P = k.P, z = -.28;
    k.mm(g, 'e_wcBody', k.wood('#4a2f22', .5), function () {
      return [P.box(1.8, .7, .42, 0, 0, z), P.box(1.84, .08, .46, 0, 2.06, z), P.box(.06, 1.36, .42, -.88, .7, z), P.box(.06, 1.36, .42, .88, .7, z), P.box(1.8, 1.36, .03, 0, .7, -.48)];
    });
    var sh = k.mm(g, 'e_wcShelf', k.emis('#f4efe6', '#fff2d6', .35), function () { return [P.box(1.7, .02, .36, 0, .7, z), P.box(1.7, .02, .36, 0, 1.15, z), P.box(1.7, .02, .36, 0, 1.6, z), P.box(1.7, .02, .3, 0, 2.03, z)]; });
    sh.castShadow = false;
    var pv = k.lathe('e_wcPot', [[0, 0], [.04, 0], [.07, .06], [.075, .12], [.04, .2], [.045, .23], [0, .23]], 12);
    var pb = k.lathe('e_wcBowl', [[0, 0], [.04, 0], [.1, .05], [.12, .09], [0, .09]], 14);
    k.mm(g, 'e_wcItems', k.vc(.5), function () {
      var a = [], cols = ['#b5653a', '#2e5f86', '#d9cbb0', '#6a7a4a', '#8a3a2a', '#e9e2d0'];
      [.72, 1.17, 1.62].forEach(function (y, j) {
        for (var i = 0; i < 4; i++) {
          var x = -.62 + i * .42, c = cols[(i + j * 2) % cols.length];
          if ((i + j) % 3 === 0) a.push(P.geo(pb, x, y, z, c)); else a.push(P.geo(pv, x, y, z, c, null, [1, 1 + ((i + j) % 2) * .4, 1]));
        }
      });
      return a;
    });
    var gl = k.B(g, 1.7, 1.33, .02, 0, .71, z + .21, '#fff', { mat: k.glass(), sharp: true }); gl.castShadow = false; gl.renderOrder = 2;
    k.mm(g, 'e_wcLbl', k.vc(.6), function () { return [P.box(.3, .1, .02, 0, .5, z + .22, '#c9a24a')]; });
  };

  /* e_fcorner 3x1: football history corner — timeline wall, framed sepia team photo, old jersey in a case, leather ball under a dome, old boots and a cup */
  M.e_fcorner = function (k, g, W, D, o) {
    var P = k.P, T = k.T, z = -.44;
    var wt = k.ctex('e_fcWall', 512, 340, function (c, w, h) {
      c.fillStyle = '#1f3b2e'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#c9a24a'; c.fillRect(0, 54, w, 4); c.fillRect(0, h - 40, w, 3);
      // başlık: top simgesi ve yıllar (yazısız)
      c.fillStyle = '#f4efe2'; c.beginPath(); c.arc(w / 2, 28, 18, 0, PI * 2); c.fill(); c.fillStyle = '#1f3b2e';
      for (var i = 0; i < 5; i++) { var a = -PI / 2 + i * PI * 2 / 5; c.beginPath(); c.arc(w / 2 + Math.cos(a) * 11, 28 + Math.sin(a) * 11, 4, 0, PI * 2); c.fill(); }
      c.beginPath(); c.arc(w / 2, 28, 5, 0, PI * 2); c.fill();
      c.fillStyle = '#e9d9b0'; c.font = '700 22px Barlow, Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('1908', 70, 28); c.fillText('1923', 150, 28); c.fillText('1950', w - 150, 28); c.fillText('1970', w - 70, 28);
      // zaman çizgisi: noktalar
      c.strokeStyle = '#c9a24a'; c.lineWidth = 3; c.beginPath(); c.moveTo(30, h - 20); c.lineTo(w - 30, h - 20); c.stroke();
      for (i = 0; i < 7; i++) { c.fillStyle = '#c9a24a'; c.beginPath(); c.arc(40 + i * 72, h - 20, 6, 0, PI * 2); c.fill(); }
      // küçük sepya fotoğraflar
      var r = rng(5);
      [[24, 80], [24, 180], [w - 110, 80], [w - 110, 180]].forEach(function (p, j) {
        c.fillStyle = '#efe6d0'; c.fillRect(p[0], p[1], 86, 80); c.fillStyle = '#8a7350'; c.fillRect(p[0] + 5, p[1] + 5, 76, 58);
        c.fillStyle = 'rgba(60,45,25,.7)';
        for (var q = 0; q < 5; q++) { var px = p[0] + 14 + q * 14, py = p[1] + 26 + (q % 2) * 4; c.beginPath(); c.arc(px, py, 5, 0, PI * 2); c.fill(); c.fillRect(px - 5, py + 4, 10, 20); }
        c.fillStyle = 'rgba(60,45,25,.5)'; c.fillRect(p[0] + 10, p[1] + 68, 50 + r() * 16, 3);
        void j;
      });
    });
    panel(k, g, 'fcWall', wt, 2.9, 1.95, .03, 0, .6, z, { emissive: '#ffffff', emissiveMap: wt, emissiveIntensity: .2 });
    k.mm(g, 'e_fcTrim', k.wood('#4a2f22', .5), function () { return [P.box(2.96, .6, .1, 0, 0, z + .03), P.box(2.96, .05, .14, 0, .58, z + .05), P.box(2.96, .06, .08, 0, 2.55, z + .02)]; });
    // ortadaki büyük takım fotoğrafı
    var pt = k.ctex('e_fcTeam', 256, 160, function (c, w, h) {
      var gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#b9a27a'); gr.addColorStop(1, '#7d6646'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(70,52,30,.85)';
      for (var row = 0; row < 2; row++) for (var i = 0; i < 6; i++) {
        var x = 30 + i * 39 + row * 18, y = 56 + row * 44; c.beginPath(); c.arc(x, y, 9, 0, PI * 2); c.fill(); c.fillRect(x - 11, y + 8, 22, 34 - row * 6);
        c.fillStyle = 'rgba(235,220,190,.55)'; c.fillRect(x - 11, y + 12, 22, 4); c.fillStyle = 'rgba(70,52,30,.85)';
      }
      c.fillStyle = 'rgba(240,230,200,.35)'; c.beginPath(); c.arc(w / 2, h - 18, 10, 0, PI * 2); c.fill();
      noise(c, w, h, .1, 1600, 2, 9);
    });
    k.mm(g, 'e_fcPF', k.mat('#2b1d14', .5), function () { return [P.box(1.02, .74, .04, 0, 1.58, z + .02)]; });
    glow(k, g, 'fcTeam', pt, .92, .62, .02, 0, 1.64, z + .04, .25);
    // vitrin: eski forma (bordo-krem çizgili, kurgusal)
    var jt = k.ctex('e_fcJersey', 128, 128, function (c, w, h) {
      for (var i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#efe2c4' : '#6a1a24'; c.fillRect(i * 16, 0, 16, h); }
      c.fillStyle = '#efe2c4'; c.fillRect(0, 0, w, 12); noise(c, w, h, .08, 600, 2, 3);
    });
    var jm = k.texMat('e_fcJerseyM', jt, { roughness: .9 });
    var jg = new T.Group(); jg.position.set(0, .62, z + .2); g.add(jg);
    k.B(jg, .34, .44, .14, 0, .2, 0, '#fff', { mat: jm });
    [-1, 1].forEach(function (s) { var sl = k.B(jg, .16, .12, .13, s * .22, .5, 0, '#fff', { mat: jm }); sl.rotation.z = -s * .5; });
    k.mm(jg, 'e_fcCollar', k.mat('#efe2c4', .8), function () { return [P.box(.14, .04, .15, 0, .64, 0)]; });
    k.mm(jg, 'e_fcHanger', k.mat('#3a2a1e', .5), function () { return [P.box(.04, .2, .04, 0, 0, -.04), P.box(.2, .03, .2, 0, 0, 0)]; });
    var gc = k.B(g, .7, .92, .36, 0, .6, z + .2, '#fff', { mat: k.glass(), sharp: true }); gc.castShadow = false; gc.renderOrder = 2;
    // sol: cam fanus altında deri top; sağ: eski kramponlar ve küçük kupa
    k.mm(g, 'e_fcPeds', k.wood('#4a2f22', .5), function () { return [P.rb(.36, .9, .3, .02, -1.0, 0, z + .26), P.rb(.36, .9, .3, .02, 1.0, 0, z + .26)]; });
    k.mm(g, 'e_fcOldBall', k.mat('#7a4a28', .65), function () { return [P.sp(.1, -1.0, 1.0, z + .26, '#fff', 14)]; });
    var dm = k.add(g, new T.SphereGeometry(.16, 16, 10, 0, PI * 2, 0, PI / 2), '#fff', { mat: k.glass() }, -1.0, .9, z + .26); dm.castShadow = false; dm.renderOrder = 2;
    k.mm(g, 'e_fcBoots', k.mat('#2b1d14', .6), function () { return [P.rb(.08, .08, .24, .03, .93, .9, z + .25, '#fff', [0, .2, 0]), P.rb(.08, .08, .24, .03, 1.06, .9, z + .25, '#fff', [0, -.15, 0]), P.box(.06, .06, .1, .93, .96, z + .2), P.box(.06, .06, .1, 1.06, .96, z + .21)]; });
    k.mm(g, 'e_fcCup', k.mat('#c9a24a', .25, .85), function () { return [P.cy(.04, .05, .03, 1.0, .98, z + .12, '#fff', 10), P.cy(.012, .012, .06, 1.0, 1.01, z + .12, '#fff', 8), P.cy(.06, .025, .09, 1.0, 1.07, z + .12, '#fff', 12)]; });
    var sp = k.mm(g, 'e_fcSpot', k.emis('#fff3d0', '#ffe2a0', 1.4), function () { return [P.box(2.6, .02, .03, 0, 2.5, z + .08)]; }); sp.castShadow = false;
    wash(k, g, 3.2, 1.9, 0, 1.6, -.47, .22);
  };

  /* e_ticket 3x2: ticket desk — staff stands behind (local z ≈ -0.5); back cabinet, logo panel, counter with screen and brochures */
  M.e_ticket = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'e_tkBack', k.wood('#5a3a26', .5), function () { return [P.box(2.9, .9, .34, 0, 0, -.82), P.box(2.94, .04, .38, 0, .9, -.82)]; });
    var lg = k.ctex('e_tkLogo', 256, 128, function (c, w, h) {
      c.fillStyle = '#1f2a44'; c.fillRect(0, 0, w, h); c.fillStyle = '#c9a24a';
      c.beginPath(); c.moveTo(w / 2 - 50, 46); c.lineTo(w / 2, 18); c.lineTo(w / 2 + 50, 46); c.closePath(); c.fill();
      for (var i = 0; i < 5; i++) c.fillRect(w / 2 - 44 + i * 21, 52, 8, 44);
      c.fillRect(w / 2 - 54, 98, 108, 8); c.fillRect(w / 2 - 50, 48, 100, 4);
    });
    glow(k, g, 'tkLogo', lg, 1.3, .65, .03, 0, 1.45, -.97, .3);
    k.mm(g, 'e_tkBroch', k.vc(.6), function () {
      var a = [], cols = ['#c8322b', '#2e6fd0', '#f2d24b', '#2fae6b', '#efe6d2'];
      for (var i = 0; i < 6; i++) a.push(P.box(.14, .2, .02, -1.2 + i * .17, .94, -.72, cols[i % cols.length], [-.25, 0, 0]));
      a.push(P.box(.3, .25, .2, .9, .94, -.82, '#2b2b30'));
      return a;
    });
    k.mm(g, 'e_tkFront', k.wood('#6a4630', .5), function () { return [P.box(2.7, 1.0, .5, 0, 0, .45), P.box(.5, 1.0, .5, -1.2, 0, -.05)]; });
    k.mm(g, 'e_tkTop', k.mat('#e9e3d8', .3), function () { return [P.box(2.8, .05, .6, 0, 1.0, .45), P.box(.56, .05, .56, -1.2, 1.0, -.05)]; });
    k.mm(g, 'e_tkTrim', k.mat('#b8913a', .3, .7), function () { return [P.box(2.72, .03, .02, 0, .82, .71), P.box(2.72, .03, .02, 0, .12, .71)]; });
    k.mm(g, 'e_tkDesk', k.vc(.4, .2), function () {
      return [P.box(.04, .3, .04, -.1, 1.05, .35, '#2b2b30'), P.box(.45, .3, .03, -.1, 1.2, .35, '#1d1d20', [-.1, 0, 0]), P.box(.3, .02, .12, -.1, 1.05, .55, '#2b2b30'),
        P.box(.18, .12, .2, .55, 1.05, .45, '#e9e9e6'), P.box(.12, .01, .08, .55, 1.17, .52, '#f4f4f2'), P.cy(.04, .05, .03, .95, 1.05, .55, '#c9a24a', 10), P.sp(.025, .95, 1.09, .55, '#c9a24a', 8)];
    });
    var sc = k.mm(g, 'e_tkScr', k.emis('#9fd0ff', '#6aa8e0', .9), function () { return [P.box(.41, .26, .005, -.1, 1.22, .368, '#fff', [-.1, 0, 0])]; }); sc.castShadow = false;
  };

  /* e_gift 2x1: souvenir shelf — mugs, mini busts, postcard racks, books, tote bags */
  M.e_gift = function (k, g, W, D, o) {
    var P = k.P, z = -.2;
    k.mm(g, 'e_gfBody', k.wood('#8a6242', .55), function () {
      var a = [P.box(1.8, .06, .5, 0, 0, z), P.box(.05, 1.9, .5, -.9, 0, z), P.box(.05, 1.9, .5, .9, 0, z), P.box(1.8, 1.9, .03, 0, 0, z - .24)];
      [.5, .95, 1.4, 1.88].forEach(function (y) { a.push(P.box(1.76, .04, .48, 0, y, z)); });
      return a;
    });
    k.mm(g, 'e_gfItems', k.vc(.55), function () {
      var a = [], i, cols = ['#c8322b', '#2e6fd0', '#f2d24b', '#2fae6b', '#efe6d2', '#1f2a44'];
      for (i = 0; i < 6; i++) { a.push(P.cy(.045, .045, .1, -.72 + i * .26, .54, z + .08, cols[i], 12)); a.push(P.tor(.03, .008, -.67 + i * .26, .6, z + .08, cols[i], [0, 0, 0], PI * 2, 10)); }
      for (i = 0; i < 4; i++) { a.push(P.cy(.05, .06, .04, -.6 + i * .4, .99, z, '#e4ded3', 10), P.sp(.07, -.6 + i * .4, 1.12, z, '#e4ded3', 10, [1.3, .6, .8]), P.sp(.045, -.6 + i * .4, 1.2, z, '#e4ded3', 10)); }
      for (i = 0; i < 9; i++) a.push(P.box(.12, .16, .02, -.75 + i * .19, 1.45, z - .1 + (i % 2) * .08, cols[(i + 2) % cols.length], [-.15, 0, 0]));
      for (i = 0; i < 10; i++) a.push(P.box(.045, .22 + (i % 3) * .03, .16, -.6 + i * .05, .1, z, cols[(i * 3) % cols.length]));
      a.push(P.box(.36, .36, .06, .45, .1, z + .05, '#e9e2d0'), P.box(.02, .14, .02, .35, .46, z + .05, '#e9e2d0'), P.box(.02, .14, .02, .55, .46, z + .05, '#e9e2d0'));
      return a;
    });
    // önde küçük kartpostal standı
    k.mm(g, 'e_gfRack', k.vc(.5, .3), function () {
      var a = [P.cy(.13, .14, .03, .62, 0, .3, '#2b2b30', 12), P.cy(.015, .015, 1.1, .62, .03, .3, '#2b2b30', 6)];
      for (var i = 0; i < 4; i++) { var t = i * PI / 2; a.push(P.box(.1, .14, .01, .62 + Math.sin(t) * .06, .75 + (i % 2) * .18, .3 + Math.cos(t) * .06, ['#7fa6c8', '#e8743b', '#efe6d2', '#2fae6b'][i], [0, t, 0])); }
      return a;
    });
  };

  /* e_mbench 2x1: backless leather museum bench, two seats facing +z */
  M.e_mbench = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'e_mbLeg', k.wood('#3a2a1e', .5), function () { return [P.box(.08, .38, .36, -.7, 0, 0), P.box(.08, .38, .36, .7, 0, 0), P.box(1.4, .05, .06, 0, .12, 0)]; });
    k.mm(g, 'e_mbTop', k.mat('#5a3a2a', .55), function () { return [P.rb(1.7, .09, .44, .03, 0, .37, 0)]; });
    k.mm(g, 'e_mbBtn', k.mat('#3a2418', .5), function () { var a = []; for (var i = 0; i < 6; i++) a.push(P.sp(.012, -.65 + i * .26, .46, 0, '#fff', 6)); return a; });
    g.userData.seats = [[-.42, 0, 0], [.42, 0, 0]]; g.userData.seatH = .46;
  };

  /* e_info 1x1: angled information lectern with a floor-plan board (no text) */
  M.e_info = function (k, g, W, D, o) {
    var P = k.P;
    var t = k.ctex('e_infoMap', 192, 140, function (c, w, h) {
      c.fillStyle = '#1f2a44'; c.fillRect(0, 0, w, h); c.strokeStyle = '#e9e3d8'; c.lineWidth = 3; c.strokeRect(14, 14, w - 28, h - 28);
      c.fillStyle = '#c9a24a'; c.fillRect(20, 20, 60, 40); c.fillStyle = '#7fa6c8'; c.fillRect(86, 20, 86, 40); c.fillStyle = '#2fae6b'; c.fillRect(20, 66, 70, 54); c.fillStyle = '#c8322b'; c.fillRect(96, 66, 76, 54);
      c.fillStyle = '#f2d24b'; c.beginPath(); c.arc(w - 34, h - 32, 7, 0, PI * 2); c.fill();
    });
    k.mm(g, 'e_infoStand', k.mat('#2b2b30', .5, .4), function () { return [P.box(.4, .04, .3, 0, 0, 0), P.box(.06, .95, .06, 0, .04, 0)]; });
    var b = panel(k, g, 'infoMap', t, .55, .4, .03, 0, -.2, 0, { emissive: '#ffffff', emissiveMap: t, emissiveIntensity: .3 });
    b.position.set(0, 1.12, .05); b.rotation.x = -.7;
  };

  /* ======================= KİTAPÇI-KAFE ======================= */
  var BOOKC = ['#7a1f22', '#1f3b5a', '#2f5a3a', '#c9a24a', '#e9e2d0', '#5a3a6a', '#c8632b', '#2b2b30', '#8a9db0', '#a8754b', '#3a7a8a', '#d96a5a'];
  function bookRow(P, a, r, x0, x1, y, z, hMax) {
    var x = x0;
    while (x < x1 - .05) {
      var w = .028 + r() * .035, h = hMax * (.68 + r() * .3), c = BOOKC[Math.floor(r() * BOOKC.length)];
      if (r() < .06 && x < x1 - .25) { a.push(P.box(.24, .05, .17, x + .12, y, z, c)); a.push(P.box(.22, .04, .16, x + .12, y + .05, z, BOOKC[Math.floor(r() * BOOKC.length)])); x += .27; continue; }
      if (r() < .05) { a.push(P.box(w, h, .17, x + w / 2 + .05, y, z, c, [0, 0, -.32])); x += .14; continue; }
      a.push(P.box(w, h, .16 + r() * .04, x + w / 2, y, z, c)); x += w + .003;
    }
  }
  /* e_bshelf 3x1: tall bookcase packed with books; kind a|b|c varies the books, kind 'ladder' adds a rolling ladder */
  M.e_bshelf = function (k, g, W, D, o) {
    var P = k.P, kind = o.kind || 'a', z = -.26;
    k.mm(g, 'e_bsBody', k.wood('#4a2f22', .55), function () {
      var a = [P.box(2.92, .08, .4, 0, 0, z), P.box(2.96, .06, .44, 0, 2.36, z), P.box(2.92, 2.36, .03, 0, 0, z - .19)];
      [-1.44, -.48, .48, 1.44].forEach(function (x) { a.push(P.box(.05, 2.36, .4, x, 0, z)); });
      [.46, .86, 1.26, 1.66, 2.04].forEach(function (y) { a.push(P.box(2.9, .03, .38, 0, y, z)); });
      return a;
    });
    k.mm(g, 'e_bsBooks' + kind, k.vc(.75), function () {
      var a = [], r = rng(kind.charCodeAt(0) * 131 + 7);
      [[.09, .34], [.49, .33], [.89, .33], [1.29, .33], [1.69, .3], [2.07, .26]].forEach(function (s, j) {
        for (var b = 0; b < 3; b++) {
          var x0 = -1.42 + b * .96, x1 = x0 + .9;
          if ((j * 3 + b + kind.length) % 7 === 3) { // süs: küre ya da saksı
            a.push(P.cy(.06, .05, .1, x0 + .2, s[0], z, '#b5653a', 10)); a.push(P.sp(.08, x0 + .2, s[0] + .16, z, '#4f7a3a', 8));
            bookRow(P, a, r, x0 + .36, x1, s[0], z, s[1]); continue;
          }
          bookRow(P, a, r, x0, x1, s[0], z, s[1]);
        }
      });
      return a;
    });
    if (kind === 'ladder') {
      k.mm(g, 'e_bsLad', k.wood('#8a6242', .5), function () {
        var a = [P.tube([.55, 0, .3], [.55, 2.3, -.05], .022, '#fff', 8), P.tube([.95, 0, .3], [.95, 2.3, -.05], .022, '#fff', 8)];
        for (var i = 1; i < 8; i++) { var t = i / 8; a.push(P.box(.4, .03, .05, .75, t * 2.3, .3 - t * .35)); }
        return a;
      });
      k.mm(g, 'e_bsRail', k.mat('#b8913a', .3, .7), function () { return [P.tube([-1.46, 2.3, -.04], [1.46, 2.3, -.04], .015, '#fff', 8)]; });
    }
  };

  /* e_counter 3x2: café counter — barista stands at local z ≈ -0.5; pastry case, espresso machine, chalk menu, pendant lamps */
  M.e_counter = function (k, g, W, D, o) {
    var P = k.P, T = k.T, ty = 1.02;
    // arka tezgâh ve raflar
    k.mm(g, 'e_ccBack', k.wood('#4a2f22', .55), function () { return [P.box(2.9, .9, .4, 0, 0, -.8), P.box(2.9, .03, .26, 0, 1.45, -.86), P.box(2.9, .03, .26, 0, 1.85, -.86)]; });
    k.mm(g, 'e_ccBackTop', k.mat('#d9c9b0', .35), function () { return [P.box(2.94, .04, .44, 0, .9, -.8)]; });
    var mt = k.ctex('e_ccMenu', 256, 160, function (c, w, h) {
      c.fillStyle = '#1e2420'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(240,240,230,.85)'; c.fillStyle = 'rgba(240,240,230,.85)'; c.lineWidth = 2.5;
      c.beginPath(); c.moveTo(28, 40); c.lineTo(32, 70); c.lineTo(58, 70); c.lineTo(62, 40); c.closePath(); c.stroke(); c.beginPath(); c.arc(66, 54, 7, -PI / 2, PI / 2); c.stroke();
      for (var i = 0; i < 3; i++) { c.beginPath(); c.moveTo(38 + i * 8, 34); c.quadraticCurveTo(34 + i * 8, 26, 40 + i * 8, 18); c.stroke(); }
      c.beginPath(); c.moveTo(30, 120); c.quadraticCurveTo(48, 92, 66, 120); c.quadraticCurveTo(48, 128, 30, 120); c.stroke();
      for (i = 0; i < 4; i++) { c.fillRect(96, 30 + i * 30, 90 + (i % 2) * 20, 4); c.fillRect(212, 30 + i * 30, 22, 4); }
      c.fillStyle = 'rgba(242,210,75,.9)'; c.fillRect(96, 140, 140, 3);
    });
    panel(k, g, 'ccMenu', mt, 1.3, .8, .03, -.6, 1.95, -.99);
    k.mm(g, 'e_ccMenuF', k.wood('#8a6242', .5), function () { return [P.box(1.38, .05, .05, -.6, 1.92, -.98), P.box(1.38, .05, .05, -.6, 2.75, -.98)]; });
    var jar = k.lathe('e_ccJar', [[0, 0], [.05, 0], [.055, .02], [.055, .14], [.035, .16], [.035, .18], [0, .18]], 12);
    k.mm(g, 'e_ccShelfIt', k.vc(.4), function () {
      var a = [], cols = ['#6a3a1e', '#a8754b', '#3a2418', '#c9a24a'];
      for (var i = 0; i < 6; i++) a.push(P.geo(jar, .3 + i * .19, 1.48, -.86, cols[i % 4]));
      for (i = 0; i < 6; i++) { a.push(P.cy(.045, .04, .09, -1.25 + i * .18, 1.48, -.86, '#f4f1ea', 10)); a.push(P.cy(.045, .04, .09, -1.25 + i * .18, 1.88, -.86, i % 2 ? '#2f5a3a' : '#f4f1ea', 10)); }
      for (i = 0; i < 4; i++) a.push(P.box(.12, .22, .08, .45 + i * .2, 1.88, -.86, ['#2f5a3a', '#c8632b', '#e9e2d0', '#7a1f22'][i]));
      return a;
    });
    // espresso makinesi ve öğütücü (arka tezgâhta)
    k.mm(g, 'e_ccEsp', k.mat('#c0c4ca', .25, .85), function () {
      return [P.rb(.7, .42, .4, .04, .7, .94, -.8), P.box(.66, .04, .3, .7, 1.36, -.82), P.cy(.035, .03, .08, .55, 1.05, -.56, '#fff', 8, [PI / 2, 0, 0]), P.cy(.035, .03, .08, .85, 1.05, -.56, '#fff', 8, [PI / 2, 0, 0]),
        P.cy(.07, .06, .2, -.05, .94, -.8, '#fff', 10), P.cy(.08, .05, .14, -.05, 1.14, -.8, '#fff', 10)];
    });
    k.mm(g, 'e_ccEspB', k.mat('#1d1d20', .4, .3), function () { return [P.box(.6, .03, .2, .7, .97, -.6), P.cy(.012, .012, .1, .55, .98, -.56, '#fff', 6), P.cy(.012, .012, .1, .85, .98, -.56, '#fff', 6)]; });
    k.mm(g, 'e_ccCups', k.mat('#f4f1ea', .35), function () { var a = []; for (var i = 0; i < 5; i++) a.push(P.cy(.04, .032, .06, .48 + i * .11, 1.38, -.82, '#fff', 10)); return a; });
    // ön tezgâh
    k.mm(g, 'e_ccFront', k.wood('#6a4630', .55), function () {
      var a = [P.box(2.86, ty - .04, .56, 0, 0, .44)];
      for (var i = 0; i < 6; i++) a.push(P.box(.4, .7, .02, -1.2 + i * .48, .14, .73));
      return a;
    });
    k.mm(g, 'e_ccTop', k.mat('#d9c9b0', .3), function () { return [P.box(2.96, .05, .64, 0, ty - .04, .44)]; });
    // pasta vitrini
    k.mm(g, 'e_ccCase', k.mat('#2b2b30', .4, .4), function () { return [P.box(.9, .05, .5, -.85, ty, .42), P.box(.9, .02, .5, -.85, ty + .4, .42)]; });
    var cg = k.B(g, .88, .36, .48, -.85, ty + .04, .42, '#fff', { mat: k.glass(), sharp: true }); cg.castShadow = false; cg.renderOrder = 2;
    k.mm(g, 'e_ccCakes', k.vc(.6), function () {
      var a = [], cols = [['#6a3a1e', '#f4ead6'], ['#e8c06a', '#f4f1ea'], ['#d96a8a', '#fff0f4'], ['#3a2418', '#c8322b']];
      for (var i = 0; i < 4; i++) { var x = -1.18 + i * .22; a.push(P.cy(.08, .08, .08, x, ty + .06, .44, cols[i][0], 14), P.cy(.081, .081, .02, x, ty + .14, .44, cols[i][1], 14)); }
      for (i = 0; i < 5; i++) a.push(P.sp(.04, -1.2 + i * .17, ty + .26, .4, '#d8a24a', 8, [1.6, .7, 1]));
      return a;
    });
    // kasa, tip kavanozu, süt sürahisi
    k.mm(g, 'e_ccReg', k.vc(.4, .2), function () {
      return [P.box(.3, .08, .26, .75, ty, .4, '#2b2b30'), P.box(.26, .2, .03, .75, ty + .08, .32, '#1d1d20', [-.3, 0, 0]), P.cy(.06, .06, .14, .3, ty, .55, '#e6f4ff', 10),
        P.cy(.05, .045, .12, 1.15, ty, .4, '#c0c4ca', 10), P.box(.12, .14, .06, .1, ty, .55, '#2f5a3a')];
    });
    var rs = k.mm(g, 'e_ccRegS', k.emis('#9fe0b0', '#5ac080', .8), function () { return [P.box(.22, .14, .005, .75, ty + .11, .335, '#fff', [-.3, 0, 0])]; }); rs.castShadow = false;
    // sarkıt lambalar
    [-.9, 0, .9].forEach(function (x, i) {
      var c = k.mm(g, 'e_ccPend' + i, k.mat('#1d1d20', .5, .4), function () { return [P.cy(.006, .006, 1.0, x, 1.85, .45, '#fff', 6), P.cy(.05, .17, .16, x, 1.7, .45, '#fff', 14)]; });
      var b = k.mm(g, 'e_ccBulb' + i, k.emis('#ffe2a8', '#ffcf7a', 2.0), function () { return [P.sp(.05, x, 1.68, .45, '#fff', 10)]; });
      c.castShadow = false; b.castShadow = false;
    });
    void T;
  };

  /* bentwood bistro chair facing +z (merged), seat top ~ .46 */
  function bistroChair(P, a, x, z, face, col) {
    var s = Math.sin(face), c = Math.cos(face);
    function p(lx, y, lz) { return [x + lx * c + lz * s, y, z - lx * s + lz * c]; }
    a.push(P.cy(.2, .2, .045, x, .42, z, col, 16));
    [[-.14, -.14], [.14, -.14], [-.14, .14], [.14, .14]].forEach(function (q) { var t = p(q[0], .42, q[1]), b = p(q[0] * 1.25, 0, q[1] * 1.25); a.push(P.tube(b, t, .017, col, 6)); });
    var b0 = p(-.15, .44, -.16), b1 = p(.15, .44, -.16), t0 = p(-.15, .88, -.2), t1 = p(.15, .88, -.2);
    a.push(P.tube(b0, t0, .016, col, 6), P.tube(b1, t1, .016, col, 6), P.tube(t0, t1, .02, col, 6), P.tube(p(-.15, .7, -.185), p(.15, .7, -.185), .014, col, 6));
    a.push(P.tube(p(-.14, .2, -.14), p(.14, .2, -.14), .01, col, 6), P.tube(p(-.14, .2, .14), p(.14, .2, .14), .01, col, 6));
  }
  /* e_ctable 2x2: round café table with two bistro chairs (seats at x = ±0.62 facing the table) and coffee cups */
  M.e_ctable = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'e_ctChairs', k.wood('#3a2418', .5), function () { var a = []; bistroChair(P, a, -.62, 0, PI / 2, '#fff'); bistroChair(P, a, .62, 0, -PI / 2, '#fff'); return a; });
    k.mm(g, 'e_ctBase', k.mat('#1d1d20', .45, .5), function () { return [P.cy(.22, .24, .03, 0, 0, 0, '#fff', 16), P.cy(.035, .035, .7, 0, .03, 0, '#fff', 8)]; });
    k.mm(g, 'e_ctTop', k.mat('#e9e3d8', .3, .05), function () { return [P.cy(.38, .38, .035, 0, .72, 0, '#fff', 24)]; });
    k.mm(g, 'e_ctItems', k.vc(.4), function () {
      return [P.cy(.07, .06, .012, -.2, .755, .05, '#f4f1ea', 14), P.cy(.04, .032, .06, -.2, .767, .05, '#f4f1ea', 10), P.cy(.034, .034, .005, -.2, .825, .05, '#5a3620', 10),
        P.cy(.07, .06, .012, .2, .755, -.05, '#f4f1ea', 14), P.cy(.04, .032, .06, .2, .767, -.05, '#2f5a3a', 10), P.cy(.034, .034, .005, .2, .825, -.05, '#5a3620', 10),
        P.box(.14, .03, .2, .02, .755, .2, '#7a1f22', [0, .3, 0]), P.box(.13, .006, .19, .02, .786, .2, '#f4ead6', [0, .3, 0]),
        P.cy(.03, .025, .1, 0, .755, -.22, '#e6f4ff', 8), P.sp(.035, 0, .87, -.22, '#e86a8a', 8)];
    });
    g.userData.seats = [[-.62, 0, PI / 2], [.62, 0, -PI / 2]]; g.userData.seatH = .46;
  };

  /* e_armchair 1x1: velvet wingback reading chair facing +z with a brass floor lamp behind */
  M.e_armchair = function (k, g, W, D, o) {
    var P = k.P, col = o.col || '#7a3a2a';
    k.mm(g, 'e_acBody' + col, k.mat(col, .9), function () {
      return [P.rb(.72, .3, .66, .06, 0, .12, .02), P.rb(.6, .1, .56, .04, 0, .4, .06), P.rb(.72, .72, .16, .06, 0, .38, -.27, '#fff', [-.12, 0, 0]),
        P.rb(.13, .26, .62, .05, -.32, .4, .02), P.rb(.13, .26, .62, .05, .32, .4, .02), P.rb(.1, .34, .24, .04, -.33, .72, -.18, '#fff', [0, .25, 0]), P.rb(.1, .34, .24, .04, .33, .72, -.18, '#fff', [0, -.25, 0])];
    });
    k.mm(g, 'e_acLegs', k.wood('#3a2418', .5), function () { var a = []; legs4(.3, .26, function (x, z) { a.push(P.cy(.025, .02, .12, x, 0, z, '#fff', 8)); }); return a; });
    k.mm(g, 'e_acLamp', k.mat('#b8913a', .3, .7), function () { return [P.cy(.1, .11, .03, -.38, 0, -.38, '#fff', 12), P.cy(.012, .012, 1.42, -.38, .03, -.38, '#fff', 6), P.tube([-.38, 1.45, -.38], [-.2, 1.55, -.2], .01, '#fff', 6)]; });
    var sh = k.mm(g, 'e_acShade', k.emis('#f2e2bc', '#ffd890', .7, .8), function () { return [P.cy(.07, .13, .16, -.2, 1.42, -.2, '#fff', 14)]; }); sh.castShadow = false;
    g.userData.seats = [[0, .04, 0]]; g.userData.seatH = .48;
  };

  /* e_btable 2x1: book display table with stacks, open books and small card stands; lower shelf with more books */
  M.e_btable = function (k, g, W, D, o) {
    var P = k.P, kind = o.kind || 'a';
    k.mm(g, 'e_btBody', k.wood('#8a6242', .55), function () {
      var a = [P.box(1.8, .05, .76, 0, .76, 0), P.box(1.7, .03, .66, 0, .2, 0)];
      legs4(.84, .33, function (x, z) { a.push(P.box(.06, .76, .06, x, 0, z)); });
      return a;
    });
    k.mm(g, 'e_btBooks' + kind, k.vc(.7), function () {
      var a = [], r = rng(kind.charCodeAt(0) * 17 + 3), i, j;
      for (i = 0; i < 5; i++) {
        var x = -.7 + i * .35, n = 2 + Math.floor(r() * 4), y = .81;
        for (j = 0; j < n; j++) { var h = .03 + r() * .015; a.push(P.box(.2 + r() * .04, h, .28, x + (r() - .5) * .02, y, -.15 + (r() - .5) * .02, BOOKC[Math.floor(r() * BOOKC.length)], [0, (r() - .5) * .2, 0])); y += h; }
        a.push(P.box(.17, .26, .03, x, .81, .2, BOOKC[(i * 5 + 2) % BOOKC.length], [-.25, 0, 0]));
        a.push(P.box(.03, .1, .03, x, .81, .27, '#2b2b30'));
      }
      for (i = 0; i < 2; i++) { a.push(P.box(.34, .015, .24, -.45 + i * .9, .81, .22, '#f4ead6', [0, 0, i ? .05 : -.05])); }
      bookRow(P, a, r, -.82, .82, .23, 0, .22);
      return a;
    });
  };

  /* e_sdesk 2x1: book signing table — chair behind (sitter faces +z), green cloth, stacks of a fictional autobiography, roll-up banner */
  M.e_sdesk = function (k, g, W, D, o) {
    var P = k.P;
    var bc = k.ctex('e_sdCover', 128, 180, function (c, w, h) {
      var gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#1f2a44'); gr.addColorStop(1, '#0f1626'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
      c.fillStyle = '#f2d24b'; for (var i = 0; i < 3; i++) { var cx = 30 + i * 34, cy = 24; c.beginPath(); for (var j = 0; j < 10; j++) { var a = -PI / 2 + j * PI / 5, rr = j % 2 ? 4 : 9; c.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } c.closePath(); c.fill(); }
      c.fillStyle = '#e9e2d0'; c.beginPath(); c.arc(64, 82, 14, 0, PI * 2); c.fill();
      c.beginPath(); c.moveTo(42, 150); c.lineTo(50, 100); c.lineTo(78, 100); c.lineTo(88, 150); c.closePath(); c.fill();
      c.fillStyle = '#f4f4f2'; c.beginPath(); c.arc(96, 150, 10, 0, PI * 2); c.fill();
      c.fillStyle = '#c8322b'; c.fillRect(0, h - 12, w, 12);
    });
    var cm = k.texMat('e_sdCoverM', bc, { roughness: .6 });
    // sandalye (arkada)
    k.mm(g, 'e_sdChair', k.wood('#3a2418', .5), function () {
      var a = [P.box(.46, .05, .42, 0, .42, -.3), P.box(.44, .5, .05, 0, .47, -.5, '#fff', [-.06, 0, 0])];
      legs4(.2, .18, function (x, z) { a.push(P.box(.04, .42, .04, x, 0, -.3 + z)); });
      return a;
    });
    k.mm(g, 'e_sdTable', k.wood('#5a3a26', .5), function () { var a = [P.box(1.5, .04, .5, 0, .72, .2)]; legs4(.7, .2, function (x, z) { a.push(P.box(.05, .72, .05, x, 0, .2 + z)); }); return a; });
    k.mm(g, 'e_sdCloth', k.mat('#2f5a3a', .9), function () { return [P.box(1.56, .02, .56, 0, .76, .2), P.box(1.56, .5, .02, 0, .28, .48), P.box(1.56, .03, .02, 0, .26, .485)]; });
    // kitap yığınları: kapak üstte
    [[-.5, 5], [.5, 4]].forEach(function (s, i) {
      k.mm(g, 'e_sdStack' + i, k.mat('#1f2a44', .6), function () { return [P.box(.2, .03 * s[1], .28, s[0], .78, .2)]; });
      var top = k.add(g, new k.T.PlaneGeometry(.2, .28), '#fff', { mat: cm }, s[0], .78 + .03 * s[1] + .002, .2); top.rotation.x = -PI / 2;
    });
    var ob = k.add(g, new k.T.PlaneGeometry(.17, .24), '#fff', { mat: cm }, .05, .9, .42); ob.rotation.x = -.35; ob.castShadow = false;
    k.mm(g, 'e_sdProp', k.vc(.4, .2), function () {
      return [P.box(.04, .12, .03, .05, .78, .44, '#1f2a44'), P.cy(.03, .03, .1, -.15, .78, .32, '#2b2b30', 8), P.cy(.004, .004, .14, -.15, .86, .32, '#c9a24a', 6), P.cy(.035, .03, .11, .25, .78, .1, '#e6f4ff', 8), P.box(.18, .01, .12, .18, .78, .36, '#f4f4f2')];
    });
    // roll-up afiş
    k.mm(g, 'e_sdBanS', k.mat('#c0c4ca', .3, .8), function () { return [P.box(.42, .06, .1, .8, 0, -.3), P.cy(.008, .008, 1.9, .8, .06, -.33, '#fff', 6)]; });
    var bn = panel(k, g, 'sdBan', bc, .38, 1.5, .01, .8, .32, -.28); bn.castShadow = false;
    g.userData.seats = [[0, -.28, 0]]; g.userData.seatH = .47;
  };

  /* e_ltable 1x1: small side table with a reading lamp and a stack of books */
  M.e_ltable = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'e_ltBody', k.wood('#5a3a26', .5), function () { return [P.cy(.3, .3, .04, 0, .5, 0, '#fff', 20), P.cy(.04, .04, .5, 0, 0, 0, '#fff', 8), P.cy(.18, .2, .03, 0, 0, 0, '#fff', 14)]; });
    k.mm(g, 'e_ltIt', k.vc(.6), function () { return [P.box(.2, .04, .14, .1, .54, .08, '#7a1f22'), P.box(.19, .035, .13, .1, .58, .08, '#1f3b5a'), P.cy(.035, .03, .07, -.12, .54, .12, '#f4f1ea', 10), P.cy(.05, .06, .04, -.08, .54, -.12, '#2b2b30', 10), P.cy(.008, .008, .26, -.08, .58, -.12, '#2b2b30', 6)]; });
    var sh = k.mm(g, 'e_ltShade', k.emis('#f2e2bc', '#ffd890', .7, .8), function () { return [P.cy(.06, .1, .12, -.08, .8, -.12, '#fff', 12)]; }); sh.castShadow = false;
  };

  /* ======================= GALERİ ======================= */
  var FRAMEC = { grid: '#141414', circles: '#f4f4f2', blocks: '#2b1d14', waves: '#c9b48a', splash: '#f4f4f2', stripes: '#141414', dots: '#141414', tri: '#c9b48a' };
  /* framed canvas on a wall with track spots and a wash of light (x local, z = wall plane) */
  function hangArt(k, g, kind, x, cy, z, dir, sold) {
    var P = k.P, tall = !!ARTDIM[kind], cw = tall ? .9 : 1.45, ch = tall ? 1.25 : 1.04, fc = FRAMEC[kind] || '#141414', f = .04;
    var gg = new k.T.Group(); gg.position.set(x, 0, z); gg.rotation.y = dir || 0; g.add(gg);
    k.mm(gg, 'e_arFr' + (tall ? 'T' : 'W') + fc, k.mat(fc, .45, .1), function () {
      return [P.box(cw + f * 2, f, .05, 0, cy + ch / 2, .02), P.box(cw + f * 2, f, .05, 0, cy - ch / 2 - f, .02), P.box(f, ch, .05, -cw / 2 - f / 2, cy - ch / 2, .02), P.box(f, ch, .05, cw / 2 + f / 2, cy - ch / 2, .02)];
    });
    glow(k, gg, 'ar' + kind, artTex(k, kind), cw, ch, .025, 0, cy - ch / 2, .02, .22);
    k.mm(gg, 'e_arLbl' + (tall ? 'T' : 'W'), k.vc(.6), function () { return [P.box(.12, .08, .01, cw / 2 + .2, 1.2, .005, '#f4f4f2'), P.box(.08, .006, .012, cw / 2 + .2, 1.25, .007, '#3a3a3e'), P.box(.07, .005, .012, cw / 2 + .19, 1.22, .007, '#8a8a8e')]; });
    if (sold) k.mm(gg, 'e_arSold' + (tall ? 'T' : 'W'), k.mat('#d42a2a', .5), function () { return [P.cy(.018, .018, .01, cw / 2 + .2, 1.14, .01, '#fff', 10, [PI / 2, 0, 0])]; });
    wash(k, gg, cw + 1.1, ch + 1.0, 0, cy + .12, .004, .3);
  }
  /* e_art 2x1: wall artwork (kind = grid|circles|blocks|waves|splash|stripes|dots|tri), ceiling track spots; o.style 'sold' adds a red dot */
  M.e_art = function (k, g, W, D, o) {
    var P = k.P, kind = o.kind || 'grid';
    hangArt(k, g, kind, 0, 1.5, -.47, 0, o.style === 'sold');
    k.mm(g, 'e_arTrack', k.mat('#1d1d20', .4, .5), function () {
      return [P.box(1.9, .03, .04, 0, 2.7, -.1), P.tube([-.45, 2.69, -.1], [-.4, 2.55, .02], .012, '#fff', 6), P.tube([.45, 2.69, -.1], [.4, 2.55, .02], .012, '#fff', 6),
        P.cy(.04, .05, .14, -.4, 2.42, .05, '#fff', 10, [-.7, 0, 0]), P.cy(.04, .05, .14, .4, 2.42, .05, '#fff', 10, [-.7, 0, 0])];
    }).castShadow = false;
  };

  /* e_part 3x1: freestanding white partition wall with an artwork on each face */
  M.e_part = function (k, g, W, D, o) {
    var P = k.P, kind = o.kind || 'waves', back = { waves: 'dots', dots: 'circles', circles: 'stripes', stripes: 'grid', grid: 'waves', blocks: 'tri', tri: 'splash', splash: 'blocks' }[kind] || 'grid';
    k.mm(g, 'e_ptWall', k.mat('#f6f5f1', .9), function () { return [P.box(2.9, 2.36, .16, 0, .06, 0)]; });
    k.mm(g, 'e_ptBase', k.mat('#3a3a3e', .6), function () { return [P.box(2.92, .06, .18, 0, 0, 0)]; });
    hangArt(k, g, kind, 0, 1.45, .08, 0, false);
    hangArt(k, g, back, 0, 1.45, -.08, PI, true);
  };

  /* e_sculpt 1x1: white plinth with an abstract sculpture; kind = knot|rings|stack|head */
  M.e_sculpt = function (k, g, W, D, o) {
    var P = k.P, T = k.T, kind = o.kind || 'knot';
    var top = plinth(k, g, .5, 1.0, '#f6f5f1');
    if (kind === 'knot') {
      var kn = k.add(g, new T.TorusKnotGeometry(.15, .045, 90, 10, 2, 3), '#c8322b', { r: .22, m: .35 }, 0, top + .26, 0); kn.rotation.set(.4, .3, 0);
      k.mm(g, 'e_skPin', k.mat('#1d1d20', .4, .6), function () { return [P.cy(.012, .012, .1, 0, top, 0, '#fff', 6)]; });
    } else if (kind === 'rings') {
      k.mm(g, 'e_skRings', k.mat('#b8bfc6', .22, .55), function () { return [P.tor(.17, .03, 0, top + .24, 0, '#fff', [0, 0, 0], PI * 2, 28), P.tor(.17, .03, 0, top + .24, 0, '#fff', [0, PI / 2, 0], PI * 2, 28), P.tor(.17, .03, 0, top + .24, 0, '#fff', [PI / 2, 0, 0], PI * 2, 28)]; });
      k.mm(g, 'e_skRingB', k.mat('#c9a24a', .2, .9), function () { return [P.sp(.06, 0, top + .24, 0, '#fff', 14), P.cy(.02, .03, .06, 0, top, 0, '#fff', 8)]; });
    } else if (kind === 'stack') {
      k.mm(g, 'e_skStack', k.vc(.4, .05), function () { return [P.sp(.16, 0, top + .09, 0, '#2b2b30', 14, [1.2, .55, 1]), P.sp(.12, .03, top + .24, 0, '#e9e2d0', 14, [1.25, .55, 1]), P.sp(.09, -.02, top + .36, .01, '#8a7a6a', 12, [1.3, .55, 1]), P.sp(.06, .02, top + .45, 0, '#f4f4f2', 10, [1.3, .6, 1])]; });
    } else {
      var fm = k.tmat('e_facet', function () { return new T.MeshStandardMaterial({ color: '#b07a3a', roughness: .35, metalness: .65, flatShading: true }); });
      var hd = k.add(g, new T.IcosahedronGeometry(.2, 1), '#fff', { mat: fm }, 0, top + .32, 0); hd.scale.set(.85, 1.15, .95);
      k.add(g, new T.CylinderGeometry(.06, .09, .14, 6), '#fff', { mat: fm }, 0, top + .07, 0);
    }
  };

  /* e_bigsculpt 2x2: large polished-steel ring sculpture with an inner gold ring and a sphere, on a low black base */
  M.e_bigsculpt = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'e_bgBase', k.mat('#1d1d20', .35, .3), function () { return [P.cy(.72, .76, .12, 0, 0, 0, '#fff', 32)]; });
    var r1 = k.mm(g, 'e_bgRing', k.mat('#b8bfc6', .22, .55), function () { return [P.tor(.78, .085, 0, 0, 0, '#fff', [0, 0, 0], PI * 2, 48)]; });
    r1.position.set(0, .95, 0); r1.rotation.set(0, .6, .12);
    var r2 = k.mm(g, 'e_bgRing2', k.mat('#c9a24a', .2, .9), function () { return [P.tor(.48, .05, 0, 0, 0, '#fff', [0, 0, 0], PI * 1.6, 40)]; });
    r2.position.set(0, .95, 0); r2.rotation.set(PI / 2.4, .9, 0);
    k.mm(g, 'e_bgCore', k.mat('#c8322b', .25, .3), function () { return [P.sp(.16, 0, .95, 0, '#fff', 18)]; });
    k.mm(g, 'e_bgFoot', k.mat('#b8bfc6', .22, .55), function () { return [P.cy(.07, .1, .14, 0, .12, 0, '#fff', 12)]; });
  };

  /* e_cbar 2x2: opening-night drinks table (bartender stands at local z ≈ -0.5): white cloth, flutes, bottles in ice, canapés, flowers */
  M.e_cbar = function (k, g, W, D, o) {
    var P = k.P, ty = .92;
    k.mm(g, 'e_cbCab', k.mat('#e9e7e2', .6), function () { return [P.box(1.9, .85, .34, 0, 0, -.82), P.box(1.94, .04, .38, 0, .85, -.82)]; });
    k.mm(g, 'e_cbCloth', k.mat('#f6f5f1', .85), function () { return [P.box(1.9, ty - .02, .62, 0, .02, .38), P.box(1.94, .03, .66, 0, ty - .03, .38)]; });
    var fl = k.lathe('e_cbFlute', [[0, 0], [.03, 0], [.03, .006], [.004, .012], [.004, .1], [.018, .12], [.024, .2], [.022, .24], [0, .24]], 10);
    k.mm(g, 'e_cbFlutes', k.mat('#eef4f6', .08, .2), function () {
      var a = [];
      for (var r = 0; r < 3; r++) for (var i = 0; i < 7; i++) a.push(P.geo(fl, -.75 + i * .1 + (r % 2) * .05, ty, .2 + r * .1));
      for (i = 0; i < 4; i++) a.push(P.geo(fl, .4 + i * .1, .89, -.78));
      return a;
    });
    k.mm(g, 'e_cbBubbly', k.mat('#f2d27a', .2, .1, '#c9a24a', .25), function () {
      var a = [];
      for (var r = 0; r < 3; r++) for (var i = 0; i < 7; i++) a.push(P.cy(.021, .016, .08, -.75 + i * .1 + (r % 2) * .05, ty + .13, .2 + r * .1, '#fff', 8));
      return a;
    });
    k.mm(g, 'e_cbBottles', k.vc(.3, .2), function () {
      var a = [];
      [[.25, .3], [.4, .45], [-.3, -.8], [-.15, -.8]].forEach(function (p, i) {
        var y = i < 2 ? ty + .04 : .89;
        a.push(P.cy(.04, .04, .22, p[0], y, p[1], '#1f3b2a', 10), P.cy(.015, .04, .07, p[0], y + .22, p[1], '#1f3b2a', 10), P.cy(.016, .016, .05, p[0], y + .29, p[1], '#c9a24a', 8));
      });
      a.push(P.cy(.12, .1, .2, .32, ty, .38, '#c0c4ca', 16));
      for (var i = 0; i < 6; i++) a.push(P.box(.04, .04, .04, .26 + (i % 3) * .05, ty + .19, .33 + Math.floor(i / 3) * .08, '#e6f4ff'));
      return a;
    });
    k.mm(g, 'e_cbFood', k.vc(.6), function () {
      var a = [P.box(.5, .02, .28, .7, ty, .35, '#2b2b30')], cols = ['#e8c06a', '#c8322b', '#2f5a3a', '#f4ead6'];
      for (var i = 0; i < 8; i++) a.push(P.box(.05, .03, .05, .52 + (i % 4) * .12, ty + .02, .28 + Math.floor(i / 4) * .12, cols[i % 4]));
      a.push(P.cy(.06, .045, .28, -.5, .89, -.82, '#f4f4f2', 12));
      a.push(P.tube([-.5, 1.15, -.82], [-.62, 1.55, -.84], .008, '#3a5a2a', 6), P.tube([-.5, 1.15, -.82], [-.4, 1.6, -.8], .008, '#3a5a2a', 6), P.tube([-.5, 1.15, -.82], [-.52, 1.7, -.86], .008, '#3a5a2a', 6));
      a.push(P.sp(.05, -.62, 1.56, -.84, '#f4f4f2', 8), P.sp(.05, -.4, 1.61, -.8, '#e86a8a', 8), P.sp(.05, -.52, 1.71, -.86, '#f4f4f2', 8));
      return a;
    });
  };

  /* e_htable 1x1: standing cocktail table with a white stretch cover and two glasses */
  M.e_htable = function (k, g, W, D, o) {
    var P = k.P, col = o.col || '#f6f5f1';
    k.mm(g, 'e_htCover' + col, k.mat(col, .85), function () { return [P.cy(.3, .3, .03, 0, 1.06, 0, '#fff', 24), P.cy(.3, .06, .25, 0, .82, 0, '#fff', 20), P.cy(.06, .06, .52, 0, .3, 0, '#fff', 14), P.cy(.06, .26, .3, 0, 0, 0, '#fff', 20)]; });
    var fl = k.lathe('e_cbFlute', [[0, 0], [.03, 0], [.03, .006], [.004, .012], [.004, .1], [.018, .12], [.024, .2], [.022, .24], [0, .24]], 10);
    k.mm(g, 'e_htGl', k.mat('#eef4f6', .08, .2), function () { return [P.geo(fl, .1, 1.09, .05), P.geo(fl, -.08, 1.09, -.1)]; });
    k.mm(g, 'e_htLiq', k.mat('#f2d27a', .2, .1, '#c9a24a', .25), function () { return [P.cy(.021, .016, .08, .1, 1.22, .05, '#fff', 8), P.cy(.021, .016, .06, -.08, 1.22, -.1, '#fff', 8)]; });
    k.mm(g, 'e_htNap', k.mat('#c8322b', .8), function () { return [P.box(.12, .01, .12, -.1, 1.09, .12, '#fff', [0, .4, 0])]; });
  };

  /* e_gbench 2x1: minimalist oak slab bench on black steel legs, two seats facing +z */
  M.e_gbench = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'e_gbLeg', k.mat('#1d1d20', .4, .5), function () { var a = []; [-.7, .7].forEach(function (x) { a.push(P.box(.05, .4, .05, x, 0, -.16), P.box(.05, .4, .05, x, 0, .16), P.box(.05, .05, .37, x, .36, 0), P.box(.05, .03, .37, x, 0, 0)); }); return a; });
    k.mm(g, 'e_gbTop', k.wood('#c9a77c', .5), function () { return [P.box(1.75, .07, .44, 0, .41, 0)]; });
    g.userData.seats = [[-.42, 0, 0], [.42, 0, 0]]; g.userData.seatH = .48;
  };

  /* e_cdesk 2x1: gallery reception desk — white block with oak top, catalogues, laptop, guest book, vase */
  M.e_cdesk = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'e_cdBody', k.mat('#f6f5f1', .7), function () { return [P.box(1.7, .95, .55, 0, 0, -.05)]; });
    k.mm(g, 'e_cdTop', k.wood('#c9a77c', .5), function () { return [P.box(1.76, .04, .6, 0, .95, -.05)]; });
    k.mm(g, 'e_cdBase', k.mat('#3a3a3e', .6), function () { return [P.box(1.66, .06, .5, 0, 0, -.06)]; });
    k.mm(g, 'e_cdIt', k.vc(.4, .2), function () {
      var a = [], cols = ['#c8322b', '#1f3b5a', '#f2c21b', '#2a7f8a'];
      for (var i = 0; i < 4; i++) a.push(P.box(.2, .015 * (3 + i), .27, -.62 + i * .22, .99, .05, cols[i]));
      a.push(P.box(.32, .015, .22, .35, .99, -.05, '#c0c4ca'), P.box(.32, .2, .012, .35, 1.0, -.16, '#c0c4ca', [-.25, 0, 0]));
      a.push(P.box(.26, .02, .2, .05, .99, .12, '#2b1d14'), P.box(.24, .005, .18, .05, 1.01, .12, '#f4ead6'));
      a.push(P.cy(.05, .04, .3, .72, .99, -.12, '#2b2b30', 12), P.tube([.72, 1.28, -.12], [.6, 1.6, -.1], .006, '#5a4a3a', 5), P.tube([.72, 1.28, -.12], [.82, 1.65, -.16], .006, '#5a4a3a', 5));
      a.push(P.sp(.03, .6, 1.6, -.1, '#f4f4f2', 6), P.sp(.03, .82, 1.65, -.16, '#f4f4f2', 6));
      return a;
    });
    var sc = k.mm(g, 'e_cdScr', k.emis('#cfe6ff', '#9fc8f0', .7), function () { return [P.box(.29, .17, .004, .35, 1.02, -.152, '#fff', [-.25, 0, 0])]; }); sc.castShadow = false;
  };

  /* ======================= TİYATRO ======================= */
  /* e_stage 8x3 (walkable): plank deck, footlights, painted backdrop (night forest and castle), set pieces, valance and light batten */
  M.e_stage = function (k, g, W, D, o) {
    var P = k.P, T = k.T, hw = W / 2, hd = D / 2;
    var dt = k.ctex('e_stDeck', 256, 256, function (c, w, h) {
      c.fillStyle = '#6b4a30'; c.fillRect(0, 0, w, h);
      var r = rng(3);
      for (var i = 0; i < 8; i++) { c.fillStyle = 'rgba(' + (r() < .5 ? '0,0,0,' : '255,220,170,') + (r() * .08).toFixed(3) + ')'; c.fillRect(0, i * 32, w, 32); c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(0, i * 32, w, 1.5); }
      noise(c, w, h, .06, 2200, 2, 5);
    }, W / 2, D / 2);
    var deck = new T.Mesh(new T.BoxGeometry(W, .05, D - .1), k.texMat('e_stDeckM', dt, { roughness: .55 }));
    deck.position.set(0, .025, -.05); deck.receiveShadow = true; g.add(deck);
    k.mm(g, 'e_stEdge', k.mat('#1d1414', .6), function () { return [P.box(W, .06, .1, 0, 0, hd - .05)]; });
    var fl = k.mm(g, 'e_stFoot', k.emis('#fff0c8', '#ffd890', 1.8), function () { var a = []; for (var x = -hw + .3; x < hw; x += .5) a.push(P.cy(.05, .06, .05, x, .05, hd - .12, '#fff', 8)); return a; });
    fl.castShadow = false;
    // fon perdesi: gece ormanı, ay ve şato (yazısız)
    var bt = k.ctex('e_stBack', 512, 180, function (c, w, h) {
      var gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#141a3a'); gr.addColorStop(1, '#3a3f6a'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
      var r = rng(8), i;
      for (i = 0; i < 60; i++) { c.fillStyle = 'rgba(255,255,230,' + (.3 + r() * .6).toFixed(2) + ')'; c.fillRect(r() * w, r() * h * .6, 1.5, 1.5); }
      c.fillStyle = '#f4ecc8'; c.beginPath(); c.arc(w * .78, h * .22, 18, 0, PI * 2); c.fill(); c.fillStyle = 'rgba(244,236,200,.18)'; c.beginPath(); c.arc(w * .78, h * .22, 30, 0, PI * 2); c.fill();
      c.fillStyle = '#23284a'; c.fillRect(w * .44, h * .3, 70, h * .5); c.fillRect(w * .41, h * .22, 18, h * .6); c.fillRect(w * .55, h * .2, 18, h * .6);
      for (i = 0; i < 4; i++) c.fillRect(w * .44 + i * 18, h * .26, 10, 10);
      c.fillStyle = '#f2d27a'; c.fillRect(w * .48, h * .45, 6, 9); c.fillRect(w * .52, h * .52, 6, 9);
      [['#1a2a2a', .62], ['#13201f', .72]].forEach(function (L, j) {
        c.fillStyle = L[0];
        for (i = 0; i < 18; i++) { var x = i * 30 + j * 14 + r() * 8, th = 40 + r() * 50; c.beginPath(); c.moveTo(x - 16, h * L[1] + 30); c.lineTo(x, h * L[1] - th + 30); c.lineTo(x + 16, h * L[1] + 30); c.fill(); }
        c.fillRect(0, h * L[1] + 28, w, h);
      });
    });
    glow(k, g, 'stBack', bt, W - .2, 2.5, .04, 0, .05, -hd + .04, .45);
    // dekor: karton ağaçlar (sol), bank ve sokak lambası (sağ)
    k.mm(g, 'e_stTree', k.mat('#2a4a32', .85), function () {
      var a = [];
      [[-hw + .7, -hd + .45, 1.0], [-hw + 1.35, -hd + .3, .8]].forEach(function (t) { a.push(P.sp(.42 * t[2], t[0], 1.3 * t[2] + .2, t[1], '#fff', 9, [1, 1.25, .35]), P.sp(.32 * t[2], t[0] + .1, 1.85 * t[2] + .2, t[1], '#fff', 9, [1, 1.2, .35])); });
      return a;
    });
    k.mm(g, 'e_stTrunk', k.mat('#4a3222', .8), function () { return [P.box(.12, 1.2, .06, -hw + .7, .05, -hd + .45), P.box(.1, 1.0, .06, -hw + 1.35, .05, -hd + .3), P.box(.5, .2, .3, -hw + 1.0, .05, -hd + .55, '#fff', [0, .2, 0])]; });
    k.mm(g, 'e_stBench', k.mat('#2b2b30', .5, .5), function () {
      var x0 = hw - 1.6, z0 = -hd + .5;
      return [P.box(1.0, .05, .32, x0, .45, z0), P.box(1.0, .3, .04, x0, .5, z0 - .16), P.box(.05, .45, .3, x0 - .45, .05, z0), P.box(.05, .45, .3, x0 + .45, .05, z0),
        P.cy(.04, .05, 2.0, hw - .55, .05, -hd + .45, '#fff', 8), P.box(.2, .05, .2, hw - .55, 2.05, -hd + .45), P.box(.2, .2, .2, hw - .55, 1.9, -hd + .45, '#fff', [0, PI / 4, 0])];
    });
    var lb = k.mm(g, 'e_stLampB', k.emis('#ffe6a8', '#ffcf6a', 2.2), function () { return [P.sp(.07, hw - .55, 2.0, -hd + .45, '#fff', 10)]; }); lb.castShadow = false;
    // üst saçak ve ışık borusu
    var vl = k.mm(g, 'e_stVal', k.mat('#4a0610', .85), function () { var a = [P.box(W + .2, .36, .1, 0, 2.44, hd - .05)]; for (var x = -hw; x <= hw; x += .4) a.push(P.cy(.06, .06, .36, x, 2.44, hd, '#fff', 8)); return a; });
    vl.castShadow = false;
    k.mm(g, 'e_stFringe', k.mat('#c9a24a', .35, .7), function () { return [P.box(W + .2, .05, .14, 0, 2.4, hd - .03)]; }).castShadow = false;
    k.mm(g, 'e_stBatten', k.mat('#1d1d20', .4, .5), function () {
      var a = [P.cy(.03, .03, W - .4, 0, 2.62 - (W - .4) / 2, -.2, '#fff', 8, [0, 0, PI / 2])];
      for (var i = 0; i < 7; i++) { var x = -hw + .8 + i * (W - 1.6) / 6; a.push(P.cy(.07, .09, .22, x, 2.4, -.1, '#fff', 10, [.5, 0, 0])); }
      return a;
    }).castShadow = false;
    var lc = ['#ffd890', '#ff8aa0', '#8ac8ff'];
    for (var i = 0; i < 3; i++) {
      var m = k.mm(g, 'e_stSpot' + i, k.emis(lc[i], lc[i], 2.2), function () { var a = []; for (var j = i; j < 7; j += 3) { var x = -hw + .8 + j * (W - 1.6) / 6; a.push(P.cy(.065, .065, .02, x, 2.31, -.04, '#fff', 10, [.5, 0, 0])); } return a; });
      m.castShadow = false;
    }
  };

  /* e_wing 1x3: proscenium column with a gathered red velvet curtain and black masking legs; kind 'R' mirrors it */
  M.e_wing = function (k, g, W, D, o) {
    var P = k.P, sg = o.kind === 'R' ? -1 : 1, hd = D / 2;
    k.mm(g, 'e_wgLegs', k.mat('#141416', .95), function () { return [P.box(.7, 2.75, .05, -sg * .1, 0, -.3), P.box(.7, 2.75, .05, -sg * .1, 0, -1.1)]; });
    k.mm(g, 'e_wgDrape' + sg, k.mat('#4a0610', .85), function () {
      var a = [], n = 9;
      for (var i = 0; i < n; i++) {
        var t = i / (n - 1), zt = hd - .45 + (t - .5) * .5;
        var top = [sg * (-.45 + t * .95), 2.78, zt], tie = [sg * (-.28 + t * .18), 1.15, hd - .45 + (t - .5) * .22], bot = [sg * (-.42 + t * .5), 0, hd - .45 + (t - .5) * .35];
        a.push(P.tube(tie, top, .07, '#fff', 8, .06), P.tube(bot, tie, .08, '#fff', 8, .07), P.sp(.072, tie[0], tie[1], tie[2], '#fff', 8));
      }
      return a;
    });
    k.mm(g, 'e_wgTie' + sg, k.mat('#c9a24a', .35, .7), function () { return [P.tor(.17, .022, sg * -.2, 1.15, hd - .45, '#fff', [PI / 2, 0, 0], PI * 2, 16), P.sp(.05, sg * -.02, 1.08, hd - .3, '#fff', 8), P.cy(.02, .04, .16, sg * -.02, .9, hd - .3, '#fff', 8)]; });
    k.mm(g, 'e_wgCol' + sg, k.mat('#efe4c8', .5), function () { return [P.box(.34, 2.8, .3, sg * .3, 0, hd - .17)]; });
    k.mm(g, 'e_wgColT' + sg, k.mat('#c9a24a', .3, .75), function () { return [P.box(.4, .12, .36, sg * .3, 0, hd - .17), P.box(.4, .1, .36, sg * .3, 2.7, hd - .17), P.box(.04, 2.5, .02, sg * .3, .14, hd - .01)]; });
  };

  /* e_trow 4x1: four velvet theatre seats (sitters face +z) with gilded armrests and an end panel */
  M.e_trow = function (k, g, W, D, o) {
    var P = k.P, col = o.col || '#4a0610';
    k.mm(g, 'e_trBase', k.mat('#241a16', .55, .2), function () {
      var a = [P.box(3.94, .05, .5, 0, 0, -.1)];
      for (var i = 0; i < 5; i++) { var x = -2 + i; a.push(P.box(.07, .6, .44, x, .05, -.1)); }
      a.push(P.rb(.08, .78, .5, .02, -1.99, 0, -.1), P.rb(.08, .78, .5, .02, 1.99, 0, -.1));
      return a;
    });
    k.mm(g, 'e_trArm', k.mat('#c9a24a', .3, .75), function () { var a = []; for (var i = 0; i < 5; i++) a.push(P.rb(.09, .04, .46, .015, -2 + i, .64, -.08)); return a; });
    k.mm(g, 'e_trPad' + col, k.mat(col, .92), function () {
      var a = [];
      for (var i = 0; i < 4; i++) { var x = -1.5 + i; a.push(P.rb(.86, .14, .5, .05, x, .32, -.02), P.rb(.86, .8, .14, .06, x, .38, -.34, '#fff', [-.16, 0, 0])); }
      return a;
    });
    k.mm(g, 'e_trNum', k.mat('#e9d9b0', .4, .5), function () { var a = []; for (var i = 0; i < 4; i++) a.push(P.box(.1, .05, .01, -1.5 + i, 1.0, -.44, '#fff', [-.16, 0, 0])); return a; });
    g.userData.seats = [[-1.5, .02, 0], [-.5, .02, 0], [.5, .02, 0], [1.5, .02, 0]]; g.userData.seatH = .47;
  };

  /* comedy / tragedy masks (no text) */
  function masks(c, cx, cy, s, col, col2) {
    c.save(); c.translate(cx, cy); c.scale(s, s);
    [[-14, -.2, col], [14, .2, col2]].forEach(function (m, i) {
      c.save(); c.translate(m[0], 0); c.rotate(m[1]); c.fillStyle = m[2];
      c.beginPath(); c.moveTo(-16, -18); c.quadraticCurveTo(0, -26, 16, -18); c.quadraticCurveTo(18, 10, 0, 24); c.quadraticCurveTo(-18, 10, -16, -18); c.fill();
      c.fillStyle = 'rgba(0,0,0,.8)'; c.beginPath(); c.ellipse(-7, -6, 4, 3, i ? -.4 : .4, 0, PI * 2); c.fill(); c.beginPath(); c.ellipse(7, -6, 4, 3, i ? .4 : -.4, 0, PI * 2); c.fill();
      c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,.8)'; c.beginPath(); if (i) c.arc(0, 14, 7, PI * 1.15, PI * 1.85); else c.arc(0, 6, 7, PI * .15, PI * .85); c.stroke();
      c.restore();
    });
    c.restore();
  }
  /* e_box 2x2: ticket booth (clerk stands at local (-0.5, -0.5)); glass window, marquee bulbs, mask emblem, show board */
  M.e_box = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'e_bxBody', k.wood('#4a2a1e', .5), function () {
      return [P.box(2.0, 1.0, .2, 0, 0, .55), P.box(.12, 2.3, 1.6, -.94, 0, -.2), P.box(.12, 2.3, 1.6, .94, 0, -.2), P.box(.12, 1.2, .2, -.94, 1.0, .55), P.box(1.0, 1.25, .2, .44, 1.0, .55), P.box(.1, 1.25, .2, -.06, 1.0, .55), P.box(.8, .37, .2, -.5, 1.88, .55)];
    });
    k.mm(g, 'e_bxTrim', k.mat('#c9a24a', .3, .75), function () {
      return [P.box(2.06, .05, .28, 0, .98, .56), P.box(2.06, .08, .3, 0, 2.25, .55), P.box(.82, .03, .04, -.5, 1.88, .66), P.box(.03, .82, .04, -.9, 1.06, .66), P.box(.03, .82, .04, -.1, 1.06, .66),
        P.box(.14, .06, 1.7, -.94, 2.3, -.2), P.box(.14, .06, 1.7, .94, 2.3, -.2)];
    });
    var gl = k.B(g, .8, .82, .02, -.5, 1.06, .6, '#fff', { mat: k.glass(), sharp: true }); gl.castShadow = false; gl.renderOrder = 2;
    var et = k.ctex('e_bxSign', 256, 80, function (c, w, h) { c.fillStyle = '#2a0e14'; c.fillRect(0, 0, w, h); masks(c, w / 2, h / 2 + 2, .9, '#f2d27a', '#e9e2d0'); c.fillStyle = '#c9a24a'; c.fillRect(0, 0, w, 3); c.fillRect(0, h - 3, w, 3); });
    glow(k, g, 'bxSign', et, 1.9, .5, .06, 0, 2.33, .56, .5);
    var bl = k.mm(g, 'e_bxBulbs', k.emis('#fff0c0', '#ffd27a', 2.2), function () { var a = []; for (var i = 0; i < 11; i++) a.push(P.sp(.03, -.9 + i * .18, 2.88, .62, '#fff', 6)); for (i = 0; i < 3; i++) { a.push(P.sp(.03, -1.0, 2.4 + i * .18, .62, '#fff', 6), P.sp(.03, 1.0, 2.4 + i * .18, .62, '#fff', 6)); } return a; });
    bl.castShadow = false;
    var pt = k.ctex('e_bxShow', 128, 160, function (c, w, h) {
      c.fillStyle = '#1b1d2e'; c.fillRect(0, 0, w, h); masks(c, w / 2, 60, 1.1, '#c8322b', '#e9e2d0');
      c.fillStyle = '#c9a24a'; for (var i = 0; i < 4; i++) c.fillRect(24, 106 + i * 12, 80 - (i % 2) * 24, 4);
    });
    glow(k, g, 'bxShow', pt, .62, .8, .02, .44, 1.2, .66, .4);
    k.mm(g, 'e_bxDesk', k.vc(.5, .3), function () { return [P.box(.9, .04, .34, -.5, .98, .32, '#3a2418'), P.cy(.03, .04, .03, -.2, 1.02, .4, '#c9a24a', 10), P.box(.14, .08, .1, -.7, 1.02, .38, '#e9e9e6'), P.box(.24, .16, .02, -.45, 1.02, .2, '#1d1d20', [-.2, 0, 0])]; });
  };

  /* e_buffet 3x2: foyer buffet (staff at local z ≈ -0.5): glowing drinks fridge, coffee machine, counter with snack case and candy jars */
  M.e_buffet = function (k, g, W, D, o) {
    var P = k.P, ty = 1.0;
    k.mm(g, 'e_bfBack', k.wood('#3a2418', .5), function () { return [P.box(1.6, .9, .4, .6, 0, -.8), P.box(1.64, .04, .44, .6, .9, -.8)]; });
    k.mm(g, 'e_bfFridge', k.mat('#1d1d20', .35, .5), function () { return [P.box(.9, 2.0, .5, -.95, 0, -.75)]; });
    var fr = k.mm(g, 'e_bfFrIn', k.emis('#eaf6ff', '#bfe3ff', .55), function () { return [P.box(.78, 1.78, .02, -.95, .12, -.5)]; }); fr.castShadow = false;
    k.mm(g, 'e_bfBott', k.vc(.35, .1), function () {
      var a = [], cols = ['#c8322b', '#2fae6b', '#f2d24b', '#2e6fd0', '#e8743b'];
      for (var r = 0; r < 4; r++) for (var i = 0; i < 6; i++) a.push(P.cy(.03, .03, .2, -1.27 + i * .13, .22 + r * .42, -.53, cols[(r + i) % cols.length], 8));
      return a;
    });
    k.mm(g, 'e_bfCoffee', k.mat('#c0c4ca', .25, .85), function () { return [P.rb(.5, .5, .36, .03, .9, .94, -.8), P.cy(.07, .06, .2, .35, .94, -.8, '#fff', 10)]; });
    var mt = k.ctex('e_bfMenu', 256, 96, function (c, w, h) {
      c.fillStyle = '#2a0e14'; c.fillRect(0, 0, w, h); c.strokeStyle = '#f2d27a'; c.fillStyle = '#f2d27a'; c.lineWidth = 3;
      c.beginPath(); c.moveTo(30, 30); c.lineTo(34, 66); c.lineTo(58, 66); c.lineTo(62, 30); c.closePath(); c.stroke(); c.beginPath(); c.arc(66, 46, 7, -PI / 2, PI / 2); c.stroke();
      c.fillRect(110, 22, 14, 10); c.fillRect(106, 32, 22, 38); c.beginPath(); c.arc(196, 48, 18, 0, PI * 2); c.stroke(); c.beginPath(); c.moveTo(178, 40); c.lineTo(214, 56); c.stroke();
    });
    glow(k, g, 'bfMenu', mt, 1.4, .52, .03, .6, 1.95, -.99, .5);
    k.mm(g, 'e_bfFront', k.wood('#5a2a1e', .5), function () { var a = [P.box(2.86, ty - .04, .56, 0, 0, .44)]; for (var i = 0; i < 6; i++) a.push(P.box(.4, .66, .02, -1.2 + i * .48, .14, .73)); return a; });
    k.mm(g, 'e_bfTop', k.mat('#e9e3d8', .3), function () { return [P.box(2.96, .05, .64, 0, ty - .04, .44)]; });
    k.mm(g, 'e_bfTrim', k.mat('#c9a24a', .3, .75), function () { return [P.box(2.88, .03, .02, 0, .86, .73), P.box(2.88, .03, .02, 0, .1, .73)]; });
    var cg = k.B(g, .9, .3, .44, -.8, ty + .01, .42, '#fff', { mat: k.glass(), sharp: true }); cg.castShadow = false; cg.renderOrder = 2;
    var jar = k.lathe('e_bfJar', [[0, 0], [.07, 0], [.08, .04], [.08, .18], [.05, .22], [.05, .25], [0, .25]], 12);
    k.mm(g, 'e_bfSnack', k.vc(.6), function () {
      var a = [], cols = ['#e8c06a', '#c8322b', '#2fae6b', '#f4ead6'];
      for (var i = 0; i < 6; i++) a.push(P.box(.12, .06, .1, -1.12 + (i % 3) * .16, ty + .02, .32 + Math.floor(i / 3) * .16, cols[i % 4], [0, 0, (i % 2) * .4]));
      for (i = 0; i < 3; i++) { a.push(P.geo(jar, .3 + i * .2, ty, .4, '#e6f4ff')); for (var j = 0; j < 5; j++) a.push(P.sp(.025, .3 + i * .2 + ((j % 3) - 1) * .03, ty + .05 + Math.floor(j / 3) * .04, .4 + ((j % 2) - .5) * .03, ['#e86a8a', '#f2d24b', '#7cc35a'][i], 6)); }
      a.push(P.box(.3, .08, .26, 1.05, ty, .4, '#2b2b30'));
      return a;
    });
  };

  /* e_poster 1x1: brass easel with a framed play poster (no text); kind = a|b|c */
  M.e_poster = function (k, g, W, D, o) {
    var P = k.P, kind = o.kind || 'a';
    var t = k.ctex('e_poTex' + kind, 128, 180, function (c, w, h) {
      if (kind === 'b') {
        var gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#1f3b5a'); gr.addColorStop(1, '#0c1424'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
        c.fillStyle = '#e9e2d0'; c.beginPath(); c.arc(64, 40, 9, 0, PI * 2); c.fill();
        c.strokeStyle = '#e9e2d0'; c.lineWidth = 6; c.lineCap = 'round'; c.beginPath(); c.moveTo(64, 50); c.lineTo(62, 96); c.lineTo(40, 140); c.moveTo(62, 96); c.lineTo(96, 118); c.moveTo(63, 60); c.lineTo(30, 46); c.moveTo(63, 60); c.lineTo(100, 52); c.stroke();
        c.fillStyle = 'rgba(244,236,200,.2)'; c.beginPath(); c.ellipse(64, 160, 46, 8, 0, 0, PI * 2); c.fill();
      } else if (kind === 'c') {
        c.fillStyle = '#141414'; c.fillRect(0, 0, w, h); c.fillStyle = '#c9a24a';
        c.beginPath(); c.moveTo(34, 70); c.lineTo(40, 40); c.lineTo(52, 58); c.lineTo(64, 34); c.lineTo(76, 58); c.lineTo(88, 40); c.lineTo(94, 70); c.closePath(); c.fill();
        c.fillStyle = '#c8322b'; c.fillRect(61, 84, 6, 60); c.fillStyle = '#c9a24a'; c.fillRect(50, 84, 28, 6); c.beginPath(); c.moveTo(61, 144); c.lineTo(64, 156); c.lineTo(67, 144); c.fill();
      } else {
        c.fillStyle = '#7a1424'; c.fillRect(0, 0, w, h); masks(c, 64, 76, 1.25, '#f2d27a', '#e9e2d0');
      }
      c.fillStyle = 'rgba(233,226,208,.85)'; for (var i = 0; i < 3; i++) c.fillRect(22, h - 30 + i * 8, 84 - i * 20, 3);
    });
    k.mm(g, 'e_poEasel', k.mat('#b8913a', .3, .75), function () { return [P.tube([-.25, 0, .15], [0, 1.85, -.05], .018, '#fff', 6), P.tube([.25, 0, .15], [0, 1.85, -.05], .018, '#fff', 6), P.tube([0, 0, -.3], [0, 1.6, -.06], .016, '#fff', 6), P.box(.66, .03, .08, 0, .55, .05)]; });
    k.mm(g, 'e_poFrame', k.mat('#1d1414', .5), function () { return [P.box(.66, .9, .03, 0, .58, .03, '#fff', [-.08, 0, 0])]; });
    var p = glow(k, g, 'po' + kind, t, .58, .82, .01, 0, .62, .055, .35); p.rotation.x = -.08;
  };

  window.PlaceModels.extend(SIZES, M);
})();
