// Mekân paketi D (haritadan gidilir, spor ve macera): Karting pisti, Boks salonu, Tenis kulübü, Bowling salonu.
// js/places.js'ten sonra yüklenir; tanımlar Places.addDefs ile, 3D modeller js/places-models-d.js (PlaceModels.extend, 'd_' önekli) ile eklenir.
// Her aktivite motor tarafından 1 Yıldız Token harcar (js/tokens.js); burada yalnız etkiler tanımlanır.
(() => {
  if (typeof Places === 'undefined' || !Places.addDefs || !Places.util) return;
  const { T2, gf, pro } = Places.util;
  const PI = Math.PI;

  // ---------- küçük yardımcılar (sonuç satırına yazar) ----------
  const fame = (r, v) => { try { Player.addFame(Game.p, v); } catch (e) { /* yok */ } r.push(`${T2('Ün')} +${v}`); };
  const rel = (r, key, v, lbl) => { try { Player.addRel(Game.p, key, v); } catch (e) { /* yok */ } r.push(`${T2(lbl)} +${v}`); };
  const love = (r, v) => { const g = gf(); if (!g) return; g.rel = Math.min(100, (g.rel || 0) + v); r.push(`${T2('İlişki')} +${v}`); };
  const tired = (r, v) => { try { Player.addEnergy(Game.p, -v); } catch (e) { /* yok */ } r.push(`${T2('Enerji')} -${v}`); };
  const post = (kind, list, boost) => {
    try { if (typeof Social !== 'undefined' && Social.post) Social.post(kind, T2(list[Math.floor(Math.random() * list.length)]), boost || 1); } catch (e) { /* yok */ }
  };
  // hafif antrenman (enerji harcamaz, kazanç sahadaki antrenmanın yaklaşık üçte biri)
  function soft(r, stat, k) {
    let g = 0;
    try { g = Player.train(Game.p, stat, k, Game.facility()) || 0; } catch (e) { g = 0; }
    const lbl = (typeof STATS !== 'undefined' && STATS.find((x) => x.k === stat)) || { l: stat };
    r.push(`${T2(lbl.l)} +${g.toFixed(2)}`);
  }

  const DEFS = {
    d_kart: {
      // karting pisti (açık alan): lastik bariyerli pist, start gridi, pit garajı, zaman tablosu, tribün, şampiyonlar podyumu, pist kafesi
      k: 'd_kart', mk: 'd_kart', n: 'Karting pisti', sub: 'Hız, viraj ve pit', W: 24, D: 17, outdoor: true, water: 0, spawn: [12, 16], zoom: 0.55,
      items: [
        { id: 'ground', m: 'd_kground', x: 0, y: 0, walk: true },
        { id: 'stand', m: 'd_kgstand', x: 1, y: 0 }, { id: 'timing', m: 'd_ktiming', x: 8, y: 0 },
        { id: 'pit', m: 'd_kpit', x: 13, y: 0 }, { id: 'kstand', m: 'd_kstand', x: 18, y: 1 },
        { id: 'trk', m: 'tirerack', x: 20, y: 0 }, { id: 'ts1', m: 'd_tstack', x: 21, y: 0 }, { id: 'fl1', m: 'floodlight', x: 23, y: 0 },
        { id: 'grid', m: 'd_kgrid', x: 6, y: 11, r: 1 },
        { id: 'kart1', m: 'd_kart', x: 18, y: 7, r: 2, col: '#e8b83a' }, { id: 'kart2', m: 'd_kart', x: 10, y: 4, r: 3, col: '#9b5bff' },
        { id: 'podium', m: 'd_kpodium', x: 9, y: 7 }, { id: 'post', m: 'd_kpost', x: 15, y: 9 },
        { id: 'tw1', m: 'd_tires', x: 6, y: 7 }, { id: 'tw2', m: 'd_tires', x: 13, y: 7 }, { id: 'tw3', m: 'd_tires', x: 0, y: 6, r: 1 }, { id: 'tw4', m: 'd_tires', x: 20, y: 6, r: 1 },
        { id: 'ts2', m: 'd_tstack', x: 6, y: 9 }, { id: 'ts3', m: 'd_tstack', x: 16, y: 9 },
        { id: 'cafe', m: 'd_kiosk', x: 21, y: 3, kind: 'kart' },
        { id: 't1', m: 'd_ptable', x: 21, y: 6, col: '#c8322b' }, { id: 't2', m: 'd_ptable', x: 21, y: 9, col: '#f4f4f2' }, { id: 't3', m: 'd_ptable', x: 21, y: 12, col: '#c8322b' },
        { id: 'b1', m: 'mbench', x: 2, y: 15 }, { id: 'b2', m: 'mbench', x: 6, y: 15 }, { id: 'tr1', m: 'b_tree', x: 0, y: 15 }, { id: 'fl2', m: 'floodlight', x: 0, y: 3 },
      ],
      npcs: [
        { id: 'mech', seed: 3101, look: { skin: '#c68b5e', hair: '#1d140e', style: 'short', beard: 'stubble' }, opts: { outfit: 'shirt', shirt: '#c8322b', pants: '#1d1f24', acc: { cap: '#1d1f24' } }, x: 15, y: 1, face: 0.4, pose: 'cook' },
        { id: 'marsh', seed: 3102, opts: { wear: { o: 'vest', c: '#ff7a1a' }, acc: { cap: '#ff7a1a' } }, x: 15, y: 10, face: PI * 0.85, pose: 'wave' },
        { id: 'rc1', seed: 3103, opts: { wear: { o: 'track', c: '#9b5bff' } }, on: 'kart2', seat: 0, pose: 'sit' },
        { id: 'bt', seed: 3104, female: true, opts: { outfit: 'apron', shirt: '#c8322b' }, x: 22, y: 3, face: 0, pose: 'idle' },
        { id: 'w1', seed: 3105, opts: { outfit: 'waiter' }, x: 23, y: 8, face: -PI / 2, pose: 'idle' },
        { id: 'c1', seed: 3106, female: true, opts: { outfit: 'casual', shirt: '#2fae6b', acc: { sunglasses: '#1c1c22' } }, on: 't2', seat: 0, pose: 'sittalk' },
        { id: 'c2', seed: 3107, opts: { wear: { o: 'polo', c: '#2a5fb8' } }, on: 't2', seat: 1, pose: 'drink' },
        { id: 's1', seed: 3108, opts: { wear: { o: 'hoodie', c: '#1d1f24' } }, x: 11, y: 15, face: PI * 0.95, pose: 'cheer' },
        { id: 's2', seed: 3109, female: true, opts: { wear: { o: 'denimjk', c: '#3f6496' } }, x: 15, y: 15, face: PI * 1.05, pose: 'watch' },
        { id: 'k1', kind: 'kid', seed: 3110, x: 9, y: 15, face: PI, pose: 'wave' },
      ],
      acts: [
        { id: 'race', t: 'Piste çık, tur at', ic: '🏎️', at: 'kart1', seat: 0, pose: 'sit', usd: 25, wk: 0.003, d: () => 'Moral +4 · Enerji -3',
          run: (r) => { r.mo(4); tired(r, 3); } },
        { id: 'friends', t: 'Arkadaşlarınla yarış', ic: '🏁', at: 'grid', seat: 1, pose: 'sit', with: [['mate', 0], ['mate', 2]], usd: 50, wk: 0.005,
          d: () => (pro() ? 'Moral +5 · Takım +2 · Enerji -3' : 'Moral +5 · Enerji -3'),
          run: (r) => { r.mo(5); if (pro()) rel(r, 'team', 2, 'Takım'); tired(r, 3); } },
        { id: 'pit', t: 'Pitte lastik ve ayar', ic: '🔧', at: 'kstand', pose: 'cook', d: () => 'Moral +2 · Teknik', run: (r) => { r.mo(2); soft(r, 'technique', 0.2); } },
        { id: 'podium', t: 'Podyumda kutlama', ic: '🏆', at: 'podium', seat: 0, pose: 'cheer', d: () => 'Ün +0.2 · Moral +3 · Paylaşım',
          run: (r) => { fame(r, 0.2); r.mo(3); post('daily', ['Bugün pistte birinciyim!', 'Karting günü: podyumun en üstü bizim.', 'Hız tutkusu sahada da pistte de.'], 1.2); } },
        { id: 'cafe', t: 'Pist kafesinde soğuk içecek', ic: '🥤', at: 't1', seat: 0, pose: 'drink', usd: 6, d: () => 'Enerji +3 · Moral +1', run: (r) => { r.en(3); r.mo(1); } },
      ],
    },
    d_box: {
      // boks salonu: ring, kum torbaları, hız topları, ip atlama minderi, aynalar, soyunma dolapları ve bankı, protein bar
      k: 'd_box', mk: 'd_box', n: 'Boks salonu', sub: 'Ring, torba ve kondisyon', W: 15, D: 11, spawn: [14, 10],
      floor: ['rubber', '#2a2c31'], wall: '#4a4440', wain: '#8a1f24', win: [['z', 5.5, 1.4]],
      zones: [{ x: 10, y: 6, w: 5, d: 5, floor: ['wood', '#6b4a32'] }],
      items: [
        { id: 'ring', m: 'd_ring', x: 1, y: 1 },
        { id: 'plantA', m: 'plant2', x: 0, y: 0 }, { id: 'posters', m: 'd_bposter', x: 1, y: 0 }, { id: 'timer', m: 'd_timer', x: 3, y: 0 },
        { id: 'gloves', m: 'd_glove', x: 4, y: 0 }, { id: 'water', m: 'watercooler', x: 6, y: 0 },
        { id: 'mirror', m: 'a_mirror', x: 7, y: 0 }, { id: 'jmat', m: 'd_jmat', x: 7, y: 1, walk: true }, { id: 'ropes', m: 'd_ropes', x: 9, y: 0 },
        { id: 'sp1', m: 'd_speed', x: 11, y: 0 }, { id: 'sp2', m: 'd_speed', x: 12, y: 0 }, { id: 'kb', m: 'a_kbell', x: 13, y: 0 }, { id: 'plantB', m: 'plant2', x: 14, y: 0 },
        { id: 'bags', m: 'd_bagrow', x: 8, y: 5 },
        { id: 'smat', m: 'd_jmat', x: 12, y: 3, walk: true },
        { id: 'lockers', m: 'lockers', x: 0, y: 7, r: 1 }, { id: 'lb', m: 'lbench', x: 2, y: 7, r: 1 }, { id: 'plantC', m: 'plant2', x: 0, y: 10 },
        { id: 'shelf', m: 'd_pshelf', x: 11, y: 7 }, { id: 'pbar', m: 'd_bar', x: 11, y: 9, kind: 'box' },
      ],
      npcs: [
        { id: 'coach', seed: 3201, look: { skin: '#9a6440', hair: '#1d140e', style: 'bald', beard: 'full' }, opts: { wear: { o: 'track', c: '#1d1f24' } }, on: 'ring', seat: 1, pose: 'talk' },
        { id: 'sp1', seed: 3202, look: { skin: '#e0ac7e', hair: '#3a2414', style: 'buzz' }, opts: { outfit: 'casual', shirt: '#c8322b', pants: '#1d1f24' }, on: 'ring', seat: 2, pose: 'dance' },
        { id: 'sp2', seed: 3203, look: { skin: '#6e4428', hair: '#1d140e', style: 'fade' }, opts: { outfit: 'casual', shirt: '#2e6fd0', pants: '#1d1f24' }, on: 'ring', seat: 3, pose: 'dance' },
        { id: 'bg1', seed: 3204, opts: { wear: { o: 'tee', c: '#141518' } }, on: 'bags', seat: 0, pose: 'dance' },
        { id: 'spd', seed: 3205, female: true, look: { skin: '#c68b5e', hair: '#1d140e', style: 'pony' }, opts: { outfit: 'casual', shirt: '#e86a8a', pants: '#1d1f24' }, x: 12, y: 1, face: PI, pose: 'dance' },
        { id: 'jr', seed: 3206, opts: { outfit: 'casual', shirt: '#2fae6b', pants: '#2b2e36' }, x: 10, y: 2, face: PI * 0.9, pose: 'run' },
        { id: 'bt', seed: 3207, opts: { outfit: 'apron', shirt: '#1d1f24' }, x: 12, y: 8, face: 0, pose: 'idle' },
        { id: 'cu', seed: 3208, female: true, opts: { wear: { o: 'track', c: '#2f5a3a' } }, on: 'pbar', seat: 0, pose: 'sittalk' },
        { id: 'lk', seed: 3209, opts: { wear: { o: 'hoodie', c: '#5a5f6b' } }, on: 'lb', seat: 2, pose: 'sit' },
      ],
      acts: [
        { id: 'bag', t: 'Kum torbası antrenmanı', ic: '🥊', at: 'bags', seat: 1, pose: 'dance', train: 'physical', d: () => 'Güç antrenmanı · Moral +1',
          run: (r) => { r.train('physical'); r.mo(1); } },
        { id: 'rope', t: 'İp atla', ic: '🪢', at: [8, 2], face: PI, pose: 'run', train: 'stamina', d: () => 'Dayanıklılık antrenmanı', run: (r) => { r.train('stamina'); } },
        { id: 'mitt', t: 'Ringde antrenörle mitt çalışması', ic: '🥋', at: 'ring', seat: 0, pose: 'dance', with: [['coach', 1]], train: 'pace', usd: 50, wk: 0.006, d: () => 'Hız ve refleks antrenmanı · Moral +2',
          run: (r) => { r.train('pace'); r.mo(2); } },
        { id: 'stretch', t: 'Esneme ve soğuma', ic: '🤸', at: [13, 4], face: PI * 0.75, pose: 'stretch', d: () => 'Enerji +3 · Moral +1', run: (r) => { r.en(3); r.mo(1); } },
        { id: 'protein', t: 'Protein shake ve bar', ic: '🥤', at: 'pbar', seat: 1, pose: 'drink', usd: 8, d: () => 'Enerji +4', run: (r) => { r.en(4); } },
      ],
    },
    d_tennis: {
      // tenis kulübü (açık alan): toprak kort (hakem sandalyesi, oyuncu bankları), mavi antrenman kortu ve top makinesi, kulüp binası, ahşap teras ve bar
      k: 'd_tennis', mk: 'd_tennis', n: 'Tenis kulübü', sub: 'Toprak kort ve teras', W: 22, D: 16, outdoor: true, water: 0, spawn: [16, 15], zoom: 0.55,
      items: [
        { id: 'ground', m: 'd_tground', x: 0, y: 0, walk: true },
        { id: 'floor', m: 'd_tcourt', x: 0, y: 2, walk: true }, { id: 'net', m: 'd_tnet', x: 7, y: 2 },
        { id: 'ump', m: 'd_tumpire', x: 7, y: 10, r: 2 }, { id: 'pb1', m: 'd_tbench', x: 4, y: 10, r: 2 }, { id: 'pb2', m: 'd_tbench', x: 9, y: 10, r: 2 },
        { id: 'net2', m: 'd_tnet6', x: 16, y: 6, r: 1 }, { id: 'mach', m: 'd_tmachine', x: 18, y: 4 }, { id: 'balls', m: 'd_tballs', x: 15, y: 10 },
        { id: 'club', m: 'd_tclub', x: 16, y: 0 }, { id: 'score', m: 'd_tscore', x: 15, y: 1 },
        { id: 'tr1', m: 'b_tree', x: 0, y: 0 }, { id: 'tr2', m: 'b_tree', x: 13, y: 0 }, { id: 'bn', m: 'mbench', x: 4, y: 0 }, { id: 'bn2', m: 'mbench', x: 9, y: 0 },
        { id: 'bar', m: 'd_kiosk', x: 0, y: 11, r: 1, kind: 'tennis' },
        { id: 't1', m: 'd_ptable', x: 3, y: 11, col: '#2f7a4a' }, { id: 't2', m: 'd_ptable', x: 6, y: 11, col: '#f4f1ea' }, { id: 't3', m: 'd_ptable', x: 9, y: 12, col: '#2f7a4a' },
        { id: 't4', m: 'd_ptable', x: 4, y: 14, col: '#f4f1ea' },
        { id: 'hedge', m: 'd_hedge', x: 12, y: 15 }, { id: 'plantA', m: 'plant2', x: 11, y: 15 }, { id: 'tr3', m: 'b_tree', x: 21, y: 15 },
        { id: 'wall', m: 'd_twall', x: 17, y: 12 }, { id: 'bn3', m: 'mbench', x: 13, y: 12, r: 1 }, { id: 'tr4', m: 'b_tree', x: 15, y: 13 }, { id: 'tr5', m: 'b_tree', x: 21, y: 12 },
      ],
      npcs: [
        { id: 'coach', seed: 3301, look: { skin: '#e0ac7e', hair: '#7c7c7c', style: 'short', beard: 'short' }, opts: { wear: { o: 'polo', c: '#2f5a3a' }, acc: { cap: '#f4f1ea' } }, x: 3, y: 6, face: PI / 2, pose: 'tennis' },
        { id: 'p1', seed: 3302, female: true, look: { skin: '#f1c8a4', hair: '#c8a25a', style: 'pony' }, opts: { wear: { o: 'polo', c: '#f4f1ea' }, acc: { cap: '#f4f1ea' } }, on: 'pb1', seat: 0, pose: 'sit' },
        { id: 'p2', seed: 3303, opts: { wear: { o: 'polo', c: '#eeeeea' }, acc: { sunglasses: '#1c1c22' } }, on: 'pb2', seat: 1, pose: 'sittalk' },
        { id: 'umpire', seed: 3304, opts: { outfit: 'shirt', shirt: '#2f5a3a', pants: '#e9e2d0', acc: { cap: '#f4f1ea' } }, on: 'ump', seat: 0, pose: 'sit' },
        { id: 'bt', seed: 3305, opts: { outfit: 'apron', shirt: '#2f7a4a' }, x: 0, y: 12, face: PI / 2, pose: 'idle' },
        { id: 'w1', seed: 3306, female: true, opts: { outfit: 'waiter' }, x: 8, y: 14, face: PI, pose: 'idle' },
        { id: 'c1', seed: 3307, female: true, opts: { outfit: 'dress', shirt: '#f4f1ea', acc: { sunglasses: '#1c1c22' } }, on: 't2', seat: 0, pose: 'sittalk' },
        { id: 'c2', seed: 3308, opts: { wear: { o: 'linen', c: '#e6dcc6' } }, on: 't2', seat: 1, pose: 'drink' },
        { id: 'c3', seed: 3309, look: { skin: '#c68b5e', hair: '#b9b9b9', style: 'short' }, opts: { wear: { o: 'polo', c: '#2a5fb8' }, old: true }, on: 't3', seat: 1, pose: 'eat' },
        { id: 'k1', kind: 'kid', seed: 3311, x: 18, y: 14, face: PI, pose: 'tennis' },
        { id: 'sp', seed: 3310, opts: { wear: { o: 'polo', c: '#e04f8a' } }, x: 14, y: 11, face: -PI * 0.75, pose: 'watch' },
      ],
      acts: [
        { id: 'lesson', t: 'Antrenörle tenis dersi', ic: '🎾', at: [11, 6], face: -PI / 2, pose: 'tennis', train: 'technique', usd: 60, wk: 0.006, d: () => 'Teknik antrenmanı · Moral +1',
          run: (r) => { r.train('technique'); r.mo(1); } },
        { id: 'machine', t: 'Top makinesiyle çalış', ic: '🤖', at: [18, 8], face: PI, pose: 'tennis', usd: 10, d: () => 'Hafif hız çalışması · Moral +2 · Enerji -3',
          run: (r) => { soft(r, 'pace', 0.4); r.mo(2); tired(r, 3); } },
        { id: 'match', t: 'Arkadaşınla maç yap', ic: '🏸', at: 'floor', seat: 0, pose: 'run', with: [['mate', 1]], usd: 20, wk: 0.002, d: () => 'Moral +4 · Dayanıklılık · Enerji -4',
          run: (r) => { r.mo(4); soft(r, 'stamina', 0.3); tired(r, 4); } },
        { id: 'terrace', t: 'Terasta soğuk içecek', ic: '🍹', at: 't1', seat: 0, pose: 'drink', usd: 7, d: () => 'Enerji +3 · Moral +2', run: (r) => { r.en(3); r.mo(2); } },
        { id: 'date', t: 'Sevgilinle terasta buluş', ic: '💞', at: 't4', seat: 0, pose: 'sittalk', with: [['gf', 1]], ok: () => !!gf(), usd: 30, wk: 0.003, d: () => 'İlişki +3 · Moral +2',
          run: (r) => { love(r, 3); r.mo(2); } },
      ],
    },
    d_bowl: {
      // bowling salonu: altı şerit (lobutlar, ışıklı maske panelleri, skor ekranları), oyuncu koltukları, top rafları, ayakkabı tezgâhı, büfe
      k: 'd_bowl', mk: 'd_bowl', n: 'Bowling salonu', sub: 'Strike ve atıştırmalık', W: 16, D: 12, spawn: [14, 11],
      floor: ['carpet', '#2b2846'], wall: '#2a2440', wain: '#14121e',
      zones: [{ x: 0, y: 7, w: 12, d: 2, floor: ['wood', '#c9a06a'] }, { x: 12, y: 0, w: 4, d: 12, floor: ['tile', '#e9e6ef', 'rgba(60,50,90,.25)'] }],
      items: [
        { id: 'L1', m: 'd_lanes', x: 0, y: 0, kind: '1' }, { id: 'L2', m: 'd_lanes', x: 4, y: 0, kind: '3' }, { id: 'L3', m: 'd_lanes', x: 8, y: 0, kind: '5' },
        { id: 'bs1', m: 'd_bseat', x: 0, y: 9, r: 2, col: '#ff7a1a' }, { id: 'bs2', m: 'd_bseat', x: 4, y: 9, r: 2, col: '#2fb8c9' }, { id: 'bs3', m: 'd_bseat', x: 8, y: 9, r: 2, col: '#ff3fa4' },
        { id: 'rk1', m: 'd_brack', x: 1, y: 11 }, { id: 'rk2', m: 'd_brack', x: 5, y: 11 }, { id: 'rk3', m: 'd_brack', x: 9, y: 11 },
        { id: 'shoes', m: 'd_shoes', x: 13, y: 0 }, { id: 'claw', m: 'd_claw', x: 12, y: 0 },
        { id: 'back', m: 'd_bback', x: 13, y: 4 }, { id: 'bar', m: 'd_bar', x: 13, y: 6, kind: 'bowl' },
        { id: 'arc1', m: 'a_arcade', x: 15, y: 8, r: 3, col: '#9b5bff' }, { id: 'arc2', m: 'a_arcade', x: 15, y: 9, r: 3, col: '#2fb8c9' }, { id: 'plantA', m: 'plant2', x: 12, y: 11 },
      ],
      npcs: [
        { id: 'clerk', seed: 3401, female: true, look: { skin: '#e0ac7e', hair: '#6a3aa0', style: 'bun' }, opts: { outfit: 'shirt', shirt: '#ff3fa4', pants: '#1d1f24' }, x: 14, y: 0, face: 0, pose: 'idle' },
        { id: 'bt', seed: 3402, opts: { outfit: 'apron', shirt: '#2a3f66' }, x: 14, y: 5, face: 0, pose: 'idle' },
        { id: 'cu', seed: 3403, opts: { wear: { o: 'bomber', c: '#1d1f24' } }, on: 'bar', seat: 0, pose: 'sittalk' },
        { id: 'bw', seed: 3404, female: true, opts: { outfit: 'casual', shirt: '#2fb8c9', pants: '#2b2e36' }, on: 'L3', seat: 1, pose: 'cheer' },
        { id: 'g1', seed: 3405, opts: { wear: { o: 'varsity', c: '#6a1a24' } }, on: 'bs3', seat: 1, pose: 'sittalk' },
        { id: 'g2', seed: 3406, female: true, opts: { wear: { o: 'denimjk', c: '#3f6496' } }, on: 'bs3', seat: 2, pose: 'sittalk' },
        { id: 'g3', seed: 3407, opts: { outfit: 'casual', shirt: '#f2d24b' }, on: 'bs2', seat: 3, pose: 'sit' },
        { id: 'w1', seed: 3408, opts: { outfit: 'waiter' }, x: 12, y: 8, face: -PI / 2, pose: 'idle' },
        { id: 'k1', kind: 'kid', seed: 3409, x: 14, y: 9, face: PI / 2, pose: 'arcade' },
      ],
      acts: [
        { id: 'bowl', t: 'Bowling oyna', ic: '🎳', at: 'L1', seat: 0, pose: 'cheer', usd: 15, wk: 0.002, d: () => 'Moral +3 · Enerji -2', run: (r) => { r.mo(3); tired(r, 2); } },
        { id: 'tourney', t: 'Arkadaşlarınla turnuva', ic: '🏆', at: 'bs1', seat: 1, pose: 'sitclap', with: [['mate', 0], ['mate', 2]], usd: 30, wk: 0.003,
          d: () => (pro() ? 'Moral +5 · Takım +2' : 'Moral +5'), run: (r) => { r.mo(5); if (pro()) rel(r, 'team', 2, 'Takım'); } },
        { id: 'date', t: 'Sevgilinle bowling', ic: '💞', at: 'L2', seat: 0, pose: 'cheer', with: [['gf', 1]], ok: () => !!gf(), usd: 30, wk: 0.003, d: () => 'İlişki +4 · Moral +2',
          run: (r) => { love(r, 4); r.mo(2); } },
        { id: 'shoes', t: 'Ayakkabı kirala', ic: '👟', at: 'shoes', pose: 'browse', usd: 4, d: () => 'Moral +1 · Hazırsın', run: (r) => { r.mo(1); } },
        { id: 'snack', t: 'Büfeden atıştırmalık', ic: '🌭', at: 'bar', seat: 1, pose: 'snack', usd: 8, d: () => 'Enerji +3 · Moral +1', run: (r) => { r.en(3); r.mo(1); } },
      ],
    },
  };

  Places.addDefs(DEFS, {
    d_kart: 'Karting pistine gidiyorsun…', d_box: 'Boks salonuna gidiyorsun…', d_tennis: 'Tenis kulübüne gidiyorsun…', d_bowl: 'Bowling salonuna gidiyorsun…',
  });
  Places.addPack('js/places-models-d.js');
})();
