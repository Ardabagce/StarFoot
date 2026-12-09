// Mekân paketi G (sosyal sorumluluk): Hayvan barınağı (g_shelter) ve Çocuk futbol okulu (g_fschool).
// js/places.js'ten sonra yüklenir; tanımlar Places.addDefs ile, 3D modeller js/places-models-g.js (PlaceModels.extend, 'g_' önekli) ile eklenir.
// Her aktivite motor tarafından 1 Yıldız Token harcar (js/tokens.js); özel deneyimler a.tok kadar. Burada yalnız etkiler tanımlanır.
// Kayıt: sahiplenilen hayvan Game.state.places.gx.pet içinde tutulur (kurgusal; yalnız sonuç satırı ve paylaşım için).
(() => {
  if (typeof Places === 'undefined' || !Places.addDefs || !Places.util) return;
  const { T2, S, pro } = Places.util;
  const PI = Math.PI;

  // ---------- küçük yardımcılar (sonuç satırına yazar) ----------
  const fame = () => (Game.p.fame || 0);
  const addFame = (r, v) => { try { Player.addFame(Game.p, v); } catch (e) { /* yok */ } r.push(`${T2('Ün')} +${v}`); };
  const fans = (r, v) => { try { Player.addRel(Game.p, 'fans', v); } catch (e) { /* yok */ } r.push(`${T2('Taraftar')} +${v}`); };
  const energy = (r, v) => { try { Player.addEnergy(Game.p, v); } catch (e) { /* yok */ } r.push(`${T2('Enerji')} ${v > 0 ? '+' : ''}${v}`); };
  const pickOne = (a) => a[Math.floor(Math.random() * a.length) % a.length];
  const post = (kind, txt, boost) => { try { if (typeof Social !== 'undefined' && Social.post) Social.post(kind, T2(txt), boost || 1); } catch (e) { /* yok */ } };
  const news = (txt, type) => { try { if (typeof Game.news === 'function') Game.news(txt, type || 'good'); } catch (e) { /* yok */ } };
  const me = () => { try { return Player.fullName(Game.p); } catch (e) { return Game.p.name || ''; } };
  function gx() { const h = S(); if (!h.gx || typeof h.gx !== 'object') h.gx = {}; return h.gx; }
  // sahiplenme: kurgusal bir can dostu (tür ve ad)
  const PETS = [['köpek', 'Karamel'], ['köpek', 'Zeytin'], ['köpek', 'Paşa'], ['kedi', 'Pamuk'], ['kedi', 'Tarçın'], ['kedi', 'Duman']];

  // ortak kıyafetler
  const VOL = (c) => ({ wear: { o: 'tee', c } }); // gönüllü tişörtü
  const KIT = (n, c, c2) => ({ outfit: 'kit', shirt: c || '#f2b632', shirt2: c2 || '#1f3b7a', number: n, kid: true, scale: 0.78, head: 1.15 }); // okul forması (çocuk)

  const DEFS = {
    g_shelter: {
      // hayvan barınağı: arkada köpek bölmeleri ve mama dolabı, sağ arkada camlı kedi odası, solda çitli oyun avlusu,
      // ortada yavru parkı ve "yuva arıyoruz" panosu, sağda veteriner köşesi, önde danışma / sahiplenme masası
      k: 'g_shelter', mk: 'g_shelter', n: 'Hayvan barınağı', sub: 'Can dostlarına gönüllü destek', W: 16, D: 12, spawn: [15, 11],
      floor: ['tile', '#dcdfd8', 'rgba(90,100,95,.28)'], wall: '#f3ecdc', wain: '#e0a24a', win: [['x', 13.5, 1.8], ['z', 8.5, 2.2]],
      zones: [{ x: 11, y: 0, w: 5, d: 4, floor: ['wood', '#c9a77c'] }, { x: 12, y: 5, w: 4, d: 4, floor: ['tile', '#eef3f4', 'rgba(110,140,150,.3)'] }],
      items: [
        // köpek bölmeleri (kind: köpeğin pozu, style: cins, col: tasma)
        { id: 'k1', m: 'g_kennel', x: 0, y: 0, kind: 'lie', style: 'lab', col: '#d8423a' }, { id: 'k2', m: 'g_kennel', x: 2, y: 0, kind: 'sit', style: 'terrier', col: '#3a7ab5' },
        { id: 'k3', m: 'g_kennel', x: 4, y: 0, kind: 'stand', style: 'spot', col: '#2fae6b' }, { id: 'k4', m: 'g_kennel', x: 6, y: 0, kind: 'sit', style: 'husky', col: '#e8b83a' },
        { id: 'food', m: 'g_food', x: 8, y: 0 },
        // kedi odası (cam bölme, açık kapı)
        { id: 'glassL', m: 'g_glass', x: 10, y: 0, r: 1 }, { id: 'glassF', m: 'g_glass', x: 12, y: 4 }, { id: 'cdoor', m: 'g_catdoor', x: 11, y: 4, walk: true },
        { id: 'tree1', m: 'g_cattree', x: 11, y: 0 }, { id: 'cwall', m: 'g_catwall', x: 12, y: 0 }, { id: 'tree2', m: 'g_cattree', x: 15, y: 0, kind: 'b', col: '#9fb4c4' },
        { id: 'cbed', m: 'g_catbed', x: 14, y: 0 }, { id: 'cush', m: 'g_cushion', x: 13, y: 2 }, { id: 'cat1', m: 'g_cat', x: 14, y: 2, kind: 'loaf', style: 'tabby' },
        { id: 'cat2', m: 'g_cat', x: 12, y: 1, kind: 'sit', style: 'white' }, { id: 'cat3', m: 'g_cat', x: 15, y: 3, kind: 'curl', style: 'calico' },
        // sol duvar: yıkama küveti, tasma askılığı; oyun avlusu
        { id: 'wash', m: 'g_wash', x: 0, y: 2, r: 1 }, { id: 'leash', m: 'g_leash', x: 0, y: 4, r: 1 },
        { id: 'turf', m: 'g_turf', x: 0, y: 6, walk: true }, { id: 'fenceT', m: 'g_fence4', x: 0, y: 5 }, { id: 'gate', m: 'g_gate', x: 4, y: 5, walk: true }, { id: 'fenceR', m: 'g_fence', x: 5, y: 6, r: 1 },
        { id: 'dh', m: 'g_doghouse', x: 0, y: 11 }, { id: 'agil', m: 'g_agility', x: 2, y: 11 },
        { id: 'dog1', m: 'g_dog', x: 1, y: 7, kind: 'stand', style: 'lab', col: '#e86a8a' }, { id: 'dog2', m: 'g_dog', x: 4, y: 9, kind: 'sit', style: 'beagle', col: '#2f6fb5' },
        { id: 'dog3', m: 'g_dog', x: 3, y: 7, kind: 'stand', style: 'terrier', col: '#e8b83a' },
        // orta: yavru parkı, pano, bank
        { id: 'pen', m: 'g_puppen', x: 7, y: 6 }, { id: 'adopt', m: 'g_adopt', x: 6, y: 3 }, { id: 'bench', m: 'mbench', x: 6, y: 11, r: 2 },
        { id: 'plantA', m: 'g_plant', x: 9, y: 3 }, { id: 'plantB', m: 'g_plant', x: 15, y: 9, col: '#3a7ab5' },
        // veteriner köşesi ve danışma
        { id: 'vetcab', m: 'g_vetcab', x: 14, y: 5 }, { id: 'vet', m: 'g_vettable', x: 13, y: 7 },
        { id: 'desk', m: 'g_rdesk', x: 9, y: 9 }, { id: 'water', m: 'watercooler', x: 12, y: 5 },
      ],
      npcs: [
        { id: 'mgr', seed: 3101, look: { skin: '#c68b5e', hair: '#3a2414', style: 'short', beard: 'short' }, opts: { outfit: 'shirt', shirt: '#5a8a4a', pants: '#2b2e36' }, x: 12, y: 10, face: 2.6, pose: 'talk' },
        { id: 'rec', seed: 3102, female: true, look: { skin: '#f1c8a4', hair: '#8a5a2b', style: 'pony' }, opts: VOL('#e0a24a'), on: 'desk', seat: 0, pose: 'sittalk' },
        { id: 'vetd', seed: 3103, female: true, look: { skin: '#e0ac7e', hair: '#1d140e', style: 'bun' }, opts: { outfit: 'shirt', shirt: '#f4f4f2', pants: '#2b6f7a', glasses: true }, x: 12, y: 7, face: PI / 2, pose: 'idle' },
        { id: 'v1', seed: 3104, opts: VOL('#e0a24a'), x: 2, y: 9, face: 2.5, pose: 'cheer' },
        { id: 'v2', seed: 3105, female: true, opts: VOL('#2fae6b'), x: 7, y: 2, face: PI, pose: 'tray' },
        { id: 'v3', seed: 3106, female: true, look: { skin: '#c68b5e', hair: '#1d140e', style: 'long' }, opts: VOL('#e0a24a'), x: 14, y: 3, face: -2.4, pose: 'idle' },
        { id: 'fam', seed: 3107, female: true, opts: { wear: { o: 'cardigan', c: '#8a7a62' } }, on: 'bench', seat: 1, pose: 'sit' },
        { id: 'vis', seed: 3108, opts: { wear: { o: 'denimjk', c: '#3f6496' } }, x: 6, y: 8, face: PI / 2, pose: 'idle' },
        { id: 'kid', kind: 'kid', seed: 3109, x: 9, y: 7, face: -PI / 2, pose: 'cheer' },
      ],
      acts: [
        { id: 'walk', t: 'Köpekleri gezdir', ic: '🐕', at: [2, 8], face: PI / 2, pose: 'walk', d: () => 'Moral +5 · Enerji -3',
          run: (r) => { r.mo(5); energy(r, -3); } },
        { id: 'feed', t: 'Mama dağıt', ic: '🥣', at: 'k3', face: PI, pose: 'tray', d: () => 'Moral +3 · Taraftar +1',
          run: (r) => { r.mo(3); fans(r, 1); } },
        { id: 'cats', t: 'Kedileri sev', ic: '🐈', at: 'cush', seat: 0, pose: 'sit', d: () => 'Moral +4 · Enerji +2',
          run: (r) => { r.mo(4); r.en(2); } },
        { id: 'donate', t: 'Barınağa bağış yap', ic: '💝', at: 'npc:mgr', pose: 'shake', usd: 300, wk: 0.05, d: () => 'Taraftar +3 · Ün +0.3 · Moral +3',
          run: (r) => { fans(r, 3); addFame(r, 0.3); r.mo(3); post('life', pickOne(['Barınaktaki dostlarımız için küçük bir destek. Siz de unutmayın!', 'Mama, ilaç ve sıcak bir yuva: her katkı önemli.']), 1.4); } },
        { id: 'adopt', t: 'Bir can dostu sahiplen', ic: '🏡', at: 'desk', seat: 1, pose: 'sign', tok: 2, once: true, usd: 150, wk: 0.01,
          d: () => 'Tek seferlik · Moral +10 · Aile +3 · Taraftar +4',
          run: (r) => {
            const pt = pickOne(PETS), g = gx(); g.pet = pt[1]; g.petKind = pt[0];
            r.push(`${T2('Yeni dostun')}: ${pt[1]} (${T2(pt[0])})`); r.mo(10); r.fam(3); fans(r, 4);
            news(`🏡 ${T2(`${me()} barınaktan bir can dostu sahiplendi: ${pt[1]}`)}`, 'good');
            post('life', `${T2('Ailemizin yeni üyesiyle tanışın:')} ${pt[1]}! ${T2('Satın alma, sahiplen.')} 🐾`, 1.8);
          } },
        { id: 'share', t: 'Sosyal medyada paylaş', ic: '📸', at: 'pen', pose: 'selfie', d: () => 'Taraftar +2 · Ün +0.2 · Paylaşım',
          run: (r) => { fans(r, 2); addFame(r, 0.2); post('daily', pickOne(['Bugün barınaktaydım. Bu tatlı yavrular yuva arıyor!', 'Sahiplenmek bir hayat kurtarır. Barınakları ziyaret edin.', 'Gönüllü olmak çok güzel bir duygu.']), 1.5); } },
      ],
    },
    g_fschool: {
      // çocuk futbol okulu: çim saha, çocuk kalesi ve penaltı noktası, slalom ve mini kaleler, çeviklik merdiveni,
      // konteyner ofis, veli tribünü, imza masası, mezuniyet / kupa töreni alanı
      k: 'g_fschool', mk: 'g_fschool', n: 'Çocuk futbol okulu', sub: 'Geleceğin yıldızlarıyla bir gün', W: 21, D: 16, outdoor: true, grass: true, spawn: [20, 15], zoom: 0.55,
      items: [
        { id: 'goal', m: 'g_kgoal', x: 9, y: 0 }, { id: 'hut', m: 'g_hut', x: 16, y: 0 }, { id: 'bibs', m: 'g_bibs', x: 15, y: 0 }, { id: 'board', m: 'tboard', x: 14, y: 2 },
        { id: 'fl1', m: 'floodlight', x: 0, y: 0 }, { id: 'fl2', m: 'floodlight', x: 20, y: 3 },
        { id: 'mg1', m: 'g_mgoal', x: 1, y: 5 }, { id: 'mg2', m: 'g_mgoal', x: 5, y: 5, col: '#3fa9ff' },
        { id: 'slalom', m: 'g_slalom', x: 2, y: 7, walk: true }, { id: 'ladder', m: 'ladder', x: 8, y: 7, walk: true }, { id: 'cones', m: 'cones', x: 11, y: 8, walk: true },
        { id: 'bag1', m: 'g_ballbag', x: 5, y: 12 }, { id: 'bag2', m: 'g_ballbag', x: 14, y: 5 }, { id: 'water', m: 'wateresk', x: 15, y: 5 },
        { id: 'mg3', m: 'g_mgoal', x: 7, y: 11, r: 1, col: '#f2b632' }, { id: 'mg4', m: 'g_mgoal', x: 13, y: 11, r: 3, col: '#f2b632' }, { id: 'kb', m: 'g_kbench', x: 9, y: 15, r: 2 },
        { id: 'bleach', m: 'g_bleach', x: 20, y: 6, r: 3 }, { id: 'stable', m: 'g_stable', x: 16, y: 12 },
        { id: 'cere', m: 'g_cere', x: 2, y: 13 },
        { id: 'sign', m: 'g_ssign', x: 19, y: 13 }, { id: 'tr1', m: 'g_tree', x: 0, y: 10 }, { id: 'tr2', m: 'g_tree', x: 13, y: 0 }, { id: 'tr3', m: 'g_tree', x: 0, y: 3 },
      ],
      npcs: [
        { id: 'hc', seed: 3201, look: { skin: '#c68b5e', hair: '#3a3a3a', style: 'short', beard: 'short' }, opts: { wear: { o: 'track', c: '#1f3b7a' }, acc: { cap: '#f2b632' } }, x: 5, y: 10, face: PI * 0.8, pose: 'talk' },
        { id: 'ac', seed: 3202, female: true, look: { skin: '#e0ac7e', hair: '#5b3a1e', style: 'pony' }, opts: { wear: { o: 'track', c: '#2f6fb5' } }, x: 8, y: 4, face: 2.2, pose: 'idle' },
        { id: 'gk', seed: 3203, opts: KIT(1, '#2fae6b', '#1d1f24'), x: 10, y: 1, face: 0, pose: 'idle' },
        { id: 'q1', seed: 3204, opts: KIT(9), x: 12, y: 4, face: -2.4, pose: 'cheer' },
        { id: 'q2', seed: 3205, female: true, look: { skin: '#f1c8a4', hair: '#8a5a2b', style: 'pony' }, opts: KIT(7), x: 13, y: 5, face: -2.2, pose: 'idle' },
        { id: 's1', seed: 3206, opts: KIT(11, '#ff7a1a', '#1d1f24'), x: 2, y: 9, face: PI, pose: 'run' },
        { id: 's2', seed: 3207, female: true, look: { skin: '#9a6440', hair: '#1d140e', style: 'braids' }, opts: KIT(4), x: 6, y: 7, face: PI, pose: 'kick' },
        { id: 's3', seed: 3208, opts: KIT(5), x: 8, y: 8, face: PI, pose: 'run' },
        { id: 'm1', seed: 3212, opts: KIT(8, '#ff7a1a', '#1d1f24'), x: 9, y: 11, face: PI / 2, pose: 'kick' },
        { id: 'm2', seed: 3213, female: true, look: { skin: '#e0ac7e', hair: '#1d140e', style: 'pony' }, opts: KIT(3), x: 11, y: 12, face: -PI / 2, pose: 'run' },
        { id: 'c1', seed: 3214, opts: KIT(10), x: 6, y: 14, face: -2.2, pose: 'cheer' },
        { id: 'c2', seed: 3215, female: true, look: { skin: '#c68b5e', hair: '#3a2414', style: 'bun' }, opts: KIT(6), x: 1, y: 14, face: 2.4, pose: 'wave' },
        { id: 'p1', seed: 3209, female: true, opts: { wear: { o: 'cardigan', c: '#b06a4a' } }, on: 'bleach', seat: 0, pose: 'sit' },
        { id: 'p2', seed: 3210, opts: { wear: { o: 'puffer', c: '#2b3a55' } }, on: 'bleach', seat: 4, pose: 'sittalk' },
        { id: 'par', seed: 3211, look: { skin: '#e0ac7e', hair: '#1d140e', style: 'short', beard: 'full' }, opts: { wear: { o: 'sweater', c: '#6a7a52' } }, x: 18, y: 9, face: -PI / 2, pose: 'talk' },
      ],
      acts: [
        { id: 'coach', t: 'Çocuklara antrenman ver', ic: '🧑‍🏫', at: [4, 11], face: PI * 0.85, pose: 'talk', d: () => 'Ün +0.3 · Moral +4 · Enerji -3',
          run: (r) => { addFame(r, 0.3); r.mo(4); energy(r, -3); if (Math.random() < 0.5) post('life', pickOne(['Futbol okulunda minik yıldızlarla antrenman yaptık. Gelecek parlak!', 'Çocukların enerjisi bambaşka. Hepsi birer yetenek!']), 1.3); } },
        { id: 'sign', t: 'İmza dağıt', ic: '✍️', at: 'stable', pose: 'sign', ok: () => pro() || fame() >= 10, d: () => 'Taraftar +3 · Ün +0.2 · Moral +2',
          run: (r) => { fans(r, 3); addFame(r, 0.2); r.mo(2); } },
        { id: 'pen', t: 'Penaltı yarışması', ic: '🥅', at: [10, 4], face: PI, pose: 'kick', d: () => 'Moral +3 · Taraftar +1 · Enerji -3',
          run: (r) => { r.mo(3); fans(r, 1); energy(r, -3); r.push(T2(pickOne(['Minik kaleci penaltını kurtardı!', 'Penaltı gol: çocuklar çok eğlendi!']))); } },
        { id: 'chat', t: 'Velilerle sohbet et', ic: '🤝', at: 'npc:par', pose: 'shake', d: () => 'Taraftar +2 · Moral +2',
          run: (r) => { fans(r, 2); r.mo(2); } },
        { id: 'gear', t: 'Okula malzeme bağışla', ic: '🎒', at: 'npc:ac', pose: 'shake', usd: 400, wk: 0.06, d: () => 'Top, forma ve krampon · Taraftar +4 · Ün +0.4 · Moral +3',
          run: (r) => { fans(r, 4); addFame(r, 0.4); r.mo(3); post('life', pickOne(['Futbol okuluna yeni toplar, formalar ve kramponlar gönderdik. İyi antrenmanlar çocuklar!', 'Her çocuğun bir topu olmalı. Futbol okuluna küçük bir destek.']), 1.5); } },
        { id: 'grad', t: 'Mezuniyet ve kupa töreni', ic: '🏆', at: [4, 15], face: PI, pose: 'clap', tok: 2, once: 'season', d: () => 'Sezonda bir kez · Ün +0.5 · Taraftar +5 · Moral +6',
          run: (r) => {
            addFame(r, 0.5); fans(r, 5); r.mo(6);
            news(`🏆 ${T2(`${me()} çocuk futbol okulunun mezuniyet töreninde kupaları dağıttı.`)}`, 'good');
            post('life', pickOne(['Bugün futbol okulunun mezuniyet törenindeydim. Madalyaları takarken çok duygulandım!', 'Minik şampiyonlarla kupa töreni. Hayallerinizin peşinden koşun!']), 1.7);
          } },
      ],
    },
  };

  Places.addDefs(DEFS, { g_shelter: 'Hayvan barınağına gidiyorsun…', g_fschool: 'Çocuk futbol okuluna gidiyorsun…' });
  Places.addPack('js/places-models-g.js');
})();
