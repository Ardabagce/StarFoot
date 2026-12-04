// Telefonda "Harita" uygulaması: koddan çizilen, telifsiz bir gece modu şehir haritası.
// Gidilebilir yerler: Ev, Restoran, Sahil, Ailenin evi (js/places.js); diğerleri "Yakında".
(function () {
  if (typeof Phone === 'undefined') return;
  const W = 400, H = 720;
  const st = { sel: null, pan: [0, 0], going: false, mode: null };
  const esc = (t) => (typeof U !== 'undefined' && U.esc ? U.esc(t) : String(t));
  const tr = (t) => (typeof I18N !== 'undefined' && I18N.t ? I18N.t(t) : t);

  // oyuncuya göre sabit tohum: harita her açılışta aynı kalsın
  function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

  // haritadaki yerler; go: açılan 3D mekân (Places), go yoksa "Yakında"
  // (sıra değişmesin: konumlar bu sırayla dağıtılır, yeni yer en sona eklenir)
  const SOON = [
    { k: 'stadium', n: 'Stadyum', c: '#e0663a', go: 'stadium' },
    { k: 'train', n: 'Antrenman tesisi', c: '#2fae6b', go: 'train' },
    { k: 'mall', n: 'Alışveriş merkezi', c: '#9b6bff', go: 'mall' },
    { k: 'beach', n: 'Sahil', c: '#2e9bd6', go: 'beach' },
    { k: 'food', n: 'Restoran', c: '#f2a93b', go: 'rest' },
    { k: 'club', n: 'Gece kulübü', c: '#e04f8a', go: 'club' },
    { k: 'family', n: 'Ailenin evi', c: '#46c08f', go: 'family' },
    { k: 'physio', n: 'Fizyoterapi merkezi', c: '#3fb6c9', go: 'physio' },
    { k: 'agent', n: 'Menajer ofisi', c: '#c9a227', go: 'agent' },
    { k: 'cars', n: 'Araba galerisi', c: '#d9452f', go: 'cars' },
    { k: 'school', n: 'Okul', c: '#5b7fe0', go: 'school' },
    { k: 'airport', n: 'Havalimanı', c: '#7d8fa8', go: 'airport' },
  ];
  const isOpen = (p) => !!(p && p.go && typeof Places !== 'undefined' && Places.DEFS && Places.DEFS[p.go]);
  // girilemeyen mekân (yaş, okul, kulüp...): Places.DEFS[go].deny() mesajı, yoksa null
  function denied(p) {
    if (!isOpen(p)) return null;
    try { const d = Places.DEFS[p.go]; return (d.deny && d.deny()) || null; } catch (e) { return null; }
  }
  function placeSub(p) { try { return Places.DEFS[p.go].sub; } catch (e) { return ''; } }
  const ICO = {
    home: '<path d="M-5 0l5-4.5L5 0"/><path d="M-3.6-1v4.6h7.2V-1"/>',
    stadium: '<ellipse cx="0" cy="0" rx="4.6" ry="3.2"/><ellipse cx="0" cy="0" rx="2" ry="1.2"/>',
    train: '<rect x="-4.6" y="-3.2" width="9.2" height="6.4" rx=".6"/><path d="M0-3.2v6.4"/><circle cx="0" cy="0" r="1.3"/>',
    mall: '<path d="M-4-1.5h8l-.8 5h-6.4z"/><path d="M-2-1.5a2 2 0 0 1 4 0"/>',
    beach: '<path d="M-5 3c1.6-1 3.4-1 5 0s3.4 1 5 0"/><circle cx="1.5" cy="-2" r="2"/>',
    food: '<path d="M-2.5-4.5v9M-4-4.5v3a1.5 1.5 0 0 0 3 0v-3"/><path d="M2.6 4.5v-9c1.6.6 2 2.6 2 4.5h-2"/>',
    club: '<path d="M-1.5 3.2V-3.6l4.5-1v6.3"/><circle cx="-2.8" cy="3.2" r="1.4"/><circle cx="1.7" cy="2.2" r="1.4"/>',
    family: '<path d="M0 4.2S-4.8 1-4.8-1.6A2.5 2.5 0 0 1 0-3.1a2.5 2.5 0 0 1 4.8 1.5C4.8 1 0 4.2 0 4.2z"/>',
    physio: '<path d="M-1.6-4.4h3.2v2.8h2.8v3.2h-2.8v2.8h-3.2v-2.8h-2.8v-3.2h2.8z"/>',
    agent: '<rect x="-4.6" y="-2" width="9.2" height="6" rx=".8"/><path d="M-1.8-2v-1.6h3.6V-2M-4.6 1h9.2"/>',
    cars: '<path d="M-4.8 2h9.6V-.2l-1.4-.6-1.4-2.4h-4L-3.4-.8l-1.4.6z"/><circle cx="-2.6" cy="2.4" r="1.1"/><circle cx="2.6" cy="2.4" r="1.1"/>',
    school: '<path d="M-5-1.4L0-4l5 2.6L0 1.2z"/><path d="M-2.8-.2v2.6c1.6 1.2 4 1.2 5.6 0V-.2M5-1.4v3.4"/>',
    airport: '<path d="M0-5c.8 0 1 .8 1 1.6v2.2l4 2.4v1.2l-4-1.2v2.4l1.4 1.1v1L0 5l-2.4.7v-1l1.4-1.1V1.2l-4 1.2V1.2l4-2.4v-2.2C-1-4.2-.8-5 0-5z"/>',
    lock: '<rect x="-3" y="-1" width="6" height="4.6" rx="1"/><path d="M-1.8-1v-1.3a1.8 1.8 0 0 1 3.6 0V-1"/>',
  };

  // sahip olunan araçlar: Alışveriş (mall), Arabalar uygulaması (items), lüks araçlar (lux) — hepsi garajda görünenlerle aynı
  function rides() {
    const p = Game.p, out = { car: null, light: null };
    try {
      const own = (p.mall && p.mall.own) || {};
      if (Object.values(own).some((x) => x && typeof x === 'object' && (x.t === 'car' || x.cat === 'auto'))) out.car = 'Araba';
      const items = (p.items || []).map((id) => (typeof ITEMS !== 'undefined' ? ITEMS.find((q) => q.id === id) : null)).filter(Boolean);
      if (!out.car && items.some((it) => it.art === 'car')) out.car = 'Araba';
      if (!out.car && (p.lux || []).some((id) => ['suv', 'sport', 'hyper'].indexOf(id) >= 0)) out.car = 'Araba';
      if (!out.car && items.some((it) => it.art === 'moto')) out.car = 'Motosiklet';
      if (items.some((it) => it.art === 'bike')) out.light = 'Bisiklet';
      else if (items.some((it) => it.art === 'scooter')) out.light = 'Scooter';
    } catch (e) { /* yok */ }
    return out;
  }
  function hasCar() { return !!rides().car; }
  Phone.rides = rides;
  function homeName() {
    try { if (typeof Home3D !== 'undefined' && Home3D.homeInfo) { const i = Home3D.homeInfo(); return { n: i.name, m2: i.m2 }; } } catch (e) { /* yok */ }
    return { n: 'Ev', m2: 0 };
  }

  // ---------- şehir üretimi ----------
  let CITY = null;
  function city() {
    // kulüp değişince (transfer) şehir de değişir; sokak futbolunda kulüp yok
    let club = '';
    try { club = Game.inStreet && Game.inStreet() ? '' : String(Game.state.clubId || ''); } catch (e) { club = ''; }
    const p = Game.p, key = (p.name || '') + (p.surname || '') + '|' + (p.shirt || 0) + '|' + club;
    if (CITY && CITY.key === key) return CITY;
    const R = rng(hash(key));
    // yollar
    const xs = [-20], ys = [-20];
    while (xs[xs.length - 1] < W + 20) xs.push(xs[xs.length - 1] + 54 + Math.floor(R() * 26));
    while (ys[ys.length - 1] < H + 20) ys.push(ys[ys.length - 1] + 62 + Math.floor(R() * 30));
    const mainX = 2 + Math.floor(R() * (xs.length - 4)), mainY = 2 + Math.floor(R() * (ys.length - 4));
    // nehir: haritayı yatay kesen kıvrımlı şerit
    const ry = H * (0.66 + R() * 0.1), amp = 16 + R() * 14, ph = R() * 6;
    const riverY = (x) => ry + Math.sin(x / 70 + ph) * amp;
    // bloklar
    const blocks = [];
    for (let i = 0; i < xs.length - 1; i++) {
      for (let j = 0; j < ys.length - 1; j++) {
        const x0 = xs[i] + 6, x1 = xs[i + 1] - 6, y0 = ys[j] + 6, y1 = ys[j + 1] - 6;
        const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
        if (Math.abs(cy - riverY(cx)) < 34) continue; // nehrin üstü
        const park = R() < 0.13;
        const bld = [];
        if (!park) {
          const n = 2 + Math.floor(R() * 4);
          for (let b = 0; b < n; b++) {
            const bw = 10 + R() * ((x1 - x0) * 0.42), bh = 10 + R() * ((y1 - y0) * 0.42);
            bld.push([x0 + 3 + R() * Math.max(1, x1 - x0 - bw - 6), y0 + 3 + R() * Math.max(1, y1 - y0 - bh - 6), bw, bh]);
          }
        }
        blocks.push({ i, j, x0, x1, y0, y1, park, bld });
      }
    }
    // konum ve ev: yol kavşakları (nehrin aynı yakasında, kenarlardan uzak)
    const okI = (i) => i >= 1 && i <= xs.length - 2, okJ = (j) => j >= 1 && j <= ys.length - 2 && xs[0] < W;
    const side = (j) => ys[j] < riverY(W / 2);
    let me = [Math.floor(xs.length / 2), 2], home = null;
    if (!side(me[1])) me[1] = 1;
    for (let t = 0; t < 60 && !home; t++) {
      const i = 1 + Math.floor(R() * (xs.length - 2)), j = 1 + Math.floor(R() * (ys.length - 2));
      const d = Math.abs(i - me[0]) + Math.abs(j - me[1]);
      if (okI(i) && okJ(j) && d >= 4 && d <= 7 && side(j) === side(me[1]) && xs[i] > 60 && xs[i] < W - 60 && ys[j] > 170 && ys[j] < H - 220) home = [i, j];
    }
    if (!home) home = [Math.max(1, me[0] - 2), Math.min(ys.length - 3, me[1] + 3)];
    // yakında yerleri: kalan bloklara dağıt
    const used = new Set([me.join(','), home.join(',')]);
    const spots = [];
    SOON.forEach((s, k) => {
      for (let t = 0; t < 40; t++) {
        const b = blocks[Math.floor(R() * blocks.length)];
        const id = b.i + ',' + b.j;
        if (used.has(id) || b.x0 < 24 || b.x1 > W - 24 || b.y0 < 150 || b.y1 > H - 170) continue;
        if (s.k === 'beach' && Math.abs((b.y0 + b.y1) / 2 - riverY((b.x0 + b.x1) / 2)) > 110) continue;
        used.add(id); spots.push(Object.assign({ x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, b }, s)); return;
      }
      // rastgele yer bulunamadı: boş bir bloğa yerleştir (sahil nehre en yakın olana); tohum tüketmez
      const ok = blocks.filter((b) => !used.has(b.i + ',' + b.j) && b.x0 >= 24 && b.x1 <= W - 24 && b.y0 >= 150 && b.y1 <= H - 170);
      const rd = (b) => Math.abs((b.y0 + b.y1) / 2 - riverY((b.x0 + b.x1) / 2));
      if (s.k === 'beach') ok.sort((u, v) => rd(u) - rd(v));
      const b = ok[s.k === 'beach' ? 0 : (k * 7) % Math.max(1, ok.length)];
      if (b) { used.add(b.i + ',' + b.j); spots.push(Object.assign({ x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, b }, s)); }
    });
    CITY = { key, xs, ys, mainX, mainY, riverY, blocks, me, home, spots };
    return CITY;
  }

  // ---------- konum: en son gidilen yer (ev ya da bir mekân) ----------
  function loc() { try { const l = Game.state.places && Game.state.places.loc; return l || 'home'; } catch (e) { return 'home'; } }
  // bir yerin iğnesi ve ona en yakın kavşak (hedefe göre köşe seçilir)
  function node(c, key, toward) {
    if (key === 'home') return { pin: null, n: c.home.slice(), xy: [c.xs[c.home[0]], c.ys[c.home[1]]] };
    const sp = c.spots.find((x) => x.k === key);
    if (!sp) return { pin: null, n: c.home.slice(), xy: [c.xs[c.home[0]], c.ys[c.home[1]]] };
    const cs = [[sp.b.i, sp.b.j], [sp.b.i + 1, sp.b.j], [sp.b.i, sp.b.j + 1], [sp.b.i + 1, sp.b.j + 1]], t = toward || c.home;
    cs.sort((u, v) => (Math.abs(u[0] - t[0]) + Math.abs(u[1] - t[1])) - (Math.abs(v[0] - t[0]) + Math.abs(v[1] - t[1])));
    return { pin: [sp.x, sp.y], n: cs[0], xy: [sp.x, sp.y] };
  }
  // ---------- rota: bulunduğun yerden hedefe, önce yatay sonra dikey, yollar boyunca ----------
  function route(c, sel) {
    const from0 = node(c, loc()), to = node(c, sel || 'home', from0.n), from = node(c, loc(), to.n);
    const [ai, aj] = from.n, [bi, bj] = to.n;
    const pts = [];
    if (from.pin) pts.push(from.pin);
    pts.push([c.xs[ai], c.ys[aj]], [c.xs[bi], c.ys[aj]], [c.xs[bi], c.ys[bj]]);
    if (to.pin) pts.push(to.pin);
    let len = 0; for (let k = 1; k < pts.length; k++) len += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
    return { pts, len };
  }
  // ulaşım: araba (varsa) en hızlısı; toplu taşıma bilet parası; yürümek enerji harcatır
  function eta(len) {
    const km = Math.max(0.6, len * 0.012);
    const out = [];
    const rd = rides();
    if (rd.car) out.push({ k: 'car', n: rd.car, m: Math.max(3, Math.round(km / 28 * 60 + 2)) });
    if (rd.light) out.push({ k: 'bike', n: rd.light, m: Math.max(4, Math.round(km / 14 * 60 + 1)), en: 1 });
    out.push({ k: 'bus', n: 'Toplu taşıma', m: Math.max(5, Math.round(km / 16 * 60 + 6)) });
    const wm = Math.max(6, Math.round(km / 5 * 60));
    out.push({ k: 'walk', n: 'Yürüyüş', m: wm, en: Math.max(2, Math.min(8, Math.round(wm / 8))) });
    return { km: Math.round(km * 10) / 10, modes: out };
  }
  function fare() { try { return Home3D.priceOf(3); } catch (e) { return 3; } }
  function modeOf(e) { const m = e.modes.find((x) => x.k === st.mode); return m || e.modes[0]; }
  function costTxt(m) {
    const money = (v) => (typeof U !== 'undefined' && U.money ? U.money(v) : String(v));
    if (m.k === 'bus') return `${tr('Bilet')} ${money(fare())}`;
    if (m.k === 'walk' || m.k === 'bike') return `${tr('Enerji')} -${m.en}`;
    return tr('Ücretsiz');
  }

  // ---------- çizim ----------
  function mapSvg(c) {
    const sp0 = c.spots.find((x) => x.k === st.sel), r = st.sel && st.sel !== loc() && (st.sel === 'home' || (isOpen(sp0) && !denied(sp0))) ? route(c, st.sel) : null;
    let s = `<rect x="-60" y="-60" width="${W + 120}" height="${H + 120}" fill="#1b2230"/>`;
    // nehir
    let rp = ''; for (let x = -60; x <= W + 60; x += 10) rp += `${x === -60 ? 'M' : 'L'}${x},${c.riverY(x).toFixed(1)} `;
    s += `<path d="${rp}" stroke="#14304b" stroke-width="58" fill="none"/><path d="${rp}" stroke="#173a5a" stroke-width="44" fill="none"/>`;
    // bloklar
    c.blocks.forEach((b) => {
      s += `<rect x="${b.x0}" y="${b.y0}" width="${b.x1 - b.x0}" height="${b.y1 - b.y0}" rx="4" fill="${b.park ? '#1d3a2c' : '#232c3c'}"/>`;
      if (b.park) s += `<circle cx="${(b.x0 + b.x1) / 2 - 8}" cy="${(b.y0 + b.y1) / 2}" r="5" fill="#24503a"/><circle cx="${(b.x0 + b.x1) / 2 + 9}" cy="${(b.y0 + b.y1) / 2 + 6}" r="4" fill="#24503a"/>`;
      else b.bld.forEach((q) => { s += `<rect x="${q[0].toFixed(1)}" y="${q[1].toFixed(1)}" width="${q[2].toFixed(1)}" height="${q[3].toFixed(1)}" rx="1.5" fill="#2a3447"/>`; });
    });
    // yollar (köprüler nehrin üstünden geçer)
    c.xs.forEach((x, i) => { const m = i === c.mainX; s += `<line x1="${x}" y1="-60" x2="${x}" y2="${H + 60}" stroke="${m ? '#6b5a32' : '#364257'}" stroke-width="${m ? 9 : 6}"/>`; if (m) s += `<line x1="${x}" y1="-60" x2="${x}" y2="${H + 60}" stroke="#a7863f" stroke-width="5"/>`; });
    c.ys.forEach((y, j) => { const m = j === c.mainY; s += `<line x1="-60" y1="${y}" x2="${W + 60}" y2="${y}" stroke="${m ? '#6b5a32' : '#364257'}" stroke-width="${m ? 9 : 6}"/>`; if (m) s += `<line x1="-60" y1="${y}" x2="${W + 60}" y2="${y}" stroke="#a7863f" stroke-width="5"/>`; });
    // rota
    if (r) {
      const d = r.pts.map((p, k) => `${k ? 'L' : 'M'}${p[0]},${p[1]}`).join(' ');
      s += `<path d="${d}" stroke="#0b3f8a" stroke-width="11" fill="none" stroke-linejoin="round" stroke-linecap="round"/><path class="pm-route" d="${d}" stroke="#4a9bff" stroke-width="6.5" fill="none" stroke-linejoin="round" stroke-linecap="round"/>`;
    }
    // yakında yerler
    c.spots.forEach((p) => {
      const on = st.sel === p.k;
      if (isOpen(p)) {
        const no = denied(p);
        s += `<g class="pm-pin open${on ? ' on' : ''}${no ? ' deny' : ''}" data-pm="${p.k}" transform="translate(${p.x.toFixed(1)},${p.y.toFixed(1)})"><circle r="${on ? 15 : 13}" fill="${p.c}" stroke="#fff" stroke-width="2.2"/><g stroke="#fff" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round">${ICO[p.k]}</g>${no ? `<g transform="translate(10,-10) scale(.8)"><circle r="5.5" fill="#1b2230"/><g stroke="#ff6b6b" stroke-width="1.3" fill="none">${ICO.lock}</g></g>` : ''}</g>`;
        return;
      }
      s += `<g class="pm-pin soon${on ? ' on' : ''}" data-pm="${p.k}" transform="translate(${p.x.toFixed(1)},${p.y.toFixed(1)})"><circle r="${on ? 13 : 11}" fill="#3b4558" stroke="${on ? '#fff' : '#1b2230'}" stroke-width="2"/><g stroke="#b8c2d6" stroke-width="1.4" fill="none" stroke-linecap="round" stroke-linejoin="round">${ICO[p.k]}</g><g transform="translate(8,-8) scale(.8)"><circle r="5.5" fill="#1b2230"/><g stroke="#ffd34d" stroke-width="1.3" fill="none">${ICO.lock}</g></g></g>`;
    });
    // ev
    const hx = c.xs[c.home[0]], hy = c.ys[c.home[1]], on = st.sel === 'home';
    s += `<g class="pm-pin home${on ? ' on' : ''}" data-pm="home" transform="translate(${hx},${hy})"><path d="M0 4 C -12 -8 -14 -14 -14 -20 a14 14 0 0 1 28 0 c0 6 -2 12 -14 24z" transform="translate(0,-6)" fill="#ff8a3d" stroke="#fff" stroke-width="2.2"/><g transform="translate(0,-26)" stroke="#fff" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round">${ICO.home}</g></g>`;
    // konumun
    const lp = node(c, loc()).xy, mx = lp[0], my = lp[1] + (loc() === 'home' ? 6 : 0);
    s += `<g class="pm-me" transform="translate(${mx},${my})"><circle class="pm-pulse" r="10" fill="#4a9bff" opacity=".35"/><circle r="8" fill="#fff"/><circle r="5.5" fill="#2f7dff"/></g>`;
    s += `<g class="pm-car" style="display:none"><circle r="8" fill="#fff"/><circle r="5.5" fill="#2f7dff"/></g>`;
    return `<svg class="pm-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice"><g class="pm-pan" transform="translate(${st.pan[0]},${st.pan[1]})">${s}</g></svg>`;
  }

  const MI = {
    car: '<path d="M5 16h14M6 16l1.5-5h9L18 16"/><circle cx="8" cy="17" r="1.6"/><circle cx="16" cy="17" r="1.6"/>',
    bus: '<rect x="6" y="4" width="12" height="13" rx="2"/><path d="M6 11h12M9 20v-3M15 20v-3"/>',
    bike: '<circle cx="6" cy="16" r="3.5"/><circle cx="18" cy="16" r="3.5"/><path d="M6 16l4-7h5l3 7M10 9l3 7h-3M14 6h2"/>',
    walk: '<circle cx="13" cy="4.5" r="1.8"/><path d="M11 21l2-6-2.5-3 1-4 3 3h3M10.5 12L8 14"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    pin: '<path d="M12 21s-6-5.5-6-11a6 6 0 0 1 12 0c0 5.5-6 11-6 11z"/><circle cx="12" cy="10" r="2"/>',
    go: '<path d="M5 12h12M13 6l6 6-6 6"/>',
  };
  const svgI = (k, c) => `<svg viewBox="0 0 24 24" fill="none" stroke="${c || 'currentColor'}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${MI[k]}</svg>`;

  // alt kart: üstte tutamak + başlık (sürüklenir), altta kayan içerik
  const wrap = (head, body) => `<div class="pm-shh"><i class="pm-grab"></i>${head}</div><div class="pm-shb">${body}</div>`;
  const xBtn = '<button type="button" class="pm-x" data-pm="x" aria-label="×">×</button>';
  // yol tarifi kartı: ulaşım seçenekleri dokunarak seçilir; bulunduğun yerse "Buradasın"
  function travel(c, key, destHtml, goLbl) {
    if (key === loc()) {
      return wrap(destHtml, `<p class="pm-meta"><b class="pm-here">${esc(tr('Buradasın'))}</b></p>
        <button type="button" class="pm-go" data-pm="go">${svgI('go')}<span>${esc(tr('İçeri gir'))}</span></button>`);
    }
    const r = route(c, key), e = eta(r.len), m = modeOf(e);
    return wrap(destHtml, `<div class="pm-modes">${e.modes.map((x) => `<button type="button" class="pm-mode${x.k === m.k ? ' on' : ''}" data-pm="mode:${x.k}">${svgI(x.k)}<b>${x.m} ${esc(tr('dk'))}</b></button>`).join('')}</div>
        <p class="pm-meta"><b>${m.m} ${esc(tr('dk'))}</b> · ${e.km} km · ${esc(tr(m.n))} · <span class="pm-cost">${esc(costTxt(m))}</span></p>
        <button type="button" class="pm-go" data-pm="go">${svgI('go')}<span>${esc(tr(goLbl))}</span></button>`);
  }
  function sheet(c) {
    const hn = homeName();
    if (st.sel === 'home') {
      return travel(c, 'home', `<div class="pm-dest"><span class="pm-dic home">${svgI('pin', '#fff')}</span><div><b>${esc(tr('Ev'))}</b><small>${esc(tr(hn.n))}${hn.m2 ? ` · ${hn.m2} m²` : ''}</small></div>${xBtn}</div>`, 'Eve git');
    }
    const sp = c.spots.find((x) => x.k === st.sel);
    const dic = (p) => `<span class="pm-dic" style="background:${p.c}"><svg viewBox="-8 -8 16 16" fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${ICO[p.k]}</svg></span>`;
    if (sp && isOpen(sp) && denied(sp)) {
      return wrap(`<div class="pm-dest">${dic(sp)}<div><b>${esc(tr(sp.n))}</b><small>${esc(tr(placeSub(sp)))}</small></div>${xBtn}</div>`,
        `<p class="pm-deny"><svg viewBox="-8 -8 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${ICO.lock}</svg><span>${esc(tr(denied(sp)))}</span></p>
        <button type="button" class="pm-go off" disabled aria-disabled="true">${svgI('go')}<span>${esc(tr('Giremezsin'))}</span></button>`);
    }
    if (sp && isOpen(sp)) {
      return travel(c, sp.k, `<div class="pm-dest">${dic(sp)}<div><b>${esc(tr(sp.n))}</b><small>${esc(tr(placeSub(sp)))}</small></div>${xBtn}</div>`, 'Yola çık');
    }
    if (sp) {
      return wrap(`<div class="pm-dest">${dic(sp)}<div><b>${esc(tr(sp.n))}</b><small>${esc(tr('Yakında açılacak'))}</small></div>${xBtn}</div>`,
        `<p class="pm-soon">${esc(tr('Bu mekân yakında haritaya eklenecek.'))}</p>`);
    }
    const r = route(c, 'home'), e = eta(r.len);
    return wrap(`<div class="pm-h">${esc(tr('Kayıtlı yerler'))}</div>`, `
      <button type="button" class="pm-row" data-pm="home"><span class="pm-dic home">${svgI('pin', '#fff')}</span><span><b>${esc(tr('Ev'))}</b><small>${esc(tr(hn.n))}</small></span><em>${loc() === 'home' ? esc(tr('Buradasın')) : `${modeOf(e).m} ${esc(tr('dk'))}`}</em></button>
      ${c.spots.filter(isOpen).map((p) => { const no = denied(p); return `<button type="button" class="pm-row${no ? ' deny' : ''}" data-pm="${p.k}">${dic(p)}<span><b>${esc(tr(p.n))}</b><small>${esc(tr(no || placeSub(p)))}</small></span><em>${no ? `<svg class="pm-lk" viewBox="-8 -8 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${ICO.lock}</svg>` : loc() === p.k ? esc(tr('Buradasın')) : `${modeOf(eta(route(c, p.k).len)).m} ${esc(tr('dk'))}`}</em></button>`; }).join('')}
      ${c.spots.some((p) => !isOpen(p)) ? `<div class="pm-h">${esc(tr('Yakında'))}</div>
      <div class="pm-soonl">${c.spots.filter((p) => !isOpen(p)).map((p) => `<button type="button" class="pm-chip" data-pm="${p.k}"><i style="background:${p.c}"></i>${esc(tr(p.n))}</button>`).join('')}</div>` : ''}`);
  }

  // ---------- alt kart yüksekliği: peek (yalnız başlık) / half / full ----------
  const SNAPS = ['peek', 'half', 'full'];
  const PMH = { peek: 'calc(100px + env(safe-area-inset-bottom, 0px))', half: '42%', full: '82%' };
  // seçili yerin rota kartı (ulaşım + "Yola çık") yarım durumda kaydırmadan sığsın: küçük ekranda biraz uzar
  const HALF_SEL = 'max(42%, calc(286px + env(safe-area-inset-bottom, 0px)))';
  const pmh = (s) => (s === 'half' && st.sel ? HALF_SEL : PMH[s]);
  let listSheet = 'peek'; // liste için kullanıcının son seçtiği yükseklik
  function sheetState() { return SNAPS.indexOf(st.sheet) >= 0 ? st.sheet : (st.sel ? 'half' : listSheet); }
  function setSheet(s, manual) { st.sheet = s; if (manual && !st.sel) listSheet = s; }
  // durumların piksel yükseklikleri (harita uygulamasının o anki boyuna göre)
  function snapPx(pm) {
    const h = pm.clientHeight || 720, out = {};
    const pr = document.createElement('div'); pm.appendChild(pr);
    SNAPS.forEach((s) => { pr.style.cssText = `position:absolute;visibility:hidden;height:${pmh(s)}`; out[s] = pr.offsetHeight; });
    pm.removeChild(pr);
    if (!out.peek) out.peek = 100;
    out.half = Math.max(out.peek, out.half || Math.round(h * 0.42)); out.full = Math.max(out.half, out.full || Math.round(h * 0.82));
    return out;
  }
  // haritanın görünen orta noktası (SVG oranı olarak): üstte arama+çipler, altta kart
  function visMid(s) {
    const pm = Phone.el && Phone.el.querySelector('.pm');
    const h = (pm && pm.clientHeight) || 720, top = 128;
    const sh = pm ? snapPx(pm)[s] : { peek: 100, half: h * 0.42, full: h * 0.82 }[s];
    return Math.max(top + 30, (top + h - sh) / 2) / h;
  }

  function view() {
    const c = city(), s = sheetState(), prev = st.shown;
    st.sheet = s; st.shown = s;
    // yükseklik değiştiyse eski yükseklikten yenisine kayarak geçsin (her çizimde tekrar oynamasın)
    if (prev && prev !== s) {
      requestAnimationFrame(() => {
        const sh = Phone.el && Phone.el.querySelector('.pm-sheet'), pm = sh && sh.closest('.pm');
        if (!sh || !sh.classList.contains('s-' + prev)) return;
        void sh.offsetHeight; sh.classList.remove('s-' + prev); sh.classList.add('s-' + s); pm.style.setProperty('--pmh', pmh(s)); pm.classList.toggle('pm-full', s === 'full');
      });
    }
    const s0 = prev && prev !== s ? prev : s;
    return `<div class="ph-appv pm${s0 === 'full' ? ' pm-full' : ''}" style="--pmh:${pmh(s0)}">${mapSvg(c)}
      <div class="pm-top"><button class="pm-back" data-ph-back type="button" aria-label="←">${svgI('back')}</button><div class="pm-search">${svgI('pin')}<span>${esc(tr('Nereye gidiyorsun?'))}</span></div></div>
      <div class="pm-chips"><button type="button" class="pm-chip${st.sel === 'home' ? ' on' : ''}" data-pm="home"><i style="background:#ff8a3d"></i>${esc(tr('Ev'))}</button>${c.spots.map((p, i) => ({ p, i, r: isOpen(p) ? (denied(p) ? 1 : 2) : 0 })).sort((a, b) => (b.r - a.r) || (a.i - b.i)).map(({ p, r }) => `<button type="button" class="pm-chip${r ? (st.sel === p.k ? ' on' : '') : ' dim'}${r === 1 ? ' deny' : ''}" data-pm="${p.k}"><i style="background:${p.c}"></i>${esc(tr(p.n))}${r === 1 ? `<svg class="pm-lk" viewBox="-8 -8 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${ICO.lock}</svg>` : ''}</button>`).join('')}</div>
      <button type="button" class="pm-loc" data-pm="loc" aria-label="⌖"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg></button>
      <div class="pm-sheet s-${s0}${st.sel ? ' sel' : ''}">${sheet(c)}</div><div class="ph-body pm-body"></div></div>`;
  }

  // ---------- eve git: mavi nokta rota boyunca kayar, sonra 3D ev açılır ----------
  function go() {
    if (st.going) return;
    const c = city(), sel = st.sel, sp = c.spots.find((x) => x.k === sel), el = Phone.el && Phone.el.querySelector('.pm');
    if (!el || (sel !== 'home' && !isOpen(sp))) return;
    const no = sel !== 'home' && denied(sp);
    if (no) { if (Game.toast) Game.toast(tr(no), 'bad'); Phone.render(); return; }
    const arrive = () => {
      st.going = false; st.sel = null; st.sheet = listSheet;
      try { Phone.app = null; if (Phone.close) Phone.close(); } catch (e2) { /* yok */ }
      if (sp) { if (typeof Places !== 'undefined') Places.open(sp.go); } else if (typeof Home3D !== 'undefined') Home3D.open({ from: 'map' });
    };
    if (sel === loc()) { st.going = true; return arrive(); } // zaten buradasın: doğrudan gir
    const r = route(c, sel), m = modeOf(eta(r.len)), p = Game.p;
    // yol masrafı: toplu taşıma bilet, yürüyüş enerji
    if (m.k === 'bus') { const f = fare(); if (p.money < f) { if (Game.toast) Game.toast(tr('Yeterli paran yok'), 'bad'); return; } p.money -= f; }
    if (m.k === 'walk' || m.k === 'bike') { if (p.energy < m.en + 5) { if (Game.toast) Game.toast(tr('Enerjin yetersiz'), 'bad'); return; } Player.addEnergy(p, -m.en); }
    try { Game.save(); } catch (e3) { /* yok */ }
    st.going = true;
    const car = el.querySelector('.pm-car'), me = el.querySelector('.pm-me'), btn = el.querySelector('.pm-go');
    if (btn) { btn.disabled = true; btn.classList.add('busy'); }
    if (me) me.style.display = 'none';
    if (car) car.style.display = '';
    const seg = []; let tot = 0;
    for (let k = 1; k < r.pts.length; k++) { const l = Math.hypot(r.pts[k][0] - r.pts[k - 1][0], r.pts[k][1] - r.pts[k - 1][1]); seg.push(l); tot += l; }
    const dur = m.k === 'car' ? 1000 : m.k === 'walk' ? 1900 : m.k === 'bike' ? 1300 : 1400, t0 = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - t0) / dur), e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      let d = e * tot, k = 0;
      while (k < seg.length - 1 && d > seg[k]) { d -= seg[k]; k++; }
      const a = r.pts[k], b = r.pts[k + 1], f = seg[k] ? Math.min(1, d / seg[k]) : 1;
      if (car) car.setAttribute('transform', `translate(${(a[0] + (b[0] - a[0]) * f).toFixed(1)},${(a[1] + (b[1] - a[1]) * f).toFixed(1)})`);
      if (t < 1) requestAnimationFrame(step);
      else setTimeout(arrive, 180);
    };
    requestAnimationFrame(step);
  }

  // görünen alanın ortası: üstte arama çubuğu, altta bilgi kartı var (kartın o anki yüksekliğine göre)
  function focus(x, y) { return clampPan(W / 2 - x, H * visMid(sheetState()) - y); }
  function panTo(g) { if (g) g.setAttribute('transform', `translate(${st.pan[0].toFixed(1)},${st.pan[1].toFixed(1)})`); }
  // seçili rotayı / konumu yeniden ortala (kart yüksekliği değişince)
  function refocus(c) {
    if (st.sel === 'home' || (st.sel && isOpen(c.spots.find((q) => q.k === st.sel)) && !denied(c.spots.find((q) => q.k === st.sel)))) {
      const r = route(c, st.sel), xs = r.pts.map((q) => q[0]), ys = r.pts.map((q) => q[1]);
      st.pan = focus((Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2);
      return true;
    }
    const spS = st.sel && c.spots.find((q) => q.k === st.sel);
    if (spS) { st.pan = focus(spS.x, spS.y); return true; }
    return false;
  }

  // ---------- alt kartı sürükleme: yalnız tutamak/başlık alanından; içerik kendi kayar ----------
  let sd = null, sheetTapAt = 0;
  function applySheet(sh, s) {
    const pm = sh.closest('.pm');
    SNAPS.forEach((x) => sh.classList.remove('s-' + x));
    sh.classList.add('s-' + s); sh.style.height = '';
    if (pm) { pm.style.setProperty('--pmh', pmh(s)); pm.classList.toggle('pm-full', s === 'full'); }
    st.shown = s;
    if (st.sel && pm && refocus(city())) panTo(pm.querySelector('.pm-pan'));
  }
  document.addEventListener('pointerdown', (e) => {
    const hd = e.target.closest && e.target.closest('.pm-shh');
    if (!hd || st.going || !Phone.open || Phone.app !== 'map') return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const sh = hd.closest('.pm-sheet'), pm = sh.closest('.pm');
    e.stopPropagation();
    sd = { y: e.clientY, h0: sh.offsetHeight, sh, hd, pm, snaps: snapPx(pm), s0: sheetState(), moved: false, pts: [[e.timeStamp, e.clientY]], btn: !!e.target.closest('button'), id: e.pointerId };
  }, true);
  document.addEventListener('pointermove', (e) => {
    if (!sd || e.pointerId !== sd.id) return;
    const dy = e.clientY - sd.y;
    if (!sd.moved && Math.abs(dy) < 6) return;
    // yakalama yalnız sürükleme başlayınca: dokunuşta düğmelerin (×) tıklaması bozulmasın
    if (!sd.moved) { sd.moved = true; sd.sh.classList.add('drag'); try { sd.hd.setPointerCapture(sd.id); } catch (e2) { /* yok */ } }
    e.preventDefault();
    const mn = sd.snaps.peek - 20, mx = sd.snaps.full + 20;
    const h = Math.max(mn, Math.min(mx, sd.h0 - dy));
    sd.sh.style.height = h + 'px'; sd.pm.style.setProperty('--pmh', h + 'px');
    sd.pts.push([e.timeStamp, e.clientY]); if (sd.pts.length > 6) sd.pts.shift();
  }, { passive: false });
  function sheetEnd(e) {
    if (!sd || (e && e.pointerId !== sd.id)) return;
    const d = sd; sd = null;
    d.sh.classList.remove('drag');
    let s;
    if (!d.moved) {
      if (d.btn || (e && e.type === 'pointercancel')) return; // düğmeye dokunuş: normal tıklama
      s = SNAPS[(SNAPS.indexOf(d.s0) + 1) % SNAPS.length]; // tutamağa dokunuş: sıradaki yükseklik
    } else {
      sheetTapAt = Date.now();
      const h = d.sh.offsetHeight, a = d.pts[0], b = d.pts[d.pts.length - 1];
      const v = (b[0] - a[0]) > 0 ? (b[1] - a[1]) / (b[0] - a[0]) : 0; // px/ms, + aşağı
      const i0 = SNAPS.indexOf(d.s0);
      if (Math.abs(v) > 0.45) {
        // hızlı fiske: bulunduğu yükseklikten o yöndeki sonraki duruma
        const cur = SNAPS.reduce((m, x) => (Math.abs(d.snaps[x] - h) < Math.abs(d.snaps[m] - h) ? x : m), d.s0);
        let ic = SNAPS.indexOf(cur);
        if (v < 0) ic = Math.max(ic, d.snaps[cur] <= h ? ic + 1 : ic); else ic = Math.min(ic, d.snaps[cur] >= h ? ic - 1 : ic);
        if (ic === i0 && Math.abs(h - d.h0) > 10) ic += v < 0 ? 1 : -1;
        s = SNAPS[Math.max(0, Math.min(2, ic))];
      } else s = SNAPS.reduce((m, x) => (Math.abs(d.snaps[x] - h) < Math.abs(d.snaps[m] - h) ? x : m), 'peek');
    }
    setSheet(s, true);
    applySheet(d.sh, s);
  }
  document.addEventListener('pointerup', sheetEnd, true);
  document.addEventListener('pointercancel', sheetEnd, true);

  // ---------- sürükleyerek gezinme ----------
  let drag = null;
  const clampPan = (x, y) => [Math.max(-90, Math.min(90, x)), Math.max(-140, Math.min(140, y))];
  document.addEventListener('pointerdown', (e) => {
    const svg = e.target.closest && e.target.closest('.pm-svg');
    if (!svg || st.going) return;
    const r = svg.getBoundingClientRect();
    drag = { x: e.clientX, y: e.clientY, p0: st.pan.slice(), k: W / Math.max(1, r.width), moved: false, svg };
  });
  document.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 6) return;
    drag.moved = true;
    st.pan = clampPan(drag.p0[0] + dx * drag.k, drag.p0[1] + dy * drag.k);
    const g = drag.svg.querySelector('.pm-pan'); if (g) g.setAttribute('transform', `translate(${st.pan[0].toFixed(1)},${st.pan[1].toFixed(1)})`);
  });
  document.addEventListener('pointerup', () => { if (drag && drag.moved) drag.justMoved = Date.now(); setTimeout(() => { drag = null; }, 0); });
  document.addEventListener('pointercancel', () => { drag = null; });

  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-pm]');
    if (!b || !Phone.open || Phone.app !== 'map' || st.going) return;
    if (drag && drag.justMoved && Date.now() - drag.justMoved < 300) return;
    if (Date.now() - sheetTapAt < 300 && b.closest('.pm-sheet')) return; // kart sürüklendi, tıklama sayılmaz
    const k = b.getAttribute('data-pm');
    if (k === 'go') return go();
    const c = city();
    if (k.indexOf('mode:') === 0) { st.mode = k.slice(5); Phone.render(); return; }
    if (k === 'x') { st.sel = null; st.sheet = listSheet; }
    else if (k === 'loc') { const lp = node(c, loc()).xy; st.pan = focus(lp[0], lp[1]); }
    else {
      st.sel = st.sel === k ? null : k;
      // seçilince kart yarım açılır (rota kartı tam görünsün); seçim kalkınca listenin son yüksekliği
      st.sheet = st.sel ? 'half' : listSheet;
      // seçilen yeri (ev için rotanın tamamını) haritanın görünen ortasına getir
      refocus(c);
    }
    Phone.render();
  });

  // ---------- stil ----------
  if (!document.getElementById('pmcss')) {
    const css = document.createElement('style'); css.id = 'pmcss';
    css.textContent = `
.ph-appv.pm{position:relative;overflow:hidden;background:#1b2230;height:100%}
.pm .pm-body{display:none}
.pm-svg{position:absolute;inset:0;width:100%;height:100%;touch-action:none;user-select:none;-webkit-user-select:none}
.pm-pin{cursor:pointer}
.pm-pin.home{filter:drop-shadow(0 3px 4px rgba(0,0,0,.5))}
.pm-pin.home.on path:first-child{fill:#ff6a1a}
.pm-pulse{animation:pmPulse 1.8s ease-out infinite;transform-origin:center;transform-box:fill-box}
@keyframes pmPulse{0%{transform:scale(.6);opacity:.55}100%{transform:scale(2.4);opacity:0}}
.pm-route{stroke-dasharray:10 7;animation:pmDash 1s linear infinite}
@keyframes pmDash{to{stroke-dashoffset:-17}}
.pm-top{position:absolute;left:10px;right:10px;top:42px;display:flex;gap:8px;align-items:center;z-index:2}
.pm-back{width:40px;height:40px;border-radius:50%;border:0;background:#232c3e;color:#fff;display:grid;place-items:center;box-shadow:0 4px 12px rgba(0,0,0,.35);flex:none}
.pm-back svg{width:20px;height:20px}
.pm-search{flex:1;height:40px;border-radius:20px;background:#232c3e;color:#9aa6bd;display:flex;align-items:center;gap:8px;padding:0 14px;font-size:14px;box-shadow:0 4px 12px rgba(0,0,0,.35)}
.pm-search svg{width:18px;height:18px;color:#ff8a3d;flex:none}
.pm-chips{position:absolute;left:0;right:0;top:90px;display:flex;gap:6px;padding:0 10px;overflow-x:auto;scrollbar-width:none;z-index:2}
.pm-chips::-webkit-scrollbar{display:none}
.pm-chip{flex:none;display:inline-flex;align-items:center;gap:6px;height:30px;padding:0 12px;border-radius:15px;border:0;background:#232c3e;color:#e9edf5;font-size:12.5px;font-weight:600;box-shadow:0 3px 8px rgba(0,0,0,.3)}
.pm-chip i{width:8px;height:8px;border-radius:50%}
.pm-chip.on{background:#ff8a3d;color:#fff}.pm-chip.on i{background:#fff!important}
.pm-chip.dim{color:#8e99ae}
.pm-loc{position:absolute;right:12px;bottom:calc(var(--pmh,170px) + 12px);transition:bottom .28s cubic-bezier(.2,.8,.2,1),opacity .2s;width:42px;height:42px;border-radius:50%;border:0;background:#232c3e;color:#4a9bff;display:grid;place-items:center;box-shadow:0 4px 12px rgba(0,0,0,.35);z-index:2}
.pm-loc svg{width:20px;height:20px}
.pm-full .pm-loc{opacity:0;pointer-events:none}
.pm-sheet{position:absolute;left:0;right:0;bottom:0;display:flex;flex-direction:column;background:#141a26;border-radius:20px 20px 0 0;box-shadow:0 -8px 24px rgba(0,0,0,.4);z-index:3;color:#e9edf5;overflow:hidden;transition:height .28s cubic-bezier(.2,.8,.2,1)}
.pm-sheet.s-peek{height:calc(100px + env(safe-area-inset-bottom, 0px))}.pm-sheet.s-half{height:42%}.pm-sheet.s-half.sel{height:${HALF_SEL}}.pm-sheet.s-full{height:82%}
.pm-sheet.drag{transition:none}
.pm-shh{flex:none;padding:8px 16px 4px;touch-action:none;cursor:grab;user-select:none;-webkit-user-select:none}
.pm-sheet.drag .pm-shh{cursor:grabbing}
.pm-shb{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;padding:2px 16px calc(66px + env(safe-area-inset-bottom, 0px))}
.pm-shb>.pm-row+.pm-row{margin-top:6px}
.pm-grab{display:block;width:38px;height:4px;border-radius:2px;background:#3a4458;margin:0 auto 10px;box-sizing:content-box;padding:6px 40px;margin:-6px auto 4px;background-clip:content-box}
.pm-h{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#7f8aa1;margin:6px 0 8px;font-weight:700}
.pm-row{width:100%;display:flex;align-items:center;gap:12px;background:#1d2534;border:0;border-radius:14px;padding:10px 12px;color:inherit;text-align:left}
.pm-row span:nth-child(2){flex:1;display:flex;flex-direction:column}
.pm-row b,.pm-dest b{font-size:15px}
.pm-row small,.pm-dest small{color:#8e99ae;font-size:12px}
.pm-row em{font-style:normal;color:#4a9bff;font-weight:700;font-size:13px}
.pm-dic{width:38px;height:38px;border-radius:50%;display:grid;place-items:center;flex:none;background:#3b4558}
.pm-dic.home{background:#ff8a3d}
.pm-dic svg{width:20px;height:20px}
.pm-soonl{display:flex;flex-wrap:wrap;gap:6px}
.pm-soonl .pm-chip{box-shadow:none;background:#1d2534;color:#8e99ae}
.pm-dest{display:flex;align-items:center;gap:12px}
.pm-dest>div{flex:1;display:flex;flex-direction:column}
.pm-x{width:32px;height:32px;border-radius:50%;border:0;background:#232c3e;color:#c5cddc;font-size:20px;line-height:1}
.pm-modes{display:flex;gap:6px;margin:14px 0 8px}
.pm-mode{flex:1;display:flex;align-items:center;justify-content:center;gap:6px;height:40px;border-radius:12px;border:1px solid transparent;background:#1d2534;color:#9aa6bd;font-size:12.5px;font-family:inherit}
.pm-mode svg{width:18px;height:18px}
.pm-mode.on{background:#16335e;color:#8cc0ff;border-color:#4a9bff}.pm-cost{color:#ffcf3f}.pm-here{color:#4a9bff!important}
.pm-meta{margin:6px 2px 12px;color:#9aa6bd;font-size:13px}.pm-meta b{color:#2fd17a;font-size:16px}
.pm-go{width:100%;height:48px;border:0;border-radius:24px;background:#2f7dff;color:#fff;font-weight:800;font-size:16px;display:flex;align-items:center;justify-content:center;gap:8px;box-shadow:0 6px 16px rgba(47,125,255,.4)}
.pm-go svg{width:20px;height:20px}
.pm-go.busy{opacity:.7}
.pm-soon{color:#9aa6bd;font-size:13px;margin:12px 2px 0}
.pm-pin.deny>circle{opacity:.55}
.pm-deny{display:flex;align-items:center;gap:8px;margin:14px 2px 12px;padding:10px 12px;border-radius:12px;background:#2a1d24;color:#ff8f8f;font-size:13.5px;font-weight:600}
.pm-deny svg{width:18px;height:18px;flex:none}
.pm-go.off{background:#2a3346;color:#7f8aa1;box-shadow:none;cursor:not-allowed}
.pm-row.deny{opacity:.6}.pm-row.deny small{color:#ff8f8f}.pm-row.deny em{color:#ff8f8f}
.pm-lk{width:16px;height:16px;display:block}
.pm-chip.deny{color:#8e99ae}.pm-chip .pm-lk{width:13px;height:13px;color:#ff8f8f}.pm-chip.on .pm-lk{color:#fff}
`;
    document.head.appendChild(css);
  }

  Phone.ext = Phone.ext || [];
  Phone.views = Phone.views || {};
  const ic = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/></svg>';
  Phone.ext.unshift({ k: 'map', n: 'Harita', bg: 'linear-gradient(145deg,#4a9bff,#1f5fd6 60%,#2fae6b)', ic, on: () => !!(Game.state && Game.state.player) });
  Phone.views.map = view;
})();
