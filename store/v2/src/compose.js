// Mağaza görsellerini ham oyun ekranlarından üretir (yazı + çerçeve; ekranların kendisi değiştirilmez).
// node compose.js [diller] [format]   format: ios | play | ipad | all (varsayılan all)
// Çıktı: /home/user/StarFoot/store/v2/asc/iphone-6.9/<dil>-NN-<sahne>.png (1290x2796)
//        /home/user/StarFoot/store/v2/asc/iphone-6.1/<dil>-NN-<sahne>.png (1206x2622)
//        /home/user/StarFoot/store/v2/play/shots/<dil>-N.png (1290x2580, ilk 8 sahne)
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const { execFileSync } = require('child_process');
const CAP = require('./captions');
const D = __dirname;
const REPO = '/home/user/StarFoot';
const OUTV2 = path.join(REPO, 'store/v2');
const PF = 'file://' + path.join(REPO, 'store/premium/fonts');
const RF = 'file://' + path.join(REPO, 'fonts');
const LANGS = (process.argv[2] || 'tr,en,de,es,fr,it,pt,id,ar,ja,zh').split(',');
const FMT = process.argv[3] || 'all';

// sahne sırası (ilk 3 en güçlü). play: Google Play'e giren ilk 8.
const SCENES = [
  { id: 'city', layout: 'tiles', main: 'pl_marina', tiles: ['pl_club', 'pl_cars', 'pl_concert'], accent: '#ffcf3f', glow: 'rgba(255,190,60,.45)' },
  { id: 'moment', layout: 'single', main: 'moment', accent: '#7ee0a8', glow: 'rgba(80,220,140,.40)', stars: true },
  { id: 'journey', layout: 'panels', imgs: ['street', 'offers', 'golden'], cy: [330, 235, 425], hs: [0.40, 0.28, 0.32], accent: '#ffb45c', glow: 'rgba(255,170,80,.42)' },
  { id: 'home', layout: 'single', main: 'home_z1', accent: '#ffcf3f', glow: 'rgba(255,207,63,.40)' },
  { id: 'slv', layout: 'single', main: 'slv', chip0: 0.6, accent: '#ff8a3d', glow: 'rgba(255,120,80,.42)', badge: true },
  { id: 'phone', layout: 'duo', imgs: ['phone', 'feed'], accent: '#8fb8ff', glow: 'rgba(120,170,255,.45)' },
  { id: 'transfer', layout: 'single', main: 'nego', accent: '#46e08f', glow: 'rgba(70,224,143,.38)' },
  { id: 'trophy', layout: 'single', main: 'trophy', accent: '#ffcf3f', glow: 'rgba(255,200,60,.55)', confetti: true },
  { id: 'style', layout: 'panels', imgs: ['pl_barber', 'pl_tattoo', 'pl_tailor'], cy: [300, 300, 300], zoom: 1.35, accent: '#ff6fb5', glow: 'rgba(214,80,220,.42)' },
  { id: 'explore', layout: 'tiles', main: 'map', tiles: ['pl_concert', 'pl_c_gala', 'pl_golf'], accent: '#4ab0ff', glow: 'rgba(70,160,255,.42)', labels: true },
];

const fontCss = [['Saira Condensed', 'saira-condensed', [800, 900]], ['Barlow Semi Condensed', 'barlow-semi-condensed', [500, 600, 700]]]
  .flatMap(([fam, f, ws]) => ws.flatMap((w) => ['latin', 'latin-ext'].map((s) => `@font-face{font-family:'${fam}';font-weight:${w};src:url('${PF}/${f}-${s}-${w}-normal.woff2') format('woff2');}`))).join('\n')
  + ['400', '600', '700', '900'].map((w) => `@font-face{font-family:'SFAr';font-weight:${w};src:url('${RF}/cairo-arabic-${w}-normal.woff2') format('woff2');}`).join('\n');
const FAM = {
  ja: { h: "'Saira Condensed','Noto Sans JP'", b: "'Barlow Semi Condensed','Noto Sans JP'" },
  zh: { h: "'Saira Condensed','Noto Sans SC'", b: "'Barlow Semi Condensed','Noto Sans SC'" },
  ar: { h: "'Saira Condensed','SFAr','Noto Sans Arabic'", b: "'Barlow Semi Condensed','SFAr','Noto Sans Arabic'" },
};
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');

function html(sc, l, F) {
  const T = CAP[l][sc.id], W = 430, H = F.H, rtl = l === 'ar', cjk = l === 'ja' || l === 'zh';
  const fam = FAM[l] || { h: "'Saira Condensed'", b: "'Barlow Semi Condensed'" };
  const raw = (n) => 'file://' + path.join(D, F.rawDir, l, n + '.png');
  const top = F.top; // başlık bloğu üst boşluğu
  // ekran kartı boyutları (CSS px)
  const SR = F.sr; // ekran en/boy (yükseklik/genişlik)
  const card = (img, x, y, w, extra = '', cls = '') => `<div class="card ${cls}" style="left:${x}px;top:${y}px;width:${w}px;height:${Math.round(w * SR)}px;${extra}"><div class="scr" style="background-image:url('${img}')"></div></div>`;
  let body = '';
  const area0 = F.area0, areaH = H - area0 - F.bot; // görsel alanı
  if (sc.layout === 'single') {
    let w = Math.min(F.maxW, Math.round(areaH / SR));
    const x = Math.round((W - w) / 2);
    body += card(raw(sc.main), x, area0, w, '', 'main');
    const ch = T.chips || [];
    if (ch[0]) body += `<div class="chip" style="left:12px;top:${area0 + Math.round(areaH * (sc.chip0 || 0.24))}px"><i></i>${esc(ch[0])}</div>`;
    if (ch[1]) body += `<div class="chip" style="right:12px;top:${area0 + Math.round(areaH * 0.86)}px"><i></i>${esc(ch[1])}</div>`;
  } else if (sc.layout === 'tiles') {
    const w = Math.min(F.maxW - 40, Math.round(areaH / SR));
    const x = 18;
    body += card(raw(sc.main), x, area0, w, '', 'main');
    const tw = 148, gap = Math.round((areaH - 3 * tw - 40) / 2);
    sc.tiles.forEach((t, i) => {
      const y = area0 + 20 + i * (tw + gap);
      const lab = sc.labels && T.labels ? `<b>${esc(T.labels[i])}</b>` : '';
      body += `<div class="tile" style="right:14px;top:${y}px;width:${tw}px;height:${tw}px;transform:rotate(${[3, -3, 2][i]}deg)"><div class="tim" style="background-image:url('${raw(t)}')"></div>${lab}</div>`;
    });
    const ch = T.chips || [];
    if (ch[0]) body += `<div class="chip" style="left:10px;top:${area0 + Math.round(areaH * 0.78)}px"><i></i>${esc(ch[0])}</div>`;
  } else if (sc.layout === 'tri') {
    const w = Math.min(200, Math.round((areaH - 50) / SR)), h = Math.round(w * SR);
    const xs = [-2, Math.round((W - w) / 2), W - w + 2], dy = [50, 0, 50], rot = [-5, 0, 5], z = [1, 3, 2];
    const lab = T.steps || T.labels;
    const order = [0, 2, 1];
    order.forEach((i) => { body += card(raw(sc.imgs[i]), xs[i], area0 + dy[i], w, `transform:rotate(${rot[i]}deg);z-index:${z[i]}`, i === 1 ? 'main' : 'side'); });
    if (lab) lab.forEach((t, i) => {
      const cx = xs[i] + w / 2 + (i === 0 ? 12 : i === 2 ? -12 : 0);
      body += `<div class="step" style="left:${Math.round(cx - 75)}px;top:${area0 + dy[i] + h - 26 + (i === 1 ? 0 : 6)}px">${T.steps ? `<span>${i + 1}</span>` : ''}${esc(t)}</div>`;
    });
  } else if (sc.layout === 'panels') {
    // üç yatay kesit (aynı oyun ekranlarından), aralarında altın çizgi ve adım etiketi
    const gap = 26, pw = W - 40, z = sc.zoom || 1, hs = sc.hs || [1 / 3, 1 / 3, 1 / 3];
    let yy = area0;
    const lab = T.steps || T.labels;
    body += `<div class="spine" style="left:${W / 2 - 2}px;top:${area0 + 10}px;height:${areaH - 20}px"></div>`;
    sc.imgs.forEach((im, i) => {
      const ph = Math.round((areaH - 2 * gap) * hs[i]), y = yy; yy += ph + gap;
      const sw = pw * z, sy = sc.cy[i] * sw / 390 - ph / 2, sx = (sw - pw) / 2;
      body += `<div class="panel" style="left:20px;top:${y}px;width:${pw}px;height:${ph}px;transform:rotate(${[-1.2, 1.2, -1.2][i]}deg)"><div class="pim" style="background-image:url('${raw(im)}');background-size:${sw}px auto;background-position:-${Math.round(sx)}px -${Math.round(sy)}px"></div></div>`;
      if (lab) body += `<div class="step" style="left:${i % 2 ? W - 20 - 150 - 10 : 30}px;top:${y + ph - 20}px">${T.steps ? `<span>${i + 1}</span>` : ''}${esc(lab[i])}</div>`;
    });
  } else if (sc.layout === 'duo') {
    const w = Math.min(Math.round(areaH * 0.9 / SR), 268);
    body += card(raw(sc.imgs[0]), 14, area0 + 6, w, 'transform:rotate(-5deg);z-index:1', 'side');
    body += card(raw(sc.imgs[1]), W - 14 - w, area0 + Math.round(areaH - w * SR) - 2, w, 'transform:rotate(4deg);z-index:2', 'main');
    const ch = T.chips || [];
    if (ch[0]) body += `<div class="chip" style="right:14px;top:${area0 + 40}px"><i></i>${esc(ch[0])}</div>`;
    if (ch[1]) body += `<div class="chip" style="left:12px;top:${area0 + Math.round(areaH * 0.86)}px"><i></i>${esc(ch[1])}</div>`;
  }
  const conf = sc.confetti ? Array.from({ length: 70 }, (_, i) => { const x = (i * 137) % 430, y = (i * 263) % 900; if (y < area0 - 10 && x > 30 && x < 400) return ''; return `<i style="left:${x}px;top:${y}px;transform:rotate(${(i * 47) % 180}deg);background:${['#ffcf3f', '#fff', '#ff5a5a', '#ffb02e'][i % 4]};opacity:${0.3 + (i % 5) * 0.1}"></i>`; }).join('') : '';
  const stars = sc.stars ? Array.from({ length: 50 }, (_, i) => `<b style="left:${(i * 173) % 430}px;top:${(i * 311) % 600}px;opacity:${0.25 + (i % 6) * 0.1};transform:scale(${0.5 + (i % 4) * 0.3})"></b>`).join('') : '';
  const tag = T.tag ? `<div class="tag">${esc(T.tag)}</div>` : '';
  const logo = sc.id === 'city' ? '<div class="logo">STAR<span>FOOT</span></div>' : '';
  return `<!doctype html><html><head><meta charset="utf-8"><style>
${fontCss}
*{margin:0;padding:0;box-sizing:border-box}
body{width:${W}px;height:${H}px;overflow:hidden;position:relative;color:#fff;font-family:${fam.b},sans-serif;
  background:radial-gradient(120% 62% at 50% 4%,#1d3f94 0%,#0e2156 36%,#081333 66%,#040918 100%)}
.beam{position:absolute;top:-80px;width:200px;height:640px;background:linear-gradient(180deg,rgba(255,244,214,.17),rgba(255,244,214,0) 72%);filter:blur(8px);transform-origin:top center}
.beam.l{left:-50px;transform:rotate(-24deg)}.beam.r{right:-50px;transform:rotate(24deg)}
.halo{position:absolute;left:50%;top:${area0 + areaH * 0.45}px;width:520px;height:520px;margin:-260px 0 0 -260px;border-radius:50%;background:radial-gradient(circle,${sc.glow} 0%,transparent 64%)}
.pitch{position:absolute;left:-10%;right:-10%;bottom:-40px;height:300px;background:repeating-linear-gradient(90deg,rgba(60,170,90,.13) 0 36px,rgba(60,170,90,.05) 36px 72px);transform:perspective(380px) rotateX(58deg);transform-origin:bottom;border-top:2px solid rgba(255,255,255,.12);-webkit-mask:linear-gradient(0deg,#000 35%,transparent)}
.stars b{position:absolute;width:5px;height:5px;background:#fff;clip-path:polygon(50% 0,61% 35%,98% 35%,68% 57%,79% 91%,50% 70%,21% 91%,32% 57%,2% 35%,39% 35%)}
.conf i{position:absolute;width:6px;height:11px;border-radius:1px}
header{position:absolute;left:0;right:0;top:${top}px;text-align:center;padding:0 22px;${rtl ? 'direction:rtl;' : ''}}
.logo{font-family:'Saira Condensed';font-weight:900;font-size:19px;letter-spacing:.02em;transform:skewX(-9deg);display:inline-block;margin-bottom:8px}.logo span{color:#ffcf3f}
.tag{display:table;margin:0 auto 9px;padding:4px 12px;border-radius:99px;font-weight:700;font-size:${cjk || rtl ? 11.5 : 11}px;letter-spacing:${cjk || rtl ? '.06em' : '.18em'};color:${sc.accent};border:1px solid ${sc.accent}66;background:${sc.accent}1a}
h1{font-family:${fam.h};font-weight:900;text-transform:uppercase;line-height:${cjk || rtl ? 1.12 : 0.93};letter-spacing:${cjk || rtl ? '0' : '-.005em'};${cjk || rtl ? '' : 'transform:skewX(-7deg);'}}
h1 span{display:block;white-space:nowrap}
h1 .a{font-size:${F.h1}px;color:#fff;text-shadow:0 3px 14px rgba(0,0,0,.45)}
h1 .b{font-size:${F.h2}px;background:linear-gradient(180deg,#fff3c2 0%,#ffcf3f 52%,#e39a12 100%);-webkit-background-clip:text;color:transparent;filter:drop-shadow(0 4px 12px rgba(0,0,0,.45));padding:0 4px}
.sub{margin:${F.subM}px auto 0;max-width:380px;font-size:${F.sub}px;font-weight:500;line-height:1.32;color:#d3dcf6}
.card{position:absolute;border-radius:30px;padding:5px;background:linear-gradient(150deg,#323d62,#0b1020 42%,#1c2643);
  box-shadow:0 0 0 1px rgba(255,207,63,.38),0 24px 60px rgba(0,0,0,.62),0 0 70px ${sc.glow}}
.card .scr{width:100%;height:100%;border-radius:25px;background-size:100% auto;background-position:top center;background-repeat:no-repeat;background-color:#060a18}
.card.c3d .scr{background-size:210% auto;background-position:50% 4.5%}
.card.side{filter:brightness(.92)}
.tile{position:absolute;z-index:4;border-radius:22px;padding:4px;background:linear-gradient(150deg,#3a466e,#0b1020);box-shadow:0 0 0 1px rgba(255,207,63,.45),0 16px 36px rgba(0,0,0,.6)}
.tile .tim{width:100%;height:100%;border-radius:18px;background-size:300% auto;background-position:50% 36%;background-color:#0a0f22}
.tile b{position:absolute;left:8px;right:8px;bottom:8px;text-align:center;font-size:12.5px;font-weight:700;padding:4px 6px;border-radius:10px;background:rgba(6,10,26,.78);${rtl ? 'direction:rtl;' : ''}}
.chip{position:absolute;z-index:5;display:flex;align-items:center;gap:7px;padding:9px 14px;border-radius:14px;font-weight:700;font-size:${cjk ? 14 : 15}px;white-space:nowrap;${rtl ? 'direction:rtl;' : ''}
  background:linear-gradient(135deg,rgba(255,255,255,.2),rgba(255,255,255,.07));border:1px solid rgba(255,255,255,.3);backdrop-filter:blur(10px);box-shadow:0 10px 26px rgba(0,0,0,.5)}
.chip i{width:9px;height:9px;border-radius:50%;background:${sc.accent};box-shadow:0 0 10px ${sc.accent}}
.step{position:absolute;z-index:6;width:150px;text-align:center;display:flex;align-items:center;justify-content:center;gap:7px;padding:7px 10px;border-radius:999px;font-weight:800;font-size:${cjk ? 13.5 : 14.5}px;letter-spacing:.02em;color:#1b1400;background:linear-gradient(135deg,#ffe9a3,#ffcf3f 55%,#e8a514);box-shadow:0 8px 20px rgba(0,0,0,.5);text-transform:uppercase;white-space:nowrap;${rtl ? 'direction:rtl;' : ''}}
.step span{display:inline-grid;place-items:center;width:19px;height:19px;border-radius:50%;background:#1b1400;color:#ffcf3f;font-size:11.5px}
.badge{position:absolute;z-index:6}
.panel{position:absolute;z-index:2;border-radius:24px;padding:4px;background:linear-gradient(150deg,#3a466e,#0b1020);box-shadow:0 0 0 1px rgba(255,207,63,.45),0 18px 40px rgba(0,0,0,.6),0 0 50px ${sc.glow}}
.panel .pim{width:100%;height:100%;border-radius:20px;background-repeat:no-repeat;background-color:#0a0f22}
.spine{position:absolute;z-index:1;width:4px;border-radius:2px;background:linear-gradient(180deg,rgba(255,207,63,0),#ffcf3f 15%,#ffcf3f 85%,rgba(255,207,63,0));box-shadow:0 0 16px rgba(255,207,63,.7)}
.stage{position:absolute;left:0;top:0;width:${W}px;height:${H}px;transform-origin:50% ${H - F.bot}px}
</style></head><body>
<div class="beam l"></div><div class="beam r"></div><div class="pitch"></div><div class="halo"></div><div class="stars">${stars}</div><div class="conf">${conf}</div>
<header>${logo}${tag}<h1><span class="a fit">${esc(T.a)}</span><span class="b fit">${esc(T.b)}</span></h1><p class="sub">${esc(T.sub)}</p></header>
<div class="stage">${body}</div>
<script>
// yazı sığdırma: başlık satırları genişliğe sığana dek küçülür
document.fonts.ready.then(() => {
  const maxW = ${W - 36};
  document.querySelectorAll('.fit').forEach((e) => { let fs = parseFloat(getComputedStyle(e).fontSize); e.style.display = 'inline-block'; while (e.scrollWidth > maxW && fs > 18) { fs -= 1; e.style.fontSize = fs + 'px'; } e.style.display = 'block'; });
  document.querySelectorAll('.chip,.step').forEach((e) => { let fs = parseFloat(getComputedStyle(e).fontSize); const lim = e.classList.contains('step') ? e.clientWidth : 300; while (e.scrollWidth > lim + 1 && fs > 9) { fs -= 0.5; e.style.fontSize = fs + 'px'; } });
  // başlık bloğu görsel alanına taşıyorsa rapor et
  const hb = document.querySelector('header').getBoundingClientRect();
  // görsel alanı başlığın hemen altından başlasın: sahneyi alt kenara göre ölçekle
  const want0 = hb.bottom + 22, k = (${H - F.bot} - want0) / ${areaH};
  document.querySelector('.stage').style.transform = 'scale(' + Math.min(1, k).toFixed(4) + ')';
  window.__over = Math.max(0, ${area0} - (${H - F.bot} - ${areaH} * Math.min(1, k)) > 0 ? 0 : 0);
  window.__k = k;
  window.__ok = 1;
});
</script>
</body></html>`;
}

const FORMATS = {
  ios: { W: 1290, H: 2796, F: { H: 932, top: 58, area0: 236, bot: 26, maxW: 330, sr: 844 / 390, h1: 46, h2: 54, sub: 15.5, subM: 12, rawDir: 'raw' }, dir: 'asc/iphone-6.9', also: { dir: 'asc/iphone-6.1', W: 1206, H: 2622 } },
  play: { W: 1290, H: 2580, F: { H: 860, top: 40, area0: 212, bot: 20, maxW: 330, sr: 844 / 390, h1: 43, h2: 50, sub: 14.5, subM: 10, rawDir: 'raw' }, dir: 'play/shots', n: 8 },
};

(async () => {
  const b = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  const fmts = FMT === 'all' ? ['ios', 'play'] : FMT.split(',');
  const warn = [];
  for (const fk of fmts) {
    const fm = FORMATS[fk];
    const pg = await b.newPage({ viewport: { width: 430, height: fm.F.H }, deviceScaleFactor: fm.W / 430 });
    for (const l of LANGS) {
      const out = path.join(OUTV2, fm.dir); fs.mkdirSync(out, { recursive: true });
      if (fm.also) fs.mkdirSync(path.join(OUTV2, fm.also.dir), { recursive: true });
      const list = SCENES.slice(0, fm.n || SCENES.length);
      for (const [i, sc] of list.entries()) {
        const need = [sc.main, ...(sc.tiles || []), ...(sc.imgs || [])].filter(Boolean);
        const miss = need.filter((n) => !fs.existsSync(path.join(D, fm.F.rawDir, l, n + '.png')));
        if (miss.length) { warn.push(`${l} ${sc.id}: ham yok ${miss.join(',')}`); continue; }
        const f = path.join(D, '_c.html'); fs.writeFileSync(f, html(sc, l, fm.F));
        await pg.goto('file://' + f); await pg.waitForFunction(() => window.__ok === 1, null, { timeout: 15000 }); await pg.waitForTimeout(120);
        const k = await pg.evaluate(() => window.__k);
        if (k < 0.8) warn.push(`${fk} ${l} ${sc.id}: görsel alanı küçüldü (k=${k.toFixed(2)})`);
        const name = fk === 'play' ? `${l}-${i + 1}.png` : `${l}-${String(i + 1).padStart(2, '0')}-${sc.id}.png`;
        const o = path.join(out, name);
        await pg.screenshot({ path: o });
        execFileSync('convert', [o, '-resize', `${fm.W}x${fm.H}!`, '-background', '#081333', '-alpha', 'remove', '-alpha', 'off', o]);
        if (fm.also) execFileSync('convert', [o, '-filter', 'Lanczos', '-resize', `${fm.also.W}x${fm.also.H}!`, path.join(OUTV2, fm.also.dir, name)]);
      }
      console.log(fk, l, 'ok');
    }
    await pg.close();
  }
  await b.close();
  if (warn.length) console.log('UYARI\n' + warn.join('\n'));
})();
