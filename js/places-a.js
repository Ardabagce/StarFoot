// Mekân paketi A (haritadan gidilir): Özel spor salonu, Yoga stüdyosu, Beslenme uzmanı, Dövme stüdyosu, Oyun salonu, Sinema, Basketbol arenası.
// js/places.js'ten sonra yüklenir; tanımlar Places.addDefs ile, 3D modeller js/places-models-a.js (PlaceModels.extend) ile eklenir.
// Her aktivite motor tarafından 1 Yıldız Token harcar (js/tokens.js); burada yalnız etkiler tanımlanır.
(() => {
  if (typeof Places === 'undefined' || !Places.addDefs || !Places.util) return;
  const { T2, gf, pro } = Places.util;
  const PI = Math.PI;

  // ---------- küçük yardımcılar (sonuç satırına yazar) ----------
  const fame = (r, v) => { try { Player.addFame(Game.p, v); } catch (e) { /* yok */ } r.push(`${T2('Ün')} +${v}`); };
  const rel = (r, key, v, lbl) => { try { Player.addRel(Game.p, key, v); } catch (e) { /* yok */ } r.push(`${T2(lbl)} +${v}`); };
  const love = (r, v) => { const g = gf(); if (!g) return; g.rel = Math.min(100, (g.rel || 0) + v); r.push(`${T2('İlişki')} +${v}`); };
  const tired = (r, v) => { Player.addEnergy(Game.p, -v); r.push(`${T2('Enerji')} -${v}`); };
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
  const fameOk = () => (Game.p.fame || 0) >= 10;

  const DEFS = {
    gym: {
      // özel spor salonu: kuvvet kafesi, koşu bantları, kürek makineleri, kum torbaları, sprint çimi
      k: 'gym', mk: 'gym', n: 'Özel spor salonu', sub: 'Kişisel antrenman ve kondisyon', W: 14, D: 10, spawn: [13, 9],
      floor: ['rubber', '#2f3237'], wall: '#dfe2e6', wain: '#2b2f36',
      items: [
        { id: 'plantA', m: 'plant2', x: 0, y: 0 }, { id: 'dbr', m: 'a_dbrack', x: 1, y: 0 }, { id: 'mirror', m: 'a_mirror', x: 4, y: 0 },
        { id: 'sign', m: 'a_gsign', x: 6, y: 0 }, { id: 'lockers', m: 'lockers', x: 8, y: 0 }, { id: 'water', m: 'watercooler', x: 11, y: 0 },
        { id: 'kb1', m: 'a_kbell', x: 12, y: 0 }, { id: 'plantB', m: 'plant2', x: 13, y: 0 },
        { id: 'plantC', m: 'plant2', x: 0, y: 2 }, { id: 'bag1', m: 'a_bag', x: 0, y: 3, r: 1 }, { id: 'plantD', m: 'plant2', x: 0, y: 4 },
        { id: 'bag2', m: 'a_bag', x: 0, y: 5, r: 1, col: '#1d1d20' }, { id: 'kb2', m: 'a_kbell', x: 0, y: 6, r: 1 },
        { id: 'rack', m: 'a_rack', x: 3, y: 3 },
        { id: 'tm1', m: 'a_tread', x: 7, y: 3 }, { id: 'tm2', m: 'a_tread', x: 8, y: 3, col: '#2e6fd0' }, { id: 'tm3', m: 'a_tread', x: 9, y: 3 },
        { id: 'row1', m: 'a_row', x: 11, y: 3 }, { id: 'row2', m: 'a_row', x: 12, y: 3 }, { id: 'bike', m: 'bike', lib: 'H', x: 13, y: 3, col: '#e8743b' },
        { id: 'bench', m: 'weights', lib: 'H', x: 3, y: 7 },
        { id: 'turf', m: 'a_turf', x: 7, y: 7, walk: true }, { id: 'sled', m: 'sled', x: 12, y: 7 },
      ],
      npcs: [
        { id: 'tr', seed: 901, female: true, look: { skin: '#c68b5e', hair: '#1d140e', style: 'pony' }, opts: { wear: { o: 'track', c: '#e8743b' } }, x: 5, y: 5, face: -2.4, pose: 'talk' },
        { id: 'g1', seed: 902, opts: { outfit: 'casual', shirt: '#2e6fd0', pants: '#1d1f24' }, on: 'tm2', seat: 0, pose: 'run' },
        { id: 'g2', seed: 903, look: { skin: '#9a6440', hair: '#1d140e', style: 'buzz', beard: 'short' }, opts: { outfit: 'casual', shirt: '#1d1f24', pants: '#2b2e36' }, x: 5, y: 7, face: -PI / 2, pose: 'lift' },
        { id: 'g3', seed: 904, female: true, opts: { outfit: 'casual', shirt: '#e86a8a', pants: '#1d1f24' }, on: 'row2', seat: 0, pose: 'sit' },
        { id: 'g4', seed: 905, opts: { wear: { o: 'tee', c: '#141518' } }, x: 1, y: 5, face: -PI / 2, pose: 'dance' },
        { id: 'g5', seed: 906, opts: { outfit: 'casual', shirt: '#2fae6b', pants: '#1d1f24' }, x: 12, y: 1, face: PI, pose: 'lift' },
      ],
      acts: [
        { id: 'pt', t: 'Kişisel antrenörle seans', ic: '🏋️', at: 'rack', seat: 0, pose: 'lift', train: 'physical', usd: 60, wk: 0.01, d: () => 'Güç antrenmanı · Moral +2',
          run: (r) => { r.train('physical'); r.mo(2); } },
        { id: 'tread', t: 'Koşu bandı', ic: '🏃', at: 'tm1', seat: 0, pose: 'run', train: 'pace', d: () => 'Hız antrenmanı', run: (r) => { r.train('pace'); } },
        { id: 'row', t: 'Kürek makinesi', ic: '🚣', at: 'row1', seat: 0, pose: 'sit', train: 'stamina', d: () => 'Dayanıklılık antrenmanı', run: (r) => { r.train('stamina'); } },
        { id: 'bag', t: 'Kum torbasına vur', ic: '🥊', at: 'bag1', pose: 'dance', d: () => 'Moral +3 · Enerji -4', run: (r) => { r.mo(3); tired(r, 4); } },
        { id: 'selfie', t: 'Aynada antrenman pozu', ic: '📸', at: 'mirror', pose: 'selfie', d: () => 'Ün +0.2 · Moral +1',
          run: (r) => { fame(r, 0.2); r.mo(1); post('daily', ['Antrenman bitti, pes etmek yok.', 'Ter, emek, sabır.', 'Bugün de salondayız.'], 1.1); } },
      ],
    },
    yoga: {
      // yoga stüdyosu: eğitmen önde, iki sıra minder, çift minderi, meditasyon köşesi, bitki çayı tezgâhı
      k: 'yoga', mk: 'yoga', n: 'Yoga stüdyosu', sub: 'Esneme, nefes ve huzur', W: 13, D: 10, spawn: [12, 9],
      floor: ['wood', '#c9a77c'], wall: '#efe6da', wain: '#b9a58a', win: [['x', 3.9, 1.4], ['x', 8.5, 1.8]],
      items: [
        { id: 'plantA', m: 'bamboo', x: 0, y: 0 }, { id: 'props', m: 'a_yprops', x: 1, y: 0 }, { id: 'zen', m: 'a_zen', x: 5, y: 0 },
        { id: 'tea', m: 'a_ytea', x: 10, y: 0 }, { id: 'plantB', m: 'bamboo', x: 12, y: 0 },
        { id: 'cush1', m: 'a_cush', x: 0, y: 3, r: 1 }, { id: 'cush2', m: 'a_cush', x: 0, y: 5, r: 1, col: '#3a6a5a' }, { id: 'plantC', m: 'pplant', x: 0, y: 7 },
        { id: 'm1', m: 'a_ymat', x: 3, y: 3, col: '#7a6ab8' }, { id: 'm2', m: 'a_ymat', x: 5, y: 3, col: '#6aa8b8' }, { id: 'm3', m: 'a_ymat', x: 7, y: 3, col: '#d97a8a' }, { id: 'm4', m: 'a_ymat', x: 9, y: 3, col: '#8ab86a' },
        { id: 'm5', m: 'a_ymat', x: 3, y: 6, col: '#e8b84a' }, { id: 'm6', m: 'a_ymat', x: 5, y: 6, col: '#7a6ab8' }, { id: 'm7', m: 'a_ymat', x: 7, y: 6, col: '#6aa8b8' },
        { id: 'duo', m: 'a_ymat2', x: 9, y: 6 },
      ],
      npcs: [
        { id: 'ins', seed: 911, female: true, look: { skin: '#e0ac7e', hair: '#3a2414', style: 'bun' }, opts: { outfit: 'shirt', shirt: '#efe6da', pants: '#5a4a6a' }, x: 6, y: 2, face: 0, pose: 'talk' },
        { id: 'y1', seed: 912, female: true, opts: { outfit: 'casual', shirt: '#9b6bff', pants: '#2b2e36' }, on: 'm1', seat: 0, pose: 'lie', lie: true },
        { id: 'y2', seed: 913, opts: { outfit: 'casual', shirt: '#eeeeea', pants: '#3a3d45' }, on: 'm2', seat: 0, pose: 'sunbathe', lie: true },
        { id: 'y3', seed: 914, female: true, opts: { outfit: 'casual', shirt: '#2fae6b', pants: '#1d1f24' }, on: 'm4', seat: 0, pose: 'sunbathe', lie: true },
        { id: 'y4', seed: 915, female: true, opts: { outfit: 'casual', shirt: '#e86a8a', pants: '#2b2e36' }, on: 'm5', seat: 0, pose: 'lie', lie: true },
        { id: 'y5', seed: 916, opts: { outfit: 'casual', shirt: '#5fb8c9', pants: '#2d3a55' }, on: 'cush2', seat: 0, pose: 'sit' },
      ],
      acts: [
        { id: 'class', t: 'Yoga dersi', ic: '🧘', at: 'm3', seat: 0, pose: 'sunbathe', lie: true, usd: 25, wk: 0.004, d: () => 'Enerji +4 · Moral +3 · Dayanıklılık',
          run: (r) => { r.en(4); r.mo(3); soft(r, 'stamina', 0.3); } },
        { id: 'med', t: 'Meditasyon', ic: '🕯️', at: 'cush1', seat: 0, pose: 'sit', d: () => 'Moral +4', run: (r) => { r.mo(4); } },
        { id: 'stretch', t: 'Esneme ve nefes', ic: '🤸', at: [11, 4], face: PI, pose: 'stretch', d: () => 'Enerji +3 · Moral +1', run: (r) => { r.en(3); r.mo(1); } },
        { id: 'couple', t: 'Sevgilinle çift yogası', ic: '💞', at: 'duo', seat: 0, pose: 'sunbathe', lie: true, with: [['gf', 1]], ok: () => !!gf(), usd: 40, wk: 0.005, d: () => 'İlişki +3 · Moral +2',
          run: (r) => { love(r, 3); r.mo(2); } },
        { id: 'tea', t: 'Bitki çayı iç', ic: '🍵', at: 'tea', pose: 'drink', usd: 5, d: () => 'Enerji +2 · Moral +1', run: (r) => { r.en(2); r.mo(1); } },
      ],
    },
    diet: {
      // beslenme uzmanı: danışma masası, smoothie bar, vücut analiz cihazı, sağlıklı kiler rafı, bekleme koltuğu
      k: 'diet', mk: 'diet', n: 'Beslenme uzmanı', sub: 'Sağlıklı beslenme ve enerji', W: 11, D: 8, spawn: [10, 7],
      floor: ['tile', '#eef0ea', 'rgba(120,140,110,.3)'], wall: '#f2f5ee', wain: '#7cc35a', win: [['x', 5.0, 1.6]],
      items: [
        { id: 'plantA', m: 'plant2', x: 0, y: 0 }, { id: 'shelf', m: 'a_dshelf', x: 1, y: 0 }, { id: 'poster', m: 'a_dposter', x: 3, y: 0 },
        { id: 'bar', m: 'a_smbar', x: 7, y: 0 }, { id: 'water', m: 'watercooler', x: 10, y: 0 },
        { id: 'sofa', m: 'leathersofa', x: 0, y: 2, r: 1 }, { id: 'plantB', m: 'plant2', x: 0, y: 4 }, { id: 'scan', m: 'a_scan', x: 0, y: 5, r: 1 }, { id: 'plantC', m: 'pplant', x: 0, y: 7 },
        { id: 'desk', m: 'a_ddesk', x: 3, y: 3 }, { id: 'plantD', m: 'plant2', x: 6, y: 3 },
        { id: 'arm1', m: 'parm', x: 7, y: 5, r: 1, col: '#7cc35a' }, { id: 'side', m: 'glasstable', x: 8, y: 5 },
        { id: 'arm2', m: 'parm', x: 9, y: 5, r: 3, col: '#7cc35a' }, { id: 'plantE', m: 'pplant', x: 10, y: 4 },
      ],
      npcs: [
        { id: 'nu', seed: 921, female: true, look: { skin: '#f1c8a4', hair: '#8a5a2b', style: 'long' }, opts: { outfit: 'shirt', shirt: '#f4f4f0', pants: '#2b3a55', glasses: true }, on: 'desk', seat: 0, pose: 'sittalk' },
        { id: 'bt', seed: 922, opts: { outfit: 'apron', shirt: '#4a6a3a', pants: '#1d1f24' }, x: 8, y: 0, face: 0, pose: 'cook' },
        { id: 'cu', seed: 923, female: true, opts: { wear: { o: 'track', c: '#2f5a3a' } }, on: 'bar', seat: 2, pose: 'sittalk' },
        { id: 'w1', seed: 924, opts: { wear: { o: 'hoodie', c: '#5a5f6b' } }, on: 'sofa', seat: 0, pose: 'sit' },
        { id: 'w2', seed: 925, female: true, opts: { wear: { o: 'linen', c: '#e6dcc6' } }, on: 'arm2', seat: 0, pose: 'sittalk' },
      ],
      acts: [
        { id: 'consult', t: 'Beslenme danışmanlığı', ic: '🥗', at: 'desk', seat: 1, pose: 'sittalk', usd: 80, wk: 0.01, d: () => 'Enerji +6 · Moral +2', run: (r) => { r.en(6); r.mo(2); } },
        { id: 'smoothie', t: 'Protein smoothie', ic: '🥤', at: 'bar', seat: 0, pose: 'sittalk', usd: 8, d: () => 'Enerji +4', run: (r) => { r.en(4); } },
        { id: 'scan', t: 'Vücut analizi', ic: '📊', at: 'scan', pose: 'idle', usd: 40, wk: 0.005, d: () => 'Yağ ve kas ölçümü · Moral +2',
          run: (r) => {
            const s = Game.p.stats || {}, fit = ((+s.physical || 50) + (+s.stamina || 50)) / 2;
            const fat = Math.max(6, Math.min(20, Math.round(22 - fit * 0.15)));
            r.push(`${T2('Yağ oranı')} %${fat}`); r.mo(2);
          } },
        { id: 'snack', t: 'Sağlıklı atıştırmalık', ic: '🍎', at: 'shelf', pose: 'snack', usd: 10, d: () => 'Enerji +3', run: (r) => { r.en(3); } },
      ],
    },
    tattoo: {
      // dövme stüdyosu (18+): iki dövme koltuğu ve arabaları, desen duvarı, neon tabelalı resepsiyon, bekleme koltuğu
      k: 'tattoo', mk: 'tattoo', n: 'Dövme stüdyosu', sub: 'Mürekkep ve sanat · 18+', W: 11, D: 8, spawn: [10, 7],
      deny: () => ((Game.p.age || 0) < 18 ? '18 yaşından küçükler dövme yaptıramaz' : null),
      floor: ['wood', '#4a362c'], wall: '#3e3944', wain: '#1d1b20',
      items: [
        { id: 'plantA', m: 'plant2', x: 0, y: 0 }, { id: 'flash', m: 'a_flash', x: 1, y: 0 }, { id: 'desk', m: 'a_tdesk', x: 8, y: 0 }, { id: 'plantB', m: 'plant2', x: 10, y: 0 },
        { id: 'cart1', m: 'a_tcart', x: 1, y: 3 }, { id: 'ch1', m: 'a_tchair', x: 2, y: 3 },
        { id: 'cart2', m: 'a_tcart', x: 5, y: 3 }, { id: 'ch2', m: 'a_tchair', x: 6, y: 3 },
        { id: 'flash2', m: 'a_flash', x: 0, y: 2, r: 1 }, { id: 'rug', m: 'prug', x: 4, y: 5, walk: true },
        { id: 'sofa', m: 'leathersofa', x: 0, y: 6, r: 1 }, { id: 'table', m: 'glasstable', x: 1, y: 6 }, { id: 'plantC', m: 'pplant', x: 10, y: 4 },
      ],
      npcs: [
        { id: 'ar', seed: 931, look: { skin: '#e0ac7e', hair: '#1d140e', style: 'undercut', beard: 'full', tat: { arm: 'tribal', arm2: 'rose', up: 'lion', neck: 'star' } }, opts: { wear: { o: 'tee', c: '#141518' }, acc: { cap: '#1d1f24' } }, x: 3, y: 3, face: -PI / 2, pose: 'idle' },
        { id: 'ar2', seed: 932, female: true, look: { skin: '#f1c8a4', hair: '#6a3aa0', style: 'long' }, opts: { wear: { o: 'street', c: '#141518' } }, x: 7, y: 3, face: -PI / 2, pose: 'cook' },
        { id: 'cl', seed: 933, opts: { wear: { o: 'tee', c: '#eeeeea' } }, on: 'ch2', seat: 0, pose: 'sit' },
        { id: 'rc', seed: 934, female: true, look: { skin: '#c68b5e', hair: '#1d140e', style: 'bun' }, opts: { outfit: 'shirt', shirt: '#2b2e36' }, on: 'desk', seat: 0, pose: 'sittalk' },
        { id: 'w1', seed: 935, opts: { wear: { o: 'leather', c: '#1c1a1a' } }, on: 'sofa', seat: 1, pose: 'sit' },
      ],
      acts: [
        { id: 'ink', t: 'Dövme yaptır', ic: '🖋️', at: 'ch1', seat: 0, pose: 'sit', ui: 'tattoo', npc: 'ar', npcPose: 'cook', usd: 150, wk: 0.01, d: () => 'Yer ve desen seç · Moral +4 · Ün +0.2',
          run: (r) => { r.mo(4); fame(r, 0.2); post('daily', ['Yeni dövmem hazır. Anlamı bende saklı.', 'Mürekkep ve sabır: yeni dövme!', 'Bir hikâye daha tenimde.'], 1.3); } },
        { id: 'designs', t: 'Desen kataloğuna bak', ic: '📖', at: 'flash', pose: 'read', d: () => 'Moral +2', run: (r) => { r.mo(2); } },
        { id: 'chat', t: 'Dövme sanatçısıyla sohbet et', ic: '💬', at: 'npc:ar', pose: 'talk', d: () => 'Moral +2', run: (r) => { r.mo(2); } },
      ],
    },
    gaming: {
      // oyun salonu: dev ekran ve koltuk, atari makineleri, yarış simülatörleri, hava hokeyi; neon ışıklar
      k: 'gaming', mk: 'gaming', n: 'Oyun salonu', sub: 'Konsol, atari ve simülatör', W: 14, D: 10, neon: true, spawn: [13, 9],
      floor: ['carpet', '#262a45'], wall: '#23263a', wain: '#33386a',
      items: [
        { id: 'wallA', m: 'a_gwall', x: 1, y: 0 }, { id: 'tv', m: 'a_bigtv', x: 4, y: 0 },
        { id: 'arc1', m: 'a_arcade', x: 8, y: 0, col: '#c8322b' }, { id: 'arc2', m: 'a_arcade', x: 9, y: 0, col: '#2e6fd0' }, { id: 'arc3', m: 'a_arcade', x: 10, y: 0, col: '#2fae6b' },
        { id: 'arc4', m: 'a_arcade', x: 11, y: 0, col: '#e8b83a' }, { id: 'arc5', m: 'a_arcade', x: 12, y: 0, col: '#9b5bff' }, { id: 'spk', m: 'speakers', x: 13, y: 0 }, { id: 'spk2', m: 'speakers', x: 0, y: 0 },
        { id: 'sofa', m: 'a_gsofa', x: 4, y: 3, r: 2 },
        { id: 'bb1', m: 'beanbag', lib: 'H', x: 1, y: 3, col: '#9b5bff' }, { id: 'bb2', m: 'beanbag', lib: 'H', x: 1, y: 5, col: '#3fa9ff' },
        { id: 'rs1', m: 'a_racer', x: 10, y: 4 }, { id: 'rs2', m: 'a_racer', x: 12, y: 4 },
        { id: 'ahock', m: 'a_ahockey', x: 4, y: 7 }, { id: 'cafe', m: 'cafecart', x: 0, y: 8, r: 1, col: '#33386a' },
      ],
      npcs: [
        { id: 'm1', seed: 941, opts: { wear: { o: 'hoodie', c: '#1d1f24' } }, x: 9, y: 1, face: PI, pose: 'watch' },
        { id: 'm2', seed: 942, female: true, opts: { wear: { o: 'varsity', c: '#6a1a24' } }, x: 11, y: 1, face: PI, pose: 'watch' },
        { id: 'm3', seed: 943, opts: { wear: { o: 'street', c: '#e9e8e2' } }, on: 'rs2', seat: 0, pose: 'sit' },
        { id: 'm4', seed: 944, opts: { wear: { o: 'tee', c: '#2a5fb8' } }, x: 3, y: 7, face: PI / 2, pose: 'watch' },
        { id: 'm5', seed: 945, female: true, opts: { wear: { o: 'hoodie', c: '#6a1a24' } }, x: 6, y: 7, face: -PI / 2, pose: 'watch' },
      ],
      acts: [
        { id: 'team', t: 'Takım arkadaşlarınla oyna', ic: '🎮', at: 'sofa', seat: 1, pose: 'sit', with: [['mate', 0], ['mate', 2]], ok: pro, usd: 20, wk: 0.003, d: () => 'Takım +3 · Moral +3',
          run: (r) => { rel(r, 'team', 3, 'Takım'); r.mo(3); } },
        { id: 'friends', t: 'Arkadaşlarınla turnuva', ic: '🎮', at: 'sofa', seat: 1, pose: 'sit', with: [['mate', 0], ['mate', 2]], ok: () => !pro(), usd: 10, d: () => 'Moral +4', run: (r) => { r.mo(4); } },
        { id: 'arcade', t: 'Atari makinesi', ic: '👾', at: 'arc1', pose: 'arcade', usd: 3, d: () => 'Moral +2', run: (r) => { r.mo(2); } },
        { id: 'race', t: 'Yarış simülatörü', ic: '🏎️', at: 'rs1', seat: 0, pose: 'sit', usd: 10, d: () => 'Moral +3 · Enerji -2', run: (r) => { r.mo(3); tired(r, 2); } },
        { id: 'hockey', t: 'Hava hokeyi', ic: '🏒', at: 'ahock', pose: 'arcade', usd: 3, d: () => 'Moral +2', run: (r) => { r.mo(2); } },
      ],
    },
    cinema: {
      // sinema: dev perde, üç sıra koltuk, VIP koltuklar; sağda fuaye (mısır tezgâhı, afişler, gala panosu ve kırmızı halı)
      k: 'cinema', mk: 'cinema', n: 'Sinema', sub: 'Film, mısır ve gala', W: 14, D: 11, spawn: [9, 10],
      floor: ['carpet', '#4a1a26'], wall: '#33242c', wain: '#1a1216', zones: [{ x: 10, y: 0, w: 4, d: 11, floor: ['marble', '#e9e3d8'] }],
      items: [
        { id: 'screen', m: 'a_screen', x: 1, y: 0 }, { id: 'pop', m: 'a_popcorn', x: 11, y: 0 },
        { id: 'rA', m: 'a_crow', x: 1, y: 3, r: 2 }, { id: 'rA2', m: 'a_crow', x: 5, y: 3, r: 2 },
        { id: 'rB', m: 'a_crow', x: 1, y: 5, r: 2 }, { id: 'rB2', m: 'a_crow', x: 5, y: 5, r: 2 },
        { id: 'rC', m: 'a_crow', x: 1, y: 7, r: 2 }, { id: 'rC2', m: 'a_crow', x: 5, y: 7, r: 2 },
        { id: 'vip', m: 'a_vip', x: 1, y: 9, r: 2 },
        { id: 'ps1', m: 'a_mposter', x: 13, y: 3, r: 3, kind: 'a' }, { id: 'ps2', m: 'a_mposter', x: 13, y: 5, r: 3, kind: 'b' }, { id: 'ps3', m: 'a_mposter', x: 13, y: 7, r: 3, kind: 'c' },
        { id: 'press', m: 'a_press', x: 10, y: 8 }, { id: 'carpet', m: 'a_rcarpet', x: 10, y: 9, walk: true },
      ],
      npcs: [
        { id: 'pc', seed: 951, female: true, opts: { wear: { o: 'denimjk', c: '#3f6496' } }, x: 12, y: 1, face: PI, pose: 'drink' },
        { id: 'ph', seed: 952, opts: { outfit: 'shirt', shirt: '#2b2e36', pants: '#1d1f24' }, x: 13, y: 10, face: -2.03, pose: 'selfie' },
        { id: 'v1', seed: 953, opts: { wear: { o: 'sweater', c: '#2b3a55' } }, on: 'rA2', seat: 0, pose: 'sit' },
        { id: 'v2', seed: 954, female: true, opts: { outfit: 'dress', shirt: '#6a1a24' }, on: 'rA2', seat: 1, pose: 'sit' },
        { id: 'v3', seed: 955, opts: { wear: { o: 'hoodie', c: '#5a5f6b' } }, on: 'rB', seat: 3, pose: 'sit' },
        { id: 'v4', seed: 956, female: true, opts: { wear: { o: 'cardigan', c: '#8a7a62' } }, on: 'rC2', seat: 3, pose: 'sit' },
      ],
      acts: [
        { id: 'date', t: 'Sevgilinle film izle', ic: '🍿', at: 'rB2', seat: 1, pose: 'sit', with: [['gf', 2]], ok: () => !!gf(), usd: 30, wk: 0.003, d: () => 'İlişki +4 · Moral +3',
          run: (r) => { love(r, 4); r.mo(3); const g = gf(); if (g && Math.random() < 0.35) post('couple', [`${g.name} ile film gecesi.`], 1.2); } },
        { id: 'fam', t: 'Ailenle film izle', ic: '👨‍👩‍👦', at: 'rC', seat: 1, pose: 'sit', with: [['mom', 0], ['dad', 2]], usd: 40, wk: 0.004, d: () => 'Aile +3 · Moral +2',
          run: (r) => { r.fam(3); r.mo(2); } },
        { id: 'solo', t: 'Film izle', ic: '🎬', at: 'rA', seat: 2, pose: 'sit', usd: 12, d: () => 'Moral +3 · Enerji +1', run: (r) => { r.mo(3); r.en(1); } },
        { id: 'vip', t: 'VIP koltukta film', ic: '🛋️', at: 'vip', seat: 0, pose: 'sit', with: [['gf', 1]], usd: 60, wk: 0.006, d: () => (gf() ? 'Moral +4 · Enerji +3 · İlişki +2' : 'Moral +4 · Enerji +3'),
          run: (r) => { r.mo(4); r.en(3); love(r, 2); } },
        { id: 'popcorn', t: 'Mısır ve içecek al', ic: '🥤', at: 'pop', pose: 'snack', usd: 8, d: () => 'Enerji +2 · Moral +1', run: (r) => { r.en(2); r.mo(1); } },
        { id: 'premiere', t: 'Film galasında kırmızı halı', ic: '🌟', at: [11, 9], face: 0, pose: 'wave', ok: pro, d: () => 'Ün +0.4 · Moral +2',
          run: (r) => { fame(r, 0.4); r.mo(2); post('daily', ['Gala gecesi! Harika bir filmdi.', 'Kırmızı halıda güzel bir akşam.', 'Sinema ve futbol: ikisi de tutku.'], 1.4); } },
      ],
    },
    arena: {
      // basketbol arenası: parke saha, iki pota, tribünler, skor tabelası, saha kenarı koltukları, büfe
      k: 'arena', mk: 'arena', n: 'Basketbol arenası', sub: 'Maç günü, saha kenarı', W: 22, D: 15, spawn: [21, 14], zoom: 0.75,
      floor: ['concrete', '#383b44'], wall: '#1b2a4a', wain: '#e08a2e',
      items: [
        { id: 'court', m: 'a_court', x: 2, y: 3, walk: true },
        { id: 'blA', m: 'a_bleach', x: 2, y: 0 }, { id: 'score', m: 'a_score', x: 10, y: 0 }, { id: 'blB', m: 'a_bleach', x: 12, y: 0 },
        { id: 'hoopL', m: 'a_hoop', x: 1, y: 7, r: 1 }, { id: 'hoopR', m: 'a_hoop', x: 19, y: 7, r: 3 },
        { id: 'cs1', m: 'a_cside', x: 4, y: 2, col: '#1b2a4a' }, { id: 'cs2', m: 'a_cside', x: 13, y: 2 },
        { id: 'cs3', m: 'a_cside', x: 5, y: 12, r: 2, col: '#1b2a4a' }, { id: 'cs4', m: 'a_cside', x: 13, y: 12, r: 2 },
        { id: 'snack', m: 'a_popcorn', x: 0, y: 12, r: 1 },
      ],
      npcs: [
        { id: 'p1', seed: 961, look: { skin: '#6e4428', hair: '#1d140e', style: 'braids' }, opts: { outfit: 'kit', shirt: '#e08a2e', shirt2: '#1b2a4a', number: 23 }, x: 10, y: 12, face: PI, pose: 'talk' },
        { id: 'p2', seed: 962, look: { skin: '#c68b5e', hair: '#1d140e', style: 'fade' }, opts: { outfit: 'kit', shirt: '#e08a2e', shirt2: '#1b2a4a', number: 7 }, x: 6, y: 6, face: PI / 2, pose: 'run' },
        { id: 'p3', seed: 963, look: { skin: '#9a6440', hair: '#1d140e', style: 'afro' }, opts: { outfit: 'kit', shirt: '#1b2a4a', shirt2: '#ffffff', number: 11 }, x: 12, y: 5, face: -PI / 2, pose: 'run' },
        { id: 'p4', seed: 964, opts: { outfit: 'kit', shirt: '#1b2a4a', shirt2: '#ffffff', number: 4 }, x: 9, y: 8, face: PI / 2, pose: 'idle' },
        { id: 'p5', seed: 965, look: { skin: '#f1c8a4', hair: '#5b3a1e', style: 'crop' }, opts: { outfit: 'kit', shirt: '#e08a2e', shirt2: '#1b2a4a', number: 32 }, x: 14, y: 9, face: -PI / 2, pose: 'cheer' },
        { id: 'p6', seed: 966, opts: { outfit: 'kit', shirt: '#1b2a4a', shirt2: '#ffffff', number: 15 }, x: 16, y: 7, face: -PI / 2, pose: 'idle' },
        { id: 'ref', seed: 967, opts: { outfit: 'shirt', shirt: '#2b2b2e', pants: '#1d1f24' }, x: 11, y: 10, face: 0, pose: 'idle' },
        { id: 'b1', seed: 968, opts: { outfit: 'kit', shirt: '#1b2a4a', shirt2: '#ffffff', number: 9 }, on: 'cs3', seat: 0, pose: 'sit' },
        { id: 'b2', seed: 969, opts: { outfit: 'kit', shirt: '#1b2a4a', shirt2: '#ffffff', number: 21 }, on: 'cs3', seat: 2, pose: 'sit' },
        { id: 'f1', seed: 970, female: true, opts: { wear: { o: 'blazer', c: '#1f2a44' } }, on: 'cs1', seat: 1, pose: 'sit' },
        { id: 'f2', seed: 971, opts: { wear: { o: 'polo', c: '#e08a2e' } }, on: 'cs1', seat: 2, pose: 'sit' },
        { id: 'f3', seed: 972, opts: { wear: { o: 'bomber', c: '#1d1f24' } }, on: 'cs2', seat: 3, pose: 'sit' },
      ],
      acts: [
        { id: 'court', t: 'Saha kenarından maç izle', ic: '🏀', at: 'cs2', seat: 1, pose: 'sit', with: [['gf', 2]], usd: 120, wk: 0.02,
          d: () => (pro() ? 'Moral +4 · Ün +0.3' : 'Moral +4'),
          run: (r) => {
            r.mo(4); love(r, 2);
            if (pro()) { fame(r, 0.3); post('daily', ['Saha kenarında harika bir maç!', 'Basketbol gecesi, tam bir şov.', 'Büyük maç, büyük atmosfer.'], 1.3); }
          } },
        { id: 'hoops', t: 'Pota atışı yap', ic: '⛹️', at: [17, 7], face: PI / 2, pose: 'cheer', d: () => 'Moral +2', run: (r) => { r.mo(2); } },
        { id: 'meet', t: 'Basketbolcularla tanış', ic: '🤝', at: 'npc:p1', pose: 'talk', ok: () => pro() || fameOk(), d: () => 'Ün +0.2 · Moral +2',
          run: (r) => { fame(r, 0.2); r.mo(2); post('daily', ['Parkenin yıldızlarıyla tanıştım.', 'Spor her dalıyla güzel.'], 1.2); } },
        { id: 'snack', t: 'Büfeden atıştırmalık', ic: '🌭', at: 'snack', pose: 'snack', usd: 8, d: () => 'Enerji +2 · Moral +1', run: (r) => { r.en(2); r.mo(1); } },
      ],
    },
  };

  Places.addDefs(DEFS, {
    gym: 'Spor salonuna gidiyorsun…', yoga: 'Yoga stüdyosuna gidiyorsun…', diet: 'Beslenme uzmanına gidiyorsun…', tattoo: 'Dövme stüdyosuna gidiyorsun…',
    gaming: 'Oyun salonuna gidiyorsun…', cinema: 'Sinemaya gidiyorsun…', arena: 'Arenaya gidiyorsun…',
  });
  Places.addPack('js/places-models-a.js');
})();
