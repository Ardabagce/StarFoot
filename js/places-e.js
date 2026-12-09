// 3D mekânlar (paket E, kültür & sanat): Şehir müzesi, Kitapçı-kafe, Sanat galerisi, Tiyatro.
// js/places.js'ten sonra yüklenir; tanımlar Places.addDefs ile, modeller js/places-models-e.js (PlaceModels.extend, 'e_' önekli) ile eklenir.
// Her aktivite motor tarafından 1 Yıldız Token harcatır; burada yalnız etkiler tanımlanır. Bütün eserler ve sergiler kurgusaldır.
(() => {
  if (typeof Places === 'undefined' || !Places.addDefs || !Places.util) return;
  const { T2, S, gf, pro, adult } = Places.util;
  const PI = Math.PI;

  // ---------- küçük yardımcılar (sonuç satırına yazar) ----------
  const fame = () => (Game.p.fame || 0);
  const addFame = (r, v) => { try { Player.addFame(Game.p, v); } catch (e) { /* yok */ } r.push(`${T2('Ün')} +${v}`); };
  const fans = (r, v) => { try { Player.addRel(Game.p, 'fans', v); } catch (e) { /* yok */ } r.push(`${T2('Taraftar')} +${v}`); };
  const energy = (r, v) => { try { Player.addEnergy(Game.p, v); } catch (e) { /* yok */ } r.push(`${T2('Enerji')} ${v > 0 ? '+' : ''}${v}`); };
  const love = (r, v) => { const g = gf(); if (!g) return; g.rel = Math.min(100, (g.rel || 0) + v); r.push(`${T2('İlişki')} +${v}`); };
  const post = (kind, txt, boost) => { try { if (typeof Social !== 'undefined' && Social.post) Social.post(kind, T2(txt), boost || 1); } catch (e) { /* yok */ } };
  const pickOne = (a) => a[Math.floor(Math.random() * a.length) % a.length];
  // galeriden alınan eserler (kayıt: Game.state.places.art)
  function collect(r) {
    let n = 1;
    try { const h = S(); h.art = (+h.art || 0) + 1; n = h.art; } catch (e) { /* yok */ }
    r.push(`${T2('Koleksiyonundaki eser')}: ${n}`);
  }

  const DEFS = {
    e_museum: {
      // şehir müzesi: duvarda yağlı boya tablolar, duvar vitrinleri, kaideler üzerinde heykeller, ortada kahraman heykeli,
      // futbol tarihi köşesi (eski forma, deri top, kramponlar), cam vitrinler, hatıra dükkânı, bilet bankosu, rehberli grup
      k: 'e_museum', mk: 'e_museum', n: 'Şehir müzesi', sub: 'Sanat, tarih ve futbol hafızası', W: 15, D: 11, spawn: [14, 10],
      floor: ['marble', '#e9e3d8'], wall: '#efe9df', wain: '#7a6a58', zones: [{ x: 4, y: 3, w: 6, d: 6, floor: ['marble', '#d9d0c2'] }],
      items: [
        { id: 'plantA', m: 'plant2', x: 0, y: 0 }, { id: 'pt1', m: 'e_mpaint', x: 1, y: 0, kind: 'land' }, { id: 'wc1', m: 'e_wcase', x: 3, y: 0 },
        { id: 'pt2', m: 'e_mpaint', x: 5, y: 0, kind: 'port' }, { id: 'plantB', m: 'plant2', x: 7, y: 0 }, { id: 'fc', m: 'e_fcorner', x: 8, y: 0 },
        { id: 'plantC', m: 'plant2', x: 11, y: 0 }, { id: 'tk', m: 'e_ticket', x: 12, y: 0 },
        { id: 'pt3', m: 'e_mpaint', x: 0, y: 2, r: 1, kind: 'sea' }, { id: 'wc2', m: 'e_wcase', x: 0, y: 4, r: 1 },
        { id: 'pt4', m: 'e_mpaint', x: 0, y: 6, r: 1, kind: 'city' }, { id: 'gift', m: 'e_gift', x: 0, y: 8, r: 1 }, { id: 'plantD', m: 'plant2', x: 0, y: 10 },
        { id: 's1', m: 'e_statue', x: 3, y: 3, kind: 'bust' }, { id: 's2', m: 'e_statue', x: 10, y: 4, kind: 'kick' },
        { id: 's3', m: 'e_statue', x: 3, y: 7, kind: 'think' }, { id: 's4', m: 'e_statue', x: 10, y: 7, kind: 'vase' },
        { id: 'big', m: 'e_bigstatue', x: 6, y: 4 }, { id: 'bench', m: 'e_mbench', x: 6, y: 7, r: 2 },
        { id: 'vt1', m: 'e_vitrine', x: 13, y: 4, kind: 'helmet' }, { id: 'vt2', m: 'e_vitrine', x: 13, y: 6, kind: 'coins' }, { id: 'vt3', m: 'e_vitrine', x: 9, y: 2, kind: 'ball' },
        { id: 'info', m: 'e_info', x: 12, y: 9 },
      ],
      npcs: [
        { id: 'tk', seed: 2101, female: true, look: { skin: '#e0ac7e', hair: '#3a2414', style: 'bun' }, opts: { outfit: 'shirt', shirt: '#1f2a44', pants: '#1d1f24' }, x: 13, y: 0, face: 0, pose: 'idle' },
        { id: 'guide', seed: 2102, female: true, look: { skin: '#c68b5e', hair: '#1d140e', style: 'pony' }, opts: { outfit: 'shirt', shirt: '#2a7f8a', pants: '#2b2e36', glasses: true }, x: 8, y: 5, face: 0.6, pose: 'talk' },
        { id: 'v1', seed: 2103, opts: { wear: { o: 'cardigan', c: '#8a7a62' }, old: true }, x: 8, y: 7, face: PI, pose: 'idle' },
        { id: 'v2', seed: 2104, female: true, opts: { wear: { o: 'denimjk', c: '#3f6496' } }, x: 9, y: 7, face: -2.6, pose: 'idle' },
        { id: 'grd', seed: 2105, look: { skin: '#9a6440', hair: '#1d140e', style: 'buzz', beard: 'short' }, opts: { outfit: 'shirt', shirt: '#2b2e36', pants: '#1d1f24' }, x: 11, y: 2, face: -2.4, pose: 'idle' },
        { id: 'v3', seed: 2106, female: true, opts: { wear: { o: 'sweater', c: '#b9a47a' } }, x: 1, y: 3, face: -PI / 2, pose: 'idle' },
        { id: 'v4', seed: 2107, opts: { wear: { o: 'blazer', c: '#2b3a55' }, glasses: true }, on: 'bench', seat: 0, pose: 'sit' },
        { id: 'kid', kind: 'kid', seed: 2108, x: 10, y: 1, face: PI, pose: 'look' },
        { id: 'par', seed: 2109, opts: { wear: { o: 'polo', c: '#2fae6b' } }, x: 11, y: 1, face: -2.8, pose: 'idle' },
      ],
      acts: [
        { id: 'look', t: 'Sergiyi gez', ic: '🏛️', at: [5, 5], face: PI / 2, pose: 'look', usd: 15, wk: 0.002, d: () => 'Moral +3', run: (r) => { r.mo(3); } },
        { id: 'tour', t: 'Rehberli tur', ic: '🎧', at: 'npc:guide', pose: 'talk', usd: 25, wk: 0.003, d: () => 'Moral +4 · Enerji +1', run: (r) => { r.mo(4); r.en(1); } },
        { id: 'gift', t: 'Hatıra dükkânı', ic: '🛍️', at: 'gift', pose: 'browse', usd: 30, wk: 0.003, d: () => 'Moral +2', run: (r) => { r.mo(2); } },
        { id: 'history', t: 'Futbol tarihi köşesi', ic: '⚽', at: 'fc', pose: 'think', d: () => 'Moral +3 · Ün +0.1',
          run: (r) => { r.mo(3); addFame(r, 0.1); if (Math.random() < 0.4) post('daily', pickOne(['Şehrin futbol tarihine saygı.', 'Eski formalar, eski hikâyeler. İlham verici.', 'Bugün müzede futbolun geçmişine yolculuk.']), 1.1); } },
        { id: 'notes', t: 'Notlar al', ic: '📝', at: 'bench', seat: 1, pose: 'read', d: () => 'Moral +2 · Enerji +1', run: (r) => { r.mo(2); r.en(1); } },
      ],
    },
    e_bookcafe: {
      // kitapçı-kafe: duvar boyu kitap rafları (biri tekerlekli merdivenli), pencere önünde okuma köşesi, halı üstünde koltuklar,
      // kitap masaları, imza masası ve kuyruk; sağda kafe: tezgâh (barista), pasta vitrini, küçük masalar, garson
      k: 'e_bookcafe', mk: 'e_bookcafe', n: 'Kitapçı-kafe', sub: 'Kitap, kahve ve sohbet', W: 14, D: 10, spawn: [13, 9],
      floor: ['wood', '#7a5638'], wall: '#efe3cf', wain: '#5a3e2a', win: [['x', 7.0, 1.4]],
      zones: [{ x: 8, y: 0, w: 6, d: 10, floor: ['tile', '#e8dcc8', 'rgba(110,80,50,.25)'] }],
      items: [
        { id: 'bs1', m: 'e_bshelf', x: 0, y: 0, kind: 'a' }, { id: 'bs2', m: 'e_bshelf', x: 3, y: 0, kind: 'ladder' },
        { id: 'arm3', m: 'e_armchair', x: 6, y: 0, col: '#2f4a6a' }, { id: 'lt1', m: 'e_ltable', x: 7, y: 0 },
        { id: 'plantA', m: 'plant2', x: 8, y: 0 }, { id: 'bar', m: 'e_counter', x: 9, y: 0 }, { id: 'plantB', m: 'plant2', x: 13, y: 0 },
        { id: 'bs3', m: 'e_bshelf', x: 0, y: 2, r: 1, kind: 'b' }, { id: 'bs4', m: 'e_bshelf', x: 0, y: 5, r: 1, kind: 'c' },
        { id: 'plantC', m: 'pplant', x: 0, y: 8 }, { id: 'plantD', m: 'plant2', x: 0, y: 9 },
        { id: 'rug', m: 'prug', x: 2, y: 3, walk: true }, { id: 'arm1', m: 'e_armchair', x: 2, y: 4, r: 1, col: '#3a1214' }, { id: 'lt2', m: 'e_ltable', x: 3, y: 3 },
        { id: 'arm2', m: 'e_armchair', x: 4, y: 4, r: 3, col: '#2f5a3a' },
        { id: 'bt1', m: 'e_btable', x: 6, y: 3, kind: 'a' }, { id: 'bt2', m: 'e_btable', x: 6, y: 6, kind: 'b' },
        { id: 'sd', m: 'e_sdesk', x: 2, y: 7 },
        { id: 't1', m: 'e_ctable', x: 9, y: 3 }, { id: 't2', m: 'e_ctable', x: 12, y: 3 }, { id: 't3', m: 'e_ctable', x: 9, y: 6 }, { id: 't4', m: 'e_ctable', x: 12, y: 6 },
      ],
      npcs: [
        { id: 'barista', seed: 2201, look: { skin: '#e0ac7e', hair: '#3a2414', style: 'topknot', beard: 'short' }, opts: { outfit: 'apron', shirt: '#2f5a3a', pants: '#1d1f24' }, x: 10, y: 0, face: 0, pose: 'idle' },
        { id: 'srv', seed: 2202, female: true, opts: { outfit: 'waiter' }, x: 11, y: 5, face: PI / 2, pose: 'idle' },
        { id: 'c1', seed: 2203, opts: { wear: { o: 'sweater', c: '#7a1f22' } }, on: 't1', seat: 0, pose: 'sittalk' },
        { id: 'c2', seed: 2204, female: true, opts: { wear: { o: 'cardigan', c: '#c9a24a' } }, on: 't1', seat: 1, pose: 'sittalk' },
        { id: 'c3', seed: 2205, female: true, opts: { wear: { o: 'linen', c: '#e6dcc6' }, glasses: true }, on: 't3', seat: 1, pose: 'sitread' },
        { id: 'c4', seed: 2206, opts: { wear: { o: 'hoodie', c: '#5a5f6b' } }, on: 'arm3', seat: 0, pose: 'sitread' },
        { id: 'c5', seed: 2207, female: true, opts: { wear: { o: 'sweater', c: '#2b3a55' } }, on: 'arm2', seat: 0, pose: 'sit' },
        { id: 'b1', seed: 2208, opts: { wear: { o: 'denimjk', c: '#3f6496' } }, x: 8, y: 3, face: -PI / 2, pose: 'browse' },
        { id: 'fan1', seed: 2209, opts: { wear: { o: 'varsity', c: '#6a1a24' } }, x: 2, y: 8, face: PI, pose: 'idle' },
        { id: 'fan2', kind: 'kid', seed: 2210, x: 3, y: 8, face: PI, pose: 'idle' },
      ],
      acts: [
        { id: 'browse', t: 'Kitap seç', ic: '📚', at: 'bt2', pose: 'browse', usd: 20, wk: 0.002, d: () => 'Moral +2', run: (r) => { r.mo(2); } },
        { id: 'read', t: 'Koltukta kitap oku', ic: '📖', at: 'arm1', seat: 0, pose: 'read', d: () => 'Moral +3 · Enerji +2', run: (r) => { r.mo(3); r.en(2); } },
        { id: 'coffee', t: 'Kahve iç', ic: '☕', at: 't2', seat: 0, pose: 'drink', usd: 6, d: () => 'Enerji +3 · Moral +1', run: (r) => { r.en(3); r.mo(1); } },
        { id: 'sign', t: 'Biyografin için imza günü', ic: '✍️', at: 'sd', seat: 0, pose: 'sign', ok: () => pro() && fame() >= 15, d: () => 'Taraftar +2 · Ün +0.3 · Moral +2',
          run: (r) => { fans(r, 2); addFame(r, 0.3); r.mo(2); post('daily', pickOne(['İmza gününe gelen herkese teşekkürler!', 'Kitabımı okuyan herkese sevgiler.', 'Uzun bir kuyruk, kocaman gülümsemeler.']), 1.3); } },
        { id: 'date', t: 'Sevgilinle kitap kahvesi', ic: '💞', at: 't4', seat: 0, pose: 'drink', with: [['gf', 1]], ok: () => !!gf(), usd: 15, wk: 0.002, d: () => 'İlişki +3 · Moral +2',
          run: (r) => { love(r, 3); r.mo(2); const g = gf(); if (g && Math.random() < 0.3) post('couple', `${g.name} ${T2('ile kitaplar arasında bir kahve.')}`, 1.1); } },
      ],
    },
    e_gallery: {
      // sanat galerisi: beyaz duvarlar, raylı spotlarla aydınlatılmış soyut eserler, iki yüzlü bölme duvar, kaidelerde heykeller,
      // büyük çelik halka heykel, açılış kokteyli masası (barmen + garson), banklar, küratör masası, sanatçı
      k: 'e_gallery', mk: 'e_gallery', n: 'Sanat galerisi', sub: 'Yeni sergi açılışı', W: 14, D: 10, spawn: [13, 9],
      floor: ['concrete', '#bfbab2'], wall: '#f6f5f1', wain: '#e6e4de',
      items: [
        { id: 'art1', m: 'e_art', x: 1, y: 0, kind: 'grid' }, { id: 'art2', m: 'e_art', x: 4, y: 0, kind: 'circles', style: 'sold' }, { id: 'art3', m: 'e_art', x: 7, y: 0, kind: 'blocks' },
        { id: 'cbar', m: 'e_cbar', x: 10, y: 0 }, { id: 'art4', m: 'e_art', x: 12, y: 0, kind: 'dots' },
        { id: 'art5', m: 'e_art', x: 0, y: 2, r: 1, kind: 'splash' }, { id: 'art6', m: 'e_art', x: 0, y: 5, r: 1, kind: 'stripes', style: 'sold' }, { id: 'plantA', m: 'bamboo', x: 0, y: 9 },
        { id: 'part', m: 'e_part', x: 4, y: 5, kind: 'waves' },
        { id: 'sc1', m: 'e_sculpt', x: 2, y: 7, kind: 'knot' }, { id: 'sc2', m: 'e_sculpt', x: 8, y: 3, kind: 'rings' }, { id: 'sc3', m: 'e_sculpt', x: 11, y: 4, kind: 'head' },
        { id: 'big', m: 'e_bigsculpt', x: 9, y: 6 },
        { id: 'gb1', m: 'e_gbench', x: 4, y: 2, r: 2 }, { id: 'gb2', m: 'e_gbench', x: 2, y: 2, r: 3 },
        { id: 'ht1', m: 'e_htable', x: 12, y: 4 }, { id: 'ht2', m: 'e_htable', x: 7, y: 8 },
        { id: 'desk', m: 'e_cdesk', x: 11, y: 8 },
      ],
      npcs: [
        { id: 'bar', seed: 2301, opts: { outfit: 'waiter' }, x: 10, y: 0, face: 0, pose: 'idle' },
        { id: 'srv', seed: 2302, female: true, opts: { outfit: 'waiter' }, x: 7, y: 5, face: PI / 2, pose: 'idle' },
        { id: 'cur', seed: 2303, female: true, look: { skin: '#f1c8a4', hair: '#1d140e', style: 'bun' }, opts: { wear: { o: 'blazer', c: '#141518' }, glasses: true }, x: 12, y: 7, face: -2.5, pose: 'idle' },
        { id: 'art', seed: 2304, look: { skin: '#c68b5e', hair: '#1d140e', style: 'curltop', beard: 'full' }, opts: { outfit: 'casual', shirt: '#c8632b', pants: '#2b2e36' }, x: 5, y: 6, face: 0.2, pose: 'talk' },
        { id: 'g1', seed: 2305, female: true, opts: { outfit: 'dress', shirt: '#1d1f24' }, x: 13, y: 4, face: -PI / 2, pose: 'drink' },
        { id: 'g2', seed: 2306, opts: { wear: { o: 'suit', c: '#2b3a55' } }, x: 12, y: 5, face: PI * 0.85, pose: 'talk' },
        { id: 'g3', seed: 2307, opts: { wear: { o: 'linen', c: '#eeeeea' } }, on: 'gb1', seat: 1, pose: 'sit' },
        { id: 'g4', seed: 2308, female: true, opts: { outfit: 'dress', shirt: '#7a2e4a' }, x: 3, y: 8, face: -2.36, pose: 'think' },
        { id: 'g5', seed: 2309, female: true, opts: { wear: { o: 'cardigan', c: '#8a7a62' } }, x: 1, y: 6, face: -PI / 2, pose: 'idle' },
      ],
      acts: [
        { id: 'look', t: 'Eserleri incele', ic: '🖼️', at: [8, 1], face: PI, pose: 'think', d: () => 'Moral +3', run: (r) => { r.mo(3); } },
        { id: 'cocktail', t: 'Açılış kokteyli', ic: '🥂', at: [10, 2], face: PI, pose: 'drink', ok: adult, usd: 20, wk: 0.002, d: () => 'Moral +3 · Enerji +1', run: (r) => { r.mo(3); r.en(1); } },
        { id: 'buy', t: 'Bir eser satın al', ic: '🎨', at: 'npc:cur', pose: 'shake', ok: adult, usd: 3000, wk: 0.1, d: () => 'Koleksiyonuna bir eser · Moral +4 · Ün +0.2',
          run: (r) => { collect(r); r.mo(4); addFame(r, 0.2); if (Math.random() < 0.5) post('life', pickOne(['Koleksiyonuma yeni bir eser kattım.', 'Sanatı desteklemek güzel.', 'Bu tabloyu görür görmez sevdim.']), 1.2); } },
        { id: 'artist', t: 'Sanatçıyla tanış', ic: '🤝', at: 'npc:art', pose: 'talk', d: () => 'Moral +2 · Ün +0.1', run: (r) => { r.mo(2); addFame(r, 0.1); } },
        { id: 'photo', t: 'Heykelle fotoğraf', ic: '📸', at: [9, 8], face: 0, pose: 'selfie', d: () => 'Ün +0.2 · Moral +1',
          run: (r) => { addFame(r, 0.2); r.mo(1); post('daily', pickOne(['Sanat dolu bir akşam.', 'Galeri açılışındayız.', 'Biraz da sanat.']), 1.1); } },
      ],
    },
    e_theatre: {
      // tiyatro: alçak sahne (fon perdesi, dekor, sahne ışıkları), toplanmış kırmızı kadife perdeler ve sütunlar, üç sıra koltuk,
      // sağda mermer fuaye: büfe (barmen), bilet gişesi (gişe görevlisi), ayaklı masalar, oyun afişleri, kanepe
      k: 'e_theatre', mk: 'e_theatre', n: 'Tiyatro', sub: 'Perde açılıyor', W: 16, D: 12, spawn: [13, 11],
      floor: ['carpet', '#4a0e18'], wall: '#24100f', wain: '#140708', zones: [{ x: 11, y: 0, w: 5, d: 12, floor: ['marble', '#e9e3d8'] }],
      items: [
        { id: 'stage', m: 'e_stage', x: 2, y: 0, walk: true }, { id: 'wingL', m: 'e_wing', x: 1, y: 0 }, { id: 'wingR', m: 'e_wing', x: 10, y: 0, kind: 'R' },
        { id: 'spk', m: 'speakers', x: 0, y: 0 },
        { id: 'rA', m: 'e_trow', x: 1, y: 4, r: 2 }, { id: 'rA2', m: 'e_trow', x: 6, y: 4, r: 2 },
        { id: 'rB', m: 'e_trow', x: 1, y: 6, r: 2 }, { id: 'rB2', m: 'e_trow', x: 6, y: 6, r: 2 },
        { id: 'rC', m: 'e_trow', x: 1, y: 8, r: 2 }, { id: 'rC2', m: 'e_trow', x: 6, y: 8, r: 2 },
        { id: 'buf', m: 'e_buffet', x: 11, y: 0 }, { id: 'box', m: 'e_box', x: 14, y: 0 },
        { id: 'ht1', m: 'e_htable', x: 12, y: 4, col: '#4a0a12' }, { id: 'ht2', m: 'e_htable', x: 14, y: 6, col: '#4a0a12' },
        { id: 'ps1', m: 'e_poster', x: 15, y: 3, kind: 'a' }, { id: 'ps2', m: 'e_poster', x: 15, y: 9, kind: 'b' }, { id: 'ps3', m: 'e_poster', x: 11, y: 9, kind: 'c', r: 1 },
        { id: 'sofa', m: 'leathersofa', x: 12, y: 10, col: '#3a0a10' },
      ],
      npcs: [
        { id: 'act1', seed: 2401, female: true, look: { skin: '#f1c8a4', hair: '#8a3a1e', style: 'long' }, opts: { outfit: 'dress', shirt: '#2a4a8a' }, x: 3, y: 1, face: 0.35, pose: 'talk' },
        { id: 'act2', seed: 2402, look: { skin: '#e0ac7e', hair: '#1d140e', style: 'slick', beard: 'mustache' }, opts: { wear: { o: 'suit', c: '#141518' } }, x: 7, y: 1, face: -0.35, pose: 'talk' },
        { id: 'ush', seed: 2403, opts: { outfit: 'shirt', shirt: '#7a1424', pants: '#1d1f24' }, x: 10, y: 5, face: -PI / 2, pose: 'idle' },
        { id: 'a1', seed: 2404, opts: { wear: { o: 'blazer', c: '#2b3a55' } }, on: 'rA2', seat: 1, pose: 'sit' },
        { id: 'a2', seed: 2405, female: true, opts: { outfit: 'dress', shirt: '#6a1a24' }, on: 'rA2', seat: 2, pose: 'sit' },
        { id: 'a3', seed: 2406, female: true, opts: { wear: { o: 'cardigan', c: '#8a7a62' } }, on: 'rB', seat: 0, pose: 'sit' },
        { id: 'bt', seed: 2407, opts: { outfit: 'waiter' }, x: 12, y: 0, face: 0, pose: 'idle' },
        { id: 'clk', seed: 2408, female: true, look: { skin: '#c68b5e', hair: '#1d140e', style: 'bun' }, opts: { outfit: 'shirt', shirt: '#2a0e14', pants: '#1d1f24' }, x: 14, y: 0, face: 0, pose: 'idle' },
        { id: 'f1', seed: 2409, opts: { wear: { o: 'suit', c: '#1f2a44' } }, x: 13, y: 6, face: PI / 2, pose: 'talk' },
        { id: 'f2', seed: 2410, female: true, opts: { outfit: 'dress', shirt: '#e9e2d0' }, x: 15, y: 6, face: -PI / 2, pose: 'drink' },
      ],
      acts: [
        { id: 'watch', t: 'Oyunu izle', ic: '🎭', at: 'rB', seat: 1, pose: 'clap', with: [['gf', 2]], usd: 40, wk: 0.004, d: () => (gf() ? 'Moral +4 · Enerji +1 · İlişki +2' : 'Moral +4 · Enerji +1'),
          run: (r) => { r.mo(4); r.en(1); love(r, 2); } },
        { id: 'backstage', t: 'Sahne arkası turu', ic: '🎬', at: [9, 1], face: PI / 2, pose: 'look', d: () => 'Moral +3', run: (r) => { r.mo(3); } },
        { id: 'drink', t: 'Fuayede içecek', ic: '🥤', at: 'ht1', pose: 'drink', usd: 8, d: () => 'Enerji +2 · Moral +1', run: (r) => { r.en(2); r.mo(1); } },
        { id: 'role', t: 'Sahnede kısa rol', ic: '🎤', at: [5, 1], face: 0, pose: 'mic', ok: () => pro() || fame() >= 10, d: () => 'Ün +0.3 · Taraftar +1 · Moral +3 · Enerji -2',
          run: (r) => { addFame(r, 0.3); fans(r, 1); r.mo(3); energy(r, -2); post('daily', pickOne(['Bu akşam sahnedeydim! Tiyatro bambaşka bir heyecan.', 'Kısa bir rol, büyük bir alkış.', 'Sahne tozu yuttum.']), 1.3); } },
        { id: 'snack', t: 'Büfeden atıştırmalık', ic: '🍫', at: 'buf', pose: 'snack', usd: 6, d: () => 'Enerji +2 · Moral +1', run: (r) => { r.en(2); r.mo(1); } },
      ],
    },
  };

  Places.addDefs(DEFS, {
    e_museum: 'Müzeye gidiyorsun…', e_bookcafe: 'Kitapçı-kafeye gidiyorsun…', e_gallery: 'Sanat galerisine gidiyorsun…', e_theatre: 'Tiyatroya gidiyorsun…',
  });
  Places.addPack('js/places-models-e.js');
})();
