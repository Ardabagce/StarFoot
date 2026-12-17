// İlk açılış tanıtımı: yeni oyuncuya oyunun neler sunduğunu 7 kısa sayfada gösterir (atlanabilir).
// Yalnız gerçekten yeni oyuncuya ve bir kez gösterilir:
//  - kariyeri ya da oyun geçmişi olan (eski) oyuncu bu sürümün ilk açılışında 'old' olarak işaretlenir, hiç görmez;
//  - uygulamayı daha önce açmış (güncelleme alan) oyuncu da görmez (sf_review ilk açılış zamanı bu açılıştan eski);
//  - uygulamada önce dosya yedeği (Durable/SaveBak) ve iCloud geri yüklemesi beklenir; kayıt gelirse gösterilmez;
//  - depolama okunamıyorsa ya da bir şey belirsizse gösterilmez.
// Kaydı ve satın almaları değiştirmez. Maç eğitimi (Tutorial) ilk maçtan önce yine önerilir.
const ONB_KEY = 'sf_onb'; // 'done' | 'skipped' | 'old'
const ONB_NEW = 'sf_onb_p'; // bu sürümle ilk kez açan yeni oyuncu (tanıtım bitene kadar)
const ONB_OLD_EXACT = ['starfoot_save_v1', 'starfoot_tut', 'starfoot_whatsnew', 'starfoot_edit', 'sf_hof', 'sf_badges', 'sf_lp', 'sf_wc', 'sf_wc_album', 'sf_daily', 'sf_notif_asked', 'sf_tokens_bought', 'sf_slv_tok', 'sf_tdwk', 'sf_tdch', 'sf_starter'];
const ONB_OLD_PREFIX = ['starfoot_slot_', 'starfoot_sum_', 'starfoot_coach', 'starfoot_pack_', 'sf_hofw_'];

const Onboarding = {
  st: null, // açık tanıtımın durumu
  cloudDone: false,
  native() { try { const C = window.Capacitor; return !!(C && C.isNativePlatform && C.isNativePlatform()); } catch (e) { return false; } },
  // Oyun geçmişi var mı? (kariyer, mod kaydı, eğitim, güncelleme duyurusu, rozetler...) Depolama okunamazsa eski say.
  isOld() {
    try {
      const n = localStorage.length;
      for (let i = 0; i < n; i++) {
        const k = localStorage.key(i);
        if (!k) continue;
        if (ONB_OLD_EXACT.includes(k) || ONB_OLD_PREFIX.some((p) => k.startsWith(p))) return true;
      }
      return false;
    } catch (e) { return true; }
  },
  mark(v) { try { localStorage.setItem(ONB_KEY, v); localStorage.removeItem(ONB_NEW); } catch (e) { /* depolama yok */ } },
  // Bu sürümün ilk çalışması: eski oyuncuyu ve güncelleme alanı işaretle (Tutorial.init gibi)
  init() {
    try {
      if (localStorage.getItem(ONB_KEY)) return;
      if (Onboarding.isOld()) { Onboarding.mark('old'); return; }
      if (localStorage.getItem(ONB_NEW)) return; // yeni oyuncu, tanıtımı henüz bitirmedi
      // Uygulama bu açılıştan önce de açılmış mı? (Review.init ilk açılış zamanını her açılışta yazar)
      let first = 0;
      try { first = (JSON.parse(localStorage.getItem('sf_review') || '{}') || {}).first || 0; } catch (e) { first = 0; }
      const t0 = (performance && performance.timeOrigin) || Date.now();
      if (first && first < t0 - 1500) { Onboarding.mark('old'); return; }
      localStorage.setItem(ONB_NEW, '1');
      if (localStorage.getItem(ONB_NEW) !== '1') throw new Error('depo yazılamadı');
    } catch (e) { Onboarding.broken = true; }
  },
  eligible() {
    if (Onboarding.broken) return false;
    try { return !localStorage.getItem(ONB_KEY) && localStorage.getItem(ONB_NEW) === '1' && !Onboarding.isOld(); } catch (e) { return false; }
  },
  // Ekran tanıtıma uygun mu? (başlık ekranı, açık pencere/kariyer/derin bağlantı yok)
  free() {
    const vis = (id) => { const e = document.getElementById(id); return !!e && !e.classList.contains('hidden'); };
    if (typeof Game === 'undefined' || Game.state || !vis('title')) return false;
    if (vis('modal') || vis('match') || vis('create') || vis('hub') || vis('coach') || vis('tut')) return false;
    if (document.querySelector('#busy.on, .ad-ov, .set-sheet.on')) return false;
    if (typeof DeepLink !== 'undefined' && DeepLink.pending) return false;
    return true;
  },
  // Uygulama dosyalarında kariyer kopyası var mı? (web deposu silinmişse SaveBak/Durable geri getirecek)
  async filesOld() {
    const F = typeof SaveBak !== 'undefined' && SaveBak.fs && SaveBak.fs();
    if (!F || !F.readdir) return false;
    try {
      const r = await F.readdir({ path: 'saves', directory: SaveBak.DIR });
      return ((r && r.files) || []).some((f) => /starfoot_(slot_|save_v1)/.test(typeof f === 'string' ? f : (f && f.name) || ''));
    } catch (e) { return false; } // klasör yok: yeni kurulum
  },
  async boot() {
    if (!Onboarding.eligible()) return;
    const t0 = Date.now();
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const until = async (ok, ms) => { while (!ok() && Date.now() - t0 < ms) await sleep(120); return ok(); };
    try {
      if (Onboarding.native()) {
        // dosyadaki kalıcı kopya web deposundan yeniyse geri yüklenir ve sayfa yenilenir: önce onu bekle
        if (typeof Durable !== 'undefined' && SaveBak.fs && SaveBak.fs()) {
          if (!(await until(() => Durable.on && Durable.ready, 4000))) return;
          if (Durable.log && Durable.log.length) return;
        }
        if (await Onboarding.filesOld()) { Onboarding.mark('old'); return; }
        // iPhone: iCloud'daki kayıtlar yeni kurulumu doldurabilir
        if (typeof Cloud !== 'undefined' && Cloud.plugin && Cloud.plugin('StarfootCloud')) {
          if (!(await until(() => Onboarding.cloudDone, 7000))) return;
        }
      } else await sleep(60);
      // ekran meşgulse kısa bir süre bekle (ör. açılışta gelen bir pencere)
      await until(() => Onboarding.free(), Date.now() - t0 + 1500);
      if (!Onboarding.eligible()) { if (Onboarding.isOld()) Onboarding.mark('old'); return; }
      if (!Onboarding.free() || Onboarding.st) return;
      Onboarding.open();
    } catch (e) { /* tanıtım gösterilmez */ }
  },

  track(name, params) { try { if (typeof Premium !== 'undefined' && Premium.track) Premium.track(name, params || {}); } catch (e) { /* analitik yok */ } },
  rtl() { return typeof I18N !== 'undefined' && I18N.rtl && I18N.rtl(); },
  reduced() { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } },

  // ---------- sayfalar ----------
  pages() {
    const ic = (n) => (typeof Icon === 'function' ? Icon(n) : '');
    const g = (n) => `<g class="ob-pin-ic" transform="translate(-9 -9) scale(.75)">${(typeof ICON_PATHS !== 'undefined' && ICON_PATHS[n]) || ''}</g>`;
    return [
      {
        k: 'journey', kick: 'Kariyer modu', t: 'Sokaktan efsaneye',
        d: 'Mahalle maçında ya da altyapı seçmelerinde scoutların gözüne gir. Altyapıdan A takıma, oradan dünya yıldızlığına: hikâyeni sen yazarsın.',
        art: `<div class="ob-cvbox"><canvas class="ob-cv" data-scene="journey" aria-hidden="true"></canvas></div>
          <ol class="ob-steps"><li><span>Mahalle maçı</span></li><li><span>Altyapı</span></li><li><span>A takım</span></li><li class="on"><span>Efsane</span></li></ol>`,
      },
      {
        k: 'match', kick: 'Maçlar', t: 'Kritik anları sen oyna',
        d: 'Maçlar dakika dakika akar. Pozisyon gelince oyun durur ve top sana gelir: parmağını geri çek, bırak, gol!',
        art: `<canvas class="ob-cv" data-scene="match" aria-hidden="true"></canvas>
          <div class="ob-hud" aria-hidden="true"><div class="ob-sb"><b class="ob-min">67'</b><span>1 - 1</span></div><div class="ob-moment">${ic('bolt')}<span>Kritik an</span></div></div>`,
        chips: ['Şut', 'Pas', 'Çalım', 'Verkaç', 'Kafa topu', 'Frikik', 'Penaltı', 'Top kapma'],
        extra: `<button type="button" class="btn btn-ghost ob-try" data-ob="try">${ic('play')}<span>Kritik anları dene</span></button>`,
      },
      {
        k: 'grow', kick: 'Gelişim', t: 'Çalış, yüksel, imzala',
        d: 'Her hafta 3 aksiyon hakkın var: antrenman yap, dinlen, hocanla konuş. Statların yükseldikçe büyük kulüpler kapını çalar; sözleşmeni menajerinle pazarlık et.',
        art: `<div class="ob-fit ob-grow" data-w="330" data-h="320">
            <div class="ob-card ob-stats">
              <div class="ob-ch">${ic('train')}<span>Antrenman</span><em>+2</em></div>
              ${[['Şut', 74, 78], ['Hız', 68, 70], ['Pas', 61, 64], ['Çalım', 70, 72]].map(([l, a, b], i) => `<div class="ob-bar" style="--a:${a}%;--b:${b}%;--d:${i * 0.12}s"><span>${l}</span><i><s></s><u></u></i><b>${b}</b></div>`).join('')}
            </div>
            <div class="ob-card ob-offer">
              <div class="ob-ch">${ic('contract')}<span>Transfer teklifi</span></div>
              <div class="ob-crest" aria-hidden="true">${ic('shield')}</div>
              <ul><li>${ic('star')}<span>İlk 11 sözü</span></li><li>${ic('contract')}<span>4 yıllık sözleşme</span></li></ul>
              <div class="ob-sign">${ic('pen')}<span>İmzala</span></div>
            </div>
          </div>`,
        chips: ['Antrenman', 'Dinlenme', 'Hocayla konuş', 'Menajer', 'Transfer'],
      },
      {
        k: 'phone', kick: 'Telefonun', t: 'Hayatın cebinde',
        d: "StarFeed'de takipçi topla, Mesajlar'da ailen, hocan ve takım arkadaşlarınla yazış. Starpedia sayfan kariyerinle büyür, haberler adını konuşur.",
        art: `<div class="ob-fit ob-phone" data-w="220" data-h="420" aria-hidden="true">
            <div class="ob-ph-scr">
              <div class="ob-ph-st"><span>9:41</span><i></i></div>
              <div class="ob-ph-apps">
                ${[['feed', 'StarFeed', 'linear-gradient(150deg,#2a4fa8,#0a1530)', 'heart'], ['msg', 'Mesajlar', 'linear-gradient(135deg,#5ee27a,#1fa646)', 'talk'], ['wiki', 'Starpedia', 'linear-gradient(135deg,#ffffff,#d9dee9)', 'news'], ['agent', 'Menajer', 'linear-gradient(135deg,#ffd76a,#e0a10e)', 'contract'], ['map', 'Harita', 'linear-gradient(135deg,#4fb3ff,#1f4fbf)', 'globe'], ['cal', 'Takvim', 'linear-gradient(135deg,#ff6f8a,#c2416b)', 'whistle']].map(([k, n, bg, i]) => `<div class="ob-app ob-app-${k}"><span style="background:${bg}">${ic(i)}</span><small>${n}</small></div>`).join('')}
              </div>
              <div class="ob-note ob-note1"><span class="ob-ni" style="background:linear-gradient(135deg,#5ee27a,#1fa646)">${ic('talk')}</span><div><b>Mesajlar</b><span>Hoca: Bu hafta ilk 11'desin!</span></div></div>
              <div class="ob-note ob-note2"><span class="ob-ni" style="background:linear-gradient(150deg,#2a4fa8,#0a1530)">${ic('heart')}</span><div><b>StarFeed</b><span>Golün viral oldu!</span></div></div>
              <div class="ob-ph-post"><i></i><div><b></b><s></s></div></div>
            </div>
          </div>`,
      },
      {
        k: 'city', kick: 'Yıldız Hayatı', t: 'Saha dışında da yıldız ol',
        d: "Şehir haritasında mekânları gez, evini büyüt, tarzını seç. Haftalık Yıldız Token'larınla deneyimler yaşa, Yıldız Hayatı seviyeni yükselt.",
        art: `<div class="ob-fit ob-city" data-w="340" data-h="340">
          <div class="ob-citytop"><div class="ob-tok"><b>Yıldız Token</b><span aria-hidden="true"><i>★</i><i>★</i><i>★</i></span></div>
          <div class="ob-lv"><b>Yıldız Hayatı</b><span>Seviye 7</span><i aria-hidden="true"><s></s></i></div></div>
          <svg class="ob-map" viewBox="0 0 360 280" aria-hidden="true">
            <defs><linearGradient id="ob-sea" x1="0" x2="1"><stop offset="0" stop-color="#103566"/><stop offset="1" stop-color="#0b2a55"/></linearGradient></defs>
            <rect width="360" height="280" rx="18" fill="#0d1a3d"/>
            <path d="M262 0 C250 60 300 100 286 160 C276 205 310 240 300 280 L360 280 L360 0 Z" fill="url(#ob-sea)"/>
            <path d="M262 0 C250 60 300 100 286 160 C276 205 310 240 300 280" fill="none" stroke="#2a6fdb" stroke-opacity=".45" stroke-width="2"/>
            <rect x="30" y="170" width="80" height="54" rx="10" fill="#17402e"/><rect x="170" y="26" width="58" height="40" rx="10" fill="#17402e"/>
            <g fill="#15275a">${[[20, 20, 56, 40], [90, 20, 64, 40], [20, 78, 40, 70], [74, 78, 80, 34], [74, 124, 36, 34], [124, 124, 30, 34], [170, 82, 60, 56], [130, 170, 64, 54], [210, 156, 44, 70], [20, 238, 90, 28], [130, 238, 124, 28]].map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5"/>`).join('')}</g>
            <g stroke="#2b3f78" stroke-width="7" stroke-linecap="round" fill="none"><path d="M10 68 H250"/><path d="M10 160 H260"/><path d="M162 10 V270"/><path d="M66 10 V230"/><path d="M118 230 H280"/></g>
            <path class="ob-route" d="M88 196 C88 160 120 160 162 160 S 220 150 236 112" fill="none" stroke="#ffcf3f" stroke-width="4" stroke-linecap="round" stroke-dasharray="2 10"/>
            ${[[88, 196, 'home', 'Ev', '#ffcf3f'], [236, 112, 'food', 'Restoran', '#ff7a45'], [118, 44, 'shop', 'Terzi', '#b394ff'], [306, 214, 'heart', 'Sahil', '#4fb3ff'], [200, 248, 'ball', 'Stadyum', '#2fbf71']].map(([x, y, i, n, c]) => `<g class="ob-pin" transform="translate(${x} ${y})"><circle r="17" fill="${c}"/><circle r="17" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="2"/>${g(i)}<text y="32" text-anchor="middle">${n}</text></g>`).join('')}
          </svg></div>`,
        chips: ['Şehir haritası', 'Mekânlar', 'Ev', 'Kıyafet', 'Yıldız Token'],
      },
      {
        k: 'legacy', kick: 'Miras', t: 'Tarihe adını yaz',
        d: "Lig ve kupa zaferleri, milli takım, Altın Yıldız ödülü, kırılan rekorlar... Emekli olunca kariyerin Efsaneler Salonu'na girer.",
        art: `<div class="ob-fit ob-legacy" data-w="320" data-h="340">
            <div class="ob-rays" aria-hidden="true"></div>
            <svg class="ob-cup" viewBox="0 0 120 150" aria-hidden="true">
              <defs><linearGradient id="ob-gold" x1="0" x2="1"><stop offset="0" stop-color="#b8860b"/><stop offset=".45" stop-color="#ffe38a"/><stop offset=".6" stop-color="#ffcf3f"/><stop offset="1" stop-color="#a0700a"/></linearGradient></defs>
              <path d="M30 14 H90 V44 C90 70 76 84 60 88 C44 84 30 70 30 44 Z" fill="url(#ob-gold)"/>
              <path d="M30 22 C14 22 10 32 12 42 C14 54 24 60 34 62 M90 22 C106 22 110 32 108 42 C106 54 96 60 86 62" fill="none" stroke="url(#ob-gold)" stroke-width="6" stroke-linecap="round"/>
              <rect x="54" y="88" width="12" height="20" fill="url(#ob-gold)"/><path d="M38 108 H82 L86 124 H34 Z" fill="url(#ob-gold)"/><rect x="28" y="124" width="64" height="16" rx="3" fill="#1d2b55"/>
              <path d="M60 30 l5 10 11 1.6 -8 7.8 2 11 -10 -5.3 -10 5.3 2 -11 -8 -7.8 11 -1.6 z" fill="#fff8dc" fill-opacity=".9"/>
              <path class="ob-shine" d="M40 18 L48 18 L40 70 L34 60 Z" fill="#fff" fill-opacity=".35"/>
            </svg>
            <ul class="ob-medals">${[['career', 'Şampiyonluk'], ['globe', 'Milli takım'], ['star', 'Altın Yıldız'], ['fire', 'Rekorlar']].map(([i, n], j) => `<li style="--d:${0.15 + j * 0.1}s">${ic(i)}<span>${n}</span></li>`).join('')}</ul>
            <div class="ob-hall"><span>Efsaneler Salonu</span></div>
          </div>`,
      },
      {
        k: 'go', kick: 'Hazırsın', t: 'İlk maçın seni bekliyor',
        d: 'Adını yaz, mevkini seç ve sahaya çık. StarFoot ücretsiz oynanır; acele yok, kendi hızında ilerle.',
        art: `<div class="ob-logo" aria-hidden="true" data-noi18n>STAR<span>FOOT</span></div><div class="ob-cvbox"><canvas class="ob-cv" data-scene="go" aria-hidden="true"></canvas></div>`,
      },
    ];
  },

  el() { return document.getElementById('onb'); },

  // replay: ana menüden yeniden açılış (işaret değişmez, kariyer oluşturma zorunlu değil)
  open(opts = {}) {
    if (Onboarding.st) return Promise.resolve();
    return new Promise((res) => {
      const P = Onboarding.pages();
      const st = { i: 0, n: P.length, replay: !!opts.replay, res, raf: 0, seen: 1, t0: performance.now() };
      Onboarding.st = st;
      const hasCareer = () => { try { return Game.allSlots().some((i) => Game.summary(i)); } catch (e) { return false; } };
      st.cta = st.replay && hasCareer() ? 'Ana menüye dön' : 'Kariyerine başla';
      const el = document.createElement('div');
      el.id = 'onb';
      el.className = 'onb';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-modal', 'true');
      el.setAttribute('aria-label', 'StarFoot tanıtımı');
      el.innerHTML = `
        <div class="onb-bg" aria-hidden="true"><i></i><i></i></div>
        <header class="onb-top">
          <div class="onb-lang" data-noi18n><button type="button" class="onb-lbtn" data-ob="lang" aria-haspopup="true" aria-expanded="false" aria-label="Language">${typeof Icon === 'function' ? Icon('globe') : ''}<b></b></button><div class="onb-lmenu hidden" role="menu"></div></div>
          <div class="onb-count" aria-hidden="true"><b></b> / ${P.length}</div>
          <button type="button" class="onb-skip" data-ob="skip">Atla</button>
        </header>
        <div class="onb-view">
          <div class="onb-track">${P.map((p, i) => `
            <section class="onb-page onb-p-${p.k}" data-i="${i}" aria-roledescription="slide" aria-label="${i + 1} / ${P.length}">
              <div class="onb-art">${p.art}</div>
              <div class="onb-copy">
                <div class="onb-kick">${p.kick}</div>
                <h2>${p.t}</h2>
                <p>${p.k === 'city' && typeof TokMode !== 'undefined' && TokMode.cfg().daily ? p.d.replace("Haftalık Yıldız Token'larınla", "Günlük Yıldız Token'larınla") : p.d}</p>
                ${p.chips ? `<ul class="onb-chips">${p.chips.map((c) => `<li>${c}</li>`).join('')}</ul>` : ''}
                ${p.extra || ''}
              </div>
            </section>`).join('')}
          </div>
        </div>
        <footer class="onb-foot">
          <div class="onb-dots">${P.map((p, i) => `<button type="button" data-dot="${i}" aria-label="Sayfa ${i + 1}"><i></i></button>`).join('')}</div>
          <button type="button" class="btn btn-big onb-next" data-ob="next"></button>
        </footer>`;
      document.body.appendChild(el);
      document.body.classList.add('onb-on');
      st.el = el;
      st.track = el.querySelector('.onb-track');
      st.pages = [...el.querySelectorAll('.onb-page')];
      Onboarding.bind(st);
      Onboarding.go(0, true);
      Onboarding.langSync();
      requestAnimationFrame(() => el.classList.add('in'));
      setTimeout(() => { const b = el.querySelector('.onb-next'); if (b && Onboarding.st === st) try { b.focus({ preventScroll: true }); } catch (e) { /* yok */ } }, 80);
      Onboarding.track('onboarding_start', { replay: st.replay ? 1 : 0 });
    });
  },

  bind(st) {
    const el = st.el;
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-ob], [data-dot]');
      if (!b || Onboarding.st !== st) return;
      if (b.dataset.dot != null) return Onboarding.go(+b.dataset.dot);
      const a = b.dataset.ob;
      // hızlı çift dokunuş iki sayfa atlatmasın (geçiş bitene kadar Devam/Atla yok sayılır)
      if ((a === 'next' || a === 'skip') && performance.now() - (st.navAt || 0) < 280) return;
      if (a === 'skip') Onboarding.close(st.i >= st.n - 1 ? 'done' : 'skip'); // son sayfada Atla = bitir
      else if (a === 'next') { if (st.i >= st.n - 1) Onboarding.close('done'); else { Onboarding.go(st.i + 1); st.navAt = performance.now(); } }
      else if (a === 'try') Onboarding.tryMatch();
      else if (a === 'lang') Onboarding.langMenu();
    });
    // klavye (tablet/bilgisayar): oklar sayfa değiştirir, Esc atlar; üstte eğitim ya da pencere açıksa karışmaz
    st.onKey = (e) => {
      if (Onboarding.st !== st || (e.target && e.target.closest && e.target.closest('.onb-lmenu, input, select, textarea'))) return;
      if (document.querySelector('#tut:not(.hidden), .mt-moment')) return;
      const fwd = Onboarding.rtl() ? 'ArrowLeft' : 'ArrowRight', back = Onboarding.rtl() ? 'ArrowRight' : 'ArrowLeft';
      if (e.key === fwd && st.i < st.n - 1) { e.preventDefault(); Onboarding.go(st.i + 1); }
      else if (e.key === back && st.i > 0) { e.preventDefault(); Onboarding.go(st.i - 1); }
      else if (e.key === 'Escape') Onboarding.close('skip');
    };
    document.addEventListener('keydown', st.onKey);
    // kaydırma: parmakla sürükle, bırakınca sayfa değişir (sağdan sola dillerde yön ters)
    const view = el.querySelector('.onb-view');
    let sx = 0, sy = 0, dx = 0, drag = false, lock = null, t0 = 0, pid = null;
    view.addEventListener('pointerdown', (e) => {
      if (e.button || e.target.closest('button, a')) return;
      drag = true; lock = null; sx = e.clientX; sy = e.clientY; dx = 0; t0 = performance.now(); pid = e.pointerId;
    });
    view.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== pid) return;
      const mx = e.clientX - sx, my = e.clientY - sy;
      if (!lock) { if (Math.abs(mx) < 8 && Math.abs(my) < 8) return; lock = Math.abs(mx) > Math.abs(my) ? 'x' : 'y'; if (lock === 'x') { try { view.setPointerCapture(pid); } catch (er) { /* yok */ } st.track.classList.add('drag'); } }
      if (lock !== 'x') return;
      dx = mx;
      const dir = Onboarding.rtl() ? -1 : 1;
      const edge = (dx * dir > 0 && st.i === 0) || (dx * dir < 0 && st.i === st.n - 1);
      Onboarding.place(st, edge ? dx * 0.3 : dx);
    });
    const end = (e) => {
      if (!drag || (e && e.pointerId !== pid)) return;
      drag = false;
      st.track.classList.remove('drag');
      if (lock !== 'x') return;
      const w = view.clientWidth || 1, v = Math.abs(dx) / Math.max(1, performance.now() - t0);
      const dir = Onboarding.rtl() ? -1 : 1;
      let to = st.i;
      if (Math.abs(dx) > w * 0.18 || (Math.abs(dx) > 30 && v > 0.45)) to = st.i + (dx * dir < 0 ? 1 : -1);
      Onboarding.go(Math.max(0, Math.min(st.n - 1, to)));
    };
    view.addEventListener('pointerup', end);
    view.addEventListener('pointercancel', end);
    // döndürme / boyut değişimi: aynı sayfa kalır, çizimler ve sığdırma yeniden hesaplanır
    st.onResize = () => { clearTimeout(st.rzT); Onboarding.layout(st); st.rzT = setTimeout(() => Onboarding.layout(st), 250); };
    window.addEventListener('resize', st.onResize);
    window.addEventListener('orientationchange', st.onResize);
    // Android geri tuşu: bir önceki sayfa; ilk sayfada tanıtımı kapatır (uygulamadan çıkmaz).
    // Dinleyici yalnız tanıtım açıkken durur; kapanınca kaldırılır ve geri tuşu eski davranışına döner.
    try {
      const App = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
      if (App && App.addListener && Onboarding.native()) {
        const h = App.addListener('backButton', () => Onboarding.back(st));
        Promise.resolve(h).then((x) => { st.backH = x; if (Onboarding.st !== st && x && x.remove) x.remove(); }).catch(() => {});
      }
    } catch (e) { /* eklenti yok */ }
    st.onVis = () => { if (document.hidden) Onboarding.stopAnim(st); else Onboarding.anim(st); };
    document.addEventListener('visibilitychange', st.onVis);
  },

  back(st) {
    if (Onboarding.st !== st) return;
    const menu = st.el.querySelector('.onb-lmenu:not(.hidden)');
    if (menu) { menu.classList.add('hidden'); return; }
    // tanıtımdan açılan maç eğitimi: önce o kapanır
    const x = document.querySelector('.mt-moment.tut-play [data-x]');
    if (x) { x.click(); return; }
    const t = document.querySelector('#tut:not(.hidden) [data-tut="skip"]');
    if (t) { t.click(); return; }
    if (st.i > 0) Onboarding.go(st.i - 1);
    else Onboarding.close('skip');
  },
  // Sığdırma: süslemeler tasarım boyutunda çizilip alana ölçeklenir; yazı sığmazsa kademeli küçülür
  layout(st) {
    if (!st || Onboarding.st !== st) return;
    Onboarding.place(st, 0);
    const el = st.el;
    const fits = () => st.pages.every((p) => {
      const art = p.querySelector('.onb-art'), copy = p.querySelector('.onb-copy');
      const land = getComputedStyle(p).gridTemplateColumns.split(' ').length > 1;
      return p.scrollHeight <= p.clientHeight + 1 && copy.scrollHeight <= copy.clientHeight + 1 && copy.scrollWidth <= copy.clientWidth + 1 && (land || art.clientHeight >= (st.minArt || 110));
    });
    const fit = () => {
      st.pages.forEach((p) => p.querySelectorAll('.ob-fit').forEach((f) => {
        const art = f.parentElement, W = +f.dataset.w;
        // uzun çeviride içerik tasarım yüksekliğini aşarsa kutu büyür (ölçek ona göre küçülür, hiçbir şey üst üste binmez)
        f.style.width = W + 'px'; f.style.height = 'auto'; f.style.minHeight = f.dataset.h + 'px';
        const H = Math.max(+f.dataset.h, f.offsetHeight);
        f.style.height = H + 'px';
        const sc = Math.max(0.3, Math.min(art.clientWidth / W, art.clientHeight / H, 1.7));
        f.style.transform = `translate(-50%, -50%) scale(${sc.toFixed(3)})`;
      }));
      // maç sahnesindeki etiket tek satırda kalır; sığmazsa küçülür (sahayı kapatmasın)
      st.pages.forEach((p) => p.querySelectorAll('.ob-hud').forEach((h) => {
        const m = h.querySelector('.ob-moment'), sb = h.querySelector('.ob-sb');
        m.style.transform = '';
        const sc = (h.clientWidth - sb.offsetWidth - 8) / Math.max(1, m.offsetWidth);
        if (sc < 1) m.style.transform = `scale(${Math.max(0.5, sc).toFixed(3)})`;
      }));
      // başlıktaki uzun kelime bölünmez: sığmıyorsa o sayfanın başlığı küçülür
      st.pages.forEach((p) => p.querySelectorAll('.onb-copy h2').forEach((h) => {
        h.style.fontSize = '';
        let fs = parseFloat(getComputedStyle(h).fontSize);
        while (h.scrollWidth > h.clientWidth + 1 && fs > 15) { fs -= 1; h.style.fontSize = fs + 'px'; }
      }));
      // kariyer basamakları tek satıra sığmazsa küçülür; çok küçülecekse iki satıra iner (ayraçsız)
      st.pages.forEach((p) => p.querySelectorAll('.ob-steps').forEach((o) => {
        o.classList.remove('wrap'); o.style.transform = '';
        const sc = o.parentElement.clientWidth / Math.max(1, o.scrollWidth);
        if (sc >= 1) return;
        if (sc < 0.78) o.classList.add('wrap');
        else o.style.transform = `scale(${sc.toFixed(3)})`;
      }));
    };
    const L = ['t1', 't2', 't3'];
    el.classList.add('onb-measure'); // giriş kaydırmaları ölçümü bozmasın
    el.classList.remove(...L);
    st.tight = 0;
    fit();
    for (let k = 0; k < L.length && !fits(); k++) { el.classList.add(L[k]); st.tight = k + 1; fit(); }
    el.classList.remove('onb-measure');
    Onboarding.sizeCanvases(st);
  },

  place(st, px) {
    const dir = Onboarding.rtl() ? 1 : -1;
    st.track.style.transform = `translate3d(calc(${dir * st.i * 100}% + ${px || 0}px),0,0)`;
  },

  go(i, first) {
    const st = Onboarding.st;
    if (!st) return;
    const prev = st.i;
    st.i = Math.max(0, Math.min(st.n - 1, i));
    st.seen = Math.max(st.seen, st.i + 1);
    const el = st.el, last = st.i === st.n - 1;
    Onboarding.place(st, 0);
    st.pages.forEach((p, k) => {
      const on = k === st.i;
      p.classList.toggle('on', on);
      p.setAttribute('aria-hidden', on ? 'false' : 'true');
      if (on) p.removeAttribute('inert'); else p.setAttribute('inert', '');
    });
    U.$$('[data-dot]', el).forEach((d, k) => { d.classList.toggle('on', k === st.i); if (k === st.i) d.setAttribute('aria-current', 'step'); else d.removeAttribute('aria-current'); });
    el.querySelector('.onb-count b').textContent = String(st.i + 1);
    const nb = el.querySelector('.onb-next');
    nb.classList.toggle('last', last);
    nb.innerHTML = last ? `${typeof Icon === 'function' ? Icon('play') : ''}<span>${st.cta}</span>` : `<span>Devam</span>${typeof Icon === 'function' ? Icon('chevron', 'onb-arr') : ''}`;
    if (first) Onboarding.layout(st);
    if (first || prev !== st.i) { Onboarding.sizeCanvases(st); Onboarding.anim(st); }
  },

  // ---------- canlı çizimler (oyunun kendi oyuncu çizimiyle) ----------
  sizeCanvases(st) {
    const dpr = typeof Perf !== 'undefined' && Perf.dpr ? Perf.dpr() : Math.min(2, window.devicePixelRatio || 1);
    st.el.querySelectorAll('canvas.ob-cv').forEach((cv) => {
      const w = Math.max(1, Math.round(cv.offsetWidth * dpr)), h = Math.max(1, Math.round(cv.offsetHeight * dpr));
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      cv._dpr = dpr;
    });
    Onboarding.drawAll(st, performance.now());
  },
  drawAll(st, now) {
    const t = (now - st.t0) / 1000;
    st.pages.forEach((p, k) => {
      if (Math.abs(k - st.i) > 1) return;
      const cv = p.querySelector('canvas.ob-cv');
      if (!cv || !cv.width) return;
      const c = cv.getContext('2d');
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, cv.width, cv.height);
      c.setTransform(cv._dpr, 0, 0, cv._dpr, 0, 0);
      try { Onboarding.scene[cv.dataset.scene](c, cv.width / cv._dpr, cv.height / cv._dpr, k === st.i ? t : 0.6); } catch (e) { /* çizim yok */ }
    });
  },
  anim(st) {
    Onboarding.stopAnim(st);
    const still = Onboarding.reduced();
    const cv = st.pages[st.i] && st.pages[st.i].querySelector('canvas.ob-cv');
    if (!cv || still || document.hidden) { Onboarding.drawAll(st, still ? st.t0 + 1800 : performance.now()); return; }
    const low = typeof Perf !== 'undefined' && Perf.low;
    let last = 0;
    const step = (now) => {
      if (Onboarding.st !== st) return;
      st.raf = requestAnimationFrame(step);
      if (low && now - last < 40) return; // zayıf cihazda ~25 fps
      last = now;
      Onboarding.drawAll(st, now);
    };
    st.raf = requestAnimationFrame(step);
  },
  stopAnim(st) { if (st && st.raf) cancelAnimationFrame(st.raf); if (st) st.raf = 0; },

  // Yarı saydam figür: ayrı katmanda çizip tek seferde soluk basar
  ghost(c, alpha, draw) {
    const cv = c.canvas;
    const off = Onboarding._off || (Onboarding._off = document.createElement('canvas'));
    if (off.width !== cv.width || off.height !== cv.height) { off.width = cv.width; off.height = cv.height; }
    const o = off.getContext('2d');
    o.setTransform(1, 0, 0, 1, 0, 0); o.clearRect(0, 0, off.width, off.height);
    o.setTransform(c.getTransform());
    draw(o);
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = alpha; c.drawImage(off, 0, 0); c.restore();
  },
  scene: {
    // Sokaktan efsaneye: mahalle çocuğu → altyapı → yıldız
    journey(c, W, H, t) {
      if (typeof Sprites === 'undefined') return;
      const base = H * 0.9;
      const glow = c.createRadialGradient(W * 0.66, base, 4, W * 0.66, base, W * 0.55);
      glow.addColorStop(0, 'rgba(255,207,63,.35)'); glow.addColorStop(1, 'rgba(255,207,63,0)');
      c.fillStyle = glow; c.fillRect(0, 0, W, H);
      const s = Math.min(H, W * 1.15);
      const street = { shirt: '#e63946', alt: '#e63946', pattern: 'plain', shorts: '#1d2433', socks: '#eeeeee' };
      const academy = { shirt: '#ff7a1a', alt: '#ffffff', pattern: 'band', shorts: '#1d2433', socks: '#ff7a1a' };
      const pro = { shirt: '#14306e', alt: '#ffcf3f', pattern: 'band', shorts: '#ffffff', socks: '#14306e' };
      const look = Sprites.look(7);
      // geçmiş: önce ayrı katmana tam opak çizilir, sonra soluk basılır (uzuvlar üst üste binip lekelenmesin)
      Onboarding.ghost(c, 0.55, (o) => Sprites.figure(o, W * 0.17, base - s * 0.03, s * 0.36, { kit: street, look: Sprites.kidLook(look), facing: 'down', t, noKid: 1 }));
      Onboarding.ghost(c, 0.8, (o) => Sprites.figure(o, W * 0.4, base - s * 0.015, s * 0.5, { kit: academy, look, facing: 'down', number: 17, t: t + 1 }));
      const arm = 2.45 + Math.sin(t * 2.2) * 0.16;
      Sprites.figure(c, W * 0.66, base, s * 0.66, { kit: pro, look, facing: 'down', number: 10, t: t + 2, armA: arm });
      // yıldız
      const sy = Math.max(s * 0.1, base - s * 0.93), sx = W * 0.66;
      const pulse = 1 + Math.sin(t * 3) * 0.08;
      const sg = c.createRadialGradient(sx, sy, 0, sx, sy, s * 0.2);
      sg.addColorStop(0, 'rgba(255,230,140,.75)'); sg.addColorStop(1, 'rgba(255,230,140,0)');
      c.fillStyle = sg; c.beginPath(); c.arc(sx, sy, s * 0.2, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#ffcf3f';
      Sprites.star(c, sx, sy, s * 0.07 * pulse, t * 0.6);
      // ışıltılar
      for (let i = 0; i < 7; i++) {
        const a = i * 0.9 + t * 0.5, rr = s * (0.16 + (i % 3) * 0.05);
        const x = sx + Math.cos(a) * rr * 1.3, y = sy + Math.sin(a) * rr * 0.7;
        c.globalAlpha = 0.35 + 0.35 * Math.sin(t * 4 + i);
        c.fillStyle = '#fff3c4'; c.beginPath(); c.arc(x, y, 1.6, 0, Math.PI * 2); c.fill();
      }
      c.globalAlpha = 1;
    },
    // Kritik an: geriye çek, bırak, gol
    match(c, W, H, t) {
      if (typeof Sprites === 'undefined') return;
      const hor = H * 0.1;
      // çim (perspektifli şeritler)
      for (let i = 0; i < 9; i++) {
        const y0 = hor + (H - hor) * Math.pow(i / 9, 1.35), y1 = hor + (H - hor) * Math.pow((i + 1) / 9, 1.35);
        c.fillStyle = i % 2 ? '#2a8241' : '#33924b';
        c.fillRect(0, y0, W, y1 - y0 + 1);
      }
      // ceza sahası çizgileri
      const cx = W / 2, gw = Math.min(W * 0.62, H * 0.95), gy = hor + H * 0.12, gh = gw * 0.3;
      c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(cx - gw * 0.95, gy); c.lineTo(cx - gw * 1.25, H * 0.62); c.lineTo(cx + gw * 1.25, H * 0.62); c.lineTo(cx + gw * 0.95, gy); c.stroke();
      c.beginPath(); c.moveTo(0, gy); c.lineTo(W, gy); c.stroke();
      c.beginPath(); c.arc(cx, H * 0.53, 2.4, 0, Math.PI * 2); c.fillStyle = 'rgba(255,255,255,.85)'; c.fill();
      // kale ve file
      const gx0 = cx - gw / 2, gx1 = cx + gw / 2, top = gy - gh;
      const T = 3.4, ph = (t % T) / T, shot = ph > 0.42 && ph < 0.62 ? (ph - 0.42) / 0.2 : ph >= 0.62 ? 1 : 0;
      const bulge = ph >= 0.62 && ph < 0.8 ? Math.sin(((ph - 0.62) / 0.18) * Math.PI) : 0;
      c.fillStyle = 'rgba(255,255,255,.08)'; c.fillRect(gx0, top, gw, gh);
      c.strokeStyle = 'rgba(255,255,255,.28)'; c.lineWidth = 1;
      for (let x = gx0; x <= gx1; x += gw / 16) { c.beginPath(); c.moveTo(x, top); c.lineTo(x + (x < cx ? -1 : 1) * bulge * 4, gy); c.stroke(); }
      for (let y = top; y <= gy; y += gh / 6) { c.beginPath(); c.moveTo(gx0, y); c.lineTo(gx1, y); c.stroke(); }
      c.strokeStyle = '#ffffff'; c.lineWidth = Math.max(3, gw * 0.022); c.lineCap = 'round';
      c.beginPath(); c.moveTo(gx0, gy); c.lineTo(gx0, top); c.lineTo(gx1, top); c.lineTo(gx1, gy); c.stroke();
      // kaleci
      const dive = shot > 0.5 ? Math.min(1, (shot - 0.5) * 2) : 0;
      const kx = cx + Math.sin(t * 2.4) * gw * 0.06 * (1 - dive) + dive * gw * 0.22;
      Sprites.figure(c, kx, gy - 2, gh * 1.05, { kit: { shirt: '#c6f135', alt: '#1b1b1b', pattern: 'plain', shorts: '#1b1b1b', socks: '#c6f135', gkKit: true }, look: Sprites.look(3), facing: 'down', gloves: true, longSleeve: true, t, noShadow: true });
      // şutçu ve top
      const fx = cx + W * 0.02, fy = H * 0.97, fh = H * 0.42;
      const bx0 = cx - W * 0.015, by0 = H * 0.78, br = H * 0.032;
      const tx = gx0 + gw * 0.14, ty = top + gh * 0.32;
      const pull = ph < 0.4 ? Math.min(1, ph / 0.3) : 0;
      Sprites.figure(c, fx, fy, fh, { kit: { shirt: '#14306e', alt: '#ffcf3f', pattern: 'band', shorts: '#ffffff', socks: '#14306e' }, look: Sprites.look(7), facing: 'up', number: 10, t, kick: ph > 0.38 && ph < 0.55 ? Math.min(1, (ph - 0.38) / 0.08) : 0 });
      let bx = bx0, by = by0, rr = br;
      if (shot > 0) {
        const e = 1 - Math.pow(1 - Math.min(1, shot), 2);
        bx = bx0 + (tx - bx0) * e; by = by0 + (ty - by0) * e - Math.sin(e * Math.PI) * H * 0.08; rr = br * (1 - 0.55 * e);
        if (shot < 1) { // iz
          c.strokeStyle = 'rgba(255,240,190,.55)'; c.lineWidth = rr * 1.1;
          c.beginPath(); c.moveTo(bx0, by0); c.quadraticCurveTo((bx0 + bx) / 2, Math.min(by0, by) - H * 0.06, bx, by); c.stroke();
        }
      }
      // sapan: parmak geriye çekilir, nişan çizgisi kaleye
      if (pull > 0) {
        const px = bx0 + (bx0 - tx) * 0.16 * pull, py = by0 + (by0 - ty) * 0.24 * pull;
        c.setLineDash([6, 6]); c.strokeStyle = 'rgba(255,207,63,.95)'; c.lineWidth = 3;
        c.beginPath(); c.moveTo(bx0, by0); c.lineTo(bx0 + (tx - bx0) * 0.55 * pull, by0 + (ty - by0) * 0.55 * pull); c.stroke();
        c.setLineDash([]); c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 2;
        c.beginPath(); c.moveTo(bx0, by0); c.lineTo(px, py); c.stroke();
        c.fillStyle = 'rgba(255,255,255,.28)'; c.beginPath(); c.arc(px, py, H * 0.055, 0, Math.PI * 2); c.fill();
        c.fillStyle = 'rgba(255,255,255,.9)'; c.beginPath(); c.arc(px, py, H * 0.03, 0, Math.PI * 2); c.fill();
      }
      Sprites.ball(c, bx, by, rr, t * (shot > 0 ? 14 : 0));
      if (bulge > 0 || (ph >= 0.62 && ph < 0.95)) {
        const a = Math.min(1, (ph - 0.62) / 0.06) * (ph > 0.88 ? (0.95 - ph) / 0.07 : 1);
        c.globalAlpha = Math.max(0, a);
        c.font = `800 italic ${Math.round(H * 0.13)}px "Saira Condensed", "Arial Narrow", sans-serif`;
        c.textAlign = 'center'; c.textBaseline = 'middle';
        c.lineWidth = 6; c.strokeStyle = 'rgba(10,21,48,.85)'; c.strokeText('GOL!', cx, H * 0.46);
        c.fillStyle = '#ffcf3f'; c.fillText('GOL!', cx, H * 0.46);
        c.globalAlpha = 1;
      }
    },
    // Son sayfa: kutlayan yıldız ve konfeti
    go(c, W, H, t) {
      if (typeof Sprites === 'undefined') return;
      const base = H * 0.96, s = Math.min(H, W * 1.2);
      const g = c.createRadialGradient(W / 2, base - s * 0.35, 4, W / 2, base - s * 0.35, s * 0.62);
      g.addColorStop(0, 'rgba(255,207,63,.32)'); g.addColorStop(1, 'rgba(255,207,63,0)');
      c.fillStyle = g; c.fillRect(0, 0, W, H);
      // ışık huzmeleri
      c.save(); c.translate(W / 2, base - s * 0.4); c.rotate(t * 0.12);
      for (let i = 0; i < 12; i++) { c.rotate(Math.PI / 6); c.fillStyle = 'rgba(255,220,120,.06)'; c.beginPath(); c.moveTo(0, 0); c.lineTo(s * 0.9, -s * 0.06); c.lineTo(s * 0.9, s * 0.06); c.fill(); }
      c.restore();
      // konfeti
      const cols = ['#ffcf3f', '#ffffff', '#4fb3ff', '#ff5a4f', '#2fbf71'];
      for (let i = 0; i < 46; i++) {
        const sp = 0.25 + ((i * 37) % 10) / 22;
        const x = ((i * 73.3) % W) + Math.sin(t * 1.3 + i) * 10;
        const y = ((i * 41.7 + t * 60 * sp) % (H + 20)) - 10;
        c.save(); c.translate(x, y); c.rotate(t * 2 + i); c.fillStyle = cols[i % cols.length]; c.globalAlpha = 0.85;
        c.fillRect(-3, -1.6, 6, 3.2); c.restore();
      }
      c.globalAlpha = 1;
      const arm = 2.55 + Math.sin(t * 3) * 0.12;
      Sprites.figure(c, W / 2, base, s * 0.62, { kit: { shirt: '#14306e', alt: '#ffcf3f', pattern: 'band', shorts: '#ffffff', socks: '#14306e' }, look: Sprites.look(7), facing: 'down', number: 10, t, armA: arm });
    },
  },

  // Maç eğitimini açar; kapanınca tanıtıma dönülür
  tryMatch() {
    if (typeof Tutorial === 'undefined' || !Tutorial.open) return;
    const st = Onboarding.st;
    Onboarding.stopAnim(st);
    Onboarding.track('onboarding_try', { page: st ? st.i + 1 : 0 });
    document.body.classList.add('onb-tut');
    Tutorial.open().then(() => {
      document.body.classList.remove('onb-tut');
      if (Onboarding.st !== st) return;
      Onboarding.anim(st);
      const t = st.el.querySelector('[data-ob="try"]');
      if (t) try { t.focus({ preventScroll: true }); } catch (e) { /* yok */ }
    });
  },

  langMenu() {
    const st = Onboarding.st;
    if (!st || typeof I18N === 'undefined') return;
    const box = st.el.querySelector('.onb-lmenu'), btn = st.el.querySelector('.onb-lbtn');
    const open = box.classList.contains('hidden');
    box.innerHTML = Object.entries(I18N.LANGS).map(([k, n]) => `<button type="button" role="menuitem" data-lang="${k}" class="${k === I18N.lang ? 'on' : ''}">${n}</button>`).join('');
    box.classList.toggle('hidden', !open);
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    U.$$('[data-lang]', box).forEach((b) => (b.onclick = (e) => {
      e.stopPropagation();
      box.classList.add('hidden'); btn.setAttribute('aria-expanded', 'false');
      if (b.dataset.lang !== I18N.lang) I18N.set(b.dataset.lang);
    }));
    if (open) setTimeout(() => document.addEventListener('click', (e) => { if (!e.target.closest('.onb-lang')) { box.classList.add('hidden'); btn.setAttribute('aria-expanded', 'false'); } }, { once: true }), 0);
  },
  langSync() {
    const st = Onboarding.st;
    if (!st || typeof I18N === 'undefined') return;
    const b = st.el.querySelector('.onb-lbtn b');
    if (b) b.textContent = I18N.lang.toUpperCase();
    Onboarding.layout(st);
    setTimeout(() => Onboarding.layout(st), 300); // sözlük metni yerleşince
  },

  // how: 'done' | 'skip' | 'quiet' (kayıt geri geldi / derin bağlantı: işaretlemeden kapanır)
  close(how) {
    const st = Onboarding.st;
    if (!st) return;
    Onboarding.st = null;
    Onboarding.stopAnim(st);
    window.removeEventListener('resize', st.onResize);
    window.removeEventListener('orientationchange', st.onResize);
    clearTimeout(st.rzT);
    try { if (st.backH && st.backH.remove) st.backH.remove(); } catch (e) { /* yok */ }
    document.body.classList.remove('onb-tut');
    document.removeEventListener('visibilitychange', st.onVis);
    document.removeEventListener('keydown', st.onKey);
    if (!st.replay && how !== 'quiet') Onboarding.mark(how === 'done' ? 'done' : 'skipped');
    if (how === 'skip') Onboarding.track('onboarding_skip', { page: st.i + 1, seen: st.seen, replay: st.replay ? 1 : 0 });
    else if (how === 'done') Onboarding.track('onboarding_done', { replay: st.replay ? 1 : 0, secs: Math.round((performance.now() - st.t0) / 1000) });
    const el = st.el;
    el.classList.remove('in');
    el.classList.add('out');
    document.body.classList.remove('onb-on');
    setTimeout(() => el.remove(), Onboarding.reduced() ? 0 : 320);
    // Kariyerine başla: menüdeki ilk boş slottan normal kariyer oluşturma akışı
    if (how === 'done' && st.cta === 'Kariyerine başla') {
      try {
        const b = document.querySelector('#slots [data-new]');
        if (b && !Game.state) b.click();
      } catch (e) { /* menüde kalır */ }
    }
    st.res(how);
  },
};

// Durum kancaları (eklenti yoksa sessizce geçer)
(() => {
  // iCloud geri yüklemesinin bitişi
  if (typeof Cloud !== 'undefined' && Cloud.init) {
    const ci = Cloud.init;
    Cloud.init = function () {
      let r;
      try { r = ci.apply(this, arguments); } catch (e) { Onboarding.cloudDone = true; throw e; }
      Promise.resolve(r).then(() => { Onboarding.cloudDone = true; }, () => { Onboarding.cloudDone = true; });
      return r;
    };
  }
  // Menü yeniden çizilince (yedekten/iCloud'dan kayıt geldiyse) açık ilk tanıtımı kapat
  if (typeof Game !== 'undefined' && Game.init) {
    const gi = Game.init;
    Game.init = function () {
      const r = gi.apply(this, arguments);
      try { const st = Onboarding.st; if (st && !st.replay && Onboarding.isOld()) { Onboarding.close('quiet'); Onboarding.mark('old'); } } catch (e) { /* yok */ }
      return r;
    };
  }
  // derin bağlantı gelirse tanıtım yolu kapatmasın
  if (typeof DeepLink !== 'undefined' && DeepLink.handle) {
    const dh = DeepLink.handle;
    DeepLink.handle = function (url) { try { if (Onboarding.st && DeepLink.key(url)) Onboarding.close('quiet'); } catch (e) { /* yok */ } return dh.apply(this, arguments); };
  }
  // dil değişince yazılar (sözlükle) çevrilir; yön ve çizimler tazelenir
  if (typeof I18N !== 'undefined') {
    const oc = I18N.onChange;
    I18N.onChange = function () { const r = oc ? oc.apply(this, arguments) : undefined; try { Onboarding.langSync(); } catch (e) { /* yok */ } return r; };
  }
})();

Onboarding.init();
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => Onboarding.boot());
else Onboarding.boot();
