// Başlangıç paketi teklifi (1.0.41+): ilk profesyonel sözleşmeden sonra, paketi olmayan oyuncuya BİR KEZ, ayrı pencerede.
//  • Günde en fazla bir teklif (Nudge): o gün başka bir tanıtım görüldüyse ertesi güne kalır; yalnız ana ekranda, başka pencere yokken.
//  • Kıyafetler oyuncunun kendi 3D karakterinde (bir kez çizilen iki küçük resim). WebGL açılamazsa ya da cihazda 3D çökmesi
//    yaşandıysa 3D hiç denenmez; kıyafetler simgeyle listelenir.
//  • Satın alma mevcut Tokens.buy('starter') ile (fiyat mağazadan; fiyat gelmediyse pencere açılmaz). Olay: starter_view { source }.
const Starter = (() => {
  const QK = 'sf_stoffer';
  const T2 = (x) => (typeof I18N !== 'undefined' && I18N.t ? I18N.t(x) : x);
  const esc = (x) => (typeof U !== 'undefined' && U.esc ? U.esc(String(x)) : String(x));
  const get = () => { try { const v = JSON.parse(localStorage.getItem(QK) || '{}'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } };
  const put = (v) => { try { localStorage.setItem(QK, JSON.stringify(v)); } catch (e) { /* yok */ } };
  const can = () => { try { return typeof Tokens !== 'undefined' && typeof Premium !== 'undefined' && Premium.available() && !Tokens.starterOwned(); } catch (e) { return false; } };
  const track = (n, p) => { try { Premium.track(n, p || {}); } catch (e) { /* yok */ } };

  // ilk profesyonel sözleşme: teklif sıraya alınır (bir kez); dönüş true ise sıraya alındı
  function queue(src) {
    const o = get();
    if (o.done || o.q || !can()) return false;
    o.q = src || 'pro'; o.t = Date.now(); put(o);
    return true;
  }
  // Nudge.tick'ten (ana ekran her çizildiğinde): sırada teklif varsa ve günün teklif hakkı kullanılmadıysa açar
  function tick() {
    const o = get();
    if (!o.q || o.done) return false;
    if (!can()) { if (typeof Tokens !== 'undefined' && Tokens.starterOwned && Tokens.starterOwned()) { o.done = Date.now(); delete o.q; put(o); } return false; }
    if (typeof Nudge === 'undefined') return false;
    const d = Nudge.day(), n = Nudge.get();
    if (n.v === d || n.s === d) return false;
    if (!Tokens.price.starter) { if (!Tokens.loaded && Tokens.load && !tick._ld) { tick._ld = 1; Tokens.load().then(() => { tick._ld = 0; }, () => { tick._ld = 0; }); } return false; }
    clearTimeout(tick._t);
    tick._t = setTimeout(() => {
      const o2 = get(), n2 = Nudge.get();
      if (!o2.q || o2.done || !can() || !Nudge.free() || n2.v === d || n2.s === d || !Tokens.price.starter) return;
      n2.v = d; Nudge.put(n2);
      const src = o2.q; o2.done = Date.now(); delete o2.q; put(o2);
      open('auto_' + src);
    }, 1400);
    return true;
  }

  // ---------- kıyafetler oyuncunun karakterinde (3D, bir kez çizilir) ----------
  const OUTS = [
    { k: 'tux', wear: { o: 'tux', c: '#15161a' }, acc: {} },
    { k: 'leather', wear: { o: 'leather', c: '#1c1a1a' }, acc: { sunglasses: '#1c1c22', chain: '#d8b25a' } },
  ];
  let shotP = null;
  function shots() {
    if (shotP) return shotP;
    shotP = (async () => {
      try {
        if (typeof Home3D === 'undefined' || !Home3D.load || typeof Game === 'undefined' || !Game.p || typeof Sprites === 'undefined') return null;
        const gd = Home3D.glGuard ? Home3D.glGuard() : null;
        if (gd && gd.safe) return null; // bu cihazda 3D daha önce çöktü: denenmez
        await Promise.race([Home3D.load(), new Promise((r, j) => setTimeout(() => j(new Error('zaman aşımı')), 8000))]);
        const T = window.THREE;
        if (!T || !window.HomeChar || !HomeChar.make) return null;
        const W = 360, H = 480, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
        let r;
        try { r = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: true }); } catch (e) { return null; }
        r.setPixelRatio(1); r.setSize(W, H, false);
        if (r.outputEncoding !== undefined && T.sRGBEncoding) r.outputEncoding = T.sRGBEncoding;
        const sc = new T.Scene();
        sc.add(new T.HemisphereLight(0xffffff, 0x3a4560, 1.05));
        const dl = new T.DirectionalLight(0xffffff, 1.15); dl.position.set(1.6, 3.2, 2.6); sc.add(dl);
        const cam = new T.PerspectiveCamera(26, W / H, 0.05, 60);
        const p = Game.p, look = Sprites.me(p), out = [];
        for (const o of OUTS) {
          let ch = null;
          try {
            ch = HomeChar.make(look, { wear: o.wear, acc: o.acc, number: null, shirt: '#ffffff', shirt2: '#ffffff' }, T);
            sc.add(ch.g);
            try { ch.setPose('idle'); ch.update(0.5); } catch (e) { /* duruş yok */ }
            ch.g.rotation.y = -0.38;
            const b = new T.Box3().setFromObject(ch.g), h = Math.max(0.5, b.max.y - b.min.y), cy = b.min.y + h * 0.52;
            cam.position.set(h * 0.32, cy + h * 0.06, h * 2.35); cam.lookAt(0, cy, 0);
            r.render(sc, cam);
            out.push(cv.toDataURL('image/png'));
          } catch (e) { /* bu kıyafet çizilemedi */ }
          if (ch) { try { sc.remove(ch.g); ch.dispose(); } catch (e) { /* yok */ } }
        }
        try { r.dispose(); if (r.forceContextLoss) r.forceContextLoss(); } catch (e) { /* yok */ }
        return out.length === OUTS.length ? out : null;
      } catch (e) { return null; }
    })();
    shotP.then((v) => { if (!v) shotP = null; });
    return shotP;
  }

  function html(imgs) {
    const st = Tokens.STARTER, names = { tux: T2('Smokin'), leather: T2('Deri ceket'), sunglasses: T2('Güneş gözlüğü'), chain: T2('Zincir kolye') };
    const pics = imgs ? `<div class="stp-pics">${imgs.map((u, i) => `<figure><img src="${u}" alt=""><figcaption>${esc(i ? `${names.leather} · ${names.sunglasses} · ${names.chain}` : names.tux)}</figcaption></figure>`).join('')}</div>`
      : `<div class="stp-pics wait" aria-hidden="true"><figure><i></i></figure><figure><i></i></figure></div>`;
    return `${pics}<ul class="prem-l stp-l">
      <li><b>${esc(T2('{n} Yıldız Token').replace('{n}', st.n))}</b><small>${esc(T2('{n} aktiviteye yeter').replace('{n}', st.n))}</small></li>
      <li><b>${esc(T2('4 şık parça, her kariyerinde'))}</b><small>${esc([names.tux, names.leather, names.sunglasses, names.chain].join(' · '))}</small></li></ul>`;
  }
  // teklif penceresi (otomatik teklif ya da başka bir yerden açılış)
  function open(src) {
    if (!can() || typeof Paywall === 'undefined') return null;
    const pr = Tokens.price.starter;
    if (!pr || !pr.s) return null; // fiyatsız düğme gösterilmez
    if (typeof Nudge !== 'undefined' && Nudge.seen) Nudge.seen();
    track('starter_view', { source: src || 'menu' });
    const tok = 'st' + Date.now().toString(36);
    const m = Paywall.open({
      kind: 'tok', wide: true, tag: esc(T2('Tek seferlik')), title: esc(T2('Başlangıç paketi')),
      sub: esc(T2('Profesyonel oldun! Yeni hayatına yakışır bir görünüm ve 40 aktivitelik token.')),
      body: `<div class="stp" data-stp="${tok}">${html(null)}</div>`,
      foot: Paywall.trust([T2('Tek seferlik satın alma'), T2('Abonelik yok'), T2('Tüm kariyerlerinde geçerli'), T2(Paywall.store())]),
      btns: [
        { t: Paywall.cta(Icon('gift'), 'Başlangıç paketini al', pr.s), cls: 'btn-big pw-cta', fn: () => { Tokens.buy('starter'); } },
        { t: 'Kapat', cls: 'btn-ghost pw-link' },
      ],
    });
    shots().then((imgs) => {
      const box = document.querySelector(`#modal:not(.hidden) [data-stp="${tok}"]`);
      if (!box) return;
      box.innerHTML = html(imgs || []);
      if (!imgs) { const w = box.querySelector('.stp-pics'); if (w) w.remove(); }
      try { if (typeof UI !== 'undefined' && UI.strip) UI.strip(box); } catch (e) { /* yok */ }
    });
    return m;
  }
  return { queue, tick, open, shots, _get: get, _reset: () => { put({}); shotP = null; } };
})();
if (typeof window !== 'undefined') window.Starter = Starter;
