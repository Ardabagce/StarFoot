// Header/arama görseli için yatay 3D çekimler: node hdr_cap.js -> hdr/raw/<sahne>.png
const { launch, open, star, clean } = require('./lib');
const fs = require('fs'), path = require('path');
const OUT = path.join(__dirname, 'hdr', 'raw'); fs.mkdirSync(OUT, { recursive: true });
const ONLY = (process.argv[2] || '').split(',').filter(Boolean);
const W = +(process.env.W || 1400), H = +(process.env.H || 900);
async function wait3d(pg, sel) {
  for (let i = 0; i < 120; i++) { const ok = await pg.evaluate((s) => { const l = document.querySelector(s); return !l || l.classList.contains('out'); }, sel); if (ok) break; await pg.waitForTimeout(500); }
  await pg.waitForTimeout(2500);
}
async function shot(pg, k) {
  await pg.addStyleTag({ content: '.h3-view > :not(canvas), .slv-chip { display:none !important }' });
  await pg.waitForTimeout(300);
  let best = null, area = 0;
  for (const e of await pg.$$('.h3-view')) { const bb = await e.boundingBox(); if (bb && bb.width * bb.height > area) { area = bb.width * bb.height; best = e; } }
  await best.screenshot({ path: path.join(OUT, k + '.png') }); console.log(k, Math.round(area));
}
(async () => {
  const b = await launch();
  const pg = await open(b, 'en', { w: W, h: H, dpr: 2, seed: 11 });
  await star(pg);
  await pg.evaluate(() => { const w = Game.p.wardrobe || (Game.p.wardrobe = {}); w.own = { linen: 1, tux: 1, leather: 1, blazer: 1 }; w.wear = { o: 'linen', c: '#e6dcc6' }; w.acc = { sunglasses: '#1c1c22', watch: '#d8b25a', chain: '#d8b25a' }; Game.save(); });
  const scenes = [['stadium', 1], ['train', 1], ['pitch', 1], ['arena', 1], ['marina', 1], ['club', 1], ['cars', 1], ['concert', 1], ['c_gala', 1], ['golf', 1], ['beach', 1]];
  for (const [k, z] of scenes) {
    if (ONLY.length && !ONLY.includes(k)) continue;
    await pg.evaluate((k) => { if (Places.isOpen()) Places.close(); if (Home3D.isOpen()) Home3D.close(); Places.open(k); }, k);
    await wait3d(pg, '.h3 .h3-load');
    for (let i = 0; i < z; i++) { await pg.evaluate(() => { const b = document.querySelector('[data-p3="zin"]'); if (b) b.click(); }); await pg.waitForTimeout(500); }
    await pg.waitForTimeout(1500); await clean(pg);
    await shot(pg, k);
  }
  if (!ONLY.length || ONLY.includes('home')) {
    await pg.evaluate(() => { if (Places.isOpen()) Places.close(); Home3D.open(); });
    await wait3d(pg, '.h3 .h3-load'); await clean(pg);
    await pg.evaluate(() => { const z = document.querySelector('[data-h3="zin"]'); if (z) z.click(); }); await pg.waitForTimeout(1200);
    await shot(pg, 'home');
  }
  console.log('errs', pg.errs); await b.close();
})();
