// Mekân paketi F (haritadan gidilir, "şehir hayatı"): Çarşı, Lunapark, Koşu parkı, Yemek kamyonları.
// js/places.js'ten sonra yüklenir; tanımlar Places.addDefs ile, 3D modeller js/places-models-f.js (PlaceModels.extend, 'f_' önekli) ile eklenir.
// Hepsi açık alan: zemin örtüsü (f_g*) motorun kumunu ve denizini örter (water: 0); koşu parkında parkur 0. sıradadır ('shore' koşusu).
// Her aktivite motor tarafından 1 Yıldız Token harcar (js/tokens.js); burada yalnız etkiler tanımlanır.
(() => {
  if (typeof Places === 'undefined' || !Places.addDefs || !Places.util) return;
  const { T2, gf, pro } = Places.util;
  const PI = Math.PI;

  // ---------- küçük yardımcılar (sonuç satırına yazar) ----------
  const fame = (r, v) => { try { Player.addFame(Game.p, v); } catch (e) { /* yok */ } r.push(`${T2('Ün')} +${v}`); };
  const fans = (r, v) => { try { Player.addRel(Game.p, 'fans', v); } catch (e) { /* yok */ } r.push(`${T2('Taraftar')} +${v}`); };
  const rel = (r, key, v, lbl) => { try { Player.addRel(Game.p, key, v); } catch (e) { /* yok */ } r.push(`${T2(lbl)} +${v}`); };
  const love = (r, v) => { const g = gf(); if (!g) return; g.rel = Math.min(100, (g.rel || 0) + v); r.push(`${T2('İlişki')} +${v}`); };
  const tired = (r, v) => { try { Player.addEnergy(Game.p, -v); } catch (e) { /* yok */ } r.push(`${T2('Enerji')} -${v}`); };
  const post = (kind, list, boost) => {
    try { if (typeof Social !== 'undefined' && Social.post) Social.post(kind, T2(list[Math.floor(Math.random() * list.length)]), boost || 1); } catch (e) { /* yok */ }
  };
  // hafif antrenman (sahadaki antrenmanın yaklaşık üçte biri)
  function soft(r, stat, k) {
    let g = 0;
    try { g = Player.train(Game.p, stat, k, Game.facility()) || 0; } catch (e) { g = 0; }
    const lbl = (typeof STATS !== 'undefined' && STATS.find((x) => x.k === stat)) || { l: stat };
    r.push(`${T2(lbl.l)} +${g.toFixed(2)}`);
  }

  const DEFS = {
    f_bazaar: {
      // çarşı: arkada eski şehir cepheleri ve kapalı çarşı kapısı; iki sıra tenteli tezgâh, ortada koridor, önde çay bahçesi ve şadırvan
      k: 'f_bazaar', mk: 'f_bazaar', n: 'Çarşı', sub: 'Tezgâhlar, renkler, pazarlık', W: 20, D: 14, outdoor: true, water: 0, spawn: [10, 13], zoom: 0.6,
      items: [
        { id: 'ground', m: 'f_gbazaar', x: 0, y: 0, walk: true },
        { id: 'st1', m: 'f_stall', x: 1, y: 1, kind: 'fruit' }, { id: 'st2', m: 'f_stall', x: 5, y: 1, kind: 'spice' },
        { id: 'st3', m: 'f_stall', x: 9, y: 1, kind: 'textile' }, { id: 'st4', m: 'f_stall', x: 13, y: 1, kind: 'craft' },
        { id: 'cr1', m: 'f_crates', x: 4, y: 1 }, { id: 'cr2', m: 'f_crates', x: 12, y: 2 }, { id: 'cart', m: 'f_cart', x: 17, y: 1 }, { id: 'lamp1', m: 'f_lamp', x: 0, y: 4 },
        { id: 'st5', m: 'f_stall', x: 2, y: 5, r: 2, kind: 'veg' }, { id: 'st6', m: 'f_stall', x: 6, y: 5, r: 2, kind: 'nuts' }, { id: 'st7', m: 'f_stall', x: 10, y: 5, r: 2, kind: 'olive' },
        { id: 'cr3', m: 'f_crates', x: 9, y: 6 }, { id: 'lamp2', m: 'f_lamp', x: 19, y: 4 },
        { id: 'tt1', m: 'f_cafet', x: 14, y: 5 }, { id: 'tt2', m: 'f_cafet', x: 17, y: 6 }, { id: 'tt3', m: 'f_cafet', x: 15, y: 9 },
        { id: 'pl1', m: 'planter', x: 13, y: 8 }, { id: 'pl2', m: 'planter', x: 19, y: 9 },
        { id: 'fount', m: 'fountain', x: 5, y: 9 }, { id: 'tree1', m: 'f_tree', x: 1, y: 9, kind: 'plane' }, { id: 'tree2', m: 'f_tree', x: 10, y: 10, kind: 'plane' },
        { id: 'tree3', m: 'f_tree', x: 18, y: 12, kind: 'round' }, { id: 'lamp3', m: 'f_lamp', x: 8, y: 12 }, { id: 'cr4', m: 'f_crates', x: 0, y: 7 },
        { id: 'tt4', m: 'f_cafet', x: 13, y: 11 }, { id: 'cr5', m: 'f_crates', x: 4, y: 12 }, { id: 'cart2', m: 'f_cart', x: 1, y: 12 },
      ],
      npcs: [
        { id: 'sf', seed: 3101, look: { skin: '#c68b5e', hair: '#3a2414', style: 'short', beard: 'mustache' }, opts: { outfit: 'apron', shirt: '#eeeeea', pants: '#3a3d45' }, x: 2, y: 1, face: 0, pose: 'talk' },
        { id: 'sp', seed: 3102, look: { skin: '#e0ac7e', hair: '#7c7c7c', style: 'short', beard: 'full' }, opts: { outfit: 'apron', shirt: '#6b5a48', pants: '#2b2e36', old: true }, x: 6, y: 1, face: 0, pose: 'idle' },
        { id: 'sv', seed: 3103, female: true, look: { skin: '#e0ac7e', hair: '#5b3a1e', style: 'bun' }, opts: { outfit: 'apron', shirt: '#7a3428', pants: '#3a3d45' }, x: 3, y: 6, face: PI, pose: 'talk' },
        { id: 'stx', seed: 3104, female: true, opts: { outfit: 'shirt', shirt: '#2e4f7a', pants: '#2b2e36' }, x: 10, y: 1, face: 0, pose: 'idle' },
        { id: 'c1', seed: 3105, female: true, opts: { wear: { o: 'cardigan', c: '#8a7a62' } }, x: 3, y: 3, face: PI, pose: 'browse' },
        { id: 'c2', seed: 3106, opts: { wear: { o: 'linen', c: '#e6dcc6' }, acc: { sunglasses: '#1c1c22' } }, x: 11, y: 4, face: 0, pose: 'browse' },
        { id: 'c3', seed: 3107, opts: { wear: { o: 'polo', c: '#2f5a3a' } }, x: 8, y: 3, face: -PI / 2, pose: 'idle' },
        { id: 'cay', seed: 3108, look: { skin: '#c68b5e', hair: '#1d140e', style: 'short', beard: 'mustache' }, opts: { outfit: 'waiter' }, x: 16, y: 8, face: -PI / 2, pose: 'idle' },
        { id: 't1', seed: 3109, look: { skin: '#e0ac7e', hair: '#b9b9b9', style: 'short', beard: 'mustache' }, opts: { outfit: 'shirt', shirt: '#9ab8da', pants: '#3a3a3e', old: true }, on: 'tt1', seat: 0, pose: 'sittalk' },
        { id: 't2', seed: 3110, opts: { wear: { o: 'sweater', c: '#5a5f3a' } }, on: 'tt1', seat: 3, pose: 'sittalk' },
        { id: 'fan', seed: 3111, opts: { wear: { o: 'tee', c: '#b0322a' }, acc: { cap: '#b02a24' } }, x: 12, y: 11, face: PI * 0.75, pose: 'idle' },
      ],
      acts: [
        { id: 'browse', t: 'Tezgâhları gez', ic: '🧺', at: [10, 3], face: PI, pose: 'browse', d: () => 'Moral +2', run: (r) => { r.mo(2); } },
        { id: 'fruit', t: 'Taze meyve al', ic: '🍊', at: [2, 3], face: PI, pose: 'snack', usd: 4, d: () => 'Enerji +2 · Moral +1', run: (r) => { r.en(2); r.mo(1); } },
        { id: 'haggle', t: 'Baharatçıyla pazarlık et', ic: '🤝', at: 'npc:sp', pose: 'shake', d: () => 'Moral +3', run: (r) => { r.mo(3); } },
        { id: 'gift', t: 'Ailene hediye al', ic: '🎁', at: [14, 3], face: PI, pose: 'browse', usd: 40, wk: 0.004, d: () => 'Aile +3 · Moral +1', run: (r) => { r.fam(3); r.mo(1); } },
        { id: 'tea', t: 'Çay molası', ic: '🍵', at: 'tt2', seat: 0, pose: 'drink', usd: 2, d: () => 'Enerji +2 · Moral +2', run: (r) => { r.en(2); r.mo(2); } },
        { id: 'fans', t: 'Taraftarlarla fotoğraf', ic: '🤳', at: 'npc:fan', pose: 'selfie', ok: pro, d: () => 'Taraftar +2 · Ün +0.2',
          run: (r) => { fans(r, 2); fame(r, 0.2); post('daily', ['Çarşıda taraftarlarla güzel bir buluşma.', 'Pazar günü çarşı keyfi.', 'Renkler, kokular ve güzel insanlar.'], 1.2); } },
      ],
    },
    f_funfair: {
      // lunapark: arkada dev dönme dolap, atlıkarınca ve çarpışan araba pisti; önde nişan atma, pamuk şeker, oyuncak tezgâhı
      k: 'f_funfair', mk: 'f_funfair', n: 'Lunapark', sub: 'Dönme dolap, atlıkarınca, eğlence', W: 22, D: 16, outdoor: true, water: 0, spawn: [11, 15], zoom: 0.55,
      items: [
        { id: 'ground', m: 'f_gfair', x: 0, y: 0, walk: true },
        { id: 'wheel', m: 'f_wheel', x: 0, y: 0 }, { id: 'carou', m: 'f_carousel', x: 8, y: 1 }, { id: 'bump', m: 'f_bumper', x: 15, y: 1 },
        { id: 'lp1', m: 'f_lpole', x: 6, y: 5, kind: 'fair' }, { id: 'lp2', m: 'f_lpole', x: 13, y: 5, kind: 'fair' }, { id: 'lp3', m: 'f_lpole', x: 5, y: 13, kind: 'fair' }, { id: 'lp4', m: 'f_lpole', x: 20, y: 11, kind: 'fair' },
        { id: 'shoot', m: 'f_shoot', x: 1, y: 7 }, { id: 'hammer', m: 'f_hammer', x: 5, y: 7 }, { id: 'candy', m: 'f_candy', x: 8, y: 8 }, { id: 'toys', m: 'f_toys', x: 16, y: 7 }, { id: 'bal', m: 'f_balloons', x: 12, y: 8 },
        { id: 'ducks', m: 'f_ducks', x: 11, y: 11 }, { id: 'cart', m: 'f_cart', x: 1, y: 12 }, { id: 'kiosk', m: 'mkiosk', x: 20, y: 8 },
        { id: 'b1', m: 'mbench', x: 7, y: 11 }, { id: 'b2', m: 'mbench', x: 15, y: 12 },
        { id: 'tree1', m: 'f_tree', x: 21, y: 0, kind: 'pine' }, { id: 'tree2', m: 'f_tree', x: 21, y: 5 }, { id: 'tree3', m: 'f_tree', x: 0, y: 15 }, { id: 'tree4', m: 'f_tree', x: 21, y: 15, kind: 'pine' }, { id: 'tree5', m: 'f_tree', x: 0, y: 10, kind: 'pine' },
        { id: 'ticket', m: 'f_ticket', x: 18, y: 14 }, { id: 'pl1', m: 'planter', x: 0, y: 5 }, { id: 'pl2', m: 'planter', x: 14, y: 9 }, { id: 'bin', m: 'f_bins', x: 9, y: 13 },
      ],
      npcs: [
        { id: 'op', seed: 3201, look: { skin: '#c68b5e', hair: '#1d140e', style: 'short', beard: 'short' }, opts: { outfit: 'shirt', shirt: '#c8322b', pants: '#1d1f24', acc: { cap: '#1d1f24' } }, x: 6, y: 3, face: -PI * 0.6, pose: 'idle' },
        { id: 'sg', seed: 3202, opts: { outfit: 'apron', shirt: '#2b3a55', pants: '#1d1f24' }, x: 2, y: 7, face: 0, pose: 'talk' },
        { id: 'cv', seed: 3203, female: true, look: { skin: '#f1c8a4', hair: '#c8a25a', style: 'pony' }, opts: { outfit: 'apron', shirt: '#f2a0c0', pants: '#2b2e36' }, x: 8, y: 7, face: 0, pose: 'idle' },
        { id: 'k1', kind: 'kid', seed: 3204, on: 'bump', seat: 1, pose: 'sit' },
        { id: 'k2', kind: 'kid', seed: 3205, on: 'bump', seat: 2, pose: 'sit' },
        { id: 'ty', seed: 3206, opts: { outfit: 'apron', shirt: '#9b6bff', pants: '#1d1f24' }, x: 17, y: 7, face: 0, pose: 'idle' },
        { id: 'sh', seed: 3207, opts: { wear: { o: 'hoodie', c: '#2e4f7a' } }, x: 3, y: 9, face: PI, pose: 'arcade' },
        { id: 'p1', seed: 3208, female: true, opts: { outfit: 'dress', shirt: '#e04f8a' }, x: 10, y: 9, face: PI / 2, pose: 'talk' },
        { id: 'p2', seed: 3209, opts: { wear: { o: 'denimjk', c: '#3f6496' } }, x: 11, y: 9, face: -PI / 2, pose: 'talk' },
        { id: 'k3', kind: 'kid', seed: 3210, x: 13, y: 11, face: -PI / 2, pose: 'cheer' },
      ],
      acts: [
        { id: 'wheel', t: 'Dönme dolaba bin', ic: '🎡', at: 'wheel', seat: 0, pose: 'sit', ok: () => !gf(), usd: 8, d: () => 'Moral +4 · Enerji +1', run: (r) => { r.mo(4); r.en(1); } },
        { id: 'wheelgf', t: 'Sevgilinle dönme dolap', ic: '💞', at: 'wheel', seat: 0, pose: 'sittalk', with: [['gf', 1]], ok: () => !!gf(), usd: 16, wk: 0.002, d: () => 'İlişki +4 · Moral +3',
          run: (r) => { love(r, 4); r.mo(3); const g = gf(); if (g && Math.random() < 0.35) post('couple', [`${g.name} ile dönme dolapta, şehir ayaklarımızın altında.`], 1.2); } },
        { id: 'shoot', t: 'Nişan atma oyunu', ic: '🎯', at: [2, 9], face: PI, pose: 'arcade', usd: 4, d: () => 'Moral +2 · Belki ödül',
          run: (r) => { r.mo(2); if (Math.random() < 0.4) { r.push(T2('Peluş ayı kazandın')); r.mo(1); } } },
        { id: 'candy', t: 'Pamuk şeker al', ic: '🍭', at: [8, 9], face: PI, pose: 'snack', usd: 3, d: () => 'Enerji +1 · Moral +2', run: (r) => { r.en(1); r.mo(2); } },
        { id: 'bump', t: 'Çarpışan araba', ic: '🚗', at: 'bump', seat: 0, pose: 'sit', usd: 5, d: () => 'Moral +3 · Enerji -1', run: (r) => { r.mo(3); tired(r, 1); } },
        { id: 'toys', t: 'Çocuklara oyuncak hediye et', ic: '🧸', at: [17, 9], face: PI, pose: 'wave', usd: 25, wk: 0.003, d: () => 'Taraftar +2 · Moral +3',
          run: (r) => { fans(r, 2); r.mo(3); if (Math.random() < 0.4) post('life', ['Lunaparkta çocuklara oyuncak dağıttık. Gülümsemeleri her şeye değer.', 'Bugün minik taraftarlarla lunaparktaydık.'], 1.3); } },
      ],
    },
    f_runpark: {
      // koşu parkı: arkada göl ve kıyı boyunca kauçuk parkur (0. sıra), açık hava spor aletleri, ısınma noktası, banklar, çiçek tarhları
      k: 'f_runpark', mk: 'f_runpark', n: 'Koşu parkı', sub: 'Göl kenarında kondisyon', W: 22, D: 16, outdoor: true, water: 0, spawn: [11, 15], zoom: 0.55,
      items: [
        { id: 'ground', m: 'f_gpark', x: 0, y: 0, walk: true },
        { id: 'mat', m: 'f_gymmat', x: 1, y: 3, walk: true }, { id: 'bars', m: 'f_bars', x: 1, y: 3 }, { id: 'ogym', m: 'f_ogym', x: 4, y: 3 },
        { id: 'warm', m: 'f_warm', x: 8, y: 4 }, { id: 'board', m: 'f_board', x: 7, y: 4 },
        { id: 'b1', m: 'f_pbench', x: 13, y: 2, r: 2 }, { id: 'b2', m: 'f_pbench', x: 17, y: 2, r: 2 },
        { id: 'lamp1', m: 'f_lamp', x: 15, y: 2 }, { id: 'lamp2', m: 'f_lamp', x: 6, y: 2 }, { id: 'lamp3', m: 'f_lamp', x: 20, y: 9 },
        { id: 'fl1', m: 'f_flowers', x: 13, y: 6 }, { id: 'fl2', m: 'f_flowers', x: 7, y: 12 }, { id: 'dfount', m: 'f_dfount', x: 19, y: 5 },
        { id: 'kiosk', m: 'mkiosk', x: 18, y: 12 }, { id: 'b3', m: 'f_pbench', x: 15, y: 12 },
        { id: 't1', m: 'f_tree', x: 21, y: 2 }, { id: 't2', m: 'f_tree', x: 3, y: 8, kind: 'plane' }, { id: 't3', m: 'f_tree', x: 16, y: 7, kind: 'pine' },
        { id: 't4', m: 'f_tree', x: 1, y: 13 }, { id: 't5', m: 'f_tree', x: 21, y: 14, kind: 'pine' }, { id: 't6', m: 'f_tree', x: 9, y: 8 }, { id: 't7', m: 'f_tree', x: 4, y: 12, kind: 'pine' },
        { id: 't8', m: 'f_tree', x: 20, y: 6, kind: 'plane' }, { id: 't9', m: 'f_tree', x: 7, y: 14 }, { id: 't10', m: 'f_tree', x: 14, y: 14, kind: 'pine' }, { id: 'fl3', m: 'f_flowers', x: 18, y: 3 }, { id: 'b4', m: 'f_pbench', x: 4, y: 10 },
      ],
      npcs: [
        { id: 'r1', seed: 3301, female: true, look: { skin: '#f1c8a4', hair: '#8a5a2b', style: 'pony' }, opts: { wear: { o: 'track', c: '#1d2b55' }, acc: { headband: '#eeeeea' } }, x: 4, y: 1, face: -PI / 2, pose: 'run' },
        { id: 'lf', seed: 3302, look: { skin: '#9a6440', hair: '#1d140e', style: 'buzz', beard: 'short' }, opts: { wear: { o: 'tee', c: '#141518' } }, x: 3, y: 5, face: PI, pose: 'lift' },
        { id: 'tr', seed: 3303, look: { skin: '#c68b5e', hair: '#1d140e', style: 'fade' }, opts: { wear: { o: 'track', c: '#6a1a24' }, acc: { cap: '#1d1f24' } }, x: 11, y: 6, face: -PI * 0.75, pose: 'talk' },
        { id: 'o1', seed: 3304, look: { skin: '#e0ac7e', hair: '#b9b9b9', style: 'short' }, opts: { wear: { o: 'cardigan', c: '#6b5a48' }, old: true, glasses: true }, on: 'b1', seat: 0, pose: 'sit' },
        { id: 'o2', seed: 3305, female: true, look: { skin: '#e0ac7e', hair: '#d9d6cf', style: 'bun' }, opts: { wear: { o: 'cardigan', c: '#3a4a5a' }, old: true }, on: 'b1', seat: 1, pose: 'sittalk' },
        { id: 's1', seed: 3306, female: true, opts: { wear: { o: 'track', c: '#2f5a3a' } }, x: 12, y: 9, face: 0.6, pose: 'stretch' },
        { id: 'r2', seed: 3307, opts: { wear: { o: 'tee', c: '#2a5fb8' }, acc: { sunglasses: '#1c1c22' } }, x: 0, y: 9, face: PI, pose: 'run' },
        { id: 'mo', seed: 3308, female: true, opts: { wear: { o: 'denimjk', c: '#7a8fa8' } }, x: 18, y: 9, face: -PI * 0.7, pose: 'idle' },
        { id: 'k1', kind: 'kid', seed: 3309, x: 17, y: 10, face: PI * 0.3, pose: 'cheer' },
        { id: 'fan', seed: 3310, opts: { wear: { o: 'hoodie', c: '#b0322a' }, acc: { cap: '#b02a24' } }, x: 12, y: 12, face: PI * 0.8, pose: 'idle' },
      ],
      acts: [
        { id: 'run', t: 'Parkurda koş', ic: '🏃', at: 'shore', pose: 'run', train: 'stamina', d: () => 'Dayanıklılık · Moral +2 · Enerji -4',
          run: (r) => { soft(r, 'stamina', 0.35); r.mo(2); tired(r, 4); } },
        { id: 'bars', t: 'Açık hava aletleri', ic: '💪', at: [2, 4], face: PI, pose: 'lift', train: 'physical', d: () => 'Güç · Enerji -3', run: (r) => { soft(r, 'physical', 0.3); tired(r, 3); } },
        { id: 'stretch', t: 'Çimlerde esneme', ic: '🤸', at: [14, 9], face: PI * 0.75, pose: 'stretch', d: () => 'Enerji +3 · Moral +1', run: (r) => { r.en(3); r.mo(1); } },
        { id: 'bench', t: 'Göl kenarında dinlen', ic: '🪑', at: 'b2', seat: 0, pose: 'sit', d: () => 'Enerji +3 · Moral +2', run: (r) => { r.en(3); r.mo(2); } },
        { id: 'team', t: 'Takım arkadaşlarınla koşu', ic: '👟', at: 'warm', seat: 1, pose: 'stretch', with: [['mate', 0], ['mate', 2]], ok: pro, d: () => 'Takım +2 · Moral +3 · Enerji -2',
          run: (r) => { rel(r, 'team', 2, 'Takım'); r.mo(3); tired(r, 2); } },
        { id: 'group', t: 'Arkadaşlarınla koşu', ic: '👟', at: 'warm', seat: 1, pose: 'stretch', with: [['mate', 0], ['mate', 2]], ok: () => !pro(), d: () => 'Moral +4 · Enerji -2', run: (r) => { r.mo(4); tired(r, 2); } },
        { id: 'fans', t: 'Taraftarlara el salla', ic: '👋', at: 'npc:fan', pose: 'wave', ok: pro, d: () => 'Taraftar +2 · Moral +1', run: (r) => { fans(r, 2); r.mo(1); } },
      ],
    },
    f_foodtrucks: {
      // yemek kamyonları meydanı: arkada tuğla depo duvarı ve duvar resmi; dört kamyon, piknik masaları, ışık zinciri, sokak müzisyeni
      k: 'f_foodtrucks', mk: 'f_foodtrucks', n: 'Yemek kamyonları', sub: 'Sokak lezzetleri ve canlı müzik', W: 20, D: 14, outdoor: true, water: 0, spawn: [10, 13], zoom: 0.6,
      items: [
        { id: 'ground', m: 'f_gyard', x: 0, y: 0, walk: true },
        { id: 'tr1', m: 'f_truck', x: 1, y: 1, kind: 'grill' }, { id: 'tr2', m: 'f_truck', x: 5, y: 1, kind: 'wrap' }, { id: 'tr3', m: 'f_truck', x: 9, y: 1, kind: 'noodle' }, { id: 'tr4', m: 'f_truck', x: 13, y: 1, kind: 'sweet' },
        // ışık zinciri direkleri (places-models-f.js YARD_POLES ile aynı kareler)
        { id: 'lp1', m: 'f_lpole', x: 0, y: 4 }, { id: 'lp2', m: 'f_lpole', x: 19, y: 4 }, { id: 'lp3', m: 'f_lpole', x: 0, y: 12 }, { id: 'lp4', m: 'f_lpole', x: 19, y: 12 },
        { id: 't1', m: 'f_picnic', x: 2, y: 5 }, { id: 't2', m: 'f_picnic', x: 6, y: 5, col: '#8a6a4a' }, { id: 't3', m: 'f_picnic', x: 10, y: 5 },
        { id: 't4', m: 'f_picnic', x: 4, y: 9, col: '#8a6a4a' }, { id: 't5', m: 'f_picnic', x: 8, y: 9 }, { id: 't6', m: 'f_picnic', x: 12, y: 9, col: '#8a6a4a' },
        { id: 'busk', m: 'f_busk', x: 18, y: 7 }, { id: 'hb1', m: 'f_hbar', x: 16, y: 10 }, { id: 'hb2', m: 'f_hbar', x: 15, y: 5 }, { id: 'hb3', m: 'f_hbar', x: 18, y: 10 },
        { id: 'cr1', m: 'f_crates', x: 19, y: 6 }, { id: 'af1', m: 'f_aframe', x: 4, y: 3 }, { id: 'af2', m: 'f_aframe', x: 12, y: 3 }, { id: 't7', m: 'f_picnic', x: 2, y: 11 }, { id: 'pl3', m: 'planter', x: 0, y: 1 }, { id: 'pl4', m: 'planter', x: 16, y: 13 }, { id: 'tree1', m: 'f_tree', x: 0, y: 13, kind: 'round' },
        { id: 'bins', m: 'f_bins', x: 17, y: 1 }, { id: 'pl1', m: 'planter', x: 18, y: 1 }, { id: 'pl2', m: 'planter', x: 0, y: 8 },
      ],
      npcs: [
        { id: 'bt', seed: 3401, look: { skin: '#c68b5e', hair: '#1d140e', style: 'short', beard: 'short' }, opts: { outfit: 'apron', shirt: '#1d1f24', pants: '#1d1f24', acc: { cap: '#c8322b' } }, x: 2, y: 2, face: 0, pose: 'cook' },
        { id: 'bar', seed: 3402, female: true, look: { skin: '#e0ac7e', hair: '#3a2414', style: 'bun' }, opts: { outfit: 'apron', shirt: '#2f8f5a', pants: '#1d1f24' }, x: 6, y: 2, face: 0, pose: 'idle' },
        { id: 'bart', seed: 3403, look: { skin: '#f1c8a4', hair: '#5b3a1e', style: 'side' }, opts: { outfit: 'apron', shirt: '#f2a93a', pants: '#1d1f24' }, x: 10, y: 2, face: 0, pose: 'cook' },
        { id: 'barista', seed: 3404, female: true, look: { skin: '#9a6440', hair: '#1d140e', style: 'pony' }, opts: { outfit: 'apron', shirt: '#e86aa8', pants: '#1d1f24' }, x: 14, y: 2, face: 0, pose: 'idle' },
        { id: 'c1', seed: 3405, female: true, opts: { wear: { o: 'denimjk', c: '#3f6496' } }, on: 't1', seat: 0, pose: 'eat' },
        { id: 'c2', seed: 3406, opts: { wear: { o: 'hoodie', c: '#5a5f6b' } }, on: 't1', seat: 3, pose: 'eat' },
        { id: 'c3', seed: 3407, opts: { wear: { o: 'street', c: '#e9e8e2' } }, on: 't3', seat: 1, pose: 'sittalk' },
        { id: 'c4', seed: 3408, female: true, opts: { outfit: 'dress', shirt: '#2f8f8a' }, on: 't6', seat: 2, pose: 'eat' },
        { id: 'mus', seed: 3409, look: { skin: '#e0ac7e', hair: '#3a2414', style: 'long', beard: 'stubble' }, opts: { wear: { o: 'leather', c: '#4a2a1a' } }, x: 17, y: 7, face: -PI / 2, pose: 'play' },
        { id: 'q1', seed: 3410, opts: { wear: { o: 'bomber', c: '#4a5a3a' } }, x: 11, y: 3, face: PI, pose: 'idle' },
        { id: 'dr', seed: 3411, female: true, opts: { wear: { o: 'floral', c: '#d9a03a' } }, x: 17, y: 10, face: -PI / 2, pose: 'drink' },
      ],
      acts: [
        { id: 'street', t: 'Sokak lezzeti al', ic: '🌯', at: [6, 3], face: PI, pose: 'snack', usd: 6, d: () => 'Enerji +2 · Moral +1', run: (r) => { r.en(2); r.mo(1); } },
        { id: 'eat', t: 'Masada yemek ye', ic: '🍔', at: 't2', seat: 0, pose: 'eat', usd: 12, wk: 0.001, d: () => 'Enerji +4 · Moral +2', run: (r) => { r.en(4); r.mo(2); } },
        { id: 'team', t: 'Takım arkadaşlarınla yemek', ic: '🍕', at: 't5', seat: 0, pose: 'eat', with: [['mate', 2], ['mate', 3]], ok: pro, usd: 30, wk: 0.003, d: () => 'Takım +2 · Moral +3 · Enerji +2',
          run: (r) => { rel(r, 'team', 2, 'Takım'); r.mo(3); r.en(2); } },
        { id: 'friends', t: 'Arkadaşlarınla yemek', ic: '🍕', at: 't5', seat: 0, pose: 'eat', with: [['mate', 2], ['mate', 3]], ok: () => !pro(), usd: 15, d: () => 'Moral +4 · Enerji +2', run: (r) => { r.mo(4); r.en(2); } },
        { id: 'sweet', t: 'Tatlı ve kahve', ic: '🧇', at: [14, 3], face: PI, pose: 'drink', usd: 5, d: () => 'Enerji +2 · Moral +2', run: (r) => { r.en(2); r.mo(2); } },
        { id: 'music', t: 'Sokak müzisyenini dinle', ic: '🎸', at: [15, 7], face: PI / 2, pose: 'clap', d: () => 'Moral +3', run: (r) => { r.mo(3); } },
      ],
    },
  };

  Places.addDefs(DEFS, {
    f_bazaar: 'Çarşıya gidiyorsun…', f_funfair: 'Lunaparka gidiyorsun…', f_runpark: 'Koşu parkına gidiyorsun…', f_foodtrucks: 'Yemek kamyonlarına gidiyorsun…',
  });
  Places.addPack('js/places-models-f.js');
})();
