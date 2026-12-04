/* StarFoot – procedural models for visitable places (restaurant, beach, parents' house). three.js r149, global THREE.
 * PlaceModels.build(key, W, D, opts, H) -> THREE.Group
 *   Same conventions as HomeModels: origin = centre of the W x D footprint on the floor (y=0),
 *   local +z is the FRONT (the side a character approaches / uses it from).
 *   opts: {col, tier 0..3, lit, wide}
 *   H: engine helpers {T, mat, B, Cy, Sp, mesh, shade, textTex} (same object Home3D passes to HomeModels)
 * userData on the returned group:
 *   seats: [[x, z, face], ...] local seat centres; face = rotation.y of a sitter (0 -> looking towards +z,
 *          i.e. facing vector (sin face, cos face), same as Home3D's atan2(dx, dz)).
 *   seatH: seat top height (m) for seats;  lieH: lounger top height (m) for lying poses.
 * Plain script, no modules, no nullish-coalescing or optional-chaining operators (old Android WebViews). */
(function () {
  'use strict';

  var TEX = {}, MATS = {}, GEOS = {};
  var PI = Math.PI;
  var WAL = '#4a2f22', OAK = '#9a6a42', BRS = '#c9a24a', LIN = '#f6f1e6', MARB = '#e9e3d8', SAND = '#e3c995';
  var CH = { r: .25, m: .8 }, BR = { r: .3, m: .7 };

  function rng(seed) {
    var s = (Math.abs(seed | 0) % 2147483646) + 1;
    return function () { s = s * 16807 % 2147483647; return (s - 1) / 2147483646; };
  }
  function pick(a, t) { return a[Math.max(0, Math.min(a.length - 1, t))]; }
  function hashCol(s) { var h = 7; s = String(s); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h) + 1; }
  function cl(v, a) { return Math.max(-a, Math.min(a, v)); }
  function pent(g, cx, cy, r) {
    g.beginPath();
    for (var i = 0; i < 5; i++) { var a = -PI / 2 + i * PI * 2 / 5; var x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r; if (i) g.lineTo(x, y); else g.moveTo(x, y); }
    g.closePath(); g.fill();
  }
  function legs4(k, g, hx, hz, fn) { [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (p) { fn(p[0] * hx, p[1] * hz); }); }

  /* rounded box geometry (copy of the engine's rbox, cached here) */
  function rboxGeo(T, w, h, d, r) {
    r = Math.min(r, w / 2 - .001, h / 2 - .001, d / 2 - .001);
    var key = 'rb' + [w, h, d, r].map(function (v) { return v.toFixed(3); }).join();
    if (GEOS[key]) return GEOS[key];
    var g = new T.BoxGeometry(w, h, d, 3, 3, 3), p = g.attributes.position, nm = g.attributes.normal;
    var v = new T.Vector3(), c = new T.Vector3(), ix = w / 2 - r, iy = h / 2 - r, iz = d / 2 - r;
    for (var i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i); c.set(cl(v.x, ix), cl(v.y, iy), cl(v.z, iz));
      var dv = v.clone().sub(c), L = dv.length();
      if (L > 1e-6) { dv.divideScalar(L); p.setXYZ(i, c.x + dv.x * r, c.y + dv.y * r, c.z + dv.z * r); nm.setXYZ(i, dv.x, dv.y, dv.z); }
    }
    g.userData.cached = true; GEOS[key] = g; return g;
  }

  /* ---------- per-build toolkit around the engine helpers ---------- */
  function kit(H) {
    var T = H.T;
    var k = { T: T, H: H, B: H.B, Cy: H.Cy, Sp: H.Sp, sh: H.shade, mat: H.mat };
    k.mo = function (col, o) {
      o = o || {};
      return o.mat || H.mat(col, o.r !== undefined ? o.r : .6, o.m || 0, o.em, o.ei !== undefined ? o.ei : 1);
    };
    k.add = function (g, geo, col, o, x, y, z) { var m = H.mesh(geo, k.mo(col, o), x || 0, y || 0, z || 0); g.add(m); return m; };
    k.rc = function (g, rt, rb, h, x, y, z, col, o, rx, ry, rz) {
      var m = k.add(g, new T.CylinderGeometry(rt, rb, h, (o && o.seg) || 16), col, o, x, y, z);
      m.rotation.set(rx || 0, ry || 0, rz || 0); return m;
    };
    k.rx = function (g, r, len, x, y, z, col, o) { return k.rc(g, r, r, len, x, y, z, col, o, 0, 0, PI / 2); };
    k.rz = function (g, r, len, x, y, z, col, o) { return k.rc(g, r, r, len, x, y, z, col, o, PI / 2, 0, 0); };
    /* tapered cylinder between two points (r1 at a, r2 at b) */
    k.seg = function (g, a, b, r1, r2, col, o) {
      var va = new T.Vector3(a[0], a[1], a[2]), vb = new T.Vector3(b[0], b[1], b[2]);
      var d = vb.clone().sub(va), L = d.length();
      var m = k.add(g, new T.CylinderGeometry(r2, r1, L, (o && o.seg) || 10), col, o, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
      m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()); return m;
    };
    k.tube = function (g, a, b, r, col, o) { return k.seg(g, a, b, r, r, col, o); };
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
      return k.tmat('glassP', function () {
        return new T.MeshStandardMaterial({ color: '#e6f4ff', transparent: true, opacity: .32, roughness: .05, metalness: .1, depthWrite: false });
      });
    };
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
    /* vertex-coloured material for merged multi-colour parts */
    k.vc = function (r, m) {
      return k.tmat('vc' + r + '_' + (m || 0), function () { return new T.MeshStandardMaterial({ vertexColors: true, roughness: r, metalness: m || 0 }); });
    };
    /* double-sided material (canopies, fronds, flags) */
    k.dbl = function (col, r, map, alpha) {
      return k.tmat('dbl' + col + r + (map ? map.uuid : '') + (alpha || ''), function () {
        var p = { color: col, roughness: r, side: T.DoubleSide };
        if (map) p.map = map;
        if (alpha) { p.alphaTest = alpha; p.transparent = false; }
        return new T.MeshStandardMaterial(p);
      });
    };
    k.flame = function () { return k.emis('#ffd27a', '#ffb347', 2.2); };
    k.ballMat = function () {
      return k.tmat('ball', function () {
        var t = k.ctex('balltex', 256, 128, function (g, w, h) {
          g.fillStyle = '#fafafa'; g.fillRect(0, 0, w, h); g.fillStyle = '#17171b';
          var cols = 6, rows = 3, s = w / cols;
          for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) {
            var cx = (c + .5 + (r % 2) * .5) * s, cy = (r + .5) * (h / rows);
            pent(g, cx, cy, s * .2); if (cx + s * .25 > w) pent(g, cx - w, cy, s * .2);
          }
        });
        return new T.MeshStandardMaterial({ map: t, roughness: .55 });
      });
    };

    /* ---- merged-geometry parts (one draw call / mesh for many pieces) ---- */
    function part(geo, x, y, z, c, rot, sc) { return { g: geo, p: [x, y, z], r: rot || [0, 0, 0], s: sc || [1, 1, 1], c: c }; }
    var P = {};
    P.box = function (w, h, d, x, y, z, c, rot) { return part(new T.BoxGeometry(w, h, d), x, y + h / 2, z, c, rot); };
    P.rb = function (w, h, d, r, x, y, z, c, rot) { return part(rboxGeo(T, w, h, d, r), x, y + h / 2, z, c, rot); };
    P.cy = function (rt, rb, h, x, y, z, c, seg, rot) { return part(new T.CylinderGeometry(rt, rb, h, seg || 12), x, y + h / 2, z, c, rot); };
    P.sp = function (r, x, y, z, c, seg, sc) { return part(new T.SphereGeometry(r, seg || 10, Math.ceil((seg || 10) * .7)), x, y, z, c, null, sc); };
    P.geo = function (geo, x, y, z, c, rot, sc) { return part(geo, x, y, z, c, rot, sc); };
    P.tor = function (R, r, x, y, z, c, rot, arc, seg) { return part(new T.TorusGeometry(R, r, 6, seg || 14, arc || PI * 2), x, y, z, c, rot); };
    P.tube = function (a, b, r, c, seg, r2) {
      var va = new T.Vector3(a[0], a[1], a[2]), vb = new T.Vector3(b[0], b[1], b[2]), d = vb.clone().sub(va), L = d.length();
      var pt = part(new T.CylinderGeometry(r2 !== undefined ? r2 : r, r, L, seg || 8), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, c);
      pt.q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()); return pt;
    };
    k.P = P;
    k.merge = function (key, fn) {
      if (GEOS[key]) return GEOS[key];
      var parts = fn(), pos = [], nor = [], uv = [], col = [];
      var m4 = new T.Matrix4(), q = new T.Quaternion(), cc = new T.Color();
      parts.forEach(function (pt) {
        if (!pt) return;
        var g0 = pt.g.index ? pt.g.toNonIndexed() : pt.g.clone();
        if (pt.q) q.copy(pt.q); else q.setFromEuler(new T.Euler(pt.r[0], pt.r[1], pt.r[2]));
        m4.compose(new T.Vector3(pt.p[0], pt.p[1], pt.p[2]), q, new T.Vector3(pt.s[0], pt.s[1], pt.s[2]));
        g0.applyMatrix4(m4);
        var P0 = g0.attributes.position, N0 = g0.attributes.normal, U0 = g0.attributes.uv;
        cc.set(pt.c || '#ffffff');
        for (var i = 0; i < P0.count; i++) {
          pos.push(P0.getX(i), P0.getY(i), P0.getZ(i));
          nor.push(N0.getX(i), N0.getY(i), N0.getZ(i));
          if (U0) uv.push(U0.getX(i), U0.getY(i)); else uv.push(0, 0);
          col.push(cc.r, cc.g, cc.b);
        }
        g0.dispose();
      });
      var geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      geo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
      geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
      geo.computeBoundingSphere(); geo.userData.cached = true; GEOS[key] = geo; return geo;
    };
    /* add a merged geometry */
    k.mm = function (g, key, mat, fn) { return k.add(g, k.merge(key, fn), '#fff', { mat: mat }); };
    return k;
  }

  /* simple canvas sign */
  function signTex(k, key, w, h, bg, fg, lines, font, border) {
    return k.ctex(key, w, h, function (g2) {
      g2.fillStyle = bg; g2.fillRect(0, 0, w, h);
      if (border) { g2.strokeStyle = border; g2.lineWidth = Math.max(2, h * .05); g2.strokeRect(h * .06, h * .06, w - h * .12, h * .12 > 0 ? h - h * .12 : h); }
      g2.fillStyle = fg; g2.textAlign = 'center'; g2.textBaseline = 'middle';
      var n = lines.length;
      lines.forEach(function (s, i) {
        var fs = (i === 0 ? 1 : .62) * Math.min(h / (n + .9), w / (Math.max(4, s.length) * .62));
        g2.font = (i === 0 ? '700 ' : '400 ') + fs + 'px ' + (font || 'Georgia, serif');
        g2.fillText(s, w / 2, h * (i + .75) / (n + .5));
      });
    });
  }

  /* ================= shared pieces ================= */
  var LATHE = {
    plate: [[0, 0], [.07, 0], [.08, .008], [.125, .018], [.13, .022], [.124, .024], [.078, .012], [0, .011]],
    wglass: [[0, 0], [.03, 0], [.03, .004], [.005, .01], [.004, .085], [.016, .095], [.03, .12], [.032, .15], [.027, .18], [.024, .18], [.029, .15], [.026, .12], [.012, .1], [0, .098]],
    tumbler: [[0, 0], [.03, 0], [.034, .11], [.031, .11], [.027, .006], [0, .006]],
    bottle: [[0, 0], [.035, 0], [.036, .17], [.031, .2], [.012, .23], [.012, .29], [.015, .295], [.013, .305], [0, .305]],
    vase: [[0, 0], [.04, 0], [.055, .06], [.045, .14], [.025, .19], [.03, .22], [.026, .22], [.02, .19], [0, .19]],
    bowl: [[0, 0], [.06, 0], [.1, .03], [.13, .08], [.128, .085], [.095, .035], [.055, .01], [0, .01]],
    pot: [[0, 0], [.16, 0], [.2, .05], [.22, .3], [.24, .34], [.24, .37], [.22, .37], [.2, .34], [0, .34]],
    cupA: [[0, 0], [.055, 0], [.055, .025], [.03, .035], [.012, .06], [.012, .1], [.03, .11], [.058, .15], [.068, .21], [.07, .25], [.062, .25], [.05, .2], [0, .17]],
    bucket: [[0, 0], [.08, 0], [.105, .16], [.11, .165], [.1, .165], [.095, .14], [.072, .012], [0, .012]],
    tleg: [[0, 0], [.028, 0], [.03, .08], [.022, .12], [.03, .17], [.024, .26], [.02, .5], [.032, .56], [.028, .6], [.034, .64], [.034, .7], [0, .7]]
  };

  /* dining chair, sitter faces +z, seat top .45; style 'bistro' (upholstered back) or 'farm' (spindles) */
  function chairGeos(k, style) {
    var P = k.P;
    var fr = k.merge('chairF' + style, function () {
      var a = [
        P.box(.035, .41, .035, -.18, 0, .18), P.box(.035, .41, .035, .18, 0, .18),
        P.box(.035, .94, .035, -.18, 0, -.18), P.box(.035, .94, .035, .18, 0, -.18),
        P.box(.4, .05, .4, 0, .36, 0),
        P.box(.025, .025, .34, -.18, .14, 0), P.box(.025, .025, .34, .18, .14, 0),
        P.box(.36, .07, .03, 0, .84, -.18)
      ];
      if (style === 'farm') { for (var i = -1; i <= 1; i++) a.push(P.box(.022, .4, .02, i * .085, .44, -.18)); a.push(P.box(.36, .04, .03, 0, .62, -.18)); }
      return a;
    });
    var pad = k.merge('chairP' + style, function () {
      if (style === 'farm') return [P.rb(.37, .04, .37, .015, 0, .41, .015)];
      return [P.rb(.38, .05, .38, .02, 0, .4, .01), P.rb(.32, .34, .05, .02, 0, .46, -.15)];
    });
    return [fr, pad];
  }
  function addChair(k, g, x, z, face, style, wood, padCol) {
    var gs = chairGeos(k, style);
    var a = k.add(g, gs[0], wood, { mat: k.wood(wood, .5) }, x, 0, z); a.rotation.y = face;
    var b = k.add(g, gs[1], padCol, { r: .9 }, x, 0, z); b.rotation.y = face;
  }
  /* place settings in front of each seat: plates (+food), wine glasses, cutlery = 4 meshes */
  function settings(k, g, key, seats, dd, ty, food, glassType) {
    var P = k.P, plate = k.lathe('plate', LATHE.plate, 18), gt = glassType && glassType !== 'none' ? glassType : 'wglass', wg = k.lathe(gt, LATHE[gt], 12);
    function fw(a) { return [Math.sin(a), Math.cos(a)]; }
    function rt(a) { return [-Math.cos(a), Math.sin(a)]; }
    k.mm(g, key + 'pl', k.vc(.3), function () {
      var a = [];
      seats.forEach(function (s, i) {
        var f = fw(s[2]), px = s[0] + f[0] * dd, pz = s[1] + f[1] * dd;
        a.push(P.geo(plate, px, ty, pz, '#fbfaf6'));
        if (food) {
          var fc = ['#c7772f', '#e2b84a', '#7a3d22', '#d9a441', '#9b4a2a', '#e8c26a'][i % 6];
          a.push(P.sp(.055, px, ty + .02, pz, fc, 8, [1, .45, 1]));
          a.push(P.sp(.025, px + .04, ty + .035, pz + .02, '#4f9a3a', 6, [1, .6, 1]));
        } else {
          a.push(P.box(.12, .012, .1, px, ty + .012, pz, '#ece4d2', [0, s[2] + .4, 0]));
        }
      });
      return a;
    });
    if (glassType === 'none') return;
    var gl = k.mm(g, key + 'gl', k.glass(), function () {
      return seats.map(function (s) { var f = fw(s[2]), r = rt(s[2]); return P.geo(wg, s[0] + f[0] * (dd + .17) + r[0] * .14, ty, s[1] + f[1] * (dd + .17) + r[1] * .14); });
    });
    gl.castShadow = false; gl.renderOrder = 2;
    if (!glassType) {
      k.mm(g, key + 'wn', k.mat('#6d0f1c', .2), function () {
        return seats.map(function (s) { var f = fw(s[2]), r = rt(s[2]); return P.cy(.028, .016, .03, s[0] + f[0] * (dd + .17) + r[0] * .14, ty + .1, s[1] + f[1] * (dd + .17) + r[1] * .14, '#fff', 10); });
      });
    }
    k.mm(g, key + 'ct', k.mat('#c9ced4', .25, .8), function () {
      var a = [];
      seats.forEach(function (s) {
        var f = fw(s[2]), r = rt(s[2]), px = s[0] + f[0] * dd, pz = s[1] + f[1] * dd;
        a.push(P.box(.018, .006, .19, px - r[0] * .165, ty, pz - r[1] * .165, '#fff', [0, s[2], 0]));
        a.push(P.box(.016, .006, .2, px + r[0] * .165, ty, pz + r[1] * .165, '#fff', [0, s[2], 0]));
      });
      return a;
    });
  }
  function candle(k, g, x, y, z) {
    k.Cy(g, .035, .045, .03, x, y, z, BRS, BR);
    k.Cy(g, .017, .017, .1, x, y + .03, z, '#f4ecd8', { r: .8, seg: 10 });
    var f = k.Sp(g, .013, x, y + .148, z, '#fff', { mat: k.flame(), seg: 8 }); f.scale.set(1, 2.1, 1); f.castShadow = false;
  }
  /* bistro pedestal base */
  function pedestal(k, g, key, xs, top) {
    var P = k.P;
    k.mm(g, key, k.mat('#2a2826', .45, .5), function () {
      var a = [];
      xs.forEach(function (x) {
        a.push(P.cy(.2, .23, .03, x, 0, 0, '#fff', 18));
        a.push(P.cy(.035, .045, top - .06, x, .03, 0, '#fff', 10));
        a.push(P.box(.36, .03, .05, x, top - .03, 0)); a.push(P.box(.05, .03, .36, x, top - .03, 0));
      });
      return a;
    });
  }
  function bottlesGeo(k, key, list) {
    var b = k.lathe('bottle', LATHE.bottle, 10), P = k.P;
    return k.merge(key, function () {
      var a = [];
      list.forEach(function (it) {
        a.push(P.geo(b, it[0], it[1], it[2], it[3], null, [it[4] || 1, it[4] || 1, it[4] || 1]));
        a.push(P.cy(.037, .037, .07 * (it[4] || 1), it[0], it[1] + .06 * (it[4] || 1), it[2], it[5] || '#f1e6c8', 10));
      });
      return a;
    });
  }
  /* bar stool: brass base, leather seat top at .75 */
  function barStool(k, g, x, z, seat) {
    var P = k.P;
    var m = k.add(g, k.merge('barstoolM', function () {
      return [P.cy(.16, .18, .03, 0, 0, 0, '#fff', 18), P.cy(.024, .024, .66, 0, .03, 0, '#fff', 10), P.tor(.13, .011, 0, .28, 0, '#fff', [PI / 2, 0, 0])];
    }), BRS, BR, x, 0, z);
    k.Cy(g, .17, .15, .07, x, .68, z, seat, { r: .55, seg: 18 });
    return m;
  }
  function woodStool(k, g, x, z, wood) {
    var P = k.P;
    k.add(g, k.merge('woodstool', function () {
      var a = [];
      legs4(k, null, .12, .12, function (lx, lz) { a.push(P.tube([lx * 1.2, 0, lz * 1.2], [lx * .75, .71, lz * .75], .018, '#fff', 6)); });
      a.push(P.box(.26, .02, .02, 0, .26, .13)); a.push(P.box(.26, .02, .02, 0, .26, -.13));
      a.push(P.cy(.17, .16, .05, 0, .7, 0, '#fff', 16));
      return a;
    }), wood, { mat: k.wood(wood, .6) }, x, 0, z);
  }
  function foliage(k, key, list, seg) {
    var P = k.P;
    return k.merge(key, function () { return list.map(function (f) { return P.sp(1, f[0], f[1], f[2], f[6], seg || 8, [f[3], f[4], f[5]]); }); });
  }

  /* ================= models ================= */
  var M = {};
  M.box = function (k, g, W, D, o) { k.B(g, W * .86, .6, D * .86, 0, 0, 0, o.col || '#9aa0a8', { r: .6 }); };

  /* ================= RESTAURANT ================= */

  /* ---------- rtable2 1x2: table for two, diners at -z and +z ends ---------- */
  M.rtable2 = function (k, g, W, D, o) {
    var B = k.B, up = o.col || '#47121d', ty = .78, cz = .62;
    pedestal(k, g, 'ped1', [0], .62);
    B(g, .72, .16, .74, 0, .62, 0, LIN, { r: .95, rd: .035 });
    var seats = [[0, -cz, 0], [0, cz, PI]];
    seats.forEach(function (s) { addChair(k, g, s[0], s[1], s[2], 'bistro', WAL, up); });
    settings(k, g, 'rt2', seats, .41, ty, false);
    candle(k, g, -.16, ty, .02);
    k.add(g, k.lathe('bottle', LATHE.bottle, 10), '#1f3a24', { r: .15, m: .2 }, .2, ty, -.03);
    B(g, .075, .07, .002, .2, ty + .07, .033, '#efe4c8', { sharp: true });
    k.add(g, k.lathe('vase', LATHE.vase, 12), '#fff', { mat: k.glass() }, .02, ty, .06).castShadow = false;
    k.mm(g, 'rose', k.vc(.7), function () {
      var P = k.P;
      return [P.tube([0, .02, 0], [.01, .3, 0], .004, '#3d7a33', 5), P.sp(.026, .01, .31, 0, '#b3122e', 8, [1, .8, 1]), P.sp(.02, -.015, .22, 0, '#3d7a33', 6, [1, .2, .6])];
    }).position.set(.02, ty, .06);
    g.userData.seats = seats; g.userData.seatH = .45;
  };

  /* ---------- rtable4 2x2: square table for four ---------- */
  M.rtable4 = function (k, g, W, D, o) {
    var B = k.B, up = o.col || '#47121d', ty = .78, c = .74;
    pedestal(k, g, 'ped1', [0], .62);
    B(g, .96, .16, .96, 0, .62, 0, LIN, { r: .95, rd: .035 });
    var seats = [[0, -c, 0], [0, c, PI], [-c, 0, PI / 2], [c, 0, -PI / 2]];
    seats.forEach(function (s) { addChair(k, g, s[0], s[1], s[2], 'bistro', WAL, up); });
    settings(k, g, 'rt4', seats, .44, ty, false);
    k.add(g, k.lathe('vase', LATHE.vase, 12), '#1f5f6b', { r: .2 }, 0, ty, 0);
    k.mm(g, 'bouquet', k.vc(.75), function () {
      var P = k.P, a = [], cols = ['#f2f0ea', '#e8a0b4', '#f2c14e', '#f2f0ea', '#c94f6d'];
      for (var i = 0; i < 5; i++) {
        var an = i * 1.26, x = Math.cos(an) * .045, z = Math.sin(an) * .045;
        a.push(P.tube([0, .18, 0], [x, .3 + (i % 2) * .04, z], .004, '#3d7a33', 4));
        a.push(P.sp(.03, x, .31 + (i % 2) * .04, z, cols[i], 8, [1, .8, 1]));
      }
      a.push(P.sp(.05, 0, .24, 0, '#3d7a33', 7, [1.2, .5, 1.2]));
      return a;
    }).position.set(0, ty, 0);
    candle(k, g, .2, ty, .2); candle(k, g, -.2, ty, -.2);
    k.mm(g, 'breadb', k.vc(.8), function () {
      var P = k.P;
      return [P.cy(.08, .06, .045, 0, 0, 0, '#b07a3c', 12), P.sp(.035, -.02, .05, 0, '#d9a85a', 8, [1.2, .7, 1]), P.sp(.032, .03, .05, .02, '#c48a40', 8, [1.1, .7, 1])];
    }).position.set(.2, ty, -.2);
    g.userData.seats = seats; g.userData.seatH = .45;
  };

  /* ---------- rbooth 2x2: upholstered bench at -z + table ---------- */
  M.rbooth = function (k, g, W, D, o) {
    var B = k.B, P = k.P, up = o.col || '#47121d', hz = D / 2, bz = -hz + .32, ty = .76;
    k.mm(g, 'boothF', k.wood(WAL, .5), function () {
      return [P.box(1.96, 1.2, .07, 0, 0, -hz + .035), P.box(2, .05, .14, 0, 1.2, -hz + .07),
        P.box(.07, .78, .64, -.965, 0, -hz + .32), P.box(.07, .78, .64, .965, 0, -hz + .32), P.box(1.86, .06, .02, 0, .02, -hz + .63)];
    });
    B(g, 1.86, .37, .58, 0, 0, bz, k.sh(up, .7), { r: .9 });
    B(g, 1.86, .09, .58, 0, .36, bz + .01, up, { r: .85, rd: .035 });
    k.mm(g, 'boothRolls', k.mat(up, .85), function () {
      var a = [];
      for (var i = 0; i < 5; i++) { var pt = P.rb(.36, .66, .14, .06, -.74 + i * .37, .47, -hz + .14); pt.r = [-.12, 0, 0]; a.push(pt); }
      return a;
    });
    pedestal(k, g, 'ped2', [-.38, .38], ty - .05);
    B(g, 1.3, .05, .72, 0, ty - .05, .05, MARB, { r: .22 });
    B(g, 1.32, .025, .74, 0, ty - .07, .05, BRS, BR);
    var seats = [[-.42, bz, 0], [.42, bz, 0]];
    settings(k, g, 'rbo', seats, .55, ty, true);
    /* small brass table lamp */
    k.Cy(g, .05, .06, .02, 0, ty, -.18, BRS, BR);
    k.Cy(g, .01, .01, .24, 0, ty + .02, -.18, BRS, BR);
    k.Cy(g, .055, .1, .1, 0, ty + .24, -.18, '#fff', { mat: k.emis('#f7e2b6', '#ffc66b', 1.1, .8), seg: 16 });
    var mc = B(g, .12, .006, .18, .5, ty, .25, '#fff', { mat: k.texMat('menuM', signTex(k, 'menuT', 64, 96, '#2b1d16', '#e8d3a0', ['MENU', 'du jour'], null, '#c9a24a'), { roughness: .8 }), sharp: true });
    mc.rotation.y = -.3;
    g.userData.seats = seats; g.userData.seatH = .45;
  };

  /* ---------- rbar 3x1: bar counter, stools at +z ---------- */
  M.rbar = function (k, g, W, D, o) {
    var B = k.B, Cy = k.Cy, P = k.P, hz = D / 2, cz = -.2, ty = 1.05, seat = o.col || '#5a2a1c';
    B(g, W * .94, 1.0, .5, 0, 0, cz, WAL, { mat: k.wood(WAL, .5) });
    var panel = k.ctex('barpanel', 256, 64, function (g2, w, h) {
      g2.fillStyle = '#6b4430'; g2.fillRect(0, 0, w, h);
      for (var i = 0; i < 8; i++) { g2.fillStyle = 'rgba(0,0,0,.28)'; g2.fillRect(i * 32, 0, 3, h); g2.fillStyle = 'rgba(255,255,255,.08)'; g2.fillRect(i * 32 + 3, 0, 2, h); }
      g2.fillStyle = 'rgba(0,0,0,.25)'; g2.fillRect(0, 0, w, 3); g2.fillRect(0, h - 3, w, 3);
    });
    B(g, W * .9, .78, .02, 0, .12, cz + .255, '#fff', { mat: k.texMat('barpanelM', panel, { roughness: .55 }), sharp: true });
    B(g, W * .94, .08, .02, 0, 0, cz + .258, BRS, BR);
    B(g, W * .98, .05, .64, 0, 1.0, cz + .05, MARB, { r: .18 });
    B(g, W * .94, .012, .01, 0, .93, cz + .262, '#000', { mat: k.emis('#000', '#ffb85a', 1.4), sharp: true });
    k.rx(g, .018, W * .9, 0, .2, cz + .33, BRS, BR);
    /* coffee machine */
    var mx = -1.05, mz = cz - .1;
    B(g, .44, .34, .3, mx, ty, mz, '#c9ced4', CH);
    B(g, .44, .04, .3, mx, ty + .34, mz, '#1f1f22', { r: .4 });
    B(g, .36, .03, .08, mx, ty, mz + .17, '#2b2b2b', { r: .3, m: .5 });
    k.mm(g, 'cmach', k.vc(.3, .5), function () {
      return [P.cy(.035, .03, .05, mx - .09, ty + .2, mz + .17, '#2b2b2b', 10), P.cy(.035, .03, .05, mx + .09, ty + .2, mz + .17, '#2b2b2b', 10),
        P.box(.02, .02, .1, mx - .09, ty + .22, mz + .23, '#1a1a1a'), P.box(.02, .02, .1, mx + .09, ty + .22, mz + .23, '#1a1a1a'),
        P.cy(.032, .026, .06, mx - .09, ty + .03, mz + .17, '#f6f3ee', 10), P.cy(.032, .026, .06, mx + .09, ty + .03, mz + .17, '#f6f3ee', 10),
        P.cy(.035, .035, .02, mx + .15, ty + .38, mz - .05, '#f6f3ee', 10), P.cy(.035, .035, .02, mx + .05, ty + .38, mz - .05, '#f6f3ee', 10)];
    });
    /* beer taps */
    var tx = .15, tz = cz - .05;
    B(g, .5, .02, .14, tx, ty, tz + .04, '#2b2b2b', { r: .3, m: .6 });
    Cy(g, .035, .035, .42, tx - .2, ty, tz - .05, '#c9ced4', CH);
    Cy(g, .035, .035, .42, tx + .2, ty, tz - .05, '#c9ced4', CH);
    k.rx(g, .04, .44, tx, ty + .4, tz - .05, '#c9ced4', CH);
    k.mm(g, 'taps', k.vc(.35, .2), function () {
      var a = [];
      [['#f2c14e', -.13], ['#1f1f22', 0], ['#2e6fd0', .13]].forEach(function (t) {
        a.push(P.cy(.012, .012, .08, tx + t[1], ty + .29, tz + .01, '#c9ced4', 8, [PI / 2, 0, 0]));
        a.push(P.box(.032, .14, .025, tx + t[1], ty + .4, tz + .03, t[0]));
      });
      return a;
    });
    /* bottles and pint */
    k.add(g, bottlesGeo(k, 'barBot', [[.95, ty, cz - .15, '#2d5a2a'], [1.05, ty, cz - .12, '#6b3a1a'], [1.15, ty, cz - .16, '#c9d9e0', 1, '#c0392b'], [.92, ty, cz - .02, '#8a1e2c', .9]]), '#fff', { mat: k.vc(.15, .1) });
    Cy(g, .033, .028, .14, .6, ty, cz + .15, '#fff', { mat: k.glass(), seg: 12 }).castShadow = false;
    Cy(g, .03, .026, .1, .6, ty + .005, cz + .15, '#e09a2b', { r: .2, seg: 12 });
    Cy(g, .031, .031, .025, .6, ty + .105, cz + .15, '#fbf6e8', { r: .9, seg: 12 });
    var sz = hz - .2, seats = [[-.95, sz, PI], [0, sz, PI], [.95, sz, PI]];
    seats.forEach(function (s) { barStool(k, g, s[0], s[1], seat); });
    g.userData.seats = seats; g.userData.seatH = .75;
  };

  /* ---------- rshelf 3x1: back-bar shelving against wall ---------- */
  M.rshelf = function (k, g, W, D, o) {
    var B = k.B, P = k.P, hz = D / 2, bz = -hz;
    B(g, W * .98, 2.36, .05, 0, 0, bz + .025, '#2a1c15', { mat: k.wood('#2a1c15', .55) });
    B(g, W * .86, 1.15, .01, 0, 1.05, bz + .055, '#9fb2bf', { r: .05, m: .9 });
    B(g, W * .98, .9, .42, 0, 0, bz + .26, WAL, { mat: k.wood(WAL, .5) });
    k.mm(g, 'rshDoors', k.wood('#5e3b2a', .45), function () {
      var a = []; for (var i = 0; i < 4; i++) a.push(P.box(W * .98 / 4 - .05, .72, .02, -W * .49 + W * .98 / 4 * (i + .5), .08, bz + .48)); return a;
    });
    k.mm(g, 'rshKnobs', k.mat(BRS, .3, .7), function () {
      var a = []; for (var i = 0; i < 4; i++) a.push(P.box(.12, .018, .03, -W * .49 + W * .98 / 4 * (i + .5), .7, bz + .5)); return a;
    });
    B(g, W, .05, .48, 0, .9, bz + .26, MARB, { r: .18 });
    var ys = [1.22, 1.6, 1.98];
    k.mm(g, 'rshShelves', k.wood('#3b2a20', .5), function () {
      var a = ys.map(function (y) { return P.box(W * .9, .035, .24, 0, y - .035, bz + .17); });
      a.push(P.box(.06, 1.46, .26, -W * .46, .95, bz + .17)); a.push(P.box(.06, 1.46, .26, W * .46, .95, bz + .17));
      a.push(P.box(W * .96, .1, .3, 0, 2.36, bz + .15));
      return a;
    });
    k.mm(g, 'rshLed', k.emis('#000', '#ffb25a', 1.6), function () {
      return ys.map(function (y) { return P.box(W * .86, .012, .02, 0, y - .05, bz + .27); });
    }).castShadow = false;
    var bc = ['#2d5a2a', '#6b3a1a', '#c9d9e0', '#8a1e2c', '#d9a441', '#1c3b5e', '#a8642a', '#e8e0c8', '#3c6e47', '#7a1e1e'];
    var list = [], r = rng(77);
    ys.forEach(function (y, si) {
      for (var i = 0; i < 13; i++) {
        var x = -W * .4 + i * W * .8 / 12 + (r() - .5) * .03;
        list.push([x, y, bz + .15 + (i % 2) * .05, bc[(i * 3 + si * 7) % bc.length], .82 + r() * .32, i % 3 === 0 ? '#c9a24a' : '#efe4c8']);
      }
    });
    k.add(g, bottlesGeo(k, 'rshBot', list), '#fff', { mat: k.vc(.12, .15) });
    var gl = k.mm(g, 'rshGlass', k.glass(), function () {
      var a = [], wg = k.lathe('wglass', LATHE.wglass, 12);
      for (var i = 0; i < 6; i++) a.push(P.geo(wg, .3 + i * .1, .95, bz + .3 + (i % 2) * .08));
      for (i = 0; i < 4; i++) a.push(P.geo(k.lathe('tumbler', LATHE.tumbler, 12), -.9 + i * .1, .95, bz + .34));
      return a;
    }); gl.castShadow = false;
    k.mm(g, 'rshWash', k.emis('#000', '#ff9a3c', .5), function () {
      return ys.map(function (y) { return P.box(W * .84, .3, .004, 0, y, bz + .061); });
    }).castShadow = false;
  };

  /* ---------- rpass 3x1: open-kitchen pass with heat lamps ---------- */
  M.rpass = function (k, g, W, D, o) {
    var B = k.B, P = k.P, hz = D / 2, cz = -.15, ty = .97, ST = '#cfd4d9';
    B(g, W * .96, .95, .6, 0, 0, cz, '#9aa0a6', { r: .35, m: .55 });
    var tile = k.ctex('subway', 256, 128, function (g2, w, h) {
      g2.fillStyle = '#eef0ee'; g2.fillRect(0, 0, w, h); g2.fillStyle = 'rgba(40,60,70,.22)';
      for (var r = 0; r < 8; r++) { g2.fillRect(0, r * 16, w, 2); for (var c = 0; c < 9; c++) g2.fillRect(c * 32 + (r % 2) * 16, r * 16, 2, 16); }
    }, 3, 2);
    B(g, W * .96, .88, .02, 0, .02, cz + .31, '#fff', { mat: k.texMat('subwayM', tile, { roughness: .3 }), sharp: true });
    B(g, W * .98, .04, .66, 0, .95, cz + .02, ST, { r: .22, m: .75 });
    k.mm(g, 'passGantry', k.mat('#2b2b2e', .4, .6), function () {
      return [P.box(.06, .9, .06, -1.36, ty, cz - .2), P.box(.06, .9, .06, 1.36, ty, cz - .2), P.box(2.78, .08, .12, 0, ty + .9, cz - .2),
        P.box(2.6, .02, .1, 0, ty + .62, cz - .2)];
    });
    k.mm(g, 'passShades', k.mat('#8a2b1f', .35, .5), function () {
      var a = []; for (var i = 0; i < 4; i++) a.push(P.cy(.05, .13, .14, -.99 + i * .66, ty + .66, cz - .07, '#fff', 16)); return a;
    });
    k.mm(g, 'passBulbs', k.emis('#ffb070', '#ff7a2a', 2.2), function () {
      var a = []; for (var i = 0; i < 4; i++) a.push(P.sp(.05, -.99 + i * .66, ty + .68, cz - .07, '#fff', 10, [1, .5, 1])); return a;
    }).castShadow = false;
    k.mm(g, 'passCords', k.mat('#1a1a1a', .6), function () {
      var a = []; for (var i = 0; i < 4; i++) a.push(P.tube([-.99 + i * .66, ty + .8, cz - .07], [-.99 + i * .66, ty + .92, cz - .17], .006, '#fff', 5)); return a;
    });
    B(g, 2.5, .006, .3, 0, ty, cz - .07, '#000', { mat: k.emis('#3a2414', '#ff7a2a', .35), sharp: true });
    var spots = [[-.99, cz - .1], [-.33, cz - .02], [.33, cz - .1], [.99, cz - .04]];
    settings(k, g, 'pass', spots.map(function (s) { return [s[0], s[1], 0]; }), 0, ty + .006, true, 'none');
    /* ticket rail */
    B(g, 2.4, .025, .03, 0, ty + .5, cz + .06, ST, CH);
    k.mm(g, 'tickets', k.mat('#fbfaf4', .9), function () {
      var a = [], r = rng(5); for (var i = 0; i < 6; i++) a.push(P.box(.07, .12 + r() * .04, .004, -1 + i * .26 + r() * .08, ty + .39, cz + .08, '#fff', [0, 0, (r() - .5) * .2])); return a;
    });
    /* service bell */
    k.Cy(g, .045, .045, .01, 1.25, ty, cz + .2, '#2b2b2b', { r: .4 });
    var bell = k.Sp(g, .04, 1.25, ty + .01, cz + .2, BRS, BR); bell.scale.set(1, .8, 1);
    /* chef hat on the corner */
    k.mm(g, 'chefhat', k.mat('#fbfbf8', .85), function () {
      return [P.cy(.09, .09, .08, 0, 0, 0, '#fff', 16), P.sp(.1, 0, .14, 0, '#fff', 12, [1.15, .65, 1.15]), P.sp(.06, .05, .16, .03, '#fff', 8), P.sp(.06, -.05, .17, -.02, '#fff', 8)];
    }).position.set(-1.25, ty, cz + .18);
    /* steam */
    var st = k.tmat('steam', function () { return new k.T.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: .32, roughness: 1, depthWrite: false }); });
    k.mm(g, 'steam', st, function () {
      return [P.sp(.05, -.33, ty + .14, cz - .02, '#fff', 8), P.sp(.04, -.31, ty + .24, cz - .01, '#fff', 8), P.sp(.035, -.34, ty + .32, cz - .03, '#fff', 8),
        P.sp(.04, .99, ty + .14, cz - .04, '#fff', 8), P.sp(.03, 1.0, ty + .22, cz - .03, '#fff', 8)];
    }).castShadow = false;
  };

  /* ---------- rhost 1x1: maître d' lectern (guest side +z) ---------- */
  M.rhost = function (k, g, W, D, o) {
    var B = k.B, Cy = k.Cy, ty = 1.06;
    B(g, .52, .06, .42, 0, 0, -.04, '#1f1712', { r: .5 });
    B(g, .44, .98, .34, 0, .06, -.04, WAL, { mat: k.wood(WAL, .5) });
    B(g, .36, .7, .02, 0, .22, .135, '#5e3b2a', { mat: k.wood('#5e3b2a', .45) });
    B(g, .2, .06, .005, 0, .78, .148, '#fff', { mat: k.texMat('hostPlate', signTex(k, 'hostPlateT', 128, 40, '#c9a24a', '#2b1d16', ['BISTRO']), { roughness: .3, metalness: .6 }), sharp: true });
    var top = B(g, .54, .04, .44, 0, 1.02, -.05, '#2a1c15', { mat: k.wood('#2a1c15', .45) }); top.rotation.x = .12;
    var book = B(g, .38, .02, .27, -.03, ty, -.04, '#6d0f1c', { r: .7 }); book.rotation.x = .12;
    var pages = k.ctex('resbook', 128, 96, function (g2, w, h) {
      g2.fillStyle = '#faf5e8'; g2.fillRect(0, 0, w, h); g2.fillStyle = 'rgba(0,0,0,.25)'; g2.fillRect(w / 2 - 1, 0, 2, h);
      g2.strokeStyle = 'rgba(40,60,120,.55)'; g2.lineWidth = 1.5;
      for (var i = 0; i < 9; i++) { var y = 12 + i * 9; g2.beginPath(); g2.moveTo(8, y); g2.lineTo(8 + 20 + (i * 13) % 30, y); g2.stroke(); g2.beginPath(); g2.moveTo(w / 2 + 8, y); g2.lineTo(w / 2 + 14 + (i * 7) % 36, y); g2.stroke(); }
    });
    var pg = B(g, .36, .012, .25, -.03, ty + .016, -.04, '#fff', { mat: k.texMat('resbookM', pages, { roughness: .9 }), sharp: true }); pg.rotation.x = .12;
    var pen = k.rc(g, .006, .006, .14, .1, ty + .04, -.02, '#1a1a1a', { r: .3, m: .4, seg: 6 }, PI / 2, .5, 0);
    pen.rotation.order = 'YXZ';
    /* banker's lamp */
    Cy(g, .05, .06, .02, .2, ty, -.15, BRS, BR);
    k.tube(g, [.2, ty + .02, -.15], [.2, ty + .2, -.15], .007, BRS, BR);
    var sh = k.rc(g, .045, .045, .2, .2, ty + .22, -.1, '#fff', { mat: k.emis('#1f6b3e', '#2a8f55', .35, .2), seg: 14 }, 0, 0, PI / 2);
    sh.scale.set(1, 1, .7);
    k.Sp(g, .02, .2, ty + .2, -.1, '#fff', { mat: k.flame(), seg: 8 }).castShadow = false;
  };

  /* ---------- rplant 1x1: olive tree in a large pot ---------- */
  M.rplant = function (k, g, W, D, o) {
    var pot = o.col || '#b9a58c';
    k.add(g, k.lathe('bigpot', LATHE.pot, 18), pot, { r: .85 });
    k.Cy(g, .2, .2, .02, 0, .33, 0, '#3b2a1e', { r: 1, seg: 18 });
    var P = k.P;
    k.mm(g, 'oliveTrunk', k.mat('#6d5a48', .95), function () {
      return [P.tube([0, .3, 0], [.05, .8, .02], .05, '#fff', 8, .04), P.tube([.05, .78, .02], [-.04, 1.2, -.02], .04, '#fff', 8, .03),
        P.tube([.05, .8, .02], [.2, 1.18, .08], .032, '#fff', 7, .02), P.tube([-.03, 1.1, -.02], [-.2, 1.35, .1], .022, '#fff', 6, .015),
        P.tube([-.04, 1.18, -.02], [.02, 1.55, -.12], .025, '#fff', 6, .016)];
    });
    var cs = ['#3e4e28', '#334220', '#4a5a30', '#2c391b'], r = rng(31), list = [];
    var spots = [[.22, 1.25, .1, .2], [-.22, 1.38, .1, .2], [.02, 1.6, -.1, .22], [-.05, 1.3, -.18, .18], [.12, 1.48, .2, .18], [-.18, 1.6, .08, .16], [.2, 1.62, -.12, .16], [0, 1.78, .04, .15]];
    spots.forEach(function (s, i) { list.push([s[0], s[1], s[2], s[3] * (1 + r() * .2), s[3] * .7, s[3] * (1 + r() * .2), cs[i % 4]]); });
    k.add(g, foliage(k, 'oliveLeaves', list, 9), '#fff', { mat: k.vc(.85) });
    k.mm(g, 'olives', k.mat('#3a3328', .4), function () {
      var a = []; for (var i = 0; i < 9; i++) { var s = spots[i % 8]; a.push(P.sp(.018, s[0] + Math.cos(i) * s[3] * .9, s[1] - .06, s[2] + Math.sin(i) * s[3] * .9, '#fff', 6)); } return a;
    });
  };

  /* ================= BEACH ================= */

  /* palm frond: ribbon along a curve whose elevation goes from a0 to a1 (radians), leaflets as a V, serrated */
  function frondGeo(k, L, wd, a0, a1) {
    var key = 'frond' + [L, wd, a0, a1].join('_');
    var T = k.T;
    if (GEOS[key]) return GEOS[key];
    var N = 18, pos = [], uv = [], idx = [], x = 0, y = 0, ds = L / N;
    for (var i = 0; i <= N; i++) {
      var t = i / N, an = a0 + (a1 - a0) * t;
      var w = wd * Math.pow(Math.sin(PI * Math.min(1, .08 + t)), .6) * (i % 2 ? 1 : .55);
      if (i === 0) w = .02;
      pos.push(x, y, 0, x + w * .15, y - w * .5, -w, x + w * .15, y - w * .5, w);
      uv.push(t, .5, t, 0, t, 1);
      if (i < N) { var a = i * 3, b = a + 3; idx.push(a, a + 1, b + 1, a, b + 1, b, a, b, b + 2, a, b + 2, a + 2); }
      x += Math.cos(an) * ds; y += Math.sin(an) * ds;
    }
    var geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx); geo.computeVertexNormals(); geo.computeBoundingBox();
    geo.userData.cached = true; GEOS[key] = geo; return geo;
  }

  /* ---------- palm 1x1 (opts.wide: crown spreads ~1.6 m beyond the tile, for open beach areas) ---------- */
  M.palm = function (k, g, W, D, o) {
    var P = k.P, Ht = 4.3, lean = .1, n = 7, wide = !!o.wide;
    var ring = k.ctex('palmbark', 64, 128, function (g2, w, h) {
      g2.fillStyle = '#7a5a3a'; g2.fillRect(0, 0, w, h);
      for (var i = 0; i < 8; i++) { g2.fillStyle = 'rgba(40,25,10,.5)'; g2.fillRect(0, i * 16, w, 4); g2.fillStyle = 'rgba(255,235,200,.15)'; g2.fillRect(0, i * 16 + 5, w, 3); }
    }, 1, 6);
    var pts = [];
    for (var i = 0; i <= n; i++) { var t = i / n; pts.push([-lean * t * t * .5, Ht * t, lean * t * t]); }
    k.mm(g, 'palmTrunk', k.texMat('palmbarkM', ring, { roughness: .95 }), function () {
      var a = [];
      for (var j = 0; j < n; j++) a.push(P.tube(pts[j], pts[j + 1], .13 - .055 * j / n, '#fff', 10, .13 - .055 * (j + 1) / n));
      return a;
    });
    k.Cy(g, .32, .36, .06, 0, 0, 0, k.sh(SAND, .9), { r: 1, seg: 16 });
    var top = pts[n], fms = [k.dbl('#2f6e27', .75), k.dbl('#3d8530', .75), k.dbl('#4a9437', .75)];
    k.Sp(g, .13, top[0], top[1] - .02, top[2], '#5a7a2a', { r: .8, seg: 10 });
    for (var f = 0; f < 11; f++) {
      var up = f % 3 === 0, L = wide ? (up ? 1.3 : 1.9) : (up ? .9 : 1.5);
      var geo = wide ? frondGeo(k, L, .3, up ? .7 : .45, up ? -.3 : -1.2) : frondGeo(k, L, .24, up ? 1.0 : .55, up ? -.2 : -1.45);
      var yaw = f * 2.39996 + .3;
      var m = k.add(g, geo, '#fff', { mat: fms[f % 3] }, top[0], top[1] - .04, top[2]);
      m.rotation.y = yaw;
      if (!wide) {
        /* keep the crown inside the tile: limit horizontal reach in this direction */
        var dx = Math.cos(yaw), dz = -Math.sin(yaw), lim = 9;
        if (Math.abs(dx) > .01) lim = Math.min(lim, (.49 - Math.abs(top[0]) - .05) / Math.abs(dx));
        if (Math.abs(dz) > .01) lim = Math.min(lim, (.49 - Math.abs(top[2]) - .05) / Math.abs(dz));
        m.scale.set(Math.min(1, lim / geo.boundingBox.max.x), 1, 1);
      }
    }
    k.mm(g, 'coconuts', k.mat('#5a3d22', .7), function () {
      return [P.sp(.075, top[0] + .09, top[1] - .14, top[2] + .02, '#fff', 10), P.sp(.075, top[0] - .06, top[1] - .16, top[2] + .07, '#fff', 10), P.sp(.07, top[0] + .01, top[1] - .17, top[2] - .09, '#fff', 10)];
    });
  };

  function stripeTex(k, key, c1, c2, n, w, h, vertical) {
    return k.ctex(key, w || 256, h || 64, function (g2, W2, H2) {
      g2.fillStyle = c2; g2.fillRect(0, 0, W2, H2); g2.fillStyle = c1;
      for (var i = 0; i < n; i += 2) { if (vertical) g2.fillRect(i * W2 / n, 0, W2 / n, H2); else g2.fillRect(0, i * H2 / n, W2, H2 / n); }
    });
  }

  /* lounger along z, head (raised back) at -z, centre x,z; cushion top .35 */
  function lounger(k, g, x, z, col, towel) {
    var P = k.P, th = .85, hc = Math.cos(th), hs = Math.sin(th);
    var f = k.add(g, k.merge('loungerF', function () {
      var a = [P.box(.05, .08, 1.78, -.29, .2, 0), P.box(.05, .08, 1.78, .29, .2, 0),
        P.box(.05, .2, .05, -.29, 0, .82), P.box(.05, .2, .05, .29, 0, .82), P.box(.05, .2, .05, -.29, 0, -.82), P.box(.05, .2, .05, .29, 0, -.82),
        P.box(.56, .03, 1.18, 0, .25, .3)];
      a.push(P.box(.56, .03, .6, 0, .3 + .3 * hs - .015, -.33 - .3 * hc, '#fff', [th, 0, 0]));
      a.push(P.tube([0, .25, -.45], [0, .48, -.62], .015, '#fff', 6));
      return a;
    }), '#b07a4a', { mat: k.wood('#b07a4a', .7) }, x, 0, z);
    var c = k.add(g, k.merge('loungerC', function () {
      return [P.rb(.54, .07, 1.16, .03, 0, .28, .3), P.rb(.54, .06, .6, .03, 0, .3 + .3 * hs + .02 - .03, -.33 - .3 * hc + .045 * hs, '#fff', [th, 0, 0])];
    }), col, { r: .9 }, x, 0, z);
    var tw = k.texMat('towelM' + towel, stripeTex(k, 'towel' + towel, towel, '#fbf7ee', 7, 64, 128), { roughness: 1 });
    k.add(g, rboxGeo(k.T, .44, .012, .7, .004), '#fff', { mat: tw }, x, .356, z + .3);
    return [f, c];
  }

  /* ---------- umbrella 2x2: striped beach umbrella + 2 loungers ---------- */
  M.umbrella = function (k, g, W, D, o) {
    var T = k.T, col = o.col || '#e2483d', top = 2.3;
    k.Cy(g, .022, .022, top, 0, 0, 0, '#f4f1ea', { r: .4, seg: 8 });
    k.Cy(g, .1, .14, .05, 0, 0, 0, k.sh(SAND, .92), { r: 1, seg: 12 });
    var tex = stripeTex(k, 'umb' + col, col, '#fbf7ee', 16, 256, 16, true);
    var can = new T.Mesh(new T.CylinderGeometry(.03, .96, .34, 16, 1, true), k.dbl('#ffffff', .85, tex));
    can.position.set(0, top - .14, 0); can.castShadow = true; can.receiveShadow = true; g.add(can);
    var val = new T.Mesh(new T.CylinderGeometry(.96, .96, .08, 16, 1, true), k.dbl('#ffffff', .85, tex));
    val.position.set(0, top - .35, 0); val.castShadow = true; g.add(val);
    k.Sp(g, .04, 0, top + .04, 0, '#f4f1ea', { seg: 8 });
    k.Cy(g, .02, .02, .1, 0, top - .5, 0, '#8a6a4a', { seg: 8 });
    var cush = pick(['#f4f1ea', '#2e6fd0', '#f2c14e'], 0);
    lounger(k, g, -.45, 0, cush, col); lounger(k, g, .45, 0, cush, '#2e6fd0');
    k.Cy(g, .03, .03, .12, .05, 0, .82, '#fff', { mat: k.glass(), seg: 10 }).castShadow = false;
    k.Cy(g, .026, .026, .08, .05, 0, .82, '#f39c12', { r: .2, seg: 10 });
    g.userData.seats = [[-.45, 0, 0], [.45, 0, 0]]; g.userData.lieH = .35;
  };

  /* ---------- lounger 1x2 ---------- */
  M.lounger = function (k, g, W, D, o) {
    lounger(k, g, 0, 0, '#f4f1ea', o.col || '#2e9bd0');
    k.add(g, k.lathe('tumbler', LATHE.tumbler, 12), '#fff', { mat: k.glass() }, .4, 0, .75).castShadow = false;
    k.Cy(g, .026, .026, .07, .4, .006, .75, '#e84a3c', { r: .2, seg: 10 });
    g.userData.seats = [[0, 0, 0]]; g.userData.lieH = .35;
  };

  /* ---------- kiosk 2x2: beach bar hut, counter at +z ---------- */
  M.kiosk = function (k, g, W, D, o) {
    var B = k.B, P = k.P, T = k.T, pine = '#a8754a', ty = 1.06;
    var deck = k.ctex('deck', 128, 128, function (g2, w, h) {
      g2.fillStyle = '#b88a5c'; g2.fillRect(0, 0, w, h);
      for (var i = 0; i < 8; i++) { g2.fillStyle = 'rgba(0,0,0,.25)'; g2.fillRect(i * 16, 0, 2, h); g2.fillStyle = 'rgba(255,255,255,.06)'; g2.fillRect(i * 16 + 4, 0, 6, h); }
    });
    B(g, 1.86, .08, 1.3, 0, 0, -.3, '#fff', { mat: k.texMat('deckM', deck, { roughness: .9 }) });
    k.mm(g, 'kioskPosts', k.wood(pine, .8), function () {
      var a = []; [[-.86, -.88], [.86, -.88], [-.86, .28], [.86, .28]].forEach(function (p) { a.push(P.cy(.055, .06, 2.3, p[0], 0, p[1], '#fff', 8)); });
      a.push(P.box(1.82, .1, .08, 0, 2.15, .28)); a.push(P.box(1.82, .1, .08, 0, 2.15, -.88));
      return a;
    });
    B(g, 1.66, 2.1, .04, 0, .08, -.9, '#fff', { mat: k.texMat('deckM', deck, { roughness: .9 }) });
    var bam = k.ctex('bamboo', 256, 64, function (g2, w, h) {
      g2.fillStyle = '#c9a463'; g2.fillRect(0, 0, w, h);
      for (var i = 0; i < 16; i++) { g2.fillStyle = 'rgba(90,60,20,.4)'; g2.fillRect(i * 16, 0, 2, h); g2.fillStyle = 'rgba(255,240,200,.25)'; g2.fillRect(i * 16 + 5, 0, 4, h); g2.fillStyle = 'rgba(90,60,20,.35)'; g2.fillRect(i * 16, (i * 23) % 40 + 10, 16, 2); }
    });
    B(g, 1.7, .98, .36, 0, .08, .16, '#fff', { mat: k.texMat('bambooM', bam, { roughness: .8 }) });
    B(g, 1.9, .06, .52, 0, 1.0, .22, '#7a5230', { mat: k.wood('#7a5230', .6) });
    /* back shelf + bottles */
    B(g, 1.3, .04, .2, 0, 1.45, -.78, pine, { mat: k.wood(pine, .8) });
    var bl = [], bc = ['#2d5a2a', '#c9d9e0', '#d9a441', '#6b3a1a', '#1c3b5e', '#e8e0c8', '#8a1e2c'];
    for (var i = 0; i < 9; i++) bl.push([-.56 + i * .14, 1.49, -.78, bc[i % bc.length], .85]);
    k.add(g, bottlesGeo(k, 'kioskBot', bl), '#fff', { mat: k.vc(.15, .1) });
    /* cooler */
    B(g, .52, .4, .34, .5, .08, -.5, '#2e86c1', { r: .4 });
    B(g, .54, .07, .36, .5, .48, -.5, '#f4f4f2', { r: .4 });
    /* chalk menu */
    var menu = signTex(k, 'kioskMenu', 96, 128, '#1f2a24', '#f4f1ea', ['MENU', 'Mojito 6', 'Beer 4', 'Coco 3', 'Fries 5'], 'Arial, sans-serif', '#a8754a');
    B(g, .44, .58, .03, -.45, 1.12, -.86, '#fff', { mat: k.texMat('kioskMenuM', menu, { roughness: .9 }) });
    /* thatched roof */
    var straw = k.ctex('straw', 128, 128, function (g2, w, h) {
      g2.fillStyle = '#c9a25a'; g2.fillRect(0, 0, w, h);
      var r = rng(9);
      for (var i = 0; i < 260; i++) { var x = r() * w, y = r() * h; g2.strokeStyle = r() < .5 ? 'rgba(90,60,20,.35)' : 'rgba(255,235,170,.35)'; g2.lineWidth = 1 + r(); g2.beginPath(); g2.moveTo(x, y); g2.lineTo(x + (r() - .5) * 3, y + 10 + r() * 14); g2.stroke(); }
      for (i = 0; i < 6; i++) { g2.fillStyle = 'rgba(80,50,20,.25)'; g2.fillRect(0, i * 22, w, 3); }
    }, 3, 2);
    var roof = new T.Mesh(new T.ConeGeometry(1.4, .95, 4, 3, false), k.dbl('#ffffff', 1, straw));
    roof.rotation.y = PI / 4; roof.position.set(0, 2.2 + .475, 0); roof.castShadow = true; roof.receiveShadow = true; g.add(roof);
    var fr = k.ctex('fringe', 128, 32, function (g2, w, h) {
      g2.clearRect(0, 0, w, h); g2.fillStyle = '#b8914c';
      g2.beginPath(); g2.moveTo(0, 0); g2.lineTo(w, 0);
      for (var x = w; x >= 0; x -= 4) g2.lineTo(x, h * (.55 + ((x * 7) % 9) / 20));
      g2.closePath(); g2.fill();
      g2.strokeStyle = 'rgba(90,60,20,.4)'; for (x = 0; x < w; x += 3) { g2.beginPath(); g2.moveTo(x, 0); g2.lineTo(x + 1, h * .8); g2.stroke(); }
    }, 4, 1);
    var fg = new T.Mesh(new T.CylinderGeometry(1.4, 1.41, .26, 4, 1, true), k.dbl('#ffffff', 1, fr, .5));
    fg.rotation.y = PI / 4; fg.position.set(0, 2.2 - .1, 0); fg.castShadow = true; g.add(fg);
    var sign = signTex(k, 'kioskSign', 256, 64, '#2b7a8c', '#fff6d8', ['BEACH BAR'], 'Arial, sans-serif', '#f2c14e');
    B(g, .9, .2, .03, 0, 1.92, .33, '#fff', { mat: k.texMat('kioskSignM', sign, { roughness: .7 }) });
    /* string lights */
    k.mm(g, 'kioskBulbs', k.emis('#fff2c0', '#ffd27a', 1.8), function () {
      var a = []; for (var j = 0; j < 9; j++) { var x = -.8 + j * .2; a.push(P.sp(.022, x, 2.12 - Math.sin(PI * j / 8) * .06, .34, '#fff', 6)); } return a;
    }).castShadow = false;
    /* drinks */
    k.mm(g, 'kioskDrinks', k.vc(.5), function () {
      return [P.sp(.06, -.3, ty + .05, .3, '#6b4a2a', 10), P.tube([-.3, ty + .08, .3], [-.27, ty + .2, .32], .005, '#e84393', 4),
        P.cy(.035, .025, .12, .3, ty, .28, '#9be7c4', 10), P.sp(.02, .3, ty + .13, .28, '#3d9a4a', 6), P.cy(.0, .07, .04, .34, ty + .17, .28, '#e84a3c', 8)];
    });
    var seats = [[-.45, .76, PI], [.45, .76, PI]];
    seats.forEach(function (s) { woodStool(k, g, s[0], s[1], '#8a5a3b'); });
    g.userData.seats = seats; g.userData.seatH = .75;
  };

  /* net texture (transparent grid) */
  function netMat(k, key, cell, col) {
    return k.tmat(key, function () {
      var t = k.ctex(key + 'T', 64, 64, function (g2, w, h) {
        g2.clearRect(0, 0, w, h); g2.strokeStyle = col || '#f4f4f4'; g2.lineWidth = 8;
        g2.strokeRect(0, 0, w, h);
      });
      t.wrapS = t.wrapT = k.T.RepeatWrapping;
      return new k.T.MeshStandardMaterial({ map: t, alphaTest: .5, side: k.T.DoubleSide, roughness: .9 });
    });
  }
  function quadGeo(T, pts, uvs, tris) {
    var geo = new T.BufferGeometry(), p = [], u = [];
    pts.forEach(function (q) { p.push(q[0], q[1], q[2]); });
    uvs.forEach(function (q) { u.push(q[0], q[1]); });
    geo.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(u, 2));
    geo.setIndex(tris); geo.computeVertexNormals(); geo.userData.cached = true; return geo;
  }

  /* ---------- bgoal 3x1: beach soccer goal, mouth at +z ---------- */
  M.bgoal = function (k, g, W, D, o) {
    var P = k.P, T = k.T, hx = 1.38, Hh = 1.75, fz = .3, bz = -.44, r = .045;
    k.mm(g, 'bgoalF', k.mat('#f7f7f5', .35), function () {
      return [P.cy(r, r, Hh, -hx, 0, fz, '#fff', 12), P.cy(r, r, Hh, hx, 0, fz, '#fff', 12), P.tube([-hx - r, Hh, fz], [hx + r, Hh, fz], r, '#fff', 12),
        P.tube([-hx, Hh, fz], [-hx, 0, bz], .02, '#fff', 6), P.tube([hx, Hh, fz], [hx, 0, bz], .02, '#fff', 6),
        P.tube([-hx, .02, bz], [hx, .02, bz], .02, '#fff', 6), P.tube([-hx, .02, fz], [-hx, .02, bz], .02, '#fff', 6), P.tube([hx, .02, fz], [hx, .02, bz], .02, '#fff', 6)];
    });
    if (!GEOS.bgoalNet) {
      var dz = fz - bz, s = 7;
      GEOS.bgoalNet = quadGeo(T,
        [[-hx, Hh, fz], [hx, Hh, fz], [hx, 0, bz], [-hx, 0, bz], [-hx, 0, fz], [hx, 0, fz]],
        [[0, Hh * s], [2 * hx * s, Hh * s], [2 * hx * s, 0], [0, 0], [dz * s, 0], [dz * s, 0]],
        [0, 1, 2, 0, 2, 3, 0, 3, 4, 1, 5, 2]);
    }
    var net = k.add(g, GEOS.bgoalNet, '#fff', { mat: netMat(k, 'netW') }); net.castShadow = true;
    k.B(g, 2.9, .006, .06, 0, 0, fz + .12, '#2e6fd0', { r: .9, sharp: true });
    k.Sp(g, .11, .7, .11, .36, '#fff', { mat: k.ballMat(), seg: 16 });
    k.mm(g, 'bgoalPads', k.mat('#f2c14e', .7), function () { return [P.cy(.065, .065, .5, -hx, 0, fz, '#fff', 12), P.cy(.065, .065, .5, hx, 0, fz, '#fff', 12)]; });
  };

  /* ---------- volley 3x1: beach volleyball net ---------- */
  M.volley = function (k, g, W, D, o) {
    var P = k.P, T = k.T, hx = 1.36, top = 2.43, bot = 1.55;
    k.mm(g, 'volPoles', k.mat('#d9dde1', .3, .6), function () {
      return [P.cy(.04, .04, 2.6, -hx, 0, 0, '#fff', 12), P.cy(.04, .04, 2.6, hx, 0, 0, '#fff', 12)];
    });
    k.mm(g, 'volPads', k.mat('#1f5fa8', .8), function () {
      return [P.cy(.07, .07, 1.5, -hx, 0, 0, '#fff', 12), P.cy(.07, .07, 1.5, hx, 0, 0, '#fff', 12)];
    });
    if (!GEOS.volNet) {
      var s = 9, w = 2 * hx - .1;
      GEOS.volNet = quadGeo(T, [[-w / 2, top, 0], [w / 2, top, 0], [w / 2, bot, 0], [-w / 2, bot, 0]], [[0, (top - bot) * s], [w * s, (top - bot) * s], [w * s, 0], [0, 0]], [0, 1, 2, 0, 2, 3]);
    }
    k.add(g, GEOS.volNet, '#fff', { mat: netMat(k, 'netK', 1, '#1b1b1f') });
    k.mm(g, 'volBands', k.mat('#f7f7f5', .6), function () {
      return [P.box(2 * hx - .08, .07, .012, 0, top - .05, 0), P.box(2 * hx - .08, .035, .012, 0, bot - .02, 0), P.box(.04, top - bot, .012, -hx + .07, bot, 0), P.box(.04, top - bot, .012, hx - .07, bot, 0)];
    });
    k.mm(g, 'volAnt', k.vc(.5), function () {
      var a = [];
      [-hx + .07, hx - .07].forEach(function (x) { for (var i = 0; i < 8; i++) a.push(P.cy(.01, .01, .1, x, bot + .3 + i * .1, 0, i % 2 ? '#f4f4f4' : '#d9342b', 6)); });
      return a;
    });
    k.mm(g, 'volRopes', k.mat('#e6dcc6', .9), function () {
      return [P.tube([-hx, 2.55, 0], [-1.48, .02, .45], .006, '#fff', 4), P.tube([-hx, 2.55, 0], [-1.48, .02, -.45], .006, '#fff', 4),
        P.tube([hx, 2.55, 0], [1.48, .02, .45], .006, '#fff', 4), P.tube([hx, 2.55, 0], [1.48, .02, -.45], .006, '#fff', 4)];
    });
    var vt = k.texMat('vball', k.ctex('vballT', 128, 64, function (g2, w, h) {
      var c = ['#f2c14e', '#fbfbf8', '#2e6fd0'];
      for (var i = 0; i < 6; i++) { g2.fillStyle = c[i % 3]; g2.fillRect(i * w / 6, 0, w / 6 + 1, h); }
      g2.strokeStyle = 'rgba(0,0,0,.25)'; g2.lineWidth = 2; g2.beginPath(); g2.moveTo(0, h / 2); g2.lineTo(w, h / 2); g2.stroke();
    }), { roughness: .5 });
    k.Sp(g, .105, .55, .105, .3, '#fff', { mat: vt, seg: 16 }).rotation.set(.6, .3, .9);
  };

  /* ---------- lifeguard 2x2: raised tower, ladder at +z ---------- */
  M.lifeguard = function (k, g, W, D, o) {
    var B = k.B, P = k.P, T = k.T, py = 1.55, RED = '#d23a2c', WH = '#f4f2ee';
    k.mm(g, 'lgLegs', k.mat(WH, .7), function () {
      var a = [];
      legs4(k, null, 1, 1, function (sx, sz) { a.push(P.tube([sx * .82, 0, sz * .82], [sx * .62, py, sz * .62], .055, '#fff', 8)); });
      a.push(P.tube([-.78, .2, -.78], [.65, py - .1, -.65], .025, '#fff', 6)); a.push(P.tube([.78, .2, -.78], [-.65, py - .1, -.65], .025, '#fff', 6));
      a.push(P.tube([-.78, .2, -.78], [-.65, py - .1, .65], .025, '#fff', 6)); a.push(P.tube([.78, .2, .78], [.65, py - .1, -.65], .025, '#fff', 6));
      return a;
    });
    B(g, 1.5, .08, 1.5, 0, py, 0, '#a8754a', { mat: k.wood('#a8754a', .8) });
    k.mm(g, 'lgWalls', k.mat(RED, .75), function () {
      return [P.box(1.2, 1.05, .05, 0, py + .08, -.48), P.box(.05, .5, .98, -.58, py + .08, 0), P.box(.05, .5, .98, .58, py + .08, 0),
        P.box(1.2, .5, .05, 0, py + .08, .48)];
    });
    k.mm(g, 'lgTrim', k.mat(WH, .6), function () {
      var a = [];
      legs4(k, null, .58, .48, function (x, z) { a.push(P.box(.07, 1.05, .07, x, py + .08, z)); });
      a.push(P.box(1.24, .05, .07, 0, py + .55, .5)); a.push(P.box(.07, .05, 1.0, -.6, py + .55, 0)); a.push(P.box(.07, .05, 1.0, .6, py + .55, 0));
      a.push(P.box(1.4, .04, .05, 0, py + .5, .72)); a.push(P.box(.04, .5, .04, -.7, py + .05, .72)); a.push(P.box(.04, .5, .04, .7, py + .05, .72));
      return a;
    });
    var roof = B(g, 1.45, .06, 1.3, 0, py + 1.15, -.02, RED, { r: .6 }); roof.rotation.x = -.1;
    B(g, 1.48, .03, 1.33, 0, py + 1.21, -.02, WH, { r: .6 }).rotation.x = -.1;
    var sg = signTex(k, 'lgSign', 256, 64, WH, RED, ['LIFEGUARD'], 'Arial, sans-serif');
    B(g, .9, .2, .01, 0, py + .22, .51, '#fff', { mat: k.texMat('lgSignM', sg, { roughness: .6 }), sharp: true });
    k.mm(g, 'lgLadder', k.mat('#a8754a', .8), function () {
      var a = [P.tube([-.22, .0, .98], [-.22, py + .06, .76], .025, '#fff', 6), P.tube([.22, .0, .98], [.22, py + .06, .76], .025, '#fff', 6)];
      for (var i = 1; i < 6; i++) { var t = i / 6; a.push(P.box(.44, .03, .06, 0, py * t, .98 - .22 * t)); }
      return a;
    });
    k.torus(g, .17, .045, .63, py + .3, .2, RED, { r: .5, seg: 16 }, 0, PI / 2, 0);
    k.mm(g, 'lgFlag', k.vc(.6), function () {
      return [P.cy(.015, .015, .9, .65, py + 1.1, -.55, '#d9dde1', 6), P.box(.004, .26, .38, .65, py + 1.7, -.36, RED), P.box(.006, .09, .38, .65, py + 1.79, -.36, '#f2c14e')];
    });
    k.Cy(g, .02, .02, .14, -.3, py + .08, -.3, '#1a1a1a', { r: .3, seg: 8 }).rotation.z = 1.2;
  };

  /* ---------- towel 1x2: beach towel with bag & sunglasses ---------- */
  M.towel = function (k, g, W, D, o) {
    var B = k.B, P = k.P, col = o.col || '#e2483d';
    var tw = k.texMat('towelM' + col, stripeTex(k, 'towel' + col, col, '#fbf7ee', 7, 64, 128), { roughness: 1 });
    var t = B(g, .78, .012, 1.68, 0, 0, 0, '#fff', { mat: tw, rd: .004 }); t.rotation.y = .04;
    B(g, .74, .03, .22, -.01, .01, -.74, col, { r: 1, rd: .012 });
    k.mm(g, 'towelBag', k.mat('#d8b878', .95), function () {
      return [P.rb(.36, .3, .14, .03, .23, 0, -.62, '#fff', [0, .2, -.06]), P.tor(.08, .01, .23, .3, -.62, '#fff', [0, .2, 0], PI)];
    });
    B(g, .2, .04, .02, .2, .22, -.53, '#2e6fd0', { r: .8 }).rotation.y = .2;
    k.mm(g, 'shades', k.vc(.25, .3), function () {
      return [P.cy(.03, .03, .008, -.05, .015, .1, '#141414', 12), P.cy(.03, .03, .008, .03, .015, .1, '#141414', 12),
        P.box(.03, .006, .006, -.01, .018, .1, '#7a4a22'), P.box(.004, .006, .12, -.08, .015, .05, '#7a4a22'), P.box(.004, .006, .12, .06, .015, .05, '#7a4a22')];
    }).rotation.y = .3;
    k.mm(g, 'sunhat', k.mat('#e8d39a', .95), function () {
      return [P.cy(.17, .17, .012, 0, 0, 0, '#fff', 20), P.cy(.08, .09, .08, 0, .012, 0, '#fff', 14)];
    }).position.set(.2, .012, .55);
    k.Cy(g, .092, .092, .02, .2, .06, .55, '#1f3a6b', { r: .8, seg: 14 });
    k.Cy(g, .03, .03, .16, -.22, .012, .45, '#f39c12', { r: .4, seg: 10 }).rotation.set(PI / 2, 0, .4);
    var bk = B(g, .14, .025, .2, -.18, .012, .1, '#2a7f8f', { r: .8 }); bk.rotation.y = -.25;
    k.mm(g, 'flipflops', k.vc(.8), function () {
      return [P.rb(.09, .02, .24, .008, .25, 0, .8, '#3a86ff', [0, .15, 0]), P.rb(.09, .02, .24, .008, .37, 0, .78, '#3a86ff', [0, -.1, 0]),
        P.tor(.035, .006, .26, .02, .76, '#f4f4f4', [0, .15, 0], PI), P.tor(.035, .006, .37, .02, .74, '#f4f4f4', [0, -.1, 0], PI)];
    });
  };

  /* ---------- sandcastle 1x1 ---------- */
  M.sandcastle = function (k, g, W, D, o) {
    var P = k.P;
    var sm = k.tmat('sandcastleM', function () {
      var t = k.ctex('sandgrain', 64, 64, function (g2, w, h) {
        g2.fillStyle = '#e0c48c'; g2.fillRect(0, 0, w, h); var r = rng(3);
        for (var i = 0; i < 500; i++) { g2.fillStyle = r() < .5 ? 'rgba(120,90,40,.25)' : 'rgba(255,250,230,.3)'; g2.fillRect(r() * w, r() * h, 1.5, 1.5); }
      }, 2, 2);
      return new k.T.MeshStandardMaterial({ map: t, roughness: 1 });
    });
    k.mm(g, 'castle', sm, function () {
      var a = [P.cy(.34, .4, .07, 0, 0, -.04, '#fff', 20), P.box(.32, .2, .32, 0, .07, -.04)];
      legs4(k, null, .17, .17, function (x, z) {
        a.push(P.cy(.07, .085, .28, x, .07, z - .04, '#fff', 12));
        for (var i = 0; i < 4; i++) { var an = i * PI / 2; a.push(P.box(.035, .04, .035, x + Math.cos(an) * .055, .35, z - .04 + Math.sin(an) * .055)); }
      });
      a.push(P.cy(.09, .11, .36, 0, .27, -.04, '#fff', 12)); a.push(P.cy(.0, .1, .12, 0, .63, -.04, '#fff', 12));
      return a;
    });
    k.mm(g, 'castleFlag', k.vc(.7), function () {
      return [P.cy(.005, .005, .2, 0, .72, -.04, '#7a5230', 4), P.box(.004, .06, .09, 0, .85, .005, '#e2483d'),
        P.sp(.02, .14, .08, .14, '#f7e8e0', 6, [1, .4, 1]), P.sp(.018, -.16, .08, .13, '#f2b8b0', 6, [1, .4, 1]), P.sp(.015, .03, .08, .15, '#fbfbf8', 6, [1, .4, 1])];
    });
    var bk = k.add(g, k.lathe('bucket', LATHE.bucket, 16), '#e84a3c', { r: .45 }, .3, 0, .3);
    k.torus(g, .1, .006, .3, .17, .3, '#f2c14e', { r: .5, seg: 12 }, 0, .4, 0, PI);
    bk.material = k.tmat('bucketM', function () { var m = new k.T.MeshStandardMaterial({ color: '#e84a3c', roughness: .45, side: k.T.DoubleSide }); return m; });
    k.mm(g, 'spade', k.vc(.5), function () {
      return [P.tube([-.32, .02, .1], [-.18, .1, .38], .012, '#2e6fd0', 6), P.box(.1, .012, .13, -.35, .006, .03, '#f2c14e', [0, .47, 0]), P.box(.08, .02, .02, -.18, .09, .39, '#2e6fd0', [0, .47, 0])];
    });
  };

  /* jittered smooth rock geometry */
  function rockGeo(k, seed) {
    var key = 'rock' + seed, T = k.T;
    if (GEOS[key]) return GEOS[key];
    var geo = new T.SphereGeometry(1, 12, 9), p = geo.attributes.position, v = new T.Vector3();
    for (var i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      var n = 1 + .12 * Math.sin(v.x * 3.1 + seed) * Math.cos(v.z * 2.7 + seed * 1.7) + .08 * Math.sin(v.y * 4.3 + seed * .7);
      if (v.y < -.3) n *= .9;
      p.setXYZ(i, v.x * n, v.y * n, v.z * n);
    }
    geo.computeVertexNormals(); geo.userData.cached = true; GEOS[key] = geo; return geo;
  }

  /* ---------- rocks 2x1 ---------- */
  M.rocks = function (k, g, W, D, o) {
    var P = k.P, defs = [[-.4, -.08, .44, .4, .34, '#58544e', .3], [.14, -.14, .34, .3, .28, '#625d56', 1.2], [.52, .12, .28, .2, .24, '#4a4743', 2.1],
      [-.02, .24, .19, .14, .16, '#6e6960', .8], [-.78, .22, .15, .12, .14, '#43403c', 2.6], [.76, -.2, .16, .14, .15, '#58544e', 1.9]];
    defs.forEach(function (d, i) {
      var m = k.add(g, rockGeo(k, i + 1), d[5], { r: .55 }, d[0], d[3] * .82, d[1]);
      m.scale.set(d[2], d[3], d[4]); m.rotation.y = d[6];
    });
    k.Cy(g, .88, .92, .03, 0, 0, 0, k.sh(SAND, .78), { r: 1, seg: 18 }).scale.set(1.05, 1, .5);
    k.mm(g, 'starfish', k.mat('#e8743b', .7), function () {
      var a = [];
      for (var i = 0; i < 5; i++) { var an = i * PI * 2 / 5; a.push(P.tube([0, .012, 0], [Math.cos(an) * .07, .012, Math.sin(an) * .07], .016, '#fff', 5, .005)); }
      return a;
    }).position.set(.35, .02, .33);
    k.mm(g, 'shells', k.mat('#f5e6da', .5), function () {
      return [P.sp(.025, -.4, .02, .38, '#fff', 8, [1, .45, .8]), P.sp(.02, .65, .02, .36, '#fff', 8, [1, .45, .8]), P.sp(.018, -.75, .02, -.3, '#fff', 8, [1, .45, .8])];
    });
  };

  /* ---------- kayak 1x2 ---------- */
  M.kayak = function (k, g, W, D, o) {
    var P = k.P, col = o.col || '#f28c1a';
    var h = k.Sp(g, 1, 0, .11, 0, col, { r: .35, seg: 20 }); h.scale.set(.3, .17, .94);
    k.B(g, .06, .01, 1.0, 0, .272, -.05, k.sh(col, .7), { r: .4, sharp: true }).scale.set(1, 1, 1);
    var rim = k.torus(g, .2, .022, 0, .27, -.02, '#1d1d20', { r: .5, seg: 20 }, PI / 2, 0, 0); rim.scale.set(.85, 1.6, 1);
    var hole = k.Cy(g, .2, .2, .01, 0, .262, -.02, '#141416', { r: .9, seg: 20 }); hole.scale.set(.82, 1, 1.55);
    k.B(g, .26, .14, .04, 0, .22, -.26, '#2b2b30', { r: .8 }).rotation.x = -.3;
    k.mm(g, 'kayakDeck', k.vc(.6), function () {
      return [P.box(.4, .008, .012, 0, .255, .48, '#1d1d20', [0, .5, 0]), P.box(.4, .008, .012, 0, .25, .58, '#1d1d20', [0, -.5, 0]),
        P.box(.05, .02, .05, 0, .17, .93, '#1d1d20'), P.box(.05, .02, .05, 0, .17, -.93, '#1d1d20')];
    });
    k.mm(g, 'paddle', k.vc(.4, .2), function () {
      var a = P.tube([.42, .04, -.78], [.36, .04, .78], .014, '#2b2b30', 8);
      return [a, P.rb(.1, .012, .26, .006, .425, .03, -.82, '#f2c14e', [0, -.04, 0]), P.rb(.1, .012, .26, .006, .355, .03, .82, '#f2c14e', [.0, -.04, 0])];
    });
  };

  /* ================= PARENTS' HOUSE ================= */

  /* ---------- dtable6 2x3: family dining table for six ---------- */
  M.dtable6 = function (k, g, W, D, o) {
    var P = k.P, wood = '#7a4a2a', pad = o.col || '#a0453a', ty = .78;
    k.mm(g, 'dt6legs', k.wood(wood, .5), function () {
      var lg = k.lathe('tleg', LATHE.tleg, 10), a = [];
      legs4(k, null, .44, .88, function (x, z) { a.push(P.geo(lg, x, 0, z)); });
      return a;
    });
    var cloth = k.ctex('gingham', 128, 128, function (g2, w, h) {
      g2.fillStyle = '#fbf7ee'; g2.fillRect(0, 0, w, h);
      g2.fillStyle = 'rgba(178,48,40,.45)';
      for (var i = 0; i < 8; i++) { g2.fillRect(i * 16, 0, 8, h); g2.fillRect(0, i * 16, w, 8); }
    }, 4, 6);
    k.B(g, 1.08, .1, 1.98, 0, .68, 0, '#fff', { mat: k.texMat('ginghamM', cloth, { roughness: .95 }), rd: .03 });
    var seats = [[-.7, -.5, PI / 2], [-.7, .5, PI / 2], [.7, -.5, -PI / 2], [.7, .5, -PI / 2], [0, -1.24, 0], [0, 1.24, PI]];
    seats.forEach(function (s) { addChair(k, g, s[0], s[1], s[2], 'farm', '#6b4430', pad); });
    k.mm(g, 'dt6plates', k.vc(.35), function () {
      var plate = k.lathe('plate', LATHE.plate, 18), bowl = k.lathe('bowl', LATHE.bowl, 14), a = [];
      seats.forEach(function (s) {
        var f = [Math.sin(s[2]), Math.cos(s[2])], dd = s[1] === 0 || Math.abs(s[1]) > 1 ? .5 : .42, px = s[0] + f[0] * dd, pz = s[1] + f[1] * dd;
        a.push(P.geo(plate, px, ty, pz, '#fbfaf6'));
        a.push(P.geo(bowl, px, ty + .012, pz, '#f2efe6', null, [.6, .6, .6]));
        a.push(P.cy(.06, .06, .004, px, ty + .045, pz, '#d9822b', 12));
      });
      return a;
    });
    var gl = k.mm(g, 'dt6glass', k.glass(), function () {
      var t = k.lathe('tumbler', LATHE.tumbler, 12);
      return seats.map(function (s) { var f = [Math.sin(s[2]), Math.cos(s[2])], r = [-Math.cos(s[2]), Math.sin(s[2])]; return P.geo(t, s[0] + f[0] * .62 + r[0] * .15, ty, s[1] + f[1] * .62 + r[1] * .15); });
    }); gl.castShadow = false;
    k.mm(g, 'dt6cut', k.mat('#c9ced4', .25, .8), function () {
      var a = [];
      seats.forEach(function (s) {
        var f = [Math.sin(s[2]), Math.cos(s[2])], r = [-Math.cos(s[2]), Math.sin(s[2])], dd = Math.abs(s[1]) > 1 ? .5 : .42, px = s[0] + f[0] * dd, pz = s[1] + f[1] * dd;
        a.push(P.box(.018, .006, .19, px - r[0] * .17, ty, pz - r[1] * .17, '#fff', [0, s[2], 0]));
        a.push(P.box(.016, .006, .19, px + r[0] * .17, ty, pz + r[1] * .17, '#fff', [0, s[2], 0]));
      });
      return a;
    });
    k.mm(g, 'soupPot', k.vc(.3, .1), function () {
      return [P.cy(.14, .13, .17, 0, 0, 0, '#c0392b', 18), P.cy(.145, .145, .02, 0, .17, 0, '#a93226', 18), P.sp(.025, 0, .2, 0, '#1a1a1a', 8),
        P.box(.06, .025, .03, .16, .12, 0, '#1a1a1a'), P.box(.06, .025, .03, -.16, .12, 0, '#1a1a1a'), P.cy(.01, .01, .2, .08, .17, .04, '#c9ced4', 6, [0, 0, -.5])];
    }).position.set(0, ty, -.08);
    var stm = k.tmat('steam', function () { return new k.T.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: .32, roughness: 1, depthWrite: false }); });
    k.mm(g, 'potSteam', stm, function () { return [P.sp(.05, .03, .3, 0, '#fff', 8), P.sp(.04, -.02, .4, .01, '#fff', 8)]; }).position.set(0, ty, -.08);
    k.mm(g, 'bread', k.vc(.8), function () {
      return [P.box(.34, .025, .2, 0, 0, 0, '#b07a46'), P.sp(.1, -.03, .07, 0, '#d39a4a', 12, [1.3, .6, .75]), P.box(.02, .1, .12, .14, .025, 0, '#e8c98a', [0, 0, .3]), P.box(.02, .1, .12, .1, .025, 0, '#e8c98a', [0, 0, .2])];
    }).position.set(-.1, ty, .5);
    k.mm(g, 'salad', k.vc(.6), function () {
      var bowl = k.lathe('bowl', LATHE.bowl, 14), a = [P.geo(bowl, 0, 0, 0, '#9a6a42', null, [1.1, 1.1, 1.1])], r = rng(4);
      for (var i = 0; i < 9; i++) { var an = i * 2.3, rr = .02 + r() * .06; a.push(P.sp(.04, Math.cos(an) * rr, .08, Math.sin(an) * rr, i % 4 === 3 ? '#d9342b' : (i % 2 ? '#5fa83a' : '#7fc24a'), 7, [1, .5, 1])); }
      return a;
    }).position.set(.12, ty, -.62);
    k.add(g, k.lathe('jug', [[0, 0], [.06, 0], [.065, .14], [.05, .2], [.055, .22], [0, .22]], 14), '#fff', { mat: k.glass() }, .2, ty, .2).castShadow = false;
    g.userData.seats = seats; g.userData.seatH = .45;
  };

  function porcelainMat(k) {
    return k.tmat('porcelain', function () {
      var t = k.ctex('porcelainT', 128, 128, function (g2, w, h) {
        g2.fillStyle = '#fbfaf6'; g2.fillRect(0, 0, w, h);
        g2.fillStyle = '#2a5aa8'; g2.fillRect(0, h * .1, w, h * .06); g2.fillRect(0, h * .7, w, h * .05);
        for (var i = 0; i < 8; i++) { g2.beginPath(); g2.arc(i * 16 + 8, h * .4, 5, 0, 7); g2.fill(); }
      });
      return new k.T.MeshStandardMaterial({ map: t, roughness: .25 });
    });
  }
  function photoTex(k, i) {
    return k.ctex('famphoto' + i, 96, 96, function (g2, w, h) {
      var bgs = ['#d9c49a', '#9cc7e3', '#7ec8e3', '#c9b48a', '#a8d0a0', '#e8d2b8'];
      g2.fillStyle = bgs[i % 6]; g2.fillRect(0, 0, w, h);
      if (i === 2 || i === 4) { g2.fillStyle = '#4c9a3a'; g2.fillRect(0, h * .62, w, h); }
      var figs = [[2, 0], [1, 1], [1, 2], [4, 3], [3, 4], [2, 5]][i % 6][0], kid = i === 1 || i === 2;
      for (var f = 0; f < figs; f++) {
        var x = w * (f + 1) / (figs + 1), s = kid && f === 0 ? .7 : 1, sk = ['#f1c7a3', '#d9a27a', '#8d5a3a'][(f + i) % 3];
        g2.fillStyle = i === 2 ? '#c8102e' : ['#2e4a7a', '#7a2e3a', '#3a5a3a', '#5a4a6a', '#f4f4f4'][(f + i) % 5];
        g2.fillRect(x - 11 * s, h * (.95 - .45 * s), 22 * s, h * .45 * s);
        g2.fillStyle = sk; g2.beginPath(); g2.arc(x, h * (.95 - .45 * s) - 9 * s, 9 * s, 0, 7); g2.fill();
        g2.fillStyle = ['#3a2a1a', '#7a5a3a', '#c9a24a', '#bbbbbb'][(f * 3 + i) % 4]; g2.fillRect(x - 9 * s, h * (.95 - .45 * s) - 19 * s, 18 * s, 6 * s);
      }
      if (i === 2) { g2.fillStyle = '#fff'; g2.beginPath(); g2.arc(w * .75, h * .88, 7, 0, 7); g2.fill(); }
      if (i === 0 || i === 3) { g2.fillStyle = 'rgba(120,80,30,.25)'; g2.fillRect(0, 0, w, h); }
    });
  }

  /* ---------- cabinet 2x1: vitrine with porcelain plates + family photo ---------- */
  M.cabinet = function (k, g, W, D, o) {
    var B = k.B, P = k.P, hz = D / 2, wood = o.col || '#5a3422', cz = -hz + .24, cw = 1.6, wm = k.wood(wood, .45);
    k.mm(g, 'cabFeet', wm, function () { var a = []; legs4(k, null, .74, .17, function (x, z) { a.push(P.cy(.03, .04, .1, x, 0, cz + z, '#fff', 8)); }); return a; });
    B(g, cw, .78, .44, 0, .1, cz, wood, { mat: wm });
    k.mm(g, 'cabDoors', k.wood(k.sh(wood, 1.2), .45), function () {
      return [P.box(cw / 2 - .06, .64, .02, -cw / 4, .17, cz + .225), P.box(cw / 2 - .06, .64, .02, cw / 4, .17, cz + .225)];
    });
    k.mm(g, 'cabKnobs', k.mat(BRS, .3, .7), function () { return [P.sp(.018, -.05, .55, cz + .245, '#fff', 8), P.sp(.018, .05, .55, cz + .245, '#fff', 8)]; });
    B(g, cw + .06, .04, .48, 0, .88, cz + .01, wood, { mat: wm });
    k.mm(g, 'cabUpper', wm, function () {
      return [P.box(.05, .95, .36, -cw / 2 + .05, .92, cz - .03), P.box(.05, .95, .36, cw / 2 - .05, .92, cz - .03),
        P.box(cw, .12, .4, 0, 1.87, cz - .02), P.box(cw + .08, .04, .44, 0, 1.99, cz - .02), P.box(.04, .95, .03, 0, .92, cz + .14)];
    });
    B(g, cw - .1, .95, .02, 0, .92, cz - .2, '#e8dcc6', { r: .9 });
    k.mm(g, 'cabShelves', k.glass(), function () { return [P.box(cw - .1, .015, .3, 0, 1.22, cz - .04), P.box(cw - .1, .015, .3, 0, 1.53, cz - .04)]; }).castShadow = false;
    var gp = k.mm(g, 'cabPanes', k.glass(), function () { return [P.box(cw / 2 - .1, .92, .01, -cw / 4 + .01, .93, cz + .15), P.box(cw / 2 - .1, .92, .01, cw / 4 - .01, .93, cz + .15)]; });
    gp.castShadow = false; gp.renderOrder = 3;
    k.mm(g, 'cabPlates', porcelainMat(k), function () {
      var plate = k.lathe('plate', LATHE.plate, 18), a = [];
      [[-.5, .93], [-.18, .93], [.18, .93], [.5, .93], [-.35, 1.235], [.35, 1.235], [0, 1.545]].forEach(function (p, i) {
        var sc = i === 6 ? 1.2 : 1; a.push(P.geo(plate, p[0], p[1] + .13 * sc, cz - .12, '#fff', [PI / 2 - .25, 0, 0], [sc, sc, sc]));
      });
      var cup = k.lathe('teacup', [[0, 0], [.025, 0], [.03, .01], [.04, .05], [.037, .05], [.026, .012], [0, .012]], 12);
      [-.1, .1, -.55, .55].forEach(function (x) { a.push(P.geo(cup, x, 1.235, cz + .02)); });
      a.push(P.geo(k.lathe('teapot', [[0, 0], [.05, 0], [.075, .04], [.07, .1], [.04, .13], [.02, .14], [.025, .16], [0, .17]], 14), -.05, 1.545, cz + .02));
      return a;
    });
    /* doily + photo on top */
    k.Cy(g, .2, .2, .004, .3, 2.03, cz, '#fbfaf4', { r: .95, seg: 18 });
    var fr = B(g, .3, .24, .025, .3, 2.034, cz, '#c9a24a', GOLDM()); fr.rotation.x = -.15;
    var ph = B(g, .25, .19, .006, .3, 2.06, cz + .016, '#fff', { mat: k.texMat('famphotoM3', photoTex(k, 3), { roughness: .5 }), sharp: true }); ph.rotation.x = -.15;
    k.mm(g, 'cabClock', k.vc(.4, .2), function () { return [P.rb(.2, .2, .08, .03, 0, 0, 0, '#3b2416'), P.cy(.06, .06, .01, 0, .11, .04, '#f4f1ea', 16, [PI / 2, 0, 0])]; }).position.set(-.4, 2.03, cz);
  };
  function GOLDM() { return { r: .3, m: .65 }; }

  /* ---------- familywall 2x1: framed photo cluster flush against the back wall (front +z) ---------- */
  M.familywall = function (k, g, W, D, o) {
    var P = k.P, hz = D / 2, z0 = -hz + .005, cy = 1.4;
    var fr = [[0, cy + .05, .52, .42, 0], [-.55, cy + .2, .3, .38, 1], [-.56, cy - .3, .34, .26, 2], [.53, cy + .27, .36, .28, 3], [.5, cy - .22, .28, .36, 4], [-.05, cy - .42, .3, .22, 5]];
    k.mm(g, 'fwFrames', k.vc(.45, .3), function () {
      return fr.map(function (f, i) { return P.box(f[2], f[3], .03, f[0], f[1] - f[3] / 2, z0 + .015, i % 3 === 1 ? '#c9a24a' : (i % 3 === 2 ? '#2b1d16' : '#6b4430')); });
    });
    k.mm(g, 'fwMats', k.mat('#f4efe4', .9), function () {
      return fr.map(function (f) { return P.box(f[2] - .05, f[3] - .05, .005, f[0], f[1] - (f[3] - .05) / 2, z0 + .031); });
    });
    fr.forEach(function (f, i) {
      k.B(g, f[2] - .11, f[3] - .11, .004, f[0], f[1] - (f[3] - .11) / 2, z0 + .036, '#fff', { mat: k.texMat('famphotoM' + i, photoTex(k, i), { roughness: .45 }), sharp: true }).castShadow = false;
    });
  };

  /* ---------- oldtv 1x1: CRT on a small stand ---------- */
  M.oldtv = function (k, g, W, D, o) {
    var B = k.B, P = k.P, wood = '#6b4430', tz = -.08, sy = .5;
    k.mm(g, 'tvStandLegs', k.wood(wood, .5), function () {
      var a = []; legs4(k, null, .3, .18, function (x, z) { a.push(P.tube([x * 1.05, 0, tz + z * 1.05], [x * .92, .46, tz + z * .92], .018, '#fff', 6)); }); return a;
    });
    B(g, .74, .04, .46, 0, .46, tz, wood, { mat: k.wood(wood, .45) });
    B(g, .62, .02, .38, 0, .16, tz, wood, { mat: k.wood(wood, .45) });
    B(g, .4, .08, .28, 0, .18, tz, '#1d1d20', { r: .4 });
    B(g, .08, .02, .004, .1, .21, tz + .141, '#000', { mat: k.emis('#000', '#3fe07a', 1.4), sharp: true });
    B(g, .6, .48, .42, 0, sy, tz - .02, '#5a3a24', { mat: k.wood('#5a3a24', .4) });
    B(g, .44, .34, .12, 0, sy + .07, tz - .26, '#2b2b2e', { r: .5 });
    B(g, .62, .5, .03, 0, sy - .01, tz + .2, '#8d8a84', { r: .45 });
    var scr = k.tmat('crtScreen', function () {
      var t = k.ctex('crtT', 128, 96, function (g2, w, h) {
        g2.fillStyle = '#3f8f3a'; g2.fillRect(0, 0, w, h);
        g2.fillStyle = '#5aaa4a'; for (var i = 0; i < 6; i += 2) g2.fillRect(i * w / 6, 0, w / 6, h);
        g2.strokeStyle = 'rgba(255,255,255,.7)'; g2.lineWidth = 2; g2.beginPath(); g2.moveTo(w / 2, 0); g2.lineTo(w / 2, h); g2.stroke(); g2.beginPath(); g2.arc(w / 2, h / 2, 14, 0, 7); g2.stroke();
        var pl = [[30, 30, '#c8102e'], [50, 60, '#c8102e'], [80, 40, '#f4f4f4'], [96, 70, '#f4f4f4'], [64, 50, '#c8102e']];
        pl.forEach(function (p) { g2.fillStyle = p[2]; g2.fillRect(p[0], p[1], 4, 8); });
        g2.fillStyle = '#fff'; g2.fillRect(70, 56, 3, 3);
        g2.fillStyle = 'rgba(0,0,30,.75)'; g2.fillRect(4, 4, 46, 12); g2.fillStyle = '#fff'; g2.font = '700 10px Arial'; g2.fillText('1 - 0', 12, 14);
        g2.fillStyle = 'rgba(0,0,0,.18)'; for (i = 0; i < h; i += 3) g2.fillRect(0, i, w, 1);
      });
      return new k.T.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: '#ffffff', emissiveIntensity: .75, roughness: .15 });
    });
    B(g, .42, .34, .03, -.06, sy + .06, tz + .21, '#000', { mat: scr, rd: .03 });
    var grille = k.ctex('tvgrille', 32, 64, function (g2, w, h) { g2.fillStyle = '#6d6a64'; g2.fillRect(0, 0, w, h); g2.fillStyle = '#3a3835'; for (var i = 0; i < 12; i++) g2.fillRect(0, i * 5 + 2, w, 2); });
    B(g, .08, .16, .005, .22, sy + .06, tz + .217, '#fff', { mat: k.texMat('tvgrilleM', grille, { roughness: .8 }), sharp: true });
    k.mm(g, 'tvKnobs', k.mat('#1d1d20', .4), function () {
      return [P.cy(.025, .025, .025, .22, sy + .37, tz + .22, '#fff', 12, [PI / 2, 0, 0]), P.cy(.02, .02, .025, .22, sy + .29, tz + .22, '#fff', 12, [PI / 2, 0, 0])];
    });
    k.mm(g, 'tvAnt', k.mat('#c9ced4', .3, .8), function () {
      return [P.sp(.05, .0, sy + .48, tz - .05, '#fff', 10, [1, .6, 1]), P.tube([0, sy + .5, tz - .05], [-.22, sy + .9, tz - .1], .005, '#fff', 4), P.tube([0, sy + .5, tz - .05], [.2, sy + .88, tz - .02], .005, '#fff', 4)];
    });
    k.Cy(g, .14, .14, .004, -.16, sy + .48, tz, '#fbfaf4', { r: .95, seg: 16 });
    k.add(g, k.lathe('vase', LATHE.vase, 12), '#2a5aa8', { r: .25 }, -.18, sy + .484, tz).scale.set(.8, .8, .8);
  };

  /* ---------- radio 1x1: side table + vintage radio + doily ---------- */
  M.radio = function (k, g, W, D, o) {
    var B = k.B, P = k.P, wood = '#6b4430', ty = .62;
    k.mm(g, 'radioTable', k.wood(wood, .45), function () {
      var a = [P.cy(.3, .3, .035, 0, ty - .035, 0, '#fff', 20), P.cy(.035, .045, ty - .12, 0, .08, 0, '#fff', 10), P.cy(.06, .04, .06, 0, ty - .1, 0, '#fff', 10)];
      for (var i = 0; i < 3; i++) { var an = i * PI * 2 / 3 + .5; a.push(P.tube([0, .12, 0], [Math.cos(an) * .26, .01, Math.sin(an) * .26], .022, '#fff', 6, .03)); }
      return a;
    });
    var lace = k.tmat('doilyM', function () {
      var t = k.ctex('doilyT', 128, 128, function (g2, w, h) {
        g2.clearRect(0, 0, w, h); g2.fillStyle = '#fbfaf4'; g2.beginPath(); g2.arc(w / 2, h / 2, w / 2 - 2, 0, 7); g2.fill();
        g2.globalCompositeOperation = 'destination-out';
        for (var r = 0; r < 4; r++) for (var i = 0; i < 12 + r * 6; i++) { var an = i * PI * 2 / (12 + r * 6); g2.beginPath(); g2.arc(w / 2 + Math.cos(an) * (16 + r * 12), h / 2 + Math.sin(an) * (16 + r * 12), 2.2 + r * .5, 0, 7); g2.fill(); }
        for (i = 0; i < 24; i++) { an = i * PI * 2 / 24; g2.beginPath(); g2.arc(w / 2 + Math.cos(an) * (w / 2 + 1), h / 2 + Math.sin(an) * (w / 2 + 1), 4, 0, 7); g2.fill(); }
      });
      return new k.T.MeshStandardMaterial({ map: t, alphaTest: .5, roughness: .95 });
    });
    k.Cy(g, .26, .26, .003, 0, ty, 0, '#fff', { mat: lace, seg: 20 });
    var rz = -.03, rb = ty + .003;
    B(g, .44, .27, .2, 0, rb, rz, '#7a4526', { mat: k.wood('#7a4526', .35), rd: .06 });
    var gr = k.ctex('radioGrille', 128, 64, function (g2, w, h) {
      g2.fillStyle = '#d8c7a2'; g2.fillRect(0, 0, w, h); g2.strokeStyle = 'rgba(90,60,30,.35)';
      for (var i = 0; i < w; i += 3) { g2.beginPath(); g2.moveTo(i, 0); g2.lineTo(i, h); g2.stroke(); }
      g2.fillStyle = '#5a3420'; for (i = 0; i < 5; i++) g2.fillRect(8 + i * 26, 0, 6, h);
    });
    B(g, .24, .17, .006, -.07, rb + .05, rz + .1, '#fff', { mat: k.texMat('radioGrilleM', gr, { roughness: .9 }), sharp: true });
    B(g, .1, .05, .006, .13, rb + .16, rz + .1, '#000', { mat: k.emis('#3a2a10', '#ffb347', 1.1), sharp: true });
    B(g, .004, .045, .008, .12, rb + .162, rz + .102, '#c0392b', { sharp: true });
    k.mm(g, 'radioKnobs', k.vc(.35, .3), function () {
      return [P.cy(.022, .022, .03, .1, rb + .08, rz + .11, '#e8dcc0', 12, [PI / 2, 0, 0]), P.cy(.022, .022, .03, .16, rb + .08, rz + .11, '#e8dcc0', 12, [PI / 2, 0, 0]),
        P.box(.3, .015, .015, 0, rb + .27, rz, '#c9a24a'), P.box(.015, .05, .015, -.15, rb + .23, rz, '#c9a24a'), P.box(.015, .05, .015, .15, rb + .23, rz, '#c9a24a')];
    });
    var gl = k.mm(g, 'readGlasses', k.vc(.3, .4), function () {
      return [P.tor(.025, .004, -.03, .006, 0, '#c9a24a', [PI / 2, 0, 0]), P.tor(.025, .004, .03, .006, 0, '#c9a24a', [PI / 2, 0, 0]), P.box(.01, .004, .004, 0, .004, 0, '#c9a24a')];
    }); gl.position.set(-.12, ty, .18); gl.rotation.y = .5;
    k.Cy(g, .035, .032, .07, .17, ty, .17, '#f4f1ea', { r: .35, seg: 12 });
    k.Cy(g, .03, .03, .004, .17, ty + .06, .17, '#5a3a1a', { r: .2, seg: 12 });
  };

  /* ---------- coatrack 1x1 ---------- */
  M.coatrack = function (k, g, W, D, o) {
    var P = k.P, wood = '#5a3422', top = 1.78;
    k.mm(g, 'crFrame', k.wood(wood, .45), function () {
      var a = [P.cy(.022, .03, top, 0, 0, 0, '#fff', 10), P.sp(.04, 0, top + .03, 0, '#fff', 10)];
      for (var i = 0; i < 4; i++) { var an = i * PI / 2 + PI / 4; a.push(P.tube([0, .2, 0], [Math.cos(an) * .3, .015, Math.sin(an) * .3], .02, '#fff', 6, .025)); }
      for (i = 0; i < 6; i++) { an = i * PI / 3; a.push(P.tube([Math.cos(an) * .02, top - .15, Math.sin(an) * .02], [Math.cos(an) * .13, top - .02, Math.sin(an) * .13], .011, '#fff', 6)); }
      return a;
    });
    k.mm(g, 'coat1', k.vc(.92), function () {
      return [P.rb(.36, .95, .16, .07, -.17, .62, .03, '#b59a6a', [0, 0, .04]), P.sp(.09, -.25, 1.54, .03, '#b59a6a', 10, [1, .8, 1]), P.sp(.09, -.09, 1.56, .03, '#b59a6a', 10, [1, .8, 1]),
        P.box(.04, .7, .17, -.33, .8, .03, '#a88d5e'), P.box(.12, .08, .12, -.13, 1.55, .08, '#a88d5e', [.3, 0, 0]), P.box(.26, .03, .17, -.17, 1.0, .03, '#7a5a3a')];
    });
    k.mm(g, 'coat2', k.vc(.92), function () {
      return [P.rb(.32, .7, .15, .07, .14, .88, -.08, '#2a3550', [0, 0, -.05]), P.sp(.085, .21, 1.56, -.08, '#2a3550', 10, [1, .8, 1]), P.sp(.085, .07, 1.58, -.08, '#2a3550', 10, [1, .8, 1]),
        P.box(.06, .82, .05, .03, .72, .01, '#b0303a'), P.box(.06, .7, .05, .09, .78, .02, '#b0303a')];
    });
    k.mm(g, 'crHat', k.vc(.8), function () {
      return [P.cy(.15, .15, .012, 0, 0, 0, '#3b2f2a', 18), P.cy(.08, .095, .11, 0, .012, 0, '#3b2f2a', 16), P.cy(.096, .096, .025, 0, .015, 0, '#8a1e2c', 16)];
    }).position.set(.02, top + .045, 0);
    k.mm(g, 'crUmb', k.vc(.6), function () {
      return [P.tube([.3, .02, .25], [.12, .95, .12], .045, '#1f3a6b', 8, .012), P.tor(.03, .007, .1, .97, .12, '#5a3422', [0, .8, 0], PI)];
    });
    k.mm(g, 'crShoes', k.vc(.5, .1), function () {
      return [P.rb(.1, .07, .26, .035, -.26, 0, .32, '#3a2418', [0, .2, 0]), P.rb(.1, .07, .26, .035, -.12, 0, .34, '#3a2418', [0, .1, 0])];
    });
  };

  /* ---------- kidtrophies 1x1: shelf with the player's childhood trophies ---------- */
  M.kidtrophies = function (k, g, W, D, o) {
    var B = k.B, P = k.P, hz = D / 2, wood = o.col || '#b07a4a', cz = -hz + .17, sw = .84, sys = [.06, .48, .88];
    k.mm(g, 'ktCase', k.wood(wood, .55), function () {
      return [P.box(.04, 1.2, .3, -sw / 2 + .02, 0, cz), P.box(.04, 1.2, .3, sw / 2 - .02, 0, cz), P.box(sw, .04, .32, 0, 1.2, cz + .01),
        P.box(sw - .08, .06, .3, 0, 0, cz), P.box(sw - .08, .03, .28, 0, .45, cz), P.box(sw - .08, .03, .28, 0, .85, cz), P.box(sw - .02, 1.2, .015, 0, 0, cz - .145)];
    });
    var cup = k.lathe('cupA', LATHE.cupA, 14);
    k.mm(g, 'ktGold', k.mat('#e3b23c', .22, .9, '#5a3e00', .35), function () {
      return [P.geo(cup, -.2, sys[1] + .07, cz, '#fff', null, [.8, .8, .8]), P.geo(cup, .05, sys[1] + .07, cz, '#fff', null, [1, 1, 1]),
        P.geo(cup, -.22, sys[2] + .07, cz, '#fff', null, [.7, .7, .7]), P.box(.06, .1, .06, .25, sys[0] + .1, cz + .02),
        P.sp(.04, .25, sys[0] + .25, cz + .02, '#fff', 10), P.box(.02, .06, .02, .25, sys[0] + .2, cz + .02)];
    });
    k.mm(g, 'ktSilver', k.mat('#d8dde3', .2, .9, '#2a2e33', .3), function () {
      return [P.geo(cup, .27, sys[1] + .07, cz, '#fff', null, [.75, .75, .75]), P.geo(cup, .02, sys[2] + .07, cz + .02, '#fff', null, [.65, .65, .65])];
    });
    k.mm(g, 'ktBases', k.vc(.5), function () {
      return [P.box(.11, .07, .11, -.2, sys[1] + .03, cz, '#1d1d20'), P.box(.13, .07, .13, .05, sys[1] + .03, cz, '#5a3422'), P.box(.1, .07, .1, .27, sys[1] + .03, cz, '#1d1d20'),
        P.box(.1, .07, .1, -.22, sys[2] + .03, cz, '#e8e4dc'), P.box(.09, .07, .09, .02, sys[2] + .03, cz + .02, '#1d1d20'), P.box(.12, .1, .12, .25, sys[0], cz + .02, '#e8e4dc')];
    });
    k.mm(g, 'ktMedals', k.vc(.35, .5), function () {
      var a = [];
      [[-.28, '#c8102e', '#e3b23c'], [-.16, '#1f5fa8', '#d8dde3'], [-.04, '#2e8b57', '#b87333'], [.1, '#c8102e', '#e3b23c']].forEach(function (m) {
        a.push(P.box(.025, .2, .006, m[0] - .015, 1.0, cz + .158, m[1], [0, 0, .12])); a.push(P.box(.025, .2, .006, m[0] + .015, 1.0, cz + .158, m[1], [0, 0, -.12]));
        a.push(P.cy(.032, .032, .008, m[0], .97, cz + .165, m[2], 14, [PI / 2, 0, 0]));
      });
      return a;
    });
    var ph = k.B(g, .2, .15, .02, .2, sys[2] + .03, cz - .02, '#c9a24a', { r: .3, m: .6 }); ph.rotation.x = -.12;
    k.B(g, .16, .11, .004, .2, sys[2] + .05, cz - .007, '#fff', { mat: k.texMat('famphotoM2', photoTex(k, 2), { roughness: .5 }), sharp: true }).rotation.x = -.12;
    k.Sp(g, .09, -.18, sys[0] + .09, cz + .03, '#fff', { mat: k.ballMat(), seg: 14 });
    var pen = k.ctex('pennant', 128, 64, function (g2, w, h) {
      g2.clearRect(0, 0, w, h); g2.fillStyle = '#c8102e'; g2.beginPath(); g2.moveTo(0, 0); g2.lineTo(w, h / 2); g2.lineTo(0, h); g2.closePath(); g2.fill();
      g2.fillStyle = '#fff'; g2.font = '700 16px Arial'; g2.fillText('U-12', 10, h / 2 + 6);
    });
    var pm = k.B(g, .3, .15, .004, 0, 1.24, cz - .14, '#fff', { mat: k.texMat('pennantM', pen, { alphaTest: .5, side: k.T.DoubleSide }), sharp: true });
    pm.rotation.z = -.15;
  };

  /* ================= TRAINING GROUND ================= */

  /* flat polygons (fan-triangulated) -> non-indexed geometry; uv projected on the dominant plane, s = cells per metre */
  function polyGeo(T, key, polys, s) {
    if (GEOS[key]) return GEOS[key];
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
    geo.computeVertexNormals(); geo.computeBoundingSphere(); geo.userData.cached = true; GEOS[key] = geo; return geo;
  }
  function plexiMat(k) {
    return k.tmat('plexi', function () {
      return new k.T.MeshStandardMaterial({ color: '#d6ecf7', transparent: true, opacity: .3, roughness: .08, metalness: .1, side: k.T.DoubleSide, depthWrite: false });
    });
  }
  /* ellipsoid leaf part: local z = length, pointing outward along yaw, tilted up by tilt */
  function leafPart(k, x, y, z, yaw, tilt, len, wid, col) {
    var T = k.T, key = 'leafSph';
    if (!GEOS[key]) { GEOS[key] = new T.SphereGeometry(1, 8, 6); GEOS[key].userData.cached = true; }
    var pt = k.P.geo(GEOS[key], x, y, z, col, null, [wid, .012, len]);
    pt.q = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), yaw).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), -tilt));
    return pt;
  }
  /* open rib/horseshoe ring lying flat, gap centred towards +z (after the -PI/2 x-rotation) */
  function ringGeo(T, key, R, r, arc, seg) {
    if (GEOS[key]) return GEOS[key];
    var geo = new T.TorusGeometry(R, r, 6, seg || 14, arc);
    geo.rotateZ(PI / 2 - arc / 2); geo.userData.cached = true; GEOS[key] = geo; return geo;
  }
  /* office / executive swivel chair, sitter faces +z (rotated by face), seat top .5 */
  function officeChair(k, g, key, x, z, face, col, hi) {
    var P = k.P, DK = '#2b2b2e';
    var m = k.add(g, k.merge('ochair' + key, function () {
      var a = [];
      for (var i = 0; i < 5; i++) {
        var an = i * PI * 2 / 5 + PI / 2, ex = Math.cos(an) * .27, ez = Math.sin(an) * .27;
        a.push(P.tube([0, .08, 0], [ex, .055, ez], .018, '#3a3a3e', 6)); a.push(P.sp(.028, ex, .03, ez, '#141416', 6));
      }
      a.push(P.cy(.028, .028, .32, 0, .08, 0, '#9aa0a6', 10)); a.push(P.box(.2, .04, .2, 0, .38, 0, DK));
      a.push(P.rb(.5, .09, .48, .04, 0, .41, .02, col));
      a.push(P.box(.06, .3, .04, 0, .38, -.22, DK));
      a.push(P.rb(.48, hi ? .74 : .5, .08, .04, 0, .54, -.21, col, [-.1, 0, 0]));
      if (hi) a.push(P.rb(.38, .16, .1, .05, 0, 1.24, -.27, col, [-.12, 0, 0]));
      [-1, 1].forEach(function (s) {
        a.push(P.box(.04, .18, .04, s * .25, .46, -.03, DK));
        a.push(P.rb(.07, .035, .22, .015, s * .25, .63, -.05, hi ? col : DK));
      });
      return a;
    }), '#fff', { mat: k.vc(.5, .05) }, x, 0, z);
    m.rotation.y = face; return m;
  }

  /* ---------- tgoal 4x1: training goal, mouth at +z (shots from +z) ---------- */
  M.tgoal = function (k, g, W, D, o) {
    var P = k.P, hx = 1.85, Hh = 2.05, fz = .36, mz = -.06, bz = -.44, r = .055, mh = Hh - .08;
    k.mm(g, 'tgoalF', k.mat('#f7f7f5', .35), function () {
      return [P.cy(r, r, Hh, -hx, 0, fz, '#fff', 14), P.cy(r, r, Hh, hx, 0, fz, '#fff', 14), P.tube([-hx - r, Hh, fz], [hx + r, Hh, fz], r, '#fff', 14),
        P.sp(r, -hx, Hh, fz, '#fff', 10), P.sp(r, hx, Hh, fz, '#fff', 10)];
    });
    k.mm(g, 'tgoalBack', k.mat('#d9dde1', .35, .5), function () {
      var a = [];
      [-hx, hx].forEach(function (x) {
        a.push(P.tube([x, Hh - .02, fz], [x, mh, mz], .028, '#fff', 8));
        a.push(P.tube([x, mh, mz], [x, .03, bz], .028, '#fff', 8));
        a.push(P.tube([x, .03, fz], [x, .03, bz], .025, '#fff', 8));
      });
      a.push(P.tube([-hx, .03, bz], [hx, .03, bz], .025, '#fff', 8));
      a.push(P.tube([-hx, mh, mz], [hx, mh, mz], .022, '#fff', 8));
      return a;
    });
    k.add(g, polyGeo(k.T, 'tgoalNet', [
      [[-hx, Hh, fz], [hx, Hh, fz], [hx, mh, mz], [-hx, mh, mz]],
      [[-hx, mh, mz], [hx, mh, mz], [hx, 0, bz], [-hx, 0, bz]],
      [[-hx, 0, fz], [-hx, Hh, fz], [-hx, mh, mz], [-hx, 0, bz]],
      [[hx, 0, bz], [hx, mh, mz], [hx, Hh, fz], [hx, 0, fz]]], 7), '#fff', { mat: netMat(k, 'netW') });
    k.mm(g, 'tgoalWheels', k.vc(.7), function () {
      var a = [];
      [-1, 1].forEach(function (s) {
        a.push(P.cy(.075, .075, .05, s * (hx - .12), .05, bz + .07, '#1d1d20', 14, [0, 0, PI / 2]));
        a.push(P.rb(.36, .12, .2, .05, s * 1.0, 0, bz + .1, '#2f3a2c'));
        a.push(P.box(.04, .125, .21, s * 1.0, 0, bz + .1, '#c9a24a'));
      });
      return a;
    });
    k.mm(g, 'tgoalBalls', k.ballMat(), function () {
      return [P.sp(.11, .55, .11, -.18, '#fff', 14), P.sp(.11, -.95, .11, -.05, '#fff', 14), P.sp(.11, .8, .11, -.3, '#fff', 14)];
    });
  };

  /* ---------- cones 2x2: zig-zag slalom of 6 saucer cones ---------- */
  M.cones = function (k, g, W, D, o) {
    var P = k.P, sc = k.lathe('saucerCone', [[0, 0], [.12, 0], [.12, .012], [.04, .11], [.026, .11], [.026, .08], [0, .08]], 16);
    k.mm(g, 'conesSet', k.vc(.6), function () {
      var a = [];
      for (var i = 0; i < 6; i++) a.push(P.geo(sc, i % 2 ? .45 : -.45, 0, -.8 + i * .32, i % 2 ? '#ffc400' : '#ff4d00'));
      a.push(P.cy(.12, .12, .006, -.3, 0, .82, '#ff4d00', 16));
      a.push(P.cy(.12, .12, .006, .3, 0, .82, '#ffc400', 16));
      return a;
    });
    k.Sp(g, .11, -.62, .11, .78, '#fff', { mat: k.ballMat(), seg: 16 });
  };

  /* ---------- ladder 1x3: agility ladder flat on the grass + mini hurdles ---------- */
  M.ladder = function (k, g, W, D, o) {
    var P = k.P, lx = -.18, hw = .22, n = 8, L = 2.76, z0 = -L / 2;
    k.mm(g, 'ladderStraps', k.mat('#1d1d20', .85), function () {
      return [P.box(.035, .008, L, lx - hw, 0, 0), P.box(.035, .008, L, lx + hw, 0, 0)];
    });
    k.mm(g, 'ladderRungs', k.mat('#f2d21b', .5), function () {
      var a = []; for (var i = 0; i < n; i++) a.push(P.box(hw * 2 + .03, .016, .045, lx, 0, z0 + .05 + i * (L - .1) / (n - 1))); return a;
    });
    k.mm(g, 'hurdles', k.vc(.5), function () {
      var a = [], cols = ['#f26a1b', '#2e6fd0', '#f26a1b', '#2e6fd0'], hs = [.15, .22, .15, .22];
      for (var i = 0; i < 4; i++) {
        var z = -1.1 + i * .73, c = cols[i], h = hs[i];
        a.push(P.box(.03, h, .03, .17, 0, z, c)); a.push(P.box(.03, h, .03, .43, 0, z, c));
        a.push(P.box(.3, .03, .035, .3, h, z, c));
        a.push(P.box(.035, .02, .18, .17, 0, z, c)); a.push(P.box(.035, .02, .18, .43, 0, z, c));
      }
      return a;
    });
  };

  /* ---------- mannequins 2x1: free-kick wall of 4 training mannequins, facing +z ---------- */
  M.mannequins = function (k, g, W, D, o) {
    var P = k.P, col = o.col || '#1f6fd1', xs = [-.69, -.23, .23, .69];
    k.mm(g, 'mannBody', k.mat(col, .5), function () {
      var a = [];
      xs.forEach(function (x) {
        a.push(P.rb(.3, .8, .07, .03, x, .12, 0));
        a.push(P.rb(.38, .58, .085, .04, x, .9, 0));
        a.push(P.rb(.44, .1, .085, .04, x, 1.4, 0));
        a.push(P.cy(.05, .05, .1, x, 1.48, 0, '#fff', 10));
        a.push(P.sp(.105, x, 1.68, 0, '#fff', 12, [1, 1.12, .68]));
        [-1, 1].forEach(function (s) { a.push(P.tube([x + s * .2, 1.44, 0], [x + s * .07, .98, .07], .04, '#fff', 8, .035)); });
        a.push(P.sp(.05, x, .96, .075, '#fff', 8, [1.4, 1, .8]));
      });
      return a;
    });
    k.mm(g, 'mannBase', k.mat('#26272b', .5, .3), function () {
      var a = [];
      xs.forEach(function (x) { a.push(P.box(.36, .035, .32, x, 0, 0)); a.push(P.cy(.022, .022, .14, x, .03, 0, '#fff', 8)); a.push(P.box(.06, .06, .06, x, .1, 0)); });
      return a;
    });
    k.mm(g, 'mannStripe', k.mat('#f4f4f2', .6), function () {
      return xs.map(function (x) { return P.box(.385, .06, .088, x, 1.2, 0); });
    });
  };

  /* ---------- ballcart 1x1: wheeled ball cart with net basket ---------- */
  M.ballcart = function (k, g, W, D, o) {
    var P = k.P, hx = .3, hz = .22, y0 = .3, y1 = .78;
    k.mm(g, 'bcFrame', k.mat('#30343a', .4, .5), function () {
      var a = [], c = [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]];
      for (var i = 0; i < 4; i++) {
        var p = c[i], q = c[(i + 1) % 4];
        a.push(P.tube([p[0], y1, p[1]], [q[0], y1, q[1]], .014, '#fff', 6));
        a.push(P.tube([p[0], y0, p[1]], [q[0], y0, q[1]], .014, '#fff', 6));
        a.push(P.tube([p[0], .07, p[1]], [p[0], y1, p[1]], .016, '#fff', 6));
      }
      a.push(P.tube([-hx, y1, -hz], [-hx + .04, 1.02, -hz - .14], .016, '#fff', 6)); a.push(P.tube([hx, y1, -hz], [hx - .04, 1.02, -hz - .14], .016, '#fff', 6));
      a.push(P.tube([-hx + .02, 1.02, -hz - .14], [hx - .02, 1.02, -hz - .14], .02, '#fff', 8));
      return a;
    });
    k.mm(g, 'bcWheels', k.vc(.7), function () {
      var a = []; legs4(k, null, hx, hz, function (x, z) { a.push(P.cy(.045, .045, .03, x, .03, z, '#141416', 12, [0, 0, PI / 2])); a.push(P.box(.04, .04, .03, x, .06, z, '#9aa0a6')); }); return a;
    });
    k.add(g, polyGeo(k.T, 'bcNet', [
      [[-hx, y0, hz], [hx, y0, hz], [hx, y1, hz], [-hx, y1, hz]], [[hx, y0, -hz], [-hx, y0, -hz], [-hx, y1, -hz], [hx, y1, -hz]],
      [[hx, y0, hz], [hx, y0, -hz], [hx, y1, -hz], [hx, y1, hz]], [[-hx, y0, -hz], [-hx, y0, hz], [-hx, y1, hz], [-hx, y1, -hz]],
      [[-hx, y0, -hz], [hx, y0, -hz], [hx, y0, hz], [-hx, y0, hz]]], 16), '#fff', { mat: netMat(k, 'netK', 1, '#1b1b1f') });
    k.mm(g, 'bcBalls', k.ballMat(), function () {
      var a = [], L = [[-.16, .42, -.1], [.16, .42, -.1], [-.16, .42, .1], [.16, .42, .1], [0, .6, 0], [-.18, .62, .04], [.18, .61, -.05], [-.07, .8, -.06], [.11, .79, .07]];
      L.forEach(function (p) { a.push(P.sp(.11, p[0], p[1], p[2], '#fff', 14)); });
      return a;
    });
  };

  /* ---------- tbench 3x1: covered dugout bench (plexi roof), 4 seats facing +z ---------- */
  M.tbench = function (k, g, W, D, o) {
    var B = k.B, P = k.P, col = o.col || '#1f5fa8', hx = 1.42, bz = -.42, fz = .42, hb = 2.05, hf = 1.8, sy = .05;
    B(g, 2.9, .05, .92, 0, 0, 0, '#8f969b', { r: .9 });
    k.mm(g, 'tbFrame', k.mat('#c9ced4', .3, .6), function () {
      return [P.box(.05, hb, .05, -hx, 0, bz), P.box(.05, hb, .05, hx, 0, bz), P.box(.05, hf, .05, -hx, 0, fz), P.box(.05, hf, .05, hx, 0, fz),
        P.tube([-hx, hb, bz], [-hx, hf, fz], .03, '#fff', 8), P.tube([hx, hb, bz], [hx, hf, fz], .03, '#fff', 8),
        P.box(2 * hx + .05, .05, .05, 0, hb - .05, bz), P.box(2 * hx + .05, .05, .05, 0, hf - .05, fz)];
    });
    B(g, 2 * hx, 1.05, .04, 0, sy, bz, col, { r: .55 });
    B(g, 2 * hx, .06, .045, 0, 1.1, bz, '#f4f4f2', { r: .5 });
    var dz = fz - bz, dh = hb - hf, rl = Math.sqrt(dz * dz + dh * dh);
    var roof = B(g, 2 * hx + .06, .02, rl + .04, 0, (hb + hf) / 2 - .01, (bz + fz) / 2, '#fff', { mat: plexiMat(k), sharp: true });
    roof.rotation.x = Math.atan2(dh, dz); roof.castShadow = false; roof.renderOrder = 2;
    k.add(g, polyGeo(k.T, 'tbSides', [
      [[-hx, 1.1, bz], [-hx, 1.1, fz - .2], [-hx, hf, fz - .05], [-hx, hb, bz]], [[hx, 1.1, bz], [hx, hb, bz], [hx, hf, fz - .05], [hx, 1.1, fz - .2]],
      [[-hx, 1.16, bz + .01], [hx, 1.16, bz + .01], [hx, hb - .05, bz + .01], [-hx, hb - .05, bz + .01]]], 1), '#fff', { mat: plexiMat(k) }).renderOrder = 2;
    k.mm(g, 'tbBeam', k.mat('#3a3d42', .4, .5), function () {
      return [P.box(2.7, .05, .08, 0, .3, -.12), P.box(.06, .26, .06, -1.25, sy, -.12), P.box(.06, .26, .06, 0, sy, -.12), P.box(.06, .26, .06, 1.25, sy, -.12)];
    });
    var xs = [-1.02, -.34, .34, 1.02], seats = xs.map(function (x) { return [x, -.02, 0]; });
    k.mm(g, 'tbSeats', k.mat(col, .45), function () {
      var a = [];
      xs.forEach(function (x) {
        a.push(P.rb(.46, .07, .44, .03, x, .37, -.02));
        a.push(P.rb(.46, .52, .06, .03, x, .43, -.26, '#fff', [-.12, 0, 0]));
        a.push(P.rb(.06, .18, .3, .025, x - .22, .42, -.06)); a.push(P.rb(.06, .18, .3, .025, x + .22, .42, -.06));
      });
      return a;
    });
    k.mm(g, 'tbBottles', k.vc(.4), function () {
      return [P.cy(.035, .035, .2, -.7, sy, .25, '#f4f4f2', 10), P.cy(.012, .02, .05, -.7, sy + .2, .25, col, 8), P.cy(.035, .035, .2, .68, sy, .22, '#f4f4f2', 10), P.cy(.012, .02, .05, .68, sy + .2, .22, col, 8)];
    });
    g.userData.seats = seats; g.userData.seatH = .44;
  };

  /* ---------- tboard 1x1: tactics whiteboard on an easel, facing +z ---------- */
  M.tboard = function (k, g, W, D, o) {
    var P = k.P, T = k.T;
    k.mm(g, 'tbdEasel', k.mat('#b9bfc5', .3, .7), function () {
      return [P.tube([-.34, 0, .2], [-.3, 1.62, -.02], .016, '#fff', 8), P.tube([.34, 0, .2], [.3, 1.62, -.02], .016, '#fff', 8),
        P.tube([0, 0, -.4], [0, 1.5, -.06], .016, '#fff', 8), P.tube([-.32, .78, .11], [.32, .78, .11], .012, '#fff', 6)];
    });
    var tex = k.ctex('tacticsT', 256, 192, function (c, w, h) {
      c.fillStyle = '#fbfbf8'; c.fillRect(0, 0, w, h);
      var m = 12, top = 28, bot = h - 10, pw = w - 2 * m, ph = bot - top, my = (top + bot) / 2;
      c.strokeStyle = '#2a7a3a'; c.lineWidth = 2.5; c.strokeRect(m, top, pw, ph);
      c.beginPath(); c.moveTo(w / 2, top); c.lineTo(w / 2, bot); c.stroke();
      c.beginPath(); c.arc(w / 2, my, 17, 0, 7); c.stroke();
      c.strokeRect(m, my - 34, 32, 68); c.strokeRect(w - m - 32, my - 34, 32, 68);
      c.strokeRect(m, my - 14, 11, 28); c.strokeRect(w - m - 11, my - 14, 11, 28);
      c.fillStyle = '#1d1d20'; c.font = '700 18px Arial, sans-serif'; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillText('4-3-3', m, 21);
      c.fillStyle = '#c0392b'; c.font = 'italic 700 13px Arial, sans-serif'; c.fillText('PRESS HIGH!', w - 102, 20);
      function px(p) { return [m + p[0] * pw, top + p[1] * ph]; }
      c.strokeStyle = '#1f4fbf'; c.lineWidth = 3;
      [[.05, .5], [.22, .16], [.2, .39], [.2, .61], [.22, .84], [.38, .28], [.35, .5], [.38, .72], [.56, .17], [.6, .5], [.56, .83]].forEach(function (p) {
        var q = px(p); c.beginPath(); c.arc(q[0], q[1], 5.5, 0, 7); c.stroke();
      });
      c.strokeStyle = '#c0392b'; c.lineWidth = 2.5;
      [[.95, .5], [.8, .22], [.8, .42], [.8, .6], [.8, .8], [.7, .35], [.68, .65]].forEach(function (p) {
        var q = px(p); c.beginPath(); c.moveTo(q[0] - 4, q[1] - 4); c.lineTo(q[0] + 4, q[1] + 4); c.moveTo(q[0] + 4, q[1] - 4); c.lineTo(q[0] - 4, q[1] + 4); c.stroke();
      });
      function arrow(a, b, col) {
        var p = px(a), q = px(b), an = Math.atan2(q[1] - p[1], q[0] - p[0]);
        c.strokeStyle = col; c.fillStyle = col; c.lineWidth = 2; c.setLineDash([5, 4]);
        c.beginPath(); c.moveTo(p[0], p[1]); c.quadraticCurveTo((p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - 10, q[0], q[1]); c.stroke(); c.setLineDash([]);
        c.beginPath(); c.moveTo(q[0], q[1]); c.lineTo(q[0] - 8 * Math.cos(an - .45), q[1] - 8 * Math.sin(an - .45)); c.lineTo(q[0] - 8 * Math.cos(an + .45), q[1] - 8 * Math.sin(an + .45)); c.fill();
      }
      arrow([.56, .17], [.82, .08], '#1f4fbf'); arrow([.56, .83], [.84, .9], '#1f4fbf'); arrow([.35, .5], [.5, .38], '#1f4fbf'); arrow([.6, .5], [.86, .5], '#c0392b');
    });
    var bg = new T.Group(); bg.position.set(0, 1.18, .03); bg.rotation.x = -.12; g.add(bg);
    k.B(bg, .92, .66, .03, 0, -.33, 0, '#c9ced4', { r: .3, m: .6 });
    k.B(bg, .88, .62, .004, 0, -.31, .016, '#fff', { mat: k.texMat('tacticsM', tex, { roughness: .35 }), sharp: true });
    k.B(bg, .9, .025, .07, 0, -.35, .04, '#c9ced4', { r: .3, m: .6 });
    k.mm(bg, 'tbdMarkers', k.vc(.4), function () {
      return [P.cy(.009, .009, .12, -.3, -.315, .045, '#1f4fbf', 8, [0, 0, PI / 2]), P.cy(.009, .009, .12, -.12, -.315, .05, '#c0392b', 8, [0, 0, PI / 2]),
        P.box(.1, .04, .03, .28, -.325, .045, '#2b2b2e'), P.box(.1, .015, .03, .28, -.29, .045, '#e9e4d6')];
    });
    k.mm(g, 'tbdMagnets', k.vc(.5), function () { return [P.cy(.012, .012, .01, -.36, 1.43, .1, '#f2c414', 10, [PI / 2 - .12, 0, 0]), P.cy(.012, .012, .01, .38, 1.41, .1, '#2e8b57', 10, [PI / 2 - .12, 0, 0])]; });
  };

  /* ---------- sled 1x2: sprint sled (rear, -z) towing strap + resistance parachute (+z) ---------- */
  M.sled = function (k, g, W, D, o) {
    var P = k.P, T = k.T, sz = -.55, red = '#c9302c';
    k.mm(g, 'sledFrame', k.mat(red, .45, .3), function () {
      var a = [];
      [-.24, .24].forEach(function (x) {
        a.push(P.box(.05, .03, .66, x, 0, sz - .04));
        a.push(P.tube([x, .015, sz + .29], [x, .14, sz + .42], .02, '#fff', 8));
        a.push(P.tube([x, .03, sz - .2], [x * .2, .52, sz - .08], .02, '#fff', 8));
      });
      a.push(P.box(.53, .03, .05, 0, .02, sz - .3)); a.push(P.box(.53, .03, .05, 0, .02, sz + .2)); a.push(P.tube([-.24, .14, sz + .42], [.24, .14, sz + .42], .02, '#fff', 8));
      a.push(P.box(.12, .06, .12, 0, .03, sz - .05));
      return a;
    });
    k.mm(g, 'sledPlates', k.vc(.5, .3), function () {
      return [P.cy(.022, .022, .42, 0, .06, sz - .05, '#c9ced4', 10), P.cy(.2, .2, .04, 0, .09, sz - .05, '#1d1d20', 18), P.cy(.2, .2, .04, 0, .135, sz - .05, '#1d1d20', 18),
        P.cy(.13, .13, .035, 0, .18, sz - .05, '#26272b', 16), P.cy(.05, .05, .005, 0, .215, sz - .05, '#c9ced4', 12),
        P.tor(.05, .01, 0, .16, sz + .44, '#c9ced4', [0, PI / 2, 0])];
    });
    k.mm(g, 'sledStrap', k.vc(.85), function () {
      var hc = new T.TorusGeometry(.14, .02, 6, 16);
      return [P.box(.04, .008, .5, 0, 0, -.06, '#1d1d20'), P.tube([0, .16, sz + .44], [0, .008, -.3], .01, '#1d1d20', 4),
        P.geo(hc, 0, .02, .3, '#1d1d20', [PI / 2, 0, 0], [1.3, 1, 1]), P.box(.12, .04, .02, 0, .0, .44, '#f2c414')];
    });
    var tex = stripeTex(k, 'chuteT', red, '#f4f4f2', 12, 128, 16, true);
    var ch = new T.Mesh(new T.SphereGeometry(.33, 16, 6, 0, PI * 2, 0, PI / 2), k.dbl('#ffffff', .85, tex));
    ch.position.set(.04, 0, .62); ch.scale.set(1, .32, 1.05); ch.rotation.set(0, .3, .06); ch.castShadow = true; ch.receiveShadow = true; g.add(ch);
    k.mm(g, 'chuteLines', k.mat('#e9e4d6', .9), function () {
      var a = []; for (var i = 0; i < 5; i++) { var an = PI + (i - 2) * .38; a.push(P.tube([.04 + Math.sin(an) * .3, .01, .62 + Math.cos(an) * .3], [0, .01, .44], .004, '#fff', 4)); } return a;
    });
  };

  /* ---------- floodlight 1x1: ~5.7 m mast with lamp head facing +z (emissive when opts.lit) ---------- */
  M.floodlight = function (k, g, W, D, o) {
    var P = k.P, T = k.T, GAL = '#aab1b7', lit = !!o.lit;
    k.Cy(g, .34, .4, .22, 0, 0, 0, '#9a9a96', { r: .95, seg: 18 });
    k.mm(g, 'flMast', k.mat(GAL, .35, .6), function () {
      var a = [P.cy(.16, .18, .06, 0, .22, 0, '#fff', 16), P.cy(.055, .11, 5.0, 0, .28, 0, '#fff', 14), P.box(.08, .16, .04, 0, .9, .1)];
      for (var i = 0; i < 6; i++) { var an = i * PI / 3; a.push(P.cy(.012, .012, .06, Math.cos(an) * .14, .26, Math.sin(an) * .14, '#fff', 6)); }
      return a;
    });
    var hg = new T.Group(); hg.position.set(0, 5.32, .02); hg.rotation.x = .38; g.add(hg);
    k.mm(hg, 'flHead', k.mat('#5d646b', .4, .6), function () {
      var a = [P.box(.86, .04, .05, 0, .21, -.08), P.box(.86, .04, .05, 0, -.25, -.08), P.box(.04, .5, .05, -.41, -.25, -.08), P.box(.04, .5, .05, .41, -.25, -.08), P.box(.05, .5, .05, 0, -.25, -.08)];
      [[-.2, .1], [.2, .1], [-.2, -.14], [.2, -.14]].forEach(function (p) { a.push(P.rb(.34, .2, .14, .03, p[0], p[1] - .1, 0)); a.push(P.box(.36, .02, .08, p[0], p[1] + .1, .03)); });
      return a;
    });
    var face = lit ? k.emis('#fffbe8', '#fff3c4', 2.6) : k.mat('#c3cad1', .15, .4);
    var fm = k.mm(hg, 'flFaces', face, function () {
      return [[-.2, .1], [.2, .1], [-.2, -.14], [.2, -.14]].map(function (p) { return P.box(.3, .16, .01, p[0], p[1] - .08, .071); });
    }); fm.castShadow = false;
    k.mm(g, 'flCable', k.mat('#1d1d20', .7), function () { return [P.tube([0, 1.0, .1], [0, 5.0, .08], .012, '#fff', 4)]; });
  };

  /* ---------- wateresk 1x1: drinks crate with squeeze bottles, towel, cooler jug ---------- */
  M.wateresk = function (k, g, W, D, o) {
    var P = k.P, B = k.B, col = o.col || '#1f5fa8', cx = -.14, cz = -.05, ch = .32;
    k.mm(g, 'weCrate', k.mat('#26323e', .7), function () {
      return [P.box(.5, .03, .32, cx, 0, cz), P.box(.5, ch, .025, cx, 0, cz - .15), P.box(.5, ch, .025, cx, 0, cz + .15), P.box(.025, ch, .3, cx - .24, 0, cz), P.box(.025, ch, .3, cx + .24, 0, cz),
        P.box(.45, .015, .02, cx, ch - .02, cz), P.box(.015, .015, .28, cx - .12, ch - .02, cz), P.box(.015, .015, .28, cx, ch - .02, cz), P.box(.015, .015, .28, cx + .12, ch - .02, cz)];
    });
    var bot = k.lathe('sqBottle', [[0, 0], [.036, 0], [.038, .02], [.038, .2], [.032, .225], [0, .225]], 12);
    var list = [];
    for (var i = 0; i < 8; i++) list.push([cx - .18 + (i % 4) * .12, cz + (i < 4 ? -.07 : .07)]);
    k.mm(g, 'weBottles', k.mat('#f1f3f4', .35), function () { return list.map(function (p) { return P.geo(bot, p[0], .03, p[1]); }); });
    k.mm(g, 'weCaps' + col, k.vc(.4), function () {
      var a = [];
      list.forEach(function (p) { a.push(P.cy(.024, .03, .035, p[0], .255, p[1], col, 10)); a.push(P.cy(.006, .012, .03, p[0], .29, p[1], '#1d1d20', 6)); a.push(P.cy(.039, .039, .05, p[0], .12, p[1], col, 10)); });
      return a;
    });
    var tw = k.texMat('towelM' + col, stripeTex(k, 'towel' + col, col, '#fbf7ee', 7, 64, 128), { roughness: 1 });
    B(g, .44, .012, .14, cx, ch, cz + .11, '#fff', { mat: tw, rd: .005 });
    B(g, .44, .24, .014, cx, ch - .23, cz + .17, '#fff', { mat: tw, rd: .006 });
    var jx = .28, jz = -.22;
    k.Cy(g, .14, .14, .4, jx, 0, jz, '#ff3200', { r: .45, seg: 18 });
    k.Cy(g, .145, .145, .06, jx, .4, jz, '#f4f4f2', { r: .4, seg: 18 });
    k.mm(g, 'weJug', k.vc(.5), function () {
      return [P.box(.05, .05, .05, jx, .06, jz + .15, '#f4f4f2'), P.box(.02, .03, .02, jx, .03, jz + .175, '#f4f4f2'), P.tor(.07, .01, jx, .47, jz, '#f4f4f2', [0, 0, 0], PI),
        P.cy(.04, .03, .09, .3, 0, .22, '#f4f4f2', 10), P.cy(.04, .03, .09, .38, 0, .3, '#f4f4f2', 10), P.cy(.04, .03, .09, .22, 0, .32, '#f4f4f2', 10)];
    });
  };

  /* ================= PHYSIO / RECOVERY CENTRE ================= */
  var TEAL = '#1f8a8f', CLN = '#eef1f2';

  /* ---------- treatbed 1x2: hi-lo physio treatment table, head end at -z ---------- */
  M.treatbed = function (k, g, W, D, o) {
    var P = k.P, B = k.B, pad = o.col || '#1f7f86', top = .72;
    k.mm(g, 'tbdBase', k.mat('#d5dadd', .35, .4), function () {
      return [P.box(.6, .05, .08, 0, .04, -.62), P.box(.6, .05, .08, 0, .04, .62), P.box(.09, .05, 1.2, 0, .04, 0),
        P.box(.34, .36, .28, 0, .09, 0), P.box(.26, .1, .2, 0, .45, 0), P.box(.56, .06, 1.55, 0, .54, .06)];
    });
    k.mm(g, 'tbdCast', k.vc(.6), function () {
      var a = []; legs4(k, null, .26, .62, function (x, z) { a.push(P.sp(.04, x, .04, z, '#2b2b2e', 8)); }); a.push(P.box(.5, .025, .03, 0, .07, .72, '#2b2b2e')); return a;
    });
    B(g, .68, .12, 1.44, 0, .6, .2, pad, { r: .65, rd: .04 });
    B(g, .52, .11, .36, 0, .61, -.74, pad, { r: .65, rd: .04 });
    k.Cy(g, .055, .055, .004, 0, top, -.74, '#0f3c40', { r: .9, seg: 16 }).scale.set(1, 1, 1.5);
    B(g, .52, .004, 1.42, 0, top, .2, '#fbfbf6', { r: .95, sharp: true });
    k.rx(g, .05, .5, 0, .5, .86, '#fbfbf6', { r: .95, seg: 14 });
    k.mm(g, 'tbdRollBr', k.mat('#9aa0a6', .3, .6), function () { return [P.box(.02, .1, .06, -.27, .48, .86), P.box(.02, .1, .06, .27, .48, .86)]; });
    k.B(g, .5, .02, .12, 0, top, .9, '#fbfbf6', { r: .95, sharp: true }).rotation.x = .5;
    g.userData.seats = [[0, 0, 0]]; g.userData.lieH = top;
  };

  /* ---------- icetub 1x1: stainless ice bath with ice cubes and small steps at +z ---------- */
  M.icetub = function (k, g, W, D, o) {
    var P = k.P, tz = -.1;
    var tub = k.add(g, k.lathe('iceTub', [[0, 0], [.36, 0], [.375, .02], [.375, .74], [.395, .76], [.395, .78], [.35, .78], [.345, .74], [.345, .06], [0, .06]], 20), '#d5dade', { r: .22, m: .55 }, 0, 0, tz);
    tub.material = k.tmat('iceTubM', function () { return new k.T.MeshStandardMaterial({ color: '#d5dade', roughness: .22, metalness: .55, side: k.T.DoubleSide }); });
    var wm = k.tmat('iceWater', function () { return new k.T.MeshStandardMaterial({ color: '#7fd0e6', transparent: true, opacity: .7, roughness: .05, emissive: '#1a5a70', emissiveIntensity: .3, depthWrite: false }); });
    k.Cy(g, .345, .345, .01, 0, .63, tz, '#fff', { mat: wm, seg: 20 }).castShadow = false;
    k.mm(g, 'iceCubes', k.mat('#eef9ff', .1, 0, '#9fdcf0', .25), function () {
      var a = [], r = rng(12);
      for (var i = 0; i < 12; i++) { var an = r() * PI * 2, rr = .05 + r() * .25; a.push(P.box(.06, .05, .06, Math.cos(an) * rr, .615 + r() * .02, tz + Math.sin(an) * rr, '#fff', [r(), r() * 3, r()])); }
      return a;
    });
    k.mm(g, 'iceSteps', k.mat(CLN, .5), function () {
      return [P.box(.5, .2, .16, 0, 0, .41), P.box(.5, .4, .14, 0, 0, .27), P.box(.04, .4, .3, -.25, 0, .34), P.box(.04, .4, .3, .25, 0, .34)];
    });
    k.mm(g, 'iceTread', k.mat('#5d666c', .9), function () { return [P.box(.46, .008, .14, 0, .2, .41), P.box(.46, .008, .12, 0, .4, .27)]; });
    k.mm(g, 'iceThermo', k.vc(.4), function () { return [P.box(.03, .14, .012, .3, .62, tz + .24, '#f4f4f2', [0, -.9, 0]), P.box(.008, .1, .014, .3, .635, tz + .24, '#2e6fd0', [0, -.9, 0])]; });
    g.userData.seats = [[0, tz, 0]]; g.userData.seatH = .25;
  };

  /* ---------- hydropool 3x2: raised tiled hydrotherapy pool, steps + handrail at +z ---------- */
  M.hydropool = function (k, g, W, D, o) {
    var P = k.P, B = k.B, pz = -.16, oh = .5;
    var tw = k.ctex('tileTeal', 128, 64, function (c, w, h) {
      c.fillStyle = '#f2f5f5'; c.fillRect(0, 0, w, h); c.fillStyle = '#5fb9bd'; c.fillRect(0, 0, w, 14);
      c.fillStyle = 'rgba(60,90,95,.35)'; for (var i = 0; i <= 8; i++) c.fillRect(i * 16, 0, 1.5, h); for (i = 0; i <= 4; i++) c.fillRect(0, i * 16, w, 1.5);
    }, 4, 1);
    k.mm(g, 'hpWalls', k.texMat('tileTealM', tw, { roughness: .35 }), function () {
      return [P.box(2.9, oh, .14, 0, 0, -.91), P.box(2.9, oh, .14, 0, 0, .59), P.box(.14, oh, 1.36, -1.38, 0, pz), P.box(.14, oh, 1.36, 1.38, 0, pz)];
    });
    k.mm(g, 'hpCoping', k.mat('#fbfbf8', .45), function () {
      return [P.rb(2.96, .05, .18, .02, 0, oh, -.91), P.rb(2.96, .05, .2, .02, 0, oh, .59), P.rb(.2, .05, 1.36, .02, -1.38, oh, pz), P.rb(.2, .05, 1.36, .02, 1.38, oh, pz)];
    });
    var tb = k.ctex('tileBlue', 64, 64, function (c, w, h) {
      c.fillStyle = '#3aa6c4'; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(255,255,255,.35)';
      for (var i = 0; i <= 4; i++) { c.fillRect(i * 16, 0, 1.5, h); c.fillRect(0, i * 16, w, 1.5); }
    }, 6, 3);
    B(g, 2.62, .02, 1.36, 0, 0, pz, '#fff', { mat: k.texMat('tileBlueM', tb, { roughness: .3 }), sharp: true });
    var cau = k.ctex('caustic', 128, 128, function (c, w, h) {
      c.fillStyle = '#5cc6df'; c.fillRect(0, 0, w, h); var r = rng(21);
      c.strokeStyle = 'rgba(255,255,255,.45)'; c.lineWidth = 1.6;
      for (var i = 0; i < 26; i++) { var x = r() * w, y = r() * h; c.beginPath(); c.moveTo(x, y); c.bezierCurveTo(x + 10, y - 8, x + 22, y + 8, x + 34, y); c.stroke(); }
    }, 3, 2);
    var wm = k.tmat('poolWater', function () {
      return new k.T.MeshStandardMaterial({ color: '#ffffff', map: cau, transparent: true, opacity: .7, roughness: .06, metalness: .1, emissive: '#0d5a73', emissiveIntensity: .35, depthWrite: false });
    });
    var wt = B(g, 2.62, .01, 1.36, 0, .4, pz, '#fff', { mat: wm, sharp: true }); wt.castShadow = false; wt.renderOrder = 2;
    k.mm(g, 'hpLights', k.emis('#e9fbff', '#9fe8ff', 1.6), function () {
      return [-.8, 0, .8].map(function (x) { return P.cy(.05, .05, .01, x, .16, -.835, '#fff', 14, [PI / 2, 0, 0]); });
    }).castShadow = false;
    k.mm(g, 'hpSteps', k.mat('#dfe5e6', .7), function () { return [P.box(.7, .2, .32, .75, 0, .82), P.box(.7, .2, .16, .75, .2, .74)]; });
    k.mm(g, 'hpRail', k.mat('#d5dade', .2, .7), function () {
      var a = [];
      [.48, 1.02].forEach(function (x) {
        a.push(P.tube([x, .4, .78], [x, .98, .78], .022, '#fff', 10)); a.push(P.tube([x, 1.0, .76], [x, 1.0, .48], .022, '#fff', 10)); a.push(P.tube([x, .98, .46], [x, .3, .46], .022, '#fff', 10));
        a.push(P.sp(.022, x, .99, .775, '#fff', 8)); a.push(P.sp(.022, x, .99, .465, '#fff', 8));
      });
      return a;
    });
    var kb = B(g, .3, .035, .42, -.6, .39, -.3, '#f2c14e', { r: .6, rd: .015 }); kb.rotation.y = .5;
    k.torus(g, .2, .035, .45, .405, -.5, '#e8436f', { r: .6, seg: 18 }, PI / 2, 0, 0);
  };

  /* ---------- massage 1x2: massage table (head cradle at -z), trolley with oils at +x ---------- */
  M.massage = function (k, g, W, D, o) {
    var P = k.P, B = k.B, T = k.T, tx = -.17, pad = o.col || '#4f9ea0', wd = '#c9a77c', top = .72;
    k.mm(g, 'msLegs', k.wood(wd, .55), function () {
      var a = [];
      [-.5, .7].forEach(function (z) { [-1, 1].forEach(function (s) { a.push(P.box(.05, .6, .05, tx + s * .25, 0, z)); }); a.push(P.box(.5, .04, .03, tx, .18, z)); });
      a.push(P.box(.58, .08, 1.38, tx, .52, .1)); a.push(P.box(.03, .03, 1.2, tx, .18, .1));
      a.push(P.tube([tx - .12, .58, -.6], [tx - .12, .64, -.78], .015, '#fff', 6)); a.push(P.tube([tx + .12, .58, -.6], [tx + .12, .64, -.78], .015, '#fff', 6));
      return a;
    });
    B(g, .64, .12, 1.44, tx, .6, .1, pad, { r: .7, rd: .04 });
    k.add(g, ringGeo(T, 'cradleRing', .095, .04, PI * 1.45, 16), pad, { r: .7 }, tx, .68, -.84).rotation.x = -PI / 2;
    k.rx(g, .055, .52, tx, top + .055, .64, '#f6f3ee', { r: 1, seg: 14 });
    k.B(g, .5, .02, .3, tx, top, -.38, '#f6f3ee', { r: 1, rd: .008 });
    var cx = .34, cz = .3;
    k.mm(g, 'msTrolley', k.mat('#c9ced4', .25, .7), function () {
      var a = []; legs4(k, null, .1, .16, function (x, z) { a.push(P.cy(.011, .011, .76, cx + x, .04, cz + z, '#fff', 6)); a.push(P.sp(.025, cx + x, .025, cz + z, '#fff', 6)); });
      a.push(P.box(.25, .02, .38, cx, .3, cz)); a.push(P.box(.25, .02, .38, cx, .78, cz));
      return a;
    });
    k.add(g, bottlesGeo(k, 'msOils', [[cx - .06, .8, cz - .1, '#b8742a', .55, '#1d1d20'], [cx + .05, .8, cz - .08, '#8a4a1a', .6, '#1d1d20'], [cx - .02, .8, cz + .02, '#d9a441', .5, '#f4f4f2']]), '#fff', { mat: k.vc(.15, .1) });
    k.mm(g, 'msTowels', k.vc(.95), function () {
      return [P.rb(.2, .05, .26, .02, cx, .32, cz + .02, '#f6f3ee'), P.rb(.2, .05, .26, .02, cx, .37, cz + .02, pad), P.rb(.2, .05, .26, .02, cx, .42, cz + .02, '#f6f3ee'),
        P.cy(.06, .05, .03, cx + .02, .8, cz + .12, '#5d4a3a', 12), P.sp(.025, cx + .0, .835, cz + .12, '#2b2b2e', 6, [1, .5, 1]), P.sp(.022, cx + .04, .835, cz + .1, '#3a3a3e', 6, [1, .5, 1])];
    });
    g.userData.seats = [[tx, .1, 0]]; g.userData.lieH = top;
  };

  /* ---------- physiodesk 2x1: reception / doctor desk, front +z, chair behind on -z ---------- */
  M.physiodesk = function (k, g, W, D, o) {
    var P = k.P, B = k.B, ty = .74;
    k.mm(g, 'pdDesk', k.mat('#f2f4f3', .45), function () {
      return [P.box(1.8, .04, .55, 0, ty - .04, .17), P.box(.04, ty - .04, .5, -.88, 0, .17), P.box(.4, ty - .04, .5, .66, 0, .17)];
    });
    var ft = k.ctex('physioFront', 256, 128, function (c, w, h) {
      c.fillStyle = '#f4f6f6'; c.fillRect(0, 0, w, h); c.fillStyle = TEAL; c.fillRect(0, h - 22, w, 22);
      c.fillStyle = '#7fc8c9'; c.fillRect(0, h - 28, w, 4);
      c.fillStyle = TEAL; c.fillRect(w / 2 - 70, 38, 14, 40); c.fillRect(w / 2 - 83, 51, 40, 14);
      c.fillStyle = '#244a4d'; c.font = '700 26px Arial, sans-serif'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText('PHYSIO', w / 2 - 34, 58);
    });
    B(g, 1.84, 1.04, .04, 0, 0, .47, '#fff', { mat: k.texMat('physioFrontM', ft, { roughness: .5 }) });
    B(g, 1.9, .03, .18, 0, 1.04, .42, '#7fc8c9', { r: .3 });
    var scr = k.tmat('pdScreen', function () {
      var t = k.ctex('pdScreenT', 128, 80, function (c, w, h) {
        c.fillStyle = '#e8f4f6'; c.fillRect(0, 0, w, h); c.fillStyle = TEAL; c.fillRect(0, 0, w, 12);
        c.fillStyle = '#9fb7bb'; for (var i = 0; i < 6; i++) c.fillRect(60, 20 + i * 9, 50 - (i * 7) % 20, 4);
        c.fillStyle = '#c0392b'; c.beginPath(); c.arc(28, 26, 7, 0, 7); c.fill(); c.fillRect(22, 34, 12, 26); c.fillRect(14, 34, 6, 20); c.fillRect(36, 34, 6, 20);
      });
      return new k.T.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: '#ffffff', emissiveIntensity: .6, roughness: .2 });
    });
    k.mm(g, 'pdMon', k.mat('#2b2b2e', .4), function () {
      return [P.box(.16, .015, .12, -.25, ty, .26), P.box(.04, .18, .03, -.25, ty, .28), P.box(.54, .34, .03, -.25, ty + .14, .27),
        P.box(.44, .015, .15, -.25, ty, .04), P.box(.05, .02, .08, .05, ty, .05)];
    });
    var sc = B(g, .5, .3, .005, -.25, ty + .16, .252, '#fff', { mat: scr, sharp: true }); sc.rotation.y = PI;
    k.mm(g, 'pdItems', k.vc(.5), function () {
      var a = [P.box(.18, .05, .22, .5, ty, .28, '#2b2b2e', [0, -.2, 0]), P.box(.16, .05, .1, .5, ty + .03, .23, '#3a3a3e', [-.3, -.2, 0]),
        P.box(.24, .02, .3, .2, ty, .3, '#e8e4d6'), P.box(.24, .02, .3, .21, ty + .02, .3, '#7fc8c9', [0, .08, 0])];
      for (var i = 0; i < 7; i++) a.push(P.cy(.022, .026, .028, -.72, ty + .04 + i * .034, .25 + Math.sin(i * .5) * .02, '#ece3cc', 10));
      a.push(P.box(.14, .03, .1, -.72, ty, .25, '#2b2b2e')); a.push(P.cy(.006, .006, .3, -.72, ty + .03, .2, '#9aa0a6', 6));
      return a;
    });
    officeChair(k, g, 'teal', 0, -.2, 0, '#2c6e72', false);
    g.userData.seats = [[0, -.2, 0]]; g.userData.seatH = .5;
  };

  /* ---------- rehabbike 1x1: stationary rehab bike, rider faces +z ---------- */
  M.rehabbike = function (k, g, W, D, o) {
    var P = k.P, B = k.B, T = k.T, sz = -.24, sh = .86;
    k.mm(g, 'rbFrame', k.mat('#c9ced4', .3, .6), function () {
      return [P.box(.5, .05, .07, 0, 0, -.38), P.box(.5, .05, .07, 0, 0, .36), P.box(.07, .05, .76, 0, .02, -.01),
        P.tube([0, .06, -.3], [0, sh - .1, sz - .02], .032, '#fff', 10), P.tube([0, .5, .28], [0, 1.02, .26], .03, '#fff', 10),
        P.tube([-.22, 1.02, .24], [.22, 1.02, .24], .016, '#fff', 8), P.tube([-.22, 1.02, .24], [-.22, 1.0, .06], .016, '#fff', 8), P.tube([.22, 1.02, .24], [.22, 1.0, .06], .016, '#fff', 8),
        P.tube([0, .3, -.2], [0, .3, .1], .03, '#fff', 8)];
    });
    k.rc(g, .26, .26, .14, 0, .38, .14, CLN, { r: .35, seg: 20 }, 0, 0, PI / 2);
    k.rc(g, .17, .17, .146, 0, .38, .14, TEAL, { r: .4, seg: 20 }, 0, 0, PI / 2);
    k.mm(g, 'rbDark', k.vc(.6), function () {
      return [P.rb(.2, .07, .28, .03, 0, sh - .07, sz, '#1d1d20'), P.cy(.022, .022, .12, -.22, .94, .1, '#2b2b2e', 8, [PI / 2, 0, 0]), P.cy(.022, .022, .12, .22, .94, .1, '#2b2b2e', 8, [PI / 2, 0, 0]),
        P.tube([.15, .38, .14], [.15, .22, .02], .016, '#3a3a3e', 6), P.tube([-.15, .38, .14], [-.15, .54, .26], .016, '#3a3a3e', 6),
        P.box(.1, .025, .06, .21, .21, .02, '#1d1d20'), P.box(.1, .025, .06, -.21, .53, .26, '#1d1d20')];
    });
    var cg = new T.Group(); cg.position.set(0, 1.06, .29); cg.rotation.x = .6; g.add(cg);
    k.B(cg, .28, .17, .05, 0, -.085, 0, '#2b2b2e', { r: .4 });
    k.B(cg, .22, .12, .005, 0, -.06, -.027, '#000', { mat: k.emis('#0e3a3e', '#36c9c9', 1.1), sharp: true });
    g.userData.seats = [[0, sz, 0, sh]]; g.userData.seatH = sh;
  };

  /* ---------- foamrack 2x1: wall rack with foam rollers, medicine balls, resistance bands ---------- */
  M.foamrack = function (k, g, W, D, o) {
    var P = k.P, B = k.B, T = k.T, hz = D / 2, cz = -hz + .2;
    B(g, 1.86, 1.2, .02, 0, .5, -hz + .01, '#f4f6f6', { r: .6 });
    B(g, 1.86, .06, .025, 0, 1.64, -hz + .012, TEAL, { r: .5 });
    k.mm(g, 'frFrame', k.mat('#3a3d42', .4, .5), function () {
      var a = [];
      [-.9, .9].forEach(function (x) { a.push(P.box(.04, 1.62, .04, x, 0, cz - .17)); a.push(P.box(.04, 1.62, .04, x, 0, cz + .17)); a.push(P.box(.04, .04, .38, x, 1.58, cz)); });
      a.push(P.box(1.8, .03, .38, 0, .1, cz)); a.push(P.box(1.8, .03, .38, 0, .62, cz)); a.push(P.box(1.8, .03, .38, 0, 1.58, cz));
      a.push(P.box(1.8, .03, .03, 0, .66, cz + .17)); a.push(P.box(1.8, .04, .04, 0, 1.4, cz - .1));
      for (var i = 0; i < 6; i++) a.push(P.box(.02, .06, .06, -.7 + i * .28, 1.36, cz - .06));
      return a;
    });
    k.mm(g, 'frRollers', k.vc(.85), function () {
      var a = [], cols = ['#2e6fd0', '#1d1d20', TEAL, '#f26a1b', '#1d1d20', '#2e6fd0'];
      for (var i = 0; i < 6; i++) { var x = -.6 + (i % 3) * .6, z = cz + (i < 3 ? -.085 : .085); a.push(P.tube([x - .22, .205, z], [x + .22, .205, z], .075, cols[i], 14)); }
      [-.55, -.38, .4].forEach(function (x, j) { a.push(P.tube([x, 1.68, cz - .15], [x, 1.68, cz + .15], .065, ['#7a5ab8', '#2e8b57', '#c0392b'][j], 12)); });
      return a;
    });
    k.mm(g, 'frBalls', k.vc(.6), function () {
      var a = [], cols = ['#c0392b', '#2b2b2e', '#f2c414', '#2e6fd0', '#2b2b2e'];
      for (var i = 0; i < 5; i++) { var x = -.68 + i * .34, r = .12 - (i % 2) * .015; a.push(P.sp(r, x, .65 + r, cz + .02, cols[i], 12)); a.push(P.cy(r + .002, r + .002, .03, x, .65 + r - .015, cz + .02, '#f4f4f2', 12)); }
      return a;
    });
    k.mm(g, 'frBands', k.vc(.7), function () {
      var a = [], cols = ['#f2c414', '#e2483d', '#2e8b57', '#2e6fd0', '#1d1d20', '#7a5ab8'], ring = new T.TorusGeometry(.2, .012, 5, 16);
      for (var i = 0; i < 6; i++) a.push(P.geo(ring, -.7 + i * .28, 1.2, cz - .04, cols[i], [0, 0, 0], [.2, 1, 1]));
      return a;
    });
  };

  /* ---------- skeleton 1x1: stylised anatomy skeleton on a rolling stand, facing +z ---------- */
  M.skeleton = function (k, g, W, D, o) {
    var P = k.P, T = k.T, BONE = '#ebe3cf';
    k.mm(g, 'skStand', k.mat('#9aa0a6', .3, .6), function () {
      var a = [P.cy(.016, .016, 1.86, 0, .05, -.12, '#fff', 8), P.tube([0, 1.9, -.12], [0, 1.9, -.02], .012, '#fff', 6), P.tube([0, 1.0, -.12], [0, 1.0, -.02], .012, '#fff', 6)];
      for (var i = 0; i < 5; i++) { var an = i * PI * 2 / 5 + PI / 2; a.push(P.tube([0, .07, -.12], [Math.cos(an) * .3, .03, -.12 + Math.sin(an) * .3], .015, '#fff', 6)); a.push(P.sp(.025, Math.cos(an) * .3, .025, -.12 + Math.sin(an) * .3, '#fff', 6)); }
      return a;
    });
    k.mm(g, 'skBones', k.mat(BONE, .55), function () {
      var a = [];
      a.push(P.sp(.095, 0, 1.69, .0, '#fff', 14, [.85, 1, 1])); a.push(P.rb(.1, .05, .09, .02, 0, 1.55, .035)); a.push(P.box(.06, .02, .02, 0, 1.6, .09));
      for (var i = 0; i < 17; i++) { var y = 1.02 + i * .033, cz = -.035 - Math.sin(i / 16 * PI) * .02; a.push(P.cy(.022, .022, .022, 0, y, cz, '#fff', 8)); }
      for (i = 0; i < 6; i++) { var R = .085 + Math.sin((i + 1) / 7 * PI) * .04; a.push(P.geo(ringGeo(T, 'rib' + i, R, .009, PI * 2 - .9, 14), 0, 1.42 - i * .045, .0, '#fff', [-PI / 2 - .25, 0, 0], [1.15, .82, 1])); }
      a.push(P.box(.028, .19, .015, 0, 1.22, .1, '#fff', [.15, 0, 0]));
      a.push(P.geo(ringGeo(T, 'pelvis', .085, .035, PI * 2 - 1.2, 14), 0, .99, -.01, '#fff', [-PI / 2 + .35, 0, 0], [1.3, .8, 1]));
      [-1, 1].forEach(function (s) {
        a.push(P.tube([s * .02, 1.47, .06], [s * .16, 1.49, -.0], .011, '#fff', 6));
        a.push(P.sp(.03, s * .17, 1.46, -.01, '#fff', 8)); a.push(P.tube([s * .17, 1.46, -.01], [s * .21, 1.18, .0], .017, '#fff', 8)); a.push(P.sp(.022, s * .21, 1.18, .0, '#fff', 8));
        a.push(P.tube([s * .2, 1.18, .0], [s * .22, .93, .05], .011, '#fff', 6)); a.push(P.tube([s * .225, 1.18, .0], [s * .25, .93, .045], .009, '#fff', 6));
        a.push(P.sp(.035, s * .24, .86, .055, '#fff', 8, [.55, 1.3, .35]));
        a.push(P.sp(.032, s * .09, .95, .01, '#fff', 8)); a.push(P.tube([s * .09, .95, .01], [s * .1, .53, .02], .02, '#fff', 8)); a.push(P.sp(.03, s * .1, .52, .025, '#fff', 8));
        a.push(P.tube([s * .1, .52, .02], [s * .1, .11, .0], .017, '#fff', 8)); a.push(P.tube([s * .125, .5, .0], [s * .125, .12, -.01], .008, '#fff', 6));
        a.push(P.rb(.07, .035, .19, .015, s * .105, .07, .05));
      });
      return a;
    });
    k.mm(g, 'skDark', k.mat('#3a342c', .8), function () {
      return [P.sp(.022, -.034, 1.695, .074, '#fff', 8), P.sp(.022, .034, 1.695, .074, '#fff', 8), P.sp(.013, 0, 1.645, .088, '#fff', 6, [1, 1.3, .6])];
    });
  };

  /* ---------- cryo 1x1: cryotherapy cabin (frosted glass cylinder, blue glow) ---------- */
  M.cryo = function (k, g, W, D, o) {
    var P = k.P, B = k.B, T = k.T, R = .4;
    k.Cy(g, .46, .47, .1, 0, 0, 0, '#dfe4e7', { r: .5, seg: 20 });
    k.Cy(g, R, R, .5, 0, .1, 0, '#f4f6f7', { r: .3, seg: 20 });
    k.Cy(g, R - .09, R - .09, 1.22, 0, .6, 0, '#000', { mat: k.emis('#16467a', '#3fa8ff', 1.2), seg: 18 }).castShadow = false;
    var fr = k.tmat('cryoGlass', function () {
      var t = k.ctex('frostT', 64, 128, function (c, w, h) {
        var gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,.55)'); gr.addColorStop(.5, 'rgba(255,255,255,.25)'); gr.addColorStop(1, 'rgba(255,255,255,.8)');
        c.fillStyle = gr; c.fillRect(0, 0, w, h); var r = rng(8); c.fillStyle = 'rgba(255,255,255,.5)';
        for (var i = 0; i < 160; i++) c.fillRect(r() * w, h * .55 + r() * h * .45, 1.5, 1.5);
      });
      return new T.MeshStandardMaterial({ color: '#e4f4ff', map: t, transparent: true, opacity: .75, roughness: .25, emissive: '#2a7fd0', emissiveIntensity: .35, side: T.DoubleSide, depthWrite: false });
    });
    var gl = new T.Mesh(new T.CylinderGeometry(R, R, 1.25, 20, 1, true), fr); gl.position.set(0, .6 + .625, 0); gl.renderOrder = 2; g.add(gl);
    k.Cy(g, R + .02, R, .2, 0, 1.85, 0, '#f4f6f7', { r: .3, seg: 20 });
    k.torus(g, R + .005, .018, 0, 1.84, 0, '#000', { mat: k.emis('#bfe6ff', '#4fb8ff', 2), seg: 20 }, PI / 2, 0, 0).castShadow = false;
    k.mm(g, 'cryoTrim', k.mat('#c9ced4', .2, .7), function () {
      return [P.box(.025, .5, .03, .14, .95, R - .005), P.box(.02, 1.25, .015, -.2, .6, R - .06, '#fff', [0, -.5, 0]), P.cy(R + .005, R + .005, .02, 0, .59, 0, '#fff', 20)];
    });
    var pnl = B(g, .22, .14, .02, -.12, .32, R - .02, '#000', { mat: k.emis('#0e2a4a', '#4fb8ff', .9), sharp: true }); pnl.rotation.x = -.3;
    var st = k.tmat('cryoMist', function () { return new T.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: .35, roughness: 1, depthWrite: false }); });
    k.mm(g, 'cryoMist', st, function () {
      return [P.sp(.12, .12, 2.1, .05, '#fff', 8), P.sp(.09, -.05, 2.2, -.05, '#fff', 8), P.sp(.07, .02, 2.32, .03, '#fff', 8)];
    }).castShadow = false;
  };

  /* ================= AGENT'S OFFICE ================= */
  var WALN = '#3a2416';

  /* ---------- execdesk 3x1: executive desk, agent's chair behind on -z, visitors on +z ---------- */
  M.execdesk = function (k, g, W, D, o) {
    var P = k.P, B = k.B, ty = .76, dz = .16, wm = k.wood(WALN, .4);
    k.mm(g, 'edDesk', wm, function () {
      return [P.box(2.4, .05, .64, 0, ty - .05, dz), P.box(.5, ty - .05, .58, -.92, 0, dz), P.box(.5, ty - .05, .58, .92, 0, dz), P.box(1.34, .5, .03, 0, .2, dz + .26)];
    });
    k.mm(g, 'edDrawers', k.wood('#4a2f1e', .4), function () {
      var a = [];
      [-.92, .92].forEach(function (x) { for (var i = 0; i < 3; i++) a.push(P.box(.44, .2, .02, x, .06 + i * .22, dz - .3)); a.push(P.box(.46, ty - .1, .02, x, .02, dz + .3)); });
      return a;
    });
    k.mm(g, 'edPulls', k.mat(BRS, .3, .7), function () {
      var a = []; [-.92, .92].forEach(function (x) { for (var i = 0; i < 3; i++) a.push(P.box(.14, .015, .02, x, .15 + i * .22, dz - .32)); }); return a;
    });
    B(g, 1.0, .004, .46, 0, ty, dz - .04, '#0c1a12', { r: .55, sharp: true });
    B(g, .36, .015, .25, 0, ty + .004, dz - .06, '#2b2b2e', { r: .3, m: .5, sharp: true });
    var lid = B(g, .36, .24, .01, 0, ty + .015, dz + .07, '#3a3d42', { r: .3, m: .6, sharp: true }); lid.rotation.x = .22;
    var scr = B(g, .32, .2, .003, 0, ty + .035, dz + .062, '#000', { mat: k.emis('#10202e', '#4a7fb0', .7), sharp: true }); scr.rotation.x = .22;
    k.mm(g, 'edDocs', k.vc(.8), function () {
      return [P.box(.24, .03, .32, .62, ty, dz - .05, '#f6f3ea', [0, .12, 0]), P.box(.24, .012, .32, .64, ty + .03, dz - .04, '#5a1e16', [0, -.06, 0]),
        P.box(.21, .004, .3, -.42, ty, dz - .08, '#f6f3ea', [0, -.2, 0]), P.box(.12, .03, .2, .3, ty, dz + .2, '#1d1d20'), P.box(.1, .02, .05, .3, ty + .03, dz + .17, '#2b2b2e', [-.3, 0, 0])];
    });
    k.mm(g, 'edPens', k.vc(.35, .3), function () {
      return [P.cy(.035, .035, .1, -.66, ty, dz + .12, '#2b2b2e', 12), P.cy(.004, .004, .14, -.67, ty + .03, dz + .11, BRS, 6, [.2, 0, .15]), P.cy(.004, .004, .14, -.65, ty + .03, dz + .13, '#1d1d20', 6, [-.15, 0, -.1]),
        P.cy(.004, .004, .14, -.65, ty + .03, dz + .11, '#c0392b', 6, [.1, 0, -.2]), P.cy(.045, .04, .09, .62, ty + .042, dz - .25, '#f4f1ea', 12), P.cy(.04, .04, .004, .62, ty + .125, dz - .25, '#4a2a14', 12)];
    });
    var np = signTex(k, 'agentPlate', 256, 64, '#1a1a1c', '#d8b25a', ['SPORTS MANAGEMENT'], 'Georgia, serif');
    var pl = B(g, .36, .08, .04, .3, ty, dz + .28, '#fff', { mat: k.texMat('agentPlateM', np, { roughness: .35, metalness: .3 }), sharp: true }); pl.rotation.x = -.35;
    k.Cy(g, .06, .07, .02, -.95, ty, dz + .05, BRS, BR);
    k.tube(g, [-.95, ty + .02, dz + .05], [-.95, ty + .3, dz + .05], .008, BRS, BR);
    var sh = k.rc(g, .05, .05, .26, -.95, ty + .32, dz + .02, '#fff', { mat: k.emis('#1f5f3e', '#2a8f55', .35, .2), seg: 14 }, 0, 0, PI / 2); sh.scale.set(1, 1, .7);
    officeChair(k, g, 'exec', 0, -.17, 0, '#2a1a14', true);
    g.userData.seats = [[0, -.17, 0]]; g.userData.seatH = .5;
  };

  /* ---------- visitchair 1x1: leather visitor armchair, facing +z ---------- */
  M.visitchair = function (k, g, W, D, o) {
    var P = k.P, col = o.col || '#33160b';
    k.mm(g, 'vcLegs', k.mat('#c9ced4', .25, .8), function () { var a = []; legs4(k, null, .3, .28, function (x, z) { a.push(P.cy(.022, .016, .14, x, 0, z, '#fff', 8)); }); return a; });
    k.mm(g, 'vcBody', k.mat(col, .42), function () {
      return [P.rb(.76, .2, .72, .04, 0, .14, 0), P.rb(.12, .44, .72, .05, -.32, .14, 0), P.rb(.12, .44, .72, .05, .32, .14, 0),
        P.rb(.54, .6, .14, .05, 0, .3, -.28, '#fff', [-.08, 0, 0])];
    });
    k.mm(g, 'vcCush', k.mat(k.sh(col, 1.15), .45), function () { return [P.rb(.52, .12, .56, .05, 0, .34, .06), P.rb(.48, .4, .1, .05, 0, .46, -.19, '#fff', [-.1, 0, 0])]; });
    k.mm(g, 'vcPiping', k.mat(BRS, .3, .7), function () { var a = []; for (var i = 0; i < 6; i++) { a.push(P.sp(.008, -.385, .2 + i * .065, .34, '#fff', 4)); a.push(P.sp(.008, .385, .2 + i * .065, .34, '#fff', 4)); } return a; });
    g.userData.seats = [[0, .06, 0]]; g.userData.seatH = .46;
  };

  /* ---------- leathersofa 2x1: chesterfield-style sofa, two seats facing +z ---------- */
  M.leathersofa = function (k, g, W, D, o) {
    var P = k.P, B = k.B, col = o.col || '#2c0905', lm = k.mat(col, .4);
    k.mm(g, 'lsFeet', k.wood('#2a1c15', .5), function () { var a = []; legs4(k, null, .86, .32, function (x, z) { a.push(P.cy(.045, .035, .1, x, 0, z, '#fff', 10)); }); return a; });
    k.mm(g, 'lsBody', lm, function () {
      return [P.rb(1.84, .26, .78, .04, 0, .1, 0), P.rb(.16, .42, .8, .05, -.86, .32, 0), P.rb(.16, .42, .8, .05, .86, .32, 0),
        P.tube([-.86, .74, -.4], [-.86, .74, .4], .1, '#fff', 14), P.tube([.86, .74, -.4], [.86, .74, .4], .1, '#fff', 14),
        P.rb(1.6, .44, .16, .05, 0, .34, -.32), P.tube([-.8, .76, -.33], [.8, .76, -.33], .09, '#fff', 14)];
    });
    var tt = k.ctex('tuftT', 256, 64, function (c, w, h) {
      c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(0,0,0,.22)'; c.lineWidth = 1.5;
      for (var i = -4; i < 20; i++) { c.beginPath(); c.moveTo(i * 16, 0); c.lineTo(i * 16 + 64, h); c.stroke(); c.beginPath(); c.moveTo(i * 16 + 64, 0); c.lineTo(i * 16, h); c.stroke(); }
      c.fillStyle = 'rgba(255,255,255,.12)'; for (i = 0; i < 16; i++) c.fillRect(i * 16 + 4, 0, 6, h);
    });
    B(g, 1.56, .38, .01, 0, .4, -.235, '#fff', { mat: k.texMat('tuftM' + col, tt, { roughness: .4, color: col }), sharp: true });
    k.mm(g, 'lsButtons', k.mat(k.sh(col, .6), .4), function () {
      var a = []; for (var r = 0; r < 3; r++) for (var i = 0; i < 9 - (r % 2); i++) a.push(P.sp(.012, -.7 + i * .175 + (r % 2) * .0875, .5 + r * .1, -.228, '#fff', 6)); return a;
    });
    k.mm(g, 'lsCush', k.mat(k.sh(col, 1.1), .42), function () { return [P.rb(.79, .12, .6, .05, -.4, .36, .08), P.rb(.79, .12, .6, .05, .4, .36, .08)]; });
    g.userData.seats = [[-.4, .08, 0], [.4, .08, 0]]; g.userData.seatH = .48;
  };

  function magCover(k, i) {
    return k.ctex('magcover' + i, 96, 128, function (c, w, h) {
      var bgs = ['#1f3a6b', '#f4f1ea', '#1d1d20'], fgs = ['#f2c14e', '#c8102e', '#f4f4f2'];
      c.fillStyle = bgs[i]; c.fillRect(0, 0, w, h); c.fillStyle = i === 1 ? '#1d1d20' : '#c8102e'; c.fillRect(0, 0, w, 26);
      c.fillStyle = '#fff'; c.font = '900 20px Arial, sans-serif'; c.textAlign = 'center'; c.fillText(['KICK!', 'GOAL', 'PITCH'][i], w / 2, 20);
      c.fillStyle = fgs[i]; c.beginPath(); c.arc(w * .5, 52, 11, 0, 7); c.fill(); c.fillRect(w * .5 - 18, 64, 36, 44);
      c.fillStyle = '#fff'; c.font = '700 10px Arial, sans-serif'; c.fillText(['TRANSFER', 'TOP 50', 'DERBY'][i], w / 2, 116); c.fillText(['SPECIAL', 'AGENTS', 'DAY'][i], w / 2, 126);
    });
  }

  /* ---------- glasstable 1x1: glass coffee table with magazines ---------- */
  M.glasstable = function (k, g, W, D, o) {
    var P = k.P, B = k.B, ty = .42;
    k.mm(g, 'gtFrame', k.mat('#1d1d20', .3, .6), function () {
      var a = []; legs4(k, null, .4, .26, function (x, z) { a.push(P.box(.03, ty - .02, .03, x, 0, z)); });
      a.push(P.box(.83, .02, .03, 0, ty - .04, -.26)); a.push(P.box(.83, .02, .03, 0, ty - .04, .26)); a.push(P.box(.03, .02, .55, -.4, ty - .04, 0)); a.push(P.box(.03, .02, .55, .4, ty - .04, 0));
      return a;
    });
    B(g, .8, .025, .52, 0, .12, 0, WALN, { mat: k.wood(WALN, .45) });
    var gm = k.tmat('glassTint', function () { return new k.T.MeshStandardMaterial({ color: '#bfe3e8', transparent: true, opacity: .4, roughness: .05, metalness: .2, depthWrite: false }); });
    var top = B(g, .92, .02, .64, 0, ty - .02, 0, '#fff', { mat: gm, rd: .008 }); top.castShadow = false; top.renderOrder = 2;
    var m0 = B(g, .2, .008, .27, -.18, ty, .05, '#fff', { mat: k.texMat('magM0', magCover(k, 0), { roughness: .4 }), sharp: true }); m0.rotation.y = .25;
    var m1 = B(g, .2, .008, .27, -.08, ty + .008, .02, '#fff', { mat: k.texMat('magM1', magCover(k, 1), { roughness: .4 }), sharp: true }); m1.rotation.y = -.2;
    k.mm(g, 'gtStack', k.vc(.6), function () {
      var a = [], cols = ['#c8102e', '#f4f1ea', '#1f3a6b', '#2e8b57', '#1d1d20'];
      for (var i = 0; i < 5; i++) a.push(P.box(.22, .012, .29, .15, .145 + i * .013, .0, cols[i], [0, (i % 3 - 1) * .08, 0]));
      return a;
    });
    k.add(g, k.lathe('bowl', LATHE.bowl, 14), '#2b2b2e', { r: .3 }, .25, ty, -.12);
    k.Sp(g, .04, .25, ty + .04, -.12, '#fff', { mat: k.ballMat(), seg: 12 });
  };

  /* ---------- shelfwall 3x1: wall shelving with binders, books, framed signed shirt, trophy ---------- */
  M.shelfwall = function (k, g, W, D, o) {
    var B = k.B, P = k.P, hz = D / 2, bz = -hz, cz = -hz + .2, Ht = 2.3, wm = k.wood(WALN, .45);
    B(g, 2.9, Ht, .03, 0, 0, bz + .015, '#24170f', { mat: k.wood('#24170f', .55) });
    k.mm(g, 'swFrame', wm, function () {
      var a = [];
      [-1.43, -.5, .5, 1.43].forEach(function (x) { a.push(P.box(.05, Ht, .37, x, 0, cz)); });
      a.push(P.box(2.92, .05, .39, 0, Ht, cz)); a.push(P.box(2.86, .04, .37, 0, .72, cz)); a.push(P.box(2.86, .06, .36, 0, 0, cz));
      [1.18, 1.64].forEach(function (y) { a.push(P.box(.88, .04, .35, -.965, y, cz)); a.push(P.box(.88, .04, .35, .965, y, cz)); });
      return a;
    });
    k.mm(g, 'swDoors', k.wood('#4a2f1e', .4), function () { var a = []; for (var i = 0; i < 4; i++) a.push(P.box(.69, .64, .02, -1.07 + i * .713, .07, cz + .18)); return a; });
    k.mm(g, 'swKnobs', k.mat(BRS, .3, .7), function () { var a = []; for (var i = 0; i < 4; i++) a.push(P.box(.015, .12, .02, -1.07 + i * .713 + (i % 2 ? -.3 : .3), .38, cz + .2)); return a; });
    var shirt = k.ctex('signedShirt', 192, 256, function (c, w, h) {
      c.fillStyle = '#121a2e'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#c8102e'; c.beginPath();
      c.moveTo(62, 30); c.lineTo(80, 24); c.quadraticCurveTo(96, 40, 112, 24); c.lineTo(130, 30); c.lineTo(176, 62); c.lineTo(160, 98); c.lineTo(140, 88);
      c.lineTo(140, 214); c.lineTo(52, 214); c.lineTo(52, 88); c.lineTo(32, 98); c.lineTo(16, 62); c.closePath(); c.fill();
      c.fillStyle = '#f4f4f2'; c.fillRect(52, 205, 88, 9); c.beginPath(); c.moveTo(80, 24); c.quadraticCurveTo(96, 40, 112, 24); c.quadraticCurveTo(96, 34, 80, 24); c.fill();
      c.font = '900 64px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('10', 96, 132);
      c.strokeStyle = '#111'; c.lineWidth = 2.6; c.beginPath(); c.moveTo(60, 182);
      c.bezierCurveTo(70, 160, 78, 196, 88, 172); c.bezierCurveTo(96, 156, 100, 192, 112, 176); c.bezierCurveTo(120, 166, 126, 186, 140, 170); c.stroke();
      c.beginPath(); c.moveTo(64, 190); c.lineTo(134, 186); c.stroke();
      c.fillStyle = '#c9a24a'; c.fillRect(76, 232, 40, 12);
    });
    B(g, .82, 1.1, .05, 0, .86, bz + .055, '#c9a24a', { r: .3, m: .65 });
    B(g, .72, 1.0, .006, 0, .91, bz + .082, '#fff', { mat: k.texMat('signedShirtM', shirt, { roughness: .6 }), sharp: true });
    k.mm(g, 'swLed', k.emis('#000', '#ffcf8a', 1.4), function () {
      return [P.box(.82, .012, .02, -.965, 1.165, cz + .15), P.box(.82, .012, .02, .965, 1.165, cz + .15), P.box(.82, .012, .02, -.965, 1.625, cz + .15), P.box(.82, .012, .02, .965, 1.625, cz + .15), P.box(.6, .012, .02, 0, 2.27, cz + .1)];
    }).castShadow = false;
    k.mm(g, 'swBinders', k.vc(.55), function () {
      var a = [], cols = ['#1d1d20', '#1f3a6b', '#1d1d20', '#5a1e16', '#1f3a6b', '#1d1d20', '#2e4a3a'];
      [[-1.36, .76], [.58, 1.68]].forEach(function (s, j) {
        for (var i = 0; i < 7; i++) { var x = s[0] + i * .075; a.push(P.box(.065, .32, .27, x + .03, s[1], cz, cols[(i + j * 3) % 7])); a.push(P.box(.045, .08, .006, x + .03, s[1] + .17, cz + .136, '#f4f1ea')); }
      });
      return a;
    });
    k.mm(g, 'swBooks', k.vc(.75), function () {
      var a = [], r = rng(44), cols = ['#7a2e22', '#2a4a6b', '#c9b48a', '#3a5a3a', '#1d1d20', '#8a6a3a', '#5a3a6a'];
      [[-1.38, 1.22, 8], [.56, .76, 8]].forEach(function (s) {
        var x = s[0];
        for (var i = 0; i < s[2]; i++) { var bw = .035 + r() * .03, bh = .22 + r() * .1; a.push(P.box(bw, bh, .2, x + bw / 2, s[1], cz - .02, cols[(i * 3) % 7])); x += bw + .004; }
        a.push(P.box(.24, .04, .18, x + .2, s[1], cz - .02, cols[1])); a.push(P.box(.22, .035, .17, x + .2, s[1] + .04, cz - .02, cols[2]));
      });
      return a;
    });
    var cup = k.lathe('cupA', LATHE.cupA, 14);
    k.mm(g, 'swTrophy', k.mat('#e3b23c', .22, .9, '#5a3e00', .35), function () { return [P.geo(cup, .95, 1.29, cz, '#fff', null, [1.25, 1.25, 1.25])]; });
    k.B(g, .14, .07, .14, .95, 1.22, cz, '#1d1d20', { r: .4 });
    k.Sp(g, .11, -.85, 1.79, cz, '#fff', { mat: k.ballMat(), seg: 16 });
    k.Cy(g, .05, .06, .03, -.85, 1.68, cz, '#d8dde3', { r: .2, m: .7, seg: 12 });
  };

  /* ---------- citywindow 3x1: floor-to-ceiling window with evening skyline (emissive), against the back wall ---------- */
  M.citywindow = function (k, g, W, D, o) {
    var B = k.B, P = k.P, T = k.T, hz = D / 2, z0 = -hz + .06, ww = 2.9, wh = 2.65;
    var tex = k.ctex('skylineT', 512, 512, function (c, w, h) {
      var gr = c.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#0f1534'); gr.addColorStop(.4, '#33285a'); gr.addColorStop(.66, '#a24f6e'); gr.addColorStop(.8, '#ef8f58'); gr.addColorStop(.92, '#f7c27a');
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      var r = rng(101); c.fillStyle = 'rgba(255,255,255,.8)';
      for (var i = 0; i < 40; i++) c.fillRect(r() * w, r() * h * .3, 1.4, 1.4);
      c.fillStyle = 'rgba(255,240,210,.9)'; c.beginPath(); c.arc(w * .78, h * .2, 14, 0, 7); c.fill();
      function layer(col, minH, maxH, lp, wc) {
        var x = -10;
        while (x < w) {
          var bw = 22 + r() * 46, bh = minH + r() * (maxH - minH), y0 = h - bh;
          c.fillStyle = col; c.fillRect(x, y0, bw, bh);
          if (r() < .3) c.fillRect(x + bw * .45, y0 - 18, 3, 18);
          for (var yy = y0 + 6; yy < h - 6; yy += 9) for (var xx = x + 4; xx < x + bw - 5; xx += 7) if (r() < lp) { c.fillStyle = wc[Math.floor(r() * wc.length)]; c.fillRect(xx, yy, 3.5, 4.5); }
          c.fillStyle = col; x += bw + 2 + r() * 6;
        }
      }
      layer('#3a2f5a', 120, 260, .25, ['rgba(255,214,140,.55)', 'rgba(180,210,255,.45)']);
      c.fillStyle = 'rgba(255,255,255,.18)'; c.beginPath(); c.ellipse(w * .32, h - 128, 70, 22, 0, 0, 7); c.fill();
      c.fillStyle = '#1d1a33'; c.beginPath(); c.ellipse(w * .32, h - 118, 64, 18, 0, 0, PI); c.fill(); c.fillRect(w * .32 - 64, h - 118, 128, 118);
      c.fillStyle = '#fff4d0'; for (i = 0; i < 4; i++) { c.fillRect(w * .32 - 70 + i * 46, h - 175, 4, 40); c.fillRect(w * .32 - 76 + i * 46, h - 178, 16, 6); }
      layer('#16142a', 60, 210, .35, ['#ffd98a', '#ffe9b8', '#9fd0ff', '#ffb870']);
    });
    var sm = k.tmat('skylineM', function () { return new T.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: .9, roughness: .15 }); });
    B(g, ww - .08, wh - .1, .01, 0, .05, z0 - .02, '#fff', { mat: sm, sharp: true });
    var gl = B(g, ww - .08, wh - .1, .008, 0, .05, z0 + .01, '#fff', { mat: k.glass(), sharp: true }); gl.castShadow = false; gl.renderOrder = 2;
    k.mm(g, 'cwFrame', k.mat('#26272b', .35, .6), function () {
      return [P.box(ww, .06, .1, 0, 0, z0), P.box(ww, .06, .1, 0, wh - .06, z0), P.box(.06, wh, .1, -ww / 2 + .03, 0, z0), P.box(.06, wh, .1, ww / 2 - .03, 0, z0),
        P.box(.04, wh, .08, -.48, 0, z0), P.box(.04, wh, .08, .48, 0, z0), P.box(ww, .04, .08, 0, .38, z0)];
    });
    B(g, ww, .04, .2, 0, .0, z0 + .1, '#d8d4cc', { r: .3 });
  };

  /* ---------- watercooler 1x1 ---------- */
  M.watercooler = function (k, g, W, D, o) {
    var B = k.B, P = k.P, T = k.T, cz = -.06;
    B(g, .34, .98, .34, 0, 0, cz, '#eef0f1', { r: .4 });
    B(g, .26, .3, .02, 0, .5, cz + .17, '#9aa0a6', { r: .35, m: .4 });
    k.mm(g, 'wcBits', k.vc(.4, .2), function () {
      return [P.box(.22, .03, .12, 0, .48, cz + .2, '#3a3a3e'), P.box(.045, .05, .05, -.06, .7, cz + .2, '#2e6fd0'), P.box(.045, .05, .05, .06, .7, cz + .2, '#d23a2c'),
        P.cy(.1, .12, .04, 0, .98, cz, '#d9dde1', 16), P.cy(.04, .04, .3, .21, .5, cz + .05, '#f4f4f2', 12), P.cy(.042, .03, .06, .21, .44, cz + .05, '#f4f4f2', 12),
        P.box(.12, .04, .02, 0, .9, cz + .171, '#2e6fd0')];
    });
    var bm = k.tmat('coolerBottle', function () { return new T.MeshStandardMaterial({ color: '#7fc4ec', transparent: true, opacity: .6, roughness: .08, metalness: .1, depthWrite: false }); });
    var b = k.add(g, k.lathe('coolBottle', [[0, 0], [.035, 0], [.035, .06], [.12, .11], [.135, .15], [.135, .27], [.125, .3], [.135, .33], [.135, .45], [.11, .5], [0, .51]], 18), '#fff', { mat: bm }, 0, 1.0, cz);
    b.castShadow = false; b.renderOrder = 2;
    k.Cy(g, .118, .118, .3, 0, 1.12, cz, '#3f9bd8', { r: .1, seg: 18 }).material = k.tmat('coolerWater', function () { return new T.MeshStandardMaterial({ color: '#3f9bd8', transparent: true, opacity: .5, roughness: .1, depthWrite: false }); });
  };

  /* ---------- plant2 1x1: tall fiddle-leaf fig in a modern pot ---------- */
  M.plant2 = function (k, g, W, D, o) {
    var P = k.P;
    k.add(g, k.lathe('pot2', [[0, 0], [.16, 0], [.18, .02], [.2, .42], [.205, .44], [.18, .44], [.175, .4], [0, .4]], 18), o.col || '#e8e6e1', { r: .7 });
    k.Cy(g, .18, .18, .02, 0, .38, 0, '#3b2a1e', { r: 1, seg: 18 });
    k.mm(g, 'figTrunk', k.mat('#6d5a48', .9), function () {
      return [P.tube([0, .38, 0], [.03, 1.02, .01], .026, '#fff', 8, .02), P.tube([.03, 1.0, .01], [-.02, 1.72, .03], .02, '#fff', 7, .012),
        P.tube([.03, .98, .01], [.15, 1.36, -.06], .014, '#fff', 6, .008), P.tube([-.0, 1.28, .02], [-.14, 1.52, .07], .012, '#fff', 6, .007)];
    });
    k.mm(g, 'figLeaves', k.vc(.6), function () {
      var a = [], cols = ['#24501b', '#2f6022', '#3a7030', '#1f4618'], r = rng(17), N = 34;
      for (var i = 0; i < N; i++) {
        var t = i / (N - 1), y = .72 + t * 1.08, yaw = i * 2.4 + r() * .3, len = .17 - t * .04, tilt = .3 + t * .55 + r() * .2, rad = .03 + (1 - t) * .05;
        var ox = Math.sin(yaw), oz = Math.cos(yaw), reach = rad + len * .85 * Math.cos(tilt);
        a.push(leafPart(k, ox * reach, y + Math.sin(tilt) * len * .85, oz * reach, yaw, tilt, len, len * .62, cols[i % 4]));
      }
      return a;
    });
  };

  /* ---------- contractbox 1x1: side table with contract folder, pen; football by the leg ---------- */
  M.contractbox = function (k, g, W, D, o) {
    var P = k.P, B = k.B, ty = .6, tx = -.06, tz = -.06;
    k.mm(g, 'cbTable', k.wood(WALN, .4), function () { return [P.cy(.32, .32, .04, tx, ty - .04, tz, '#fff', 20)]; });
    k.mm(g, 'cbBase', k.mat(BRS, .3, .7), function () {
      return [P.cy(.03, .03, ty - .06, tx, .02, tz, '#fff', 10), P.cy(.2, .22, .025, tx, 0, tz, '#fff', 20), P.tor(.315, .008, tx, ty - .04, tz, '#fff', [PI / 2, 0, 0], PI * 2, 20)];
    });
    var paper = k.ctex('contractT', 128, 176, function (c, w, h) {
      c.fillStyle = '#fbf8f0'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#1d1d20'; c.font = '700 15px Georgia, serif'; c.textAlign = 'center'; c.fillText('CONTRACT', w / 2, 22);
      c.fillStyle = '#8a8a8a'; for (var i = 0; i < 12; i++) c.fillRect(12, 34 + i * 9, w - 24 - (i * 13) % 30, 2.5);
      c.fillStyle = '#c9a24a'; c.beginPath(); c.arc(w - 28, h - 26, 10, 0, 7); c.fill();
      c.fillStyle = '#555'; c.fillRect(12, h - 24, 62, 1.5);
      c.strokeStyle = '#1f3a8a'; c.lineWidth = 2; c.beginPath(); c.moveTo(14, h - 28); c.bezierCurveTo(24, h - 42, 30, h - 18, 42, h - 34); c.stroke();
    });
    var fg = new k.T.Group(); fg.position.set(tx, ty, tz + .02); fg.rotation.y = -.25; g.add(fg);
    k.B(fg, .46, .012, .3, 0, 0, 0, '#4a2a18', { r: .45, rd: .005 });
    k.B(fg, .2, .004, .27, .11, .012, 0, '#fff', { mat: k.texMat('contractM', paper, { roughness: .9 }), sharp: true });
    k.B(fg, .2, .004, .27, -.11, .012, 0, '#f4f0e6', { r: .9, sharp: true });
    k.mm(fg, 'cbPen', k.vc(.25, .7), function () {
      return [P.tube([-.02, .022, -.09], [-.02, .022, .07], .007, '#1d1d20', 8), P.tube([-.02, .022, .07], [-.02, .022, .1], .007, BRS, 8, .001), P.box(.004, .006, .05, -.012, .028, -.06, BRS)];
    });
    k.Sp(g, .11, .33, .11, .33, '#fff', { mat: k.ballMat(), seg: 16 }).rotation.set(.4, .7, .2);
  };

  var KEYS = ['rtable2', 'rtable4', 'rbooth', 'rbar', 'rshelf', 'rpass', 'rhost', 'rplant',
    'palm', 'umbrella', 'lounger', 'kiosk', 'bgoal', 'volley', 'lifeguard', 'towel', 'sandcastle', 'rocks', 'kayak',
    'dtable6', 'cabinet', 'familywall', 'oldtv', 'radio', 'coatrack', 'kidtrophies',
    'tgoal', 'cones', 'ladder', 'mannequins', 'ballcart', 'tbench', 'tboard', 'sled', 'floodlight', 'wateresk',
    'treatbed', 'icetub', 'hydropool', 'massage', 'physiodesk', 'rehabbike', 'foamrack', 'skeleton', 'cryo',
    'execdesk', 'visitchair', 'leathersofa', 'glasstable', 'shelfwall', 'citywindow', 'watercooler', 'plant2', 'contractbox'];
  var SIZES = {
    rtable2: [1, 2], rtable4: [2, 2], rbooth: [2, 2], rbar: [3, 1], rshelf: [3, 1], rpass: [3, 1], rhost: [1, 1], rplant: [1, 1],
    palm: [1, 1], umbrella: [2, 2], lounger: [1, 2], kiosk: [2, 2], bgoal: [3, 1], volley: [3, 1], lifeguard: [2, 2], towel: [1, 2],
    sandcastle: [1, 1], rocks: [2, 1], kayak: [1, 2],
    dtable6: [2, 3], cabinet: [2, 1], familywall: [2, 1], oldtv: [1, 1], radio: [1, 1], coatrack: [1, 1], kidtrophies: [1, 1],
    tgoal: [4, 1], cones: [2, 2], ladder: [1, 3], mannequins: [2, 1], ballcart: [1, 1], tbench: [3, 1], tboard: [1, 1], sled: [1, 2], floodlight: [1, 1], wateresk: [1, 1],
    treatbed: [1, 2], icetub: [1, 1], hydropool: [3, 2], massage: [1, 2], physiodesk: [2, 1], rehabbike: [1, 1], foamrack: [2, 1], skeleton: [1, 1], cryo: [1, 1],
    execdesk: [3, 1], visitchair: [1, 1], leathersofa: [2, 1], glasstable: [1, 1], shelfwall: [3, 1], citywindow: [3, 1], watercooler: [1, 1], plant2: [1, 1], contractbox: [1, 1]
  };

  var PlaceModels = {
    keys: KEYS,
    sizes: SIZES,
    build: function (key, W, D, opts, H) {
      var T = H.T, g = new T.Group();
      var src = opts || {}, o = {};
      for (var n in src) o[n] = src[n];
      var tr = parseInt(o.tier, 10); o.tier = isNaN(tr) ? 0 : Math.max(0, Math.min(3, tr));
      if (!o.col) o.col = undefined;
      var sz = SIZES[key];
      W = +W || (sz ? sz[0] : 1); D = +D || (sz ? sz[1] : 1);
      var fn = Object.prototype.hasOwnProperty.call(M, key) ? M[key] : M.box;
      var k = kit(H);
      try { fn(k, g, W, D, o); }
      catch (e) {
        if (typeof console !== 'undefined') console.warn('PlaceModels: build failed for', key, e);
        while (g.children.length) g.remove(g.children[0]);
        g.userData = {};
        M.box(k, g, W, D, o);
      }
      g.userData.modelKey = key;
      return g;
    }
  };

  if (typeof window !== 'undefined') window.PlaceModels = PlaceModels;
  if (typeof module !== 'undefined' && module.exports) module.exports = PlaceModels;
})();
