// App Store tanıtım videosu için gerçek oyun görüntüsü (kare kare, sanal saat, 886x1920, 30 fps)
// node vid.js <dil> [sahne,sahne]   → work/<dil>/<sahne>/f0000.jpg ...
// Sahneler: city (3D yat kulübü), moment (penaltı golü), map (harita → 3D mekân), home (3D malikâne),
//           slv (Yıldız Hayatı seviye atlama), feed (StarFeed takipçi artışı), trophy (kupa)
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = '/home/user/StarFoot';
const D = __dirname;
const lang = process.argv[2] || 'en';
const ONLY = (process.argv[3] || '').split(',').filter(Boolean);
const want = (n) => !ONLY.length || ONLY.includes(n);
const OUT = path.join(D, 'work', lang);
const NAMES = { tr: ['Emre', 'Yıldız'], en: ['Alex', 'Stone'], es: ['Dani', 'Ferrán'], pt: ['Caio', 'Moreira'], de: ['Jonas', 'Brenner'], fr: ['Théo', 'Lambrecht'], it: ['Luca', 'Ferrandi'], id: ['Rizky', 'Pratama'], ar: ['عمر', 'الحداد'], ja: ['タクミ', 'ホシノ'], zh: ['Hao', 'Lin'] };
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.webp': 'image/webp' };
const t0 = Date.now();
const log = (...a) => console.log(`[${lang} ${((Date.now() - t0) / 1000).toFixed(0)}s]`, ...a);

async function open(b, seed = 7) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 845 }, deviceScaleFactor: 886 / 390, serviceWorkers: 'block' });
  await ctx.route('http://sf.local/**', (r) => {
    const u = new URL(r.request().url());
    if (u.pathname.startsWith('/__gf/')) return r.fulfill({ status: 200, contentType: 'font/woff2', body: fs.readFileSync(path.join(D, 'gf', u.pathname.slice(6))) });
    const f = path.join(ROOT, decodeURIComponent(u.pathname));
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.fulfill({ status: 404, body: '' });
    r.fulfill({ status: 200, contentType: MIME[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  await ctx.route(/^https:\/\/fonts\.googleapis\.com\//, (r) => r.fulfill({ status: 200, contentType: 'text/css', body: fs.readFileSync(path.join(D, 'gf/local.css')) }));
  await ctx.route(/^https?:\/\/(?!sf\.local|fonts\.googleapis)/, (r) => r.abort());
  const pg = await ctx.newPage();
  pg.ctx = ctx; pg.errs = []; pg.on('pageerror', (e) => pg.errs.push(e.message));
  await pg.clock.install();
  await pg.addInitScript((seed) => { let a = seed; Math.random = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }, seed);
  await pg.goto('http://sf.local/oyna-r8k4tq.html');
  await pg.evaluate((l) => { localStorage.clear(); localStorage.setItem('sf_v19', '1'); localStorage.setItem('starfoot_lang', l); localStorage.setItem('starfoot_tut', 'done'); localStorage.setItem('starfoot_whatsnew', '9.9.9'); }, lang);
  await pg.reload();
  await pg.clock.runFor(1500);
  await pg.evaluate(() => document.fonts.ready);
  await pg.addStyleTag({ content: '#toasts,.toast{display:none!important}.slv-chip{display:none!important}' });
  // rAF'ı elle sür: her kare sanal saatte 1/30 sn
  await pg.evaluate(() => {
    let q = [];
    window.requestAnimationFrame = (cb) => { q.push(cb); return q.length; };
    window.cancelAnimationFrame = () => {};
    window.__flush = () => { const c = q; q = []; const now = performance.now(); c.forEach((f) => { try { f(now); } catch (e) { console.error(e); } }); };
  });
  return pg;
}
// sanal saati ilerlet (rAF ile)
async function run(pg, ms) { const n = Math.ceil(ms / 33); for (let i = 0; i < n; i++) { await pg.clock.runFor(33); await pg.evaluate(() => window.__flush()); } }
async function record(pg, name, dur, acts = {}) {
  const dir = path.join(OUT, name); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const n = Math.round(dur * 30);
  for (let i = 0; i < n; i++) {
    if (acts[i]) await acts[i]();
    await pg.clock.runFor(1000 / 60); await pg.evaluate(() => window.__flush());
    await pg.clock.runFor(1000 / 60); await pg.evaluate(() => window.__flush());
    await pg.screenshot({ path: path.join(dir, `f${String(i).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 93 });
  }
  log(name, n);
}
async function star(pg, lv = 35) {
  await pg.evaluate(() => Create.open()); await run(pg, 300);
  const [fn, sn] = NAMES[lang];
  await pg.fill('#cr-name', fn); await pg.fill('#cr-sur', sn); await pg.selectOption('#cr-age', '16');
  await pg.click('#cr-go'); await run(pg, 1200);
  await pg.evaluate(() => { const bt = document.querySelector('#modal:not(.hidden) .modal-btns button:last-child'); if (bt) bt.click(); });
  await pg.evaluate((lv) => {
    const s = Game.state, p = s.player; s.street.done = true; delete s.world.clubs.STREET; p.age = 25;
    Game.joinClub('GAL', 385000, 4); s.youth = null;
    Object.assign(Game.club(), { name: 'Yıldızkent SK', short: 'YLD', c1: '#1d3b8f', c2: '#ffcf3f' });
    Game.club().roster.forEach((r) => { if (r.star || r.lid != null) { try { r.n = World.genName('TR'); } catch (e) {} delete r.lid; } });
    Object.keys(p.stats).forEach((k) => (p.stats[k] = 95));
    p.money = 4.8e7; p.fame = 88; p.energy = 100; p.morale = 95; p.shirt = 10; p.position = 'FW'; p.celeb = 'siu';
    try { Social.ensure(p).followers = 12.4e6; } catch (e) {}
    p.wardrobe = { own: { linen: 1, suit: 1 }, wear: { o: 'linen', c: '#e6dcc6' }, acc: { sunglasses: '#1c1c22', watch: '#d8b25a', chain: '#d8b25a' } };
    if (typeof Press !== 'undefined') Press.ask = () => Promise.resolve();
    document.getElementById('modal').classList.add('hidden'); Game.save(); Game.tab = 'home'; Game.render();
    let g = 0; while (StarLv.level() < lv && g++ < 400) StarLv.addXp(200, 'test');
    const hs = StarLv.state().house; hs.own = hs.own || {}; hs.own.mansion = true; hs.cur = 'mansion'; hs.rent = null;
    try { const w = StarLv.week(); w.ms = [{ id: 'new', p: 1, d: 1 }, { id: 'pl3', p: 2, d: 0 }, { id: 'fun', p: 0, d: 0 }]; } catch (e) {}
    Game.save();
  }, lv);
  await run(pg, 3000);
  await pg.evaluate(() => { document.querySelectorAll('.slv-lvup').forEach((e) => e.remove()); document.getElementById('modal').classList.add('hidden'); });
}
async function wait3d(pg) {
  for (let i = 0; i < 200; i++) { const ok = await pg.evaluate(() => { const l = document.querySelector('.h3 .h3-load'); return !l || l.classList.contains('out'); }); if (ok) break; await run(pg, 100); await new Promise((r) => setTimeout(r, 50)); }
  await run(pg, 1200);
}

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  if (want('city') || want('home') || want('map')) {
    const pg = await open(b);
    await star(pg);
    if (want('city')) {
      await pg.evaluate(() => Places.open('marina')); await wait3d(pg);
      await pg.evaluate(() => document.querySelector('[data-p3="zin"]').click()); await run(pg, 600);
      // yürüyüş: ikinci aktiviteye (yat partisi) dokun
      const acts = { 12: () => pg.evaluate(() => { const bs = [...document.querySelectorAll('.h3-bar button')]; const x = bs[1] || bs[0]; if (x) x.click(); }) };
      await record(pg, 'city', 4.6, acts);
      await pg.evaluate(() => Places.close());
    }
    if (want('map')) {
      await pg.evaluate(() => { Phone.show('map'); }); await run(pg, 2500);
      await pg.mouse.move(195, 420);
      const acts = {};
      for (let i = 0; i < 40; i++) acts[8 + i] = () => pg.mouse.wheel(0, 28);
      await record(pg, 'map', 3.0, acts);
      await pg.evaluate(() => Phone.close());
    }
    if (want('home')) {
      await pg.evaluate(() => { Game.p.wardrobe.wear = { o: 'suit', c: '#1f2a44' }; Home3D.open(); }); await wait3d(pg);
      await pg.evaluate(() => document.querySelector('[data-h3="zin"]').click()); await run(pg, 500);
      const acts = {
        48: () => pg.evaluate(() => { const r = document.querySelector('[data-h3room="0"]'); if (r) r.click(); }),
        92: () => pg.evaluate(() => { const r = document.querySelector('[data-h3room="1"]'); if (r) r.click(); }),
      };
      await record(pg, 'home', 4.4, acts);
      await pg.evaluate(() => Home3D.close());
    }
    log('errs', pg.errs.slice(0, 4));
    await pg.ctx.close();
  }
  if (want('slv') || want('feed') || want('trophy')) {
    const pg = await open(b);
    await star(pg, 30);
    if (want('slv')) {
      await pg.evaluate(() => { StarLv.open('mis'); }); await run(pg, 1200);
      // gerçek seviye atlama penceresi (34 → 35)
      const acts = { 18: () => pg.evaluate(() => { let g = 0; while (StarLv.level() < 31 && g++ < 100) StarLv.addXp(60, 'test'); }) };
      await record(pg, 'slv', 3.4, acts);
      await pg.evaluate(() => { document.querySelectorAll('.slv-lvup').forEach((e) => e.remove()); });
    }
    if (want('feed')) {
      await pg.evaluate((L) => {
        const p = Game.p; const so = Social.ensure(p);
        const T = L === 'en' ? ['Hat-trick in the derby!', 'New chapter. New shirt.', 'CHAMPIONS!', 'Matchday.', 'Thank you fans!', 'Golden night.', 'Training hard.', 'Captain.', 'Back home.'] : L === 'tr' ? ['Derbide hat-trick!', 'Yeni sayfa, yeni forma.', 'ŞAMPİYON!', 'Maç günü.', 'Teşekkürler taraftar!', 'Altın gece.', 'Antrenman.', 'Kaptan.', 'Memleket.'] : null;
        const K = ['goal', 'transfer', 'trophy', 'daily', 'goal', 'trophy', 'daily', 'goal', 'daily'];
        for (let i = 8; i >= 0; i--) { try { if (T) Social.post(K[i], T[i], 3); else Social.post(K[i]); } catch (e) {} }
        so.followers = 1.2e6; p.social.followers = 1.2e6;
        Phone.show('feed'); Phone.sub = 'me'; Phone.render();
      }, lang);
      await run(pg, 500);
      const acts = {};
      for (let i = 0; i < 105; i++) acts[i] = () => pg.evaluate((i) => { const so = Game.p.social, k = Math.min(1, Math.max(0, (i - 12) / 66)); so.followers = Math.round(1.2e6 * Math.pow(12400000 / 1.2e6, k * k * (3 - 2 * k))); if (i % 2 === 0) Phone.render(); }, i);
      await record(pg, 'feed', 3.4, acts);
      await pg.evaluate(() => Phone.close());
    }
    if (want('trophy')) {
      await pg.evaluate(() => { window.scrollTo(0, 0); });
      const acts = { 0: () => pg.evaluate(() => { const c = Game.club(), p = Game.p, y = Game.state.season.year; Celebrate.trophy({ big: 'ŞAMPİYON!', title: `${y} Yıldızlar Ligi`, sub: '', c1: c.c1, c2: c.c2, short: c.short, kit: Sprites.kit(c, false), number: p.shirt, year: y }); }) };
      await record(pg, 'trophy', 3.6, acts);
    }
    log('errs', pg.errs.slice(0, 4));
    await pg.ctx.close();
  }
  if (want('moment')) {
    const pg = await open(b, +(process.env.SEED || 7));
    await star(pg);
    await pg.evaluate(() => { Object.keys(MOMENT_WEIGHTS.FW).forEach((k) => (MOMENT_WEIGHTS.FW[k] = k === 'penalty' ? 1 : 0)); Game.roleFor = () => 'starter'; Game.state.ap = 0; Game.state.pendingEvent = null; Game.playNext(); });
    let found = false;
    for (let i = 0; i < 400; i++) {
      await pg.clock.runFor(250); await pg.evaluate(() => window.__flush());
      const st = await pg.evaluate(() => { const bt = document.querySelector('#modal:not(.hidden) .modal-btns button:last-child'); if (bt) bt.click(); const ht = document.querySelector('[data-ht]'); if (ht) { ht.click(); return 'ht'; } const m = document.getElementById('mt-moment'); return m && !m.classList.contains('hidden') && m.querySelector('.mg-canvas') ? 'mom' : ''; });
      if (st === 'mom') { const ok = await pg.evaluate(() => /PENALT|ELFMETER|PENAL|RIGORE|TENDANGAN|ركلة|PK|点球/i.test(document.getElementById('mt-moment').innerText)); if (ok) { found = true; break; } await pg.evaluate(() => { if (MiniGame._abort) MiniGame._abort(); }); }
    }
    log('moment found', found);
    await run(pg, 300);
    const x0 = 225, y0 = 480, dx = +(process.env.DX || -30), dy = +(process.env.DY || 140);
    const acts = { 14: async () => { await pg.mouse.move(x0, y0); await pg.mouse.down(); } };
    for (let k = 1; k <= 12; k++) acts[14 + k] = async () => { await pg.mouse.move(x0 + dx * k / 12, y0 + dy * k / 12); };
    acts[30] = async () => { await pg.mouse.up(); };
    await record(pg, 'moment', 6.6, acts);
    log('score', await pg.evaluate(() => (document.getElementById('mt-hs') || {}).innerText + '-' + (document.getElementById('mt-as') || {}).innerText), pg.errs.slice(0, 4));
    await pg.ctx.close();
  }
  await b.close();
  log('done');
})();
