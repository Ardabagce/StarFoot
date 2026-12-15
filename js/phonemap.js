// Telefonda "Harita" uygulaması: koddan çizilen, telifsiz, gece modu bir şehir haritası.
// Şehir semtlere ayrılır (mahalle, merkez, butik sokak, spor bölgesi, sahil, havalimanı); yerler bu semtlere dağılır.
// Gidilebilir yerler js/places.js (Places.DEFS) içinde tanımlıdır; tanımı olmayanlar "Yakında" görünür.
(function () {
  if (typeof Phone === 'undefined') return;
  const W = 2400, H = 2600; // dünya boyutu (harita birimi)
  const KM = 0.005; // 1 birim ≈ 5 m: mahalle içi 1-2 km, havalimanı 10 km civarı
  const st = { sel: null, going: false, mode: null, cam: null, camC: null, fresh: true, flyFrom: null };
  const esc = (t) => (typeof U !== 'undefined' && U.esc ? U.esc(t) : String(t));
  const tr = (t) => (typeof I18N !== 'undefined' && I18N.t ? I18N.t(t) : t);
  const LOW = () => typeof Perf !== 'undefined' && !!Perf.low;
  const r0 = (v) => Math.round(v), r1 = (v) => Math.round(v * 10) / 10;

  // oyuncuya göre sabit tohum: harita her açılışta aynı kalsın
  function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

  // haritadaki yerler; go: açılan 3D mekân (Places), go yoksa "Yakında"
  // d: semt (res mahalle, down merkez, well butik/sağlık sokağı, sport spor bölgesi, coast sahil, air havalimanı)
  // lm: kendine özel yeri olan simge yapılar. Sıra değişmesin; yeni yer en sona eklenir (eski yerlerin konumu değişmez).
  const SOON = [
    { k: 'stadium', n: 'Stadyum', c: '#e0663a', go: 'stadium', d: 'sport', lm: 'stadium' },
    { k: 'train', n: 'Antrenman tesisi', c: '#2fae6b', go: 'train', d: 'sport', lm: 'train' },
    { k: 'mall', n: 'Alışveriş merkezi', c: '#9b6bff', go: 'mall', d: 'down' },
    { k: 'beach', n: 'Sahil', c: '#2e9bd6', go: 'beach', d: 'coast', lm: 'beach' },
    { k: 'food', n: 'Restoran', c: '#f2a93b', go: 'rest', d: 'down' },
    { k: 'club', n: 'Gece kulübü', c: '#e04f8a', go: 'club', d: 'down' },
    { k: 'family', n: 'Ailenin evi', c: '#46c08f', go: 'family', d: 'res' },
    { k: 'physio', n: 'Fizyoterapi merkezi', c: '#3fb6c9', go: 'physio', d: 'well' },
    { k: 'agent', n: 'Menajer ofisi', c: '#c9a227', go: 'agent', d: 'down' },
    { k: 'cars', n: 'Araba galerisi', c: '#d9452f', go: 'cars', d: 'down' },
    { k: 'school', n: 'Okul', c: '#5b7fe0', go: 'school', d: 'res' },
    { k: 'airport', n: 'Havalimanı', c: '#7d8fa8', go: 'airport', d: 'air', lm: 'airport' },
    { k: 'barber', n: 'Berber', c: '#c98a4b', go: 'barber', d: 'well' },
    { k: 'tailor', n: 'Terzi', c: '#8a7cf0', go: 'tailor', d: 'well' },
    { k: 'spa', n: 'Spa ve masaj', c: '#4fc3a1', go: 'spa', d: 'well' },
    { k: 'psych', n: 'Spor psikoloğu', c: '#6c9cf0', go: 'psych', d: 'well' },
    { k: 'gym', n: 'Özel spor salonu', c: '#e8743b', go: 'gym', d: 'well' },
    { k: 'yoga', n: 'Yoga stüdyosu', c: '#a78bdb', go: 'yoga', d: 'well' },
    { k: 'diet', n: 'Beslenme uzmanı', c: '#7cc35a', go: 'diet', d: 'well' },
    { k: 'tattoo', n: 'Dövme stüdyosu', c: '#5c6b80', go: 'tattoo', d: 'down' },
    { k: 'gaming', n: 'Oyun salonu', c: '#5f6cf0', go: 'gaming', d: 'down' },
    { k: 'cinema', n: 'Sinema', c: '#d64a5a', go: 'cinema', d: 'down' },
    { k: 'arena', n: 'Basketbol arenası', c: '#e08a2e', go: 'arena', d: 'sport' },
    { k: 'concert', n: 'Konser salonu', c: '#c04fd0', go: 'concert', d: 'down' },
    { k: 'studio', n: 'TV ve podcast stüdyosu', c: '#3a8fd6', go: 'studio', d: 'down' },
    { k: 'photo', n: 'Fotoğraf stüdyosu', c: '#d0a03a', go: 'photo', d: 'down' },
    { k: 'charity', n: 'Çocuk hastanesi', c: '#e86a8a', go: 'charity', d: 'res' },
    { k: 'golf', n: 'Golf kulübü', c: '#4caf6a', go: 'golf', d: 'coast' },
    { k: 'marina', n: 'Yat kulübü', c: '#2f8fc0', go: 'marina', d: 'coast' },
    { k: 'pitch', n: 'Mahalle sahası', c: '#6aa84f', go: 'pitch', d: 'res' },
    { k: 'event', n: 'Etkinlik alanı', c: '#ff8a3d', go: 'c_event', d: 'down' },
    { k: 'runway', n: 'Moda haftası', c: '#d63a8a', go: 'c_runway', d: 'down' },
    { k: 'launch', n: 'Lansman salonu', c: '#e0663a', go: 'c_launch', d: 'down' },
    { k: 'gala', n: 'Gala salonu', c: '#c9a24a', go: 'c_gala', d: 'down' },
    { k: 'wedding', n: 'Düğün bahçesi', c: '#f2b6c8', go: 'c_wedding', d: 'coast' },
    { k: 'kart', n: 'Karting pisti', c: '#c8322b', go: 'd_kart', d: 'sport' },
    { k: 'box', n: 'Boks salonu', c: '#8a1f24', go: 'd_box', d: 'sport' },
    { k: 'tennis', n: 'Tenis kulübü', c: '#2f7a4a', go: 'd_tennis', d: 'sport' },
    { k: 'bowl', n: 'Bowling salonu', c: '#9b5bff', go: 'd_bowl', d: 'sport' },
    { k: 'museum', n: 'Şehir müzesi', c: '#b08a4a', go: 'e_museum', d: 'down' },
    { k: 'bookcafe', n: 'Kitapçı-kafe', c: '#8a5a3a', go: 'e_bookcafe', d: 'res' },
    { k: 'gallery', n: 'Sanat galerisi', c: '#7a6ad0', go: 'e_gallery', d: 'well' },
    { k: 'theatre', n: 'Tiyatro', c: '#b02a38', go: 'e_theatre', d: 'down' },
    { k: 'bazaar', n: 'Çarşı', c: '#c86410', go: 'f_bazaar', d: 'down' },
    { k: 'funfair', n: 'Lunapark', c: '#d42a24', go: 'f_funfair', d: 'coast' },
    { k: 'runpark', n: 'Koşu parkı', c: '#2f8a4a', go: 'f_runpark', d: 'sport' },
    { k: 'trucks', n: 'Yemek kamyonları', c: '#e8920f', go: 'f_foodtrucks', d: 'res' },
    { k: 'shelter', n: 'Hayvan barınağı', c: '#e0a24a', go: 'g_shelter', d: 'res' },
    { k: 'fschool', n: 'Çocuk futbol okulu', c: '#f2b632', go: 'g_fschool', d: 'sport' },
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
    barber: '<circle cx="-2.6" cy="2.8" r="1.6"/><circle cx="2.6" cy="2.8" r="1.6"/><path d="M-1.6 1.6L3.4-4.6M1.6 1.6L-3.4-4.6"/>',
    tailor: '<path d="M0-.8v-.9a1.5 1.5 0 1 0-1.5-1.5"/><path d="M0-.8L-5 3h10z"/>',
    spa: '<path d="M0 4c-3.4-1.2-4.6-4-4-6.6 2 .2 3.4 1.6 4 3.4.6-1.8 2-3.2 4-3.4.6 2.6-.6 5.4-4 6.6z"/><path d="M0 .8C-.8-1-.8-3 0-4.6.8-3 .8-1 0 .8z"/>',
    gym: '<path d="M-5 0h10M-5-2.5v5M5-2.5v5M-3.5-1.5v3M3.5-1.5v3"/>',
    yoga: '<circle cx="0" cy="-3.6" r="1.3"/><path d="M0-2v3.5M-4 4l4-2.5L4 4M-4-1l4 1 4-1"/>',
    diet: '<path d="M-3.5 1a3.5 3.5 0 0 0 7 0c0-2.5-1.5-4-3.5-4s-3.5 1.5-3.5 4z"/><path d="M0-3c0-1.5.8-2 2-2"/>',
    tattoo: '<path d="M-4 4l5-5M1-1l2-2 2 2-2 2zM-4 4l-.6 .6"/>',
    gaming: '<rect x="-5" y="-2.5" width="10" height="5.5" rx="2.5"/><path d="M-3 .3h2M-2-.7v2M2.5 0h.01M3.5 1h.01"/>',
    cinema: '<rect x="-5" y="-3" width="10" height="7" rx="1"/><path d="M-5-1h10M-3-3l1-2M1-3l1-2"/>',
    arena: '<circle r="4.5"/><path d="M-4.5 0h9M0-4.5v9M-3.2-3.2c1.6 1.8 1.6 4.6 0 6.4M3.2-3.2c-1.6 1.8-1.6 4.6 0 6.4"/>',
    concert: '<path d="M-1.5 3.5V-4l5-1.2v7.2"/><circle cx="-3" cy="3.5" r="1.5"/><circle cx="2" cy="2" r="1.5"/>',
    studio: '<rect x="-2" y="-5" width="4" height="6.5" rx="2"/><path d="M-4 0a4 4 0 0 0 8 0M0 4v1.5M-2 5.5h4"/>',
    photo: '<rect x="-5" y="-2.5" width="10" height="7" rx="1.2"/><circle cy="1" r="2"/><path d="M-2-2.5l1-1.8h2l1 1.8"/>',
    charity: '<path d="M0 4.5S-5 1.5-5-1.6A2.6 2.6 0 0 1 0-3a2.6 2.6 0 0 1 5 1.4C5 1.5 0 4.5 0 4.5z"/><path d="M0-1.5v3M-1.5 0h3"/>',
    golf: '<path d="M-1 5V-5l4.5 1.8L-1-1.4"/><path d="M-4 5h6"/>',
    marina: '<path d="M0-5v8M-4 3c1.5 1.5 6.5 1.5 8 0M0-5l3.5 5.5H0"/>',
    event: '<path d="M-4 4l2.5-8 5.5 5.5z"/><path d="M1-3l1.5-1.5M3-1l2-.5M0-5V-6.5"/>',
    runway: '<path d="M0-5v10M-3.5 5h7M-2-2h4"/><circle cy="-5" r="1"/>',
    launch: '<path d="M-5 2h7l3-2v3H-5z"/><path d="M-3 2v-3h4"/>',
    gala: '<path d="M-3.5-4h7l-1 3a2.5 2.5 0 0 1-5 0zM0 1.5V5M-2 5h4"/>',
    wedding: '<path d="M-4 5V-1a4 4 0 0 1 8 0v6"/><path d="M0-2.5c-.8-1-2.3-.3-1.6.8L0-.5l1.6-1.2c.7-1.1-.8-1.8-1.6-.8z"/>',
    pitch: '<rect x="-5" y="-3.5" width="10" height="7" rx=".6"/><path d="M0-3.5v7"/><circle r="1.5"/>',
    psych: '<path d="M-.8 4.6V2.8c-2.2-.4-3.8-2.2-3.8-4.4a4.4 4.4 0 0 1 8.6-1.4l.8 2.2-1 .5v1.4c0 .8-.6 1.4-1.4 1.4H1.4v2.1"/><path d="M-1.2-2.4h1.6v1.6"/>',
    lock: '<rect x="-3" y="-1" width="6" height="4.6" rx="1"/><path d="M-1.8-1v-1.3a1.8 1.8 0 0 1 3.6 0V-1"/>',
    kart: '<circle cx="-2.8" cy="2.4" r="1.6"/><circle cx="2.8" cy="2.4" r="1.6"/><path d="M-4.6 .6h9.2M-1.2.6l.8-3h2.2l.8 3"/>',
    box: '<path d="M-3.2 1.4v-3.2a3.2 3.2 0 0 1 3.2-3.2h.6a3 3 0 0 1 3 3v3.4z"/><path d="M-3.2-.6c-1.6 0-1.8 2.4 0 2.4M-2.6 1.4h5.6v3h-5.6z"/>',
    tennis: '<ellipse cx="-1" cy="-1.6" rx="2.4" ry="3.2" transform="rotate(-40 -1 -1.6)"/><path d="M1 1.1l2.8 3.2M-2.6-1.4l3-1.4M-1.6.2l1.4-3.4"/><circle cx="3.4" cy="-3.6" r=".8"/>',
    bowl: '<path d="M-2.6-4.6c-1 0-1.4 1.2-1 2.2l.4 1.2c-.8 1.2-1 2.8-.5 4.6h2.2c.5-1.8.3-3.4-.5-4.6l.4-1.2c.4-1-0-2.2-1-2.2z"/><circle cx="2.6" cy="2" r="2.4"/>',
    museum: '<path d="M-4.6-1.6L0-4.4l4.6 2.8zM-3.6-1v4M-1.2-1v4M1.2-1v4M3.6-1v4M-4.8 3.6h9.6"/>',
    bookcafe: '<path d="M-4.6-3.2c1.6-.6 3.2-.6 4.6.4 1.4-1 3-1 4.6-.4v6c-1.6-.6-3.2-.6-4.6.4-1.4-1-3-1-4.6-.4z"/><path d="M0-2.8v6"/>',
    gallery: '<rect x="-4.4" y="-3.6" width="8.8" height="7.2" rx=".5"/><path d="M-4.4 2l2.6-2.6 2 2 1.6-1.4 2.6 2.4"/><circle cx="1.8" cy="-1.4" r=".8"/>',
    theatre: '<path d="M-4.6-4h9.2M-4.6-4c0 3 .6 6 1.6 8.4M4.6-4c0 3-.6 6-1.6 8.4M-4.6-4c1.4 2 3 3 4.6 3s3.2-1 4.6-3"/>',
    bazaar: '<path d="M-4.6-1.2l1-3h7.2l1 3zM-4.6-1.2c0 1 .8 1.6 1.6 1.6s1.5-.6 1.5-1.6c0 1 .7 1.6 1.5 1.6s1.5-.6 1.5-1.6c0 1 .7 1.6 1.5 1.6s1.6-.6 1.6-1.6M-3.8.4v4h7.6v-4"/>',
    funfair: '<circle cx="0" cy="-1.4" r="3.6"/><path d="M-2.5-3.9l5 5M2.5-3.9l-5 5M-1.6 4.4L0-1.4l1.6 5.8M-3.4 4.4h6.8"/>',
    runpark: '<circle cx="1.4" cy="-3.8" r="1"/><path d="M-2.6-.6l2-1.6 2.2 1 1.6 1.4M-.6-2.2l-.6 3.4-2.4 2.8M-1.2 1.2l2.4 1.2-.4 2.4"/>',
    trucks: '<path d="M-4.8 2.6v-5.4h6.4v5.4zM1.6-1h2.2l1.2 1.8v1.8H1.6"/><circle cx="-2.6" cy="3" r="1.1"/><circle cx="2.8" cy="3" r="1.1"/><path d="M-3.6-.8h3.8"/>',
    shelter: '<ellipse cx="0" cy="2" rx="1.9" ry="1.4"/><circle cx="-3.2" cy="-.8" r=".5"/><circle cx="-1.2" cy="-3" r=".5"/><circle cx="1.2" cy="-3" r=".5"/><circle cx="3.2" cy="-.8" r=".5"/>',
    fschool: '<circle cx="-1.6" cy="-3.6" r="1.1"/><path d="M-1.6-2.3l.3 3M-1.3.7l-1.6 3.8M-1.3.7l2.4 1.6M-3.6-1.4l2.2-.4 2.2-.8"/><circle cx="3" cy="3.4" r="1.3"/>',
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
  Phone.rides = rides;
  function homeName() {
    try { if (typeof Home3D !== 'undefined' && Home3D.homeInfo) { const i = Home3D.homeInfo(); return { n: i.name, m2: i.m2 }; } } catch (e) { /* yok */ }
    return { n: 'Ev', m2: 0 };
  }

  // ---------- kategoriler: liste, üst çipler ve arama bunlara göre düzenlenir ----------
  // i: simge (ICO). Listede olmayan (yeni eklenen) yer "Diğer"e düşer.
  const CATS = [
    { k: 'home', n: 'Ev & Aile', c: '#ff8a3d', i: 'home', ks: ['home', 'family'] },
    { k: 'foot', n: 'Futbol & Antrenman', c: '#2fae6b', i: 'pitch', ks: ['stadium', 'train', 'pitch', 'arena', 'box', 'tennis', 'runpark', 'fschool'] },
    { k: 'care', n: 'Sağlık & Bakım', c: '#3fb6c9', i: 'physio', ks: ['physio', 'spa', 'psych', 'diet', 'yoga', 'gym', 'barber', 'tailor', 'tattoo', 'shelter'] },
    { k: 'fun', n: 'Eğlence', c: '#e04f8a', i: 'concert', ks: ['food', 'club', 'cinema', 'concert', 'gaming', 'marina', 'golf', 'beach', 'event', 'wedding', 'kart', 'bowl', 'museum', 'bookcafe', 'gallery', 'theatre', 'bazaar', 'funfair', 'trucks'] },
    { k: 'biz', n: 'İş & Şöhret', c: '#c9a227', i: 'agent', ks: ['agent', 'studio', 'photo', 'charity', 'cars', 'mall', 'runway', 'launch', 'gala'] },
    { k: 'trav', n: 'Ulaşım', c: '#7d8fa8', i: 'airport', ks: ['airport'] },
    { k: 'school', n: 'Okul', c: '#5b7fe0', i: 'school', ks: ['school'] },
    { k: 'other', n: 'Diğer', c: '#7f8aa1', i: 'mall', ks: [] },
  ];
  const catOf = (k) => CATS.find((g) => g.ks.indexOf(k) >= 0) || CATS[CATS.length - 1];
  const catBy = (k) => CATS.find((g) => g.k === k) || null;
  // arama için sadeleştirme: büyük/küçük harf, Türkçe harfler (ı/i, ş/s, ç/c, ğ/g, ö/o, ü/u) ve aksanlar fark etmez
  function normCh(ch) {
    let s = ch === 'İ' || ch === 'I' || ch === 'ı' ? 'i' : ch.toLowerCase();
    if (s === 'ß') return 'ss';
    try { s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); } catch (e) { /* eski motor */ }
    s = s.replace(/ş/g, 's').replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ö/g, 'o').replace(/ü/g, 'u');
    return /^[\s'’`".,·&/()\-_:;!?+]+$/.test(s) ? ' ' : s;
  }
  const norm = (str) => Array.from(String(str == null ? '' : str)).map(normCh).join('').replace(/\s+/g, ' ').trim();
  // eşleşen parçaları işaretleyerek (mark) güvenli HTML üretir
  function hilite(text, toks) {
    const chars = Array.from(String(text)), parts = chars.map(normCh), pos = [];
    let flat = '';
    parts.forEach((p, i) => { for (let j = 0; j < p.length; j++) pos.push(i); flat += p; });
    const on = new Array(chars.length).fill(false);
    toks.forEach((t) => {
      if (!t) return;
      const at = flat.indexOf(t);
      if (at < 0) return;
      for (let j = at; j < at + t.length && j < pos.length; j++) on[pos[j]] = true;
    });
    let out = '', open = false;
    chars.forEach((ch, i) => {
      if (on[i] && !open) { out += '<mark>'; open = true; } else if (!on[i] && open) { out += '</mark>'; open = false; }
      out += esc(ch);
    });
    return out + (open ? '</mark>' : '');
  }

  // ======================================================================
  // şehir üretimi (tohumlu, her oyuncu/kulüp için hep aynı şehir)
  // ======================================================================
  let CITY = null;
  function cityKey() {
    // kulüp değişince (transfer) şehir de değişir; sokak futbolunda kulüp yok
    let club = '';
    try { club = Game.inStreet && Game.inStreet() ? '' : String(Game.state.clubId || ''); } catch (e) { club = ''; }
    const p = Game.p;
    return (p.name || '') + (p.surname || '') + '|' + (p.shirt || 0) + '|' + club;
  }
  // ---------- gerçek şehir (OpenStreetMap) ----------
  // Lig başına bir gerçek şehir; veri citymaps/<şehir>.json (tools/citymap/build.py üretir). Veri yoksa ya da
  // yüklenemezse eski üretilmiş şehir kullanılır. Harita verisi © OpenStreetMap katkıcıları (ODbL).
  const REAL_LG = { TR1: 'istanbul', TR2: 'istanbul' };
  const REAL = {};
  function realId() {
    try { if (Game.inStreet && Game.inStreet()) return null; const c = Game.club(); return (c && REAL_LG[c.league]) || null; } catch (e) { return null; }
  }
  function realData() { const id = realId(); const d = id && REAL[id]; return d && typeof d === 'object' ? d : null; }
  function realLoad(id) {
    if (!id || REAL[id] || typeof fetch !== 'function') return;
    REAL[id] = 'loading';
    fetch('js/citymaps/' + id + '.json').then((r) => (r.ok ? r.json() : Promise.reject(new Error('http ' + r.status)))).then((d) => {
      if (!d || !d.layers || !d.pts) throw new Error('veri');
      REAL[id] = d; CITY = null; BASE = null;
      try { if (Phone.open && Phone.app === 'map') Phone.render(); } catch (e) { /* yok */ }
    }).catch(() => { REAL[id] = 'fail'; });
  }
  function effKey() { const d = realData(); return cityKey() + (d ? '|real:' + realId() : ''); }
  function city() {
    const id = realId();
    if (id && !REAL[id]) realLoad(id);
    const key = effKey(), d = realData();
    if (CITY && CITY.key === key) return CITY;
    try { CITY = d ? buildReal(key, d) : build(key); } catch (e) { console.error(e); CITY = build(cityKey()); CITY.key = key; }
    return CITY;
  }
  function parsePaths(str) {
    const out = [];
    String(str || '').split('M').forEach((seg) => {
      if (!seg) return;
      const pts = seg.replace(/Z$/, '').split('L').map((q) => q.trim().split(/\s+/).map(Number)).filter((q) => q.length === 2 && isFinite(q[0]) && isFinite(q[1]));
      if (pts.length > 1) out.push(pts);
    });
    return out;
  }
  function buildReal(key, d) {
    const N = [], E = [], idx = new Map();
    const nodeAt = (x, y) => { const k = x + ',' + y; let n = idx.get(k); if (n == null) { n = N.length; N.push({ x, y, e: [], t: 1 }); idx.set(k, n); } return n; };
    const CL = { motorway: { f: 0.42, hw: 1, c: 6 }, trunk: { f: 0.62, hw: 1, c: 5 }, primary: { f: 1, hw: 0, c: 3 }, secondary: { f: 1.15, hw: 0, c: 2 } };
    Object.keys(CL).forEach((k) => {
      parsePaths(d.layers[k]).forEach((pl) => {
        for (let q = 1; q < pl.length; q++) {
          const a = nodeAt(pl[q - 1][0], pl[q - 1][1]), b = nodeAt(pl[q][0], pl[q][1]);
          if (a === b) continue;
          const len = Math.hypot(N[a].x - N[b].x, N[a].y - N[b].y);
          const e = { a, b, len, w: len * CL[k].f, hw: !!CL[k].hw, pts: null, c: CL[k].c };
          N[a].e.push(e); N[b].e.push(e); E.push(e);
          if (!CL[k].hw) { N[a].loc = 1; N[b].loc = 1; }
        }
      });
    });
    const P0 = d.pts, center = P0.center || [W / 2, H / 2];
    const nearAny = (x, y, f) => { let bk = -1, bd = 1e18; for (let k = 0; k < N.length; k++) { const n = N[k]; if (f && !f(n, k)) continue; const q = (n.x - x) ** 2 + (n.y - y) ** 2; if (q < bd) { bd = q; bk = k; } } return bk; };
    // ana bileşen: merkeze en yakın yerel yoldan ulaşılabilenler
    const inMain = new Uint8Array(N.length), dn0 = nearAny(center[0], center[1], (n) => n.loc);
    if (dn0 >= 0) { const q = [dn0]; inMain[dn0] = 1; while (q.length) { const k = q.pop(); N[k].e.forEach((e) => { const o = e.a === k ? e.b : e.a; if (!inMain[o]) { inMain[o] = 1; q.push(o); } }); } }
    const mainNear = (x, y) => nearAny(x, y, (n, k) => inMain[k] && n.loc && n.x > 60 && n.y > 60 && n.x < W - 60 && n.y < H - 60);
    let clubId = '';
    try { clubId = String(Game.state.clubId || ''); } catch (e) { clubId = ''; }
    const hc = hash(clubId + '|' + (d.id || '')), R = rng(hash(key));
    const st0 = (P0.stadiums && P0.stadiums.length ? P0.stadiums : [P0.stadium || center]);
    const stadium = st0[hc % st0.length];
    let train = null, td = 1e9;
    st0.forEach((q) => { const dd = Math.hypot(q[0] - stadium[0], q[1] - stadium[1]); if (q !== stadium && dd > 120 && dd < 900 && dd < td) { td = dd; train = q; } });
    const subs = (d.names || []).filter((n) => !n.c && n.n);
    const pickSub = (f, salt) => { const l = subs.filter(f); return l.length ? l[hash(clubId + '|' + salt) % l.length] : null; };
    const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const resS = pickSub((n) => dist([n.x, n.y], stadium) > 220 && dist([n.x, n.y], stadium) < 750, 'res') || pickSub((n) => dist([n.x, n.y], stadium) < 1200, 'res') || pickSub(() => true, 'res');
    const wellS = pickSub((n) => dist([n.x, n.y], center) > 200 && dist([n.x, n.y], center) < 800 && n !== resS, 'well') || resS;
    const nearSub = (pt) => { let b = null, bd = 1e9; subs.forEach((n) => { const q = dist([n.x, n.y], pt); if (q < bd) { bd = q; b = n; } }); return b; };
    const beach = P0.beach || [W / 2, H - 200], air = P0.air || [120, 120];
    // merkez: oyuncunun evine en yakın gerçek ilçe merkezi (karşı yakaya gitmesin); butik sokak ikinci en yakın
    const resC = resS ? [resS.x, resS.y] : center;
    const hubs = (P0.hubs || []).slice().sort((a, b) => dist([a.x, a.y], resC) - dist([b.x, b.y], resC));
    const downH = hubs[0] || null, wellH = hubs[1] || null;
    const D = { res: { c: resC }, down: { c: downH ? [downH.x, downH.y] : center }, well: { c: wellH ? [wellH.x, wellH.y] : wellS ? [wellS.x, wellS.y] : center }, sport: { c: stadium }, coast: { c: beach }, air: { c: air } };
    const SEP = { res: [150, 120, 90, 0], down: [185, 150, 110, 0], well: [150, 120, 90, 0], sport: [220, 160, 0], coast: [200, 140, 0], air: [200, 0] };
    const at = {}, spots = [], used = [];
    const inside = (n) => n.x > 60 && n.y > 60 && n.x < W - 60 && n.y < H - 60;
    const mainList = []; for (let k = 0; k < N.length; k++) if (inMain[k] && N[k].loc && inside(N[k])) mainList.push(k);
    function spotNear(k, dk) {
      const c0 = (D[dk] || D.down).c, R2 = rng(hash(key + '|' + k));
      const cand = mainList.map((n) => ({ n, s: Math.hypot(N[n].x - c0[0], N[n].y - c0[1]) * (0.9 + R2() * 0.3) })).sort((u, v) => u.s - v.s).slice(0, 400);
      for (const sep of SEP[dk] || SEP.down) {
        for (const { n } of cand) {
          if (used.some((u) => Math.hypot(u[0] - N[n].x, u[1] - N[n].y) < sep)) continue;
          return { x: N[n].x, y: N[n].y, node: n };
        }
      }
      for (const { n } of cand) if (!used.some((u) => Math.hypot(u[0] - N[n].x, u[1] - N[n].y) < 24)) return { x: N[n].x, y: N[n].y, node: n };
      const n = mainNear(c0[0], c0[1]);
      return { x: n >= 0 ? N[n].x : c0[0], y: n >= 0 ? N[n].y : c0[1], node: n };
    }
    const exact = (pt) => (used.some((u) => Math.hypot(u[0] - pt[0], u[1] - pt[1]) < 24) ? null : { x: Math.max(70, Math.min(W - 70, pt[0])), y: Math.max(70, Math.min(H - 70, pt[1])), node: mainNear(pt[0], pt[1]) });
    const place = (k, pos) => { at[k] = pos; used.push([pos.x, pos.y]); };
    place('home', spotNear('home', 'res'));
    SOON.forEach((s) => {
      let pos = null;
      if (s.lm === 'stadium') pos = exact(stadium);
      else if (s.lm === 'train') pos = train ? exact(train) : null;
      else if (s.lm === 'beach') pos = exact(beach);
      else if (s.lm === 'airport') pos = exact(air);
      if (!pos || pos.node < 0) pos = spotNear(s.k, s.d);
      place(s.k, pos);
      spots.push(Object.assign({}, s, { x: pos.x, y: pos.y }));
    });
    // semt adları: çakışmayan, iğnelerden uzak gerçek semtler
    const labels = [];
    (P0.hubs || []).forEach((h) => { if (!labels.some((l) => Math.hypot((l.x - h.x) / 1.6, l.y - h.y) < 200)) labels.push({ t: h.n, x: h.x, y: h.y - 40 }); });
    const order = subs.slice().sort((a, b) => hash(a.n) - hash(b.n));
    for (const n of order) {
      if (labels.length >= 26) break;
      if (labels.some((l) => Math.hypot((l.x - n.x) / 1.6, l.y - n.y) < 230)) continue;
      if (used.some((u) => Math.hypot(u[0] - n.x, u[1] - n.y) < 80)) continue;
      labels.push({ t: n.n, x: n.x, y: n.y });
    }
    const nm = (o, f) => (o && o.n) || f;
    const dn = { res: nm(resS, 'Mahalle'), down: nm(downH, nm(nearSub(center), 'Merkez')), well: nm(wellH, nm(wellS, 'Merkez')), sport: nm(nearSub(stadium), 'Spor'), coast: nm(nearSub(beach), 'Sahil'), air: P0.airName || 'Havalimanı' };
    return { key, real: true, d, N, E, at, spots, labels, D, sp: {}, rc: {}, dn };
  }
  // nokta-doğru parçası uzaklığı
  function segD(px, py, x0, y0, x1, y1) {
    const dx = x1 - x0, dy = y1 - y0, l = dx * dx + dy * dy;
    let t = l ? ((px - x0) * dx + (py - y0) * dy) / l : 0; t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (x0 + dx * t), py - (y0 + dy * t));
  }
  // Catmull-Rom eğrisi üzerinden örnekler (otoyol)
  function spline(P, step) {
    const out = [], key = [0];
    for (let k = 0; k < P.length - 1; k++) {
      const p0 = P[Math.max(0, k - 1)], p1 = P[k], p2 = P[k + 1], p3 = P[Math.min(P.length - 1, k + 2)];
      const n = Math.max(4, Math.round(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
      for (let s = k ? 1 : 0; s <= n; s++) {
        const t = s / n, t2 = t * t, t3 = t2 * t;
        const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
        out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
      }
      key.push(out.length - 1);
    }
    return { pts: out, key };
  }

  function build(key) {
    const R = rng(hash(key)), J = (a) => (R() * 2 - 1) * a;
    // ---- kıyı (güneyde, doğuya doğru yükselir) ve nehir (kuzeyden denize akar) ----
    const c1 = R() * 6.3, c2 = R() * 6.3, cA = 40 + R() * 35;
    const coastY = (x) => 2560 - Math.max(0, x - 520) * 0.45 + (Math.sin(x / 250 + c1) * cA + Math.sin(x / 93 + c2) * 12) * (0.45 + 0.55 * Math.max(0, Math.min(1, x / 900)));
    const q1 = R() * 6.3, q2 = R() * 6.3, rx0 = 930 + J(50);
    const riverX = (y) => rx0 + Math.sin(y / 330 + q1) * 95 + Math.sin(y / 115 + q2) * 24 + (y - 1000) * 0.06;
    const riverHW = (y) => 22 + Math.max(0, Math.min(1, (y - 1300) / 700)) * 18;
    const inSea = (x, y) => y > coastY(x);
    let mouthY = 1400; while (mouthY < 2700 && !inSea(riverX(mouthY), mouthY)) mouthY += 4;
    const mouthX = riverX(mouthY);
    const inRiv = (x, y, m) => y < mouthY + 40 && Math.abs(x - riverX(y)) < riverHW(y) + (m || 0);
    const wet = (x, y, m) => inSea(x, y + (m || 0)) || inRiv(x, y, m);
    // ---- semtler ----
    const D = {
      res: { c: [600 + J(50), 700 + J(60)], s: -1 },
      down: { c: [1430 + J(50), 1000 + J(50)], s: 1 },
      well: { c: [1600 + J(40), 1520 + J(40)], s: 1 },
      sport: { c: [1990 + J(50), 560 + J(60)], s: 1 },
      coast: { c: [0, 0], s: 1 },
      air: { c: [310 + J(25), 2270 + J(15)], s: 0 },
    };
    // havalimanı: hafif döndürülmüş; terminal kuzey kenarında (yerel koordinat ATL), pistler güneyde
    const airAng = -0.1 + J(0.05), ATL = [-90, -122];
    const airW = (l) => [D.air.c[0] + l[0] * Math.cos(airAng) - l[1] * Math.sin(airAng), D.air.c[1] + l[0] * Math.sin(airAng) + l[1] * Math.cos(airAng)];
    // ---- ızgara: düzensiz aralıklı cadde ve sokaklar ----
    const xs = [], ys = [];
    for (let v = 18 + Math.floor(R() * 30); v < W + 60; v += 132 + Math.floor(R() * 44)) xs.push(v);
    for (let v = 18 + Math.floor(R() * 30); v < H + 60; v += 132 + Math.floor(R() * 44)) ys.push(v);
    const nx = xs.length, ny = ys.length, G = 7;
    // kentsel alan: ana elips ile semtlerin çevresinin birleşimi (mahalle ve spor bölgesi şehrin kenarında kalmasın)
    const urb = (x, y) => Math.min(((x - 1300) / 1020) ** 2 + ((y - 1060) / 1000) ** 2, ((x - D.res.c[0]) / 560) ** 2 + ((y - D.res.c[1]) / 540) ** 2,
      ((x - D.sport.c[0]) / 400) ** 2 + ((y - D.sport.c[1]) / 430) ** 2);
    const blocks = [], bAt = (i, j) => (i >= 0 && j >= 0 && i < nx - 1 && j < ny - 1 ? blocks[i * (ny - 1) + j] : null);
    for (let i = 0; i < nx - 1; i++) {
      for (let j = 0; j < ny - 1; j++) {
        const x0 = xs[i] + G, x1 = xs[i + 1] - G, y0 = ys[j] + G, y1 = ys[j + 1] - G, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
        let ok = urb(cx, cy) < 1 + (R() - 0.5) * 0.24;
        if (ok && Math.hypot(cx - D.air.c[0], cy - D.air.c[1]) < 440) ok = false;
        if (ok) for (const py of [y0, cy, y1]) { const rx = riverX(py), hw = riverHW(py) + 14; if (py < mouthY + 40 && rx + hw > x0 && rx - hw < x1) { ok = false; break; } }
        if (ok) for (const px of [x0, cx, x1]) if (y1 > coastY(px) - 80) { ok = false; break; }
        blocks.push({ i, j, x0, y0, x1, y1, cx, cy, ok, park: 0, lm: null, venue: null, bld: [], ls: [] });
      }
    }
    const okB = (i, j) => { const b = bAt(i, j); return !!(b && b.ok); };
    // ---- yol ağı (çizge) ----
    const N = [], E = [];
    const addN = (x, y, t) => { N.push({ x, y, e: [], t: t || 0 }); return N.length - 1; };
    const addE = (a, b, o) => {
      o = o || {};
      let len = 0; const pp = [[N[a].x, N[a].y]].concat(o.pts || [], [[N[b].x, N[b].y]]);
      for (let k = 1; k < pp.length; k++) len += Math.hypot(pp[k][0] - pp[k - 1][0], pp[k][1] - pp[k - 1][1]);
      const e = { a, b, len, w: len * (o.f || 1), hw: !!o.hw, pts: o.pts || null, c: o.c || 1, br: !!o.br };
      N[a].e.push(e); N[b].e.push(e); E.push(e); return e;
    };
    const gid = new Int32Array(nx * ny).fill(-1);
    const gn = (i, j) => { const k = i * ny + j; if (gid[k] < 0) gid[k] = addN(xs[i], ys[j], 1); return gid[k]; };
    const nodeOk = (i, j) => (okB(i - 1, j - 1) || okB(i, j - 1) || okB(i - 1, j) || okB(i, j)) && !wet(xs[i], ys[j], 4);
    const segWet = (x0, y0, x1, y1, seaOnly) => {
      const n = Math.max(4, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 24));
      for (let t = 0; t <= n; t++) { const x = x0 + (x1 - x0) * t / n, y = y0 + (y1 - y0) * t / n; if (seaOnly ? inSea(x, y + 4) : wet(x, y, 3)) return true; }
      return false;
    };
    const nearIdx = (arr, v) => arr.reduce((m, x, k) => (Math.abs(x - v) < Math.abs(arr[m] - v) ? k : m), 0);
    const dI = nearIdx(xs, D.down.c[0]), dJ = nearIdx(ys, D.down.c[1]);
    const co = Math.floor(R() * 3), ro = Math.floor(R() * 3);
    const colC = (i) => (i === dI ? 3 : i % 3 === co ? 2 : 1); // 1 sokak, 2 cadde, 3 ana cadde
    const rowC = (j) => (j === dJ ? 3 : j % 3 === ro ? 2 : 1);
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx - 1; i++) {
        if (!(okB(i, j - 1) || okB(i, j)) || !nodeOk(i, j) || !nodeOk(i + 1, j) || segWet(xs[i], ys[j], xs[i + 1], ys[j])) continue;
        addE(gn(i, j), gn(i + 1, j), { c: rowC(j) });
      }
    }
    for (let i = 0; i < nx; i++) {
      for (let j = 0; j < ny - 1; j++) {
        if (!(okB(i - 1, j) || okB(i, j)) || !nodeOk(i, j) || !nodeOk(i, j + 1) || segWet(xs[i], ys[j], xs[i], ys[j + 1])) continue;
        addE(gn(i, j), gn(i, j + 1), { c: colC(i) });
      }
    }
    // köprüler: nehri yatay geçen birkaç cadde
    const bo = Math.floor(R() * 3);
    const tryBridge = (j) => {
      const y = ys[j]; if (y < 100 || y > mouthY - 160) return false;
      const rx = riverX(y), hw = riverHW(y);
      let ia = -1, ib = -1;
      for (let i = 0; i < nx; i++) { if (gid[i * ny + j] < 0 || !N[gid[i * ny + j]].e.length) continue; if (xs[i] < rx - hw) ia = i; else if (xs[i] > rx + hw && ib < 0) ib = i; }
      if (ia < 0 || ib < 0 || xs[ib] - xs[ia] > 520 || segWet(xs[ia], y, xs[ib], y, true)) return false;
      const a = gid[ia * ny + j], b = gid[ib * ny + j];
      if (N[a].e.some((e) => e.a === b || e.b === b)) return false;
      addE(a, b, { c: Math.max(2, rowC(j)), br: 1 }); return true;
    };
    let nb = 0;
    for (let j = 0; j < ny; j++) if ((j % 3 === bo || j === dJ) && tryBridge(j)) nb++;
    for (let j = 0; j < ny && nb < 3; j++) if (!(j % 3 === bo || j === dJ) && tryBridge(j)) nb++;
    const near = (x, y, f) => { let bk = -1, bd = 1e12; for (let k = 0; k < N.length; k++) { const n = N[k]; if (!n.e.length || (f && !f(n, k))) continue; const d = (n.x - x) ** 2 + (n.y - y) ** 2; if (d < bd) { bd = d; bk = k; } } return bk; };
    const cuts = []; // binaların kaçınacağı yollar: [x0,y0,x1,y1,yarıGenişlik]
    // ---- otoyol: havalimanından nehri geçip merkezin güneyinden spor bölgesine, oradan şehir dışına ----
    const T0 = airW([ATL[0], ATL[1] - 26]); // terminal önü (otoyolun bittiği yer)
    const CP = [T0, [riverX(1980) - 240, 1980 + J(20)], [riverX(1760), 1760], [D.down.c[0] - 170, D.down.c[1] + 400], [D.down.c[0] + 290, D.down.c[1] + 255],
      [D.sport.c[0] + 70, D.sport.c[1] + 360], [Math.min(W - 60, D.sport.c[0] + 330), D.sport.c[1] - 20], [W + 200, D.sport.c[1] - 420]];
    const hw = spline(CP, 16);
    for (let k = 1; k < hw.pts.length; k++) cuts.push([hw.pts[k - 1][0], hw.pts[k - 1][1], hw.pts[k][0], hw.pts[k][1], 17]);
    const hwKeys = [0, 1, 3, 4, 5, 6, 7], hwN = {};
    hwKeys.forEach((k) => { hwN[k] = addN(CP[k][0], CP[k][1], 2); });
    for (let q = 1; q < hwKeys.length; q++) {
      const a = hwKeys[q - 1], b = hwKeys[q];
      addE(hwN[a], hwN[b], { pts: hw.pts.slice(hw.key[a] + 1, hw.key[b]), hw: 1, f: 0.42, c: 6 });
    }
    // bağlantı rampaları
    [1, 3, 4, 5, 6].forEach((k) => {
      const g = near(CP[k][0], CP[k][1], (n) => n.t === 1);
      if (g < 0) return;
      const n = N[g];
      if (Math.hypot(n.x - CP[k][0], n.y - CP[k][1]) > 280 || segWet(n.x, n.y, CP[k][0], CP[k][1])) return;
      addE(hwN[k], g, { c: 4 }); cuts.push([n.x, n.y, CP[k][0], CP[k][1], 10]);
    });
    // ---- sahil yolu (nehrin doğusunda kıyı boyunca) + plaj ve marina ----
    const cx0 = mouthX + riverHW(mouthY) + 46;
    const bx = cx0 + 170 + J(40);
    const mx = Math.min(W - 250, Math.max(bx + 600, W - 430 + J(60)));
    const cyR = (x) => coastY(x) - 50;
    const ks = [cx0, bx, mx, W + 200];
    xs.forEach((x) => { if (x > cx0 + 30 && x < W + 60 && Math.abs(x - bx) > 40 && Math.abs(x - mx) > 40) ks.push(x); });
    ks.sort((a, b) => a - b);
    const coastN = ks.map((x) => addN(x, cyR(x), 3));
    for (let k = 1; k < ks.length; k++) {
      const pts = []; for (let x = ks[k - 1] + 24; x < ks[k] - 8; x += 24) pts.push([x, cyR(x)]);
      addE(coastN[k - 1], coastN[k], { pts, c: 2 });
    }
    const beachN = coastN[ks.indexOf(bx)], marinaN = coastN[ks.indexOf(mx)];
    ks.forEach((x, k) => {
      const i = xs.indexOf(x); if (i < 0) return;
      let jj = -1; for (let j = 0; j < ny; j++) { const g = gid[i * ny + j]; if (g >= 0 && N[g].e.length && ys[j] < cyR(x) - 20) jj = j; }
      if (jj < 0) return;
      const g = gid[i * ny + jj];
      if (cyR(x) - ys[jj] > 300 || segWet(x, ys[jj], x, cyR(x) - 6)) return;
      addE(g, coastN[k], { c: 1 }); cuts.push([x, ys[jj], x, cyR(x), 7]);
    });
    // ---- çapraz bulvarlar: merkezden butik sokağa ve spor bölgesine ----
    const dn = near(D.down.c[0], D.down.c[1], (n) => n.t === 1);
    const blv = [];
    [[D.well.c[0] + 70, D.well.c[1] + 150], [D.sport.c[0] - 260, D.sport.c[1] + 230]].forEach(([x, y]) => {
      const t = near(x, y, (n) => n.t === 1);
      if (t < 0 || dn < 0 || t === dn) return;
      const a = N[dn], b = N[t];
      if (segWet(a.x, a.y, b.x, b.y)) return;
      addE(dn, t, { c: 5, f: 0.9 }); blv.push([a.x, a.y, b.x, b.y]); cuts.push([a.x, a.y, b.x, b.y, 14]);
    });
    // ---- ana bileşen: merkezden ulaşılabilen düğümler ----
    const inMain = new Uint8Array(N.length);
    if (dn >= 0) {
      const q = [dn]; inMain[dn] = 1;
      while (q.length) { const k = q.pop(); N[k].e.forEach((e) => { const o = e.a === k ? e.b : e.a; if (!inMain[o]) { inMain[o] = 1; q.push(o); } }); }
    }
    const mainNear = (x, y) => near(x, y, (n, k) => inMain[k] && n.t !== 2);
    const bNear = (b) => (b.mn == null ? (b.mn = mainNear(b.cx, b.cy)) : b.mn); // bloğa en yakın ana ağ düğümü (önbellekli)
    // yola uzaklık (kova ızgarasıyla hızlı): 160 birimden uzaksa "uzak" sayılır
    const CS = 120, cols = Math.ceil((W + 800) / CS), cell = new Map();
    cuts.forEach((q, n) => {
      const pad = q[4] + 170, i0 = Math.floor((Math.min(q[0], q[2]) - pad + 400) / CS), i1 = Math.floor((Math.max(q[0], q[2]) + pad + 400) / CS);
      const j0 = Math.floor((Math.min(q[1], q[3]) - pad + 400) / CS), j1 = Math.floor((Math.max(q[1], q[3]) + pad + 400) / CS);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = j * cols + i; if (!cell.has(k)) cell.set(k, []); cell.get(k).push(n); }
    });
    const cutD = (x, y) => {
      const l = cell.get(Math.floor((y + 400) / CS) * cols + Math.floor((x + 400) / CS)); if (!l) return 1e9;
      let m = 1e9; for (const n of l) { const q = cuts[n]; m = Math.min(m, segD(x, y, q[0], q[1], q[2], q[3]) - q[4]); }
      return m;
    };

    // ---- parklar ----
    blocks.forEach((b) => { const r = R(); if (b.ok && r < 0.07) b.park = 1; });
    const bigPark = (c, lo, hi) => {
      let best = null, bd = 1e9;
      blocks.forEach((b) => { const d = Math.hypot(b.cx - c[0], b.cy - c[1]); if (b.ok && d > lo && d < hi && d < bd && cutD(b.cx, b.cy) > 40) { bd = d; best = b; } });
      if (best) best.park = 2;
    };
    bigPark(D.down.c, 150, 340); bigPark(D.res.c, 140, 320);
    // ---- binalar (blok başına; yoğunluk semte göre) ----
    blocks.forEach((b) => {
      const r = [R(), R(), R()];
      if (!b.ok || b.park) return;
      const west = b.cx < riverX(b.cy), dD = Math.hypot(b.cx - D.down.c[0], b.cy - D.down.c[1]);
      const type = !west && dD < 440 ? 'tower' : west ? (r[0] < 0.2 ? 'mid' : 'house') : dD > 900 && r[0] < 0.3 ? 'house' : 'mid';
      b.type = type;
      const sx = b.x1 - b.x0 > 128 && r[1] < 0.85 ? b.x0 + (b.x1 - b.x0) * (0.38 + R() * 0.24) : null;
      const sy = b.y1 - b.y0 > 128 && r[2] < 0.85 ? b.y0 + (b.y1 - b.y0) * (0.38 + R() * 0.24) : null;
      if (sx) b.ls.push([sx, b.y0 - 2, sx, b.y1 + 2]);
      if (sy) b.ls.push([b.x0 - 2, sy, b.x1 + 2, sy]);
      const X = sx ? [[b.x0 + 3, sx - 6], [sx + 6, b.x1 - 3]] : [[b.x0 + 3, b.x1 - 3]];
      const Y = sy ? [[b.y0 + 3, sy - 6], [sy + 6, b.y1 - 3]] : [[b.y0 + 3, b.y1 - 3]];
      X.forEach(([x0, x1]) => Y.forEach(([y0, y1]) => {
        const w = x1 - x0, h = y1 - y0;
        if (w < 14 || h < 14) return;
        if (type === 'house') {
          const dep = 10 + R() * 5, rows = h > dep * 2 + 10 ? [y0 + 2, y1 - 2 - dep] : [y0 + 2];
          rows.forEach((yy) => { for (let x = x0 + 2; x < x1 - 9;) { const bw = Math.min(11 + R() * 7, x1 - 2 - x); if (bw > 7) b.bld.push([x, yy, x + bw, yy + dep * (0.8 + R() * 0.2), 1.5 + R() * 1.2, 0]); x += bw + 3 + R() * 3; } });
        } else if (type === 'mid') {
          const n = 2 + Math.floor(R() * 3);
          for (let k = 0; k < n; k++) {
            const side = Math.floor(R() * 4), dep = 13 + R() * 11, f = 0.45 + R() * 0.55, hh = 2.6 + R() * 2.2;
            if (side < 2) { const L = w * f, s0 = x0 + R() * (w - L); const yy = side ? y1 - dep : y0; b.bld.push([s0, yy, s0 + L, yy + Math.min(dep, h), hh, 0]); }
            else { const L = h * f, s0 = y0 + R() * (h - L); const xx = side === 3 ? x1 - dep : x0; b.bld.push([xx, s0, xx + Math.min(dep, w), s0 + L, hh, 0]); }
          }
        } else {
          const fw = 0.55 + R() * 0.3, fh = 0.55 + R() * 0.3, bw = w * fw, bh = h * fh;
          const ox = x0 + R() * (w - bw), oy = y0 + R() * (h - bh);
          b.bld.push([ox, oy, ox + bw, oy + bh, 5 + R() * 6, 1]);
          if (R() < 0.5) { const pw = w * 0.9, ph = 10 + R() * 6; b.bld.push([x0 + w * 0.05, y1 - ph, x0 + w * 0.05 + pw, y1, 2.4, 0]); }
        }
      }));
      // yolların (otoyol, bulvar, rampa) altında kalan binalar çıkar
      b.bld = b.bld.filter((q) => { const cx = (q[0] + q[2]) / 2, cy = (q[1] + q[3]) / 2, hd = Math.hypot(q[2] - q[0], q[3] - q[1]) / 2; return cutD(cx, cy) > hd * 0.85; });
    });
    // ---- semt adları (özel isimler) ----
    const pick = (a) => a[Math.floor(R() * a.length)];
    const names = { res: pick(['Çınaraltı', 'Yeşilyurt', 'Bağlarbaşı', 'Gülbahçe', 'Narlıdere']), down: pick(['Merkez', 'Kuleler', 'Çarşı']), well: pick(['Butik Sokak', 'Lale Sokak', 'Zeytin Sokak']), sport: pick(['Arena', 'Spor Vadisi']) };

    // ---- yerleşim: ev ve yerler semtlerine, birbirinden uzak bloklara ----
    D.coast.c = [mx - 160, coastY(mx) - 170];
    const at = {}, spots = [], used = [];
    let marinaUsed = false;
    const sideOk = (d, x, y) => !d.s || d.s * (x - riverX(y)) > 50;
    const lineD = (l, x, y) => segD(x, y, l[0], l[1], l[2], l[3]);
    function blockSpot(k, dk, minCut) {
      const d = D[dk] || D.down, R2 = rng(hash(key + '|' + k));
      const cand = blocks.filter((b) => b.ok && !b.park && !b.lm && !b.venue && sideOk(d, b.cx, b.cy) && cutD(b.cx, b.cy) > (minCut || 55))
        .map((b) => {
          let s = Math.hypot(b.cx - d.c[0], b.cy - d.c[1]) * (0.9 + R2() * 0.3);
          if (dk === 'well' && blv[0]) s = s * 0.6 + Math.abs(lineD(blv[0], b.cx, b.cy) - 100) * 1.6;
          return { b, s };
        }).sort((u, v) => u.s - v.s);
      for (const sep of SEP[dk] || SEP.down) {
        for (const { b } of cand) {
          if (used.some((u) => Math.hypot(u[0] - b.cx, u[1] - b.cy) < sep)) continue;
          const nd = bNear(b);
          if (nd < 0 || Math.hypot(N[nd].x - b.cx, N[nd].y - b.cy) > 170) continue;
          return { x: b.cx, y: b.cy, node: nd, b };
        }
      }
      const nd = mainNear(D.down.c[0], D.down.c[1]);
      return { x: nd >= 0 ? N[nd].x + 20 : D.down.c[0], y: nd >= 0 ? N[nd].y + 20 : D.down.c[1], node: nd };
    }
    function lmBlock(c, minCut, excl) {
      let best = null, bd = 1e9;
      blocks.forEach((b) => {
        if (!b.ok || b.park || b.lm || b.venue || b === excl || (excl && Math.hypot(b.cx - excl.cx, b.cy - excl.cy) < 250) || b.x1 - b.x0 < 118 || b.y1 - b.y0 < 112 || cutD(b.cx, b.cy) < minCut || !sideOk(D.sport, b.cx, b.cy)) return;
        if (!(bNear(b) >= 0)) return;
        const d = Math.hypot(b.cx - c[0], b.cy - c[1]);
        if (d < bd) { bd = d; best = b; }
      });
      return best;
    }
    const SEP = { res: [150, 120, 90, 0], down: [185, 150, 110, 0], well: [150, 120, 90, 0], sport: [220, 160, 0], coast: [200, 140, 0], air: [200, 0] };
    const place = (k, pos) => { at[k] = pos; used.push([pos.x, pos.y]); };
    const home = blockSpot('home', 'res'); if (home.b) home.b.venue = 'home';
    place('home', home);
    SOON.forEach((s) => {
      let pos = null;
      if (s.lm === 'stadium' || s.lm === 'train') {
        const ref = s.lm === 'train' && at.stadium && at.stadium.b ? at.stadium.b : null;
        const b = lmBlock(ref ? [ref.cx, ref.cy] : D.sport.c, 95, ref);
        if (b) { b.lm = s.lm; b.bld = []; b.ls = []; pos = { x: b.cx, y: b.cy, node: bNear(b), b }; }
      } else if (s.lm === 'beach') pos = { x: bx, y: coastY(bx) - 20, node: beachN };
      else if (s.lm === 'airport') { const tp = airW(ATL); pos = { x: tp[0], y: tp[1], node: hwN[0] }; }
      else if (s.d === 'coast' && !marinaUsed) { marinaUsed = true; pos = { x: mx, y: coastY(mx) - 24, node: marinaN }; }
      if (!pos || pos.node < 0) { pos = blockSpot(s.k, s.d); if (pos.b) pos.b.venue = s.k; }
      place(s.k, pos);
      spots.push(Object.assign({}, s, { x: pos.x, y: pos.y }));
    });
    // mekân binası: bloğun ortasında belirgin, yüksek bir yapı
    blocks.forEach((b) => {
      if (!b.venue) return;
      const f = b.venue === 'home' ? 0.17 : 0.34, hw2 = (b.x1 - b.x0) * f, hh2 = (b.y1 - b.y0) * f * 0.9;
      b.bld = b.bld.filter((q) => q[2] < b.cx - hw2 - 6 || q[0] > b.cx + hw2 + 6 || q[3] < b.cy - hh2 - 6 || q[1] > b.cy + hh2 + 6);
      b.bld.push([b.cx - hw2, b.cy - hh2, b.cx + hw2, b.cy + hh2, b.venue === 'home' ? 3 : 7, 2, b.venue]);
    });
    // semt adı: merkez çevresindeki adaylardan iğnelere (yatayda daha geniş) en uzak olanı
    const lbl = (t, c0, rr) => {
      let best = null, bs = -1;
      [[0, -1], [0, 1], [-1, 0], [1, 0], [-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7], [0, 0]].forEach(([u, v]) => {
        const x = c0[0] + u * rr, y = c0[1] + v * rr * 0.8;
        if (wet(x, y, 20)) return;
        const sc = used.reduce((m, q) => Math.min(m, Math.hypot((q[0] - x) / 2.2, q[1] - y)), 1e9);
        if (sc > bs + 1) { bs = sc; best = { t, x, y }; }
      });
      return best || { t, x: c0[0], y: c0[1] };
    };
    const labels = [lbl(names.res, D.res.c, 230), lbl(names.down, D.down.c, 230), lbl(names.well, D.well.c, 170), lbl(names.sport, D.sport.c, 210),
      { t: 'Marina', x: mx, y: coastY(mx) + 150, w: 1 }];
    return { key, urb, coastY, riverX, riverHW, mouthY, mouthX, xs, ys, blocks, N, E, at, spots, hw, CP, T0, D, bx, mx, cx0, labels, airAng, ATL, blv, sp: {}, rc: {},
      dn: { res: names.res, down: names.down, well: names.well, sport: names.sport, coast: 'Marina', air: 'Havalimanı' } };
  }

  // ======================================================================
  // rota: en kısa yol (Dijkstra; otoyol daha hızlı sayılır)
  // ======================================================================
  function loc() { try { const l = Game.state.places && Game.state.places.loc; return l || 'home'; } catch (e) { return 'home'; } }
  const spotAt = (c, k) => (k && c.at[k]) || c.at.home;
  function sssp(c, src) {
    if (c.sp[src]) return c.sp[src];
    const n = c.N.length, dist = new Float64Array(n).fill(Infinity), pe = new Array(n), done = new Uint8Array(n);
    dist[src] = 0;
    if (n > 1500) {
      // büyük (gerçek şehir) yol ağı: ikili yığınla
      const hk = [], hv = [];
      const push = (k, v) => { let i = hk.length; hk.push(k); hv.push(v); while (i > 0) { const p = (i - 1) >> 1; if (hv[p] <= hv[i]) break; [hk[p], hk[i]] = [hk[i], hk[p]]; [hv[p], hv[i]] = [hv[i], hv[p]]; i = p; } };
      const pop = () => { const k = hk[0], v = hv[0], lk = hk.pop(), lv = hv.pop(); if (hk.length) { hk[0] = lk; hv[0] = lv; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < hk.length && hv[l] < hv[m]) m = l; if (r < hk.length && hv[r] < hv[m]) m = r; if (m === i) break; [hk[m], hk[i]] = [hk[i], hk[m]]; [hv[m], hv[i]] = [hv[i], hv[m]]; i = m; } } return [k, v]; };
      push(src, 0);
      while (hk.length) {
        const [u, bd] = pop();
        if (done[u] || bd > dist[u]) continue;
        done[u] = 1;
        c.N[u].e.forEach((e) => { const o = e.a === u ? e.b : e.a; const nd = bd + e.w; if (nd < dist[o]) { dist[o] = nd; pe[o] = e; push(o, nd); } });
      }
      return (c.sp[src] = { dist, pe });
    }
    for (;;) {
      let u = -1, bd = Infinity;
      for (let k = 0; k < n; k++) if (!done[k] && dist[k] < bd) { bd = dist[k]; u = k; }
      if (u < 0) break;
      done[u] = 1;
      c.N[u].e.forEach((e) => { const o = e.a === u ? e.b : e.a; const nd = bd + e.w; if (nd < dist[o]) { dist[o] = nd; pe[o] = e; } });
    }
    return (c.sp[src] = { dist, pe });
  }
  function route(c, sel) {
    const fk = loc(), tk = sel || 'home', ck = fk + '>' + tk;
    if (c.rc[ck]) return c.rc[ck];
    const a = spotAt(c, fk), b = spotAt(c, tk);
    const pts = [[a.x, a.y]];
    let hwl = 0;
    if (a.node >= 0 && b.node >= 0 && a !== b) {
      const sp = sssp(c, a.node);
      if (isFinite(sp.dist[b.node])) {
        const chain = []; let k = b.node, g = 0;
        while (k !== a.node && g++ < 5000) { const e = sp.pe[k]; if (!e) break; chain.push([e, k]); k = e.a === k ? e.b : e.a; }
        chain.reverse();
        pts.push([c.N[a.node].x, c.N[a.node].y]);
        chain.forEach(([e, to]) => {
          const mid = e.pts ? (e.b === to ? e.pts : e.pts.slice().reverse()) : [];
          mid.forEach((q) => pts.push(q));
          pts.push([c.N[to].x, c.N[to].y]);
          if (e.hw) hwl += e.len;
        });
      }
    }
    pts.push([b.x, b.y]);
    const out = []; pts.forEach((q) => { const l = out[out.length - 1]; if (!l || Math.hypot(l[0] - q[0], l[1] - q[1]) > 0.5) out.push(q); });
    let len = 0; for (let k = 1; k < out.length; k++) len += Math.hypot(out[k][0] - out[k - 1][0], out[k][1] - out[k - 1][1]);
    return (c.rc[ck] = { pts: out, len, hw: hwl });
  }
  // ulaşım: araba (varsa) en hızlısı, otoyolda daha da hızlı; toplu taşıma bilet parası; yürümek ve bisiklet enerji harcatır.
  // Çok uzak yerlere yürünmez (far).
  function eta(r) {
    const km = Math.max(0.4, r.len * KM), hk = Math.min(km, (r.hw || 0) * KM), ck = km - hk;
    const out = [], rd = rides();
    if (rd.car) out.push({ k: 'car', n: rd.car, m: Math.max(3, Math.round(ck / 30 * 60 + hk / 85 * 60 + 2)) });
    if (rd.light) out.push({ k: 'bike', n: rd.light, m: Math.max(4, Math.round(km / 15 * 60 + 1)), en: Math.max(1, Math.min(5, Math.round(km / 2.5))) });
    out.push({ k: 'bus', n: 'Toplu taşıma', m: Math.max(6, Math.round(ck / 18 * 60 + hk / 50 * 60 + 7)) });
    const wm = Math.max(5, Math.round(km / 4.8 * 60));
    out.push({ k: 'walk', n: 'Yürüyüş', m: wm, en: Math.max(2, Math.round(km * 2.4)), far: km > 6 });
    return { km: Math.round(km * 10) / 10, modes: out };
  }
  function fare() { try { return Home3D.priceOf(3); } catch (e) { return 3; } }
  function modeOf(e) { const ok = e.modes.filter((x) => !x.far); return ok.find((x) => x.k === st.mode) || ok[0]; }
  function costTxt(m) {
    const money = (v) => (typeof U !== 'undefined' && U.money ? U.money(v) : String(v));
    if (m.k === 'bus') return `${tr('Bilet')} ${money(fare())}`;
    if (m.k === 'walk' || m.k === 'bike') return `${tr('Enerji')} -${m.en}`;
    return tr('Ücretsiz');
  }

  // ======================================================================
  // çizim: sabit taban katmanı (bir kez üretilir, DOM düğümü saklanır) + üst katman (iğneler, rota)
  // ======================================================================
  const P = { // palet
    bg: '#0b1017', land: '#0e141d', city0: '#141c29', blk: '#131a26', loc: '#1b2434', str: '#28334a', cas: '#080b11', ave: '#34425f', main: '#46577e',
    wall: '#0b1019', roof: '#1b2537', roofT: '#222d44', roofV: '#2d3c5c', park: '#0f231b', park2: '#123022', tree: '#16362a', forest: '#0d1915',
    sand: '#3a3324', shore: '#24557f', hwC: '#2b1f0b', hw: '#c79a45', hwL: '#f0c877', ramp: '#9c7636',
  };
  const ln = (s) => `M${r0(s[0])} ${r0(s[1])}L${r0(s[2])} ${r0(s[3])}`;
  const dot = (x, y) => `M${r0(x)} ${r0(y)}h0`;
  const poly = (pts, close) => pts.map((q, k) => `${k ? 'L' : 'M'}${r0(q[0])} ${r0(q[1])}`).join('') + (close ? 'Z' : '');
  // kapalı yumuşak şekil (park, orman, gölet): noktalardan Catmull-Rom → Bezier
  function blob(pts) {
    const n = pts.length; let d = `M${r1(pts[0][0])} ${r1(pts[0][1])}`;
    for (let k = 0; k < n; k++) {
      const p0 = pts[(k - 1 + n) % n], p1 = pts[k], p2 = pts[(k + 1) % n], p3 = pts[(k + 2) % n];
      d += `C${r1(p1[0] + (p2[0] - p0[0]) / 6)} ${r1(p1[1] + (p2[1] - p0[1]) / 6)} ${r1(p2[0] - (p3[0] - p1[0]) / 6)} ${r1(p2[1] - (p3[1] - p1[1]) / 6)} ${r1(p2[0])} ${r1(p2[1])}`;
    }
    return d + 'Z';
  }
  const ring = (R, cx, cy, rx, ry, n, jit) => { const o = []; for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2, f = 1 - R() * jit; o.push([cx + Math.cos(a) * rx * f, cy + Math.sin(a) * ry * f]); } return o; };
  const ell = (cx, cy, rx, ry) => `M${r1(cx - rx)} ${r1(cy)}a${r1(rx)} ${r1(ry)} 0 1 0 ${r1(rx * 2)} 0a${r1(rx)} ${r1(ry)} 0 1 0 ${r1(-rx * 2)} 0Z`;
  const rect = (x0, y0, x1, y1) => `M${r1(x0)} ${r1(y0)}H${r1(x1)}V${r1(y1)}H${r1(x0)}Z`;
  const irect = (x0, y0, x1, y1) => `M${r0(x0)} ${r0(y0)}H${r0(x1)}V${r0(y1)}H${r0(x0)}Z`;
  const rrect = (x0, y0, x1, y1, r) => `M${r1(x0 + r)} ${r1(y0)}H${r1(x1 - r)}Q${r1(x1)} ${r1(y0)} ${r1(x1)} ${r1(y0 + r)}V${r1(y1 - r)}Q${r1(x1)} ${r1(y1)} ${r1(x1 - r)} ${r1(y1)}H${r1(x0 + r)}Q${r1(x0)} ${r1(y1)} ${r1(x0)} ${r1(y1 - r)}V${r1(y0 + r)}Q${r1(x0)} ${r1(y0)} ${r1(x0 + r)} ${r1(y0)}Z`;

  function baseSvg(c, low) {
    if (c.real) return realBase(c, low);
    const R = rng(hash(c.key + '|draw'));
    const M = 1600; // dünya dışına taşan arka plan payı
    let s = `<defs><linearGradient id="pmSea" gradientUnits="userSpaceOnUse" x1="0" y1="1400" x2="0" y2="2700"><stop offset="0" stop-color="#0d2742"/><stop offset="1" stop-color="#07131f"/></linearGradient>
      <radialGradient id="pmCity" gradientUnits="userSpaceOnUse" cx="1360" cy="1040" r="1250"><stop offset="0" stop-color="#172133"/><stop offset=".65" stop-color="#111926"/><stop offset="1" stop-color="${P.land}"/></radialGradient></defs>`;
    s += `<rect x="${-M}" y="${-M}" width="${W + 2 * M}" height="${H + 2 * M}" fill="${P.land}"/>`;
    if (!low) s += `<ellipse cx="1360" cy="1040" rx="1250" ry="1100" fill="url(#pmCity)"/>`;
    // şehir dışı: koru ve tarlalar
    let fo = '';
    for (let k = 0, t = 0; k < 16 && t < 200; t++) {
      const x = -200 + R() * (W + 400), y = -200 + R() * (H + 200), r = 70 + R() * 120;
      if (c.urb(x, y) < 1.3 || y > c.coastY(x) - r || Math.hypot(x - c.D.air.c[0], y - c.D.air.c[1]) < 420 + r) continue;
      fo += blob(ring(R, x, y, r, r * (0.6 + R() * 0.4), 9, 0.35)); k++;
    }
    s += `<path d="${fo}" fill="${P.forest}"/>`;
    // bloklar (kaldırım/zemin)
    let bk = '', pk = '', pk2 = '', tr0 = '', tr1 = '', pond = '', ppath = '', lots = '';
    c.blocks.forEach((b) => {
      if (!b.ok) return;
      if (b.park) {
        pk += `M${r0(b.x0)} ${r0(b.y0)}h${r0(b.x1 - b.x0)}v${r0(b.y1 - b.y0)}h${r0(b.x0 - b.x1)}z`;
        const rx = (b.x1 - b.x0) / 2 - 6, ry = (b.y1 - b.y0) / 2 - 6;
        pk2 += blob(ring(R, b.cx, b.cy, rx, ry, 10, 0.16));
        if (b.park === 2) {
          pond += blob(ring(R, b.cx + rx * 0.2, b.cy - ry * 0.15, rx * 0.34, ry * 0.26, 8, 0.25));
          ppath += `M${r0(b.x0 + 8)} ${r0(b.y1 - 10)}C${r0(b.cx - rx * 0.5)} ${r0(b.cy + ry * 0.2)} ${r0(b.cx - rx * 0.1)} ${r0(b.cy + ry * 0.9)} ${r0(b.x1 - 8)} ${r0(b.y0 + 12)}`;
        }
        if (!low) for (let t = 0; t < 22; t++) { const a = R() * 6.28, f = Math.sqrt(R()) * 0.85; const x = b.cx + Math.cos(a) * rx * f, y = b.cy + Math.sin(a) * ry * f; if (b.park === 2 && Math.hypot((x - b.cx - rx * 0.2) / rx, (y - b.cy + ry * 0.15) / ry) < 0.4) continue; if (t % 3) tr0 += dot(x, y); else tr1 += dot(x, y); }
        return;
      }
      bk += `M${r0(b.x0)} ${r0(b.y0)}h${r0(b.x1 - b.x0)}v${r0(b.y1 - b.y0)}h${r0(b.x0 - b.x1)}z`;
      if (b.lm) lots += rect(b.x0 + 4, b.y0 + 4, b.x1 - 4, b.y1 - 4);
    });
    s += `<path d="${bk}" fill="${P.blk}"/><path d="${pk}" fill="${P.park}"/><path d="${pk2}" fill="${P.park2}"/>`;
    if (lots) s += `<path d="${lots}" fill="#172030"/>`;
    if (ppath) s += `<path class="pm-lod" d="${ppath}" fill="none" stroke="#1d3a2e" stroke-width="3" stroke-linecap="round"/>`;
    if (tr0) s += `<path class="pm-lod" d="${tr0}" stroke="${P.tree}" stroke-width="9" stroke-linecap="round"/><path class="pm-lod" d="${tr1}" stroke="#1a3f30" stroke-width="13" stroke-linecap="round"/>`;
    // su: deniz + nehir (tek yol, yumuşak geçişli dolgu) ve kıyı çizgisi
    let sea = `M${-M} ${r0(c.coastY(-M))}`, shore = `M${-M} ${r0(c.coastY(-M))}`;
    for (let x = -M + 20; x <= W + M; x += 20) { sea += `L${x} ${r0(c.coastY(x))}`; shore += `L${x} ${r0(c.coastY(x))}`; }
    sea += `L${W + M} ${H + M}L${-M} ${H + M}Z`;
    const lb = [], rb = [];
    for (let y = -M; y <= c.mouthY + 60; y += 20) { lb.push([c.riverX(y) - c.riverHW(y), y]); rb.push([c.riverX(y) + c.riverHW(y), y]); }
    const riv = poly(lb.concat(rb.slice().reverse()), true);
    const bankL = poly(lb.filter((q) => q[1] < c.coastY(q[0]))), bankR = poly(rb.filter((q) => q[1] < c.coastY(q[0])));
    // nehir kenarı yeşil şerit (kordon) ve sahil şeridi
    let rc = ''; for (let y = -M; y <= c.mouthY; y += 20) rc += `${y === -M ? 'M' : 'L'}${r0(c.riverX(y))} ${y}`;
    s += `<path d="${rc}" fill="none" stroke="${P.park}" stroke-width="${r0(2 * 22 + 58)}" stroke-linejoin="round"/>`;
    let prom = ''; for (let x = Math.round(c.cx0 - 20); x <= W + M; x += 24) prom += `${prom ? 'L' : 'M'}${x} ${r0(c.coastY(x) - 22)}`;
    s += `<path d="${prom}" fill="none" stroke="${P.park}" stroke-width="44"/>`;
    // plaj
    let sand = ''; const sb = [], st2 = [];
    for (let x = c.bx - 190; x <= c.bx + 190; x += 12) { const e = Math.min(1, (190 - Math.abs(x - c.bx)) / 50); sb.push([x, c.coastY(x) - 34 * e - 2]); st2.push([x, c.coastY(x) + 5]); }
    sand = poly(sb.concat(st2.reverse()), true);
    s += `<path d="${sea}${riv}" fill="${low ? '#0b2036' : 'url(#pmSea)'}"/>`;
    if (!low) s += `<path d="${shore}${bankL}${bankR}" fill="none" stroke="#2b6aa3" stroke-opacity=".16" stroke-width="12" stroke-linejoin="round"/>`;
    s += `<path d="${shore}${bankL}${bankR}" fill="none" stroke="${P.shore}" stroke-width="2" stroke-linejoin="round"/>`;
    s += `<path d="${sand}" fill="${P.sand}"/>`;
    if (!low) { let um = ''; for (let k = 0; k < 26; k++) { const x = c.bx - 160 + R() * 320; um += dot(x, c.coastY(x) - 6 - R() * 18); } s += `<path class="pm-lod" d="${um}" stroke="#d9a35c" stroke-opacity=".55" stroke-width="4" stroke-linecap="round"/>`; }
    if (pond) s += `<path d="${pond}" fill="#0d2a45" stroke="${P.shore}" stroke-width="1.5"/>`;
    // marina: dalgakıran, iskeleler ve tekneler
    {
      const mx = c.mx, my = c.coastY(mx);
      const bw = `M${r0(mx - 130)} ${r0(c.coastY(mx - 130) - 2)}Q${r0(mx - 150)} ${r0(my + 150)} ${r0(mx + 30)} ${r0(my + 150)}L${r0(mx + 90)} ${r0(my + 120)}`;
      let pier = '', boat = '';
      for (let k = 0; k < 4; k++) {
        const px = mx - 90 + k * 38, py = c.coastY(px);
        pier += `M${r0(px)} ${r0(py - 2)}V${r0(py + 78)}`;
        for (let q = 0; q < 4; q++) { if (R() < 0.25) continue; const side = q % 2 ? 1 : -1, by = py + 16 + Math.floor(q / 2) * 30; boat += ell(px + side * 9, by + R() * 6, 3, 8); }
      }
      s += `<path d="${bw}" fill="none" stroke="#2a3448" stroke-width="9" stroke-linecap="round"/><path d="${pier}" stroke="#3b4864" stroke-width="3.5"/><path d="${boat}" fill="#c9d3e4" fill-opacity=".85"/>`;
    }
    // ara sokaklar
    let ls = '';
    c.blocks.forEach((b) => b.ls.forEach((q) => { ls += ln(q); }));
    s += `<path class="pm-lod" d="${ls}" stroke="${P.loc}" stroke-width="4"/>`;
    // binalar: gölge (yalnız güçlü cihaz), duvar (yükseklik hissi), çatı
    let shd = '', wall = '', roof0 = '', roof1 = '', roof2 = '';
    const col = (k) => (k === 'home' ? '#ff8a3d' : (SOON.find((q) => q.k === k) || { c: '#4a9bff' }).c);
    c.blocks.forEach((b) => b.bld.forEach((q) => {
      const [x0, y0, x1, y1, h, t] = q, a = h * 0.35, d = h;
      // alçak evler düz çizilir (duvar farkı zaten görünmez), gölge yalnız yüksek binalarda: daha az çizim
      const flat = low ? !t : h < 2.2 && !t;
      if (!low && h >= 4) shd += `M${r0(x0)} ${r0(y1)}H${r0(x1)}V${r0(y0)}L${r0(x1 + h * 0.9)} ${r0(y0 + h * 0.7)}V${r0(y1 + h * 0.7)}H${r0(x0 + h * 0.9)}Z`;
      if (t === 2) wall += `M${r1(x0 + 3)} ${r1(y1)}H${r1(x1 - 3)}Q${r1(x1)} ${r1(y1)} ${r1(x1)} ${r1(y1 - 3)}V${r1(y0)}L${r1(x1 - a)} ${r1(y0 - d)}H${r1(x0 - a)}V${r1(y1 - d)}Z`;
      else if (!flat) wall += `M${r0(x0)} ${r0(y1)}H${r0(x1)}V${r0(y0)}L${r0(x1 - a)} ${r0(y0 - d)}H${r0(x0 - a)}V${r0(y1 - d)}Z`;
      const rf = flat ? irect(x0, y0, x1, y1) : irect(x0 - a, y0 - d, x1 - a, y1 - d);
      if (t === 2) {
        roof2 += `<path d="${rrect(x0 - a, y0 - d, x1 - a, y1 - d, 4)}" fill="#222d47" stroke="${col(q[6])}" stroke-opacity=".6" stroke-width="1.6"/>`;
        // çatı detayı: iç korkuluk ve teknik birimler
        if (x1 - x0 > 30 && y1 - y0 > 24) roof2 += `<path class="pm-lod" d="${rrect(x0 - a + 5, y0 - d + 5, x1 - a - 5, y1 - d - 5, 3)}${irect(x0 - a + 10, y0 - d + 9, x0 - a + 22, y0 - d + 17)}${irect(x1 - a - 20, y1 - d - 16, x1 - a - 10, y1 - d - 9)}" fill="none" stroke="#33415f" stroke-width="1.2"/>`;
      }
      else if (t === 1) roof1 += rf; else roof0 += rf;
    }));
    if (shd) s += `<path class="pm-lod" d="${shd}" fill="#05080d" fill-opacity=".55"/>`;
    s += `<path d="${wall}" fill="${P.wall}"/><path d="${roof0}" fill="${P.roof}"/><path d="${roof1}" fill="${P.roofT}"/>${roof2}`;
    // simge yapılar: stadyum ve antrenman sahaları
    c.blocks.forEach((b) => {
      if (b.lm === 'stadium') {
        const rx = Math.min((b.x1 - b.x0) / 2 - 12, 74), ry = Math.min((b.y1 - b.y0) / 2 - 12, rx * 0.8);
        const pw = rx * 0.98, ph = ry * 0.66;
        s += `<path d="${ell(b.cx, b.cy + 3, rx, ry)}" fill="${P.wall}"/><path d="${ell(b.cx, b.cy - 3, rx, ry)}" fill="#2e3b5a" stroke="#45577f" stroke-width="1.2"/>`;
        s += `<path d="${ell(b.cx, b.cy - 3, rx * 0.8, ry * 0.76)}" fill="#24304a"/><path d="${rect(b.cx - pw / 2, b.cy - 3 - ph / 2, b.cx + pw / 2, b.cy - 3 + ph / 2)}" fill="#1c6340"/>`;
        s += `<path d="${rect(b.cx - pw / 2 + 3, b.cy - 3 - ph / 2 + 3, b.cx + pw / 2 - 3, b.cy - 3 + ph / 2 - 3)}M${r1(b.cx)} ${r1(b.cy - 3 - ph / 2 + 3)}V${r1(b.cy - 3 + ph / 2 - 3)}${ell(b.cx, b.cy - 3, ph * 0.16, ph * 0.16)}" fill="none" stroke="#9fe0b6" stroke-opacity=".55" stroke-width=".9"/>`;
        let fl = ''; [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([u, v]) => { fl += dot(b.cx + u * rx * 0.78, b.cy - 3 + v * ry * 0.78); });
        if (!low) s += `<path d="${fl}" stroke="#ffd98a" stroke-opacity=".14" stroke-width="22" stroke-linecap="round"/>`;
        s += `<path d="${fl}" stroke="#ffe7b0" stroke-width="4" stroke-linecap="round"/>`;
      } else if (b.lm === 'train') {
        const w = b.x1 - b.x0 - 16, h = b.y1 - b.y0 - 16, hor = w >= h;
        s += `<path d="${rect(b.x0 + 4, b.y0 + 4, b.x1 - 4, b.y1 - 4)}" fill="#11251b"/>`;
        let pf = '', pl = '';
        for (let k = 0; k < 2; k++) {
          const x0 = hor ? b.x0 + 8 + k * (w / 2 + 2) : b.x0 + 8, y0 = hor ? b.y0 + 8 : b.y0 + 8 + k * (h / 2 + 2);
          const x1 = hor ? x0 + w / 2 - 6 : b.x1 - 8, y1 = hor ? b.y1 - 22 : y0 + h / 2 - 6;
          pf += rect(x0, y0, x1, y1);
          pl += rect(x0 + 3, y0 + 3, x1 - 3, y1 - 3) + (hor ? `M${r1(x0 + 3)} ${r1((y0 + y1) / 2)}H${r1(x1 - 3)}` : `M${r1((x0 + x1) / 2)} ${r1(y0 + 3)}V${r1(y1 - 3)}`);
        }
        s += `<path d="${pf}" fill="#1b5a39"/><path d="${pl}" fill="none" stroke="#9fe0b6" stroke-opacity=".5" stroke-width=".9"/>`;
        if (hor) s += `<path d="${rect(b.x0 + 12, b.y1 - 18, b.x0 + 60, b.y1 - 9)}" fill="${P.roofV}"/>`;
      }
    });
    // havalimanı (döndürülmüş grup)
    {
      const A = c.D.air.c, deg = r1(c.airAng * 180 / Math.PI);
      const tl = c.ATL, R1 = [-50, -26], R2 = [92, 112]; // terminal, pist 1 ve pist 2 (yerel y aralıkları)
      let g = `<path d="M-320 -160H320Q340 -160 340 -140V150Q340 170 320 170H-320Q-340 170 -340 150V-140Q-340 -160 -320 -160Z" fill="#151d2b" stroke="#1e283a" stroke-width="2"/>`;
      g += `<path d="M${tl[0] - 130} ${tl[1] + 34}H${tl[0] + 150}M${tl[0] - 120} ${tl[1] + 34}V${R1[0]}M${tl[0] + 140} ${tl[1] + 34}V${R1[0]}M-290 ${R1[1]}V${R2[0]}M290 ${R1[1]}V${R2[0]}M-280 ${R1[0] - 14}H280" stroke="#222c3f" stroke-width="9" fill="none" stroke-linejoin="round"/>`;
      g += `<path d="${rect(-300, R1[0], 300, R1[1])}${rect(-250, R2[0], 250, R2[1])}" fill="#323d55"/>`;
      g += `<path d="M-286 ${(R1[0] + R1[1]) / 2}H286M-236 ${(R2[0] + R2[1]) / 2}H236" stroke="#eef2f8" stroke-opacity=".7" stroke-width="1.8" stroke-dasharray="18 12"/>`;
      let th = ''; [[-296, R1], [288, R1], [-246, R2], [238, R2]].forEach(([x, r]) => { for (let k = 0; k < 3; k++) th += `M${x + k * 4} ${r[0] + 4}V${r[1] - 4}`; });
      g += `<path d="${th}" stroke="#eef2f8" stroke-opacity=".6" stroke-width="1.6"/>`;
      g += `<path d="${rect(tl[0] - 120, tl[1] - 24, tl[0] + 120, tl[1] + 24)}" fill="#1b2434"/>`;
      g += `<path d="M${tl[0] - 80} ${tl[1] + 10}h160v-18h-160z" fill="${P.wall}"/><path d="${rrect(tl[0] - 84, tl[1] - 14, tl[0] + 76, tl[1] + 2, 6)}" fill="#26324e" stroke="#7d8fa8" stroke-opacity=".6" stroke-width="1.6"/>`;
      const plane = (x, y, rot) => `<g transform="translate(${r0(x)},${r0(y)}) rotate(${rot}) scale(2.6)" fill="#b8c3d6" fill-opacity=".75">${ICO.airport.replace('<path ', '<path stroke="none" ')}</g>`;
      g += plane(tl[0] - 50, tl[1] + 46, 180) + plane(tl[0], tl[1] + 46, 180) + plane(tl[0] + 50, tl[1] + 46, 180) + plane(120, R2[0] - 30, 90);
      if (!low) { let rl = ''; for (let x = -296; x <= 296; x += 24) rl += dot(x, R1[0] - 2) + dot(x, R1[1] + 2); g += `<path class="pm-lod" d="${rl}" stroke="#ffd98a" stroke-opacity=".7" stroke-width="2.2" stroke-linecap="round"/>`; }
      s += `<g transform="translate(${r0(A[0])},${r0(A[1])}) rotate(${deg})">${g}</g>`;
    }
    // yollar: sokak → cadde → ana cadde/bulvar → rampa → otoyol
    const seg = { 1: '', 2: '', 3: '', 4: '', br: '' };
    const lights = [];
    c.E.forEach((e) => {
      if (e.c === 6) return;
      const a = c.N[e.a], b = c.N[e.b], pts = [[a.x, a.y]].concat(e.pts || [], [[b.x, b.y]]), d = poly(pts);
      const k = e.c === 5 ? 3 : e.c;
      seg[k] += d;
      if (e.br) seg.br += d;
      if (!low && (e.c === 2 || e.c === 3 || e.c === 5)) {
        for (let q = 1; q < pts.length; q++) {
          const [x0, y0] = pts[q - 1], [x1, y1] = pts[q], L = Math.hypot(x1 - x0, y1 - y0), off = e.c === 2 ? 7 : 9;
          if (L < 1) continue;
          const nx = -(y1 - y0) / L * off, ny = (x1 - x0) / L * off;
          for (let t = 20; t < L - 10; t += 46) { const x = x0 + (x1 - x0) * t / L, y = y0 + (y1 - y0) * t / L; lights.push(dot(x + nx, y + ny), dot(x - nx, y - ny)); }
        }
      }
    });
    s += `<path d="${seg[1]}" stroke="${P.str}" stroke-width="6.5" stroke-linecap="round" fill="none"/>`;
    s += `<path d="${seg.br}" stroke="#4b5a7a" stroke-width="16" fill="none"/>`;
    s += `<path d="${seg[2]}" stroke="${P.cas}" stroke-width="11" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="${seg[3]}" stroke="${P.cas}" stroke-width="14.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;
    s += `<path d="${seg[2]}" stroke="${P.ave}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="${seg[3]}" stroke="${P.main}" stroke-width="10.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;
    if (lights.length) s += `<path class="pm-lod" d="${lights.join('')}" stroke="#ffd68f" stroke-opacity=".45" stroke-width="1.5" stroke-linecap="round"/>`;
    s += `<path d="${seg[4]}" stroke="${P.hwC}" stroke-width="10" stroke-linecap="round" fill="none"/><path d="${seg[4]}" stroke="${P.ramp}" stroke-width="6" stroke-linecap="round" fill="none"/>`;
    const hd = poly(c.hw.pts);
    if (!low) s += `<path d="${hd}" stroke="#f0b450" stroke-opacity=".1" stroke-width="40" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;
    s += `<path d="${hd}" stroke="${P.hwC}" stroke-width="19" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="${hd}" stroke="${P.hw}" stroke-width="13" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;
    s += `<path class="pm-lod" d="${hd}" stroke="#7a5a22" stroke-width="1.2" stroke-dasharray="10 9" fill="none"/>`;
    return s;
  }
  function realBase(c, low) {
    const L = c.d.layers, M = 1600;
    let s = `<defs><linearGradient id="pmSeaR" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="${H}"><stop offset="0" stop-color="#0d2742"/><stop offset="1" stop-color="#091a2c"/></linearGradient></defs>`;
    s += `<rect x="${-M}" y="${-M}" width="${W + 2 * M}" height="${H + 2 * M}" fill="${P.land}"/>`;
    s += `<rect x="0" y="0" width="${W}" height="${H}" fill="${P.city0}"/>`;
    if (L.green) s += `<path d="${L.green}" fill="${P.park}"/>`;
    if (L.beach) s += `<path d="${L.beach}" fill="${P.sand}"/>`;
    if (L.stadium) s += `<path d="${L.stadium}" fill="#3a2a22" stroke="#e0663a" stroke-opacity=".55" stroke-width="2"/>`;
    if (L.sea) s += `<path d="${L.sea}" fill="${low ? '#0b2036' : 'url(#pmSeaR)'}" fill-rule="evenodd"/>${low ? '' : `<path d="${L.sea}" fill="none" stroke="${P.shore}" stroke-opacity=".5" stroke-width="3"/>`}`;
    if (L.river) s += `<path d="${L.river}" fill="none" stroke="#0b2036" stroke-width="9" stroke-linecap="round"/>`;
    if (L.secondary) s += `<path d="${L.secondary}" stroke="${P.cas}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;
    if (L.primary) s += `<path d="${L.primary}" stroke="${P.cas}" stroke-width="13" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;
    if (L.secondary) s += `<path d="${L.secondary}" stroke="${P.ave}" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;
    if (L.primary) s += `<path d="${L.primary}" stroke="${P.main}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;
    if (L.trunk) s += `<path d="${L.trunk}" stroke="${P.hwC}" stroke-width="15" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="${L.trunk}" stroke="${P.ramp}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;
    if (L.motorway) s += `<path d="${L.motorway}" stroke="${P.hwC}" stroke-width="19" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="${L.motorway}" stroke="${P.hw}" stroke-width="13" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;
    s += `<text x="${W - 14}" y="${H - 14}" text-anchor="end" fill="#6f7f9f" font-size="22" font-family="sans-serif">© OpenStreetMap</text>`;
    return s;
  }
  let BASE = null;
  function baseNode(c) {
    const low = LOW(), k = c.key + '|' + low;
    if (BASE && BASE.k === k) return BASE.el;
    const d = document.createElement('div');
    d.innerHTML = `<svg class="pm-l pm-base" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="none" aria-hidden="true">${baseSvg(c, low)}</svg>`;
    BASE = { k, el: d.firstChild };
    return BASE.el;
  }

  // ---------- hazırlık: şehir ve taban katmanı ayrı görevlerde üretilir (zayıf cihazda tek uzun donma olmasın) ----------
  const ready = () => { try { return !!(CITY && CITY.key === effKey() && BASE && BASE.k === CITY.key + '|' + LOW()); } catch (e) { return false; } };
  let warmT = 0; const warmCb = [];
  function warm(cb, delay) {
    if (cb) warmCb.push(cb);
    if (warmT) return;
    const steps = [() => city(), () => baseNode(city()), () => hostBase(false)];
    const next = () => {
      warmT = 0;
      try { if (!(Game.state && Game.state.player)) { warmCb.length = 0; return; } const f = steps.shift(); if (f) f(); } catch (e) { console.error(e); warmCb.length = 0; return; }
      if (steps.length) { warmT = setTimeout(next, 30); return; }
      warmCb.splice(0).forEach((f) => { try { f(); } catch (e) { console.error(e); } });
    };
    warmT = setTimeout(next, delay == null ? 30 : delay);
  }
  // taban katmanı telefon ekranında kalıcı bir taşıyıcıda durur (uygulama görünümünün altında): her yeniden çizimde
  // (yer seçme, ulaşım seçme) binlerce şekil yeniden yerleşip boyanmaz. Harita dışında gizlidir.
  function host(make) {
    const scr = Phone.el && Phone.el.querySelector('.ph-screen'), v = scr && scr.querySelector('.ph-view');
    if (!v) return null;
    let h = scr.querySelector('.pm-host');
    if (!h && make) {
      h = document.createElement('div'); h.className = 'pm-host'; h.setAttribute('aria-hidden', 'true');
      h.innerHTML = '<div class="pm-world pm-wb"></div>';
      scr.insertBefore(h, v);
    }
    return h;
  }
  function hostBase(show) {
    const h = host(true); if (!h) return null;
    const w = h.firstChild, el = baseNode(city());
    if (el.parentNode !== w) { while (w.firstChild) w.removeChild(w.firstChild); w.appendChild(el); }
    const M = MARG(), mp = `${-M * 100}%`, sz = `${(1 + 2 * M) * 100}%`;
    w.style.left = mp; w.style.top = mp; w.style.width = sz; w.style.height = sz;
    h.style.visibility = show ? 'visible' : 'hidden';
    return h;
  }
  function hideHost() { const h = host(false); if (h && h.style.visibility !== 'hidden') h.style.visibility = 'hidden'; }
  // taşıyıcıyı haritanın alanına hizala
  // (yerleşim ofsetleriyle: açılış canlandırmasındaki ölçek dönüşümünden etkilenmez)
  function placeHost(h, m) {
    const scr = h.parentNode; let x = 0, y = 0, e = m;
    while (e && e !== scr) { x += e.offsetLeft; y += e.offsetTop; e = e.offsetParent; }
    if (e !== scr) { const sr = scr.getBoundingClientRect(), r = m.getBoundingClientRect(); x = r.left - sr.left; y = r.top - sr.top; }
    h.style.left = x + 'px'; h.style.top = y + 'px'; h.style.width = m.clientWidth + 'px'; h.style.height = m.clientHeight + 'px';
  }
  const worlds = () => { const m = mapEl(), h = host(false); return [m && m.querySelector('.pm-world'), h && h.firstChild].filter(Boolean); };
  // telefon ana ekranı açılınca harita arka planda hazırlanır; harita dışındaki her çizimde taban gizlenir
  const pRender = Phone.render;
  if (typeof pRender === 'function') {
    Phone.render = function () {
      const r = pRender.apply(this, arguments);
      try {
        if (!(Phone.open && Phone.app === 'map' && mapEl() && ready())) hideHost();
        if (Phone.open && !Phone.app && Game.state && Game.state.player && !ready()) warm(null, 400);
      } catch (e) { /* yok */ }
      return r;
    };
  }

  // ---------- kamera ----------
  const MARG = () => (LOW() ? 0.12 : 0.28); // kaydırırken boş kenar görünmesin diye dünya katmanı ekrandan biraz büyük
  const mapEl = () => Phone.el && Phone.el.querySelector('.pm-map');
  function box() { const m = mapEl(); const w = (m && m.clientWidth) || st.cw || 360, h = (m && m.clientHeight) || st.ch || 700; st.cw = w; st.ch = h; return { w, h }; }
  const TOP = 118; // arama çubuğu + çipler
  function zLim(b) { return [Math.max(0.1, Math.min(b.w / (W + 160), (b.h - 260) / (H + 160))), 2.2]; }
  function sheetH() { const pm = Phone.el && Phone.el.querySelector('.pm'); try { return pm ? snapPx(pm)[sheetState()] : 110; } catch (e) { return 110; } }
  function clampCam(cam, b, sh) {
    const [z0, z1] = zLim(b), z = Math.max(z0, Math.min(z1, cam.z || 0.6)), m = 140;
    let x = cam.x, y = cam.y;
    const lx = -m + b.w / 2 / z, hx = W + m - b.w / 2 / z;
    x = lx > hx ? W / 2 : Math.max(lx, Math.min(hx, x));
    const bot = b.h - (sh == null ? 110 : sh);
    const ly = -m - (TOP - b.h / 2) / z, hy = H + m - (bot - b.h / 2) / z;
    y = ly > hy ? (ly + hy) / 2 : Math.max(ly, Math.min(hy, y));
    return { x, y, z };
  }
  // noktayı haritanın görünen ortasına getir (üstte arama, altta kart)
  function camAt(x, y, z) {
    const b = box(), sh = sheetH(), bot = b.h - sh, vy = Math.max(TOP + 40, (TOP + bot) / 2);
    return clampCam({ x, y: y - (vy - b.h / 2) / z, z }, b, sh);
  }
  function camFit(x0, y0, x1, y1) {
    const b = box(), sh = sheetH(), bot = b.h - sh - 54, top = TOP + 40, aw = b.w - 76, ah = Math.max(80, bot - top);
    const zl = zLim(b);
    const z = Math.max(zl[0], Math.min(1.15, aw / Math.max(1, x1 - x0), ah / Math.max(1, y1 - y0)));
    return clampCam({ x: (x0 + x1) / 2, y: (y0 + y1) / 2 - ((top + bot) / 2 - b.h / 2) / z, z }, b, sh);
  }
  const Z0 = 0.62; // açılış yakınlığı (mahalle ölçeği)
  // dünya katmanının CSS dönüşümü: çizili kameradan (camC) istenen kameraya
  function tfOf(to) { const f = st.camC; if (!f) return ''; const k = to.z / f.z; return `translate3d(${r1((f.x - to.x) * to.z)}px,${r1((f.y - to.y) * to.z)}px,0) scale(${k.toFixed(4)})`; }
  function applyT() { if (!st.camC) return; const t = tfOf(st.cam); worlds().forEach((w) => { w.style.transform = t; }); }
  // kamerayı kalıcı çiz: viewBox güncellenir, CSS dönüşümü sıfırlanır, iğneler sabit boyda kalır
  function commit() {
    const m = mapEl(); if (!m || !st.cam) return;
    const b = box(); st.cam = clampCam(st.cam, b, sheetH());
    const { x, y, z } = st.cam, M = MARG(), vw = b.w * (1 + 2 * M) / z, vh = b.h * (1 + 2 * M) / z;
    const vb = `${r1(x - vw / 2)} ${r1(y - vh / 2)} ${r1(vw)} ${r1(vh)}`;
    const h = host(false);
    m.querySelectorAll('svg.pm-l').forEach((sv) => sv.setAttribute('viewBox', vb));
    if (h && h.firstChild && h.firstChild.firstChild) { h.firstChild.firstChild.setAttribute('viewBox', vb); placeHost(h, m); }
    worlds().forEach((w) => { w.style.transition = ''; w.style.transform = ''; });
    st.camC = { x, y, z };
    const k = (pinK(z) / z).toFixed(4);
    m.querySelectorAll('[data-x]').forEach((g) => g.setAttribute('transform', `translate(${g.getAttribute('data-x')},${g.getAttribute('data-y')}) scale(${k})`));
    m.querySelectorAll('[data-w]').forEach((p) => p.setAttribute('stroke-width', r1(+p.getAttribute('data-w') / z)));
    m.classList.toggle('zf', z < 0.3); m.classList.toggle('zn', z >= 0.5); m.classList.toggle('zm', z >= 0.75); m.classList.toggle('zc', z >= 1.05);
    // ölçek çubuğu
    const sc = Phone.el.querySelector('.pm-scale');
    if (sc) {
      const mpp = KM * 1000 / z; // metre / piksel
      const opts = [50, 100, 200, 500, 1000, 2000, 5000], v = opts.find((o) => o / mpp >= 46) || 5000;
      sc.querySelector('i').style.width = r0(v / mpp) + 'px';
      sc.querySelector('span').textContent = v >= 1000 ? `${v / 1000} km` : `${v} m`;
    }
  }
  const pinK = (z) => (z < 0.3 ? 0.78 : 1); // uzaktan bakınca iğneler biraz küçülür (kalabalık olmasın)
  let flyT = 0;
  function endFly() { if (flyT) { clearTimeout(flyT); flyT = 0; commit(); } }
  function flyTo(t) {
    const ws = worlds();
    endFly();
    st.cam = clampCam(t, box(), sheetH());
    if (!ws.length || !st.camC || LOW()) { commit(); return; }
    const tf = tfOf(st.cam);
    ws.forEach((w) => { void w.offsetWidth; w.style.transition = 'transform .34s cubic-bezier(.2,.8,.2,1)'; w.style.transform = tf; });
    flyT = setTimeout(() => { flyT = 0; commit(); }, 360);
  }
  // seçili rotayı / yeri görünen alana sığdır
  function refocusCam(c) {
    const sp = st.sel && st.sel !== 'home' ? c.spots.find((q) => q.k === st.sel) : null;
    if (st.sel && st.sel !== loc() && (st.sel === 'home' || (isOpen(sp) && !denied(sp)))) {
      const r = route(c, st.sel), xs = r.pts.map((q) => q[0]), ys = r.pts.map((q) => q[1]);
      return camFit(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys));
    }
    const a = st.sel && c.at[st.sel];
    if (a) return camAt(a.x, a.y, Math.max(st.cam ? st.cam.z : Z0, 0.7));
    return null;
  }
  function locCam(c) { const a = spotAt(c, loc()); return camAt(a.x, a.y, Z0); }

  // ---------- üst katman: rota, semt adları, iğneler ----------
  function overSvg(c) {
    const sp0 = c.spots.find((x) => x.k === st.sel);
    const r = st.sel && st.sel !== loc() && (st.sel === 'home' || (isOpen(sp0) && !denied(sp0))) ? route(c, st.sel) : null;
    const z = (st.cam || st.camC || { z: Z0 }).z, k = (pinK(z) / z).toFixed(4);
    const tf = (x, y) => `data-x="${r1(x)}" data-y="${r1(y)}" transform="translate(${r1(x)},${r1(y)}) scale(${k})"`;
    const lg = typeof I18N !== 'undefined' && I18N.lang ? I18N.lang : 'tr';
    const upper = (t) => { try { return String(t).toLocaleUpperCase(lg); } catch (e) { return String(t).toUpperCase(); } };
    let s = '';
    if (r) {
      const d = poly(r.pts);
      const sw = (w) => `data-w="${w}" stroke-width="${r1(w / z)}"`;
      s += `<g class="pm-rt" fill="none" stroke-linejoin="round" stroke-linecap="round">${LOW() ? '' : `<path d="${d}" stroke="#3d8bff" stroke-opacity=".22" ${sw(18)}/>`}<path d="${d}" stroke="#0a3478" ${sw(10)}/><path d="${d}" stroke="#4aa3ff" ${sw(6)}/></g>`;
    }
    c.labels.forEach((l) => { s += `<g class="pm-dl${l.w ? ' w' : ''}" ${tf(l.x, l.y)}><text text-anchor="middle">${esc(upper(tr(l.t)))}</text></g>`; });
    const lab = (n) => `<text class="pm-pn" y="30" text-anchor="middle">${esc(tr(n))}</text>`;
    // kategori filtresi: o kategorinin iğneleri adıyla öne çıkar, diğerleri soluklaşır
    const fc = (k, on) => (!st.cat || on ? '' : catOf(k).k === st.cat ? ' hl' : ' dim');
    c.spots.forEach((p) => {
      const on = st.sel === p.k;
      if (isOpen(p)) {
        const no = denied(p);
        s += `<g class="pm-pin open${on ? ' on' : ''}${no ? ' deny' : ''}${fc(p.k, on)}" data-pm="${p.k}" ${tf(p.x, p.y)}><ellipse cx="0" cy="15" rx="9" ry="3" fill="#000" opacity=".35"/><circle r="${on ? 16 : 14}" fill="${p.c}" stroke="#fff" stroke-width="2.4"/><g transform="scale(1.15)" stroke="#fff" stroke-width="1.5" fill="none" stroke-linecap="round" stroke-linejoin="round">${ICO[p.k] || ''}</g>${no ? `<g transform="translate(11,-11) scale(.85)"><circle r="5.5" fill="#141a26"/><g stroke="#ff6b6b" stroke-width="1.3" fill="none">${ICO.lock}</g></g>` : ''}${lab(p.n)}</g>`;
        return;
      }
      s += `<g class="pm-pin soon${on ? ' on' : ''}${fc(p.k, on)}" data-pm="${p.k}" ${tf(p.x, p.y)}><circle r="${on ? 13 : 11}" fill="#323c50" stroke="${on ? '#fff' : '#121822'}" stroke-width="2"/><g stroke="#aeb9cf" stroke-width="1.4" fill="none" stroke-linecap="round" stroke-linejoin="round">${ICO[p.k] || ''}</g><g transform="translate(8,-8) scale(.8)"><circle r="5.5" fill="#141a26"/><g stroke="#ffd34d" stroke-width="1.3" fill="none">${ICO.lock}</g></g></g>`;
    });
    // ev
    const h = c.at.home, onH = st.sel === 'home';
    s += `<g class="pm-pin home${onH ? ' on' : ''}${fc('home', onH)}" data-pm="home" ${tf(h.x, h.y)}><ellipse cx="0" cy="2" rx="7" ry="2.6" fill="#000" opacity=".4"/><path d="M0 4 C -12 -8 -14 -14 -14 -20 a14 14 0 0 1 28 0 c0 6 -2 12 -14 24z" transform="translate(0,-4)" fill="#ff8a3d" stroke="#fff" stroke-width="2.2"/><g transform="translate(0,-24)" stroke="#fff" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round">${ICO.home}</g></g>`;
    // konumun
    // mavi nokta: evde iğnenin ucunda, mekânda iğnenin sağ altında (simge görünsün)
    const lp = spotAt(c, loc()), off = loc() === 'home' ? '0,9' : '14,14';
    s += `<g class="pm-me" ${tf(lp.x, lp.y)}><g transform="translate(${off})"><circle r="24" fill="#4a9bff" opacity=".12"/>${LOW() ? '' : '<circle class="pm-pulse" r="10" fill="#4a9bff" opacity=".35"/>'}<circle r="8" fill="#fff"/><circle r="5.5" fill="#2f7dff"/></g></g>`;
    s += `<g class="pm-car" style="display:none" ${tf(lp.x, lp.y)}><circle r="9" fill="#fff" stroke="#0a3478" stroke-width="1"/><circle r="6" fill="#2f7dff"/></g>`;
    return s;
  }

  const MI = {
    car: '<path d="M5 16h14M6 16l1.5-5h9L18 16"/><circle cx="8" cy="17" r="1.6"/><circle cx="16" cy="17" r="1.6"/>',
    bus: '<rect x="6" y="4" width="12" height="13" rx="2"/><path d="M6 11h12M9 20v-3M15 20v-3"/>',
    bike: '<circle cx="6" cy="16" r="3.5"/><circle cx="18" cy="16" r="3.5"/><path d="M6 16l4-7h5l3 7M10 9l3 7h-3M14 6h2"/>',
    walk: '<circle cx="13" cy="4.5" r="1.8"/><path d="M11 21l2-6-2.5-3 1-4 3 3h3M10.5 12L8 14"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    pin: '<path d="M12 21s-6-5.5-6-11a6 6 0 0 1 12 0c0 5.5-6 11-6 11z"/><circle cx="12" cy="10" r="2"/>',
    go: '<path d="M5 12h12M13 6l6 6-6 6"/>',
    search: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/>',
    x: '<path d="M7 7l10 10M17 7L7 17"/>',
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
    const r = route(c, key), e = eta(r), m = modeOf(e);
    return wrap(destHtml, `<div class="pm-modes">${e.modes.map((x) => `<button type="button" class="pm-mode${x.k === m.k ? ' on' : ''}${x.far ? ' far' : ''}" data-pm="mode:${x.k}"${x.far ? ' aria-disabled="true"' : ''}>${svgI(x.k)}<b>${x.m} ${esc(tr('dk'))}</b></button>`).join('')}</div>
        <p class="pm-meta"><b>${m.m} ${esc(tr('dk'))}</b> · ${e.km} km · ${esc(tr(m.n))} · <span class="pm-cost">${esc(costTxt(m))}</span></p>
        <button type="button" class="pm-go" data-pm="go">${svgI('go')}<span>${esc(tr(goLbl))}</span></button>`);
  }
  function sheet(c) {
    const hn = homeName();
    if (st.sel === 'home') {
      return travel(c, 'home', `<div class="pm-dest"><span class="pm-dic home">${svgI('pin', '#fff')}</span><div><b>${esc(tr('Ev'))}</b><small>${esc(tr(hn.n))}${hn.m2 ? ` · ${hn.m2} m²` : ''}</small></div>${xBtn}</div>`, 'Eve git');
    }
    const sp = c.spots.find((x) => x.k === st.sel);
    const dic = (p) => `<span class="pm-dic" style="background:${p.c}"><svg viewBox="-8 -8 16 16" fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${ICO[p.k] || ''}</svg></span>`;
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
    // kayıtlı yerler: kategorilere ayrılmış, sade liste (üstte bulunduğun yer); kategori seçiliyse yalnız o kategori
    const all = items(c), here = all.find((it) => it.here) || all[0];
    const g0 = st.cat ? catBy(st.cat) : null;
    const groups = cats(c, all).filter((g) => !g0 || g === g0).map((g) => ({ g, its: catItems(g, all) }));
    const head = `<div class="pm-lh"><div class="pm-lt">${g0 ? `<b><i class="pm-cd" style="background:${g0.c}"></i>${esc(tr(g0.n))}</b>` : `<b>${esc(tr('Kayıtlı yerler'))}</b>`}<small><i class="pm-hd"></i><span>${esc(tr('Buradasın'))}</span><span class="pm-hn">${esc(tr(here.n))}</span></small></div>${g0 ? `<button type="button" class="pm-cx" data-pm="catx"><span>${esc(tr('Tümü'))}</span>${svgI('x')}</button>` : ''}</div>`;
    return wrap(head, groups.map(({ g, its }) => `${g0 ? '' : `<div class="pm-sec"><i class="pm-cd" style="background:${g.c}"></i><span>${esc(tr(g.n))}</span><em>${its.length}</em></div>`}<div class="pm-grp">${its.map((it) => rowHtml(c, it, esc(tr(it.n)), esc(tr(it.no || it.sub)))).join('')}</div>`).join(''));
  }
  // ---------- kayıtlı yerler: tek biçimli kayıtlar (ev dahil), kategoriler, satırlar ve arama ----------
  function items(c) {
    const hn = homeName(), lk = c.at[loc()] ? loc() : 'home';
    const out = [{ k: 'home', n: 'Ev', sub: hn.n || '', c: '#ff8a3d', d: 'res', home: true, open: true, no: null, here: lk === 'home' }];
    c.spots.forEach((p) => { const op = isOpen(p); out.push({ k: p.k, n: p.n, sub: (op && placeSub(p)) || '', c: p.c, d: p.d, open: op, no: op ? denied(p) : null, here: lk === p.k }); });
    return out;
  }
  // kategori içi sıra: gidilebilenler önce, girilemeyen ve yakında olanlar sonda (aynı durumdakiler tanım sırasıyla)
  const rank = (it) => (!it.open ? 2 : it.no ? 1 : 0);
  function catItems(g, all) {
    const ord = (it) => { const i = g.ks.indexOf(it.k); return i < 0 ? 99 : i; };
    return all.filter((it) => catOf(it.k) === g).sort((a, b) => (rank(a) - rank(b)) || (ord(a) - ord(b)));
  }
  const cats = (c, all) => { all = all || items(c); return CATS.filter((g) => all.some((it) => catOf(it.k) === g)); };
  const icoSvg = (k, cls) => `<svg${cls ? ` class="${cls}"` : ''} viewBox="-8 -8 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICO[k] || ''}</svg>`;
  const dicOf = (it) => (it.home ? `<span class="pm-dic home">${svgI('pin', '#fff')}</span>` : `<span class="pm-dic${it.open ? '' : ' soon'}" style="${it.open ? `background:${it.c}` : ''}">${icoSvg(it.k)}</span>`);
  function rightOf(c, it) {
    if (it.here) return `<em class="pm-tag here"><i></i>${esc(tr('Buradasın'))}</em>`;
    if (!it.open) return `<em class="pm-tag soon">${esc(tr('Yakında'))}</em>`;
    if (it.no) return `<em class="pm-tag no">${icoSvg('lock')}<span>${esc(tr('Giremezsin'))}</span></em>`;
    return `<em class="pm-eta">${modeOf(eta(route(c, it.k))).m} ${esc(tr('dk'))}</em>`;
  }
  // nameH ve subH hazır (kaçışlı) HTML
  const rowHtml = (c, it, nameH, subH, pre) => `<button type="button" class="pm-row${it.no ? ' deny' : ''}${it.here ? ' here' : ''}${it.open ? '' : ' soon'}" data-pm="${pre || ''}${it.k}">${dicOf(it)}<span class="pm-rx" data-noi18n><b>${nameH}</b>${subH ? `<small>${subH}</small>` : ''}</span>${rightOf(c, it)}</button>`;
  // arama: ad (Türkçe ve çevrilmiş), ev adı, semt, kategori ve kısa açıklama içinde; her kelime bir yerde geçmeli
  function search(c, q) {
    const toks = norm(q).split(' ').filter(Boolean);
    if (!toks.length) return [];
    const full = toks.join(' '), out = [];
    items(c).forEach((it, i) => {
      const g = catOf(it.k), dn = c.dn[it.d] || '';
      const nm = [norm(it.n), norm(tr(it.n))];
      if (it.home) nm.push(norm(it.sub), norm(tr(it.sub)));
      const nameAll = nm.join(' | ');
      const extra = [dn, tr(dn), g.n, tr(g.n), it.sub, tr(it.sub)].map(norm).join(' | ');
      if (!toks.every((t) => nameAll.indexOf(t) >= 0 || extra.indexOf(t) >= 0)) return;
      let s = 0;
      if (nm.some((x) => x.indexOf(full) === 0)) s = 4;
      else if (nm.some((x) => (' ' + x).indexOf(' ' + toks[0]) >= 0)) s = 3;
      else if (toks.every((t) => nameAll.indexOf(t) >= 0)) s = 2;
      else if ([g.n, tr(g.n), dn, tr(dn)].some((x) => norm(x).indexOf(toks[0]) === 0)) s = 1;
      out.push({ it, s, i, len: route(c, it.k).len, toks });
    });
    return out.sort((a, b) => (b.s - a.s) || (rank(a.it) - rank(b.it)) || (a.len - b.len) || (a.i - b.i));
  }
  function srHtml(c) {
    if (!norm(st.q)) {
      const all = items(c);
      return `<div class="pm-h">${esc(tr('Kategoriler'))}</div><div class="pm-cg">${cats(c, all).map((g) => `<button type="button" class="pm-ct" data-pm="cat:${g.k}"><span class="pm-dic" style="background:${g.c}">${icoSvg(g.i)}</span><b>${esc(tr(g.n))}</b><em>${catItems(g, all).length}</em></button>`).join('')}</div>`;
    }
    const res = search(c, st.q);
    if (!res.length) {
      return `<div class="pm-sre">${svgI('search')}<b>${esc(tr('Sonuç bulunamadı'))}</b><small>${esc(tr('Bir yer, kategori ya da semt adı yaz'))}</small></div>`;
    }
    return `<div class="pm-h">${esc(tr('Sonuçlar'))}</div><div class="pm-grp">${res.map(({ it, toks }) => {
      const g = catOf(it.k), dn = c.dn[it.d] || '';
      let sub;
      if (it.no) sub = esc(tr(it.no));
      else {
        const bits = [tr(g.n)];
        if (dn && norm(dn) !== norm(it.n)) bits.push(tr(dn));
        if (!it.here) bits.push(`${eta(route(c, it.k)).km} km`);
        sub = bits.map((x) => `<span>${esc(x)}</span>`).join('');
      }
      return rowHtml(c, it, hilite(tr(it.n), toks), sub, 'qs:');
    }).join('')}</div>`;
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

  // görünüm çizildikten hemen sonra (aynı görev içinde, boyamadan önce): saklı taban katmanı yerine konur, kamera uygulanır
  function mount() {
    const m = mapEl(); if (!m) return;
    const c = city();
    const h = hostBase(true);
    if (st.ck !== c.key) { st.fresh = true; st.ck = c.key; } // şehir değişti (transfer): konuma odaklan
    if (st.fresh || !st.cam) {
      // uygulama açılış canlandırması taban katmanında da oynasın
      const ap = m.closest('.ph-appv');
      if (h && ap && !ap.classList.contains('still') && !LOW()) { h.classList.remove('pm-in'); void h.offsetWidth; h.classList.add('pm-in'); }
      st.fresh = false; st.flyFrom = null; st.camC = null;
      st.cam = refocusCam(c) || locCam(c);
      commit(); return;
    }
    const to = st.cam, from = st.flyFrom; st.flyFrom = null;
    if (from && !LOW()) { st.cam = from; commit(); flyTo(to); } else commit();
  }
  const micro = (fn) => (typeof queueMicrotask === 'function' ? queueMicrotask(fn) : Promise.resolve().then(fn));

  function view() {
    if (Phone._last !== 'map|null') { st.fresh = true; st.sq = false; st.q = ''; st.cat = null; st.chipX = 0; } // uygulama yeni açıldı: konumuna odaklan, arama ve filtre sıfır
    if (!ready()) {
      // ilk açılış: önce hafif bir bekleme ekranı, şehir hazır olunca asıl harita
      warm(() => { if (Phone.open && Phone.app === 'map') Phone.render(); });
      return `<div class="ph-appv pm pm-wait"><div class="pm-map"></div><div class="pm-top"><button class="pm-back" data-ph-back type="button" aria-label="←">${svgI('back')}</button><div class="pm-search">${svgI('search')}<span>${esc(tr('Nereye gidiyorsun?'))}</span></div></div><i class="pm-spin"></i><div class="ph-body pm-body"></div></div>`;
    }
    // arama açıkken yeniden çizim: yazılan metin ve klavye (odak) korunur
    const ae = document.activeElement, refocus = !!(st.sq && ae && ae.classList && ae.classList.contains('pm-q'));
    if (refocus) micro(() => { const q = Phone.el && Phone.el.querySelector('.pm-q'); if (q && st.sq) { try { q.focus({ preventScroll: true }); const n = q.value.length; q.setSelectionRange(n, n); } catch (e) { /* yok */ } } });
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
    const s0 = prev && prev !== s ? prev : s, M = MARG(), mp = `${-M * 100}%`, sz = `${(1 + 2 * M) * 100}%`;
    micro(() => { try { mount(); } catch (e) { console.error(e); } });
    if (st.cat && !catBy(st.cat)) st.cat = null;
    // kategori çipleri: seçili çip görünür kalsın, yoksa kullanıcının kaydırdığı yer korunsun
    micro(() => {
      const ch = Phone.el && Phone.el.querySelector('.pm-chips'); if (!ch) return;
      const on = ch.querySelector('.on');
      ch.scrollLeft = on ? Math.max(0, on.offsetLeft - (ch.clientWidth - on.offsetWidth) / 2) : (st.chipX || 0);
    });
    return `<div class="ph-appv pm${s0 === 'full' ? ' pm-full' : ''}${LOW() ? ' pm-low' : ''}${st.sq ? ' pm-sq' : ''}" style="--pmh:${pmh(s0)}">
      <div class="pm-map"><div class="pm-world" style="left:${mp};top:${mp};width:${sz};height:${sz}"><svg class="pm-l pm-over" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="none">${overSvg(c)}</svg></div></div>
      <div class="pm-chips">${cats(c).map((g) => `<button type="button" class="pm-chip pm-cc${st.cat === g.k ? ' on' : ''}" data-pm="cat:${g.k}" style="--cc:${g.c}">${icoSvg(g.i)}<span>${esc(tr(g.n))}</span></button>`).join('')}</div>
      <div class="pm-scale"><i></i><span></span></div>
      <button type="button" class="pm-loc" data-pm="loc" aria-label="⌖"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg></button>
      <div class="pm-sheet s-${s0}${st.sel ? ' sel' : ''}">${sheet(c)}</div>
      <div class="pm-sr"><div class="pm-srl">${st.sq ? srHtml(c) : ''}</div></div>
      <div class="pm-top"><button class="pm-back" data-ph-back type="button" aria-label="←">${svgI('back')}</button><div class="pm-search${st.q ? ' has' : ''}">${svgI('search')}<input class="pm-q" type="search" inputmode="search" enterkeyhint="search" maxlength="40" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="${esc(tr('Nereye gidiyorsun?'))}" aria-label="${esc(tr('Nereye gidiyorsun?'))}" value="${esc(st.q || '')}"><button type="button" class="pm-qx" data-pm="qx" aria-label="×">${svgI('x')}</button></div></div>
      <div class="ph-body pm-body"></div></div>`;
  }

  // ---------- yola çık: mavi nokta rota boyunca kayar, sonra 3D mekân açılır ----------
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
    const r = route(c, sel), m = modeOf(eta(r)), p = Game.p;
    // yol masrafı: toplu taşıma bilet, yürüyüş/bisiklet enerji
    if (m.k === 'bus') { const f = fare(); if (p.money < f) { if (Game.toast) Game.toast(tr('Yeterli paran yok'), 'bad'); return; } p.money -= f; }
    if (m.k === 'walk' || m.k === 'bike') { if (p.energy < m.en + 5) { if (Game.toast) Game.toast(tr('Enerjin yetersiz'), 'bad'); return; } Player.addEnergy(p, -m.en); }
    try { Game.save(); } catch (e3) { /* yok */ }
    st.going = true; endFly();
    const car = el.querySelector('.pm-car'), me = el.querySelector('.pm-me'), btn = el.querySelector('.pm-go');
    if (btn) { btn.disabled = true; btn.classList.add('busy'); }
    if (me) me.style.display = 'none';
    if (car) car.style.display = '';
    const seg = []; let tot = 0;
    for (let k = 1; k < r.pts.length; k++) { const l = Math.hypot(r.pts[k][0] - r.pts[k - 1][0], r.pts[k][1] - r.pts[k - 1][1]); seg.push(l); tot += l; }
    const dur = (m.k === 'car' ? 1000 : m.k === 'walk' ? 1900 : m.k === 'bike' ? 1300 : 1400) + Math.min(700, tot * 0.35), t0 = performance.now();
    const sc = (1 / ((st.camC || st.cam || { z: Z0 }).z)).toFixed(4);
    const step = (now) => {
      const t = Math.min(1, (now - t0) / dur), e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      let d = e * tot, k = 0;
      while (k < seg.length - 1 && d > seg[k]) { d -= seg[k]; k++; }
      const a = r.pts[k], b = r.pts[k + 1] || a, f = seg[k] ? Math.min(1, d / seg[k]) : 1;
      if (car) car.setAttribute('transform', `translate(${r1(a[0] + (b[0] - a[0]) * f)},${r1(a[1] + (b[1] - a[1]) * f)}) scale(${sc})`);
      if (t < 1) requestAnimationFrame(step);
      else setTimeout(arrive, 180);
    };
    requestAnimationFrame(step);
  }

  // ---------- alt kartı sürükleme: yalnız tutamak/başlık alanından; içerik kendi kayar ----------
  let sd = null, sheetTapAt = 0;
  function applySheet(sh, s) {
    const pm = sh.closest('.pm');
    SNAPS.forEach((x) => sh.classList.remove('s-' + x));
    sh.classList.add('s-' + s); sh.style.height = '';
    if (pm) { pm.style.setProperty('--pmh', pmh(s)); pm.classList.toggle('pm-full', s === 'full'); }
    st.shown = s;
    if (!pm || !st.cam) return;
    const t = st.sel ? refocusCam(city()) : null;
    if (t) flyTo(t); else { endFly(); commit(); }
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

  // ---------- harita hareketi: tek parmakla kaydır, iki parmakla yakınlaştır (sınırlı); fare tekerleği ----------
  const ptrs = new Map();
  let gs = null, movedAt = 0, raf = 0;
  const schedT = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; applyT(); }); };
  function gStart() {
    const m = mapEl(); if (!m || !st.cam) { gs = null; return; }
    const rc = m.getBoundingClientRect(), pts = [...ptrs.values()];
    const b = { w: rc.width || st.cw || 360, h: rc.height || st.ch || 700 };
    gs = { rc, b, sh: sheetH(), cam0: Object.assign({}, st.cam), p0: pts.map((p) => [p.x, p.y]), moved: gs ? gs.moved : false };
    if (pts.length >= 2) { gs.d0 = Math.max(10, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)); gs.m0 = [(pts[0].x + pts[1].x) / 2, (pts[0].y + pts[1].y) / 2]; }
  }
  document.addEventListener('pointerdown', (e) => {
    const m = e.target.closest && e.target.closest('.pm-map');
    if (!m || st.going || !Phone.open || Phone.app !== 'map') return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    endFly();
    if (e.isPrimary) ptrs.clear(); // yeni dokunuş dizisi: kaçmış eski parmak kayıtları kalmasın
    if (ptrs.size === 0) gs = null;
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    gStart();
  });
  document.addEventListener('pointermove', (e) => {
    if (!gs || !ptrs.has(e.pointerId)) return;
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = [...ptrs.values()], c0 = gs.cam0, b = gs.b;
    let cam;
    if (pts.length >= 2 && gs.d0) {
      const d = Math.max(10, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)), mm = [(pts[0].x + pts[1].x) / 2, (pts[0].y + pts[1].y) / 2];
      const zl = zLim(b), z = Math.max(zl[0], Math.min(zl[1], c0.z * d / gs.d0));
      const wx = c0.x + (gs.m0[0] - gs.rc.left - b.w / 2) / c0.z, wy = c0.y + (gs.m0[1] - gs.rc.top - b.h / 2) / c0.z;
      cam = { x: wx - (mm[0] - gs.rc.left - b.w / 2) / z, y: wy - (mm[1] - gs.rc.top - b.h / 2) / z, z };
      gs.moved = true;
    } else {
      const dx = pts[0].x - gs.p0[0][0], dy = pts[0].y - gs.p0[0][1];
      if (!gs.moved && Math.hypot(dx, dy) < 6) return;
      gs.moved = true;
      cam = { x: c0.x - dx / c0.z, y: c0.y - dy / c0.z, z: c0.z };
    }
    st.cam = clampCam(cam, b, gs.sh);
    schedT();
  });
  function gEnd(e) {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.delete(e.pointerId);
    if (!gs) return;
    if (ptrs.size) { gStart(); return; } // iki parmaktan bire: kaldığı yerden devam
    const moved = gs.moved; gs = null;
    if (moved) { movedAt = Date.now(); if (raf) { cancelAnimationFrame(raf); raf = 0; } commit(); }
  }
  document.addEventListener('pointerup', gEnd);
  document.addEventListener('pointercancel', gEnd);
  let wheelT = 0;
  document.addEventListener('wheel', (e) => {
    const m = e.target.closest && e.target.closest('.pm-map');
    if (!m || st.going || !st.cam || !Phone.open || Phone.app !== 'map') return;
    e.preventDefault();
    if (flyT) endFly();
    const rc = m.getBoundingClientRect(), b = { w: rc.width, h: rc.height }, zl = zLim(b), c0 = st.cam;
    const z = Math.max(zl[0], Math.min(zl[1], c0.z * Math.exp(-e.deltaY * 0.0016)));
    const sx = e.clientX - rc.left - b.w / 2, sy = e.clientY - rc.top - b.h / 2, wx = c0.x + sx / c0.z, wy = c0.y + sy / c0.z;
    st.cam = clampCam({ x: wx - sx / z, y: wy - sy / z, z }, b, sheetH());
    schedT();
    clearTimeout(wheelT); wheelT = setTimeout(commit, 140);
  }, { passive: false });
  window.addEventListener('resize', () => {
    if (!(Phone.open && Phone.app === 'map' && st.cam)) return;
    endFly();
    // aramadan seçimin hemen ardından klavye kapanınca ekran boyu değişir: rota yeniden ortalansın
    if (st.sel && Date.now() - (st.refAt || 0) < 1500) { const t = refocusCam(city()); if (t) st.cam = t; }
    commit();
  });

  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-pm]');
    if (!b || !Phone.open || Phone.app !== 'map' || st.going) return;
    if (Date.now() - movedAt < 300 && b.closest('.pm-map')) return; // harita kaydırıldı, tıklama sayılmaz
    if (Date.now() - sheetTapAt < 300 && b.closest('.pm-sheet')) return; // kart sürüklendi, tıklama sayılmaz
    let k = b.getAttribute('data-pm');
    if (k === 'go') return go();
    const c = city();
    if (k.indexOf('mode:') === 0) {
      const md = eta(route(c, st.sel)).modes.find((x) => x.k === k.slice(5));
      if (md && md.far) { if (Game.toast) Game.toast(tr('Yürümek için çok uzak'), 'bad'); return; }
      st.mode = k.slice(5); Phone.render(); return;
    }
    if (k === 'loc') { const a = spotAt(c, loc()); flyTo(camAt(a.x, a.y, Math.max(st.cam ? st.cam.z : Z0, Z0))); return; }
    if (k === 'qx') { // aramayı temizle, klavye açık kalsın
      st.q = ''; const q = Phone.el.querySelector('.pm-q'); if (q) { q.value = ''; try { q.focus({ preventScroll: true }); } catch (e2) { /* yok */ } }
      fillSr(); return;
    }
    if (k.indexOf('cat:') === 0) { setCat(c, k.slice(4)); return; }
    if (k === 'catx') { st.cat = null; Phone.render(); return; }
    if (k.indexOf('qs:') === 0) { // arama sonucu: iğnesine dokunmakla aynı (rota + yol kartı)
      k = k.slice(3);
      if (k !== 'home' && !c.spots.some((x) => x.k === k)) return;
      const q = Phone.el.querySelector('.pm-q'); if (q) q.blur();
      closeSearch();
      if (st.cat && catOf(k).k !== st.cat) st.cat = null;
      st.sel = null; st.refAt = Date.now();
    }
    if (k === 'x') { st.sel = null; st.sheet = listSheet; }
    else {
      st.sel = st.sel === k ? null : k;
      // seçilince kart yarım açılır (rota kartı tam görünsün); seçim kalkınca listenin son yüksekliği
      st.sheet = st.sel ? 'half' : listSheet;
      // seçilen yeri (rotanın tamamını) haritanın görünen ortasına getir
      if (st.sel) { endFly(); const t = refocusCam(c); if (t) { st.flyFrom = st.camC; st.cam = t; } }
    }
    Phone.render();
  });

  // ---------- kategori filtresi: liste o kategoriye iner, harita o yerleri kapsayacak şekilde kayar ----------
  function setCat(c, k) {
    if (!catBy(k)) return;
    closeSearch();
    st.cat = st.cat === k ? null : k;
    st.sel = null;
    if (st.cat) {
      if (listSheet === 'peek') listSheet = 'half';
      st.sheet = listSheet;
      const g = catBy(st.cat), pts = items(c).filter((it) => catOf(it.k) === g).map((it) => spotAt(c, it.k));
      if (pts.length) {
        const xs = pts.map((q) => q.x), ys = pts.map((q) => q.y), pad = 90;
        endFly();
        const t = camFit(Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad);
        if (t) { t.z = Math.min(t.z, 0.95); st.flyFrom = st.camC; st.cam = clampCam(t, box(), sheetH()); }
      }
    } else st.sheet = listSheet;
    Phone.render();
  }

  // ---------- arama: kutuya dokununca klavye açılır, sonuçlar yazdıkça süzülür ----------
  const pmEl = () => Phone.el && Phone.el.querySelector('.pm:not(.pm-wait)');
  function fillSr() {
    const pm = pmEl(); if (!pm) return;
    const l = pm.querySelector('.pm-srl'); if (l) { l.innerHTML = srHtml(city()); l.scrollTop = 0; }
    const s = pm.querySelector('.pm-search'); if (s) s.classList.toggle('has', !!st.q);
  }
  function openSearch() {
    const pm = pmEl(); if (!pm || st.going) return;
    st.sq = true; pm.classList.add('pm-sq'); fillSr();
  }
  function closeSearch() {
    st.sq = false; st.q = '';
    const pm = pmEl(); if (!pm) return;
    pm.classList.remove('pm-sq');
    const l = pm.querySelector('.pm-srl'); if (l) l.innerHTML = '';
    const q = pm.querySelector('.pm-q'); if (q) { q.value = ''; if (document.activeElement === q) q.blur(); }
    const s = pm.querySelector('.pm-search'); if (s) s.classList.remove('has');
  }
  document.addEventListener('scroll', (e) => { const t = e.target; if (t && t.classList && t.classList.contains('pm-chips')) st.chipX = t.scrollLeft; }, true);
  const isQ = (t) => !!(t && t.classList && t.classList.contains('pm-q'));
  const mapOn = () => !!(Phone.open && Phone.app === 'map');
  document.addEventListener('focusin', (e) => {
    if (!isQ(e.target) || !mapOn()) return;
    if (st.going) { e.target.blur(); return; }
    if (!st.sq) openSearch();
  });
  document.addEventListener('input', (e) => {
    if (!isQ(e.target) || !mapOn() || st.going) return;
    st.q = String(e.target.value || '').slice(0, 40);
    if (!st.sq) openSearch(); else fillSr();
  });
  document.addEventListener('keydown', (e) => {
    if (!mapOn() || !st.sq) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeSearch(); return; }
    if (e.key === 'Enter' && isQ(e.target)) {
      e.preventDefault();
      const r = search(city(), st.q), b = r.length && pmEl() && pmEl().querySelector('.pm-srl [data-pm="qs:' + r[0].it.k + '"]');
      if (b) b.click(); else e.target.blur();
    }
  }, true);
  // arama kutusunun boş yerine (büyüteç) dokunmak da yazmaya başlatır; × dokunuşu odağı (klavyeyi) kaçırmasın
  document.addEventListener('click', (e) => {
    const s = e.target.closest && e.target.closest('.pm-search');
    if (!s || !mapOn() || isQ(e.target) || e.target.closest('.pm-qx')) return;
    const q = s.querySelector('.pm-q'); if (q) q.focus();
  });
  document.addEventListener('mousedown', (e) => { if (e.target.closest && e.target.closest('.pm-qx') && mapOn()) e.preventDefault(); });
  // geri: arama açıkken önce aramayı kapatır (haritadan çıkmaz)
  document.addEventListener('click', (e) => {
    if (!st.sq || !mapOn() || !(e.target.closest && e.target.closest('.pm-back'))) return;
    e.preventDefault(); e.stopPropagation(); closeSearch();
  }, true);

  // ---------- stil ----------
  if (!document.getElementById('pmcss')) {
    const css = document.createElement('style'); css.id = 'pmcss';
    css.textContent = `
.ph-appv.pm{position:relative;overflow:hidden;background:transparent;height:100%}
.ph-appv.pm.pm-wait{background:${P.land}}
.pm-host{position:absolute;left:0;top:0;width:100%;height:100%;overflow:hidden;pointer-events:none;background:${P.land};visibility:hidden}
.pm-host.pm-in{animation:ph-open .26s cubic-bezier(.2,.8,.2,1)}
.pm .pm-body{display:none}
.pm-map{position:absolute;inset:0;overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
.pm-world{position:absolute;transform-origin:50% 50%;will-change:transform}
.pm-l{position:absolute;left:0;top:0;width:100%;height:100%;display:block;overflow:hidden}
.pm-over{will-change:transform}
.pm-map.zf .pm-lod{display:none}
.pm-map::after{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(180deg,rgba(9,13,19,.82) 0,rgba(9,13,19,.35) 120px,rgba(9,13,19,0) 190px),radial-gradient(130% 90% at 50% 45%,rgba(0,0,0,0) 60%,rgba(0,0,0,.35) 100%)}
.pm-pin{cursor:pointer}
.pm-pin.home.on path{fill:#ff6a1a}
.pm-pn{font:700 11px/1 system-ui,-apple-system,sans-serif;fill:#eef2fa;stroke:#0b1017;stroke-width:3.2px;paint-order:stroke;stroke-linejoin:round;opacity:0;transition:opacity .2s}
.pm-map.zm .pm-pin.open .pm-pn,.pm-pin.on .pm-pn{opacity:1}
.pm-dl text{font:800 12px/1 system-ui,-apple-system,sans-serif;letter-spacing:.24em;fill:#8a97b2;fill-opacity:.62;stroke:#0b1017;stroke-width:3px;stroke-opacity:.6;paint-order:stroke}
.pm-dl.w text{fill:#5f8fbf;font-style:italic;letter-spacing:.18em}
.pm-dl{transition:opacity .25s;pointer-events:none}
.pm-map.zm .pm-dl{opacity:.35}.pm-map.zc .pm-dl{opacity:0}
.pm-pulse{animation:pmPulse 1.8s ease-out infinite;transform-origin:center;transform-box:fill-box}
@keyframes pmPulse{0%{transform:scale(.6);opacity:.55}100%{transform:scale(2.4);opacity:0}}
.pm-top{position:absolute;left:10px;right:10px;top:42px;display:flex;gap:8px;align-items:center;z-index:2}
.pm-back{width:40px;height:40px;border-radius:50%;border:1px solid rgba(255,255,255,.06);background:rgba(24,31,45,.94);color:#fff;display:grid;place-items:center;box-shadow:0 6px 16px rgba(0,0,0,.45);flex:none}
.pm-back svg{width:20px;height:20px}
.pm-search{flex:1;min-width:0;height:40px;border-radius:20px;border:1px solid rgba(255,255,255,.06);background:rgba(24,31,45,.94);color:#9aa6bd;display:flex;align-items:center;gap:8px;padding:0 6px 0 14px;font-size:14px;box-shadow:0 6px 16px rgba(0,0,0,.45);cursor:text;transition:border-color .2s,background .2s}
.pm-search>svg{width:18px;height:18px;color:#ff8a3d;flex:none}
.pm-wait .pm-search{padding-right:14px}
.pm-q{flex:1;min-width:0;height:100%;border:0;outline:0;background:transparent;color:#eef2fa;font:500 16px/1 system-ui,-apple-system,sans-serif;padding:0;margin:0;-webkit-appearance:none;appearance:none;border-radius:0}
.pm-q::placeholder{color:#9aa6bd;opacity:1}
.pm-q::-webkit-search-cancel-button,.pm-q::-webkit-search-decoration{-webkit-appearance:none;display:none}
.pm-qx{flex:none;width:28px;height:28px;border-radius:50%;border:0;padding:0;background:#2a3447;color:#c5cddc;display:none;place-items:center}
.pm-qx svg{width:14px;height:14px}
.pm-search.has .pm-qx{display:grid}
.pm-sq .pm-top{z-index:6}
.pm-sq .pm-search{border-color:rgba(74,155,255,.55);background:#182030}
.pm-sr{position:absolute;inset:0;z-index:5;display:none;background:linear-gradient(180deg,#0b1017 0,#0d131c 110px);padding-top:92px;box-sizing:border-box}
.pm-sq .pm-sr{display:block;animation:pmFade .16s ease-out}
@keyframes pmFade{from{opacity:0}to{opacity:1}}
.pm-srl{height:100%;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;padding:4px 14px calc(84px + env(safe-area-inset-bottom, 0px));box-sizing:border-box}
.pm-sr .pm-h{margin:8px 4px 8px}
.pm-cg{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.pm-ct{display:flex;align-items:center;gap:10px;min-width:0;padding:10px;border:1px solid rgba(255,255,255,.05);border-radius:14px;background:#161e2b;color:#e9edf5;text-align:left;font-family:inherit}
.pm-ct .pm-dic{width:34px;height:34px}.pm-ct .pm-dic svg{width:18px;height:18px;color:#fff}
.pm-ct b{flex:1;min-width:0;font-size:13.5px;line-height:1.2;overflow:hidden;text-overflow:ellipsis}
.pm-ct em{font-style:normal;font-size:11.5px;font-weight:700;color:#7f8aa1;background:#202a3b;border-radius:9px;padding:2px 7px}
.pm-sre{display:flex;flex-direction:column;align-items:center;text-align:center;gap:6px;padding:48px 24px 0;color:#9aa6bd}
.pm-sre svg{width:34px;height:34px;color:#3f4a60;margin-bottom:6px}
.pm-sre b{color:#e9edf5;font-size:15px}.pm-sre small{font-size:12.5px}
.pm-rx mark{background:transparent;color:#ffb27a;font-weight:800}
.pm-chips{position:absolute;left:0;right:0;top:90px;display:flex;gap:6px;padding:0 10px;overflow-x:auto;scrollbar-width:none;z-index:2}
.pm-chips::-webkit-scrollbar{display:none}
.pm-chip{flex:none;display:inline-flex;align-items:center;gap:6px;height:30px;padding:0 12px;border-radius:15px;border:1px solid rgba(255,255,255,.06);background:rgba(24,31,45,.94);color:#e9edf5;font-size:12.5px;font-weight:600;box-shadow:0 3px 10px rgba(0,0,0,.35)}
.pm-chip i{width:8px;height:8px;border-radius:50%}
.pm-chip.on{background:#ff8a3d;color:#fff}.pm-chip.on i{background:#fff!important}
.pm-chip.dim{color:#8e99ae}
.pm-cc{gap:6px;padding:0 12px 0 9px}
.pm-cc svg{width:15px;height:15px;color:var(--cc);flex:none}
.pm-chip.pm-cc.on{background:var(--cc);border-color:transparent;color:#fff}.pm-chip.pm-cc.on svg{color:#fff}
.pm-pin.dim{opacity:.28}.pm-pin.dim .pm-pn{opacity:0!important}.pm-map.zn .pm-pin.hl .pm-pn{opacity:1}
.pm-scale{position:absolute;left:14px;bottom:calc(var(--pmh,170px) + 18px);transition:bottom .28s cubic-bezier(.2,.8,.2,1),opacity .2s;z-index:2;display:flex;align-items:flex-end;gap:6px;pointer-events:none;color:#c9d2e3;font:600 10.5px/1 system-ui,-apple-system,sans-serif;text-shadow:0 1px 2px #000}
.pm-scale i{display:block;height:5px;border:1.5px solid #c9d2e3;border-top:0;box-shadow:0 1px 2px rgba(0,0,0,.6)}
.pm-loc{position:absolute;right:12px;bottom:calc(var(--pmh,170px) + 12px);transition:bottom .28s cubic-bezier(.2,.8,.2,1),opacity .2s;width:42px;height:42px;border-radius:50%;border:1px solid rgba(255,255,255,.06);background:rgba(24,31,45,.96);color:#4a9bff;display:grid;place-items:center;box-shadow:0 6px 16px rgba(0,0,0,.45);z-index:2}
.pm-loc svg{width:20px;height:20px}
.pm-full .pm-loc,.pm-full .pm-scale{opacity:0;pointer-events:none}
.pm-sheet{position:absolute;left:0;right:0;bottom:0;display:flex;flex-direction:column;background:#121825;border-top:1px solid rgba(255,255,255,.06);border-radius:20px 20px 0 0;box-shadow:0 -10px 30px rgba(0,0,0,.5);z-index:3;color:#e9edf5;overflow:hidden;transition:height .28s cubic-bezier(.2,.8,.2,1)}
.pm-sheet.s-peek{height:calc(100px + env(safe-area-inset-bottom, 0px))}.pm-sheet.s-half{height:42%}.pm-sheet.s-half.sel{height:${HALF_SEL}}.pm-sheet.s-full{height:82%}
.pm-sheet.drag{transition:none}
.pm-shh{flex:none;padding:8px 16px 4px;touch-action:none;cursor:grab;user-select:none;-webkit-user-select:none}
.pm-sheet.drag .pm-shh{cursor:grabbing}
.pm-shb{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;padding:2px 16px calc(66px + env(safe-area-inset-bottom, 0px))}
.pm-grab{display:block;width:38px;height:4px;border-radius:2px;background:#3a4458;box-sizing:content-box;padding:6px 40px;margin:-6px auto 4px;background-clip:content-box}
.pm-h{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#7f8aa1;margin:6px 0 8px;font-weight:700}
.pm-lh{display:flex;align-items:center;gap:10px;min-height:42px}
.pm-lt{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px}
.pm-lt b{display:flex;align-items:center;gap:7px;font-size:16px;font-weight:800;color:#eef2fa;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pm-lt small{display:flex;align-items:center;gap:6px;font-size:12px;color:#8e99ae;white-space:nowrap;overflow:hidden;padding:3px 0 3px 3px;margin:-3px 0}
.pm-hd{flex:none;width:8px;height:8px;border-radius:50%;background:#2f7dff;box-shadow:0 0 0 3px rgba(74,155,255,.25)}
.pm-hn{color:#cfe3ff;font-weight:700;overflow:hidden;text-overflow:ellipsis}
.pm-cd{flex:none;display:inline-block;width:9px;height:9px;border-radius:50%}
.pm-cx{flex:none;display:inline-flex;align-items:center;gap:4px;height:30px;padding:0 8px 0 12px;border-radius:15px;border:0;background:#222b3d;color:#c5cddc;font:700 12.5px/1 system-ui,-apple-system,sans-serif}
.pm-cx svg{width:14px;height:14px}
.pm-sec{display:flex;align-items:center;gap:8px;margin:14px 4px 7px;font-size:11.5px;font-weight:800;letter-spacing:.07em;text-transform:uppercase;color:#8e99ae}
.pm-sec:first-child{margin-top:4px}
.pm-sec span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pm-sec em{font-style:normal;letter-spacing:0;color:#5f6a80;font-weight:700}
.pm-grp{background:#171f2d;border:1px solid rgba(255,255,255,.04);border-radius:16px;overflow:hidden}
.pm-row{width:100%;min-height:56px;display:flex;align-items:center;gap:11px;background:transparent;border:0;border-radius:0;padding:8px 12px;color:inherit;text-align:left;font-family:inherit;position:relative}
.pm-row+.pm-row::before{content:"";position:absolute;left:57px;right:0;top:0;height:1px;background:rgba(255,255,255,.055)}
.pm-row:active{background:#1e2738}
.pm-row .pm-dic{width:34px;height:34px}.pm-row .pm-dic svg{width:18px;height:18px;color:#fff}
.pm-dic.soon{background:#323c50}.pm-dic.soon svg{color:#aeb9cf}
.pm-rx{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.pm-rx b{font-size:14.5px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pm-rx small{font-size:12px;color:#8e99ae;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pm-rx small span+span::before{content:" · "}
.pm-row em{flex:none;font-style:normal;font-weight:700;font-size:13px}
.pm-eta{color:#4a9bff}
.pm-tag{display:inline-flex;align-items:center;gap:4px;height:22px;padding:0 8px;border-radius:11px;font-size:11.5px!important;white-space:nowrap}
.pm-tag svg{width:12px;height:12px;flex:none}
.pm-tag.here{background:rgba(47,125,255,.16);color:#8cc0ff}.pm-tag.here i{width:6px;height:6px;border-radius:50%;background:#4a9bff}
.pm-tag.no{background:rgba(255,107,107,.12);color:#ff8f8f}
.pm-tag.soon{background:#222b3d;color:#9aa6bd}
.pm-row.here{background:rgba(47,125,255,.07)}
.pm-row.deny .pm-dic,.pm-row.soon .pm-dic{opacity:.5}.pm-row.deny b,.pm-row.soon b{color:#a3adc0}.pm-row.deny small{color:#e08a8a}
.pm-dest b{font-size:15px}
.pm-dest small{color:#8e99ae;font-size:12px}
.pm-dic{width:38px;height:38px;border-radius:50%;display:grid;place-items:center;flex:none;background:#3b4558}
.pm-dic.home{background:#ff8a3d}
.pm-dic svg{width:20px;height:20px}
.pm-dest{display:flex;align-items:center;gap:12px}
.pm-dest>div{flex:1;display:flex;flex-direction:column}
.pm-x{width:32px;height:32px;border-radius:50%;border:0;background:#222b3d;color:#c5cddc;font-size:20px;line-height:1}
.pm-modes{display:flex;gap:6px;margin:14px 0 8px}
.pm-mode{flex:1;min-width:0;display:flex;align-items:center;justify-content:center;gap:5px;height:40px;padding:0 4px;border-radius:12px;border:1px solid transparent;background:#1b2332;color:#9aa6bd;font-size:12.5px;font-family:inherit;white-space:nowrap}
.pm-mode svg{width:18px;height:18px;flex:none}
.pm-mode.on{background:#16335e;color:#8cc0ff;border-color:#4a9bff}.pm-cost{color:#ffcf3f}.pm-here{color:#4a9bff!important}
.pm-mode.far{opacity:.4;text-decoration:line-through}
.pm-meta{margin:6px 2px 12px;color:#9aa6bd;font-size:13px}.pm-meta b{color:#2fd17a;font-size:16px}
.pm-go{width:100%;height:48px;border:0;border-radius:24px;background:#2f7dff;color:#fff;font-weight:800;font-size:16px;display:flex;align-items:center;justify-content:center;gap:8px;box-shadow:0 6px 16px rgba(47,125,255,.4)}
.pm-go svg{width:20px;height:20px}
.pm-go.busy{opacity:.7}
.pm-soon{color:#9aa6bd;font-size:13px;margin:12px 2px 0}
.pm-pin.deny>circle{opacity:.55}
.pm-deny{display:flex;align-items:center;gap:8px;margin:14px 2px 12px;padding:10px 12px;border-radius:12px;background:#2a1d24;color:#ff8f8f;font-size:13.5px;font-weight:600}
.pm-deny svg{width:18px;height:18px;flex:none}
.pm-go.off{background:#2a3346;color:#7f8aa1;box-shadow:none;cursor:not-allowed}
.pm-low .pm-world,.pm-low .pm-over,body.lite .pm-wb{will-change:auto}
.pm-spin{position:absolute;left:50%;top:50%;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;border:3px solid rgba(74,155,255,.2);border-top-color:#4a9bff;animation:pmSpin .8s linear infinite}
@keyframes pmSpin{to{transform:rotate(360deg)}}
`;
    document.head.appendChild(css);
  }

  Phone.ext = Phone.ext || [];
  Phone.views = Phone.views || {};
  const ic = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/></svg>';
  Phone.ext.unshift({ k: 'map', n: 'Harita', bg: 'linear-gradient(145deg,#4a9bff,#1f5fd6 60%,#2fae6b)', ic, on: () => !!(Game.state && Game.state.player) });
  Phone.views.map = view;
  // test/geliştirme için salt okunur yardımcılar
  Phone.mapInfo = () => { const c = city(); return { key: c.key, spots: c.spots.map((p) => ({ k: p.k, x: Math.round(p.x), y: Math.round(p.y) })), home: { x: Math.round(c.at.home.x), y: Math.round(c.at.home.y) }, nodes: c.N.length, edges: c.E.length, cam: st.camC, eta: (k) => eta(route(c, k)) }; };
})();
