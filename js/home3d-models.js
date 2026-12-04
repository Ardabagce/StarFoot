/* StarFoot – procedural furniture models for the 3D apartment (three.js r149, global THREE).
 * HomeModels.build(key, W, D, opts, H) -> THREE.Group
 *   origin = centre of the W x D footprint on the floor (y=0), model faces +z.
 *   opts: {col, tier 0..3, num, cups, lit}
 *   H: engine helpers {T, mat, B, Cy, Sp, mesh, shade, textTex}
 * Plain script, no modules, no nullish-coalescing or optional-chaining operators (old Android WebViews). */
(function () {
  'use strict';

  var TEX = {}, MATS = {}, GEOS = {};
  var PI = Math.PI;
  var WOOD = '#8a5a3b', GOLDC = '#d4a73a';
  var CH = { r: .25, m: .8 }, GOLD = { r: .3, m: .65 };

  function rng(seed) {
    var s = (Math.abs(seed | 0) % 2147483646) + 1;
    return function () { s = s * 16807 % 2147483647; return (s - 1) / 2147483646; };
  }
  function pick(a, t) { return a[Math.max(0, Math.min(a.length - 1, t))]; }
  function lum(hex) {
    var h = String(hex).replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    if (isNaN(n)) return .5;
    return (.299 * ((n >> 16) & 255) + .587 * ((n >> 8) & 255) + .114 * (n & 255)) / 255;
  }

  /* ---------- per-build toolkit around the engine helpers ---------- */
  function kit(H) {
    var T = H.T;
    var k = { T: T, H: H, B: H.B, Cy: H.Cy, Sp: H.Sp, sh: H.shade, mat: H.mat };
    k.mo = function (col, o) {
      o = o || {};
      return o.mat || H.mat(col, o.r !== undefined ? o.r : .6, o.m || 0, o.em, o.ei !== undefined ? o.ei : 1);
    };
    k.add = function (g, geo, col, o, x, y, z) { var m = H.mesh(geo, k.mo(col, o), x, y, z); g.add(m); return m; };
    /* cylinder centred at x,y,z with rotation */
    k.rc = function (g, rt, rb, h, x, y, z, col, o, rx, ry, rz) {
      var m = k.add(g, new T.CylinderGeometry(rt, rb, h, (o && o.seg) || 16), col, o, x, y, z);
      m.rotation.set(rx || 0, ry || 0, rz || 0); return m;
    };
    k.rx = function (g, r, len, x, y, z, col, o) { return k.rc(g, r, r, len, x, y, z, col, o, 0, 0, PI / 2); };
    k.rz = function (g, r, len, x, y, z, col, o) { return k.rc(g, r, r, len, x, y, z, col, o, PI / 2, 0, 0); };
    /* cylinder between two points */
    k.tube = function (g, a, b, r, col, o) {
      a = [a[0], Math.max(a[1], r * 1.05), a[2]]; b = [b[0], Math.max(b[1], r * 1.05), b[2]];
      var va = new T.Vector3(a[0], a[1], a[2]), vb = new T.Vector3(b[0], b[1], b[2]);
      var d = vb.clone().sub(va), L = d.length();
      var m = k.add(g, new T.CylinderGeometry(r, r, L, (o && o.seg) || 10), col, o, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
      m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()); return m;
    };
    k.torus = function (g, R, r, x, y, z, col, o, rx, ry, rz, arc) {
      var m = k.add(g, new T.TorusGeometry(R, r, 8, (o && o.seg) || 20, arc || PI * 2), col, o, x, y, z);
      m.rotation.set(rx || 0, ry || 0, rz || 0); return m;
    };
    k.lathe = function (key, pts, seg) {
      if (!GEOS[key]) {
        var v = pts.map(function (p) { return new T.Vector2(p[0], p[1]); });
        GEOS[key] = new T.LatheGeometry(v, seg || 14); GEOS[key].userData.cached = true;
      }
      return GEOS[key];
    };
    k.ctex = function (key, w, h, fn, rx, ry) {
      if (TEX[key]) return TEX[key];
      var c = document.createElement('canvas'); c.width = w; c.height = h;
      var g = c.getContext('2d'); fn(g, w, h);
      var t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4;
      if (rx || ry) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx || 1, ry || 1); }
      t.userData.cached = true; TEX[key] = t; return t;
    };
    k.tmat = function (key, fn) {
      if (!MATS[key]) { MATS[key] = fn(); MATS[key].userData.cached = true; }
      return MATS[key];
    };
    k.texMat = function (key, tex, extra) {
      return k.tmat(key, function () {
        var p = { map: tex, roughness: .7 }, n;
        if (extra) for (n in extra) p[n] = extra[n];
        return new T.MeshStandardMaterial(p);
      });
    };
    k.glass = function () {
      return k.tmat('glass', function () {
        return new T.MeshStandardMaterial({ color: '#d8f0ff', transparent: true, opacity: .2, roughness: .05, metalness: .1, depthWrite: false });
      });
    };
    /* wood with subtle grain (colour variation), cached per colour */
    k.wood = function (col, rough) {
      var key = 'wood' + col + (rough || '');
      return k.tmat(key, function () {
        var tx = k.ctex('woodtex' + col, 128, 128, function (g2, w, h) {
          g2.fillStyle = col; g2.fillRect(0, 0, w, h);
          var r = rng(hashCol(col));
          for (var i = 0; i < 46; i++) {
            var y = r() * h, a = .03 + r() * .07;
            g2.strokeStyle = (r() < .5 ? 'rgba(0,0,0,' : 'rgba(255,255,255,') + a.toFixed(3) + ')';
            g2.lineWidth = .6 + r() * 2.2; g2.beginPath(); g2.moveTo(0, y);
            g2.bezierCurveTo(w * .3, y + (r() - .5) * 6, w * .7, y + (r() - .5) * 6, w, y + (r() - .5) * 3); g2.stroke();
          }
        });
        return new T.MeshStandardMaterial({ map: tx, roughness: rough || .62 });
      });
    };
    k.emis = function (col, em, ei, r) { return H.mat(col, r !== undefined ? r : .4, 0, em, ei); };
    /* flat glass-like box that does not cast shadow */
    k.pane = function (g, w, h, d, x, y, z, m) { var b = H.B(g, w, h, d, x, y, z, '#fff', { mat: m, sharp: true }); b.castShadow = false; return b; };
    k.ballMat = function (rep) {
      var key = 'ball' + (rep || '');
      return k.tmat(key, function () {
        var t = k.ctex('balltex' + (rep || ''), 256, 128, function (g, w, h) {
          g.fillStyle = '#fafafa'; g.fillRect(0, 0, w, h); g.fillStyle = '#17171b';
          var cols = 6, rows = 3, s = w / cols;
          for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) {
            var cx = (c + .5 + (r % 2) * .5) * s, cy = (r + .5) * (h / rows);
            pent(g, cx, cy, s * .2); if (cx + s * .25 > w) pent(g, cx - w, cy, s * .2);
          }
        }, rep ? rep[0] : 0, rep ? rep[1] : 0);
        return new T.MeshStandardMaterial({ map: t, roughness: .55 });
      });
    };
    return k;
  }
  function hashCol(s) { var h = 7; s = String(s); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h) + 1; }
  function pent(g, cx, cy, r) {
    g.beginPath();
    for (var i = 0; i < 5; i++) { var a = -PI / 2 + i * PI * 2 / 5; var x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r; if (i) g.lineTo(x, y); else g.moveTo(x, y); }
    g.closePath(); g.fill();
  }
  function legs4(k, g, hx, hz, fn) { [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (p) { fn(p[0] * hx, p[1] * hz); }); }
  /* office/gaming chair 5-star base */
  function star5(k, g, x, z, r, col) {
    for (var i = 0; i < 5; i++) {
      var a = i * PI * 2 / 5 + .3, ex = x + Math.cos(a) * r, ez = z + Math.sin(a) * r;
      var arm = k.B(g, r, .035, .045, x + Math.cos(a) * r / 2, .05, z + Math.sin(a) * r / 2, col, { r: .4, m: .3 }); arm.rotation.y = -a;
      k.Sp(g, .028, ex, .03, ez, '#111', { seg: 8 });
    }
  }

  /* ================= models ================= */
  var M = {};

  M.box = function (k, g, W, D, o) { k.B(g, W * .86, .6, D * .86, 0, 0, 0, o.col || '#9aa0a8', { r: .6 }); };

  /* ---------- bed 2x3 ---------- */
  M.bed = function (k, g, W, D, o) {
    var B = k.B, sh = k.sh, t = o.tier, col = o.col || '#4f6fc8', wood = pick([WOOD, '#6b4430', '#3b2a20', '#2a2328'], t);
    var hx = W / 2, hz = D / 2;
    legs4(k, g, hx - .1, hz - .1, function (x, z) { if (t === 3) k.Sp(g, .05, x, .05, z, GOLDC, GOLD); else B(g, .08, .1, .08, x, 0, z, sh(wood, .7)); });
    B(g, W * .96, .22, D * .94, 0, .1, .02, wood, { mat: k.wood(wood) });
    B(g, W * .92, .2, D * .88, 0, .32, .04, '#f3f0ea', { r: .9, rd: .07 });
    var dz = D * .17, dd = D * .58;
    B(g, W * .95, .08, dd, 0, .49, dz, col, { r: .95, rd: .035 });
    B(g, W * .955, .085, .16, 0, .5, dz - dd / 2 + .076, '#ffffff', { r: .95, rd: .035 });
    B(g, W * .955, .083, .12, 0, .495, dz + dd / 2 - .3, sh(col, .7), { r: .95, rd: .035 });
    for (var s = -1; s <= 1; s += 2) B(g, W * .36, .13, .34, s * W * .22, .52, -hz + .36, '#ffffff', { r: .95, rd: .06 });
    if (t >= 2) { var p = B(g, .34, .26, .1, 0, .55, -hz + .5, t === 3 ? '#c9a24a' : sh(col, 1.3), { r: .95, rd: .05 }); p.rotation.x = -.35; }
    /* headboard */
    if (t === 3) {
      B(g, W, 1.15, .1, 0, 0, -hz + .05, wood, { mat: k.wood(wood, .4) });
      B(g, W * .9, .6, .06, 0, .5, -hz + .12, '#5d4a7d', { r: 1, rd: .03 });
      for (var r = 0; r < 2; r++) for (var c = 0; c < 6; c++) k.Sp(g, .018, -W * .36 + c * W * .144, .66 + r * .22, -hz + .15, '#3c2f52', { seg: 6 });
      B(g, W, .04, .12, 0, 1.15, -hz + .06, GOLDC, GOLD);
    } else if (t === 2) {
      B(g, W, 1.05, .1, 0, 0, -hz + .05, wood, { mat: k.wood(wood) });
      B(g, W * .92, .55, .05, 0, .45, -hz + .12, '#b8b2a8', { r: 1, rd: .025 });
    } else {
      B(g, W, t === 0 ? .8 : .95, .08, 0, 0, -hz + .04, sh(wood, .85), { mat: k.wood(sh(wood, .85)) });
      if (t === 1) B(g, W * .9, .3, .02, 0, .55, -hz + .09, sh(wood, 1.15), { r: .5 });
    }
    /* foot board */
    B(g, W * .96, .42, .06, 0, 0, hz - .05, sh(wood, .85), { mat: k.wood(sh(wood, .85)) });
  };

  /* ---------- kid bed 1x2 ---------- */
  M.bedKid = function (k, g, W, D, o) {
    var B = k.B, hx = W / 2, hz = D / 2, frame = o.col || '#2e6fd0';
    legs4(k, g, hx - .08, hz - .08, function (x, z) { B(g, .07, .1, .07, x, 0, z, '#f2efe8'); });
    B(g, W * .9, .2, D * .92, 0, .08, 0, '#f2efe8', { r: .6 });
    B(g, W * .84, .16, D * .86, 0, .28, .02, '#ffffff', { r: .9, rd: .06 });
    var tex = k.ctex('ballduvet', 256, 256, function (g2, w, h) {
      g2.fillStyle = '#fbfbfb'; g2.fillRect(0, 0, w, h); g2.fillStyle = '#1b1b20';
      for (var r = 0; r < 4; r++) for (var c = 0; c < 4; c++) pent(g2, (c + .25 + (r % 2) * .5) * w / 4, (r + .5) * h / 4, 14);
      g2.fillStyle = 'rgba(46,111,208,.9)'; g2.fillRect(0, 0, w, 10); g2.fillRect(0, h - 10, w, 10);
    }, 1, 2);
    B(g, W * .88, .07, D * .6, 0, .42, D * .15, '#fff', { mat: k.texMat('ballduvetM', tex, { roughness: .95 }), rd: .03 });
    B(g, W * .885, .075, .14, 0, .425, D * .15 - D * .3 + .066, '#ffffff', { r: .95, rd: .03 });
    B(g, W * .55, .11, .3, 0, .44, -hz + .3, '#ffffff', { r: .95, rd: .05 });
    B(g, W * .92, .78, .08, 0, 0, -hz + .05, frame, { r: .5 });
    var st = k.ctex('kidstar', 128, 128, function (g2, w, h) {
      g2.fillStyle = frame; g2.fillRect(0, 0, w, h); g2.fillStyle = '#ffffff';
      g2.beginPath(); g2.arc(w / 2, h / 2, w * .38, 0, 7); g2.fill(); g2.fillStyle = '#17171b'; pent(g2, w / 2, h / 2, w * .14);
      for (var i = 0; i < 5; i++) { var a = -PI / 2 + i * PI * 2 / 5; pent(g2, w / 2 + Math.cos(a) * w * .3, h / 2 + Math.sin(a) * h * .3, w * .08); }
    });
    B(g, .26, .26, .01, 0, .46, -hz + .095, '#fff', { mat: k.texMat('kidstarM' + frame, st, { roughness: .6 }), sharp: true });
    B(g, W * .92, .45, .06, 0, 0, hz - .04, frame, { r: .5 });
    k.Sp(g, .11, W * .2, .56, D * .3, '#fff', { mat: k.ballMat(), seg: 16 });
  };

  /* ---------- fridge 1x1 ---------- */
  M.fridge = function (k, g, W, D, o) {
    var B = k.B, t = o.tier, col = o.col || pick(['#e9edf1', '#f4f4f2', '#c9ced4', '#2b2d31'], t);
    var met = t >= 2 ? .55 : .15, rough = t >= 2 ? .3 : .35, zc = -D * .1, fz = zc + D * .36;
    B(g, W * .74, .04, D * .66, 0, 0, zc, '#2a2a2e');
    B(g, W * .8, 1.9, D * .72, 0, .04, zc, col, { r: rough, m: met });
    B(g, W * .81, .012, D * .73, 0, 1.3, zc, '#7d858d', { sharp: true });
    var hc = t === 3 ? GOLDC : '#b8bec6', ho = t === 3 ? GOLD : CH;
    B(g, .035, .4, .045, W * .3, 1.4, fz + .02, hc, ho);
    B(g, .035, .7, .045, W * .3, .45, fz + .02, hc, ho);
    if (t >= 2) {
      B(g, .18, .26, .012, -W * .14, .82, fz + .006, '#17181c', { r: .3 });
      B(g, .12, .045, .006, -W * .14, 1.0, fz + .012, '#000', { mat: k.emis('#06202a', '#3fd2c7', .9) });
    } else {
      B(g, .1, .13, .008, -W * .18, 1.5, fz + .004, '#ffd23f', { r: .8, sharp: true });
      B(g, .08, .08, .008, -W * .04, 1.62, fz + .004, '#ff5fa2', { r: .8, sharp: true });
      k.Cy(g, .025, .025, .01, -W * .2, 1.0, fz, '#2e6fd0', { seg: 10 }).rotation.x = PI / 2;
    }
    B(g, W * .3, .14, .2, -W * .15, 1.94, zc, '#c94f3a', { r: .8 });
  };

  /* ---------- kitchen 3x1 (against -z) ---------- */
  M.kitchen = function (k, g, W, D, o) {
    var B = k.B, Cy = k.Cy, sh = k.sh, t = o.tier, col = o.col || pick(['#f2efe8', '#7fa58f', '#3d4f63', '#1f2a24'], t);
    var top = pick(['#d9cdb8', '#e8e4dc', '#2b2b30', '#f2efe8'], t), hz = D / 2;
    var hcol = t === 3 ? GOLDC : '#b8bec6', ho = t === 3 ? GOLD : CH;
    B(g, W * .96, .1, .5, 0, 0, -hz + .26, '#2a2a2e');
    B(g, W * .98, .8, .54, 0, .1, -hz + .28, sh(col, .9), { r: .55 });
    var n = 5, uw = W * .98 / n, fz = -hz + .55 + .012;
    for (var i = 0; i < n; i++) {
      var x = -W * .49 + uw * (i + .5);
      if (i === 3) {
        B(g, uw - .03, .74, .025, x, .13, fz, '#1b1d21', { r: .3 });
        B(g, uw * .7, .3, .006, x, .3, fz + .014, '#000', { mat: k.emis('#0c0c0e', '#ff7a2a', .25, .15), sharp: true });
        B(g, uw * .7, .025, .03, x, .72, fz + .03, hcol, ho);
      } else {
        B(g, uw - .03, .74, .025, x, .13, fz, col, { r: .5 });
        B(g, .2, .022, .03, x, .78, fz + .025, hcol, ho);
      }
    }
    var topM = t === 3 ? { r: .15, m: .05 } : { r: .35 };
    B(g, W, .05, .64, 0, .9, -hz + .32, top, topM);
    var ty = .95;
    /* sink */
    var sx = -W * .49 + uw * 1.5;
    B(g, .5, .014, .38, sx, ty, -hz + .3, '#c9ced4', CH);
    B(g, .42, .008, .3, sx, ty + .008, -hz + .3, '#6f777f', { r: .2, m: .7, sharp: true });
    Cy(g, .018, .024, .26, sx, ty, -hz + .07, hcol, ho);
    B(g, .03, .03, .16, sx, ty + .24, -hz + .14, hcol, ho);
    /* hob */
    var hxp = -W * .49 + uw * 3.5;
    B(g, .56, .012, .42, hxp, ty, -hz + .3, '#101012', { r: .12 });
    Cy(g, .09, .09, .004, hxp - .13, ty + .012, -hz + .3, '#000', { mat: k.emis('#3a120a', '#ff4a1a', .55) });
    Cy(g, .07, .07, .004, hxp + .14, ty + .012, -hz + .3, '#3a3a40', { r: .3 });
    /* backsplash */
    var tile = k.ctex('tiles' + t, 256, 128, function (g2, w, h) {
      g2.fillStyle = pick(['#e7e9ea', '#f4f1ea', '#cfd8d6', '#eae4da'], t); g2.fillRect(0, 0, w, h);
      g2.fillStyle = 'rgba(0,0,0,.12)';
      for (var r = 0; r < 8; r++) { g2.fillRect(0, r * 16, w, 1.5); for (var c = 0; c < 9; c++) g2.fillRect(c * 32 + (r % 2) * 16, r * 16, 1.5, 16); }
    });
    B(g, W, .55, .03, 0, ty, -hz + .015, '#fff', { mat: k.texMat('tilesM' + t, tile, { roughness: .3 }), sharp: true });
    /* wall shelf with jars (left) */
    B(g, 1.1, .035, .2, -W * .27, 1.62, -hz + .1, t >= 2 ? '#5a3a22' : WOOD, { r: .6 });
    ['#e9c46a', '#f4f1ea', '#e76f51'].forEach(function (c, j) { Cy(g, .045, .045, .13 + j * .02, -W * .27 - .3 + j * .2, 1.655, -hz + .1, c, { r: .4, seg: 12 }); });
    k.Sp(g, .07, -W * .27 + .34, 1.73, -hz + .1, '#3d9a4a', { seg: 8, r: .8 });
    /* upper cabinet (right) */
    B(g, 1.15, .6, .32, W * .27, 1.5, -hz + .16, col, { r: .5 });
    B(g, .012, .56, .01, W * .27, 1.52, -hz + .325, sh(col, .7), { sharp: true });
    for (var s2 = -1; s2 <= 1; s2 += 2) B(g, .02, .14, .03, W * .27 + s2 * .06, 1.56, -hz + .335, hcol, ho);
    /* kettle */
    var kx = -W * .49 + uw * 4.5, kz = -hz + .3, kc = t >= 2 ? '#c9ced4' : '#e84a3c';
    Cy(g, .07, .085, .2, kx, ty, kz, kc, t >= 2 ? CH : { r: .35 });
    Cy(g, .03, .06, .04, kx, ty + .2, kz, '#222', { r: .4, seg: 12 });
    B(g, .03, .135, .1, kx, ty + .06, kz - .1, '#222', { r: .4 });
    k.rc(g, .012, .02, .1, kx, ty + .14, kz + .1, kc, CH, -.7, 0, 0);
    /* utensil jar */
    Cy(g, .05, .05, .14, -W * .49 + uw * .5, ty, -hz + .2, '#f4f1ea', { r: .4, seg: 12 });
    B(g, .2, .02, .28, -W * .49 + uw * .5 + .05, ty, -hz + .38, '#c08a55', { r: .7 });
  };

  /* ---------- dining 2x2 ---------- */
  M.dining = function (k, g, W, D, o) {
    var B = k.B, Cy = k.Cy, t = o.tier, seat = o.col || '#c9a27a';
    var top = pick(['#c9a27a', WOOD, '#4a3022', '#f2efe8'], t);
    var leg = t === 3 ? GOLDC : pick(['#b48a60', '#6b4430', '#2b2b2b', GOLDC], t), lo = t === 3 ? GOLD : { r: .5 };
    var tw = W * .7, td = D * .45, lo2 = t === 3 ? lo : { mat: k.wood(leg) };
    legs4(k, g, tw / 2 - .08, td / 2 - .08, function (x, z) { B(g, .06, .72, .06, x, 0, z, leg, lo2); });
    B(g, tw, .05, td, 0, .72, 0, top, t === 3 ? { r: .15 } : { mat: k.wood(top, .45) });
    for (var s = -1; s <= 1; s += 2) B(g, .34, .006, .26, s * .32, .77, 0, '#f4f1ea', { r: .9, sharp: true });
    Cy(g, .05, .07, .2, 0, .77, 0, t === 3 ? GOLDC : '#5f8fb8', t === 3 ? GOLD : { r: .2 });
    ['#ff5fa2', '#f2c14e', '#f4f4f4'].forEach(function (c, i) { var a = i * 2.1; k.Sp(g, .05, Math.cos(a) * .05, 1.0 + (i % 2) * .04, Math.sin(a) * .05, c, { seg: 8, r: .8 }); });
    k.Sp(g, .07, 0, .96, 0, '#3d9a4a', { seg: 8, r: .8 });
    var cz = D * .31, cf = t === 3 ? '#2b2b2b' : leg;
    [-1, 1].forEach(function (sz) {
      [-1, 1].forEach(function (sx) {
        var x = sx * W * .16, z = sz * cz;
        legs4(k, g, .17, .17, function (lx, lz) { B(g, .035, .44, .035, x + lx, 0, z + lz, cf, lo); });
        B(g, .42, .06, .42, x, .44, z, seat, { r: .9, rd: .025 });
        B(g, .4, .44, .04, x, .5, z + sz * .19, t >= 2 ? seat : sh0(k, top), { r: .7 });
      });
    });
  };
  function sh0(k, c) { return k.sh(c, .9); }

  /* ---------- wardrobe 2x1 ---------- */
  M.wardrobe = function (k, g, W, D, o) {
    var B = k.B, sh = k.sh, t = o.tier, col = o.col || pick(['#efe9df', '#b48a60', '#5a3a22', '#2a2328'], t), hz = D / 2;
    var hcol = t === 3 ? GOLDC : '#b8bec6', ho = t === 3 ? GOLD : CH, wd = (t === 1 || t === 2) ? k.wood(col) : undefined;
    B(g, W * .9, .06, .52, 0, 0, -hz + .29, '#2a2a2e');
    B(g, W * .92, 2.02, .56, 0, .06, -hz + .29, sh(col, .92), { r: .55 });
    B(g, W * .95, .06, .6, 0, 2.08, -hz + .3, sh(col, .8), { r: .5 });
    var fz = -hz + .57 + .015;
    for (var s = -1; s <= 1; s += 2) {
      var dx = s * W * .231;
      B(g, W * .45, 1.94, .03, dx, .1, fz, col, { r: .5, mat: wd });
      if (t >= 1 && !(t === 3 && s > 0)) {
        B(g, W * .36, .78, .012, dx, .28, fz + .018, sh(col, .9), { r: .5, sharp: true });
        B(g, W * .36, .78, .012, dx, 1.16, fz + .018, sh(col, .9), { r: .5, sharp: true });
      }
      if (t === 3 && s > 0) B(g, W * .38, 1.7, .008, dx, .22, fz + .018, '#000', { mat: k.H.mat('#bcd3e6', .05, .9, '#30445a', .6), sharp: true });
      B(g, .03, .36, .03, s * .06, 1.0, fz + .03, hcol, ho);
    }
    B(g, .42, .22, .34, -W * .22, 2.14, -hz + .28, t >= 2 ? '#c9b79c' : '#d8c3a0', { r: .9 });
  };

  /* ---------- desk 2x1 ---------- */
  M.desk = function (k, g, W, D, o) {
    var B = k.B, Cy = k.Cy, sh = k.sh, t = o.tier, hz = D / 2;
    var top = pick(['#e8e4dc', '#b48a60', '#4a3022', '#f2efe8'], t), body = pick(['#f4f4f2', '#8a5a3b', '#2b2b30', '#1e1e22'], t);
    var tz = -hz + .3;
    B(g, W * .9, .045, .58, 0, .72, tz, top, (t === 1 || t === 2) ? { mat: k.wood(top, .45) } : { r: t === 3 ? .15 : .45 });
    B(g, .42, .72, .52, -W * .45 + .24, 0, tz, body, { r: .55 });
    for (var i = 0; i < 3; i++) {
      B(g, .38, .2, .015, -W * .45 + .24, .06 + i * .22, tz + .262, sh(body, 1.08), { r: .5 });
      B(g, .1, .018, .02, -W * .45 + .24, .14 + i * .22, tz + .275, t === 3 ? GOLDC : '#9aa0a8', t === 3 ? GOLD : CH);
    }
    B(g, .05, .72, .52, W * .45 - .04, 0, tz, body, { r: .55 });
    B(g, W * .6, .3, .02, .1, .4, tz - .24, body, { r: .6 });
    /* laptop */
    B(g, .36, .018, .25, 0, .765, tz - .02, '#c0c4ca', CH);
    B(g, .3, .003, .12, 0, .783, tz + .02, '#2b2d31', { sharp: true });
    var scr = B(g, .36, .24, .014, 0, .78, tz - .145, '#2b2d31', { r: .3, m: .4 }); scr.rotation.x = -.22;
    var em = B(g, .33, .2, .004, 0, .8, tz - .136, '#000', { mat: k.emis('#0c1a2e', '#7fb6ff', .95), sharp: true }); em.rotation.x = -.22;
    /* lamp */
    var lx = W * .36;
    Cy(g, .08, .09, .025, lx, .765, tz - .15, '#2b2b2b', { r: .4 });
    k.tube(g, [lx, .78, tz - .15], [lx - .04, 1.1, tz - .05], .012, '#2b2b2b', { r: .4, m: .5 });
    k.rc(g, .035, .08, .12, lx - .08, 1.07, tz + .02, '#f2c14e', { r: .5, seg: 12 }, .9, 0, .3);
    /* mug + notebook */
    Cy(g, .04, .035, .09, lx - .12, .765, tz + .12, '#e84393', { r: .4, seg: 12 });
    var nb = B(g, .2, .015, .27, -.38, .765, tz + .05, '#2e6fd0', { r: .8 }); nb.rotation.y = .2;
    if (t >= 2) { Cy(g, .05, .04, .1, -W * .4, .765, tz - .18, '#f4f1ea', { seg: 12 }); k.Sp(g, .08, -W * .4, .93, tz - .18, '#3d9a4a', { seg: 8, r: .8 }); }
    /* chair at +z */
    var cz = hz - .25, seat = o.col || '#3a4a6b';
    star5(k, g, 0, cz, .2, '#2b2b2b');
    Cy(g, .028, .028, .32, 0, .07, cz, '#9aa0a8', CH);
    B(g, .44, .08, .42, 0, .38, cz, seat, { r: .9, rd: .03 });
    B(g, .42, .48, .06, 0, .5, cz + .2, seat, { r: .9, rd: .03 }).rotation.x = .08;
    for (var s = -1; s <= 1; s += 2) B(g, .04, .03, .2, s * .21, .58, cz + .03, '#2b2b2b', { r: .5 });
  };

  /* ---------- plant 1x1 ---------- */
  M.plant = function (k, g, W, D, o) {
    var Cy = k.Cy, t = o.tier, rnd = rng(11 + t * 7);
    var pr = [.13, .16, .17, .2][t], ph = [.24, .32, .42, .46][t];
    var pot = pick(['#c46a46', '#d9734e', '#f2efe8', '#f2efe8'], t);
    Cy(g, pr, pr * .75, ph, 0, 0, 0, pot, { r: t >= 2 ? .3 : .85 });
    if (t === 3) { k.torus(g, pr, .014, 0, ph - .005, 0, GOLDC, GOLD, PI / 2); Cy(g, pr * .78, pr * .78, .03, 0, 0, 0, GOLDC, GOLD); }
    Cy(g, pr * .93, pr * .93, .02, 0, ph - .025, 0, '#3b2a1e', { r: 1 });
    var n = [9, 13, 16, 20][t], top = [.62, 1.05, 1.55, 1.85][t], lr = [.1, .13, .14, .16][t];
    if (t >= 2) Cy(g, .022, .03, top - ph - .2, 0, ph, 0, '#6d4c41', { r: .9, seg: 8 });
    for (var i = 0; i < n; i++) {
      var a = i * 2.4, f = i / n, rr = (t >= 2 ? .08 + rnd() * .13 : .05 + rnd() * .1);
      var y = t >= 2 ? ph + .2 + f * (top - ph - .35) + rnd() * .1 : ph + .1 + rnd() * (top - ph - .2);
      var ls = Math.min(lr * (.85 + rnd() * .4), (.47 - rr) / 1.8), lc = pick(['#2f7d3a', '#3d9a4a', '#4a8f3c', '#2d6b34'], i % 4);
      var lf = k.add(g, leafGeo(k), lc, { r: .7 }, Math.cos(a) * rr, y, Math.sin(a) * rr);
      lf.scale.set(ls, ls, ls); lf.rotation.set(0, -a, (t >= 2 ? .35 : .6) + rnd() * .4);
    }
  };

  function leafGeo(k) {
    if (!GEOS.leaf) { var gg = new k.T.SphereGeometry(1, 10, 6); gg.scale(1, .12, .45); gg.translate(.9, 0, 0); gg.userData.cached = true; GEOS.leaf = gg; }
    return GEOS.leaf;
  }
  /* ---------- rug 3x2 ---------- */
  M.rug = function (k, g, W, D, o) {
    var t = o.tier, col = o.col || '#b5523b', sh = k.sh;
    var tex = k.ctex('rug' + col + t, 512, 340, function (g2, w, h) {
      g2.fillStyle = sh(col, .62); g2.fillRect(0, 0, w, h);
      g2.fillStyle = '#efe4cf'; g2.fillRect(14, 14, w - 28, h - 28);
      g2.fillStyle = col; g2.fillRect(22, 22, w - 44, h - 44);
      g2.strokeStyle = '#efe4cf'; g2.lineWidth = 4; g2.strokeRect(44, 44, w - 88, h - 88);
      /* border pattern */
      g2.fillStyle = sh(col, .62);
      for (var x = 34; x < w - 34; x += 22) { g2.fillRect(x, 28, 10, 10); g2.fillRect(x, h - 38, 10, 10); }
      for (var y = 50; y < h - 40; y += 22) { g2.fillRect(28, y, 10, 10); g2.fillRect(w - 38, y, 10, 10); }
      var cx = w / 2, cy = h / 2;
      if (t === 0) { g2.fillStyle = sh(col, 1.25); for (var i = 0; i < 5; i++) g2.fillRect(70, 70 + i * 44, w - 140, 14); }
      else {
        g2.fillStyle = t === 3 ? '#e3b23c' : '#efe4cf';
        g2.beginPath(); g2.moveTo(cx, cy - 110); g2.lineTo(cx + 170, cy); g2.lineTo(cx, cy + 110); g2.lineTo(cx - 170, cy); g2.closePath(); g2.fill();
        g2.fillStyle = sh(col, .7);
        g2.beginPath(); g2.moveTo(cx, cy - 80); g2.lineTo(cx + 125, cy); g2.lineTo(cx, cy + 80); g2.lineTo(cx - 125, cy); g2.closePath(); g2.fill();
        if (t >= 2) { g2.fillStyle = '#efe4cf'; g2.beginPath(); g2.arc(cx, cy, 34, 0, 7); g2.fill(); g2.fillStyle = col; g2.beginPath(); g2.arc(cx, cy, 20, 0, 7); g2.fill();
          g2.fillStyle = t === 3 ? '#e3b23c' : '#efe4cf'; [[70, 70], [w - 70, 70], [70, h - 70], [w - 70, h - 70]].forEach(function (p) { g2.beginPath(); g2.moveTo(p[0], p[1] - 18); g2.lineTo(p[0] + 18, p[1]); g2.lineTo(p[0], p[1] + 18); g2.lineTo(p[0] - 18, p[1]); g2.fill(); }); }
      }
      for (var n2 = 0; n2 < 3000; n2++) { g2.fillStyle = 'rgba(' + (n2 % 2 ? '0,0,0' : '255,255,255') + ',.05)'; g2.fillRect((n2 * 97) % w, (n2 * 61) % h, 2, 2); }
    });
    var m = k.B(g, W * .9, .02, D * .86, 0, 0, 0, '#fff', { mat: k.texMat('rugM' + col + t, tex, { roughness: 1 }), sharp: true });
    m.castShadow = false;
    for (var s = -1; s <= 1; s += 2) { var f = k.B(g, .05, .008, D * .8, s * (W * .45 + .025), 0, 0, '#efe4cf', { r: 1, sharp: true }); f.castShadow = false; }
  };

  /* ---------- armchair 1x1 ---------- */
  M.armchair = function (k, g, W, D, o) {
    var B = k.B, sh = k.sh, t = o.tier, c = o.col || '#b86b4b', fr = t === 3 ? 1 : .9;
    var w = W * .78, d = D * .76;
    legs4(k, g, w / 2 - .07, d / 2 - .07, function (x, z) {
      if (t === 3) k.Sp(g, .04, x, .04, z, GOLDC, GOLD);
      else k.Cy(g, .028, .02, .1, x, 0, z, t >= 1 ? '#6b4430' : '#2b2b2b', { r: .5, seg: 10 });
    });
    B(g, w - .04, .3, d - .04, 0, .08, 0, sh(c, .85), { r: fr, rd: .06 });
    B(g, w - .3, .12, d - .2, 0, .38, .06, c, { r: fr, rd: .05 });
    B(g, w, .55, .18, 0, .38, -d / 2 + .09, c, { r: fr, rd: .07 });
    for (var s = -1; s <= 1; s += 2) {
      B(g, .15, .5, d, s * (w / 2 - .075), .08, 0, sh(c, .92), { r: fr, rd: .07 });
      if (t === 3) k.rz(g, .085, d, s * (w / 2 - .075), .58, 0, sh(c, .92), { r: fr });
    }
    if (t === 3) for (var r = 0; r < 2; r++) for (var i = 0; i < 3; i++) k.Sp(g, .014, -.12 + i * .12, .6 + r * .16, -d / 2 + .185, sh(c, .6), { seg: 6 });
    if (t >= 1) { var p = B(g, .3, .26, .09, 0, .48, -d / 2 + .25, t === 3 ? '#c9a24a' : '#f2c14e', { r: .95, rd: .045 }); p.rotation.x = -.25; }
  };

  /* ---------- bookshelf 2x1 ---------- */
  M.bookshelf = function (k, g, W, D, o) {
    var B = k.B, sh = k.sh, t = o.tier, wood = o.col || pick(['#efe9df', '#b48a60', '#5a3a22', '#2a2328'], t), hz = D / 2;
    var rnd = rng(42), sz = -hz + .2, iw = W * .88;
    var wm = k.wood(wood);
    for (var s = -1; s <= 1; s += 2) B(g, .045, 1.98, .38, s * (iw / 2 + .022), 0, sz, sh(wood, .9), { mat: wm });
    B(g, iw + .09, .045, .4, 0, 1.98, sz, sh(wood, .85), { mat: wm });
    B(g, iw - .004, 1.94, .02, 0, .02, -hz + .02, sh(wood, .7), { r: .7, sharp: true });
    var lv = [.05, .52, .99, 1.46];
    var pal = ['#c0392b', '#2e6fd0', '#f2c14e', '#16a085', '#8e44ad', '#ecf0f1', '#d35400', '#2c3e50', '#e84393'];
    lv.forEach(function (y, li) {
      B(g, iw, .03, .36, 0, y - .03, sz, wood, { mat: wm });
      var x = -iw / 2 + .03, blocks = 0;
      while (x < iw / 2 - .1) {
        var r = rnd();
        if (r < .5 && blocks < 3) {
          var bw = .18 + rnd() * .18, bh = .26 + rnd() * .1, v = Math.floor(rnd() * 6);
          if (x + bw > iw / 2 - .02) break;
          B(g, bw, bh, .26, x + bw / 2, y, sz + .02, '#fff', { mat: spineMat(k, v), sharp: true });
          x += bw + .01; blocks++;
        } else if (r < .75) {
          var w2 = .05 + rnd() * .03, h2 = .3 + rnd() * .1;
          var b = B(g, w2, h2, .24, x + .1, y, sz + .02, pal[Math.floor(rnd() * pal.length)], { r: .75, sharp: true });
          b.rotation.z = -.25; b.position.x = x + .02 + h2 * .13; x += .14;
        } else {
          var kind = (li === 1 && blocks === 1) ? 0 : 1 + Math.floor(rnd() * 3), cx = x + .08;
          if (kind === 0) k.Sp(g, .07, cx, y + .07, sz + .04, '#fff', { mat: k.ballMat(), seg: 12 });
          else if (kind === 1) { k.Cy(g, .05, .04, .1, cx, y, sz + .04, '#f4f1ea', { seg: 10 }); k.Sp(g, .07, cx, y + .15, sz + .04, '#3d9a4a', { seg: 8, r: .8 }); }
          else if (kind === 2) { k.Cy(g, .03, .04, .03, cx, y, sz + .04, '#222', { seg: 10 }); k.Cy(g, .05, .025, .08, cx, y + .03, sz + .04, GOLDC, GOLD); }
          else { B(g, .14, .03, .2, cx, y, sz + .02, pal[Math.floor(rnd() * pal.length)], { r: .8 }); B(g, .13, .03, .19, cx, y + .03, sz + .02, pal[Math.floor(rnd() * pal.length)], { r: .8 }); }
          x += .17;
        }
      }
    });
  };
  function spineMat(k, v) {
    var tex = k.ctex('spines' + v, 128, 64, function (g, w, h) {
      var r = rng(100 + v * 13), x = 0;
      var pal = ['#c0392b', '#2e6fd0', '#f2c14e', '#16a085', '#8e44ad', '#ecf0f1', '#d35400', '#2c3e50', '#e84393', '#7a5232', '#1f6f4a'];
      while (x < w) {
        var bw = 7 + Math.floor(r() * 9), c = pal[Math.floor(r() * pal.length)];
        g.fillStyle = c; g.fillRect(x, 0, bw, h);
        g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x + bw - 1, 0, 1, h);
        if (r() < .6) { g.fillStyle = 'rgba(255,215,120,.85)'; g.fillRect(x + 1, h * .18, bw - 3, 2); g.fillRect(x + 1, h * .76, bw - 3, 2); }
        x += bw;
      }
    });
    return k.texMat('spinesM' + v, tex, { roughness: .8 });
  }

  /* ---------- sofa 2x1 ---------- */
  M.sofa = function (k, g, W, D, o) {
    var B = k.B, sh = k.sh, t = o.tier, c = o.col || '#4a6fa5', vel = t === 3, fr = vel ? 1 : .92;
    var w = W * .96, d = D * .8, aw = vel ? .2 : .17;
    legs4(k, g, w / 2 - .08, d / 2 - .08, function (x, z) {
      if (t === 3) k.Sp(g, .05, x, .05, z, GOLDC, GOLD);
      else if (t === 0) k.Cy(g, .025, .02, .1, x, 0, z, '#222', { seg: 10 });
      else k.Cy(g, .03, .018, .1, x, 0, z, t === 2 ? '#3b2a20' : '#8a5a3b', { r: .5, seg: 10 });
    });
    B(g, w - .04, .3, d - .04, 0, .1, 0, sh(c, .82), { r: fr, rd: .06 });
    for (var s = -1; s <= 1; s += 2) {
      B(g, aw, vel ? .46 : .55, d, s * (w / 2 - aw / 2), .1, 0, sh(c, .92), { r: fr, rd: .07 });
      if (vel) k.rz(g, .12, d, s * (w / 2 - aw / 2), .56, 0, sh(c, .92), { r: fr });
    }
    B(g, w, vel ? .52 : .5, .2, 0, .4, -d / 2 + .1, c, { r: fr, rd: .08 });
    var n = t === 0 ? 1 : 2, iw = w - 2 * aw, cw = iw / n, i;
    for (i = 0; i < n; i++) B(g, cw - .02, .14, d - .22, -iw / 2 + cw * (i + .5), .4, .09, c, { r: fr, rd: .06 });
    if (t === 1 || t === 2) for (i = 0; i < n; i++) B(g, cw - .05, .34, .13, -iw / 2 + cw * (i + .5), .54, -d / 2 + .26, sh(c, 1.07), { r: fr, rd: .065 });
    if (vel) {
      for (var r = 0; r < 2; r++) for (i = 0; i < 6; i++) k.Sp(g, .016, -iw / 2 + .1 + i * (iw - .2) / 5 + (r ? (iw - .2) / 10 : 0) * (i < 5 ? 1 : 0), .62 + r * .16, -d / 2 + .205, sh(c, .55), { seg: 6 });
      B(g, w * .98, .03, .04, 0, .1, d / 2 - .02, GOLDC, GOLD);
    }
    if (t >= 1) {
      var pc = pick(['#f2c14e', '#f2c14e', '#e9e4da', '#c9a24a'], t);
      var p1 = B(g, .3, .28, .1, -iw / 2 + .2, .52, -d / 2 + .37, pc, { r: .95, rd: .05 }); p1.rotation.set(-.25, .2, .12);
      if (t >= 2) { var p2 = B(g, .28, .26, .1, iw / 2 - .2, .52, -d / 2 + .37, sh(pc, .8), { r: .95, rd: .05 }); p2.rotation.set(-.25, -.2, -.12); }
    }
  };

  /* ---------- tv 2x1 ---------- */
  function pitchTex(k) {
    return k.ctex('pitch', 512, 288, function (g, w, h) {
      for (var i = 0; i < 10; i++) { g.fillStyle = i % 2 ? '#2f9a4a' : '#38a853'; g.fillRect(i * w / 10, 0, w / 10, h); }
      g.strokeStyle = '#f4fff4'; g.lineWidth = 3; var m = 22;
      g.strokeRect(m, m, w - 2 * m, h - 2 * m);
      g.beginPath(); g.moveTo(w / 2, m); g.lineTo(w / 2, h - m); g.stroke();
      g.beginPath(); g.arc(w / 2, h / 2, 38, 0, 7); g.stroke();
      g.strokeRect(m, h / 2 - 60, 60, 120); g.strokeRect(w - m - 60, h / 2 - 60, 60, 120);
      g.strokeRect(m, h / 2 - 28, 22, 56); g.strokeRect(w - m - 22, h / 2 - 28, 22, 56);
      var pts = [[120, 90], [180, 170], [210, 120], [300, 140], [330, 80], [380, 200], [150, 230], [260, 60]];
      pts.forEach(function (p, j) { g.fillStyle = j % 2 ? '#e33b3b' : '#2e6fd0'; g.beginPath(); g.arc(p[0], p[1], 6, 0, 7); g.fill(); });
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(285, 150, 4, 0, 7); g.fill();
      g.fillStyle = 'rgba(10,14,30,.85)'; g.fillRect(14, 10, 120, 26);
      g.fillStyle = '#f2c14e'; g.font = '700 18px sans-serif'; g.textBaseline = 'middle'; g.fillText('STF 2-1  67\'', 22, 24);
    });
  }
  M.tv = function (k, g, W, D, o) {
    var B = k.B, sh = k.sh, t = o.tier, hz = D / 2;
    var unit = o.col || pick(['#f2efe8', '#8a5a3b', '#4a3022', '#16161a'], t);
    var uz = -hz + .24;
    B(g, W * .86, .06, .4, 0, 0, uz, '#222');
    B(g, W * .9, .38, .44, 0, .06, uz, unit, (t === 1 || t === 2) ? { mat: k.wood(unit) } : { r: t === 3 ? .2 : .5 });
    for (var i = 0; i < 3; i++) {
      B(g, W * .28, .32, .015, -W * .3 + i * W * .3, .09, uz + .224, sh(unit, i === 1 ? .8 : 1.06), { r: .5 });
      if (i !== 1) B(g, .12, .018, .02, -W * .3 + i * W * .3, .32, uz + .235, t === 3 ? GOLDC : '#9aa0a8', t === 3 ? GOLD : CH);
    }
    if (t === 3) B(g, W * .9, .02, .45, 0, .44, uz, GOLDC, GOLD);
    var sw = W * pick([.62, .72, .82, .92], t), shh = sw * .5625, th = pick([.07, .05, .03, .022], t), ty = .58, tz = -hz + .12;
    if (t <= 1) { B(g, .34, .02, .2, 0, .44, tz + .04, '#222'); B(g, .06, .14, .04, 0, .45, tz, '#222'); }
    else { for (var s = -1; s <= 1; s += 2) { var f = B(g, .04, .16, .14, s * sw * .36, .44, tz + .02, '#222', { r: .3, m: .5 }); f.rotation.x = .3; } }
    B(g, sw, shh, th, 0, ty, tz, '#111', { r: .25, m: .3 });
    var scr = k.tmat('pitchScreen', function () { var tx = pitchTex(k); return new k.T.MeshStandardMaterial({ map: tx, emissiveMap: tx, emissive: '#ffffff', emissiveIntensity: .85, roughness: .3 }); });
    B(g, sw * .965, shh * .93, .004, 0, ty + shh * .035, tz + th / 2 + .002, '#fff', { mat: scr, sharp: true });
    if (t >= 2) B(g, W * .55, .07, .09, 0, .44, uz + .12, '#1b1b1f', { r: .5 });
    if (t === 1 || t === 2) { k.Cy(g, .04, .05, .1, W * .38, .44, uz, '#f4f1ea', { seg: 10 }); k.Sp(g, .07, W * .38, .58, uz, '#3d9a4a', { seg: 8, r: .8 }); }
  };

  /* ---------- console 1x1 ---------- */
  M.console = function (k, g, W, D, o) {
    var B = k.B, sh = k.sh, t = o.tier, hz = D / 2;
    var cab = o.col || pick(['#f2efe8', '#8a5a3b', '#2b2b30', '#16161a'], t), cz = -hz + .26;
    legs4(k, g, W * .36, .18, function (x, z) { B(g, .04, .08, .04, x, 0, cz + z, '#222'); });
    B(g, W * .84, .36, .48, 0, .08, cz, cab, (t === 1) ? { mat: k.wood(cab) } : { r: .5 });
    for (var s = -1; s <= 1; s += 2) {
      B(g, W * .4, .3, .015, s * W * .21, .11, cz + .243, sh(cab, 1.06), { r: .5 });
      B(g, .015, .1, .02, s * .03, .2, cz + .255, t === 3 ? GOLDC : '#9aa0a8', t === 3 ? GOLD : CH);
    }
    var top = .44, lightC = pick(['#4fa3ff', '#3fd2c7', '#7ee081', '#ff5fa2'], t);
    if (t <= 1) {
      B(g, .34, .07, .26, -.12, top, cz - .04, t === 0 ? '#f4f4f6' : '#1b1b1f', { r: .4 });
      B(g, .2, .008, .006, -.12, top + .04, cz + .093, '#000', { mat: k.emis('#000', lightC, 1.6) });
    } else {
      B(g, .11, .36, .3, -.2, top, cz - .04, '#f4f4f6', { r: .4 });
      B(g, .05, .34, .31, -.2, top + .01, cz - .04, '#18181c', { r: .4 });
      B(g, .012, .2, .006, -.2, top + .08, cz + .115, '#000', { mat: k.emis('#000', lightC, 1.6) });
    }
    function pad(x, z, col, ry) {
      var p = new k.T.Group(); p.position.set(x, top, z); p.rotation.y = ry; g.add(p);
      B(p, .15, .035, .07, 0, 0, 0, col, { r: .5 });
      for (var s2 = -1; s2 <= 1; s2 += 2) { var gr = k.Sp(p, .035, s2 * .065, .02, .035, col, { seg: 10 }); gr.scale.set(1, .7, 1.3); }
      k.Cy(p, .012, .012, .02, -.035, .035, .0, '#222', { seg: 8 });
      k.Cy(p, .012, .012, .02, .03, .035, .02, '#222', { seg: 8 });
      k.Sp(p, .008, .045, .04, -.01, '#e33b3b', { seg: 6 });
    }
    pad(.18, cz + .1, t === 0 ? '#f4f4f6' : '#1b1b1f', -.3);
    if (t >= 2) pad(.2, cz - .12, '#f4f4f6', .4);
    B(g, .12, .04, .16, .16, top, cz - .05 + (t >= 2 ? -.0 : 0), '#2e6fd0', { r: .6 }).visible = t < 2;
    if (t === 3) { k.torus(g, .07, .015, .02, top + .07, cz + .16, '#18181c', { seg: 14 }, 0, 0, 0, PI); }
  };

  /* ---------- painting 1x1 (easel) ---------- */
  M.painting = function (k, g, W, D, o) {
    var B = k.B, t = o.tier, wood = t === 3 ? '#6b4430' : '#b48a60';
    var wm = k.wood(wood);
    k.tube(g, [-.3, 0, -.04], [-.05, 1.72, -.27], .022, wood, { mat: wm });
    k.tube(g, [.3, 0, -.04], [.05, 1.72, -.27], .022, wood, { mat: wm });
    k.tube(g, [0, 0, -.47], [0, 1.6, -.3], .02, wood, { mat: wm });
    k.tube(g, [-.24, .45, -.1], [.24, .45, -.1], .015, wood, { mat: wm });
    var p = new k.T.Group(); p.position.set(0, 0, .02); p.rotation.x = -.13; g.add(p);
    B(p, .74, .04, .14, 0, .48, .05, wood, { mat: wm });
    B(p, .744, .03, .02, 0, .5, .115, wood, { mat: wm });
    var fr = pick([null, '#8a5a3b', '#1b1b1f', GOLDC], t);
    var cw = .66, chh = .82;
    if (fr) B(p, cw + .1, chh + .1, .05, 0, .5, .0, fr, t === 3 ? GOLD : { r: .5 });
    var tex = k.ctex('art' + t, 256, 320, function (g2, w, h) {
      var r = rng(7 + t * 31);
      var pal = [['#f4ecd8', '#e63946', '#1d3557', '#f2c14e', '#2a9d8f'], ['#fdf0e0', '#ff7b54', '#ffb26b', '#2b4865', '#7ec8e3'], ['#1b1b2f', '#e94560', '#f2c14e', '#0f3460', '#f4f4f4'], ['#f6efe2', '#c9a227', '#14213d', '#e5989b', '#2d6a4f']][t];
      g2.fillStyle = pal[0]; g2.fillRect(0, 0, w, h);
      for (var i = 0; i < 14; i++) {
        g2.fillStyle = pal[1 + Math.floor(r() * 4)]; g2.globalAlpha = .75 + r() * .25;
        var x = r() * w, y = r() * h, s = 30 + r() * 90;
        if (i % 3 === 0) { g2.beginPath(); g2.arc(x, y, s / 2, 0, 7); g2.fill(); }
        else if (i % 3 === 1) g2.fillRect(x - s / 2, y - s / 4, s, s / 2);
        else { g2.lineWidth = 6 + r() * 8; g2.strokeStyle = g2.fillStyle; g2.beginPath(); g2.moveTo(x, y); g2.quadraticCurveTo(r() * w, r() * h, r() * w, r() * h); g2.stroke(); }
      }
      g2.globalAlpha = 1;
    });
    B(p, cw, chh, .03, 0, .52, .025, '#fff', { mat: k.texMat('artM' + t, tex, { roughness: .8 }), sharp: true });
    B(p, .08, .05, .1, 0, 1.36, -.03, wood, { mat: wm });
    /* palette on the floor-ish shelf for flavour */
    if (t <= 1) { k.Cy(g, .02, .02, .1, .25, 0, .3, '#c0392b', { seg: 8 }); k.Cy(g, .02, .02, .12, .29, 0, .27, '#2e6fd0', { seg: 8 }); }
  };

  /* ---------- floor lamp 1x1 ---------- */
  M.lamp = function (k, g, W, D, o) {
    var Cy = k.Cy, t = o.tier, lit = o.lit !== false, H = k.H;
    var shadeM = lit ? H.mat('#f8ecd4', .8, 0, '#ffcf8a', .95) : H.mat('#efe6d6', .85);
    if (t === 0) {
      Cy(g, .14, .16, .04, 0, 0, 0, '#2b2b2b', { r: .4 });
      Cy(g, .015, .015, 1.45, 0, .04, 0, '#2b2b2b', { r: .4, m: .5 });
      Cy(g, .12, .2, .26, 0, 1.42, 0, '#fff', { mat: shadeM });
    } else if (t === 1) {
      for (var i = 0; i < 3; i++) { var a = i * PI * 2 / 3 + .5; k.tube(g, [Math.cos(a) * .28, 0, Math.sin(a) * .28], [0, 1.25, 0], .018, '#b48a60', { r: .6 }); }
      Cy(g, .23, .23, .3, 0, 1.18, 0, '#fff', { mat: shadeM, seg: 20 });
    } else if (t === 2) {
      k.B(g, .3, .06, .3, -.3, 0, -.25, '#2b2b2b', { r: .3, m: .5 });
      var pts = [[-.3, .06, -.25], [-.3, 1.2, -.25], [-.24, 1.6, -.18], [-.08, 1.82, -.05], [.12, 1.85, .08], [.24, 1.72, .15]];
      for (var j = 0; j < pts.length - 1; j++) k.tube(g, pts[j], pts[j + 1], .016, '#c0c4ca', CH);
      var dome = k.add(g, new k.T.SphereGeometry(.2, 18, 8, 0, PI * 2, 0, PI / 2), '#2b2b2b', { r: .35, m: .6 }, .24, 1.5, .15);
      dome.material = H.mat('#2b2b2b', .35, .6); dome.material.side = k.T.FrontSide;
      k.Sp(g, .07, .24, 1.52, .15, '#fff', { mat: lit ? H.mat('#fff4d8', .4, 0, '#ffd59a', 1.6) : H.mat('#eeeeee', .4), seg: 10 });
    } else {
      Cy(g, .18, .2, .07, 0, 0, 0, '#f2efe8', { r: .15 });
      Cy(g, .016, .016, 1.4, 0, .07, 0, GOLDC, GOLD);
      Cy(g, .15, .25, .34, 0, 1.36, 0, '#fff', { mat: shadeM, seg: 12 });
      k.torus(g, .25, .01, 0, 1.365, 0, GOLDC, GOLD, PI / 2); k.torus(g, .15, .01, 0, 1.695, 0, GOLDC, GOLD, PI / 2);
      k.Sp(g, .025, 0, 1.74, 0, GOLDC, GOLD);
    }
  };

  /* ---------- coffee station 1x1 ---------- */
  M.coffee = function (k, g, W, D, o) {
    var B = k.B, Cy = k.Cy, sh = k.sh, t = o.tier, hz = D / 2;
    var cab = o.col || pick(['#f2efe8', '#7fa58f', '#2b2b30', '#16161a'], t), cz = -hz + .26;
    B(g, W * .8, .08, .44, 0, 0, cz, '#222');
    B(g, W * .82, .78, .48, 0, .08, cz, cab, { r: .5 });
    B(g, W * .38, .7, .012, -W * .2, .12, cz + .245, sh(cab, 1.06), { r: .5 });
    B(g, W * .38, .7, .012, W * .2, .12, cz + .245, sh(cab, 1.06), { r: .5 });
    for (var s = -1; s <= 1; s += 2) B(g, .015, .12, .02, s * .03, .62, cz + .26, t === 3 ? GOLDC : '#9aa0a8', t === 3 ? GOLD : CH);
    B(g, W * .86, .04, .52, 0, .86, cz, t === 3 ? '#f2efe8' : '#3a3a40', { r: .3 });
    var ty = .9, mx = -.1, mz = cz - .06, mc = t >= 2 ? '#c9ced4' : pick(['#e33b3b', '#2b2b30'], t), mo = t >= 2 ? CH : { r: .35 };
    B(g, .32, .36, .26, mx, ty, mz, mc, mo);
    B(g, .3, .05, .12, mx, ty + .31, mz + .12, '#222', { r: .4 });
    B(g, .26, .025, .1, mx, ty, mz + .17, '#9aa0a8', CH);
    Cy(g, .045, .04, .05, mx, ty + .21, mz + .17, '#9aa0a8', CH);
    B(g, .03, .02, .13, mx + .03, ty + .2, mz + .25, '#1b1b1b', { r: .4 }).rotation.y = -.4;
    if (t >= 2) k.rc(g, .035, .035, .012, mx + .08, ty + .26, mz + .133, '#f4f4f4', { seg: 12 }, PI / 2, 0, 0);
    B(g, .2, .012, .07, mx, ty + .362, mz, '#9aa0a8', CH);
    function cup(x, z, y, c) { Cy(g, .055, .05, .008, x, y, z, '#f4f4f4', { seg: 14 }); Cy(g, .035, .028, .06, x, y + .008, z, c, { r: .3, seg: 12 }); Cy(g, .031, .031, .004, x, y + .062, z, '#5a3a22', { seg: 10, r: .9 }); }
    cup(mx, mz + .17, ty + .025, '#f4f4f4');
    cup(.22, cz + .14, ty, t === 3 ? GOLDC : '#e84a3c');
    if (t >= 1) {
      Cy(g, .055, .06, .18, .25, ty, cz - .1, '#222', { r: .4, seg: 12 });
      Cy(g, .05, .03, .12, .25, ty + .18, cz - .1, '#000', { mat: k.tmat('beansGlass', function () { return new k.T.MeshStandardMaterial({ color: '#6b3e22', transparent: true, opacity: .8, roughness: .2 }); }), seg: 12 });
    } else Cy(g, .05, .05, .14, .25, ty, cz - .1, '#c08a55', { r: .6, seg: 12 });
  };

  /* ---------- gaming chair 1x1 ---------- */
  M.gamechair = function (k, g, W, D, o) {
    var B = k.B, t = o.tier, acc = o.col || '#d6232a', blk = '#1b1b1f';
    star5(k, g, 0, .02, .27, t === 3 ? GOLDC : '#2b2b2b');
    k.Cy(g, .035, .035, .3, 0, .07, .02, '#9aa0a8', CH);
    B(g, .48, .12, .48, 0, .36, .04, blk, { r: .8, rd: .04 });
    for (var s = -1; s <= 1; s += 2) {
      B(g, .08, .1, .46, s * .22, .42, .04, acc, { r: .8, rd: .035 });
      B(g, .035, .2, .035, s * .28, .4, .02, '#2b2b2b', { r: .4 });
      B(g, .08, .035, .24, s * .28, .6, .04, '#2b2b2b', { r: .6 });
    }
    var bk = new k.T.Group(); bk.position.set(0, .44, -.2); bk.rotation.x = -.14; g.add(bk);
    B(bk, .5, .86, .12, 0, 0, 0, blk, { r: .8, rd: .05 });
    for (s = -1; s <= 1; s += 2) B(bk, .09, .62, .14, s * .22, .06, .01, acc, { r: .8, rd: .04 });
    B(bk, .14, .6, .01, 0, .1, .062, acc, { r: .8, sharp: true });
    B(bk, .28, .11, .07, 0, .66, .08, acc, { r: .9, rd: .035 });
    B(bk, .24, .1, .07, 0, .16, .08, blk, { r: .9, rd: .035 });
    if (t >= 1) B(bk, .1, .1, .006, 0, .45, .067, '#000', { mat: t === 3 ? k.H.mat(GOLDC, .25, .9) : k.emis('#111', acc, .9), sharp: true });
    if (t >= 2) B(g, .5, .015, .02, 0, .3, .29, '#000', { mat: k.emis('#000', t === 3 ? '#f2c14e' : '#3fd2c7', 1.4), sharp: true });
  };

  /* ---------- tower speaker 1x1 ---------- */
  M.speaker = function (k, g, W, D, o) {
    var B = k.B, t = o.tier, h = [.95, 1.1, 1.25, 1.4][t], w = [.36, .38, .4, .42][t], d = .38, z = -.04;
    var body = o.col || pick(['#1a1a1e', '#2b2d31', '#5a3a22', '#111114'], t), ring = t === 3 ? GOLDC : '#3a3a40';
    B(g, w + .06, .05, d + .06, 0, 0, z, '#18181b');
    B(g, w, h, d, 0, .05, z, body, { r: t === 3 ? .15 : .5 });
    var fz = z + d / 2;
    B(g, w * .9, h * .94, .012, 0, .05 + h * .03, fz + .006, '#141417', { r: .8 });
    var ys = t < 2 ? [.35] : [.3, .62];
    ys.forEach(function (y) {
      k.rc(g, .135, .135, .02, 0, y, fz + .015, ring, t === 3 ? GOLD : { r: .4, m: .3 }, PI / 2, 0, 0);
      k.rc(g, .115, .05, .05, 0, y, fz + .01, '#25252a', { r: .5, seg: 18 }, PI / 2, 0, 0);
      k.Sp(g, .035, 0, y, fz + .03, '#3a3a40', { seg: 10, r: .3, m: .4 });
    });
    var ty = .05 + h - .2;
    k.rc(g, .06, .06, .02, 0, ty, fz + .015, ring, t === 3 ? GOLD : { r: .4, m: .3 }, PI / 2, 0, 0);
    k.Sp(g, .03, 0, ty, fz + .02, '#c0c4ca', { seg: 10, r: .2, m: .6 });
    if (t >= 1) k.Sp(g, .008, w * .35, .12, fz + .014, '#000', { mat: k.emis('#000', '#3fd2c7', 1.6), seg: 6 });
  };

  /* ---------- guitar on stand 1x1 ---------- */
  M.guitar = function (k, g, W, D, o) {
    var B = k.B, t = o.tier, col = o.col || pick(['#d9a05b', '#b5642c', '#151515', '#f2efe8'], t), stand = '#2b2b2b';
    k.tube(g, [-.18, 0, .16], [0, .28, -.02], .014, stand, { r: .4, m: .4 });
    k.tube(g, [.18, 0, .16], [0, .28, -.02], .014, stand, { r: .4, m: .4 });
    k.tube(g, [0, 0, -.3], [0, .28, -.02], .014, stand, { r: .4, m: .4 });
    k.tube(g, [0, .28, -.02], [0, 1.0, -.2], .014, stand, { r: .4, m: .4 });
    k.tube(g, [-.13, .26, .04], [.13, .26, .04], .02, stand, { r: .6 });
    B(g, .1, .04, .05, 0, .98, -.18, stand, { r: .6 });
    var p = new k.T.Group(); p.position.set(0, .2, .05); p.rotation.x = -.2; g.add(p);
    k.rc(p, .2, .2, .1, 0, .22, 0, col, { r: .3, seg: 20 }, PI / 2, 0, 0);
    k.rc(p, .155, .155, .1, 0, .48, 0, col, { r: .3, seg: 20 }, PI / 2, 0, 0);
    if (t === 1) k.rc(p, .16, .16, .102, 0, .22, 0, '#5a2a12', { r: .3, seg: 20 }, PI / 2, 0, 0).scale.set(1.2, 1, 1.2);
    k.rc(p, .05, .05, .004, 0, .44, .051, '#1a120c', { seg: 16 }, PI / 2, 0, 0);
    if (t !== 1) k.rc(p, .065, .065, .002, 0, .44, .0505, t === 3 ? GOLDC : '#3a2618', t === 3 ? GOLD : { seg: 16 }, PI / 2, 0, 0);
    B(p, .13, .025, .015, 0, .14, .05, '#2a1a10');
    B(p, .05, .52, .03, 0, .6, .02, '#6b4430', { r: .5, sharp: true });
    B(p, .046, .5, .006, 0, .62, .037, '#2a1a10', { sharp: true });
    B(p, .07, .15, .025, 0, 1.11, .015, t === 3 ? '#f2efe8' : '#2a1a10', { r: .5, sharp: true });
    B(p, .03, .9, .003, 0, .18, .056, '#d8d8d8', { r: .3, m: .6, sharp: true });
    for (var i = 0; i < 3; i++) for (var s = -1; s <= 1; s += 2) k.rx(p, .008, .03, s * .048, 1.16 + i * .035, .015, t === 3 ? GOLDC : '#c0c4ca', CH);
  };

  /* ---------- chess table 1x1 ---------- */
  M.chess = function (k, g, W, D, o) {
    var B = k.B, Cy = k.Cy, t = o.tier, wood = pick(['#b48a60', '#8a5a3b', '#4a3022', '#f2efe8'], t), z = -.1;
    Cy(g, .2, .24, .05, 0, 0, z, wood, { r: .5 });
    Cy(g, .045, .06, .62, 0, .05, z, wood, { r: .5, seg: 12 });
    B(g, .62, .05, .62, 0, .66, z, wood, t === 3 ? { r: .15 } : { mat: k.wood(wood, .5) });
    if (t === 3) B(g, .64, .02, .64, 0, .66, z, GOLDC, GOLD);
    var cA = pick(['#ecd9b0', '#ecd9b0', '#e8e4dc', '#f6f2ea'], t), cB = pick(['#7a5232', '#5a3a22', '#2b2b30', '#1b1b1f'], t);
    var tex = k.ctex('chess' + t, 256, 256, function (g2, w, h) {
      g2.fillStyle = cB; g2.fillRect(0, 0, w, h);
      var m = 12, s = (w - 2 * m) / 8;
      for (var r = 0; r < 8; r++) for (var c = 0; c < 8; c++) { g2.fillStyle = (r + c) % 2 ? cB : cA; g2.fillRect(m + c * s, m + r * s, s, s); }
      g2.strokeStyle = t === 3 ? '#d4a73a' : 'rgba(0,0,0,.4)'; g2.lineWidth = 3; g2.strokeRect(m, m, w - 2 * m, h - 2 * m);
    });
    B(g, .5, .012, .5, 0, .71, z, '#fff', { mat: k.texMat('chessM' + t, tex, { roughness: .4 }), sharp: true });
    var sq = .476 / 8, bx = -.238 + sq / 2, by = .722;
    var pawn = k.lathe('pawn', [[0, 0], [.017, 0], [.017, .006], [.01, .012], [.006, .03], [.011, .033], [.012, .04], [.009, .048], [.004, .052], [0, .053]], 10);
    var king = k.lathe('king', [[0, 0], [.02, 0], [.02, .008], [.012, .016], [.008, .05], [.014, .056], [.012, .07], [.006, .078], [0, .08]], 10);
    var rook = k.lathe('rook', [[0, 0], [.019, 0], [.019, .008], [.012, .015], [.012, .045], [.016, .048], [.016, .062], [0, .062]], 10);
    var wM = k.H.mat(t === 3 ? '#f6f2ea' : '#f4efe4', .35), bM = k.H.mat(t === 3 ? '#1b1b1f' : '#26262b', .35, t === 3 ? .2 : 0);
    var pcs = [[pawn, 0, 1, wM], [pawn, 1, 1, wM], [pawn, 4, 3, wM], [pawn, 6, 1, wM], [rook, 0, 0, wM], [king, 4, 0, wM],
               [pawn, 2, 6, bM], [pawn, 3, 4, bM], [pawn, 7, 6, bM], [rook, 7, 7, bM], [king, 3, 7, bM]];
    pcs.forEach(function (p) { var m = k.H.mesh(p[0], p[3], bx + p[1] * sq, by, z + (3.5 - p[2]) * sq); g.add(m); });
    B(g, .01, .03, .01, bx + 4 * sq, by + .08, z + 3.5 * sq, '#f4efe4', { sharp: true });
    B(g, .01, .03, .01, bx + 3 * sq, by + .08, z - 3.5 * sq, '#26262b', { sharp: true });
    var sz = .32;
    Cy(g, .12, .14, .03, 0, 0, sz, '#2b2b2b', { r: .4 });
    Cy(g, .022, .022, .4, 0, .03, sz, '#9aa0a8', CH);
    Cy(g, .15, .15, .07, 0, .43, sz, o.col || '#7b2e3a', { r: .9 });
  };

  /* ---------- road bike on a trainer stand 1x2 ---------- */
  M.bike = function (k, g, W, D, o) {
    var B = k.B, t = o.tier, fc = o.col || pick(['#2e6fd0', '#c8322b', '#1b1d21', '#f4f4f6'], t), fo = { r: .35, m: .35 };
    var acc = t === 3 ? GOLDC : '#9aa0a8', ao = t === 3 ? GOLD : CH, wy = .39, wr = .33;
    var R = [0, wy, -.5], BB = [0, .33, -.08], ST = [0, .84, -.22], HT = [0, .86, .34], HB = [0, .7, .38], F = [0, wy, .5];
    k.tube(g, BB, ST, .02, fc, fo); k.tube(g, ST, HT, .018, fc, fo); k.tube(g, BB, HB, .024, fc, fo);
    k.tube(g, HB, HT, .024, fc, fo);
    for (var s = -1; s <= 1; s += 2) {
      k.tube(g, [s * .035, BB[1], BB[2]], [s * .04, R[1], R[2]], .011, fc, fo);
      k.tube(g, [s * .03, ST[1] - .04, ST[2]], [s * .04, R[1], R[2]], .01, fc, fo);
      k.tube(g, [s * .02, HB[1], HB[2]], [s * .035, F[1], F[2]], .012, fc, fo);
    }
    k.tube(g, ST, [0, .93, -.25], .012, acc, ao);
    B(g, .08, .035, .25, 0, .92, -.27, '#1b1b1f', { r: .8, rd: .015 });
    k.tube(g, HT, [0, .9, .42], .014, acc, ao);
    k.rx(g, .012, .42, 0, .9, .43, '#1b1b1f', { r: .6 });
    for (s = -1; s <= 1; s += 2) k.tube(g, [s * .2, .9, .43], [s * .2, .78, .5], .012, '#1b1b1f', { r: .6 });
    k.rc(g, .09, .09, .012, .05, .33, -.08, acc, ao, 0, 0, PI / 2);
    B(g, .02, .17, .025, .065, .25, -.08, '#2b2b2b', { r: .4 });
    k.tube(g, [.04, .32, -.06], [.04, .22, .0], .006, '#555', { r: .5 });
    [R, F].forEach(function (c) {
      k.torus(g, wr, .022, 0, c[1], c[2], '#1b1b1f', { r: .9, seg: 26 }, 0, PI / 2, 0);
      k.torus(g, wr - .03, .012, 0, c[1], c[2], t >= 2 ? '#1b1b1f' : acc, t >= 2 ? { r: .3, m: .3, seg: 26 } : { r: .25, m: .8, seg: 26 }, 0, PI / 2, 0);
      k.rx(g, .022, .1, 0, c[1], c[2], acc, ao);
      for (var i = 0; i < 4; i++) { var sp = B(g, .004, (wr - .04) * 2, .008, 0, c[1] - (wr - .04), c[2], '#c0c4ca', { r: .3, m: .7, sharp: true }); sp.rotation.x = i * PI / 4; }
    });
    for (s = -1; s <= 1; s += 2) k.tube(g, [s * .26, 0, -.62], [s * .05, wy, -.5], .016, '#2b2b2b', { r: .4, m: .4 });
    k.rx(g, .016, .56, 0, .018, -.62, '#2b2b2b', { r: .4, m: .4 });
    k.rc(g, .04, .04, .08, 0, .045, -.44, '#3a3a40', { r: .4, m: .4 }, 0, 0, PI / 2);
    B(g, .22, .055, .26, 0, 0, .5, '#2b2b2b', { r: .7 });
  };

  /* ---------- trophy cabinet 2x1 ---------- */
  M.trophy = function (k, g, W, D, o) {
    var B = k.B, t = o.tier, wood = o.col || pick(['#5a3a22', '#4a3022', '#2a2328', '#1b1b1f'], t), hz = D / 2;
    var cw = W * .9, ch = 1.92, d = .42, cz = -hz + .23, trim = t >= 2 ? GOLDC : '#9aa0a8', to = t >= 2 ? GOLD : CH;
    var wdm = k.wood(wood, .45);
    B(g, cw, .14, d, 0, 0, cz, wood, { mat: wdm });
    B(g, cw + .04, .07, d + .04, 0, ch, cz, wood, { mat: wdm });
    for (var s = -1; s <= 1; s += 2) B(g, .05, ch - .14, d, s * (cw / 2 - .025), .14, cz, wood, { mat: wdm });
    B(g, cw - .1, ch - .14, .02, 0, .14, cz - d / 2 + .01, '#000', { mat: k.emis(k.sh(wood, 1.1), '#5a4022', .45, .7), sharp: true });
    var lightM = k.emis('#fff6dc', '#ffd98a', 1.5);
    B(g, cw - .12, .015, .03, 0, ch - .03, cz + .12, '#000', { mat: lightM, sharp: true });
    var shelves = [.14, .74, 1.32];
    for (var i = 1; i < 3; i++) {
      k.pane(g, cw - .1, .018, d - .06, 0, shelves[i] - .018, cz - .01, k.glass());
      B(g, cw - .12, .01, .02, 0, shelves[i] - .03, cz + .13, '#000', { mat: lightM, sharp: true });
    }
    var gl = k.pane(g, cw - .1, ch - .16, .012, 0, .15, cz + d / 2 - .006, k.glass()); gl.renderOrder = 2;
    B(g, .02, ch - .164, .02, 0, .15, cz + d / 2 - .005, trim, to);
    for (s = -1; s <= 1; s += 2) B(g, .018, .14, .025, s * .04, .95, cz + d / 2 + .01, trim, to);
    B(g, cw, .03, .02, 0, .11, cz + d / 2 + .0, trim, to);
    var n = Math.max(0, Math.min(12, (o.cups | 0)));
    var cupG = k.lathe('cupA', [[0, 0], [.055, 0], [.055, .025], [.03, .035], [.012, .06], [.012, .1], [.03, .11], [.058, .15], [.068, .21], [.07, .25], [.062, .25], [.05, .2], [0, .17]], 16);
    var cupB = k.lathe('cupB', [[0, 0], [.05, 0], [.05, .04], [.03, .045], [.018, .06], [.018, .17], [.03, .19], [.012, .2], [.03, .205], [.043, .225], [.047, .25], [.043, .275], [.03, .29], [0, .297]], 14);
    var hG = GEOS.handle || (GEOS.handle = new k.T.TorusGeometry(.04, .008, 6, 10, PI));
    var gM = k.H.mat('#e3b23c', .22, .9, '#5a3e00', .35), sM = k.H.mat('#d8dde3', .2, .9, '#2a2e33', .3);
    if (n === 0) {
      k.Cy(g, .05, .06, .04, 0, shelves[1], cz, '#1b1b1f', { seg: 12 });
      k.Sp(g, .09, 0, shelves[1] + .13, cz, '#fff', { mat: k.ballMat(), seg: 14 });
    }
    for (var c = 0; c < n; c++) {
      var sl = Math.floor(c / 4), inRow = Math.min(4, n - sl * 4), j = c % 4;
      var x = (j - (inRow - 1) / 2) * .38, y = shelves[sl], sc = c === 0 ? 1.25 : .95 + ((c * 7) % 3) * .08;
      var mat = c % 5 === 3 ? sM : gM, isA = c % 2 === 0;
      var m = k.H.mesh(isA ? cupG : cupB, mat, x, y, cz); m.scale.set(sc, sc, sc); g.add(m);
      if (isA) for (s = -1; s <= 1; s += 2) { var hm = k.H.mesh(hG, mat, x + s * .065 * sc, y + .19 * sc, cz); hm.rotation.z = -s * PI / 2; hm.scale.set(sc, sc, sc); g.add(hm); }
    }
  };

  /* ---------- treadmill 1x2 ---------- */
  M.treadmill = function (k, g, W, D, o) {
    var B = k.B, t = o.tier, acc = o.col || pick(['#9aa0a8', '#c8322b', '#2e6fd0', GOLDC], t), body = '#2b2d31';
    legs4(k, g, W * .3, D * .4, function (x, z) { B(g, .07, .05, .07, x, 0, z + .05, '#111'); });
    B(g, W * .66, .14, D * .84, 0, .05, .1, body, { r: .5 });
    B(g, W * .5, .02, D * .76, 0, .19, .12, '#0e0e10', { r: .95, sharp: true });
    for (var s = -1; s <= 1; s += 2) B(g, .07, .03, D * .76, s * W * .29, .19, .12, acc, t === 3 ? GOLD : { r: .4, m: .5 });
    B(g, W * .72, .22, .32, 0, .05, -D / 2 + .18, body, { r: .4 });
    B(g, W * .5, .04, .01, 0, .17, -D / 2 + .345, acc, t === 3 ? GOLD : { r: .4 });
    for (s = -1; s <= 1; s += 2) {
      k.tube(g, [s * W * .3, .25, -D / 2 + .2], [s * W * .3, 1.22, -D / 2 + .42], .028, '#5c6068', CH);
      k.tube(g, [s * W * .3, 1.05, -D / 2 + .36], [s * W * .3, 1.05, -D / 2 + .75], .02, '#3a3d44', { r: .6 });
    }
    var con = B(g, W * .66, .26, .16, 0, 1.12, -D / 2 + .44, '#33363d', { r: .4 }); con.rotation.x = -.45;
    var scr = B(g, W * (t >= 2 ? .44 : .32), .15, .006, 0, 1.17, -D / 2 + .515, '#000', { mat: k.emis('#06202a', t >= 2 ? '#7fb6ff' : '#3fd2c7', .9), sharp: true }); scr.rotation.x = -.45;
    k.Cy(g, .03, .03, .14, W * .24, 1.02, -D / 2 + .6, '#3fd2c7', { r: .3, seg: 10 });
  };

  /* ---------- weight bench 2x1 ---------- */
  M.weights = function (k, g, W, D, o) {
    var B = k.B, Cy = k.Cy, t = o.tier, pad = o.col || pick(['#2b2b30', '#b8322a', '#1f3a6b', '#1b1b1f'], t);
    var steel = t === 3 ? GOLDC : '#3a3d44', so = t === 3 ? GOLD : { r: .4, m: .5 };
    B(g, .06, .38, .06, 0, 0, .34, steel, so); B(g, .06, .38, .06, 0, 0, -.2, steel, so);
    B(g, .36, .04, .08, 0, 0, .34, steel, so); B(g, .36, .04, .08, 0, 0, -.2, steel, so);
    B(g, .3, .1, .9, 0, .38, .06, pad, { r: .8, rd: .04 });
    for (var s = -1; s <= 1; s += 2) {
      B(g, .06, 1.25, .06, s * .5, 0, -.36, '#5c6068', CH);
      B(g, .3, .04, .3, s * .5, 0, -.36, '#3a3d44', { r: .5 });
      B(g, .08, .04, .08, s * .5, 1.04, -.32, '#3a3d44', { r: .5 });
    }
    k.rx(g, .016, 1.92, 0, 1.1, -.31, '#c0c4ca', CH);
    var pM = k.H.mat(t === 3 ? '#2b2b30' : '#1d1d20', .5, t === 3 ? .3 : 0);
    [[.78, .2, .05], [.85, .15, .045]].forEach(function (p) {
      for (var s2 = -1; s2 <= 1; s2 += 2) k.rc(g, p[1], p[1], p[2], s2 * p[0], 1.1, -.31, '#000', { mat: pM, seg: 20 }, 0, 0, PI / 2);
    });
    for (s = -1; s <= 1; s += 2) k.rc(g, .03, .03, .03, s * .72, 1.1, -.31, t === 3 ? GOLDC : '#c0c4ca', t === 3 ? GOLD : CH, 0, 0, PI / 2);
    var rx = .75;
    B(g, .36, .04, .3, rx, .3, .2, '#3a3d44', { r: .5 });
    for (s = -1; s <= 1; s += 2) B(g, .04, .32, .3, rx + s * .16, 0, .2, '#3a3d44', { r: .5 });
    [[-.09, .07], [0, .085], [.09, .1]].forEach(function (p, i) {
      var z = .2 + p[0] * 1.2;
      k.rx(g, .014, .2, rx, .34 + p[1], z, '#c0c4ca', CH);
      for (var s3 = -1; s3 <= 1; s3 += 2) k.rc(g, p[1] * .7, p[1] * .7, .05, rx + s3 * .1, .34 + p[1], z, t === 3 ? '#2b2b30' : '#1d1d20', { r: .5, seg: 6 }, 0, 0, PI / 2);
    });
    var kx = -.75;
    k.Sp(g, .1, kx, .1, .25, t === 3 ? GOLDC : '#2b2b30', t === 3 ? GOLD : { r: .5, seg: 14 });
    k.torus(g, .06, .015, kx, .22, .25, t === 3 ? GOLDC : '#2b2b30', t === 3 ? GOLD : { r: .5 }, 0, 0, 0, PI);
    B(g, .5, .01, .3, kx, 0, .25, '#3a6b4a', { r: 1, sharp: true }).castShadow = false;
  };

  /* ---------- mini goal 2x1 ---------- */
  M.minigoal = function (k, g, W, D, o) {
    var T = k.T, wc = '#f4f4f4', wo = { r: .4, seg: 10 }, hx = W * .425, fz = .2, bz = -.45, tz = -.1, h = 1.0, r = .035;
    for (var s = -1; s <= 1; s += 2) {
      k.Cy(g, r, r, h, s * hx, 0, fz, wc, wo);
      k.rz(g, r * .8, fz - tz, s * hx, h, (fz + tz) / 2, wc, wo);
      k.tube(g, [s * hx, h, tz], [s * hx, .03, bz], r * .7, wc, wo);
      k.tube(g, [s * hx, .03, fz], [s * hx, .03, bz], r * .6, wc, wo);
    }
    k.rx(g, r, hx * 2 + r * 2, 0, h, fz, wc, wo);
    k.rx(g, r * .7, hx * 2, 0, .03, bz, wc, wo);
    var nt = k.ctex('net', 64, 64, function (g2, w, hh) {
      g2.clearRect(0, 0, w, hh); g2.strokeStyle = 'rgba(255,255,255,.95)'; g2.lineWidth = 4;
      g2.beginPath(); g2.moveTo(0, 0); g2.lineTo(w, hh); g2.moveTo(w, 0); g2.lineTo(0, hh); g2.stroke();
    }, 1, 1);
    var nm = k.tmat('netM', function () { return new T.MeshStandardMaterial({ map: nt, transparent: true, opacity: .85, alphaTest: .05, side: T.DoubleSide, depthWrite: false, roughness: .9 }); });
    function netGeo(geo, sx, sy) { var uv = geo.attributes.uv; for (var i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * sx, uv.getY(i) * sy); return geo; }
    var den = 9;
    var top = k.H.mesh(netGeo(new T.PlaneGeometry(hx * 2, fz - tz), hx * 2 * den, (fz - tz) * den), nm, 0, h, (fz + tz) / 2); top.rotation.x = -PI / 2; g.add(top);
    var bl = Math.sqrt(h * h + (tz - bz) * (tz - bz));
    var back = k.H.mesh(netGeo(new T.PlaneGeometry(hx * 2, bl), hx * 2 * den, bl * den), nm, 0, h / 2, (tz + bz) / 2); back.rotation.x = Math.atan2(tz - bz, h); g.add(back);
    var shp = new T.Shape(); shp.moveTo(fz, 0); shp.lineTo(fz, h); shp.lineTo(tz, h); shp.lineTo(bz, 0); shp.closePath();
    for (s = -1; s <= 1; s += 2) {
      var sg = new T.ShapeGeometry(shp); netGeo(sg, den, den);
      var sm = k.H.mesh(sg, nm, s * hx, 0, 0); sm.rotation.y = -PI / 2; g.add(sm);
    }
    [top, back].forEach(function (m) { m.castShadow = false; });
    k.Sp(g, .11, .1, .11, .37, '#fff', { mat: k.ballMat(), seg: 16 });
    for (s = -1; s <= 1; s += 2) { k.Cy(g, .0, .05, .14, s * .75, 0, .4, '#ff7a1a', { r: .5, seg: 12 }); k.Cy(g, .07, .07, .012, s * .75, 0, .4, '#ff7a1a', { r: .5, seg: 12 }); }
  };

  /* ---------- framed jersey 1x1 ---------- */
  M.jersey = function (k, g, W, D, o) {
    var B = k.B, T = k.T, t = o.tier, col = o.col || '#c8102e', num = (o.num === undefined || o.num === null) ? 10 : o.num;
    var frame = pick(['#1b1b1f', '#8a5a3b', '#3b2a20', GOLDC], t), fo = t === 3 ? GOLD : { r: .45 };
    var backing = pick(['#1d2a44', '#2b2d31', '#111114', '#123326'], t), zf = -.05;
    B(g, .9, .04, .32, 0, 0, zf, t === 3 ? '#f2efe8' : '#2b2b2b', { r: .4 });
    for (var s = -1; s <= 1; s += 2) B(g, .04, 1.5, .04, s * .41, .04, zf, frame, fo);
    var y0 = .5, fw = .76, fh = .94;
    B(g, fw, fh, .05, 0, y0, zf, frame, fo);
    B(g, fw - .08, fh - .08, .01, 0, y0 + .04, zf + .026, backing, { r: .95, sharp: true });
    var shp = new T.Shape();
    var P = [[-.07, .3], [-.16, .28], [-.29, .17], [-.23, .07], [-.155, .12], [-.15, -.3], [.15, -.3], [.155, .12], [.23, .07], [.29, .17], [.16, .28], [.07, .3], [.035, .26], [-.035, .26]];
    shp.moveTo(P[0][0], P[0][1]); for (var i = 1; i < P.length; i++) shp.lineTo(P[i][0], P[i][1]); shp.closePath();
    var cy = y0 + fh / 2 + .01, cz = zf + .034;
    var shirt = k.H.mesh(new T.ShapeGeometry(shp), k.H.mat(col, .85), 0, cy, cz); g.add(shirt); shirt.castShadow = false;
    var fg = lum(col) > .6 ? '#141414' : '#ffffff';
    var ntex = k.H.textTex(String(num), col, fg, 128, 128, { fs: 92 });
    ntex.userData.cached = false;
    var np = k.H.mesh(new T.PlaneGeometry(.2, .2), new T.MeshStandardMaterial({ map: ntex, roughness: .85 }), 0, cy - .05, cz + .004); np.castShadow = false; g.add(np);
    B(g, .08, .02, .006, 0, cy + .265, cz + .002, fg === '#ffffff' ? '#f4f4f4' : '#141414', { sharp: true }).castShadow = false;
    for (s = -1; s <= 1; s += 2) { var cf = B(g, .09, .02, .006, s * .26, cy + .105, cz + .002, fg === '#ffffff' ? '#f4f4f4' : '#141414', { sharp: true }); cf.rotation.z = s * .98; cf.castShadow = false; }
    k.pane(g, fw - .08, fh - .08, .006, 0, y0 + .04, zf + .045, k.glass());
    var pl = k.texMat('jerseyPlaque' + t, k.ctex('jplaque' + t, 256, 48, function (g2, w, h) {
      g2.fillStyle = t === 3 ? '#d4a73a' : '#c0c4ca'; g2.fillRect(0, 0, w, h); g2.fillStyle = '#1b1b1f'; g2.font = '700 26px sans-serif'; g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.fillText('MATCH WORN', w / 2, h / 2 + 1);
    }), { roughness: .3, metalness: .6 });
    B(g, .26, .05, .006, 0, y0 + .015, zf + .031, '#fff', { mat: pl, sharp: true });
  };

  /* ---------- pool table 3x2 ---------- */
  M.pooltable = function (k, g, W, D, o) {
    var B = k.B, Cy = k.Cy, sh = k.sh, t = o.tier, felt = o.col || '#1e7d4a', wood = pick(['#6b4430', '#5a3a22', '#3b2a20', '#2a1d14'], t);
    var tw = W * .86, td = D * .8, ty = .82, rw = .12;
    legs4(k, g, tw / 2 - .18, td / 2 - .16, function (x, z) { B(g, .14, .64, .14, x, 0, z, sh(wood, .85), { r: .5 }); if (t === 3) B(g, .16, .05, .16, x, 0, z, GOLDC, GOLD); });
    var pwm = k.wood(wood, .45);
    B(g, tw - .06, .2, td - .06, 0, .62, 0, wood, { mat: pwm });
    B(g, tw - 2 * rw + .02, .02, td - 2 * rw + .02, 0, ty, 0, felt, { r: .95, sharp: true });
    for (var s = -1; s <= 1; s += 2) {
      B(g, tw, .06, rw, 0, ty, s * (td / 2 - rw / 2), wood, { mat: pwm });
      B(g, rw, .06, td - 2 * rw, s * (tw / 2 - rw / 2), ty, 0, wood, { mat: pwm });
      B(g, tw - 2 * rw, .035, .035, 0, ty + .01, s * (td / 2 - rw - .017), sh(felt, .8), { r: .95, sharp: true });
      B(g, .035, .035, td - 2 * rw, s * (tw / 2 - rw - .017), ty + .01, 0, sh(felt, .8), { r: .95, sharp: true });
    }
    var pk = t >= 2 ? GOLDC : '#111', po = t >= 2 ? GOLD : { r: .8 };
    [[-1, -1], [0, -1], [1, -1], [-1, 1], [0, 1], [1, 1]].forEach(function (p) {
      var px = p[0] * (tw / 2 - rw + .01), pz = p[1] * (td / 2 - rw + .01);
      Cy(g, .055, .055, .012, px, ty + .06, pz, pk, { r: po.r, m: po.m || 0, seg: 14 });
      Cy(g, .04, .04, .014, px, ty + .061, pz, '#050505', { r: 1, seg: 12 });
    });
    var bc = ['#f1c40f', '#2e6fd0', '#c0392b', '#8e44ad', '#e67e22', '#16a085', '#7b241c', '#111111', '#f1c40f', '#2e6fd0'];
    var n = 0, br = .028, bx0 = tw * .2;
    for (var row = 0; row < 4; row++) for (var c = 0; c <= row; c++) { k.Sp(g, br, bx0 + row * br * 1.75, ty + .02 + br, (c - row / 2) * br * 2.02, bc[n % bc.length], { r: .15, seg: 10 }); n++; }
    k.Sp(g, br, -tw * .25, ty + .02 + br, 0, '#fbfbf5', { r: .15, seg: 10 });
    k.rc(g, .008, .014, 1.3, -tw * .05, ty + .05, td * .2, '#d8b27a', { r: .4, seg: 8 }, 0, .25, PI / 2);
    B(g, .05, .03, .05, tw / 2 - .25, ty + .06, -td / 2 + .06, '#2e6fd0', { r: .7 });
  };

  /* ---------- upright piano 2x1 ---------- */
  M.piano = function (k, g, W, D, o) {
    var B = k.B, t = o.tier, col = o.col || pick(['#2a1d14', '#0e0e10', '#0e0e10', '#f4f2ec'], t), kO = { r: .15, m: .2 }, hz = D / 2;
    var pw = W * .78, bz = -hz + .2;
    B(g, pw, 1.22, .36, 0, 0, bz, col, (t === 0 && !o.col) ? { mat: k.wood(col, .35) } : kO);
    B(g, pw + .02, .04, .4, 0, 1.22, bz, col, kO);
    B(g, pw * .9, .55, .01, 0, .1, bz + .185, k.sh(col, 1.15), kO);
    B(g, pw, .08, .32, 0, .68, -hz + .52, col, kO);
    var keys = k.ctex('pianokeys', 512, 64, function (g2, w, h) {
      g2.fillStyle = '#f6f4ee'; g2.fillRect(0, 0, w, h); var n = 36, kw = w / n;
      g2.fillStyle = 'rgba(0,0,0,.35)'; for (var i = 1; i < n; i++) g2.fillRect(i * kw, 0, 1, h);
      g2.fillStyle = '#111'; for (i = 0; i < n - 1; i++) { var m = i % 7; if (m === 2 || m === 6) continue; g2.fillRect((i + 1) * kw - kw * .3, 0, kw * .6, h * .6); }
    });
    B(g, pw - .1, .025, .16, 0, .76, -hz + .58, '#fff', { mat: k.texMat('pianokeysM', keys, { roughness: .35 }), sharp: true });
    for (var s = -1; s <= 1; s += 2) {
      B(g, .05, .14, .34, s * (pw / 2 - .025), .68, -hz + .53, col, kO);
      B(g, .05, .68, .05, s * (pw / 2 - .04), 0, -hz + .62, col, kO);
      B(g, .06, .04, .3, s * (pw / 2 - .04), 0, -hz + .5, col, kO);
    }
    var fb = B(g, pw - .1, .14, .03, 0, .8, -hz + .43, col, kO); fb.rotation.x = -.25;
    var sm = B(g, .42, .28, .01, 0, .9, -hz + .405, '#f4f1ea', { r: .8, sharp: true }); sm.rotation.x = -.2;
    for (var i = 0; i < 3; i++) k.Cy(g, .012, .012, .015, -.05 + i * .05, .04, bz + .2, GOLDC, Object.assign({ seg: 8 }, GOLD));
    if (t >= 1) { k.Cy(g, .03, .07, .2, pw * .3, 1.26, bz, '#3b2a20', { seg: 4, r: .4 }); B(g, .16, .2, .02, -pw * .3, 1.26, bz, GOLDC, GOLD).rotation.x = -.15; }
    if (t === 3) for (s = -1; s <= 1; s += 2) { k.Cy(g, .02, .02, .12, s * pw * .36, 1.26, bz + .05, '#f4f1ea', { seg: 8 }); k.Sp(g, .012, s * pw * .36, 1.4, bz + .05, '#000', { mat: k.emis('#ffd59a', '#ffb347', 2), seg: 6 }); }
    var bc = t === 3 ? '#f4f2ec' : col;
    B(g, .72, .06, .3, 0, .44, hz - .17, bc, kO);
    if (t >= 1) B(g, .68, .04, .26, 0, .5, hz - .17, t === 3 ? '#5d4a7d' : '#2b2b30', { r: .95, rd: .015 });
    legs4(k, g, .32, .11, function (x, z) { B(g, .04, .44, .04, x, 0, hz - .17 + z, bc, kO); });
  };

  /* ---------- aquarium 2x1 ---------- */
  M.aquarium = function (k, g, W, D, o) {
    var B = k.B, T = k.T, t = o.tier, cab = o.col || pick(['#232327', '#5a3a22', '#1b1b1f', '#f2efe8'], t), hz = D / 2;
    var aw = W * .88, az = -hz + .25, ad = .46;
    B(g, aw + .02, .7, ad + .02, 0, 0, az, cab, { r: .4 });
    for (var s = -1; s <= 1; s += 2) B(g, aw * .48, .6, .012, s * aw * .25, .05, az + ad / 2 + .012, k.sh(cab, 1.12), { r: .4 });
    if (t === 3) { B(g, aw + .03, .025, ad + .03, 0, .7, az, GOLDC, GOLD); }
    B(g, aw - .04, .05, ad - .04, 0, .71, az, '#d8c49a', { r: 1 });
    var wt = k.tmat('aquaWater', function () { return new T.MeshStandardMaterial({ color: '#02213f', emissive: '#012238', emissiveIntensity: .8, transparent: true, opacity: .72, roughness: .1, depthWrite: false }); });
    k.Sp(g, .1, -aw * .25, .76, az - .05, '#7d7a76', { seg: 8, r: .9 }).scale.set(1.4, .7, 1);
    k.Sp(g, .07, aw * .3, .76, az + .02, '#8c857b', { seg: 8, r: .9 }).scale.set(1.3, .8, 1);
    var rnd = rng(5);
    for (var i = 0; i < 6; i++) {
      var px = -aw * .42 + i * aw * .17, ph = .2 + rnd() * .3;
      k.Cy(g, .0, .03, ph, px, .75, az - .14 + rnd() * .08, i % 2 ? '#2f7d3a' : '#4caf50', { r: .8, seg: 6 });
    }
    if (t >= 2) { k.Cy(g, .02, .05, .18, aw * .15, .75, az - .1, '#ff7a8a', { seg: 6, r: .7 }); k.Cy(g, .02, .04, .14, aw * .2, .75, az - .05, '#ff9f5a', { seg: 6, r: .7 }); }
    var fishC = ['#ff8a3d', '#ffd23f', '#ff5fa2', '#7ee081', '#4fc3f7'];
    for (i = 0; i < (t >= 2 ? 5 : 4); i++) {
      var fx = -aw * .3 + i * aw * .15, fy = .9 + (i % 3) * .1, fz = az + (i % 2 ? .06 : -.04), dir = i % 2 ? 1 : -1;
      var fb = k.Sp(g, .04, fx, fy, fz, fishC[i], { seg: 8, em: fishC[i], ei: .5 }); fb.scale.set(1.7, 1, .6);
      var tl = k.rc(g, 0, .033, .05, fx - dir * .085, fy, fz, fishC[i], { seg: 6, em: fishC[i], ei: .35 }, 0, 0, dir * PI / 2); tl.scale.set(1, 1, .3);
    }
    for (i = 0; i < 3; i++) k.Sp(g, .012, aw * .38, .95 + i * .1, az - .1, '#fff', { mat: k.glass(), seg: 6 });
    var w = k.pane(g, aw - .03, .52, ad - .03, 0, .73, az, wt); w.renderOrder = 1;
    for (var s5 = -1; s5 <= 1; s5 += 2) {
      k.pane(g, aw, .6, .008, 0, .7, az + s5 * (ad / 2 - .004), k.glass()).renderOrder = 2;
      k.pane(g, .008, .6, ad, s5 * (aw / 2 - .004), .7, az, k.glass()).renderOrder = 2;
    }
    var rc = t === 3 ? GOLDC : '#1b1b1f', ro = t === 3 ? GOLD : { r: .4 };
    for (var s4 = -1; s4 <= 1; s4 += 2) { B(g, aw + .02, .03, .03, 0, 1.3, az + s4 * (ad / 2), rc, ro); B(g, .03, .03, ad, s4 * (aw / 2), 1.3, az, rc, ro); }
    B(g, aw - .06, .03, .07, 0, 1.31, az - ad / 2 + .06, '#1b1b1f', { r: .4 });
    B(g, aw - .1, .006, .04, 0, 1.304, az - ad / 2 + .06, '#000', { mat: k.emis('#fff', '#bfe9ff', 1.4), sharp: true });
  };

  /* ---------- ice bath 1x1 ---------- */
  M.icebath = function (k, g, W, D, o) {
    var Cy = k.Cy, B = k.B, T = k.T, t = o.tier;
    var shell = o.col || pick(['#e9eef2', '#9fb7c9', '#5a3a22', '#1b1b1f'], t), band = t === 3 ? GOLDC : (t === 2 ? '#2b2b2b' : '#c9d3db');
    var R = .4, h = .62;
    var shM = k.tmat('tubShell' + shell + t, function () { return new k.T.MeshStandardMaterial({ color: shell, roughness: t === 2 ? .7 : .35, side: k.T.DoubleSide }); });
    k.add(g, new k.T.CylinderGeometry(R, R * .94, h, 20, 1, true), shell, { mat: shM }, 0, h / 2, 0);
    Cy(g, R * .94, R * .94, .02, 0, 0, 0, shell, { mat: shM, seg: 20 });
    k.torus(g, R, .035, 0, h, 0, t >= 2 ? band : '#f4f7fa', t === 3 ? Object.assign({ seg: 20 }, GOLD) : { r: .4, seg: 20 }, PI / 2);
    if (t >= 2) { k.torus(g, R * .985, .012, 0, .15, 0, band, t === 3 ? GOLD : { r: .4, m: .5 }, PI / 2); k.torus(g, R * .995, .012, 0, .47, 0, band, t === 3 ? GOLD : { r: .4, m: .5 }, PI / 2); }
    var wm = k.tmat('iceWater', function () { return new T.MeshStandardMaterial({ color: '#6cc4ea', emissive: '#2f9fd0', emissiveIntensity: .45, transparent: true, opacity: .85, roughness: .05 }); });
    Cy(g, R - .02, R - .02, .01, 0, h - .07, 0, '#000', { mat: wm, seg: 20 }).castShadow = false;
    var im = k.tmat('iceCube', function () { return new T.MeshStandardMaterial({ color: '#eefaff', emissive: '#bfe9ff', emissiveIntensity: .25, transparent: true, opacity: .85, roughness: .1 }); });
    var rnd = rng(3);
    for (var i = 0; i < 9; i++) {
      var a = i * 2.3, r = .07 + rnd() * .22;
      var c = B(g, .08, .065, .08, Math.cos(a) * r, h - .09 + rnd() * .015, Math.sin(a) * r, '#fff', { mat: im, rd: .015 });
      c.rotation.set(rnd() * .4, rnd() * 3, rnd() * .4);
    }
    Cy(g, .012, .012, .14, R * .5, h - .1, R * .4, '#e33b3b', { seg: 8 });
    var tw = B(g, .3, .04, .2, .02, h - .02, -R + .03, '#f4f4f4', { r: 1, rd: .015 }); tw.rotation.x = .3;
    if (t >= 2) {
      B(g, .2, .3, .2, .38, 0, -.38, '#2b2d31', { r: .4 });
      B(g, .1, .04, .005, .38, .2, -.278, '#000', { mat: k.emis('#06202a', '#3fd2c7', 1) });
      k.tube(g, [.32, .28, -.32], [.25, .55, -.25], .015, '#333', { r: .6 });
    }
    if (t <= 1) { B(g, .32, .14, .2, 0, 0, .44 - .1, '#b48a60', { r: .6 }); }
  };

  /* ---------- home bar 2x1 ---------- */
  M.homebar = function (k, g, W, D, o) {
    var B = k.B, Cy = k.Cy, t = o.tier, front = o.col || pick(['#8a5a3b', '#3d4f63', '#2a2328', '#16161a'], t), hz = D / 2;
    var top = pick(['#e8e4dc', '#d8c3a0', '#2b2b30', '#f2efe8'], t);
    var cz = -hz + .3, cd = .38;
    B(g, W * .86, 1.0, cd, 0, 0, cz, front, { r: .45 });
    B(g, W * .9, .05, cd + .1, 0, 1.0, cz + .03, top, { r: t === 3 ? .15 : .3 });
    if (t >= 1) B(g, W * .84, .015, .01, 0, .9, cz + cd / 2 + .006, '#000', { mat: k.emis('#000', t === 3 ? '#f2c14e' : '#ff5fa2', 1.3), sharp: true });
    if (t === 3) B(g, W * .86, .04, .01, 0, .15, cz + cd / 2 + .005, GOLDC, GOLD);
    k.rx(g, .015, W * .8, 0, .18, cz + cd / 2 + .07, t === 3 ? GOLDC : '#c0c4ca', t === 3 ? GOLD : CH);
    B(g, W * .82, .03, .13, 0, 1.4, -hz + .075, '#5a3a22', { mat: k.wood('#5a3a22') });
    B(g, W * .82, .03, .13, 0, 1.75, -hz + .075, '#5a3a22', { mat: k.wood('#5a3a22') });
    for (var s0 = -1; s0 <= 1; s0 += 2) for (var y0 = 0; y0 < 2; y0++) B(g, .02, .08, .1, s0 * W * .38, 1.32 + y0 * .35, -hz + .06, '#2b2b2b', { r: .5, sharp: true });
    var bcol = ['#f39c12', '#27ae60', '#c0392b', '#8e44ad', '#2980b9', '#f1c40f', '#16a085', '#e67e22'];
    for (var i = 0; i < 8; i++) {
      var row = i < 4 ? 1.43 : 1.78, bx = -W * .3 + (i % 4) * W * .2, bh = .18 + (i % 3) * .03;
      Cy(g, .035, .035, bh, bx, row, -hz + .075, bcol[i], { r: .15, seg: 10 });
      Cy(g, .012, .02, .07, bx, row + bh, -hz + .075, bcol[i], { r: .15, seg: 8 });
    }
    var ty = 1.05;
    Cy(g, .03, .025, .1, -.2, ty, cz + .05, '#fff', { mat: k.glass(), seg: 12 }).castShadow = false;
    Cy(g, .026, .026, .06, -.2, ty, cz + .05, '#ff9f5a', { seg: 12, r: .2 });
    Cy(g, .03, .025, .1, -.05, ty, cz + .1, '#fff', { mat: k.glass(), seg: 12 }).castShadow = false;
    Cy(g, .026, .026, .07, -.05, ty, cz + .1, '#7ee081', { seg: 12, r: .2 });
    Cy(g, .1, .06, .05, .35, ty, cz, '#f4f1ea', { seg: 14 });
    k.Sp(g, .035, .33, ty + .07, cz, '#f1c40f', { seg: 8 }); k.Sp(g, .035, .38, ty + .07, cz + .02, '#7ee081', { seg: 8 });
    var sz = hz - .17, seat = t === 3 ? '#5d4a7d' : '#2b2b30';
    for (var s = -1; s <= 1; s += 2) {
      var x = s * .45;
      Cy(g, .15, .17, .03, x, 0, sz, '#2b2b2b', { r: .4, m: .4 });
      Cy(g, .025, .025, .68, x, .03, sz, t === 3 ? GOLDC : '#9aa0a8', t === 3 ? GOLD : CH);
      k.torus(g, .12, .01, x, .3, sz, t === 3 ? GOLDC : '#9aa0a8', t === 3 ? GOLD : CH, PI / 2);
      Cy(g, .16, .15, .07, x, .71, sz, seat, { r: .9, seg: 18 });
    }
  };

  /* ---------- fireplace 2x1 (against -z) ---------- */
  M.fireplace = function (k, g, W, D, o) {
    var B = k.B, Cy = k.Cy, t = o.tier, hz = D / 2;
    var stone = o.col || pick(['#e8e2d8', '#a85a42', '#8a8f96', '#f2efe8'], t), r = t === 3 ? .2 : .85;
    var sz = -hz + .17;
    B(g, W * .9, .05, .62, 0, 0, -hz + .31, k.sh(stone, .75), { r: .6 });
    for (var s = -1; s <= 1; s += 2) B(g, .3, .78, .32, s * .6, .05, sz, stone, { r: r });
    B(g, 1.5, .26, .32, 0, .83, sz, stone, { r: r });
    B(g, .91, .78, .04, 0, .05, -hz + .03, '#1b1512', { r: 1 });
    B(g, .914, .02, .3, 0, .05, sz, '#151110', { r: 1 });
    B(g, 1.7, .06, .4, 0, 1.09, -hz + .2, t === 3 ? '#f2efe8' : '#5a3a22', { r: .5 });
    if (t === 3) { B(g, 1.72, .025, .42, 0, 1.08, -hz + .2, GOLDC, GOLD); B(g, .92, .025, .03, 0, .8, sz + .17, GOLDC, GOLD); }
    B(g, 1.3, 1.1, .2, 0, 1.15, -hz + .1, k.sh(stone, .92), { r: r });
    for (var i = 0; i < 3; i++) k.rc(g, .045, .05, .55, -.05 + (i - 1) * .04, .1 + (i === 1 ? .07 : 0), sz + (i - 1) * .07, '#5b3a22', { r: .9, seg: 10 }, 0, (i - 1) * .3, PI / 2);
    B(g, .62, .015, .2, 0, .07, sz, '#000', { mat: k.emis('#3a0a00', '#ff3d00', 1.2), sharp: true });
    var f1 = k.emis('#ff7a1a', '#ff6a00', 1.8), f2 = k.emis('#ffd24a', '#ffc21a', 1.8);
    [[-.2, .28], [-.05, .38], [.1, .32], [.24, .24]].forEach(function (p) {
      Cy(g, 0, .07, p[1], p[0], .14, sz, '#000', { mat: f1, seg: 8 }).castShadow = false;
      var f2m = Cy(g, 0, .04, p[1] * .6, p[0], .14, sz + .03, '#000', { mat: f2, seg: 8 }); f2m.castShadow = false; f2m.rotation.y = PI / 8;
    });
    var my = 1.15;
    for (s = -1; s <= 1; s += 2) {
      Cy(g, .025, .025, .14 + (s > 0 ? .04 : 0), s * .6, my, -hz + .2, '#f4f1ea', { seg: 10 });
      k.Sp(g, .014, s * .6, my + .16 + (s > 0 ? .04 : 0), -hz + .2, '#000', { mat: k.emis('#ffd59a', '#ffb347', 2), seg: 6 });
    }
    var fr = B(g, .26, .2, .02, -.15, my, -hz + .2, t === 3 ? GOLDC : '#1b1b1f', t === 3 ? GOLD : { r: .5 }); fr.rotation.x = -.15;
    var ph = k.ctex('photo', 64, 48, function (g2, w, h) { g2.fillStyle = '#7ec8e3'; g2.fillRect(0, 0, w, h); g2.fillStyle = '#38a853'; g2.fillRect(0, h * .6, w, h); g2.fillStyle = '#f4f4f4'; g2.beginPath(); g2.arc(w * .5, h * .45, 7, 0, 7); g2.fill(); g2.fillStyle = '#c8102e'; g2.fillRect(w * .42, h * .55, 10, 14); });
    var pp = B(g, .2, .14, .004, -.15, my + .03, -hz + .212, '#fff', { mat: k.texMat('photoM', ph, { roughness: .4 }), sharp: true }); pp.rotation.x = -.15;
    k.Cy(g, .05, .04, .12, .2, my, -hz + .2, t === 3 ? GOLDC : '#c08a55', t === 3 ? GOLD : { seg: 10 });
  };

  /* ---------- bean bag 1x1 ---------- */
  M.beanbag = function (k, g, W, D, o) {
    var t = o.tier, c = o.col || '#e07a3a', ro = { r: t === 3 ? 1 : .92, seg: 20 };
    var a = k.Sp(g, .4, 0, .2, .05, c, ro); a.scale.set(1, .5, 1);
    var b = k.Sp(g, .33, 0, .4, -.15, k.sh(c, .95), ro); b.scale.set(1.05, .9, .72);
    var d = k.Sp(g, .26, 0, .34, .1, k.sh(c, 1.05), ro); d.scale.set(1, .35, .9);
    if (t >= 1) { var tab = k.B(g, .12, .04, .01, 0, .2, .44, t === 3 ? GOLDC : '#f4f4f4', t === 3 ? GOLD : { r: .8, sharp: true }); tab.rotation.x = -.5; }
    if (t >= 2) { var p = k.B(g, .26, .22, .09, .12, .42, -.12, t === 3 ? '#c9a24a' : '#f4f4f4', { r: .95, rd: .04 }); p.rotation.set(-.45, -.25, .15); }
  };

  /* ================= extra apartment basics ================= */
  function enamel(k) { return k.H.mat('#f7f8f8', .18, .05); }
  function chromeTap(k, g, x, y, z, reach, col, o) {
    k.Cy(g, .022, .028, .18, x, y, z, col, o);
    k.B(g, .03, .03, reach, x, y + .16, z + reach / 2 - .01, col, o);
    k.Cy(g, .014, .014, .03, x, y + .13, z + reach - .02, col, o);
    k.rx(g, .01, .09, x, y + .12, z - .02, col, o);
  }

  /* ---------- bathtub 2x1 (against -z) ---------- */
  M.bathtub = function (k, g, W, D, o) {
    var B = k.B, t = o.tier, hz = D / 2, en = enamel(k), tw = W * .86, td = .74, tz = -hz + .4, th = .56, wt = .08;
    var outer = o.col || (t === 3 ? '#f7f8f8' : '#f7f8f8');
    var tc = t === 3 ? GOLDC : '#c9ced4', to = t === 3 ? GOLD : CH;
    var base = t === 3 ? .12 : 0;
    if (t === 3) legs4(k, g, tw / 2 - .12, td / 2 - .12, function (x, z) { k.Sp(g, .05, x, .062, tz + z, GOLDC, GOLD).scale.set(1, 1.2, 1); });
    else B(g, tw - .04, .06, td - .04, 0, 0, tz, '#d9dcdf', { r: .4 });
    var bh = th - (t === 3 ? 0 : .06), by = t === 3 ? base : .06;
    B(g, tw, .1, td, 0, by, tz, outer, { mat: o.col ? undefined : en, r: .2 });
    B(g, tw, bh, wt, 0, by, tz - td / 2 + wt / 2, outer, { mat: o.col ? undefined : en, r: .2, rd: .035 });
    B(g, tw, bh, wt, 0, by, tz + td / 2 - wt / 2, outer, { mat: o.col ? undefined : en, r: .2, rd: .035 });
    for (var s = -1; s <= 1; s += 2) B(g, wt * 1.4, bh, td - .04, s * (tw / 2 - wt * .7), by, tz, outer, { mat: o.col ? undefined : en, r: .2, rd: .035 });
    var wm = k.tmat('bathWater', function () { return new k.T.MeshStandardMaterial({ color: '#bfe6f2', emissive: '#5fb6d9', emissiveIntensity: .15, transparent: true, opacity: .55, roughness: .05, depthWrite: false }); });
    k.pane(g, tw - wt * 2.8, .01, td - wt * 2, 0, by + bh * .62, tz, wm);
    k.Cy(g, .02, .02, .006, -tw / 2 + .3, by + .1, tz, tc, to);
    chromeTap(k, g, -tw / 2 + .05, by + bh, tz - .12, .14, tc, to);
    var tow = t >= 2 ? '#e9e4da' : '#8fb8d8';
    B(g, .32, .025, wt + .04, tw * .22, by + bh, tz + td / 2 - wt / 2, tow, { r: 1, rd: .012 });
    B(g, .32, .34, .025, tw * .22, by + bh - .33, tz + td / 2 + .012, tow, { r: 1, rd: .012 });
    B(g, .6, .012, .2, 0, 0, hz - .11, t >= 2 ? '#e9e4da' : '#9fc7dd', { r: 1, sharp: true }).castShadow = false;
    k.Sp(g, .04, tw / 2 - .1, by + bh + .03, tz - td / 2 + .05, '#ffd23f', { seg: 10 }).scale.set(1.2, .8, 1);
  };

  /* ---------- toilet 1x1 ---------- */
  M.toilet = function (k, g, W, D, o) {
    var B = k.B, t = o.tier, en = o.col ? k.H.mat(o.col, .2) : enamel(k), tc = t === 3 ? GOLDC : '#c9ced4', to = t === 3 ? GOLD : CH, z0 = -.05;
    B(g, .24, .3, .34, 0, 0, z0 - .04, '#fff', { mat: en, rd: .08 });
    var bowl = k.Cy(g, .19, .14, .13, 0, .27, z0 + .04, '#fff', { mat: en, seg: 20 }); bowl.scale.set(1, 1, 1.28);
    var seat = k.Cy(g, .195, .195, .03, 0, .4, z0 + .04, t === 2 ? '#2b2b30' : '#fbfbfb', { r: .3, seg: 20 }); seat.scale.set(1, 1, 1.28);
    var lid = k.Cy(g, .19, .19, .02, 0, .43, z0 + .04, t === 2 ? '#2b2b30' : '#fbfbfb', { r: .3, seg: 20 }); lid.scale.set(1, 1, 1.26);
    B(g, .2, .055, .1, 0, .37, z0 - .21, '#fff', { mat: en, rd: .0132 });
    B(g, .4, .36, .17, 0, .42, -.38, '#fff', { mat: en, rd: .04 });
    B(g, .42, .03, .19, 0, .78, -.38, '#fff', { mat: en, rd: .012 });
    k.Cy(g, .035, .035, .012, 0, .81, -.38, tc, to);
    k.rx(g, .006, .12, .3, .55, -.44, tc, to);
    var roll = k.rx(g, .05, .1, .3, .5, -.42, '#fbfbfb', { r: 1, seg: 14 });
    if (t <= 1) B(g, .42, .012, .5, 0, 0, .18, '#9fc7dd', { r: 1, sharp: true }).castShadow = false;
    return roll;
  };

  /* ---------- vanity 1x1 (sink cabinet + mirror at -z) ---------- */
  M.vanity = function (k, g, W, D, o) {
    var B = k.B, t = o.tier, hz = D / 2, cab = o.col || pick(['#f2efe8', '#b48a60', '#3d4f63', '#1f2a24'], t);
    var tc = t === 3 ? GOLDC : '#c9ced4', to = t === 3 ? GOLD : CH, cz = -hz + .25;
    var cm = (t === 1) ? k.wood(cab) : undefined;
    B(g, .7, .1, .42, 0, 0, cz, '#2a2a2e');
    B(g, .74, .74, .46, 0, .1, cz, cab, { mat: cm, r: .5 });
    for (var s = -1; s <= 1; s += 2) {
      B(g, .355, .68, .015, s * .183, .13, cz + .237, cab, { mat: cm, r: .5 });
      B(g, .015, .14, .02, s * .03, .58, cz + .25, tc, to);
    }
    B(g, .78, .04, .5, 0, .84, cz + .01, t >= 2 ? '#f2efe8' : '#e8e4dc', { r: t >= 2 ? .12 : .3 });
    var en = enamel(k);
    k.Cy(g, .17, .12, .12, 0, .88, cz + .03, '#fff', { mat: en, seg: 20 });
    k.Cy(g, .145, .145, .006, 0, .997, cz + .03, '#dfe6ea', { r: .2, seg: 18 });
    chromeTap(k, g, 0, .88, cz - .18, .12, tc, to);
    k.Cy(g, .028, .03, .12, .27, .88, cz - .1, '#7ec8e3', { r: .2, seg: 10 });
    k.Cy(g, .01, .01, .04, .27, 1.0, cz - .1, '#f4f4f4', { seg: 6 });
    k.Cy(g, .03, .03, .09, -.27, .88, cz - .08, '#f4f1ea', { seg: 10 });
    k.Cy(g, .006, .006, .1, -.265, .93, cz - .08, '#2e6fd0', { seg: 6 });
    var fr = t === 3 ? GOLDC : (t === 0 ? '#e9ecee' : '#1b1b1f');
    B(g, .64, .82, .03, 0, 1.06, -hz + .02, fr, t === 3 ? GOLD : { r: .4 });
    B(g, .58, .76, .008, 0, 1.09, -hz + .038, '#000', { mat: k.H.mat('#bcd3e6', .05, .9, '#30445a', .6), sharp: true });
    B(g, .5, .04, .05, 0, 1.92, -hz + .04, '#000', { mat: k.emis('#fff', '#fff3d6', 1.3), rd: .015 });
  };

  /* ---------- shower cabin 1x1 ---------- */
  M.shower = function (k, g, W, D, o) {
    var B = k.B, t = o.tier, tc = t === 3 ? GOLDC : '#c9ced4', to = t === 3 ? GOLD : CH, h = 1.95, e = .44;
    B(g, .9, .06, .9, 0, 0, 0, '#f7f8f8', { mat: enamel(k) });
    k.Cy(g, .04, .04, .006, .1, .06, .1, tc, to);
    var tile = k.ctex('showertile' + t, 128, 256, function (g2, w, hh) {
      g2.fillStyle = pick(['#e7ecef', '#d9e4e0', '#c9cfd4', '#efe9df'], t); g2.fillRect(0, 0, w, hh); g2.fillStyle = 'rgba(0,0,0,.14)';
      for (var y = 0; y < hh; y += 32) g2.fillRect(0, y, w, 1.5); for (var x = 0; x < w; x += 32) g2.fillRect(x, 0, 1.5, hh);
    });
    var tm = k.texMat('showertileM' + t, tile, { roughness: .25 });
    B(g, .9, h, .03, 0, .06, -e + .005, '#fff', { mat: tm, sharp: true });
    B(g, .03, h, .87, -e + .005, .06, .015, '#fff', { mat: tm, sharp: true });
    var gm = k.glass();
    k.pane(g, .86, h - .05, .01, .0, .06, e - .009, gm).renderOrder = 2;
    k.pane(g, .01, h - .05, .86, e - .009, .06, .0, gm).renderOrder = 2;
    B(g, .03, h - .04, .03, e - .0165, .06, e - .0165, tc, to);
    B(g, .894, .025, .025, .003, h, e - .0125, tc, to);
    B(g, .025, .025, .894, e - .0125, h, .003, tc, to);
    B(g, .02, .3, .02, .05, .95, e + .002, tc, to);
    k.tube(g, [-.2, 1.9, -e + .02], [-.2, 1.95, -e + .22], .012, tc, to);
    k.Cy(g, .1, .1, .015, -.2, 1.9, -e + .24, tc, to);
    k.rz(g, .03, .05, -.2, 1.1, -e + .045, tc, to);
    B(g, .24, .015, .1, .2, 1.15, -e + .065, tc, to);
    ['#7ec8e3', '#f2c14e', '#ff8a9a'].forEach(function (c, i) { k.Cy(g, .025, .028, .14 - i * .02, .12 + i * .07, 1.165, -e + .07, c, { r: .3, seg: 10 }); });
  };

  /* ---------- nightstand 1x1 ---------- */
  M.nightstand = function (k, g, W, D, o) {
    var B = k.B, t = o.tier, col = o.col || pick(['#efe9df', '#b48a60', '#5a3a22', '#2a2328'], t), lit = o.lit !== false;
    var cz = -.18, wm = k.wood(col);
    legs4(k, g, .2, .15, function (x, z) { if (t === 3) k.Sp(g, .03, x, .03, cz + z, GOLDC, GOLD); else k.Cy(g, .018, .014, .12, x, 0, cz + z, k.sh(col, .8), { seg: 8 }); });
    B(g, .5, .44, .4, 0, .1, cz, col, { mat: wm });
    for (var i = 0; i < 2; i++) {
      B(g, .46, .18, .012, 0, .13 + i * .2, cz + .203, k.sh(col, 1.06), { r: .5 });
      k.Sp(g, .014, 0, .22 + i * .2, cz + .215, t === 3 ? GOLDC : '#9aa0a8', t === 3 ? GOLD : CH);
    }
    var ty = .54, sm = lit ? k.H.mat('#f8ecd4', .8, 0, '#ffcf8a', .95) : k.H.mat('#efe6d6', .85);
    k.Cy(g, .06, .07, .03, -.1, ty, cz - .05, t === 3 ? GOLDC : '#d9cdb8', t === 3 ? GOLD : { r: .3 });
    k.Sp(g, .07, -.1, ty + .1, cz - .05, t === 3 ? GOLDC : '#d9cdb8', t === 3 ? GOLD : { r: .3, seg: 14 }).scale.set(1, 1.2, 1);
    k.Cy(g, .012, .012, .1, -.1, ty + .18, cz - .05, '#c9ced4', CH);
    k.Cy(g, .1, .14, .16, -.1, ty + .26, cz - .05, '#fff', { mat: sm, seg: 18 });
    B(g, .1, .055, .05, .14, ty, cz + .05, '#1b1b1f', { r: .4 });
    B(g, .08, .03, .004, .14, ty + .012, cz + .076, '#000', { mat: k.emis('#000', '#ff5a3c', 1.4), sharp: true });
    B(g, .15, .03, .2, .12, ty, cz - .08, '#2e6fd0', { r: .8 }).rotation.y = .3;
  };

  /* ---------- coffee table 1x1 ---------- */
  M.coffeetable = function (k, g, W, D, o) {
    var B = k.B, t = o.tier, col = o.col || pick(['#c9a27a', '#8a5a3b', '#4a3022', '#f2efe8'], t);
    var top = t === 3 ? { r: .12 } : { mat: k.wood(col, .5) };
    var leg = t === 3 ? GOLDC : k.sh(col, .8), lo = t === 3 ? GOLD : { mat: k.wood(k.sh(col, .8)) };
    legs4(k, g, .36, .24, function (x, z) { B(g, .045, .38, .045, x, 0, z, leg, lo); });
    B(g, .76, .02, .5, 0, .1, 0, col, t === 3 ? { r: .3 } : top);
    B(g, .84, .045, .58, 0, .38, 0, col, top);
    var mag = k.ctex('magazine', 96, 128, function (g2, w, h) {
      g2.fillStyle = '#f4f1ea'; g2.fillRect(0, 0, w, h); g2.fillStyle = '#c8102e'; g2.fillRect(0, 0, w, 26);
      g2.fillStyle = '#fff'; g2.font = '700 18px sans-serif'; g2.textAlign = 'center'; g2.fillText('GOAL!', w / 2, 20);
      g2.fillStyle = '#38a853'; g2.fillRect(10, 36, w - 20, 60); g2.fillStyle = '#1b1b1f'; g2.beginPath(); g2.arc(w / 2, 62, 12, 0, 7); g2.fill();
      g2.fillStyle = '#555'; for (var i = 0; i < 3; i++) g2.fillRect(12, 104 + i * 7, w - 24 - i * 14, 3);
    });
    var m = B(g, .2, .008, .27, -.18, .425, .02, '#fff', { mat: k.texMat('magazineM', mag, { roughness: .5 }), sharp: true }); m.rotation.y = .25;
    k.Cy(g, .06, .06, .008, .16, .425, .06, '#f4f4f4', { seg: 16 });
    k.Cy(g, .038, .032, .075, .16, .433, .06, '#f4f4f4', { r: .3, seg: 14 });
    k.Cy(g, .033, .033, .004, .16, .503, .06, '#5a3a22', { seg: 12, r: .9 });
    k.torus(g, .022, .006, .2, .47, .06, '#f4f4f4', { seg: 10 }, 0, 0, -PI / 2, PI);
    B(g, .3, .04, .22, .05, .12, 0, '#2e6fd0', { r: .8 });
    B(g, .26, .035, .2, .05, .16, 0, '#f2c14e', { r: .8 });
    if (t >= 1) { k.Cy(g, .05, .04, .08, .18, .425, -.14, '#f4f1ea', { seg: 12 }); k.Sp(g, .06, .18, .54, -.14, '#3d9a4a', { seg: 8, r: .8 }); }
  };

  /* ---------- wall TV unit 2x1 ---------- */
  M.tvwall = function (k, g, W, D, o) {
    var B = k.B, t = o.tier, hz = D / 2, col = o.col || pick(['#c9a27a', '#8a5a3b', '#4a3022', '#1b1b1f'], t);
    var wm = k.wood(col), dark = k.sh(col, .75);
    var pw = W * .92, slats = 14, sw = pw / slats;
    for (var i = 0; i < slats; i++) B(g, sw * .7, 2.0, .025, -pw / 2 + sw * (i + .5), 0, -hz + .02, col, { mat: wm, sharp: true });
    B(g, pw, 1.995, .01, 0, 0, -hz + .006, '#1b1b1f', { r: .9, sharp: true });
    var sbz = -hz + .24;
    B(g, W * .9, .36, .4, 0, .16, sbz, dark, { mat: k.wood(dark) });
    for (i = 0; i < 3; i++) B(g, W * .29, .32, .012, -W * .3 + i * W * .3, .18, sbz + .206, col, { mat: wm, sharp: true });
    B(g, W * .86, .012, .01, 0, .16, sbz + .2, '#000', { mat: k.emis('#000', '#ffcf8a', 1.2), sharp: true });
    var sw2 = W * pick([.66, .74, .82, .88], t), sh2 = sw2 * .5625, ty = .82, tz = -hz + .07;
    B(g, sw2 * .7, sh2 * .7, .01, 0, ty + sh2 * .15, tz - .02, '#000', { mat: k.emis('#000', '#7fb6ff', 1.2), sharp: true });
    B(g, sw2, sh2, .025, 0, ty, tz, '#111', { r: .25, m: .3 });
    var scr = k.tmat('pitchScreen', function () { var tx = pitchTex(k); return new k.T.MeshStandardMaterial({ map: tx, emissiveMap: tx, emissive: '#ffffff', emissiveIntensity: .85, roughness: .3 }); });
    B(g, sw2 * .97, sh2 * .94, .004, 0, ty + sh2 * .03, tz + .014, '#fff', { mat: scr, sharp: true });
    B(g, W * .5, .06, .08, 0, .53, sbz + .06, '#1b1b1f', { r: .5 });
    k.Cy(g, .06, .045, .22, -W * .36, .52, sbz, '#e9e4da', { r: .3, seg: 14 });
    k.Sp(g, .02, -W * .36, .78, sbz, '#c9a27a', { seg: 6 });
    B(g, .2, .05, .15, W * .33, .52, sbz, '#c0392b', { r: .8 }); B(g, .18, .04, .14, W * .33, .57, sbz, '#f4f1ea', { r: .8 });
    k.Sp(g, .05, W * .33, .66, sbz, t === 3 ? GOLDC : '#3d9a4a', t === 3 ? GOLD : { seg: 10, r: .8 });
  };

  /* ---------- kitchen island 2x1 with stools at +z ---------- */
  M.kitchenIsland = function (k, g, W, D, o) {
    var B = k.B, t = o.tier, hz = D / 2, col = o.col || pick(['#f2efe8', '#7fa58f', '#3d4f63', '#1f2a24'], t);
    var top = pick(['#d9cdb8', '#e8e4dc', '#2b2b30', '#f2efe8'], t), hc = t === 3 ? GOLDC : '#b8bec6', ho = t === 3 ? GOLD : CH;
    var iz = -hz + .27, iw = W * .82;
    B(g, iw - .06, .1, .46, 0, 0, iz, '#2a2a2e');
    B(g, iw, .8, .5, 0, .1, iz, col, { r: .5 });
    for (var i = 0; i < 3; i++) {
      var x = -iw / 3 + i * iw / 3;
      B(g, iw / 3 - .03, .74, .014, x, .13, iz - .257, k.sh(col, 1.05), { r: .5 });
      B(g, .18, .02, .025, x, .78, iz - .27, hc, ho);
    }
    B(g, iw, .7, .012, 0, .14, iz + .256, k.sh(col, .93), { r: .5 });
    B(g, W * .9, .045, .8, 0, .9, -hz + .4, top, t === 3 ? { r: .12 } : { r: .3 });
    var ty = .945;
    B(g, .36, .025, .24, -.4, ty, -hz + .25, '#c08a55', { mat: k.wood('#c08a55') });
    k.Cy(g, .14, .08, .07, .35, ty, -hz + .3, '#f4f1ea', { seg: 16 });
    [['#e84a3c', 0], ['#f1c40f', 1], ['#7ee081', 2]].forEach(function (f) { k.Sp(g, .04, .32 + f[1] * .04, ty + .08, -hz + .28 + (f[1] % 2) * .04, f[0], { seg: 10, r: .5 }); });
    k.Cy(g, .05, .04, .1, -.05, ty, -hz + .2, '#f4f1ea', { seg: 12 }); k.Sp(g, .07, -.05, ty + .16, -hz + .2, '#3d9a4a', { seg: 8, r: .8 });
    var sz = hz - .17, seat = o.col ? '#2b2b30' : '#c9a27a';
    for (var s = -1; s <= 1; s += 2) {
      var sx = s * .42;
      legs4(k, g, .11, .11, function (lx, lz) { k.tube(g, [sx + lx * 1.15, 0, sz + lz * 1.15], [sx + lx * .8, .64, sz + lz * .8], .012, t === 3 ? GOLDC : '#2b2b2b', t === 3 ? GOLD : { r: .4, m: .4 }); });
      k.torus(g, .13, .008, sx, .25, sz, t === 3 ? GOLDC : '#2b2b2b', t === 3 ? GOLD : { r: .4, m: .4 }, PI / 2);
      k.Cy(g, .16, .15, .05, sx, .64, sz, seat, { r: .9, seg: 18 });
      B(g, .3, .16, .03, sx, .74, sz + .14, seat, { r: .9, rd: .012 }).rotation.x = .12;
    }
  };

  /* ---------- washing machine 1x1 ---------- */
  M.washer = function (k, g, W, D, o) {
    var B = k.B, t = o.tier, col = o.col || pick(['#f4f4f2', '#f4f4f2', '#c9ced4', '#2b2d31'], t), cz = -.2, fz = cz + .29;
    legs4(k, g, .26, .24, function (x, z) { k.Cy(g, .02, .02, .02, x, 0, cz + z, '#333', { seg: 8 }); });
    B(g, .6, .83, .58, 0, .02, cz, col, { r: .3, m: t >= 2 ? .4 : .05 });
    B(g, .6, .012, .58, 0, .73, cz, k.sh(col, .85), { sharp: true });
    B(g, .2, .08, .01, -.17, .76, fz, k.sh(col, .95), { r: .4 });
    k.rz(g, .03, .03, .14, .78, fz + .01, '#9aa0a8', CH);
    B(g, .12, .045, .005, .02, .77, fz + .003, '#000', { mat: k.emis('#06202a', '#3fd2c7', 1.1), sharp: true });
    for (var i = 0; i < 3; i++) k.Sp(g, .008, .22 - i * .03, .78, fz + .005, '#9aa0a8', { seg: 6 });
    var dy = .38;
    k.torus(g, .19, .028, 0, dy, fz + .01, t >= 2 ? '#3a3d44' : '#c9ced4', t >= 2 ? { r: .3, m: .5, seg: 24 } : { r: .25, m: .8, seg: 24 });
    k.rz(g, .17, .012, 0, dy, fz + .006, '#000', { mat: k.tmat('washerGlass', function () { return new k.T.MeshStandardMaterial({ color: '#2a3a4a', transparent: true, opacity: .75, roughness: .05, metalness: .3 }); }), seg: 20 });
    k.rz(g, .15, .01, 0, dy - .02, fz - .01, '#5f8fb8', { r: .95, seg: 16 });
    B(g, .03, .08, .02, .2, dy - .04, fz + .02, '#9aa0a8', CH);
    if (t <= 1) { k.Cy(g, .14, .12, .22, .3, 0, .32, '#d9cdb8', { r: .9, seg: 14 }); k.Sp(g, .1, .3, .22, .32, '#8fb8d8', { seg: 10, r: 1 }).scale.set(1, .4, 1); }
  };

  var KEYS = ['bed', 'bedKid', 'fridge', 'kitchen', 'dining', 'wardrobe', 'desk', 'plant', 'rug', 'armchair', 'bookshelf',
    'sofa', 'tv', 'console', 'painting', 'lamp', 'coffee', 'gamechair', 'speaker', 'guitar', 'chess', 'bike',
    'trophy', 'treadmill', 'weights', 'minigoal', 'jersey', 'pooltable', 'piano', 'aquarium', 'icebath', 'homebar', 'fireplace', 'beanbag',
    'bathtub', 'toilet', 'vanity', 'shower', 'nightstand', 'coffeetable', 'tvwall', 'kitchenIsland', 'washer'];
  var SIZES = {
    bed: [2, 3], bedKid: [1, 2], fridge: [1, 1], kitchen: [3, 1], dining: [2, 2], wardrobe: [2, 1], desk: [2, 1], plant: [1, 1],
    rug: [3, 2], armchair: [1, 1], bookshelf: [2, 1], sofa: [2, 1], tv: [2, 1], console: [1, 1], painting: [1, 1], lamp: [1, 1],
    coffee: [1, 1], gamechair: [1, 1], speaker: [1, 1], guitar: [1, 1], chess: [1, 1], bike: [1, 2], trophy: [2, 1],
    treadmill: [1, 2], weights: [2, 1], minigoal: [2, 1], jersey: [1, 1], pooltable: [3, 2], piano: [2, 1], aquarium: [2, 1],
    icebath: [1, 1], homebar: [2, 1], fireplace: [2, 1], beanbag: [1, 1],
    bathtub: [2, 1], toilet: [1, 1], vanity: [1, 1], shower: [1, 1], nightstand: [1, 1], coffeetable: [1, 1],
    tvwall: [2, 1], kitchenIsland: [2, 1], washer: [1, 1]
  };

  var HomeModels = {
    keys: KEYS,
    sizes: SIZES,
    build: function (key, W, D, opts, H) {
      var T = H.T, g = new T.Group();
      var src = opts || {}, o = {};
      for (var n in src) o[n] = src[n];
      var tr = parseInt(o.tier, 10); o.tier = isNaN(tr) ? 0 : Math.max(0, Math.min(3, tr));
      o.cups = Math.max(0, parseInt(o.cups, 10) || 0);
      if (!o.col) o.col = undefined;
      var sz = SIZES[key];
      W = +W || (sz ? sz[0] : 1); D = +D || (sz ? sz[1] : 1);
      var fn = Object.prototype.hasOwnProperty.call(M, key) ? M[key] : M.box;
      var k = kit(H);
      try { fn(k, g, W, D, o); }
      catch (e) {
        if (typeof console !== 'undefined') console.warn('HomeModels: build failed for', key, e);
        while (g.children.length) g.remove(g.children[0]);
        M.box(k, g, W, D, o);
      }
      g.userData.modelKey = key;
      return g;
    }
  };

  if (typeof window !== 'undefined') window.HomeModels = HomeModels;
  if (typeof module !== 'undefined' && module.exports) module.exports = HomeModels;
})();
