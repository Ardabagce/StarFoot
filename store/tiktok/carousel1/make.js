// TikTok fotoğraf carousel'i (1080x1920): oyunun gerçek ekran görüntüleriyle "mahalleden Altın Yıldız'a" hikâyesi.
// Çalıştır: node store/tiktok/carousel1/make.js  → store/tiktok/carousel1/out/01.jpg … 09.jpg
// Güvenli alan (TikTok'ta denendi): üstte ~380 px (saat + arama çubuğu), altta ~320 px (başlık/açıklama),
// sağda ~150 px (beğen/yorum düğmeleri) boş bırakılır.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const REPO = path.resolve(__dirname, '../../..');
const RAW = path.join(REPO, 'store/v2/src/raw/tr');
const OUT = path.join(__dirname, 'out');
const PF = 'file://' + path.join(REPO, 'store/premium/fonts');
const ICON = 'file://' + path.join(REPO, 'icons/icon-512.png');
const img = (n) => 'file://' + path.join(RAW, n + '.png');

const fonts = [['Saira Condensed', 'saira-condensed', [800, 900]], ['Barlow Semi Condensed', 'barlow-semi-condensed', [500, 600, 700]]]
  .flatMap(([fam, f, ws]) => ws.flatMap((w) => ['latin', 'latin-ext'].map((s) => `@font-face{font-family:'${fam}';font-weight:${w};src:url('${PF}/${f}-${s}-${w}-normal.woff2') format('woff2');}`))).join('\n');

// pos: ekran görüntüsünün çerçevede görünen kısmı (object-position y %)
const SLIDES = [
  { kind: 'hook' },
  { a: '8 YAŞ', b: 'MAHALLE MAÇI', sub: 'Kenarda bir scout izliyor. Tek bir gol hayatını değiştirebilir.', shot: 'street', pos: 35 },
  { a: 'TOP SENİN', b: 'AYAĞINDA', sub: 'Kritik anlarda oyunu sen oynuyorsun: nişan al, vur, maçı belirle.', shot: 'moment', pos: 30 },
  { a: '16 YAŞ', b: 'TEKLİF YAĞIYOR', sub: 'Kulüpler kapında. Hangisine imza atacağın tamamen sana kalmış.', shot: 'offers', pos: 12 },
  { a: 'MAAŞINI', b: 'SEN PAZARLA', sub: 'Haftalık maaş, imza parası, serbest kalma maddesi. Masadan kalkmak da var.', shot: 'nego', pos: 25 },
  { kind: 'trio', a: 'PARA GELDİ…', b: 'HAYAT DEĞİŞTİ', sub: 'Yat kulübü, araba galerisi, gece kulübü… 40’tan fazla 3D mekân.', shots: ['pl_marina', 'pl_cars', 'pl_club'] },
  { a: 'KİRALIK DAİREDEN', b: 'MALİKÂNEYE', sub: 'Evini büyüt, her odasını gez. Hepsi 3D.', shot: 'home', pos: 22 },
  { a: 'VE SONUNDA…', b: 'ALTIN YILDIZ', sub: 'Dünyanın en iyi futbolcusu. Ama her kariyer böyle bitmiyor…', shot: 'golden', pos: 20 },
  { kind: 'cta' },
];

const base = `${fonts}
*{box-sizing:border-box;margin:0;padding:0}
body{width:1080px;height:1920px;overflow:hidden;position:relative;color:#fff;font-family:'Barlow Semi Condensed',sans-serif;
 background:radial-gradient(120% 70% at 50% 0%,#1d3f8f 0%,#0c1a3d 55%,#070f26 100%)}
body:before{content:'';position:absolute;inset:0;background:repeating-linear-gradient(90deg,rgba(255,255,255,.025) 0 90px,transparent 90px 180px)}
.logo{position:absolute;top:70px;left:0;right:0;text-align:center;font-family:'Saira Condensed';font-weight:900;font-size:40px;letter-spacing:.04em;opacity:.9}
.logo span{color:#ffcf3f}
.hd{position:absolute;top:400px;left:70px;right:70px;text-align:center}
h1{font-family:'Saira Condensed';font-weight:900;text-transform:uppercase;line-height:.92;transform:skewX(-7deg);text-shadow:0 6px 0 rgba(0,0,0,.35)}
h1 .a{display:block;font-size:104px;color:#fff}
h1 .b{display:block;font-size:128px;color:#ffcf3f}
.sub{margin-top:26px;font-size:40px;font-weight:600;line-height:1.22;color:#dbe4ff}
.frame{position:absolute;left:50%;transform:translateX(-50%);border-radius:44px;overflow:hidden;border:6px solid rgba(255,255,255,.9);box-shadow:0 30px 80px rgba(0,0,0,.55)}
.frame img{width:100%;height:100%;object-fit:cover;display:block}
.num{position:absolute;top:66px;left:60px;font-family:'Saira Condensed';font-weight:800;font-size:34px;color:#ffcf3f;opacity:.85}
`;

function html(s, i) {
  const n = ''; // üstte TikTok'un kendi çubuğu var: logo ve sayı yok
  if (s.kind === 'hook') {
    return `<style>${base}
.h1{position:absolute;top:390px;left:50px;right:50px;text-align:center}
.h1 h1 .a{font-size:100px}.h1 h1 .b{font-size:120px}
.pair{position:absolute;top:690px;left:0;right:0;height:800px}
.card{position:absolute;top:0;width:420px;height:760px;border-radius:40px;overflow:hidden;border:6px solid #fff;box-shadow:0 30px 80px rgba(0,0,0,.6)}
.card img{width:100%;height:100%;object-fit:cover}
.c1{left:40px;transform:rotate(-5deg)}.c2{left:490px;transform:rotate(5deg);border-color:#ffcf3f}
.lab{position:absolute;bottom:-4px;left:0;right:0;padding:18px 0 22px;text-align:center;font-family:'Saira Condensed';font-weight:900;font-size:54px;background:linear-gradient(transparent,rgba(0,0,0,.85) 40%)}
.c2 .lab{color:#ffcf3f}
.arrow{position:absolute;top:305px;left:470px;transform:translateX(-50%);width:150px;height:150px;border-radius:50%;background:#ffcf3f;color:#0c1a3d;font-family:'Saira Condensed';font-weight:900;font-size:110px;line-height:146px;text-align:center;box-shadow:0 12px 40px rgba(0,0,0,.5);z-index:3}
.swipe{position:absolute;top:1505px;left:0;right:0;text-align:center;font-family:'Saira Condensed';font-weight:900;font-size:62px;color:#ffcf3f;transform:skewX(-7deg)}
</style>${n}
<div class="h1"><h1><span class="a">8 YAŞINDA MAHALLEDE</span><span class="b">TOP OYNUYORDU…</span></h1></div>
<div class="pair"><div class="card c1"><img src="${img('street')}" style="object-position:50% 30%"><div class="lab">8 YAŞ</div></div>
<div class="arrow">›</div>
<div class="card c2"><img src="${img('golden')}" style="object-position:50% 20%"><div class="lab">ALTIN YILDIZ</div></div></div>
<div class="swipe">NASIL OLDU? KAYDIR →</div>`;
  }
  if (s.kind === 'cta') {
    return `<style>${base}
.ic{position:absolute;top:440px;left:50%;transform:translateX(-50%);width:300px;height:300px;border-radius:66px;box-shadow:0 30px 80px rgba(0,0,0,.6)}
.big{position:absolute;top:800px;left:60px;right:60px;text-align:center}
.big h1 .a{font-size:96px}.big h1 .b{font-size:112px}
.free{position:absolute;top:1230px;left:120px;right:120px;text-align:center;font-size:44px;font-weight:700;line-height:1.3}
.pill{display:inline-block;margin-top:26px;padding:16px 40px;border-radius:99px;background:#ffcf3f;color:#0c1a3d;font-family:'Saira Condensed';font-weight:900;font-size:50px;transform:skewX(-7deg)}
</style>${n}
<img class="ic" src="${ICON}">
<div class="big"><h1><span class="a">SENİN KARİYERİN</span><span class="b">NASIL BİTERDİ?</span></h1></div>
<div class="free">App Store ve Google Play’de ücretsiz<br><span class="pill">“STARFOOT” DİYE ARA</span></div>`;
  }
  const top = `<div class="hd"><h1><span class="a">${s.a}</span><span class="b">${s.b}</span></h1><div class="sub">${s.sub}</div></div>`;
  if (s.kind === 'trio') {
    const cards = s.shots.map((k, j) => `<div class="frame" style="top:${820 + j * 15}px;width:265px;height:740px;left:${200 + j * 295}px;transform:translateX(-50%) rotate(${(j - 1) * 4}deg)"><img src="${img(k)}" style="object-position:50% 22%"></div>`).join('');
    return `<style>${base}</style>${n}${top}${cards}`;
  }
  return `<style>${base}</style>${n}${top}<div class="frame" style="top:820px;width:600px;height:770px"><img src="${img(s.shot)}" style="object-position:50% ${s.pos}%"></div>`;
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  for (let i = 0; i < SLIDES.length; i++) {
    const f = path.join(__dirname, `.tmp${i}.html`);
    fs.writeFileSync(f, `<!doctype html><meta charset="utf-8">${html(SLIDES[i], i)}`);
    await p.goto('file://' + f);
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(300);
    await p.screenshot({ path: path.join(OUT, String(i + 1).padStart(2, '0') + '.jpg'), type: 'jpeg', quality: 92 });
    fs.unlinkSync(f);
  }
  await b.close();
  console.log('ok', OUT);
})();
