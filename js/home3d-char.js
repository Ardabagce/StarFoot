/* StarFoot – animated 3D player character for the 3D apartment (three.js r149, global THREE).
 *
 * HomeChar.make(look, opts, T) -> controller
 *   look: { skin, hair, style: 'short'|'buzz'|'side'|'long'|'curly'|'mohawk'|'bun'|'bald', bald, beard }
 *   opts: { shirt:'#hex', shirt2:'#hex' (trim/number), number:int, kid:bool, female:bool }
 *   T   : THREE namespace (defaults to window.THREE)
 * controller: { g, setPose(name), update(dt), dispose(), setSpeed(walkHz) , pose() }
 *   g: THREE.Group, origin = feet centre on the floor, character faces +z. ~1.8 m tall (kid ~1.48 m).
 *   Poses: idle walk sit lie run lift play cheer cook watch kick wave (0.22 s cross-fade between poses).
 *   sit : origin = floor point under the seat centre, seat top at y 0.45; pelvis rests on the seat,
 *         feet on the floor ~0.43 m in front (+z). The figure faces +z (away from the backrest).
 *   lie : origin = floor point under the mattress centre, mattress top at y 0.55; body lies along local z,
 *         head toward -z (head ~ z -0.8, feet ~ z +0.9), face up.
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
  var KEYS = ['rpx', 'rpy', 'rpz', 'rrx', 'rry', 'rrz', 'px', 'py', 'pz', 'sx', 'sy', 'sz', 'nx', 'ny', 'nz', 'hx', 'hy', 'hz', 'gtr', 'ball'];
  ['ax', 'ay', 'az', 'ex', 'wx', 'wz', 'lx', 'ly', 'lz', 'kx', 'fx'].forEach(function (k) { KEYS.push(k + '0', k + '1'); });

  function make(look, opts, T) {
    T = T || window.THREE;
    look = look || {}; opts = opts || {};
    var kid = !!opts.kid, K = opts.scale > 0.4 && opts.scale <= 1.2 ? +opts.scale : kid ? 0.82 : 1;
    var style = look.bald ? 'bald' : (look.style || 'short');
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
    var shirtC = opts.shirt || '#c8102e';
    var trimC = opts.shirt2 || (lum(shirtC) > 0.62 ? '#1c2233' : '#ffffff');
    if (Math.abs(lum(trimC) - lum(shirtC)) < 0.18) trimC = lum(shirtC) > 0.5 ? '#151a26' : '#ffffff';
    var num = opts.number == null ? '' : String(opts.number);
    var mSkin = MAT(skinC, 0.55);
    var mLip = MAT(mix(shade(skinC, 0.72), '#a0443c', 0.35), 0.5);
    var mHair = MAT(hairC, style === 'buzz' ? 0.95 : 0.62, { side: T.DoubleSide });
    var mBuzz = MAT(mix(hairC, skinC, 0.38), 0.95, { side: T.DoubleSide });
    var mBrow = MAT(look.bald && !look.beard ? shade(skinC, 0.55) : shade(hairC, 0.85), 0.8);
    var mEye = MAT('#f3efe9', 0.3), mIris = MAT('#2a1c14', 0.25);
    var mSleeve = MAT(shirtC, 0.85), mTrim = MAT(trimC, 0.85);
    var mShorts = MAT('#22252d', 0.85), mSock = MAT('#f1f1ee', 0.85);
    var mShoe = MAT(lum(shirtC) > 0.6 ? '#2b2f3a' : '#30343f', 0.55), mSole = MAT('#f7f7f4', 0.6);
    var shirtTex = ctex(512, 256, function (c, w, h) {
      c.fillStyle = shirtC; c.fillRect(0, 0, w, h);
      // subtle side panels + shoulder trim
      c.fillStyle = 'rgba(0,0,0,0.07)'; c.fillRect(w * 0.2, 0, w * 0.06, h); c.fillRect(w * 0.74, 0, w * 0.06, h);
      c.fillStyle = trimC; c.fillRect(0, 0, w, 10);
      if (num) {
        c.font = 'bold 92px Arial, Helvetica, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.lineWidth = 6; c.strokeStyle = 'rgba(0,0,0,0.25)'; c.strokeText(num, w / 2, 100);
        c.fillStyle = trimC; c.fillText(num, w / 2, 100);
      }
    });
    var mShirt = MAT('#ffffff', 0.85, { map: shirtTex });

    // ---------- rig ----------
    var g = new T.Group(); g.name = 'HomeChar';
    var body = G(g, 0, 0, 0); body.scale.setScalar(K);
    var root = G(body, 0, 0, 0);
    var pelvis = G(root, 0, 0.95, 0);
    var spine = G(pelvis, 0, 0.08, 0);
    var neck = G(spine, 0, 0.44, 0);
    var head = G(neck, 0, 0.066, 0);
    head.scale.setScalar(opts.head > 0.8 && opts.head < 1.5 ? +opts.head : kid ? 1.17 : 1.05);
    var sh = [], el = [], wr = [], hp = [], kn = [], an = [];
    var SHX = 0.178, SHY = 0.398, L1 = 0.29, L2 = 0.26;

    // torso (shirt) – lathe with the number painted on the back (u = 0.5)
    var TY0 = -0.14, TY1 = 0.468;
    var torsoGeo = lathe([[0, -0.14], [0.19, -0.14], [0.175, -0.09], [0.154, -0.02], [0.150, 0.06], [0.158, 0.15], [0.172, 0.23],
      [0.183, 0.30], [0.186, 0.355], [0.176, 0.40], [0.145, 0.436], [0.085, 0.458], [0, 0.468]], 16, TY0, TY1);
    M(torsoGeo, mShirt, spine, 0, 0, 0, 1, 1, 0.68);
    // collar
    var collar = M(new T.TorusGeometry(0.058, 0.014, 6, 16), mTrim, spine, 0, 0.45, 0.006, 1.1, 0.92, 1);
    collar.rotation.x = PI / 2 + 0.28;
    // shorts
    M(lathe([[0, -0.14], [0.09, -0.148], [0.152, -0.11], [0.162, -0.06], [0.152, 0.0], [0.125, 0.04], [0, 0.05]], 16), mShorts, pelvis, 0, 0, 0, 1, 1, 0.6);

    // arms
    var sleeveGeo = merge([[new T.SphereGeometry(0.06, 14, 8, 0, 2 * PI, 0, PI / 2), null], [new T.CylinderGeometry(0.06, 0.054, 0.17, 14, 1, true), mtx(0, -0.085, 0)]]);
    var upperGeo = new T.CapsuleGeometry(0.043, 0.2, 4, 10);
    var foreGeo = lathe([[0, 0.035], [0.034, 0.028], [0.042, -0.03], [0.040, -0.11], [0.030, -0.235], [0.026, -0.262], [0, -0.27]], 12);
    var handGeo = merge([
      [new T.SphereGeometry(1, 12, 8), mtx(0, -0.05, -0.002, 0, 0, 0, 0.019, 0.052, 0.04)],
      [new T.SphereGeometry(1, 8, 6), mtx(0, -0.032, 0.034, 0.5, 0, 0, 0.012, 0.03, 0.012)]]);
    SIDES.forEach(function (s, i) {
      var q = G(spine, s * SHX, SHY, -0.005); q.rotation.order = 'XZY';
      M(sleeveGeo, mSleeve, q, 0, 0, 0);
      M(upperGeo, mSkin, q, 0, -0.165, 0);
      var e = G(q, 0, -L1, 0);
      M(foreGeo, mSkin, e, 0, 0, 0);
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
      var q = G(pelvis, s * 0.078, -0.02, 0);
      M(thighGeo, mShorts, q, 0, -0.21, 0);
      var k = G(q, 0, -0.43, 0);
      M(shinGeo, mSkin, k, 0, 0, 0);
      M(sockGeo, mSock, k, 0, -0.36, 0);
      var a = G(k, 0, -0.42, 0);
      M(shoeGeo, mShoe, a, 0, -0.022, 0.045, 0.052, 0.046, 0.135);
      M(soleGeo, mSole, a, 0, -0.067, 0.046, 0.056, 1, 0.142);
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
        if (y < 0) f = 1 - 0.22 * Math.pow(-y / 0.112, 1.6);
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
      var bw = M(browGeo, mBrow, head, s * 0.038, HC + 0.042, 0.097); bw.rotation.z = -s * 0.12; bw.rotation.x = -0.15;
      eyes.push(ew, ir);
    });
    M(new T.SphereGeometry(0.019, 10, 8), mSkin, head, 0, HC - 0.012, 0.104, 0.78, 1.15, 0.95);
    var mouth = M(new T.BoxGeometry(0.038, 0.008, 0.012), mLip, head, 0, HC - 0.05, 0.094);
    mouth.rotation.x = -0.1;

    // hair
    function cap(r, theta, tilt, mat, sx, sy, sz) {
      var m = M(new T.SphereGeometry(r, 16, 10, 0, 2 * PI, 0, theta), mat, head, 0, HC, 0, sx || 0.9, sy || 1.08, sz || 1.02);
      m.rotation.x = tilt; return m;
    }
    if (style === 'short') cap(0.118, PI * 0.5, -0.6, mHair);
    else if (style === 'buzz') cap(0.1135, PI * 0.5, -0.58, mBuzz);
    else if (style === 'side') {
      cap(0.118, PI * 0.5, -0.6, mHair);
      var fr = M(new T.SphereGeometry(0.07, 12, 8), mHair, head, 0.025, HC + 0.088, 0.045, 1.25, 0.42, 0.95); fr.rotation.z = -0.32; fr.rotation.x = 0.25;
    } else if (style === 'long') {
      cap(0.12, PI * 0.54, -0.55, mHair);
      M(new T.SphereGeometry(1, 14, 10), mHair, head, 0, HC - 0.05, -0.058, 0.108, 0.17, 0.068);
    } else if (style === 'curly') {
      var parts = [[new T.SphereGeometry(0.122, 14, 10, 0, 2 * PI, 0, PI * 0.5), mtx(0, 0, 0, -0.58)]], ax = new T.Vector3(1, 0, 0);
      for (var ci = 0; ci < 40; ci++) { // fibonacci points over the cap -> small curls
        var yy = 1 - (ci + 0.5) / 40 * 1.15, rr = Math.sqrt(Math.max(0, 1 - yy * yy)), ph = ci * 2.39996;
        var d = new T.Vector3(rr * Math.cos(ph), yy, rr * Math.sin(ph)).applyAxisAngle(ax, -0.58);
        if (d.y < 0.02 && d.z > -0.3) continue;
        if (d.z > 0.5 && d.y < 0.62) continue;
        parts.push([new T.SphereGeometry(0.03, 7, 5), mtx(d.x * 0.122, d.y * 0.122, d.z * 0.122)]);
      }
      M(merge(parts), mHair, head, 0, HC, 0, 0.92, 1.06, 1.02);
    } else if (style === 'mohawk') {
      cap(0.1135, PI * 0.5, -0.58, mBuzz);
      var mh = M(new T.SphereGeometry(1, 12, 8), mHair, head, 0, HC + 0.1, -0.012, 0.028, 0.06, 0.125); mh.rotation.x = -0.25;
    } else if (style === 'bun') {
      cap(0.118, PI * 0.52, -0.58, mHair);
      M(new T.SphereGeometry(0.052, 12, 8), mHair, head, 0, HC + 0.098, -0.085);
    }
    if (look.beard) {
      var bg = merge([
        [new T.SphereGeometry(0.117, 16, 8, 0.15, PI - 0.3, PI * 0.6, PI * 0.33), null],
        [new T.BoxGeometry(0.06, 0.012, 0.014), mtx(0, -0.035 / 1.07, 0.103, -0.15)]]);
      M(bg, mHair, head, 0, HC, 0.002, 0.9, 1.07, 0.99);
    }

    // props: guitar (play) + football (kick)
    var guitar = G(spine, -0.03, 0.02, 0.17); guitar.rotation.set(0, 0, 0.42);
    var mWood = MAT('#b5763d', 0.5), mDark = MAT('#2a1b12', 0.6);
    M(merge([[new T.CylinderGeometry(0.125, 0.125, 0.075, 16), mtx(0, 0, 0, PI / 2)], [new T.CylinderGeometry(0.095, 0.095, 0.075, 16), mtx(0.13, 0, 0, PI / 2)]]), mWood, guitar, 0, 0, 0);
    M(merge([[new T.CylinderGeometry(0.034, 0.034, 0.004, 14), mtx(0.075, 0, 0.038, PI / 2)], [new T.BoxGeometry(0.40, 0.042, 0.022), mtx(0.38, 0, 0.026)],
      [new T.BoxGeometry(0.09, 0.058, 0.02), mtx(0.61, 0, 0.022, 0, 0, 0.1)], [new T.BoxGeometry(0.03, 0.08, 0.008), mtx(-0.06, 0, 0.04)]]), mDark, guitar, 0, 0, 0);
    guitar.visible = false;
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
        o.rpy = (0.53 - 0.93 * K) / K; o.rpz = 0;
        o.px = 0; o.sx = -0.08 + Math.sin(t * 1.5) * 0.01; o.nx = 0.08; o.hy = Math.sin(t * 0.27) * 0.25;
        SIDES.forEach(function (s, i) {
          o['lx' + i] = -PI / 2 + 0.08; o['kx' + i] = PI / 2 - 0.08 + (kid ? -0.25 : 0); o['fx' + i] = kid ? 0.3 : 0; o['lz' + i] = s * 0.04; o['ly' + i] = s * 0.06;
          ik(o, i, s * 0.1, -0.015, 0.23, s * 0.8, -0.2, -0.5);
          o['wx' + i] = 0.25;
        });
      },
      lie: function (o, t) {
        o.rrx = -PI / 2; o.rpy = 0.672 / K; o.rpz = (kid ? 0.74 : 0.9) / K;
        var br = Math.sin(t * 1.3);
        o.sx = br * 0.015; o.nx = 0.22; o.hy = Math.sin(t * 0.2) * 0.15;
        SIDES.forEach(function (s, i) {
          o['az' + i] = s * 0.16; o['ex' + i] = -0.12; o['ax' + i] = 0.02 + br * 0.01;
          o['lz' + i] = s * 0.04; o['fx' + i] = 0.35; o['ly' + i] = s * 0.12;
        });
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
        if (pose === 'lie' && Math.sin(time * 0.15) > 0.3) bl = 0.1; // dozing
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

  var HomeChar = { make: make };
  window.HomeChar = HomeChar;
})();
