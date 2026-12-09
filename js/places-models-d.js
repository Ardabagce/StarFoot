/* StarFoot – model pack D for visitable places (sport & adventure): karting track, boxing gym, tennis club, bowling alley.
 * Registered through PlaceModels.extend (js/places-models.js).
 * Same conventions as PlaceModels: origin = centre of the W x D footprint on the floor (y=0), local +z is the FRONT.
 * userData: seats [[x, z, face, h?]], seatH, lieH (see places-models.js header).
 * All keys (models, cached geometries, textures, materials) start with 'd_' so they never clash with other packs.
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
  function panel(k, g, key, tex, w, h, d, x, y, z, extra) {
    var ex = { roughness: .7 }, n;
    if (extra) for (n in extra) ex[n] = extra[n];
    return k.B(g, w, h, d, x, y, z, '#fff', { mat: k.texMat('d_' + key + 'M', tex, ex), sharp: true });
  }
  function screen(k, g, key, tex, w, h, d, x, y, z, ei) {
    var m = panel(k, g, key, tex, w, h, d, x, y, z, { emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: ei || .85, roughness: .35 });
    m.castShadow = false; return m;
  }
  // tabela yazısı: oyuncunun diline çevrilir; çeviri sığmazsa yazı küçülür
  function tr(s) { try { return typeof I18N !== 'undefined' && I18N.t ? I18N.t(String(s)) : s; } catch (e) { return s; } }
  function txt(c, s, x, y, size, col, weight, align) {
    s = tr(s); var f = function (z) { c.font = (weight || '800') + ' ' + z + 'px Barlow, Arial, sans-serif'; };
    c.fillStyle = col; f(size);
    var mw = c.canvas.width * .94, w = c.measureText(s).width; if (w > mw && (align || 'center') === 'center') f(Math.max(8, Math.floor(size * mw / w)));
    c.textAlign = align || 'center'; c.textBaseline = 'middle'; c.fillText(s, x, y);
  }
  function noise(c, w, h, n, a, b, op, sz) {
    for (var i = 0; i < n; i++) { c.fillStyle = 'rgba(' + (Math.random() < .5 ? a : b) + ',' + (Math.random() * op).toFixed(3) + ')'; c.fillRect(Math.random() * w, Math.random() * h, sz, sz); }
  }
  function flat(k, g, w, d, x, y, z, mat) {
    var m = new k.T.Mesh(new k.T.PlaneGeometry(w, d), mat);
    m.rotation.x = -PI / 2; m.position.set(x, y, z); m.receiveShadow = true; m.castShadow = false; g.add(m); return m;
  }
  function checker(c, x, y, w, h, n, m, a, b) {
    var sw = w / n, sh = h / m;
    for (var i = 0; i < n; i++) for (var j = 0; j < m; j++) { c.fillStyle = (i + j) % 2 ? a : b; c.fillRect(x + i * sw, y + j * sh, sw + .5, sh + .5); }
  }
  /* small leafy tree / pine as merged parts */
  function treeParts(P, a, x, z, s, pine, r) {
    var t = .7 + r() * .3;
    a.push(P.cy(.07 * s, .1 * s, 1.1 * s, x, 0, z, '#6b4a32', 7));
    if (pine) {
      for (var i = 0; i < 3; i++) a.push(P.cy(0, (.85 - i * .2) * s, 1.1 * s, x, (.9 + i * .65) * s, z, i % 2 ? '#2f5a3a' : '#2a4f34', 8));
    } else {
      var gr = ['#3f7a36', '#4a8a3e', '#356b30'];
      a.push(P.sp(.75 * s * t + .2, x, 1.75 * s, z, gr[0], 9));
      a.push(P.sp(.55 * s, x + .4 * s, 1.55 * s, z + .2 * s, gr[1], 8));
      a.push(P.sp(.5 * s, x - .35 * s, 1.95 * s, z - .2 * s, gr[2], 8));
    }
  }
  /* round bistro chair (merged into a): seat top .46, sitter faces `face` */
  function chairParts(P, a, x, z, face, col) {
    var s = Math.sin(face), c = Math.cos(face);
    function at(dx, dz) { return [x + dx * c + dz * s, z - dx * s + dz * c]; }
    legs4(.17, .17, function (dx, dz) { var p = at(dx, dz); a.push(P.cy(.016, .016, .42, p[0], 0, p[1], '#2b2d31', 6)); });
    a.push(P.cy(.22, .22, .05, x, .42, z, col, 14));
    var b = at(0, -.2); a.push(P.box(.42, .36, .04, b[0], .47, b[1], col, [0, face, 0]));
  }

  /* ---------- shared grass tile: 192 px = 4 m (48 px / m) ---------- */
  var PPM = 48;
  function grassCanvas(k) {
    var t = k.ctex('d_grassTile', 192, 192, function (c, w, h) {
      for (var i = 0; i < 4; i++) { c.fillStyle = i % 2 ? '#4a9440' : '#52a046'; c.fillRect(0, i * h / 4, w, h / 4); }
      noise(c, w, h, 3200, '25,70,20', '170,225,130', .13, 2);
    });
    return t.image;
  }
  function grassTex(k, key, rx, ry) {
    var img = grassCanvas(k);
    return k.ctex(key, 192, 192, function (c) { c.drawImage(img, 0, 0); }, rx, ry);
  }
  /* outdoor cover: grass far around (tile phase aligned with the area), painted area, raised back field hiding the engine's sea,
     fence + tree line + distant houses behind (low z) and to the left (low x). paint(c, m) draws in metres * m. */
  function cover(k, g, W, D, key, paint, back) {
    var T = k.T, P = k.P;
    var ex = 4 * Math.ceil((W + 80) / 4), x0 = -W / 2 - 40, ez = 48;
    var gm = k.texMat('d_grO' + ex, grassTex(k, 'd_grOT' + ex, ex / 4, ez / 4), { roughness: .95 });
    flat(k, g, ex, ez, x0 + ex / 2, .012, -D / 2 + ez / 2, gm);
    var bm = k.texMat('d_grB' + ex, grassTex(k, 'd_grBT' + ex, ex / 4, 15), { roughness: .95 });
    flat(k, g, ex, 60, x0 + ex / 2, .07, -D / 2 - 30, bm);
    var img = grassCanvas(k);
    var t = k.ctex('d_area' + key, W * PPM, D * PPM, function (c, w, h) {
      var pt = c.createPattern(img, 'repeat'); c.fillStyle = pt; c.fillRect(0, 0, w, h);
      paint(c, PPM);
    });
    flat(k, g, W, D, 0, .02, 0, k.texMat('d_areaM' + key, t, { roughness: .85 }));
    // fence (green windscreen for tennis, chain link for karting) at the back and on the left
    var fz = -D / 2 - .3, fx = -W / 2 - .3, fh = back.fh || 2.2;
    var fm = k.tmat('d_fence' + key, function () { return new T.MeshStandardMaterial({ color: back.fc || '#2c4a36', transparent: true, opacity: back.fo || .55, roughness: .9, side: T.DoubleSide, depthWrite: false }); });
    var f1 = new T.Mesh(new T.PlaneGeometry(W + 8, fh), fm); f1.position.set(2, fh / 2, fz); f1.renderOrder = 2; g.add(f1);
    var f2 = new T.Mesh(new T.PlaneGeometry(D + 8, fh), fm); f2.rotation.y = PI / 2; f2.position.set(fx, fh / 2, 2); f2.renderOrder = 2; g.add(f2);
    k.mm(g, 'd_fPost' + key, k.mat('#3a3f46', .45, .5), function () {
      var a = [], x, z;
      for (x = -W / 2 - .3; x <= W / 2 + 6; x += 2.5) a.push(P.cy(.035, .035, fh + .05, x, 0, fz, '#fff', 6));
      for (z = -D / 2 + 2.2; z <= D / 2 + 6; z += 2.5) a.push(P.cy(.035, .035, fh + .05, fx, 0, z, '#fff', 6));
      a.push(P.tube([-W / 2 - .3, fh, fz], [W / 2 + 6, fh, fz], .03, '#fff', 6)); a.push(P.tube([fx, fh, fz], [fx, fh, D / 2 + 6], .03, '#fff', 6));
      return a;
    }).castShadow = false;
    // tree line and distant houses
    k.mm(g, 'd_trees' + key, k.vc(.9), function () {
      var a = [], r = rng(back.seed || 5), x, z;
      for (x = -W / 2 - 4; x < W / 2 + 14; x += 1.6 + r() * 1.4) treeParts(P, a, x, fz - 1.6 - r() * 2.2, 1.1 + r() * .5, r() < .35, r);
      for (z = -D / 2 + 1; z < D / 2 + 10; z += 1.7 + r() * 1.5) treeParts(P, a, fx - 1.6 - r() * 2, z, 1.1 + r() * .5, r() < .35, r);
      return a;
    }).castShadow = false;
    k.mm(g, 'd_town' + key, k.vc(.8), function () {
      var a = [], r = rng((back.seed || 5) + 9), cols = ['#e9dfcf', '#d8c3a5', '#c9d3dc', '#efe6d6', '#d9b9a0'], roofs = ['#b5543c', '#8a4a3a', '#5a6470'];
      for (var x = -W / 2 - 10; x < W / 2 + 18; x += 3 + r() * 2.5) {
        var w = 2.2 + r() * 2, h = 2.5 + r() * 4, z = fz - 9 - r() * 6;
        a.push(P.box(w, h, 2.4, x, 0, z, cols[Math.floor(r() * cols.length)]));
        a.push(P.box(w + .2, .25, 2.6, x, h, z, roofs[Math.floor(r() * roofs.length)]));
      }
      return a;
    }).castShadow = false;
  }

  /* ---------- kart (local: driver faces +z, seat at z -.22) ---------- */
  function kartGeo(k, col) {
    var P = k.P;
    return k.merge('d_kartG' + col, function () {
      var a = [], dk = '#24262b', sil = '#b8bec6', blk = '#141518';
      // chassis tubes + floor pan
      a.push(P.tube([-.26, .1, -.78], [-.26, .1, .62], .018, sil, 6)); a.push(P.tube([.26, .1, -.78], [.26, .1, .62], .018, sil, 6));
      a.push(P.tube([-.26, .1, .62], [.26, .1, .62], .018, sil, 6)); a.push(P.tube([-.26, .1, -.78], [.26, .1, -.78], .018, sil, 6));
      a.push(P.box(.5, .015, 1.3, 0, .075, -.08, dk));
      a.push(P.tube([-.47, .14, -.6], [.47, .14, -.6], .022, sil, 8)); a.push(P.tube([-.44, .12, .55], [.44, .12, .55], .016, sil, 8));
      // wheels: rear wider
      [-1, 1].forEach(function (s) {
        a.push(P.cy(.14, .14, .2, s * .42, .14, -.6, blk, 16, [0, 0, PI / 2]));
        a.push(P.cy(.085, .085, .205, s * .42, .14, -.6, sil, 12, [0, 0, PI / 2]));
        a.push(P.cy(.12, .12, .14, s * .42, .12, .55, blk, 16, [0, 0, PI / 2]));
        a.push(P.cy(.07, .07, .145, s * .42, .12, .55, sil, 12, [0, 0, PI / 2]));
      });
      // bodywork in the team colour
      a.push(P.rb(.92, .14, .26, .05, 0, .05, .83, col));
      a.push(P.rb(.5, .34, .06, .03, 0, .1, .66, col, [-.45, 0, 0]));
      [-1, 1].forEach(function (s) { a.push(P.rb(.16, .15, .62, .05, s * .42, .06, -.03, col)); });
      a.push(P.tube([-.48, .17, -.86], [.48, .17, -.86], .03, blk, 8)); a.push(P.box(.7, .1, .06, 0, .1, -.86, blk));
      a.push(P.box(.2, .15, .012, 0, .24, .73, '#f4f4f2', [-.45, 0, 0]));
      // bucket seat
      a.push(P.rb(.38, .06, .34, .03, 0, .16, -.22, blk));
      a.push(P.rb(.4, .4, .06, .03, 0, .2, -.42, blk, [-.32, 0, 0]));
      a.push(P.rb(.06, .18, .32, .02, -.2, .18, -.24, blk)); a.push(P.rb(.06, .18, .32, .02, .2, .18, -.24, blk));
      // steering column + wheel
      a.push(P.tube([0, .14, .5], [0, .44, .26], .016, dk, 6));
      a.push(P.tor(.12, .016, 0, .46, .24, blk, [-.95, 0, 0], PI * 2, 14));
      // engine (right side, behind the seat) + exhaust
      a.push(P.box(.2, .2, .22, .33, .12, -.45, '#8c939b')); a.push(P.box(.16, .08, .16, .33, .32, -.45, '#5a6068'));
      a.push(P.tube([.42, .22, -.45], [.5, .22, -.75], .03, '#6a6f76', 8));
      return a;
    });
  }
  function addKart(k, g, x, z, ry, col) {
    var m = k.add(g, kartGeo(k, col), '#fff', { mat: k.vc(.45, 0) }, x, 0, z);
    m.rotation.y = ry || 0; return m;
  }

  var SIZES = {
    d_kground: [24, 17], d_kgstand: [6, 2], d_ktiming: [2, 1], d_kpit: [5, 2], d_kstand: [2, 1], d_kart: [1, 2], d_kgrid: [3, 2],
    d_tires: [3, 1], d_tstack: [1, 1], d_kpodium: [3, 2], d_kpost: [1, 1], d_kiosk: [3, 2], d_ptable: [2, 2],
    d_tground: [22, 16], d_tcourt: [15, 8], d_tnet: [1, 8], d_tnet6: [1, 6], d_tmachine: [1, 1], d_tumpire: [1, 1], d_tbench: [2, 1],
    d_tclub: [6, 2], d_tballs: [1, 1], d_hedge: [3, 1], d_tscore: [1, 1], d_twall: [4, 1],
    d_ring: [5, 5], d_bagrow: [4, 1], d_speed: [1, 1], d_timer: [1, 1], d_bposter: [2, 1], d_ropes: [1, 1], d_jmat: [2, 2], d_glove: [2, 1],
    d_bar: [3, 1], d_pshelf: [3, 1],
    d_lanes: [4, 7], d_bseat: [4, 2], d_brack: [2, 1], d_shoes: [3, 2], d_bback: [3, 1], d_claw: [1, 1]
  };
  var M = {};

  /* ======================= KARTING ======================= */
  /* d_kground 24x17: walkable ground of the karting track. Track (rounded rectangle, 3 m wide, red/white kerbs) is painted:
     front straight centre y=12.5 (x 3.5..18.5), right side x=18.5, back straight y=4.5, left side x=3.5, corner radius 2.4;
     paddock strip at the back (y 0..2.7), paved front walkway (y > 14.4), paved café terrace on the right (x > 20.3). */
  M.d_kground = function (k, g, W, D) {
    cover(k, g, W, D, 'kart', function (c, m) {
      var i, j;
      // paddock, front walk, terrace
      c.fillStyle = '#9da1a6'; c.fillRect(0, 0, W * m, 2.7 * m);
      c.strokeStyle = 'rgba(0,0,0,.12)'; c.lineWidth = 1.5; for (i = 0; i <= W; i += 3) { c.beginPath(); c.moveTo(i * m, 0); c.lineTo(i * m, 2.7 * m); c.stroke(); }
      noise(c, W * m, 2.7 * m, 1400, '60,60,60', '240,240,240', .1, 2);
      c.fillStyle = '#cfc7b8'; c.fillRect(0, 14.6 * m, W * m, 3 * m); c.fillRect(20.4 * m, 2.7 * m, 4 * m, 12 * m);
      c.strokeStyle = 'rgba(90,80,60,.22)'; c.lineWidth = 1;
      for (i = 0; i <= W * 2; i++) { c.beginPath(); c.moveTo(i * m / 2, 14.6 * m); c.lineTo(i * m / 2, D * m); c.stroke(); }
      for (j = 14.6; j <= D; j += .5) { c.beginPath(); c.moveTo(0, j * m); c.lineTo(W * m, j * m); c.stroke(); }
      for (j = 2.7; j <= 14.6; j += .5) { c.beginPath(); c.moveTo(20.4 * m, j * m); c.lineTo(W * m, j * m); c.stroke(); }
      for (i = 20.4; i <= W; i += .5) { c.beginPath(); c.moveTo(i * m, 2.7 * m); c.lineTo(i * m, 14.6 * m); c.stroke(); }
      // track
      function path() {
        var x0 = 3.5 * m, x1 = 18.5 * m, y0 = 4.5 * m, y1 = 12.5 * m, r = 2.4 * m;
        c.beginPath(); c.moveTo(11 * m, y1);
        c.arcTo(x1, y1, x1, y0, r); c.arcTo(x1, y0, x0, y0, r); c.arcTo(x0, y0, x0, y1, r); c.arcTo(x0, y1, x1, y1, r); c.closePath();
      }
      c.lineJoin = 'round';
      path(); c.strokeStyle = '#c8322b'; c.lineWidth = 3.55 * m; c.stroke();
      c.setLineDash([.6 * m, .6 * m]); path(); c.strokeStyle = '#f4f4f2'; c.stroke(); c.setLineDash([]);
      path(); c.strokeStyle = '#f4f4f2'; c.lineWidth = 3.12 * m; c.stroke();
      path(); c.strokeStyle = '#3d4046'; c.lineWidth = 2.98 * m; c.stroke();
      // asphalt grain + rubber racing line
      path(); c.strokeStyle = 'rgba(15,15,18,.13)'; c.lineWidth = .9 * m; c.stroke();
      noise(c, W * m, D * m, 2600, '20,20,22', '120,120,125', .05, 2);
      // start / finish line
      checker(c, 14.2 * m, 11 * m, .6 * m, 3 * m, 2, 10, '#f4f4f2', '#141518');
      // grid boxes (three karts side by side at x 6..8)
      c.strokeStyle = '#f4f4f2'; c.lineWidth = .08 * m;
      [11.5, 12.5, 13.5].forEach(function (y) { c.beginPath(); c.moveTo(8.3 * m, (y - .42) * m); c.lineTo(8.5 * m, (y - .42) * m); c.lineTo(8.5 * m, (y + .42) * m); c.lineTo(8.3 * m, (y + .42) * m); c.stroke(); });
      txt(c, 'START', 10.6 * m, 12.5 * m, .7 * m, 'rgba(244,244,242,.85)', '800');
      // skid marks in the corners
      c.strokeStyle = 'rgba(10,10,12,.28)'; c.lineWidth = .08 * m;
      for (i = 0; i < 9; i++) { c.beginPath(); c.arc(16.1 * m, 10.1 * m, (1.4 + i * .12) * m, .1, 1.3); c.stroke(); c.beginPath(); c.arc(5.9 * m, 6.9 * m, (1.3 + i * .13) * m, PI + .2, PI + 1.4); c.stroke(); }
    }, { seed: 7, fc: '#3a4148', fo: .35, fh: 2.0 });
  };

  /* d_kgstand 6x2: covered grandstand, three tiers rising to -z, merged crowd, roof with a sign */
  M.d_kgstand = function (k, g, W, D) {
    var P = k.P, T = k.T;
    k.mm(g, 'd_gsTiers', k.vc(.75, .1), function () {
      var a = [];
      for (var i = 0; i < 3; i++) {
        a.push(P.box(5.9, .35 + i * .38, .6, 0, 0, .55 - i * .6, i % 2 ? '#8a9097' : '#9aa0a7'));
        for (var s = 0; s < 10; s++) a.push(P.rb(.42, .3, .07, .03, -2.6 + s * .58, .35 + i * .38, .32 - i * .6, s % 2 ? '#c8322b' : '#2a3f66'));
      }
      a.push(P.box(5.9, .05, .05, 0, .95, .86, '#c0c4ca'));
      for (var p = 0; p < 7; p++) a.push(P.box(.04, .95, .04, -2.9 + p * .97, 0, .86, '#c0c4ca'));
      return a;
    });
    k.mm(g, 'd_gsCrowd', k.vc(.85), function () {
      var a = [], r = rng(31), shirts = ['#c8322b', '#f4f4f2', '#2a3f66', '#e8b83a', '#2fae6b', '#141518', '#e86a8a', '#5fb8c9'], skins = ['#f1c8a4', '#e0ac7e', '#c68b5e', '#9a6440', '#6e4428'];
      for (var t = 0; t < 3; t++) for (var i = 0; i < 10; i++) {
        if (r() < .3) continue;
        var x = -2.6 + i * .58, y = .35 + t * .38, z = .45 - t * .6, up = r() < .25 ? .14 : 0;
        a.push(P.rb(.3, .42 + up, .22, .06, x, y + .02, z, shirts[Math.floor(r() * shirts.length)]));
        a.push(P.sp(.1, x, y + .58 + up, z, skins[Math.floor(r() * skins.length)], 7));
        if (up) { a.push(P.box(.05, .3, .05, x - .14, y + .5, z, skins[0])); a.push(P.box(.05, .3, .05, x + .14, y + .5, z, skins[0])); }
      }
      return a;
    });
    k.mm(g, 'd_gsRoofP', k.mat('#3a3f46', .45, .5), function () { return [P.box(.1, 3.0, .1, -2.85, 0, -.9), P.box(.1, 3.0, .1, 2.85, 0, -.9), P.box(.1, 3.0, .1, 0, 0, -.9), P.box(5.9, .12, .1, 0, 2.95, -.9), P.tube([-2.85, 2.6, -.9], [-2.85, 2.95, .2], .04, '#fff', 6), P.tube([2.85, 2.6, -.9], [2.85, 2.95, .2], .04, '#fff', 6)]; });
    var rm = k.dbl('#d9dde2', .6);
    var roof = new T.Mesh(new T.PlaneGeometry(6.1, 1.9), rm); roof.rotation.x = -PI / 2 + .12; roof.position.set(0, 3.0, -.05); roof.castShadow = true; g.add(roof);
    var t = k.ctex('d_gsSign', 512, 64, function (c, w, h) { c.fillStyle = '#c8322b'; c.fillRect(0, 0, w, h); checker(c, 0, 0, 40, h, 2, 4, '#141518', '#f4f4f2'); checker(c, w - 40, 0, 40, h, 2, 4, '#141518', '#f4f4f2'); txt(c, 'KARTİNG PİSTİ · TRİBÜN', w / 2, h / 2 + 2, 36, '#ffffff'); });
    panel(k, g, 'gsSign', t, 5.6, .55, .05, 0, 2.95, .85);
  };

  /* d_ktiming 2x1: timing tower with a lit lap-time board */
  M.d_ktiming = function (k, g) {
    var P = k.P;
    var t = k.ctex('d_tmTex', 256, 320, function (c, w, h) {
      c.fillStyle = '#07090e'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#c8322b'; c.fillRect(0, 0, w, 44); txt(c, 'TUR ZAMANLARI', w / 2, 24, 26, '#ffffff');
      var rows = [['1', '#7', '0:41.902'], ['2', '#12', '0:42.315'], ['3', '#3', '0:42.770'], ['4', '#21', '0:43.104'], ['5', '#9', '0:43.880'], ['6', '#15', '0:44.512']];
      rows.forEach(function (r, i) {
        var y = 70 + i * 40;
        txt(c, r[0], 24, y, 26, i === 0 ? '#f2d24b' : '#e9edf2', '800'); txt(c, r[1], 80, y, 26, '#7fd3e6', '800'); txt(c, r[2], 182, y, 28, i === 0 ? '#f2d24b' : '#5ff08a', '700');
      });
    });
    k.mm(g, 'd_tmLegs', k.mat('#2b2d31', .45, .5), function () { return [P.box(.1, 1.2, .1, -.55, 0, -.15), P.box(.1, 1.2, .1, .55, 0, -.15), P.box(1.6, .06, .5, 0, 0, -.15), P.rb(1.42, 1.86, .16, .03, 0, 1.15, -.15), P.box(1.5, .12, .3, 0, 3.0, -.15)]; });
    screen(k, g, 'tmP', t, 1.26, 1.58, .02, 0, 1.29, -.06, .95);
    k.mm(g, 'd_tmLamp', k.emis('#3a0a0a', '#ff3a2a', 1.4), function () { return [P.sp(.07, -.4, 3.2, -.15, '#fff', 8), P.sp(.07, 0, 3.2, -.15, '#fff', 8)]; }).castShadow = false;
    k.mm(g, 'd_tmLampG', k.emis('#0a3a12', '#3aff6a', 1.4), function () { return [P.sp(.07, .4, 3.2, -.15, '#fff', 8)]; }).castShadow = false;
  };

  /* d_kpit 5x2: open pit garage: back wall with tool board, workbench, tyre stacks, a kart inside, fuel cans, sign */
  M.d_kpit = function (k, g) {
    var P = k.P;
    k.mm(g, 'd_ptShell', k.vc(.8), function () {
      return [P.box(5, 2.7, .12, 0, 0, -.94, '#e9ebee'), P.box(.12, 2.7, 1.9, -2.44, 0, -.05, '#e9ebee'), P.box(.12, 2.7, 1.9, 2.44, 0, -.05, '#e9ebee'),
        P.box(5.1, .14, 2.0, 0, 2.7, -.05, '#c8322b'), P.box(5.1, .3, .06, 0, 2.4, .93, '#c8322b'), P.box(4.8, .02, 1.85, 0, 0, -.04, '#8e9399')];
    });
    var t = k.ctex('d_ptBoard', 512, 192, function (c, w, h) {
      c.fillStyle = '#d6d9dd'; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(0,0,0,.25)'; for (var y = 8; y < h; y += 14) for (var x = 8; x < w; x += 14) c.fillRect(x, y, 2, 2);
      c.strokeStyle = '#2b2d31'; c.lineWidth = 6; c.lineCap = 'round';
      for (var i = 0; i < 9; i++) { var x0 = 40 + i * 50; c.beginPath(); c.moveTo(x0, 40); c.lineTo(x0 + (i % 3 - 1) * 6, 40 + 50 + (i % 4) * 12); c.stroke(); c.beginPath(); c.arc(x0, 36, 9, 0, PI * 2); c.stroke(); }
      c.fillStyle = '#c8322b'; c.fillRect(30, 140, 180, 30); c.fillStyle = '#2e6fd0'; c.fillRect(260, 140, 200, 30);
    });
    panel(k, g, 'ptBoard', t, 2.6, .95, .02, -.9, 1.15, -.86);
    var sg = k.ctex('d_ptSign', 256, 64, function (c, w, h) { c.fillStyle = '#141518'; c.fillRect(0, 0, w, h); txt(c, 'PİT · SERVİS', w / 2, h / 2 + 2, 34, '#f4f4f2'); });
    panel(k, g, 'ptSign', sg, 2.2, .26, .02, 0, 2.42, .97);
    k.mm(g, 'd_ptBench', k.vc(.6, .3), function () {
      var a = [P.box(2.0, .08, .55, -.9, .82, -.6, '#6b4a32'), P.box(.06, .82, .5, -1.85, 0, -.6, '#2b2d31'), P.box(.06, .82, .5, .05, 0, -.6, '#2b2d31'), P.box(1.9, .5, .45, -.9, .1, -.6, '#c8322b')];
      for (var i = 0; i < 4; i++) a.push(P.box(.42, .02, .4, -1.7 + i * .46, .3 + (i % 2) * .15, -.38, '#9aa0a7'));
      a.push(P.box(.3, .2, .2, -1.4, .9, -.62, '#2e6fd0')); a.push(P.box(.2, .26, .14, -.5, .9, -.62, '#e8b83a'));
      // fuel cans
      a.push(P.rb(.26, .36, .16, .03, 2.0, 0, -.6, '#c8322b')); a.push(P.rb(.26, .36, .16, .03, 2.0, 0, -.35, '#c8322b'));
      return a;
    });
    k.mm(g, 'd_ptTyres', k.vc(.85), function () {
      var a = [];
      [[1.85, .3], [1.45, -.6], [1.85, -.2]].forEach(function (p, j) { for (var i = 0; i < 4 - j; i++) a.push(P.tor(.17, .075, p[0], .075 + i * .15, p[1], '#17181b', [PI / 2, 0, 0], PI * 2, 14)); });
      return a;
    });
    addKart(k, g, .6, .05, .35, '#2e6fd0');
  };

  /* d_kstand 2x1: kart on a work stand (front +z where the mechanic stands), rolling tool chest, spare wheels */
  M.d_kstand = function (k, g) {
    var P = k.P;
    k.mm(g, 'd_ksStand', k.mat('#c8322b', .5, .3), function () { return [P.box(.9, .05, .5, -.15, .3, -.1), P.box(.06, .3, .4, -.55, 0, -.1), P.box(.06, .3, .4, .25, 0, -.1), P.box(.9, .04, .06, -.15, 0, -.1)]; });
    var m = addKart(k, g, -.15, -.12, PI / 2, '#e8b83a'); m.position.y = .32;
    k.mm(g, 'd_ksChest', k.vc(.45, .3), function () {
      var a = [P.rb(.5, .9, .4, .03, .72, .06, -.15, '#c8322b')];
      for (var i = 0; i < 5; i++) a.push(P.box(.44, .012, .02, .72, .2 + i * .15, .06, '#c0c4ca'));
      [-1, 1].forEach(function (s) { a.push(P.cy(.04, .04, .04, .72 + s * .18, 0, -.15 + .14, '#141518', 8, [0, 0, PI / 2])); });
      a.push(P.box(.3, .04, .05, .62, .98, -.2, '#8c939b')); a.push(P.box(.22, .04, .04, .82, .98, -.1, '#2b2d31'));
      return a;
    });
    k.mm(g, 'd_ksTyres', k.mat('#17181b', .85), function () { return [P.tor(.12, .055, -.85, .055, .32, '#fff', [PI / 2, 0, 0], PI * 2, 14), P.tor(.12, .055, -.85, .16, .32, '#fff', [PI / 2, 0, 0], PI * 2, 14)]; });
  };

  /* d_kart 1x2: single kart (col), driver seat faces +z */
  M.d_kart = function (k, g, W, D, o) {
    addKart(k, g, 0, .05, 0, o.col || '#c8322b');
    g.userData.seats = [[0, -.17, 0]]; g.userData.seatH = .27;
  };
  /* d_kgrid 3x2: three karts side by side on the start grid */
  M.d_kgrid = function (k, g) {
    var cols = ['#2fae6b', '#c8322b', '#2e6fd0'];
    [-1, 0, 1].forEach(function (x, i) { addKart(k, g, x, .05, 0, cols[i]); });
    g.userData.seats = [[-1, -.17, 0], [0, -.17, 0], [1, -.17, 0]]; g.userData.seatH = .27;
  };
  /* d_tires 3x1: tyre barrier, painted red / white, strapped */
  M.d_tires = function (k, g, W, D, o) {
    var P = k.P;
    k.mm(g, 'd_trWall', k.vc(.85), function () {
      var a = [];
      for (var i = 0; i < 5; i++) for (var j = 0; j < 3; j++) {
        var x = -1.2 + i * .6, z = (j % 2) * .02;
        a.push(P.tor(.2, .085, x, .085 + j * .17, z, '#17181b', [PI / 2, 0, 0], PI * 2, 14));
        a.push(P.cy(.29, .29, .07, x, .05 + j * .17, z, (i + j) % 2 ? '#c8322b' : '#f4f4f2', 14));
      }
      [-.3, .3].forEach(function (z) { a.push(P.box(3.0, .07, .02, 0, .22, z, '#2a3f66')); a.push(P.box(3.0, .07, .02, 0, .4, z, '#2a3f66')); });
      return a;
    });
  };
  /* d_tstack 1x1: tall stack of tyres + cone */
  M.d_tstack = function (k, g) {
    var P = k.P;
    k.mm(g, 'd_tsStack', k.vc(.85), function () {
      var a = [];
      for (var j = 0; j < 4; j++) { a.push(P.tor(.2, .085, -.1, .085 + j * .17, -.1, '#17181b', [PI / 2, 0, 0], PI * 2, 14)); a.push(P.cy(.29, .29, .06, -.1, .055 + j * .17, -.1, j % 2 ? '#c8322b' : '#f4f4f2', 14)); }
      a.push(P.cy(.02, .14, .42, .3, 0, .3, '#ff7a1a', 10)); a.push(P.box(.3, .03, .3, .3, 0, .3, '#ff7a1a')); a.push(P.cy(.06, .1, .08, .3, .2, .3, '#f4f4f2', 10));
      return a;
    });
  };
  /* d_kpodium 3x2: winners' podium + trophies under a checkered arch (back half); flat checkered mat in front (winner stands at z +.5) */
  M.d_kpodium = function (k, g) {
    var P = k.P;
    var ct = k.ctex('d_kpMat', 128, 64, function (c, w, h) { checker(c, 0, 0, w, h, 8, 4, '#141518', '#f4f4f2'); });
    k.B(g, 2.8, .012, .9, 0, .016, .5, '#fff', { mat: k.texMat('d_kpMatM', ct, { roughness: .8 }), sharp: true }).castShadow = false;
    k.mm(g, 'd_kpSteps', k.vc(.6, .1), function () {
      return [P.rb(.8, .6, .7, .02, 0, 0, -.45, '#f4f4f2'), P.rb(.8, .42, .7, .02, -.82, 0, -.45, '#e9ebee'), P.rb(.8, .3, .7, .02, .82, 0, -.45, '#e9ebee'),
        P.box(.3, .3, .02, 0, .15, -.095, '#e8b83a'), P.box(.3, .22, .02, -.82, .1, -.095, '#b8bec6'), P.box(.3, .18, .02, .82, .06, -.095, '#c88a4a')];
    });
    var nt = k.ctex('d_kpNum', 192, 64, function (c, w, h) { c.fillStyle = 'rgba(0,0,0,0)'; c.clearRect(0, 0, w, h); txt(c, '2', 32, 34, 48, '#3a3d45'); txt(c, '1', 96, 34, 52, '#141518'); txt(c, '3', 160, 34, 48, '#3a3d45'); });
    var nm = k.tmat('d_kpNumM', function () { return new k.T.MeshStandardMaterial({ map: nt, transparent: true, roughness: .6 }); });
    var nmesh = new k.T.Mesh(new k.T.PlaneGeometry(2.4, .8), nm); nmesh.position.set(0, .18, -.085); g.add(nmesh);
    var cup = k.lathe('d_cup', [[0, 0], [.07, 0], [.07, .02], [.025, .04], [.02, .12], [.09, .16], [.11, .3], [.1, .32], [0, .2]], 14);
    k.mm(g, 'd_kpCups', k.vc(.25, .8), function () { return [P.geo(cup, 0, .6, -.45, '#e8b83a', null, [1.2, 1.2, 1.2]), P.geo(cup, -.82, .42, -.45, '#c9ced4'), P.geo(cup, .82, .3, -.45, '#c88a4a')]; });
    k.mm(g, 'd_kpArch', k.mat('#2b2d31', .4, .5), function () { return [P.box(.1, 2.6, .1, -1.4, 0, -.85), P.box(.1, 2.6, .1, 1.4, 0, -.85)]; });
    var bt = k.ctex('d_kpBan', 512, 96, function (c, w, h) { checker(c, 0, 0, w, 16, 32, 1, '#141518', '#f4f4f2'); checker(c, 0, h - 16, w, 16, 32, 1, '#f4f4f2', '#141518'); c.fillStyle = '#c8322b'; c.fillRect(0, 16, w, h - 32); txt(c, 'ŞAMPİYONLAR', w / 2, h / 2 + 2, 44, '#ffffff'); });
    panel(k, g, 'kpBan', bt, 2.9, .55, .04, 0, 2.2, -.85);
    // champagne bottles beside the podium
    k.mm(g, 'd_kpBottle', k.vc(.3, .2), function () { return [P.cy(.04, .04, .22, 1.3, 0, .1, '#1f4a2a', 10), P.cy(.015, .03, .1, 1.3, .22, .1, '#1f4a2a', 8), P.cy(.018, .018, .03, 1.3, .32, .1, '#e8b83a', 8)]; });
    g.userData.seats = [[0, .55, 0]];
  };
  /* d_kpost 1x1: marshal flag post with a waving checkered flag */
  M.d_kpost = function (k, g) {
    var P = k.P, T = k.T;
    k.mm(g, 'd_kpoBox', k.vc(.6, .2), function () { return [P.rb(.5, .7, .4, .03, 0, 0, -.1, '#ff7a1a'), P.box(.56, .05, .46, 0, .7, -.1, '#f4f4f2'), P.cy(.025, .025, 2.4, .3, 0, -.25, '#c0c4ca', 8)]; });
    var ft = k.ctex('d_kpoFlag', 128, 96, function (c, w, h) { checker(c, 0, 0, w, h, 8, 6, '#141518', '#f4f4f2'); });
    var geo = new T.PlaneGeometry(.8, .55, 6, 1), p = geo.attributes.position;
    for (var i = 0; i < p.count; i++) { var x = p.getX(i); p.setZ(i, Math.sin((x + .4) * 5) * .06); }
    geo.computeVertexNormals();
    var fl = new T.Mesh(geo, k.dbl('#ffffff', .8, ft)); fl.position.set(.7, 2.1, -.25); fl.castShadow = true; g.add(fl);
  };
  /* d_kiosk 3x2: snack kiosk (kind 'kart' red / 'tennis' green): building at the back, counter at the front, staff stands at z -.15 */
  M.d_kiosk = function (k, g, W, D, o) {
    var P = k.P, T = k.T, kd = o.kind === 'tennis' ? 'tennis' : 'kart', col = kd === 'tennis' ? '#2f7a4a' : '#c8322b', wall = kd === 'tennis' ? '#f4f1ea' : '#e9ebee';
    k.mm(g, 'd_kiBody' + kd, k.vc(.7, .05), function () {
      var a = [P.box(2.9, 2.5, .12, 0, 0, -.94, wall), P.box(.12, 2.5, 1.0, -1.44, 0, -.45, wall), P.box(.12, 2.5, 1.0, 1.44, 0, -.45, wall),
        P.box(2.76, 1.0, .4, 0, 0, .15, wall), P.box(2.9, .06, .5, 0, 1.0, .15, kd === 'tennis' ? '#a97c50' : '#d9dde2'), P.box(2.76, .2, .02, 0, .5, .36, col),
        P.box(1.1, .95, .22, -.8, 0, -.8, '#3a3f46'), P.box(1.1, .9, .22, -.8, .95, -.8, '#3a3f46'), P.box(1.2, .95, .22, .75, 0, -.8, '#d9dde2'), P.box(1.2, .04, .25, .75, .95, -.8, '#b9bec4')];
      // cups and drinks on the counter
      for (var i = 0; i < 4; i++) a.push(P.cy(.05, .04, .14, -.9 + i * .18, 1.06, .12, i % 2 ? '#f4f4f2' : col, 10));
      a.push(P.cy(.03, .03, .22, .6, 1.06, .15, '#e8b83a', 8)); a.push(P.cy(.03, .03, .22, .7, 1.06, .1, '#2e6fd0', 8)); a.push(P.cy(.03, .03, .22, .8, 1.06, .16, '#c8322b', 8));
      a.push(P.box(.28, .34, .24, 1.15, 1.06, .1, '#2b2d31')); a.push(P.box(.36, .3, .2, .55, .99, -.8, '#1d1f24')); a.push(P.cy(.05, .05, .08, .55, 1.0, -.66, '#f4f4f2', 8));
      return a;
    });
    var fr = k.mm(g, 'd_kiFridge', k.emis('#cfe8f5', '#bfe6ff', .55), function () { return [P.box(1.0, .8, .02, -.8, 1.0, -.685)]; }); fr.castShadow = false;
    k.mm(g, 'd_kiBottles', k.vc(.3), function () { var a = [], c = ['#c8322b', '#e8b83a', '#2fae6b', '#2e6fd0']; for (var j = 0; j < 3; j++) for (var i = 0; i < 6; i++) a.push(P.cy(.03, .03, .18, -1.15 + i * .14, 1.04 + j * .26, -.72, c[(i + j) % 4], 6)); return a; });
    var tx = k.ctex('d_kiAwn' + kd, 256, 32, function (c, w, h) { for (var i = 0; i < 16; i++) { c.fillStyle = i % 2 ? '#f4f4f2' : col; c.fillRect(i * w / 16, 0, w / 16 + 1, h); } });
    var aw = new T.Mesh(new T.PlaneGeometry(3.1, 1.0), k.dbl('#ffffff', .8, tx)); aw.rotation.x = -PI / 2 + .45; aw.position.set(0, 2.35, .45); aw.castShadow = true; g.add(aw);
    k.B(g, 3.0, .1, 1.1, 0, 2.5, -.45, col, { r: .6 });
    var sg = k.ctex('d_kiSign' + kd, 512, 96, function (c, w, h) { c.fillStyle = col; c.fillRect(0, 0, w, h); txt(c, kd === 'tennis' ? 'KULÜP BAR · İÇECEK' : 'PİST KAFE · İÇECEK', w / 2, h / 2 + 2, 44, '#ffffff'); });
    panel(k, g, 'kiSign' + kd, sg, 2.6, .45, .04, 0, 2.62, .12);
    var mt = k.ctex('d_kiMenu' + kd, 256, 160, function (c, w, h) { c.fillStyle = '#1d1f24'; c.fillRect(0, 0, w, h); txt(c, 'MENÜ', w / 2, 24, 26, '#f2d24b'); ['Limonata', 'Soğuk çay', 'Kahve', 'Tost', 'Meyve'].forEach(function (s, i) { txt(c, s, 22, 56 + i * 22, 18, '#f4f4f2', '600', 'left'); txt(c, '•', w - 30, 56 + i * 22, 18, '#f2d24b'); }); });
    screen(k, g, 'kiMenu' + kd, mt, .9, .56, .02, .75, 1.45, -.86, .5);
  };
  /* d_ptable 2x2: round terrace table with a parasol (col) and two chairs facing each other (sitters at x -/+ .62) */
  M.d_ptable = function (k, g, W, D, o) {
    var P = k.P, T = k.T, col = o.col || '#c8322b';
    k.mm(g, 'd_ptT', k.vc(.5, .2), function () {
      var a = [P.cy(.36, .36, .04, 0, .72, 0, '#f4f4f2', 20), P.cy(.03, .03, .72, 0, 0, 0, '#3a3f46', 8), P.cy(.22, .24, .03, 0, 0, 0, '#3a3f46', 14)];
      chairParts(P, a, -.62, 0, PI / 2, '#2b2d31'); chairParts(P, a, .62, 0, -PI / 2, '#2b2d31');
      a.push(P.cy(.035, .03, .13, -.1, .76, .08, '#f2c14e', 8)); a.push(P.cy(.035, .03, .13, .12, .76, -.06, '#e86a8a', 8));
      a.push(P.cy(.02, .02, 2.3, 0, .76, 0, '#e9ebee', 6));
      return a;
    });
    var tex = k.ctex('d_umb' + col, 256, 16, function (c, w, h) { for (var i = 0; i < 16; i++) { c.fillStyle = i % 2 ? '#f6f3ec' : col; c.fillRect(i * w / 16, 0, w / 16 + 1, h); } });
    var can = new T.Mesh(new T.CylinderGeometry(.03, 1.05, .36, 16, 1, true), k.dbl('#ffffff', .85, tex));
    can.position.set(0, 2.86, 0); can.castShadow = true; g.add(can);
    g.userData.seats = [[-.62, 0, PI / 2], [.62, 0, -PI / 2]]; g.userData.seatH = .46;
  };

  /* ======================= TENNIS ======================= */
  /* d_tground 22x16: grass, gravel paths and a wooden terrace (x 0..12, y 11..16); clay court painted at x 0..15, y 2..10
     (net at x 7.5) and a blue hard practice court at x 16..22, y 3..10 (net at y 6.5). */
  M.d_tground = function (k, g, W, D) {
    cover(k, g, W, D, 'tennis', function (c, m) {
      var i, j;
      // gravel paths
      c.fillStyle = '#d9cfb9'; c.fillRect(0, 10 * m, W * m, 1 * m); c.fillRect(15 * m, 0, 1 * m, 11 * m); c.fillRect(0, 0, W * m, 1.9 * m); c.fillRect(12 * m, 10 * m, 3 * m, 6 * m);
      noise(c, W * m, 11 * m, 2500, '120,100,70', '255,250,235', .14, 2);
      // terrace deck
      c.fillStyle = '#a97c50'; c.fillRect(0, 11 * m, 12 * m, 5 * m);
      for (j = 11; j < 16; j += .25) { c.fillStyle = 'rgba(0,0,0,' + (.05 + ((j * 4) % 3) * .03).toFixed(3) + ')'; c.fillRect(0, j * m, 12 * m, 1.5); }
      for (i = 0; i < 40; i++) { c.fillStyle = 'rgba(0,0,0,.08)'; c.fillRect(((i * 37) % 12) * m, (11 + ((i * 13) % 20) * .25) * m, 1.5, .25 * m); }
      // clay court
      c.fillStyle = '#c4643a'; c.fillRect(0, 2 * m, 15 * m, 8 * m);
      for (i = 0; i < 3000; i++) { c.fillStyle = 'rgba(' + (Math.random() < .5 ? '120,50,20' : '240,170,120') + ',' + (Math.random() * .16).toFixed(3) + ')'; c.fillRect(Math.random() * 15 * m, (2 + Math.random() * 8) * m, 2, 2); }
      c.strokeStyle = '#f4f1ea'; c.lineWidth = .07 * m;
      c.strokeRect(1.2 * m, 3 * m, 12.6 * m, 6 * m);
      c.beginPath(); c.moveTo(1.2 * m, 3.75 * m); c.lineTo(13.8 * m, 3.75 * m); c.moveTo(1.2 * m, 8.25 * m); c.lineTo(13.8 * m, 8.25 * m);
      c.moveTo(4.1 * m, 3.75 * m); c.lineTo(4.1 * m, 8.25 * m); c.moveTo(10.9 * m, 3.75 * m); c.lineTo(10.9 * m, 8.25 * m);
      c.moveTo(4.1 * m, 6 * m); c.lineTo(10.9 * m, 6 * m); c.moveTo(1.2 * m, 6 * m); c.lineTo(1.45 * m, 6 * m); c.moveTo(13.55 * m, 6 * m); c.lineTo(13.8 * m, 6 * m); c.stroke();
      // hard practice court
      c.fillStyle = '#3b6fb0'; c.fillRect(16 * m, 3 * m, 6 * m, 7 * m); c.fillStyle = '#2f8a5a'; c.fillRect(16 * m, 3 * m, 6 * m, .5 * m); c.fillRect(16 * m, 9.5 * m, 6 * m, .5 * m);
      c.fillStyle = '#4a82c4'; c.fillRect(16.6 * m, 3.5 * m, 4.8 * m, 6 * m);
      c.strokeStyle = '#f4f1ea'; c.strokeRect(16.6 * m, 3.5 * m, 4.8 * m, 6 * m);
      c.beginPath(); c.moveTo(16.6 * m, 5 * m); c.lineTo(21.4 * m, 5 * m); c.moveTo(16.6 * m, 8 * m); c.lineTo(21.4 * m, 8 * m); c.moveTo(19 * m, 5 * m); c.lineTo(19 * m, 8 * m); c.stroke();
      // flower beds along the terrace edge
      c.fillStyle = '#5a4030'; c.fillRect(12.15 * m, 11.15 * m, .7 * m, 3.7 * m); c.fillStyle = '#3f7a36'; for (i = 0; i < 26; i++) { c.beginPath(); c.arc((12.3 + (i % 3) * .2) * m, (11.3 + Math.floor(i / 3) * .42) * m, .12 * m, 0, PI * 2); c.fill(); }
      for (i = 0; i < 30; i++) { c.fillStyle = ['#e86a8a', '#f2d24b', '#f4f1ea', '#b56ad6'][i % 4]; c.beginPath(); c.arc((12.25 + ((i * 7) % 5) * .12) * m, (11.3 + i * .12) * m, .06 * m, 0, PI * 2); c.fill(); }
      // practice wall corner: paving in front of the wall
      c.fillStyle = '#d9cfb9'; c.fillRect(16 * m, 11.6 * m, 5 * m, 3.6 * m);
    }, { seed: 11, fc: '#24563a', fo: .82, fh: 2.6 });
  };
  /* d_tcourt 15x8: only the play spots (court is painted on the ground): baseline spots for a match */
  M.d_tcourt = function (k, g) {
    var P = k.P;
    k.mm(g, 'd_tcBalls', k.mat('#d8f03a', .6), function () { var a = [], r = rng(5); for (var i = 0; i < 7; i++) a.push(P.sp(.033, -7 + r() * 14, .033, -3.8 + r() * .5 + (i % 2) * 7.3, '#fff', 8)); return a; });
    g.userData.seats = [[5.4, .9, -PI / 2], [-5.4, -.9, PI / 2]];
  };
  /* net along local z (length D - .4): posts, mesh, white tape */
  function tnet(k, g, D, key) {
    var P = k.P, T = k.T, L = D - .4;
    var nt = k.ctex('d_netTex', 128, 32, function (c, w, h) { c.clearRect(0, 0, w, h); c.strokeStyle = 'rgba(20,22,26,.95)'; c.lineWidth = 1.4; for (var x = 0; x <= w; x += 4) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); } for (var y = 0; y <= h; y += 4) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); } }, L * 6, 6);
    var nm = k.tmat('d_netM' + key, function () { var t = nt.clone(); t.needsUpdate = true; t.repeat.set(L * 6, 6); return new T.MeshStandardMaterial({ map: t, transparent: true, alphaTest: .3, side: T.DoubleSide, roughness: .9 }); });
    var net = new T.Mesh(new T.PlaneGeometry(L, .9), nm); net.rotation.y = PI / 2; net.position.set(0, .5, 0); g.add(net);
    k.mm(g, 'd_netF' + key, k.vc(.5, .3), function () {
      return [P.cy(.04, .04, 1.07, 0, 0, -L / 2 - .05, '#2f5a3a', 10), P.cy(.04, .04, 1.07, 0, 0, L / 2 + .05, '#2f5a3a', 10),
        P.box(.03, .06, L, 0, .93, 0, '#f4f4f2'), P.box(.03, .92, .05, 0, 0, 0, '#f4f4f2')];
    });
  }
  M.d_tnet = function (k, g, W, D) { tnet(k, g, D, 'a'); };
  M.d_tnet6 = function (k, g, W, D) { tnet(k, g, D, 'b'); };
  /* d_tmachine 1x1: ball machine on wheels, hopper full of balls, launch mouth to +z */
  M.d_tmachine = function (k, g) {
    var P = k.P, T = k.T;
    k.mm(g, 'd_tmBody', k.vc(.5, .2), function () {
      return [P.rb(.46, .36, .52, .06, 0, .1, -.05, '#2f5a3a'), P.cy(.1, .1, .05, -.25, .1, -.2, '#141518', 12, [0, 0, PI / 2]), P.cy(.1, .1, .05, .25, .1, -.2, '#141518', 12, [0, 0, PI / 2]),
        P.box(.06, .12, .06, 0, 0, .18, '#141518'), P.cy(.07, .07, .14, 0, .3, .25, '#141518', 12, [PI / 2 - .3, 0, 0]), P.tube([-.18, .45, -.32], [-.18, .8, -.5], .015, '#c0c4ca', 6), P.tube([.18, .45, -.32], [.18, .8, -.5], .015, '#c0c4ca', 6), P.tube([-.18, .8, -.5], [.18, .8, -.5], .015, '#c0c4ca', 6),
        P.box(.12, .04, .06, .12, .46, .2, '#e8b83a')];
    });
    var hm = k.tmat('d_tmHop', function () { return new T.MeshStandardMaterial({ color: '#dfe8ee', transparent: true, opacity: .35, roughness: .1, depthWrite: false }); });
    var hop = new T.Mesh(new T.CylinderGeometry(.27, .2, .3, 16, 1, true), hm); hop.position.set(0, .62, -.05); hop.renderOrder = 2; g.add(hop);
    k.mm(g, 'd_tmBalls', k.mat('#d8f03a', .6), function () {
      var a = [], r = rng(13);
      for (var i = 0; i < 22; i++) { var t = r() * PI * 2, rr = r() * .19; a.push(P.sp(.033, Math.cos(t) * rr, .5 + r() * .22, -.05 + Math.sin(t) * rr, '#fff', 7)); }
      for (i = 0; i < 4; i++) a.push(P.sp(.033, -.3 + r() * .6, .033, .3 + r() * .15, '#fff', 7));
      return a;
    });
  };
  /* d_tumpire 1x1: tall umpire chair, seat 1.15 m, ladder at the back */
  M.d_tumpire = function (k, g) {
    var P = k.P;
    k.mm(g, 'd_tuChair', k.vc(.55, .2), function () {
      var a = [];
      legs4(.24, .2, function (x, z) { a.push(P.box(.05, 1.12, .05, x, 0, z - .05, '#2f5a3a')); });
      for (var i = 0; i < 4; i++) a.push(P.box(.5, .03, .05, 0, .25 + i * .25, -.3, '#2f5a3a'));
      a.push(P.box(.56, .05, .52, 0, 1.1, -.05, '#2f5a3a')); a.push(P.rb(.44, .06, .4, .02, 0, 1.12, -.05, '#f4f1ea'));
      a.push(P.rb(.46, .5, .05, .02, 0, 1.15, -.27, '#f4f1ea')); a.push(P.box(.04, .3, .4, -.25, 1.15, -.05, '#2f5a3a')); a.push(P.box(.04, .3, .4, .25, 1.15, -.05, '#2f5a3a'));
      a.push(P.box(.5, .32, .02, 0, .6, .16, '#2f5a3a'));
      return a;
    });
    var t = k.ctex('d_tuSign', 128, 48, function (c, w, h) { c.fillStyle = '#2f5a3a'; c.fillRect(0, 0, w, h); txt(c, 'HAKEM', w / 2, h / 2 + 2, 26, '#f4f1ea'); });
    panel(k, g, 'tuSign', t, .46, .17, .01, 0, .67, .18);
    g.userData.seats = [[0, -.04, 0, 1.15]]; g.userData.seatH = 1.15;
  };
  /* d_tbench 2x1: players' bench with towel, racket bag and water */
  M.d_tbench = function (k, g) {
    var P = k.P;
    k.mm(g, 'd_tbB', k.vc(.6, .1), function () {
      var a = [P.box(1.8, .05, .4, 0, .42, -.05, '#2f5a3a'), P.box(1.8, .36, .04, 0, .5, -.26, '#2f5a3a'), P.box(.05, .42, .36, -.85, 0, -.05, '#3a3f46'), P.box(.05, .42, .36, .85, 0, -.05, '#3a3f46'), P.box(.05, .85, .05, -.85, 0, -.28, '#3a3f46'), P.box(.05, .85, .05, .85, 0, -.28, '#3a3f46'),
        P.box(.5, .02, .3, -.2, .47, -.05, '#f4f4f2'), P.rb(.75, .2, .26, .08, .1, .0, .32, '#1f2a44'), P.box(.75, .02, .27, .1, .2, .32, '#c8322b')];
      [-.7, -.6].forEach(function (x) { a.push(P.cy(.035, .035, .22, x, .47, .05, '#3fa9ff', 8)); a.push(P.cy(.02, .02, .03, x, .69, .05, '#f4f4f2', 6)); });
      a.push(P.box(.26, .2, .2, .6, .47, -.02, '#f4f4f2'));
      return a;
    });
    g.userData.seats = [[-.45, 0, 0], [.45, 0, 0]]; g.userData.seatH = .46;
  };
  /* d_tclub 6x2: white clubhouse with glass front, green awning, sign and flower boxes */
  M.d_tclub = function (k, g) {
    var P = k.P, T = k.T;
    k.mm(g, 'd_tcbBody', k.vc(.8), function () {
      return [P.box(6, 2.9, 1.3, 0, 0, -.35, '#f4f1ea'), P.box(6.2, .14, 1.6, 0, 2.9, -.3, '#e3ddd0'), P.box(6, .12, .1, 0, 0, .32, '#d6cfc0'),
        P.box(.12, 2.4, .1, -2.95, 0, .32, '#f4f1ea'), P.box(.12, 2.4, .1, 2.95, 0, .32, '#f4f1ea'),
        P.box(.7, .3, .2, -2.3, .1, .5, '#6b4a32'), P.box(.7, .3, .2, 2.3, .1, .5, '#6b4a32')];
    });
    var gl = k.tmat('d_tcbGlass', function () { return new T.MeshStandardMaterial({ color: '#9fc6d8', emissive: '#7fb0c8', emissiveIntensity: .25, roughness: .1, metalness: .2 }); });
    k.B(g, 4.8, 1.9, .04, 0, .35, .31, '#fff', { mat: gl, sharp: true });
    k.mm(g, 'd_tcbFrame', k.mat('#2f5a3a', .5, .2), function () { var a = [P.box(4.9, .06, .07, 0, .32, .33), P.box(4.9, .06, .07, 0, 2.25, .33)]; for (var i = 0; i < 6; i++) a.push(P.box(.06, 1.95, .07, -2.4 + i * .96, .32, .33)); return a; });
    k.mm(g, 'd_tcbInside', k.vc(.5, .3), function () {
      var a = [P.box(1.2, 1.4, .3, -1.6, 0, -.5, '#6b4a32')];
      [-1.9, -1.6, -1.3].forEach(function (x, i) { a.push(P.cy(.05, .07, .22, x, .95 + (i % 2) * .3, -.5, '#e8b83a', 8)); });
      a.push(P.box(1.6, .9, .5, 1.2, 0, -.45, '#a97c50'));
      return a;
    });
    var tx = k.ctex('d_tcbAwn', 256, 32, function (c, w, h) { for (var i = 0; i < 16; i++) { c.fillStyle = i % 2 ? '#f4f1ea' : '#2f5a3a'; c.fillRect(i * w / 16, 0, w / 16 + 1, h); } });
    var aw = new T.Mesh(new T.PlaneGeometry(6.0, .9), k.dbl('#ffffff', .8, tx)); aw.rotation.x = -PI / 2 + .5; aw.position.set(0, 2.55, .65); aw.castShadow = true; g.add(aw);
    var sg = k.ctex('d_tcbSign', 512, 80, function (c, w, h) { c.fillStyle = '#2f5a3a'; c.fillRect(0, 0, w, h); txt(c, 'TENİS KULÜBÜ', w / 2, h / 2 + 2, 46, '#f4f1ea'); c.strokeStyle = '#d8f03a'; c.lineWidth = 4; c.beginPath(); c.arc(40, h / 2, 20, 0, PI * 2); c.stroke(); c.beginPath(); c.arc(w - 40, h / 2, 20, 0, PI * 2); c.stroke(); });
    panel(k, g, 'tcbSign', sg, 3.4, .5, .04, 0, 3.05, .45);
    k.mm(g, 'd_tcbFlowers', k.vc(.8), function () { var a = [], c = ['#e86a8a', '#f2d24b', '#f4f1ea', '#3f7a36']; for (var i = 0; i < 14; i++) a.push(P.sp(.08, (i < 7 ? -2.55 : 2.05) + (i % 7) * .08, .42, .5 + (i % 2) * .05, c[i % 4], 6)); return a; });
  };
  /* d_tballs 1x1: ball basket on a stand + two rackets leaning */
  M.d_tballs = function (k, g) {
    var P = k.P;
    k.mm(g, 'd_tbaF', k.mat('#3a3f46', .4, .5), function () {
      var a = []; legs4(.16, .16, function (x, z) { a.push(P.tube([x * .6, 0, z * .6], [x, .7, z], .012, '#fff', 6)); });
      for (var i = 0; i < 4; i++) a.push(P.tor(.23, .008, 0, .7 + i * .09, 0, '#fff', [PI / 2, 0, 0], PI * 2, 16));
      return a;
    });
    k.mm(g, 'd_tbaB', k.mat('#d8f03a', .6), function () { var a = [], r = rng(21); for (var i = 0; i < 30; i++) { var t = r() * PI * 2, rr = r() * .2; a.push(P.sp(.033, Math.cos(t) * rr, .74 + r() * .26, Math.sin(t) * rr, '#fff', 7)); } return a; });
    k.mm(g, 'd_tbaR', k.vc(.5, .2), function () {
      var a = [];
      [[.34, .3, '#c8322b'], [.38, -.1, '#2e6fd0']].forEach(function (q) { a.push(P.tor(.13, .015, q[0], .5, q[1], q[2], [0, PI / 2, .25], PI * 2, 16)); a.push(P.tube([q[0] - .08, .02, q[1]], [q[0] - .02, .34, q[1]], .016, '#1d1f24', 6)); });
      return a;
    });
  };
  /* d_twall 4x1: green practice wall (hitting wall) with a net line and target, balls at its foot */
  M.d_twall = function (k, g) {
    var P = k.P;
    var t = k.ctex('d_twTex', 256, 160, function (c, w, h) {
      c.fillStyle = '#2f5a3a'; c.fillRect(0, 0, w, h); noise(c, w, h, 900, '0,0,0', '255,255,255', .06, 2);
      c.fillStyle = '#f4f1ea'; c.fillRect(0, h - 64, w, 5); c.strokeStyle = '#f4f1ea'; c.lineWidth = 4; c.beginPath(); c.arc(w / 2, h - 100, 22, 0, PI * 2); c.stroke();
      c.beginPath(); c.arc(w * .2, h - 96, 14, 0, PI * 2); c.stroke(); c.beginPath(); c.arc(w * .8, h - 96, 14, 0, PI * 2); c.stroke();
    });
    panel(k, g, 'twP', t, 3.7, 2.3, .1, 0, 0, -.2);
    k.mm(g, 'd_twF', k.mat('#d6cfc0', .8), function () { return [P.box(3.9, .12, .3, 0, 2.3, -.2), P.box(.12, 2.4, .3, -1.9, 0, -.2), P.box(.12, 2.4, .3, 1.9, 0, -.2)]; });
    k.mm(g, 'd_twB', k.mat('#d8f03a', .6), function () { var a = [], r = rng(17); for (var i = 0; i < 6; i++) a.push(P.sp(.033, -1.5 + r() * 3, .033, .05 + r() * .35, '#fff', 7)); return a; });
  };
  /* d_hedge 3x1: planter box with a clipped hedge and flowers */
  M.d_hedge = function (k, g) {
    var P = k.P;
    k.mm(g, 'd_hgB', k.vc(.85), function () {
      var a = [P.box(2.9, .45, .7, 0, 0, 0, '#d6cfc0'), P.rb(2.8, .55, .6, .15, 0, .4, 0, '#3f7a36')], r = rng(3), c = ['#e86a8a', '#f2d24b', '#f4f1ea'];
      for (var i = 0; i < 12; i++) a.push(P.sp(.06, -1.3 + r() * 2.6, .92 + r() * .05, -.25 + r() * .5, c[i % 3], 6));
      return a;
    });
  };
  /* d_tscore 1x1: court-side flip scoreboard */
  M.d_tscore = function (k, g) {
    var P = k.P;
    var t = k.ctex('d_tsTex', 192, 128, function (c, w, h) { c.fillStyle = '#2f5a3a'; c.fillRect(0, 0, w, h); txt(c, 'SET', 44, 20, 18, '#f4f1ea'); txt(c, 'OYUN', 140, 20, 18, '#f4f1ea'); [['6', '4'], ['3', '5']].forEach(function (r, i) { c.fillStyle = '#141518'; c.fillRect(20, 40 + i * 42, 48, 36); c.fillRect(116, 40 + i * 42, 48, 36); txt(c, r[0], 44, 59 + i * 42, 28, '#f4f1ea'); txt(c, r[1], 140, 59 + i * 42, 28, '#f2d24b'); }); });
    panel(k, g, 'tsP', t, .8, .55, .04, 0, .9, -.2);
    k.mm(g, 'd_tsLegs', k.mat('#3a3f46', .4, .5), function () { return [P.box(.05, .92, .05, -.33, 0, -.22), P.box(.05, .92, .05, .33, 0, -.22)]; });
  };

  /* ======================= BOXING ======================= */
  /* d_ring 5x5: floor-level training ring: canvas, corner posts and pads (red / blue), three ropes, corner stools.
     seats (standing spots): 0 player (left), 1 trainer (right) facing each other; 2, 3 sparring pair at the back */
  M.d_ring = function (k, g) {
    var P = k.P;
    var t = k.ctex('d_rgCanvas', 256, 256, function (c, w, h) {
      c.fillStyle = '#2e5a9a'; c.fillRect(0, 0, w, h); noise(c, w, h, 2500, '0,0,30', '200,220,255', .07, 2);
      c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 3; c.strokeRect(14, 14, w - 28, h - 28);
      c.fillStyle = 'rgba(255,255,255,.14)'; c.beginPath(); c.arc(w / 2, h / 2, 54, 0, PI * 2); c.fill();
      txt(c, 'BOKS', w / 2, h / 2 + 2, 40, 'rgba(255,255,255,.65)');
    });
    k.B(g, 4.8, .02, 4.8, 0, 0, 0, '#fff', { mat: k.texMat('d_rgCanM', t, { roughness: .8 }), sharp: true }).castShadow = false;
    k.mm(g, 'd_rgApron', k.mat('#141518', .7), function () { return [P.box(4.9, .05, .1, 0, 0, 2.42), P.box(4.9, .05, .1, 0, 0, -2.42), P.box(.1, .05, 4.9, 2.42, 0, 0), P.box(.1, .05, 4.9, -2.42, 0, 0)]; });
    var cs = [[-2.3, -2.3, '#c8322b'], [2.3, 2.3, '#2e6fd0'], [2.3, -2.3, '#f4f4f2'], [-2.3, 2.3, '#f4f4f2']];
    k.mm(g, 'd_rgPosts', k.vc(.4, .4), function () {
      var a = [];
      cs.forEach(function (p) { a.push(P.cy(.06, .06, 1.45, p[0], 0, p[1], '#c0c4ca', 10)); a.push(P.rb(.2, .9, .2, .06, p[0], .5, p[1], p[2])); });
      return a;
    });
    k.mm(g, 'd_rgRopes', k.vc(.6), function () {
      var a = [], cols = ['#c8322b', '#f4f4f2', '#2e6fd0'];
      [.55, .9, 1.25].forEach(function (y, i) {
        a.push(P.tube([-2.3, y, -2.3], [2.3, y, -2.3], .025, cols[i], 8)); a.push(P.tube([-2.3, y, 2.3], [2.3, y, 2.3], .025, cols[i], 8));
        a.push(P.tube([-2.3, y, -2.3], [-2.3, y, 2.3], .025, cols[i], 8)); a.push(P.tube([2.3, y, -2.3], [2.3, y, 2.3], .025, cols[i], 8));
      });
      [-1.2, 0, 1.2].forEach(function (x) { a.push(P.tube([x, .55, 2.3], [x, 1.25, 2.3], .012, '#f4f4f2', 4)); a.push(P.tube([x, .55, -2.3], [x, 1.25, -2.3], .012, '#f4f4f2', 4)); });
      return a;
    });
    k.mm(g, 'd_rgStools', k.vc(.5, .3), function () {
      var a = [];
      [[-2.0, -2.0, '#c8322b'], [2.0, 2.0, '#2e6fd0']].forEach(function (p) { a.push(P.cy(.17, .17, .05, p[0], .42, p[1], p[2], 12)); legs4(.1, .1, function (x, z) { a.push(P.box(.025, .42, .025, p[0] + x, 0, p[1] + z, '#2b2d31')); }); });
      a.push(P.cy(.12, .1, .25, 2.65, 0, 2.2, '#3a3f46', 12)); a.push(P.cy(.035, .035, .24, 2.72, .25, 2.3, '#3fa9ff', 8));
      a.push(P.cy(.12, .1, .25, -2.65, 0, -2.0, '#3a3f46', 12));
      return a;
    });
    g.userData.seats = [[-.85, .8, PI / 2], [.85, .8, -PI / 2], [-.75, -1.0, PI / 2 - .2], [.75, -1.0, -PI / 2 - .2]];
  };
  /* d_bagrow 4x1: steel frame with three heavy bags; standing spots in front (z +.42, facing the bag) */
  M.d_bagrow = function (k, g) {
    var P = k.P;
    k.mm(g, 'd_brFrame', k.mat('#2b2d31', .45, .5), function () {
      var a = [];
      [-1.95, 1.95].forEach(function (x) { a.push(P.tube([x, 0, -.4], [x, 2.45, -.1], .04, '#fff', 8)); a.push(P.tube([x, 0, .2], [x, 2.45, -.1], .04, '#fff', 8)); a.push(P.box(.12, .04, .7, x, 0, -.1)); });
      a.push(P.tube([-1.95, 2.45, -.1], [1.95, 2.45, -.1], .05, '#fff', 10));
      return a;
    });
    k.mm(g, 'd_brChains', k.mat('#c0c4ca', .3, .8), function () {
      var a = [];
      [-1.3, 0, 1.3].forEach(function (x) { a.push(P.tube([x, 2.42, -.1], [x, 1.9, -.1], .008, '#fff', 5)); a.push(P.tube([x - .09, 1.76, -.1], [x, 1.9, -.1], .006, '#fff', 4)); a.push(P.tube([x + .09, 1.76, -.1], [x, 1.9, -.1], .006, '#fff', 4)); });
      return a;
    });
    k.mm(g, 'd_brBags', k.vc(.55), function () {
      var a = [], cols = ['#6e1015', '#141416', '#1a2747'];
      [-1.3, 0, 1.3].forEach(function (x, i) {
        a.push(P.cy(.18, .18, 1.05, x, .7, -.1, cols[i], 16)); a.push(P.sp(.18, x, .7, -.1, cols[i], 14, [1, .35, 1])); a.push(P.sp(.18, x, 1.75, -.1, cols[i], 14, [1, .2, 1]));
        a.push(P.cy(.185, .185, .06, x, 1.0, -.1, '#f4f4f2', 16)); a.push(P.cy(.185, .185, .06, x, 1.45, -.1, '#141518', 16));
      });
      return a;
    });
    g.userData.seats = [[-1.3, .42, PI], [0, .42, PI], [1.3, .42, PI]];
  };
  /* d_speed 1x1: wall-mounted speed-bag platform (front +z) */
  M.d_speed = function (k, g) {
    var P = k.P;
    k.mm(g, 'd_spB', k.vc(.5, .3), function () {
      return [P.box(.7, .9, .06, 0, 1.3, -.45, '#6b4a32'), P.box(.06, .06, .5, -.25, 2.05, -.2, '#2b2d31'), P.box(.06, .06, .5, .25, 2.05, -.2, '#2b2d31'),
        P.cy(.36, .36, .06, 0, 2.05, .02, '#6b4a32', 20), P.cy(.02, .02, .06, 0, 1.99, .1, '#c0c4ca', 6),
        P.sp(.1, 0, 1.82, .1, '#a8262b', 12, [1, 1.4, 1]), P.box(.26, .2, .14, -.2, .0, -.35, '#1d1d20'), P.box(.2, .1, .14, .15, 0, -.35, '#c8322b')];
    });
  };
  /* d_timer 1x1: wall round timer (lit digits + lights) over a small poster */
  M.d_timer = function (k, g) {
    var P = k.P;
    var t = k.ctex('d_tiTex', 256, 128, function (c, w, h) { c.fillStyle = '#07080c'; c.fillRect(0, 0, w, h); c.shadowBlur = 10; c.shadowColor = '#ff3a2a'; txt(c, '02:47', w / 2, 58, 70, '#ff5a3a'); c.shadowBlur = 0; txt(c, 'RAUNT 3', w / 2, 108, 22, '#e9edf2'); });
    k.mm(g, 'd_tiBox', k.mat('#1d1f24', .5, .3), function () { return [P.box(.84, .5, .1, 0, 1.95, -.42)]; });
    screen(k, g, 'tiP', t, .76, .38, .01, 0, 2.01, -.365, 1.0);
    k.mm(g, 'd_tiG', k.emis('#0a3a12', '#3aff6a', 1.4), function () { return [P.sp(.04, -.3, 2.52, -.4, '#fff', 8)]; }).castShadow = false;
    k.mm(g, 'd_tiR', k.emis('#3a0a0a', '#ff3a2a', 1.4), function () { return [P.sp(.04, .3, 2.52, -.4, '#fff', 8)]; }).castShadow = false;
    var pt = k.ctex('d_tiPost', 160, 220, function (c, w, h) { c.fillStyle = '#f2d24b'; c.fillRect(0, 0, w, h); c.fillStyle = '#141518'; c.fillRect(8, 8, w - 16, h - 16); txt(c, 'KURALLAR', w / 2, 30, 20, '#f2d24b'); ['Eldiven tak', 'Bandaj sar', 'Saygı göster', 'Su iç'].forEach(function (s, i) { txt(c, '• ' + s, 18, 70 + i * 34, 17, '#f4f4f2', '600', 'left'); }); });
    panel(k, g, 'tiPost', pt, .5, .7, .02, 0, .9, -.44);
  };
  /* d_bposter 2x1: framed fight posters on the wall and a championship belt in a glass case */
  M.d_bposter = function (k, g) {
    var P = k.P, T = k.T;
    function poster(key, a, b, l1, l2) {
      return k.ctex('d_bpT' + key, 160, 220, function (c, w, h) {
        var gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, a); gr.addColorStop(1, b); c.fillStyle = gr; c.fillRect(0, 0, w, h);
        c.fillStyle = 'rgba(0,0,0,.5)'; c.beginPath(); c.arc(50, 100, 26, 0, PI * 2); c.fill(); c.beginPath(); c.arc(110, 100, 26, 0, PI * 2); c.fill(); c.fillRect(30, 124, 40, 50); c.fillRect(90, 124, 40, 50);
        txt(c, l1, w / 2, 28, 24, '#ffffff'); txt(c, l2, w / 2, 56, 18, '#f2d24b'); txt(c, 'CUMARTESİ 21:00', w / 2, 198, 14, '#ffffff', '700');
      });
    }
    panel(k, g, 'bpA', poster('a', '#c8322b', '#3a0a0a', 'BÜYÜK', 'KAPIŞMA'), .62, .86, .02, -.5, 1.3, -.46);
    panel(k, g, 'bpB', poster('b', '#2e6fd0', '#0a1a3a', 'GECE', 'RÖVANŞI'), .62, .86, .02, .45, 1.3, -.46);
    k.mm(g, 'd_bpFrames', k.mat('#141518', .4, .3), function () { return [P.box(.7, .94, .02, -.5, 1.26, -.475), P.box(.7, .94, .02, .45, 1.26, -.475)]; });
    k.mm(g, 'd_bpCase', k.vc(.4, .3), function () { return [P.box(1.6, .7, .4, 0, 0, -.22, '#1d1f24'), P.box(1.0, .04, .12, 0, .78, -.2, '#141518'), P.rb(.5, .14, .06, .03, 0, .82, -.2, '#e8b83a'), P.cy(.1, .1, .03, 0, .84, -.15, '#f2d24b', 14, [PI / 2, 0, 0])]; });
    var gm = k.tmat('d_bpGlass', function () { return new T.MeshStandardMaterial({ color: '#e6f4ff', transparent: true, opacity: .25, roughness: .05, depthWrite: false }); });
    var gl = k.B(g, 1.1, .4, .3, 0, .7, -.2, '#fff', { mat: gm, sharp: true }); gl.castShadow = false; gl.renderOrder = 2;
  };
  /* d_ropes 1x1: wall rack with jump ropes and hanging hand wraps, medicine balls below */
  M.d_ropes = function (k, g) {
    var P = k.P;
    k.mm(g, 'd_roRack', k.vc(.6, .2), function () {
      var a = [P.box(.8, .08, .08, 0, 1.75, -.42, '#6b4a32')], cols = ['#c8322b', '#2e6fd0', '#2fae6b', '#e8b83a'];
      for (var i = 0; i < 4; i++) {
        var x = -.3 + i * .2;
        a.push(P.cy(.015, .015, .14, x, 1.6, -.38, '#1d1d20', 6)); a.push(P.tube([x - .02, 1.6, -.36], [x - .05, .9, -.34], .006, cols[i], 4)); a.push(P.tube([x + .02, 1.6, -.36], [x + .05, .9, -.34], .006, cols[i], 4));
      }
      a.push(P.box(.6, .04, .3, 0, .35, -.3, '#2b2d31')); a.push(P.sp(.13, -.18, .52, -.3, '#3a3f46', 10)); a.push(P.sp(.13, .15, .52, -.3, '#a8262b', 10)); a.push(P.sp(.12, 0, .12, -.25, '#2a3f66', 10));
      return a;
    });
  };
  /* d_jmat 2x2: walkable rubber mat (black, yellow border) */
  M.d_jmat = function (k, g) {
    var t = k.ctex('d_jmTex', 128, 128, function (c, w, h) { c.fillStyle = '#e8b83a'; c.fillRect(0, 0, w, h); c.fillStyle = '#1d1f24'; c.fillRect(6, 6, w - 12, h - 12); noise(c, w, h, 900, '0,0,0', '120,120,120', .15, 2); c.strokeStyle = 'rgba(255,255,255,.08)'; c.strokeRect(w / 2, 6, .5, h - 12); c.strokeRect(6, h / 2, w - 12, .5); });
    k.B(g, 1.9, .012, 1.9, 0, 0, 0, '#fff', { mat: k.texMat('d_jmM', t, { roughness: .95 }), sharp: true }).castShadow = false;
  };
  /* d_glove 2x1: shelving with gloves, head guards and pads */
  M.d_glove = function (k, g) {
    var P = k.P;
    k.mm(g, 'd_glSh', k.mat('#3a3f46', .45, .5), function () { var a = [P.box(.05, 1.7, .4, -.9, 0, -.2), P.box(.05, 1.7, .4, .9, 0, -.2)]; for (var i = 0; i < 4; i++) a.push(P.box(1.85, .03, .4, 0, .15 + i * .5, -.2)); return a; });
    k.mm(g, 'd_glItems', k.vc(.55), function () {
      var a = [], cols = ['#c8322b', '#2e6fd0', '#1d1d20', '#e8b83a', '#c8322b'];
      for (var j = 0; j < 3; j++) for (var i = 0; i < 5; i++) {
        var x = -.72 + i * .36, y = .18 + j * .5, c = cols[(i + j) % 5];
        if (j === 2) { a.push(P.sp(.13, x, y + .13, -.2, c, 10, [1, 1.1, 1])); a.push(P.box(.16, .06, .1, x, y + .1, -.08, '#141518')); }
        else { a.push(P.sp(.08, x - .07, y + .08, -.2, c, 9, [1, 1.15, 1.2])); a.push(P.sp(.08, x + .07, y + .08, -.2, c, 9, [1, 1.15, 1.2])); }
      }
      return a;
    });
  };
  /* d_bar 3x1: bar counter (kind 'box' protein bar / 'bowl' diner), stools at +z (seatH .72); staff stands behind (-z) */
  M.d_bar = function (k, g, W, D, o) {
    var P = k.P, kd = o.kind === 'bowl' ? 'bowl' : 'box', acc = kd === 'bowl' ? '#ff3fa4' : '#c8322b', body = kd === 'bowl' ? '#2a3f66' : '#1d1f24';
    k.mm(g, 'd_bbBody' + kd, k.vc(.5, .2), function () {
      return [P.box(2.9, 1.0, .5, 0, 0, -.18, body), P.box(3.0, .05, .62, 0, 1.0, -.15, kd === 'bowl' ? '#e9ebee' : '#3a3f46'), P.box(2.9, .05, .02, 0, .78, .075, '#c0c4ca')];
    });
    k.mm(g, 'd_bbNeon' + kd, k.emis(acc, acc, 1.2), function () { return [P.box(2.9, .03, .015, 0, .62, .08)]; }).castShadow = false;
    var seats = [[-.95, .3, PI], [0, .3, PI], [.95, .3, PI]];
    k.mm(g, 'd_bbStools' + kd, k.vc(.4, .5), function () {
      var a = [];
      seats.forEach(function (s) { a.push(P.cy(.16, .18, .03, s[0], 0, s[1], '#c0c4ca', 14)); a.push(P.cy(.025, .025, .64, s[0], .03, s[1], '#c0c4ca', 8)); a.push(P.tor(.13, .01, s[0], .26, s[1], '#c0c4ca', [PI / 2, 0, 0], PI * 2, 14)); a.push(P.cy(.18, .16, .07, s[0], .66, s[1], acc, 16)); });
      return a;
    });
    k.mm(g, 'd_bbTop' + kd, k.vc(.4, .2), function () {
      var a = [];
      if (kd === 'box') {
        a.push(P.cy(.07, .06, .2, -1.1, 1.05, -.3, '#2b2d31', 10)); a.push(P.cy(.06, .08, .14, -1.1, 1.25, -.3, '#cfe0ea', 10));
        [-.5, -.35, .3, .45].forEach(function (x, i) { a.push(P.cy(.045, .045, .2, x, 1.05, -.05 + (i % 2) * .06, i % 2 ? '#2e6fd0' : '#141518', 10)); a.push(P.cy(.025, .025, .04, x, 1.25, -.05 + (i % 2) * .06, '#c8322b', 8)); });
        a.push(P.cy(.12, .12, .24, 1.05, 1.05, -.3, '#141518', 12)); a.push(P.cy(.12, .12, .05, 1.05, 1.29, -.3, '#c8322b', 12));
        a.push(P.box(.3, .1, .2, 0, 1.05, -.3, '#e8b83a'));
      } else {
        a.push(P.box(.36, .3, .26, -1.05, 1.05, -.3, '#c0c4ca')); a.push(P.box(.3, .02, .2, -1.05, 1.36, -.3, '#c8322b'));
        [-.4, -.25, .35].forEach(function (x, i) { a.push(P.cy(.05, .04, .16, x, 1.05, -.02, i % 2 ? '#2e6fd0' : '#c8322b', 10)); a.push(P.cy(.006, .006, .1, x + .02, 1.2, -.02, '#f4f4f2', 4)); });
        a.push(P.box(.24, .04, .12, .9, 1.05, 0, '#f4f4f2')); a.push(P.cy(.05, .05, .14, .9, 1.09, 0, '#d9a85a', 8, [0, 0, PI / 2])); a.push(P.box(.12, .14, .1, .55, 1.05, -.3, '#c0c4ca'));
      }
      return a;
    });
    g.userData.seats = seats; g.userData.seatH = .72;
  };
  /* d_pshelf 3x1: protein shelf with tubs, glowing drinks fridge and a lit menu board */
  M.d_pshelf = function (k, g) {
    var P = k.P;
    k.mm(g, 'd_psSh', k.mat('#2b2d31', .5, .3), function () { var a = [P.box(2.0, 1.9, .4, -.45, 0, -.25)]; return a; });
    k.mm(g, 'd_psTubs', k.vc(.5, .1), function () {
      var a = [], c = ['#141518', '#c8322b', '#f4f4f2', '#2e6fd0', '#e8b83a'];
      for (var j = 0; j < 3; j++) { a.push(P.box(1.9, .03, .38, -.45, .45 + j * .5, -.06, '#3a3f46')); for (var i = 0; i < 6; i++) a.push(P.cy(.1, .1, .26, -1.3 + i * .3, .48 + j * .5, -.1, c[(i + j * 2) % 5], 12)); }
      return a;
    });
    k.mm(g, 'd_psFr', k.vc(.3, .3), function () { return [P.box(.8, 1.95, .55, 1.05, 0, -.2, '#c0c4ca')]; });
    var fr = k.mm(g, 'd_psFrG', k.emis('#d8f0ff', '#bfe6ff', .7), function () { return [P.box(.66, 1.6, .02, 1.05, .2, .08)]; }); fr.castShadow = false;
    k.mm(g, 'd_psFrB', k.vc(.3), function () { var a = [], c = ['#c8322b', '#2fae6b', '#e8b83a', '#2e6fd0']; for (var j = 0; j < 4; j++) for (var i = 0; i < 4; i++) a.push(P.cy(.03, .03, .2, .85 + i * .13, .3 + j * .38, .04, c[(i + j) % 4], 6)); return a; });
    var t = k.ctex('d_psMenu', 384, 128, function (c, w, h) { c.fillStyle = '#141518'; c.fillRect(0, 0, w, h); txt(c, 'PROTEİN BAR', w / 2, 30, 34, '#c8322b'); txt(c, 'Shake · Bar · Smoothie · Su', w / 2, 80, 22, '#f4f4f2', '600'); });
    screen(k, g, 'psMenu', t, 1.8, .6, .03, -.45, 2.05, -.42, .6);
  };

  /* ======================= BOWLING ======================= */
  /* d_lanes 4x7: a pair of lanes (pins at -z under the lit masking panel, approach at +z), ball return between,
     score monitors hanging over the approach. kind: lane numbers ('1', '3', '5'). seats: bowler spots on each approach */
  M.d_lanes = function (k, g, W, D, o) {
    var P = k.P, T = k.T, n0 = parseInt(o.kind || '1', 10) || 1;
    var lt = k.ctex('d_lnTex', 64, 512, function (c, w, h) {
      for (var i = 0; i < 16; i++) { c.fillStyle = 'hsl(33,' + (52 + (i * 7) % 9) + '%,' + (66 + (i * 13) % 7) + '%)'; c.fillRect(i * w / 16, 0, w / 16 + 1, h); }
      c.fillStyle = 'rgba(0,0,0,.08)'; for (i = 0; i < 40; i++) c.fillRect(((i * 5) % 16) * w / 16, i * h / 40, w / 16, 1);
      c.fillStyle = '#7a3a1a'; for (i = 0; i < 7; i++) { var x = (i + .5) * w / 7, y = h * .78 - Math.abs(i - 3) * 8; c.beginPath(); c.moveTo(x, y - 9); c.lineTo(x - 3, y + 3); c.lineTo(x + 3, y + 3); c.fill(); }
      for (i = 0; i < 7; i++) { c.beginPath(); c.arc((i + .5) * w / 7, h * .9, 1.6, 0, PI * 2); c.fill(); }
      c.fillStyle = '#c8322b'; c.fillRect(0, h * .94, w, 2);
    });
    var lm = k.texMat('d_lnM', lt, { roughness: .18, metalness: .05 });
    var L = 6.2, z0 = -.15; // lane length, centre z
    [-1, 1].forEach(function (s) { k.B(g, 1.05, .02, L, s * .95, 0, z0, '#fff', { mat: lm, sharp: true }).castShadow = false; });
    k.mm(g, 'd_lnGut', k.vc(.35, .4), function () {
      var a = [];
      [-1, 1].forEach(function (s) { [-1, 1].forEach(function (q) { a.push(P.box(.2, .012, L, s * .95 + q * .63, 0, z0, '#3a3f46')); }); });
      a.push(P.box(.24, .1, L, 0, 0, z0, '#1d1f24')); a.push(P.box(.12, .1, L, -1.94, 0, z0, '#1d1f24')); a.push(P.box(.12, .1, L, 1.94, 0, z0, '#1d1f24'));
      // pin decks + approach boards
      a.push(P.box(3.9, .02, .5, 0, 0, -3.2, '#d9b98a')); a.push(P.box(3.9, .015, .75, 0, 0, 3.1, '#c9a06a'));
      return a;
    });
    // pins (10 per lane)
    var pin = k.lathe('d_pin', [[0, 0], [.03, 0], [.055, .09], [.06, .14], [.035, .25], [.028, .3], [.04, .35], [.032, .39], [0, .4]], 12);
    k.mm(g, 'd_lnPins', k.vc(.3, .05), function () {
      var a = [];
      [-1, 1].forEach(function (s) {
        for (var r = 0; r < 4; r++) for (var i = 0; i <= r; i++) { var x = s * .95 + (i - r / 2) * .3, z = -2.55 - r * .26; a.push(P.geo(pin, x, 0, z, '#f6f4ee')); a.push(P.cy(.044, .044, .03, x, .27, z, '#c8322b', 10)); }
      });
      return a;
    });
    // masking unit with lit panel over the pin deck
    var mt = k.ctex('d_lnMask', 512, 128, function (c, w, h) {
      var gr = c.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#2a1a5a'); gr.addColorStop(.5, '#5a1a6a'); gr.addColorStop(1, '#1a3a6a'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
      c.strokeStyle = 'rgba(255,90,200,.7)'; c.lineWidth = 3; for (var i = 0; i < 6; i++) { c.beginPath(); c.arc(70 + i * 75, h + 10, 40 + (i % 3) * 18, PI, PI * 2); c.stroke(); }
      c.fillStyle = 'rgba(120,220,255,.85)'; for (i = 0; i < 30; i++) c.fillRect((i * 97) % w, (i * 41) % (h - 20), 2, 2);
    });
    k.mm(g, 'd_lnMaskB', k.mat('#14121e', .5, .2), function () { return [P.box(4.0, .9, .9, 0, 1.15, -3.05), P.box(4.0, 1.15, .1, 0, 0, -3.45)]; });
    screen(k, g, 'lnMaskP', mt, 3.9, .7, .02, 0, 1.25, -2.59, .9);
    var nt = k.ctex('d_lnNum' + n0, 256, 64, function (c, w, h) { c.clearRect(0, 0, w, h); c.shadowBlur = 8; c.shadowColor = '#f2d24b'; txt(c, String(n0), w * .26, h / 2 + 2, 46, '#ffffff'); txt(c, String(n0 + 1), w * .74, h / 2 + 2, 46, '#ffffff'); });
    var nm = k.tmat('d_lnNumM' + n0, function () { return new T.MeshBasicMaterial({ map: nt, transparent: true, depthWrite: false }); });
    var num = new T.Mesh(new T.PlaneGeometry(3.6, .9), nm); num.position.set(0, 1.85, -2.585); g.add(num);
    // ball return between the lanes
    k.mm(g, 'd_lnRet', k.vc(.35, .3), function () {
      return [P.rb(.42, .55, .9, .12, 0, 0, 2.95, '#2a3f66'), P.rb(.46, .14, .96, .06, 0, .55, 2.95, '#ff3fa4'), P.tube([-.15, .55, 2.6], [-.15, .55, 3.4], .015, '#c0c4ca', 6), P.tube([.15, .55, 2.6], [.15, .55, 3.4], .015, '#c0c4ca', 6)];
    });
    k.mm(g, 'd_lnBalls' + n0, k.vc(.2, .2), function () { var c = ['#2e6fd0', '#e8b83a', '#c8322b', '#2fae6b', '#9b5bff']; return [P.sp(.11, 0, .8, 2.7, c[n0 % 5], 12), P.sp(.11, 0, .8, 2.95, c[(n0 + 1) % 5], 12), P.sp(.11, 0, .8, 3.2, c[(n0 + 2) % 5], 12)]; });
    // score monitors over the approach (facing +z)
    var st = k.ctex('d_lnScore' + n0, 512, 160, function (c, w, h) {
      c.fillStyle = '#0a1230'; c.fillRect(0, 0, w, h); c.fillStyle = '#ff3fa4'; c.fillRect(0, 0, w, 26); txt(c, 'ŞERİT ' + n0 + ' · ' + (n0 + 1), w / 2, 14, 18, '#ffffff');
      var names = n0 === 1 ? ['SEN', 'DENİZ'] : n0 === 3 ? ['EGE', 'MİRA'] : ['ALP', 'NİL'];
      names.forEach(function (nm, r) {
        var y = 42 + r * 56; txt(c, nm, 40, y + 20, 18, '#f2d24b', '800');
        for (var i = 0; i < 8; i++) { c.strokeStyle = 'rgba(255,255,255,.5)'; c.strokeRect(80 + i * 50, y, 48, 46); txt(c, String((i + 1) * (17 + r * 3 + n0) % 300 || 9), 104 + i * 50, y + 32, 15, '#ffffff', '700'); txt(c, i % 3 ? '7 /' : 'X', 104 + i * 50, y + 11, 12, '#7fd3e6', '700'); }
      });
    });
    k.mm(g, 'd_lnMonF', k.mat('#14121e', .5, .3), function () { return [P.box(1.7, .62, .08, 0, 2.15, 3.3), P.box(.05, .5, .05, -.5, 2.77, 3.3), P.box(.05, .5, .05, .5, 2.77, 3.3)]; });
    screen(k, g, 'lnScore' + n0, st, 1.6, .52, .01, 0, 2.2, 3.345, .9);
    g.userData.seats = [[-.95, 3.05, PI], [.95, 3.05, PI]];
  };
  /* d_bseat 4x2: bowlers' lounge: four bucket seats in a row (sitters face +z) and a console table in front */
  M.d_bseat = function (k, g, W, D, o) {
    var P = k.P, col = o.col || '#ff7a1a';
    var seats = [[-1.35, -.35, 0], [-.45, -.35, 0], [.45, -.35, 0], [1.35, -.35, 0]];
    k.mm(g, 'd_bsBase', k.mat('#2b2d31', .4, .5), function () { return [P.box(3.8, .3, .55, 0, 0, -.4), P.box(3.8, .06, .1, 0, .3, -.66)]; });
    k.mm(g, 'd_bsSeat' + col, k.mat(col, .35, .05), function () {
      var a = [];
      seats.forEach(function (s) { a.push(P.rb(.6, .1, .48, .05, s[0], .32, s[1])); a.push(P.rb(.6, .55, .08, .05, s[0], .4, s[1] - .27, [0, 0, 0])); });
      return a;
    });
    k.mm(g, 'd_bsTable', k.vc(.4, .3), function () {
      return [P.cy(.04, .05, .55, 0, 0, .55, '#c0c4ca', 10), P.rb(1.4, .05, .55, .1, 0, .55, .55, '#e9ebee'), P.box(.3, .22, .1, .45, .6, .5, '#14121e'),
        P.cy(.04, .035, .14, -.3, .6, .55, '#c8322b', 10), P.cy(.04, .035, .14, -.15, .6, .62, '#2e6fd0', 10), P.cy(.1, .08, .05, -.55, .6, .5, '#f2d24b', 12)];
    });
    var t = k.ctex('d_bsKey', 128, 96, function (c, w, h) { c.fillStyle = '#0a1230'; c.fillRect(0, 0, w, h); txt(c, 'SKOR', w / 2, 20, 18, '#ff3fa4'); for (var i = 0; i < 9; i++) { c.fillStyle = '#2a3f66'; c.fillRect(20 + (i % 3) * 30, 36 + Math.floor(i / 3) * 20, 26, 16); } });
    screen(k, g, 'bsKey', t, .26, .18, .01, .45, .62, .56, .7);
    g.userData.seats = seats; g.userData.seatH = .43;
  };
  /* d_brack 2x1: two-tier ball rack */
  M.d_brack = function (k, g) {
    var P = k.P;
    k.mm(g, 'd_bkF', k.mat('#c0c4ca', .3, .7), function () { return [P.box(.05, .75, .4, -.9, 0, -.05), P.box(.05, .75, .4, .9, 0, -.05), P.tube([-.9, .3, -.15], [.9, .3, -.15], .02, '#fff', 6), P.tube([-.9, .3, .1], [.9, .3, .1], .02, '#fff', 6), P.tube([-.9, .65, -.15], [.9, .65, -.15], .02, '#fff', 6), P.tube([-.9, .65, .1], [.9, .65, .1], .02, '#fff', 6)]; });
    k.mm(g, 'd_bkB', k.vc(.2, .25), function () {
      var a = [], c = ['#2e6fd0', '#c8322b', '#e8b83a', '#2fae6b', '#9b5bff', '#ff3fa4', '#141518', '#ff7a1a'];
      for (var j = 0; j < 2; j++) for (var i = 0; i < 6; i++) { var x = -.75 + i * .3, y = .43 + j * .35; a.push(P.sp(.12, x, y, -.02, c[(i + j * 3) % 8], 12)); a.push(P.sp(.018, x - .03, y + .07, .08, '#141518', 5)); a.push(P.sp(.018, x + .03, y + .07, .08, '#141518', 5)); }
      return a;
    });
  };
  /* d_shoes 3x2: shoe rental: cubby wall with pairs at the back, counter at the front; clerk stands at z -.15 */
  M.d_shoes = function (k, g) {
    var P = k.P;
    k.mm(g, 'd_shWall', k.mat('#3a2f5a', .6), function () { var a = [P.box(2.9, 2.2, .2, 0, 0, -.88)]; return a; });
    k.mm(g, 'd_shCub', k.vc(.6), function () {
      var a = [];
      for (var j = 0; j < 5; j++) for (var i = 0; i < 7; i++) {
        var x = -1.2 + i * .4, y = .25 + j * .38;
        a.push(P.box(.36, .32, .04, x, y, -.76, '#1d1a2e'));
        if ((i * 3 + j) % 5 !== 0) { var c = (i + j) % 2 ? '#c8322b' : '#2e6fd0'; a.push(P.rb(.13, .08, .22, .03, x - .07, y + .02, -.76, c)); a.push(P.rb(.13, .08, .22, .03, x + .08, y + .02, -.76, c)); a.push(P.box(.13, .03, .08, x - .07, y + .07, -.7, '#f4f4f2')); }
      }
      return a;
    });
    k.mm(g, 'd_shCounter', k.vc(.5, .2), function () {
      return [P.box(2.8, 1.0, .5, 0, 0, .55, '#2a3f66'), P.box(2.9, .05, .62, 0, 1.0, .55, '#e9ebee'), P.box(2.8, .08, .02, 0, .7, .81, '#ff3fa4'),
        P.rb(.14, .09, .28, .03, -.6, 1.05, .5, '#c8322b'), P.rb(.14, .09, .28, .03, -.43, 1.05, .52, '#c8322b'), P.box(.14, .04, .1, -.6, 1.13, .55, '#f4f4f2'),
        P.cy(.04, .04, .2, .7, 1.05, .55, '#f4f4f2', 8), P.box(.3, .22, .2, 1.05, 1.05, .45, '#14121e')];
    });
    var t = k.ctex('d_shSign', 512, 96, function (c, w, h) { c.fillStyle = '#14121e'; c.fillRect(0, 0, w, h); c.shadowBlur = 12; c.shadowColor = '#ff3fa4'; txt(c, 'AYAKKABI · KASA', w / 2, h / 2 + 2, 46, '#ff8ad0'); });
    screen(k, g, 'shSign', t, 2.4, .45, .03, 0, 2.3, -.82, .9);
  };
  /* d_bback 3x1: snack back-counter: glowing drinks fridge, hot-dog roller, popcorn and a lit menu */
  M.d_bback = function (k, g) {
    var P = k.P;
    k.mm(g, 'd_bkC', k.vc(.5, .2), function () {
      return [P.box(2.0, .95, .5, -.45, 0, -.2, '#2a3f66'), P.box(2.05, .04, .55, -.45, .95, -.2, '#e9ebee'), P.box(.85, 1.95, .55, 1.05, 0, -.2, '#c0c4ca'),
        P.box(.5, .16, .3, -1.0, .99, -.2, '#c0c4ca'), P.box(.5, .2, .3, .1, .99, -.25, '#c8322b'), P.box(.44, .4, .26, .1, 1.19, -.25, '#f4f1ea')];
    });
    k.mm(g, 'd_bkDogs', k.vc(.5), function () { var a = []; for (var i = 0; i < 5; i++) a.push(P.cy(.025, .025, .4, -1.0, 1.16, -.32 + i * .06, '#b8642a', 8, [0, 0, PI / 2])); return a; });
    var fr = k.mm(g, 'd_bkFrG', k.emis('#d8f0ff', '#bfe6ff', .7), function () { return [P.box(.7, 1.6, .02, 1.05, .2, .08)]; }); fr.castShadow = false;
    k.mm(g, 'd_bkFrB', k.vc(.3), function () { var a = [], c = ['#c8322b', '#2fae6b', '#e8b83a', '#2e6fd0']; for (var j = 0; j < 4; j++) for (var i = 0; i < 4; i++) a.push(P.cy(.03, .03, .2, .85 + i * .13, .3 + j * .38, .04, c[(i + j) % 4], 6)); return a; });
    var t = k.ctex('d_bkMenu', 384, 160, function (c, w, h) { c.fillStyle = '#14121e'; c.fillRect(0, 0, w, h); c.shadowBlur = 10; c.shadowColor = '#ff3fa4'; txt(c, 'BÜFE', w / 2, 30, 40, '#ff8ad0'); c.shadowBlur = 0; ['Sosisli', 'Patlamış mısır', 'Nachos', 'Gazoz · Ayran'].forEach(function (s, i) { txt(c, s, w / 2, 70 + i * 24, 20, '#f4f4f2', '600'); }); });
    screen(k, g, 'bkMenu', t, 1.5, .62, .03, -.45, 1.75, -.42, .7);
  };
  /* d_claw 1x1: claw machine full of plush toys */
  M.d_claw = function (k, g) {
    var P = k.P, T = k.T;
    k.mm(g, 'd_clB', k.vc(.4, .2), function () { return [P.rb(.8, .85, .75, .04, 0, 0, -.05, '#ff3fa4'), P.rb(.82, .25, .77, .04, 0, 1.85, -.05, '#ff3fa4'), P.box(.05, 1.0, .05, -.38, .85, .31, '#ff3fa4'), P.box(.05, 1.0, .05, .38, .85, .31, '#ff3fa4'), P.box(.3, .08, .2, .1, .85, .35, '#2a3f66'), P.cy(.015, .015, .12, .1, .93, .38, '#141518', 6), P.sp(.03, .1, 1.06, .38, '#c8322b', 8)]; });
    k.mm(g, 'd_clToys', k.vc(.8), function () { var a = [], r = rng(9), c = ['#f2d24b', '#7fd3e6', '#e86a8a', '#9b5bff', '#7cc35a', '#ff7a1a']; for (var i = 0; i < 14; i++) a.push(P.sp(.08 + r() * .03, -.28 + r() * .56, .9 + r() * .18, -.3 + r() * .5, c[i % 6], 8)); return a; });
    k.mm(g, 'd_clClaw', k.mat('#c0c4ca', .3, .8), function () { return [P.tube([0, 1.85, -.1], [0, 1.55, -.1], .008, '#fff', 4), P.tube([0, 1.55, -.1], [-.06, 1.45, -.1], .008, '#fff', 4), P.tube([0, 1.55, -.1], [.06, 1.45, -.1], .008, '#fff', 4)]; });
    var gm = k.tmat('d_clGlass', function () { return new T.MeshStandardMaterial({ color: '#e6f4ff', transparent: true, opacity: .2, roughness: .05, depthWrite: false }); });
    var gl = k.B(g, .76, 1.0, .72, 0, .85, -.05, '#fff', { mat: gm, sharp: true }); gl.castShadow = false; gl.renderOrder = 2;
    var lg = k.mm(g, 'd_clLight', k.emis('#ffffff', '#ffd2f0', 1.0), function () { return [P.box(.6, .02, .5, 0, 1.84, -.05)]; }); lg.castShadow = false;
  };

  window.PlaceModels.extend(SIZES, M);
})();
