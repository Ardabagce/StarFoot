/* StarFoot – procedural models for visitable places (restaurant, beach, parents' house, ..., barber, tailor, spa, sports psychologist). three.js r149, global THREE.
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
    B(g, 1.66, 2.1, .04, 0, .08, -.895, '#fff', { mat: k.texMat('deckM', deck, { roughness: .9 }) });
    var bam = k.ctex('bamboo', 256, 64, function (g2, w, h) {
      g2.fillStyle = '#c9a463'; g2.fillRect(0, 0, w, h);
      for (var i = 0; i < 16; i++) { g2.fillStyle = 'rgba(90,60,20,.4)'; g2.fillRect(i * 16, 0, 2, h); g2.fillStyle = 'rgba(255,240,200,.25)'; g2.fillRect(i * 16 + 5, 0, 4, h); g2.fillStyle = 'rgba(90,60,20,.35)'; g2.fillRect(i * 16, (i * 23) % 40 + 10, 16, 2); }
    });
    B(g, 1.7, .92, .36, 0, .08, .16, '#fff', { mat: k.texMat('bambooM', bam, { roughness: .8 }) });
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
    k.B(g, 2.9, .009, .06, 0, 0, fz + .12, '#2e6fd0', { r: .9, sharp: true });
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
      return [P.cy(.015, .015, .9, .65, py + 1.1, -.55, '#d9dde1', 6), P.box(.004, .26, .38, .65, py + 1.7, -.36, RED), P.box(.01, .09, .388, .65, py + 1.79, -.36, '#f2c14e')];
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
    B(g, cw - .1, .95, .02, 0, .92, cz - .195, '#e8dcc6', { r: .9 });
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
      a.push(P.cy(.12, .12, .009, -.3, 0, .82, '#ff4d00', 16));
      a.push(P.cy(.12, .12, .009, .3, 0, .82, '#ffc400', 16));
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
        P.box(.1, .04, .03, .28, -.325, .045, '#2b2b2e'), P.box(.104, .015, .034, .28, -.29, .045, '#e9e4d6')];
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
    k.mm(g, 'tbdRollBr', k.mat('#9aa0a6', .3, .6), function () { return [P.box(.02, .1, .06, -.275, .48, .86), P.box(.02, .1, .06, .275, .48, .86)]; });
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
    B(g, 1.87, .065, .025, 0, 1.64, -hz + .0135, TEAL, { r: .5 });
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
        P.box(.21, .004, .3, -.42, ty + .004, dz - .08, '#f6f3ea', [0, -.2, 0]), P.box(.12, .03, .2, .3, ty, dz + .2, '#1d1d20'), P.box(.1, .02, .05, .3, ty + .03, dz + .17, '#2b2b2e', [-.3, 0, 0])];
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
    B(g, ww - .01, .04, .2, 0, .0, z0 + .1, '#d8d4cc', { r: .3 });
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
    k.Cy(g, .18, .18, .02, 0, .386, 0, '#3b2a1e', { r: 1, seg: 18 });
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

  /* ================= shared helpers for stadium / mall / showroom / club / school / airport ================= */
  var GOLD = '#e3b23c', CHR = { r: .2, m: .85 };
  function goldMat(k) { return k.mat(GOLD, .22, .9, '#5a3e00', .35); }
  function silverMat(k) { return k.mat('#d8dde3', .2, .9, '#2a2e33', .3); }
  /* canvas texture used as both colour and emissive map (screens, signs, lit panels) */
  function glowMat(k, key, tex, ei, extra) {
    return k.tmat(key, function () {
      var p = { map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: ei, roughness: .25 }, n;
      if (extra) for (n in extra) p[n] = extra[n];
      return new k.T.MeshStandardMaterial(p);
    });
  }
  function lum(T, col) { var c = new T.Color(col); return c.r * .3 + c.g * .59 + c.b * .11; }
  /* football shirt front on a transparent canvas (128x160); number white (dark on light shirts) */
  function shirtTex(k, col, num, signed) {
    return k.ctex('shirt' + col + '_' + num + (signed ? 's' : ''), 128, 160, function (c, w, h) {
      c.clearRect(0, 0, w, h);
      var fg = lum(k.T, col) > .62 ? '#1d1d20' : '#ffffff';
      c.save(); c.translate(4, 4); c.scale(.75, .78); c.translate(-16, -24);
      c.fillStyle = col; c.beginPath();
      c.moveTo(62, 30); c.lineTo(80, 24); c.quadraticCurveTo(96, 40, 112, 24); c.lineTo(130, 30); c.lineTo(176, 62); c.lineTo(160, 98); c.lineTo(140, 88);
      c.lineTo(140, 214); c.lineTo(52, 214); c.lineTo(52, 88); c.lineTo(32, 98); c.lineTo(16, 62); c.closePath(); c.fill();
      c.fillStyle = 'rgba(0,0,0,.14)'; c.fillRect(52, 88, 10, 126); c.fillRect(130, 88, 10, 126);
      c.strokeStyle = fg; c.lineWidth = 7; c.beginPath(); c.moveTo(176, 62); c.lineTo(160, 98); c.moveTo(16, 62); c.lineTo(32, 98); c.stroke();
      c.lineWidth = 6; c.beginPath(); c.moveTo(80, 25); c.quadraticCurveTo(96, 44, 112, 25); c.stroke();
      c.fillStyle = fg; c.font = '900 70px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(num), 96, 136);
      if (signed) {
        c.strokeStyle = fg === '#ffffff' ? '#101014' : '#1f3a8a'; c.lineWidth = 3; c.beginPath(); c.moveTo(60, 186);
        c.bezierCurveTo(70, 162, 78, 198, 88, 174); c.bezierCurveTo(96, 158, 100, 194, 112, 178); c.bezierCurveTo(120, 168, 126, 188, 138, 172); c.stroke();
        c.beginPath(); c.moveTo(64, 196); c.lineTo(134, 190); c.stroke();
      }
      c.restore();
    });
  }
  function shirtMat(k, col, num, signed) {
    return k.texMat('shirtM' + col + '_' + num + (signed ? 's' : ''), shirtTex(k, col, num, signed), { roughness: .85, alphaTest: .5, side: k.T.DoubleSide });
  }
  function planeGeo(T, w, h) {
    var key = 'plane' + w + 'x' + h;
    if (!GEOS[key]) { GEOS[key] = new T.PlaneGeometry(w, h); GEOS[key].userData.cached = true; }
    return GEOS[key];
  }
  /* big trophy cup profile (lathe), ~.74 tall at scale 1 */
  var BIGCUP = [[0, 0], [.15, 0], [.15, .05], [.11, .07], [.09, .12], [.045, .17], [.035, .3], [.06, .34], [.12, .41], [.16, .52], [.18, .64], [.19, .74], [.175, .74], [.165, .66], [.15, .56], [0, .5]];

  /* ================= STADIUM: locker room, players' tunnel, trophy museum ================= */

  /* ---------- lockers 3x1: 4 open wooden locker cubicles against the back wall, shirts 7/9/10/11 + boots ---------- */
  M.lockers = function (k, g, W, D, o) {
    var P = k.P, B = k.B, hz = D / 2, bz = -hz, dep = .5, cz = bz + dep / 2, Ht = 2.1, n = 4, cw = 2.88 / n, x0 = -1.44;
    var col = o.col || '#c8102e', wood = '#9a6a42', nums = [7, 9, 10, 11];
    B(g, 2.87, Ht, .03, 0, 0, bz + .02, k.sh(col, .42), { r: .85 });
    k.mm(g, 'lkFrame', k.wood(wood, .5), function () {
      var a = [];
      for (var i = 0; i <= n; i++) a.push(P.box(.04, Ht, dep, x0 + i * cw + (i === 0 ? .02 : (i === n ? -.02 : 0)), 0, cz));
      a.push(P.box(2.92, .07, dep + .02, 0, Ht, cz + .01)); a.push(P.box(2.88, .035, dep - .02, 0, 1.76, cz - .01));
      a.push(P.box(2.88, .045, dep, 0, .34, cz)); a.push(P.box(2.88, .3, .03, 0, 0, bz + dep - .03));
      return a;
    });
    var plate = k.ctex('lkPlates', 512, 32, function (c, w, h) {
      c.fillStyle = '#17181c'; c.fillRect(0, 0, w, h); c.fillStyle = '#f2f2f0'; c.font = '700 20px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      for (var i = 0; i < 4; i++) { c.fillText(String(nums[i]), (i + .5) * w / 4, h / 2 + 1); c.fillRect(i * w / 4, 0, 3, h); }
    });
    B(g, 2.84, .08, .012, 0, 1.86, bz + dep - .01, '#fff', { mat: k.texMat('lkPlatesM', plate, { roughness: .4 }), sharp: true });
    k.mm(g, 'lkHangers', k.mat('#c9ced4', .25, .8), function () {
      var a = [];
      for (var i = 0; i < n; i++) {
        var x = x0 + (i + .5) * cw, y = 1.62, z = cz + .02;
        a.push(P.tube([x, 1.76, z], [x, y + .04, z], .006, '#fff', 5));
        a.push(P.tube([x - .2, y - .07, z], [x, y + .04, z], .009, '#fff', 5)); a.push(P.tube([x + .2, y - .07, z], [x, y + .04, z], .009, '#fff', 5));
        a.push(P.tube([x - .2, y - .07, z], [x + .2, y - .07, z], .006, '#fff', 5));
      }
      return a;
    });
    for (var i = 0; i < n; i++) {
      var sh = k.add(g, planeGeo(k.T, .5, .62), '#fff', { mat: shirtMat(k, col, nums[i]) }, x0 + (i + .5) * cw, 1.27, cz + .035);
      sh.rotation.x = -.04; sh.castShadow = false;
    }
    k.mm(g, 'lkBoots', k.vc(.45, .1), function () {
      var a = [], up = ['#1d1d20', '#f2f2f0', '#ff5a1f', '#1f6fd1'], so = ['#e9e4d6', '#1d1d20', '#1d1d20', '#f2c414'];
      for (var i = 0; i < n; i++) {
        var x = x0 + (i + .5) * cw;
        [-1, 1].forEach(function (s) {
          var bx = x + s * .07, rr = [0, s * .12, 0];
          a.push(P.rb(.09, .08, .24, .035, bx, .4, cz + .06, up[i], rr)); a.push(P.box(.095, .02, .25, bx, .385, cz + .06, so[i], rr));
          a.push(P.box(.07, .02, .07, bx, .465, cz - .03, up[i], rr));
        });
      }
      return a;
    });
    k.mm(g, 'lkBags', k.vc(.85), function () {
      return [P.rb(.56, .24, .3, .1, x0 + .5 * cw, 0, cz - .02, '#1d1d20'), P.box(.5, .03, .04, x0 + .5 * cw, .21, cz + .13, col),
        P.rb(.5, .22, .3, .1, x0 + 2.5 * cw, 0, cz, k.sh(col, .7)), P.rb(.3, .06, .22, .02, x0 + 3.5 * cw, 1.795, cz, '#f4f4f2'), P.rb(.3, .06, .22, .02, x0 + 3.5 * cw, 1.855, cz, col),
        P.rb(.3, .06, .22, .02, x0 + 1.5 * cw, 1.795, cz, '#f4f4f2'), P.rb(.12, .18, .05, .02, x0 + 2.5 * cw - .1, 1.795, cz - .05, '#1d1d20', [0, .3, 0]), P.rb(.12, .18, .05, .02, x0 + 2.5 * cw + .06, 1.795, cz - .05, '#1d1d20', [0, -.2, 0])];
    });
    k.Sp(g, .11, x0 + 1.5 * cw, .11, cz + .02, '#fff', { mat: k.ballMat(), seg: 16 });
    k.mm(g, 'lkLed', k.emis('#000', '#ffe2b0', 1.3), function () { return [P.box(2.84, .012, .02, 0, 1.745, cz + .2)]; }).castShadow = false;
  };

  /* ---------- lbench 3x1: long padded locker-room bench, 3 seats facing +z ---------- */
  M.lbench = function (k, g, W, D, o) {
    var P = k.P, B = k.B, col = o.col || '#1f3a6b', L = 2.8, wood = '#9a6a42';
    k.mm(g, 'lbLegs', k.mat('#c9ced4', .3, .7), function () {
      var a = [];
      [-1.25, 0, 1.25].forEach(function (x) { a.push(P.box(.05, .3, .05, x, .02, -.15)); a.push(P.box(.05, .3, .05, x, .02, .15)); a.push(P.box(.07, .025, .4, x, 0, 0)); a.push(P.box(.05, .03, .36, x, .3, 0)); });
      a.push(P.box(2.56, .025, .03, 0, .1, -.15)); a.push(P.box(2.56, .025, .03, 0, .1, .15));
      return a;
    });
    k.mm(g, 'lbSlats', k.wood(wood, .55), function () {
      var a = [P.box(L, .035, .42, 0, .33, 0)];
      for (var i = 0; i < 4; i++) a.push(P.box(2.5, .018, .06, 0, .125, -.12 + i * .08));
      return a;
    });
    B(g, L - .04, .085, .4, 0, .365, 0, col, { r: .85, rd: .035 });
    B(g, L - .02, .012, .41, 0, .36, 0, k.sh(col, .55), { r: .8, sharp: true });
    k.mm(g, 'lbItems', k.vc(.6, .05), function () {
      var a = [];
      [[-.9, '#1d1d20', '#f2c414'], [.55, '#f2f2f0', '#1d1d20']].forEach(function (b) {
        [-1, 1].forEach(function (s) { var x = b[0] + s * .07; a.push(P.rb(.09, .08, .24, .035, x, .145, .02, b[1], [0, s * .1, 0])); a.push(P.box(.095, .02, .25, x, .143, .02, b[2], [0, s * .1, 0])); });
      });
      a.push(P.rb(.36, .06, .26, .02, 1.12, .45, -.03, '#f4f4f2')); a.push(P.rb(.36, .05, .26, .02, 1.12, .51, -.03, col));
      a.push(P.cy(.035, .035, .2, -1.25, .45, .08, '#f4f4f2', 10)); a.push(P.cy(.012, .02, .05, -1.25, .65, .08, col, 8));
      return a;
    });
    g.userData.seats = [[-.9, 0, 0], [0, 0, 0], [.9, 0, 0]]; g.userData.seatH = .45;
  };

  /* ---------- tactwall 2x1: wall-mounted tactics board (formation drawn), against the back wall ---------- */
  M.tactwall = function (k, g, W, D, o) {
    var P = k.P, B = k.B, hz = D / 2, bz = -hz, bw = 1.84, bh = 1.04, y0 = 1.0;
    var tex = k.ctex('tactWallT', 512, 288, function (c, w, h) {
      c.fillStyle = '#1f6b34'; c.fillRect(0, 0, w, h);
      var m = 16, top = 40, bot = h - 14, pw = w - 2 * m, ph = bot - top, my = (top + bot) / 2, i;
      for (i = 0; i < 10; i += 2) { c.fillStyle = 'rgba(255,255,255,.06)'; c.fillRect(m + i * pw / 10, top, pw / 10, ph); }
      c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 2.5; c.strokeRect(m, top, pw, ph);
      c.beginPath(); c.moveTo(w / 2, top); c.lineTo(w / 2, bot); c.stroke(); c.beginPath(); c.arc(w / 2, my, 28, 0, 7); c.stroke();
      c.strokeRect(m, my - 58, 54, 116); c.strokeRect(w - m - 54, my - 58, 54, 116); c.strokeRect(m, my - 24, 18, 48); c.strokeRect(w - m - 18, my - 24, 18, 48);
      c.fillStyle = '#ffffff'; c.font = '700 26px Arial, sans-serif'; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillText('4-4-2', m, 29);
      c.fillStyle = '#ffd34a'; c.font = 'italic 700 20px Arial, sans-serif'; c.textAlign = 'right'; c.fillText('MATCH PLAN', w - m, 28);
      function px(p) { return [m + p[0] * pw, top + p[1] * ph]; }
      var home = [[.04, .5], [.18, .14], [.17, .38], [.17, .62], [.18, .86], [.33, .16], [.31, .4], [.31, .6], [.33, .84], [.45, .38], [.45, .62]];
      home.forEach(function (p, j) {
        var q = px(p); c.fillStyle = '#2e6fd0'; c.beginPath(); c.arc(q[0], q[1], 10, 0, 7); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke();
        c.fillStyle = '#fff'; c.font = '700 11px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(j + 1), q[0], q[1] + 1);
      });
      c.strokeStyle = '#ff4a3d'; c.lineWidth = 3;
      [[.96, .5], [.8, .2], [.8, .42], [.8, .6], [.8, .8], [.66, .3], [.64, .5], [.66, .7], [.56, .45]].forEach(function (p) {
        var q = px(p); c.beginPath(); c.moveTo(q[0] - 6, q[1] - 6); c.lineTo(q[0] + 6, q[1] + 6); c.moveTo(q[0] + 6, q[1] - 6); c.lineTo(q[0] - 6, q[1] + 6); c.stroke();
      });
      function arrow(a, b) {
        var p = px(a), q = px(b), an = Math.atan2(q[1] - p[1], q[0] - p[0]);
        c.strokeStyle = '#ffd34a'; c.fillStyle = '#ffd34a'; c.lineWidth = 2.5; c.setLineDash([7, 5]);
        c.beginPath(); c.moveTo(p[0], p[1]); c.quadraticCurveTo((p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - 16, q[0], q[1]); c.stroke(); c.setLineDash([]);
        c.beginPath(); c.moveTo(q[0], q[1]); c.lineTo(q[0] - 11 * Math.cos(an - .45), q[1] - 11 * Math.sin(an - .45)); c.lineTo(q[0] - 11 * Math.cos(an + .45), q[1] - 11 * Math.sin(an + .45)); c.fill();
      }
      arrow([.33, .16], [.62, .1]); arrow([.33, .84], [.64, .92]); arrow([.45, .38], [.72, .44]); arrow([.31, .6], [.5, .7]);
    });
    k.mm(g, 'twFrame', k.mat('#c9ced4', .3, .7), function () {
      return [P.box(bw, .04, .05, 0, y0, bz + .03), P.box(bw, .04, .05, 0, y0 + bh - .04, bz + .03), P.box(.04, bh, .05, -bw / 2 + .02, y0, bz + .03), P.box(.04, bh, .05, bw / 2 - .02, y0, bz + .03),
        P.box(bw * .5, .025, .09, 0, y0 - .03, bz + .05), P.box(.06, .06, .03, -bw * .35, y0 + bh - .06, bz + .01), P.box(.06, .06, .03, bw * .35, y0 + bh - .06, bz + .01)];
    });
    B(g, bw - .06, bh - .06, .012, 0, y0 + .03, bz + .03, '#fff', { mat: k.texMat('tactWallM', tex, { roughness: .45 }), sharp: true });
    k.mm(g, 'twTray', k.vc(.4), function () {
      return [P.cy(.01, .01, .14, -.2, y0 - .01, bz + .06, '#2e6fd0', 8, [0, 0, PI / 2]), P.cy(.01, .01, .14, -.02, y0 - .01, bz + .065, '#c0392b', 8, [0, 0, PI / 2]),
        P.box(.12, .045, .04, .22, y0 - .005, bz + .06, '#2b2b2e'), P.box(.12, .015, .04, .22, y0 + .04, bz + .06, '#e9e4d6'),
        P.cy(.02, .02, .012, -.62, y0 + .9, bz + .042, '#2e6fd0', 12, [PI / 2, 0, 0]), P.cy(.02, .02, .012, -.5, y0 + .9, bz + .042, '#2e6fd0', 12, [PI / 2, 0, 0]),
        P.cy(.02, .02, .012, .55, y0 + .9, bz + .042, '#c0392b', 12, [PI / 2, 0, 0]), P.cy(.02, .02, .012, .67, y0 + .9, bz + .042, '#c0392b', 12, [PI / 2, 0, 0])];
    });
  };

  /* ---------- showcase 2x1: lit glass trophy cabinet (cups + medals), against the back wall ---------- */
  M.showcase = function (k, g, W, D, o) {
    var P = k.P, B = k.B, hz = D / 2, cd = .5, cz = -hz + cd / 2 + .02, cw = 1.84, by = .55, gh = 1.25, lit = !!o.lit, DK = '#1c1d22';
    B(g, cw, by - .01, cd, 0, 0, cz, DK, { r: .45 });
    B(g, cw + .02, .025, cd + .02, 0, by - .025, cz, BRS, BR);
    B(g, cw - .1, .08, .006, 0, .22, cz + cd / 2, '#fff', { mat: k.texMat('scPlateM', signTex(k, 'scPlateT', 256, 24, '#c9a24a', '#2b1d16', ['HALL OF HONOURS'], 'Georgia, serif'), { roughness: .3, metalness: .6 }), sharp: true });
    B(g, cw - .07, gh, .02, 0, by, cz - cd / 2 + .02, '#fff', { mat: lit ? k.emis('#14213d', '#1b3568', .55, .9) : k.mat('#14213d', .95) });
    k.mm(g, 'scPosts', k.mat(DK, .35, .5), function () {
      var a = []; legs4(k, null, cw / 2 - .015, cd / 2 - .015, function (x, z) { a.push(P.box(.03, gh, .03, x, by, cz + z)); }); return a;
    });
    B(g, cw + .02, .14, cd + .02, 0, by + gh, cz, DK, { r: .45 });
    var lp = B(g, cw - .12, .01, cd - .12, 0, by + gh - .011, cz, '#fff', { mat: lit ? k.emis('#fff7e0', '#fff1c8', 2.2) : k.mat('#e8e4dc', .4), sharp: true }); lp.castShadow = false;
    k.mm(g, 'scShelf', k.glass(), function () { return [P.box(cw - .06, .015, cd - .08, 0, by + .62, cz)]; }).castShadow = false;
    var gp = k.mm(g, 'scPanes', k.glass(), function () {
      return [P.box(cw - .03, gh - .004, .01, 0, by + .002, cz + cd / 2 - .009), P.box(.01, gh - .004, cd - .03, -cw / 2 + .009, by + .002, cz), P.box(.01, gh - .004, cd - .03, cw / 2 - .009, by + .002, cz)];
    }); gp.castShadow = false; gp.renderOrder = 3;
    var cup = k.lathe('bigCup', BIGCUP, 18), cupA = k.lathe('cupA', LATHE.cupA, 14), y1 = by + .635;
    k.mm(g, 'scGold', goldMat(k), function () {
      return [P.geo(cup, -.45, by + .07, cz, '#fff', null, [.62, .62, .62]), P.tor(.06, .012, -.45 - .12, by + .07 + .36, cz, '#fff', [0, 0, PI * .45], PI * 1.1, 10), P.tor(.06, .012, -.45 + .12, by + .07 + .36, cz, '#fff', [0, 0, -PI * .55], PI * 1.1, 10),
        P.geo(cupA, .55, y1 + .06, cz, '#fff', null, [1.1, 1.1, 1.1]), P.geo(cupA, -.55, y1 + .06, cz, '#fff', null, [.9, .9, .9]),
        P.cy(.05, .05, .006, .22, by + .34, cz + .02, '#fff', 16, [PI / 2 - .2, 0, 0])];
    });
    k.mm(g, 'scSilver', silverMat(k), function () {
      return [P.geo(cupA, .5, by + .07, cz, '#fff', null, [1.6, 1.6, 1.6]), P.cy(.12, .14, .02, .5, by + .05, cz, '#fff', 16), P.sp(.1, 0, y1 + .2, cz, '#fff', 14),
        P.cy(.05, .05, .006, -.02, by + .34, cz + .02, '#fff', 16, [PI / 2 - .2, 0, 0])];
    });
    k.mm(g, 'scBases', k.vc(.4, .1), function () {
      return [P.box(.22, .07, .22, -.45, by, cz, '#1d1d20'), P.box(.12, .06, .12, .55, y1, cz, '#1d1d20'), P.box(.1, .06, .1, -.55, y1, cz, '#5a3422'),
        P.cy(.05, .06, .12, 0, y1, cz, '#1d1d20', 12), P.box(.5, .3, .02, .1, by + .02, cz + .05, '#14213d', [-.2, 0, 0]),
        P.box(.025, .2, .004, .17, by + .38, cz + .04, '#c8102e', [-.2, 0, .12]), P.box(.025, .2, .004, .27, by + .38, cz + .04, '#c8102e', [-.2, 0, -.12]),
        P.box(.025, .2, .004, -.07, by + .38, cz + .04, '#1f5fa8', [-.2, 0, .12]), P.box(.025, .2, .004, .03, by + .38, cz + .04, '#1f5fa8', [-.2, 0, -.12])];
    });
  };

  /* ---------- bigcup 1x1: large golden trophy on a pedestal with plaque (front +z) ---------- */
  M.bigcup = function (k, g, W, D, o) {
    var P = k.P, B = k.B, ph = .95;
    B(g, .62, .06, .62, 0, 0, 0, '#1a1b1f', { r: .3 });
    B(g, .5, ph - .1, .5, 0, .06, 0, '#24262c', { r: .25, m: .2 });
    B(g, .6, .04, .6, 0, ph - .04, 0, '#1a1b1f', { r: .3 });
    var pt = k.ctex('bcPlaqueT', 256, 128, function (c, w, h) {
      var gr = c.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#f6d77a'); gr.addColorStop(.5, '#c9a24a'); gr.addColorStop(1, '#f0cf6e');
      c.fillStyle = gr; c.fillRect(0, 0, w, h); c.strokeStyle = '#7a5a1a'; c.lineWidth = 4; c.strokeRect(8, 8, w - 16, h - 16);
      c.fillStyle = '#3a2a0a'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 30px Georgia, serif'; c.fillText('CHAMPIONS', w / 2, 50);
      c.font = '400 20px Georgia, serif'; c.fillText('LEAGUE WINNERS', w / 2, 86);
    });
    B(g, .34, .17, .008, 0, .5, .252, '#fff', { mat: k.texMat('bcPlaqueM', pt, { roughness: .3, metalness: .6 }), sharp: true });
    var cup = k.lathe('bigCup', BIGCUP, 18), ty = ph + .06, s = 1.15;
    B(g, .3, .06, .3, 0, ph, 0, '#111214', { r: .3 });
    k.mm(g, 'bcCup', goldMat(k), function () {
      var a = [P.geo(cup, 0, ty, 0, '#fff', null, [s, s, s])];
      [-1, 1].forEach(function (sd) {
        a.push(P.tor(.12, .018, sd * .23, ty + .55, 0, '#fff', [0, 0, (sd < 0 ? PI : 0) - PI * .55], PI * 1.1, 14));
      });
      a.push(P.cy(.06, .06, .03, 0, ty + .845, 0, '#fff', 14)); a.push(P.sp(.05, 0, ty + .9, 0, '#fff', 12));
      return a;
    });
    k.mm(g, 'bcRib', k.vc(.6), function () { return [P.tube([-.12, ty + .3, .03], [.12, ty + .3, .03], .012, '#c8102e', 8), P.box(.05, .16, .01, -.06, ty + .16, .05, '#c8102e', [0, 0, .25]), P.box(.05, .16, .01, .04, ty + .16, .05, '#f4f4f2', [0, 0, -.25])]; });
  };

  /* ---------- tunnel 3x1: players' tunnel entrance against the back wall (arch, dark opening, lights, PITCH sign) ---------- */
  M.tunnel = function (k, g, W, D, o) {
    var P = k.P, B = k.B, T = k.T, hz = D / 2, bz = -hz, fd = .3, fz = bz + fd, ow = .9, oy = 1.9, col = o.col || '#c8102e', FT = 3.4;
    var key = 'tunFacade';
    if (!GEOS[key]) {
      var s = new T.Shape();
      s.moveTo(-1.45, 0); s.lineTo(-ow, 0); s.lineTo(-ow, oy); s.absarc(0, oy, ow, PI, 0, true); s.lineTo(ow, 0); s.lineTo(1.45, 0); s.lineTo(1.45, FT); s.lineTo(-1.45, FT); s.lineTo(-1.45, 0);
      GEOS[key] = new T.ExtrudeGeometry(s, { depth: fd, bevelEnabled: false, curveSegments: 14 }); GEOS[key].userData.cached = true;
    }
    k.add(g, GEOS[key], '#3a3d44', { r: .8 }, 0, 0, bz);
    var it = k.ctex('tunInnerT', 256, 256, function (c, w, h) {
      c.fillStyle = '#07080b'; c.fillRect(0, 0, w, h);
      var vx = w / 2, vy = h * .5, gw = 46, gh = 70;
      var gr = c.createRadialGradient(vx, vy, 4, vx, vy, 120); gr.addColorStop(0, 'rgba(210,240,200,1)'); gr.addColorStop(.25, 'rgba(90,140,90,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = '#15171d'; c.beginPath(); c.moveTo(0, 0); c.lineTo(vx - gw / 2, vy - gh / 2); c.lineTo(vx - gw / 2, vy + gh / 2); c.lineTo(0, h); c.fill();
      c.beginPath(); c.moveTo(w, 0); c.lineTo(vx + gw / 2, vy - gh / 2); c.lineTo(vx + gw / 2, vy + gh / 2); c.lineTo(w, h); c.fill();
      c.fillStyle = '#20232b'; c.beginPath(); c.moveTo(0, h); c.lineTo(vx - gw / 2, vy + gh / 2); c.lineTo(vx + gw / 2, vy + gh / 2); c.lineTo(w, h); c.fill();
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      c.fillStyle = '#e8f6e0'; c.fillRect(vx - gw / 2, vy - gh / 2, gw, gh); c.fillStyle = '#3f9a45'; c.fillRect(vx - gw / 2, vy + gh / 2 - 22, gw, 22);
      c.strokeStyle = 'rgba(255,255,255,.25)'; c.lineWidth = 2;
      for (var i = 1; i < 5; i++) { var t = i / 5; c.beginPath(); c.moveTo(t * (vx - gw / 2), h - t * (h - vy - gh / 2)); c.lineTo(w - t * (w - vx - gw / 2), h - t * (h - vy - gh / 2)); c.stroke(); }
      c.fillStyle = 'rgba(255,240,200,.5)'; for (i = 1; i < 5; i++) { var tt = i / 5; c.fillRect(vx - 10, tt * (vy - gh / 2) - 3, 20, 4); }
    });
    B(g, 2 * ow, oy + ow, .01, 0, 0, bz + .01, '#fff', { mat: glowMat(k, 'tunInnerM', it, .6, { roughness: .9 }), sharp: true }).castShadow = false;
    k.mm(g, 'tunTrim', k.mat('#c9ced4', .25, .8), function () {
      return [P.tor(ow + .05, .05, 0, oy, fz + .01, '#fff', [0, 0, 0], PI, 18), P.box(.104, oy, .1, -ow - .048, 0, fz), P.box(.104, oy, .1, ow + .048, 0, fz), P.box(2.89, .055, .06, 0, FT - .06, fz)];
    });
    k.mm(g, 'tunPads', k.mat(col, .8), function () {
      return [P.rb(.34, 2.3, .08, .03, -1.18, .15, fz + .04), P.rb(.34, 2.3, .08, .03, 1.18, .15, fz + .04)];
    });
    k.mm(g, 'tunPadLines', k.mat('#f4f4f2', .7), function () {
      var a = []; for (var i = 0; i < 4; i++) { a.push(P.box(.346, .012, .086, -1.18, .6 + i * .5, fz + .04)); a.push(P.box(.346, .012, .086, 1.18, .6 + i * .5, fz + .04)); } return a;
    });
    k.mm(g, 'tunLampBox', k.mat('#1d1d20', .4, .4), function () { return [P.rb(.26, .16, .1, .03, -1.18, 2.58, fz + .05), P.rb(.26, .16, .1, .03, 1.18, 2.58, fz + .05), P.rb(1.5, .46, .1, .03, 0, 2.86, fz + .05)]; });
    k.mm(g, 'tunLamps', k.emis('#fffbe8', '#fff1c8', 2.4), function () { return [P.box(.2, .1, .01, -1.18, 2.61, fz + .1), P.box(.2, .1, .01, 1.18, 2.61, fz + .1)]; }).castShadow = false;
    var st = k.ctex('tunSignT', 512, 128, function (c, w, h) {
      c.fillStyle = '#0c0d10'; c.fillRect(0, 0, w, h); c.fillStyle = '#f4f4f2'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '900 84px Arial, sans-serif'; c.fillText('PITCH', w / 2 - 40, h / 2 + 4);
      c.fillStyle = '#3fd16a'; c.beginPath(); c.moveTo(w - 110, h / 2 - 16); c.lineTo(w - 60, h / 2 - 16); c.lineTo(w - 60, h / 2 - 36); c.lineTo(w - 22, h / 2); c.lineTo(w - 60, h / 2 + 36); c.lineTo(w - 60, h / 2 + 16); c.lineTo(w - 110, h / 2 + 16); c.fill();
    });
    B(g, 1.42, .38, .006, 0, 2.9, fz + .1, '#fff', { mat: glowMat(k, 'tunSignM', st, 1.1), sharp: true }).castShadow = false;
    var rt = k.ctex('tunMatT', 64, 128, function (c, w, h) { c.fillStyle = '#26292f'; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(255,255,255,.08)'; for (var i = 0; i < h; i += 8) c.fillRect(0, i, w, 3); c.fillStyle = col; c.fillRect(0, 0, 5, h); c.fillRect(w - 5, 0, 5, h); });
    B(g, 1.7, .012, D - .02, 0, 0, 0, '#fff', { mat: k.texMat('tunMatM' + col, rt, { roughness: .95 }), sharp: true });
  };

  /* team photo for the museum wall */
  function teamPhotoTex(k, i) {
    return k.ctex('teamphoto' + i, 192, 128, function (c, w, h) {
      var kits = ['#c8102e', '#1f5fa8', '#f2f2f0', '#2e8b57', '#1d1d20'], kit = kits[i % 5], fg = i === 2 ? '#1f3a6b' : '#ffffff';
      var gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#3b4150'); gr.addColorStop(.55, '#59606c'); gr.addColorStop(.56, '#3f8a44'); gr.addColorStop(1, '#2f6e35');
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      var r = rng(30 + i); c.fillStyle = 'rgba(255,255,255,.15)'; for (var j = 0; j < 90; j++) c.fillRect(r() * w, r() * h * .5, 2, 2);
      function player(x, y, s, crouch) {
        c.fillStyle = ['#f1c9a5', '#c68b5e', '#8d5a3b', '#e0b08a'][Math.floor(r() * 4)]; c.beginPath(); c.arc(x, y, 5 * s, 0, 7); c.fill();
        c.fillStyle = kit; c.fillRect(x - 7 * s, y + 5 * s, 14 * s, crouch ? 11 * s : 15 * s);
        c.fillStyle = fg; c.fillRect(x - 7 * s, y + 5 * s, 14 * s, 2 * s);
        c.fillStyle = i === 4 ? '#f2f2f0' : '#1d1d20'; c.fillRect(x - 6 * s, y + (crouch ? 16 : 20) * s, 12 * s, (crouch ? 6 : 9) * s);
      }
      for (j = 0; j < 6; j++) player(32 + j * 26, 44, 1.1, false);
      for (j = 0; j < 5; j++) player(45 + j * 26, 72, 1.15, true);
      c.fillStyle = 'rgba(255,255,255,.95)'; c.beginPath(); c.arc(w / 2, 104, 6, 0, 7); c.fill();
      c.fillStyle = '#f4efe4'; c.fillRect(0, h - 16, w, 16); c.fillStyle = '#2b1d16'; c.font = '700 11px Georgia, serif'; c.textAlign = 'center'; c.fillText('SEASON ' + (1978 + i * 9), w / 2, h - 4);
      if (i % 2) { c.fillStyle = 'rgba(120,80,30,.22)'; c.fillRect(0, 0, w, h); }
    });
  }

  /* ---------- photowall 2x1: framed team photos, flush against the back wall ---------- */
  M.photowall = function (k, g, W, D, o) {
    var P = k.P, hz = D / 2, z0 = -hz + .005, cy = 1.5;
    var fr = [[-.5, cy + .36, .62, .44], [.36, cy + .36, .62, .44], [-.62, cy - .2, .5, .36], [.08, cy - .14, .62, .44], [.7, cy - .2, .4, .3]];
    k.mm(g, 'pwFrames', k.vc(.4, .3), function () {
      return fr.map(function (f, i) { return P.box(f[2], f[3], .035, f[0], f[1] - f[3] / 2, z0 + .018, i % 2 ? '#1d1d20' : '#c9a24a'); });
    });
    k.mm(g, 'pwMats', k.mat('#f4efe4', .9), function () { return fr.map(function (f) { return P.box(f[2] - .05, f[3] - .05, .005, f[0], f[1] - (f[3] - .05) / 2, z0 + .036); }); });
    fr.forEach(function (f, i) {
      k.B(g, f[2] - .1, f[3] - .1, .004, f[0], f[1] - (f[3] - .1) / 2, z0 + .04, '#fff', { mat: k.texMat('teamphotoM' + i, teamPhotoTex(k, i), { roughness: .45 }), sharp: true }).castShadow = false;
    });
    k.mm(g, 'pwPlaques', k.mat(BRS, .3, .7), function () { return [P.box(.16, .035, .006, -.5, cy - .14, z0 + .01), P.box(.16, .035, .006, .36, cy - .14, z0 + .01), P.box(.16, .035, .006, .08, cy - .64, z0 + .01)]; });
  };

  /* ---------- shirtframe 1x1: framed signed shirt on the wall with a picture light ---------- */
  M.shirtframe = function (k, g, W, D, o) {
    var P = k.P, B = k.B, hz = D / 2, z0 = -hz, col = o.col || '#1f5fa8', fy = 1.05, fw = .74, fh = .94;
    B(g, fw, fh, .05, 0, fy, z0 + .025, '#1d1d20', { r: .35, m: .2 });
    B(g, fw - .08, fh - .08, .006, 0, fy + .04, z0 + .052, '#f4efe4', { r: .9, sharp: true });
    B(g, fw - .1, fh - .1, .004, 0, fy + .05, z0 + .054, '#fff', { mat: k.texMat('sfBackM' + col, k.ctex('sfBack' + col, 8, 8, function (c) { c.fillStyle = k.sh(col, .35); c.fillRect(0, 0, 8, 8); }), { roughness: .95 }), sharp: true });
    var sh = k.add(g, planeGeo(k.T, .56, .7), '#fff', { mat: shirtMat(k, col, 9, true) }, 0, fy + fh / 2 + .03, z0 + .06); sh.castShadow = false;
    B(g, .16, .035, .004, 0, fy + .08, z0 + .058, BRS, BR);
    var gl = B(g, fw - .06, fh - .06, .006, 0, fy + .03, z0 + .07, '#fff', { mat: k.glass(), sharp: true }); gl.castShadow = false; gl.renderOrder = 2;
    k.mm(g, 'sfLampArm', k.mat(BRS, .3, .7), function () { return [P.box(.08, .05, .03, 0, fy + fh + .06, z0 + .015), P.tube([0, fy + fh + .085, z0 + .03], [0, fy + fh + .13, z0 + .16], .008, '#fff', 6), P.cy(.035, .035, .34, 0, fy + fh + .1, z0 + .17, '#fff', 12, [0, 0, PI / 2])]; });
    k.B(g, .3, .01, .03, 0, fy + fh + .083, z0 + .17, '#fff', { mat: o.lit === false ? k.mat('#f4efe4', .5) : k.emis('#fff7e0', '#ffe8b0', 1.8), sharp: true }).castShadow = false;
  };

  /* ================= MALL ================= */

  var SHOPS = {
    fashion: { sign: 'STYLE', glow: '#ff6fa8', wall: '#f3e9ea', floor: '#d9cfc8' },
    tech: { sign: 'TECH', glow: '#38d6ff', wall: '#20242c', floor: '#3a3f48' },
    shoes: { sign: 'SNEAKERS', glow: '#ffb13b', wall: '#e9eef1', floor: '#c8c2b8' },
    jewel: { sign: 'GOLD', glow: '#ffd76a', wall: '#1a1d2b', floor: '#2b2e3a' }
  };
  function sneakerParts(P, a, x, y, z, up, sole, acc, yaw) {
    var r = [0, yaw || 0, 0];
    a.push(P.rb(.1, .075, .26, .035, x, y + .02, z, up, r)); a.push(P.rb(.105, .025, .27, .01, x, y, z, sole, r));
    a.push(P.box(.108, .02, .06, x - Math.sin(yaw || 0) * .1, y + .06, z - Math.cos(yaw || 0) * .1, acc, r));
  }

  /* ---------- storefront 3x1: shop front against the back wall; opts.kind = fashion | tech | shoes | jewel ---------- */
  M.storefront = function (k, g, W, D, o) {
    var P = k.P, B = k.B, T = k.T, hz = D / 2, bz = -hz, kind = SHOPS[o.kind] ? o.kind : 'fashion', S = SHOPS[kind];
    var gz = bz + .44, wx0 = -1.42, wx1 = .45, wc = (wx0 + wx1) / 2, ww = wx1 - wx0, dx = .95, py = .35, top = 2.42, dk = '#2a2c31';
    B(g, 2.88, top, .02, 0, 0, bz + .01, S.wall, { r: .8 });
    B(g, 2.88, .01, .44, 0, 0, bz + .23, S.floor, { r: .5, sharp: true });
    B(g, ww, py, .38, wc, 0, bz + .21, kind === 'tech' || kind === 'jewel' ? '#14161c' : '#f4f2ee', { r: .5 });
    k.mm(g, 'sfFrame', k.mat(dk, .35, .6), function () {
      return [P.box(.06, top + .6, .1, -1.42, 0, gz), P.box(.1, top, .1, wx1 + .05, 0, gz), P.box(.06, top + .6, .1, 1.42, 0, gz), P.box(2.9, .08, .1, 0, top, gz),
        P.box(ww, .05, .1, wc, py - .05, gz), P.box(2.9, .1, .12, 0, top + .5, gz + .01), P.box(.04, top - .035, .06, 1.34, 0, gz + .005)];
    });
    k.mm(g, 'sfBulk', k.mat('#e8e6e1', .5), function () { return [P.box(ww - .06, py - .05, .03, wc, 0, gz + .01)]; });
    var gl = k.mm(g, 'sfGlass', k.glass(), function () { return [P.box(ww - .06, top - py, .012, wc, py, gz), P.box(.76, top - .065, .012, dx, .02, gz + .02)]; });
    gl.castShadow = false; gl.renderOrder = 3;
    k.mm(g, 'sfDoorBits', k.mat('#c9ced4', .2, .85), function () {
      return [P.box(.78, .05, .04, dx, 0, gz + .02), P.box(.78, .05, .04, dx, top - .09, gz + .02), P.box(.04, top - .06, .04, dx - .37, .02, gz + .02), P.box(.04, top - .06, .04, dx + .37, .02, gz + .02),
        P.cy(.014, .014, .8, dx + .26, .75, gz + .08, '#fff', 8), P.box(.03, .02, .06, dx + .26, .8, gz + .05), P.box(.03, .02, .06, dx + .26, 1.52, gz + .05)];
    });
    var st = k.ctex('shopSign' + kind, 512, 96, function (c, w, h) {
      c.fillStyle = '#101115'; c.fillRect(0, 0, w, h); c.fillStyle = S.glow; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.font = (kind === 'jewel' ? '700 64px Georgia, serif' : '900 62px Arial, sans-serif'); c.fillText(S.sign, w / 2, h / 2 + 3);
      c.fillRect(30, h - 12, w - 60, 3);
    });
    B(g, 2.7, .4, .006, 0, top + .08, gz + .07, '#fff', { mat: glowMat(k, 'shopSignM' + kind, st, 1.2), sharp: true }).castShadow = false;
    k.mm(g, 'sfSignBox', k.mat('#101115', .5), function () { return [P.box(2.84, .44, .06, 0, top + .06, gz + .03)]; });
    k.mm(g, 'sfDown' + kind, k.emis('#000', S.glow, 1.4), function () { return [P.box(ww - .1, .015, .03, wc, top - .03, bz + .38), P.box(.7, .015, .03, dx, top - .03, bz + .38)]; }).castShadow = false;
    var y = py, z = bz + .22;
    if (kind === 'fashion') {
      k.mm(g, 'sfManq', k.mat('#f4f2ee', .35), function () {
        var a = [];
        [-1.05, -.45].forEach(function (x, i) {
          a.push(P.cy(.14, .15, .02, x, y, z, '#fff', 16)); a.push(P.cy(.012, .012, .5, x, y + .02, z, '#fff', 6));
          a.push(P.sp(.085, x, y + 1.47, z, '#fff', 12, [.9, 1.15, .95])); a.push(P.cy(.03, .035, .08, x, y + 1.33, z, '#fff', 8));
          a.push(P.tube([x - .17, y + 1.22, z], [x - .21, y + .85, z + .04], .03, '#fff', 8)); a.push(P.tube([x + .17, y + 1.22, z], [x + .22, y + .86, z + .02], .03, '#fff', 8));
          if (i) { a.push(P.tube([x - .07, y + .02, z], [x - .07, y + .72, z], .045, '#fff', 8)); a.push(P.tube([x + .07, y + .02, z], [x + .07, y + .72, z], .045, '#fff', 8)); }
        });
        return a;
      });
      k.mm(g, 'sfClothes', k.vc(.85), function () {
        return [P.cy(.13, .21, .72, -1.05, y + .28, z, '#c2185b', 14), P.cy(.15, .13, .3, -1.05, y + 1.0, z, '#c2185b', 14), P.cy(.135, .135, .04, -1.05, y + 1.0, z, '#1d1d20', 14),
          P.tube([-.52, y + .1, z], [-.52, y + .72, z], .055, '#2a3550', 8), P.tube([-.38, y + .1, z], [-.38, y + .72, z], .055, '#2a3550', 8), P.rb(.28, .26, .17, .04, -.45, y + .62, z, '#2a3550'),
          P.rb(.36, .5, .21, .06, -.45, y + .78, z, '#c9a16a'), P.tube([-.62, y + 1.2, z], [-.66, y + .9, z + .04], .04, '#c9a16a', 8), P.tube([-.28, y + 1.2, z], [-.24, y + .9, z + .02], .04, '#c9a16a', 8),
          P.rb(.08, .04, .2, .015, -.52, y, z + .04, '#1d1d20'), P.rb(.08, .04, .2, .015, -.38, y, z + .04, '#1d1d20'),
          P.box(.36, .26, .3, .12, y, z, '#f4f2ee'), P.rb(.3, .05, .24, .02, .12, y + .26, z, '#4a7fb0'), P.rb(.3, .05, .24, .02, .12, y + .31, z, '#e8c26a'), P.rb(.3, .05, .24, .02, .12, y + .36, z, '#f4f4f2'),
          P.rb(.2, .14, .08, .03, .12, y + .41, z, '#b0303a'), P.tor(.05, .008, .12, y + .55, z, '#b0303a', [0, 0, 0], PI)];
      });
    } else if (kind === 'tech') {
      var scr = k.ctex('techScreenT', 128, 80, function (c, w, h) {
        var gr = c.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#3a1c8a'); gr.addColorStop(.5, '#1d6fd8'); gr.addColorStop(1, '#22d6c8');
        c.fillStyle = gr; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(255,255,255,.85)'; c.beginPath(); c.arc(w * .3, h * .45, 14, 0, 7); c.fill();
        c.fillStyle = 'rgba(255,255,255,.5)'; c.fillRect(w * .55, h * .3, 40, 6); c.fillRect(w * .55, h * .45, 30, 5); c.fillRect(w * .55, h * .58, 34, 5);
      });
      k.mm(g, 'sfTechDark', k.mat('#1d1d20', .3, .3), function () {
        var a = [P.box(.92, .56, .04, -1.0, y + .9, z - .06), P.cy(.02, .02, .9, -1.0, y, z - .06, '#fff', 8), P.box(.3, .02, .2, -1.0, y, z - .06),
          P.box(.68, .06, .28, -.1, y + .4, z), P.box(.04, .4, .04, -.38, y, z), P.box(.04, .4, .04, .18, y, z)];
        for (var i = 0; i < 4; i++) { a.push(P.box(.085, .16, .012, -.36 + i * .12, y + .48, z - .02, '#fff', [-.25, 0, 0])); a.push(P.box(.06, .02, .06, -.36 + i * .12, y + .46, z + .02)); }
        a.push(P.box(.3, .014, .2, .28, y, z + .02)); a.push(P.box(.3, .2, .012, .28, y + .015, z - .08, '#fff', [-.25, 0, 0]));
        return a;
      });
      k.mm(g, 'sfTechScr', glowMat(k, 'techScreenM', scr, 1.0), function () {
        var a = [P.box(.86, .5, .006, -1.0, y + .93, z - .038)];
        for (var i = 0; i < 4; i++) a.push(P.box(.07, .14, .004, -.36 + i * .12, y + .49, z - .012, '#fff', [-.25, 0, 0]));
        a.push(P.box(.27, .17, .004, .28, y + .03, z - .072, '#fff', [-.25, 0, 0]));
        return a;
      }).castShadow = false;
      k.mm(g, 'sfTechGlow', k.emis('#000', S.glow, 1.2), function () { return [P.box(.68, .012, .01, -.1, y + .42, z + .145), P.box(.7, .01, .01, -.1, y + .002, z + .19)]; }).castShadow = false;
    } else if (kind === 'shoes') {
      k.mm(g, 'sfShelves', k.wood('#c8a37a', .5), function () {
        return [1.05, 1.45, 1.85].map(function (sy) { return P.box(ww - .14, .035, .26, wc, sy, bz + .15); });
      });
      k.mm(g, 'sfSneakers', k.vc(.55), function () {
        var a = [], ups = ['#f4f4f2', '#1d1d20', '#e2483d', '#2e6fd0', '#f2c414', '#2e8b57', '#c2185b', '#7a5ab8'], r = rng(9);
        [1.085, 1.485, 1.885].forEach(function (sy, j) {
          for (var i = 0; i < 4; i++) sneakerParts(P, a, wx0 + .3 + i * .44, sy, bz + .15, ups[(i + j * 3) % 8], '#f4f4f2', ups[(i + j * 3 + 4) % 8], -.5 + r() * .2);
        });
        a.push(P.box(.3, .25, .3, -.95, y, z, '#1d1d20')); a.push(P.box(.3, .4, .3, -.25, y, z, '#1d1d20'));
        sneakerParts(P, a, -.95, y + .25, z, '#f4f4f2', '#e2483d', '#e2483d', .6); sneakerParts(P, a, -.25, y + .4, z, '#1d1d20', '#f4f4f2', '#38d6ff', -.7);
        return a;
      });
    } else {
      k.mm(g, 'sfPeds', k.mat('#f4f2ee', .3), function () { return [-1.1, -.48, .14].map(function (x) { return P.box(.3, .6, .3, x, y, z); }); });
      k.mm(g, 'sfVelvet', k.mat('#14213d', .95), function () { return [-1.1, -.48, .14].map(function (x) { return P.box(.24, .03, .2, x, y + .6, z); }); });
      var cg = k.mm(g, 'sfCases', k.glass(), function () { return [-1.1, -.48, .14].map(function (x) { return P.box(.28, .26, .28, x, y + .6, z); }); }); cg.castShadow = false; cg.renderOrder = 3;
      k.mm(g, 'sfJewels', goldMat(k), function () {
        var a = [];
        [-1.1, -.48, .14].forEach(function (x, i) {
          if (i === 1) a.push(P.tor(.07, .006, x, y + .72, z - .03, '#fff', [-.3, 0, 0], PI * 2, 16));
          else { a.push(P.tor(.025, .006, x - .05, y + .66, z, '#fff', [PI / 2 - .4, 0, 0], PI * 2, 12)); a.push(P.tor(.022, .005, x + .05, y + .66, z + .02, '#fff', [PI / 2 - .4, 0, .5], PI * 2, 12)); }
        });
        return a;
      });
      k.mm(g, 'sfGems', k.mat('#e9fbff', .05, .2, '#9fe8ff', 1.6), function () {
        return [P.sp(.016, -1.05, y + .69, z, '#fff', 6), P.sp(.014, .19, y + .69, z + .02, '#fff', 6), P.sp(.02, -.48, y + .645, z, '#fff', 6), P.sp(.012, -1.15, y + .66, z + .01, '#fff', 6)];
      }).castShadow = false;
      k.mm(g, 'sfSpots', k.emis('#fff7e0', '#ffe9b0', 2.0), function () { return [-1.1, -.48, .14].map(function (x) { return P.cy(.03, .03, .01, x, top - .05, bz + .3, '#fff', 12); }); }).castShadow = false;
    }
  };

  /* ---------- fountain 2x2: round fountain, basin + tiered bowl + spout (translucent water) ---------- */
  M.fountain = function (k, g, W, D, o) {
    var P = k.P, T = k.T, ST = '#d3cabb';
    k.add(g, k.lathe('fntBasin', [[0, 0], [.95, 0], [.97, .04], [.97, .4], [.94, .45], [.84, .45], [.8, .41], [.8, .08], [0, .08]], 20), ST, { r: .55 });
    var wm = k.tmat('fntWater', function () { return new T.MeshStandardMaterial({ color: '#3fa9de', transparent: true, opacity: .78, roughness: .04, metalness: .1, emissive: '#0f5a7a', emissiveIntensity: .45, depthWrite: false }); });
    var sm = k.tmat('fntSheet', function () { return new T.MeshStandardMaterial({ color: '#d6f1ff', transparent: true, opacity: .38, roughness: .05, emissive: '#3a9cc8', emissiveIntensity: .3, side: T.DoubleSide, depthWrite: false }); });
    var w1 = k.Cy(g, .8, .8, .01, 0, .33, 0, '#fff', { mat: wm, seg: 20 }); w1.castShadow = false; w1.renderOrder = 2;
    k.mm(g, 'fntStone', k.mat(ST, .55), function () {
      return [P.cy(.13, .18, .55, 0, .08, 0, '#fff', 16), P.cy(.2, .2, .04, 0, .08, 0, '#fff', 16), P.geo(k.lathe('fntBowl', [[0, 0], [.08, 0], [.2, .06], [.4, .14], [.42, .18], [.38, .18], [.2, .12], [0, .1]], 20), 0, .62, 0),
        P.cy(.05, .07, .32, 0, .72, 0, '#fff', 12), P.geo(k.lathe('fntTop', [[0, 0], [.05, 0], [.16, .05], [.17, .08], [.15, .08], [0, .06]], 16), 0, 1.04, 0), P.sp(.035, 0, 1.15, 0, '#fff', 10)];
    });
    var w2 = k.Cy(g, .38, .38, .008, 0, .79, 0, '#fff', { mat: wm, seg: 20 }); w2.castShadow = false; w2.renderOrder = 2;
    var sh = k.add(g, new T.CylinderGeometry(.405, .5, .46, 20, 1, true), '#fff', { mat: sm }, 0, .57, 0); sh.castShadow = false; sh.renderOrder = 3;
    var sh2 = k.add(g, new T.CylinderGeometry(.16, .22, .3, 16, 1, true), '#fff', { mat: sm }, 0, .95, 0); sh2.castShadow = false; sh2.renderOrder = 3;
    var jet = k.mm(g, 'fntJet', sm, function () { return [P.cy(.012, .03, .36, 0, 1.15, 0, '#fff', 10), P.sp(.05, 0, 1.53, 0, '#fff', 10, [1, .6, 1])]; }); jet.castShadow = false; jet.renderOrder = 3;
    var foam = k.mm(g, 'fntFoam', k.tmat('fntFoamM', function () { return new T.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: .55, roughness: .6, depthWrite: false }); }), function () {
      return [P.tor(.5, .02, 0, .34, 0, '#fff', [PI / 2, 0, 0], PI * 2, 20), P.tor(.6, .012, 0, .335, 0, '#fff', [PI / 2, 0, 0], PI * 2, 20), P.tor(.22, .012, 0, .8, 0, '#fff', [PI / 2, 0, 0], PI * 2, 16)];
    }); foam.castShadow = false; foam.renderOrder = 4;
    k.mm(g, 'fntCoins', k.mat('#d9a441', .3, .8), function () {
      var a = [], r = rng(55); for (var i = 0; i < 12; i++) { var an = r() * PI * 2, rr = .3 + r() * .45; a.push(P.cy(.018, .018, .004, Math.cos(an) * rr, .081, Math.sin(an) * rr, '#fff', 8)); } return a;
    });
    k.mm(g, 'fntLights', k.emis('#e9fbff', '#9fe8ff', 1.4), function () {
      var a = []; for (var i = 0; i < 6; i++) { var an = i * PI / 3; a.push(P.cy(.03, .03, .01, Math.cos(an) * .7, .08, Math.sin(an) * .7, '#fff', 10)); } return a;
    }).castShadow = false;
  };

  /* ---------- mbench 2x1: modern mall bench, slatted wood on concrete ends, 2 seats facing +z ---------- */
  M.mbench = function (k, g, W, D, o) {
    var P = k.P, B = k.B, wood = o.col || '#b07a4a';
    k.mm(g, 'mbEnds', k.mat('#9ea3a6', .8), function () { return [P.rb(.12, .42, .52, .02, -.86, 0, .0), P.rb(.12, .42, .52, .02, .86, 0, .0), P.rb(1.84, .06, .1, .02, 0, .1, -.2)]; });
    k.mm(g, 'mbSlats', k.wood(wood, .5), function () {
      var a = [];
      for (var i = 0; i < 6; i++) a.push(P.box(1.84, .035, .065, 0, .415, -.19 + i * .08));
      for (i = 0; i < 4; i++) a.push(P.box(1.84, .065, .03, 0, .55 + i * .1, -.29 - i * .018, '#fff', [-.18, 0, 0]));
      return a;
    });
    k.mm(g, 'mbSteel', k.mat('#2b2d31', .35, .6), function () {
      return [P.box(.04, .54, .04, -.7, .4, -.305, '#fff', [-.18, 0, 0]), P.box(.04, .54, .04, .7, .4, -.305, '#fff', [-.18, 0, 0]), P.box(.04, .04, .48, -.7, .38, .02), P.box(.04, .04, .48, .7, .38, .02)];
    });
    k.mm(g, 'mbBag', k.vc(.8), function () { return [P.rb(.22, .26, .1, .02, .8, .45, .02, '#e8436f', [0, -.3, 0]), P.tor(.06, .007, .8, .71, .02, '#1d1d20', [0, -.3, 0], PI)]; });
    g.userData.seats = [[-.45, .04, 0], [.45, .04, 0]]; g.userData.seatH = .45;
  };

  /* ---------- escalator 2x3: escalator rising towards -z onto a mezzanine landing (decor) ---------- */
  M.escalator = function (k, g, W, D, o) {
    var P = k.P, B = k.B, T = k.T, zb = .85, zt = -.95, Hs = 1.5, run = zb - zt, N = 10, dz = run / N, dy = Hs / N, sx = .52, ze = -1.48;
    B(g, 1.96, Hs, .5, 0, 0, (zt + ze) / 2 - .01, '#d8d4cc', { r: .7 });
    B(g, 1.96, .03, .52, 0, Hs - .02, (zt + ze) / 2 - .01, '#b9b2a6', { r: .4 });
    k.mm(g, 'escSteps', k.vc(.5, .4), function () {
      var a = [];
      for (var i = 0; i < N; i++) {
        var ty = (i + 1) * dy, h = Math.min(.32, ty), zc = zb - (i + .5) * dz;
        a.push(P.box(.94, h, dz, 0, ty - h, zc, '#4a4d53')); a.push(P.box(.94, .006, .025, 0, ty, zb - i * dz - .013, '#f2c414'));
      }
      a.push(P.box(1.0, .02, .5, 0, 0, zb + .27, '#8d9399')); a.push(P.box(.99, .025, .03, 0, 0, zb + .03, '#f2c414'));
      a.push(P.box(1.0, .02, .3, 0, Hs, zt - .16, '#8d9399')); a.push(P.box(.99, .025, .03, 0, Hs, zt - .02, '#f2c414'));
      return a;
    });
    var skM = k.tmat('escSkirt', function () { return new T.MeshStandardMaterial({ color: '#b8bec4', roughness: .3, metalness: .7, side: T.DoubleSide }); });
    var polys = [];
    [-sx, sx].forEach(function (x) {
      polys.push([[x, 0, 1.42], [x, .2, 1.42], [x, .2, zb], [x, 0, zb]]);
      polys.push([[x, 0, zb], [x, .2, zb], [x, Hs + .2, zt], [x, Hs - .6, zt]]);
      polys.push([[x, Hs, zt], [x, Hs + .2, zt], [x, Hs + .2, -1.46], [x, Hs, -1.46]]);
    });
    polys.push([[-sx, 0, zb], [sx, 0, zb], [sx, Hs - .6, zt], [-sx, Hs - .6, zt]]);
    k.add(g, polyGeo(T, 'escSkirtG', polys, 1), '#fff', { mat: skM });
    var gp = [];
    [-sx, sx].forEach(function (x) {
      gp.push([[x, .2, 1.32], [x, .95, 1.32], [x, .95, zb], [x, .2, zb]]);
      gp.push([[x, .2, zb], [x, .95, zb], [x, Hs + .95, zt], [x, Hs + .2, zt]]);
      gp.push([[x, Hs + .2, zt], [x, Hs + .95, zt], [x, Hs + .95, -1.4], [x, Hs + .2, -1.4]]);
    });
    k.add(g, polyGeo(T, 'escGlassG', gp, 1), '#fff', { mat: plexiMat(k) }).renderOrder = 2;
    k.mm(g, 'escRail', k.mat('#141416', .5), function () {
      var a = [];
      [-sx, sx].forEach(function (x) {
        var p = [[x, .98, 1.36], [x, .98, zb], [x, Hs + .98, zt], [x, Hs + .98, -1.44]];
        for (var i = 0; i < 3; i++) { a.push(P.tube(p[i], p[i + 1], .035, '#fff', 10)); a.push(P.sp(.035, p[i + 1][0], p[i + 1][1], p[i + 1][2], '#fff', 10)); }
        a.push(P.sp(.035, x, .98, 1.36, '#fff', 10)); a.push(P.tube([x, .98, 1.36], [x, .62, 1.42], .035, '#fff', 10));
      });
      return a;
    });
    k.mm(g, 'escLed', k.emis('#000', '#7fd3ff', 1.4), function () {
      return [[-sx + .04], [sx - .04]].map(function (x) { return P.tube([x[0], .22, zb], [x[0], Hs + .22, zt], .01, '#fff', 6); });
    }).castShadow = false;
    k.mm(g, 'escPosts', k.mat('#c9ced4', .25, .8), function () { return [P.box(.04, .9, .04, -.9, Hs, -1.44), P.box(.04, .9, .04, .9, Hs, -1.44), P.box(1.84, .04, .04, 0, Hs + .9, -1.44)]; });
    var bal = B(g, 1.8, .82, .012, 0, Hs + .05, -1.44, '#fff', { mat: plexiMat(k), sharp: true }); bal.renderOrder = 2; bal.castShadow = false;
  };

  /* ---------- mkiosk 1x1: coffee kiosk cart with striped canopy and menu (front +z) ---------- */
  M.mkiosk = function (k, g, W, D, o) {
    var P = k.P, B = k.B, T = k.T, col = o.col || '#2f6b4f', cz = -.06, ty = .9;
    B(g, .82, .78, .52, 0, .1, cz, col, { r: .5 });
    B(g, .9, .04, .6, 0, ty - .02, cz, '#e9e4d6', { r: .35 });
    var ft = k.ctex('kioskFront', 256, 160, function (c, w, h) {
      c.fillStyle = col; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(255,255,255,.12)'; for (var i = 0; i < w; i += 20) c.fillRect(i, 0, 8, h);
      c.fillStyle = '#f4efe4'; c.beginPath(); c.arc(w / 2, h / 2, 50, 0, 7); c.fill(); c.fillStyle = col; c.font = '900 30px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('CAFÉ', w / 2, h / 2 + 2);
    });
    B(g, .76, .6, .006, 0, .18, cz + .262, '#fff', { mat: k.texMat('kioskFrontM' + col, ft, { roughness: .6 }), sharp: true });
    k.mm(g, 'kWheels', k.vc(.5, .3), function () {
      var a = [];
      [-1, 1].forEach(function (s) {
        a.push(P.tor(.17, .022, s * .44, .19, cz, '#2b2b2e', [0, PI / 2, 0], PI * 2, 16)); a.push(P.cy(.03, .03, .06, s * .44, .19, cz, '#c9a24a', 10, [0, 0, PI / 2]));
        for (var i = 0; i < 4; i++) a.push(P.box(.012, .32, .02, s * .44, .19 - .16, cz, '#2b2b2e', [i * PI / 4, 0, 0]));
      });
      a.push(P.box(.05, .1, .05, -.3, 0, cz + .18, '#2b2b2e')); a.push(P.box(.05, .1, .05, .3, 0, cz + .18, '#2b2b2e'));
      return a;
    });
    k.mm(g, 'kPosts', k.mat('#c9ced4', .3, .7), function () { var a = []; legs4(k, null, .4, .26, function (x, z) { a.push(P.cy(.015, .015, 1.0, x, ty, cz + z, '#fff', 8)); }); return a; });
    var aw = stripeTex(k, 'kioskAwn' + col, col, '#f4efe4', 10, 128, 16, true);
    var can = B(g, .96, .06, .68, 0, ty + 1.0, cz, '#fff', { mat: k.texMat('kioskAwnM' + col, aw, { roughness: .9 }) });
    k.mm(g, 'kValance', k.texMat('kioskAwnM' + col, aw, { roughness: .9 }), function () { return [P.box(.96, .12, .01, 0, ty + .9, cz + .34), P.box(.96, .12, .01, 0, ty + .9, cz - .34), P.box(.01, .12, .68, .48, ty + .9, cz), P.box(.01, .12, .68, -.48, ty + .9, cz)]; });
    var mt = k.ctex('kioskMenu', 192, 96, function (c, w, h) {
      c.fillStyle = '#1f2421'; c.fillRect(0, 0, w, h); c.fillStyle = '#f4efe4'; c.font = '700 16px Georgia, serif'; c.textAlign = 'center'; c.fillText('COFFEE', w / 2, 18);
      c.font = '400 11px Arial, sans-serif'; c.textAlign = 'left';
      [['ESPRESSO', '2.50'], ['LATTE', '3.20'], ['CAPPUCCINO', '3.00'], ['TEA', '2.00']].forEach(function (m, i) { c.fillText(m[0], 12, 38 + i * 15); c.textAlign = 'right'; c.fillText(m[1], w - 12, 38 + i * 15); c.textAlign = 'left'; });
    });
    B(g, .6, .3, .02, 0, ty + 1.07, cz + .2, '#fff', { mat: k.texMat('kioskMenuM', mt, { roughness: .8 }) }).rotation.x = -.15;
    B(g, .3, .3, .24, -.15, ty + .02, cz - .1, '#c9ced4', CH);
    k.mm(g, 'kMach', k.vc(.35, .4), function () {
      return [P.box(.3, .04, .24, -.15, ty + .32, cz - .1, '#1d1d20'), P.box(.24, .02, .08, -.15, ty + .02, cz + .04, '#2b2b2e'), P.cy(.025, .02, .05, -.2, ty + .17, cz + .04, '#2b2b2e', 8), P.cy(.025, .02, .05, -.1, ty + .17, cz + .04, '#2b2b2e', 8),
        P.cy(.03, .025, .05, -.15, ty + .04, cz + .04, '#f4f1ea', 10), P.cy(.032, .026, .08, .15, ty + .02, cz + .1, '#f4f1ea', 10), P.cy(.032, .026, .08, .23, ty + .02, cz + .12, '#f4f1ea', 10), P.cy(.034, .034, .02, .15, ty + .1, cz + .1, col, 10),
        P.cy(.035, .03, .2, .25, ty + .02, cz - .12, '#e9e4d6', 10), P.cy(.035, .03, .2, .25, ty + .06, cz - .12, '#e9e4d6', 10)];
    });
  };

  /* ---------- planter 1x1: square planter with a tall bird-of-paradise style plant ---------- */
  M.planter = function (k, g, W, D, o) {
    var P = k.P, B = k.B, ph = .5;
    B(g, .66, ph, .66, 0, 0, 0, o.col || '#5b5f63', { r: .7 });
    k.mm(g, 'plSlats', k.wood('#a87c52', .6), function () {
      var a = []; for (var i = 0; i < 6; i++) { a.push(P.box(.08, ph - .08, .02, -.25 + i * .1, .04, .335)); a.push(P.box(.08, ph - .08, .02, -.25 + i * .1, .04, -.335)); a.push(P.box(.02, ph - .08, .08, .335, .04, -.25 + i * .1)); a.push(P.box(.02, ph - .08, .08, -.335, .04, -.25 + i * .1)); } return a;
    });
    B(g, .6, .02, .6, 0, ph - .06, 0, '#3b2a1e', { r: 1 });
    k.mm(g, 'plStems', k.mat('#4b6b2e', .8), function () {
      var a = [], r = rng(61);
      for (var i = 0; i < 9; i++) { var an = i * 2.4, rr = .05 + r() * .06, L = .7 + r() * .6, lean = .1 + r() * .15; a.push(P.tube([Math.cos(an) * rr, ph - .05, Math.sin(an) * rr], [Math.cos(an) * (rr + lean), ph + L, Math.sin(an) * (rr + lean)], .012, '#fff', 5)); }
      return a;
    });
    k.mm(g, 'plLeaves', k.vc(.6), function () {
      var a = [], r = rng(61), cols = ['#2f6022', '#3a7030', '#24501b', '#4a8a3a'];
      for (var i = 0; i < 9; i++) {
        var an = i * 2.4, rr = .05 + r() * .06, L = .7 + r() * .6, lean = .1 + r() * .15, x = Math.cos(an) * (rr + lean), z = Math.sin(an) * (rr + lean), yaw = Math.atan2(x, z), tilt = 1.0 + r() * .35, len = .2 + r() * .06;
        a.push(leafPart(k, x + Math.sin(yaw) * Math.cos(tilt) * len, ph + L + Math.sin(tilt) * len, z + Math.cos(yaw) * Math.cos(tilt) * len, yaw, tilt, len, len * .42, cols[i % 4]));
      }
      return a;
    });
  };

  /* ---------- directory 1x1: mall directory totem with lit map panel (front +z) ---------- */
  M.directory = function (k, g, W, D, o) {
    var P = k.P, B = k.B;
    B(g, .74, .08, .34, 0, 0, 0, '#2a2c31', { r: .4, m: .3 });
    B(g, .64, 2.0, .2, 0, .08, 0, '#e9e7e2', { r: .45 });
    var tx = k.ctex('dirMapT', 256, 448, function (c, w, h) {
      c.fillStyle = '#f7f8fa'; c.fillRect(0, 0, w, h); c.fillStyle = '#1f3a6b'; c.fillRect(0, 0, w, 54);
      c.fillStyle = '#fff'; c.font = '900 26px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('DIRECTORY', w / 2, 28);
      c.fillStyle = '#dfe3e8'; c.fillRect(16, 70, w - 32, 200);
      var bl = [[24, 78, 90, 60, '#ff6fa8', 'A1'], [120, 78, 112, 60, '#38d6ff', 'A2'], [24, 146, 60, 116, '#ffb13b', 'B1'], [172, 146, 60, 116, '#7fd37a', 'B2'], [92, 200, 72, 62, '#c9a0ff', 'C1']];
      bl.forEach(function (b) { c.fillStyle = b[4]; c.fillRect(b[0], b[1], b[2], b[3]); c.fillStyle = '#1d1d20'; c.font = '700 14px Arial, sans-serif'; c.fillText(b[5], b[0] + b[2] / 2, b[1] + b[3] / 2); });
      c.fillStyle = '#e2483d'; c.beginPath(); c.arc(128, 170, 9, 0, 7); c.fill(); c.font = '700 11px Arial, sans-serif'; c.fillText('YOU ARE HERE', 128, 190);
      var leg = [['#ff6fa8', 'FASHION'], ['#38d6ff', 'TECH'], ['#ffb13b', 'SHOES'], ['#7fd37a', 'FOOD COURT'], ['#c9a0ff', 'CINEMA']];
      c.textAlign = 'left';
      leg.forEach(function (l, i) { c.fillStyle = l[0]; c.fillRect(24, 292 + i * 28, 18, 18); c.fillStyle = '#1d1d20'; c.font = '700 15px Arial, sans-serif'; c.fillText(l[1], 52, 302 + i * 28); });
      c.fillStyle = '#1f3a6b'; c.fillRect(0, h - 22, w, 22); c.fillStyle = '#fff'; c.font = '700 12px Arial, sans-serif'; c.textAlign = 'center'; c.fillText('LEVEL 1', w / 2, h - 10);
    });
    B(g, .54, .95, .006, 0, .78, .102, '#fff', { mat: glowMat(k, 'dirMapM', tx, .85), sharp: true }).castShadow = false;
    B(g, .65, .265, .21, 0, 1.82, 0, '#1f3a6b', { r: .4 });
    var it = k.ctex('dirIconsT', 256, 96, function (c, w, h) {
      c.fillStyle = '#1f3a6b'; c.fillRect(0, 0, w, h); c.strokeStyle = '#fff'; c.fillStyle = '#fff'; c.lineWidth = 5;
      c.beginPath(); c.arc(50, 48, 26, 0, 7); c.stroke(); c.font = '900 30px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('i', 50, 50);
      c.fillRect(110, 26, 36, 46); c.fillStyle = '#1f3a6b'; c.beginPath(); c.moveTo(128, 32); c.lineTo(118, 46); c.lineTo(138, 46); c.fill(); c.beginPath(); c.moveTo(128, 66); c.lineTo(118, 52); c.lineTo(138, 52); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(198, 30, 7, 0, 7); c.fill(); c.fillRect(190, 40, 16, 22); c.fillRect(186, 40, 4, 14); c.fillRect(206, 40, 4, 14); c.fillRect(191, 62, 5, 12); c.fillRect(200, 62, 5, 12);
    });
    B(g, .56, .2, .006, 0, 1.85, .106, '#fff', { mat: glowMat(k, 'dirIconsM', it, .9), sharp: true }).castShadow = false;
    k.mm(g, 'dirTrim', k.mat('#c9ced4', .25, .8), function () { return [P.box(.66, .02, .22, 0, .7, 0), P.box(.66, .02, .22, 0, 1.78, 0), P.box(.02, 1.06, .02, -.3, .72, .1), P.box(.02, 1.06, .02, .3, .72, .1)]; });
  };

  /* ================= CAR SHOWROOM ================= */

  /* side profiles (u = along the car, +u = front; v = height); body outline runs front-bottom -> over the top -> rear-bottom */
  var CARS = {
    sport: { rw: .25, wb: .86, bw: 1.28, cw: 1.02, by: .13, belt: .63,
      body: [[1.28, .13], [1.36, .22], [1.37, .36], [1.3, .52], [.45, .68], [-.8, .69], [-1.28, .67], [-1.37, .59], [-1.38, .4], [-1.33, .13]],
      cab: [[.55, .63], [-.05, .93], [-.45, .95], [-1.05, .68], [-1.1, .63]],
      roof: [[.0, .915], [-.05, .965], [-.46, .98], [-.53, .935]], hl: [1.32, .45], tl: [-1.41, .52], gr: [1.385, .31], bp: -.22, mir: .48 },
    sedan: { rw: .25, wb: .88, bw: 1.3, cw: 1.06, by: .14, belt: .63,
      body: [[1.3, .14], [1.37, .24], [1.38, .4], [1.3, .55], [.5, .65], [-.85, .68], [-1.3, .68], [-1.37, .61], [-1.38, .4], [-1.33, .14]],
      cab: [[.62, .62], [.12, .97], [-.6, .98], [-1.0, .68], [-1.04, .62]],
      roof: [[.15, .945], [.1, 1.0], [-.6, 1.012], [-.66, .955]], hl: [1.33, .47], tl: [-1.41, .55], gr: [1.4, .33], bp: -.25, mir: .55 },
    suv: { rw: .3, wb: .88, bw: 1.36, cw: 1.16, by: .2, belt: .79,
      body: [[1.3, .2], [1.37, .32], [1.38, .56], [1.3, .73], [.6, .8], [-1.2, .82], [-1.35, .8], [-1.38, .6], [-1.36, .2]],
      cab: [[.68, .78], [.25, 1.2], [-1.18, 1.22], [-1.32, .82], [-1.32, .78]],
      roof: [[.28, 1.17], [.22, 1.25], [-1.22, 1.27], [-1.34, 1.19]], hl: [1.34, .64], tl: [-1.41, .66], gr: [1.41, .45], bp: -.3, mir: .62 }
  };
  function carGeo(T, key, pts, c, w, bev) {
    if (GEOS[key]) return GEOS[key];
    var s = new T.Shape(), i;
    s.moveTo(pts[0][0], pts[0][1]);
    for (i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
    if (c) {
      var ra = c.rw + .07;
      [-c.wb, c.wb].forEach(function (cx) { s.lineTo(cx - ra, c.by); s.lineTo(cx - ra, c.rw); s.absarc(cx, c.rw, ra, PI, 0, true); s.lineTo(cx + ra, c.by); });
    }
    s.lineTo(pts[0][0], pts[0][1]);
    var d = w - 2 * bev, geo = new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelOffset: 0, bevelSegments: 2, curveSegments: 10 });
    geo.translate(0, 0, -d / 2); geo.rotateY(-PI / 2); geo.computeVertexNormals();
    geo.userData.cached = true; GEOS[key] = geo; return geo;
  }

  /* ---------- showcar 2x3: stylised car on an oval display platform; opts.col paint, opts.style sport|sedan|suv; front +z ---------- */
  M.showcar = function (k, g, W, D, o) {
    var P = k.P, T = k.T, st = CARS[o.style] ? o.style : 'sport', C = CARS[st], col = o.col || '#c8102e', lit = o.lit !== false;
    var pf = k.Cy(g, .97, .97, .1, 0, 0, 0, '#2a2c31', { r: .2, m: .5, seg: 20 }); pf.scale.set(1, 1, 1.47);
    var rim = k.torus(g, .955, .022, 0, .1, 0, '#000', { mat: lit ? k.emis('#dff4ff', '#8fd8ff', 2.0) : k.mat('#c9ced4', .3, .7), seg: 20 }, PI / 2, 0, 0);
    rim.scale.set(1, 1.47, 1); rim.castShadow = false;
    var cg = new T.Group(); cg.position.y = .1; g.add(cg);
    var paint = k.mat(col, .28, .55), wx = C.bw / 2 - .11;
    var gm = k.tmat('carGlass', function () { return new T.MeshStandardMaterial({ color: '#16202b', roughness: .06, metalness: .6, transparent: true, opacity: .88 }); });
    k.add(cg, carGeo(T, 'carBody' + st, C.body, C, C.bw, .03), col, { mat: paint });
    k.add(cg, carGeo(T, 'carCab' + st, C.cab, null, C.cw, .02), '#fff', { mat: gm });
    k.add(cg, carGeo(T, 'carRoof' + st, C.roof, null, C.cw + .02, .012), col, { mat: paint });
    k.mm(cg, 'carPaint' + st, paint, function () {
      return [P.box(C.cw + .012, (C.roof[0][1] - C.belt) - .02, .07, 0, C.belt, C.bp),
        P.rb(.1, .07, .06, .02, -C.cw / 2 - .05, C.belt + .02, C.mir), P.rb(.1, .07, .06, .02, C.cw / 2 + .05, C.belt + .02, C.mir)];
    });
    k.mm(cg, 'carTires' + st, k.mat('#17171a', .85), function () {
      var a = []; [-C.wb, C.wb].forEach(function (z) { [-wx, wx].forEach(function (x) { a.push(P.cy(C.rw, C.rw, .2, x, C.rw - .1, z, '#fff', 18, [0, 0, PI / 2])); }); }); return a;
    });
    k.mm(cg, 'carRims' + st, k.vc(.25, .75), function () {
      var a = [];
      [-C.wb, C.wb].forEach(function (z) {
        [-1, 1].forEach(function (s) {
          var x = s * wx, xo = s * (wx + .1), y = C.rw, rr = C.rw * .66;
          a.push(P.cy(rr, rr, .205, x, y - .1025, z, '#2b2d31', 18, [0, 0, PI / 2]));
          a.push(P.tor(rr, .016, xo, y, z, '#d5dae0', [0, PI / 2, 0], PI * 2, 18));
          for (var i = 0; i < 5; i++) a.push(P.box(.014, rr * 1.9, .045, xo, y - rr * .95, z, '#d5dae0', [i * PI / 5, 0, 0]));
          a.push(P.cy(.04, .04, .02, xo, y - .01, z, '#d5dae0', 10, [0, 0, PI / 2]));
        });
      });
      return a;
    });
    k.mm(cg, 'carDark' + st, k.vc(.4, .3), function () {
      var a = [P.rb(.56, .12, .06, .02, 0, C.gr[1] - .06, C.gr[0] - .02, '#141416'), P.box(.34, .09, .012, 0, C.gr[1] - .075, C.gr[0] + .012, '#202226'),
        P.box(.32, .08, .012, 0, C.by + .05, C.gr[0] - .025, '#f4f4f2'), P.box(.32, .08, .012, 0, C.tl[1] - .22, C.tl[0] + .02, '#f4f4f2'),
        P.box(C.bw + .008, C.belt - C.by - .12, .008, 0, C.by + .08, C.cab[0][0] - .05, '#141416'), P.box(C.bw + .008, C.belt - C.by - .12, .008, 0, C.by + .08, C.bp, '#141416'),
        P.box(C.bw + .012, .02, .1, 0, C.belt - .1, C.bp + .25, '#c9ced4'), P.box(C.bw + .012, .02, .1, 0, C.belt - .1, C.bp - .25, '#c9ced4')];
      if (st === 'suv') { a.push(P.box(.04, .04, 1.3, -C.cw / 2 + .1, 1.27, -.5, '#c9ced4')); a.push(P.box(.04, .04, 1.3, C.cw / 2 - .1, 1.27, -.5, '#c9ced4')); }
      if (st === 'sport') a.push(P.box(C.bw * .72, .025, .16, 0, C.body[6][1] + .07, -1.2, '#141416'), P.box(.04, .07, .06, -.4, C.body[6][1] + .01, -1.2, '#141416'), P.box(.04, .07, .06, .4, C.body[6][1] + .01, -1.2, '#141416'));
      return a;
    });
    k.mm(cg, 'carHL' + st, k.emis('#f4fbff', '#e8f6ff', lit ? 2.2 : .6), function () {
      return [P.rb(.3, .06, .1, .02, -C.bw / 2 + .24, C.hl[1], C.hl[0], '#fff', [-.5, 0, 0]), P.rb(.3, .06, .1, .02, C.bw / 2 - .24, C.hl[1], C.hl[0], '#fff', [-.5, 0, 0])];
    }).castShadow = false;
    k.mm(cg, 'carTL' + st, k.emis('#5a0a0a', '#ff2a2a', lit ? 1.6 : .5), function () {
      return [P.box(C.bw * .8, .045, .03, 0, C.tl[1], C.tl[0], '#fff'), P.rb(.22, .08, .05, .015, -C.bw / 2 + .16, C.tl[1] - .02, C.tl[0] + .01), P.rb(.22, .08, .05, .015, C.bw / 2 - .16, C.tl[1] - .02, C.tl[0] + .01)];
    }).castShadow = false;
  };

  function brochureMat(k) {
    return k.texMat('carBrochureM', k.ctex('carBrochure', 96, 128, function (c, w, h) {
      var gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#1d2230'); gr.addColorStop(1, '#3a4256'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
      c.fillStyle = '#c0392b'; c.beginPath(); c.moveTo(10, 78); c.lineTo(20, 62); c.lineTo(58, 56); c.lineTo(78, 66); c.lineTo(86, 78); c.closePath(); c.fill();
      c.fillStyle = '#111'; c.beginPath(); c.arc(26, 80, 7, 0, 7); c.arc(70, 80, 7, 0, 7); c.fill();
      c.fillStyle = '#fff'; c.font = '700 13px Arial, sans-serif'; c.textAlign = 'center'; c.fillText('NEW MODEL', w / 2, 24); c.font = '400 9px Arial, sans-serif'; c.fillText('TEST DRIVE TODAY', w / 2, 112);
    }), { roughness: .4 });
  }

  /* ---------- salesdesk 2x1: sales desk (customer side +z), monitor + brochures; chair behind on -z ---------- */
  M.salesdesk = function (k, g, W, D, o) {
    var P = k.P, B = k.B, ty = .75, acc = o.col || '#1f5fa8';
    k.mm(g, 'sdDesk', k.mat('#f4f5f6', .25), function () { return [P.box(1.84, .05, .62, 0, ty - .05, .14), P.box(.05, ty - .05, .58, -.895, 0, .14), P.box(.05, ty - .05, .58, .895, 0, .14)]; });
    B(g, 1.74, .62, .04, 0, .05, .42, '#26282d', { r: .3, m: .3 });
    B(g, 1.74, .025, .006, 0, .4, .443, '#000', { mat: k.emis('#000', acc, 1.4), sharp: true }).castShadow = false;
    var scr = k.tmat('sdScreen', function () {
      var t = k.ctex('sdScreenT', 128, 80, function (c, w, h) {
        c.fillStyle = '#eef2f6'; c.fillRect(0, 0, w, h); c.fillStyle = '#1f3a6b'; c.fillRect(0, 0, w, 12);
        c.fillStyle = '#c0392b'; c.beginPath(); c.moveTo(18, 52); c.lineTo(26, 40); c.lineTo(52, 36); c.lineTo(62, 44); c.lineTo(66, 52); c.closePath(); c.fill();
        c.fillStyle = '#1d1d20'; c.beginPath(); c.arc(28, 53, 5, 0, 7); c.arc(56, 53, 5, 0, 7); c.fill();
        c.fillStyle = '#9fb2bf'; for (var i = 0; i < 5; i++) c.fillRect(76, 22 + i * 9, 42 - (i * 9) % 18, 4);
      });
      return new k.T.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: '#ffffff', emissiveIntensity: .6, roughness: .2 });
    });
    k.mm(g, 'sdMon', k.mat('#2b2b2e', .4), function () {
      return [P.box(.18, .015, .14, -.35, ty, .2), P.box(.04, .2, .03, -.35, ty, .22), P.box(.58, .36, .03, -.35, ty + .14, .21), P.box(.44, .015, .15, -.35, ty, -.02), P.box(.06, .02, .1, -.02, ty, -.02)];
    });
    var sc = B(g, .54, .32, .005, -.35, ty + .16, .192, '#fff', { mat: scr, sharp: true }); sc.rotation.y = PI;
    var bm = brochureMat(k);
    [[.42, .22, .3], [.56, .25, -.15], [.7, .2, .1]].forEach(function (b) { var m = B(g, .16, .005, .21, b[0], ty + (b[0] - .4) * .02, b[1], '#fff', { mat: bm, sharp: true }); m.rotation.y = b[2]; });
    k.mm(g, 'sdItems', k.vc(.4, .2), function () {
      return [P.box(.1, .05, .06, .15, ty, .36, '#2b2b2e'), P.box(.09, .03, .004, .15, ty + .03, .34, '#f4f4f2', [-.4, 0, 0]),
        P.cy(.04, .035, .1, .78, ty, -.05, '#f4f1ea', 12), P.cy(.035, .035, .004, .78, ty + .095, -.05, '#4a2a14', 12), P.box(.16, .02, .22, -.75, ty, .1, '#1d1d20', [0, .2, 0])];
    });
    officeChair(k, g, 'sales', 0, -.2, 0, '#1d1d20', false);
    g.userData.seats = [[0, -.2, 0]]; g.userData.seatH = .5;
  };

  /* ---------- carsign 3x1: wall sign "AUTO GALLERY" with emissive letters (against the back wall) ---------- */
  M.carsign = function (k, g, W, D, o) {
    var P = k.P, B = k.B, hz = D / 2, z0 = -hz, y0 = 2.0, sw = 2.8, sh = .62, glow = o.col || '#8fd8ff';
    B(g, sw, sh, .04, 0, y0, z0 + .05, '#1b1d22', { r: .3, m: .55 });
    var tx = k.ctex('carSignT' + glow, 1024, 224, function (c, w, h) {
      c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
      c.strokeStyle = glow; c.lineWidth = 7; c.lineJoin = 'round'; c.beginPath();
      c.moveTo(70, 150); c.lineTo(96, 104); c.lineTo(168, 90); c.lineTo(214, 62); c.lineTo(282, 60); c.lineTo(330, 92); c.lineTo(372, 100); c.lineTo(388, 132); c.lineTo(378, 150); c.stroke();
      c.beginPath(); c.arc(130, 152, 18, PI, 0); c.stroke(); c.beginPath(); c.arc(320, 152, 18, PI, 0); c.stroke();
      c.beginPath(); c.moveTo(50, 172); c.lineTo(400, 172); c.stroke();
      c.fillStyle = '#ffffff'; c.font = '900 92px Arial, sans-serif'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText('AUTO', 430, 84);
      c.fillStyle = glow; c.font = '300 70px Arial, sans-serif'; c.fillText('G A L L E R Y', 432, 162);
    });
    B(g, sw - .1, sh - .1, .006, 0, y0 + .05, z0 + .093, '#fff', { mat: glowMat(k, 'carSignM' + glow, tx, 1.4, { roughness: .4 }), sharp: true }).castShadow = false;
    k.mm(g, 'csStand', k.mat('#c9ced4', .25, .8), function () { var a = []; [-1.2, -.4, .4, 1.2].forEach(function (x) { a.push(P.cy(.02, .02, .03, x, y0 + .3, z0 + .015, '#fff', 8, [PI / 2, 0, 0])); }); return a; });
    k.mm(g, 'csLed', k.emis('#000', glow, 1.2), function () { return [P.box(sw, .012, .02, 0, y0 - .012, z0 + .06), P.box(sw, .012, .02, 0, y0 + sh, z0 + .06)]; }).castShadow = false;
  };

  /* ---------- tirerack 1x1: two-tier rack with 4 wheels (rims facing +z) ---------- */
  M.tirerack = function (k, g, W, D, o) {
    var P = k.P, R = .22, xs = [-.23, .23], ys = [.31, .81], z = -.05;
    k.mm(g, 'trFrame', k.mat('#2b2d31', .4, .5), function () {
      var a = [];
      [-.46, .46].forEach(function (x) { a.push(P.box(.04, 1.12, .04, x, 0, z - .14)); a.push(P.box(.04, 1.12, .04, x, 0, z + .14)); a.push(P.box(.04, .04, .32, x, 1.08, z)); });
      ys.forEach(function (y) { var b = y - R; a.push(P.box(.94, .03, .03, 0, b - .03, z - .07)); a.push(P.box(.94, .03, .03, 0, b - .03, z + .07)); });
      a.push(P.box(.94, .04, .04, 0, 1.08, z - .14));
      return a;
    });
    k.mm(g, 'trTires', k.mat('#17171a', .85), function () {
      var a = []; ys.forEach(function (y) { xs.forEach(function (x) { a.push(P.cy(R, R, .19, x, y - .095, z, '#fff', 18, [PI / 2, 0, 0])); }); }); return a;
    });
    k.mm(g, 'trRims', k.vc(.25, .75), function () {
      var a = [], rr = R * .64;
      ys.forEach(function (y, j) {
        xs.forEach(function (x, i) {
          var zo = z + .1, c = (i + j) % 2 ? '#d5dae0' : '#2b2d31';
          a.push(P.cy(rr, rr, .195, x, y - .0975, z, '#3a3d42', 18, [PI / 2, 0, 0]));
          a.push(P.tor(rr, .014, x, y, zo, '#d5dae0', [0, 0, 0], PI * 2, 18));
          for (var s = 0; s < 5; s++) a.push(P.box(.045, rr * 1.9, .014, x, y - rr * .95, zo, c, [0, 0, s * PI / 5]));
          a.push(P.cy(.035, .035, .02, x, y - .01, zo, '#d5dae0', 10, [PI / 2, 0, 0]));
        });
      });
      return a;
    });
    k.mm(g, 'trTags', k.vc(.6), function () { return [P.box(.1, .06, .004, -.23, ys[0] - R - .02, z + .1, '#f2c414', [-.2, 0, 0]), P.box(.1, .06, .004, .23, ys[1] - R - .02, z + .1, '#f2c414', [-.2, 0, 0])]; });
  };

  /* ---------- keybox 1x1: small podium with car keys and a brochure stand ---------- */
  M.keybox = function (k, g, W, D, o) {
    var P = k.P, B = k.B, ty = 1.0, acc = o.col || '#8fd8ff';
    k.Cy(g, .3, .32, .04, 0, 0, 0, '#1b1d22', { r: .3, m: .4, seg: 20 });
    k.Cy(g, .2, .22, ty - .08, 0, .04, 0, '#f4f5f6', { r: .25, seg: 20 });
    k.Cy(g, .3, .3, .04, 0, ty - .04, 0, '#1b1d22', { r: .2, m: .5, seg: 20 });
    k.torus(g, .215, .01, 0, .18, 0, '#000', { mat: k.emis('#000', acc, 1.6), seg: 20 }, PI / 2, 0, 0).castShadow = false;
    B(g, .44, .012, .3, 0, ty, .0, '#1d1d20', { r: .6, sharp: true });
    k.mm(g, 'kbKeys', k.vc(.35, .3), function () {
      var a = [];
      [[-.1, .04, .3], [.08, -.02, -.5]].forEach(function (f) {
        a.push(P.rb(.05, .02, .09, .01, f[0], ty + .012, f[1], '#141416', [0, f[2], 0])); a.push(P.cy(.012, .012, .004, f[0], ty + .032, f[1], '#c9ced4', 10));
        a.push(P.tor(.024, .004, f[0] + Math.sin(f[2]) * .07, ty + .016, f[1] + Math.cos(f[2]) * .07, '#d5dae0', [PI / 2, 0, 0], PI * 2, 12));
        a.push(P.box(.014, .004, .06, f[0] + Math.sin(f[2]) * .12, ty + .014, f[1] + Math.cos(f[2]) * .12, '#d5dae0', [0, f[2], 0]));
      });
      a.push(P.box(.04, .002, .03, -.1 + .02, ty + .014, .04 + .08, '#f2c414'));
      return a;
    });
    var st = B(g, .2, .26, .006, .0, ty + .01, -.1, '#fff', { mat: brochureMat(k), sharp: true }); st.rotation.x = -.25;
    k.mm(g, 'kbStand', plexiMat(k), function () { return [P.box(.22, .28, .006, 0, ty, -.11, '#fff', [-.25, 0, 0]), P.box(.22, .006, .08, 0, ty, -.06)]; }).renderOrder = 2;
    k.Sp(g, .04, -.16, ty + .04, .1, '#f4f4f2', { r: .5, seg: 10 }).scale.set(1, .2, 1);
  };

  /* ================= NIGHTCLUB ================= */
  var NEON = ['#ff2d95', '#2d7bff', '#9b30ff', '#21e6ff'];

  /* ---------- dancefloor 4x4: LED tiles (4.5 cm tall). userData.mats = the 4 tile materials (pulse emissiveIntensity), userData.tiles not exposed ---------- */
  M.dancefloor = function (k, g, W, D, o) {
    var P = k.P, T = k.T, n = 8, pitch = 3.84 / n, ts = pitch - .03, h0 = .03;
    k.B(g, 3.92, h0, 3.92, 0, 0, 0, '#0c0c10', { r: .4, sharp: true });
    k.mm(g, 'dfTrim', k.mat('#c9ced4', .2, .85), function () { return [P.box(3.96, .045, .04, 0, 0, -1.96), P.box(3.96, .045, .04, 0, 0, 1.96), P.box(.04, .045, 3.92, -1.96, 0, 0), P.box(.04, .045, 3.92, 1.96, 0, 0)]; });
    var mats = [];
    NEON.forEach(function (c, ci) {
      var m = k.tmat('dfTileM' + ci, function () { return new T.MeshStandardMaterial({ color: k.sh(c, .15), emissive: c, emissiveIntensity: .85, roughness: .22, metalness: .1 }); });
      mats.push(m);
      var mesh = k.mm(g, 'dfTiles' + ci, m, function () {
        var a = [], r = rng(7);
        for (var i = 0; i < n; i++) for (var j = 0; j < n; j++) {
          var pick = (i * 3 + j * 5 + Math.floor(r() * 2.2) + ((i + j) % 2) * 2) % 4;
          if (pick === ci) a.push(P.box(ts, .012, ts, -1.92 + (i + .5) * pitch, h0, -1.92 + (j + .5) * pitch));
        }
        return a;
      });
      mesh.castShadow = false;
    });
    g.userData.mats = mats;
  };

  /* ---------- djbooth 2x1: DJ booth (front +z faces the floor), decks + mixer + laptop, lit front panel ---------- */
  M.djbooth = function (k, g, W, D, o) {
    var P = k.P, B = k.B, cz = .1, dep = .6, ty = 1.05, fz = cz + dep / 2;
    B(g, 1.9, ty, dep, 0, 0, cz, '#121217', { r: .35, m: .3 });
    var ft = k.ctex('djFront', 512, 256, function (c, w, h) {
      c.fillStyle = '#05050a'; c.fillRect(0, 0, w, h);
      var bars = 28;
      for (var i = 0; i < bars; i++) {
        var hh = (.25 + .7 * Math.abs(Math.sin(i * .55) * Math.cos(i * .21))) * h * .8, x = 16 + i * (w - 32) / bars;
        var gr = c.createLinearGradient(0, h, 0, h - hh); gr.addColorStop(0, '#2d7bff'); gr.addColorStop(.6, '#9b30ff'); gr.addColorStop(1, '#ff2d95');
        c.fillStyle = gr; for (var y = 0; y < hh; y += 10) c.fillRect(x, h - 14 - y, (w - 32) / bars - 5, 7);
      }
      c.strokeStyle = '#21e6ff'; c.lineWidth = 4; c.strokeRect(6, 6, w - 12, h - 12);
    });
    B(g, 1.82, .9, .006, 0, .08, fz + .003, '#fff', { mat: glowMat(k, 'djFrontM', ft, 1.1, { roughness: .4 }), sharp: true }).castShadow = false;
    B(g, 1.96, .04, dep + .08, 0, ty, cz + .02, '#1d1d22', { r: .3, m: .4 });
    k.mm(g, 'djEdge', k.emis('#000', '#ff2d95', 1.1), function () { return [P.box(1.96, .015, .015, 0, ty + .02, fz + .065), P.box(1.9, .015, .015, 0, .02, fz + .01)]; }).castShadow = false;
    var t = ty + .04;
    k.mm(g, 'djDecks', k.vc(.35, .4), function () {
      var a = [];
      [-.55, .55].forEach(function (x) {
        a.push(P.rb(.44, .07, .36, .02, x, t, cz, '#2b2d31')); a.push(P.cy(.15, .15, .015, x - .04, t + .07, cz, '#0c0c0e', 20));
        a.push(P.box(.015, .015, .2, x + .14, t + .09, cz - .02, '#c9ced4', [0, -.3, 0])); a.push(P.cy(.02, .02, .03, x + .17, t + .07, cz - .12, '#c9ced4', 10));
        a.push(P.box(.03, .012, .1, x + .17, t + .07, cz + .12, '#c9ced4'));
      });
      a.push(P.rb(.34, .08, .36, .02, 0, t, cz, '#1d1d20'));
      for (var i = 0; i < 4; i++) for (var j = 0; j < 3; j++) a.push(P.cy(.012, .012, .02, -.11 + i * .073, t + .08, cz - .12 + j * .06, '#c9ced4', 8));
      a.push(P.box(.02, .015, .08, -.06, t + .08, cz + .1, '#f4f4f2')); a.push(P.box(.02, .015, .08, .06, t + .08, cz + .1, '#f4f4f2')); a.push(P.box(.08, .015, .02, 0, t + .08, cz + .15, '#f4f4f2'));
      a.push(P.box(.03, .2, .03, -.15, t, cz - .22, '#3a3d42')); a.push(P.box(.03, .2, .03, .15, t, cz - .22, '#3a3d42')); a.push(P.box(.38, .014, .26, 0, t + .2, cz - .14, '#3a3d42'));
      a.push(P.box(.34, .014, .24, 0, t + .214, cz - .14, '#2b2d31')); a.push(P.box(.34, .22, .01, 0, t + .228, cz - .02, '#2b2d31', [.25, 0, 0]));
      a.push(P.tor(.09, .012, -.62, t + .1, cz - .23, '#1d1d20', [0, 0, 0], PI, 12)); a.push(P.rb(.05, .09, .07, .02, -.71, t + .02, cz - .23, '#1d1d20')); a.push(P.rb(.05, .09, .07, .02, -.53, t + .02, cz - .23, '#1d1d20'));
      return a;
    });
    k.mm(g, 'djLabels', k.emis('#000', '#21e6ff', 1.6), function () {
      return [P.cy(.04, .04, .004, -.59, t + .086, cz, '#fff', 14), P.cy(.04, .04, .004, .51, t + .086, cz, '#fff', 14), P.box(.3, .19, .003, 0, t + .243, cz - .027, '#fff', [.25, 0, 0])];
    }).castShadow = false;
  };

  /* ---------- clubbar 3x1: neon-lit bar counter, 3 stools at +z (sitters face the bar, -z) ---------- */
  M.clubbar = function (k, g, W, D, o) {
    var P = k.P, B = k.B, hz = D / 2, cz = -.2, ty = 1.05, n1 = o.col || NEON[0], n2 = NEON[1];
    B(g, W * .94, 1.0, .5, 0, 0, cz, '#101014', { r: .3, m: .4 });
    B(g, W * .98, .05, .64, 0, 1.0, cz + .05, '#0a0a0c', { r: .12, m: .3 });
    k.mm(g, 'cbNeon1' + n1, k.emis(k.sh(n1, .3), n1, 1.2), function () { return [P.tube([-1.36, .86, cz + .26], [1.36, .86, cz + .26], .014, '#fff', 8), P.box(W * .98, .01, .01, 0, .995, cz + .37)]; }).castShadow = false;
    k.mm(g, 'cbNeon2', k.emis(k.sh(n2, .3), n2, 1.2), function () {
      var a = [P.tube([-1.36, .16, cz + .26], [1.36, .16, cz + .26], .014, '#fff', 8)];
      for (var i = 0; i < 7; i++) { var x = -1.3 + i * .37; a.push(P.tube([x, .3, cz + .26], [x + .185, .7, cz + .26], .01, '#fff', 6)); a.push(P.tube([x + .185, .7, cz + .26], [x + .37, .3, cz + .26], .01, '#fff', 6)); }
      return a;
    }).castShadow = false;
    k.add(g, bottlesGeo(k, 'cbBot', [[-1.25, ty, cz - .2, '#2d5a2a'], [-1.15, ty, cz - .18, '#c9d9e0', 1, '#c0392b'], [-1.05, ty, cz - .21, '#6b3a1a'], [-.95, ty, cz - .17, '#1c3b5e'], [1.0, ty, cz - .2, '#8a1e2c', .9], [1.1, ty, cz - .18, '#d9a441']]), '#fff', { mat: k.vc(.12, .15) });
    k.mm(g, 'cbBotGlow', k.emis('#000', NEON[2], 1.6), function () { return [P.box(.5, .01, .1, -1.1, ty - .005, cz - .19), P.box(.3, .01, .1, 1.05, ty - .005, cz - .19)]; }).castShadow = false;
    var mg = k.lathe('martini', [[0, 0], [.035, 0], [.035, .004], [.004, .01], [.004, .09], [.06, .15], [.057, .152], [0, .1]], 12);
    var gl = k.mm(g, 'cbGlasses', k.glass(), function () { return [P.geo(mg, -.3, ty, cz + .05), P.geo(mg, .35, ty, cz + .1), P.geo(k.lathe('tumbler', LATHE.tumbler, 12), .05, ty, cz + .02)]; }); gl.castShadow = false; gl.renderOrder = 2;
    k.mm(g, 'cbDrinks', k.mat('#ff4fb0', .1, 0, '#ff2d95', .6), function () { return [P.cy(.045, .005, .045, -.3, ty + .1, cz + .05, '#fff', 12), P.cy(.045, .005, .045, .35, ty + .1, cz + .1, '#fff', 12), P.cy(.026, .026, .07, .05, ty + .006, cz + .02, '#fff', 10)]; });
    var sz = hz - .2, seats = [[-.95, sz, PI], [0, sz, PI], [.95, sz, PI]];
    k.mm(g, 'cbStoolBase', k.mat('#c9ced4', .2, .85), function () {
      var a = []; seats.forEach(function (s) { a.push(P.cy(.16, .18, .03, s[0], 0, s[1], '#fff', 18)); a.push(P.cy(.024, .024, .66, s[0], .03, s[1], '#fff', 10)); a.push(P.tor(.13, .011, s[0], .28, s[1], '#fff', [PI / 2, 0, 0], PI * 2, 16)); }); return a;
    });
    k.mm(g, 'cbStoolSeat', k.mat('#141416', .45), function () { return seats.map(function (s) { return P.cy(.17, .15, .07, s[0], .68, s[1], '#fff', 18); }); });
    k.mm(g, 'cbStoolRing' + n1, k.emis(k.sh(n1, .3), n1, 1.1), function () { return seats.map(function (s) { return P.tor(.165, .008, s[0], .715, s[1], '#fff', [PI / 2, 0, 0], PI * 2, 18); }); }).castShadow = false;
    g.userData.seats = seats; g.userData.seatH = .75;
  };

  /* ---------- vipbooth 2x2: curved velvet booth around a low table with a bottle on ice; 2 seats ---------- */
  M.vipbooth = function (k, g, W, D, o) {
    var P = k.P, T = k.T, col = o.col || '#5a1040', ph0 = PI - 1.75, phL = 3.5;
    var prof = [[.5, 0], [.5, .32], [.53, .4], [.6, .43], [.78, .43], [.82, .45], [.84, .55], [.86, .88], [.9, .95], [.96, .94], [.97, .88], [.97, 0]];
    var vm = k.dbl(col, .95);
    k.add(g, k.merge('vipSofa', function () {
        var lat = new T.LatheGeometry(prof.map(function (p) { return new T.Vector2(p[0], p[1]); }), 20, ph0, phL);
        var sh = new T.Shape(); sh.moveTo(prof[0][0], prof[0][1]); for (var i = 1; i < prof.length; i++) sh.lineTo(prof[i][0], prof[i][1]); sh.lineTo(prof[0][0], prof[0][1]);
        var cap = new T.ShapeGeometry(sh);
        return [P.geo(lat, 0, 0, 0), P.geo(cap, 0, 0, 0, '#fff', [0, ph0 - PI / 2, 0]), P.geo(cap, 0, 0, 0, '#fff', [0, ph0 + phL - PI / 2, 0])];
    }), col, { mat: vm });
    k.mm(g, 'vipButtons' + col, k.mat(k.sh(col, .55), .6), function () {
      var a = []; for (var r = 0; r < 2; r++) for (var i = 0; i < 11; i++) { var ph = ph0 + .2 + i * (phL - .4) / 10 + (r % 2) * .15; if (r && i === 10) continue; a.push(P.sp(.012, Math.sin(ph) * .85, .62 + r * .16, Math.cos(ph) * .85, '#fff', 6)); } return a;
    });
    k.mm(g, 'vipGlow' + NEON[0], k.emis('#000', NEON[0], 1.8), function () { return [P.tor(.96, .012, 0, .03, 0, '#fff', [-PI / 2, 0, PI / 2 - phL / 2], phL, 20)]; }).castShadow = false;
    var tz = .08;
    k.mm(g, 'vipTable', k.mat(GOLD, .3, .8), function () { return [P.cy(.16, .2, .03, 0, 0, tz, '#fff', 18), P.cy(.04, .04, .4, 0, .03, tz, '#fff', 10)]; });
    k.Cy(g, .34, .34, .03, 0, .43, tz, '#0c0c0e', { r: .1, m: .4, seg: 20 });
    var ty = .46;
    k.add(g, k.lathe('bucket', LATHE.bucket, 14), '#c9ced4', CH, .02, ty, tz - .06);
    k.mm(g, 'vipIce', k.mat('#eef9ff', .1, 0, '#9fdcf0', .25), function () { var a = [], r = rng(3); for (var i = 0; i < 7; i++) { var an = i * .9; a.push(P.box(.035, .03, .035, .02 + Math.cos(an) * .06, ty + .14, tz - .06 + Math.sin(an) * .06, '#fff', [r(), r(), r()])); } return a; });
    var bg = new T.Group(); bg.position.set(.02, ty + .04, tz - .06); bg.rotation.set(.25, 0, .12); g.add(bg);
    k.add(bg, k.lathe('bottle', LATHE.bottle, 10), '#14361f', { r: .15, m: .2 });
    k.Cy(bg, .015, .015, .079, 0, .23, 0, GOLD, { r: .3, m: .8, seg: 8 });
    var fl = k.lathe('flute', [[0, 0], [.03, 0], [.03, .004], [.004, .01], [.004, .1], [.02, .12], [.024, .2], [.021, .2], [.017, .125], [0, .115]], 12);
    var fg = k.mm(g, 'vipFlutes', k.glass(), function () { return [P.geo(fl, -.18, ty, tz + .1), P.geo(fl, .2, ty, tz + .12)]; }); fg.castShadow = false; fg.renderOrder = 2;
    k.mm(g, 'vipFizz', k.mat('#f2d98a', .1, 0, '#a88a2a', .4), function () { return [P.cy(.019, .015, .06, -.18, ty + .125, tz + .1, '#fff', 10), P.cy(.019, .015, .06, .2, ty + .125, tz + .12, '#fff', 10)]; });
    var ang = .5, rr = .73;
    g.userData.seats = [[-Math.sin(ang) * rr, -Math.cos(ang) * rr, ang], [Math.sin(ang) * rr, -Math.cos(ang) * rr, -ang]]; g.userData.seatH = .43;
  };

  /* ---------- speakers 1x1: tall speaker stack (2 subs, mid, horn), woofers facing +z ---------- */
  M.speakers = function (k, g, W, D, o) {
    var P = k.P, T = k.T, lit = o.lit !== false, cz = -.04;
    var cab = [[.8, .6, .62, 0], [.8, .6, .62, .6], [.7, .5, .56, 1.2], [.66, .36, .52, 1.7]];
    k.mm(g, 'spkCabs', k.mat('#17171b', .8), function () { return cab.map(function (c) { return P.rb(c[0], c[1] - .01, c[2], .02, 0, c[3], cz); }); });
    k.mm(g, 'spkCorners', k.mat('#9aa0a6', .3, .7), function () { var a = []; cab.forEach(function (c) { [-1, 1].forEach(function (s) { a.push(P.box(.04, .04, .04, s * (c[0] / 2 - .02), c[3] + c[1] - .05, cz + c[2] / 2 - .01)); a.push(P.box(.04, .04, .04, s * (c[0] / 2 - .02), c[3] + .01, cz + c[2] / 2 - .01)); }); }); return a; });
    var cone = k.lathe('spkCone', [[0, -.06], [.04, -.05], [.2, 0], [.22, .005], [.24, .005]], 18);
    k.mm(g, 'spkCones', k.tmat('vcDbl6', function () { return new T.MeshStandardMaterial({ vertexColors: true, roughness: .6, side: T.DoubleSide }); }), function () {
      var a = [], fz = cz + .31;
      a.push(P.geo(cone, 0, .3, fz, '#2b2b2e', [PI / 2, 0, 0], [1, 1, 1])); a.push(P.geo(cone, 0, .9, fz, '#2b2b2e', [PI / 2, 0, 0], [1, 1, 1]));
      a.push(P.geo(cone, -.17, 1.45, fz - .03, '#2b2b2e', [PI / 2, 0, 0], [.6, .6, .6])); a.push(P.geo(cone, .17, 1.45, fz - .03, '#2b2b2e', [PI / 2, 0, 0], [.6, .6, .6]));
      a.push(P.sp(.05, 0, .3, fz - .04, '#141416', 10, [1, 1, .5])); a.push(P.sp(.05, 0, .9, fz - .04, '#141416', 10, [1, 1, .5]));
      a.push(P.box(.5, .2, .06, 0, 1.78, cz + .24, '#2b2b2e')); a.push(P.box(.38, .1, .02, 0, 1.83, cz + .27, '#0c0c0e'));
      a.push(P.box(.6, .03, .03, 0, 1.2 + .03, cz + .27, '#9aa0a6'));
      return a;
    });
    k.mm(g, 'spkRings', lit ? k.emis('#000', '#2d7bff', 1.6) : k.mat('#3a3d42', .4), function () {
      return [P.tor(.235, .012, 0, .3, cz + .315, '#fff', [0, 0, 0], PI * 2, 20), P.tor(.235, .012, 0, .9, cz + .315, '#fff', [0, 0, 0], PI * 2, 20), P.box(.4, .012, .01, 0, 2.0, cz + .265)];
    }).castShadow = false;
    k.mm(g, 'spkCable', k.mat('#1d1d20', .7), function () { return [P.tube([.3, .02, cz - .3], [.3, .2, cz - .32], .012, '#fff', 5), P.tube([.3, .02, cz - .3], [.42, .01, .3], .012, '#fff', 5)]; });
  };

  /* ---------- truss 2x1: floor-standing lighting truss (~3.3 m) with coloured spots, beams and a mirror ball ---------- */
  M.truss = function (k, g, W, D, o) {
    var P = k.P, T = k.T, Ht = 3.15, tx = .82, s = .13, ty = Ht - .3;
    k.mm(g, 'trussBars', k.mat('#c9ced4', .25, .85), function () {
      var a = [], c4 = [[-s, -s], [s, -s], [s, s], [-s, s]], i, j;
      [-tx, tx].forEach(function (x) {
        c4.forEach(function (c) { a.push(P.tube([x + c[0], .04, c[1]], [x + c[0], Ht, c[1]], .018, '#fff', 6)); });
        for (i = 0; i < 6; i++) {
          var y0 = .1 + i * .5, y1 = y0 + .5;
          for (j = 0; j < 4; j++) { var p = c4[j], q = c4[(j + 1) % 4]; a.push(P.tube([x + p[0], y0, p[1]], [x + q[0], Math.min(y1, Ht), q[1]], .008, '#fff', 4)); }
        }
        a.push(P.box(.4, .02, .4, x, 0, 0));
      });
      [[-s, -s], [-s, s], [s, -s], [s, s]].forEach(function (c) { a.push(P.tube([-tx, ty + s + c[0], c[1]], [tx, ty + s + c[0], c[1]], .018, '#fff', 6)); });
      for (i = 0; i < 6; i++) {
        var x0 = -tx + i * (2 * tx / 6), x1 = x0 + 2 * tx / 6;
        a.push(P.tube([x0, ty, -s], [x1, ty + 2 * s, -s], .008, '#fff', 4)); a.push(P.tube([x0, ty, s], [x1, ty + 2 * s, s], .008, '#fff', 4));
        a.push(P.tube([x0, ty, -s], [x1, ty, s], .008, '#fff', 4)); a.push(P.tube([x0, ty + 2 * s, s], [x1, ty + 2 * s, -s], .008, '#fff', 4));
      }
      return a;
    });
    var xs = [-.56, -.19, .19, .56];
    function aim(i) { var t = i % 2 ? .24 : .14, x = xs[i], a = [x, ty - .16, 0], d = [i < 2 ? .06 : -.06, -Math.cos(t), Math.sin(t)]; return { at: function (L) { return [a[0] + d[0] * L, a[1] + d[1] * L, a[2] + d[2] * L]; } }; }
    k.mm(g, 'trussCans', k.mat('#141416', .5, .3), function () {
      var a = [];
      xs.forEach(function (x, i) { var m = aim(i); a.push(P.box(.03, .16, .03, x, ty - .16, 0)); a.push(P.box(.2, .03, .03, x, ty - .17, 0)); a.push(P.tube(m.at(-.02), m.at(.22), .07, '#fff', 14, .085)); });
      return a;
    });
    var lm = k.tmat('trussLens', function () { return new T.MeshBasicMaterial({ vertexColors: true }); });
    k.mm(g, 'trussLenses', lm, function () { return xs.map(function (x, i) { var m = aim(i); return P.tube(m.at(.22), m.at(.232), .075, NEON[i], 14); }); }).castShadow = false;
    var bm = k.tmat('trussBeam', function () { return new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: .16, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide }); });
    var bmM = k.mm(g, 'trussBeams', bm, function () {
      return xs.map(function (x, i) { var m = aim(i), pt = P.tube(m.at(.24), m.at(1.35), .065, NEON[i], 12, .14); pt.g = new T.CylinderGeometry(.14, .065, 1.11, 12, 1, true); return pt; });
    }); bmM.castShadow = false; bmM.renderOrder = 5;
    var mb = k.tmat('mirrorBall', function () {
      var t = k.ctex('mirrorBallT', 64, 32, function (c, w, h) { var r = rng(4); for (var i = 0; i < w; i += 4) for (var j = 0; j < h; j += 4) { var v = 120 + Math.floor(r() * 135); c.fillStyle = 'rgb(' + v + ',' + v + ',' + (v + 10 > 255 ? 255 : v + 10) + ')'; c.fillRect(i, j, 4, 4); } });
      return new T.MeshStandardMaterial({ map: t, roughness: .15, metalness: .95, emissive: '#3a3550', emissiveIntensity: .4 });
    });
    k.Sp(g, .16, 0, ty - .6, 0, '#fff', { mat: mb, seg: 14 });
    k.Cy(g, .004, .004, .44, 0, ty - .44, 0, '#c9ced4', { r: .3, m: .8, seg: 4 });
  };

  /* ================= SCHOOL ================= */
  var STEEL = '#7a8088';
  function bballMat(k) {
    return k.tmat('bball', function () {
      var t = k.ctex('bballT', 128, 64, function (c, w, h) {
        c.fillStyle = '#d9692a'; c.fillRect(0, 0, w, h); c.strokeStyle = '#1d1d20'; c.lineWidth = 2.5;
        c.beginPath(); c.moveTo(0, h / 2); c.lineTo(w, h / 2); c.stroke();
        [w / 4, 3 * w / 4].forEach(function (x) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); });
        c.beginPath(); c.ellipse(w / 2, h / 2, w / 7, h / 2, 0, 0, 7); c.stroke(); c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(w * .1, h * .3, w * .1, h * .7, 0, h); c.stroke();
        c.beginPath(); c.moveTo(w, 0); c.bezierCurveTo(w * .9, h * .3, w * .9, h * .7, w, h); c.stroke();
      });
      return new k.T.MeshStandardMaterial({ map: t, roughness: .75 });
    });
  }
  /* school chair (plastic shell, steel legs), sitter faces +z, seat top .45 */
  function schoolChair(k, g, x, z, face, col) {
    var P = k.P, cg = new k.T.Group(); cg.position.set(x, 0, z); cg.rotation.y = face; g.add(cg);
    k.mm(cg, 'schChairF', k.mat(STEEL, .35, .6), function () {
      var a = [];
      [-1, 1].forEach(function (s) {
        a.push(P.tube([s * .17, 0, .16], [s * .17, .41, .15], .012, '#fff', 6)); a.push(P.tube([s * .17, 0, -.17], [s * .17, .41, -.15], .012, '#fff', 6));
        a.push(P.tube([s * .17, .41, -.15], [s * .16, .76, -.2], .012, '#fff', 6)); a.push(P.tube([s * .17, .12, .16], [s * .17, .12, -.17], .009, '#fff', 5));
      });
      a.push(P.tube([-.17, .4, .15], [.17, .4, .15], .01, '#fff', 5));
      return a;
    });
    k.mm(cg, 'schChairS' + col, k.mat(col, .45), function () { return [P.rb(.4, .04, .37, .015, 0, .41, 0), P.rb(.38, .22, .03, .012, 0, .54, -.19, '#fff', [-.12, 0, 0])]; });
  }

  /* ---------- sdesk 1x1: school desk + chair; the student sits on the +z side facing -z (board at the back wall) ---------- */
  M.sdesk = function (k, g, W, D, o) {
    var P = k.P, B = k.B, col = o.col || '#2e6fd0', ty = .72, dz = -.22;
    k.mm(g, 'sdkFrame', k.mat(STEEL, .35, .6), function () {
      var a = []; legs4(k, null, .3, .17, function (x, z) { a.push(P.box(.032, ty - .03, .032, x, 0, dz + z)); });
      a.push(P.box(.03, .03, .38, -.3, .1, dz)); a.push(P.box(.03, .03, .38, .3, .1, dz));
      a.push(P.box(.6, .015, .3, 0, ty - .16, dz - .02)); a.push(P.box(.6, .1, .015, 0, ty - .16, dz - .17)); a.push(P.box(.6, .04, .015, 0, ty - .16, dz + .13));
      return a;
    });
    B(g, .7, .03, .45, 0, ty - .03, dz, '#d9b98a', { mat: k.wood('#d9b98a', .5) });
    var nb = k.ctex('notebookT', 128, 96, function (c, w, h) {
      c.fillStyle = '#fbfaf4'; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(w / 2 - 1, 0, 2, h);
      c.strokeStyle = 'rgba(70,110,190,.45)'; c.lineWidth = 1; for (var i = 10; i < h; i += 8) { c.beginPath(); c.moveTo(0, i); c.lineTo(w, i); c.stroke(); }
      c.strokeStyle = 'rgba(30,30,60,.75)'; c.lineWidth = 1.4; for (i = 0; i < 6; i++) { c.beginPath(); c.moveTo(8, 16 + i * 8); c.lineTo(10 + 20 + (i * 11) % 28, 16 + i * 8); c.stroke(); }
      c.font = '700 11px Arial, sans-serif'; c.fillStyle = '#c0392b'; c.fillText('2 + 2 = 4', w / 2 + 8, 26);
    });
    var n = B(g, .3, .006, .21, -.05, ty, dz + .05, '#fff', { mat: k.texMat('notebookM', nb, { roughness: .9 }), sharp: true }); n.rotation.y = .12;
    k.mm(g, 'sdkItems', k.vc(.5), function () {
      return [P.cy(.005, .005, .16, .16, ty + .006, dz + .08, '#f2c414', 6, [PI / 2, .5, 0]), P.box(.04, .015, .025, .22, ty, dz - .1, '#e8436f'),
        P.rb(.2, .05, .07, .02, .2, ty, dz - .14, col, [0, -.2, 0]), P.box(.24, .03, .18, -.12, ty - .14, dz - .02, '#c0392b'), P.box(.22, .03, .17, -.1, ty - .11, dz - .03, '#2e8b57')];
    });
    schoolChair(k, g, 0, .25, PI, col);
    g.userData.seats = [[0, .25, PI]]; g.userData.seatH = .45;
  };

  /* ---------- blackboard 3x1: green chalkboard on the back wall (tactic + sums), chalk tray ---------- */
  M.blackboard = function (k, g, W, D, o) {
    var P = k.P, B = k.B, hz = D / 2, z0 = -hz, bw = 2.7, bh = 1.15, y0 = .9;
    var tx = k.ctex('chalkT', 768, 320, function (c, w, h) {
      c.fillStyle = '#2c4a3a'; c.fillRect(0, 0, w, h);
      var r = rng(13); c.fillStyle = 'rgba(255,255,255,.04)'; for (var i = 0; i < 40; i++) { c.beginPath(); c.ellipse(r() * w, r() * h, 40 + r() * 80, 10 + r() * 20, r() * 3, 0, 7); c.fill(); }
      c.strokeStyle = 'rgba(245,245,235,.85)'; c.fillStyle = 'rgba(245,245,235,.9)'; c.lineWidth = 3; c.lineCap = 'round';
      var px = 30, py = 40, pw = 330, ph = 240;
      c.strokeRect(px, py, pw, ph); c.beginPath(); c.moveTo(px + pw / 2, py); c.lineTo(px + pw / 2, py + ph); c.stroke(); c.beginPath(); c.arc(px + pw / 2, py + ph / 2, 30, 0, 7); c.stroke();
      c.strokeRect(px, py + ph / 2 - 55, 50, 110); c.strokeRect(px + pw - 50, py + ph / 2 - 55, 50, 110);
      [[.12, .25], [.12, .75], [.28, .5], [.4, .2], [.4, .8]].forEach(function (p) { c.beginPath(); c.arc(px + p[0] * pw, py + p[1] * ph, 9, 0, 7); c.stroke(); });
      [[.7, .3], [.7, .7], [.82, .5]].forEach(function (p) { var x = px + p[0] * pw, y = py + p[1] * ph; c.beginPath(); c.moveTo(x - 8, y - 8); c.lineTo(x + 8, y + 8); c.moveTo(x + 8, y - 8); c.lineTo(x - 8, y + 8); c.stroke(); });
      function arr(x0, y0, x1, y1) { c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 - 25, x1, y1); c.stroke(); var an = Math.atan2(y1 - y0, x1 - x0); c.beginPath(); c.moveTo(x1, y1); c.lineTo(x1 - 14 * Math.cos(an - .5), y1 - 14 * Math.sin(an - .5)); c.moveTo(x1, y1); c.lineTo(x1 - 14 * Math.cos(an + .5), y1 - 14 * Math.sin(an + .5)); c.stroke(); }
      arr(px + .4 * pw, py + .2 * ph, px + .75 * pw, py + .12 * ph); arr(px + .28 * pw, py + .5 * ph, px + .6 * pw, py + .5 * ph); arr(px + .4 * pw, py + .8 * ph, px + .78 * pw, py + .85 * ph);
      c.font = '700 26px "Comic Sans MS", "Chalkboard SE", cursive'; c.textAlign = 'left'; c.fillText('ATTACK!', px + 8, py - 10);
      c.font = '700 40px "Comic Sans MS", "Chalkboard SE", cursive';
      c.fillText('2 + 3 = 5', 420, 90); c.fillText('7 × 8 = 56', 420, 150); c.fillText('a² + b² = c²', 420, 210);
      c.beginPath(); c.moveTo(640, 270); c.lineTo(740, 270); c.lineTo(640, 200); c.closePath(); c.stroke();
      c.font = '400 22px "Comic Sans MS", cursive'; c.fillText('MONDAY', 640, 40);
    });
    B(g, bw, bh, .025, 0, y0, z0 + .03, '#fff', { mat: k.texMat('chalkM', tx, { roughness: .95 }), sharp: true });
    k.mm(g, 'bbFrame', k.wood('#9a6a42', .55), function () {
      return [P.box(bw + .1, .05, .05, 0, y0 - .05, z0 + .035), P.box(bw + .1, .05, .05, 0, y0 + bh, z0 + .035), P.box(.05, bh + .1, .05, -bw / 2 - .025, y0 - .05, z0 + .035), P.box(.05, bh + .1, .05, bw / 2 + .025, y0 - .05, z0 + .035),
        P.box(bw, .025, .1, 0, y0 - .06, z0 + .07), P.box(bw, .03, .012, 0, y0 - .04, z0 + .115)];
    });
    k.mm(g, 'bbChalk', k.vc(.9), function () {
      return [P.cy(.006, .006, .08, -.6, y0 - .028, z0 + .08, '#f8f6ee', 6, [0, 0, PI / 2]), P.cy(.006, .006, .06, -.45, y0 - .028, z0 + .09, '#f2d24a', 6, [0, .4, PI / 2]), P.cy(.006, .006, .05, -.38, y0 - .028, z0 + .075, '#ef8fb0', 6, [0, -.3, PI / 2]),
        P.box(.14, .04, .05, .7, y0 - .035, z0 + .08, '#3b2a1e'), P.box(.14, .015, .05, .7, y0 + .005, z0 + .08, '#c8c3b8')];
    });
  };

  /* ---------- tdesk 2x1: teacher's desk (books, apple, globe), chair behind on -z facing +z ---------- */
  M.tdesk = function (k, g, W, D, o) {
    var P = k.P, B = k.B, T = k.T, ty = .76, dz = .14, wood = o.col || '#8a5a36', wm = k.wood(wood, .5);
    k.mm(g, 'tdDesk', wm, function () {
      return [P.box(1.56, .04, .66, 0, ty - .04, dz), P.box(.4, ty - .04, .6, -.56, 0, dz), P.box(.4, ty - .04, .6, .56, 0, dz), P.box(.74, .5, .03, 0, .22, dz + .28)];
    });
    k.mm(g, 'tdDrawers', k.wood(k.sh(wood, 1.15), .5), function () { var a = []; for (var i = 0; i < 3; i++) a.push(P.box(.36, .2, .02, .56, .06 + i * .22, dz - .3)); a.push(P.box(.36, .64, .02, -.56, .06, dz - .3)); return a; });
    k.mm(g, 'tdKnobs', k.mat(BRS, .3, .7), function () { var a = []; for (var i = 0; i < 3; i++) a.push(P.box(.1, .015, .02, .56, .15 + i * .22, dz - .32)); a.push(P.box(.015, .1, .02, -.42, .4, dz - .32)); return a; });
    k.mm(g, 'tdBooks', k.vc(.75), function () {
      var a = [], cols = ['#7a2e22', '#2a4a6b', '#c9b48a', '#3a5a3a', '#5a3a6a'];
      for (var i = 0; i < 4; i++) a.push(P.box(.24 - i * .01, .045, .17, -.55, ty + i * .045, dz + .05, cols[i], [0, (i % 2 - .5) * .15, 0]));
      a.push(P.box(.32, .004, .22, -.1, ty, dz - .02, '#fbfaf4', [0, .1, 0])); a.push(P.box(.3, .004, .22, -.08, ty + .004, dz - .03, '#f4f0e6', [0, -.05, 0]));
      a.push(P.cy(.035, .03, .1, .25, ty, dz + .15, '#2e6fd0', 12));
      a.push(P.cy(.004, .004, .14, .24, ty + .06, dz + .15, '#f2c414', 6, [.2, 0, .15])); a.push(P.cy(.004, .004, .14, .26, ty + .06, dz + .16, '#c0392b', 6, [-.15, 0, -.1]));
      a.push(P.sp(.045, -.25, ty + .043, dz + .18, '#c8102e', 12, [1, .92, 1])); a.push(P.cy(.004, .004, .03, -.25, ty + .085, dz + .18, '#4a3020', 5)); a.push(P.sp(.018, -.235, ty + .1, dz + .18, '#3d7a33', 6, [1, .3, .6]));
      return a;
    });
    var gt = k.ctex('globeT', 128, 64, function (c, w, h) {
      c.fillStyle = '#2f73b8'; c.fillRect(0, 0, w, h); var r = rng(23);
      for (var i = 0; i < 14; i++) { c.fillStyle = ['#5a9a4a', '#c9b06a', '#4a8a3a'][i % 3]; c.beginPath(); c.ellipse(r() * w, h * .2 + r() * h * .6, 6 + r() * 14, 4 + r() * 10, r() * 3, 0, 7); c.fill(); }
      c.fillStyle = '#eef4f8'; c.fillRect(0, 0, w, 5); c.fillRect(0, h - 5, w, 5);
    });
    var gx = .55, gz = dz + .05;
    k.mm(g, 'tdGlobeStand', k.mat(BRS, .3, .7), function () { return [P.cy(.07, .08, .02, gx, ty, gz, '#fff', 16), P.cy(.01, .01, .08, gx, ty + .02, gz, '#fff', 6), P.tor(.135, .007, gx, ty + .23, gz, '#fff', [0, PI / 2, .41], PI * 1.2, 16)]; });
    var gs = k.Sp(g, .12, gx, ty + .23, gz, '#fff', { mat: k.texMat('globeM', gt, { roughness: .5 }), seg: 18 }); gs.rotation.set(0, .8, .41);
    addChair(k, g, 0, -.25, 0, 'farm', OAK, '#8a3a2a');
    g.userData.seats = [[0, -.25, 0]]; g.userData.seatH = .45;
  };

  /* ---------- slockers 2x1: row of 5 colourful school lockers against the back wall ---------- */
  M.slockers = function (k, g, W, D, o) {
    var P = k.P, B = k.B, T = k.T, hz = D / 2, dep = .42, cz = -hz + dep / 2, n = 5, lw = .36, Ht = 1.85, x0 = -lw * n / 2;
    var cols = ['#e2483d', '#2e6fd0', '#f2c414', '#2e8b57', '#f26a1b'];
    k.mm(g, 'slBody', k.mat('#8d949b', .45, .4), function () {
      var a = [P.box(lw * n + .02, Ht, dep - .03, 0, 0, cz - .015), P.box(lw * n + .04, .12, dep + .02, 0, 0, cz)];
      for (var i = 0; i <= n; i++) a.push(P.box(.02, Ht - .12, .02, x0 + i * lw, .12, cz + dep / 2 - .01));
      a.push(P.box(lw * n + .04, .04, dep + .02, 0, Ht, cz));
      return a;
    });
    var vt = k.ctex('lockerVentT', 64, 160, function (c, w, h) {
      c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(0,0,0,.55)';
      for (var i = 0; i < 5; i++) { c.fillRect(12, 10 + i * 6, w - 24, 3); c.fillRect(12, h - 40 + i * 6, w - 24, 3); }
      c.fillStyle = 'rgba(255,255,255,.9)'; c.fillRect(w / 2 - 10, 46, 20, 10); c.strokeStyle = 'rgba(0,0,0,.4)'; c.lineWidth = 1; c.strokeRect(w / 2 - 10, 46, 20, 10);
      c.fillStyle = 'rgba(0,0,0,.12)'; c.fillRect(0, 0, 2, h); c.fillRect(w - 2, 0, 2, h);
    });
    var dm = k.tmat('lockerDoorM', function () { return new T.MeshStandardMaterial({ map: vt, vertexColors: true, roughness: .42, metalness: .3 }); });
    k.mm(g, 'slDoors', dm, function () { var a = []; for (var i = 0; i < n; i++) a.push(P.box(lw - .03, Ht - .17, .02, x0 + (i + .5) * lw, .135, cz + dep / 2 + .002, cols[i])); return a; });
    k.mm(g, 'slHandles', k.mat('#c9ced4', .25, .8), function () {
      var a = []; for (var i = 0; i < n; i++) { var x = x0 + (i + .5) * lw + .11; a.push(P.box(.025, .12, .03, x, .9, cz + dep / 2 + .02)); } a.push(P.tor(.018, .005, x0 + 1.5 * lw + .11, .84, cz + dep / 2 + .04, '#fff', [0, 0, 0], PI, 8)); return a;
    });
    k.mm(g, 'slLock', k.vc(.4, .4), function () { return [P.box(.035, .04, .02, x0 + 1.5 * lw + .11, .8, cz + dep / 2 + .04, '#2b2b2e'), P.box(.14, .18, .004, x0 + 3.5 * lw, 1.25, cz + dep / 2 + .015, '#f4f4f2', [0, 0, .06]), P.box(.12, .02, .005, x0 + 3.5 * lw, 1.38, cz + dep / 2 + .017, '#e2483d', [0, 0, .06])]; });
    k.Sp(g, .12, -.55, Ht + .16, cz, '#fff', { mat: bballMat(k), seg: 16 });
    k.mm(g, 'slBag', k.vc(.85), function () {
      return [P.rb(.32, .42, .18, .07, .62, 0, cz + dep / 2 + .12, '#2a3550', [-.15, 0, 0]), P.rb(.26, .16, .06, .03, .62, .06, cz + dep / 2 + .23, '#e2483d', [-.15, 0, 0]), P.tor(.06, .012, .62, .44, cz + dep / 2 + .08, '#1d1d20', [0, 0, 0], PI, 8)];
    });
  };

  /* ---------- ballbin 1x1: wheeled wire-mesh bin full of footballs and basketballs ---------- */
  M.ballbin = function (k, g, W, D, o) {
    var P = k.P, T = k.T, R = .32, y0 = .1, hb = .6;
    var nm = k.tmat('binNetM', function () {
      var t = k.ctex('binNetT', 32, 32, function (c, w, h) { c.clearRect(0, 0, w, h); c.strokeStyle = '#3a3d42'; c.lineWidth = 4; c.strokeRect(0, 0, w, h); }, 14, 6);
      return new T.MeshStandardMaterial({ map: t, alphaTest: .5, side: T.DoubleSide, roughness: .6, metalness: .4 });
    });
    k.add(g, new T.CylinderGeometry(R, R - .03, hb, 18, 1, true), '#fff', { mat: nm }, 0, y0 + hb / 2, 0);
    k.mm(g, 'binFrame', k.mat('#3a3d42', .35, .6), function () {
      var a = [P.tor(R, .012, 0, y0 + hb, 0, '#fff', [PI / 2, 0, 0], PI * 2, 18), P.tor(R - .03, .012, 0, y0, 0, '#fff', [PI / 2, 0, 0], PI * 2, 18), P.cy(R - .03, R - .03, .01, 0, y0, 0, '#fff', 18)];
      for (var i = 0; i < 6; i++) { var an = i * PI / 3; a.push(P.tube([Math.cos(an) * (R - .03), y0, Math.sin(an) * (R - .03)], [Math.cos(an) * R, y0 + hb, Math.sin(an) * R], .008, '#fff', 4)); }
      for (i = 0; i < 3; i++) { an = i * PI * 2 / 3 + .5; a.push(P.box(.03, y0 - .04, .03, Math.cos(an) * (R - .08), .04, Math.sin(an) * (R - .08))); }
      return a;
    });
    k.mm(g, 'binCasters', k.mat('#141416', .7), function () { var a = []; for (var i = 0; i < 3; i++) { var an = i * PI * 2 / 3 + .5; a.push(P.cy(.035, .035, .025, Math.cos(an) * (R - .08), .0225, Math.sin(an) * (R - .08), '#fff', 10, [PI / 2, 0, 0])); } return a; });
    var fb = [], bb = [], r = .11, L = [[3, .14, .17, 0], [4, .34, .18, .8], [3, .53, .15, .3], [2, .66, .09, 1.1]];
    L.forEach(function (l, j) { for (var i = 0; i < l[0]; i++) { var an = l[3] + i * PI * 2 / l[0], p = [Math.cos(an) * l[2], y0 + l[1], Math.sin(an) * l[2]]; ((i + j) % 3 === 1 ? bb : fb).push(p); } });
    k.mm(g, 'binFoot', k.ballMat(), function () { return fb.map(function (p, i) { return P.geo(new T.SphereGeometry(r, 14, 10), p[0], p[1], p[2], '#fff', [i, i * 2, 0]); }); });
    k.mm(g, 'binBask', bballMat(k), function () { return bb.map(function (p, i) { return P.geo(new T.SphereGeometry(r + .01, 14, 10), p[0], p[1], p[2], '#fff', [i * 1.3, i, .4]); }); });
  };

  /* ---------- poster 1x1: standing easel with a motivational poster (front +z) ---------- */
  M.poster = function (k, g, W, D, o) {
    var P = k.P, T = k.T;
    k.mm(g, 'psEasel', k.wood('#a87c52', .6), function () {
      return [P.tube([-.32, 0, .18], [-.26, 1.72, -.02], .02, '#fff', 6), P.tube([.32, 0, .18], [.26, 1.72, -.02], .02, '#fff', 6), P.tube([0, 0, -.38], [0, 1.6, -.06], .018, '#fff', 6),
        P.box(.77, .03, .07, 0, .66, .1)];
    });
    var tx = k.ctex('posterT', 256, 352, function (c, w, h) {
      var gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#1f6fd1'); gr.addColorStop(1, '#22b5c9'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
      c.fillStyle = '#ffffff'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.font = '900 44px Arial, sans-serif'; c.fillText('STUDY', w / 2, 46); c.fillText('HARD', w / 2, 92);
      c.fillStyle = '#f2c414'; c.beginPath(); for (var i = 0; i < 10; i++) { var a = -PI / 2 + i * PI / 5, rr = i % 2 ? 16 : 36; c.lineTo(w / 2 + Math.cos(a) * rr, 175 + Math.sin(a) * rr); } c.closePath(); c.fill();
      c.fillStyle = '#fbfaf4'; c.fillRect(30, 220, 80, 56); c.fillStyle = '#c0392b'; c.fillRect(30, 220, 8, 56); c.strokeStyle = '#9aa0a6'; c.lineWidth = 2; for (i = 0; i < 4; i++) { c.beginPath(); c.moveTo(46, 232 + i * 11); c.lineTo(102, 232 + i * 11); c.stroke(); }
      c.fillStyle = '#fbfaf4'; c.beginPath(); c.arc(w - 70, 248, 30, 0, 7); c.fill(); c.fillStyle = '#1d1d20'; pent(c, w - 70, 248, 10); pent(c, w - 92, 236, 6); pent(c, w - 48, 236, 6); pent(c, w - 80, 270, 6); pent(c, w - 58, 272, 6);
      c.fillStyle = '#ffffff'; c.font = '700 21px Arial, sans-serif'; c.fillText('ÇALIŞ · OYNA · KAZAN', w / 2, h - 38);
    });
    var bgp = new T.Group(); bgp.position.set(0, .68, .08); bgp.rotation.x = -.12; g.add(bgp);
    k.B(bgp, .76, 1.02, .025, 0, 0, 0, '#2b2b2e', { r: .5 });
    k.B(bgp, .7, .96, .004, 0, .03, .014, '#fff', { mat: k.texMat('posterM', tx, { roughness: .55 }), sharp: true });
  };

  /* ================= AIRPORT ================= */

  /* ---------- checkin 3x1: check-in counter with 2 positions, monitors, luggage scale/belt in the middle (passengers at +z) ---------- */
  M.checkin = function (k, g, W, D, o) {
    var P = k.P, B = k.B, T = k.T, acc = o.col || '#1f5fa8', cz = -.08, ch = 1.05, xs = [-.92, .92];
    k.mm(g, 'ciBody', k.mat('#eef0f2', .35), function () { return xs.map(function (x) { return P.box(.98, ch, .56, x, 0, cz); }); });
    k.mm(g, 'ciTops', k.mat('#2a2c31', .25, .4), function () { var a = []; xs.forEach(function (x) { a.push(P.box(1.02, .04, .64, x, ch, cz + .02)); a.push(P.box(.97, .04, .39, x, .76, cz - .075)); }); return a; });
    k.mm(g, 'ciAcc' + acc, k.mat(acc, .4), function () { return xs.map(function (x) { return P.box(.97, .14, .012, x, .72, cz + .285); }); });
    k.mm(g, 'ciScale', k.vc(.5, .3), function () {
      var a = [P.box(.62, .26, .88, 0, 0, -.02, '#c9ced4'), P.box(.56, .025, .86, 0, .26, -.02, '#141416'), P.box(.04, .08, .9, -.31, .26, -.02, '#9aa0a6'), P.box(.04, .08, .9, .31, .26, -.02, '#9aa0a6'),
        P.box(.66, .7, .06, 0, 0, -.45, '#9aa0a6'), P.box(.66, .06, .14, 0, .66, -.42, '#9aa0a6')];
      for (var i = 0; i < 6; i++) a.push(P.box(.07, .4, .008, -.22 + i * .088, .26, -.39, '#1d1d20'));
      for (i = 0; i < 4; i++) a.push(P.cy(.02, .02, .54, -.27, .24 - .02, .36 - i * .25, '#5d646b', 8, [0, 0, PI / 2]));
      return a;
    });
    B(g, .14, .07, .02, 0, .14, .43, '#000', { mat: k.emis('#0a1a0a', '#3fe07a', 1.4), sharp: true }).castShadow = false;
    k.mm(g, 'ciSuitcase', k.vc(.45, .1), function () { return [P.rb(.44, .2, .62, .05, 0, .29, .02, '#c0392b'), P.box(.1, .03, .03, 0, .49, .2, '#1d1d20'), P.box(.06, .07, .004, .12, .44, .33, '#f2c414')]; });
    k.mm(g, 'ciPoles', k.mat('#c9ced4', .25, .8), function () { var a = []; xs.forEach(function (x) { a.push(P.cy(.025, .025, 1.0, x, ch + .04, cz - .2, '#fff', 8)); a.push(P.box(.7, .44, .06, x, 1.68, cz - .2)); }); return a; });
    xs.forEach(function (x, i) {
      var st = k.ctex('ciScreen' + i, 256, 160, function (c, w, h) {
        c.fillStyle = '#0d1830'; c.fillRect(0, 0, w, h); c.fillStyle = acc; c.fillRect(0, 0, w, 40);
        c.fillStyle = '#fff'; c.font = '900 26px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('CHECK-IN ' + (i + 1), w / 2, 21);
        c.font = '700 30px Arial, sans-serif'; c.fillStyle = '#ffd34a'; c.fillText(i ? 'SF 215' : 'SF 102', w / 2, 72);
        c.font = '700 26px Arial, sans-serif'; c.fillStyle = '#fff'; c.fillText(i ? 'IST → MAD' : 'IST → LON', w / 2, 108);
        c.font = '400 16px Arial, sans-serif'; c.fillStyle = '#9fc4ff'; c.fillText(i ? 'ALL CLASSES' : 'ECONOMY', w / 2, 140);
      });
      B(g, .64, .38, .006, x, 1.71, cz - .166, '#fff', { mat: glowMat(k, 'ciScreenM' + i + acc, st, .95), sharp: true }).castShadow = false;
    });
    k.mm(g, 'ciDesk', k.vc(.4, .2), function () {
      var a = [];
      xs.forEach(function (x) { a.push(P.box(.4, .26, .03, x - .15, .8, cz - .12, '#1d1d20', [.15, 0, 0])); a.push(P.box(.08, .05, .08, x - .15, .8, cz - .05, '#2b2b2e')); a.push(P.box(.2, .12, .16, x + .28, .8, cz - .1, '#d8dde3')); a.push(P.box(.12, .005, .1, x + .28, .925, cz - .04, '#f4f4f2')); });
      return a;
    });
  };

  /* ---------- gateseats 3x1: 4 connected gate seats on a beam, facing +z ---------- */
  M.gateseats = function (k, g, W, D, o) {
    var P = k.P, col = o.col || '#2a3a55', xs = [-1.05, -.35, .35, 1.05];
    k.mm(g, 'gsFrame', k.mat('#c9ced4', .25, .8), function () {
      var a = [P.box(2.84, .06, .08, 0, .26, -.06)];
      [-.95, .95].forEach(function (x) { a.push(P.box(.07, .27, .07, x, .0, -.06)); a.push(P.rb(.1, .03, .56, .01, x, 0, -.04)); });
      [-1.4, -.7, 0, .7, 1.4].forEach(function (x) { a.push(P.box(.04, .3, .04, x, .32, -.08)); a.push(P.box(.04, .04, .22, x, .6, -.02)); });
      return a;
    });
    k.mm(g, 'gsShells', k.mat('#9aa0a6', .4, .6), function () {
      var a = []; xs.forEach(function (x) { a.push(P.rb(.62, .04, .5, .015, x, .33, .0)); a.push(P.rb(.62, .58, .04, .015, x, .38, -.27, '#fff', [-.14, 0, 0])); }); return a;
    });
    k.mm(g, 'gsPads' + col, k.mat(col, .85), function () {
      var a = []; xs.forEach(function (x) { a.push(P.rb(.56, .08, .44, .03, x, .37, .02)); a.push(P.rb(.56, .48, .06, .03, x, .44, -.22, '#fff', [-.14, 0, 0])); }); return a;
    });
    k.mm(g, 'gsArms', k.mat('#1d1d20', .6), function () { return [-1.4, -.7, 0, .7, 1.4].map(function (x) { return P.rb(.07, .035, .3, .012, x, .63, .03); }); });
    k.mm(g, 'gsCup', k.vc(.5), function () { return [P.cy(.035, .03, .1, .7, .665, .1, '#f4f1ea', 10), P.cy(.036, .036, .015, .7, .765, .1, '#2a1a10', 10)]; });
    g.userData.seats = xs.map(function (x) { return [x, .02, 0]; }); g.userData.seatH = .45;
  };

  /* ---------- departures 2x1: freestanding departures board (amber rows, generic codes) ---------- */
  M.departures = function (k, g, W, D, o) {
    var P = k.P, B = k.B, bw = 1.9, bh = 1.12, y0 = 1.32, cz = -.1;
    k.mm(g, 'depLegs', k.mat('#2a2c31', .35, .6), function () { return [P.box(.08, y0 + .1, .08, -.75, 0, cz), P.box(.08, y0 + .1, .08, .75, 0, cz), P.rb(.12, .04, .5, .01, -.75, 0, cz), P.rb(.12, .04, .5, .01, .75, 0, cz)]; });
    B(g, bw + .06, bh + .06, .12, 0, y0 - .03, cz, '#1a1b1f', { r: .4, m: .3 });
    var tx = k.ctex('departT', 512, 304, function (c, w, h) {
      c.fillStyle = '#07080b'; c.fillRect(0, 0, w, h); c.fillStyle = '#152a52'; c.fillRect(0, 0, w, 42);
      c.fillStyle = '#ffffff'; c.font = '900 26px Arial, sans-serif'; c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillText('DEPARTURES', 60, 22);
      c.save(); c.translate(32, 21); c.rotate(-.5); c.fillRect(-14, -3, 28, 6); c.fillRect(-4, -12, 6, 24); c.fillRect(-13, -6, 4, 12); c.restore();
      c.font = '700 13px Arial, sans-serif'; c.fillStyle = '#8fa6c8'; var cols = [14, 84, 170, 268, 340];
      ['TIME', 'TO', 'FLIGHT', 'GATE', 'STATUS'].forEach(function (s, i) { c.fillText(s, cols[i], 56); });
      var rows = [['08:15', 'IST', 'SF 102', 'A3', 'BOARDING', '#3fe07a'], ['08:40', 'LON', 'SF 215', 'B1', 'ON TIME', '#ffb13b'], ['09:05', 'MAD', 'SF 330', 'A7', 'ON TIME', '#ffb13b'], ['09:30', 'NYC', 'SF 447', 'C2', 'DELAYED', '#ff4a3d'],
        ['10:10', 'PAR', 'SF 512', 'B4', 'ON TIME', '#ffb13b'], ['10:45', 'ROM', 'SF 618', 'A1', 'ON TIME', '#ffb13b'], ['11:20', 'BER', 'SF 724', 'C5', 'GATE OPEN', '#3fe07a'], ['12:00', 'DXB', 'SF 809', 'D2', 'ON TIME', '#ffb13b']];
      c.font = '700 20px "Courier New", monospace';
      rows.forEach(function (r, j) {
        var y = 84 + j * 28; if (j % 2) { c.fillStyle = 'rgba(255,255,255,.05)'; c.fillRect(0, y - 13, w, 26); }
        c.fillStyle = '#ffc04a'; for (var i = 0; i < 4; i++) c.fillText(r[i], cols[i], y); c.fillStyle = r[5]; c.fillText(r[4], cols[4], y);
      });
    });
    B(g, bw, bh, .006, 0, y0, cz + .063, '#fff', { mat: glowMat(k, 'departM', tx, 1.0, { roughness: .35 }), sharp: true }).castShadow = false;
    B(g, bw + .1, .05, .16, 0, y0 + bh + .03, cz, '#2a2c31', { r: .4, m: .5 });
  };

  /* ---------- planewindow 4x1: floor-to-ceiling terminal window with an airliner on the apron (emissive), against the back wall ---------- */
  M.planewindow = function (k, g, W, D, o) {
    var P = k.P, B = k.B, T = k.T, hz = D / 2, z0 = -hz + .06, ww = 3.9, wh = 3.0;
    var tex = k.ctex('apronT', 768, 576, function (c, w, h) {
      var hy = h * .6, gr = c.createLinearGradient(0, 0, 0, hy);
      gr.addColorStop(0, '#5f9ee0'); gr.addColorStop(.7, '#a9d1f2'); gr.addColorStop(1, '#e6f2fb'); c.fillStyle = gr; c.fillRect(0, 0, w, hy);
      c.fillStyle = 'rgba(255,255,255,.85)'; [[120, 90, 60], [170, 80, 40], [520, 130, 70], [580, 120, 45], [400, 60, 35]].forEach(function (q) { c.beginPath(); c.ellipse(q[0], q[1], q[2], q[2] * .35, 0, 0, 7); c.fill(); });
      c.fillStyle = '#8b97a3'; c.fillRect(0, hy - 30, w, 30); c.fillStyle = '#6f7b87'; for (var i = 0; i < 10; i++) c.fillRect(i * 80, hy - 52 + (i % 3) * 8, 60, 52 - (i % 3) * 8);
      c.fillRect(640, hy - 120, 14, 90); c.fillRect(622, hy - 140, 50, 24); c.fillStyle = '#9fd0ff'; c.fillRect(626, hy - 136, 42, 10);
      var g2 = c.createLinearGradient(0, hy, 0, h); g2.addColorStop(0, '#6d7177'); g2.addColorStop(1, '#4a4e54'); c.fillStyle = g2; c.fillRect(0, hy, w, h - hy);
      c.strokeStyle = '#f2c414'; c.lineWidth = 5; c.beginPath(); c.moveTo(0, h - 40); c.quadraticCurveTo(w * .5, hy + 70, w, hy + 40); c.stroke();
      c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 3; c.setLineDash([24, 18]); c.beginPath(); c.moveTo(0, h - 100); c.lineTo(w, h - 140); c.stroke(); c.setLineDash([]);
      var fx = 110, fy = hy - 16, fl = 540, fh = 62;
      c.fillStyle = '#5a6068'; c.beginPath(); c.moveTo(fx + 210, fy + 30); c.lineTo(fx + 330, fy + 30); c.lineTo(fx + 230, fy + 110); c.lineTo(fx + 170, fy + 110); c.closePath(); c.fill();
      c.fillStyle = '#d7dde3'; c.beginPath(); c.moveTo(fx + 40, fy - 6); c.lineTo(fx + 90, fy - 120); c.lineTo(fx + 140, fy - 120); c.lineTo(fx + 130, fy - 6); c.closePath(); c.fill();
      c.fillStyle = '#1f5fa8'; c.beginPath(); c.moveTo(fx + 60, fy - 50); c.lineTo(fx + 82, fy - 104); c.lineTo(fx + 132, fy - 104); c.lineTo(fx + 128, fy - 50); c.closePath(); c.fill();
      c.fillStyle = '#f7f8fa'; c.beginPath(); c.moveTo(fx, fy + 8); c.lineTo(fx + 40, fy - 10); c.lineTo(fx + fl - 40, fy - 10); c.quadraticCurveTo(fx + fl + 30, fy + 4, fx + fl, fy + fh - 20); c.lineTo(fx + 80, fy + fh - 10); c.quadraticCurveTo(fx + 30, fy + fh - 14, fx, fy + 8); c.fill();
      c.fillStyle = '#1f5fa8'; c.fillRect(fx + 60, fy + 26, fl - 90, 7);
      c.fillStyle = '#2b3440'; for (i = 0; i < 26; i++) c.fillRect(fx + 90 + i * 15, fy + 6, 7, 9);
      c.beginPath(); c.moveTo(fx + fl - 18, fy + 2); c.lineTo(fx + fl + 8, fy + 6); c.lineTo(fx + fl + 4, fy + 14); c.lineTo(fx + fl - 20, fy + 12); c.fill();
      c.fillStyle = '#c9ced4'; c.beginPath(); c.ellipse(fx + 250, fy + 66, 42, 18, 0, 0, 7); c.fill(); c.fillStyle = '#2b2b2e'; c.beginPath(); c.ellipse(fx + 292, fy + 66, 6, 16, 0, 0, 7); c.fill();
      c.fillStyle = '#2b2b2e'; [[fx + 120, fy + fh], [fx + 280, fy + fh + 2], [fx + 300, fy + fh + 2], [fx + fl - 60, fy + fh]].forEach(function (q) { c.fillRect(q[0] - 2, q[1] - 14, 4, 14); c.beginPath(); c.arc(q[0], q[1] + 2, 8, 0, 7); c.fill(); });
      c.fillStyle = '#b8bec4'; c.beginPath(); c.moveTo(fx + fl - 30, fy + 6); c.lineTo(w, fy - 30); c.lineTo(w, fy + 20); c.lineTo(fx + fl - 30, fy + 34); c.fill();
      c.fillStyle = '#7a8088'; c.fillRect(fx + fl + 60, fy + 20, 14, h - fy - 40);
    });
    var sm = k.tmat('apronM', function () { return new T.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: .85, roughness: .15 }); });
    B(g, ww - .08, wh - .1, .01, 0, .05, z0 - .02, '#fff', { mat: sm, sharp: true });
    var gl = B(g, ww - .08, wh - .1, .008, 0, .05, z0 + .01, '#fff', { mat: k.glass(), sharp: true }); gl.castShadow = false; gl.renderOrder = 2;
    k.mm(g, 'pwnFrame', k.mat('#2e3238', .35, .6), function () {
      var a = [P.box(ww, .07, .1, 0, 0, z0), P.box(ww, .07, .1, 0, wh - .07, z0), P.box(.07, wh, .1, -ww / 2 + .035, 0, z0), P.box(.07, wh, .1, ww / 2 - .035, 0, z0), P.box(ww, .05, .08, 0, 1.0, z0)];
      [-.97, 0, .97].forEach(function (x) { a.push(P.box(.05, wh, .08, x, 0, z0)); });
      return a;
    });
    B(g, ww - .01, .05, .24, 0, 0, z0 + .14, '#c9ced4', { r: .3, m: .6 });
  };

  /* ---------- luggage 1x1: upright trolley case (handle extended) + one lying on its side ---------- */
  M.luggage = function (k, g, W, D, o) {
    var P = k.P, c1 = o.col || '#c0392b', c2 = '#2b4c7e', ux = -.24, uz = -.2, lx = .19, lz = .13, ly = .3, s = Math.sin(ly), c = Math.cos(ly);
    k.mm(g, 'lgShell' + c1, k.vc(.35, .15), function () {
      var a = [P.rb(.42, .6, .26, .06, ux, .06, uz, c1)];
      for (var i = 0; i < 4; i++) a.push(P.rb(.43, .02, .265, .008, ux, .17 + i * .12, uz, k.sh(c1, .8)));
      a.push(P.rb(.44, .22, .62, .06, lx, 0, lz, c2, [0, ly, 0]));
      for (i = 0; i < 3; i++) a.push(P.rb(.445, .225, .015, .006, lx + s * (-.18 + i * .18), 0, lz + c * (-.18 + i * .18), k.sh(c2, .75), [0, ly, 0]));
      return a;
    });
    k.mm(g, 'lgBits', k.vc(.5, .4), function () {
      var a = [];
      [[-.17, -.1], [.17, -.1], [-.17, .1], [.17, .1]].forEach(function (p) { a.push(P.cy(.03, .03, .025, ux + p[0], .03, uz + p[1], '#141416', 10, [0, 0, PI / 2])); a.push(P.box(.03, .03, .03, ux + p[0], .04, uz + p[1], '#2b2b2e')); });
      a.push(P.box(.025, .5, .025, ux - .08, .64, uz - .1, '#c9ced4')); a.push(P.box(.025, .5, .025, ux + .08, .64, uz - .1, '#c9ced4')); a.push(P.rb(.2, .035, .045, .015, ux, 1.13, uz - .1, '#1d1d20'));
      a.push(P.box(.12, .03, .03, ux, .66, uz + .14, '#1d1d20'));
      a.push(P.box(.08, .12, .004, ux + .16, .5, uz + .135, '#f2c414', [0, 0, .2])); a.push(P.tube([ux + .14, .55, uz + .133], [ux + .1, .64, uz + .14], .003, '#c9ced4', 4));
      a.push(P.box(.16, .03, .03, lx + s * .3, .225, lz + c * .3, '#1d1d20', [0, ly, 0]));
      a.push(P.box(.1, .004, .08, lx - .05, .223, lz - .05, '#f4f4f2', [0, .8, 0]));
      return a;
    });
  };

  /* ---------- cafecart 2x1: airport café counter, pastry display + coffee machine, menu board (front +z) ---------- */
  M.cafecart = function (k, g, W, D, o) {
    var P = k.P, B = k.B, T = k.T, acc = o.col || '#2f6b4f', cz = -.1, ty = 1.0, dep = .6;
    k.mm(g, 'ccBody', k.wood('#8a5a36', .5), function () { return [P.box(1.9, ty - .1, dep, 0, .05, cz)]; });
    B(g, 1.92, .05, dep + .06, 0, 0, cz, '#2a2c31', { r: .5 });
    var ft = k.ctex('cafeFront' + acc, 512, 128, function (c, w, h) {
      c.fillStyle = acc; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(255,255,255,.1)'; for (var i = 0; i < w; i += 32) c.fillRect(i, 0, 14, h);
      c.fillStyle = '#f4efe4'; c.font = '900 64px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('CAFÉ', w / 2, h / 2 + 4);
      c.strokeStyle = '#f4efe4'; c.lineWidth = 4; c.beginPath(); c.moveTo(60, h / 2); c.lineTo(150, h / 2); c.moveTo(w - 150, h / 2); c.lineTo(w - 60, h / 2); c.stroke();
    });
    B(g, 1.86, .42, .006, 0, .45, cz + dep / 2 + .003, '#fff', { mat: k.texMat('cafeFrontM' + acc, ft, { roughness: .6 }), sharp: true });
    B(g, 1.98, .05, dep + .08, 0, ty - .05, cz + .02, '#e9e4d6', { r: .3 });
    var px = -.45, pz = cz + .06;
    k.mm(g, 'ccCase', k.mat('#2a2c31', .35, .5), function () { return [P.box(.86, .04, .46, px, ty, pz), P.box(.86, .03, .46, px, ty + .4, pz), P.box(.03, .4, .46, px - .415, ty, pz), P.box(.03, .4, .46, px + .415, ty, pz)]; });
    var cg = k.mm(g, 'ccGlass', k.glass(), function () { return [P.box(.8, .38, .01, px, ty + .03, pz + .22, '#fff', [-.12, 0, 0]), P.box(.8, .012, .38, px, ty + .2, pz - .02)]; }); cg.castShadow = false; cg.renderOrder = 3;
    k.mm(g, 'ccLight', k.emis('#fff7e0', '#ffe9b0', 1.6), function () { return [P.box(.78, .01, .3, px, ty + .39, pz)]; }).castShadow = false;
    k.mm(g, 'ccPastry', k.vc(.65), function () {
      var a = [], i;
      for (i = 0; i < 4; i++) a.push(P.sp(.045, px - .27 + i * .18, ty + .07, pz + .05, '#d9a04a', 8, [1.5, .65, .8]));
      for (i = 0; i < 4; i++) { a.push(P.cy(.035, .028, .04, px - .27 + i * .18, ty + .04, pz - .1, '#e9dcc4', 10)); a.push(P.sp(.04, px - .27 + i * .18, ty + .085, pz - .1, i % 2 ? '#5a3420' : '#c9784a', 8, [1, .7, 1])); }
      for (i = 0; i < 4; i++) a.push(P.tor(.04, .018, px - .27 + i * .18, ty + .235, pz - .02, ['#e8a0b4', '#5a3420', '#f2d27a', '#e8a0b4'][i], [PI / 2, 0, 0], PI * 2, 12));
      return a;
    });
    var mx = .5, mz = cz - .08;
    B(g, .5, .42, .34, mx, ty, mz, '#c9ced4', CH);
    k.mm(g, 'ccMach', k.vc(.35, .4), function () {
      return [P.box(.5, .05, .34, mx, ty + .42, mz, '#1d1d20'), P.box(.4, .03, .1, mx, ty, mz + .2, '#2b2b2e'), P.cy(.035, .03, .06, mx - .1, ty + .24, mz + .19, '#2b2b2e', 10), P.cy(.035, .03, .06, mx + .1, ty + .24, mz + .19, '#2b2b2e', 10),
        P.cy(.032, .026, .07, mx - .1, ty + .03, mz + .19, '#f4f1ea', 10), P.box(.16, .08, .01, mx, ty + .32, mz + .171, '#0d1830'),
        P.cy(.04, .032, .12, .86, ty, cz + .15, '#f4f1ea', 10), P.cy(.04, .032, .12, .86, ty + .04, cz + .15, '#f4f1ea', 10), P.cy(.04, .032, .12, .86, ty + .08, cz + .15, '#f4f1ea', 10),
        P.box(.22, .14, .18, .14, ty, cz + .1, '#2b2b2e'), P.box(.2, .1, .01, .14, ty + .14, cz + .06, '#1d1d20', [-.5, 0, 0])];
    });
    k.mm(g, 'ccPosts', k.mat('#2a2c31', .35, .6), function () { return [P.box(.05, 2.3, .05, -.85, 0, -.46), P.box(.05, 2.3, .05, .85, 0, -.46), P.box(1.78, .05, .06, 0, 2.28, -.46)]; });
    var mt = k.ctex('cafeMenuT', 512, 160, function (c, w, h) {
      c.fillStyle = '#1f2421'; c.fillRect(0, 0, w, h); c.fillStyle = '#f4efe4'; c.font = '700 28px Georgia, serif'; c.textAlign = 'center'; c.fillText('COFFEE · TEA · PASTRY', w / 2, 34);
      c.font = '400 19px Arial, sans-serif'; c.textAlign = 'left';
      [['ESPRESSO', '2.50'], ['LATTE', '3.40'], ['FLAT WHITE', '3.20'], ['CROISSANT', '2.80'], ['MUFFIN', '2.60'], ['DONUT', '2.20']].forEach(function (m, i) {
        var x = i < 3 ? 30 : w / 2 + 20, y = 72 + (i % 3) * 30; c.fillText(m[0], x, y); c.textAlign = 'right'; c.fillText(m[1], x + w / 2 - 50, y); c.textAlign = 'left';
      });
    });
    B(g, 1.6, .5, .03, 0, 1.75, -.45, '#fff', { mat: glowMat(k, 'cafeMenuM', mt, .55, { roughness: .8 }) });
  };

  /* ================= BARBER / TAILOR / SPA / PSYCHOLOGIST ================= */
  /* Duvara dayalı parçalar yerelde z >= -.44'ten başlar (duvar lambrisi z -.5..-.445 ile aynı düzlemde yüzey olmasın). */
  function mirrorMat(k) {
    return k.tmat('mirrorM', function () {
      var t = k.ctex('mirrorT', 64, 128, function (c, w, h) {
        var gr = c.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#dfe8ee'); gr.addColorStop(.5, '#a9b8c3'); gr.addColorStop(1, '#cbd7df');
        c.fillStyle = gr; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(255,255,255,.35)';
        c.beginPath(); c.moveTo(8, h); c.lineTo(26, h); c.lineTo(w, 30); c.lineTo(w, 8); c.fill();
        c.beginPath(); c.moveTo(34, h); c.lineTo(40, h); c.lineTo(w, 70); c.lineTo(w, 62); c.fill();
      });
      return new k.T.MeshStandardMaterial({ map: t, roughness: .12, metalness: .25, emissive: '#3a4650', emissiveIntensity: .25 });
    });
  }
  function bookRows(k, key, x0, x1, ys, z, dep, seed) {
    var P = k.P, r = rng(seed), cols = ['#7a2e2e', '#2b3a55', '#2f5a3a', '#c9a24a', '#5a4632', '#e9e2d0', '#1d1d20', '#8a5a2b', '#3a5a7a'];
    return k.merge(key, function () {
      var a = [];
      ys.forEach(function (y) {
        var x = x0 + .02;
        while (x < x1 - .05) {
          var bw = .025 + r() * .035, bh = .17 + r() * .09;
          if (r() < .08) { x += .08; continue; }
          a.push(P.box(bw, bh, dep * (.75 + r() * .2), x + bw / 2, y, z, cols[Math.floor(r() * cols.length)], [0, 0, r() < .1 ? .12 : 0]));
          x += bw + .004;
        }
      });
      return a;
    });
  }

  /* ---------- bstation 1x1: barber station on the back wall (mirror + bulbs, counter with products) ---------- */
  M.bstation = function (k, g, W, D, o) {
    var P = k.P, B = k.B, z0 = -.43;
    k.mm(g, 'bsCab', k.wood('#3a2a20', .5), function () { return [P.box(.84, .8, .34, 0, 0, z0 + .17)]; });
    k.mm(g, 'bsPull', k.mat(BRS, .3, .7), function () { return [P.box(.3, .02, .02, 0, .62, z0 + .35), P.box(.3, .02, .02, 0, .3, z0 + .35)]; });
    B(g, .88, .04, .38, 0, .8, z0 + .19, '#ece8e0', { r: .25 });
    k.mm(g, 'bsFrame', k.mat('#1d1d20', .4, .5), function () {
      return [P.box(.78, .05, .04, 0, 1.0, z0 + .02), P.box(.78, .05, .04, 0, 1.96, z0 + .02), P.box(.05, .91, .04, -.365, 1.05, z0 + .02), P.box(.05, .91, .04, .365, 1.05, z0 + .02)];
    });
    B(g, .68, .91, .01, 0, 1.05, z0 + .012, '#fff', { mat: mirrorMat(k), sharp: true });
    k.mm(g, 'bsBulbs', k.emis('#fff4d6', '#ffd890', 1.6), function () { var a = []; for (var i = 0; i < 5; i++) a.push(P.sp(.03, -.3 + i * .15, 2.03, z0 + .05, '#fff', 8)); return a; }).castShadow = false;
    k.add(g, bottlesGeo(k, 'bsBottles', [[-.3, .84, z0 + .1, '#2e6f8a', .5, '#1d1d20'], [-.22, .84, z0 + .12, '#c9a24a', .45, '#1d1d20'], [.3, .84, z0 + .1, '#7a2e2e', .55, '#f4f4f2']]), '#fff', { mat: k.vc(.2, .1) });
    k.mm(g, 'bsTools', k.vc(.4, .3), function () {
      return [P.rb(.06, .04, .16, .015, .05, .84, z0 + .24, '#1d1d20', [0, .4, 0]), P.box(.16, .006, .03, -.05, .84, z0 + .28, '#2b2b2e', [0, -.3, 0]),
        P.cy(.035, .035, .12, .18, .84, z0 + .2, '#e9e6df', 10), P.cy(.012, .012, .03, .18, .96, z0 + .2, '#1d1d20', 6),
        P.box(.12, .004, .012, -.12, .845, z0 + .3, '#c9ced4', [0, .5, 0]), P.box(.12, .004, .012, -.12, .845, z0 + .3, '#c9ced4', [0, .2, 0])];
    });
  };

  /* ---------- bchair 1x1: hydraulic barber chair, sitter faces +z, seat top .55 ---------- */
  M.bchair = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'bcMetal', k.mat('#d5dade', .2, .8), function () {
      return [P.cy(.27, .29, .04, 0, 0, 0, '#fff', 20), P.cy(.055, .07, .34, 0, .04, 0, '#fff', 12), P.box(.34, .04, .3, 0, .38, 0),
        P.tube([0, .4, .2], [0, .2, .42], .018, '#fff', 8), P.box(.32, .02, .14, 0, .18, .44),
        P.box(.03, .2, .03, -.27, .5, -.02), P.box(.03, .2, .03, .27, .5, -.02)];
    });
    k.mm(g, 'bcLeather', k.mat(o.col || '#5a1e16', .38), function () {
      return [P.rb(.52, .12, .5, .05, 0, .43, .0), P.rb(.5, .66, .1, .05, 0, .5, -.25, '#fff', [-.12, 0, 0]), P.rb(.28, .14, .09, .04, 0, 1.18, -.33, '#fff', [-.15, 0, 0]),
        P.rb(.08, .06, .44, .025, -.28, .69, -.02), P.rb(.08, .06, .44, .025, .28, .69, -.02)];
    });
    k.mm(g, 'bcPiping', k.mat(BRS, .3, .7), function () { return [P.box(.02, .02, .36, -.28, .742, -.02), P.box(.02, .02, .36, .28, .742, -.02)]; });
    g.userData.seats = [[0, .02, 0]]; g.userData.seatH = .55;
  };

  /* ---------- bwash 2x1: two backwash units, basins at -z, chairs facing +z ---------- */
  M.bwash = function (k, g, W, D, o) {
    var P = k.P, bowl = k.lathe('bwBowl', [[0, 0], [.1, 0], [.2, .06], [.25, .16], [.245, .17], [.19, .07], [.09, .015], [0, .015]], 18);
    k.mm(g, 'bwCab', k.mat('#2b2b2e', .45), function () { return [P.box(.66, .62, .3, -.5, 0, -.28), P.box(.66, .62, .3, .5, 0, -.28)]; });
    k.mm(g, 'bwBowls', k.mat('#141416', .15, .1), function () { return [P.geo(bowl, -.5, .62, -.3, '#fff', [.35, 0, 0]), P.geo(bowl, .5, .62, -.3, '#fff', [.35, 0, 0])]; });
    k.mm(g, 'bwTaps', k.mat('#d5dade', .2, .8), function () {
      var a = []; [-.5, .5].forEach(function (x) { a.push(P.tube([x, .62, -.42], [x, .9, -.42], .014, '#fff', 8)); a.push(P.tube([x, .9, -.42], [x, .9, -.33], .012, '#fff', 8)); a.push(P.tube([x - .3, .02, .2], [x - .3, .38, .2], .02, '#fff', 8)); a.push(P.tube([x + .3, .02, .2], [x + .3, .38, .2], .02, '#fff', 8)); a.push(P.box(.62, .03, .05, x, .02, .2)); }); return a;
    });
    k.mm(g, 'bwSeats', k.mat('#1d1d20', .4), function () {
      var a = []; [-.5, .5].forEach(function (x) { a.push(P.rb(.5, .1, .42, .04, x, .42, .12)); a.push(P.rb(.46, .5, .08, .04, x, .45, -.12, '#fff', [-.42, 0, 0])); a.push(P.rb(.07, .05, .38, .02, x - .27, .64, .1)); a.push(P.rb(.07, .05, .38, .02, x + .27, .64, .1)); a.push(P.box(.04, .18, .04, x - .27, .46, .1)); a.push(P.box(.04, .18, .04, x + .27, .46, .1)); }); return a;
    });
    k.mm(g, 'bwTowels', k.vc(.95), function () { return [P.rb(.22, .05, .16, .02, -.5, .87, -.12, '#f4f1ea', [-.42, 0, 0]), P.rb(.22, .05, .16, .02, .5, .87, -.12, '#f4f1ea', [-.42, 0, 0])]; });
    g.userData.seats = [[-.5, .12, 0], [.5, .12, 0]]; g.userData.seatH = .52;
  };

  /* ---------- bshelf 3x1: wall shelving with grooming products + sign ---------- */
  M.bshelf = function (k, g, W, D, o) {
    var P = k.P, B = k.B, z0 = -.42;
    k.mm(g, 'bhBack', k.wood('#2f241c', .55), function () { return [P.box(2.66, 1.7, .03, 0, .4, z0), P.box(2.7, .35, .36, 0, 0, z0 + .18)]; });
    k.mm(g, 'bhShelf', k.wood('#8a5a34', .45), function () { return [.85, 1.25, 1.65].map(function (y) { return P.box(2.6, .035, .26, 0, y, z0 + .14); }); });
    k.mm(g, 'bhProd', k.vc(.35, .15), function () {
      var a = [], r = rng(31), cols = ['#1d1d20', '#c9a24a', '#2e6f8a', '#e9e6df', '#7a2e2e', '#3a5a3a'];
      [.885, 1.285, 1.685].forEach(function (y) {
        for (var x = -1.2; x < 1.2; x += .11 + r() * .05) {
          var c = cols[Math.floor(r() * cols.length)], t = r();
          if (t < .4) a.push(P.cy(.035, .035, .07, x, y, z0 + .13, c, 10)); else if (t < .75) a.push(P.cy(.025, .028, .14 + r() * .05, x, y, z0 + .13, c, 8)); else a.push(P.rb(.06, .1, .05, .01, x, y, z0 + .13, c));
        }
      });
      return a;
    });
    var st = signTex(k, 'barberSign', 512, 96, '#1d1d20', '#e8c66a', ['GROOMING · CARE'], 'Georgia, serif');
    B(g, 1.6, .26, .03, 0, 2.15, z0 + .03, '#fff', { mat: glowMat(k, 'barberSignM', st, .35) });
    B(g, 2.7, .05, .4, 0, .35, z0 + .2, '#ece8e0', { r: .3 });
  };

  /* ---------- bdesk 2x1: reception counter, receptionist chair behind (-z) ---------- */
  M.bdesk = function (k, g, W, D, o) {
    var P = k.P, B = k.B, ty = 1.0;
    k.mm(g, 'bdBody', k.wood('#2f241c', .5), function () { return [P.box(1.8, ty, .18, 0, 0, .3), P.box(.16, ty, .55, -.8, 0, .1), P.box(.16, ty, .55, .8, 0, .1), P.box(1.44, .72, .5, 0, 0, .05)]; });
    k.mm(g, 'bdSlats', k.wood('#8a5a34', .45), function () { var a = []; for (var i = 0; i < 13; i++) a.push(P.box(.07, ty - .12, .03, -.78 + i * .13, .06, .405)); return a; });
    B(g, 1.86, .04, .62, 0, ty, .16, '#ece8e0', { r: .25 });
    B(g, 1.5, .03, .55, 0, .72, .05, '#ece8e0', { r: .3 });
    var st = signTex(k, 'barberDesk', 512, 96, '#1d1d20', '#f4efe4', ['BARBER SHOP'], 'Georgia, serif');
    B(g, .9, .16, .02, 0, .7, .425, '#fff', { mat: glowMat(k, 'barberDeskM', st, .3), sharp: true });
    k.mm(g, 'bdTop', k.vc(.4, .2), function () {
      return [P.box(.26, .02, .2, -.45, .76, .06, '#1d1d20', [0, .2, 0]), P.box(.24, .16, .01, -.45, .78, -.02, '#2b2b2e', [-.3, .2, 0]),
        P.box(.3, .03, .22, .35, .75, .05, '#7a2e2e', [0, -.15, 0]), P.cy(.05, .06, .1, .7, ty + .04, .2, '#e9e6df', 12)];
    });
    k.mm(g, 'bdPlant', k.mat('#2f6022', .7), function () { return [P.sp(.07, .7, ty + .2, .2, '#fff', 8, [1, 1.2, 1]), P.sp(.05, .66, ty + .26, .23, '#fff', 8), P.sp(.05, .74, ty + .24, .17, '#fff', 8)]; });
    officeChair(k, g, 'barber', 0, -.25, 0, '#1d1d20', false);
    g.userData.seats = [[0, -.25, 0]]; g.userData.seatH = .5;
  };

  /* ---------- bposter 1x1: towel console + framed hairstyle chart on the wall ---------- */
  M.bposter = function (k, g, W, D, o) {
    var P = k.P, B = k.B, z0 = -.42;
    k.mm(g, 'bpCon', k.wood('#2f241c', .5), function () { return [P.box(.8, .04, .34, 0, .76, z0 + .17), P.box(.04, .76, .04, -.37, 0, z0 + .04), P.box(.04, .76, .04, .37, 0, z0 + .04), P.box(.04, .76, .04, -.37, 0, z0 + .3), P.box(.04, .76, .04, .37, 0, z0 + .3), P.box(.74, .03, .3, 0, .2, z0 + .17)]; });
    k.mm(g, 'bpTowels', k.vc(.95), function () {
      var a = [], cols = ['#f4f1ea', '#2b2b2e', '#f4f1ea', '#7a2e2e'];
      for (var i = 0; i < 4; i++) a.push(P.tube([-.28 + i * .18, .3, z0 + .07], [-.28 + i * .18, .3, z0 + .27], .055, cols[i], 12));
      a.push(P.rb(.5, .06, .26, .02, 0, .8, z0 + .17, '#f4f1ea')); a.push(P.rb(.5, .06, .26, .02, 0, .86, z0 + .17, '#e9e2d0'));
      return a;
    });
    var ct = k.ctex('hairChart', 256, 320, function (c, w, h) {
      c.fillStyle = '#efe7d6'; c.fillRect(0, 0, w, h); c.fillStyle = '#1d1d20'; c.font = '700 22px Georgia, serif'; c.textAlign = 'center'; c.fillText('HAIR STYLES', w / 2, 30);
      for (var i = 0; i < 6; i++) {
        var x = 60 + (i % 3) * 68, y = 95 + Math.floor(i / 3) * 120;
        c.fillStyle = '#c9a27a'; c.beginPath(); c.ellipse(x, y, 22, 28, 0, 0, 7); c.fill();
        c.fillStyle = '#2b1d14'; c.beginPath();
        if (i === 0) c.ellipse(x, y - 16, 23, 14, 0, Math.PI, 0); else if (i === 1) { c.ellipse(x + 4, y - 22, 20, 12, -.3, 0, 7); } else if (i === 2) c.rect(x - 18, y - 42, 36, 18); else if (i === 3) { for (var j = 0; j < 5; j++) c.ellipse(x - 18 + j * 9, y - 26, 7, 7, 0, 0, 7); } else if (i === 4) c.ellipse(x, y - 24, 6, 16, 0, 0, 7); else c.ellipse(x, y - 18, 26, 18, 0, Math.PI, 0);
        c.fill(); c.fillStyle = '#1d1d20'; c.fillRect(x - 24, y + 36, 48, 3);
      }
    });
    k.mm(g, 'bpFrame', k.mat('#1d1d20', .4, .4), function () { return [P.box(.66, .82, .03, 0, 1.12, z0 + .015)]; });
    B(g, .58, .74, .006, 0, 1.16, z0 + .033, '#fff', { mat: k.texMat('hairChartM', ct, { roughness: .8 }), sharp: true });
  };

  /* ---------- bpole 1x1: striped barber pole on a wall bracket + umbrella stand ---------- */
  M.bpole = function (k, g, W, D, o) {
    var P = k.P, T = k.T, z0 = -.3;
    var tex = k.ctex('poleStripe', 64, 128, function (c, w, h) {
      c.fillStyle = '#f4f4f2'; c.fillRect(0, 0, w, h);
      for (var i = -2; i < 8; i++) { c.fillStyle = i % 2 ? '#c8322b' : '#2e4f9a'; c.beginPath(); c.moveTo(0, i * 24); c.lineTo(w, i * 24 + 32); c.lineTo(w, i * 24 + 40); c.lineTo(0, i * 24 + 8); c.fill(); }
    });
    var pm = k.tmat('poleM', function () { return new T.MeshStandardMaterial({ map: tex, roughness: .3, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: .25 }); });
    k.Cy(g, .07, .07, .62, 0, 1.45, z0, '#fff', { mat: pm, seg: 16 });
    var gl = new T.Mesh(new T.CylinderGeometry(.09, .09, .62, 16, 1, true), k.glass()); gl.position.set(0, 1.76, z0); gl.renderOrder = 2; g.add(gl);
    k.mm(g, 'bpChrome', k.mat('#d5dade', .2, .8), function () {
      return [P.cy(.1, .1, .06, 0, 1.39, z0, '#fff', 16), P.cy(.1, .1, .06, 0, 2.07, z0, '#fff', 16), P.sp(.07, 0, 2.15, z0, '#fff', 12), P.box(.04, .04, .14, 0, 1.6, z0 - .1), P.box(.04, .04, .14, 0, 1.95, z0 - .1)];
    });
    k.mm(g, 'bpStand', k.mat('#2b2b2e', .45, .3), function () { return [P.cy(.12, .1, .5, .15, 0, .15, '#fff', 14)]; });
    k.mm(g, 'bpUmb', k.vc(.6), function () { return [P.tube([.12, .3, .13], [.08, .95, .1], .018, '#1d1d20', 6), P.tube([.18, .3, .17], [.22, .9, .2], .018, '#7a2e2e', 6), P.tor(.04, .008, .08, .98, .1, '#1d1d20', [0, PI / 2, 0], PI)]; });
  };

  /* ---------- bsofa 2x1: waiting sofa (velvet, wooden legs), two seats facing +z ---------- */
  M.bsofa = function (k, g, W, D, o) {
    var P = k.P, col = o.col || '#2f4a3a';
    k.mm(g, 'bsfLegs', k.wood('#2a1c15', .5), function () { var a = []; legs4(k, null, .82, .28, function (x, z) { a.push(P.cy(.03, .022, .14, x, 0, z, '#fff', 8)); }); return a; });
    k.mm(g, 'bsfBody', k.mat(col, .9), function () {
      return [P.rb(1.8, .2, .66, .05, 0, .14, 0), P.rb(.14, .48, .66, .06, -.87, .14, 0), P.rb(.14, .48, .66, .06, .87, .14, 0), P.rb(1.7, .52, .16, .06, 0, .3, -.26, '#fff', [-.08, 0, 0])];
    });
    k.mm(g, 'bsfCush', k.mat(k.sh(col, 1.12), .9), function () { return [P.rb(.8, .12, .5, .05, -.41, .33, .06), P.rb(.8, .12, .5, .05, .41, .33, .06), P.rb(.34, .3, .1, .05, -.55, .45, -.14, '#fff', [-.2, .1, 0])]; });
    g.userData.seats = [[-.42, .06, 0], [.42, .06, 0]]; g.userData.seatH = .45;
  };

  /* ---------- crack 2x1: free-standing clothes rail with hanging garments ---------- */
  M.crack = function (k, g, W, D, o) {
    var P = k.P, v = o.kind || 'a';
    k.mm(g, 'ckFrame', k.mat('#c9ced4', .25, .8), function () {
      return [P.box(.05, 1.62, .05, -.85, .04, 0), P.box(.05, 1.62, .05, .85, .04, 0), P.box(1.75, .04, .04, 0, 1.62, 0),
        P.box(.08, .04, .6, -.85, 0, 0), P.box(.08, .04, .6, .85, 0, 0), P.box(1.7, .03, .03, 0, .2, 0)];
    });
    k.mm(g, 'crClothes' + v, k.vc(.85), function () {
      var a = [], r = rng(v === 'a' ? 41 : v === 'b' ? 57 : 73);
      var pal = v === 'a' ? ['#1f2a44', '#2b2e36', '#4a3a2a', '#1a1b1f', '#5a5f6b'] : v === 'b' ? ['#eeeeea', '#9ab8da', '#d9b9b9', '#2f5a3a', '#6a1a24'] : ['#b89b6e', '#2b2f3a', '#7a3428', '#3f6496', '#1c1a1a'];
      for (var i = 0; i < 10; i++) {
        var x = -.72 + i * .16 + r() * .02, c = pal[Math.floor(r() * pal.length)], len = .7 + r() * .25;
        a.push(P.tor(.07, .006, x, 1.58, 0, '#c9ced4', [0, PI / 2, 0], PI, 8));
        a.push(P.rb(.05, len, .44, .02, x, 1.53 - len, 0, c));
        a.push(P.rb(.06, .08, .48, .03, x, 1.47, 0, c));
      }
      return a;
    });
  };

  /* ---------- mannequin 1x1: dressed torso mannequin on a stand (col = jacket) ---------- */
  M.mannequin = function (k, g, W, D, o) {
    var P = k.P, B = k.B, col = o.col || '#1f2a44';
    k.mm(g, 'mnStand', k.mat('#2b2b2e', .35, .6), function () { return [P.cy(.22, .24, .04, 0, 0, 0, '#fff', 18), P.cy(.02, .02, .86, 0, .04, 0, '#fff', 8)]; });
    var torso = k.add(g, k.lathe('mnTorso', [[0, 0], [.15, 0], [.16, .08], [.17, .22], [.19, .38], [.185, .48], [.13, .54], [.06, .57], [0, .58]], 14), col, { r: .75 }, 0, .9, 0);
    torso.scale.set(1, 1, .66);
    k.mm(g, 'mnShirt', k.vc(.6), function () { return [P.box(.1, .26, .02, 0, 1.22, .118, '#f4f4f2'), P.box(.03, .22, .01, 0, 1.24, .13, '#7a2e2e')]; });
    k.mm(g, 'mnHead', k.mat('#e9e4da', .5), function () { return [P.cy(.045, .05, .08, 0, 1.47, 0, '#fff', 10), P.sp(.1, 0, 1.66, 0, '#fff', 12, [.82, 1.1, .92])]; });
    B(g, .44, .1, .3, 0, .82, 0, k.sh(col, .7), { r: .7, rd: .04 });
  };

  /* ---------- suitwall 3x1: wall unit (folded shirts cubbies, hanging jackets, ties) ---------- */
  M.suitwall = function (k, g, W, D, o) {
    var P = k.P, B = k.B, z0 = -.42;
    k.mm(g, 'swCase', k.wood('#4a2f1e', .5), function () {
      var a = [P.box(2.8, 2.1, .03, 0, 0, z0), P.box(.04, 2.1, .4, -1.38, 0, z0 + .2), P.box(.04, 2.1, .4, 1.38, 0, z0 + .2), P.box(.04, 2.1, .4, -.45, 0, z0 + .2), P.box(.04, 2.1, .4, .45, 0, z0 + .2), P.box(2.8, .06, .42, 0, 2.08, z0 + .21)];
      [.0, .5, 1.0, 1.5].forEach(function (y) { a.push(P.box(.9, .03, .38, -.92, y, z0 + .2)); a.push(P.box(.9, .03, .38, .92, y, z0 + .2)); });
      a.push(P.box(.9, .03, .38, 0, 0, z0 + .2));
      return a;
    });
    k.mm(g, 'swShirts', k.vc(.9), function () {
      var a = [], r = rng(61), cols = ['#eeeeea', '#9ab8da', '#d9b9b9', '#1f2a44', '#2b2e36', '#e6dcc6', '#6a1a24'];
      [.03, .53, 1.03, 1.53].forEach(function (y) {
        [-1.15, -.92, -.69].forEach(function (x) { var n = 2 + Math.floor(r() * 3); for (var j = 0; j < n; j++) a.push(P.rb(.2, .06, .26, .02, x, y + j * .065, z0 + .2, cols[Math.floor(r() * cols.length)])); });
      });
      [.53, 1.03].forEach(function (y) { for (var i = 0; i < 4; i++) a.push(P.rb(.16, .1, .22, .03, .74 + i * .17, y, z0 + .2, ['#5a3b26', '#141416', '#4a3423', '#8a5a34'][i])); });
      return a;
    });
    k.mm(g, 'swTies', k.vc(.6), function () { var a = [], cols = ['#7a2e2e', '#2b4a7a', '#2f5a3a', '#c9a24a', '#1d1d20', '#6a3aa0', '#b05a2a']; for (var i = 0; i < 7; i++) a.push(P.box(.06, .4, .01, .64 + i * .085, 1.58, z0 + .05, cols[i])); return a; });
    k.mm(g, 'swRail', k.mat('#c9ced4', .25, .8), function () { return [P.box(.86, .025, .025, 0, 1.85, z0 + .2), P.box(.7, .02, .02, .92, 2.0, z0 + .05)]; });
    k.mm(g, 'swJackets', k.vc(.8), function () {
      var a = [], cols = ['#1f2a44', '#2b2e36', '#4a3a2a', '#15161a', '#5a5f6b'];
      for (var i = 0; i < 5; i++) { var x = -.32 + i * .16; a.push(P.rb(.05, .8, .38, .02, x, 1.02, z0 + .2, cols[i])); a.push(P.rb(.06, .08, .42, .03, x, 1.78, z0 + .2, cols[i])); }
      return a;
    });
    var st = signTex(k, 'tailorSign', 512, 80, '#1d1d20', '#e8c66a', ['BESPOKE TAILORING'], 'Georgia, serif');
    B(g, 1.8, .22, .02, 0, 2.2, z0 + .02, '#fff', { mat: glowMat(k, 'tailorSignM', st, .3) });
  };

  /* ---------- tpodium 1x1: fitting podium with a three-panel mirror; stand on it facing +z ---------- */
  M.tpodium = function (k, g, W, D, o) {
    var P = k.P, B = k.B, T = k.T, ph = .12;
    k.Cy(g, .42, .44, ph - .01, 0, 0, .06, '#2b2420', { r: .5, seg: 24 });
    k.Cy(g, .4, .4, .01, 0, ph - .01, .06, '#6a1a24', { r: .95, seg: 24 });
    k.torus(g, .43, .012, 0, ph - .012, .06, BRS, BR, PI / 2, 0, 0);
    var mg = k.merge('tpMirror', function () {
      var a = [];
      [[0, -.4, 0], [-.42, -.26, .85], [.42, -.26, -.85]].forEach(function (q) { a.push(P.box(.46, 2.0, .03, q[0], 0, q[1], '#fff', [0, q[2], 0])); });
      return a;
    });
    k.add(g, mg, '#fff', { mat: k.mat(BRS, .3, .7) });
    [[0, -.382, 0], [-.405, -.248, .85], [.405, -.248, -.85]].forEach(function (q) { var m = B(g, .4, 1.8, .006, q[0], .14, q[1], '#fff', { mat: mirrorMat(k), sharp: true }); m.rotation.y = q[2]; });
    g.userData.seats = [[0, .06, 0]]; g.userData.standH = ph;
  };

  /* ---------- fitting 2x2: two fitting cubicles with curtains (left closed, right open) ---------- */
  M.fitting = function (k, g, W, D, o) {
    var P = k.P, B = k.B, T = k.T, Hh = 2.2;
    k.mm(g, 'ftWalls', k.mat('#e9e1d2', .8), function () {
      return [P.box(1.96, Hh, .05, 0, 0, -.9), P.box(.05, Hh, 1.8, -.96, 0, 0), P.box(.05, Hh, 1.8, 0, 0, 0), P.box(.05, Hh, 1.8, .96, 0, 0)];
    });
    k.mm(g, 'ftTrim', k.wood('#4a2f1e', .5), function () { return [P.box(1.98, .08, .08, 0, Hh, .86), P.box(1.98, .1, .07, 0, Hh - .02, -.88), P.box(.07, .1, 1.8, -.96, Hh - .02, 0), P.box(.07, .1, 1.8, .96, Hh - .02, 0), P.box(.07, .1, 1.8, 0, Hh - .02, 0)]; });
    k.mm(g, 'ftRail', k.mat('#c9ced4', .25, .8), function () { return [P.box(1.9, .02, .02, 0, 2.05, .8)]; });
    var cm = k.tmat('ftCurtain', function () { return new T.MeshStandardMaterial({ color: '#6a1a24', roughness: .9, side: T.DoubleSide }); });
    function curtain(w, folds, amp) {
      var geo = new T.PlaneGeometry(w, 1.95, folds * 4, 1), p = geo.attributes.position;
      for (var i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) / w * folds * 2 * PI) * amp);
      geo.computeVertexNormals(); return geo;
    }
    var c1 = new T.Mesh(curtain(.9, 5, .03), cm); c1.position.set(-.48, 1.07, .8); c1.castShadow = true; g.add(c1);
    var c2 = new T.Mesh(curtain(.24, 4, .04), cm); c2.position.set(.82, 1.07, .8); c2.castShadow = true; g.add(c2);
    k.mm(g, 'ftInside', k.vc(.6), function () {
      return [P.cy(.17, .17, .05, .48, .42, -.45, '#2b2420', 14), P.cy(.03, .03, .42, .48, 0, -.45, '#2b2420', 8), P.box(.04, .04, .06, .66, 1.6, -.84, '#c9a24a'),
        P.rb(.34, .62, .05, .02, .66, .98, -.83, '#9ab8da'), P.box(.3, .8, .01, .2, .9, -.866, '#cfdbe3')];
    });
    var st = signTex(k, 'fitSign', 256, 64, '#1d1d20', '#f4efe4', ['FITTING ROOM'], 'Georgia, serif');
    B(g, .9, .18, .02, 0, 2.29, .84, '#fff', { mat: glowMat(k, 'fitSignM', st, .3) });
  };

  /* ---------- mtable 2x1: tailor's cutting table (fabric, scissors, tape, sewing machine) ---------- */
  M.mtable = function (k, g, W, D, o) {
    var P = k.P, B = k.B, ty = .9;
    k.mm(g, 'mtFrame', k.wood('#6b4a30', .55), function () {
      var a = []; legs4(k, null, .82, .3, function (x, z) { a.push(P.box(.06, ty - .04, .06, x, 0, z)); }); a.push(P.box(1.7, .03, .62, 0, .22, 0)); return a;
    });
    B(g, 1.84, .04, .76, 0, ty - .04, 0, '#c9a77c', { r: .5 });
    k.mm(g, 'mtRolls', k.vc(.85), function () {
      var a = [], cols = ['#1f2a44', '#7a2e2e', '#e6dcc6', '#2f5a3a', '#4a4f5a'];
      for (var i = 0; i < 5; i++) a.push(P.tube([-.75, .32, -.22 + i * .11], [.75, .32, -.22 + i * .11], .05, cols[i], 12));
      a.push(P.box(.9, .004, .55, -.2, ty + .002, .02, '#2b3a55', [0, .06, 0])); a.push(P.box(.5, .004, .3, -.15, ty + .008, -.02, '#e9e2d0', [0, -.2, 0]));
      return a;
    });
    k.mm(g, 'mtTools', k.vc(.4, .4), function () {
      return [P.box(.2, .008, .02, .35, ty + .002, .2, '#c9ced4', [0, .5, 0]), P.box(.2, .008, .02, .35, ty + .002, .2, '#c9ced4', [0, .2, 0]), P.tor(.025, .01, .28, ty + .014, .24, '#1d1d20', [PI / 2, 0, 0]),
        P.tor(.05, .012, .55, ty + .012, -.18, '#f2c414', [PI / 2, 0, 0]), P.box(.6, .002, .02, .2, ty + .004, -.27, '#f2c414', [0, -.3, 0]),
        P.sp(.04, -.75, ty + .03, .25, '#c8322b', 10), P.box(.05, .01, .03, -.6, ty + .002, .28, '#eeeeea')];
    });
    k.mm(g, 'mtMach', k.vc(.35, .3), function () {
      return [P.rb(.42, .07, .2, .02, .55, ty, .0, '#1d1d20'), P.rb(.1, .2, .16, .03, .7, ty + .06, .0, '#1d1d20'), P.rb(.34, .08, .14, .03, .53, ty + .24, .0, '#1d1d20'),
        P.rb(.06, .12, .1, .02, .38, ty + .14, .0, '#1d1d20'), P.cy(.05, .05, .03, .75, ty + .2, .09, '#c9ced4', 12, [PI / 2, 0, 0]), P.box(.2, .01, .005, .55, ty + .19, .072, '#c9a24a')];
    });
  };

  /* ---------- tcounter 2x1: cash counter with glass display, chair behind ---------- */
  M.tcounter = function (k, g, W, D, o) {
    var P = k.P, B = k.B, ty = .95;
    k.mm(g, 'tcBody', k.wood('#4a2f1e', .5), function () { return [P.box(1.84, .5, .5, 0, 0, .14), P.box(.08, ty - .5, .5, -.88, .5, .14), P.box(.08, ty - .5, .5, .88, .5, .14), P.box(1.84, .03, .5, 0, .5, .14)]; });
    k.mm(g, 'tcGoods', k.vc(.4, .4), function () {
      var a = [], cols = ['#7a2e2e', '#2b4a7a', '#c9a24a', '#2f5a3a', '#1d1d20'];
      for (var i = 0; i < 6; i++) a.push(P.rb(.06, .015, .34, .005, -.65 + i * .26, .53, .14, cols[i % 5], [0, 0, 0]));
      for (i = 0; i < 4; i++) a.push(P.box(.08, .03, .08, -.55 + i * .36, .53, .3, '#d8b25a'));
      return a;
    });
    var gl = B(g, 1.68, ty - .53, .44, 0, .53, .14, '#fff', { mat: k.glass(), sharp: true }); gl.castShadow = false; gl.renderOrder = 2;
    B(g, 1.9, .04, .58, 0, ty, .12, '#c9a77c', { r: .45 });
    k.mm(g, 'tcTop', k.vc(.4, .3), function () {
      return [P.rb(.3, .12, .24, .02, .5, ty + .04, .1, '#2b2b2e'), P.box(.22, .14, .01, .5, ty + .16, .03, '#141416', [-.3, 0, 0]),
        P.box(.32, .25, .12, -.5, ty + .04, .12, '#e9e2d0'), P.tube([-.6, ty + .29, .12], [-.4, ty + .29, .12], .008, '#1d1d20', 6)];
    });
    officeChair(k, g, 'tailor', 0, -.25, 0, '#4a2f1e', false);
    g.userData.seats = [[0, -.25, 0]]; g.userData.seatH = .5;
  };

  /* ---------- shoeshelf 2x1: wall shelves of shoes ---------- */
  M.shoeshelf = function (k, g, W, D, o) {
    var P = k.P, z0 = -.42;
    k.mm(g, 'ssCase', k.wood('#4a2f1e', .5), function () {
      var a = [P.box(1.8, 1.9, .03, 0, 0, z0), P.box(.04, 1.9, .32, -.88, 0, z0 + .16), P.box(.04, 1.9, .32, .88, 0, z0 + .16)];
      [.05, .45, .85, 1.25, 1.65].forEach(function (y) { a.push(P.box(1.74, .03, .3, 0, y, z0 + .16)); });
      return a;
    });
    k.mm(g, 'ssShoes', k.vc(.4, .1), function () {
      var a = [], r = rng(91), cols = ['#141416', '#5a3b26', '#4a3423', '#efeee9', '#8a5a34', '#2b2e36'];
      [.08, .48, .88, 1.28, 1.68].forEach(function (y) {
        for (var x = -.7; x < .75; x += .36) { var c = cols[Math.floor(r() * cols.length)]; a.push(P.rb(.09, .08, .26, .035, x - .05, y, z0 + .16, c)); a.push(P.rb(.09, .08, .26, .035, x + .06, y, z0 + .16, c)); }
      });
      return a;
    });
  };

  /* ---------- spabed 1x2: spa massage table with towel, head cradle at -z ---------- */
  M.spabed = function (k, g, W, D, o) {
    var P = k.P, B = k.B, top = .72;
    k.mm(g, 'sbLegs', k.wood('#b5835a', .55), function () {
      var a = []; legs4(k, null, .25, .72, function (x, z) { a.push(P.box(.06, .6, .06, x, 0, z)); }); a.push(P.box(.56, .04, 1.5, 0, .16, 0)); a.push(P.box(.6, .08, 1.6, 0, .58, 0)); return a;
    });
    B(g, .64, .1, 1.66, 0, .6, 0, '#e9e2d0', { r: .9, rd: .04 });
    B(g, .66, .012, 1.0, 0, .7, .25, '#f4f1ea', { r: .95, rd: .005 });
    k.rx(g, .05, .5, 0, top + .05, .68, '#f4f1ea', { r: 1, seg: 12 });
    k.mm(g, 'sbStool', k.vc(.6), function () {
      return [P.cy(.16, .16, .03, .5, .5, -.6, '#b5835a', 14), P.cy(.02, .02, .5, .5, 0, -.6, '#b5835a', 6),
        P.cy(.04, .045, .06, .45, .53, -.65, '#f4efe4', 10), P.cy(.04, .045, .05, .56, .53, -.56, '#f4efe4', 10), P.sp(.03, .5, .55, -.52, '#3a3a3e', 8, [1.2, .6, 1])];
    });
    k.mm(g, 'sbFlame', k.flame(), function () { return [P.sp(.01, .45, .61, -.65, '#fff', 6, [1, 2, 1]), P.sp(.01, .56, .6, -.56, '#fff', 6, [1, 2, 1])]; }).castShadow = false;
    g.userData.seats = [[0, .05, 0]]; g.userData.lieH = top;
  };

  /* ---------- sauna 3x2: open-top wooden sauna cabin, glass front, benches inside (sitters face +z) ---------- */
  M.sauna = function (k, g, W, D, o) {
    var P = k.P, B = k.B, T = k.T, Hh = 2.1, wm = k.wood('#b5835a', .7);
    k.mm(g, 'snWalls', wm, function () {
      return [P.box(2.84, Hh, .06, 0, 0, -.95), P.box(.06, Hh, 1.94, -1.45, 0, 0), P.box(.08, Hh, .08, 1.44, 0, -.93), P.box(.06, Hh, .08, 1.45, 0, .94), P.box(.08, .14, 1.78, 1.44, Hh - .14, 0), P.box(.08, .08, 1.78, 1.44, 0, 0),
        P.box(.1, Hh, .08, -1.37, 0, .94), P.box(.1, Hh, .08, 1.37, 0, .94), P.box(.08, Hh, .08, .55, 0, .94), P.box(2.84, .14, .1, 0, Hh - .14, .94), P.box(2.84, .08, .08, 0, 0, .94)];
    });
    k.mm(g, 'snBench', k.wood('#d9a66a', .6), function () {
      var a = [];
      for (var i = 0; i < 4; i++) a.push(P.box(2.84, .03, .1, 0, .43, -.6 + i * .12));
      for (i = 0; i < 3; i++) a.push(P.box(2.84, .03, .1, 0, .86, -.88 + i * .11));
      [-1.3, -.4, .4, 1.3].forEach(function (x) { a.push(P.box(.06, .43, .4, x, 0, -.42)); a.push(P.box(.06, .86, .3, x, 0, -.79)); });
      a.push(P.box(2.84, .43, .03, 0, 0, -.22));
      return a;
    });
    k.mm(g, 'snStove', k.vc(.6, .3), function () {
      var a = [P.box(.36, .5, .36, 1.15, 0, .55, '#2b2b2e'), P.box(.4, .04, .4, 1.15, .5, .55, '#3a3a3e')], r = rng(5);
      for (var i = 0; i < 12; i++) a.push(P.sp(.05, 1.15 + (r() - .5) * .26, .58 + r() * .06, .55 + (r() - .5) * .26, i % 3 ? '#5a5a5e' : '#7a6a5a', 6));
      a.push(P.cy(.1, .09, .16, .8, 0, .6, '#8a5a34', 10)); a.push(P.tube([.8, .16, .6], [.78, .5, .66], .01, '#8a5a34', 6));
      return a;
    });
    k.mm(g, 'snGlow', k.emis('#ffd9a0', '#ffb860', 1.4), function () { return [P.box(2.7, .03, .03, 0, .82, -.75), P.box(2.7, .03, .03, 0, .4, -.24)]; }).castShadow = false;
    var gm = k.tmat('snGlass', function () { return new T.MeshStandardMaterial({ color: '#d9c8a8', transparent: true, opacity: .25, roughness: .1, depthWrite: false, side: T.DoubleSide }); });
    var g1 = new T.Mesh(new T.PlaneGeometry(1.82, 1.86), gm); g1.position.set(-.39, .99, .94); g1.renderOrder = 2; g.add(g1);
    var g2 = new T.Mesh(new T.PlaneGeometry(.75, 1.86), gm); g2.position.set(.99, .99, .94); g2.renderOrder = 2; g.add(g2);
    var g3 = new T.Mesh(new T.PlaneGeometry(1.78, 1.88), gm); g3.rotation.y = PI / 2; g3.position.set(1.44, 1.02, 0); g3.renderOrder = 2; g.add(g3); // yan cam: içerisi görünsün
    k.mm(g, 'snHandle', k.mat('#2b2b2e', .4, .5), function () { return [P.box(.03, .3, .03, .62, .9, .99)]; });
    var st = signTex(k, 'saunaSign', 256, 64, '#4a2f1e', '#f4efe4', ['SAUNA'], 'Georgia, serif');
    B(g, .7, .14, .02, -.3, Hh - .14, .995, '#fff', { mat: k.texMat('saunaSignM', st, { roughness: .7 }), sharp: true });
    g.userData.seats = [[-.85, -.4, 0], [-.15, -.4, 0], [.45, -.4, 0]]; g.userData.seatH = .46;
  };

  /* ---------- plunge 3x2: raised stone plunge pool, submerged bench at the back (sitter faces +z) ---------- */
  M.plunge = function (k, g, W, D, o) {
    var P = k.P, B = k.B, T = k.T, oh = .55;
    var st = k.ctex('plungeStone', 128, 64, function (c, w, h) {
      c.fillStyle = '#cfc6b6'; c.fillRect(0, 0, w, h); var r = rng(77);
      for (var i = 0; i < 4; i++) { c.fillStyle = 'rgba(80,70,60,.25)'; c.fillRect(0, i * 16, w, 1.5); for (var j = 0; j < 4; j++) c.fillRect(((i % 2) * 16 + j * 32 + r() * 4) % w, i * 16, 1.5, 16); }
    }, 4, 1);
    var sm = k.texMat('plungeStoneM', st, { roughness: .8 });
    k.mm(g, 'plWalls', sm, function () { return [P.box(2.9, oh, .14, 0, 0, -.9), P.box(2.9, oh, .14, 0, 0, .9), P.box(.14, oh, 1.66, -1.38, 0, 0), P.box(.14, oh, 1.66, 1.38, 0, 0)]; });
    k.mm(g, 'plCoping', k.mat('#e9e2d6', .5), function () { return [P.rb(2.98, .05, .2, .02, 0, oh, -.9), P.rb(2.98, .05, .2, .02, 0, oh, .9), P.rb(.2, .05, 1.6, .02, -1.38, oh, 0), P.rb(.2, .05, 1.6, .02, 1.38, oh, 0)]; });
    var tb = k.ctex('plTile', 64, 64, function (c, w, h) { c.fillStyle = '#2f7f8a'; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(255,255,255,.3)'; for (var i = 0; i <= 4; i++) { c.fillRect(i * 16, 0, 1.5, h); c.fillRect(0, i * 16, w, 1.5); } }, 6, 3);
    var tm = k.texMat('plTileM', tb, { roughness: .3 });
    B(g, 2.62, .02, 1.66, 0, 0, 0, '#fff', { mat: tm, sharp: true });
    k.mm(g, 'plBench', tm, function () { return [P.box(2.62, .26, .36, 0, .02, -.64)]; });
    var wm = k.tmat('plWater', function () { return new T.MeshStandardMaterial({ color: '#7fd3e6', transparent: true, opacity: .55, roughness: .05, metalness: .1, emissive: '#0d5a73', emissiveIntensity: .3, depthWrite: false }); });
    var wt = B(g, 2.62, .01, 1.66, 0, .48, 0, '#fff', { mat: wm, sharp: true }); wt.castShadow = false; wt.renderOrder = 2;
    k.mm(g, 'plRail', k.mat('#d5dade', .2, .7), function () {
      var a = []; [.7, 1.1].forEach(function (x) { a.push(P.tube([x, .3, .74], [x, .95, .74], .02, '#fff', 8)); a.push(P.tube([x, .95, .74], [x, .95, 1.0], .02, '#fff', 8)); a.push(P.tube([x, .95, 1.0], [x, .6, 1.0], .02, '#fff', 8)); });
      return a;
    });
    k.mm(g, 'plSteam', k.tmat('plSteamM', function () { return new T.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: .25, roughness: 1, depthWrite: false }); }), function () {
      return [P.sp(.18, -.6, .62, .2, '#fff', 8, [1.4, .4, 1]), P.sp(.14, .3, .66, -.2, '#fff', 8, [1.4, .4, 1])];
    }).castShadow = false;
    g.userData.seats = [[-.5, -.5, 0]]; g.userData.seatH = .3;
  };

  /* ---------- spalounger 1x2: teak lounger with cushion, head end raised at -z ---------- */
  M.spalounger = function (k, g, W, D, o) {
    var P = k.P, top = .42;
    k.mm(g, 'slFrame', k.wood('#8a5a34', .55), function () {
      var a = []; legs4(k, null, .26, .7, function (x, z) { a.push(P.box(.06, .3, .06, x, 0, z)); }); a.push(P.box(.06, .06, 1.6, -.26, .3, .05)); a.push(P.box(.06, .06, 1.6, .26, .3, .05));
      for (var i = 0; i < 9; i++) a.push(P.box(.5, .03, .1, 0, .335, -.2 + i * .12));
      a.push(P.box(.56, .04, .5, 0, .48, -.52, '#fff', [.55, 0, 0]));
      return a;
    });
    k.mm(g, 'slCush', k.mat('#efe9dc', .95), function () { return [P.rb(.54, .06, 1.1, .03, 0, .36, .22), P.rb(.5, .06, .46, .03, 0, .53, -.5, '#fff', [.55, 0, 0])]; });
    k.mm(g, 'slTowel', k.vc(.95), function () { return [P.tube([-.18, top + .06, .62], [.18, top + .06, .62], .045, '#7fb3bf', 10), P.rb(.3, .03, .2, .01, .45, 0, .6, '#f4f1ea')]; });
    g.userData.seats = [[0, .12, 0]]; g.userData.lieH = top;
  };

  /* ---------- towelshelf 2x1: open shelves with rolled towels, candles, stones, oils ---------- */
  M.towelshelf = function (k, g, W, D, o) {
    var P = k.P, z0 = -.42;
    k.mm(g, 'tsCase', k.wood('#b5835a', .6), function () {
      var a = [P.box(.05, 1.7, .36, -.85, 0, z0 + .18), P.box(.05, 1.7, .36, .85, 0, z0 + .18)];
      [.05, .5, .95, 1.4, 1.68].forEach(function (y) { a.push(P.box(1.75, .04, .36, 0, y, z0 + .18)); });
      return a;
    });
    k.mm(g, 'tsTowels', k.vc(.95), function () {
      var a = [], cols = ['#f4f1ea', '#e9e2d0', '#7fb3bf', '#f4f1ea'];
      [.09, .54].forEach(function (y, j) { for (var i = 0; i < 6; i++) { a.push(P.tube([-.7 + i * .28, y + .07, z0 + .04], [-.7 + i * .28, y + .07, z0 + .32], .065, cols[(i + j) % 4], 12)); if (i % 2 === 0) a.push(P.tube([-.56 + i * .28, y + .19, z0 + .04], [-.56 + i * .28, y + .19, z0 + .32], .06, cols[(i + j + 1) % 4], 12)); } });
      return a;
    });
    k.mm(g, 'tsDeco', k.vc(.4, .1), function () {
      var a = [], r = rng(19);
      for (var i = 0; i < 5; i++) a.push(P.sp(.05 - i * .006, -.5 + i * .01, 1.03 + i * .05, z0 + .18, '#3a3a3e', 8, [1.3, .55, 1.1]));
      a.push(P.cy(.05, .05, .1, .1, .99, z0 + .18, '#f4efe4', 10)); a.push(P.cy(.05, .05, .14, .26, .99, z0 + .2, '#f4efe4', 10));
      a.push(P.cy(.03, .035, .14, .6, .99, z0 + .14, '#8a4a1a', 8)); a.push(P.cy(.03, .035, .12, .7, .99, z0 + .2, '#2f5a3a', 8));
      a.push(P.cy(.09, .07, .12, -.4, 1.44, z0 + .18, '#e9e2d6', 12));
      for (i = 0; i < 7; i++) a.push(P.sp(.045, -.4 + (r() - .5) * .1, 1.6 + r() * .08, z0 + .18 + (r() - .5) * .1, '#2f6022', 6));
      return a;
    });
    k.mm(g, 'tsFlame', k.flame(), function () { return [P.sp(.01, .1, 1.1, z0 + .18, '#fff', 6, [1, 2, 1]), P.sp(.01, .26, 1.14, z0 + .2, '#fff', 6, [1, 2, 1])]; }).castShadow = false;
  };

  /* ---------- spadesk 2x1: travertine reception counter with orchid, chair behind ---------- */
  M.spadesk = function (k, g, W, D, o) {
    var P = k.P, B = k.B, ty = .98;
    k.mm(g, 'sdBody', k.mat('#d9cdb4', .7), function () { return [P.box(1.8, ty, .2, 0, 0, .3), P.box(.18, ty, .55, -.79, 0, .1), P.box(.18, ty, .55, .79, 0, .1), P.box(1.36, .72, .45, 0, 0, .02)]; });
    k.mm(g, 'sdBand', k.wood('#8a5a34', .5), function () { return [P.box(1.82, .1, .05, 0, .25, .405)]; });
    B(g, 1.86, .04, .62, 0, ty, .16, '#efe9dc', { r: .35 });
    k.mm(g, 'sdDeco', k.vc(.4), function () {
      return [P.rb(.12, .14, .12, .03, .6, ty + .04, .2, '#f4f1ea'), P.tube([.6, ty + .17, .2], [.62, ty + .45, .18], .006, '#4a6a2a', 5),
        P.sp(.03, .61, ty + .44, .2, '#e8c8e8', 8, [1.2, .7, .5]), P.sp(.03, .64, ty + .39, .19, '#f0d6f0', 8, [1.2, .7, .5]), P.sp(.028, .6, ty + .34, .2, '#e8c8e8', 8, [1.2, .7, .5]),
        P.cy(.1, .06, .05, -.55, ty + .04, .22, '#3a3a3e', 14), P.box(.26, .02, .2, -.1, .74, .05, '#2b2b2e')];
    });
    var st = signTex(k, 'spaSign', 512, 96, '#efe9dc', '#5a4a36', ['SPA · WELLNESS'], 'Georgia, serif');
    k.B(g, .9, .14, .02, 0, .62, .415, '#fff', { mat: k.texMat('spaSignM', st, { roughness: .8 }), sharp: true });
    officeChair(k, g, 'spa', 0, -.25, 0, '#e9e2d0', false);
    g.userData.seats = [[0, -.25, 0]]; g.userData.seatH = .5;
  };

  /* ---------- bamboo 1x1: planter box with bamboo canes and pebbles ---------- */
  M.bamboo = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'bbBox', k.mat('#3a3a3e', .6), function () { return [P.rb(.6, .4, .6, .03, 0, 0, 0)]; });
    k.mm(g, 'bbPebbles', k.vc(.8), function () { var a = [], r = rng(23); for (var i = 0; i < 14; i++) a.push(P.sp(.04, (r() - .5) * .44, .4, (r() - .5) * .44, i % 2 ? '#e9e2d6' : '#bfb6a6', 6, [1.2, .5, 1])); return a; });
    k.mm(g, 'bbCanes', k.vc(.6), function () {
      var a = [], r = rng(29);
      for (var i = 0; i < 7; i++) {
        var x = (r() - .5) * .36, z = (r() - .5) * .36, h = 1.4 + r() * .7, lean = (r() - .5) * .12;
        a.push(P.tube([x, .4, z], [x + lean, .4 + h, z + lean * .5], .02, '#7a9a3a', 6));
        for (var j = 1; j < 5; j++) a.push(P.cy(.024, .024, .02, x + lean * j / 5, .4 + h * j / 5, z + lean * j / 10, '#5a7a2a', 6));
      }
      return a;
    });
    k.mm(g, 'bbLeaves', k.vc(.6), function () {
      var a = [], r = rng(37);
      for (var i = 0; i < 22; i++) { var y = 1.0 + r() * 1.1, yaw = r() * PI * 2; a.push(leafPart(k, Math.sin(yaw) * .1, y, Math.cos(yaw) * .1, yaw, .2 + r() * .4, .16, .045, i % 2 ? '#4f8a2a' : '#3a7020')); }
      return a;
    });
  };

  /* ---------- parm 1x1: upholstered armchair (fabric = col), facing +z ---------- */
  M.parm = function (k, g, W, D, o) {
    var P = k.P, col = o.col || '#6b7a5a';
    k.mm(g, 'paLegs', k.wood('#4a2f1e', .5), function () { var a = []; legs4(k, null, .3, .28, function (x, z) { a.push(P.cy(.025, .018, .14, x, 0, z, '#fff', 8)); }); return a; });
    k.mm(g, 'paBody' + col, k.mat(col, .92), function () {
      return [P.rb(.78, .22, .74, .06, 0, .14, 0), P.rb(.14, .42, .72, .07, -.33, .14, 0), P.rb(.14, .42, .72, .07, .33, .14, 0), P.rb(.62, .68, .16, .07, 0, .3, -.29, '#fff', [-.1, 0, 0])];
    });
    k.mm(g, 'paCush' + col, k.mat(k.sh(col, 1.12), .92), function () { return [P.rb(.52, .12, .58, .05, 0, .34, .06)]; });
    k.mm(g, 'paPillow', k.mat('#e9e2d0', .95), function () { return [P.rb(.3, .26, .09, .05, .1, .48, -.17, '#fff', [-.25, .2, .1])]; });
    g.userData.seats = [[0, .06, 0]]; g.userData.seatH = .46;
  };

  /* ---------- pcouch 1x2: therapy chaise longue, raised head end at -z ---------- */
  M.pcouch = function (k, g, W, D, o) {
    var P = k.P, col = o.col || '#4a2a1a', top = .48;
    k.mm(g, 'pcLegs', k.wood('#2a1c15', .5), function () { var a = []; legs4(k, null, .26, .72, function (x, z) { a.push(P.cy(.03, .022, .2, x, 0, z, '#fff', 8)); }); return a; });
    k.mm(g, 'pcBody', k.mat(col, .45), function () {
      return [P.rb(.66, .2, 1.6, .05, 0, .2, .05), P.rb(.6, .08, 1.5, .04, 0, .4, .1), P.rb(.66, .42, .2, .07, 0, .3, -.72, '#fff', [-.35, 0, 0])];
    });
    k.mm(g, 'pcPillow', k.vc(.9), function () { return [P.tube([-.22, top + .07, -.48], [.22, top + .07, -.48], .07, '#e9e2d0', 12), P.rb(.6, .03, .5, .01, 0, top - .01, .5, '#7a6a52', [0, 0, 0])]; });
    g.userData.seats = [[0, .1, 0]]; g.userData.lieH = top;
  };

  /* ---------- pdesk 2x1: writing desk (notebook, lamp, laptop), chair behind on -z ---------- */
  M.pdesk = function (k, g, W, D, o) {
    var P = k.P, B = k.B, ty = .76;
    k.mm(g, 'psDesk', k.wood('#5a3b26', .45), function () {
      return [P.box(1.6, .05, .62, 0, ty - .05, .14), P.box(.05, ty - .05, .56, -.76, 0, .14), P.box(.05, ty - .05, .56, .76, 0, .14), P.box(.5, .3, .5, .5, ty - .36, .14), P.box(1.5, .3, .03, 0, ty - .36, .42)];
    });
    k.mm(g, 'psItems', k.vc(.5, .1), function () {
      return [P.box(.32, .015, .22, -.1, ty, .16, '#2b2b2e'), P.box(.3, .2, .01, -.1, ty + .015, .06, '#3a3d42', [-.25, 0, 0]),
        P.box(.2, .02, .28, .35, ty, .2, '#7a2e2e', [0, -.2, 0]), P.box(.18, .003, .26, .36, ty + .02, .2, '#f4efe4', [0, -.2, 0]),
        P.cy(.07, .08, .02, -.6, ty, .05, '#c9a24a', 12), P.tube([-.6, ty + .02, .05], [-.58, ty + .4, .1], .01, '#c9a24a', 6),
        P.cy(.04, .04, .1, .6, ty, .3, '#e9e2d0', 10)];
    });
    var sh = k.rc(g, .06, .12, .14, -.56, ty + .36, .14, '#fff', { mat: k.emis('#f4e6c4', '#ffd890', .6), seg: 14 }); sh.castShadow = false;
    officeChair(k, g, 'psych', 0, -.24, 0, '#3a2a20', true);
    g.userData.seats = [[0, -.24, 0]]; g.userData.seatH = .5;
  };

  /* ---------- pbooks 2x1: tall bookcase with books and a few objects ---------- */
  M.pbooks = function (k, g, W, D, o) {
    var P = k.P, z0 = -.42, v = o.kind || 'a';
    k.mm(g, 'pbCase', k.wood('#4a2f1e', .5), function () {
      var a = [P.box(1.8, 2.2, .03, 0, 0, z0), P.box(.05, 2.2, .34, -.88, 0, z0 + .17), P.box(.05, 2.2, .34, .88, 0, z0 + .17), P.box(1.8, .08, .36, 0, 2.18, z0 + .18)];
      [.05, .5, .95, 1.4, 1.82].forEach(function (y) { a.push(P.box(1.72, .03, .32, 0, y, z0 + .17)); });
      return a;
    });
    k.add(g, bookRows(k, 'pbBooks' + v, -.85, .85, [.08, .53, .98, 1.43], z0 + .16, .24, v === 'a' ? 3 : 9), '#fff', { mat: k.vc(.7) });
    k.mm(g, 'pbDeco', k.vc(.4, .2), function () { return [P.cy(.06, .08, .22, .55, 1.85, z0 + .17, '#2f5a6a', 12), P.sp(.06, -.55, 1.91, z0 + .17, '#c9a24a', 10), P.box(.24, .3, .03, 0, 1.85, z0 + .05, '#e9e2d0', [-.12, 0, 0])]; });
  };

  /* ---------- ptable 1x1: round side table with tissues, water carafe, glasses ---------- */
  M.ptable = function (k, g, W, D, o) {
    var P = k.P, ty = .5;
    k.mm(g, 'ptWood', k.wood('#5a3b26', .45), function () { return [P.cy(.32, .32, .04, 0, ty - .04, 0, '#fff', 20), P.cy(.04, .05, ty - .06, 0, .02, 0, '#fff', 10), P.cy(.18, .2, .03, 0, 0, 0, '#fff', 16)]; });
    k.mm(g, 'ptItems', k.vc(.6), function () { return [P.rb(.18, .09, .1, .015, -.12, ty, .04, '#e9e2d0'), P.sp(.04, -.12, ty + .1, .04, '#ffffff', 8, [1, .7, .6]), P.cy(.05, .06, .1, .14, ty, .1, '#4f8a2a', 10)]; });
    var gl = k.add(g, k.lathe('ptCarafe', [[0, 0], [.05, 0], [.06, .1], [.03, .18], [.025, .22], [.022, .22], [0, .21]], 14), '#fff', { mat: k.glass() }, .1, ty, -.12); gl.castShadow = false; gl.renderOrder = 2;
    var t1 = k.add(g, k.lathe('tumbler', LATHE.tumbler, 12), '#fff', { mat: k.glass() }, -.04, ty, -.16); t1.castShadow = false; t1.renderOrder = 2;
  };

  /* ---------- prug 3x2: patterned rug (walkable) ---------- */
  M.prug = function (k, g, W, D, o) {
    var t = k.ctex('psychRug', 256, 170, function (c, w, h) {
      c.fillStyle = '#7a3428'; c.fillRect(0, 0, w, h); c.strokeStyle = '#e9d8b8'; c.lineWidth = 5; c.strokeRect(10, 10, w - 20, h - 20);
      c.strokeStyle = '#2b3a55'; c.lineWidth = 3; c.strokeRect(22, 22, w - 44, h - 44);
      c.fillStyle = '#c9a24a'; for (var i = 0; i < 5; i++) { var x = 50 + i * 39; c.beginPath(); c.moveTo(x, h / 2 - 22); c.lineTo(x + 16, h / 2); c.lineTo(x, h / 2 + 22); c.lineTo(x - 16, h / 2); c.fill(); }
    });
    k.B(g, 2.8, .012, 1.8, 0, 0, 0, '#fff', { mat: k.texMat('psychRugM', t, { roughness: .95 }), sharp: true }).castShadow = false;
  };

  /* ---------- pplant 1x1: large monstera in a ceramic pot ---------- */
  M.pplant = function (k, g, W, D, o) {
    var P = k.P;
    k.add(g, k.lathe('ppPot', [[0, 0], [.14, 0], [.2, .1], [.21, .4], [.19, .42], [0, .42]], 18), '#e9e2d6', { r: .5 });
    k.mm(g, 'ppLeaves', k.vc(.6), function () {
      var a = [], r = rng(47);
      for (var i = 0; i < 16; i++) { var yaw = i * 2.3 + r() * .3, y = .5 + r() * .7; a.push(P.tube([0, .4, 0], [Math.sin(yaw) * .2, y, Math.cos(yaw) * .2], .008, '#4a6a2a', 5)); a.push(leafPart(k, Math.sin(yaw) * .22, y, Math.cos(yaw) * .22, yaw, .3 + r() * .5, .26, .2, i % 2 ? '#2f6a2a' : '#245a22')); }
      return a;
    });
  };

  /* ---------- plamp 1x1: arc floor lamp with a small round table ---------- */
  M.plamp = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'plmMetal', k.mat('#2b2b2e', .35, .6), function () {
      return [P.cy(.16, .17, .05, -.25, 0, -.25, '#fff', 16), P.tube([-.25, .05, -.25], [-.2, 1.5, -.2], .016, '#fff', 8), P.tube([-.2, 1.5, -.2], [.05, 1.9, .05], .016, '#fff', 8), P.tube([.05, 1.9, .05], [.2, 1.75, .2], .016, '#fff', 8),
        P.cy(.22, .2, .02, .2, .55, .2, '#fff', 18), P.cy(.02, .02, .53, .2, .02, .2, '#fff', 8), P.cy(.14, .15, .02, .2, 0, .2, '#fff', 14)];
    });
    var sh = k.rc(g, .1, .2, .18, .2, 1.58, .2, '#fff', { mat: k.emis('#f4e6c4', '#ffd890', .7), seg: 16 }); sh.castShadow = false;
    k.mm(g, 'plmBooks', k.vc(.7), function () { return [P.box(.22, .04, .16, .2, .57, .2, '#2b3a55', [0, .3, 0]), P.box(.2, .035, .15, .2, .61, .2, '#7a2e2e', [0, -.1, 0])]; });
  };
  var KEYS = ['rtable2', 'rtable4', 'rbooth', 'rbar', 'rshelf', 'rpass', 'rhost', 'rplant',
    'palm', 'umbrella', 'lounger', 'kiosk', 'bgoal', 'volley', 'lifeguard', 'towel', 'sandcastle', 'rocks', 'kayak',
    'dtable6', 'cabinet', 'familywall', 'oldtv', 'radio', 'coatrack', 'kidtrophies',
    'tgoal', 'cones', 'ladder', 'mannequins', 'ballcart', 'tbench', 'tboard', 'sled', 'floodlight', 'wateresk',
    'treatbed', 'icetub', 'hydropool', 'massage', 'physiodesk', 'rehabbike', 'foamrack', 'skeleton', 'cryo',
    'execdesk', 'visitchair', 'leathersofa', 'glasstable', 'shelfwall', 'citywindow', 'watercooler', 'plant2', 'contractbox',
    'lockers', 'lbench', 'tactwall', 'showcase', 'bigcup', 'tunnel', 'photowall', 'shirtframe',
    'storefront', 'fountain', 'mbench', 'escalator', 'mkiosk', 'planter', 'directory',
    'showcar', 'salesdesk', 'carsign', 'tirerack', 'keybox',
    'dancefloor', 'djbooth', 'clubbar', 'vipbooth', 'speakers', 'truss',
    'sdesk', 'blackboard', 'tdesk', 'slockers', 'ballbin', 'poster',
    'checkin', 'gateseats', 'departures', 'planewindow', 'luggage', 'cafecart',
    'bstation', 'bchair', 'bwash', 'bshelf', 'bdesk', 'bposter', 'bpole', 'bsofa',
    'crack', 'mannequin', 'suitwall', 'tpodium', 'fitting', 'mtable', 'tcounter', 'shoeshelf',
    'spabed', 'sauna', 'plunge', 'spalounger', 'towelshelf', 'spadesk', 'bamboo',
    'parm', 'pcouch', 'pdesk', 'pbooks', 'ptable', 'prug', 'pplant', 'plamp'];
  var SIZES = {
    rtable2: [1, 2], rtable4: [2, 2], rbooth: [2, 2], rbar: [3, 1], rshelf: [3, 1], rpass: [3, 1], rhost: [1, 1], rplant: [1, 1],
    palm: [1, 1], umbrella: [2, 2], lounger: [1, 2], kiosk: [2, 2], bgoal: [3, 1], volley: [3, 1], lifeguard: [2, 2], towel: [1, 2],
    sandcastle: [1, 1], rocks: [2, 1], kayak: [1, 2],
    dtable6: [2, 3], cabinet: [2, 1], familywall: [2, 1], oldtv: [1, 1], radio: [1, 1], coatrack: [1, 1], kidtrophies: [1, 1],
    tgoal: [4, 1], cones: [2, 2], ladder: [1, 3], mannequins: [2, 1], ballcart: [1, 1], tbench: [3, 1], tboard: [1, 1], sled: [1, 2], floodlight: [1, 1], wateresk: [1, 1],
    treatbed: [1, 2], icetub: [1, 1], hydropool: [3, 2], massage: [1, 2], physiodesk: [2, 1], rehabbike: [1, 1], foamrack: [2, 1], skeleton: [1, 1], cryo: [1, 1],
    execdesk: [3, 1], visitchair: [1, 1], leathersofa: [2, 1], glasstable: [1, 1], shelfwall: [3, 1], citywindow: [3, 1], watercooler: [1, 1], plant2: [1, 1], contractbox: [1, 1],
    lockers: [3, 1], lbench: [3, 1], tactwall: [2, 1], showcase: [2, 1], bigcup: [1, 1], tunnel: [3, 1], photowall: [2, 1], shirtframe: [1, 1],
    storefront: [3, 1], fountain: [2, 2], mbench: [2, 1], escalator: [2, 3], mkiosk: [1, 1], planter: [1, 1], directory: [1, 1],
    showcar: [2, 3], salesdesk: [2, 1], carsign: [3, 1], tirerack: [1, 1], keybox: [1, 1],
    dancefloor: [4, 4], djbooth: [2, 1], clubbar: [3, 1], vipbooth: [2, 2], speakers: [1, 1], truss: [2, 1],
    sdesk: [1, 1], blackboard: [3, 1], tdesk: [2, 1], slockers: [2, 1], ballbin: [1, 1], poster: [1, 1],
    checkin: [3, 1], gateseats: [3, 1], departures: [2, 1], planewindow: [4, 1], luggage: [1, 1], cafecart: [2, 1],
    bstation: [1, 1], bchair: [1, 1], bwash: [2, 1], bshelf: [3, 1], bdesk: [2, 1], bposter: [1, 1], bpole: [1, 1], bsofa: [2, 1],
    crack: [2, 1], mannequin: [1, 1], suitwall: [3, 1], tpodium: [1, 1], fitting: [2, 2], mtable: [2, 1], tcounter: [2, 1], shoeshelf: [2, 1],
    spabed: [1, 2], sauna: [3, 2], plunge: [3, 2], spalounger: [1, 2], towelshelf: [2, 1], spadesk: [2, 1], bamboo: [1, 1],
    parm: [1, 1], pcouch: [1, 2], pdesk: [2, 1], pbooks: [2, 1], ptable: [1, 1], prug: [3, 2], pplant: [1, 1], plamp: [1, 1]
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

  // ek model paketleri: PlaceModels.extend({ key: [W, D] }, { key: function (k, g, W, D, o) {...} })
  // k: ortak model araçları (kit), g: THREE.Group; var olan anahtarlar değiştirilmez
  PlaceModels.extend = function (sizes, builders) {
    var n;
    for (n in (sizes || {})) { if (!Object.prototype.hasOwnProperty.call(SIZES, n)) { SIZES[n] = sizes[n]; if (KEYS.indexOf(n) < 0) KEYS.push(n); } }
    for (n in (builders || {})) { if (!Object.prototype.hasOwnProperty.call(M, n)) M[n] = builders[n]; }
  };
  if (typeof window !== 'undefined') window.PlaceModels = PlaceModels;
  if (typeof module !== 'undefined' && module.exports) module.exports = PlaceModels;
})();
