// Premium "Yıldız gibi yaşa" ayrıcalıkları: altın onay rozeti, Starpedia sayfası, kariyer belgeseli,
// transfer talebi, görünüm stüdyosu ve lüks yaşam vitrini. Premium olmayanlar tanıtımı görür.

// Lüks yaşam vitrini: oyun parasıyla alınır, alınca sosyal medyada paylaşılır
const LUX = [
  { id: 'watch', n: 'Altın kronograf saat', price: 450000, art: 'watch', scene: 'city', post: 'Bileğime yeni bir dost ⌚ Zaman kıymetli.' },
  { id: 'suv', n: 'Siyah lüks SUV', price: 1800000, art: 'suv', scene: 'car', post: 'Yeni araba, yeni yolculuklar 🚙' },
  { id: 'sport', n: 'Kırmızı spor araba', price: 6500000, art: 'sport', scene: 'car', post: 'Kırmızı her zaman yakışır 🏎️ Yeni araba geldi!' },
  { id: 'villa', n: 'Deniz manzaralı villa', price: 15000000, art: 'villa', scene: 'home', post: 'Yeni Villa, yeni başlangıç 🏡 Manzaraya bakın!' },
  { id: 'hyper', n: 'Hiper araba', price: 24000000, art: 'hyper', scene: 'car', post: '0-100 sadece 2,4 saniye ⚡ Garajın yeni yıldızı bu araba.' },
  { id: 'mansion', n: 'Tepedeki malikâne', price: 48000000, art: 'mansion', scene: 'home', post: 'Ailemle yeni yuvamız: tepedeki Villa 🏰' },
  { id: 'yacht', n: 'Lüks yat', price: 85000000, art: 'yacht', scene: 'yacht', post: 'Sezon arası yat keyfi 🛥️ Mavi her yerde.' },
  { id: 'jet', n: 'Özel jet', price: 160000000, art: 'jet', scene: 'city', post: 'Deplasmanlara artık kendi jetimle ✈️' },
];

const Star = {
  has() { return typeof Premium !== 'undefined' && Premium.active; },
  // Ayrıcalıklar yalnız Premium'un satın alınabildiği yerde (iOS) ya da Premium sahiplerine görünür
  on() { return Star.has() || (typeof Premium !== 'undefined' && Premium.available()) || !!window.SF_PREVIEW; },

  // Premium olmayanlara ayrıcalıkların tanıtımı
  // Kişisel önizleme (1.0.41+): satış penceresinde listenin üstünde oyuncunun kendisi: altın rozetli adı, kendi Starpedia
  // sayfasından kısa kesit ve teklifi açan olay (ilk gol, kupa, milli maç, profesyonel sözleşme). Çizilemezse boş döner.
  evLine(src, p, s) {
    const T = (x) => (typeof I18N !== 'undefined' && I18N.t ? I18N.t(x) : x), e = (x) => U.esc(String(x));
    const k = String(src || '').replace(/^nudge_/, ''), r = s.lastReport, nat = (() => { try { return Game.nat(p.nation).name; } catch (x) { return ''; } })();
    if (k === 'goal1' || (r && r.goals > 0 && /goal|gol/.test(k))) return r && r.goals > 0 ? `⚽ ${e(T('{opp} karşısında {n} gol attın').replace('{n}', r.goals)).replace('{opp}', `<span data-noi18n>${e(r.opp)}</span>`)}${r.rating ? ` · ${e(T('Reyting'))} ${Number(r.rating).toFixed(1)}` : ''}` : `⚽ ${e(T('İlk golün sayfana işlendi'))}`;
    if (k === 'trophy' || k === 'ballon') { const t = (p.trophies || []).slice(-1)[0]; return t ? `🏆 ${e(String(t).replace(/^\W+\s*/, ''))} · ${s.season.year}` : ''; }
    if (k === 'cap1') return `🎽 ${e(T('İlk milli maçın'))}${nat ? ` · ${e(nat)}` : ''}`;
    if (k === 'pro') return `✍️ ${e(T('İlk profesyonel sözleşmen'))} · <span data-noi18n>${e(Game.teamName())}</span>`;
    if (r && r.goals > 0) return `⚽ ${e(T('{opp} karşısında {n} gol attın').replace('{n}', r.goals)).replace('{opp}', `<span data-noi18n>${e(r.opp)}</span>`)}`;
    return '';
  },
  preview(src, after) {
    try {
      const s = Game.state, p = s && s.player;
      if (!p || !p.totals) return '';
      const T = (x) => (typeof I18N !== 'undefined' && I18N.t ? I18N.t(x) : x);
      const d = Star.data(p, s), full = U.esc(Player.fullName(p));
      const lead = String(Star.wikiAuto(d, 'lead') || '').split('</span> ').slice(0, 2).join('</span> ').replace(/(<\/span>)?$/, '</span>');
      // olay satırı yoksa pencereyi açan hatırlatma metni aynı yerde gösterilir (alt başlık önizleme varken kalkar)
      const ev = Star.evLine(src, p, s) || (after ? U.esc(T(String(after))) : '');
      return `<div class="pv" aria-hidden="false"><div class="pv-ig"><canvas class="pv-fig" width="120" height="120"></canvas><span class="pv-nm"><b data-noi18n>${full}</b>${Star.gold()}</span><small>${U.esc(T('Premium ile profilin böyle görünür'))}</small></div>
        <div class="pv-sp"><div class="pv-sp-t"><b>STARPEDIA</b><small>${U.esc(T('Özgür futbol ansiklopedisi'))}</small></div><p>${lead}</p>${ev ? `<p class="pv-ev">${ev}</p>` : ''}</div></div>`;
    } catch (e) { return ''; }
  },
  // önizlemedeki küçük oyuncu resmi (Starpedia'daki çizimle aynı)
  previewDraw(root) {
    try {
      const cv = root && root.querySelector && root.querySelector('.pv-fig');
      if (!cv) return;
      const p = Game.p, c = cv.getContext('2d'), club = Game.inStreet() ? { id: 'X', c1: '#2a6fdb', c2: '#ffffff' } : Game.club();
      const g = c.createLinearGradient(0, 0, 0, 120); g.addColorStop(0, '#dfe7f2'); g.addColorStop(1, '#b8c6da');
      c.fillStyle = g; c.fillRect(0, 0, 120, 120);
      Sprites.figure(c, 60, 236, 220, { kit: Sprites.kit(club, false), look: Sprites.me(p), facing: 'down', number: p.shirt, t: 0 });
    } catch (e) { /* çizim yok */ }
  },
  pitch(feat, src, after) {
    const can = typeof Premium !== 'undefined' && Premium.available();
    src = src || 'perks';
    if (typeof Premium !== 'undefined') Premium.track('premium_view', { source: src });
    Nudge.seen();
    // Premium zaten sende: Premium bir daha satılmaz. Premium+ / Diamond yoksa yükseltme tanıtımı, varsa bilgi
    if (typeof Premium !== 'undefined' && (Premium.active || (typeof Plus !== 'undefined' && Plus.active) || (typeof Diamond !== 'undefined' && Diamond.active))) {
      if (typeof Plus !== 'undefined' && !Plus.active && !(typeof Diamond !== 'undefined' && Diamond.active) && can) return Plus.pitch(feat, src + '_up', after);
      Paywall.open({ kind: 'prem', wide: true, tag: 'Premium', title: 'Premium sende!', sub: 'Tüm Premium ayrıcalıkları açık.', body: Star.perksHtml(), btns: [{ t: 'Harika!', cls: 'btn-big pw-cta pw-c' }] });
      return;
    }
    // Genel Premium penceresi (belirli bir özellik için açılmadıysa): Premium ve Premium+ yan yana, mağaza fiyatlarıyla.
    // İndirim sürerken kampanyadaki ürünler (rozetle), indirim yokken yalnız Premium ve Premium+ (rozet ve geri sayım yok).
    // Satın alma aynı fonksiyonlarla (Premium.buy / Plus.buy); özelliğe bağlı pencereler (feat) aşağıdaki gibi kalır.
    if (!feat && can && typeof Sale !== 'undefined' && Sale.choose && typeof Plus !== 'undefined') {
      const opts = Sale.on() ? Sale.opts().filter((k) => Sale.items().includes(k)) : ['prem', 'plus'];
      if (opts.includes('prem') && opts.length > 1) { const top = Star.preview(src, after); const m0 = Sale.choose(src, opts, top ? '' : after, top); Star.previewDraw(m0); return; }
    }
    const btns = [];
    // Premium+ (her şey dahil) öne çıkar: en çok değer veren seçenek üstte ve belirgin; Premium hemen altında
    if (can && typeof Plus !== 'undefined') btns.push({ t: `Premium+ · her şey dahil${Plus.priceOf('full') ? ` · ${U.esc(Plus.priceOf('full'))}` : ''}<small class="pw-best">${U.esc(typeof I18N !== 'undefined' && I18N.t ? I18N.t('En iyi değer') : 'En iyi değer')}</small>`, cls: 'btn-big pw-plusalt', fn: () => Plus.pitch(null, src + '_plus') });
    if (can) btns.push({ t: Paywall.cta(Icon('star'), 'Premium al', Premium.price), cls: 'btn-big pw-cta', fn: () => { Premium.src = src; const was = Premium.active; Promise.resolve(Premium.buy()).then(() => { if (!was && Premium.active) Paywall.thanks('prem'); }); } });
    if (can) btns.push({ t: 'Satın alımları geri yükle', cls: 'btn-ghost pw-link', fn: () => Premium.restore() });
    btns.push({ t: 'Kapat', cls: 'btn-ghost pw-link' });
    const pm = Paywall.open({
      kind: 'prem', wide: true, tag: 'Premium ayrıcalığı', title: 'Yıldız gibi yaşa',
      sub: after ? after : feat ? `<b>${U.esc(feat)}</b> StarFoot Premium'a özel.` : 'StarFoot Premium',
      body: `${can ? Star.preview(src) : ''}${Star.perksHtml()}${typeof Diamond !== 'undefined' && Diamond.upsell ? Diamond.upsell(src) : ''}`,
      foot: can ? Paywall.trustOnce() : '<p class="pw-fine">StarFoot Premium App Store uygulamasında satın alınabilir.</p>',
      btns,
    });
    if (typeof Diamond !== 'undefined' && Diamond.bindUp) Diamond.bindUp(pm);
    Star.previewDraw(pm);
  },

  // Tadımlık: Premium olmayan oyuncu Starpedia'yı ve belgeseli bir kez tam açabilir
  TASTE: 'starfoot_taste',
  tasted(k) { try { return !!JSON.parse(localStorage.getItem(Star.TASTE) || '{}')[k]; } catch (e) { return true; } },
  taste(k) {
    let t = {};
    try { t = JSON.parse(localStorage.getItem(Star.TASTE) || '{}'); } catch (e) { /* yok */ }
    t[k] = Date.now();
    try { localStorage.setItem(Star.TASTE, JSON.stringify(t)); } catch (e) { /* yok */ }
    if (typeof Premium !== 'undefined') Premium.track('premium_taste', { feature: k });
  },
  // Premium yoksa: tadımlık hakkı varsa kullanır (true), yoksa tanıtımı açar (false)
  gate(k, feat) {
    if (Star.has()) return 'full';
    if (!Star.tasted(k)) { Star.taste(k); return 'taste'; }
    Star.pitch(feat, k);
    return '';
  },
  free(k) { return !Star.has() && !Star.tasted(k); },

  // Tam ekran katmanlar (Starpedia, belgesel): açarken arka planın kaydırmasını kilitler,
  // kapatırken katmanı önce gizleyip kaldırır ve oyunu yeniden çizdirir.
  // iOS WebView'da kaydırılabilir sabit katman doğrudan silinince ekranda beyaz bir iz kalabiliyor.
  cover(el, cls) {
    Star._y = window.scrollY || 0;
    document.body.appendChild(el);
    document.body.classList.add('ov-open', cls);
  },
  uncover(el, cls) {
    if (el) { el.style.display = 'none'; el.remove(); }
    document.body.classList.remove(cls);
    if (!document.querySelector('.sp, .doc')) document.body.classList.remove('ov-open');
    try { if (Game.state && !document.getElementById('hub').classList.contains('hidden')) Game.render(); } catch (e) { /* çizim yok */ }
    window.scrollTo(0, Star._y || 0);
    const h = document.getElementById('hub');
    if (h) {
      h.style.opacity = '0.999';
      requestAnimationFrame(() => requestAnimationFrame(() => { h.style.opacity = ''; }));
    }
  },

  perksHtml() {
    return `<ul class="prem-l star-perks">
      <li><b>Altın onay rozeti ve Starpedia</b><small>Kendi ansiklopedi sayfan</small></li>
      <li><b>Lüks yaşam vitrini</b><small>Süper arabalar, villalar, yat ve özel jet</small></li>
      <li><b>Transfer talebi</b><small>İstediğin an kulüplerden teklif iste</small></li>
      <li><b>StarDeğer</b><small>Değer grafiğin, dünya listeleri, söylentiler</small></li>
      <li><b>Görünüm stüdyosu ve kariyer belgeseli</b><small>Tarzını seç, hikâyeni izle</small></li>
      <li><b>Reklamsız</b><small>Geçiş reklamı yok, ödüller reklam izlemeden</small></li>
    </ul>`;
  },

  // Pasif girişler: yalnız dokununca tanıtım açar, kendiliğinden hiçbir şey göstermez
  canSell() { return !Star.has() && typeof Premium !== 'undefined' && Premium.available(); },
  noAds(src) {
    return Star.canSell() ? `<button class="no-ads" data-star="pitch" data-src="${src}">${Icon('star')} Premium ile reklamsız, anında</button>` : '';
  },
  // Kendi StarFeed profilinde boş (gri) onay rozeti
  ghost() {
    if (!Star.canSell()) return '';
    return `<button class="ig-ghost" data-star="gold" aria-label="Altın onay rozeti"><svg class="igv" viewBox="0 0 40 40"><path fill="#8e8e93" d="M20 1.5l5.6 11.4 12.6 1.8-9.1 8.9 2.2 12.5L20 30.2 8.7 36.1l2.2-12.5-9.1-8.9 12.6-1.8z"/><path d="M13.5 19.5l4.3 4.3 8.7-8.7" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`;
  },
  // Üst çubuktaki küçük yıldız
  topBtn() {
    const l = document.querySelector('#hub .hdr-l');
    if (!l) return;
    let b = document.getElementById('prem-btn');
    if (!Star.canSell()) { if (b) b.remove(); return; }
    if (!b) { b = U.el(`<button type="button" class="notif-btn prem-btn" id="prem-btn" data-star="pitch" data-src="topbar" aria-label="Premium">${Icon('star')}</button>`); l.appendChild(b); }
  },

  // StarFeed rozeti: Premium'da altın, ünlüyken mavi
  badge(verified) {
    if (typeof Diamond !== 'undefined' && Diamond.active) return Diamond.badge();
    if (Star.has()) return Star.gold();
    return verified && typeof IG !== 'undefined' ? IG.verified() : '';
  },
  gold() {
    return '<svg class="igv igv-gold" viewBox="0 0 40 40"><defs><linearGradient id="igvg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe27a"/><stop offset=".55" stop-color="#f5b400"/><stop offset="1" stop-color="#c98a00"/></linearGradient></defs><path fill="url(#igvg)" d="M20 1.5l5.6 11.4 12.6 1.8-9.1 8.9 2.2 12.5L20 30.2 8.7 36.1l2.2-12.5-9.1-8.9 12.6-1.8z"/><path fill="#fff" d="m17.2 27.7-7-6.9 2.5-2.5 4.5 4.4 9.6-9.6 2.5 2.5z"/></svg>';
  },

  // Profil sekmesindeki ayrıcalık kartı
  hubCard() {
    if (!Game.p || !Star.on()) return '';
    const on = Star.has();
    const lock = on ? '' : `<i class="st-lock">${Icon('star')}</i>`;
    const tile = (k, ic, t, d) => {
      const fr = k === 'studio' ? !on : (k === 'wiki' || k === 'doc' || k === 'value') && Star.free(k);
      return `<button class="st-tile ${on ? '' : 'locked'} ${fr ? 'free' : ''}" data-star="${k}"><span class="st-ic">${Icon(ic)}</span><span class="st-t"><b>${t}</b><small>${d}</small></span>${fr ? `<i class="st-free">${k === 'studio' ? 'Dene' : '1 kez ücretsiz'}</i>` : lock}</button>`;
    };
    return `<section class="card star-hub ${on ? 'on' : ''}">
      <div class="card-h"><span>${Icon('star')} Yıldız Ayrıcalıkları</span>${on ? `<span class="st-badge">${Star.gold()} Premium</span>` : '<small class="muted">Premium</small>'}</div>
      <div class="st-grid">
        ${tile('wiki', 'news', 'Starpedia', 'Ansiklopedideki sayfan')}
        ${tile('doc', 'play', 'Belgesel', 'Kariyerinin hikâyesi')}
        ${tile('studio', 'smile', 'Görünüm', 'Saç, sakal, krampon')}
        ${tile('transfer', 'mail', 'Transfer talebi', 'Kulüplerden teklif iste')}
        ${typeof Market !== 'undefined' ? tile('value', 'coin', 'StarDeğer', 'Piyasa değeri ve dünya listeleri') : ''}
      </div>
    </section>`;
  },

  // ---------- Görünüm stüdyosu ----------
  STYLES: [['short', 'Kısa'], ['buzz', 'Asker tıraşı'], ['side', 'Yana tarama'], ['long', 'Uzun'], ['curly', 'Kıvırcık'], ['mohawk', 'Mohikan'], ['bun', 'Topuz'], ['bald', 'Kel']],
  // 1.0.19: yeni saç, sakal ve aksesuarlar (paket sahiplerine açık)
  STYLES2: [['fade', 'Fade'], ['afro', 'Afro'], ['dreads', 'Rasta'], ['braids', 'Örgü'], ['spiky', 'Dikleştirilmiş'], ['slick', 'Geriye taranmış']],
  BEARDS: [['0', 'Yok'], ['stubble', 'Kirli sakal'], ['full', 'Tam sakal'], ['goatee', 'Keçi sakal'], ['mustache', 'Bıyık']],
  BANDS: ['#ffffff', '#16181d', '#ff3b30', '#0a84ff', '#ffd60a', '#30d158'],
  SLEEVES: ['#ffffff', '#16181d', '#0a84ff', '#ff3b30'],
  HAIRX: ['#e6dcc4', '#b5482c'],
  BOOTS: ['#16181d', '#f4f4f4', '#ff3b30', '#ffd60a', '#30d158', '#0a84ff', '#ff6ec7', '#f5b400'],
  studio() {
    const p = Game.p;
    const on = Star.has();
    if (!on && typeof Premium !== 'undefined') Premium.track('premium_taste', { feature: 'studio' });
    const cur = Object.assign({ boots: '#16181d' }, Sprites.me(p));
    const sw = (k, list) => list.map((c) => `<button class="stu-sw ${cur[k] === c ? 'on' : ''}" data-k="${k}" data-v="${c}" style="background:${c}" aria-label="${c}"></button>`).join('');
    const m = Game.modal(`<div class="studio">
      <h2>${Icon('smile')} Görünüm Stüdyosu</h2>
      ${on ? '' : `<p class="stu-try">${Icon('star')} Dilediğin kadar dene. Kaydetmek Premium'a özel.</p>`}
      <div class="stu-wrap"><canvas class="stu-cv" width="320" height="400"></canvas>
      <div class="stu-opts">
        <div class="lbl">Ten rengi</div><div class="stu-row">${sw('skin', SKINS)}</div>
        <div class="lbl">Saç modeli</div><div class="chip-row">${Star.STYLES.map(([k, l]) => `<button class="chip ${cur.style === k ? 'on' : ''}" data-k="style" data-v="${k}">${l}</button>`).join('')}</div>
        <div class="lbl">Saç rengi</div><div class="stu-row">${sw('hair', HAIRS.concat(Star.HAIRX))}</div>
        ${typeof FEAT_V19 !== 'undefined' && FEAT_V19 ? `<div class="lbl">Yeni saç modelleri</div><div class="chip-row">${Star.STYLES2.map(([k, l]) => `<button class="chip ${cur.style === k ? 'on' : ''}" data-k="style" data-v="${k}">${l}</button>`).join('')}</div>
        <div class="lbl">Sakal</div><div class="chip-row">${Star.BEARDS.map(([k, l]) => `<button class="chip ${Star.beardKey(cur.beard) === k ? 'on' : ''}" data-k="beard" data-v="${k}">${l}</button>`).join('')}</div>
        <div class="lbl">Saç bandı</div><div class="stu-row"><button class="chip ${cur.band ? '' : 'on'}" data-k="band" data-v="">Yok</button>${sw('band', Star.BANDS)}</div>
        <div class="lbl">Uzun kollu içlik</div><div class="stu-row"><button class="chip ${cur.sleeve ? '' : 'on'}" data-k="sleeve" data-v="">Yok</button>${sw('sleeve', Star.SLEEVES)}</div>`
        : `<div class="lbl">Sakal</div><div class="chip-row"><button class="chip ${cur.beard ? '' : 'on'}" data-k="beard" data-v="0">Yok</button><button class="chip ${cur.beard ? 'on' : ''}" data-k="beard" data-v="1">Var</button></div>`}
        <div class="lbl">Krampon</div><div class="stu-row">${sw('boots', Star.BOOTS)}${typeof Diamond !== 'undefined' && Diamond.enabled() ? Diamond.BOOTS.map((c) => `<button class="stu-sw dia-sw ${cur.boots === c ? 'on' : ''}" data-k="boots" data-v="${c}" data-dia="1" style="background:${c}" aria-label="Diamond"></button>`).join('') : ''}</div>
        ${typeof Diamond !== 'undefined' && Diamond.enabled() ? `<div class="lbl">💎 Altın koleksiyon saç</div><div class="stu-row">${Diamond.HAIRS.map((c) => `<button class="stu-sw dia-sw ${cur.hair === c ? 'on' : ''}" data-k="hair" data-v="${c}" data-dia="1" style="background:${c}" aria-label="Diamond"></button>`).join('')}</div>` : ''}
      </div></div></div>`, [
      { t: 'Varsayılan', cls: 'btn-ghost', keep: true, fn: () => { Object.assign(cur, Sprites.look(7), { boots: '#16181d', band: null, sleeve: null }); sync(); } },
      { t: 'Vazgeç', cls: 'btn-ghost' },
      { t: on ? 'Kaydet' : `${Icon('star')} Kaydet`, cls: 'btn-big', fn: () => { if (!on) return setTimeout(() => Star.pitch('Görünüm stüdyosu', 'studio', 'Yeni görünümün çok yakıştı! Kaydetmek ve maçlarda, sosyal medyada bu görünümle çıkmak için Premium gerekir.'), 60); p.look = Object.assign({}, cur); if (typeof SocialArt !== 'undefined') SocialArt.cache.clear(); Game.save(); Game.render(); Game.toast('Yeni görünümün kaydedildi.', 'good'); } },
    ], { wide: true });
    const cv = m.querySelector('.stu-cv');
    const draw = () => {
      const c = cv.getContext('2d');
      c.clearRect(0, 0, cv.width, cv.height);
      const club = Game.inStreet() ? { id: 'X', c1: '#2a6fdb', c2: '#ffffff' } : Game.club();
      const g = c.createRadialGradient(160, 140, 20, 160, 160, 260);
      g.addColorStop(0, Sprites.shade(club.c1, -0.1)); g.addColorStop(1, '#0b1020');
      c.fillStyle = g; c.fillRect(0, 0, cv.width, cv.height);
      Sprites.figure(c, 160, 380, 340, { kit: Sprites.kit(club, false), look: cur, facing: 'down', number: p.shirt, t: 0 });
    };
    const sync = () => {
      U.$$('[data-k]', m).forEach((b) => {
        const k = b.dataset.k, v = b.dataset.v;
        b.classList.toggle('on', k === 'beard' ? (Star.BEARDS.some(([x]) => x === v) ? Star.beardKey(cur.beard) === v : String(cur.beard ? 1 : 0) === v) : (cur[k] || '') === v);
      });
      draw();
    };
    U.$$('[data-k]', m).forEach((b) => (b.onclick = () => {
      const k = b.dataset.k, v = b.dataset.v;
      if (b.dataset.dia && !(typeof Diamond !== 'undefined' && Diamond.active)) return Diamond.pitch('studio');
      if (k === 'beard') cur.beard = v === '1' ? true : v === '0' ? false : v;
      else if (k === 'band' || k === 'sleeve') cur[k] = v || null;
      else cur[k] = v;
      if (k === 'style') cur.bald = v === 'bald';
      sync();
    }));
    draw();
  },

  beardKey(b) { return b === true || b === 1 || b === '1' ? 'full' : b ? b : '0'; },

  // ---------- Transfer talebi ----------
  transferReq() {
    const s = Game.state, p = Game.p;
    if (!Star.has()) return Star.pitch('Transfer talebi', 'transfer');
    if (Game.inStreet() || Game.isYouth()) return Game.toast('Transfer talebi profesyonel sözleşmeyle açılır.', 'info');
    const half = s.season.round < Game.rounds() / 2 ? 1 : 2;
    if (s.tReq && s.tReq.y === s.season.year && s.tReq.h === half) return Game.toast('Bu devre için zaten transfer talebinde bulundun.', 'info');
    if (s.offers && s.offers.some((o) => o.req)) return Game.toast('Menajerinin getirdiği teklifler hâlâ masada.', 'info');
    Game.modal(`<h3>${Icon('mail')} Transfer talebi</h3><p>Menajerin kulüplerle görüşüp sana teklif toplayacak. Teklifler 2 hafta geçerli olur.</p><p class="muted">Kulübünden ayrılmak istediğini duyurmak hocanı ve taraftarı biraz kırabilir.</p>`, [
      { t: 'Vazgeç', cls: 'btn-ghost' },
      { t: 'Talep et', cls: 'btn-big', fn: () => {
        const offers = Game.makeOffers(Math.max(3, Game.offerCount(3, 5)), false, (s.offers || []).map((o) => o.clubId))
          .map((o) => Object.assign(o, { req: true, exp: s.season.round + 2 }));
        if (!offers.length) return Game.toast('Şu an seninle ilgilenen bir kulüp bulunamadı. Biraz form tut, tekrar dene.', 'info');
        s.tReq = { y: s.season.year, h: half };
        s.offers = (s.offers || []).concat(offers);
        p.rel.coach = U.clamp(p.rel.coach - 6, 0, 100);
        p.rel.fans = U.clamp(p.rel.fans - 3, 0, 100);
        Game.news(`📨 Transfer talebin kulüplere ulaştı: ${offers.length} kulüp teklif yaptı! Teklifler 2 hafta geçerli.`, 'good');
        Game.toast(`📨 ${offers.length} kulüp teklif yaptı!`, 'good');
        Game.save();
        Game.tab = 'home'; Game.render(); window.scrollTo(0, 0);
      } },
    ]);
  },

  // ---------- Kariyer verileri (Starpedia ve belgesel) ----------
  data(p, s) {
    p = p || Game.p; s = s || Game.state;
    const year = s.season.year;
    const birth = year - p.age;
    const nat = Game.nat(p.nation) || { name: p.nation };
    const hist = (p.history || []).slice();
    const youthRe = /\bU\d{2}\b|Sokak|Mahalle/;
    const groups = [];
    hist.forEach((h) => {
      const g = groups[groups.length - 1];
      if (g && g.club === h.club) { g.to = h.year; g.apps += h.apps; g.goals += h.goals; g.assists += h.assists; g.n++; }
      else groups.push({ club: h.club, from: h.year, to: h.year, apps: h.apps, goals: h.goals, assists: h.assists, n: 1, youth: youthRe.test(h.club) || youthRe.test(h.league || '') });
    });
    const pro = groups.filter((g) => !g.youth);
    const youth = groups.filter((g) => g.youth);
    const firstPro = hist.find((h) => !youthRe.test(h.club) && !youthRe.test(h.league || ''));
    const clubByName = (n) => Object.values(s.world.clubs).find((c) => c.name === String(n).replace(/\s+U\d{2}$/, ''));
    const tro = (p.trophies || []).map((t) => { const [y, ...r] = U.plain(t).split(':'); return { y: +y, t: r.join(':').trim() }; });
    const stars = tro.filter((x) => /Altın Yıldız/.test(x.t)).length;
    const bestG = hist.filter((h) => !youthRe.test(h.club)).sort((a, b) => b.goals - a.goals)[0];
    const bestA = hist.filter((h) => !youthRe.test(h.club)).sort((a, b) => b.assists - a.assists)[0];
    const bestR = hist.filter((h) => h.apps >= 10).sort((a, b) => b.avg - a.avg)[0];
    const bigT = (p.transfers || []).filter((x) => x.fee).sort((a, b) => b.fee - a.fee)[0];
    const top = STATS.slice().sort((a, b) => p.stats[b.k] - p.stats[a.k]);
    return { p, s, year, birth, nat, hist, groups, pro, youth, firstPro, clubByName, tro, stars, bestG, bestA, bestR, bigT, top };
  },

  // ---------- Starpedia ----------
  wikiAuto(d, key) {
    const p = d.p, t = p.totals, S = (x) => `<span>${x}</span>`;
    const full = U.esc(Player.fullName(p));
    const pos = POSITIONS[p.position].l.toLocaleLowerCase('tr');
    const club = Game.inStreet() ? '' : U.esc(Game.teamName());
    if (key === 'lead') {
      const out = [];
      out.push(S(Game.inStreet() ? `<b>${full}</b> (${d.birth}, ${U.esc(d.nat.name)}), mahalle maçlarında adını duyurmaya başlayan genç bir futbolcudur.`
        : Game.isYouth() ? `<b>${full}</b> (${d.birth}, ${U.esc(d.nat.name)}), ${club} altyapısında ${pos} olarak forma giyen genç futbolcudur.`
          : `<b>${full}</b> (${d.birth}, ${U.esc(d.nat.name)}), ${club} takımında ${pos} olarak forma giyen profesyonel futbolcudur.`));
      if (t.apps) out.push(S(`Kariyerinde ${t.apps} maçta ${t.goals} gol ve ${t.assists} asist kaydetmiştir.`));
      if (d.tro.length) out.push(S(`Kariyeri boyunca ${d.tro.length} kupa ve bireysel ödül kazanmıştır.`));
      if (p.intl.caps) out.push(S(`${U.esc(d.nat.name)} millî takımında ${p.intl.caps} maça çıkıp ${p.intl.goals} gol atmıştır.`));
      if (d.stars) out.push(S(`${d.stars} kez Altın Yıldız ödülüne layık görülmüştür.`));
      return out.join(' ');
    }
    if (key === 'early') {
      const out = [S(`${d.birth} yılında doğdu. Futbola ${U.esc(d.nat.name)} sokaklarında, mahalle maçlarında başladı.`)];
      if (p.parents && p.parents.m && p.parents.m !== p.nation) { const m = Game.nat(p.parents.m); if (m) out.push(S(`Annesi ${U.esc(m.name)} kökenlidir.`)); }
      if (d.youth.length) out.push(S(`Altyapı yıllarını ${U.esc(d.youth[0].club.replace(/\s+U\d{2}$/, ''))} bünyesinde geçirdi.`));
      if (d.firstPro) out.push(S(`${d.firstPro.age} yaşında ${U.esc(d.firstPro.club)} ile ilk profesyonel sözleşmesini imzaladı.`));
      return out.join(' ');
    }
    if (key === 'style') {
      const a = d.top[0], b = d.top[1];
      const out = [S(`${p.foot === 'L' ? 'Sol' : 'Sağ'} ayaklı bir ${pos} oyuncusudur. En güçlü yönleri: ${a.l} (${Math.floor(p.stats[a.k])}) ve ${b.l} (${Math.floor(p.stats[b.k])}).`)];
      const tr = (p.traits || []).map((x) => (typeof TRAITS !== 'undefined' ? (TRAITS.find((q) => q.id === (x.id || x)) || {}).name : null)).filter(Boolean);
      if (tr.length) out.push(S(`Özel yetenekleri: ${tr.map(U.esc).join(', ')}.`));
      return out.join(' ');
    }
    if (key === 'personal') {
      const L = p.life || {}, out = [];
      if (L.gf) out.push(S(L.gf.married ? `${U.esc(L.gf.name)} ile evlidir.` : `${L.gf.since} yılından beri ${U.esc(L.gf.name)} ile birliktedir.`));
      if (L.sponsors && L.sponsors.length) out.push(S(`${L.sponsors.length} sponsorluk anlaşması bulunmaktadır.`));
      const lux = (p.lux || []).map((id) => (LUX.find((x) => x.id === id) || {}).n).filter(Boolean);
      if (lux.length) out.push(`<span>Koleksiyonu:</span> ${lux.map((x) => `<span>${U.esc(x)}</span>`).join(', ')}.`);
      const so = p.social;
      if (so && so.followers) out.push(S(`Sosyal medyada ${Social.fmt(so.followers)} takipçisi vardır.`));
      if (!out.length) out.push(S('Özel hayatını gözlerden uzak yaşamayı tercih etmektedir.'));
      return out.join(' ');
    }
    return '';
  },

  wikiSec(d, key, title) {
    const w = (d.p.wiki || {})[key];
    return `<h2 id="sp-${key}">${title}<a class="sp-edit" data-star="wiki-edit" data-key="${key}">[değiştir]</a></h2>
      ${w ? `<p class="sp-own" data-noi18n>${U.esc(w).replace(/\n/g, '<br>')}</p>` : `<p>${Star.wikiAuto(d, key)}</p>`}`;
  },

  wiki(p, s) {
    // Star._snap: emeklilikte Efsaneler Salonu için sayfanın kopyası (ekranda açılmaz, öğe döner)
    // tadımlık bittiyse sayfa yine açılır: üst kısmı görünür, devamı bulanık (önizleme) ve Premium çağrısı
    const mode = Star._snap ? 'full' : document.getElementById('spedia') ? (Star.has() ? 'full' : Star.free('wiki') ? 'taste' : 'peek') : Star.has() ? 'full' : Star.free('wiki') ? Star.gate('wiki', 'Starpedia sayfası') : 'peek';
    if (mode === 'peek' && typeof Premium !== 'undefined') Premium.track('premium_view', { source: 'wiki_peek' });
    if (!mode) return;
    const d = Star.data(p, s);
    p = d.p; s = d.s;
    const t = p.totals;
    const full = U.esc(Player.fullName(p));
    const cur = Game.inStreet() ? null : Game.club();
    const height = 168 + (((p.name.length * 7 + p.surname.length * 13) % 19)) + (p.position === 'DF' ? 4 : p.position === 'FW' ? 1 : 0);
    const infoRows = (rows) => rows.filter(Boolean).map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join('');
    const careerRows = d.pro.map((g) => `<tr><td>${g.from === g.to ? g.from : `${g.from}–${g.to}`}</td><td>${U.esc(g.club)}</td><td>${g.apps}</td><td>(${g.goals})</td></tr>`).join('');
    const intl = [p.intl.caps ? [U.esc(d.nat.name), p.intl.caps, p.intl.goals] : null].concat(['U21', 'U19'].map((c) => (p.intlY && p.intlY[c] ? [`${U.esc(d.nat.name)} ${c}`, p.intlY[c].caps, p.intlY[c].goals] : null))).filter(Boolean);
    const secs = [['early', 'Erken yaşamı'], ['club', 'Kulüp kariyeri'], ['intl', 'Uluslararası kariyeri'], ['style', 'Oyun tarzı'], ['personal', 'Kişisel yaşamı'], ['stats', 'Kariyer istatistikleri'], ['honours', 'Başarılar'], ['records', 'Rekorlar'], ['matches', 'Önemli maçlar']];
    const clubSec = d.pro.length ? d.pro.map((g) => {
      const tr = (p.transfers || []).find((x) => x.to === g.club);
      const ts = d.tro.filter((x) => x.y >= g.from && x.y <= g.to).map((x) => x.t.replace(/\s*\(\d+\)$/, ''));
      return `<h3>${U.esc(g.club)} (${g.from === g.to ? g.from : `${g.from}–${g.to}`})</h3><p>
        ${tr ? `<span>${tr.fee ? `${U.esc(tr.from)} kulübünden ${U.val(tr.fee)} bonservisle transfer oldu.` : `${U.esc(tr.from)} kulübünden bonservissiz olarak katıldı.`}</span> ` : ''}
        <span>${g.n} sezonda ${g.apps} maça çıktı, ${g.goals} gol ve ${g.assists} asist üretti.</span>
        ${ts.length ? ` <span>Bu dönemde kazandığı başarılar:</span> ${ts.map((x) => `<span>${U.esc(x)}</span>`).join(', ')}.` : ''}</p>`;
    }).join('') : '<p><span>Henüz profesyonel kariyerine başlamamıştır.</span></p>';
    const intlSec = intl.length ? `<p>${intl.map(([n, c, g]) => `<span>${n} formasıyla ${c} maçta ${g} gol attı.</span>`).join(' ')}</p>` : '<p><span>Henüz millî takım formasıyla sahaya çıkmamıştır.</span></p>';
    const live = typeof UI !== 'undefined' && UI.liveSeason ? UI.liveSeason() : null;
    const statRows = d.hist.concat(live && live.apps ? [Object.assign({}, live, { club: live.club || Game.teamName() })] : []).map((h) => `<tr><td>${h.year}${h.live ? '*' : ''}</td><td>${U.esc(h.club)}</td><td>${U.esc(h.league || '')}</td><td>${h.apps}</td><td>${h.goals}</td><td>${h.assists}</td><td>${h.avg ? Number(h.avg).toFixed(2) : '-'}</td></tr>`).join('');
    const honours = d.tro.length ? `<ul>${d.tro.slice().reverse().map((x) => `<li>${U.esc(x.t)} <small>(${x.y})</small></li>`).join('')}</ul>` : '<p><span>Henüz bir kupa kazanmamıştır.</span></p>';
    const rec = [
      d.bestG && d.bestG.goals ? `<li><span>Bir sezonda en çok gol: <b>${d.bestG.goals}</b> (${d.bestG.year}, ${U.esc(d.bestG.club)})</span></li>` : '',
      d.bestA && d.bestA.assists ? `<li><span>Bir sezonda en çok asist: <b>${d.bestA.assists}</b> (${d.bestA.year})</span></li>` : '',
      d.bestR ? `<li><span>En yüksek sezon reytingi: <b>${Number(d.bestR.avg).toFixed(2)}</b> (${d.bestR.year})</span></li>` : '',
      d.bigT ? `<li><span>Rekor bonservis: <b>${U.val(d.bigT.fee)}</b> (${U.esc(d.bigT.to)}, ${d.bigT.y})</span></li>` : '',
      t.motm ? `<li><span>Maçın adamı ödülü: <b>${t.motm}</b></span></li>` : '',
    ].join('');
    const mm = (p.motmAwards || []).slice().sort((a, b) => b.r - a.r).slice(0, 6);
    const matches = mm.length ? `<table class="sp-tbl"><tr><th>Yıl</th><th>Rakip</th><th>Gol</th><th>Asist</th><th>Reyting</th></tr>${mm.map((m) => `<tr><td>${m.y}</td><td>${U.esc(m.opp)}</td><td>${m.g}</td><td>${m.a}</td><td><b>${m.r.toFixed(1)}</b></td></tr>`).join('')}</table>` : '<p><span>Maçın adamı seçildiği maçlar burada listelenir.</span></p>';
    const cats = [`${d.birth} doğumlular`, `${d.nat.name} futbolcuları`, `${POSITIONS[p.position].l} oyuncuları`].concat(d.pro.map((g) => `${g.club} futbolcuları`)).concat(d.stars ? ['Altın Yıldız sahipleri'] : []);
    const el = document.createElement('div');
    el.id = 'spedia';
    el.className = 'sp';
    if (mode === 'taste') el.dataset.taste = '1';
    if (mode === 'peek') el.classList.add('sp-peek');
    el.innerHTML = `
      <div class="sp-bar"><button class="sp-x" data-star="wiki-close" aria-label="Kapat">${Icon('close')}</button>
        <div class="sp-logo"><b>STARPEDIA</b><small>Özgür futbol ansiklopedisi</small></div>
        <span class="sp-glass" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="10" cy="10" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="m15 15 6 6" stroke="currentColor" stroke-width="2"/></svg></span></div>
      <article class="sp-body">
        <h1 class="sp-title" data-noi18n>${full}</h1>
        <div class="sp-from">Starpedia, özgür futbol ansiklopedisi</div>
        <div class="sp-tabs"><span class="on">Madde</span><span>Tartışma</span><i></i><span class="on">Oku</span><span>Değiştir</span><span>Geçmiş</span></div>
        <table class="sp-info">
          <caption data-noi18n>${full}</caption>
          <tr><td colspan="2" class="sp-img"><canvas class="sp-fig" width="300" height="300"></canvas><div class="sp-cap"><span data-noi18n>${full}</span> · ${d.year}${cur ? ` · ${U.esc(cur.name)}` : ''}</div></td></tr>
          <tr><th colspan="2" class="sp-h">Kişisel bilgiler</th></tr>
          ${infoRows([['Tam adı', `<span data-noi18n>${full}</span>`], ['Doğum tarihi', `${d.birth} <small>(${p.age} yaşında)</small>`], ['Doğum yeri', U.esc(d.nat.name)], ['Boyu', `1,${String(height).slice(1)} m`], ['Mevkii', POSITIONS[p.position].l], ['Ayağı', p.foot === 'L' ? 'Sol' : 'Sağ']])}
          ${cur ? `<tr><th colspan="2" class="sp-h">Kulüp bilgileri</th></tr>${infoRows([['Şu anki takımı', U.esc(Game.teamName())], ['Forma numarası', p.shirt]])}` : ''}
          ${d.youth.length ? `<tr><th colspan="2" class="sp-h">Altyapı kariyeri</th></tr>${d.youth.map((g) => `<tr><td>${g.from === g.to ? g.from : `${g.from}–${g.to}`}</td><td>${U.esc(g.club)}</td></tr>`).join('')}` : ''}
          ${d.pro.length ? `<tr><th colspan="2" class="sp-h">Profesyonel kariyeri*</th></tr><tr><td colspan="2" class="sp-sub"><table class="sp-ct"><tr><th>Yıllar</th><th>Takım</th><th>M</th><th>(G)</th></tr>${careerRows}</table></td></tr>` : ''}
          ${intl.length ? `<tr><th colspan="2" class="sp-h">Millî takım kariyeri</th></tr><tr><td colspan="2" class="sp-sub"><table class="sp-ct">${intl.map(([n, c, g]) => `<tr><td>${n}</td><td>${c}</td><td>(${g})</td></tr>`).join('')}</table></td></tr>` : ''}
          ${d.pro.length ? '<tr><td colspan="2" class="sp-note">* Yalnızca lig maçları ve golleri</td></tr>' : ''}
        </table>
        ${(p.wiki || {}).lead ? `<p class="sp-own" data-noi18n>${U.esc(p.wiki.lead)}</p><p><a class="sp-edit" data-star="wiki-edit" data-key="lead">[girişi değiştir]</a></p>` : `<p>${Star.wikiAuto(d, 'lead')} <a class="sp-edit" data-star="wiki-edit" data-key="lead">[değiştir]</a></p>`}
        <div class="sp-toc"><b>İçindekiler</b><ol>${secs.map(([k, l]) => `<li><a data-star="wiki-go" data-key="${k}">${l}</a></li>`).join('')}</ol></div>
        ${Star.wikiSec(d, 'early', 'Erken yaşamı')}
        <h2 id="sp-club">Kulüp kariyeri</h2>${clubSec}
        <h2 id="sp-intl">Uluslararası kariyeri</h2>${intlSec}
        ${Star.wikiSec(d, 'style', 'Oyun tarzı')}
        ${Star.wikiSec(d, 'personal', 'Kişisel yaşamı')}
        <h2 id="sp-stats">Kariyer istatistikleri</h2>
        <div class="sp-scroll"><table class="sp-tbl"><tr><th>Sezon</th><th>Kulüp</th><th>Lig</th><th>Maç</th><th>Gol</th><th>Asist</th><th>Ort.</th></tr>${statRows}
          <tr class="tot"><td colspan="3">Toplam</td><td>${t.apps}</td><td>${t.goals}</td><td>${t.assists}</td><td>${t.apps ? (t.ratingSum / t.apps).toFixed(2) : '-'}</td></tr></table></div>
        <h2 id="sp-honours">Başarılar</h2>${honours}
        <h2 id="sp-records">Rekorlar</h2>${rec ? `<ul>${rec}</ul>` : '<p><span>Rekorlar kariyer ilerledikçe burada yer alır.</span></p>'}
        <h2 id="sp-matches">Önemli maçlar</h2>${matches}
        ${typeof Support !== 'undefined' && Support.has('plat') ? `<h2 id="sp-sup">Kurucu Destekçi</h2><p>${U.esc(Player.fullName(p))}, StarFoot'un ilk destekçileri arasında yer alır ve oyunun gelişimine katkı sağlamıştır.</p>` : ''}
        <div class="sp-doc"><button class="btn" data-star="doc">${Icon('play')} Kariyer belgeselini izle</button></div>
        <div class="sp-cats"><b>Kategoriler:</b> ${cats.map((c) => `<a>${U.esc(c)}</a>`).join(' | ')}</div>
        <div class="sp-foot">Bu sayfa en son ${d.year} sezonunda, ${s.season.round + 1}. haftada değiştirildi. İçerik StarFoot evreninde geçer; tüm kişi ve kulüpler kurgusaldır.</div>
      </article>`;
    if (mode === 'peek') {
      const pk = document.createElement('div');
      pk.className = 'sp-peek-cta';
      pk.innerHTML = `<b>${Icon('star')} Kariyerinin tam hikâyesi Premium'da</b><small>Starpedia sayfan her zaman açık, her sezon kendiliğinden güncellenir ve bölümlerini sen yazarsın.</small><button class="btn btn-big" data-star="pitch" data-src="wiki_peek">${Icon('star')} Premium'a bak</button>`;
      el.appendChild(pk);
    }
    if (mode === 'taste') {
      const tb = document.createElement('div');
      tb.className = 'sp-taste';
      tb.innerHTML = `${Icon('star')}<span><b>Ücretsiz önizleme</b> Starpedia sayfanı bir kez görüyorsun. Premium ile her zaman açık.</span><button class="btn" data-star="pitch" data-src="wiki_banner">Premium</button>`;
      el.insertBefore(tb, el.children[1] || null);
    }
    if (!Star._snap) {
      Star.cover(el, 'sp-open');
      if (typeof UI !== 'undefined' && UI.strip) UI.strip(el);
    }
    const cv = el.querySelector('.sp-fig');
    const c = cv.getContext('2d');
    const club = cur || { id: 'X', c1: '#2a6fdb', c2: '#ffffff' };
    const g = c.createLinearGradient(0, 0, 0, 300);
    g.addColorStop(0, '#dfe7f2'); g.addColorStop(1, '#b8c6da');
    c.fillStyle = g; c.fillRect(0, 0, 300, 300);
    Sprites.figure(c, 150, 288, 268, { kit: Sprites.kit(club, false), look: Sprites.me(p), facing: 'down', number: p.shirt, t: 0 });
    if (Star._snap) return el;
    el.scrollTop = 0;
  },
  wikiClose(quiet) {
    const el = document.getElementById('spedia');
    const taste = el && el.dataset.taste && !quiet;
    Star.uncover(el, 'sp-open');
    if (taste) Star.pitch('Starpedia sayfası', 'wiki_taste', 'Starpedia sayfana göz attın! Premium ile sayfan her zaman açık, her sezon kendiliğinden güncellenir ve bölümlerini sen yazabilirsin.');
  },
  wikiEdit(key) {
    if (!Star.has()) { return Star.pitch('Starpedia sayfası', 'wiki_edit', 'Sayfanı kendin yazmak Premium\'a özel. Premium ile giriş, erken yaşamı, oyun tarzı ve kişisel yaşamı bölümlerini dilediğin gibi yazabilirsin.'); }
    const p = Game.p, d = Star.data();
    p.wiki = p.wiki || {};
    const names = { lead: 'Giriş', early: 'Erken yaşamı', style: 'Oyun tarzı', personal: 'Kişisel yaşamı' };
    const auto = U.plain(Star.wikiAuto(d, key).replace(/<[^>]+>/g, ''));
    let val = p.wiki[key] || '';
    const m = Game.modal(`<h3>${Icon('news')} ${names[key] || ''} bölümünü değiştir</h3>
      <p class="muted">Kendi hikâyeni yaz. Boş bırakırsan Starpedia metni otomatik oluşturur.</p>
      <textarea class="sp-ta" maxlength="1200" rows="8" data-noi18n placeholder="${U.esc(auto)}">${U.esc(p.wiki[key] || '')}</textarea>`, [
      { t: 'Otomatik metin', cls: 'btn-ghost', fn: () => { delete p.wiki[key]; Game.save(); Star.reopen(); } },
      { t: 'Vazgeç', cls: 'btn-ghost' },
      { t: 'Kaydet', cls: 'btn-big', fn: () => { const v = val.trim(); if (v) p.wiki[key] = v.slice(0, 1200); else delete p.wiki[key]; Game.save(); Star.reopen(); } },
    ], { wide: true });
    const ta = m.querySelector('.sp-ta');
    ta.oninput = () => { val = ta.value; };
    setTimeout(() => ta.focus(), 50);
  },
  reopen() {
    const el = document.getElementById('spedia');
    const y = el ? el.scrollTop : 0;
    Star.wikiClose(true);
    Star.wiki();
    const n = document.getElementById('spedia');
    if (n) n.scrollTop = y;
  },

  // ---------- Kariyer belgeseli ----------
  chapters(p, s) {
    const d = Star.data(p, s);
    p = d.p;
    const col = (name) => { const c = name ? d.clubByName(name) : null; return c ? { c1: c.c1, c2: c.c2, short: c.short, cid: c.id } : null; };
    const nc = (typeof NAT_COLORS !== 'undefined' && NAT_COLORS[p.nation]) || ['#c8102e', '#ffffff'];
    const ch = [];
    const add = (scene, kicker, title, text, c) => ch.push({ scene, kicker, title, text, c: c || { c1: '#2a6fdb', c2: '#ffffff', short: 'STARFOOT' } });
    add('street', `${d.birth}`, 'Bir yıldız doğuyor', `${d.nat.name}. Bir çocuk, bir top ve bitmeyen mahalle maçları.`);
    if (d.youth.length) { const y = d.youth[0]; add('training', `${y.from}`, 'Akademi yılları', `${y.club.replace(/\s+U\d{2}$/, '')} altyapısında her gün biraz daha büyüdü.`, col(y.club)); }
    if (d.firstPro) add('number', `${d.firstPro.year}`, 'İlk profesyonel imza', `${d.firstPro.age} yaşında ${d.firstPro.club} ile ilk profesyonel sözleşmesi.`, col(d.firstPro.club));
    if (d.bigT) add('transfer', `${d.bigT.y}`, 'Dev transfer', `${d.bigT.to} ${U.val(d.bigT.fee)} ödedi. Bütün gözler artık onun üzerindeydi.`, col(d.bigT.to));
    if (d.bestG && d.bestG.goals >= 5) add('goal', `${d.bestG.year}`, 'Zirve sezonu', `${d.bestG.club} formasıyla ${d.bestG.goals} gol, ${d.bestG.assists} asist.`, col(d.bestG.club));
    if (d.tro.length) add('trophy', `${d.tro.length} kupa ve ödül`, 'Şampiyonluk anları', d.tro.slice(-3).map((x) => x.t.replace(/\s*\(\d+\)$/, '')).join(' · '), col(Game.inStreet() ? null : Game.club().name));
    if (p.intl.caps) add('europe', `${p.intl.caps} maç · ${p.intl.goals} gol`, 'Millî formayla', `${d.nat.name} formasını giymek her şeyin üstündeydi.`, { c1: nc[0], c2: nc[1], short: p.nation });
    const t = p.totals;
    add('legend', `${t.apps} maç · ${t.goals} gol · ${t.assists} asist`, Player.fullName(p), d.stars ? `${d.stars} kez Altın Yıldız. Hikâyesi hâlâ anlatılıyor.` : 'Ve hikâye burada bitmiyor.', col(Game.inStreet() ? null : Game.club().name));
    return ch;
  },
  doc(p, s) {
    const mode = Star.gate('doc', 'Kariyer belgeseli');
    if (!mode) return;
    p = p || Game.p;
    const ch = Star.chapters(p, s);
    let i = 0, timer = 0;
    const el = document.createElement('div');
    el.className = 'doc';
    el.innerHTML = `<div class="doc-bars">${ch.map(() => '<i><b></b></i>').join('')}</div>
      <button class="doc-x" aria-label="Kapat">${Icon('close')}</button>
      <canvas class="doc-cv"></canvas><div class="doc-shade"></div>
      <div class="doc-txt"><small class="doc-k"></small><h2 class="doc-t"></h2><p class="doc-p"></p></div>
      <div class="doc-end hidden"><button class="btn btn-ghost doc-share">${Icon('share')} Paylaş</button><button class="btn btn-big doc-close">Kapat</button></div>
      <div class="doc-tap l"></div><div class="doc-tap r"></div>`;
    Star.cover(el, 'doc-open');
    const cv = el.querySelector('.doc-cv');
    const close = () => {
      clearTimeout(timer); Star.uncover(el, 'doc-open');
      if (mode === 'taste') Star.pitch('Kariyer belgeseli', 'doc_taste', 'Belgeselin hazır! Premium ile kariyerin ilerledikçe belgeselini istediğin zaman yeniden izleyip paylaşabilirsin.');
    };
    const show = (k) => {
      i = U.clamp(k, 0, ch.length - 1);
      const x = ch[i];
      const post = { id: 'doc' + i, seed: 4242 + i * 97 + (p.name.length * 31), kind: 'doc', scene: x.scene, text: '', c1: x.c.c1, c2: x.c.c2, short: x.c.short, cid: x.c.cid, num: p.shirt };
      cv.width = SocialArt.W; cv.height = SocialArt.H;
      try { SocialArt.draw(cv.getContext('2d'), post); } catch (e) { /* çizim yok */ }
      el.querySelector('.doc-k').textContent = `BÖLÜM ${i + 1} · ${x.kicker}`;
      el.querySelector('.doc-t').textContent = x.title;
      el.querySelector('.doc-p').textContent = x.text;
      U.$$('.doc-bars i', el).forEach((b, j) => { b.className = j < i ? 'done' : j === i ? 'run' : ''; });
      el.querySelector('.doc-end').classList.toggle('hidden', i < ch.length - 1);
      el.classList.remove('in'); void el.offsetWidth; el.classList.add('in');
      clearTimeout(timer);
      if (i < ch.length - 1) timer = setTimeout(() => show(i + 1), 5200);
    };
    el.querySelector('.doc-x').onclick = close;
    el.querySelector('.doc-close').onclick = close;
    el.querySelector('.doc-tap.l').onclick = () => show(i - 1);
    el.querySelector('.doc-tap.r').onclick = () => (i < ch.length - 1 ? show(i + 1) : null);
    el.querySelector('.doc-share').onclick = () => {
      if (typeof ShareCard !== 'undefined') ShareCard.preview(cv, `${Player.fullName(p)}: kariyer belgeseli 🎬 #StarFoot`);
    };
    show(0);
  },

  // ---------- Lüks yaşam vitrini ----------
  luxArt(k) {
    const P = {
      watch: '<circle cx="32" cy="32" r="14" fill="none" stroke="currentColor" stroke-width="4"/><path d="M32 24v9l6 4" stroke="currentColor" stroke-width="3" fill="none"/><rect x="26" y="6" width="12" height="11" rx="2"/><rect x="26" y="47" width="12" height="11" rx="2"/>',
      suv: '<path d="M8 40v-9l7-9h26l9 9h6v9z"/><circle cx="18" cy="42" r="5" fill="#0b1020" stroke="currentColor" stroke-width="3"/><circle cx="46" cy="42" r="5" fill="#0b1020" stroke="currentColor" stroke-width="3"/>',
      sport: '<path d="M4 40c2-6 8-9 16-10l8-6h12l10 6c6 1 10 3 10 10z"/><circle cx="17" cy="41" r="5" fill="#0b1020" stroke="currentColor" stroke-width="3"/><circle cx="48" cy="41" r="5" fill="#0b1020" stroke="currentColor" stroke-width="3"/>',
      hyper: '<path d="M2 41c3-4 9-7 18-8l10-7h10l14 7c4 1 8 3 8 8z"/><path d="M50 30l10-4v4z"/><circle cx="16" cy="42" r="5" fill="#0b1020" stroke="currentColor" stroke-width="3"/><circle cx="49" cy="42" r="5" fill="#0b1020" stroke="currentColor" stroke-width="3"/>',
      villa: '<path d="M6 30 32 12l26 18v24H6z"/><rect x="14" y="36" width="10" height="10" fill="#0b1020"/><rect x="40" y="36" width="10" height="18" fill="#0b1020"/><path d="M2 58h60" stroke="currentColor" stroke-width="3"/>',
      mansion: '<path d="M4 54V28l14-8 14 8 14-8 14 8v26z"/><path d="M28 54V40h8v14z" fill="#0b1020"/><rect x="10" y="32" width="8" height="8" fill="#0b1020"/><rect x="46" y="32" width="8" height="8" fill="#0b1020"/><path d="M32 6v10" stroke="currentColor" stroke-width="3"/>',
      yacht: '<path d="M4 40h56l-8 12H12z"/><path d="M14 40l6-12h24l8 12z"/><rect x="22" y="31" width="18" height="4" fill="#0b1020"/><path d="M2 58c6-3 10-3 15 0s10 3 15 0 10-3 15 0 10 3 15 0" stroke="currentColor" stroke-width="2.5" fill="none"/>',
      jet: '<path d="M4 34l22-4 16-18h6l-8 18 18-2 4-6h4l-2 10 2 10h-4l-4-6-18-2 8 18h-6L26 34z"/>',
    }[k] || '';
    return `<svg viewBox="0 0 64 64" fill="currentColor" aria-hidden="true">${P}</svg>`;
  },
  luxCard() {
    const p = Game.p;
    if (!p || Game.inStreet() || !Star.on()) return '';
    const on = Star.has();
    const own = p.lux || [];
    const worth = LUX.filter((x) => own.includes(x.id)).reduce((a, x) => a + x.price, 0);
    return `<section class="card lux ${on ? '' : 'locked'}">
      <div class="card-h"><span>${Icon('star')} Lüks Yaşam Vitrini</span><small class="muted">${on ? `${own.length}/${LUX.length} · ${U.money(worth)}` : 'Premium'}</small></div>
      <div class="lux-grid">${LUX.map((x) => {
        const has = own.includes(x.id), afford = p.money >= x.price;
        return `<button class="lux-tile ${has ? 'own' : ''} ${on && !has && !afford ? 'poor' : ''}" data-star="lux" data-id="${x.id}">
          <span class="lux-art a-${x.art}">${Star.luxArt(x.art)}</span><b>${x.n}</b><small>${has ? 'Koleksiyonunda' : U.money(x.price)}</small></button>`;
      }).join('')}</div>
      ${on ? '' : `<button class="btn btn-play" data-star="pitch">${Icon('star')} Yıldız gibi yaşa</button>`}
    </section>`;
  },
  buyLux(id) {
    const p = Game.p, x = LUX.find((q) => q.id === id);
    if (!x) return;
    if (!Star.has()) return Star.pitch('Lüks yaşam vitrini', 'lux');
    p.lux = p.lux || [];
    if (p.lux.includes(id)) return Game.toast(`${x.n} zaten koleksiyonunda.`, 'info');
    if (p.money < x.price) return Game.toast(`Bunun için ${U.money(x.price - p.money)} daha biriktirmelisin.`, 'bad');
    Game.modal(`<div class="lux-buy"><span class="lux-art big a-${x.art}">${Star.luxArt(x.art)}</span><h3>${x.n}</h3><p class="lux-price"><b>${U.money(x.price)}</b></p><p class="muted">Satın aldığında sosyal medyada paylaşırsın.</p></div>`, [
      { t: 'Vazgeç', cls: 'btn-ghost' },
      { t: 'Satın al', cls: 'btn-big', fn: () => {
        p.money -= x.price;
        p.lux.push(id);
        Player.addMorale(p, 6);
        Player.addFame(p, x.price >= 20000000 ? 1.2 : 0.6);
        Social.post('life', x.post, 2.4);
        const so = Social.ensure(p);
        if (so.posts[0]) so.posts[0].scene = x.scene;
        Game.toast(`✨ ${x.n} artık senin! Gönderin alkış topluyor.`, 'good');
        Game.save(); Game.render();
      } },
    ]);
  },
};

// Kendiliğinden açılan Premium hatırlatması: günde en fazla 1 kez, yalnız ana ekranda,
// başka pencere açık değilken ve o gün oyuncu Premium tanıtımını kendisi görmediyse.
// Tetikleyiciler: günün 3. ödüllü reklamı, kupa/ödül kazanılan sezon sonu, Altın Yıldız.
const Nudge = {
  K: 'starfoot_nudge',
  pend: null,
  day() { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; },
  get() { try { return JSON.parse(localStorage.getItem(Nudge.K) || '{}') || {}; } catch (e) { return {}; } },
  put(o) { try { localStorage.setItem(Nudge.K, JSON.stringify(o)); } catch (e) { /* yok */ } },
  // herhangi bir tanıtım görüldü (oyuncu kendisi açtıysa o gün ayrıca hatırlatma yok)
  seen() { const o = Nudge.get(); o.s = Nudge.day(); Nudge.put(o); },
  // ödüllü reklam izlendi
  ad() {
    const o = Nudge.get(), d = Nudge.day();
    if (o.ad !== d) { o.ad = d; o.n = 0; }
    o.n = (o.n || 0) + 1;
    Nudge.put(o);
    if (o.n === 3) Nudge.later('ads3', 'Bugün 3 reklam izledin. Premium ile tüm ödüller reklamsız ve anında gelir, geçiş reklamları da tamamen kalkar.');
  },
  later(src, txt) { if (!Nudge.pend) Nudge.pend = { src, txt }; Nudge.tick(); },
  free() {
    const hub = document.getElementById('hub'), m = document.getElementById('modal');
    return hub && !hub.classList.contains('hidden') && (!m || m.classList.contains('hidden')) && !document.body.classList.contains('ov-open') && !document.querySelector('#busy.on, .match-ov, #match:not(.hidden)');
  },
  ok() { const o = Nudge.get(), d = Nudge.day(); return Star.canSell() && o.v !== d && o.s !== d; },
  // ana ekran her çizildiğinde bekleyen hatırlatmayı uygun ana bırakır
  tick() {
    // başlangıç paketi teklifi (js/starter.js) sıradaysa önce o; aynı günün tek teklif hakkını kullanır
    try { if (typeof Starter !== 'undefined' && Starter.tick()) return; } catch (e) { /* yok */ }
    if (!Nudge.pend) return;
    if (!Nudge.ok()) { Nudge.pend = null; return; }
    clearTimeout(Nudge.t);
    Nudge.t = setTimeout(() => {
      const x = Nudge.pend;
      if (!x || !Nudge.free() || !Nudge.ok()) return;
      Nudge.pend = null;
      const o = Nudge.get(); o.v = Nudge.day(); Nudge.put(o);
      Star.pitch(null, 'nudge_' + x.src, x.txt);
    }, 1200);
  },
};

// Tüm Premium düğmeleri tek yerden
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-star]');
  if (!b || !Game.state) return;
  const k = b.dataset.star;
  if (k === 'wiki') Star.wiki();
  else if (k === 'wiki-close') Star.wikiClose();
  else if (k === 'wiki-edit') Star.wikiEdit(b.dataset.key);
  else if (k === 'wiki-go') { const t = document.getElementById('sp-' + b.dataset.key); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  else if (k === 'doc') Star.doc();
  else if (k === 'studio') Star.studio();
  else if (k === 'transfer') Star.transferReq();
  else if (k === 'value') Market.open('val');
  else if (k === 'lux') Star.buyLux(b.dataset.id);
  else if (k === 'pitch') Star.pitch(null, b.dataset.src || 'lux');
  else if (k === 'gold') Star.pitch('Altın onay rozeti', 'ig_badge', 'Altın onay rozeti yalnız gerçek yıldızların profilinde parlar. Premium ile rozetin hemen altın olur; Starpedia sayfan ve lüks yaşamın da açılır.');
});

// ---------- Güncelleme duyurusu (her sürümde bir kez) ----------
const APP_VER = '1.0.41';
// Duyuru içeriğinin sürümü: yeni duyuru yazılınca güncellenir (yalnız sürüm atlamak tekrar göstermez)
const WN_VER = '1.0.31';
const WhatsNew = {
  KEY: 'starfoot_whatsnew',
  // Hub'a girişte bir kez gösterir; gösterdiyse true döner. done(): pencere kapanınca çalışır.
  check(done) {
    let seen = '';
    try { seen = localStorage.getItem(WhatsNew.KEY) || ''; } catch (e) { return false; }
    if (seen === WN_VER || (Game.state && Game.state.seasonEnd)) return false;
    // 1.0.20/1.0.21 notları Teknik Direktör ve Diamond'ı anlatır: mod kapalıysa (web) gösterilmez
    if (typeof Coach !== 'undefined' && Coach.enabled && !Coach.enabled()) return false;
    if (!document.getElementById('modal').classList.contains('hidden')) return false;
    try { localStorage.setItem(WhatsNew.KEY, WN_VER); } catch (e) { /* yok */ }
    WhatsNew.show(done);
    return true;
  },
  // Duyuruyu gösterir (Ayarlar'dan yeniden açılabilir): bu ve bir önceki güncelleme, geçmiş gibi
  show(done) {
    const it = (ic, t, d) => `<li><i data-emo>${ic}</i><span><b>${t}</b><small>${d}</small></span></li>`;
    const v31 = [
      it('🏠', '3D Evim', 'Evin artık 3D: aldığın mobilyaları odalara yerleştir, karakterinle gez, uyu, antrenman yap ve dinlen.'),
      it('🗺️', 'Harita', 'Telefondaki Harita ile eve, restorana, sahile ve ailenin evine yol tarifi al ve git.'),
      it('🍽️', 'Yeni mekânlar', 'Restoranda sevgilinle yemek, sahilde koşu ve güneş, ailenle ev yemeği: her mekânda haftalık aktiviteler var.'),
      it('💬', 'Yüzlerce yeni mesaj', 'Ailen, sevgilin, arkadaşların, hocan ve menajerin gündelik hayattan yazıyor; her cevabın kendi sonucu var.'),
      it('📄', 'Sözleşmem', 'Maaşın, kalan süren, forma payın ve tüm maddeler Profil’de tek ekranda.'),
      it('🧤', 'Uzatmada kaleci', 'Kupa maçı uzatmaya giderse kaleci olarak rakibin şutlarını artık sen karşılıyorsun.'),
      it('⏩', 'Hızlı ilerleme milli maçta durur', 'Hazırlık maçları dahil her milli maç artık sana bırakılıyor.'),
      it('🔧', 'Düzeltmeler', 'Altyapıdan sonra takılan kariyerler kurtarıldı, kaleye giden şutu arkadaşın artık kesmiyor, forma numaraları çakışmıyor.'),
    ].join('');
    const v30 = [
      it('✨', 'Yeni animasyonlar ve efektler', 'Menülerde akıcı geçişler, maç kartında geri sayım; şutta top izi, golde flaş ve konfeti. Ayarlar’dan kapatabilirsin.'),
      it('🏠', 'Klasik ana ekran', 'Eski ana ekranı mı seviyorsun? Ayarlar > Genel > Klasik ana ekran.'),
      it('🎟️', 'Milli takım play-off’u', 'Milli takımın turnuvaya giremezse son bileti play-off maçında sen kazanırsın.'),
      it('🔁', 'Transfer talebi iptali', 'Bekleyen talebini geri çek; dönemde seninle ilgilenen kulüpleri gör ve tek dokunuşla talep gönder.'),
      it('✏️', 'Lig adlarını değiştir', 'Editör’de kulüp ve oyuncuların yanında artık lig adları da değişiyor.'),
      it('📈', 'Daha dengeli gelişim', 'Oyuncun geliştikçe antrenman artışları eskisi kadar sert düşmüyor.'),
    ].join('');
    const v29 = [
      it('🇮🇳', 'Hindistan ligleri', 'Hindistan’da 16 takımlı Kaplan Ligi, 14 takımlı Kaplan 2. Ligi ve Hindistan Kupası. İlk 2, Asya Şampiyonlar Kupası’na gider.'),
      it('⏩', '10 ücretsiz hızlı ilerleme', 'Herkese 10 ücretsiz hızlı ilerleme hakkı. Hakların bitince günde bir kez reklam izleyerek 1 hak daha kazan.'),
      it('📖', 'Starpedia önizlemesi', 'Starpedia sayfanın üst kısmını her zaman görebilirsin; tamamı Premium ile açılır.'),
    ].join('');
    const v28 = [
      it('🇨🇳', 'Çince', 'StarFoot artık Basitleştirilmiş Çince de oynanabiliyor; oyun 11 dilde.'),
      it('🐉', 'Çin ligleri', 'Çin’de 16 takımlı Ejder Ligi, 14 takımlı Ejder 2. Ligi ve Çin Kupası. İlk 4, Asya Şampiyonlar Kupası’na gider.'),
      it('🛒', 'Daha güvenli satın alma', 'Bağlantı koptuğunda ödemen geçtiyse ürünün yine açılır; mağazaya ulaşılamazsa ne yapacağın söylenir.'),
      it('🌐', 'Çeviri düzeltmeleri', 'Puan tablosu başlıkları, kısaltmalar, maç kartı ve şut tipleri tüm dillerde düzeltildi.'),
    ].join('');
    const v27 = [
      it('📱', 'Yeni ana ekran ve menüler', 'Merkez, Lig, Kadro ve Profil tek ekrana sığar. Haftanın 3 hakkı kutularda, hocanın önerisi tek dokunuşta. Bölümler alttan açılan panellerde.'),
      it('🌍', 'Kıta şampiyonaları', 'Asya ve Afrika Uluslar Kupası, Güney Amerika, Kuzey ve Orta Amerika Şampiyonası ve Okyanusya Uluslar Kupası. Ülkenin kıtasına göre oynarsın.'),
      it('🎟️', 'Eleme grupları', 'Dünya Şampiyonası ve kıta şampiyonalarından önceki yıl 4 takımlı eleme grubu. İlk 2 bilet alır; grubu Lig > Milli Takım panelinde izle.'),
      it('🔧', 'Düzeltmeler', 'Milli maç haberinde kendi ülkenin bayrağı görünür.'),
    ].join('');
    const v26 = [
      it('🤝', 'Menajerinle transfer görüşmesi', 'Sportif direktörle masaya otur: maaş, süre, imza parası, ilk 11 sözü ve serbest kalma maddesi. Fazla istersen masadan kalkabilir.'),
      it('🎥', 'Gol tekrarı', 'Attığın golü ağır çekimde yeniden izle. "Geç" ile atla ya da Ayarlar’dan kapat.'),
      it('⚽', 'Uzatma ve penaltı atışları', 'Kupada eşitlik uzatmayla, sonra penaltılarla bozulur. Atışını sen kullanırsın; kaleciysen kalede sen durursun.'),
      it('🎙️', 'Daha canlı maç anlatımı', 'Şutlar, kurtarışlar, fauller ve tribün. Maçı duraklat, 0.5x hızla izle; anlatımı kaydırınca maç seni bekler.'),
      it('📊', 'Maç sonu istatistikleri', 'Topla oynama, şut, isabetli şut ve gol dakikaları. Takipçinin neden arttığı ya da düştüğü maç kartında.'),
      it('👕', 'Deplasman formaları', 'Her takımın ikinci forması var; deplasmanda farklı formayla çıkarsın.'),
      it('✏️', 'Adını ve görünümünü değiştir', 'Profil’den ad, soyad, ten, saç ve sakalını ücretsiz değiştir.'),
      it('📋', 'Altyapı ve profesyonel istatistikler', 'Kariyer özetinde altyapı ve profesyonel maç, gol ve asistlerin ayrı.'),
      it('📈', 'StarDeğer telefonda', 'Piyasa değerin, dünya sıran, kadro değerleri ve söylentiler yeni bir uygulamada.'),
      it('👟', 'Avrupa Altın Ayakkabı', 'Avrupa’nın gol kralına yeni ödül. Altın Yıldız artık takım başarısını da sayıyor.'),
      it('⚖️', 'Denge', 'Takımından güçlü bir yıldız şampiyonluk yarışını değiştirir. Ezeli rakip artık kendi seviyesinde oynar.'),
    ].join('');
    const v24 = [
      it('📱', 'Yeni: Telefonun', 'Alt menüdeki Telefon: Mesajlar, Takvim, StarFeed, Banka, Menajer ve daha fazlası.'),
      it('❤️', 'Yaşam sekmesi artık telefonda', 'Hayatım, Okul, Spor Mağazası ve Alışveriş telefonda birer uygulama.'),
      it('💬', 'Olaylar mesaj olarak gelir', 'Ailen, arkadaşların ve hocan sana yazar; seçimini sohbette yaparsın. Hızlı ilerleme artık durmaz.'),
      it('📅', 'Takvim ve StarFeed akışı', 'Maç günü ve saati takvimde. StarFeed’de kulübün, takım arkadaşların ve ligden paylaşımlar.'),
      it('👶', 'Kariyerde çocuklar', 'Evlendikten sonra çocukların olabilir; yaşlarına göre onlarla vakit geçir.'),
      it('🎽', 'Teknik Direktör', 'Dizilişte sürükle-bırak, oyuncu tarzları ve gelişim planları.'),
    ].join('');
    const v22 = [
      it('🎯', 'Yeni vuruş tarzı: Dokunuş', 'Ayarlar’dan seç: geri çekip nişan al, sonra topun bir noktasına dokun. Yanlar falso, alt kısım aşırtma verir.'),
      it('🧒', 'Hızlı altyapı ve çocuk görünümü', 'Küçük yaşta oluştururken seç: altyapı sezonları 14 maç sürer. Altyapıda oyuncun artık çocuk gibi görünür.'),
      it('📊', 'Teknik Direktör: zorluk seviyeleri', 'Kolay, Orta ya da Zor: oluştururken veya Ayarlar’dan seç.'),
      it('🔧', 'Düzeltmeler', 'Maç ekranı ve meydan okumalarda iyileştirmeler, daha akıcı oyun.'),
    ].join('');
    const has = typeof Star !== 'undefined' && Star.has && Star.has();
    const end = () => { if (done) setTimeout(done, 300); };
    const btns = [{ t: 'Tamam', cls: 'btn-big', fn: end }];
    Game.modal(`<div class="wn"><div class="ev-tag">Güncelleme geçmişi</div>
      <h2>Yenilikler 🚀</h2>
      <div class="wn-v"><b>${WN_VER}</b><small>Bu güncelleme</small></div>
      <ul class="wn-l">${v31}</ul>
      <div class="wn-v old"><b>1.0.30</b><small>Önceki güncelleme</small></div>
      <ul class="wn-l old">${v30}</ul>
      <div class="wn-v old"><b>1.0.29</b></div>
      <ul class="wn-l old">${v29}</ul>
      <p class="wn-note ok">Diamond’a eklenenlerin hiçbiri maçta güç vermez; ücretsiz oyunda hiçbir şey değişmedi.</p>
      <p class="wn-note">Teknik Direktör modu yepyeni bir fikir ve her güncellemede gelişmeye devam edecek. Fikirlerini bekliyoruz!</p></div>`, btns, { wide: true });
    if (typeof Premium !== 'undefined') Premium.track('whatsnew_view', { ver: WN_VER, premium: has ? 1 : 0 });
  },
};
