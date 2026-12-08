// App Store ürün sayfası başlığı (21:9, 3840x1646, PNG) ve arama sonucu görseli (3:2, 1920x1280), oyunun kendi ekranlarıyla.
// Apple kuralı: ana öğeler ortadaki güvenli alanda (başlık 1646x661 @1097,493; arama ~%56x%40 ortada), kısa metin, sade kompozisyon.
// Ortada logo + kısa başlık; solda gerçek 2D maç ekranı (telefon), sağda 3D şehir kartları; arka plan 3D yat kulübü.
// Önce: node hdr_cap.js (hdr/raw/*.png) ve cap.js (raw/<dil>/moment.png)   Sonra: node hdr_make.js [tr,en,...]
// Çıktı: ../header/<dil>-header.png, <dil>-search.jpg  (SAFE=1 güvenli alanı çizer, kontrol için)
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const { execFileSync } = require('child_process');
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
  ja: { h: "'Saira Condensed','Noto Sans JP'" },
  zh: { h: "'Saira Condensed','Noto Sans SC'" },
};
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const img = (n) => 'file://' + path.join(RAW, n + '.png');

// yerleşim (CSS piksel; çıktı 2x). safe = Apple güvenli alanı
const L = {
  header: { W: 1920, H: 823, OW: 3840, OH: 1646, safe: { x: 548.5, y: 246.5, w: 823, h: 330.5 },
    phone: { x: 150, y: 70, w: 330, h: 690, r: -4 },
    cards: [{ n: 'club', x: 1450, y: 105, w: 380, h: 240, r: 3, pos: '42% 45%', size: '190%' }, { n: 'home', x: 1430, y: 470, w: 380, h: 250, r: -3, pos: '50% 50%', size: '165%' }],
    h1: 108, logo: 34 },
  search: { W: 960, H: 640, OW: 1920, OH: 1280, safe: { x: 209, y: 191, w: 542, h: 257.5 },
    phone: { x: 24, y: 70, w: 200, h: 420, r: -4 },
    cards: [{ n: 'club', x: 742, y: 80, w: 200, h: 150, r: 3, pos: '42% 45%', size: '260%' }, { n: 'home', x: 736, y: 380, w: 200, h: 150, r: -3, pos: '50% 50%', size: '220%' }],
    h1: 66, logo: 24 },
};

function html(l, kind) {
  const T = CAP[l].city, cjk = l === 'ja' || l === 'zh', fam = FAM[l] || { h: "'Saira Condensed'" };
  const z = L[kind], s = z.safe, p = z.phone;
  const match = 'file://' + path.join(__dirname, 'raw', l, 'moment.png');
  const cards = z.cards.map((c) => `<div class="card" style="left:${c.x}px;top:${c.y}px;width:${c.w}px;height:${c.h}px;transform:rotate(${c.r}deg)"><div class="im" style="background-image:url('${img(c.n)}');background-size:${c.size} auto;background-position:${c.pos}"></div></div>`).join('');
  const h1 = cjk ? Math.round(z.h1 * 0.85) : z.h1;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
${fontCss}
*{margin:0;padding:0;box-sizing:border-box}
body{width:${z.W}px;height:${z.H}px;overflow:hidden;position:relative;color:#fff;background:#040a1e}
.bg{position:absolute;inset:0;background:url('${img('marina')}') 70% 40%/cover no-repeat;filter:saturate(1.1)}
.shade{position:absolute;inset:0;background:radial-gradient(${Math.round(s.w * 0.75)}px ${Math.round(s.h * 0.95)}px at 50% 50%,rgba(4,10,30,.78) 0%,rgba(4,10,30,.62) 50%,rgba(4,10,30,.25) 85%,rgba(4,10,30,.1) 100%),linear-gradient(90deg,rgba(4,10,30,.55),rgba(4,10,30,0) 30%,rgba(4,10,30,0) 70%,rgba(4,10,30,.45)),linear-gradient(rgba(10,24,70,.42),rgba(10,24,70,.42))}
.card{position:absolute;z-index:2;border-radius:${kind === 'header' ? 22 : 16}px;padding:${kind === 'header' ? 5 : 4}px;background:linear-gradient(150deg,#3a466e,#0b1020);box-shadow:0 0 0 1.5px rgba(255,207,63,.55),0 22px 50px rgba(0,0,0,.6),0 0 60px rgba(255,190,60,.18)}
.card .im{width:100%;height:100%;border-radius:${kind === 'header' ? 17 : 12}px;background-color:#0a0f22;background-repeat:no-repeat}
.phone{position:absolute;z-index:2;left:${p.x}px;top:${p.y}px;width:${p.w}px;height:${p.h}px;transform:rotate(${p.r}deg);border-radius:${kind === 'header' ? 40 : 26}px;padding:${kind === 'header' ? 9 : 6}px;background:linear-gradient(150deg,#3a466e,#0b1020 45%,#1c2643);box-shadow:0 0 0 1.5px rgba(255,207,63,.6),0 26px 60px rgba(0,0,0,.65),0 0 70px rgba(80,220,140,.22)}
.phone .im{width:100%;height:100%;border-radius:${kind === 'header' ? 32 : 21}px;background:#0a0f22 url('${match}') 50% 0%/100% auto no-repeat}
.txt{position:absolute;z-index:3;left:${s.x}px;top:${s.y}px;width:${s.w}px;height:${s.h}px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}
.logo{font-family:'Saira Condensed';font-weight:900;font-size:${z.logo}px;letter-spacing:.02em;transform:skewX(-9deg)}.logo span{color:#ffcf3f}
h1{font-family:${fam.h};font-weight:900;text-transform:uppercase;line-height:${cjk ? 1.1 : 0.92};margin-top:${kind === 'header' ? 12 : 8}px;${cjk ? '' : 'transform:skewX(-7deg);'}}
h1 span{display:block;white-space:nowrap}
h1 .a{font-size:${h1}px;text-shadow:0 4px 22px rgba(0,0,0,.6)}
h1 .b{font-size:${h1}px;background:linear-gradient(180deg,#fff3c2 0%,#ffcf3f 52%,#e39a12 100%);-webkit-background-clip:text;color:transparent;filter:drop-shadow(0 6px 16px rgba(0,0,0,.55));padding:0 8px}
.safe{position:absolute;z-index:9;left:${s.x}px;top:${s.y}px;width:${s.w}px;height:${s.h}px;outline:2px dashed #f0f;display:${process.env.SAFE ? 'block' : 'none'}}
</style></head><body>
<div class="bg"></div><div class="shade"></div>
<div class="phone"><div class="im"></div></div>${cards}
<div class="txt"><div class="logo">STAR<span>FOOT</span></div><h1><span class="a fit">${esc(T.a)}</span><span class="b fit">${esc(T.b)}</span></h1></div>
<div class="safe"></div>
<script>
document.fonts.ready.then(() => {
  const maxW = ${Math.round(s.w - 20)};
  document.querySelectorAll('.fit').forEach((e) => { let fs = parseFloat(getComputedStyle(e).fontSize); e.style.display = 'inline-block'; while (e.scrollWidth > maxW && fs > 20) { fs -= 1; e.style.fontSize = fs + 'px'; } e.style.display = 'block'; });
  document.body.dataset.ready = 1;
});
</script></body></html>`;
}

(async () => {
  const b = await chromium.launch();
  for (const l of LANGS) {
    if (!CAP[l]) { console.log('yok', l); continue; }
    for (const kind of ['header', 'search']) {
      const z = L[kind];
      const pg = await b.newPage({ viewport: { width: z.W, height: z.H }, deviceScaleFactor: z.OW / z.W });
      const f = path.join(__dirname, `_hdr_${l}_${kind}.html`); fs.writeFileSync(f, html(l, kind));
      await pg.goto('file://' + f); await pg.waitForFunction(() => document.body.dataset.ready === '1'); await pg.waitForTimeout(300);
      const tmp = path.join(OUT, `_${l}-${kind}.png`);
      await pg.screenshot({ path: tmp });
      // saydamlık (alpha) olmasın: Apple kuralı
      const out = path.join(OUT, `${l}-${kind}.${kind === 'header' ? 'png' : 'jpg'}`);
      execFileSync('convert', [tmp, '-resize', `${z.OW}x${z.OH}!`, '-background', '#040a1e', '-alpha', 'remove', '-alpha', 'off', ...(kind === 'header' ? ['-define', 'png:color-type=2'] : ['-quality', '93']), out]);
      fs.unlinkSync(tmp); fs.unlinkSync(f);
      await pg.close();
      console.log(l, kind, 'ok');
    }
  }
  await b.close();
})();
