// 3D Evim (1.0.32): oyuncunun yaşadığı ev, üç boyutlu. Satın aldığın evin büyüklüğüne göre oda büyür,
// Alışveriş'ten aldığın eşyalar ve evdeki mobilya mağazasından aldıkların yerleştirilir; karakter evde yürür
// ve eşyalarla haftada bir küçük aktiviteler yapar. three.js yalnız ev ilk açıldığında yüklenir (açılışı yavaşlatmaz).
const Home3D = (() => {
  const SRC3 = 'js/vendor/three.min.js', SRCM = 'js/home3d-models.js', SRCC = 'js/home3d-char.js';
  let loading = null;
  function addScript(src) {
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src; s.async = true;
      s.onload = () => res(); s.onerror = () => rej(new Error('yüklenemedi: ' + src));
      document.head.appendChild(s);
    });
  }
  function load() {
    if (window.THREE && window.HomeModels) return Promise.resolve();
    if (!loading) {
      loading = (window.THREE ? Promise.resolve() : addScript(SRC3)).then(() => (window.HomeModels ? null : addScript(SRCM)))
        .then(() => (window.HomeChar ? null : addScript(SRCC).catch(() => null)));
      loading.catch(() => { loading = null; });
    }
    return loading;
  }

  // ---------- katalog ----------
  // m: model, n: ad, usd: fiyat (dolar tabanı), c: konfor, w×d: zemin
  const SHOP = [
    { m: 'plant', n: 'Saksı bitkisi', usd: 60, c: 1, w: 1, d: 1 },
    { m: 'rug', n: 'Halı', usd: 250, c: 2, w: 3, d: 2, walk: true },
    { m: 'armchair', n: 'Berjer', usd: 400, c: 3, w: 1, d: 1 },
    { m: 'beanbag', n: 'Armut koltuk', usd: 150, c: 2, w: 1, d: 1 },
    { m: 'bookshelf', n: 'Kitaplık', usd: 500, c: 2, w: 2, d: 1 },
    { m: 'desk', n: 'Çalışma masası', usd: 600, c: 2, w: 2, d: 1 },
    { m: 'dining', n: 'Yemek masası', usd: 900, c: 3, w: 2, d: 2 },
    { m: 'trophy', n: 'Kupa dolabı', usd: 1500, c: 4, w: 2, d: 1 },
    { m: 'jersey', n: 'Çerçeveli forma', usd: 350, c: 2, w: 1, d: 1 },
    { m: 'minigoal', n: 'Mini kale', usd: 300, c: 1, w: 2, d: 1 },
    { m: 'treadmill', n: 'Koşu bandı', usd: 2200, c: 1, w: 1, d: 2 },
    { m: 'weights', n: 'Ağırlık sehpası', usd: 1400, c: 1, w: 2, d: 1 },
    { m: 'icebath', n: 'Buz banyosu', usd: 1800, c: 2, w: 1, d: 1 },
    { m: 'aquarium', n: 'Akvaryum', usd: 1200, c: 4, w: 2, d: 1 },
    { m: 'fireplace', n: 'Şömine', usd: 4000, c: 6, w: 2, d: 1 },
    { m: 'piano', n: 'Piyano', usd: 6000, c: 5, w: 2, d: 1 },
    { m: 'homebar', n: 'Ev barı', usd: 3500, c: 4, w: 2, d: 1 },
    { m: 'pooltable', n: 'Bilardo masası', usd: 5000, c: 5, w: 3, d: 2 },
  ];
  // Alışveriş'teki ürün türü → 3D model
  const MALLMAP = {
    sofa: { m: 'sofa', w: 2, d: 1, c: 4 }, painting: { m: 'painting', w: 1, d: 1, c: 2 }, lamp: { m: 'lamp', w: 1, d: 1, c: 2 },
    coffee: { m: 'coffee', w: 1, d: 1, c: 2 }, gamechair: { m: 'gamechair', w: 1, d: 1, c: 2 }, tv: { m: 'tv', w: 2, d: 1, c: 3 },
    console: { m: 'console', w: 1, d: 1, c: 2 }, speaker: { m: 'speaker', w: 1, d: 1, c: 2 }, guitar: { m: 'guitar', w: 1, d: 1, c: 2 },
    chess: { m: 'chess', w: 1, d: 1, c: 2 }, bike: { m: 'bike', w: 1, d: 2, c: 1 },
  };
  const BASE = {
    bed: { m: 'bed', n: 'Yatak', w: 2, d: 3, c: 3 }, bedKid: { m: 'bedKid', n: 'Yatak', w: 1, d: 2, c: 2 },
    nightstand: { m: 'nightstand', n: 'Komodin', w: 1, d: 1, c: 1 }, coffeetable: { m: 'coffeetable', n: 'Sehpa', w: 1, d: 1, c: 1 },
    bathtub: { m: 'bathtub', n: 'Küvet', w: 2, d: 1, c: 2 }, toilet: { m: 'toilet', n: 'Tuvalet', w: 1, d: 1, c: 0 }, vanity: { m: 'vanity', n: 'Lavabo', w: 1, d: 1, c: 1 },
    shower: { m: 'shower', n: 'Duş', w: 1, d: 1, c: 1 }, washer: { m: 'washer', n: 'Çamaşır makinesi', w: 1, d: 1, c: 0 }, kitchenIsland: { m: 'kitchenIsland', n: 'Mutfak adası', w: 2, d: 1, c: 2 },
    fridge: { m: 'fridge', n: 'Buzdolabı', w: 1, d: 1, c: 1 }, kitchen: { m: 'kitchen', n: 'Mutfak', w: 3, d: 1, c: 2 },
    wardrobe: { m: 'wardrobe', n: 'Gardırop', w: 2, d: 1, c: 1 }, desk: { m: 'desk', n: 'Çalışma masası', w: 2, d: 1, c: 1 },
  };
  const NAMES = { sofa: 'Koltuk', painting: 'Tablo', lamp: 'Abajur', coffee: 'Kahve makinesi', gamechair: 'Oyuncu koltuğu', tv: 'Televizyon', console: 'Oyun konsolu', speaker: 'Hoparlör', guitar: 'Gitar', chess: 'Satranç takımı', bike: 'Bisiklet' };
  SHOP.forEach((f) => { NAMES[f.m] = f.n; });
  Object.keys(BASE).forEach((k) => { NAMES[k] = BASE[k].n; });

  // Aktiviteler: haftada bir (aynı türden eşyalar tek hak paylaşır)
  // ap: 1 aksiyon hakkı harcar; stat: o stata ek antrenman
  const ACTS = {
    bed: { t: 'Uyu', d: 'Enerji toplar; evin konforu arttıkça daha çok', k: 'sleep' },
    bedKid: { t: 'Uyu', d: 'Enerji toplar; evin konforu arttıkça daha çok', k: 'sleep' },
    sofa: { t: 'Dinlen', d: 'Enerji +6 · Moral +2', k: 'rest' }, armchair: { t: 'Dinlen', d: 'Enerji +6 · Moral +2', k: 'rest' }, beanbag: { t: 'Dinlen', d: 'Enerji +6 · Moral +2', k: 'rest' },
    tv: { t: 'Maç izle', d: 'Rakipleri izle · Moral +3', k: 'tv' },
    console: { t: 'Oyun oyna', d: 'Moral +4', k: 'game' }, gamechair: { t: 'Oyun oyna', d: 'Moral +4', k: 'game' },
    fridge: { t: 'Atıştır', d: 'Enerji +5', k: 'eat' }, kitchen: { t: 'Yemek yap', d: 'Sağlıklı beslen · Enerji +8', k: 'cook' }, coffee: { t: 'Kahve iç', d: 'Enerji +5', k: 'coffee' },
    treadmill: { t: 'Koşu bandı', d: 'Hız antrenmanı', k: 'run', ap: 1, stat: 'pace' },
    bike: { t: 'Bisiklet sür', d: 'Hız ve kondisyon', k: 'run', ap: 1, stat: 'pace' },
    weights: { t: 'Ağırlık çalış', d: 'Fizik antrenmanı', k: 'lift', ap: 1, stat: 'physical' },
    minigoal: { t: 'Şut çalış', d: 'Şut antrenmanı', k: 'shoot', ap: 1, stat: 'shooting' },
    icebath: { t: 'Buz banyosu', d: 'Toparlan · Enerji +10', k: 'ice' },
    trophy: { t: 'Kupalarına bak', d: 'Moral +3', k: 'trophy' }, jersey: { t: 'Formana bak', d: 'Moral +2', k: 'jersey' },
    guitar: { t: 'Gitar çal', d: 'Moral +4', k: 'music' }, piano: { t: 'Piyano çal', d: 'Moral +4', k: 'music' },
    chess: { t: 'Satranç oyna', d: 'Moral +2', k: 'chess' }, bookshelf: { t: 'Kitap oku', d: 'Moral +2', k: 'read' },
    desk: { t: 'Maç videosu izle', d: 'Hocanla ilişki +2', k: 'video' }, wardrobe: { t: 'Şık giyin', d: 'Moral +1', k: 'dress' },
    aquarium: { t: 'Balıkları izle', d: 'Enerji +3 · Moral +2', k: 'calm' }, fireplace: { t: 'Şöminede ısın', d: 'Enerji +3 · Moral +2', k: 'calm' },
    pooltable: { t: 'Bilardo oyna', d: 'Moral +3', k: 'pool' }, homebar: { t: 'Meyve kokteyli', d: 'Moral +2', k: 'bar' },
    speaker: { t: 'Müzik aç', d: 'Moral +2', k: 'speaker' },
    bathtub: { t: 'Banyo yap', d: 'Rahatla · Enerji +6', k: 'bath' }, shower: { t: 'Duş al', d: 'Tazelen · Enerji +4', k: 'shower' },
    kitchenIsland: { t: 'Kahvaltı hazırla', d: 'Enerji +5 · Moral +1', k: 'breakfast' },
  };
  const ICON = { sleep: '🛏️', rest: '🛋️', tv: '📺', game: '🎮', eat: '🧃', cook: '🍳', coffee: '☕', run: '🏃', lift: '🏋️', shoot: '⚽', ice: '🧊', trophy: '🏆', jersey: '👕', music: '🎵', chess: '♟️', read: '📚', video: '💻', dress: '👔', calm: '🐠', pool: '🎱', bar: '🍹', speaker: '🔊', bath: '🛁', shower: '🚿', breakfast: '🥐' };
  // aktivitede karakterin pozu ve eşyaya göre yeri (on: eşyanın üstünde, dz: eşyanın önüne doğru kayma)
  const POSE = {
    sleep: { p: 'lie', on: true }, rest: { p: 'sit', on: true, dz: 0.08 }, game: { p: 'sit', on: true, dz: 0.05, only: ['gamechair'] },
    run: { p: 'run', on: true, only: ['treadmill'] }, lift: { p: 'lift' }, shoot: { p: 'kick' }, music: { p: 'play' }, trophy: { p: 'cheer' }, jersey: { p: 'cheer' },
    cook: { p: 'cook' }, breakfast: { p: 'cook' }, tv: { p: 'watch' }, calm: { p: 'watch' }, video: { p: 'watch' }, pool: { p: 'watch' }, speaker: { p: 'wave' },
    eat: { p: 'snack' }, coffee: { p: 'drink' }, chess: { p: 'think' }, read: { p: 'read' }, dress: { p: 'dress' }, bar: { p: 'barista' }, shower: { p: 'shower' }, bath: { p: 'shower' }, ice: { p: 'cold' },
  };
  // eşyanın tercih ettiği oda
  const PREF = {
    bed: 'bed', bedKid: 'room', nightstand: 'bed', wardrobe: 'bed', desk: 'office', bookshelf: 'office',
    kitchen: 'kitchen', fridge: 'kitchen', coffee: 'kitchen', dining: 'kitchen', kitchenIsland: 'kitchen', homebar: 'kitchen', washer: 'bath',
    bathtub: 'bath', toilet: 'bath', vanity: 'bath', shower: 'bath', icebath: 'bath',
    treadmill: 'gym', weights: 'gym', minigoal: 'gym', bike: 'gym', trophy: 'gym', jersey: 'gym',
  };

  // ---------- kayıt ----------
  const S = () => {
    const s = Game.state;
    if (!s.home3d || typeof s.home3d !== 'object') s.home3d = {};
    const h = s.home3d;
    if (!h.lay) h.lay = {};
    if (!h.furn) h.furn = [];
    if (!h.fid) h.fid = 1;
    if (!h.used) h.used = { w: '', k: {} };
    return h;
  };
  const weekKey = () => `${Game.state.season.year}-${Game.state.season.round}`;
  function usedNow() { const h = S(); if (h.used.w !== weekKey()) h.used = { w: weekKey(), k: {} }; return h.used.k; }

  function priceOf(usd) {
    try {
      const C = U.CUR[U.cur()] || U.CUR.TRY, intl = usd / U.USD_IN, loc = intl * C.rate;
      const mag = Math.pow(10, Math.max(0, Math.floor(Math.log10(loc)) - 1));
      return Math.max(1, Math.round(loc / mag) * mag) / C.rate;
    } catch (e) { return usd; }
  }

  // ---------- ev bilgisi ----------
  const THEMES = {
    '-1': { floor: ['wood', '#b98c62'], wall: '#dfe9f5' },
    '-2': { floor: ['wood', '#9c7552'], wall: '#e9e2d6' },
    0: { floor: ['wood', '#a8754b'], wall: '#ecdcd0' }, 7: { floor: ['concrete', '#6d6e73'], wall: '#b9674f' },
    5: { floor: ['wood', '#d9c3a0'], wall: '#f3f1ea' }, 4: { floor: ['wood', '#6f4a2f'], wall: '#d8c2a2' },
    2: { floor: ['marble', '#efeae6'], wall: '#f4f4f2' }, 1: { floor: ['marble', '#3a3b40'], wall: '#e7e3dc' },
    3: { floor: ['checker', '#efe8dc', '#2b2a2f'], wall: '#efe2c8' }, 6: { floor: ['wood', '#c79a63'], wall: '#f5efe2' },
  };
  // oda planı: ev büyüdükçe yatak odası, mutfak, salon, banyo, çalışma ve spor odası eklenir
  const ROOMN = { room: 'Odan', bed: 'Yatak odası', kitchen: 'Mutfak', living: 'Salon', bath: 'Banyo', gym: 'Spor odası', office: 'Çalışma odası' };
  function planRooms(N, kid) {
    if (kid) return [{ k: 'room', x: 0, y: 0, w: N, d: N }];
    const a = Math.round(N * 0.42);
    if (N <= 6) return [{ k: 'bed', x: 0, y: 0, w: a, d: N }, { k: 'living', x: a, y: 0, w: N - a, d: N }];
    const b = Math.round(N * 0.55);
    if (N === 7) return [{ k: 'bed', x: 0, y: 0, w: a, d: b }, { k: 'bath', x: 0, y: b, w: a, d: N - b }, { k: 'living', x: a, y: 0, w: N - a, d: N }];
    const c = Math.round(N * 0.38);
    const out = [{ k: 'bed', x: 0, y: 0, w: a, d: b }, { k: 'bath', x: 0, y: b, w: a, d: N - b }];
    if (N >= 10) {
      const ka = Math.ceil((N - a) / 2);
      out.push({ k: 'kitchen', x: a, y: 0, w: ka, d: c }, { k: 'gym', x: a + ka, y: 0, w: N - a - ka, d: c });
      if (N >= 11) { out[1] = { k: 'bath', x: 0, y: b, w: a, d: 3 }; out.push({ k: 'office', x: 0, y: b + 3, w: a, d: N - b - 3 }); }
    } else out.push({ k: 'kitchen', x: a, y: 0, w: N - a, d: c });
    out.push({ k: 'living', x: a, y: c, w: N - a, d: N - c });
    return out;
  }
  function homeInfo() {
    const p = Game.state.player;
    let h = null;
    try { h = typeof Mall !== 'undefined' && Mall.homeOf ? Mall.homeOf() : null; } catch (e) { h = null; }
    // Yıldız Hayatı ev kademesi (js/starlife-lv.js): Evim Emlak'taki evden büyükse o kullanılır
    let sl = null;
    try { sl = typeof StarLv !== 'undefined' && StarLv.house ? StarLv.house() : null; } catch (e) { sl = null; }
    if (sl && !(h && ((h.spec && h.spec.m2) || 100) >= sl.m2)) return { key: sl.key, name: sl.name, m2: sl.m2, n: sl.n, v: sl.v, kid: false, rooms: planRooms(sl.n, false) };
    if (h) {
      const m2 = (h.spec && h.spec.m2) || 100, v = h.art ? h.art.v : 0;
      const n = m2 <= 100 ? 7 : m2 <= 150 ? 8 : m2 <= 230 ? 9 : m2 <= 450 ? 10 : 11;
      return { key: h.id, name: `${h.tn} · ${h.bn}`, m2, n, v, kid: false, rooms: planRooms(n, false) };
    }
    if (p.age <= 17 || Game.isYouth() || Game.inStreet()) return { key: 'room', name: 'Çocukluk odan', m2: 14, n: 5, v: -1, kid: true, rooms: planRooms(5, true) };
    return { key: 'rent', name: 'Kiralık daire', m2: 55, n: 6, v: -2, kid: false, rooms: planRooms(6, false) };
  }

  // kullanılabilir tüm eşyalar (temel, Alışveriş, ev mağazası)
  function sources(info) {
    const out = [];
    const has = (k) => info.rooms.some((r) => r.k === k);
    const base = info.kid ? ['bedKid', 'wardrobe', 'desk'] : ['bed', 'nightstand', 'wardrobe', 'kitchen', 'fridge', 'coffeetable'];
    if (!info.kid && has('bath')) base.push('bathtub', 'toilet', 'vanity');
    if (!info.kid && info.n >= 9) base.push('kitchenIsland', 'washer');
    if (!info.kid && !has('bath') && info.n >= 6) base.push('shower');
    base.forEach((k) => out.push({ id: 'b:' + k, m: BASE[k].m, w: BASE[k].w, d: BASE[k].d, c: BASE[k].c, base: true }));
    try {
      if (typeof Mall !== 'undefined' && Mall.byId) {
        const own = (Game.p.mall && Game.p.mall.own) || null;
        const ids = own ? Object.keys(own) : [];
        ids.forEach((id) => {
          let it = null;
          try { it = Mall.byId(id); } catch (e) { it = null; }
          if (!it && own[id] && typeof own[id] === 'object') it = own[id];
          const parts = id.split('.');
          const t = (it && it.t) || parts[1];
          const mp = MALLMAP[t];
          if (!mp) return;
          if (!it) { const br = (Mall.brands || []).find((b) => b.id === parts[0]); it = { t, seg: br ? br.seg : 'eco', bn: br ? br.n : '' }; }
          const tier = { eco: 0, mid: 1, prem: 2, lux: 3 }[it.seg] || 0;
          out.push({ id: 'm:' + id, m: mp.m, w: mp.w, d: mp.d, c: Math.round(mp.c * (1 + tier * 0.5)), tier, col: it.art && it.art.c, label: it.bn ? `${NAMES[mp.m]} · ${it.bn}` : NAMES[mp.m] });
        });
      }
    } catch (e) { /* Alışveriş yoksa geç */ }
    S().furn.forEach((f) => {
      const d = SHOP.find((x) => x.m === f.m);
      if (d) out.push({ id: 's:' + f.id, m: d.m, w: d.w, d: d.d, c: d.c, walk: d.walk, col: f.col });
    });
    return out;
  }

  // ---------- 3D ----------
  let T = null, R = null; // R: açık sahnenin durumu
  const FACES = [[0, 1], [1, 0], [0, -1], [-1, 0]];
  const MC = {}, GC = {}, TEX = {};
  const clampv = (v, a) => Math.max(-a, Math.min(a, v));
  function mat(col, r, m, em, ei) {
    r = r == null ? 0.7 : r; m = m || 0;
    const k = [col, r, m, em, ei].join('|');
    if (!MC[k]) { MC[k] = new T.MeshStandardMaterial({ color: col, roughness: r, metalness: m }); if (em) { MC[k].emissive = new T.Color(em); MC[k].emissiveIntensity = ei == null ? 1 : ei; } MC[k].userData.cached = true; }
    return MC[k];
  }
  function mesh(geo, mt, x, y, z) { const m = new T.Mesh(geo, mt); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; return m; }
  function rbox(w, h, d, r) {
    r = Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001);
    const k = [w, h, d, r].map((v) => v.toFixed(3)).join();
    if (GC[k]) return GC[k];
    const g = new T.BoxGeometry(w, h, d, 3, 3, 3), p = g.attributes.position, nm = g.attributes.normal, v = new T.Vector3(), c = new T.Vector3(), ix = w / 2 - r, iy = h / 2 - r, iz = d / 2 - r;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i); c.set(clampv(v.x, ix), clampv(v.y, iy), clampv(v.z, iz));
      const dv = v.clone().sub(c), L = dv.length();
      if (L > 1e-6) { dv.divideScalar(L); const q = c.clone().add(dv.clone().multiplyScalar(r)); p.setXYZ(i, q.x, q.y, q.z); nm.setXYZ(i, dv.x, dv.y, dv.z); }
    }
    g.userData.cached = true; GC[k] = g; return g;
  }
  function bgeo(w, h, d, o) { const mn = Math.min(w, h, d); if (o.rd) return rbox(w, h, d, o.rd); if (mn >= 0.06 && !o.sharp) return rbox(w, h, d, Math.min(0.03, mn * 0.22)); return new T.BoxGeometry(w, h, d); }
  function B(g, w, h, d, x, y, z, col, o) { o = o || {}; const m = mesh(bgeo(w, h, d, o), o.mat || mat(col, o.r == null ? 0.7 : o.r, o.m || 0, o.em, o.ei), x, y + h / 2, z); g.add(m); return m; }
  function Cy(g, rt, rb, h, x, y, z, col, o) { o = o || {}; const m = mesh(new T.CylinderGeometry(rt, rb, h, o.seg || 16), o.mat || mat(col, o.r == null ? 0.6 : o.r, o.m || 0, o.em, o.ei), x, y + h / 2, z); g.add(m); return m; }
  function Sp(g, r, x, y, z, col, o) { o = o || {}; const m = mesh(new T.SphereGeometry(r, o.seg || 14, o.seg ? Math.ceil(o.seg * 0.7) : 10), o.mat || mat(col, o.r == null ? 0.6 : o.r, o.m || 0, o.em, o.ei), x, y, z); g.add(m); return m; }
  function shade(hex, f) { const c = new T.Color(hex); c.multiplyScalar(f); return '#' + c.getHexString(); }
  function ctex(w, h, fn) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); fn(g, w, h); const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4; return t; }
  function textTex(lines, bg, fg, w, h, opts) {
    opts = opts || {};
    return ctex(w, h, (g) => {
      g.fillStyle = bg; g.fillRect(0, 0, w, h);
      const arr = String(lines).split('\n');
      g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
      const fs = opts.fs || Math.min(h / (arr.length + 1.2), w / (Math.max.apply(null, arr.map((a) => a.length)) * 0.62));
      g.font = `700 ${fs}px Barlow, sans-serif`;
      arr.forEach((a, i) => g.fillText(a, w / 2, h * (opts.ty || 0.5) + (i - (arr.length - 1) / 2) * fs * 1.1));
    });
  }
  const H = () => ({ T, mat, B, Cy, Sp, mesh, shade, textTex });
  function noise(g, w, h, a, n, sz) { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${(Math.random() * a).toFixed(3)})`; g.fillRect(Math.random() * w, Math.random() * h, sz || 2, sz || 2); } }
  // zemin dokusu: 1 m²'lik parça, odaya döşenir (RepeatWrapping)
  function floorTex(kind, col, col2) {
    const key = kind + col + (col2 || '');
    if (TEX[key]) return TEX[key];
    const S2 = 256;
    const tx = ctex(S2, S2, (g, w, h) => {
      g.fillStyle = col; g.fillRect(0, 0, w, h);
      if (kind === 'wood') {
        const ph = h / 4;
        for (let r = 0; r < 4; r++) { let x = -((r * 97) % 120); while (x < w) { const L = 110 + ((x * 7 + r * 31) % 90); g.fillStyle = shade(col, 0.88 + (((x + r * 13) % 7) / 7) * 0.22); g.fillRect(x, r * ph, L, ph); g.strokeStyle = 'rgba(0,0,0,.05)'; for (let k = 0; k < 3; k++) { g.beginPath(); const yy = r * ph + 5 + k * 18; g.moveTo(x, yy); g.bezierCurveTo(x + L * 0.3, yy + 3, x + L * 0.6, yy - 3, x + L, yy); g.stroke(); } g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(x, r * ph, 1.5, ph); x += L; } g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(0, r * ph, w, 1); }
        noise(g, w, h, 0.04, 1500);
      } else if (kind === 'marble') {
        g.strokeStyle = 'rgba(120,100,110,.18)'; g.lineWidth = 1.2;
        for (let i = 0; i < 6; i++) { g.beginPath(); let x = (i * 53) % w, y = (i * 91) % h; g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += ((k * 37 + i * 11) % 50) - 18; y += ((k * 23 + i * 7) % 40) - 20; g.lineTo(x, y); } g.stroke(); }
        g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(0, 0, w, 2); g.fillRect(0, 0, 2, h);
      } else if (kind === 'tile') {
        const v = w / 4; for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) { g.fillStyle = shade(col, 0.96 + ((x * 3 + y * 5) % 4) * 0.025); g.fillRect(x * v, y * v, v, v); }
        g.fillStyle = col2 || 'rgba(0,0,0,.18)'; for (let i = 0; i <= 4; i++) { g.fillRect(i * v - 1, 0, 2, h); g.fillRect(0, i * v - 1, w, 2); }
        noise(g, w, h, 0.03, 800);
      } else if (kind === 'checker') {
        const v = w / 2; for (let x = 0; x < 2; x++) for (let y = 0; y < 2; y++) { g.fillStyle = (x + y) % 2 ? col2 : col; g.fillRect(x * v, y * v, v, v); }
        noise(g, w, h, 0.04, 1200);
      } else if (kind === 'carpet') {
        noise(g, w, h, 0.07, 9000, 1);
      } else if (kind === 'rubber') {
        noise(g, w, h, 0.12, 7000, 2); g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(0, 0, w, 2); g.fillRect(0, 0, 2, h);
      } else { noise(g, w, h, 0.08, 4000, 3); }
    });
    tx.wrapS = tx.wrapT = T.RepeatWrapping;
    TEX[key] = tx; return tx;
  }
  function floorMat(kind, col, col2, w, d) {
    const base = floorTex(kind, col, col2), tx = base.clone();
    tx.needsUpdate = true; tx.repeat.set(w, d); tx.wrapS = tx.wrapT = T.RepeatWrapping;
    return new T.MeshStandardMaterial({ map: tx, roughness: kind === 'marble' || kind === 'tile' ? 0.3 : kind === 'carpet' ? 0.98 : 0.62 });
  }
  // oda türüne göre zemin
  function roomFloor(k, th) {
    if (k === 'kitchen') return ['tile', '#ece7df', 'rgba(120,110,100,.35)'];
    if (k === 'bath') return ['tile', '#dfeaf0', 'rgba(90,120,140,.4)'];
    if (k === 'gym') return ['rubber', '#2f3237'];
    if (k === 'bed') return th.floor[0] === 'marble' ? ['carpet', '#cbbba6'] : ['wood', shade(th.floor[1], 1.08)];
    if (k === 'office') return ['wood', shade(th.floor[1] || '#a8754b', 0.85)];
    return th.floor;
  }
  let BLOBT = null;
  function blob(w, d, op) {
    if (!BLOBT) BLOBT = ctex(64, 64, (g, w2, h2) => { const gr = g.createRadialGradient(32, 32, 2, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(0.6, 'rgba(0,0,0,.22)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w2, h2); });
    const m = new T.Mesh(new T.PlaneGeometry(w, d), new T.MeshBasicMaterial({ map: BLOBT, transparent: true, opacity: op, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.y = 0.006; m.renderOrder = 1; return m;
  }

  // ---------- karakter ----------
  // over: gardırop önizlemesi ({ wear, acc }); görünüm / kıyafet / aksesuar Places.charExtras'tan (yoksa eskisi gibi kulüp forması)
  function makeChar(over) {
    const p = Game.p, L = (typeof Sprites !== 'undefined' && Sprites.me) ? Sprites.me(p) : { skin: '#dda67d', hair: '#2b1d14' };
    let ex = null;
    try { if (typeof Places !== 'undefined' && Places.charExtras) ex = Places.charExtras(p, over); } catch (e) { ex = null; }
    let shirt = '#c8102e', shirt2 = '#ffffff';
    try { const c = Game.inStreet() ? null : Game.club(); if (c && c.c1) { shirt = c.c1; shirt2 = c.c2 || shirt2; } } catch (e) { /* yok */ }
    // yaşa göre boy: 8 yaş ≈ %68, 13 yaş ≈ %82, 18+ tam boy; çocukken baş biraz daha iri
    const age = Math.max(8, Math.min(18, +p.age || 18)), kid = age <= 13;
    const scale = age >= 18 ? 1 : age <= 13 ? 0.68 + (age - 8) * 0.028 : 0.82 + (age - 13) * 0.036;
    const headS = age >= 18 ? 1.05 : age <= 13 ? 1.24 - (age - 8) * 0.014 : 1.17 - (age - 13) * 0.024;
    if (typeof HomeChar !== 'undefined' && HomeChar.make) {
      try { const hc = HomeChar.make(ex ? ex.look : L, { shirt, shirt2, number: p.shirt || 10, kid, scale, head: headS, wear: ex ? ex.wear : null, acc: ex ? ex.acc : null }, T); hc.hc = true; return hc; } catch (e) { /* eski karaktere düş */ }
    }
    const g = new T.Group(), skin = mat(L.skin, 0.55), top = mat(shirt, 0.8), bot = mat('#22252d', 0.85), hair = mat(L.hair || '#2b1d14', 0.5), shoe = mat('#f2f2f2', 0.45);
    const legs = [], arms = [];
    [-1, 1].forEach((s) => {
      const q = new T.Group(); q.position.set(s * 0.09, 0.86, 0);
      q.add(mesh(new T.CapsuleGeometry(0.068, 0.62, 4, 10), bot, 0, -0.38, 0));
      q.add(mesh(new T.BoxGeometry(0.12, 0.08, 0.24), shoe, 0, -0.81, 0.04));
      g.add(q); legs.push(q);
    });
    const hip = mesh(new T.CylinderGeometry(0.165, 0.16, 0.2, 14), bot, 0, 0.92, 0); hip.scale.z = 0.75; g.add(hip);
    const torso = mesh(new T.CapsuleGeometry(0.175, 0.3, 4, 14), top, 0, 1.2, 0); torso.scale.z = 0.72; g.add(torso);
    [-1, 1].forEach((s) => {
      const q = new T.Group(); q.position.set(s * 0.225, 1.42, 0); q.rotation.z = s * 0.08;
      q.add(mesh(new T.CapsuleGeometry(0.056, 0.42, 4, 8), top, 0, -0.27, 0));
      q.add(mesh(new T.SphereGeometry(0.052, 10, 8), skin, 0, -0.56, 0));
      g.add(q); arms.push(q);
    });
    g.add(mesh(new T.CylinderGeometry(0.05, 0.055, 0.12, 10), skin, 0, 1.52, 0));
    const head = mesh(new T.SphereGeometry(0.13, 20, 14), skin, 0, 1.66, 0); head.scale.set(1, 1.12, 1.05); g.add(head);
    [-1, 1].forEach((s) => { Sp(g, 0.022, s * 0.047, 1.675, 0.118, '#ffffff', { r: 0.3, seg: 8 }); Sp(g, 0.013, s * 0.047, 1.675, 0.136, '#2a1a12', { r: 0.2, seg: 6 }); });
    if (!L.bald) {
      const cap = mesh(new T.SphereGeometry(0.146, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.58), hair, 0, 1.672, -0.005); cap.scale.set(1.03, 1.13, 1.08); cap.rotation.x = -0.5; g.add(cap);
      if (L.style === 'long' || L.style === 'bun') { const lh = mesh(new T.CapsuleGeometry(0.11, 0.18, 4, 10), hair, 0, 1.58, -0.09); lh.scale.set(1.1, 1, 0.55); g.add(lh); }
      if (L.style === 'mohawk') B(g, 0.05, 0.08, 0.26, 0, 1.78, -0.01, L.hair, { r: 0.5 });
    }
    if (L.beard) { const bd = mesh(new T.SphereGeometry(0.1, 12, 8, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.45), hair, 0, 1.64, 0.02); bd.scale.set(1.15, 1, 1.15); g.add(bd); }
    if (scale < 1) g.scale.setScalar(scale);
    g.add(blob(0.75, 0.75, 0.7));
    return { g, legs, arms };
  }
  function animChar(c, phase, moving, pose) {
    const a = moving ? Math.sin(phase) * 0.55 : 0;
    c.legs[0].rotation.x = a; c.legs[1].rotation.x = -a;
    c.arms[0].rotation.x = -a * 0.8; c.arms[1].rotation.x = a * 0.8;
    c.g.position.y = moving ? Math.abs(Math.sin(phase)) * 0.025 : 0;
    if (pose === 'busy') { const t = performance.now() / 180; c.arms[0].rotation.x = -1.1 + Math.sin(t) * 0.25; c.arms[1].rotation.x = -1.1 - Math.sin(t) * 0.25; }
    if (pose === 'cheer') { const t = performance.now() / 120; c.arms[0].rotation.x = -2.7 + Math.sin(t) * 0.3; c.arms[1].rotation.x = -2.7 + Math.cos(t) * 0.3; c.g.position.y = Math.abs(Math.sin(t)) * 0.08; }
  }

  const T2 = (x) => (typeof I18N !== 'undefined' && I18N.t ? I18N.t(x) : x);
  // ---------- odalar, duvarlar, kapılar ----------
  const ek = (x, y, nx, ny) => (x < nx || y < ny ? `${x},${y},${nx},${ny}` : `${nx},${ny},${x},${y}`);
  function setRooms(info) {
    R.rooms = info.rooms; R.ri = {};
    info.rooms.forEach((r, i) => { for (let x = r.x; x < r.x + r.w; x++) for (let y = r.y; y < r.y + r.d; y++) R.ri[y * 64 + x] = i; });
    const pairs = {}, N = info.n;
    for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) [[1, 0], [0, 1]].forEach(([dx, dy]) => {
      const nx = x + dx, ny = y + dy; if (nx >= N || ny >= N) return;
      const a = R.ri[y * 64 + x], b = R.ri[ny * 64 + nx]; if (a === b) return;
      const k = Math.min(a, b) + '-' + Math.max(a, b); (pairs[k] = pairs[k] || []).push([x, y, nx, ny]);
    });
    R.doors = new Set(); R.doorTiles = new Set(); R.walls = [];
    Object.keys(pairs).forEach((k) => {
      const list = pairs[k], ids = k.split('-').map(Number), ks = ids.map((i) => info.rooms[i].k);
      // mutfak ile salon arası açık plan: iki kişilik geniş geçit
      const open = ks.includes('kitchen') && ks.includes('living') ? 2 : 1, mid = Math.floor((list.length - open) / 2);
      list.forEach((e, i) => { if (i >= mid && i < mid + open) { R.doors.add(ek.apply(null, e)); R.doorTiles.add(e[1] * 64 + e[0]); R.doorTiles.add(e[3] * 64 + e[2]); } else R.walls.push(e); });
    });
  }
  const roomOf = (x, y) => R.ri[y * 64 + x];
  const edgeOK = (x, y, nx, ny) => roomOf(x, y) === roomOf(nx, ny) || R.doors.has(ek(x, y, nx, ny));

  // ---------- yerleşim ----------
  function objsOf() { return R.lay.filter((o) => o.placed); }
  function fp(o) { const src = R.src[o.id]; const sw = o.r % 2 === 1; return { x: o.gx, y: o.gy, w: sw ? src.d : src.w, d: sw ? src.w : src.d }; }
  function occAt(x, y, except) {
    return objsOf().some((o) => {
      if (o.id === except) return false;
      const s = R.src[o.id]; if (!s || s.walk) return false;
      const f = fp(o); return x >= f.x && x < f.x + f.w && y >= f.y && y < f.y + f.d;
    });
  }
  function spawn() {
    const N = R.N, lr = R.rooms.find((r) => r.k === 'living' || r.k === 'room') || R.rooms[0];
    const cand = [[lr.x + Math.floor(lr.w / 2), lr.y + lr.d - 1], [lr.x + lr.w - 1, lr.y + lr.d - 1], [lr.x, lr.y + lr.d - 1]];
    for (const c of cand) if (!occAt(c[0], c[1])) return c;
    for (let y = N - 1; y >= 0; y--) for (let x = N - 1; x >= 0; x--) if (!occAt(x, y)) return [x, y];
    return [0, 0];
  }
  function frontTiles(o) {
    const f = fp(o), out = [];
    if (o.r === 0) for (let x = f.x; x < f.x + f.w; x++) out.push([x, f.y + f.d]);
    if (o.r === 1) for (let y = f.y; y < f.y + f.d; y++) out.push([f.x + f.w, y]);
    if (o.r === 2) for (let x = f.x; x < f.x + f.w; x++) out.push([x, f.y - 1]);
    if (o.r === 3) for (let y = f.y; y < f.y + f.d; y++) out.push([f.x - 1, y]);
    // yanlar da olur (yatak gibi uzun eşyalar)
    for (let x = f.x; x < f.x + f.w; x++) { out.push([x, f.y + f.d]); out.push([x, f.y - 1]); }
    for (let y = f.y; y < f.y + f.d; y++) { out.push([f.x + f.w, y]); out.push([f.x - 1, y]); }
    const rm = roomOf(f.x, f.y);
    return out.filter((t) => t[0] >= 0 && t[1] >= 0 && t[0] < R.N && t[1] < R.N && roomOf(t[0], t[1]) === rm && !occAt(t[0], t[1]));
  }
  function bfs(sx, sy) {
    const N = R.N, seen = new Set([sy * 64 + sx]), q = [[sx, sy]];
    while (q.length) { const [x, y] = q.shift(); [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => { const nx = x + dx, ny = y + dy, k = ny * 64 + nx; if (nx < 0 || ny < 0 || nx >= N || ny >= N || seen.has(k) || occAt(nx, ny) || !edgeOK(x, y, nx, ny)) return; seen.add(k); q.push([nx, ny]); }); }
    return seen;
  }
  // tüm eşyalara ulaşılabiliyor mu (yol kapanmasın)
  function allReachable() {
    const sp = spawn(); if (occAt(sp[0], sp[1])) return false;
    const seen = bfs(sp[0], sp[1]);
    return objsOf().every((o) => { const s = R.src[o.id]; if (!s || s.walk || !ACTS[s.m]) return true; return frontTiles(o).some((t) => seen.has(t[1] * 64 + t[0])); });
  }
  function fits(o, gx, gy, r) {
    const s = R.src[o.id], sw = r % 2 === 1, w = sw ? s.d : s.w, d = sw ? s.w : s.d;
    if (gx < 0 || gy < 0 || gx + w > R.N || gy + d > R.N) return false;
    const rm = roomOf(gx, gy);
    for (let x = gx; x < gx + w; x++) for (let y = gy; y < gy + d; y++) {
      if (roomOf(x, y) !== rm) return false;
      if (!s.walk && (occAt(x, y, o.id) || R.doorTiles.has(y * 64 + x))) return false;
    }
    const old = { gx: o.gx, gy: o.gy, r: o.r, placed: o.placed };
    Object.assign(o, { gx, gy, r, placed: true });
    const ok = s.walk || allReachable();
    Object.assign(o, old);
    return ok;
  }
  function pairPlace(o) {
    const m = R.src[o.id].m;
    if (m !== 'sofa' && m !== 'coffeetable' && m !== 'armchair') return false;
    const tv = objsOf().find((x) => x.id !== o.id && R.src[x.id] && (R.src[x.id].m === 'tv' || R.src[x.id].m === 'tvwall') && x.r === 0);
    if (!tv) return false;
    const tf = fp(tv), rm = R.rooms[roomOf(tf.x, tf.y)];
    const s = R.src[o.id], cx = tf.x + tf.w / 2;
    const dists = m === 'coffeetable' ? [2, 1] : m === 'sofa' ? [3, 4, 2] : [3, 2];
    for (const dd of dists) {
      const gy = tf.y + tf.d + dd - (m === 'coffeetable' ? 0 : 0);
      const xs = m === 'armchair' ? [Math.round(cx + s.w / 2 + 1), Math.round(cx - s.w / 2 - 2)] : [Math.round(cx - s.w / 2)];
      for (const gx of xs) {
        if (gy + s.d > rm.y + rm.d) continue;
        const r = m === 'armchair' ? (gx > cx ? 3 : 1) : m === 'coffeetable' ? 0 : 2;
        if (fits(o, gx, gy, r)) { Object.assign(o, { gx, gy, r, placed: true }); return true; }
      }
    }
    return false;
  }
  function autoPlace(o, onlyRoom) {
    if (onlyRoom == null && pairPlace(o)) return true;
    const m = R.src[o.id].m, pref = PREF[m] || 'living';
    const order = R.rooms.map((r, i) => i).sort((a, b) => {
      const sc = (i) => (R.rooms[i].k === pref ? 0 : R.rooms[i].k === 'living' || R.rooms[i].k === 'room' ? 1 : 2);
      return sc(a) - sc(b);
    }).filter((i) => onlyRoom == null || i === onlyRoom);
    for (const ri of order) {
      const r = R.rooms[ri], spots = [];
      // önce arka duvar kenarları (kameraya göre), sonra iç kısım
      for (let y = r.y; y < r.y + r.d; y++) for (let x = r.x; x < r.x + r.w; x++) spots.push([x, y, Math.min(x - r.x, y - r.y)]);
      spots.sort((a, b) => a[2] - b[2] || a[1] - b[1] || a[0] - b[0]);
      for (const [x, y] of spots) {
        const rs = x === r.x && y > r.y ? [1, 0, 3, 2] : [0, 1, 3, 2];
        for (const rr of rs) if (fits(o, x, y, rr)) { Object.assign(o, { gx: x, gy: y, r: rr, placed: true }); return true; }
      }
    }
    o.placed = false; return false;
  }
  function syncLayout(info) {
    const h = S();
    const list = sources(info);
    const lay = (h.lay[info.key] = h.lay[info.key] || []);
    const ids = new Set(list.map((x) => x.id));
    // artık sahip olunmayanları çıkar
    for (let i = lay.length - 1; i >= 0; i--) if (!ids.has(lay[i].id)) lay.splice(i, 1);
    R.src = {}; list.forEach((x) => { R.src[x.id] = x; });
    R.lay = lay; R.N = info.n; setRooms(info);
    // eski kayıtlarda oda planı değiştiyse duvarı aşan eşyalar yeniden yerleşir
    lay.forEach((o) => { if (o.placed && R.src[o.id] && !fits(o, o.gx, o.gy, o.r)) autoPlace(o); });
    // yeni gelenler: temel eşyalar ve mağazadan alınanlar kendiliğinden yerleşir (önce TV, sonra koltuk ve sehpa)
    const ORD = { bed: 0, bedKid: 0, kitchen: 0, bathtub: 0, tv: 1, tvwall: 1, sofa: 2, armchair: 3, coffeetable: 4 };
    list.slice().sort((a, b) => (ORD[a.m] == null ? 5 : ORD[a.m]) - (ORD[b.m] == null ? 5 : ORD[b.m])).forEach((x) => {
      if (lay.some((o) => o.id === x.id)) return;
      const o = { id: x.id, gx: 0, gy: 0, r: 0, placed: false };
      lay.push(o);
      autoPlace(o);
    });
  }
  function comfort() { return objsOf().reduce((a, o) => a + ((R.src[o.id] && R.src[o.id].c) || 0), 0) + Math.round(R.info.m2 / 40); }

  // ---------- sahne ----------
  // hafif mod: oyunun hafif efekt ayarı ya da zayıf Android cihaz (≤4 çekirdek veya ≤4 GB bellek)
  let LITE = null;
  // ---------- Android 3D koruması ----------
  // Zayıf Android ekran kartları (Adreno/Mali) ağır 3D sahnede sürücü içinde çökebiliyor ya da ekranı kilitliyor (ANR).
  // Android'de: saniyede 30 kare, daha küçük gölge haritası. Oyun 3D sahnedeyken kapanırsa (uygulama arka plana
  // alınmadan) bir sonraki açılışta cihaz kalıcı olarak hafif moda geçer. iOS ve web'de hiçbir şey değişmez.
  const ANDROID = (() => { try { return /Android/i.test(navigator.userAgent || ''); } catch (e) { return false; } })();
  const GK = 'sf_gl_guard';
  const gget = () => { try { const v = JSON.parse(localStorage.getItem(GK) || '{}'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } };
  const gput = (v) => { try { localStorage.setItem(GK, JSON.stringify(v)); } catch (e) { /* yok */ } };
  if (ANDROID) {
    const g0 = gget();
    if (g0.open) { g0.crash = (g0.crash | 0) + 1; g0.open = 0; g0.at = Date.now(); gput(g0); try { if (typeof Premium !== 'undefined' && Premium.track) setTimeout(() => Premium.track('gl_guard', { n: g0.crash }), 4000); } catch (e) { /* yok */ } }
    const leave = () => { const g = gget(); if (g.open) { g.open = 0; gput(g); } };
    try { document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); else if (glOn) { const g = gget(); g.open = Date.now(); gput(g); } }); window.addEventListener('pagehide', leave); } catch (e) { /* yok */ }
  }
  let glOn = 0;
  function glEnter() { glOn++; if (!ANDROID) return; const g = gget(); g.open = Date.now(); gput(g); }
  function glLeave() { glOn = Math.max(0, glOn - 1); if (!ANDROID || glOn) return; const g = gget(); if (g.open) { g.open = 0; gput(g); } }
  const glSafe = () => ANDROID && (gget().crash | 0) >= 1;
  const fpsCap = (lt) => (lt || ANDROID ? 30 : 60);
  const shadowSize = () => (ANDROID ? 512 : 1024);
  function lite() {
    if (glSafe()) return true;
    // yönetim panelinden "Android 3D hafif mod" açıldıysa (sürüm göndermeden): gölge yok, çözünürlük 1, kimse yürümez
    try { if (ANDROID && typeof Remote !== 'undefined' && Remote.off && Remote.off('lite3d')) return true; } catch (e) { /* yok */ }
    try { if (typeof FX !== 'undefined' && FX.lite && FX.lite()) return true; } catch (e) { /* yok */ }
    if (LITE == null) {
      try {
        const ua = navigator.userAgent || '', dm = navigator.deviceMemory || 0, hc = navigator.hardwareConcurrency || 0;
        LITE = /Android/i.test(ua) && ((dm && dm <= 4) || (hc && hc <= 4));
      } catch (e) { LITE = false; }
    }
    return LITE;
  }
  // çözünürlük: hafifte 1; Android'de en fazla 1.5, diğerlerinde 2
  // 3D ekranın altı sekme çubuğuna tam otursun (arada alttaki sayfa görünmesin) ve arkadaki sayfa kaymasın
  function fitTabs(el) {
    try {
      if (!el) return;
      const t = document.getElementById('tabs'), cs = t && getComputedStyle(t);
      if (!t || cs.position !== 'fixed' || cs.display === 'none') { el.style.bottom = ''; return; }
      const r = t.getBoundingClientRect();
      if (!r.height) { el.style.bottom = ''; return; }
      el.style.bottom = Math.max(0, Math.round(window.innerHeight - r.top)) + 'px';
    } catch (e) { /* yok */ }
  }
  function lockPage(on) { try { document.documentElement.classList.toggle('h3-lock', !!on); } catch (e) { /* yok */ } }
  // ANR (1.0.42): Android'de ekran kartı yükü azalsın diye en fazla 1.25 (önce 1.5); diğerlerinde 2
  function pixelRatio(lt) { const dpr = window.devicePixelRatio || 1; if (lt) return 1; return Math.min(ANDROID ? 1.25 : 2, dpr); }
  // ANR (1.0.42): Android'de gölge haritası çizilmez (her karede sahneyi ikinci kez çizmek ekran kartını en çok yoran iş)
  const shadowsOn = (lt) => !lt && !ANDROID;
  function buildModel(o) {
    const s = R.src[o.id], g = new T.Group();
    const sw = o.r % 2 === 1, w = sw ? s.d : s.w, d = sw ? s.w : s.d;
    if (!s.walk) g.add(blob(w * 1.1 + 0.3, d * 1.1 + 0.3, 0.5));
    let inner;
    try {
      const opts = { col: s.col, tier: s.tier || 0, lit: true };
      if (s.m === 'jersey') { opts.num = Game.p.shirt || 10; try { opts.col = Game.club().c1; } catch (e) { /* yok */ } }
      if (s.m === 'trophy') opts.cups = (Game.p.trophies || []).length;
      inner = HomeModels.build(s.m, s.w, s.d, opts, H());
    } catch (e) { inner = new T.Group(); B(inner, s.w * 0.9, 0.6, s.d * 0.9, 0, 0, 0, '#999'); }
    inner.rotation.y = o.r * Math.PI / 2;
    g.add(inner);
    g.position.set(o.gx + w / 2, 0, o.gy + d / 2);
    g.userData.obj = o;
    return g;
  }
  function wallWindow(room, wall, u, w, h, y) {
    const grp = new T.Group();
    B(grp, w + 0.12, h + 0.12, 0.06, 0, -0.06, 0, '#f4f4f4', { r: 0.4 });
    const gl = B(grp, w, h, 0.02, 0, 0, 0.03, '#000', { mat: new T.MeshStandardMaterial({ color: '#000', emissive: '#bfe3ff', emissiveIntensity: 0.9, roughness: 0.2 }) }); gl.castShadow = false;
    B(grp, 0.04, h, 0.04, 0, 0, 0.05, '#f4f4f4'); B(grp, w, 0.04, 0.04, 0, h / 2 - 0.02, 0.05, '#f4f4f4');
    B(grp, 0.22, h + 0.3, 0.05, -w / 2 - 0.15, -0.15, 0.06, '#c8b6a2', { r: 1 }); B(grp, 0.22, h + 0.3, 0.05, w / 2 + 0.15, -0.15, 0.06, '#c8b6a2', { r: 1 });
    if (wall === 'R') grp.position.set(u + w / 2, y, 0.01); else { grp.position.set(0.01, y, u + w / 2); grp.rotation.y = Math.PI / 2; }
    room.add(grp);
  }
  function poster(room, u, txt, col) {
    const grp = new T.Group(), w = 0.9, h = 1.2;
    B(grp, w + 0.06, h + 0.06, 0.03, 0, -0.03, 0, '#1a1a1a', { r: 0.4 });
    const t = textTex(txt, col, '#ffffff', 256, 342, { ty: 0.62 });
    B(grp, w, h, 0.01, 0, 0, 0.02, '#fff', { mat: new T.MeshStandardMaterial({ map: t, roughness: 0.5 }) });
    grp.position.set(0.01, 1.2, u + w / 2); grp.rotation.y = Math.PI / 2;
    room.add(grp);
  }
  // paylaşılan (önbellekteki) geometri/malzeme/dokular kapanan çiziciye 'dispose' dinleyicisiyle bağlı kalır;
  // bu bağ kopmazsa her açılışın tüm sahnesi bellekte kalıyordu. Bağlam zaten kapatıldığı için dinleyiciyi silmek güvenli.
  const TEXK = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'alphaMap', 'aoMap', 'bumpMap', 'envMap', 'lightMap'];
  function unlink(x) { if (x && x._listeners && x._listeners.dispose) delete x._listeners.dispose; }
  function releaseShared(root) {
    if (!root) return;
    root.traverse((m) => {
      if (m.geometry) unlink(m.geometry);
      (Array.isArray(m.material) ? m.material : m.material ? [m.material] : []).forEach((mt) => { unlink(mt); TEXK.forEach((k) => unlink(mt[k])); });
    });
  }
  function disposeTree(o) {
    o.traverse((m) => {
      if (m.isMesh || m.isSprite) {
        if (m.geometry && !m.geometry.userData.cached) m.geometry.dispose();
        (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => { if (x && !x.userData.cached) { if (x.map && x.map !== BLOBT && !Object.values(TEX).includes(x.map)) x.map.dispose(); x.dispose(); } });
      }
    });
  }
  function label3d(txt) {
    const tx = textTex(txt.toUpperCase(), 'rgba(0,0,0,0)', 'rgba(255,255,255,.55)', 512, 96, { fs: 46 });
    const m = new T.Mesh(new T.PlaneGeometry(1.9, 0.36), new T.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.rotation.z = Math.PI / 4; m.renderOrder = 2; return m;
  }
  // yılbaşı ağacı (15 Aralık – 7 Ocak): oturma odasında boş bir köşeye; düşük poligonlu, ekran kartını yormaz
  function nyTree(room) {
    // önce salon/oda, sonra diğer odalar (banyo ve mutfak hariç); arka duvara yakın, kapı önü olmayan boş bir kare
    const pref = ['living', 'room', 'bed', 'office', 'gym'];
    const list = R.rooms.filter((r) => pref.includes(r.k)).sort((a, b) => pref.indexOf(a.k) - pref.indexOf(b.k));
    let spot = null;
    for (const r of (list.length ? list : R.rooms)) {
      const cells = [];
      for (let y = r.y; y < r.y + r.d; y++) for (let x = r.x; x < r.x + r.w; x++) {
        if (x < 0 || y < 0 || x >= R.N || y >= R.N || occAt(x, y) || (R.doorTiles && R.doorTiles.has(y * 64 + x))) continue;
        const edge = (x === r.x ? 1 : 0) + (y === r.y ? 1 : 0) + (x === r.x + r.w - 1 ? 0.5 : 0);
        cells.push([x, y, edge]);
      }
      cells.sort((a, b) => b[2] - a[2] || (a[0] + a[1]) - (b[0] + b[1]));
      if (cells.length) { spot = cells[0]; break; }
    }
    if (!spot) return;
    const g = new T.Group(), seg = { seg: 10 };
    Cy(g, 0.07, 0.09, 0.28, 0, 0.14, 0, '#6b4a2b', seg);
    [[0.55, 0.62, 0.55], [0.44, 0.52, 0.95], [0.3, 0.42, 1.3]].forEach(([rb, h, y]) => Cy(g, 0.001, rb, h, 0, y, 0, '#1f6b3a', Object.assign({ r: 0.85 }, seg)));
    Sp(g, 0.07, 0, 1.56, 0, '#ffd84a', { seg: 8, em: '#ffd84a', ei: 0.9 });
    [['#e53935', 0.38, 0.5], ['#ffd84a', -0.36, 0.6], ['#42a5f5', 0.1, 0.85], ['#e53935', -0.24, 1.0], ['#ffd84a', 0.26, 1.08], ['#42a5f5', -0.08, 1.25]].forEach(([c, x, y], i) => Sp(g, 0.045, x, y, (i % 2 ? 1 : -1) * 0.18, c, { seg: 6, em: c, ei: 0.35 }));
    g.position.set(spot[0] + 0.5, 0, spot[1] + 0.5); g.name = 'nytree';
    room.add(g);
  }
  function buildRoom() {
    const N = R.N, th = THEMES[R.info.v] || THEMES[0], WALLH = 2.8, IW = 1.05, CURB = 0.32;
    if (R.room) { R.scene.remove(R.room); disposeTree(R.room); }
    const room = new T.Group();
    const wallCol = th.wall, wm = new T.MeshStandardMaterial({ color: wallCol, roughness: 0.92 }), trim = shade(wallCol, 0.72);
    // zeminler (oda oda)
    R.rooms.forEach((r) => {
      const f = roomFloor(r.k, th);
      const fl = mesh(new T.PlaneGeometry(r.w, r.d), floorMat(f[0], f[1], f[2], r.w, r.d), r.x + r.w / 2, 0, r.y + r.d / 2);
      fl.rotation.x = -Math.PI / 2; fl.castShadow = false; fl.userData.floor = true; room.add(fl);
      if (R.rooms.length > 1) { const lb = label3d(T2(ROOMN[r.k] || '')); lb.position.set(r.x + r.w - 0.75, 0.012, r.y + r.d - 0.45); room.add(lb); }
    });
    // dış duvarlar: arkada tam boy, önde kesit (bebek evi görünümü)
    room.add(mesh(new T.BoxGeometry(N + 0.16, WALLH, 0.16), wm, N / 2 - 0.08, WALLH / 2, -0.08));
    room.add(mesh(new T.BoxGeometry(0.16, WALLH, N), wm, -0.08, WALLH / 2, N / 2));
    B(room, N, 0.1, 0.03, N / 2, 0, 0.015, trim, { r: 0.5 }); B(room, 0.03, 0.1, N, 0.015, 0, N / 2, trim, { r: 0.5 });
    B(room, N + 0.16, 0.06, 0.2, N / 2 - 0.08, WALLH, -0.08, shade(wallCol, 0.86)); B(room, 0.2, 0.06, N, -0.08, WALLH, N / 2, shade(wallCol, 0.86));
    B(room, N + 0.16, CURB, 0.16, N / 2 - 0.08, 0, N + 0.08, wallCol, { r: 0.9 }); B(room, 0.16, CURB, N + 0.16, N + 0.08, 0, N / 2, wallCol, { r: 0.9 });
    B(room, N + 0.18, 0.03, 0.18, N / 2 - 0.08, CURB, N + 0.08, trim); B(room, 0.18, 0.03, N + 0.18, N + 0.08, CURB, N / 2, trim);
    // iç duvarlar (alçak kesit) ve kapı pervazları
    const segs = {};
    R.walls.forEach(([x, y, nx, ny]) => { const vert = nx !== x, k = vert ? 'v' + nx : 'h' + ny; (segs[k] = segs[k] || []).push(vert ? y : x); });
    Object.keys(segs).forEach((k) => {
      const vert = k[0] === 'v', line = +k.slice(1), arr = segs[k].sort((a, b) => a - b);
      let s0 = arr[0], prev = arr[0];
      const flush = (a, b) => { const L = b - a + 1; if (vert) { B(room, 0.12, IW, L, line, 0, a + L / 2, wallCol, { r: 0.9 }); B(room, 0.14, 0.04, L, line, IW, a + L / 2, trim); } else { B(room, L, IW, 0.12, a + L / 2, 0, line, wallCol, { r: 0.9 }); B(room, L, 0.04, 0.14, a + L / 2, IW, line, trim); } };
      for (let i = 1; i < arr.length; i++) { if (arr[i] !== prev + 1) { flush(s0, prev); s0 = arr[i]; } prev = arr[i]; }
      flush(s0, prev);
    });
    R.doors.forEach((key) => {
      const [x, y, nx, ny] = key.split(',').map(Number), vert = nx !== x;
      [0, 1].forEach((e) => { if (vert) B(room, 0.14, IW + 0.06, 0.06, nx, 0, y + e, trim, { r: 0.5 }); else B(room, 0.06, IW + 0.06, 0.14, x + e, 0, ny, trim, { r: 0.5 }); });
    });
    // köşe gölgesi
    const ao = ctex(32, 128, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(0,0,0,.42)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
    const aom = new T.MeshBasicMaterial({ map: ao, transparent: true, depthWrite: false });
    const f1 = new T.Mesh(new T.PlaneGeometry(N, 0.8), aom); f1.rotation.x = -Math.PI / 2; f1.position.set(N / 2, 0.004, 0.4); room.add(f1);
    const f2 = new T.Mesh(new T.PlaneGeometry(N, 0.8), aom); f2.rotation.x = -Math.PI / 2; f2.rotation.z = -Math.PI / 2; f2.position.set(0.4, 0.004, N / 2); room.add(f2);
    // pencereler: her odanın dış duvarında
    R.rooms.forEach((r) => {
      if (r.y === 0 && r.w >= 2) wallWindow(room, 'R', r.x + r.w / 2 - Math.min(1.5, r.w - 0.8) / 2, Math.min(1.5, r.w - 0.8), r.k === 'bath' ? 0.6 : 1.2, r.k === 'bath' ? 1.5 : 0.9);
      if (r.x === 0 && r.d >= 3 && r.y > 0) wallWindow(room, 'L', r.y + r.d / 2 - 0.7, 1.4, 1.2, 0.9);
    });
    if (R.rooms.length === 1 || R.rooms[0].k === 'bed') poster(room, R.rooms[0].k === 'bed' ? 0.6 : 0.6, R.info.kid ? 'GOL!' : 'STAR\nFOOT', R.info.kid ? '#1f8a4c' : '#2c3e70');
    objsOf().forEach((o) => room.add(buildModel(o)));
    // oda ışıkları
    R.rooms.forEach((r) => { const L = new T.PointLight(r.k === 'gym' ? '#eef4ff' : '#ffe2b8', lite() ? 0.35 : 0.3, Math.max(r.w, r.d) * 1.6 + 2, 1.6); L.position.set(r.x + r.w / 2, 2.5, r.y + r.d / 2); room.add(L); });
    try { if (typeof Winter !== 'undefined' && Winter.on() && !R.info.kid) nyTree(room); } catch (e) { /* yok */ }
    R.scene.add(room); R.room = room;
    decoMark();
  }
  // seçilen eşyanın altında parlayan halka
  function markTarget() {
    if (!R.room) return;
    const old = R.room.getObjectByName('tgt'); if (old) { R.room.remove(old); old.geometry.dispose(); old.material.dispose(); }
    const o = R.lay.find((x) => x.id === R.target); if (!o || !o.placed) return;
    const f = fp(o);
    const m = new T.Mesh(new T.RingGeometry(Math.max(f.w, f.d) * 0.55, Math.max(f.w, f.d) * 0.62, 40), new T.MeshBasicMaterial({ color: '#3ddc84', transparent: true, opacity: 0.8, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.scale.set(f.w / Math.max(f.w, f.d), f.d / Math.max(f.w, f.d), 1); m.position.set(f.x + f.w / 2, 0.025, f.y + f.d / 2); m.name = 'tgt'; R.room.add(m);
    R.tgtT = 2.4;
  }
  function decoMark() {
    if (!R.room) return;
    const old = R.room.getObjectByName('decoRing'); if (old) { R.room.remove(old); old.geometry.dispose(); old.material.dispose(); }
    const o = R.lay.find((x) => x.id === R.deco.sel);
    if (!R.deco.on || !o || !o.placed) return;
    const f = fp(o);
    const m = new T.Mesh(new T.PlaneGeometry(f.w - 0.05, f.d - 0.05), new T.MeshBasicMaterial({ color: '#ffcf3f', transparent: true, opacity: 0.4, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(f.x + f.w / 2, 0.02, f.y + f.d / 2); m.name = 'decoRing'; R.room.add(m);
  }
  function placeCam(t) {
    // odanın tamamı ekrana sığacak uzaklık (çapraz bakış: genişlik ≈ N·√2), büyük evlerde oyuncuyu biraz takip eder
    const cam = R.cam, fr = R.focus != null ? R.rooms[R.focus] : null;
    const W = fr ? Math.max(fr.w, fr.d) + 1 : R.N, cx = fr ? fr.x + fr.w / 2 : R.N / 2 - 0.2, cz = fr ? fr.y + fr.d / 2 : R.N / 2 - 0.2;
    const vf = cam.fov * Math.PI / 180, hf = 2 * Math.atan(Math.tan(vf / 2) * cam.aspect);
    const fit = Math.max((W * 1.5 + 0.8) / 2 / Math.tan(hf / 2), (W * 0.95 + 1.6) / 2 / Math.tan(vf / 2));
    const zoom = R.zoom || 1;
    R.dist = R.dist == null ? fit * zoom : R.dist + (Math.max(4, fit * zoom) - R.dist) * (R.gest ? 1 : t);
    const [tx, tz] = camAim(R, { cx, cz, x0: fr ? fr.x : 0, z0: fr ? fr.y : 0, x1: fr ? fr.x + fr.w : R.N, z1: fr ? fr.y + fr.d : R.N, base: fr ? 0.1 : 0.06, t, hf });
    const tt = R.gest ? 1 : t; // parmakla sürüklerken gecikmesiz
    R.camAt.x += (tx - R.camAt.x) * tt; R.camAt.z += (tz - R.camAt.z) * tt;
    const k = R.dist / 17.62;
    cam.position.set(R.camAt.x + 10 * k, 10.6 * k + 0.4, R.camAt.z + 10 * k); cam.lookAt(R.camAt);
  }
  function resize() { if (!R) return; const w = R.cv.clientWidth, h = R.cv.clientHeight; if (!w || !h) return; R.ren.setSize(w, h, false); R.cam.aspect = w / h; R.cam.updateProjectionMatrix(); }

  // ---------- hareket ----------
  function findPath(sx, sy, tx, ty) {
    if (sx === tx && sy === ty) return [];
    const N = R.N, key = (x, y) => y * 64 + x, prev = new Map([[key(sx, sy), null]]), q = [[sx, sy]];
    while (q.length) {
      const [x, y] = q.shift();
      if (x === tx && y === ty) { const out = []; let k = key(x, y); while (k !== key(sx, sy)) { out.unshift([k % 64, Math.floor(k / 64)]); k = prev.get(k); } return out; }
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy, k = key(nx, ny); if (nx < 0 || ny < 0 || nx >= N || ny >= N || prev.has(k) || occAt(nx, ny) || !edgeOK(x, y, nx, ny)) continue; prev.set(k, key(x, y)); q.push([nx, ny]); }
    }
    return null;
  }
  function walkTo(tx, ty, cb) {
    R.pl.anchor = null;
    const sx = Math.round(R.pl.x), sy = Math.round(R.pl.y);
    const path = findPath(sx, sy, tx, ty);
    if (path === null) { toast('Oraya yol yok', 'bad'); return; }
    if (Math.abs(R.pl.x - sx) > 0.01 || Math.abs(R.pl.y - sy) > 0.01) path.unshift([sx, sy]);
    R.pl.path = path; R.pl.cb = cb || null; R.pl.pose = null;
    if (path.length) R.recenter = true; // yürürken kamera oyuncuya döner (kaydırma yavaşça sıfırlanır)
    if (!path.length && cb) cb();
  }
  function lerpAng(a, b, t) { const d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * t; }
  function loop(now) {
    if (!R || !R.alive) return;
    if (R.cap && now - R.last < 1000 / R.cap - 2) { R.raf = requestAnimationFrame(loop); return; } // kare hızı sınırı
    const dt = Math.min(0.05, (now - R.last) / 1000); R.last = now;
    const pl = R.pl, moving = pl.path.length > 0;
    if (moving) {
      const [tx, ty] = pl.path[0], dx = tx - pl.x, dy = ty - pl.y, d = Math.hypot(dx, dy), sp = 2.6 * dt;
      pl.phase += dt * 11;
      if (d > 0.001) pl.face = Math.atan2(dx, dy);
      if (d <= sp) { pl.x = tx; pl.y = ty; pl.path.shift(); if (!pl.path.length) { const c = pl.cb; pl.cb = null; if (c) c(); } } else { pl.x += dx / d * sp; pl.y += dy / d * sp; }
    }
    if (pl.poseT > 0) { pl.poseT -= dt; if (pl.poseT <= 0) pl.pose = null; }
    if (R.tgtT > 0 && !moving) { R.tgtT -= dt; const tg = R.room.getObjectByName('tgt'); if (tg) { tg.material.opacity = Math.max(0, Math.min(0.8, R.tgtT)); if (R.tgtT <= 0) { R.room.remove(tg); tg.geometry.dispose(); tg.material.dispose(); } } }
    const ch = R.char;
    if (!pl.anchor || moving) {
      ch.g.position.x = pl.x + 0.5; ch.g.position.z = pl.y + 0.5; ch.g.position.y = 0;
      ch.g.rotation.y = lerpAng(ch.g.rotation.y, pl.face, Math.min(1, dt * 12));
    }
    if (ch.hc) {
      const want = moving ? 'walk' : pl.anchor ? pl.anchor.pose : pl.pose === 'busy' ? 'cook' : pl.pose || 'idle';
      if (ch.cur !== want) { ch.cur = want; ch.setPose(want); }
      ch.update(dt);
    } else animChar(ch, pl.phase, moving, pl.pose);
    if (pl.anchor && pl.anchor.t != null && !moving) { pl.anchor.t -= dt; if (pl.anchor.t <= 0) pl.anchor = null; }
    if (pl.anchor && !moving) { ch.g.position.x = pl.anchor.x; ch.g.position.z = pl.anchor.z; ch.g.position.y = pl.anchor.y || 0; ch.g.rotation.y = pl.anchor.face; }
    if (R.sp) { try { spTick(dt); } catch (e) { console.error(e); spDispose(); } }
    placeCam(Math.min(1, dt * 3));
    R.ren.render(R.scene, R.cam);
    R.raf = requestAnimationFrame(loop);
  }

  // ---------- aktiviteler ----------
  function doAct(o) {
    const s = R.src[o.id], a = ACTS[s.m];
    if (!a) return;
    const used = usedNow(), p = Game.p, st = Game.state;
    const TK = typeof Tokens !== 'undefined';
    // gardırop: kıyafet değiştirmek ücretsiz; 'Şık giyin' bu hafta yapıldıysa ya da token yoksa yalnız gardırop açılır
    if (a.k === 'dress' && (used[a.k] || (TK ? !Tokens.has() : st.ap <= 0))) { openWard(); return; }
    if (used[a.k]) return toast('Bunu bu hafta zaten yaptın', 'bad');
    // her aktivite 1 Yıldız Token harcar (js/tokens.js); bitince bedava oyuncuya reklamla +1
    if (TK ? !Tokens.has() : st.ap <= 0) { if (TK) Tokens.ask(() => { if (R && R.src[o.id]) doAct(o); }); else toast('Bu hafta aksiyon hakkın kalmadı', 'bad'); return; }
    if (a.ap && p.injuryWeeks > 0) return toast('Sakatken antrenman yapamazsın', 'bad');
    if (a.ap && p.energy < 12) return toast('Enerjin yetersiz', 'bad');
    const res = [];
    const T2 = (x) => (typeof I18N !== 'undefined' && I18N.t ? I18N.t(x) : x);
    if (TK) { if (!Tokens.spend({ k: 'home', a: a.k })) return; } else st.ap -= 1;
    const en = (v) => { Player.addEnergy(p, v); res.push(`${T2('Enerji')} ${v > 0 ? '+' : ''}${v}`); };
    const mo = (v) => { Player.addMorale(p, v); res.push(`${T2('Moral')} +${v}`); };
    switch (a.k) {
      case 'sleep': en(8 + Math.min(10, Math.round(comfort() / 4))); break;
      case 'rest': en(6); mo(2); break;
      case 'tv': mo(3); break;
      case 'game': mo(4); break;
      case 'eat': case 'coffee': en(5); break;
      case 'cook': en(8); break;
      case 'ice': en(10); break;
      case 'trophy': mo(3); break;
      case 'jersey': mo(2); break;
      case 'music': mo(4); break;
      case 'chess': case 'read': case 'bar': case 'speaker': mo(2); break;
      case 'pool': mo(3); break;
      case 'dress': mo(1); break;
      case 'calm': en(3); mo(2); break;
      case 'video': Player.addRel(p, 'coach', 2); res.push(`${T2('Hoca')} +2`); break;
      default: {
        if (!a.ap) break;
        Player.addEnergy(p, -10); res.push(`${T2('Enerji')} -10`);
        const stat = STATS.some((x) => x.k === a.stat) ? a.stat : st.trainFocus;
        let g = 0;
        try { g = Player.train(p, stat, 0.9, Game.facility()) || 0; } catch (e) { g = 0; }
        const lbl = (STATS.find((x) => x.k === stat) || { l: '' }).l;
        res.push(`${T2(lbl)} +${g.toFixed(2)}`);
      }
    }
    res.unshift(TK ? `-1 ⭐ ${T2('Yıldız Token')}` : `-1 ${T2('aksiyon')}`);
    used[a.k] = 1;
    R.pl.pose = a.ap || a.k === 'music' || a.k === 'game' || a.k === 'cook' ? 'busy' : a.k === 'trophy' || a.k === 'jersey' ? 'cheer' : null;
    R.pl.poseT = 2.2;
    poseAt(o, a.k);
    toast(`${T2(a.t)}: ${res.join(' · ')}`, 'good');
    Game.save();
    renderBar();
    if (a.k === 'dress') openWard();
  }
  // ---------- gardırop (Places.ward*): sahip olunan kıyafet ve aksesuarlar, canlı önizleme ----------
  function openWard() {
    if (!R || R.ward || typeof Places === 'undefined' || !Places.wardOpen) return;
    R.ward = Places.wardOpen('home', {
      preview: (over) => { if (!R) return; clearTimeout(R.pvT); R.pvT = setTimeout(() => { if (R && R.ward) swapChar(over); }, 60); },
      done: () => { if (!R) return; R.ward = null; clearTimeout(R.pvT); swapChar(); renderBar(); },
      say: (m, t) => toast(m, t),
    });
    renderBar();
  }
  function swapChar(over) {
    if (!R || !R.char || !R.scene) return;
    const old = R.char, nc = makeChar(over);
    if (!nc || !nc.g) return;
    nc.g.position.copy(old.g.position); nc.g.rotation.y = old.g.rotation.y;
    R.scene.add(nc.g); R.char = nc; R.scene.remove(old.g);
    try { if (old.dispose) old.dispose(); else disposeTree(old.g); } catch (e) { /* yok */ }
  }
  // karakteri eşyaya yerleştir (koltuğa oturur, yatağa uzanır, koşu bandına çıkar); yeni karakter yoksa önünde durur
  function poseAt(o, k) {
    const P = POSE[k];
    if (!R.char.hc || !P) return;
    const s = R.src[o.id], f = fp(o), fc = FACES[o.r];
    if (P.only && P.only.indexOf(s.m) < 0) { R.pl.anchor = { x: R.pl.x + 0.5, z: R.pl.y + 0.5, face: R.pl.face, pose: P.p === 'sit' ? 'watch' : P.p, t: 4.5 }; return; }
    if (P.on) {
      const cx = f.x + f.w / 2, cz = f.y + f.d / 2, rot = o.r * Math.PI / 2;
      const tm = s.m === 'treadmill', off = tm ? 0.18 : (P.dz || 0) * Math.max(f.w, f.d);
      // yatak: baş arka tarafta; oturma: yüz eşyanın önüne dönük; koşu bandı: yüz konsola (arkaya) dönük, bant üstünde
      R.pl.anchor = { x: cx + fc[0] * off, z: cz + fc[1] * off, y: tm ? 0.21 : 0, face: tm ? rot + Math.PI : rot, pose: P.p };
      return;
    }
    R.pl.anchor = { x: R.pl.x + 0.5, z: R.pl.y + 0.5, face: R.pl.face, pose: P.p, t: 4.5 };
  }
  function useObj(o) {
    const tiles = frontTiles(o);
    if (!tiles.length) return toast('Oraya yol yok', 'bad');
    const px = Math.round(R.pl.x), py = Math.round(R.pl.y);
    tiles.sort((a, b) => Math.hypot(a[0] - px, a[1] - py) - Math.hypot(b[0] - px, b[1] - py));
    const f = fp(o);
    if (R.focus != null && roomOf(tiles[0][0], tiles[0][1]) !== R.focus) { R.focus = roomOf(tiles[0][0], tiles[0][1]); renderRooms(); }
    R.target = o.id; markTarget();
    walkTo(tiles[0][0], tiles[0][1], () => { R.pl.face = Math.atan2(f.x + f.w / 2 - (R.pl.x + 0.5), f.y + f.d / 2 - (R.pl.y + 0.5)); doAct(o); });
  }

  // ---------- arayüz ----------
  const esc = (t) => (typeof U !== 'undefined' && U.esc ? U.esc(t) : String(t));
  function toast(msg, type) {
    if (!R) return;
    const t = R.el.querySelector('.h3-toast');
    const d = document.createElement('div'); d.className = 'h3-t ' + (type || ''); d.textContent = typeof I18N !== 'undefined' && I18N.t ? I18N.t(msg) : msg;
    t.appendChild(d); setTimeout(() => d.remove(), 2600);
  }
  function label(o) { const s = R.src[o.id]; return s.label || NAMES[s.m] || s.m; }
  function renderRooms() {
    const box = R.el.querySelector('.h3-rooms');
    if (!box || !R.rooms || R.rooms.length < 2) { if (box) box.innerHTML = ''; return; }
    box.innerHTML = `<button type="button" class="${R.focus == null ? 'on' : ''}" data-h3room="-1">Tüm ev</button>` + R.rooms.map((r, i) => `<button type="button" class="${R.focus === i ? 'on' : ''}" data-h3room="${i}">${esc(ROOMN[r.k] || '')}</button>`).join('');
  }
  function renderBar() {
    if (!R) return;
    renderRooms();
    const bar = R.el.querySelector('.h3-bar'), used = usedNow();
    R.el.querySelector('.h3-sub').textContent = `${R.info.name} · ${R.info.m2} m² · ${(typeof I18N !== 'undefined' && I18N.t ? I18N.t('Konfor') : 'Konfor')} ${comfort()}`;
    R.el.querySelector('.h3-ap').textContent = typeof Tokens !== 'undefined' ? Tokens.left() : Game.state.ap;
    bar.classList.toggle('p3-uibar', !!R.ward);
    if (R.ward) { const draw = () => { bar.innerHTML = Places.wardHTML(R.ward); }; if (Places.keepScroll) Places.keepScroll(bar, draw); else draw(); return; }
    if (R.deco.on) {
      const inv = R.lay.filter((o) => !o.placed), sel = R.lay.find((o) => o.id === R.deco.sel);
      bar.innerHTML = `<div class="h3-hint">${sel ? `<b>${esc(label(sel))}</b> <span>Taşımak için boş zemine dokun.</span>` : 'Taşımak istediğin eşyaya dokun, sonra boş zemine dokun.'}</div>
        ${inv.length ? `<div class="h3-inv"><span>Depo</span>${inv.map((o) => `<button type="button" data-h3pl="${esc(o.id)}">+ ${esc(label(o))}${o.id.indexOf('m:') === 0 ? ' <i class="h3-src">🛍️</i>' : ''}</button>`).join('')}</div>` : ''}
        <div class="h3-tools">${sel ? `<button type="button" class="h3-btn ghost" data-h3="rot">Döndür</button>${R.src[sel.id].base ? '' : '<button type="button" class="h3-btn ghost" data-h3="sto">Depoya kaldır</button>'}` : ''}<button type="button" class="h3-btn" data-h3="done">Bitti</button></div>`;
      return;
    }
    const seen = new Set();
    const acts = objsOf().filter((o) => { const a = ACTS[R.src[o.id].m]; if (!a || seen.has(a.k)) return false; seen.add(a.k); return true; });
    const inv = R.lay.filter((o) => !o.placed).length;
    bar.innerHTML = `<div class="h3-acts">${acts.map((o) => { const a = ACTS[R.src[o.id].m]; return `<button type="button" class="h3-act ${used[a.k] ? 'done' : ''}" data-h3use="${esc(o.id)}"><i>${ICON[a.k] || '•'}</i><b>${esc(a.t)}</b>${used[a.k] ? '<small>Bu hafta yapıldı</small>' : `<small class="h3-cost">${typeof Tokens !== 'undefined' ? '1 ⭐ token' : '1 aksiyon'}</small><small>${esc(a.d)}</small>`}</button>`; }).join('')}</div>
      <div class="h3-tools"><button type="button" class="h3-btn ghost" data-h3="deco"><span>Evi düzenle</span>${inv ? ` <i class="h3-n">${inv}</i>` : ''}</button><button type="button" class="h3-btn ghost" data-h3="shop">Mobilya mağazası</button></div>`;
  }
  function shopView() {
    const p = Game.p, own = (m) => S().furn.filter((f) => f.m === m).length;
    const box = R.el.querySelector('.h3-shop');
    box.innerHTML = `<div class="h3-sh"><div class="h3-shh"><b>Mobilya mağazası</b><button type="button" class="h3-x" data-h3="shopx" aria-label="Kapat">✕</button></div>
      <p class="h3-note">Aldığın mobilyalar evine yerleşir; yer yoksa depoya gelir. Konfor arttıkça uyku daha çok enerji verir.</p><p class="h3-note"><span>Bakiye</span> <b>${U.money(p.money)}</b></p>
      <div class="h3-list">${SHOP.map((f, i) => { const pr = priceOf(f.usd), a = ACTS[f.m]; return `<div class="h3-it"><span><b>${esc(f.n)}</b><small>${f.w}×${f.d} · ${(typeof I18N !== 'undefined' && I18N.t ? I18N.t('Konfor') : 'Konfor')} +${f.c}${a ? ' · ' + esc(a.t) : ''}${own(f.m) ? ` · ${own(f.m)} ✓` : ''}</small></span><button type="button" class="h3-btn" data-h3buy="${i}" ${p.money < pr ? 'disabled' : ''}>${U.money(pr)}</button></div>`; }).join('')}</div></div>`;
    box.hidden = false;
  }
  function buy(i) {
    const f = SHOP[i], p = Game.p, pr = priceOf(f.usd);
    if (!f || p.money < pr) return toast('Yeterli paran yok', 'bad');
    p.money -= pr;
    try { if (typeof StarLife !== 'undefined' && StarLife.ledger) StarLife.ledger('Mobilya', -pr, f.n); } catch (e) { /* yok */ }
    const h = S(); h.furn.push({ id: h.fid++, m: f.m });
    syncLayout(R.info);
    const o = R.lay.find((x) => x.id === 's:' + (h.fid - 1));
    toast(o && o.placed ? `${f.n} evine yerleşti` : `${f.n} depoya geldi`, 'good');
    Game.save(); buildRoom(); shopView(); renderBar();
  }
  function decoClick(hit) {
    let ob = hit.object; while (ob && !ob.userData.obj && !ob.userData.floor) ob = ob.parent;
    if (!ob) return;
    if (ob.userData.obj && !R.src[ob.userData.obj.id].walk) { R.deco.sel = ob.userData.obj.id; decoMark(); renderBar(); return; }
    const o = R.lay.find((x) => x.id === R.deco.sel); if (!o) return;
    const s = R.src[o.id], sw = o.r % 2 === 1, w = sw ? s.d : s.w, d = sw ? s.w : s.d;
    const gx = Math.floor(hit.point.x - w / 2 + 0.5), gy = Math.floor(hit.point.z - d / 2 + 0.5);
    if (fits(o, gx, gy, o.r)) { o.gx = gx; o.gy = gy; Game.save(); buildRoom(); renderBar(); } else toast('Buraya sığmıyor ya da yolu kapatıyor', 'bad');
  }
  // ---------- dokunma: tek parmak sürükle = gezin, iki parmak = yakınlaştır, dokun = seç/yürü ----------
  const ZMIN = 0.2, ZMAX = 1.25;
  // kamera bakış noktası (3D ev ve mekânlar): yakınlaştıkça oyuncuyu daha sıkı takip eder; oyuncu yürüyünce
  // parmakla kaydırma yavaşça sıfırlanır (boş alana kayıp kalmaz); bakış noktası oda sınırlarının içinde tutulur
  // o: { cx, cz: oda merkezi, x0, z0, x1, z1: sınırlar, base: uzakken takip oranı, t: yumuşatma, hf: yatay görüş açısı }
  function camAim(st, o) {
    const z = st.zoom || 1, pan = st.pan || (st.pan = { x: 0, z: 0 });
    if (st.recenter && !st.gest) {
      const k = Math.min(1, o.t * 0.8); pan.x -= pan.x * k; pan.z -= pan.z * k;
      if (Math.abs(pan.x) + Math.abs(pan.z) < 0.01) { pan.x = 0; pan.z = 0; st.recenter = false; }
    }
    const fl = z >= 1 ? o.base : o.base + (1 - o.base) * Math.min(1, (1 - z) / 0.45);
    const bx = o.cx + (st.pl.x + 0.5 - o.cx) * fl, bz = o.cz + (st.pl.y + 0.5 - o.cz) * fl;
    const vis = (st.dist || 10) * Math.tan(o.hf / 2) * 0.6;
    const mx = Math.min((o.x1 - o.x0) / 2, Math.max(0.5, vis)), mz = Math.min((o.z1 - o.z0) / 2, Math.max(0.5, vis));
    // oda tamamen sığıyorsa aralık merkeze (cx, cz) daralır: tam görünümün çerçevesi değişmez
    const tx = Math.max(Math.min(o.x0 + mx, o.cx), Math.min(Math.max(o.x1 - mx, o.cx), bx + pan.x)), tz = Math.max(Math.min(o.z0 + mz, o.cz), Math.min(Math.max(o.z1 - mz, o.cz), bz + pan.z));
    if (st.gest) { pan.x = tx - bx; pan.z = tz - bz; } // sınırda sürüklemeye devam edilirse kaydırma birikmesin
    return [tx, tz];
  }
  function gesture(cv, st, size, tap) {
    const pts = new Map(); let g = null;
    const clampPan = () => { const n = size() * 0.55; st.pan.x = Math.max(-n, Math.min(n, st.pan.x)); st.pan.z = Math.max(-n, Math.min(n, st.pan.z)); };
    const down = (e) => {
      try { cv.setPointerCapture(e.pointerId); } catch (x) { /* yok */ }
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      st.recenter = false; // parmak değince otomatik ortalama durur
      if (pts.size === 1) g = { x: e.clientX, y: e.clientY, moved: false, multi: false, px: st.pan.x, pz: st.pan.z, yaw: st.yaw || 0, pitch: st.pitch || 0 };
      else if (pts.size === 2 && g) { const v = [...pts.values()]; g.multi = true; g.moved = true; g.d0 = Math.hypot(v[0].x - v[1].x, v[0].y - v[1].y); g.z0 = st.zoom || 1; }
    };
    const move = (e) => {
      if (!g || !pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size >= 2) { const v = [...pts.values()], d = Math.hypot(v[0].x - v[1].x, v[0].y - v[1].y); if (g.d0 > 10) { st.zoom = Math.max(ZMIN, Math.min(ZMAX, g.z0 * g.d0 / Math.max(10, d))); st.gest = true; } return; }
      if (g.multi) return;
      const dx = e.clientX - g.x, dy = e.clientY - g.y;
      if (!g.moved && Math.hypot(dx, dy) < 9) return;
      g.moved = true; st.gest = true;
      // yakın çekim (berber / dövme / terzi): tek parmak sürükleme karakterin etrafında döndürür
      if (st.orbit) { st.yaw = g.yaw - dx * 0.011; st.pitch = Math.max(-0.35, Math.min(0.75, g.pitch + dy * 0.005)); return; }
      // ekran sağı = dünya (1,0,-1)/√2, ekran yukarısı ≈ dünya (-1,0,-1)/√2 (eğik bakış payıyla)
      const h = cv.clientHeight || 1, wpp = 2 * (st.dist || 10) * Math.tan(st.cam.fov * Math.PI / 360) / h, s = wpp / Math.SQRT2, s2 = s * 1.6;
      st.pan.x = g.px - dx * s - dy * s2; st.pan.z = g.pz + dx * s - dy * s2;
      clampPan();
    };
    const up = (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId);
      if (pts.size === 0) { const gg = g; g = null; st.gest = false; if (gg && !gg.moved && !gg.multi) tap(e); }
    };
    const wheel = (e) => { e.preventDefault(); st.zoom = Math.max(ZMIN, Math.min(ZMAX, (st.zoom || 1) * (1 + Math.sign(e.deltaY) * 0.08))); };
    cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move); cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', wheel, { passive: false });
    return () => { cv.removeEventListener('pointerdown', down); cv.removeEventListener('pointermove', move); cv.removeEventListener('pointerup', up); cv.removeEventListener('pointercancel', up); cv.removeEventListener('wheel', wheel); };
  }
  function onTap(e) {
    if (!R || R.ward || R.el.querySelector('.h3-shop').hidden === false) return;
    const b = R.cv.getBoundingClientRect();
    const v2 = new T.Vector2((e.clientX - b.left) / b.width * 2 - 1, -(e.clientY - b.top) / b.height * 2 + 1);
    R.ray.setFromCamera(v2, R.cam);
    const hits = R.ray.intersectObjects(R.room.children, true);
    if (!hits.length) return;
    if (R.deco.on) return decoClick(hits[0]);
    for (const h of hits) {
      let ob = h.object; while (ob && !ob.userData.obj && !ob.userData.floor) ob = ob.parent;
      if (!ob) continue;
      if (ob.userData.obj && !R.src[ob.userData.obj.id].walk) { if (ACTS[R.src[ob.userData.obj.id].m]) useObj(ob.userData.obj); return; }
      const tx = Math.floor(h.point.x), ty = Math.floor(h.point.z);
      if (tx >= 0 && ty >= 0 && tx < R.N && ty < R.N && !occAt(tx, ty)) walkTo(tx, ty);
      return;
    }
  }
  function onClick(e) {
    const t = e.target.closest && e.target.closest('[data-h3],[data-h3use],[data-h3pl],[data-h3buy],[data-h3room],[data-wd]');
    if (!t || !R) return;
    if (t.dataset.wd != null) { if (R.ward && Places.wardClick(R.ward, t.dataset.wd) && R && R.ward) renderBar(); return; }
    if (R.ward && t.dataset.h3 !== 'close' && t.dataset.h3 !== 'zin' && t.dataset.h3 !== 'zout') return;
    if (t.dataset.h3use) { const o = R.lay.find((x) => x.id === t.dataset.h3use); if (o) useObj(o); return; }
    if (t.dataset.h3buy) return buy(+t.dataset.h3buy);
    if (t.dataset.h3room != null) { const i = +t.dataset.h3room; R.focus = i < 0 ? null : i; R.zoom = 1; renderRooms(); return; }
    if (t.dataset.h3pl) {
      const o = R.lay.find((x) => x.id === t.dataset.h3pl);
      if (o && autoPlace(o)) { R.deco.sel = o.id; Game.save(); buildRoom(); renderBar(); } else toast('Yer kalmadı, başka bir eşyayı depoya kaldır', 'bad');
      return;
    }
    const k = t.dataset.h3;
    const sel = R.lay.find((x) => x.id === R.deco.sel);
    if (k === 'close') { const fr = R.from; close(); backToPhone(fr); return; }
    if (k === 'spouse') return spTalk();
    if (k === 'hug') return spHug();
    if (k === 'spx') { const c = R.el.querySelector('.h3-spc'); if (c) c.hidden = true; return; }
    if (k === 'zin' || k === 'zout') { R.zoom = U.clamp((R.zoom || 1) + (k === 'zin' ? -0.15 : 0.15), ZMIN, ZMAX); return; }
    if (k === 'deco') { R.deco.on = true; R.deco.sel = null; R.pl.path = []; renderBar(); return; }
    if (k === 'done') { R.deco.on = false; R.deco.sel = null; decoMark(); renderBar(); return; }
    if (k === 'shop') return shopView();
    if (k === 'shopx') { R.el.querySelector('.h3-shop').hidden = true; return; }
    if (k === 'rot' && sel) { const nr = (sel.r + 1) % 4; if (fits(sel, sel.gx, sel.gy, nr)) { sel.r = nr; Game.save(); buildRoom(); renderBar(); } else toast('Döndürmek için yer yok', 'bad'); return; }
    if (k === 'sto' && sel) { sel.placed = false; R.deco.sel = null; Game.save(); buildRoom(); renderBar(); }
  }
  const CSS = `.h3{position:fixed;inset:0;z-index:9000;background:#0d1020;display:flex;flex-direction:column;color:#f3f4f8;font-family:inherit}
.h3-top{display:flex;align-items:center;gap:10px;padding:calc(env(safe-area-inset-top,0px) + 8px) 12px 8px;background:linear-gradient(180deg,#141a33,#0d1020)}
.h3-top .h3-tt{flex:1;min-width:0}.h3-top b{display:block;font-size:17px}.h3-sub{display:block;font-size:12px;opacity:.7;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.h3-x{background:rgba(255,255,255,.1);border:0;color:#fff;width:36px;height:36px;border-radius:50%;font-size:16px;flex:none}
.h3-apb{font-size:12px;background:rgba(255,207,63,.15);color:#ffcf3f;border-radius:999px;padding:4px 10px;white-space:nowrap}
.h3-view{position:relative;flex:1;min-height:0}.h3 canvas{display:block;width:100%;height:100%;touch-action:none}
.h3-zm{position:absolute;right:10px;bottom:10px;display:flex;flex-direction:column;gap:6px}.h3-zm button{width:38px;height:38px;border-radius:50%;border:0;background:rgba(10,14,30,.75);color:#fff;font-size:20px;font-weight:700}
.h3-spb{position:absolute;left:10px;top:58px;z-index:2;display:flex;align-items:center;gap:6px;max-width:60%;padding:7px 12px 7px 10px;border-radius:999px;border:1px solid rgba(255,111,138,.45);background:rgba(10,14,30,.78);color:#fff;font-weight:700;font-size:13px;font-family:inherit;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.h3-spb span{overflow:hidden;text-overflow:ellipsis}
.h3-spc{position:absolute;left:10px;right:58px;bottom:10px;z-index:3;padding:12px 14px;border-radius:16px;background:rgba(14,19,40,.94);border:1px solid rgba(255,111,138,.35);box-shadow:0 8px 24px rgba(0,0,0,.35)}
.h3-spc b{display:block;color:#ff9db0;font-size:13px;margin-bottom:4px}.h3-spc p{margin:0 0 10px;font-size:14px;line-height:1.4;color:#eef1fa}
.h3-spr{display:flex;gap:8px}.h3-spr button{flex:1;min-width:0;padding:9px 10px;border-radius:12px;border:0;font-weight:700;font-size:13px;font-family:inherit;color:#fff}.h3-sph{background:linear-gradient(135deg,#ff6f8a,#d8436a)}.h3-sph:disabled{opacity:.5}.h3-spx{background:rgba(255,255,255,.1)}
.h3-load{position:absolute;inset:0;display:grid;place-items:center;background:radial-gradient(circle at 50% 40%,#1c2550,#0d1020 70%);z-index:3;transition:opacity .35s}
.h3-load.out{opacity:0;pointer-events:none}.h3-ld{display:flex;flex-direction:column;align-items:center;gap:12px}
.sf-ldlogo{font-family:var(--display,inherit);font-weight:800;font-style:italic;font-size:34px;letter-spacing:-.01em;line-height:1;color:#fff}.sf-ldlogo span{color:var(--flood,#ffcf3f)}
.sf-ball{width:30px;height:30px;animation:sfball .55s cubic-bezier(.5,0,.5,1) infinite alternate;filter:drop-shadow(0 8px 6px rgba(0,0,0,.45))}
@keyframes sfball{from{transform:translateY(-16px) rotate(0)}to{transform:translateY(4px) rotate(140deg)}}
@media (max-width:900px){.h3{bottom:calc(var(--tabbar,64px) + env(safe-area-inset-bottom,0px))}.h3 .h3-bar{padding-bottom:10px}}
html.h3-lock,html.h3-lock body{overflow:hidden!important;overscroll-behavior:none}.h3{overscroll-behavior:contain}.h3 .h3-bar,.h3 .h3-shop{overscroll-behavior:contain}
.h3-house{width:72px;height:72px;fill:none;stroke:#ffcf3f;stroke-width:3;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:160;animation:h3draw 1.6s ease-in-out infinite alternate}
.h3-door{fill:rgba(255,207,63,.25)}@keyframes h3draw{from{stroke-dashoffset:160}to{stroke-dashoffset:0}}
.h3-lt{font-size:14px;opacity:.9}.h3-pb{width:160px;height:5px;border-radius:3px;background:rgba(255,255,255,.12);overflow:hidden}.h3-pb i{display:block;height:100%;width:0;background:#ffcf3f;border-radius:3px;transition:width .3s}
.h3-rooms{position:absolute;left:8px;right:8px;top:8px;display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;z-index:2}.h3-rooms::-webkit-scrollbar{display:none}
.h3-rooms button{flex:none;background:rgba(10,14,30,.72);color:#fff;border:1px solid rgba(255,255,255,.14);border-radius:999px;padding:6px 11px;font-size:12px;font-weight:600;backdrop-filter:blur(4px)}
.h3-rooms button.on{background:#ffcf3f;color:#1b1400;border-color:#ffcf3f}
.h3-toast{top:48px!important}
.h3-toast{position:absolute;left:10px;right:10px;top:10px;display:flex;flex-direction:column;align-items:center;gap:6px;pointer-events:none}
.h3-t{background:rgba(10,14,30,.88);border:1px solid rgba(255,255,255,.12);border-radius:10px;padding:7px 12px;font-size:13px;font-weight:600;text-align:center;animation:h3t 2.6s forwards}
.h3-t.good{border-color:#3ddc84}.h3-t.bad{border-color:#ff5a5f}
@keyframes h3t{0%{opacity:0;transform:translateY(-6px)}8%{opacity:1;transform:none}85%{opacity:1}100%{opacity:0}}
.h3-bar{padding:8px 10px calc(env(safe-area-inset-bottom,0px) + 10px);background:#121732;border-top:1px solid rgba(255,255,255,.08);display:flex;flex-direction:column;gap:8px;max-height:40vh;overflow-y:auto}
.h3-acts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}.h3-acts::-webkit-scrollbar{display:none}.h3-acts .h3-act{scroll-snap-align:start}
.h3-act{text-align:left;background:#1b2246;border:1px solid rgba(255,255,255,.1);border-radius:10px;padding:7px 9px;color:#fff;min-width:0}
.h3-act{display:grid;grid-template-columns:26px minmax(0,1fr);column-gap:7px;row-gap:1px;align-items:center;align-content:center;min-height:58px}.h3-act i{grid-row:span 3;font-style:normal;font-size:20px;text-align:center}
.h3-act b{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden;font-size:13px;line-height:1.2;overflow-wrap:anywhere}.h3-act small{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;font-size:11px;line-height:1.25;opacity:.75;overflow-wrap:anywhere}.h3-act small.h3-cost{opacity:1;color:#ffd76a;-webkit-line-clamp:1}
.h3-act.done{opacity:.45}
.h3-tools{display:flex;gap:6px;flex-wrap:wrap}.h3-btn{flex:1;background:#ffcf3f;color:#1b1400;border:0;border-radius:10px;padding:9px 12px;font-weight:700;font-size:13px;min-width:0}
.h3-btn.ghost{background:rgba(255,255,255,.1);color:#fff}.h3-btn[disabled]{opacity:.4}
.h3-hint{font-size:12px;opacity:.85}.h3-inv{display:flex;gap:6px;flex-wrap:wrap;align-items:center}.h3-inv span{font-size:11px;opacity:.6;margin-right:2px}
.h3-n{font-style:normal;background:#ffcf3f;color:#1b1400;border-radius:9px;padding:0 6px;margin-left:4px;font-size:11px}
.h3-inv button{background:#1b2246;border:1px solid rgba(255,207,63,.4);color:#ffcf3f;border-radius:8px;padding:6px 9px;font-size:12px}
.h3-shop{position:absolute;inset:0;background:rgba(8,10,22,.94);overflow:auto;padding:12px}
.h3-sh{max-width:520px;margin:0 auto}.h3-shh{display:flex;align-items:center;justify-content:space-between;margin-bottom:6px}.h3-shh b{font-size:17px}
.h3-note{font-size:12px;opacity:.75;margin:0 0 10px}.h3-list{display:flex;flex-direction:column;gap:6px}
.h3-it{display:flex;align-items:center;gap:10px;background:#1b2246;border-radius:10px;padding:8px 10px}.h3-it span{flex:1;min-width:0}.h3-it b{display:block;font-size:14px}.h3-it small{display:block;font-size:11px;opacity:.7}
.h3-it .h3-btn{flex:none;min-width:96px}`;

  // ---------- aç / kapat ----------
  // from: 'map' | 'phone' → geri tuşu telefona döner; yoksa oyunun ana ekranına
  // ---------- eş (evliyken evde) ----------
  // Evliysen eşin evde bir şeyle uğraşır: mutfakta yemek, oturma odasında kitap ya da telefon, yatak odasında esneme.
  // Ara sıra başka bir işe geçer. Üstteki baloncuğa dokununca kısa bir sohbet; haftada bir sarılmak ilişkiye ve morale iyi gelir.
  const SP_ACT = { kitchen: 'cook', kitchenIsland: 'cook', fridge: 'cook', coffeetable: 'read', sofa: 'read', tv: 'phone', bed: 'stretch', desk: 'phone', bathtub: 'phone', vanity: 'phone' };
  const SP_SKIN = ['#f1c9a5', '#e0ac7e', '#c98e62', '#a8714a', '#7a4e33'], SP_HAIR = ['#2b1d14', '#4a2f1f', '#7a4b2a', '#b98a4e', '#1a1a1a', '#8a3b1f'], SP_STY = ['long', 'pony', 'bun', 'wavy', 'curly', 'braids'], SP_TOP = ['#e86f8f', '#6fa8e8', '#f2c14e', '#8fd18a', '#b58be0', '#f08a5d'];
  function spGf() { try { const g = Game.p && Game.p.life && Game.p.life.gf; return g && g.married && R && R.info && !R.info.kid ? g : null; } catch (e) { return null; } }
  function spHash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function spSpots() {
    const out = [], N = R.N, px = Math.round(R.pl.x), py = Math.round(R.pl.y);
    objsOf().forEach((o) => {
      const s = R.src[o.id], pose = s && SP_ACT[s.m];
      if (!pose) return;
      const f = fp(o), cx = f.x + f.w / 2, cy = f.y + f.d / 2;
      const ring = [];
      for (let x = f.x - 1; x <= f.x + f.w; x++) { ring.push([x, f.y - 1]); ring.push([x, f.y + f.d]); }
      for (let y = f.y; y < f.y + f.d; y++) { ring.push([f.x - 1, y]); ring.push([f.x + f.w, y]); }
      const ok = ring.filter(([x, y]) => x >= 0 && y >= 0 && x < N && y < N && !occAt(x, y) && !(x === px && y === py) && !(x < f.x && y < f.y) && !(x >= f.x + f.w && y >= f.y + f.d) && !(x < f.x && y >= f.y + f.d) && !(x >= f.x + f.w && y < f.y));
      if (ok.length) { const [x, y] = ok[0]; out.push({ x, y, pose, face: Math.atan2(cx - (x + 0.5), cy - (y + 0.5)), m: s.m }); }
    });
    return out;
  }
  function spInit() {
    const g = spGf();
    if (!g || typeof HomeChar === 'undefined' || !HomeChar.make) return;
    const h = spHash(String(g.name || 'es') + '|' + (g.since || 0));
    const look = { skin: SP_SKIN[h % SP_SKIN.length], hair: SP_HAIR[(h >>> 3) % SP_HAIR.length], style: SP_STY[(h >>> 6) % SP_STY.length] };
    let ch = null;
    try { ch = HomeChar.make(look, { female: true, outfit: 'casual', shirt: SP_TOP[(h >>> 9) % SP_TOP.length], shirt2: '#ffffff', number: null }, T); } catch (e) { ch = null; }
    if (!ch || !ch.g) return;
    R.sp = { ch, g, path: [], x: 0, y: 0, face: 0, spot: null, t: 0, i: h % 7 };
    R.scene.add(ch.g);
    spPick(true);
    const v = R.el.querySelector('.h3-view');
    if (v && !v.querySelector('.h3-spb')) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'h3-spb'; b.dataset.h3 = 'spouse';
      b.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="#ff6f8a"><path d="M12 21s-7.5-4.6-9.6-9.1C.9 8.6 3 5 6.4 5c2 0 3.6 1.1 4.6 2.6C12 6.1 13.6 5 15.6 5 19 5 21.1 8.6 19.6 11.9 17.5 16.4 12 21 12 21z"/></svg><span></span>';
      b.querySelector('span').textContent = g.name || T2('Eşin');
      v.appendChild(b);
    }
  }
  // yeni bir uğraş seç; ilkinde doğrudan yerine konur, sonra yürüyerek gider
  function spPick(first) {
    const S0 = R.sp; if (!S0) return;
    const spots = spSpots();
    if (!spots.length) {
      const free = []; for (let y = 0; y < R.N; y++) for (let x = 0; x < R.N; x++) if (!occAt(x, y) && !(x === Math.round(R.pl.x) && y === Math.round(R.pl.y))) free.push([x, y]);
      if (!free.length) { S0.ch.g.visible = false; return; }
      const [x, y] = free[S0.i % free.length]; spots.push({ x, y, pose: 'phone', face: 0, m: '' });
    }
    S0.ch.g.visible = true;
    S0.i = (S0.i + 1) % 1000;
    const cur = S0.spot, cand = spots.filter((p) => !cur || p.m !== cur.m || spots.length === 1);
    const sp = cand[S0.i % cand.length];
    S0.spot = sp; S0.t = 22 + (S0.i % 3) * 6;
    if (first) { S0.x = sp.x; S0.y = sp.y; S0.face = sp.face; S0.path = []; return; }
    const path = findPath(Math.round(S0.x), Math.round(S0.y), sp.x, sp.y);
    if (path === null) { S0.x = sp.x; S0.y = sp.y; S0.face = sp.face; S0.path = []; } else S0.path = path;
  }
  function spTick(dt) {
    const S0 = R.sp; if (!S0 || !S0.ch.g.visible && !S0.spot) return;
    const ch = S0.ch, moving = S0.path.length > 0;
    if (moving) {
      const [tx, ty] = S0.path[0], dx = tx - S0.x, dy = ty - S0.y, d = Math.hypot(dx, dy), v = 1.7 * dt;
      if (d > 0.001) S0.face = Math.atan2(dx, dy);
      if (d <= v) { S0.x = tx; S0.y = ty; S0.path.shift(); if (!S0.path.length && S0.spot) S0.face = S0.spot.face; } else { S0.x += dx / d * v; S0.y += dy / d * v; }
    } else {
      S0.t -= dt;
      // eşya taşındıysa ya da oyuncu tam üstüne geldiyse yer değiştirir
      const blocked = occAt(Math.round(S0.x), Math.round(S0.y));
      if (S0.t <= 0 || blocked) { if (blocked) { S0.spot = null; spPick(true); } else spPick(false); }
    }
    ch.g.position.set(S0.x + 0.5, 0, S0.y + 0.5);
    ch.g.rotation.y = lerpAng(ch.g.rotation.y, S0.face, Math.min(1, dt * 8));
    const want = S0.path.length ? 'walk' : (S0.spot && S0.spot.pose) || 'idle';
    if (ch.cur !== want) { ch.cur = want; if (ch.setPose) ch.setPose(want); }
    if (ch.update) ch.update(dt);
  }
  const SP_LINES = {
    cook: ['Akşama senin sevdiğin yemeği yapıyorum.', 'Maç günü hafif bir şeyler yesen iyi olur, salata hazırlıyorum.', 'Tadına bakar mısın? Biraz tuz eksik gibi.'],
    read: ['Bu kitap çok güzel, bitirince sana anlatırım.', 'Biraz kafa dinliyorum, sen de otursana yanıma.', 'Dünkü maçı yazmışlar, seni çok övmüşler.'],
    phone: ['Annemle konuşuyorum, sana selamı var.', 'Arkadaşlarım hafta sonu yemeğe gelmek istiyor.', 'Tatil fotoğraflarımıza bakıyordum, ne güzel günlerdi.'],
    stretch: ['Benimle esneme yapsana, sakatlıklardan korur.', 'Sabah yürüyüşü bana çok iyi geliyor.', 'Bugün kendimi çok enerjik hissediyorum.'],
  };
  function spTalk() {
    const S0 = R.sp, g = spGf(); if (!S0 || !g) return;
    const v = R.el.querySelector('.h3-view'); if (!v) return;
    let card = v.querySelector('.h3-spc');
    if (!card) { card = document.createElement('div'); card.className = 'h3-spc'; v.appendChild(card); }
    const pose = (S0.spot && S0.spot.pose) || 'phone', arr = SP_LINES[pose] || SP_LINES.phone;
    const low = (g.rel || 0) < 40;
    const line = low ? 'Son zamanlarda pek konuşmuyoruz. Biraz daha vakit ayırsan?' : arr[(S0.i + Math.floor(Date.now() / 60000)) % arr.length];
    const used = usedNow(), done = !!used.hug;
    card.innerHTML = '<b></b><p></p><div class="h3-spr"><button type="button" class="h3-sph" data-h3="hug"></button><button type="button" class="h3-spx" data-h3="spx"></button></div>';
    card.querySelector('b').textContent = g.name || T2('Eşin');
    card.querySelector('p').textContent = T2(line);
    const hb = card.querySelector('.h3-sph'); hb.textContent = T2(done ? 'Bu hafta sarıldınız' : 'Sarıl'); hb.disabled = done;
    card.querySelector('.h3-spx').textContent = T2('Kapat');
    card.hidden = false;
  }
  function spHug() {
    const g = spGf(), p = Game.p; if (!g || !p) return;
    const used = usedNow(); if (used.hug) return;
    used.hug = 1;
    g.rel = U.clamp((g.rel || 0) + 3, 0, 100);
    try { Player.addMorale(p, 1); } catch (e) { /* yok */ }
    try { Game.save(); } catch (e) { /* yok */ }
    if (R.sp) { R.sp.face = Math.atan2(R.pl.x - R.sp.x, R.pl.y - R.sp.y); }
    toast(`${T2('İlişki')} +3 · ${T2('Moral')} +1`, 'good');
    const c = R.el.querySelector('.h3-spc'); if (c) c.hidden = true;
  }
  function spDispose() {
    if (!R || !R.sp) return;
    try { R.scene.remove(R.sp.ch.g); if (R.sp.ch.dispose) R.sp.ch.dispose(); else disposeTree(R.sp.ch.g); } catch (e) { /* yok */ }
    R.sp = null;
  }

  function open(o) {
    if (R || !Game.state || !Game.state.player) return;
    try { const ps = Game.state.places || (Game.state.places = { used: { w: '', k: {} }, visits: 0 }); ps.loc = 'home'; } catch (x) { /* yok */ }
    if (!document.getElementById('h3css')) { const st = document.createElement('style'); st.id = 'h3css'; st.textContent = CSS; document.head.appendChild(st); }
    const el = document.createElement('div');
    el.className = 'h3';
    el.innerHTML = `<div class="h3-top"><button type="button" class="h3-x" data-h3="close" aria-label="Kapat">←</button><span class="h3-tt"><b>Evim</b><span class="h3-sub"></span></span><span class="h3-apb">${typeof Tokens !== 'undefined' ? `⭐ <span class="h3-ap">${Tokens.left()}</span> token` : `⚡ <span class="h3-ap">${Game.state.ap}</span> aksiyon`}</span></div>
      <div class="h3-view"><canvas></canvas><div class="h3-rooms"></div><div class="h3-zm"><button type="button" data-h3="zin" aria-label="Yakınlaştır">+</button><button type="button" data-h3="zout" aria-label="Uzaklaştır">−</button></div><div class="h3-load"><div class="h3-ld"><div class="sf-ldlogo">STAR<span>FOOT</span></div><svg class="sf-ball" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17" fill="#fff" stroke="#1b2246" stroke-width="2"/><path d="M20 11l7 5-2.7 8.2h-8.6L13 16z" fill="#1b2246"/><path d="M20 11V4M27 16l7-2M24.3 24.2l4.2 6M15.7 24.2l-4.2 6M13 16l-7-2" stroke="#1b2246" stroke-width="2"/></svg><b class="h3-lt">Evin hazırlanıyor…</b><div class="h3-pb"><i></i></div></div></div><div class="h3-toast"></div><div class="h3-shop" hidden></div></div>
      <div class="h3-bar"></div>`;
    document.body.appendChild(el);
    el.addEventListener('click', onClick);
    fitTabs(el); lockPage(true);
    window.addEventListener('resize', onWinResize);
    R = { from: (o && o.from) || null, el, cv: el.querySelector('canvas'), deco: { on: false, sel: null }, pl: { x: 0, y: 0, face: 0, path: [], phase: 0, cb: null, pose: null, poseT: 0 }, alive: true, last: performance.now() };
    if (typeof Premium !== 'undefined' && Premium.track) Premium.track('home3d_open', {});
    prog(18, 'Evin hazırlanıyor…');
    load().then(() => {
      if (!R) return;
      T = window.THREE;
      prog(55, 'Mobilyalar yerleştiriliyor…');
      setTimeout(() => { if (!R) return; try { start(); } catch (e) { fail(e); } }, 60);
    }).catch(fail);
  }
  function prog(v, txt) {
    if (!R) return;
    const l = R.el.querySelector('.h3-load'); if (!l) return;
    const i = l.querySelector('.h3-pb i'); if (i) i.style.width = v + '%';
    if (txt) { const b = l.querySelector('.h3-lt'); if (b) b.textContent = T2(txt); }
  }
  function fail(e) {
    try { if (typeof ScreenGuard !== 'undefined' && ScreenGuard.report) ScreenGuard.report((e && e.message) || 'home3d', 'home3d', 0, e); } catch (x) { /* yok */ }
    if (R) { const l = R.el.querySelector('.h3-lt'); if (l) l.textContent = T2('Bu cihazda 3D ev açılamadı.'); const pb = R.el.querySelector('.h3-pb'); if (pb) pb.remove(); }
  }
  function start() {
    const info = homeInfo();
    R.info = info;
    syncLayout(info);
    const lt = lite() || !!R.forceLite;
    if (!R.gl) { glEnter(); R.gl = 1; }
    // iPhone'da çizim alanı bazen geçici olarak oluşturulamıyor (önceki alan geç bırakılıyor, bellek baskısı):
    // kısa beklemeyle ve daha hafif ayarlarla en fazla 2 kez daha denenir; hata yalnız son denemede bildirilir
    let ren;
    try {
      ren = new T.WebGLRenderer(R.glTry ? { canvas: R.cv, antialias: false, powerPreference: 'default' } : { canvas: R.cv, antialias: !lt, powerPreference: 'low-power' });
    } catch (e) {
      if ((R.glTry || 0) < 2 && R.alive !== false) {
        R.glTry = (R.glTry || 0) + 1; R.forceLite = true;
        try { if (typeof Premium !== 'undefined' && Premium.track) Premium.track('gl_retry', { k: 'home3d', n: R.glTry }); } catch (x) { /* yok */ }
        const me = R;
        setTimeout(() => { if (R !== me) return; try { start(); } catch (x) { fail(x); } }, 450 * R.glTry);
        return;
      }
      throw e;
    }
    if (R.glTry) { try { if (typeof Premium !== 'undefined' && Premium.track) Premium.track('gl_retry_ok', { k: 'home3d', n: R.glTry }); } catch (x) { /* yok */ } }
    ren.setPixelRatio(pixelRatio(lt));
    ren.outputEncoding = T.sRGBEncoding; ren.toneMapping = T.ACESFilmicToneMapping; ren.toneMappingExposure = 1.05;
    ren.shadowMap.enabled = shadowsOn(lt); ren.shadowMap.type = T.PCFSoftShadowMap;
    const scene = new T.Scene(); scene.background = new T.Color('#0d1020');
    const cam = new T.PerspectiveCamera(30, 1, 0.8, 120); // yakın sınır 0.8: derinlik hassasiyeti artar, yüzey titremesi azalır
    scene.add(new T.HemisphereLight('#e4ecff', '#6b5846', 0.62));
    const N = info.n, sun = new T.DirectionalLight('#fff1dc', 1.35);
    sun.position.set(N / 2 + 6.5, 12, N / 2 + 3); sun.target.position.set(N / 2, 0, N / 2); scene.add(sun, sun.target);
    if (shadowsOn(lt)) { sun.castShadow = true; sun.shadow.mapSize.set(shadowSize(), shadowSize()); Object.assign(sun.shadow.camera, { left: -N, right: N, top: N, bottom: -N, near: 1, far: 50 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; }
    Object.assign(R, { ren, scene, cam, ray: new T.Raycaster(), camAt: new T.Vector3(N / 2 - 0.4, 0.55, N / 2 - 0.4) });
    buildRoom();
    const sp = spawn(); R.pl.x = sp[0]; R.pl.y = sp[1]; R.pl.face = Math.PI;
    R.char = makeChar(); scene.add(R.char.g);
    try { spInit(); } catch (e) { console.error(e); R.sp = null; }
    R.ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    if (R.ro) R.ro.observe(R.cv); else window.addEventListener('resize', resize);
    resize(); placeCam(1);
    R.pan = { x: 0, z: 0 };
    R.ungest = gesture(R.cv, R, () => R.N, onTap);
    prog(100);
    const l = R.el.querySelector('.h3-load'); if (l) { setTimeout(() => l.classList.add('out'), 150); setTimeout(() => l.remove(), 600); }
    renderBar();
    R.cap = fpsCap(lt);
    try { if (ren.compile) ren.compile(scene, cam); } catch (e) { /* yok */ }
    R.raf = requestAnimationFrame(loop);
    const newOnes = R.lay.filter((o) => !o.placed).length;
    if (newOnes) toast(`${newOnes} eşya depoda bekliyor · Evi düzenle`, '');
  }
  function onWinResize() { if (R) fitTabs(R.el); }
  function close() {
    if (!R) return;
    R.alive = false;
    if (R.gl) { R.gl = 0; glLeave(); }
    clearTimeout(R.pvT);
    if (R.raf) cancelAnimationFrame(R.raf);
    try { if (R.ro) R.ro.disconnect(); else window.removeEventListener('resize', resize); } catch (e) { /* yok */ }
    try {
      if (R.room) disposeTree(R.room);
      if (R.char) { if (R.char.dispose) R.char.dispose(); else disposeTree(R.char.g); }
      if (R.sp && R.sp.ch) { if (R.sp.ch.dispose) R.sp.ch.dispose(); else disposeTree(R.sp.ch.g); }
      if (R.ren) { R.ren.dispose(); if (R.ren.forceContextLoss) R.ren.forceContextLoss(); }
      releaseShared(R.scene);
    } catch (e) { /* yok */ }
    window.removeEventListener('resize', onWinResize);
    R.el.remove();
    R = null;
    if (!document.querySelector('.h3')) lockPage(false);
    Game.save();
    Game.render();
  }
  // telefondan gelindiyse kapatınca telefona (haritaya ya da ana ekranına) dön
  function backToPhone(fr) {
    if (!fr || typeof Phone === 'undefined') return;
    setTimeout(() => { try { if (Phone.show) Phone.show(fr === 'map' ? 'map' : null); } catch (x) { /* yok */ } }, 40);
  }
  // diğer 3D mekânlar (js/places.js) için ortak araçlar; evin kendi durumuna (R) dokunmaz
  function kit() {
    T = window.THREE;
    if (!document.getElementById('h3css')) { const st = document.createElement('style'); st.id = 'h3css'; st.textContent = CSS; document.head.appendChild(st); }
    return { T, load, H, mat, mesh, B, Cy, Sp, shade, ctex, textTex, floorMat, blob, makeChar, disposeTree, releaseShared, lite, glEnter, glLeave, fpsCap, shadowSize, shadowsOn, android: ANDROID, lerpAng, weekKey, priceOf, gesture, camAim, ZMIN, ZMAX, backToPhone, pixelRatio, fitTabs, lockPage };
  }
  return { open, close, load, isOpen: () => !!R, glGuard: () => Object.assign({ android: ANDROID, safe: glSafe() }, gget()), spState: () => (R && R.sp ? { pose: R.sp.spot && R.sp.spot.pose, m: R.sp.spot && R.sp.spot.m, x: R.sp.x, y: R.sp.y, vis: R.sp.ch.g.visible, walking: R.sp.path.length > 0, occ: occAt(Math.round(R.sp.x), Math.round(R.sp.y)) } : null), spNext: () => { if (R && R.sp) { R.sp.t = 0; } }, hasTree: () => !!(R && R.room && R.room.getObjectByName('nytree')), SHOP, ACTS, priceOf, homeInfo, sources, kit };
})();

// alttaki sekmelere (Merkez, Lig, Kadro, Profil, Telefon) dokununca açık 3D görünüm kapanır
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('#tabs button');
  if (!b) return;
  try { if (typeof Places !== 'undefined' && Places.isOpen && Places.isOpen()) Places.close(); } catch (x) { /* yok */ }
  try { if (Home3D.isOpen()) Home3D.close(); } catch (x) { /* yok */ }
}, true);

// telefona "Evim" uygulaması
(function () {
  if (typeof Phone === 'undefined') return;
  Phone.ext = Phone.ext || [];
  Phone.views = Phone.views || {};
  const ic = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/></svg>';
  Phone.ext.unshift({ k: 'home3d', n: 'Evim', bg: 'linear-gradient(135deg,#ffb347,#e0663a)', ic, on: () => !!(Game.state && Game.state.player) });
  Phone.views.home3d = () => {
    setTimeout(() => { try { Phone.app = null; if (Phone.close) Phone.close(); } catch (e) { /* yok */ } Home3D.open({ from: 'phone' }); }, 30);
    return '<div class="ph-appv"><div class="ph-body"><p class="ph-note">Evin açılıyor…</p></div></div>';
  };
})();
