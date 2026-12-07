// App Store tanıtım videosunu birleştirir: node vidmake.js <dil>
// Girdi: work/<dil>/<sahne>/f%04d.jpg (vid.js). Çıktı: /home/user/StarFoot/store/v2/preview/preview-<dil>.mp4
// Biçim mevcut store/asc/preview ile aynı: 886x1920, 30 fps, H.264 High yuv420p, AAC 48 kHz stereo; < 30 sn.
// Apple kuralı: yalnız uygulama görüntüsü + kısa yazılar; fiyat / "indir" çağrısı / cihaz / el yok.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const { execSync } = require('child_process');
const CAP = require('./captions');
const D = __dirname;
const lang = process.argv[2] || 'en';
const WORK = path.join(D, 'work', lang);
const OUT = path.join('/home/user/StarFoot/store/v2/preview', `preview-${lang}.mp4`);
const ICON = '/home/user/StarFoot/app/ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png';
const PF = 'file://' + path.join('/home/user/StarFoot/store/premium/fonts');
const RF = 'file:///home/user/StarFoot/fonts';
const W = 886, H = 1920, XF = 0.3; // geçiş süresi
const C = CAP[lang];
// [klasör, ilk kare, kare sayısı, yazı anahtarı, yazının üst konumu (px)]
const SEGS = [
  ['city', 4, 126, 'city', 1330],
  ['moment', ({ tr: [[8, 62], [118, 160]] })[lang] || [[8, 62], [96, 140]], 0, 'moment', 1300], // şut + gol, tekrar atlanır, sevinç (kare aralıkları kayda göre)
  ['map', 0, 75, 'explore', 1250],
  ['home', 0, 117, 'home', 1330],
  ['slv', 0, 96, 'slv', 1250],
  ['feed', 0, 96, 'phone', 1330],
  ['trophy', 0, 102, 'trophy', 1480],
];
const fam = { ja: "'Saira Condensed','Noto Sans JP'", zh: "'Saira Condensed','Noto Sans SC'", ar: "'Saira Condensed','SFAr','Noto Sans Arabic'" }[lang] || "'Saira Condensed'";
const famB = { ja: "'Barlow Semi Condensed','Noto Sans JP'", zh: "'Barlow Semi Condensed','Noto Sans SC'", ar: "'Barlow Semi Condensed','SFAr','Noto Sans Arabic'" }[lang] || "'Barlow Semi Condensed'";
const cjk = ['ja', 'zh', 'ar'].includes(lang);
const fontCss = [['Saira Condensed', 'saira-condensed', [800, 900]], ['Barlow Semi Condensed', 'barlow-semi-condensed', [600, 700]]]
  .flatMap(([f, n, ws]) => ws.flatMap((w) => ['latin', 'latin-ext'].map((s) => `@font-face{font-family:'${f}';font-weight:${w};src:url('${PF}/${n}-${s}-${w}-normal.woff2') format('woff2');}`))).join('')
  + ['600', '900'].map((w) => `@font-face{font-family:'SFAr';font-weight:${w};src:url('${RF}/cairo-arabic-${w}-normal.woff2') format('woff2');}`).join('');
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const base = `${fontCss}*{margin:0;padding:0;box-sizing:border-box}body{width:${W}px;height:${H}px;overflow:hidden;position:relative;color:#fff}`;
const capHtml = (a, b, top) => `<!doctype html><html><head><meta charset="utf-8"><style>${base}body{background:transparent}
.band{position:absolute;left:0;right:0;top:${top - 90}px;height:440px;background:linear-gradient(180deg,rgba(3,7,22,0) 0%,rgba(3,7,22,.84) 26%,rgba(3,7,22,.84) 74%,rgba(3,7,22,0) 100%)}
.h{position:absolute;left:30px;right:30px;top:${top}px;text-align:center;font-family:${fam};font-weight:900;text-transform:uppercase;${cjk ? '' : 'transform:skewX(-7deg);'}${lang === 'ar' ? 'direction:rtl;' : ''}}
.h span{display:block;white-space:nowrap;margin:0 auto}
.h .a{font-size:74px;line-height:1.05;letter-spacing:.01em}
.h .b{font-size:118px;line-height:${cjk ? 1.2 : 0.98};margin-top:4px;background:linear-gradient(180deg,#fff3c2,#ffcf3f 55%,#e39a12);-webkit-background-clip:text;color:transparent;filter:drop-shadow(0 8px 24px rgba(0,0,0,.5));padding:0 8px}
</style></head><body><div class="band"></div><div class="h"><span class="a fit">${esc(a)}</span><span class="b fit">${esc(b)}</span></div>
<script>document.fonts.ready.then(()=>{document.querySelectorAll('.fit').forEach((e)=>{let fs=parseFloat(getComputedStyle(e).fontSize);e.style.display='inline-block';while(e.scrollWidth>${W - 70}&&fs>30){fs-=2;e.style.fontSize=fs+'px';}e.style.display='block';});window.__ok=1;});</script></body></html>`;
const endHtml = `<!doctype html><html><head><meta charset="utf-8"><style>${base}
body{background:radial-gradient(120% 70% at 50% 35%,#1b3a8a 0%,#0d1f4f 45%,#050b1f 100%);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:44px}
img{width:330px;height:330px;border-radius:74px;box-shadow:0 30px 90px rgba(255,207,63,.35)}
.n{font-family:'Saira Condensed';font-weight:900;font-size:150px;transform:skewX(-7deg)}.n span{color:#ffcf3f}
.t{font-family:${famB};font-weight:600;font-size:56px;color:#cdd7f4;${lang === 'ar' ? 'direction:rtl;' : ''}}
</style></head><body><img src="file://${ICON}"><div class="n">STAR<span>FOOT</span></div><div class="t">${esc(C.end)}</div><script>document.fonts.ready.then(()=>{window.__ok=1;});</script></body></html>`;

(async () => {
  const tmp = path.join(WORK, '_pv'); fs.mkdirSync(tmp, { recursive: true }); fs.mkdirSync(path.dirname(OUT), { recursive: true });
  const b = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  const pg = await b.newPage({ viewport: { width: W, height: H } });
  const shot = async (html, file, transparent) => {
    const f = path.join(tmp, '_p.html'); fs.writeFileSync(f, html);
    await pg.goto('file://' + f); await pg.waitForFunction(() => window.__ok === 1); await pg.waitForTimeout(80);
    await pg.screenshot({ path: file, omitBackground: transparent });
  };
  for (const [i, s] of SEGS.entries()) { const t = C[s[3]]; await shot(capHtml(t.a, t.b, s[4]), path.join(tmp, `cap${i}.png`), true); }
  await shot(endHtml, path.join(tmp, 'end.png'), false);
  await b.close();

  const enc = '-c:v libx264 -preset slow -crf 16 -pix_fmt yuv420p -r 30 -an';
  const parts = [];
  SEGS.forEach((sg, i) => {
    let [dir, st, n] = sg;
    if (Array.isArray(st)) {
      // kare aralıklarını sırayla tek klasöre bağla
      const sd = path.join(tmp, `r${i}`); fs.rmSync(sd, { recursive: true, force: true }); fs.mkdirSync(sd);
      let k = 0; st.forEach(([a, z]) => { for (let f = a; f <= z; f++) fs.symlinkSync(path.join(WORK, dir, `f${String(f).padStart(4, '0')}.jpg`), path.join(sd, `f${String(k++).padStart(4, '0')}.jpg`)); });
      dir = path.relative(WORK, sd); st = 0; n = k; sg[2] = n;
    }
    const o = path.join(tmp, `s${i}.mp4`);
    // yazı segment başlarken 0.25 sn'de belirir, sonda geçişle birlikte kaybolur
    execSync(`ffmpeg -loglevel error -y -framerate 30 -start_number ${st} -i "${path.join(WORK, dir)}/f%04d.jpg" -loop 1 -t ${n / 30} -i "${path.join(tmp, `cap${i}.png`)}" -filter_complex "[0]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1[v];[1]format=rgba,fade=in:st=0.15:d=0.25:alpha=1[c];[v][c]overlay=0:0:shortest=1" -frames:v ${n} ${enc} "${o}"`);
    parts.push([o, n / 30]);
  });
  const eo = path.join(tmp, 'end.mp4');
  execSync(`ffmpeg -loglevel error -y -loop 1 -t 2.2 -i "${path.join(tmp, 'end.png')}" -frames:v 66 ${enc} "${eo}"`);
  parts.push([eo, 2.2]);
  // xfade zinciri
  let f = '', last = '[0:v]', off = 0;
  for (let i = 1; i < parts.length; i++) {
    off += parts[i - 1][1] - XF;
    const lab = i === parts.length - 1 ? '[vout]' : `[x${i}]`;
    f += `${last}[${i}:v]xfade=transition=${i === parts.length - 1 ? 'fadeblack' : 'fade'}:duration=${XF}:offset=${off.toFixed(3)}${lab};`;
    last = `[x${i}]`;
  }
  const dur = parts.reduce((a, p) => a + p[1], 0) - XF * (parts.length - 1);
  const silent = path.join(tmp, 'v.mp4');
  execSync(`ffmpeg -loglevel error -y ${parts.map((p) => `-i "${p[0]}"`).join(' ')} -filter_complex "${f.slice(0, -1)}" -map "[vout]" ${enc} "${silent}"`);
  // ses (sentez, telifsiz): hafif uğultu, geçişlerde whoosh, golde ve kupada tribün, kapanışta chime
  const cuts = []; let acc = 0; parts.forEach((p) => { cuts.push(acc); acc += p[1] - XF; });
  const S = {
    whoosh: 'anoisesrc=d=0.45:c=pink:a=0.32:r=48000,bandpass=f=1400:w=1800,afade=in:d=0.22,afade=out:st=0.22:d=0.23',
    crowd: 'anoisesrc=d=2.8:c=pink:a=0.3:r=48000,bandpass=f=900:w=1400,afade=in:d=0.25,afade=out:st=1.3:d=1.5',
    hum: `anoisesrc=d=${dur.toFixed(2)}:c=brown:a=0.08:r=48000,lowpass=f=500`,
    chime: "aevalsrc='0.2*(sin(2*PI*1047*t)*exp(-t*3)+sin(2*PI*1319*t)*exp(-(t-0.12)*3)*gt(t,0.12)+sin(2*PI*1568*t)*exp(-(t-0.24)*3)*gt(t,0.24))':s=48000:d=1.8",
  };
  // gol anı: moment segmentinde ~1.3 sn (şut 30. karede, ilk kare 8)
  const cues = [['hum', 0], ...cuts.slice(1).map((t) => ['whoosh', Math.max(0, t - 0.15)]), ['crowd', cuts[1] + 1.2], ['crowd', cuts[6] + 0.2], ['chime', cuts[7] + 0.2]];
  const ins = cues.map(([k]) => `-f lavfi -i "${S[k]}"`).join(' ');
  const mix = cues.map(([, t], i) => `[${i + 1}]aformat=channel_layouts=stereo,adelay=${Math.round(t * 1000)}|${Math.round(t * 1000)}[a${i}]`).join(';');
  execSync(`ffmpeg -loglevel error -y -i "${silent}" ${ins} -filter_complex "${mix};${cues.map((_, i) => `[a${i}]`).join('')}amix=inputs=${cues.length}:normalize=0:duration=longest,atrim=0:${dur.toFixed(3)},alimiter=limit=0.9[a]" -map 0:v -map "[a]" -c:v copy -c:a aac -b:a 256k -ar 48000 -ac 2 -t ${dur.toFixed(3)} -movflags +faststart "${OUT}"`);
  console.log('ok', OUT, dur.toFixed(2) + ' sn');
})();
