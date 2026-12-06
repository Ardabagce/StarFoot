// 3D mekânlar (ikinci paket): Konser salonu, TV ve podcast stüdyosu, Fotoğraf stüdyosu, Çocuk hastanesi, Golf kulübü, Yat kulübü, Mahalle sahası.
// js/places.js'ten sonra yüklenir; tanımlar Places.addDefs ile, modeller js/places-models-b.js (PlaceModels.extend, 'b_' önekli) ile eklenir.
// Her aktivite (open/ui olmayan) motor tarafından 1 Yıldız Token harcatır; burada token mantığı yoktur.
(() => {
  if (typeof Places === 'undefined' || !Places.addDefs || !Places.util) return;
  const { T2, life, gf, pro, adult } = Places.util;
  const fame = () => (Game.p.fame || 0);
  const addFame = (r, v) => { try { Player.addFame(Game.p, v); } catch (e) { /* yok */ } r.push(`${T2('Ün')} +${v}`); };
  const fans = (r, v) => { Player.addRel(Game.p, 'fans', v); r.push(`${T2('Taraftar')} +${v}`); };
  const energy = (r, v) => { Player.addEnergy(Game.p, v); r.push(`${T2('Enerji')} ${v > 0 ? '+' : ''}${v}`); };
  const love = (r, v) => { const g = gf(); if (!g) return; g.rel = Math.min(100, (g.rel || 0) + v); r.push(`${T2('İlişki')} +${v}`); };
  const post = (kind, txt, boost) => { try { if (typeof Social !== 'undefined' && Social.post) Social.post(kind, T2(txt), boost); } catch (e) { /* yok */ } };
  const pickOne = (a) => a[Math.floor(Math.random() * a.length) % a.length];
  // kazanç: en az sabit bir tutar (yerel para birimine yuvarlanır), profesyonelde haftalık gelirin küçük bir kısmı
  function earn(usd, wk) {
    let g = usd; try { g = Home3D.priceOf(usd); } catch (e) { /* yok */ }
    try { g = Math.max(g, Math.round(Game.weeklyIncome() * wk)); } catch (e) { /* yok */ }
    return g;
  }
  const money = (v) => (typeof U !== 'undefined' && U.money ? U.money(v) : String(v));
  // yat partisi riski (gece kulübündekiyle aynı mantık, kendi haber metniyle)
  function partyRisk(r, ch) {
    const p = Game.p, L = life();
    try { L.nights = (L.nights || 0) + 1; } catch (e) { /* yok */ }
    if (Math.random() >= ch) return;
    try { if (typeof Game.news === 'function') Game.news(`${T2('Magazin')}: ${Player.fullName(p)} ${T2('yat partisinde görüntülendi.')}`, 'world'); } catch (e) { /* yok */ }
    if (pro()) { Player.addRel(p, 'coach', -3); r.push(`${T2('Hoca')} -3`); }
    r.push(T2('Magazine düştün'));
  }
  const noClub = () => { try { return Game.inStreet() ? 'Önce bir kulübe katılmalısın' : null; } catch (e) { return null; } };

  const DEFS = {
    concert: {
      // konser salonu: zemin seviyesinde sahne (LED duvar nabız gibi atar), bariyer, bar, hatıra standı, perdeli kulis
      k: 'concert', mk: 'concert', n: 'Konser salonu', sub: 'Canlı müzik gecesi', W: 16, D: 12, neon: true, spawn: [8, 11],
      floor: ['tile', '#17131d', 'rgba(255,255,255,.05)'], wall: '#1c1826', wain: '#2b1f3d', win: [],
      zones: [{ x: 13, y: 0, w: 3, d: 5, floor: ['carpet', '#3a2232'] }],
      items: [
        { id: 'floor', m: 'b_stage', x: 4, y: 0 }, { id: 'spk1', m: 'speakers', x: 3, y: 0 }, { id: 'spk2', m: 'speakers', x: 12, y: 0 },
        { id: 'truss', m: 'truss', x: 0, y: 0 }, { id: 'barrier', m: 'b_barrier', x: 5, y: 3 },
        { id: 'bar', m: 'clubbar', x: 1, y: 6, r: 1 }, { id: 'merch', m: 'b_merch', x: 0, y: 10, r: 1 },
        { id: 'curtain', m: 'b_curtain', x: 13, y: 0 }, { id: 'cooler', m: 'watercooler', x: 14, y: 0 }, { id: 'mirror', m: 'b_makeup', x: 15, y: 0 },
        { id: 'table', m: 'glasstable', x: 14, y: 2 }, { id: 'sofa', m: 'leathersofa', x: 15, y: 2, r: 3, col: '#5a1a3a' },
        { id: 'plant', m: 'plant2', x: 15, y: 11 },
      ],
      npcs: [
        { id: 'singer', seed: 1101, female: true, look: { skin: '#c68b5e', hair: '#1d140e', style: 'long' }, opts: { outfit: 'dress', shirt: '#d63a8a' }, x: 8, y: 2, face: 0, pose: 'cheer' },
        { id: 'guard', seed: 1102, opts: { outfit: 'shirt', shirt: '#15161a', pants: '#15161a' }, x: 12, y: 5, face: -Math.PI * 0.75, pose: 'idle' },
        { id: 'seller', seed: 1103, female: true, opts: { outfit: 'casual', shirt: '#ff3fa4' }, x: 0, y: 10, face: Math.PI / 2, pose: 'idle' },
        { id: 'gtr', seed: 1104, opts: { outfit: 'casual', shirt: '#1d1f24' }, x: 6, y: 1, face: 0.3, pose: 'play' },
        { id: 'bass', seed: 1105, opts: { wear: { o: 'leather', c: '#1c1a1a' } }, x: 10, y: 1, face: -0.3, pose: 'play' },
        { id: 'drum', seed: 1106, opts: { outfit: 'casual', shirt: '#b02a38' }, on: 'floor', seat: 0, pose: 'sit' },
        { id: 'bt', seed: 1107, opts: { outfit: 'waiter' }, x: 0, y: 7, face: Math.PI / 2, pose: 'idle' },
        { id: 'a1', seed: 1108, female: true, opts: { outfit: 'dress', shirt: '#3fa9ff' }, x: 6, y: 5, face: Math.PI * 0.95, pose: 'dance' },
        { id: 'a2', seed: 1109, opts: { outfit: 'casual', shirt: '#f2d24b' }, x: 9, y: 5, face: Math.PI * 1.05, pose: 'cheer' },
        { id: 'a3', seed: 1110, opts: { wear: { o: 'hoodie', c: '#6a1a24' } }, x: 11, y: 6, face: Math.PI * 1.1, pose: 'cheer' },
        { id: 'a4', seed: 1111, female: true, opts: { outfit: 'casual', shirt: '#9b6bff' }, x: 5, y: 7, face: Math.PI * 0.9, pose: 'dance' },
        { id: 'a5', seed: 1112, opts: { outfit: 'casual', shirt: '#2fae6b' }, x: 10, y: 8, face: Math.PI * 1.15, pose: 'dance' },
        { id: 'a6', seed: 1113, female: true, opts: { wear: { o: 'denimjk', c: '#3f6496' } }, x: 6, y: 9, face: Math.PI * 0.85, pose: 'cheer' },
      ],
      acts: [
        { id: 'watch', t: 'Konseri izle', ic: '🎤', at: [8, 5], face: Math.PI, pose: 'cheer', usd: 60, wk: 0.01, d: () => 'Moral +5 · Enerji -3',
          run: (r) => { r.mo(5); energy(r, -3); } },
        { id: 'gf', t: 'Sevgilinle konserde dans et', ic: '💞', at: [7, 6], face: Math.PI, pose: 'dance', ok: () => !!gf(), usd: 120, wk: 0.02, d: () => 'İlişki +4 · Moral +3',
          run: (r) => { love(r, 4); r.mo(3); } },
        { id: 'backstage', t: 'Kulise geç', ic: '🎸', at: 'sofa', seat: 0, pose: 'sittalk', with: [['singer', 1]], ok: () => pro() && fame() >= 10, d: () => 'Ün +0.4 · Moral +3 · Paylaşım',
          run: (r) => { addFame(r, 0.4); r.mo(3); post('daily', pickOne(['Konser sonrası kuliste güzel bir sohbet.', 'Sahne arkasında harika bir gece!', 'Müziğin enerjisi bambaşka.']), 1.4); } },
        { id: 'merch', t: 'Konser hatırası al', ic: '👕', at: 'merch', pose: 'talk', usd: 35, wk: 0.003, d: () => 'Moral +2', run: (r) => { r.mo(2); } },
      ],
    },
    studio: {
      // TV ve podcast stüdyosu: talk show dekoru, kameralar, ışıklar; sağda podcast odası, makyaj masası, reji
      k: 'studio', mk: 'studio', n: 'TV ve podcast stüdyosu', sub: 'Röportaj ve yayın', W: 14, D: 10, spawn: [12, 9],
      deny: noClub,
      floor: ['tile', '#2c303a', 'rgba(255,255,255,.05)'], wall: '#3a4054', wain: '#232838', win: [],
      zones: [{ x: 8, y: 0, w: 6, d: 5, floor: ['carpet', '#4a4256'] }],
      items: [
        { id: 'tvfloor', m: 'b_tvfloor', x: 0, y: 1, walk: true }, { id: 'tvwall', m: 'b_tvwall', x: 0, y: 0 },
        { id: 'desk', m: 'b_tvdesk', x: 1, y: 2 }, { id: 'guest', m: 'parm', x: 4, y: 2, r: 3, col: '#2e4f7a' },
        { id: 'cam1', m: 'b_camera', x: 2, y: 6, r: 2 }, { id: 'cam2', m: 'b_camera', x: 5, y: 5, r: 2 },
        { id: 'sb1', m: 'b_softbox', x: 0, y: 5, r: 2 }, { id: 'sb2', m: 'b_softbox', x: 6, y: 1, r: 3 },
        { id: 'makeup', m: 'b_makeup', x: 7, y: 0 }, { id: 'plantA', m: 'plant2', x: 8, y: 0 },
        { id: 'acoustic', m: 'b_acoustic', x: 10, y: 0 }, { id: 'pod', m: 'b_podtable', x: 10, y: 2 }, { id: 'plantB', m: 'plant2', x: 13, y: 0 },
        { id: 'ctrl', m: 'b_control', x: 10, y: 7, r: 2 }, { id: 'cooler', m: 'watercooler', x: 13, y: 5 },
        { id: 'sofa', m: 'leathersofa', x: 0, y: 8, r: 1 }, { id: 'gt', m: 'glasstable', x: 1, y: 8 },
      ],
      npcs: [
        { id: 'host', seed: 1201, look: { skin: '#e0ac7e', hair: '#3a2414', style: 'side' }, opts: { wear: { o: 'suit', c: '#1f2a44' } }, on: 'desk', seat: 0, pose: 'sittalk' },
        { id: 'podh', seed: 1202, look: { skin: '#9a6440', hair: '#1d140e', style: 'curltop', beard: 'short' }, opts: { wear: { o: 'hoodie', c: '#5a5f6b' }, acc: { glasses: '#1c1c22' } }, on: 'pod', seat: 1, pose: 'sittalk' },
        { id: 'mua', seed: 1203, female: true, opts: { outfit: 'shirt', shirt: '#1d1f24', pants: '#1d1f24' }, x: 6, y: 0, face: Math.PI * 0.6, pose: 'idle' },
        { id: 'op1', seed: 1204, opts: { outfit: 'casual', shirt: '#2b2e36' }, x: 2, y: 7, face: Math.PI, pose: 'watch' },
        { id: 'prod', seed: 1205, female: true, opts: { outfit: 'shirt', shirt: '#7a2e4a', glasses: true }, on: 'ctrl', seat: 0, pose: 'sit' },
        { id: 'g2', seed: 1206, opts: { wear: { o: 'blazer', c: '#7a2e2e' } }, on: 'sofa', seat: 0, pose: 'sit' },
      ],
      acts: [
        { id: 'tv', t: 'Televizyon programına konuk ol', ic: '📺', at: 'guest', seat: 0, pose: 'sittalk', ok: pro, d: () => 'Ün +0.5 · Taraftar +2 · Moral +2',
          run: (r) => { addFame(r, 0.5); fans(r, 2); r.mo(2); } },
        { id: 'pod', t: 'Podcast kaydı', ic: '🎙️', at: 'pod', seat: 0, pose: 'sittalk', ok: () => pro() || fame() >= 10, d: () => 'Ün +0.3 · Moral +3 · Paylaşım',
          run: (r) => { addFame(r, 0.3); r.mo(3); post('daily', pickOne(['Yeni podcast bölümü yayında!', 'Kariyerimi ve hedeflerimi konuştuk.', 'Keyifli bir sohbetti, mutlaka dinleyin.']), 1.2); } },
        { id: 'makeup', t: 'Makyaj ve hazırlık', ic: '💄', at: 'makeup', seat: 0, pose: 'sit', usd: 20, wk: 0.002, d: () => 'Moral +2 · Enerji +2', run: (r) => { r.mo(2); r.en(2); } },
        { id: 'tour', t: 'Stüdyoyu gez', ic: '🎬', at: [7, 4], face: -Math.PI * 0.75, pose: 'idle', d: () => 'Moral +2', run: (r) => { r.mo(2); } },
      ],
    },
    photo: {
      // fotoğraf stüdyosu: kâğıt fon ve ışıklar, tripodlu makine, gardırop köşesi, baskı duvarı, bekleme koltuğu
      k: 'photo', mk: 'photo', n: 'Fotoğraf stüdyosu', sub: 'Çekim günü', W: 12, D: 9, spawn: [9, 8],
      floor: ['tile', '#cfcac2', 'rgba(0,0,0,.06)'], wall: '#ecebe8', wain: '#3a3a3e', win: [['z', 7.3, 1.2]],
      items: [
        { id: 'bd', m: 'b_backdrop', x: 1, y: 0, col: '#8e959e' }, { id: 'sweep', m: 'b_sweep', x: 1, y: 1, walk: true, col: '#8e959e' },
        { id: 'sb1', m: 'b_softbox', x: 0, y: 2, r: 1 }, { id: 'sb2', m: 'b_softbox', x: 5, y: 2, r: 3 }, { id: 'sb3', m: 'b_softbox', x: 4, y: 0 },
        { id: 'cam', m: 'b_camera', x: 2, y: 5, r: 2, kind: 'photo' },
        { id: 'prints', m: 'b_prints', x: 0, y: 3, r: 1 }, { id: 'sofa', m: 'leathersofa', x: 0, y: 6, r: 1, col: '#3a3a3e' }, { id: 'gt', m: 'glasstable', x: 1, y: 6 },
        { id: 'plantA', m: 'plant2', x: 6, y: 0 }, { id: 'rack1', m: 'crack', x: 7, y: 0, kind: 'a' }, { id: 'rack2', m: 'crack', x: 9, y: 0, kind: 'b' },
        { id: 'man', m: 'mannequin', x: 11, y: 0, col: '#1f2a44' }, { id: 'mk', m: 'b_makeup', x: 11, y: 3, r: 3 },
        { id: 'desk', m: 'pdesk', x: 7, y: 6, r: 2 }, { id: 'plantB', m: 'plant2', x: 11, y: 8 },
      ],
      npcs: [
        { id: 'ph', seed: 1301, look: { skin: '#e0ac7e', hair: '#1d140e', style: 'topknot', beard: 'stubble' }, opts: { outfit: 'casual', shirt: '#1d1f24', pants: '#1d1f24' }, x: 3, y: 5, face: Math.PI, pose: 'watch' },
        { id: 'sty', seed: 1302, female: true, look: { skin: '#f1c8a4', hair: '#c8a25a', style: 'pony' }, opts: { outfit: 'shirt', shirt: '#e9e2d0', pants: '#2b2e36' }, x: 10, y: 2, face: -Math.PI * 0.6, pose: 'idle' },
        { id: 'ret', seed: 1303, opts: { outfit: 'casual', shirt: '#5a5f6b', glasses: true }, on: 'desk', seat: 0, pose: 'sit' },
        { id: 'mdl', seed: 1304, female: true, opts: { outfit: 'dress', shirt: '#1d1f24' }, on: 'sofa', seat: 0, pose: 'sittalk' },
      ],
      acts: [
        { id: 'sponsor', t: 'Sponsor çekimi', ic: '📸', at: [2, 2], face: 0.45, pose: 'wave', ok: () => pro() && fame() >= 10, d: () => 'Para · Ün +0.2 · Enerji -5',
          run: (r) => { const g = earn(250, 0.15); Game.p.money += g; r.push(`+${money(g)}`); try { if (typeof StarLife !== 'undefined' && StarLife.ledger) StarLife.ledger(T2('Fotoğraf stüdyosu'), g, T2('Sponsor çekimi')); } catch (e) { /* yok */ } addFame(r, 0.2); energy(r, -5); } },
        { id: 'shoot', t: 'Kişisel fotoğraf çekimi', ic: '🤳', at: [3, 1], face: 0.35, pose: 'cheer', usd: 80, wk: 0.006, d: () => 'Ün +0.3 · Moral +2 · Paylaşım',
          run: (r) => { addFame(r, 0.3); r.mo(2); post('daily', pickOne(['Yeni fotoğraflar geldi!', 'Bugün çekim günüydü.', 'Kamera karşısında da formdayız.']), 1.3); } },
        { id: 'style', t: 'Stil ve makyaj', ic: '💄', at: 'mk', seat: 0, pose: 'sit', usd: 25, wk: 0.003, d: () => 'Moral +2', run: (r) => { r.mo(2); } },
        { id: 'prints', t: 'Eski çekimlere göz at', ic: '🖼️', at: 'prints', pose: 'idle', d: () => 'Moral +1', run: (r) => { r.mo(1); } },
      ],
    },
    charity: {
      // çocuk hastanesi: koğuş (yataklar), duvar resmi, oyun köşesi, hemşire bankosu, bağış kutusu, forma imza masası
      k: 'charity', mk: 'charity', n: 'Çocuk hastanesi', sub: 'Gönüllü ziyaret', W: 14, D: 10, spawn: [7, 9],
      floor: ['tile', '#e6eef0', 'rgba(110,140,150,.25)'], wall: '#f3f0e6', wain: '#7fc0c9', win: [['x', 12.2, 1.6], ['z', 4.5, 1.4]],
      items: [
        { id: 'bed1', m: 'b_kidbed', x: 1, y: 0, col: '#5fb8c9' }, { id: 'bed2', m: 'b_kidbed', x: 3, y: 0, col: '#f2913a' }, { id: 'bed3', m: 'b_kidbed', x: 5, y: 0, col: '#8a5ad0' },
        { id: 'mural', m: 'b_mural', x: 7, y: 0 }, { id: 'plantA', m: 'plant2', x: 13, y: 0 }, { id: 'plantC', m: 'plant2', x: 6, y: 0 }, { id: 'toys2', m: 'b_toys', x: 6, y: 1 },
        { id: 'rug', m: 'rug', lib: 'H', x: 9, y: 2, walk: true, col: '#f2d24b' }, { id: 'bean1', m: 'beanbag', lib: 'H', x: 9, y: 2, col: '#e86a8a' },
        { id: 'toys', m: 'b_toys', x: 10, y: 2 }, { id: 'bean2', m: 'beanbag', lib: 'H', x: 11, y: 2, col: '#3a8fd6' },
        { id: 'nurse', m: 'b_nurse', x: 0, y: 6, r: 1 }, { id: 'jt', m: 'b_jerseys', x: 7, y: 5, club: true },
        { id: 'donate', m: 'b_donate', x: 5, y: 8 }, { id: 'wait', m: 'gateseats', x: 11, y: 8, r: 2 }, { id: 'plantB', m: 'plant2', x: 13, y: 5 },
      ],
      npcs: [
        { id: 'k1', kind: 'kid', seed: 1401, on: 'bed1', seat: 0, pose: 'lie', lie: true },
        { id: 'k2', kind: 'kid', seed: 1402, on: 'bed3', seat: 0, pose: 'lie', lie: true },
        { id: 'nurse', seed: 1403, female: true, opts: { outfit: 'shirt', shirt: '#7fc0c9', pants: '#7fc0c9' }, x: 1, y: 6, face: Math.PI * 0.3, pose: 'idle' },
        { id: 'doc', seed: 1404, opts: { outfit: 'shirt', shirt: '#f4f4f2', pants: '#3a4a5a', glasses: true }, x: 4, y: 3, face: Math.PI, pose: 'talk' },
        { id: 'k3', kind: 'kid', seed: 1405, on: 'bean1', seat: 0, pose: 'sittalk' },
        { id: 'k4', kind: 'kid', seed: 1406, on: 'bean2', seat: 0, pose: 'sit' },
        { id: 'par', seed: 1407, female: true, opts: { outfit: 'casual', shirt: '#b9a47a' }, on: 'wait', seat: 1, pose: 'sit' },
      ],
      acts: [
        { id: 'visit', t: 'Hasta çocukları ziyaret et', ic: '🧸', at: 'bed1', pose: 'talk', d: () => 'Taraftar +3 · Ün +0.3 · Moral +4',
          run: (r) => { fans(r, 3); addFame(r, 0.3); r.mo(4); if (Math.random() < 0.5) post('life', pickOne(['Bugün çocuk hastanesindeydik. Gülümsemeleri her şeye değer.', 'Minik kahramanlarımızla güzel bir gün.']), 1.4); } },
        { id: 'play', t: 'Çocuklarla oyun oyna', ic: '🎈', at: [10, 4], face: Math.PI, pose: 'cheer', d: () => 'Moral +3 · Taraftar +1', run: (r) => { r.mo(3); fans(r, 1); } },
        { id: 'sign', t: 'Formaları imzala', ic: '✍️', at: 'jt', pose: 'cook', ok: pro, d: () => 'Taraftar +2 · Ün +0.2 · Moral +2', run: (r) => { fans(r, 2); addFame(r, 0.2); r.mo(2); } },
        { id: 'donate', t: 'Hastaneye bağış yap', ic: '💝', at: 'donate', pose: 'talk', ok: adult, usd: 500, wk: 0.1, d: () => 'Taraftar +4 · Ün +0.4 · Moral +3',
          run: (r) => { fans(r, 4); addFame(r, 0.4); r.mo(3); post('life', 'Çocuk hastanesine bağış yaptım. Her çocuk sağlıklı büyümeyi hak ediyor.', 1.5); } },
      ],
    },
    golf: {
      // golf kulübü: göl kıyısı (su arkada), driving range, putting green, kum çukuru, kulüp binası ve verandası
      k: 'golf', mk: 'golf', n: 'Golf kulübü', sub: 'Yeşil alanda bir gün', W: 22, D: 16, outdoor: true, water: 3, spawn: [12, 15], zoom: 0.6,
      items: [
        { id: 'turf', m: 'b_turf', x: 0, y: 3, walk: true },
        { id: 'tee1', m: 'b_tee', x: 2, y: 4, walk: true }, { id: 'tee2', m: 'b_tee', x: 4, y: 4, walk: true }, { id: 'tee3', m: 'b_tee', x: 6, y: 4, walk: true }, { id: 'tee4', m: 'b_tee', x: 8, y: 4, walk: true },
        { id: 'fl1', m: 'b_flag', x: 3, y: 1, kind: 'float', col: '#e84a4a' }, { id: 'fl2', m: 'b_flag', x: 7, y: 0, kind: 'float', col: '#f2d24b' }, { id: 'fl3', m: 'b_flag', x: 11, y: 1, kind: 'float', col: '#3a8fd6' },
        { id: 'bag1', m: 'b_bag', x: 3, y: 5 }, { id: 'bag2', m: 'b_bag', x: 7, y: 5, col: '#2e4f7a' }, { id: 'bench', m: 'mbench', x: 4, y: 7 },
        { id: 'green', m: 'b_green', x: 9, y: 8, walk: true }, { id: 'flag', m: 'b_flag', x: 12, y: 9 }, { id: 'bunker', m: 'b_bunker', x: 14, y: 11, walk: true },
        { id: 'club', m: 'b_clubhouse', x: 16, y: 3 }, { id: 'pt1', m: 'rtable4', x: 15, y: 7 }, { id: 'pt2', m: 'rtable4', x: 18, y: 7 },
        { id: 'cart', m: 'b_cart', x: 21, y: 8 },
        { id: 'tr1', m: 'b_tree', x: 0, y: 3, kind: 'pine' }, { id: 'tr2', m: 'b_tree', x: 1, y: 9 }, { id: 'tr3', m: 'b_tree', x: 0, y: 13, kind: 'pine' },
        { id: 'tr4', m: 'b_tree', x: 14, y: 3, kind: 'pine' }, { id: 'tr5', m: 'b_tree', x: 21, y: 3 }, { id: 'tr6', m: 'b_tree', x: 21, y: 12 },
      ],
      npcs: [
        { id: 'mgr', seed: 1501, look: { skin: '#e0ac7e', hair: '#5b3a1e', style: 'slick' }, opts: { outfit: 'shirt', shirt: '#f4f4f2', pants: '#2b2e36', acc: { cap: '#1d1f24' } }, x: 11, y: 11, face: -Math.PI * 0.75, pose: 'watch' },
        { id: 'bart', seed: 1502, opts: { outfit: 'waiter' }, x: 18, y: 4, face: 0, pose: 'idle' },
        { id: 'g1', seed: 1503, opts: { wear: { o: 'polo', c: '#2a5fb8' }, acc: { cap: '#eeeeea' } }, x: 6, y: 4, face: Math.PI, pose: 'watch' },
        { id: 'spon', seed: 1504, look: { skin: '#c68b5e', hair: '#7c7c7c', style: 'short', beard: 'short' }, opts: { wear: { o: 'polo', c: '#eeeeea' }, old: true }, x: 14, y: 9, face: -Math.PI / 2, pose: 'watch' },
        { id: 'g2', seed: 1505, female: true, opts: { outfit: 'casual', shirt: '#e04f8a', acc: { sunglasses: '#1c1c22' } }, x: 8, y: 4, face: Math.PI, pose: 'watch' },
        { id: 'cad', seed: 1506, opts: { outfit: 'shirt', shirt: '#2f5a3a', acc: { cap: '#2f5a3a' } }, x: 20, y: 10, face: -Math.PI * 0.8, pose: 'idle' },
        { id: 'd1', seed: 1507, opts: { wear: { o: 'linen', c: '#e6dcc6' } }, on: 'pt2', seat: 0, pose: 'sittalk' },
        { id: 'd2', seed: 1508, female: true, opts: { outfit: 'dress', shirt: '#2f8f8a' }, on: 'pt2', seat: 2, pose: 'sittalk' },
      ],
      acts: [
        { id: 'mgr', t: 'Menajerinle golf oyna', ic: '⛳', at: [10, 10], face: 2.03, pose: 'watch', ok: () => !!life().manager, usd: 120, wk: 0.01, d: () => 'Moral +4 · Ün +0.2 · Sponsor fırsatı',
          run: (r) => {
            r.mo(4); addFame(r, 0.2);
            try { const p = Game.p, L = life(), n0 = (L.offers || []).length; if (fame() >= 8 && n0 < 2 && Math.random() < 0.3 && typeof Life !== 'undefined') { Life.newSponsorOffer(p); if ((L.offers || []).length > n0) r.push(T2('Yeni sponsor teklifi')); } } catch (e) { /* yok */ }
          } },
        { id: 'spon', t: 'Sponsorunla golf oyna', ic: '🏌️', at: [11, 9], face: Math.PI / 2, pose: 'watch', ok: () => ((life().sponsors || []).length > 0), d: () => 'Moral +3 · Ün +0.3',
          run: (r) => { r.mo(3); addFame(r, 0.3); } },
        { id: 'range', t: 'Driving range', ic: '🏌️', at: [4, 4], face: Math.PI, pose: 'watch', usd: 20, wk: 0.002, d: () => 'Moral +3', run: (r) => { r.mo(3); } },
        { id: 'drink', t: 'Kulüp binasında içecek', ic: '🍹', at: 'club', seat: 1, pose: 'drink', seatH: 0.75, usd: 15, wk: 0.002, d: () => 'Enerji +3 · Moral +1', run: (r) => { r.en(3); r.mo(1); } },
      ],
    },
    marina: {
      // yat kulübü: rıhtım (su arkada), iskeleler ve tekneler, parti yatı, tik güverte dinlenme alanı, akşam yemeği masaları, bar
      k: 'marina', mk: 'marina', n: 'Yat kulübü', sub: 'Rıhtım ve tekneler', W: 22, D: 14, outdoor: true, water: 4, spawn: [11, 13], zoom: 0.6,
      items: [
        { id: 'quay', m: 'b_quay', x: 0, y: 4, walk: true },
        { id: 'pier1', m: 'b_pier', x: 3, y: 0 }, { id: 'pier2', m: 'b_pier', x: 9, y: 0 }, { id: 'pier3', m: 'b_pier', x: 15, y: 0 },
        { id: 'yacht', m: 'b_yacht', x: 4, y: 0 }, { id: 'sail', m: 'b_sail', x: 8, y: 0 }, { id: 'sail2', m: 'b_sail', x: 10, y: 0, col: '#e9e2d0' },
        { id: 'yacht2', m: 'b_yacht', x: 13, y: 0, col: '#1f3a5a' }, { id: 'party', m: 'b_bigyacht', x: 16, y: 0 },
        { id: 'lp1', m: 'b_lamp', x: 0, y: 4 }, { id: 'lp2', m: 'b_lamp', x: 7, y: 4 }, { id: 'lp3', m: 'b_lamp', x: 12, y: 4 }, { id: 'lp4', m: 'b_lamp', x: 20, y: 4 },
        { id: 'deck', m: 'b_deck', x: 1, y: 9, walk: true }, { id: 'lng1', m: 'spalounger', x: 1, y: 9 }, { id: 'lng2', m: 'spalounger', x: 3, y: 9 },
        { id: 't1', m: 'rtable2', x: 8, y: 8 }, { id: 't2', m: 'rtable2', x: 10, y: 8 },
        { id: 'bar', m: 'rbar', x: 13, y: 10 }, { id: 'spk1', m: 'speakers', x: 15, y: 6 }, { id: 'spk2', m: 'speakers', x: 19, y: 6 },
        { id: 'palm1', m: 'palm', x: 21, y: 9, wide: true }, { id: 'palm2', m: 'palm', x: 0, y: 7, wide: true },
      ],
      npcs: [
        { id: 'cap', seed: 1601, look: { skin: '#c68b5e', hair: '#e6dcc4', style: 'short', beard: 'full' }, opts: { outfit: 'shirt', shirt: '#f4f4f2', pants: '#1f2a44', old: true }, x: 6, y: 4, face: -Math.PI * 0.75, pose: 'idle' },
        { id: 'bt', seed: 1602, opts: { outfit: 'waiter' }, x: 14, y: 9, face: 0, pose: 'idle' },
        { id: 'dj', seed: 1603, opts: { outfit: 'casual', shirt: '#1d1f24', acc: { sunglasses: '#1c1c22' } }, x: 16, y: 6, face: Math.PI * 0.9, pose: 'dance' },
        { id: 'p1', seed: 1604, opts: { wear: { o: 'linen', c: '#eeeeea' } }, on: 'party', seat: 0, pose: 'sittalk' },
        { id: 'p2', seed: 1605, female: true, opts: { outfit: 'dress', shirt: '#e04f8a' }, on: 'party', seat: 1, pose: 'sittalk' },
        { id: 'p3', seed: 1606, female: true, opts: { outfit: 'dress', shirt: '#f2d24b' }, x: 18, y: 5, face: Math.PI * 1.1, pose: 'dance' },
        { id: 'ln', seed: 1607, female: true, opts: { outfit: 'swim', shirt: '#2f8f8a' }, on: 'lng2', seat: 0, pose: 'sunbathe', lie: true },
        { id: 'c1', seed: 1608, opts: { wear: { o: 'shirt', c: '#9ab8da' } }, on: 't2', seat: 0, pose: 'eat' },
        { id: 'c2', seed: 1609, female: true, opts: { outfit: 'dress', shirt: '#7a2e4a' }, on: 't2', seat: 1, pose: 'eat' },
      ],
      acts: [
        { id: 'tour', t: 'Tekne turu', ic: '🛥️', at: 'yacht', seat: 0, pose: 'sunbathe', lie: true, with: [['gf', 1]], usd: 150, wk: 0.02, d: () => 'Moral +5 · Enerji +3',
          run: (r) => { r.mo(5); r.en(3); love(r, 2); } },
        { id: 'dinner', t: 'Sevgilinle gün batımı yemeği', ic: '🌅', at: 't1', seat: 0, pose: 'eat', with: [['gf', 1]], ok: () => !!gf(), usd: 160, wk: 0.05, d: () => 'İlişki +6 · Moral +4',
          run: (r) => { love(r, 6); r.mo(4); const g = gf(); if (g && Math.random() < 0.4) post('couple', `${g.name} ${T2('ile gün batımında akşam yemeği.')}`, 1.3); } },
        { id: 'party', t: 'Yat partisi', ic: '🍾', at: [17, 5], face: Math.PI, pose: 'dance', ok: () => pro() && adult(), usd: 250, wk: 0.08, d: () => 'Moral +5 · Ün +0.3 · Enerji -6 · Riskli',
          run: (r) => { r.mo(5); addFame(r, 0.3); energy(r, -6); partyRisk(r, 0.25); } },
        { id: 'lounge', t: 'Güvertede dinlen', ic: '☀️', at: 'lng1', seat: 0, pose: 'sunbathe', lie: true, d: () => 'Enerji +4 · Moral +2', run: (r) => { r.en(4); r.mo(2); } },
      ],
    },
    pitch: {
      // mahalle sahası: eski çim saha, aşınmış kale ağızları, tuğla duvar, çay ocağı, top oynayan çocuklar
      k: 'pitch', mk: 'pitch', n: 'Mahalle sahası', sub: 'Her şeyin başladığı yer', W: 22, D: 16, outdoor: true, grass: true, spawn: [15, 15], zoom: 0.5,
      items: [
        { id: 'goal', m: 'tgoal', x: 9, y: 0 }, { id: 'dirt', m: 'b_dirt', x: 9, y: 1, walk: true },
        { id: 'goal2', m: 'bgoal', x: 0, y: 7, r: 1 }, { id: 'dirt2', m: 'b_dirt', x: 1, y: 7, walk: true },
        { id: 'wall', m: 'b_mwall', x: 21, y: 2 }, { id: 'pave', m: 'b_pave', x: 18, y: 14, walk: true }, { id: 'tea', m: 'b_tea', x: 19, y: 14 },
        { id: 'balls', m: 'ballbin', x: 15, y: 1 }, { id: 'cones', m: 'cones', x: 4, y: 3 },
        { id: 'b1', m: 'mbench', x: 5, y: 15 }, { id: 'b2', m: 'mbench', x: 11, y: 15 },
        { id: 'fl1', m: 'floodlight', x: 0, y: 0 }, { id: 'fl2', m: 'floodlight', x: 21, y: 0 }, { id: 'tr1', m: 'b_tree', x: 18, y: 0 }, { id: 'tr2', m: 'b_tree', x: 0, y: 13 },
      ],
      npcs: [
        { id: 'old', seed: 1701, look: { skin: '#e0ac7e', hair: '#b9b9b9', style: 'short', beard: 'mustache' }, opts: { outfit: 'shirt', shirt: '#6b5a48', pants: '#3a3a3e', old: true, glasses: true }, on: 'tea', seat: 0, pose: 'sittalk' },
        { id: 'k1', kind: 'kid', seed: 1702, x: 7, y: 8, face: Math.PI / 2, pose: 'kick' },
        { id: 'k2', kind: 'kid', seed: 1703, x: 5, y: 6, face: 2.2, pose: 'cheer' },
        { id: 'k3', kind: 'kid', seed: 1704, x: 10, y: 1, face: 0, pose: 'idle' },
        { id: 'k4', kind: 'kid', seed: 1705, x: 3, y: 9, face: 1.9, pose: 'idle' },
        { id: 'cay', seed: 1706, look: { skin: '#c68b5e', hair: '#3a2414', style: 'short', beard: 'mustache' }, opts: { outfit: 'apron', shirt: '#eeeeea' }, x: 20, y: 13, face: 0, pose: 'cook' },
      ],
      acts: [
        { id: 'kids', t: 'Çocuklarla top oyna', ic: '⚽', at: [8, 8], face: -Math.PI / 2, pose: 'kick', d: () => 'Taraftar +2 · Moral +4 · Enerji -4',
          run: (r) => { fans(r, 2); r.mo(4); energy(r, -4); } },
        { id: 'fk', t: 'Serbest vuruş çalış', ic: '🎯', at: [10, 6], face: Math.PI, pose: 'kick', train: 'shooting', d: () => 'Hafif şut antrenmanı · Enerji -6',
          run: (r) => {
            const p = Game.p; energy(r, -6);
            let g = 0; try { g = Player.train(p, 'shooting', 0.45, Game.facility()) || 0; } catch (e) { g = 0; }
            const lbl = (typeof STATS !== 'undefined' && STATS.find((x) => x.k === 'shooting')) || { l: 'Şut' };
            r.push(`${T2(lbl.l)} +${g.toFixed(2)}`);
          } },
        { id: 'chat', t: 'Eski hocanla sohbet et', ic: '🫖', at: 'tea', seat: 1, pose: 'sittalk', d: () => 'Moral +4 · Enerji +2', run: (r) => { r.mo(4); r.en(2); } },
      ],
    },
  };

  Places.addDefs(DEFS, {
    concert: 'Konser salonuna gidiyorsun…', studio: 'Stüdyoya gidiyorsun…', photo: 'Fotoğraf stüdyosuna gidiyorsun…', charity: 'Çocuk hastanesine gidiyorsun…',
    golf: 'Golf kulübüne gidiyorsun…', marina: 'Yat kulübüne gidiyorsun…', pitch: 'Mahalle sahasına gidiyorsun…',
  });
  Places.addPack('js/places-models-b.js');
})();
