// App Store ürün sayfası başlığı (21:9, 3840x1646) ve arama sonucu görseli (3:2, 1920x1280), 3D oyun sahneleriyle.
// Önce: node hdr_cap.js (hdr/raw/*.png)   Sonra: node hdr_make.js [tr,en,...]   Çıktı: ../header/<dil>-header.jpg, <dil>-search.jpg
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const CAP = require('./captions');
const REPO = path.resolve(__dirname, '../../..');
const PF = 'file://' + path.join(REPO, 'store/premium/fonts');
const RF = 'file://' + path.join(REPO, 'fonts');
const RAW = path.join(__dirname, 'hdr', 'raw');
const OUT = path.join(__dirname, '..', 'header'); fs.mkdirSync(OUT, { recursive: true });
const LANGS = (process.argv[2] || 'tr,en,es,pt,de,fr,ja,zh').split(',');
const fontCss = [['Saira Condensed', 'saira-condensed', [800, 900]], ['Barlow Semi Condensed', 'barlow-semi-condensed', [500, 600, 700]]]
  .flatMap(([fam, f, ws]) => ws.flatMap((w) => ['latin', 'latin-ext'].map((s) => `@font-face{font-family:'${fam}';font-weight:${w};src:url('${PF}/${f}-${s}-${w}-normal.woff2') format('woff2');}`))).join('\n')
  + ['400', '600', '700', '900'].map((w) => `@font-face{font-family:'SFAr';font-weight:${w};src:url('${RF}/cairo-arabic-${w}-normal.woff2') format('woff2');}`).join('\n');
const FAM = {
  ja: { h: "'Saira Condensed','Noto Sans JP'", b: "'Barlow Semi Condensed','Noto Sans JP'" },
  zh: { h: "'Saira Condensed','Noto Sans SC'", b: "'Barlow Semi Condensed','Noto Sans SC'" },
};
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const img = (n) => 'file://' + path.join(RAW, n + '.png');

// kart: sahnenin ilgi çekici kısmı (background-position yüzdesi ve ölçek)
const CARDS = [
  { n: 'moment', pos: '50% 0%', size: '100%', match: true },
  { n: 'club', pos: '42% 45%', size: '190%' },
  { n: 'home', pos: '50% 50%', size: '165%' },
];

function html(l, kind) {
  const T = CAP[l].city, cjk = l === 'ja' || l === 'zh', fam = FAM[l] || { h: "'Saira Condensed'", b: "'Barlow Semi Condensed'" };
  const wide = kind === 'header';
  const W = wide ? 1920 : 960, H = wide ? 823 : 640;
  const cards = wide
    ? [{ x: 1010, y: 120, w: 330, h: 640, r: -3 }, { x: 1420, y: 500, w: 340, h: 210, r: 3 }, { x: 1540, y: 230, w: 320, h: 200, r: -2 }]
    : [{ x: 40, y: 250, w: 220, h: 370, r: -4 }, { x: 680, y: 330, w: 260, h: 230, r: 4 }, { x: 270, y: 300, w: 430, h: 290, r: 0 }];
  const SET = wide ? CARDS : [CARDS[0], CARDS[2], { n: 'marina', pos: '62% 40%', size: '150%' }]; // arama: sol antrenman, sağ malikâne, orta yat kulübü
  const cardHtml = cards.map((c, i) => `<div class="card" style="left:${c.x}px;top:${c.y}px;width:${c.w}px;height:${c.h}px;transform:rotate(${c.r}deg)"><div class="im" style="background-image:url('${SET[i].match ? 'file://' + path.join(__dirname, 'raw', l, 'moment.png') : img(SET[i].n)}');background-size:${SET[i].size} auto;background-position:${SET[i].pos}"></div></div>`).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><style>
${fontCss}
*{margin:0;padding:0;box-sizing:border-box}
body{width:${W}px;height:${H}px;overflow:hidden;position:relative;color:#fff;font-family:${fam.b},sans-serif;background:#040a1e}
.bg{position:absolute;${wide ? 'left:640px;right:0;top:0;bottom:0' : 'left:0;right:0;top:120px;bottom:0'};background:url('${img('marina')}') 82% 40%/cover no-repeat;${wide ? '' : 'display:none;'}filter:saturate(1.15) contrast(1.05)}
.fade{position:absolute;inset:0;background:${wide
    ? 'linear-gradient(90deg,#040a1e 0%,#040a1e 34%,rgba(4,10,30,.8) 42%,rgba(4,10,30,.15) 54%,rgba(4,10,30,0) 64%),linear-gradient(0deg,rgba(4,10,30,.55) 0%,rgba(4,10,30,0) 30%)'
    : 'radial-gradient(90% 70% at 50% 0%,#1d3f94 0%,#0e2156 40%,#081333 70%,#040918 100%)'}}
.glow{position:absolute;${wide ? 'left:-160px;top:-120px;width:900px;height:900px' : 'left:180px;top:-300px;width:600px;height:600px'};border-radius:50%;background:radial-gradient(circle,rgba(29,63,148,.55) 0%,transparent 65%)}
.txt{position:absolute;z-index:3;${wide ? 'left:110px;top:0;bottom:0;width:760px;display:flex;flex-direction:column;justify-content:center' : 'left:0;right:0;top:30px;text-align:center;padding:0 30px'}}
.logo{font-family:'Saira Condensed';font-weight:900;font-size:${wide ? 40 : 26}px;letter-spacing:.02em;transform:skewX(-9deg);display:inline-block;transform-origin:left}.logo span{color:#ffcf3f}
.tag{display:table;align-self:flex-start;${wide ? '' : 'margin-left:auto;margin-right:auto;'}margin-top:${wide ? 18 : 8}px;padding:${wide ? '7px 18px' : '4px 12px'};border-radius:99px;font-weight:700;font-size:${wide ? (cjk ? 21 : 20) : 13}px;letter-spacing:${cjk ? '.06em' : '.18em'};color:#ffcf3f;border:1.5px solid rgba(255,207,63,.45);background:rgba(255,207,63,.1)}
h1{font-family:${fam.h};font-weight:900;text-transform:uppercase;line-height:${cjk ? 1.12 : 0.92};margin-top:${wide ? 18 : 8}px;${cjk ? '' : 'transform:skewX(-7deg);transform-origin:left;'}}
h1 span{display:block;white-space:nowrap}
h1 .a{font-size:${wide ? (cjk ? 92 : 118) : (cjk ? 50 : 62)}px;text-shadow:0 4px 20px rgba(0,0,0,.5)}
h1 .b{font-size:${wide ? (cjk ? 92 : 118) : (cjk ? 50 : 62)}px;background:linear-gradient(180deg,#fff3c2 0%,#ffcf3f 52%,#e39a12 100%);-webkit-background-clip:text;color:transparent;filter:drop-shadow(0 6px 16px rgba(0,0,0,.5));padding-right:8px}
.sub{margin-top:${wide ? 20 : 8}px;max-width:${wide ? 700 : 860}px;${wide ? '' : 'margin-left:auto;margin-right:auto;'}font-size:${wide ? 29 : 18}px;font-weight:500;line-height:1.3;color:#d3dcf6}
.pl{display:flex;gap:14px;margin-top:${wide ? 26 : 10}px;${wide ? '' : 'justify-content:center;'}}
.pl b{display:flex;align-items:center;gap:10px;padding:${wide ? '11px 20px' : '6px 13px'};border-radius:14px;font-size:${wide ? 22 : 14}px;font-weight:700;white-space:nowrap;background:linear-gradient(135deg,rgba(255,255,255,.18),rgba(255,255,255,.06));border:1px solid rgba(255,255,255,.28)}
.pl b i{width:${wide ? 11 : 8}px;height:${wide ? 11 : 8}px;border-radius:50%;background:#ffcf3f;box-shadow:0 0 10px #ffcf3f}
.card{position:absolute;z-index:4;border-radius:22px;padding:5px;background:linear-gradient(150deg,#3a466e,#0b1020);box-shadow:0 0 0 1.5px rgba(255,207,63,.55),0 22px 50px rgba(0,0,0,.6),0 0 60px rgba(255,190,60,.18)}
.card .im{width:100%;height:100%;border-radius:17px;background-color:#0a0f22;background-repeat:no-repeat}
</style></head><body>
<div class="bg"></div><div class="fade"></div><div class="glow"></div>
${cardHtml}
<div class="txt"><div><div class="logo">STAR<span>FOOT</span></div></div><div class="tag">${esc(T.tag)}</div>
<h1><span class="a fit">${esc(T.a)}</span><span class="b fit">${esc(T.b)}</span></h1>
${wide ? `<p class="sub">${esc(T.sub)}</p><div class="pl">${T.chips.map((c) => `<b><i></i>${esc(c)}</b>`).join('')}</div>` : ''}</div>
<script>
document.fonts.ready.then(() => {
  const maxW = ${wide ? 780 : W - 60};
  document.querySelectorAll('.fit').forEach((e) => { let fs = parseFloat(getComputedStyle(e).fontSize); e.style.display = 'inline-block'; while (e.scrollWidth > maxW && fs > 20) { fs -= 1; e.style.fontSize = fs + 'px'; } e.style.display = 'block'; });
  document.body.dataset.ready = 1;
});
</script></body></html>`;
}

(async () => {
  const b = await chromium.launch();
  for (const l of LANGS) {
    if (!CAP[l]) { console.log('yok', l); continue; }
    for (const [kind, w, h, W, H] of [['header', 1920, 823, 3840, 1646], ['search', 960, 640, 1920, 1280]]) {
      const pg = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: W / w });
      const f = path.join(__dirname, `_hdr_${l}_${kind}.html`); fs.writeFileSync(f, html(l, kind));
      await pg.goto('file://' + f); await pg.waitForFunction(() => document.body.dataset.ready === '1'); await pg.waitForTimeout(300);
      const png = path.join(OUT, `${l}-${kind}.png`);
      await pg.screenshot({ path: png });
      require('child_process').execFileSync('convert', [png, '-resize', `${W}x${H}!`, '-quality', '93', path.join(OUT, `${l}-${kind}.jpg`)]);
      fs.unlinkSync(png); fs.unlinkSync(f);
      await pg.close();
      console.log(l, kind, 'ok');
    }
  }
  await b.close();
})();
