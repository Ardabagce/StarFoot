// Yıldız Hayatı seviyesi (1–50): şehirdeki ve evdeki aktiviteler (Yıldız Token harcanınca gelen 'sf:token' olayı),
// haftalık şehir görevleri ve ün eşikleri Yıldız Puanı (YP) kazandırır. Eğri bilerek yavaştır: bedava oyuncu
// yaklaşık bir sezonda 10, dört sezonda 25. seviyeye gelir; 50. seviye on sezondan uzun sürer.
// Ödüller yalnız yaşam tarzıdır (unvan, ev, kıyafet rengi, dekor, küçük moral/ün katkısı); maç gücü verilmez.
// Kayıt kariyere bağlıdır (Game.state.slv); eski kayıtlarda ilk kullanımda oluşur.
// Ev kademeleri: çocukluk odası → kiralık daire → rezidans → villa → malikâne (seviye + oyun parasıyla kiralanır / alınır).
const StarLv = (() => {
  const MAXLV = 50;
  // ---------- eğri: L seviyesine ulaşmak için gereken toplam YP ----------
  const CK = 185, CP = 1.4134;
  const cum = (L) => (L <= 1 ? 0 : Math.round((CK * Math.pow(L - 1, CP)) / 10) * 10);
  const lvOf = (xp) => { let L = 1; while (L < MAXLV && xp >= cum(L + 1)) L += 1; return L; };

  // ---------- aktivite puanı ----------
  const TIER = {
    home: 8,
    beach: 10, family: 10, train: 10, physio: 10, school: 10, pitch: 10, mall: 10, airport: 10, cars: 10, agent: 10, stadium: 10,
    barber: 10, tailor: 10, diet: 10, gaming: 10, yoga: 10, gym: 10, psych: 10,
    rest: 14, spa: 14, cinema: 14, club: 14, arena: 14, concert: 14, studio: 14, photo: 14, tattoo: 14,
    golf: 18, marina: 18, charity: 18,
  };
  const DEF_XP = 12; // listede olmayan (yeni) mekânlar
  const REP = [1, 0.4, 0.15, 0.1]; // aynı hafta aynı aktivite tekrarında
  const SAMEPL = [1, 0.85, 0.7, 0.6]; // aynı hafta aynı mekânda kaçıncı aktivite
  const WEEK_CAP = 200; // haftalık aktivite YP sınırı (keşif bonusu hariç)
  const FIRST = 10; // bir mekânı ilk kez ziyaret
  const PARTNER = 4;
  // o: { same: bu hafta aynı aktivite sayısı (önceki), atPl: bu hafta bu mekândaki önceki aktivite sayısı, partner }
  function actXp(k, o) {
    o = o || {};
    const base = (TIER[k] != null ? TIER[k] : DEF_XP) + (o.partner ? PARTNER : 0);
    const r = REP[Math.min(REP.length - 1, o.same || 0)] * SAMEPL[Math.min(SAMEPL.length - 1, o.atPl || 0)];
    return Math.max(1, Math.round(base * r));
  }

  // ---------- haftalık görevler ----------
  const GYM = ['gym', 'train', 'yoga'], HGYM = ['run', 'lift', 'shoot'];
  const CARE = ['barber', 'spa', 'tailor', 'physio', 'diet', 'psych'];
  const FUN = ['cinema', 'gaming', 'concert', 'club', 'arena', 'beach'];
  const LUXP = ['rest', 'golf', 'marina'];
  const MEDIA = ['studio', 'photo'];
  const FANSP = ['charity', 'pitch'], FANSA = { mall: 'fans', airport: 'fans', stadium: 'sign', arena: 'meet' };
  const MIS = {
    pl2: { t: '2 farklı mekânda aktivite yap', n: 2, xp: 12, ic: '🗺️' },
    pl3: { t: '3 farklı mekânda aktivite yap', n: 3, xp: 18, ic: '🗺️' },
    gf: { t: 'Sevgilinle bir aktivite yap', n: 1, xp: 14, ic: '💞' },
    fam: { t: 'Ailenle vakit geçir', n: 1, xp: 12, ic: '👨‍👩‍👦' },
    gym: { t: 'Spor salonunda, yogada ya da antrenman tesisinde çalış', n: 1, xp: 12, ic: '🏋️' },
    new: { t: 'Daha önce gitmediğin bir mekânı keşfet', n: 1, xp: 14, ic: '🧭' },
    home: { t: 'Evinde bir aktivite yap', n: 1, xp: 10, ic: '🏠' },
    care: { t: 'Kendine bak: berber, spa, terzi, fizyoterapi, beslenme ya da psikolog', n: 1, xp: 12, ic: '💆' },
    fun: { t: 'Eğlenceye çık: sinema, oyun salonu, konser, sahil ya da arena', n: 1, xp: 12, ic: '🎬' },
    fans: { t: 'Taraftarlarınla ya da çocuklarla buluş', n: 1, xp: 14, ic: '🤝' },
    media: { t: 'Medya günü: TV stüdyosu, fotoğraf çekimi ya da reklam', n: 1, xp: 14, ic: '🎙️' },
    lux: { t: 'Şık bir gün: restoran, golf ya da yat kulübü', n: 1, xp: 14, ic: '🥂' },
  };
  const ALL_BONUS = 15; // üç görevin hepsi
  // ev: { k, a, city (haritadaki mekân), partner, first (ilk ziyaret) }
  function misHit(id, ev) {
    const k = ev.k, a = ev.a;
    switch (id) {
      case 'gf': return !!ev.partner;
      case 'fam': return k === 'family' || ((k === 'rest' || k === 'cinema') && a === 'fam');
      case 'gym': return GYM.indexOf(k) >= 0 || (k === 'home' && HGYM.indexOf(a) >= 0);
      case 'new': return !!ev.first;
      case 'home': return k === 'home';
      case 'care': return CARE.indexOf(k) >= 0;
      case 'fun': return FUN.indexOf(k) >= 0;
      case 'fans': return FANSP.indexOf(k) >= 0 || FANSA[k] === a;
      case 'media': return MEDIA.indexOf(k) >= 0 || (k === 'agent' && a === 'ad');
      case 'lux': return LUXP.indexOf(k) >= 0;
      default: return false;
    }
  }
  function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { let s = seed >>> 0 || 7; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
  // ctx: { avail(k), gf: bool, unseen: bool } → 3 görev (aynı hafta için hep aynı)
  function pickMissions(seed, ctx) {
    const r = rng(seed);
    const ok = (id) => {
      if (id === 'gf') return !!ctx.gf;
      if (id === 'new') return !!ctx.unseen;
      if (id === 'pl2' || id === 'pl3' || id === 'home') return true;
      const lists = { fam: ['family', 'rest', 'cinema'], gym: GYM, care: CARE, fun: FUN, fans: FANSP.concat(Object.keys(FANSA)), media: MEDIA.concat(['agent']), lux: LUXP };
      return (lists[id] || []).some((k) => ctx.avail(k));
    };
    const pool = Object.keys(MIS).filter(ok);
    const out = [];
    // biri hep "farklı mekânlar" görevi (2 ya da 3), kalan ikisi havuzdan
    out.push(r() < 0.6 ? 'pl2' : 'pl3');
    const rest = pool.filter((id) => id !== 'pl2' && id !== 'pl3');
    while (out.length < 3 && rest.length) out.push(rest.splice(Math.floor(r() * rest.length), 1)[0]);
    return { ids: out, bonus: r() < 0.25 };
  }

  // ---------- ödüller ----------
  // out / acc: gardıroba eklenen parça; col: seçilebilir özel renk (ilgili parçalarda); decor: 3D eve hediye eşya; house: ev kademesi; perk: kalıcı küçük ayrıcalık
  const FORMAL = ['suit', 'tux', 'vest', 'blazer'], OUTER = ['coat', 'trench', 'leather', 'bomber', 'varsity', 'puffer', 'denimjk'];
  const CASUAL = ['hoodie', 'track', 'street', 'tee', 'polo', 'shirt', 'sweater', 'turtle', 'cardigan'], SUMMER = ['linen', 'floral'];
  const JEWEL = ['watch', 'chain', 'earrings'];
  const COLS = {
    navy: ['#1b2a6b', 'Gece mavisi', CASUAL.concat(['bomber', 'varsity'])],
    emerald: ['#0f6b4a', 'Zümrüt', FORMAL.concat(['bomber', 'varsity', 'hoodie', 'polo'])],
    bordeaux: ['#5c0f1e', 'Bordo kadife', FORMAL.concat(['coat', 'sweater', 'turtle'])],
    champ: ['#e8d6a8', 'Şampanya', FORMAL.concat(['coat', 'trench', 'linen', 'cardigan'])],
    purple: ['#3b1f5e', 'Gece moru', FORMAL.concat(['hoodie', 'bomber', 'puffer', 'track'])],
    rose: ['#b76e79', 'Gül altını', JEWEL.concat(['sunglasses', 'glasses'])],
    ice: ['#a9d8f0', 'Buz mavisi', SUMMER.concat(['puffer', 'polo', 'tee', 'shirt', 'hoodie'])],
    gold: ['#c9a227', 'Altın simli', FORMAL.concat(['varsity', 'bomber', 'leather'])],
    ocean: ['#0e4d64', 'Okyanus', CASUAL.concat(OUTER)],
    snow: ['#f7f7f2', 'Kar beyazı', FORMAL.concat(['coat', 'linen', 'puffer', 'turtle'])],
    pearl: ['#0b0b10', 'Siyah inci', FORMAL.concat(OUTER)],
    diamond: ['#b9f2ff', 'Elmas', JEWEL.concat(['sunglasses', 'glasses'])],
    royal: ['#2a1b6e', 'Kraliyet', FORMAL.concat(OUTER, CASUAL)],
    legend: ['#e6be4a', 'Efsane altını', FORMAL.concat(OUTER, CASUAL, SUMMER, JEWEL, ['sunglasses', 'glasses', 'cap', 'beanie', 'headband'])],
  };
  const HOUSES = [
    { k: 'res', n: 'Rezidans dairesi', lv: 6, m2: 120, g: 8, v: 5, rent: 350, buy: 150000 },
    { k: 'villa', n: 'Bahçeli villa', lv: 18, m2: 300, g: 10, v: 2, rent: 1800, buy: 1200000 },
    { k: 'mansion', n: 'Malikâne', lv: 32, m2: 650, g: 11, v: 3, rent: 6000, buy: 5000000 },
  ];
  const PERKS = {
    rent10: 'Ev kirasında %10 indirim',
    mis20: 'Haftalık görev ödülleri +%20 YP',
    morale: 'Her hafta Moral +1',
    rent20: 'Ev kirasında %20 indirim',
    fame: 'Ün daha yavaş azalır (her hafta Ün +0,03)',
  };
  const R = {
    1: [['title', 'Yeni yüz']], 2: [['decor', 'plant']], 3: [['col', 'navy']], 4: [['out', 'polo']], 5: [['title', 'Şehrin konuşulanı']],
    6: [['house', 'res']], 7: [['decor', 'rug']], 8: [['col', 'emerald']], 9: [['acc', 'sunglasses']], 10: [['title', 'Yükselen yıldız'], ['decor', 'aquarium']],
    11: [['out', 'blazer']], 12: [['perk', 'rent10']], 13: [['col', 'bordeaux']], 14: [['decor', 'bookshelf']], 15: [['title', 'Sosyete misafiri'], ['acc', 'watch']],
    16: [['out', 'trench']], 17: [['col', 'champ']], 18: [['house', 'villa']], 19: [['decor', 'fireplace']], 20: [['title', 'Kırmızı halı müdavimi'], ['perk', 'mis20']],
    21: [['out', 'suit']], 22: [['col', 'purple']], 23: [['decor', 'piano']], 24: [['acc', 'chain']], 25: [['title', 'Şehrin yıldızı'], ['col', 'rose']],
    26: [['out', 'tux']], 27: [['decor', 'homebar']], 28: [['perk', 'morale']], 29: [['col', 'ice']], 30: [['title', 'Jet sosyete'], ['decor', 'pooltable']],
    31: [['out', 'leather']], 32: [['house', 'mansion']], 33: [['col', 'gold']], 34: [['decor', 'trophy']], 35: [['title', 'İkon']],
    36: [['perk', 'rent20']], 37: [['col', 'ocean']], 38: [['decor', 'icebath']], 39: [['acc', 'earrings']], 40: [['title', 'Efsane yaşam']],
    41: [['col', 'snow']], 42: [['perk', 'fame']], 43: [['decor', 'armchair']], 44: [['col', 'pearl']], 45: [['title', 'Altın kuşak']],
    46: [['decor', 'jersey']], 47: [['col', 'diamond']], 48: [['decor', 'dining']], 49: [['col', 'royal']], 50: [['title', 'Yaşayan efsane'], ['col', 'legend']],
  };
  const COSM = { out: 1, acc: 1, col: 1, decor: 1 }; // Diamond'a 5 seviye erken açılan kozmetik türleri
  const DIA_EARLY = 5;
  const FAME = [10, 25, 45, 65, 85], FAME_XP = 30;

  const core = { MAXLV, cum, lvOf, actXp, TIER, WEEK_CAP, FIRST, PARTNER, MIS, ALL_BONUS, pickMissions, misHit, hash, R, HOUSES, PERKS, COLS, FAME, FAME_XP, DIA_EARLY };
  if (typeof document === 'undefined' || typeof Game === 'undefined') return core; // node benzetimi

  // =====================================================================
  // oyun içi
  // =====================================================================
  const T2 = (x) => (typeof I18N !== 'undefined' && I18N.t ? I18N.t(x) : x);
  const esc = (x) => (typeof U !== 'undefined' && U.esc ? U.esc(String(x == null ? '' : x)) : String(x == null ? '' : x));
  const fmt = (n) => { try { return Math.round(n).toLocaleString('tr-TR'); } catch (e) { return String(Math.round(n)); } };
  const money = (v) => (typeof U !== 'undefined' && U.money ? U.money(v) : String(Math.round(v)));
  const priceOf = (usd) => { try { return Home3D.priceOf(usd); } catch (e) { return usd; } };
  const ok = () => { try { return !!(Game.state && Game.state.player && Game.state.season); } catch (e) { return false; } };
  const weekKey = () => `${Game.state.season.year}-${Game.state.season.round}`;
  const dia = () => { try { return typeof Diamond !== 'undefined' && !!Diamond.active; } catch (e) { return false; } };
  const life = () => { try { return typeof Life !== 'undefined' ? Life.ensure(Game.p) : {}; } catch (e) { return {}; } };
  const hasGf = () => !!(life() || {}).gf;
  const adultHome = () => { try { const p = Game.p; return p.age >= 18 && !Game.isYouth() && !Game.inStreet(); } catch (e) { return false; } };
  const defOf = (k) => { try { return typeof Places !== 'undefined' && Places.DEFS ? Places.DEFS[k] : null; } catch (e) { return null; } };
  const avail = (k) => { const d = defOf(k); if (!d) return false; try { return !(d.deny && d.deny()); } catch (e) { return false; } };
  const cityKeys = () => { try { return (Places.keys || []).slice(); } catch (e) { return []; } };

  function S() {
    const s = Game.state;
    if (!s.slv || typeof s.slv !== 'object') s.slv = { v: 1, xp: 0 };
    const d = s.slv;
    if (typeof d.xp !== 'number' || !isFinite(d.xp) || d.xp < 0) d.xp = 0;
    if (!d.seen || typeof d.seen !== 'object') d.seen = {};
    if (!d.got || typeof d.got !== 'object') d.got = {};
    if (!d.fame || typeof d.fame !== 'object') d.fame = {};
    if (!d.house || typeof d.house !== 'object') d.house = { cur: null, own: {}, rent: null };
    if (!d.house.own || typeof d.house.own !== 'object') d.house.own = {};
    if (!Array.isArray(d.log)) d.log = [];
    if (typeof d.lv !== 'number') d.lv = lvOf(d.xp);
    return d;
  }
  const level = () => (ok() ? lvOf(S().xp) : 1);
  const perk = (k) => { const L = level(); return Object.keys(R).some((l) => +l <= L && R[l].some((x) => x[0] === 'perk' && x[1] === k)); };

  // bu haftanın kaydı: görevler hafta başında (ilk erişimde) belirlenir
  function W() {
    const d = S(), key = weekKey();
    if (!d.wk || d.wk.w !== key) {
      const p = Game.p;
      const seen = d.seen;
      const ctx = { avail, gf: hasGf(), unseen: cityKeys().some((k) => !seen[k] && avail(k)) };
      const pk = pickMissions(hash(`${p.name || ''}|${p.surname || ''}|${key}`), ctx);
      d.wk = { w: key, xp: 0, n: {}, pl: {}, ms: pk.ids.map((id) => ({ id, p: 0, d: 0 })), bonus: pk.bonus ? 1 : 0, all: 0 };
    }
    const w = d.wk;
    if (!w.n || typeof w.n !== 'object') w.n = {};
    if (!w.pl || typeof w.pl !== 'object') w.pl = {};
    if (!Array.isArray(w.ms)) w.ms = [];
    w.ms = w.ms.filter((m) => m && MIS[m.id]);
    return w;
  }

  // ---------- puan ve seviye ----------
  let saveT = null;
  const lvq = { from: null, to: 0, t: null };
  const saveSoon = () => { clearTimeout(saveT); saveT = setTimeout(() => { try { if (ok()) Game.save(); } catch (e) { /* yok */ } }, 500); };
  function addXp(n, why) {
    n = Math.max(0, Math.round(n || 0));
    if (!n) return 0;
    const d = S(), before = lvOf(d.xp);
    d.xp += n;
    d.log.unshift({ x: n, t: why || '', w: weekKey() });
    if (d.log.length > 12) d.log.length = 12;
    const after = lvOf(d.xp);
    if (after > before) {
      d.lv = after;
      grant();
      // aynı anda birden çok atlama tek pencerede gösterilir
      lvq.from = lvq.from == null ? before : Math.min(lvq.from, before);
      lvq.to = Math.max(lvq.to || 0, after);
      clearTimeout(lvq.t);
      lvq.t = setTimeout(() => { const a = lvq.from, b = lvq.to; lvq.from = null; lvq.to = 0; levelUp(a, b); }, 900);
    }
    return n;
  }
  // seviyeye (Diamond'da kozmetik için +5) göre ödülleri verir; verilmeyenleri bir kez uygular
  function grant() {
    if (!ok()) return [];
    const d = S(), L = lvOf(d.xp), early = dia() ? DIA_EARLY : 0, out = [];
    Object.keys(R).forEach((l) => {
      R[l].forEach((r) => {
        const need = +l - (COSM[r[0]] ? early : 0);
        const id = `${l}:${r[0]}:${r[1]}`;
        if (L < need || d.got[id]) return;
        d.got[id] = 1;
        try {
          if (r[0] === 'out' || r[0] === 'acc') {
            const w = Places.wardrobe(Game.p);
            if (!w.own[r[1]]) { w.own[r[1]] = 1; out.push(r); }
          } else if (r[0] === 'decor') {
            const h3 = Game.state.home3d && typeof Game.state.home3d === 'object' ? Game.state.home3d : (Game.state.home3d = {});
            if (!Array.isArray(h3.furn)) h3.furn = [];
            if (!h3.fid) h3.fid = 1;
            h3.furn.push({ id: h3.fid++, m: r[1] });
            out.push(r);
          } else out.push(r);
        } catch (e) { /* yok */ }
      });
    });
    syncCols();
    if (out.length) saveSoon();
    return out;
  }
  // özel renkler: açılanlar ilgili parçaların renk listesine eklenir (kariyer değişince yeniden hesaplanır)
  const ADDED = [];
  let colSig = '';
  function syncCols() {
    try {
      if (typeof Places === 'undefined' || !Places.OUT || !Places.ACCS) return;
      const want = [];
      if (ok()) {
        const L = level() + (dia() ? DIA_EARLY : 0);
        Object.keys(R).forEach((l) => { if (+l <= L) R[l].forEach((r) => { if (r[0] === 'col' && COLS[r[1]]) want.push(r[1]); }); });
      }
      const sig = want.join(',');
      if (sig === colSig) return;
      colSig = sig;
      ADDED.forEach(([arr, c]) => { const i = arr.lastIndexOf(c); if (i > 0) arr.splice(i, 1); });
      ADDED.length = 0;
      want.forEach((ck) => {
        const [hex, , items] = COLS[ck];
        items.forEach((it) => {
          const arr = Places.OUT[it] ? Places.OUT[it][3] : Places.ACCS[it] ? Places.ACCS[it][2] : null;
          if (!arr || arr.indexOf(hex) >= 0) return;
          arr.push(hex); ADDED.push([arr, hex]);
        });
      });
    } catch (e) { /* yok */ }
  }
  let lastState = null, lastDia = null;
  function sync() {
    if (ok() && dia() !== lastDia) { lastDia = dia(); lastState = null; }
    if (!ok()) { if (colSig) syncCols(); lastState = null; return; }
    if (Game.state !== lastState) { lastState = Game.state; S(); grant(); }
    syncCols();
    fameCheck();
  }
  function fameCheck() {
    const d = S(), f = +(Game.p.fame || 0);
    FAME.forEach((t) => { if (f >= t && !d.fame[t]) { d.fame[t] = 1; addXp(FAME_XP, `Ün ${t}`); } });
  }

  // ---------- 'sf:token': aktivite ----------
  function isPartner(k, a) {
    if (!hasGf()) return false;
    if (a === 'gf') return true;
    const d = defOf(k), act = d && (d.acts || []).find((x) => x.id === a);
    return !!(act && Array.isArray(act.with) && act.with.some((x) => x && x[0] === 'gf'));
  }
  function onToken(e) {
    if (!ok()) return;
    try {
      const det = (e && e.detail) || {};
      const k = String(det.k || ''), a = String(det.a || '');
      sync();
      const d = S(), w = W();
      const city = !!(k && k !== 'home' && defOf(k));
      const first = city && !d.seen[k];
      const partner = city && isPartner(k, a);
      const key = `${k}.${a}`;
      const same = w.n[key] || 0, atPl = k ? (w.pl[k] || 0) : 0;
      let gain = Math.min(actXp(k || 'x', { same, atPl, partner }), Math.max(0, WEEK_CAP - w.xp));
      w.xp += gain;
      w.n[key] = same + 1;
      if (k) w.pl[k] = atPl + 1;
      if (first) { d.seen[k] = 1; gain += FIRST; }
      const why = (defOf(k) && defOf(k).n) || (k === 'home' ? 'Evim' : 'Aktivite');
      addXp(gain, why);
      // görevler
      const ev = { k, a, city, partner, first };
      const cities = Object.keys(w.pl).filter((x) => x !== 'home' && defOf(x)).length;
      let mx = 0, done = [];
      w.ms.forEach((m) => {
        if (m.d) return;
        const M = MIS[m.id];
        if (m.id === 'pl2' || m.id === 'pl3') m.p = Math.min(M.n, cities);
        else if (misHit(m.id, ev)) m.p = Math.min(M.n, (m.p || 0) + 1);
        if (m.p >= M.n) { m.d = 1; const x = Math.round(M.xp * (perk('mis20') ? 1.2 : 1)); mx += x; done.push(m); }
      });
      if (mx) addXp(mx, 'Haftalık görev');
      let tok = false, allX = 0;
      if (!w.all && w.ms.length && w.ms.every((m) => m.d)) {
        w.all = 1;
        allX = addXp(ALL_BONUS, 'Haftalık görevler tamam');
        if (w.bonus) tok = giveToken(w);
      }
      saveSoon();
      showGain(gain + mx + allX, done, tok);
      refreshChip();
    } catch (x) { try { console.error(x); } catch (y) { /* yok */ } }
  }
  // bonus haftasında üç görev: 1 Yıldız Token (Tokens.addBought varsa; haftada ve gerçek günde en fazla 1)
  function giveToken(w) {
    try {
      if (typeof Tokens === 'undefined' || typeof Tokens.addBought !== 'function') return false;
      const day = new Date().toISOString().slice(0, 10);
      let last = ''; try { last = localStorage.getItem('sf_slv_tok') || ''; } catch (e) { last = ''; }
      if (last === day || w.tok) { addXp(10, 'Bonus hafta'); w.tok = 2; return false; }
      Tokens.addBought(1);
      w.tok = 1;
      try { localStorage.setItem('sf_slv_tok', day); } catch (e) { /* yok */ }
      try { if (Tokens.refreshUI) Tokens.refreshUI(); } catch (e) { /* yok */ }
      return true;
    } catch (e) { return false; }
  }

  // ---------- ev kademeleri ----------
  const HBY = {}; HOUSES.forEach((h) => { HBY[h.k] = h; });
  const rentOf = (h) => Math.round(priceOf(h.rent) * (perk('rent20') ? 0.8 : perk('rent10') ? 0.9 : 1));
  const buyOf = (h) => priceOf(h.buy);
  // Evim Emlak'tan alınmış ev (yetişkinken); m2 ile birlikte
  function mallHome() {
    try {
      if (!adultHome() || typeof Mall === 'undefined' || !Mall.homeOf) return null;
      const m = Mall.homeOf();
      return m ? { name: `${m.tn} · ${m.bn}`, m2: (m.spec && m.spec.m2) || 100 } : null;
    } catch (e) { return null; }
  }
  const smallerThanOwn = (h) => { const m = mallHome(); return !!(m && h.m2 <= m.m2); };
  // 3D ev için: seçili kademe (yetişkin, kiralık ya da sahip olunan); yoksa null
  function house() {
    if (!ok() || !adultHome()) return null;
    const hs = S().house, h = HBY[hs.cur];
    if (!h || !(hs.own[h.k] || hs.rent === h.k)) return null;
    return { key: 'sl:' + h.k, name: h.n, m2: h.m2, n: h.g, v: h.v };
  }
  function houseAct(cmd, k) {
    if (!ok()) return;
    const d = S(), hs = d.house, h = HBY[k], p = Game.p, L = level();
    if (cmd === 'out') { hs.cur = null; hs.rent = null; Game.save(); Game.toast(T2(mallHome() ? 'Kendi evine taşındın' : 'Kiralık daireye taşındın'), 'good'); return redraw(); }
    if (!h) return;
    if (!adultHome()) { Game.toast(T2('Ev kademeleri 18 yaşından ve profesyonel sözleşmeden sonra açılır'), 'bad'); return; }
    if (cmd === 'move') {
      if (!hs.own[k]) return;
      hs.cur = k; hs.rent = null; Game.save(); Game.toast(`${T2(h.n)}: ${T2('yeni evine taşındın')}`, 'good'); return redraw();
    }
    if (L < h.lv) { Game.toast(`${T2('Yıldız Hayatı seviyesi gerekli')}: ${h.lv}`, 'bad'); return; }
    if ((cmd === 'rent' || cmd === 'buy') && !hs.own[k] && smallerThanOwn(h)) { Game.toast(T2('Mevcut evin daha geniş'), 'bad'); return; }
    if (cmd === 'rent') {
      if (hs.own[k]) return houseAct('move', k);
      const c = rentOf(h);
      if (p.money < c) { Game.toast(T2('Yeterli paran yok'), 'bad'); return; }
      Game.modal(`<h2>🔑 ${esc(T2(h.n))}</h2><p>${esc(T2('Haftalık kira'))}: <b>${esc(money(c))}</b></p><p class="muted">${esc(T2('Kira her lig haftası hesabından düşer. Paran yetmezse kiralık daireye geri dönersin. İstediğin an çıkabilirsin.'))}</p>`, [
        { t: T2('Vazgeç'), cls: 'btn-ghost' },
        { t: `${T2('Kirala')} · ${money(c)}`, cls: 'btn-big', fn: () => {
          if (p.money < c || level() < h.lv || hs.own[k] || smallerThanOwn(h)) return;
          p.money -= c; hs.rent = k; hs.cur = k;
          ledger(-c, h.n);
          Game.save(); Game.toast(`${T2(h.n)}: ${T2('kiraladın, yeni evin hayırlı olsun!')}`, 'good'); redraw();
        } },
      ]);
      return;
    }
    if (cmd === 'buy') {
      if (hs.own[k]) return;
      const c = buyOf(h);
      if (p.money < c) { Game.toast(T2('Yeterli paran yok'), 'bad'); return; }
      Game.modal(`<h2>🏡 ${esc(T2(h.n))}</h2><p>${esc(T2('Satın alma bedeli'))}: <b>${esc(money(c))}</b></p><p class="muted">${esc(T2('Satın aldığın ev kariyerin boyunca senin olur; kira ödemezsin.'))}</p>`, [
        { t: T2('Vazgeç'), cls: 'btn-ghost' },
        { t: `${T2('Satın al')} · ${money(c)}`, cls: 'btn-big', fn: () => {
          if (p.money < c || hs.own[k] || smallerThanOwn(h)) return;
          p.money -= c; hs.own[k] = 1; hs.cur = k; hs.rent = null;
          ledger(-c, h.n, true);
          try { if (typeof Social !== 'undefined' && Social.post) Social.post('life', `${h.n}: yeni evimin anahtarlarını aldım! 🏡`, 1.2); } catch (e) { /* yok */ }
          Game.save(); Game.toast(`${T2(h.n)}: ${T2('tapun hazır, yeni evin hayırlı olsun!')}`, 'good'); redraw();
        } },
      ]);
    }
  }
  function ledger(v, n, buy) { try { if (typeof StarLife !== 'undefined' && StarLife.ledger) StarLife.ledger(buy ? 'Ev alımı' : 'Kira', v, n); } catch (e) { /* yok */ } }
  // lig haftası: kira, Moral / Ün ayrıcalıkları
  function weekly() {
    if (!ok()) return;
    const d = S(), hs = d.house, p = Game.p;
    if (hs.rent && HBY[hs.rent]) {
      const h = HBY[hs.rent];
      if (!adultHome()) { hs.rent = null; if (!hs.own[hs.cur]) hs.cur = null; }
      else {
        const c = rentOf(h);
        if (p.money >= c) { p.money -= c; ledger(-c, h.n); }
        else {
          hs.rent = null;
          const best = HOUSES.slice().reverse().find((x) => hs.own[x.k]);
          hs.cur = best ? best.k : null;
          try { Game.news(!best && mallHome() ? `🔑 ${h.n}: kirayı ödeyemediğin için kendi evine geri taşındın.` : `🔑 ${h.n}: kirayı ödeyemediğin için ${best ? best.n.toLowerCase() : 'kiralık daire'}ye geri taşındın.`, 'bad'); } catch (e) { /* yok */ }
        }
      }
    }
    if (perk('morale')) { try { Player.addMorale(p, 1); } catch (e) { /* yok */ } }
    if (perk('fame') && !Game.isYouth()) { try { Player.addFame(p, 0.03); } catch (e) { /* yok */ } }
  }

  // ---------- arayüz: YP göstergesi, seviye atlama ----------
  function view3d() { return document.querySelector('.h3 .h3-view'); }
  function showGain(n, done, tok) {
    if (!n && !done.length) return;
    const txt = `+${n} ${T2('YP')}${done.length ? ` · 🎯 ${T2('Görev tamam')}` : ''}${tok ? ` · ⭐ +1 ${T2('token')}` : ''}`;
    const v = view3d();
    if (v) {
      const el = document.createElement('div');
      el.className = 'slv-pop';
      el.textContent = txt;
      v.appendChild(el);
      setTimeout(() => el.remove(), 2600);
    } else if (Game.toast) Game.toast(`⭐ ${T2('Yıldız Hayatı')}: ${txt}`, 'good');
  }
  const RIC = { title: '🏷️', out: '👔', acc: '⌚', col: '🎨', decor: '🛋️', house: '🏡', perk: '✨' };
  function rName(r) {
    try {
      if (r[0] === 'title') return `${T2('Unvan')}: ${T2(r[1])}`;
      if (r[0] === 'out') return `${T2('Kıyafet')}: ${T2(Places.OUT[r[1]][0])}`;
      if (r[0] === 'acc') return `${T2('Aksesuar')}: ${T2(Places.ACCS[r[1]][0])}`;
      if (r[0] === 'col') return `${T2('Özel renk')}: ${T2(COLS[r[1]][1])}`;
      if (r[0] === 'decor') { const f = (Home3D.SHOP || []).find((x) => x.m === r[1]); return `${T2('Ev dekoru')}: ${T2(f ? f.n : r[1])}`; }
      if (r[0] === 'house') return `${T2('Ev kademesi')}: ${T2(HBY[r[1]].n)}`;
      if (r[0] === 'perk') return `${T2('Ayrıcalık')}: ${T2(PERKS[r[1]])}`;
    } catch (e) { /* yok */ }
    return String(r[1]);
  }
  const rHtml = (r) => `<span class="slv-ri">${RIC[r[0]] || '•'}</span><span>${esc(rName(r))}${r[0] === 'col' ? ` <i class="slv-sw" style="background:${COLS[r[1]][0]}"></i>` : ''}</span>`;
  function titleOf(L) { let t = 'Yeni yüz'; Object.keys(R).forEach((l) => { if (+l <= L) R[l].forEach((r) => { if (r[0] === 'title') t = r[1]; }); }); return t; }
  function levelUp(from, to) {
    try {
      const old = document.querySelector('.slv-lvup'); if (old) old.remove();
      const list = [];
      for (let l = from + 1; l <= to; l++) (R[l] || []).forEach((r) => list.push(r));
      const el = document.createElement('div');
      el.className = 'slv-lvup';
      el.innerHTML = `<div class="slv-lvc"><div class="slv-burst">⭐</div><small>${esc(T2('Yıldız Hayatı'))}</small><b>${esc(T2('Seviye'))} ${to}</b><em>${esc(T2(titleOf(to)))}</em>
        <div class="slv-rl">${list.map((r) => `<div>${rHtml(r)}</div>`).join('')}</div>
        <button type="button" class="btn btn-big" data-slvx="1">${esc(T2('Harika!'))}</button><button type="button" class="btn btn-ghost" data-slvx="open">${esc(T2('Yıldız Hayatı'))}</button></div>`;
      document.body.appendChild(el);
      el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-slvx]');
        if (!b && e.target !== el) return;
        el.remove();
        if (b && b.dataset.slvx === 'open') open();
      });
      refreshChip();
    } catch (e) { /* yok */ }
  }

  // ---------- 3D ev / mekân görünümünün sol alt köşesinde küçük rozet (üst çubuk değişmez) ----------
  function chipHtml() {
    const w = W(), dn = w.ms.filter((m) => m.d).length;
    return `⭐ ${T2('Sv')} ${level()} · 🎯 ${dn}/${w.ms.length}`;
  }
  function refreshChip() {
    try { document.querySelectorAll('.slv-chip').forEach((c) => { c.textContent = chipHtml(); }); } catch (e) { /* yok */ }
  }
  function injectChip(root) {
    try {
      if (!ok() || !root || !root.querySelector) return;
      const v = root.querySelector('.h3-view');
      if (!v || v.querySelector('.slv-chip')) return;
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'slv-chip'; b.textContent = chipHtml();
      b.setAttribute('aria-label', T2('Yıldız Hayatı'));
      b.addEventListener('click', (e) => { e.stopPropagation(); modalView(); });
      v.appendChild(b);
    } catch (e) { /* yok */ }
  }
  // 3D içinde: görevler ve seviye özeti (oyun penceresi 3D'nin üstünde açılır)
  function modalView() {
    if (!ok()) return;
    Game.modal(`<div class="slv slv-m" data-emo>${heroHtml()}${missionsHtml()}</div>`, [{ t: T2('Kapat'), cls: 'btn-ghost' }]);
  }

  // ---------- Yıldız Hayatı ekranı (telefon uygulaması) ----------
  let tab = 'mis';
  function heroHtml() {
    const d = S(), L = lvOf(d.xp), a = cum(L), b = cum(Math.min(MAXLV, L + 1)), w = W();
    const pct = L >= MAXLV ? 100 : Math.max(0, Math.min(100, ((d.xp - a) / Math.max(1, b - a)) * 100));
    return `<div class="slv-hero"><div class="slv-lv"><small>${esc(T2('Seviye'))}</small><b>${L}</b></div><div class="slv-hi"><b>${esc(T2(titleOf(L)))}</b>
      <div class="slv-bar"><i style="width:${pct.toFixed(1)}%"></i></div>
      <small>${L >= MAXLV ? esc(T2('En yüksek seviye')) : `${fmt(d.xp - a)} / ${fmt(b - a)} ${esc(T2('YP'))}`} · ${esc(T2('Toplam'))} ${fmt(d.xp)}</small>
      <small>${esc(T2('Bu hafta aktivitelerden'))}: ${fmt(w.xp)}/${WEEK_CAP} ${esc(T2('YP'))}</small></div></div>`;
  }
  function missionsHtml() {
    const w = W(), M = (id) => MIS[id];
    const rows = w.ms.map((m) => `<div class="slv-ms${m.d ? ' done' : ''}"><span class="slv-mi">${m.d ? '✅' : M(m.id).ic}</span><span class="slv-mt"><b>${esc(T2(M(m.id).t))}</b>
      <span class="slv-bar sm"><i style="width:${Math.round(((m.p || 0) / M(m.id).n) * 100)}%"></i></span><small>${m.p || 0}/${M(m.id).n}</small></span><span class="slv-mx">+${Math.round(M(m.id).xp * (perk('mis20') ? 1.2 : 1))} ${esc(T2('YP'))}</span></div>`).join('');
    const bonus = `<div class="slv-all${w.all ? ' done' : ''}">${w.all ? '🏆' : '🎯'} ${esc(T2('Üçünü de tamamla'))}: +${ALL_BONUS} ${esc(T2('YP'))}${w.bonus ? ` · 🎁 ${esc(T2('Bonus hafta'))}: +1 ⭐ ${esc(T2('Yıldız Token'))}${w.tok === 1 ? ' ✓' : ''}` : ''}</div>`;
    return `<div class="slv-sec"><b>${esc(T2('Bu haftanın görevleri'))}</b><small>${esc(T2('Görevler her lig haftası yenilenir'))}</small></div>${rows}${bonus}`;
  }
  function rewardsHtml() {
    const L = level(), early = dia() ? DIA_EARLY : 0, d = S();
    const rows = [];
    for (let l = 1; l <= MAXLV; l++) {
      const rs = R[l] || [];
      const cosEarly = early && l > L && l <= L + early && rs.some((r) => COSM[r[0]]);
      const st = l <= L ? 'got' : cosEarly ? 'dia' : 'lock';
      rows.push(`<div class="slv-rw ${st}${l === L + 1 ? ' next' : ''}"><span class="slv-rlv">${l}</span><span class="slv-rr">${rs.map((r) => `<span>${rHtml(r)}${st === 'dia' && COSM[r[0]] && d.got[`${l}:${r[0]}:${r[1]}`] ? ' <i class="slv-dia">💎</i>' : ''}</span>`).join('')}</span><span class="slv-rs">${st === 'got' ? '✓' : st === 'dia' ? '💎' : '🔒'}</span></div>`);
    }
    const dnote = dia() ? `<p class="slv-note">💎 ${esc(T2('Diamond: kıyafet, renk ve dekor ödülleri 5 seviye erken açılır. Unvanlar, ev kademeleri ve ayrıcalıklar herkes gibi seviyeyle gelir.'))}</p>` : '';
    return `${dnote}<div class="slv-rws">${rows.join('')}</div>`;
  }
  function houseHtml() {
    const hs = S().house, L = level(), p = Game.p, adult = adultHome(), cur = house();
    const base = (() => { try { return Home3D.homeInfo(); } catch (e) { return null; } })();
    const card = (ic, n, m2, sub, right, on) => `<div class="slv-hs${on ? ' on' : ''}"><span class="slv-hic">${ic}</span><span class="slv-hn"><b>${esc(T2(n))}</b><small>${m2} m²${sub ? ' · ' + sub : ''}</small></span><span class="slv-hb">${right}</span></div>`;
    const btn = (cmd, k, t, dis) => `<button type="button" class="slv-hbtn${cmd === 'buy' ? ' gold' : ''}" data-slv="h:${cmd}:${k}"${dis ? ' disabled' : ''}>${t}</button>`;
    const out = [];
    out.push(card('🧸', 'Çocukluk odası', 14, esc(T2('gençlikte')), adult ? '✓' : `<small class="slv-cur">${esc(T2('Şu an'))}</small>`, !adult));
    const flatOn = adult && !hs.cur, mh = mallHome();
    if (mh) out.push(`<div class="slv-hs${flatOn ? ' on' : ''}"><span class="slv-hic">🏠</span><span class="slv-hn"><b>${esc(mh.name)}</b><small>${mh.m2} m² · ${esc(T2('senin'))} · ${esc(T2('Evim Emlak'))}</small></span><span class="slv-hb">${flatOn ? `<small class="slv-cur">${esc(T2('Şu an'))}</small>` : btn('out', 'x', esc(T2('Taşın')))}</span></div>`);
    else out.push(card('🏢', 'Kiralık daire', 55, esc(T2('ücretsiz')), flatOn ? `<small class="slv-cur">${esc(T2('Şu an'))}</small>` : adult && hs.cur ? btn('out', 'x', esc(T2('Taşın'))) : '🔒', flatOn));
    HOUSES.forEach((h) => {
      const own = !!hs.own[h.k], rent = hs.rent === h.k, on = hs.cur === h.k && (own || rent);
      let right;
      if (on) right = `<small class="slv-cur">${esc(T2(rent ? 'Kiradasın' : 'Şu an'))}</small>`;
      else if (!adult) right = '🔒';
      else if (own) right = btn('move', h.k, esc(T2('Taşın')));
      else if (mh && h.m2 <= mh.m2) right = `<small class="slv-lk">${esc(T2('Mevcut evin daha geniş'))}</small>`;
      else if (L < h.lv) right = `<small class="slv-lk">🔒 ${esc(T2('Sv'))} ${h.lv}</small>`;
      else right = `${btn('rent', h.k, `${esc(T2('Kirala'))}<small>${esc(money(rentOf(h)))}/${esc(T2('hf'))}</small>`, p.money < rentOf(h))}${btn('buy', h.k, `${esc(T2('Satın al'))}<small>${esc(money(buyOf(h)))}</small>`, p.money < buyOf(h))}`;
      const sub = own ? esc(T2('senin')) : rent ? `${esc(money(rentOf(h)))}/${esc(T2('hf'))}` : `${esc(T2('Sv'))} ${h.lv}`;
      out.push(card(h.k === 'res' ? '🏙️' : h.k === 'villa' ? '🏡' : '🏰', h.n, h.m2, sub, right, on));
    });
    const mallNote = base && !base.kid && cur && base.key !== cur.key ? `<p class="slv-note">🏠 ${esc(T2('Evim Emlak’tan aldığın daha büyük ev 3D evinde kullanılıyor'))}: ${esc(base.name)}</p>` : '';
    return `<div class="slv-sec"><b>${esc(T2('Evin'))}: ${esc(base ? base.name : '')}</b><small>${esc(T2('Bakiye'))}: ${esc(money(p.money))}</small></div>${mallNote}${out.join('')}
      <p class="slv-note">${esc(T2('Büyük ev daha geniş odalar, daha çok konfor ve yeni odalar (mutfak, banyo, spor ve çalışma odası) demektir. Kira her lig haftası ödenir.'))}</p>
      <button type="button" class="slv-open3d" data-slv="home3d">🏠 ${esc(T2('Evini aç'))}</button>`;
  }
  function infoHtml() {
    return `<div class="slv-how"><b>${esc(T2('Nasıl YP kazanırım?'))}</b><ul>
      <li>${esc(T2('Haritadaki mekânlarda ve evinde yaptığın her aktivite (lüks mekânlar daha çok verir)'))}</li>
      <li>${esc(T2('Bir mekânı ilk kez keşfetmek'))}: +${FIRST}</li>
      <li>${esc(T2('Haftalık şehir görevleri'))}</li>
      <li>${esc(T2('Ün eşikleri'))} (${FAME.join(', ')})</li></ul>
      <small>${esc(T2('Aynı aktiviteyi aynı hafta tekrarlamak daha az puan verir ve aktivitelerden haftada en fazla'))} ${WEEK_CAP} ${esc(T2('YP'))} ${esc(T2('kazanılır. Yıldız Hayatı yavaş ilerler: 50. seviye uzun bir kariyerin ödülüdür.'))}</small></div>`;
  }
  function view() {
    sync();
    const tabs = [['mis', 'Görevler'], ['rw', 'Ödüller'], ['home', 'Ev'], ['how', 'Bilgi']];
    const body = tab === 'rw' ? rewardsHtml() : tab === 'home' ? houseHtml() : tab === 'how' ? infoHtml() : missionsHtml();
    const top = typeof Phone !== 'undefined' && Phone.ui && Phone.ui.top ? Phone.ui.top(esc(T2('Yıldız Hayatı'))) : '';
    return `<div class="ph-appv slv" data-emo>${top}<div class="ph-body">${heroHtml()}
      <div class="slv-tabs">${tabs.map(([k, n]) => `<button type="button" class="${tab === k ? 'on' : ''}" data-slv="tab:${k}">${esc(T2(n))}</button>`).join('')}</div>
      <div class="slv-body">${body}</div></div></div>`;
  }
  function redraw() { try { if (typeof Phone !== 'undefined' && Phone.open && Phone.app === 'slv') Phone.render(); } catch (e) { /* yok */ } refreshChip(); }
  function open(t) {
    if (!ok() || typeof Phone === 'undefined' || !Phone.show) return;
    if (t) tab = t;
    try { if (typeof Places !== 'undefined' && Places.isOpen && Places.isOpen()) Places.close(); } catch (e) { /* yok */ }
    try { if (typeof Home3D !== 'undefined' && Home3D.isOpen && Home3D.isOpen()) Home3D.close(); } catch (e) { /* yok */ }
    setTimeout(() => { try { Phone.show('slv'); } catch (e) { /* yok */ } }, 60);
  }
  // telefon ana ekranında küçük kart
  function homeCard() {
    try {
      if (!Phone.open || Phone.app || !Phone.el || !ok()) return;
      const h = Phone.el.querySelector('.ph-home'), apps = h && h.querySelector('.ph-apps');
      if (!h || !apps || h.querySelector('.slv-pc')) return;
      const d = S(), L = lvOf(d.xp), a = cum(L), b = cum(Math.min(MAXLV, L + 1)), w = W(), dn = w.ms.filter((m) => m.d).length;
      const pct = L >= MAXLV ? 100 : Math.max(0, Math.min(100, ((d.xp - a) / Math.max(1, b - a)) * 100));
      const el = document.createElement('button');
      el.type = 'button'; el.className = 'slv-pc'; el.setAttribute('data-emo', '');
      el.innerHTML = `<span class="slv-pcl"><b>${L}</b></span><span class="slv-pcm"><span class="ph-lbl">${esc(T2('Yıldız Hayatı'))}</span><span class="slv-pct">${esc(T2(titleOf(L)))}</span><span class="slv-bar sm"><i style="width:${pct.toFixed(1)}%"></i></span></span><span class="slv-pcr">🎯 ${dn}/${w.ms.length}<small>${esc(T2('görev'))}</small></span>`;
      el.onclick = () => { Phone.app = 'slv'; Phone.sub = null; Phone.render(); };
      apps.parentNode.insertBefore(el, apps);
      try { if (typeof UI !== 'undefined' && UI.strip) UI.strip(el); } catch (e) { /* yok */ }
    } catch (e) { /* yok */ }
  }

  // ---------- kurulum ----------
  function install() {
    document.addEventListener('sf:token', onToken);
    // kariyer değişince ödülleri / renkleri eşitle (ucuz: yalnız durum değişince iş yapar)
    document.addEventListener('click', () => { try { sync(); } catch (e) { /* yok */ } }, true);
    document.addEventListener('click', (e) => {
      const b = e.target && e.target.closest && e.target.closest('[data-slv]');
      if (!b) return;
      const [c, x, y] = String(b.dataset.slv).split(':');
      if (c === 'tab') { tab = x; return redraw(); }
      if (c === 'h') return houseAct(x, y);
      if (c === 'home3d') { try { if (Phone.close) Phone.close(); } catch (er) { /* yok */ } setTimeout(() => { try { Home3D.open({ from: 'phone' }); } catch (er) { /* yok */ } }, 60); }
    });
    // 3D ev / mekân açılınca üst çubuğa rozet
    try {
      const mo = new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { if (n.nodeType === 1 && n.classList && n.classList.contains('h3')) injectChip(n); })));
      mo.observe(document.body, { childList: true });
    } catch (e) { /* yok */ }
    if (typeof Phone !== 'undefined') {
      Phone.ext = Phone.ext || [];
      Phone.views = Phone.views || {};
      const ic = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l2.5 5.2 5.7.8-4.1 4 1 5.7L12 16l-5.1 2.7 1-5.7-4.1-4 5.7-.8z"/><path d="M12 20.5v1"/></svg>';
      Phone.ext.push({ k: 'slv', n: 'Yıldız Hayatı', bg: 'linear-gradient(140deg,#ffd76a,#ff8a3d 55%,#c2416b)', ic, on: () => ok(), badge: () => { try { const w = W(); return w.ms.filter((m) => !m.d).length; } catch (e) { return 0; } } });
      Phone.views.slv = view;
      const r0 = Phone.render;
      if (typeof r0 === 'function') Phone.render = function () { const out = r0.apply(this, arguments); homeCard(); return out; };
    }
    // lig haftası: kira ve ayrıcalıklar (milli maç / kupa araları sayılmaz)
    const aw = Game.advanceWeek;
    if (typeof aw === 'function') {
      Game.advanceWeek = function (intl) {
        try { if (!intl) weekly(); } catch (e) { console.error(e); }
        return aw.apply(this, arguments);
      };
    }
    const css = document.createElement('style');
    css.id = 'slvcss';
    css.textContent = [
      '.slv .ph-body{padding-top:8px}',
      '.slv-hero{display:flex;gap:12px;align-items:center;background:linear-gradient(135deg,rgba(255,207,63,.16),rgba(194,65,107,.16));border:1px solid rgba(255,207,63,.3);border-radius:16px;padding:12px}',
      '.slv-lv{flex:none;width:58px;height:58px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#ffe9a3,#ffcf3f 45%,#c98a06);color:#1b1400;display:flex;flex-direction:column;align-items:center;justify-content:center;box-shadow:0 4px 14px rgba(255,207,63,.35)}',
      '.slv-lv small{font-size:9px;font-weight:800;text-transform:uppercase;letter-spacing:.5px;line-height:1}.slv-lv b{font-size:24px;line-height:1}',
      '.slv-hi{flex:1;min-width:0;display:flex;flex-direction:column;gap:4px}.slv-hi>b{font-size:16px;color:#ffd76a;overflow-wrap:anywhere}.slv-hi small{font-size:11.5px;opacity:.8}',
      '.slv-bar{display:block;height:8px;border-radius:4px;background:rgba(255,255,255,.12);overflow:hidden}.slv-bar i{display:block;height:100%;border-radius:4px;background:linear-gradient(90deg,#ffcf3f,#ff8a3d)}.slv-bar.sm{height:5px}',
      '.slv-tabs{display:flex;gap:4px;background:rgba(255,255,255,.06);border-radius:12px;padding:3px;margin:10px 0}',
      '.slv-tabs button{flex:1;min-width:0;background:transparent;border:0;color:rgba(255,255,255,.78);border-radius:9px;padding:8px 4px;font-weight:700;font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.slv-tabs button.on{background:#ffcf3f;color:#1b1400}',
      '.slv-sec{display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin:10px 0 6px;flex-wrap:wrap}.slv-sec b{font-size:14px}.slv-sec small{font-size:11.5px;opacity:.7}',
      '.slv-ms{display:flex;align-items:center;gap:10px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.08);border-radius:12px;padding:9px 10px;margin-bottom:7px}.slv-ms.done{border-color:rgba(61,220,132,.45);background:rgba(61,220,132,.08)}',
      '.slv-mi{flex:none;font-size:20px;width:26px;text-align:center}.slv-mt{flex:1;min-width:0;display:flex;flex-direction:column;gap:4px}.slv-mt b{font-size:12.5px;line-height:1.25;overflow-wrap:anywhere}.slv-mt small{font-size:11px;opacity:.7}',
      '.slv-mx{flex:none;font-weight:800;color:#ffd76a;font-size:12px;white-space:nowrap}',
      '.slv-all{font-size:12px;background:rgba(255,207,63,.1);border:1px dashed rgba(255,207,63,.45);border-radius:10px;padding:8px 10px;color:#ffd76a;font-weight:700}.slv-all.done{border-style:solid;border-color:rgba(61,220,132,.5);color:#7fe0a5}',
      '.slv-rws{display:flex;flex-direction:column;gap:5px}.slv-rw{display:flex;align-items:center;gap:9px;background:rgba(255,255,255,.04);border-radius:10px;padding:7px 9px;font-size:12px}',
      '.slv-rw.lock{opacity:.55}.slv-rw.got{background:rgba(61,220,132,.07)}.slv-rw.next{opacity:1;outline:1.5px solid rgba(255,207,63,.6)}.slv-rw.dia{background:rgba(120,190,255,.1)}',
      '.slv-rlv{flex:none;width:28px;height:28px;border-radius:50%;display:grid;place-items:center;background:rgba(255,255,255,.1);font-weight:800;font-size:12px}.slv-rw.got .slv-rlv{background:#ffcf3f;color:#1b1400}',
      '.slv-rr{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}.slv-rr>span{display:flex;gap:5px;align-items:center;overflow-wrap:anywhere}.slv-rs{flex:none;font-size:13px}',
      '.slv-ri{flex:none}.slv-sw{display:inline-block;width:12px;height:12px;border-radius:50%;border:1px solid rgba(255,255,255,.5);vertical-align:middle}',
      '.slv-hs{display:flex;align-items:center;gap:10px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.08);border-radius:12px;padding:9px 10px;margin-bottom:7px}.slv-hs.on{border-color:#ffcf3f;background:rgba(255,207,63,.1)}',
      '.slv-hic{flex:none;font-size:24px}.slv-hn{flex:1;min-width:0;display:flex;flex-direction:column}.slv-hn b{font-size:13px}.slv-hn small{font-size:11px;opacity:.72}',
      '.slv-hb{flex:none;display:flex;flex-direction:column;gap:5px;align-items:stretch;max-width:46%}.slv-hbtn{font-family:inherit;font-size:12px;font-weight:700;line-height:1.15;padding:6px 10px;border-radius:9px;border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.07);color:#fff;display:flex;flex-direction:column;align-items:center;cursor:pointer;min-width:86px}.slv-hbtn small{font-size:10.5px;opacity:.85;font-weight:600}.slv-hbtn.gold{background:#ffcf3f;border-color:#ffcf3f;color:#1b1400}.slv-hbtn:disabled{opacity:.4;cursor:default}',
      '.slv-cur{color:#ffd76a;font-weight:800;font-size:11.5px}.slv-lk{font-size:11.5px;opacity:.8;white-space:nowrap}',
      '.slv-note{font-size:11.5px;opacity:.78;margin:6px 0}.slv-open3d{width:100%;margin-top:4px;font-family:inherit;font-size:14px;font-weight:800;padding:12px;border-radius:12px;border:0;background:linear-gradient(135deg,#ffb347,#e0663a);color:#fff;cursor:pointer}',
      '.slv-how{background:rgba(255,255,255,.05);border-radius:12px;padding:10px 12px;font-size:12.5px}.slv-how ul{margin:6px 0;padding-left:18px}.slv-how li{margin:3px 0}.slv-how small{opacity:.75;font-size:11.5px}',
      '.slv-pc{display:flex;align-items:center;gap:10px;width:100%;border-radius:20px;padding:9px 12px;background:rgba(10,16,36,.55);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);border:1px solid rgba(255,207,63,.28);color:#fff;font:inherit;text-align:left;cursor:pointer}',
      '.slv-pcl{flex:none;width:38px;height:38px;border-radius:50%;display:grid;place-items:center;background:radial-gradient(circle at 35% 30%,#ffe9a3,#ffcf3f 45%,#c98a06);color:#1b1400;font-size:17px}',
      '.slv-pcm{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px}.slv-pct{font-weight:700;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.slv-pcr{flex:none;display:flex;flex-direction:column;align-items:flex-end;font-weight:800;font-size:13px}.slv-pcr small{font-size:10.5px;opacity:.7;font-weight:600}',
      '.slv-chip{position:absolute;left:10px;bottom:10px;z-index:2;font-family:inherit;font-size:12px;font-weight:700;line-height:1;background:rgba(10,14,30,.78);color:#ffd76a;border:1px solid rgba(255,207,63,.35);border-radius:999px;padding:8px 11px;white-space:nowrap;cursor:pointer}',
      '.pl3.p3-focus .slv-chip{display:none}',
      '.slv-pop{position:absolute;left:50%;bottom:74px;transform:translateX(-50%);z-index:6;background:linear-gradient(135deg,#ffcf3f,#ff8a3d);color:#1b1400;font-weight:800;font-size:13px;padding:7px 14px;border-radius:999px;box-shadow:0 6px 18px rgba(0,0,0,.35);white-space:nowrap;pointer-events:none;animation:slvpop 2.6s ease forwards}',
      '@keyframes slvpop{0%{opacity:0;transform:translate(-50%,10px)}12%{opacity:1;transform:translate(-50%,0)}80%{opacity:1}100%{opacity:0;transform:translate(-50%,-14px)}}',
      '.slv-lvup{position:fixed;inset:0;z-index:9700;display:grid;place-items:center;background:rgba(6,9,20,.72);padding:16px;animation:slvfade .25s ease}',
      '@keyframes slvfade{from{opacity:0}to{opacity:1}}',
      '.slv-lvc{width:100%;max-width:340px;max-height:88vh;overflow-y:auto;background:linear-gradient(180deg,#1d2448,#121732);border:1px solid rgba(255,207,63,.45);border-radius:20px;padding:18px 16px;display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center;color:#fff;box-shadow:0 18px 50px rgba(0,0,0,.5)}',
      '.slv-burst{font-size:44px;animation:slvspin 1.2s ease}.slv-lvc>small{font-size:11px;letter-spacing:1px;text-transform:uppercase;color:#ffcf3f;font-weight:800}.slv-lvc>b{font-size:28px}.slv-lvc>em{font-style:normal;color:#ffd76a;font-weight:700}',
      '@keyframes slvspin{from{transform:scale(.3) rotate(-90deg)}to{transform:scale(1) rotate(0)}}',
      '.slv-rl{width:100%;display:flex;flex-direction:column;gap:5px;margin:6px 0}.slv-rl>div{display:flex;gap:8px;align-items:center;background:rgba(255,255,255,.06);border-radius:10px;padding:7px 9px;font-size:12.5px;text-align:left}',
      '.slv-lvc .btn{width:100%}',
      '.slv-m .slv-hero{margin-bottom:6px}',
    ].join('');
    document.head.appendChild(css);
  }
  install();

  return Object.assign(core, {
    level, xp: () => (ok() ? S().xp : 0), state: () => (ok() ? S() : null), week: () => (ok() ? W() : null),
    house, houseAct, rentOf, buyOf, weekly, sync, open, view, grant, titleOf, perk, addXp,
  });
})();
if (typeof module !== 'undefined' && module.exports) module.exports = StarLv;
