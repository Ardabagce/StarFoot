// Ham oyun ekranları (gerçek oyun): node cap.js <dil> [sahne,sahne] [ipad]
// Çıktı: raw/<dil>/<sahne>.png  (iPhone: 390x844 @3 = 1170x2532; ipad: 1032x1376 @2)
const { launch, open, clean } = require('./lib');
const fs = require('fs'), path = require('path');
const lang = process.argv[2] || 'en';
const ONLY = (process.argv[3] || '').split(',').filter(Boolean);
const IPAD = process.argv[4] === 'ipad';
const OUT = path.join(__dirname, IPAD ? 'raw-ipad' : 'raw', lang);
fs.mkdirSync(OUT, { recursive: true });
const want = (n) => !ONLY.length || ONLY.includes(n);
const VIEW = IPAD ? { w: 1032, h: 1376, dpr: 2 } : { w: 390, h: 844, dpr: 3 };
const NAMES = { tr: ['Emre', 'Yıldız'], en: ['Alex', 'Stone'], es: ['Dani', 'Ferrán'], pt: ['Caio', 'Moreira'], de: ['Jonas', 'Brenner'], fr: ['Théo', 'Lambrecht'], it: ['Luca', 'Ferrandi'], id: ['Rizky', 'Pratama'], ar: ['عمر', 'الحداد'], ja: ['タクミ', 'ホシノ'], zh: ['Hao', 'Lin'] };
const CUR = { tr: 'TRY', en: 'USD', es: 'EUR', pt: 'EUR', de: 'EUR', fr: 'EUR', it: 'EUR', id: 'USD', ar: 'USD', ja: 'USD', zh: 'USD' };
const t0 = Date.now();
const log = (...a) => console.log(`[${lang} ${((Date.now() - t0) / 1000).toFixed(0)}s]`, ...a);

async function page(b, seed = 11) {
  const pg = await open(b, lang, { w: VIEW.w, h: VIEW.h, dpr: VIEW.dpr, touch: false, seed });
  await pg.evaluate((c) => { localStorage.setItem('starfoot_cur', c); }, CUR[lang]);
  await pg.addStyleTag({ content: '.slv-chip{display:none!important}' });
  return pg;
}
const closeModals = async (pg) => { for (let i = 0; i < 8; i++) { const n = await pg.evaluate(() => { const bt = document.querySelector('#modal:not(.hidden) .modal-btns button:last-child'); if (bt) { bt.click(); return 1; } return 0; }); if (!n) break; await pg.waitForTimeout(200); } };
async function career(pg, age) {
  await pg.evaluate(() => Create.open()); await pg.waitForTimeout(300);
  const [fn, sn] = NAMES[lang];
  await pg.fill('#cr-name', fn); await pg.fill('#cr-sur', sn); await pg.selectOption('#cr-age', String(age));
  await pg.click('#cr-go'); await pg.waitForTimeout(1200);
  await closeModals(pg);
}
// başarılı orta kariyer yıldızı: kurgusal kulüp, yüksek Yıldız Hayatı seviyesi, malikâne, şık kıyafet
async function star(pg) {
  await career(pg, 16);
  await pg.evaluate(() => {
    const s = Game.state, p = s.player; s.street.done = true; delete s.world.clubs.STREET; p.age = 25;
    Game.joinClub('GAL', 385000, 4); s.youth = null;
    Object.assign(Game.club(), { name: 'Yıldızkent SK', short: 'YLD', c1: '#1d3b8f', c2: '#ffcf3f' });
    Game.club().roster.forEach((r) => { if (r.star || r.lid != null) { try { r.n = World.genName('TR'); } catch (e) {} delete r.lid; } });
    Object.keys(p.stats).forEach((k) => (p.stats[k] = 89 + ((k.length * 7) % 7)));
    p.money = 4.8e7; p.fame = 88; p.energy = 100; p.morale = 95; p.shirt = 10;
    if (p.totals) Object.assign(p.totals, { goals: 214, apps: 312, assists: 97, motm: 41 });
    p.trophies = ['2023: Yıldızlar Ligi Şampiyonu', '2024: Avrupa Şampiyonlar Kupası Şampiyonu', '2024: Altın Yıldız', '2025: Gol Kralı', '2025: Yıldızlar Ligi Şampiyonu'];
    try { const so = Social.ensure(p); so.followers = 12.4e6; } catch (e) {}
    p.wardrobe = { own: { linen: 1, tux: 1, leather: 1, blazer: 1, suit: 1 }, wear: { o: 'blazer', c: '#1f2a44' }, acc: { sunglasses: '#1c1c22', watch: '#d8b25a', chain: '#d8b25a' } };
    if (typeof Press !== 'undefined') Press.ask = () => Promise.resolve();
    // teklif veren kulüpler: gerçek kulüp çağrıştırmayan kurgusal adlar
    window.mkOffers = () => {
      const o = Game.makeOffers(3, true);
      const F = [['Aurora FC', 'AUR', '#0f7a6c', '#f2f2f2'], ['Valmont Rovers', 'VAL', '#6a2fb0', '#ffcf3f'], ['Ostara United', 'OST', '#c2410c', '#1f2a44']];
      o.forEach((x, i) => { const c = Game.club(x.clubId); if (c && F[i]) Object.assign(c, { name: F[i][0], short: F[i][1], c1: F[i][2], c2: F[i][3] }); });
      return o;
    };
    try { const w = StarLv.week(); w.ms = [{ id: 'new', p: 1, d: 1 }, { id: 'pl3', p: 2, d: 0 }, { id: 'fun', p: 0, d: 0 }]; } catch (e) {}
    document.getElementById('modal').classList.add('hidden'); Game.save(); Game.tab = 'home'; Game.render();
    let g = 0; while (StarLv.level() < 35 && g++ < 400) StarLv.addXp(200, 'test');
    const hs = StarLv.state().house; hs.own = hs.own || {}; hs.own.mansion = true; hs.cur = 'mansion'; hs.rent = null; Game.save();
  });
  await clean(pg);
}
const wear = (pg, o, c, acc) => pg.evaluate(([o, c, acc]) => { const w = Game.p.wardrobe; w.wear = { o, c }; w.acc = acc; }, [o, c, acc]);
async function wait3d(pg) {
  for (let i = 0; i < 120; i++) { const ok = await pg.evaluate(() => { const l = document.querySelector('.h3 .h3-load'); return !l || l.classList.contains('out'); }); if (ok) break; await pg.waitForTimeout(250); }
  await pg.waitForTimeout(2500);
}
const shot = async (pg, n, wait = 600, keep) => { await pg.waitForTimeout(wait); if (!keep) await clean(pg); await pg.screenshot({ path: path.join(OUT, n + '.png') }); log(n); };
async function place(pg, k, zoom = 1, n) {
  await pg.evaluate((k) => { if (Places.isOpen()) Places.close(); if (Home3D.isOpen()) Home3D.close(); Phone.open && Phone.close && Phone.close(); Places.open(k); }, k);
  await wait3d(pg);
  for (let z = 0; z < zoom; z++) { await pg.evaluate(() => document.querySelector('[data-p3="zin"]').click()); await pg.waitForTimeout(500); }
  await shot(pg, n || 'pl_' + k, 1500);
}
const startMatch = async (pg) => {
  await pg.evaluate(() => { const s = Game.state; s.ap = 0; s.pendingEvent = null; s.pendingGift = null; Game.p.energy = 100; Game.playNext(); });
  for (let k = 0; k < 60; k++) {
    if (await pg.evaluate(() => { const m = document.getElementById('mt-sim'); return !!(m && m.offsetParent); })) break;
    await pg.evaluate(() => { const bt = document.querySelector('#modal:not(.hidden) .modal-btns button:last-child'); if (bt) bt.click(); });
    await pg.waitForTimeout(250);
  }
};
const waitMoment = async (pg) => { for (let i = 0; i < 260; i++) { if (await pg.evaluate(() => { const m = document.getElementById('mt-moment'); return m && !m.classList.contains('hidden') && !!m.querySelector('.mg-canvas'); })) return true; await pg.waitForTimeout(150); } return false; };

(async () => {
  const b = await launch();
  // ---------- yıldız kariyeri: 3D şehir, ev, telefon, transfer, kupa ----------
  if (['city', 'venues', 'home', 'slv', 'phone', 'feed', 'map', 'nego', 'trophy', 'golden', 'career', 'style'].some(want)) {
    const pg = await page(b);
    await star(pg);
    if (want('slv')) {
      await pg.evaluate(() => { StarLv.open('mis'); }); await shot(pg, 'slv', 1200);
      for (const t of ['rw', 'home']) { await pg.evaluate((t) => { const bt = document.querySelector(`[data-slv="tab:${t}"]`); if (bt) bt.click(); }, t); await shot(pg, 'slv_' + t, 600); }
      const tabs = await pg.evaluate(() => [...document.querySelectorAll('[data-slv^="tab:"]')].map((x) => x.dataset.slv));
      log('slv tabs', tabs.join(','));
    }
    if (want('phone')) { await pg.evaluate(() => { Phone.show(); }); await shot(pg, 'phone', 1000); }
    if (want('feed')) {
      await pg.evaluate((L) => {
        const p = Game.p; const so = Social.ensure(p);
        const T = { en: ['Hat-trick in the derby!', 'New chapter. New shirt.', 'CHAMPIONS!', 'Matchday.', 'Thank you fans!', 'Golden night.', 'Training hard.', 'Captain.', 'Back home.'] }[L] || null;
        const K = ['goal', 'transfer', 'trophy', 'daily', 'goal', 'trophy', 'daily', 'goal', 'daily'];
        for (let i = 8; i >= 0; i--) { try { if (T) Social.post(K[i], T[i], 3); else Social.post(K[i]); } catch (e) {} }
        so.followers = 12.4e6; p.social.followers = 12.4e6;
        Phone.show('feed'); Phone.sub = 'me'; Phone.render();
      }, lang);
      await shot(pg, 'feed', 1200);
      await pg.evaluate(() => { Phone.sub = null; Phone.render(); }); await shot(pg, 'feed_main', 800);
    }
    if (want('map')) {
      await pg.evaluate(() => { Phone.show('map'); }); await pg.waitForTimeout(5000);
      await pg.mouse.move(VIEW.w / 2, VIEW.h / 2); for (let i = 0; i < 4; i++) { await pg.mouse.wheel(0, 300); await pg.waitForTimeout(400); }
      await shot(pg, 'map', 1500);
    }
    if (want('nego')) {
      await pg.evaluate(() => { if (Phone.open) Phone.close(); const s = Game.state; s.offers = mkOffers(); Game.render(); window.scrollTo(0, 0); Nego.open(0, 'mid'); });
      await shot(pg, 'nego', 1000, true);
      await pg.evaluate(() => { const m = document.getElementById('modal'); m.classList.add('hidden'); m.innerHTML = ''; Game.state.offers = mkOffers(); Game.render(); window.scrollTo(0, 0); const t = [...document.querySelectorAll('.hub-tile')].find((x) => /3/.test(x.textContent) && x.classList.contains('hot')) || document.querySelector('.hub-tile.hot'); if (t) t.click(); });
      await shot(pg, 'offers', 1000);
      await pg.evaluate(() => { Game.state.offers = []; Game.render(); window.scrollTo(0, 0); });
    }
    if (want('home')) {
      await wear(pg, 'suit', '#1f2a44', { watch: '#d8b25a' });
      await pg.evaluate(() => { if (Phone.open) Phone.close(); Home3D.open(); }); await wait3d(pg);
      await shot(pg, 'home', 1500);
      await pg.evaluate(() => document.querySelector('[data-h3="zin"]').click()); await shot(pg, 'home_z1', 1500);
      await pg.evaluate(() => Home3D.close());
    }
    if (want('city')) { await wear(pg, 'linen', '#e6dcc6', { sunglasses: '#1c1c22', watch: '#d8b25a', chain: '#d8b25a' }); await place(pg, 'marina', 1); }
    if (want('venues')) {
      await wear(pg, 'leather', '#1c1a1a', { chain: '#d8b25a', watch: '#d8b25a' });
      for (const k of ['club', 'concert', 'cars', 'stadium', 'golf', 'beach', 'rest']) await place(pg, k, 1);
      await wear(pg, 'tux', '#15161a', { watch: '#d8b25a' }); await place(pg, 'c_gala', 1); await place(pg, 'c_runway', 1);
    }
    if (want('style')) { await wear(pg, 'street', '#141518', { chain: '#d8b25a', cap: '#1d1f24' }); for (const k of ['barber', 'tattoo', 'tailor']) await place(pg, k, 1); }
    if (want('career')) {
      await pg.evaluate(() => { if (Phone.open) Phone.close(); if (Places.isOpen()) Places.close(); Game.tab = 'profile'; UI.profView = 'career'; Game.render(); window.scrollTo(0, 0); });
      await shot(pg, 'career', 900);
    }
    if (want('trophy')) {
      await pg.evaluate(() => { if (Places.isOpen()) Places.close(); window.scrollTo(0, 0); const c = Game.club(); const t = (x) => (I18N.t ? I18N.t(x) : x); Celebrate.trophy({ title: t('ŞAMPİYON!'), sub: t('Avrupa Şampiyonlar Kupası'), c1: c.c1, c2: c.c2, short: c.short, kit: Sprites.kits(c, { id: 'X', c1: '#b02a24', c2: '#fff' }).own, number: Game.p.shirt }); });
      await shot(pg, 'trophy', 4300);
    }
    if (want('golden')) {
      await pg.evaluate(() => { document.querySelectorAll('.cer-trophy, .celebrate, .cel, .cel-ov').forEach((e) => e.remove()); });
      await pg.evaluate(() => { if (Places.isOpen()) Places.close(); window.scrollTo(0, 0); const c = Game.club(), p = Game.p, y = Game.state.season.year; Celebrate.trophy({ big: 'ALTIN YILDIZ!', title: `${y} Altın Yıldız`, sub: 'Dünyanın en iyi futbolcusu', c1: c.c1, c2: c.c2, short: c.short, kit: Sprites.kit(c, false), number: p.shirt }); });
      await shot(pg, 'golden', 4300);
    }
    log('errs', pg.errs.slice(0, 5));
    await pg.ctx.close();
  }
  // ---------- kritik an: ceza sahası şutu ----------
  if (want('moment')) {
    const pg = await page(b);
    await star(pg);
    await pg.evaluate(() => { MOMENT_WEIGHTS.FW = { open: 100 }; });
    await startMatch(pg);
    await pg.evaluate(() => document.querySelector('[data-s="4"]') && document.querySelector('[data-s="4"]').click());
    if (await waitMoment(pg)) await shot(pg, 'moment', 1100);
    log('errs', pg.errs.slice(0, 5));
    await pg.ctx.close();
  }
  // ---------- mahalle maçı (12 yaş) ----------
  if (want('street')) {
    const pg = await page(b, +(process.env.STREET_SEED || 3));
    await career(pg, 12);
    await pg.evaluate(() => { MOMENT_WEIGHTS.FW = { close: 80, open: 20 }; if (typeof Press !== 'undefined') Press.ask = () => Promise.resolve(); });
    await startMatch(pg);
    if (await waitMoment(pg)) await shot(pg, 'street' + (process.env.SFX || ''), 1100); else await shot(pg, 'street_fail', 100);
    log('errs', pg.errs.slice(0, 5));
    await pg.ctx.close();
  }
  await b.close();
  log('done');
})();
