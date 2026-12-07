// Ortak: oyunu Playwright route ile açar, kariyer kurar.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = '/home/user/StarFoot';
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.glb': 'model/gltf-binary', '.webp': 'image/webp' };
const launch = () => chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
async function open(b, lang, o = {}) {
  const ctx = await b.newContext({ viewport: { width: o.w || 390, height: o.h || 844 }, deviceScaleFactor: o.dpr || 1, serviceWorkers: 'block', hasTouch: !!o.touch, isMobile: !!o.touch, recordVideo: o.video });
  await ctx.route('http://sf.local/**', (r) => {
    const u = new URL(r.request().url());
    if (u.pathname.startsWith('/__gf/')) return r.fulfill({ status: 200, contentType: 'font/woff2', body: fs.readFileSync(path.join(__dirname, 'gf', u.pathname.slice(6))) });
    const f = path.join(ROOT, decodeURIComponent(u.pathname));
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.fulfill({ status: 404, body: '' });
    r.fulfill({ status: 200, contentType: MIME[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  await ctx.route(/^https:\/\/fonts\.googleapis\.com\//, (r) => r.fulfill({ status: 200, contentType: 'text/css', body: fs.readFileSync(path.join(__dirname, 'gf/local.css')) }));
  await ctx.route(/^https?:\/\/(?!sf\.local|fonts\.googleapis)/, (r) => r.abort());
  const pg = await ctx.newPage();
  pg.errs = []; pg.on('pageerror', (e) => pg.errs.push(e.message));
  if (o.seed) await pg.addInitScript((seed) => { let a = seed; Math.random = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }, o.seed);
  await pg.goto('http://sf.local/oyna-r8k4tq.html');
  await pg.evaluate((lang) => { localStorage.clear(); localStorage.setItem('sf_v19', '1'); localStorage.setItem('starfoot_lang', lang); localStorage.setItem('starfoot_tut', 'done'); localStorage.setItem('starfoot_whatsnew', '9.9.9'); }, lang);
  await pg.reload(); await pg.waitForTimeout(1500);
  pg.ctx = ctx;
  await pg.addStyleTag({ content: '.slv-lvup,.slv-pop,#toasts,.toast{display:none!important}' });
  return pg;
}
// başarılı orta-kariyer yıldızı
async function star(pg, o = {}) {
  await pg.evaluate(() => Create.open()); await pg.waitForTimeout(300);
  await pg.fill('#cr-name', o.name || 'Alex'); await pg.fill('#cr-sur', o.sur || 'Stone'); await pg.selectOption('#cr-age', '16');
  await pg.click('#cr-go'); await pg.waitForTimeout(1500);
  await pg.evaluate((o) => {
    const s = Game.state, p = s.player; s.street.done = true; delete s.world.clubs.STREET; p.age = o.age || 25;
    Game.joinClub(o.club || 'GAL', 385000, 4); s.youth = null;
    Object.keys(p.stats).forEach((k) => (p.stats[k] = 88 + Math.round(Math.random() * 6)));
    p.money = o.money || 4.8e7; p.fame = 88; p.energy = 100; p.morale = 95; p.shirt = 10;
    if (p.totals) { p.totals.goals = 214; p.totals.apps = 312; p.totals.assists = 97; }
    try { const so = Social.ensure(p); so.followers = 12.4e6; } catch (e) {}
    document.getElementById('modal').classList.add('hidden'); Game.save(); Game.tab = 'home'; Game.render();
    try { let g = 0; while (StarLv.level() < (o.lv || 35) && g++ < 400) StarLv.addXp(200, 'test'); } catch (e) {}
  }, o);
  await pg.waitForTimeout(400);
  if (o.house !== false) await pg.evaluate((h) => { const hs = StarLv.state().house; hs.own = hs.own || {}; hs.own[h] = true; hs.cur = h; hs.rent = null; Game.save(); }, o.house || 'mansion');
  await clean(pg);
}
async function clean(pg) {
  await pg.waitForTimeout(200);
  await pg.evaluate(() => { document.querySelectorAll('.slv-lvup,.slv-pop').forEach((e) => e.remove()); const m = document.getElementById('modal'); if (m) m.classList.add('hidden'); document.querySelectorAll('.toast,#toast').forEach((e) => (e.style.display = 'none')); });
}
module.exports = { clean, launch, open, star, ROOT };
