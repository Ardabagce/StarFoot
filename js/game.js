// Oyun durumu, kariyer akışı ve arayüz

const SAVE_KEY = 'starfoot_save_v1';
// Zorluk seviyeleri: mini oyun zorluğu, antrenman kazancı, hocanın tercihleri
const DIFFS = {
  easy: { l: 'Kolay', d: 'Kaleciler ve savunma daha zayıf, nişan yardımı güçlü, antrenmanda daha hızlı gelişirsin.', lvl: -0.12, train: 1.2, coach: 3 },
  normal: { l: 'Orta', d: 'Dengeli bir kariyer deneyimi.', lvl: 0, train: 1, coach: 0 },
  hard: { l: 'Zor', d: 'Kaleciler refleksli, savunma sert, gelişim yavaş. Gerçek bir meydan okuma.', lvl: 0.1, train: 0.85, coach: -3 },
};

// Maç eforu (maç ekranında seçilir, maç içinde değişebilir): enerji tüketimi ve gelen pozisyon sayısı
const EFFORTS = {
  low: { l: 'Az', d: 'Enerjini sonraki maça saklarsın, daha az pozisyon gelir.', drain: 0.6, mom: -2 },
  mid: { l: 'Orta', d: 'Standart enerji, normal sayıda pozisyon.', drain: 1, mom: 0 },
  high: { l: 'Çok', d: 'Daha çok pozisyon gelir ama çok yorulursun, sonraki maça az enerjiyle çıkarsın.', drain: 1.45, mom: 2 },
};

const Game = {
  state: null,
  tab: 'home',

  effortKey() { const s = Game.state; return (s && EFFORTS[s.effort]) ? s.effort : 'mid'; },
  effort() { return EFFORTS[Game.effortKey()]; },

  // ---------- Kaydet / Yükle (5 kariyer slotu) ----------
  slot: 0,
  key(i) { return 'starfoot_slot_' + i; },
  // kayıt yeri sayısı: herkese 5, Premium+'ta 10 (yedekleme ve taşıma her zaman 10 yere bakar)
  SLOTS: 10,
  slotCount() { return typeof Plus !== 'undefined' && Plus.has() ? 10 : 5; },
  allSlots() { return [...Array(Game.SLOTS).keys()]; },
  // Kadrolar sütun biçiminde saklanır (anahtar adları tekrar etmez): kayıt boyutu ~%35 küçülür
  packRoster(k, v) {
    if (k !== 'roster' || !Array.isArray(v) || !v.length || typeof v[0] !== 'object') return v;
    const keys = [];
    v.forEach((o) => Object.keys(o).forEach((x) => { if (!keys.includes(x)) keys.push(x); }));
    return { _k: keys, _v: v.map((o) => keys.map((x) => (o[x] === undefined ? null : o[x]))) };
  },
  unpackRoster(k, v) {
    if (k !== 'roster' || !v || !v._k) return v;
    return v._v.map((row) => { const o = {}; v._k.forEach((x, i) => { if (row[i] !== null) o[x] = row[i]; }); return o; });
  },
  save() {
    try {
      // eksik/geçici durum (ör. Teknik Direktör şut sahnesi) asla kariyer kaydının üstüne yazılmaz
      if (!Game.state || Game.state._tmp || !Game.state.season || !Game.state.world || !Game.state.player) return;
      if (Game.state && (Game.state.nf || 0) < 3) Game.state.nf = 3;
      Store.write(Game.key(Game.slot), JSON.stringify(Game.state, Game.packRoster));
      // ana menü için küçük özet (büyük kaydı açmadan listelenir)
      const s = Game.state, p = s && s.player, c = s && s.world && s.world.clubs && s.world.clubs[s.clubId];
      if (p) Store.put(Game.sumKey(Game.slot), JSON.stringify({ n: p.name + ' ' + p.surname, a: p.age, c: c ? c.name : '', y: s.season ? s.season.year : '', nf: 3 }));
    } catch (e) { /* depolama yok */ }
  },
  sumKey(i) { return 'starfoot_sum_' + i; },
  // slot özeti: { n: ad soyad, a: yaş, c: kulüp, y: yıl } ya da null
  summary(i) {
    try { const j = localStorage.getItem(Game.sumKey(i)); if (j && localStorage.getItem(Game.key(i))) { const o = JSON.parse(j); return o.nf >= 3 || typeof NameFix === 'undefined' ? o : JSON.parse(NameFix.text(j)); } } catch (e) { /* yok */ }
    const d = Game.load(i);
    if (!d || !d.player) return null;
    const c = d.world && d.world.clubs ? d.world.clubs[d.clubId] : null;
    const o = { n: d.player.name + ' ' + d.player.surname, a: d.player.age, c: c ? c.name : '', y: d.season ? d.season.year : '', nf: 3 };
    Store.put(Game.sumKey(i), JSON.stringify(o));
    return o;
  },
  load(i = Game.slot) {
    try {
      let raw = Store.read(Game.key(i));
      // oyundan çıkarılan isimler eski kayıtlarda da görünmesin
      if (raw && raw.includes('Hakan \u015e\u00fck\u00fcrl\u00fc')) raw = raw.split('Hakan \u015e\u00fck\u00fcrl\u00fc').join('Haluk Sar\u0131kaya');
      if (raw && raw.includes('\u0041rif Erdemli')) raw = raw.split('\u0041rif Erdemli').join('Kaan Sezerli');
      raw = U.renameOld(raw);
      if (!raw) return null;
      let d;
      // 1.0.12: gerçek kişilere benzeyen isimler kurgusal karşılıklarıyla değişti; eski kayıtlar bir kez taşınır
      // (kayıt tek sefer çözümlenir ve taşınan hali hemen geri yazılır: sonraki açılışlar hızlı)
      if (!raw.includes('"nf":3') && typeof NameFix !== 'undefined') {
        let own = '';
        if (!raw.includes('"lpath":{')) {
          const at = raw.indexOf('"player":{'), seg = at >= 0 ? raw.slice(at, at + 4000) : '';
          const mn = /"name":"([^"]*)"/.exec(seg), ms = /"surname":"([^"]*)"/.exec(seg);
          own = mn && ms ? `${mn[1]} ${ms[1]}`.trim() : '';
        }
        d = JSON.parse(Edit.applyEdits(NameFix.text(raw, own), own), Game.unpackRoster);
        const cl = d && d.world && d.world.clubs;
        if (cl) CLUB_LIST.forEach(([id, n, sh]) => { if (cl[id] && cl[id].name === n) cl[id].short = sh; });
        if (d) {
          Edit.fixPosts(d); d.nf = 3;
          try { Store.write(Game.key(i), JSON.stringify(d, Game.packRoster)); localStorage.removeItem(Game.sumKey(i)); } catch (e) { /* yok */ }
        }
      } else d = JSON.parse(raw, Game.unpackRoster);
      if (d && d.lpath && typeof LPath !== 'undefined') LPath.syncName(d);
      return d;
    } catch (e) { return null; }
  },
  wipe(i = Game.slot) { Store.remove(Game.key(i)); try { localStorage.removeItem(Game.sumKey(i)); } catch (e) { /* yok */ } },
  // Eski tek kayıtlı sürümden geçiş
  migrate() {
    try {
      const old = localStorage.getItem(SAVE_KEY);
      if (old && !localStorage.getItem(Game.key(0))) localStorage.setItem(Game.key(0), old);
      if (old) localStorage.removeItem(SAVE_KEY);
    } catch (e) { /* yok */ }
  },

  // ---------- Yardımcılar ----------
  rounds() { const lg = Game.league(); return lg ? lg.fixtures.length : 38; },
  // Milli maç araları (sezon uzunluğuna göre)
  intlWeeks() { const n = Game.rounds(); return [Math.round(n * 0.22), Math.round(n * 0.45), Math.round(n * 0.75)]; },
  get p() { return Game.state ? Game.state.player : null; },
  club(id) { return Game.state.world.clubs[id || Game.state.clubId]; },
  isYouth() { return Game.state.contract.type === 'youth'; },
  inStreet() { return !!(Game.state.street && !Game.state.street.done); },
  league() { return Game.isYouth() ? Game.state.youth : Game.state.world.leagues[Game.club().league]; },
  leagueName() {
    if (Game.inStreet()) return 'Mahalle Maçları';
    if (Game.isYouth()) return `${LEAGUES.find((l) => l.id === Game.state.youth.leagueId).name} ${Game.state.youth.group}`;
    return LEAGUES.find((l) => l.id === Game.club().league).name;
  },
  teamName(id) {
    const c = Game.club(id);
    if (Game.inStreet()) return c.name;
    return Game.isYouth() ? `${c.name} ${Game.state.youth.group}` : c.name;
  },
  teamRating(id) { return Game.isYouth() && !Game.inStreet() ? Game.state.youth.strength[id] : Game.state.world.clubs[id].rating; },
  teamRoster(id) { return Game.isYouth() && !Game.inStreet() ? Game.state.youth.rosters[id] : Game.state.world.clubs[id].roster; },
  // Döneme göre milli takım (güç ve varlık yıla bağlı)
  nat(code) {
    const n = NATIONS.find((x) => x.code === code) || (typeof WC_NATIONS !== 'undefined' ? WC_NATIONS.find((x) => x.code === code) : null) || NAT_EXTRA.find((x) => x.code === code);
    if (!n) return null;
    const year = Game.state ? Game.state.season.year : 2026;
    const era = NAT_ERA[code];
    const dec = Math.min(2020, Math.floor(year / 10) * 10);
    return Object.assign({}, n, { rating: era && era[dec] != null ? era[dec] : n.rating });
  },
  nations() {
    const year = Game.state.season.year;
    return Game.allNations().filter((n) => !NAT_FROM[n.code] || year >= NAT_FROM[n.code]).map((n) => Game.nat(n.code));
  },
  // ana listedeki ülkeler + FIFA sıralamasından eklenenler (wc.js)
  allNations() { return typeof WC_NATIONS !== 'undefined' ? NATIONS.concat(WC_NATIONS) : NATIONS;
  },
  nation() { return Game.nat(Game.p.nation) || Game.nat('TUR'); },
  // O dönemin milli yıldızları
  natStars(code) {
    const me = Game.state.player ? Player.fullName(Game.state.player) : '';
    const act = Legends.active(Game.state.world, code).sort((a, b) => b.r - a.r).slice(0, 5).map((x) => x.n).filter((x) => x !== me);
    if (act.length >= 2) return act;
    const n = NATIONS.find((x) => x.code === code) || (typeof WC_NATIONS !== 'undefined' ? WC_NATIONS.find((x) => x.code === code) : null) || NAT_EXTRA.find((x) => x.code === code);
    return act.concat(Game.state.season.year >= 2022 && n ? n.stars.filter((x) => !act.includes(x) && x !== me) : []).slice(0, 5);
  },
  facility() { return (0.9 + 0.35 * U.clamp((Game.club().rating - 48) / 40, 0, 1)) * Game.diff().train; },
  diff() { return DIFFS[(Game.state && Game.state.difficulty) || 'normal']; },
  weeklyIncome() {
    const c = Game.state.contract;
    return c.type === 'youth' ? 100 + (Game.p.age - 8) * 40 : c.wage;
  },
  // Piyasa değeri: güç ve yaşa göre (genç ve iyi oyuncu çok pahalı)
  marketValue(p, ovr) {
    const o = ovr != null ? ovr : Player.overall(p, true);
    const af = p.age <= 21 ? 1.4 : p.age <= 24 ? 1.2 : p.age <= 28 ? 1 : p.age <= 30 ? 0.7 : p.age <= 32 ? 0.45 : 0.25;
    const fame = 1 + U.clamp(p.fame || 0, 0, 100) / 200;
    return Math.round((900000 * Math.exp((o - 65) / 6.5) * af * fame) / 50000) * 50000;
  },

  wageFor(rating, ovr) {
    return Math.round((1500 * Math.pow(1.13, rating - 45) * Math.pow(U.clamp(ovr / rating, 0.6, 1.3), 2)) / 100) * 100;
  },
  nextFixture() {
    if (Game.inStreet()) return null;
    const lg = Game.league();
    const fx = lg.fixtures[Game.state.season.round];
    if (!fx) return null;
    const f = fx.find(([h, a]) => h === Game.state.clubId || a === Game.state.clubId);
    return f ? { home: f[0], away: f[1] } : null;
  },
  news(txt, type = '', extra) {
    const s = Game.state;
    s.news.unshift(Object.assign({ t: txt, type, w: `${s.season.year} H${s.season.round + 1}` }, extra || {}));
    s.news = s.news.slice(0, 40);
  },
  toast(msg, type = '') {
    Notifs.push(msg, type);
    const box = document.getElementById('toasts');
    const d = U.el(`<div class="toast ${type}">${U.plain(msg)}</div>`);
    box.appendChild(d);
    while (box.children.length > 4) box.firstChild.remove();
    setTimeout(() => d.classList.add('out'), 2600);
    setTimeout(() => d.remove(), 3100);
  },
  show(id) {
    ['title', 'create', 'hub', 'end', 'coach'].forEach((s) => { const e = document.getElementById(s); if (e) e.classList.toggle('hidden', s !== id); });
  },

  // tam ekran yükleniyor göstergesi
  busy(on) {
    let el = document.getElementById('busy');
    if (on) {
      if (!el) { el = document.createElement('div'); el.id = 'busy'; el.innerHTML = '<div class="busy-c"><i class="busy-s"></i><b>Yükleniyor…</b></div>'; document.body.appendChild(el); }
      el.classList.add('on');
    } else if (el) el.classList.remove('on');
  },

  // ---------- Başlangıç ----------
  init() {
    Game.migrate();
    Game.state = null;
    document.body.classList.remove('wc-mode');
    const box = document.getElementById('slots');
    // eski düz kayıtları arka planda sıkıştır (iPhone'da depolama sınırı)
    Store.migrate([...Game.allSlots(), 'wc', 'lp', 'legends'].map((x) => Game.key(x)));
    // Premium+ yoksa 6-10. slotlar kilitli tek satır; içinde kayıt olan slot her zaman görünür
    const nOpen = Game.slotCount();
    const lockRow = nOpen < Game.SLOTS && typeof Plus !== 'undefined' && Plus.on()
      ? `<button class="slot slot-lock" data-plus-slots><span class="sl-n">${Icon('star')}</span><div class="sl-t"><b>+5 kariyer slotu</b><small>Premium+ ile 10 kariyeri aynı anda sürdür</small></div><span class="sl-lk">Premium+</span></button>` : '';
    box.innerHTML = Game.allSlots().filter((i) => i < nOpen || Game.summary(i)).map((i) => {
      const d = Game.summary(i);
      // kayıt var ama açılamıyorsa boş slot gibi gösterme (üzerine yeni kariyer yazılıp kaybolmasın)
      let has = false;
      if (!d) try { has = !!localStorage.getItem(Game.key(i)); } catch (e) { /* yok */ }
      if (!d && has) return `<div class="slot"><span class="sl-n">${i + 1}</span><div class="sl-t"><b>⚠️ Kayıt açılamadı</b><small>Uygulamayı kapatıp yeniden aç. Sorun sürerse bize yaz.</small></div><button class="btn btn-ghost sl-del" data-del="${i}" aria-label="Kariyeri sil">${Icon('trash')}</button></div>`;
      if (!d) return `<div class="slot empty"><span class="sl-n">${i + 1}</span><div class="sl-t"><b>Boş slot</b><small>Yeni bir kariyere başla</small></div><button class="btn" data-new="${i}">Yeni Kariyer</button></div>`;
      return `<div class="slot"><span class="sl-n">${i + 1}</span><div class="sl-t"><b>${U.esc(d.n)}</b><small>${d.a} yaş · ${U.esc(d.c)} · ${d.y}</small></div>
        <button class="btn btn-play" data-cont="${i}">Devam</button><button class="btn btn-ghost sl-del" data-del="${i}" aria-label="Kariyeri sil">${Icon('trash')}</button></div>`;
    }).join('') + lockRow;
    U.$$('[data-plus-slots]', box).forEach((b) => (b.onclick = () => Plus.pitch('10 kariyer slotu', 'slots')));
    U.$$('[data-new]', box).forEach((b) => (b.onclick = () => { Game.slot = +b.dataset.new; Create.heir = null; Create.open(); }));
    const tx = document.getElementById('title-x');
    if (tx && typeof Legacy !== 'undefined') {
      const nb = Object.keys(Scenario.badges()).length;
      const pk = typeof Packs !== 'undefined';
      tx.innerHTML = (pk ? `<div class="t-packs"><button class="btn t-pack wc" id="t-wc">${Icon('star')}<span><b>Dünya Şampiyonası Rüyası</b><small>${Plus.active ? 'Premium+ ile dahil' : Packs.owns('wc') ? 'Yeni mod' : 'Yeni mod · kilitli'}</small></span></button><button class="btn t-pack lp" id="t-lp">${Icon('fire')}<span><b>Efsanelerin İzinde</b><small>${Plus.active ? 'Premium+ ile dahil' : Packs.owns('legends') ? 'Yeni mod' : 'Yeni mod · kilitli'}</small></span></button>${typeof Coach !== 'undefined' && Coach.enabled() ? `<button class="btn t-pack cm" id="t-cm">${Icon('whistle')}<span><b>Teknik Direktör</b><small>${Coach.tileSub ? Coach.tileSub() : Packs.owns('coach') ? 'Yeni mod' : 'Yeni mod · kilitli'}</small></span></button>` : ''}${typeof Diamond !== 'undefined' && Diamond.enabled() ? `<button class="btn t-pack dia" id="t-dia">${Diamond.gem(26)}<span><b lang="en">StarFoot Diamond</b><small>${Diamond.active ? (Diamond.founder && Diamond.founder() ? 'Kurucu Destekçi' : 'Her şey açık') : 'Her şey dahil'}</small></span></button>` : ''}</div>` : '') + `<button class="btn btn-ghost" id="t-tut">${Icon('whistle')} Nasıl Oynanır</button><button class="btn btn-ghost" id="t-edit">${Icon('pen')} Editör</button><button class="btn btn-ghost" id="t-scn">🎯 Senaryolar${nb ? ` <em>${nb}/${SCEN.length}</em>` : ''}</button><button class="btn btn-ghost" id="t-hof">🏛️ Efsaneler Salonu${Legacy.list().length ? ` <em>${Legacy.list().length}</em>` : ''}</button>`;
      UI.strip(tx);
      document.getElementById('t-scn').onclick = () => Scenario.menu();
      if (pk) { document.getElementById('t-wc').onclick = () => WC.menu(); document.getElementById('t-lp').onclick = () => LPath.menu(); const tc = document.getElementById('t-cm'); if (tc) tc.onclick = () => Coach.menu(); const td = document.getElementById('t-dia'); if (td) td.onclick = () => Diamond.pitch('title'); }
      document.getElementById('t-tut').onclick = () => Tutorial.open();
      const te = document.getElementById('t-edit'); if (te) te.onclick = () => (typeof Edit !== 'undefined' ? Edit.open() : null);
      document.getElementById('t-hof').onclick = () => Legacy.show();
    }
    // güncelleme duyurusu: oyun açılınca ana ekranda bir kez
    // (yalnız kayıtlı kariyeri olanlara; yeni oyuncu duyuruyu görmez)
    setTimeout(() => { const t = document.getElementById('title'); if (!Game.state && t && !t.classList.contains('hidden') && typeof WhatsNew !== 'undefined' && Game.allSlots().some((i) => Game.summary(i))) WhatsNew.check(); }, 700);
    U.$$('[data-cont]', box).forEach((b) => (b.onclick = () => {
      Game.slot = +b.dataset.cont;
      // büyük kayıt açılırken ekran donmuş gibi görünmesin: önce yükleniyor ekranı, sonra kayıt
      Game.busy(true);
      setTimeout(() => { try { Game.state = Game.load(); Game.enterHub(); } finally { Game.busy(false); } }, 40);
    }));
    U.$$('[data-del]', box).forEach((b) => (b.onclick = () => {
      const i = +b.dataset.del;
      const d = Game.summary(i) || { n: '' };
      Game.modal(`<h3>Kariyer silinsin mi?</h3><p><b>${U.esc(d.n)}</b> kariyeri kalıcı olarak silinecek. Bu işlem geri alınamaz.</p>`, [
        { t: 'Vazgeç', cls: 'btn-ghost' },
        { t: 'Sil', cls: 'btn-danger', fn: () => { Game.wipe(i); Game.init(); } },
      ]);
    }));
    // dil menüsü: tek düğme, dokununca diller listesi
    const lb = document.getElementById('lang-btn'), lm = document.getElementById('lang-menu');
    if (lb && lm) {
      lb.querySelector('b').textContent = I18N.lang.toUpperCase();
      lm.innerHTML = Object.entries(I18N.LANGS).map(([k, n]) => `<button data-lang="${k}" class="${k === I18N.lang ? 'on' : ''}">${n}</button>`).join('');
      lb.onclick = (e) => { e.stopPropagation(); lm.classList.toggle('hidden'); };
      U.$$('[data-lang]', lm).forEach((b) => (b.onclick = () => { lm.classList.add('hidden'); if (b.dataset.lang !== I18N.lang) I18N.set(b.dataset.lang); }));
      document.addEventListener('click', () => lm.classList.add('hidden'), { once: true });
    }
    Game.show('title');
  },

  newCareer(opts) {
    const year = opts.year || 2026;
    const world = World.create(year);
    const player = Player.create(opts);
    // Kimse kulübünü seçmez: 8-12 yaş mahalle maçıyla, 13+ yaş seçmelerle scoutların gözüne girer
    const street = true;
    const trials = player.age >= 13;
    const exp = Math.round(expectedAtAge(player.age));
    world.clubs.STREET = { id: 'STREET', name: trials ? 'Seçme Kampı' : 'Bizim Sokak', short: trials ? 'SEÇ' : 'SOK', league: 'NONE', rating: exp, c1: trials ? '#ff7a1a' : '#e8e1d0', c2: '#2b2b2b', pool: 'TR', roster: Youth.roster({ pool: 'TR' }, exp, player.age) };
    const clubId = 'STREET';
    Game.state = {
      v: 2,
      player,
      world,
      clubId,
      contract: { type: 'youth', clubId, wage: 0, years: 0 },
      season: { year, round: 0, stats: Game.blankSeason(), intlDone: [] },
      youth: street ? null : Youth.create(world, clubId, player.age),
      street: { done: false, trials },
      startYear: year,
      difficulty: opts.difficulty || 'normal',
      fastYouth: !!opts.fastYouth,
      ap: 3,
      week: { coachTalk: false },
      trainFocus: POSITIONS[opts.position] ? Object.keys(POSITIONS[opts.position].w)[0] : 'shooting',
      news: [],
      offers: [],
      pendingIntl: null,
      pendingEvent: null,
      seasonEnd: null,
    };
    Cups.setup(Game.state);
    if (opts.heir && typeof Legacy !== 'undefined') Legacy.apply(Game.state, opts.heir);
    if (!trials) {
      Game.news(`${opts.name} ${player.age} yaşında, ${year} yılında mahallede top koşturan bir çocuk. Bugün mahalleler arası maç var ve kenarda bir scout izliyor!`, 'good');
    } else {
      Game.news(`${opts.name} ${player.age} yaşında, ${year} yılında altyapı seçmelerine katılıyor. Tribünde farklı kulüplerin scoutları not alıyor!`, 'good');
    }
    Game.save();
    Game._fresh = true;
    // ilk kariyerini açan yeni oyuncu eski güncelleme duyurusunu görmez
    try { if (!localStorage.getItem('starfoot_whatsnew') && typeof WN_VER !== 'undefined') localStorage.setItem('starfoot_whatsnew', WN_VER); } catch (e) { /* yok */ }
    Game.enterHub();
    Game.modal(`
      <h2>Hoş geldin, ${U.esc(opts.name)}!</h2>
      <p>${year} yılındayız. ${!trials
        ? `${player.age} yaşındasın ve henüz bir kulübün yok. İlk maçın <b>mahalle maçı</b>: iyi oynarsan kenardaki <b>scout</b> seni bir altyapıya götürür!`
        : `${player.age} yaşındasın ve henüz bir kulübün yok. <b>Altyapı seçmelerinde</b> 3 istasyonda kendini göstereceksin. Ne kadar iyi olursan o kadar büyük kulüpler teklif yapar!`}</p>
      <ul class="tips">
        <li>Her hafta <b>3 aksiyon hakkın</b> var: antrenman, dinlenme, takım arkadaşlarıyla vakit geçirme...</li>
        <li>Maçlarda kritik anlar gelince oyun durur: parmağını topun tersine <b>geriye çekip bırakarak</b> şut çeker (sapan gibi), arkadaşına <b>dokunarak</b> pas verirsin.</li>
        <li>Statların ne kadar yüksekse vuruşların o kadar sert ve isabetli olur.</li>
        <li>Hocayla ilişkin iyi olursa ilk 11'de oynarsın. Enerjin düşükse performansın düşer.</li>
        <li>18 yaşına geldiğinde profesyonel sözleşme imzalayıp A takıma çıkarsın.</li>
      </ul>`, [{ t: 'Başlayalım!', cls: 'btn-big' }]);
  },

  // ---------- Sokak maçı ----------
  async playStreet() {
    if (!Game.state || !Game.state.player) return; // kariyer kapalıyken (başlık ekranı, Teknik Direktör) gelen geç çağrılar
    const s = Game.state, p = s.player;
    const exp = Math.round(expectedAtAge(p.age));
    const home = s.world.clubs.STREET;
    const away = { id: 'ARK', name: 'Arka Sokak', short: 'ARK', rating: exp + U.randi(-1, 2), c1: '#2a6fdb', c2: '#ffffff', roster: Youth.roster({ pool: 'TR' }, exp, p.age) };
    const ctx = {
      home: { id: 'STREET', name: home.name, short: 'SOK', rating: home.rating, c1: home.c1, c2: home.c2, roster: home.roster },
      away, side: 'home', role: 'starter', compName: 'Mahalleler Arası Sokak Maçı · Scout izliyor', levelBase: Math.max(0, 0.03 + Game.diff().lvl), lg: 'street',
    };
    const sum = await Match.run(ctx, s);
    const r = sum.rating || 6;
    const perf = r + sum.goals * 0.3 + sum.assists * 0.2;
    Player.addEnergy(p, -15);
    Player.addMorale(p, sum.res === 'W' ? 8 : 2);
    if (sum.goals) Social.post('goal', `Mahalle maçında ${sum.goals} gol! Kenarda bir scout vardı...`, 1);
    Game.scoutOffers(perf, r);
  },

  // Performansa göre scout teklifleri (mahalle maçı ve seçmeler)
  scoutOffers(perf, r) {
    const s = Game.state, p = s.player;
    const trials = s.street.trials;
    const natLg = { TUR: 'TR', ENG: 'ENG', ESP: 'ESP', GER: 'GER', ITA: 'ITA', FRA: 'FRA', NED: 'NED', POR: 'POR', BRA: 'BRA', ARG: 'ARG', BEL: 'BEL', SCO: 'SCO', USA: 'USA', MEX: 'MEX', KSA: 'KSA', JPN: 'JPN', AUT: 'AUT', SUI: 'SUI', GRE: 'GRE', DEN: 'DEN', CRO: 'CRO', CZE: 'CZE', POL: 'POL', UKR: 'UKR', CHN: 'CHN', IND: 'INL' }[p.nation] || 'TR';
    const clubs = Object.values(s.world.clubs).filter((c) => c.league !== 'NONE' && c.league.startsWith(natLg));
    const sorted = clubs.sort((a, b) => b.rating - a.rating);
    const who = trials ? 'Scoutlar' : 'Scout';
    let pool, n, msg;
    if (perf >= 8.2) { pool = sorted.slice(0, 5); n = 3; msg = trials ? 'Seçmelerin yıldızı sendin! Büyük kulüplerin scoutları seni almak için sıraya girdi.' : 'Muhteşem oynadın! Scout hemen telefona sarıldı; büyük kulüplerin altyapıları seni istiyor.'; }
    else if (perf >= 7.2) { pool = sorted.slice(3, 14); n = 3; msg = `${who} performansından çok etkilendi. Birkaç kulübün altyapısı seni istiyor.`; }
    else if (perf >= 6.3) { pool = sorted.slice(10, 26); n = 2; msg = `Fena değildi! ${who} seni orta seviye kulüplere önerdi.`; }
    else { pool = sorted.slice(-10); n = 1; msg = `${who} pek etkilenmedi ama küçük bir kulüp sana yine de şans vermek istiyor.`; }
    const offers = U.shuffle(pool).slice(0, n).sort((a, b) => b.rating - a.rating);
    s.street.offers = offers.map((c) => c.id);
    s.street.msg = msg;
    s.street.rating = r;
    Game.save();
    Game.streetOffers();
  },

  // Seçmeler: mevkiye göre 3 istasyon, ortalama başarı teklifleri belirler
  async playTrials() {
    if (!Game.state || !Game.state.player) return; // kariyer kapalıyken (başlık ekranı, Teknik Direktör) gelen geç çağrılar
    const s = Game.state, p = s.player;
    const stations = { FW: ['shooting', 'pace', 'dribbling'], MF: ['passing', 'technique', 'dribbling'], DF: ['defending', 'physical', 'heading'], GK: ['pace', 'physical', 'heading'] }[p.position] || ['shooting', 'passing', 'pace'];
    const res = [];
    for (let i = 0; i < stations.length; i++) {
      const r = await Drill.run(stations[i], { tag: `SEÇME ${i + 1}/3` });
      res.push(r.q);
    }
    const q = res.reduce((a, b) => a + b, 0) / res.length;
    const rel = (Player.overall(p) - expectedAtAge(p.age)) / 8;
    const r = U.clamp(5.4 + q * 3.4 + rel, 4.5, 9.8);
    Player.addEnergy(p, -12);
    Player.addMorale(p, q > 0.6 ? 8 : 2);
    Game.scoutOffers(r, r);
  },

  streetOffers() {
    const s = Game.state;
    const st = s.street;
    const m = Game.modal(`
      <div class="ev-tag">${st.trials ? 'Seçme raporu' : 'Scout raporu'}</div>
      <h2>${st.trials ? 'Seçmeler bitti · Puanın' : 'Maç bitti · Reytingin'} ${st.rating.toFixed(1)}</h2>
      <p>${st.msg}</p>
      <div class="offers">${st.offers.map((id, i) => {
        const c = s.world.clubs[id];
        return `<div class="offer">${UI.shirt(c, 'big')}<div class="of-info"><b>${U.esc(c.name)}</b><small>${U.esc(LEAGUES.find((l) => l.id === c.league).name)} · Akademi ${'★'.repeat(Math.round(U.clamp((c.rating - 45) / 9, 1, 5)))}</small></div><button class="btn" data-street="${i}">Altyapıya Katıl</button></div>`;
      }).join('')}</div>`, [], { wide: true });
    U.$$('[data-street]', m).forEach((b) => (b.onclick = () => {
      const id = st.offers[+b.dataset.street];
      m.classList.add('hidden'); m.innerHTML = '';
      s.street.done = true;
      s.clubId = id;
      s.contract = { type: 'youth', clubId: id, wage: 0, years: 0 };
      delete s.world.clubs.STREET;
      s.youth = Youth.create(s.world, id, s.player.age);
      Cups.setupYouth(s);
      Game.news(st.trials ? `${s.player.name}, seçmelerdeki performansıyla ${Game.club().name} altyapısına katıldı! ${s.youth.group} takımında sezon başlıyor.` : `${s.player.name}, scout sayesinde ${Game.club().name} altyapısına katıldı! ${s.youth.group} takımında sezon başlıyor.`, 'good');
      Social.post('transfer', `Artık ${Game.club().name} altyapısındayım! Hayalim gerçek oluyor.`, 1.5);
      Game.save();
      Game.tab = 'home';
      Game.render();
    }));
  },

  blankSeason() { return { apps: 0, goals: 0, assists: 0, ratingSum: 0, motm: 0, minutes: 0 }; },

  enterHub() {
    const st = Game.state;
    if (st && st.world && World.ensureLeagues(st.world, st.season.year, st.season.round)) Game.save();
    Game.show('hub');
    Game.tab = 'home';
    Game.render();
    Game.checkPending();
    // yeni kariyerde hoş geldin penceresiyle çakışmasın; günlük ödül sonraki girişte
    const daily = () => { if (typeof Daily !== 'undefined' && Game.state && !document.getElementById('hub').classList.contains('hidden')) Daily.check(); };
    // güncelleme duyurusu önce (bir kez), günlük ödül kapanınca
    // App Store etkinliğinden gelindiyse önce o ekran; duyuru ve günlük ödül sonraki girişte
    if (typeof DeepLink !== 'undefined' && DeepLink.pending) { setTimeout(DeepLink.run, 450); return; }
    if (!Game._fresh) setTimeout(() => { if (!(typeof WhatsNew !== 'undefined' && Game.state && WhatsNew.check(daily))) daily(); }, 450);
    Game._fresh = false;
  },

  checkPending() {
    const s = Game.state;
    if (s.seasonEnd) return SeasonEnd.show();
    if (s.pendingSchool && typeof School !== 'undefined') return School.show();
    if (s.pendingFriend && typeof Friends !== 'undefined') return Friends.show();
    if (s.pendingLX && typeof LifeX !== 'undefined') return LifeX.show();
    if (s.pendingEvent) return Events.show();
    if (s.pendingLoot) return Loot.show();
    if (s.pendingGift) return Gift.show();
  },

  // ---------- Haftalık aksiyonlar ----------
  act(kind) {
    const s = Game.state, p = s.player;
    if (s.ap <= 0) return Game.toast('Bu hafta için aksiyon hakkın kalmadı. Maça çık!', 'bad');
    const injured = p.injuryWeeks > 0;
    const focus = s.trainFocus;
    const lbl = STATS.find((x) => x.k === focus).l;
    const fmt = (g) => `+${g.toFixed(2)} ${lbl}`;
    switch (kind) {
      case 'train': {
        if (injured) return Game.toast('Sakatken antrenman yapamazsın.', 'bad');
        if (p.energy < 12) return Game.toast('Antrenman için enerjin yetersiz.', 'bad');
        Player.addEnergy(p, -12);
        return Game.trainSession(1, 'Antrenman');
      }
      case 'intense': {
        if (injured) return Game.toast('Sakatken antrenman yapamazsın.', 'bad');
        if (p.energy < 24) return Game.toast('Yoğun antrenman için enerjin yetersiz.', 'bad');
        Player.addEnergy(p, -24);
        return Game.trainSession(1.8, 'Yoğun antrenman', () => {
          if (U.chance(Player.injuryChance(p, 0.035))) Game.injure(U.randi(1, 3), 'yoğun antrenmanda');
        });
      }
      case 'coach': {
        if (injured) return Game.toast('Sakatken antrenman yapamazsın.', 'bad');
        const cost = Game.coachCost();
        if (p.money < cost) return Game.toast(`Özel hoca için ${U.money(cost)} gerekiyor.`, 'bad');
        if (p.energy < 14) return Game.toast('Enerjin yetersiz.', 'bad');
        p.money -= cost;
        Player.addEnergy(p, -14);
        return Game.trainSession(2.3, 'Özel hoca');
      }
      case 'rest': {
        Player.addEnergy(p, 20);
        Player.addMorale(p, 2);
        Game.toast('😴 Dinlendin: Enerji +20', 'good');
        break;
      }
      case 'team': {
        const cost = Game.isYouth() ? 50 : Math.round(Game.weeklyIncome() * 0.02);
        if (p.money < cost) return Game.toast('Yeterli paran yok.', 'bad');
        p.money -= cost;
        Player.addEnergy(p, -5);
        Player.addRel(p, 'team', U.randi(3, 6));
        Player.addMorale(p, 3);
        Game.toast('🍕 Takım arkadaşlarınla vakit geçirdin: Takım ilişkisi arttı', 'good');
        break;
      }
      case 'talk': {
        if (s.week.coachTalk) return Game.toast('Bu hafta hocayla zaten konuştun.', 'bad');
        s.week.coachTalk = true;
        const g = p.rel.coach < 40 ? U.randi(3, 6) : U.randi(1, 4);
        Player.addRel(p, 'coach', g);
        Game.toast(`🗣️ Hocayla konuştun: Hoca ilişkisi +${g}`, 'good');
        break;
      }
      case 'fans': {
        Player.addEnergy(p, -3);
        Player.addRel(p, 'fans', U.randi(2, 4));
        Player.addFame(p, Game.isYouth() ? 0.15 : 0.4);
        const cap = U.pick(['Antrenman sonrası mutluluk.', 'Bugün de çalıştık. Hedef büyük!', 'Yeni kramponlarla ilk gün.', 'Hafta sonu maçı için hazırız.', 'Sabah koşusu tamam.', 'Taraftarımıza selam olsun!']);
        // paylaşım türü: günlük kare, takım arkadaşları, hoca ya da aile fotoğrafı
        const pick = Game.inStreet() ? 'daily' : U.weighted(['daily', 'team', 'coach', 'family'], (k) => ({ daily: 5, team: 2, coach: 1, family: 1.5 })[k]);
        if (pick === 'team') Social.post('team', U.pick(['Bu ailenin parçası olmak güzel.', 'Antrenman sonrası takım arkadaşlarımla.', 'Birlikte daha güçlüyüz!', 'Soyunma odasından selamlar.', 'Bu kadroyla her şey mümkün.']), 1.2);
        else if (pick === 'coach') Social.post('coach', U.pick(['Hocamla bugünkü antrenman sonrası. Çok şey öğreniyorum.', 'Hocama güveni için teşekkürler.', 'Taktik toplantısından sonra hocamla.', 'Bu sezon hocamla büyük işler yapacağız.']), 1.15);
        else if (pick === 'family') Social.post('family', U.pick(['Ailemle güzel bir gün.', 'En büyük destekçilerim.', 'Annemin yemekleri gibisi yok!', 'Her şeyimi onlara borçluyum.']), 1.2);
        else Social.post('daily', cap, 1);
        Game.toast('Sosyal medyada paylaşım yaptın: takipçilerin arttı', 'good');
        break;
      }
    }
    s.ap--;
    Game.save();
    Game.render();
  },

  // Antrenman: açıksa odak statına uygun mini oyun oynanır, başarı gelişimi belirler
  async trainSession(intensity, label, after) {
    if (!Game.state || !Game.state.player) return; // kariyer kapalıyken (başlık ekranı, Teknik Direktör) gelen geç çağrılar
    const s = Game.state, p = s.player, focus = s.trainFocus;
    if (Game._training) return;
    Game._training = true;
    s.ap--;
    Game.save();
    let mult = 1, note = '';
    try {
      if (s.drills !== false) {
        const r = await Drill.run(focus);
        mult = Drill.mult(r.q);
        note = r.auto ? '' : ` · ${Drill.grade(r.q)}`;
      }
    } catch (e) {
      console.error(e);
      Drill.close();
    } finally {
      Game._training = false;
    }
    const g = Player.train(p, focus, intensity * mult, Game.facility());
    Game.toast(`${label}: +${g.toFixed(2)} ${STATS.find((x) => x.k === focus).l}${note}`, 'good');
    if (after) after();
    Game.save();
    Game.render();
  },

  estGain(intensity) {
    const p = Game.p;
    const val = p.stats[Game.state.trainFocus];
    return Player.TRAIN_K * intensity * Player.ageMult(p.age) * Player.growthFactor(p, val) * (0.75 + 0.5 * (p.morale / 100)) * Game.facility() * Player.trainMult(p) * Player.fastK(p);
  },

  coachCost() { return Game.isYouth() ? 300 + (Game.p.age - 8) * 50 : Math.max(2000, Math.round(Game.weeklyIncome() * 0.25)); },

  injure(weeks, where) {
    const p = Game.p;
    p.injuryWeeks = Math.max(p.injuryWeeks, weeks);
    p.injAdUsed = false;
    Player.addMorale(p, -6);
    Game.news(`🤕 ${where} sakatlandın. ${weeks} hafta sahalardan uzak kalacaksın.`, 'bad');
    Game.toast(`🤕 Sakatlandın! (${weeks} hafta)`, 'bad');
    // İpucu: mağazadaki fizyoterapi seansı sakatlığı kısaltır
    setTimeout(() => Game.toast('Fizyoterapi Seansı sakatlığı 2 hafta kısaltır. Telefonundaki Spor Mağazası\'ndan stok alıp Haftalık Plan\'daki çantandan kullanabilirsin.', 'info'), 900);
  },

  // ---------- Maç ----------
  // Mini oyun zorluğu: yaş grubu ve lig seviyesiyle artar
  levelBase(intl) {
    return Math.max(0.02, Game.levelBaseRaw(intl) + Game.diff().lvl);
  },

  levelBaseRaw(intl) {
    if (intl) return 0.55;
    if (Game.inStreet() || (Game.isYouth() && !Game.state.youth)) return 0.06;
    if (Game.isYouth()) return { U10: 0.08, U12: 0.15, U14: 0.22, U16: 0.29, U19: 0.35 }[Game.state.youth.group] || 0.3;
    const lg = Game.club().league;
    return LEAGUE_DIFF[lg] != null ? LEAGUE_DIFF[lg] : 0.52;
  },

  // Ünlü ve takım seviyesine yakın bir oyuncu, yeni kulübünde de rotasyona girmez: doğrudan ilk 11.
  isStar(ovr, teamR) {
    const p = Game.p;
    return !Game.isYouth() && p.fame >= 40 && ovr >= teamR - 5 && p.energy >= 35 && p.rel.coach >= 25;
  },

  roleFor(ovr, teamR, youth, preview = false) {
    const p = Game.p;
    const margin = ovr - teamR + (p.rel.coach - 50) / 8 + (p.energy < 35 ? -3 : 0) + Game.diff().coach;
    if (youth) return margin >= -6 ? 'starter' : 'bench';
    if (margin >= -3 || Game.isStar(ovr, teamR)) return 'starter';
    if (margin >= -12) return 'bench';
    return !preview && U.chance(0.3) ? 'bench' : 'out';
  },

  async playNext() {
    if (!Game.state || !Game.state.player) return; // kariyer kapalıyken (başlık ekranı, Teknik Direktör) gelen geç çağrılar
    const s = Game.state, p = s.player;
    if (typeof Tutorial !== 'undefined' && Tutorial.shouldOffer()) await Tutorial.offer();
    if (typeof Undo !== 'undefined') Undo.take();
    if (Game.inStreet()) return s.street.offers ? Game.streetOffers() : s.street.trials ? Game.playTrials() : Game.playStreet();
    if (s.pendingCup) return Cups.playMine(s);
    if (s.pendingIntl) return Game.playIntl();
    const fx = Game.nextFixture();
    if (!fx) return Game.endSeason();
    const youth = Game.isYouth();
    const mk = (id) => {
      const c = s.world.clubs[id];
      return { id, name: Game.teamName(id), short: c.short, rating: Game.teamRating(id), c1: c.c1, c2: c.c2, roster: Game.teamRoster(id) };
    };
    const ctx = {
      home: mk(fx.home), away: mk(fx.away),
      side: fx.home === s.clubId ? 'home' : 'away',
      compName: `${Game.leagueName()} • ${s.season.round + 1}. Hafta`,
      levelBase: Game.levelBase(false),
      captain: Captain.is(),
      lg: youth ? 'youth' : Game.club().league,
    };
    const ovr = Player.overall(p, true);
    if (p.injuryWeeks > 0 || Life.banned()) {
      ctx.role = 'out';
      Game.toast(Life.banned() ? 'Federasyon cezalı olduğun için bu maçta oynayamıyorsun.' : 'Sakat olduğun için bu maçta oynayamıyorsun.', 'bad');
    } else {
      ctx.role = Game.roleFor(ovr, Game.teamRating(s.clubId), youth);
      ctx.subChance = youth ? 0.85 : 0.6;
    }
    if (typeof Big !== 'undefined') await Big.prepare(ctx);
    const sum = await Match.run(ctx, s);
    Game.applyMatch(sum, ctx, 'league');
    if (typeof Interview !== 'undefined' && ctx.role !== 'out') await Interview.maybe(sum, ctx);
    // ligin geri kalanı
    const lg = Game.league();
    World.record(lg, fx.home, fx.away, sum.hs, sum.as);
    lg.results.push({ round: s.season.round, h: fx.home, a: fx.away, hs: sum.hs, as: sum.as });
    const ownId = s.clubId, oppId = ctx.side === 'home' ? fx.away : fx.home;
    sum.ownScorers.forEach((n) => World.addScorer(lg, n, ownId));
    sum.oppScorers.forEach((n) => World.addScorer(lg, n, oppId));
    // asistler: oyuncunun kendi asistleri + takım arkadaşlarının asistleri
    const meName = Player.fullName(s.player);
    for (let i = 0; i < (sum.assists || 0); i++) World.addAssist(lg, meName, ownId);
    const ownRoster = youth ? s.youth.rosters[ownId] : s.world.clubs[ownId].roster;
    const oppRoster = youth ? s.youth.rosters[oppId] : s.world.clubs[oppId].roster;
    sum.ownScorers.slice(sum.assists || 0).forEach((n) => { if (U.chance(0.65)) { const a = World.pickAssister(ownRoster.concat(n === meName ? [] : [{ n: meName, pos: s.player.position, r: Player.overall(s.player) }]), n); if (a) World.addAssist(lg, a.n, ownId); } });
    sum.oppScorers.forEach((n) => { if (U.chance(0.7)) { const a = World.pickAssister(oppRoster, n); if (a) World.addAssist(lg, a.n, oppId); } });
    if (youth) World.simRound(lg, s.season.round, (id) => s.youth.rosters[id], (id) => s.youth.strength[id], [fx.home, fx.away]);
    LEAGUES.forEach((l) => {
      const skip = !youth && l.id === Game.club().league ? [fx.home, fx.away] : null;
      World.simRound(s.world.leagues[l.id], s.season.round, (id) => s.world.clubs[id].roster, (id) => s.world.clubs[id].rating, skip);
    });
    s.season.round++;
    Game.advanceWeek();
  },

  async playIntl() {
    if (!Game.state || !Game.state.player) return; // kariyer kapalıyken (başlık ekranı, Teknik Direktör) gelen geç çağrılar
    const s = Game.state, p = s.player;
    const nat = Game.nation();
    const opp = s.pendingIntl;
    const oppNat = Game.nat(opp);
    const cat = Game.intlCat(), off = Game.catOffset(cat), sfx = cat ? ' ' + cat : '';
    const mkRoster = (n) => {
      const r = cat ? [] : Game.natStars(n.code).map((name, i) => ({ n: name, pos: i < 2 ? 'FW' : 'MF', r: n.rating + 3 }));
      while (r.length < 14) r.push({ n: World.genName(World.natPool(n.code)), pos: U.pick(['DF', 'MF', 'DF', 'FW']), r: n.rating - 3 - off });
      return r;
    };
    const ownRoster = mkRoster(nat).filter((x) => x.n !== Player.fullName(p));
    const home = U.chance(0.5);
    const ownT = { id: nat.code, name: nat.name + sfx, rating: nat.rating - off, c1: '#c8102e', c2: '#ffffff', roster: ownRoster };
    const oppT = { id: oppNat.code, name: oppNat.name + sfx, rating: oppNat.rating - off, c1: '#1d3c8f', c2: '#ffffff', roster: mkRoster(oppNat) };
    const ctx = {
      home: home ? ownT : oppT, away: home ? oppT : ownT, side: home ? 'home' : 'away',
      compName: `${cat ? `${cat} Milli Maç` : 'Milli Maç'} • ${nat.name} - ${oppNat.name}`,
      levelBase: Game.levelBase(true) - (cat ? 0.02 : 0), lg: 'intl', theme: 'intl', intlCat: cat,
    };
    ctx.role = p.injuryWeeks > 0 ? 'out' : Game.roleFor(Player.overall(p, true), nat.rating - off, false);
    if (ctx.role === 'out' && p.injuryWeeks === 0) ctx.role = 'bench';
    ctx.subChance = 0.7;
    const sum = await Match.run(ctx, s);
    s.pendingIntl = null;
    s.pendingIntlCat = null;
    // milli maç sonucu sıralamaya yansır (yalnız A takım)
    if (!cat) { const gf = ctx.side === 'home' ? sum.hs : sum.as, ga = ctx.side === 'home' ? sum.as : sum.hs; const d = gf > ga ? 12 : gf < ga ? -8 : 3; Nations.add(s, nat.code, d); Nations.add(s, oppNat.code, -d); }
    Game.applyMatch(sum, ctx, 'intl');
    Game.advanceWeek(true);
  },

  applyMatch(sum, ctx, comp) {
    const s = Game.state, p = s.player;
    const youth = Game.isYouth() && comp !== 'intl';
    const lg = LEAGUES.find((l) => l.id === Game.club().league);
    const fameMult = (comp === 'intl' ? (ctx.intlCat ? 0.6 : 2) : youth ? 0.15 : comp === 'cup' ? lg.fame * 1.6 : lg.fame) * (ctx.derby || ctx.final ? 1.5 : 1);
    const oppName = ctx.side === 'home' ? ctx.away.name : ctx.home.name;
    const resTxt = { W: 'kazandı', D: 'berabere kaldı', L: 'kaybetti' }[sum.res];
    const teamTxt = comp === 'intl' ? Game.nation().name + (ctx.intlCat ? ' ' + ctx.intlCat : '') : Game.teamName();

    // maç sonrası rapor için önceki değerler
    const so0 = Social.ensure(p);
    const before = { coach: p.rel.coach, team: p.rel.team, fans: p.rel.fans, fol: so0.followers, fame: p.fame, morale: p.morale, money: p.money };
    let matchBonus = 0;
    const why = [];
    let folWhy = '';
    if (sum.played) {
      if (typeof CStats !== 'undefined') CStats.yEnsure(p);
      if (comp === 'intl' && ctx.intlCat) {
        p.intlY = p.intlY || {};
        const y = (p.intlY[ctx.intlCat] = p.intlY[ctx.intlCat] || { caps: 0, goals: 0 });
        y.caps++; y.goals += sum.goals;
      } else if (comp === 'intl') {
        p.intl.caps++; p.intl.goals += sum.goals;
      } else {
        const ss = s.season.stats;
        ss.apps++; ss.goals += sum.goals; ss.assists += sum.assists; ss.ratingSum += sum.rating; ss.minutes += sum.minutes;
        if (sum.motm) ss.motm++;
        if (p.position === 'GK') ss.sv = (ss.sv || 0) + (sum.saves || 0); // gol yemeden biten maç (ss.cs) value.js'te sayılır
      }
      p.totals.apps++; p.totals.goals += sum.goals; p.totals.assists += sum.assists; p.totals.ratingSum += sum.rating;
      if ((youth || Game.inStreet()) && typeof CStats !== 'undefined') CStats.yAdd(p, sum);
      if (typeof Market !== 'undefined' && comp !== 'intl' && !ctx.intlCat) Market.track(sum);
      if (sum.motm) p.totals.motm++;
      const wb = Player.wearBoot(p);
      if (wb && wb.gone) Game.news(`${wb.gone.name} eskidi ve artık giyilemiyor. Telefonundaki Spor Mağazası'ndan yenisini alabilirsin.`, 'bad');
      else if (wb && wb.warn) Game.news(`${wb.warn.name} için son 5 maç: krampon yıpranmaya başladı.`, '');

      const r = sum.rating;
      const rk = youth ? 0.55 : 1;
      if (sum.goals >= 3) { p.flags = p.flags || {}; p.flags.hattrick = true; }
      // başarımlar için rekorlar ve gol türleri
      const best = p.best = p.best || { g: 0, a: 0, ga: 0, r: 0, run: 0, streak: 0 };
      best.g = Math.max(best.g, sum.goals); best.a = Math.max(best.a, sum.assists); best.ga = Math.max(best.ga, sum.goals + sum.assists);
      best.r = Math.max(best.r, sum.rating || 0);
      best.run = sum.goals ? (best.run || 0) + 1 : 0; best.streak = Math.max(best.streak || 0, best.run);
      const gt = p.gt = p.gt || {};
      Object.entries(sum.goalTypes || {}).forEach(([k, v]) => (gt[k] = (gt[k] || 0) + v));
      if (typeof CStats !== 'undefined') CStats.record(p, sum, ctx, comp);
      if (typeof Undo !== 'undefined') Undo.played(sum, ctx);
      if (comp === 'cup' && sum.goals) gt.cup = (gt.cup || 0) + sum.goals;
      if (sum.motm) {
        p.motmAwards = p.motmAwards || [];
        p.motmAwards.push({ y: s.season.year, opp: oppName, r: sum.rating, g: sum.goals, a: sum.assists, c: comp });
        if (p.motmAwards.length > 60) p.motmAwards.shift();
      }
      // ilişkiler: performansa ve sahada yaptıklarına göre
      const defMind = p.position !== 'FW' ? (sum.tackles || 0) * 0.5 : 0;
      const coachD = ((r - 6.4) * 3 + defMind + (sum.motm ? 1.5 : 0) - (sum.yellow ? 1 : 0)) * rk;
      const teamD = ((sum.res === 'W' ? 1.5 : sum.res === 'L' ? -1 : 0.3) + sum.assists * 1 + (sum.keyPasses || 0) * 0.4 + sum.goals * 0.4 - (sum.red ? 3 : 0)) * rk;
      const fansD = (sum.goals * 1.5 + (r - 6.6) * 2.5 + (sum.motm ? 2 : 0) + (sum.res === 'W' ? 0.5 : 0) - (sum.red ? 3 : 0)) * rk;
      Player.addRel(p, 'coach', coachD);
      Player.addRel(p, 'team', teamD);
      Player.addRel(p, 'fans', fansD);
      if (r >= 7.5) why.push(`Reyting ${r.toFixed(1)}: hoca memnun`); else if (r < 6) why.push(`Reyting ${r.toFixed(1)}: hoca hayal kırıklığında`);
      if (sum.goals) why.push(`${sum.goals} gol: taraftar coştu`);
      if (sum.assists) why.push(`${sum.assists} asist: takım arkadaşların minnettar`);
      if (sum.keyPasses) why.push(`${sum.keyPasses} kilit pas`);
      if (defMind >= 1) why.push(`${sum.tackles} top kapma: hoca savunma katkını beğendi`);
      if (sum.motm) why.push('Maçın adamı');
      if (sum.red) why.push('Kırmızı kart: takım ve taraftar kırgın');
      else if (sum.yellow) why.push('Sarı kart');
      // takipçi: maçtaki performans sosyal medyaya yansır
      const perf = (youth ? 0.002 : 0.004) + sum.goals * 0.012 + sum.assists * 0.005 + (sum.motm ? 0.018 : 0) + (r >= 8 ? 0.01 : r < 6 ? -0.006 : 0);
      // iyi maç her zaman takipçi getirir (tavana yakınken de az da olsa); o hafta ilgi kaybı (erime) uygulanmaz
      const folGain = Math.round(so0.followers * perf * (perf > 0 ? Math.max(0.15, Social.room(p)) : 1));
      so0.followers = U.clamp(so0.followers + folGain, 10, Social.cap(p));
      so0.good = perf > 0.005;
      folWhy = sum.motm ? 'Maçın adamı seçildin, herkes seni konuşuyor' : sum.goals >= 2 ? `${sum.goals} golün sosyal medyada patladı` : sum.goals ? 'Golün paylaşıldı, yeni takipçiler geldi' : r >= 8 ? 'Yüksek reytingin dikkat çekti' : sum.assists ? 'Asistin öne çıktı' : r < 6 ? 'Zayıf maç: bazı takipçiler ilgisini kaybetti' : sum.red ? 'Kırmızı kart tepki çekti' : 'Sakin bir maç, takipçi değişimi küçük';
      Loot.roll(comp === 'intl' ? null : r);
      Gift.roll(comp === 'intl' ? null : r);
      const fameGain = (sum.goals * 0.45 + sum.assists * 0.25 + (r >= 8 ? 0.5 : 0) + (sum.motm ? 0.5 : 0)) * fameMult;
      if (youth) p.fame = Math.max(p.fame, Math.min(p.fame + fameGain, 4 + (p.age - 8) * 1.5));
      else Player.addFame(p, fameGain);
      Player.addMorale(p, (sum.res === 'W' ? 4 : sum.res === 'L' ? -4 : 0) + (r - 6.5) * 2);
      if (sum.energyEnd != null) p.energy = U.clamp(sum.energyEnd, 0, 100);
      else {
        const stam = p.stats.stamina;
        Player.addEnergy(p, -(15 + (sum.minutes / 90) * 25) * (1.3 - stam / 150));
        Player.addEnergy(p, sum.energySave || 0);
      }
      Player.matchXp(p, sum.statsUsed.length ? sum.statsUsed : ['stamina']);
      Player.matchXp(p, ['stamina']);
      if (U.chance(Player.injuryChance(p, 0.025) * (sum.minutes / 90))) Game.injure(U.randi(1, 6), 'Maçta');

      // primler
      let bonus = 0;
      if (youth) bonus = sum.goals * 50 + sum.assists * 25;
      else if (comp === 'intl') bonus = 0;
      else bonus = Math.round(s.contract.wage * (sum.goals * 0.1 + sum.assists * 0.05 + (sum.res === 'W' ? 0.15 : 0)));
      if (bonus > 0) { p.money += bonus; matchBonus = bonus; }
      if (sum.red) {
        Player.addRel(p, 'coach', -6);
        Game.news('🟥 Kırmızı kart gördün. Hoca hiç memnun değil.', 'bad');
      }

      let line = `${teamTxt}, ${oppName} karşısında ${sum.gf}-${sum.ga} ${resTxt}. Reytingin: <b>${sum.rating.toFixed(1)}</b>`;
      if (sum.goals) line += ` • ⚽ ${sum.goals} gol`;
      if (sum.assists) line += ` • 🎯 ${sum.assists} asist`;
      if (sum.motm) line += ' • ⭐ Maçın adamı';
      Game.news(line, sum.res === 'W' ? 'good' : sum.res === 'L' ? 'bad' : '');
      if (bonus > 0) Game.news(`Maç primi: ${U.money(bonus)}`, 'me');
      // mutlu anlar: hat-trick, ya da galibiyette maçın adamı / çok yüksek reyting
      if (typeof Review !== 'undefined' && (sum.goals >= 3 || (sum.res === 'W' && (sum.motm || sum.rating >= 8.5)))) Review.maybe(2500);
    } else {
      Player.addMorale(p, -3);
      if (p.injuryWeeks === 0) Player.addRel(p, 'coach', 0.5);
      Game.news(`${teamTxt}, ${oppName} karşısında ${sum.gf}-${sum.ga} ${resTxt}. (Forma giymedin)`, sum.res === 'W' ? 'good' : sum.res === 'L' ? 'bad' : '');
    }
    // derbi, basın toplantısı sözleri ve son dakika golü
    if (ctx.derby && sum.res === 'W') { Player.addRel(p, 'fans', 4); Game.news(`🔥 ${ctx.derby} bizim! Şehir bu gece senin adını konuşuyor.`, 'good'); if (typeof Review !== 'undefined' && sum.played) Review.maybe(3000); }
    else if (ctx.derby && sum.res === 'L') { Player.addMorale(p, -4); Game.news(`${ctx.derby} kaybedildi. Taraftar öfkeli.`, 'bad'); }
    if (ctx.pressBold && sum.played) {
      if (sum.res === 'W') { Player.addFame(p, 1); Game.news('🎙️ Basın toplantısındaki iddialı sözlerinin arkasında durdun!', 'good'); }
      else if (sum.res === 'L') { Player.addRel(p, 'fans', -6); Game.news('🎙️ Maç öncesi iddialı sözlerin ters tepti, taraftar tepkili.', 'bad'); }
    }
    if (sum.lateGoal && sum.played) {
      Player.addFame(p, 1.2 * (lg ? lg.fame : 1)); Player.addRel(p, 'fans', 5);
      p.flags = p.flags || {}; p.flags.lateGoal = (p.flags.lateGoal || 0) + 1;
      Game.news(`⏱️ SON DAKİKA! ${Player.fullName(p)} maçın son anlarında sahneye çıktı!`, 'good');
      Social.post('goal', 'Son dakika! Bu his paha biçilemez.', 1.6);
    }
    if (typeof Missions !== 'undefined') { Missions.afterMatch(sum); Traits.afterMatch(sum, ctx); Records.afterMatch(sum, comp); }
    // ezeli rakip de senin her kulüp maçında oynar (lig + kupa), istatistikler denk kalır
    if (comp !== 'intl' && !Game.inStreet() && typeof Rival !== 'undefined') Rival.week();
    Social.afterMatch(sum, teamTxt);
    if (comp !== 'intl') Captain.afterMatch(sum.played);
    const so1 = Social.ensure(p);
    if (!sum.played) why.push(p.injuryWeeks ? 'Sakatlık nedeniyle oynamadın' : 'Forma giymedin');
    s.lastReport = {
      w: `${s.season.year} H${s.season.round + 1}`, opp: oppName, team: teamTxt, gf: sum.gf, ga: sum.ga, res: sum.res, rating: sum.played ? sum.rating : null,
      goals: sum.goals, assists: sum.assists, motm: sum.motm,
      bonus: matchBonus,
      fol0: before.fol,
      d: { coach: p.rel.coach - before.coach, team: p.rel.team - before.team, fans: p.rel.fans - before.fans, fol: so1.followers - before.fol, fame: p.fame - before.fame, morale: p.morale - before.morale, money: p.money - before.money },
      why,
      folWhy: sum.played ? folWhy : '',
    };
    if (comp === 'intl' && sum.played) Game.news(`${(Game.nation() || {}).flag || '🏳️'} Milli formayla ${p.intl.caps}. maçına çıktın!`, 'good');
  },

  advanceWeek(intl = false) {
    const s = Game.state, p = s.player;
    s.ap = 3;
    s.wkN = (s.wkN || 0) + 1; // her oynanan hafta (kupa ve milli maç haftaları dahil); lig haftası bu haftalarda ilerlemez
    s.week = { coachTalk: false };
    Player.addEnergy(p, Player.energyRegen(p));
    // gelir
    const inc = Game.weeklyIncome();
    p.money += inc;
    // yaşam tarzı
    let morale = 0;
    p.items.forEach((id) => { const it = ITEMS.find((i) => i.id === id); if (it && it.morale) morale += it.morale; });
    Player.addMorale(p, morale + (p.morale < 50 ? 1 : -0.5));
    if (p.injuryWeeks > 0) {
      p.injuryWeeks--;
      if (p.injuryWeeks === 0) Game.news('💪 Sakatlığın geçti, tekrar sahalara dönebilirsin!', 'good');
    }
    // hoca ilişkisi zamanla ortalamaya döner
    p.rel.coach += (50 - p.rel.coach) * 0.03;
    p.rel.team += (50 - p.rel.team) * 0.02;
    p.rel.fans += (35 - p.rel.fans) * 0.02;
    if (!Game.isYouth()) Player.addFame(p, -0.08);

    if (!intl && typeof Life !== 'undefined') Life.week(s);
    if (!intl) {
      const r = s.season.round;
      // milli takım
      if (Game.intlWeeks().includes(r)) Game.checkCallup();
      Game.transferWeek(r);
      if (typeof School !== 'undefined') School.week(s, r);
      if (typeof Friends !== 'undefined') Friends.week(s);
      if (typeof LifeX !== 'undefined') LifeX.week(s);
      if (!Game.inStreet()) Cups.week(s, r);
      if (r === Math.floor(Game.rounds() / 2)) setTimeout(() => Game.seasonAd('midSeason'), 400);
      // mahalle/seçme aşamasında lig yok: sezon kapanmaz, oyuncu maça çıkıp kulüp bulana kadar son haftada bekler
      if (r >= Game.rounds() && Game.inStreet()) s.season.round = Game.rounds() - 1;
      else if (r >= Game.rounds()) {
        Game.save();
        return Game.endSeason();
      }
    }
    if (!s.pendingEvent && U.chance(0.2)) Events.roll();
    Social.week();
    // maç raporundaki takipçi farkı, haftalık değişim dahil gerçek farkı göstersin
    if (s.lastReport && s.lastReport.fol0 != null && !s.lastReport.folDone) { s.lastReport.d.fol = Social.ensure(p).followers - s.lastReport.fol0; s.lastReport.folDone = true; if (s.lastReport.d.fol < 0 && s.lastReport.folWhy && !/Zayıf|Kırmızı/.test(s.lastReport.folWhy)) s.lastReport.folWhy = 'Takipçin ününün üstünde: ilgi zamanla dengeleniyor. Gol ve maçın adamı ödülleri yeniden artırır'; }
    if (!intl && U.chance(0.7)) WorldNews.roll();
    if (!intl && !Game.inStreet()) WorldNews.starStory();
    Ach.check();
    Game.save();
    Game.render();
    Game.checkPending();
  },

  // Oynayabileceği milli takımlar (anne-baba memleketi; ilk resmi davetten sonra kilitlenir)
  eligibleNats() {
    const p = Game.p;
    if (p.natLocked || !p.parents || p.parents.f === p.parents.m) return [p.nation];
    return [p.parents.f, p.parents.m];
  },

  // Genç milli takımlar: U19 (16-18 yaş) ve U21 (19-21 yaş); A takım daveti önceliklidir
  intlCat() { return Game.state.pendingIntlCat || null; },
  catOffset(cat) { return cat === 'U19' ? 17 : cat === 'U21' ? 10 : 0; },
  checkYouthCallup() {
    const s = Game.state, p = s.player;
    if (p.age < 16 || p.age > 21 || p.injuryWeeks > 0 || Game.inStreet()) return;
    const ovr = Player.overall(p, true);
    const cat = p.age <= 18 ? 'U19' : 'U21';
    const code = p.natLocked ? p.nation : (Game.eligibleNats().find((c) => c === p.nation) || p.nation);
    const nat = Game.nat(code);
    if (!nat) return;
    const need = cat === 'U19' ? Math.max(expectedAtAge(p.age) + 5, nat.rating - 22) : nat.rating - 14;
    if (ovr < need) return;
    const opp = U.pick(Game.nations().filter((n) => n.code !== nat.code));
    s.pendingIntl = opp.code;
    s.pendingIntlCat = cat;
    Game.news(`${nat.flag} ${nat.name} ${cat} milli takımına çağrıldın! ${opp.flag} ${opp.name} ${cat} maçı seni bekliyor.`, 'good');
    Game.toast(`${nat.flag} ${cat} milli takımına çağrıldın!`, 'good');
    Player.addMorale(p, 5);
    Player.addFame(p, 0.5);
  },
  checkCallup() {
    const s = Game.state, p = s.player;
    const ovr = Player.overall(p, true);
    if (p.injuryWeeks > 0 || Life.banned()) return;
    if (p.age < 17) return Game.checkYouthCallup();
    const needOf = (n) => n.rating - 7 - (p.fame > 40 ? 2 : 0);
    const want = Game.eligibleNats().map((c) => Game.nat(c)).filter((n) => n && ovr >= needOf(n));
    if (!want.length) return Game.checkYouthCallup();
    const call = (code) => {
      p.nation = code; p.natLocked = true;
      Game.callup(code);
      Game.save(); Game.render();
    };
    if (!p.natLocked && Game.eligibleNats().length > 1) {
      // iki ülkeden de davet: seçim kalıcıdır
      const btns = want.map((n) => ({ t: `${n.name} formasını seç`, fn: () => call(n.code) }));
      btns.push({ t: 'Şimdilik bekle', cls: 'btn-ghost', fn: () => Game.news('Milli takım davetini şimdilik bekletiyorsun.', '') });
      Game.modal(`<div class="ev-tag">Milli Takım Daveti</div><h3>${want.length > 1 ? 'İki ülke de seni istiyor!' : `${want[0].name} seni çağırdı`}</h3><p>${want.length > 1 ? `Hem baba memleketin ${U.esc(Game.nat(p.parents.f).name)} hem anne memleketin ${U.esc(Game.nat(p.parents.m).name)} milli takımı seni kadroya davet etti.` : `Anne-baba memleketlerinden ${U.esc(want[0].name)} seni kadroya çağırdı.`} Bir ülkeyi seçersen artık diğeri için oynayamazsın.</p>`, btns);
      return;
    }
    Game.callup(want[0].code);
  },

  callup(code) {
    const s = Game.state, p = s.player;
    const nat = Game.nat(code);
    {
      const opp = U.pick(Game.nations().filter((n) => n.code !== nat.code));
      s.pendingIntl = opp.code;
      s.pendingIntlCat = null;
      Game.news(`${nat.flag} MİLLİ TAKIMA ÇAĞRILDIN! ${opp.flag} ${opp.name} maçı seni bekliyor.`, 'good');
      Game.toast(`${nat.flag} Milli takıma çağrıldın!`, 'good');
      Player.addMorale(p, 8);
      Player.addFame(p, 1.5);
    }
  },

  makeOffers(n, mandatory, exclude = []) {
    const s = Game.state, p = s.player;
    const ovr = Player.overall(p, true);
    const cur = s.clubId;
    const ok = (c, lo, hi) => {
      if (c.id === cur || exclude.includes(c.id) || !LEAGUES.find((l) => l.id === c.league)) return false;
      const lf = LEAGUES.find((l) => l.id === c.league).fame;
      if (lf > 1.05 && p.fame < 12 && ovr < c.rating - 1) return false;
      return c.rating >= ovr - lo && c.rating <= ovr + hi + p.fame / 15;
    };
    let cands = Object.values(s.world.clubs).filter((c) => ok(c, 10, 5));
    // az aday varsa aralığı genişlet (farklı ülkelerden de teklif gelsin)
    if (cands.length < n * 3) cands = Object.values(s.world.clubs).filter((c) => ok(c, 15, 8));
    if (mandatory && cands.length < 2) {
      cands = Object.values(s.world.clubs).filter((c) => c.id !== cur).sort((a, b) => Math.abs(a.rating - ovr) - Math.abs(b.rating - ovr)).slice(0, 4);
    }
    // aynı ligden en fazla iki teklif; güçlü kulüpler biraz daha olası
    const picks = [];
    const perLg = {};
    U.shuffle(cands).sort((a, b) => (b.rating + U.rand(0, 8)) - (a.rating + U.rand(0, 8))).forEach((c) => {
      if (picks.length >= n || (perLg[c.league] || 0) >= 2) return;
      perLg[c.league] = (perLg[c.league] || 0) + 1;
      picks.push(c);
    });
    picks.sort((a, b) => b.rating - a.rating);
    // bonservis: sözleşmesi biten serbest, altyapıdan çıkan için yetiştirme bedeli
    const val = Game.marketValue(p, ovr);
    const free = mandatory && !Game.isYouth();
    return picks.map((c) => ({
      clubId: c.id,
      wage: Math.round(Game.wageFor(c.rating, ovr) * ((typeof LEAGUE_PAY !== 'undefined' && LEAGUE_PAY[c.league]) || 1) * (1 + Life.mgrQ() * 0.06) / 100) * 100,
      years: U.randi(2, 5),
      fee: free ? 0 : Math.round((Game.isYouth() ? val * U.rand(0.1, 0.2) : val * U.rand(0.85, 1.3) * (1 + (s.contract.years || 0) * 0.05)) / 50000) * 50000,
      feeType: free ? 'free' : Game.isYouth() ? 'youth' : 'fee',
    }));
  },

  // Transfer dönemleri: yaz (sezonun ilk haftaları) ve kış (devre arası)
  tWindow(r) {
    const n = Game.rounds(), mid = Math.floor(n / 2);
    if (r >= 1 && r <= 4) return { id: 'yaz', name: 'Yaz Transfer Dönemi', from: 1, to: 4 };
    if (r >= mid && r <= mid + 3) return { id: 'kis', name: 'Kış Transfer Dönemi', from: mid, to: mid + 3 };
    return null;
  },

  // Formuna göre kaç teklif gelir
  offerCount(lo, hi) {
    const ss = Game.state.season.stats;
    const avg = ss.apps ? ss.ratingSum / ss.apps : 6.6;
    const bonus = avg >= 7.4 ? 2 : avg >= 6.9 ? 1 : avg < 6.2 && ss.apps > 3 ? -1 : 0;
    return U.clamp(U.randi(lo, hi) + bonus + Life.mgrQ(), 0, 6);
  },

  transferWeek(r) {
    const s = Game.state;
    if (Game.isYouth() || Game.inStreet()) return;
    // Premium transfer talebiyle gelen tekliflerin süresi dolar
    if (s.offers && s.offers.some((o) => o.exp != null && o.exp < r)) { s.offers = s.offers.filter((o) => o.exp == null || o.exp >= r); if (!s.offers.length) Game.news('Transfer talebinle gelen tekliflerin süresi doldu.', ''); }
    const w = Game.tWindow(r), prev = Game.tWindow(r - 1);
    if (!w) {
      if (prev && s.offers.length) { s.offers = []; Game.news(`${prev.name} kapandı. Bekleyen teklifler geçersiz oldu.`, ''); }
      return;
    }
    if (s.moved && s.moved.y === s.season.year && s.moved.w === w.id) return;
    if (r === w.from) {
      const offers = Game.makeOffers(Game.offerCount(2, 4), false);
      s.offers = offers;
      if (typeof LPath !== 'undefined') LPath.windowOpen(w);
      Game.news(offers.length ? `📨 ${w.name} açıldı! ${offers.length} kulüp seni istiyor. Teklifler ${w.to - r + 1} hafta geçerli.` : `${w.name} açıldı. Şimdilik teklif yok; iyi oynarsan kapı çalınabilir.`, offers.length ? 'good' : '');
    } else if (s.offers.length < 5 && U.chance(0.4)) {
      const more = Game.makeOffers(1, false, s.offers.map((o) => o.clubId));
      if (more.length) { s.offers.push(more[0]); Game.news(`📨 Yeni teklif: ${Game.club(more[0].clubId).name} de transfer yarışına girdi!`, 'good'); }
    }
  },

  acceptOffer(i) {
    const s = Game.state;
    const o = s.offers[i];
    if (!o) return;
    const w = Game.tWindow(s.season.round);
    s.moved = { y: s.season.year, w: w ? w.id : 'x' };
    const old = Game.club().name;
    Game.joinClub(o.clubId, o.wage, o.years);
    Game.recordTransfer(old, o);
    if (typeof LPath !== 'undefined') LPath.accepted(o);
    s.offers = [];
    Game.news(`✍️ ${old}'dan ${Game.club().name}'a ${Game.feeText(o)} transfer oldun! Haftalık maaş: ${U.money(o.wage)}`, 'good');
    Social.post('transfer', `Yeni bir sayfa: ${Game.club().name}! Heyecanlıyım.`, 1.8);
    Game.toast(`✍️ ${Game.club().name} ile sözleşme imzaladın!`, 'good');
    Game.save();
    Game.render();
    if (typeof Welcome !== 'undefined') Welcome.show({ club: Game.club(), wage: o.wage, years: o.years, feeText: Game.feeShort(o), number: s.player.shirt });
  },

  // Tören ekranı için kısa bonservis metni
  feeShort(o) {
    if (!o || o.feeType === 'free' || !o.fee) return 'Bonservissiz';
    return `${o.feeType === 'youth' ? 'Yetiştirme bedeli' : 'Bonservis'} ${U.val(o.fee)}`;
  },

  feeText(o) {
    if (!o || o.feeType === 'free' || !o.fee) return 'bonservissiz olarak';
    return `${U.val(o.fee)} ${o.feeType === 'youth' ? 'yetiştirme bedeliyle' : 'bonservis bedeliyle'}`;
  },

  recordTransfer(from, o) {
    const s = Game.state, p = s.player;
    p.transfers = p.transfers || [];
    p.transfers.push({ y: s.season.year, from, to: Game.club(o.clubId).name, fee: o.fee || 0, type: o.feeType || 'fee' });
    if (typeof Market !== 'undefined') Market.mark(`Transfer: ${Game.club(o.clubId).name}`);
    if (o.fee) {
      p.best = p.best || {};
      p.best.fee = Math.max(p.best.fee || 0, o.fee);
      if (o.fee >= 20000000) { Social.post('transfer', `${U.val(o.fee)}! Bu güvenin karşılığını sahada vereceğim.`, 2.2); if (typeof Review !== 'undefined') Review.maybe(4000); }
    }
  },

  // Sezon ortasında kulüp değişimi: lig fikstürü farklı olabilir, tur sayısı aynı.
  joinClub(id, wage, years) {
    const s = Game.state, p = s.player;
    s.clubId = id;
    s.contract = { type: 'pro', clubId: id, wage, years, since: { y: s.season.year, r: s.season.round } };
    p.rel.coach = 50; p.rel.team = 45; p.rel.fans = Math.max(25, p.rel.fans * 0.5);
    Shirt.onJoin();
  },

  // ---------- Sezon sonu ----------
  endSeason() {
    const s = Game.state, p = s.player;
    // Gerçek takvimle milli turnuva (Dünya Şampiyonası / Avrupa Milletler Şampiyonası) sezon sonunda oynanır
    if (Cups.tourTypeFor(s.season.year) && !(s.tournament && s.tournament.done && s.tournament.year === s.season.year)) {
      Cups.startTournament(s);
      s.tournament.year = s.season.year;
      Game.render();
      Cups.runTournament(s).then(() => { if (Game.state === s && s.tournament && s.tournament.done) Game.endSeason(); });
      return;
    }
    // sezon sonu zaten hesaplandıysa (tören sürerken tekrar tetiklenirse) yeniden işleme
    if (s.seasonEnd && s.seasonEnd.year === s.season.year) return;
    s.lastTables = {};
    LEAGUES.forEach((l) => { s.lastTables[l.id] = World.sortedTable(s.world.leagues[l.id]).map((r) => r.id); });
    Nations.season(s);
    const youth = Game.isYouth();
    const lg = Game.league();
    const table = World.sortedTable(lg);
    const pos = table.findIndex((r) => r.id === s.clubId) + 1;
    const ss = s.season.stats;
    const avg = ss.apps ? ss.ratingSum / ss.apps : 0;
    const trophies = [];
    const compName = Game.leagueName();
    if (pos === 1) trophies.push(`🏆 ${compName} Şampiyonu`);
    const top = World.topScorers(lg, 1)[0];
    if (ss.goals > 0 && top && ss.goals >= top.g) trophies.push(`👟 ${compName} Gol Kralı (${ss.goals})`);
    const topA = World.topAssists(lg, 1)[0];
    if (ss.assists > 0 && topA && ss.assists >= topA.g) trophies.push(`🎯 ${compName} Asist Kralı (${ss.assists})`);
    if (!youth && avg >= 7.6 && ss.apps >= 10) trophies.push(`⭐ ${compName} Sezonun Oyuncusu`);
    if (youth && avg >= 7.4 && ss.apps >= 8) trophies.push(`🌟 ${s.youth.group} Ligi En İyi Oyuncu`);
    if (!youth && p.age <= 21 && avg >= 7.2 && ss.apps >= 10) trophies.push('🌱 Yılın Genç Oyuncusu');
    const ovr = Player.overall(p);
    const lgFame = youth ? 0 : LEAGUES.find((l) => l.id === Game.club().league).fame;
    if (!youth && lgFame >= 1.3 && pos <= 3 && ss.apps >= 12 && (ss.goals + ss.assists >= 32 || avg >= 8.3) && ovr >= 87 && p.fame >= 75 && U.chance(0.75)) trophies.push('🥇 Altın Yıldız (Yılın Futbolcusu)');
    trophies.forEach((t) => p.trophies.push(`${s.season.year}: ${t}`));
    trophies.forEach(() => Player.addFame(p, youth ? 0.5 : 3));
    // sıralama primi ve Avrupa bileti
    const myLid = youth ? null : Game.club().league;
    const europe = youth ? null : Cups.qualifies(myLid, pos);
    let prize = 0;
    if (!youth) {
      const wage = s.contract.wage || 0;
      prize = Math.round((pos === 1 ? 8 : pos === 2 ? 5 : pos === 3 ? 3 : pos <= 6 ? 1.5 : pos <= 10 ? 0.5 : 0) * wage / 100) * 100;
      if (prize) { p.money += prize; Game.news(`Sezonu ${pos}. sırada bitirdik: kulüpten ${U.money(prize)} başarı primi!`, 'good'); }
      if (pos === 2 || pos === 3) Player.addFame(p, pos === 2 ? 1.5 : 0.8);
      if (europe) {
        p.flags = p.flags || {}; p.flags.europe = true;
        Game.news(`${pos}. sıra ile gelecek sezon <b>${europe.name}</b>'na katılma hakkı kazandık!`, 'good');
        Social.post('trophy', `Gelecek sezon ${europe.name}! Bu taraftar bunu hak ediyor.`, 1.6);
      }
    }
    if (trophies.length) Social.post('trophy', `${U.plain(trophies[0])}! Bu kupa hepimizin.`, 2);

    p.history.push({
      year: s.season.year, age: p.age, club: Game.teamName(), league: compName, pos,
      apps: ss.apps, goals: ss.goals, assists: ss.assists, avg: Math.round(avg * 100) / 100, motm: ss.motm, ovr,
      europe: europe ? europe.name : null, yth: youth || undefined,
      cs: p.position === 'GK' ? ss.cs || 0 : undefined, sv: p.position === 'GK' ? ss.sv || 0 : undefined,
    });

    // dünya
    const prevLeague = Game.club().league;
    // Altın Yıldız sıralaması lig istatistikleri sıfırlanmadan önce dondurulur
    if (typeof Ballon !== 'undefined') { s.ballonFinal = null; s.ballonFinal = Ballon.ranking(); }
    if (typeof Boot !== 'undefined') { s.bootFinal = null; s.bootFinal = Boot.ranking(); }
    const rel = World.endSeason(s.world, s.season.year + 1);
    // dönem yıldızları: yaşlanma, emeklilik, yeni yetenekler, transferler
    const lnews = Legends.season(s.world, s.season.year + 1);
    lnews.sort((a, b) => b.L.peak - a.L.peak).slice(0, 7).forEach((x) => {
      Game.news(x.t, 'world');
      Social.trend(x);
    });
    const ageBefore = p.age;
    const changes = Player.ageUp(p);
    const ovrAfter = Player.overall(p);

    // sözleşmeler ve teklifler
    let offers = [], mandatory = false, ownOffer = null, msg = [];
    if (youth) {
      const own = Game.club();
      if (p.age >= 17 && ovrAfter >= own.rating - 12) {
        ownOffer = { clubId: own.id, wage: Game.wageFor(own.rating, ovrAfter), years: 3, own: true, pro: true };
        msg.push(`<b>${own.name} sana A takım profesyonel sözleşmesi teklif ediyor!</b>`);
      }
      if (p.age >= 18) {
        mandatory = true;
        offers = Game.makeOffers(U.randi(3, 4), true).map((o) => Object.assign(o, { pro: true }));
        if (!ownOffer) msg.push('Altyapı dönemin bitti. Profesyonel kariyerine başlamak için bir kulüp seçmelisin.');
      } else if (p.age < 17 && ovrAfter >= expectedAtAge(p.age) + 6) {
        const bigger = Object.values(s.world.clubs).filter((c) => c.rating > own.rating + 3 && (c.league.startsWith('TR') || (p.age >= 14 && ovrAfter >= expectedAtAge(p.age) + 12)));
        offers = U.shuffle(bigger).slice(0, U.randi(1, 2)).map((c) => ({ clubId: c.id, youth: true }));
        if (offers.length) msg.push('Performansın dikkat çekti! Daha büyük kulüplerin altyapıları seni istiyor.');
      } else if (p.age >= 17 && !ownOffer) {
        msg.push('Henüz A takım için hazır görülmüyorsun. Bir sezon daha U19\'da kendini kanıtla!');
      }
    } else {
      s.contract.years--;
      if (s.contract.years <= 0) {
        mandatory = true;
        const own = Game.club();
        if (p.rel.coach >= 35 && ovrAfter >= own.rating - 12) {
          ownOffer = { clubId: own.id, wage: Game.wageFor(own.rating, ovrAfter), years: U.randi(1, 4), own: true, pro: true };
        }
        offers = Game.makeOffers(Math.max(3, Game.offerCount(2, 4)), true).map((o) => Object.assign(o, { pro: true }));
        msg.push('Sözleşmen sona erdi! Yeni bir sözleşme imzalamalısın.');
      } else {
        offers = Game.makeOffers(Game.offerCount(2, 4), false).map((o) => Object.assign(o, { pro: true }));
        if (offers.length) msg.push(`Sözleşmenin bitmesine ${s.contract.years} yıl var. Gelen teklifleri değerlendirebilirsin.`);
      }
    }
    if (ownOffer) offers.unshift(ownOffer);

    s.seasonEnd = {
      year: s.season.year, pos, compName, stats: ss, avg, trophies, changes, ageBefore, ovrBefore: ovr, ovrAfter, europe: europe ? { id: europe.id, name: europe.name } : null, prize,
      cupWins: p.trophies.filter((t) => t.startsWith(`${s.season.year}:`) && /Kupa|Gelişim|Şampiyonası|Uluslar/.test(t) && !trophies.some((x) => t.endsWith(x))).map((t) => t.split(': ').slice(1).join(': ')),
      offers, mandatory, msg, relegated: rel.down.includes(s.clubId) && !youth, promoted: rel.up.includes(s.clubId) && !youth,
      prevLeague, canRetire: p.age >= 33, forceRetire: p.age >= 40 || (p.age >= 34 && ovrAfter < 50),
    };
    Game.save();
    // lig şampiyonluğunda önce kupa kaldırma töreni
    // sezon sonu sırası: şampiyonluk töreni → Altın Yıldız → ezeli rakip özeti → sezon sonu ekranı
    const after = () => (typeof Ballon !== 'undefined' ? Ballon.ceremony() : Promise.resolve()).catch(() => {}).then(() => (typeof Boot !== 'undefined' ? Boot.ceremony() : null)).catch(() => {}).then(() => (typeof Scenario !== 'undefined' ? Scenario.result() : null)).catch(() => {}).then(() => { if (typeof Rival !== 'undefined') Rival.season(); Game.save(); }).then(() => (typeof School !== 'undefined' ? School.yearEnd() : null)).catch(() => {}).then(() => (typeof LifeX !== 'undefined' ? LifeX.uniYear() : null)).catch(() => {}).then(() => { Game.save(); SeasonEnd.show(); });
    if (pos === 1 && typeof Celebrate !== 'undefined') Celebrate.champion(`${compName} Şampiyonu`, Game.teamName()).then(after);
    else after();
  },

  startNewSeason(choice) {
    if (Game.state) { Game.state.ballonFinal = null; Game.state.bootFinal = null; }
    const s = Game.state, p = s.player;
    const se = s.seasonEnd;
    let welcome = null;
    if (choice) {
      if (choice.youth) {
        const old = Game.club().name;
        s.clubId = choice.clubId;
        s.contract = { type: 'youth', clubId: choice.clubId, wage: 0, years: 0 };
        p.rel.coach = 50; p.rel.team = 45;
        Game.news(`✍️ ${old} altyapısından ${Game.club().name} altyapısına transfer oldun!`, 'good');
      } else if (choice.pro) {
        const wasYouth = Game.isYouth();
        if (choice.own) {
          s.contract = { type: 'pro', clubId: choice.clubId, wage: choice.wage, years: choice.years, since: { y: s.season.year, r: s.season.round } };
          Game.news(wasYouth ? `🎉 ${Game.club().name} A takımıyla ilk profesyonel sözleşmeni imzaladın! Haftalık ${U.money(choice.wage)}` : `✍️ ${Game.club().name} ile sözleşmeni ${choice.years} yıl uzattın.`, 'good');
        } else {
          const old = Game.club().name;
          Game.joinClub(choice.clubId, choice.wage, choice.years);
          Game.recordTransfer(old, choice);
          welcome = { club: Game.club(), wage: choice.wage, years: choice.years, feeText: Game.feeShort(choice), number: p.shirt };
          s.moved = { y: se.year + 1, w: 'yaz' };
          Social.post('transfer', `Yeni kulübüm ${Game.club().name}. Hedef şampiyonluk!`, 1.8);
          Game.news(`✍️ ${Game.club().name} ile ${choice.years} yıllık profesyonel sözleşme imzaladın (${Game.feeText(choice)})! Haftalık ${U.money(choice.wage)}`, 'good');
        }
      }
    }
    s.season = { year: se.year + 1, round: 0, stats: Game.blankSeason(), intlDone: [] };
    if (Game.isYouth()) {
      s.youth = Youth.create(s.world, s.clubId, p.age);
      Game.news(`📅 ${s.season.year} sezonu başladı. Artık ${s.youth.group} takımındasın!`);
    } else {
      s.youth = null;
      Game.news(`📅 ${s.season.year} sezonu başladı. ${Game.club().name} • ${LEAGUES.find((l) => l.id === Game.club().league).name}`);
      if (se.relegated) Game.news('📉 Kulübün geçen sezon küme düştü.', 'bad');
      if (se.promoted) Game.news('📈 Kulübün bir üst lige yükseldi!', 'good');
    }
    s.seasonEnd = null;
    s.offers = [];
    s.pendingIntl = null; s.pendingIntlCat = null;
    s.pendingCup = null; s.cupQueue = null;
    s.tournament = null;
    Cups.setup(s);
    s.ap = 3;
    p.energy = 100;
    if (typeof LPath !== 'undefined') LPath.seasonStart();
    Game.save();
    Game.tab = 'home';
    Game.render();
    const shown = welcome && typeof Welcome !== 'undefined' ? Welcome.show(welcome) : Promise.resolve();
    shown.then(() => Game.seasonAd('seasonStart'));
  },

  // Geçiş reklamı: yalnız sezon başında ve sezon ortasında birer kez (kariyerin ilk sezonunda hiç)
  seasonAd(kind) {
    const s = Game.state, A = window.StarfootAds;
    const at = (typeof AD_CONFIG !== 'undefined' && AD_CONFIG.interstitialAt) || {};
    if (!s || !A || typeof A.interstitial !== 'function' || !at[kind] || Game.inStreet()) return Promise.resolve(false);
    if (typeof Premium !== 'undefined' && Premium.active) return Promise.resolve(false);
    if (!at.firstSeason && s.season.year === (s.startYear || s.season.year)) return Promise.resolve(false);
    s.adSeen = s.adSeen && s.adSeen.y === s.season.year ? s.adSeen : { y: s.season.year };
    if (s.adSeen[kind]) return Promise.resolve(false);
    s.adSeen[kind] = true;
    Game.save();
    return Promise.resolve(A.interstitial()).catch(() => false);
  },
  // Geçiş reklamı yakında gösterilebilir mi? (js/admob.js reklamı yalnız bu durumda önceden yükler; kuralları seasonAd ile aynı)
  // Sezon ortası: ortadan 3 hafta önce; sezon başı: sezonun son 3 haftasından ya da sezon sonu ekranından itibaren.
  seasonAdSoon() {
    try {
      const s = Game.state;
      const at = (typeof AD_CONFIG !== 'undefined' && AD_CONFIG.interstitialAt) || {};
      if (!s || !s.season || Game.inStreet()) return false;
      if (typeof Premium !== 'undefined' && Premium.active) return false;
      const r = s.season.round, n = Game.rounds(), mid = Math.floor(n / 2);
      const seen = s.adSeen && s.adSeen.y === s.season.year ? s.adSeen : {};
      const first = !at.firstSeason && s.season.year === (s.startYear || s.season.year);
      if (at.midSeason && !first && !seen.midSeason && r >= mid - 3 && r <= mid) return true;
      if (at.seasonStart && (r >= n - 3 || (s.seasonEnd && s.seasonEnd.year === s.season.year))) return true;
      return false;
    } catch (e) { return false; }
  },

  retire() {
    const s = Game.state, p = s.player;
    const hasL = typeof Legacy !== 'undefined';
    const heir = hasL ? Legacy.heirOf(s) : null;
    const hof = hasL ? Legacy.record(s) : null;
    const shareCv = hasL ? ShareCard.player() : null;
    Game.wipe();
    const t = p.totals;
    const avg = t.apps ? (t.ratingSum / t.apps).toFixed(2) : '-';
    const endSplit = typeof CStats !== 'undefined' ? CStats.splitHtml(p) : '';
    const legend = hasL ? Legacy.score(p) : Math.round(t.goals * 1 + t.assists * 0.6 + p.trophies.length * 8 + p.intl.caps * 1.5 + p.fame * 2);
    const title = legend > 900 ? 'Efsane' : legend > 500 ? 'Süperstar' : legend > 250 ? 'Saygın Profesyonel' : legend > 100 ? 'Emektar Futbolcu' : 'Sıradan Bir Kariyer';
    const el = document.getElementById('end');
    el.innerHTML = `
      <div class="end-card">
        <h1>🏁 Kariyer Sona Erdi</h1>
        <h2>${U.esc(Player.fullName(p))}</h2>
        <div class="end-title">${title}</div>
        <div class="ms-grid big">
          <div><span>Yaş</span><b>${p.age}</b></div>
          <div><span>Maç</span><b>${t.apps}</b></div>
          <div><span>Gol</span><b>${t.goals}</b></div>
          <div><span>Asist</span><b>${t.assists}</b></div>
          <div><span>Ort. Reyting</span><b>${avg}</b></div>
          <div><span>Milli Maç</span><b>${p.intl.caps} (${p.intl.goals} gol)</b></div>${['U21', 'U19'].filter((c) => p.intlY && p.intlY[c]).map((c) => `<div><span>${c} Milli Maç</span><b>${p.intlY[c].caps} (${p.intlY[c].goals} gol)</b></div>`).join('')}
          <div><span>Servet</span><b>${U.money(p.money)}</b></div>
          <div><span>Efsane Puanı</span><b>${legend}</b></div>
        </div>
        ${endSplit}
        <h3>Kupalar ve Ödüller</h3>
        <ul class="trophies">${p.trophies.map((x) => `<li>${U.esc(x)}</li>`).join('') || '<li>Ödül yok</li>'}</ul>
        ${typeof LPath !== 'undefined' ? LPath.endHtml(s) : ''}
        ${hof ? `<div class="hof-rank">🏛️ Efsaneler Salonu'nda <b>${hof.rank}.</b> sıradasın</div>` : ''}
        ${heir ? `<div class="heir"><b>👶 Oğlunla devam et</b><small>${U.esc(heir.surname)} ailesinin ${heir.gen}. nesli · Miras: +${heir.stat} tüm yetenekler, ${heir.fame} ün${heir.money ? `, ${U.money(heir.money)}` : ''}</small><button class="btn" id="end-heir">Yeni Nesil</button></div>` : ''}
        <div class="end-btns">${typeof Star !== 'undefined' && Star.on() ? `<button class="btn btn-ghost" id="end-doc">${Icon('play')} Belgeselin</button>` : ''}${shareCv ? `<button class="btn btn-ghost" id="end-share">${Icon('share')} Paylaş</button>` : ''}<button class="btn btn-big" onclick="Game.toMenu()">Ana Menü</button></div>
      </div>`;
    if (heir) el.querySelector('#end-heir').onclick = () => Legacy.continueWith(heir);
    if (typeof Coach !== 'undefined' && Coach.enabled()) {
      el.querySelector('.end-btns').insertAdjacentHTML('beforebegin', `<div class="heir cm-heir"><b>${Icon('whistle')} Teknik direktör ol</b><small>Futbolculuk kariyerin ve Zeka puanın itibarını belirler. Kulüpler seni bekliyor.</small><button class="btn" id="end-coach">Teknik direktörlüğe başla</button></div>`);
      el.querySelector('#end-coach').onclick = () => (Packs.owns('coach') ? Coach.fromPlayer(p, legend) : Packs.offer('coach'));
    }
    if (el.querySelector('#end-doc')) el.querySelector('#end-doc').onclick = () => Star.doc(p, s);
    if (shareCv) el.querySelector('#end-share').onclick = () => ShareCard.preview(shareCv, ShareCard.text());
    UI.strip(el);
    Game.show('end');
  },

  // ---------- Arayüz ----------
  render() {
    const s = Game.state;
    if (!s || !s.player) return; // kariyer yokken (başlık ekranı, Teknik Direktör) çizilecek bir şey yok
    const p = s.player;
    if (s.mode === 'wc' && typeof WC !== 'undefined') return WC.render();
    Notifs.badge();
    document.getElementById('hdr-info').innerHTML = `
      <span class="hi-club">${UI.shirt(Game.club())}${U.esc(Game.teamName())}</span>
      <span class="hi-week"><em>${s.season.year}</em><em>HAFTA</em><b>${Math.min(s.season.round + 1, Game.rounds())}<small>/${Game.rounds()}</small></b></span>
      <span class="hi-money"><i class="hm-coin">${Icon('coin')}</i><span class="hm-t"><small>Bakiye</small><b>${U.money(p.money)}</b></span>${Game.weeklyIncome() > 0 ? `<em class="hm-inc">+${U.money(Game.weeklyIncome())}<small>/hf</small></em>` : ''}</span>`;
    if (typeof Star !== 'undefined') { Star.topBtn(); Nudge.tick(); }
    if (typeof Sale !== 'undefined') Sale.hub(); // yılbaşı indirimi bandı ve hatırlatması (31 Aralık'tan sonra hiçbir şey yapmaz)
    if (typeof Quest !== 'undefined') Quest.hub(); // günlük görevler kartı (sessiz, pencere açmaz)
    if (typeof Duel !== 'undefined') Duel.hub(); // Teke Tek kartı (online maç ve haftalık ligler)
    if (typeof Winter !== 'undefined') Winter.hub(); // kış ve yılbaşı şenliği (15 Aralık – 7 Ocak; kar, yılbaşı hediyesi)
    if (typeof Pano !== 'undefined') Pano.hub(); // panelden: duyuru, güncelleme, hediye, etkinlik, Premium kartı (js/pano.js)
    // eski sekme adları yeni yapıya taşınır
    // 1.0.24: Yaşam sekmesi kalktı; içindekiler telefonda (Hayatım, Spor Mağazası, alışveriş, Okul)
    const alias = { player: 'profile', career: 'profile', world: 'league', shop: 'home', life: 'home' };
    if (alias[Game.tab]) {
      if (Game.tab === 'world') UI.lgView = 'world';
      if (Game.tab === 'career') UI.profView = 'career';
      if (Game.tab === 'player') UI.profView = 'profile';
      Game.tab = alias[Game.tab];
    }
    U.$$('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === Game.tab));
    const lt = document.querySelector('#tabs [data-tab="life"]');
    if (lt) lt.classList.toggle('badge', !!(p.life && p.life.offers && p.life.offers.length));
    document.getElementById('status').innerHTML = UI.status();
    document.getElementById('side').innerHTML = Game.tab === 'profile' ? '' : UI.playerCard();
    const main = document.getElementById('main');
    main.innerHTML = UI[Game.tab]();
    // sekme değişince kartlar kayarak gelir (aynı sekmede yeniden çizimde değil)
    // zayıf Android: bu giriş animasyonu ve zorunlu reflow'u yok (sekme geçişi daha hızlı)
    if (Game._lastTab !== Game.tab && Perf.weakAndroid()) Game._lastTab = Game.tab;
    else if (Game._lastTab !== Game.tab) { Game._lastTab = Game.tab; main.classList.remove('tab-anim'); void main.offsetWidth; main.classList.add('tab-anim'); clearTimeout(Game._taT); Game._taT = setTimeout(() => main.classList.remove('tab-anim'), 700); }
    UI.drawFigure();
    Social.drawAvatar();
    UI.paintPaper();
    UI.strip(main);
    UI.bind(main);
  },
};

// ---------- Ekranlar ----------
const UI = {
  // Uzun listeler sayfa içinde ayrı kaydırma yerine aç/kapa ile gösterilir
  more: {},
  // Kariyer tablosu için devam eden sezonun satırı
  liveSeason() {
    const s = Game.state, p = s.player;
    if (Game.inStreet()) return null;
    const ss = s.season.stats;
    const lg = Game.league();
    const pos = lg ? World.sortedTable(lg).findIndex((r) => r.id === s.clubId) + 1 : 0;
    return { live: true, year: s.season.year, age: p.age, club: Game.teamName(), league: Game.leagueName(), pos, apps: ss.apps, goals: ss.goals, assists: ss.assists, avg: ss.apps ? ss.ratingSum / ss.apps : 0, ovr: Player.overall(p), cs: p.position === 'GK' ? ss.cs || 0 : undefined, sv: p.position === 'GK' ? ss.sv || 0 : undefined };
  },

  // Son maçın raporu: ilişkiler, takipçi ve ün değişimi
  report() {
    const s = Game.state, r = s.lastReport;
    if (!r) return '';
    const sign = (v, f = (x) => x.toFixed(1)) => (v > 0.05 ? '+' : '−') + f(Math.abs(v));
    const chips = [['Hoca', r.d.coach], ['Takım', r.d.team], ['Taraftar', r.d.fans], ['Takipçi', r.d.fol, (x) => Social.fmt(Math.round(x))], ['Ün', r.d.fame], ['Moral', r.d.morale, (x) => Math.round(x)]]
      .filter(([, v]) => Math.abs(v) > 0.05)
      .map(([l, v, f]) => `<span class="${v > 0 ? 'up' : 'down'}">${l} <b>${sign(v, f)}</b></span>`).join('');
    return `<section class="card report mini res-${r.res}">
      <div class="rpm">
        <span class="rpm-k">Son maç<small>${r.w}</small></span>
        <span class="rpm-s"><b>${r.gf} - ${r.ga}</b><small>${U.esc(r.opp)}</small></span>
        ${r.rating != null ? `<span class="rp-rt ${r.rating >= 7.5 ? 'hi' : r.rating < 6 ? 'lo' : 'mid'}"><b>${r.rating.toFixed(1)}</b>${r.motm ? '<i>MVP</i>' : ''}</span>` : ''}
      </div>
      ${chips ? `<div class="rpm-chips">${chips}</div>` : ''}
      ${r.folWhy && Math.abs(r.d.fol) > 0.05 ? `<p class="rpm-fol ${r.d.fol > 0 ? 'up' : 'down'}"><b>${r.d.fol > 0 ? '▲' : '▼'} ${Social.fmt(Math.abs(Math.round(r.d.fol)))} takipçi</b> <span>${U.esc(r.folWhy)}</span></p>` : ''}
      ${r.bonus > 0 && !r.bonusX2 ? `<button class="btn btn-play rpm-x2" data-bonusx2>${Icon('play')} ${typeof Premium !== 'undefined' ? Premium.lbl() : 'Reklam izle'} · Primi 2 katına çıkar <b>+${U.money(r.bonus)}</b></button>` : ''}
    </section>`;
  },

  // Gazete görünümlü haberler
  // Kişisel bildirimler (prim, sponsor bitişi): gazeteden ayrı
  inbox() {
    const s = Game.state;
    const me = s.news.filter((n) => n.type === 'me').slice(0, 5);
    if (!me.length) return '';
    return `<section class="card inbox"><div class="card-h"><span>${Icon('wallet')} Bildirimler</span></div>
      <ul>${me.map((n) => `<li><span>${U.esc(U.plain(n.t))}</span><small>${n.w || ''}</small></li>`).join('')}</ul></section>`;
  },

  paper() {
    const s = Game.state;
    const items = s.news.filter((n) => n.type !== 'me' && !/Maç primi/.test(n.t));
    if (!items.length) return '';
    const kicker = (n) => (n.iv ? 'Röportaj' : n.star ? 'Yıldızlar' : n.type === 'world' ? (/Magazin/.test(n.t) ? 'Magazin' : 'Dünya') : /transfer|imza|sözleşme/i.test(n.t) ? 'Transfer' : /madalya|kupa|Şampiyon|ödül/i.test(n.t) ? 'Ödül' : /Federasyon|ceza/i.test(n.t) ? 'Son Dakika' : /karşısında|kazandı|kaybetti|berabere/.test(n.t) ? 'Maç' : n.type === 'bad' ? 'Gündem' : 'Kulüp');
    const big = /ŞAMPİYON|Şampiyon|transfer oldun|MİLLİ TAKIMA|Hat-trick|Federasyon|evlendi|sözleşme imzaladın/;
    const top = items.slice(0, 8);
    const lead = top.find((n) => n.type !== 'world' && big.test(n.t)) || top.slice(0, 3).find((n) => n.iv) || top.find((n) => n.star) || items[0];
    const rest = items.filter((n) => n !== lead).slice(0, UI.more.news ? 30 : 6);
    const clean = (t) => U.plain(t.replace(/<[^>]+>/g, ''));
    // röportaj manşeti: söz çevrilir, isim olduğu gibi kalır
    const ivh = (n) => [`${n.iv.who}: “${I18N.t(n.iv.q)}”`, I18N.t(n.iv.sub)];
    const split = (t) => {
      const plain = I18N.t(clean(t));
      const cut = plain.search(/[.!?:](\s|$)/);
      return cut > 14 && cut < 95 ? [plain.slice(0, cut + 1), plain.slice(cut + 1).trim()] : [plain, ''];
    };
    const [h1, sub] = lead.iv ? ivh(lead) : split(lead.t);
    UI.paperLead = lead;
    const no = (s.season.year - (s.startYear || s.season.year)) * 40 + s.season.round + 1;
    // kısa kısa: kendi liginin son hafta sonuçları
    const lg = Game.isYouth() || Game.inStreet() ? null : Game.league();
    const lastR = lg ? Math.max(0, ...lg.results.map((r) => r.round)) : 0;
    const briefs = lg ? lg.results.filter((r) => r.round === lastR).slice(0, 7) : [];
    const sn = (id) => U.esc((s.world.clubs[id] || {}).short || id);
    const tbl = lg ? World.sortedTable(lg).slice(0, 5) : [];
    const sc = lg ? World.topScorers(lg, 1)[0] : null;
    const cap = lead.star ? `${lead.star.n} · ${(s.world.clubs[lead.star.club] || {}).name || ''}` : Player.fullName(s.player);
    return `<section class="card paper">
      <div class="pp-mast">
        <div class="pp-top"><span>${s.season.year} · ${Math.min(s.season.round + 1, Game.rounds())}. Hafta</span><span>Sayı ${no}</span></div>
        <h2>StarFoot Gazetesi</h2>
        <div class="pp-sub">Futbolun nabzı · Kulüpten dünyaya</div>
      </div>
      <div class="pp-front">
        <article class="pp-lead">
          <figure class="pp-fig"><canvas class="pp-photo" aria-hidden="true"></canvas><figcaption>${U.esc(cap)} · Foto: StarFoot Ajans</figcaption></figure>
          <span class="pp-k">${kicker(lead)}</span><h3>${U.esc(h1)}</h3>${sub ? `<p>${U.esc(sub)}</p>` : ''}<small>${lead.w || ''}</small>
        </article>
        ${lg ? `<aside class="pp-side">
          ${briefs.length ? `<div class="pp-box"><h4>Kısa Kısa · ${lastR + 1}. Hafta</h4><ul>${briefs.map((r) => `<li><span>${sn(r.h)}</span><b>${r.hs}-${r.as}</b><span>${sn(r.a)}</span></li>`).join('')}</ul></div>` : ''}
          <div class="pp-box"><h4>Zirve</h4><ol>${tbl.map((r) => `<li class="${r.id === s.clubId ? 'me' : ''}"><span>${sn(r.id)}</span><b>${r.pts}</b></li>`).join('')}</ol>${sc ? `<p class="pp-sc">Gol kralı: <b>${U.esc(sc.name)}</b> (${sc.g})</p>` : ''}</div>
        </aside>` : ''}
      </div>
      <div class="pp-cols">${rest.map((n) => { const [a, b] = n.iv ? ivh(n) : split(n.t); return `<article class="pp-item ${n.type}"><span class="pp-k">${kicker(n)}</span><h5>${U.esc(a)}</h5>${b ? `<p>${U.esc(b)}</p>` : ''}<small>${n.type === 'world' ? 'StarFoot Dünya Servisi' : n.w || ''}</small></article>`; }).join('')}</div>
      ${items.length > 7 ? UI.moreBtn('news', 'Tüm haberler') : ''}
    </section>`;
  },

  // Manşet fotoğrafı (yıldız haberi ya da senin haberin)
  paintPaper() {
    const cv = document.querySelector('.pp-photo');
    const lead = UI.paperLead;
    if (!cv || !lead || typeof SocialArt === 'undefined') return;
    const s = Game.state;
    let hsh = 0; for (const ch of lead.t) hsh = (hsh * 31 + ch.charCodeAt(0)) >>> 0;
    let post;
    if (lead.star) {
      const c = s.world.clubs[lead.star.club] || Game.club();
      let ls = 0; for (const ch of lead.star.n) ls = (ls * 31 + ch.charCodeAt(0)) % 9973;
      const scene = /kaybetti|kayıp|açamadı|kurtaramadı/.test(lead.t) ? 'europe' : 'goal';
      post = { id: 'np' + hsh, seed: hsh, kind: 'goal', scene, cid: c.id, c1: c.c1, c2: c.c2, short: c.short, num: 7 + (ls % 5), lookSeed: ls + 1 };
    } else {
      const c = Game.club() || { c1: '#c8102e', c2: '#fff', short: '' };
      const scene = lead.iv ? 'studio' : /ŞAMPİYON|Şampiyon/.test(lead.t) ? 'trophy' : /transfer|imza/i.test(lead.t) ? 'transfer' : /MİLLİ/.test(lead.t) ? 'camp' : /Federasyon|ceza/.test(lead.t) ? 'studio' : 'goal';
      post = { id: 'np' + hsh, seed: hsh, kind: 'goal', scene, cid: c.id, c1: c.c1, c2: c.c2, short: c.short, num: s.player.shirt };
    }
    const img = SocialArt.get(post);
    const dpr = Perf.dpr();
    const w = cv.clientWidth || 300, h = Math.round(w * 0.62);
    cv.width = w * dpr; cv.height = h * dpr;
    const sy = SocialArt.H * 0.12, shh = SocialArt.W * 0.62;
    const g = cv.getContext('2d');
    if (!g) return; // iOS çizim belleği dolu: görseli atla
    g.filter = 'grayscale(0.35) contrast(1.05)';
    g.drawImage(img, 0, sy, SocialArt.W, shh, 0, 0, cv.width, cv.height);
  },

  moreBtn(k, label) {
    return `<button type="button" class="btn btn-ghost more-btn" data-more="${k}">${UI.more[k] ? 'Daha az göster' : label}</button>`;
  },
  // Metin düğümlerindeki emojileri temizler
  strip(root) {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (w.nextNode()) nodes.push(w.currentNode);
    const emo = emojiRe('');
    nodes.forEach((n) => { if (emo.test(n.nodeValue) && !(n.parentElement && n.parentElement.closest('[data-emo]'))) n.nodeValue = U.plain(n.nodeValue); });
  },

  // Sakatken: fizyoterapi önerisi ve tek dokunuşla satın alma
  physioTip() {
    const p = Game.p;
    if (!p.injuryWeeks || typeof CONSUMABLES === 'undefined') return '';
    const c = CONSUMABLES.find((x) => x.id === 'physio');
    if (!c || !Shop.available(c)) return '';
    const price = Shop.price(c), n = Shop.stock('physio');
    return `<div class="physio-tip">${Icon('injury')}<span><b>Sakatsın · ${p.injuryWeeks} hafta</b><small>Fizyoterapi Seansı sakatlığı 2 hafta kısaltır.</small></span>
      ${n ? `<button class="btn btn-buy" data-stuse="physio">Kullan · ${n} stok</button>` : `<button class="btn btn-buy" data-physio ${p.money < price ? 'disabled' : ''}>${U.money(price)}</button>`}</div>`;
  },

  // Ödüllü reklam: sakatlığı 1 hafta kısalt (her sakatlıkta bir kez)
  adInjury() {
    const p = Game.p;
    if (!p.injuryWeeks || p.injAdUsed || Game.inStreet()) return '';
    return `<button class="ad-energy" data-adreward="injury">${Icon('play')}<span><b>${typeof Premium !== 'undefined' ? Premium.lbl() : 'Reklam izle'} · Sakatlık −1 hafta</b><small>Her sakatlıkta bir kez</small></span></button>`;
  },

  // "haftada bir" ödüllerin anahtarı: kupa ve milli maç haftaları da ayrı hafta sayılır (lig haftası o haftalarda ilerlemez)
  wkAd() { const s = Game.state; return `${s.season.year}-${s.season.round}-${s.wkN || 0}`; },
  // Ödüllü reklam: aksiyon hakkı bitince +1 hak (haftada bir)
  adAp() {
    const s = Game.state;
    if (s.ap > 0 || Game.inStreet() || s.adAp === UI.wkAd()) return '';
    return `<button class="ad-energy" data-adreward="ap">${Icon('play')}<span><b>${typeof Premium !== 'undefined' ? Premium.lbl() : 'Reklam izle'} · +1 aksiyon hakkı</b><small>Haftada bir kez</small></span></button>`;
  },

  // Haftada bir: reklam izle, enerji kazan
  adEnergy() {
    const s = Game.state, p = s.player;
    if (Game.inStreet() || p.energy >= 85 || s.adEnergy === UI.wkAd()) return '';
    const v = (typeof AD_CONFIG !== 'undefined' && AD_CONFIG.energyReward) || 25;
    return `<button class="ad-energy" data-adenergy>${Icon('play')}<span><b>${typeof Premium !== 'undefined' ? Premium.lbl() : 'Reklam izle'} · +${v} enerji</b><small>Haftada bir kez</small></span></button>`;
  },

  // Her sekmede görünen durum şeridi
  status() {
    const s = Game.state, p = s.player;
    const lvl = (v) => (v < 30 ? 'low' : v < 55 ? 'mid' : 'ok');
    return `
      <div class="st-cell st-${lvl(p.energy)}">${Icon('bolt')}<div><span>Enerji</span>${UI.bar(p.energy, 'c-energy')}</div><b>${Math.round(p.energy)}</b></div>
      <div class="st-cell st-${lvl(p.morale)}">${Icon('smile')}<div><span>Moral</span>${UI.bar(p.morale, 'c-morale')}</div><b>${Math.round(p.morale)}</b></div>
      <div class="st-cell ${p.injuryWeeks ? 'st-low' : 'st-ok'}">${Icon('injury')}<div><span>Sağlık</span><em>${p.injuryWeeks ? `Sakat · ${p.injuryWeeks} hf` : 'Sağlam'}</em></div></div>
      <div class="st-cell st-ap"><div><span>Hafta hakkı</span><i class="ap">${Array.from({ length: 3 }, (_, i) => `<i class="${i < s.ap ? 'on' : ''}"></i>`).join('')}</i></div><b>${s.ap}/3</b></div>`;
  },

  player() { return UI.playerCard() + (typeof ProfEdit !== 'undefined' ? ProfEdit.card() : '') + (typeof Star !== 'undefined' ? Star.hubCard() : '') + UI.celebCard() + Social.render(true); },

  // Profil: oyuncu kartı, sosyal medya ve kariyer tek sekmede
  profile() {
    const nav = UI.viewNav('profView', [['profile', 'star', 'Profil'], ['career', 'career', 'Kariyer']]);
    const v = UI.profView || 'profile';
    return nav + (v === 'career' ? UI.career() : UI.player());
  },

  // Yaşam: aile, ilişkiler, menajer, sponsorlar, gece hayatı ve mağaza
  life() {
    const nav = UI.viewNav('lifeView', [['life', 'heart', 'Yaşam'], ['shop', 'shop', 'Mağaza']]);
    return nav + ((UI.lifeView || 'life') === 'shop' ? UI.shop() : Life.screen() + (typeof Star !== 'undefined' ? Star.luxCard() : ''));
  },

  // Gol sevinci seçimi: kariyer golleriyle yenileri açılır
  celebCard() {
    const p = Game.p, cur = p.celeb || 'arms';
    return `<section class="card celeb">
      <div class="card-h"><span>${Icon('fire')} Gol Sevincin</span><small class="muted">${p.totals.goals} kariyer golü</small></div>
      <div class="cb-grid">${CELEBRATIONS.filter((c) => !c.dia && !c.tok).concat([{ id: 'random', name: 'Rastgele', desc: 'Açık sevinçlerden biri', goals: 0 }]).map((c) => {
        const lock = p.totals.goals < c.goals;
        return `<button class="cb ${cur === c.id ? 'on' : ''} ${lock ? 'lock' : ''}" data-celeb="${c.id}" ${lock ? 'disabled' : ''}><b>${c.name}</b><small>${lock ? `${c.goals} golde açılır` : c.desc}</small></button>`;
      }).join('')}</div>
      ${CELEBRATIONS.some((c) => c.dia) && typeof Diamond !== 'undefined' && Diamond.enabled() && Diamond.active ? `<div class="lbl cb-dl">${Diamond.gem(16)} Diamond sevinçleri</div><div class="cb-grid">${CELEBRATIONS.filter((c) => c.dia).map((c) => {
        const lock = !Diamond.active;
        return `<button class="cb dia ${cur === c.id ? 'on' : ''} ${lock ? 'lock' : ''}" ${lock ? 'data-dialock="celeb"' : `data-celeb="${c.id}"`}><b><span data-emo>${c.ic}</span> ${c.name}</b><small>${lock ? 'Diamond ile açılır' : c.desc}</small></button>`;
      }).join('')}</div>` : ''}
    </section>`;
  },

  bar(v, cls = '') {
    return `<div class="bar ${cls}"><div style="width:${U.clamp(v, 0, 100)}%"></div></div>`;
  },

  statColor(v) {
    return v >= 80 ? 'c-elite' : v >= 65 ? 'c-good' : v >= 45 ? 'c-mid' : v >= 25 ? 'c-low' : 'c-poor';
  },

  // Kulüp renkleriyle küçük forma ikonu
  shirt(club, cls = '') {
    const pat = (typeof KIT_PATTERNS !== 'undefined' && KIT_PATTERNS[club.id]) || 'plain';
    const id = 'sh' + Math.random().toString(36).slice(2, 8);
    let fill = '';
    if (pat === 'stripes') fill = `<rect x="7" y="0" width="3" height="24" fill="${club.c2}"/><rect x="14" y="0" width="3" height="24" fill="${club.c2}"/>`;
    else if (pat === 'halves') fill = `<rect x="12" y="0" width="12" height="24" fill="${club.c2}"/>`;
    else if (pat === 'hoops') fill = `<rect x="0" y="9" width="24" height="3" fill="${club.c2}"/><rect x="0" y="15" width="24" height="3" fill="${club.c2}"/>`;
    else if (pat === 'band') fill = `<rect x="10" y="0" width="4" height="24" fill="${club.c2}"/>`;
    else fill = `<rect x="0" y="3" width="5" height="7" fill="${club.c2}"/><rect x="19" y="3" width="5" height="7" fill="${club.c2}"/>`;
    const path = 'M8 2l4 2 4-2 6 3-2 6-3-1v12H7V10l-3 1-2-6z';
    return `<svg class="shirt ${cls}" viewBox="0 0 24 24" aria-hidden="true"><defs><clipPath id="${id}"><path d="${path}"/></clipPath></defs><g clip-path="url(#${id})"><rect width="24" height="24" fill="${club.c1}"/>${fill}</g><path d="${path}" fill="none" stroke="rgba(0,0,0,.45)" stroke-width="1"/></svg>`;
  },

  drawFigure() {
    const cv = document.querySelector('.pc-fig');
    if (!cv || typeof Sprites === 'undefined') return;
    const ctx = cv.getContext('2d');
    const dpr = Perf.dpr();
    cv.width = 120 * dpr; cv.height = 150 * dpr;
    const kit = Sprites.kit(Game.club(), false);
    Sprites.figure(ctx, 60 * dpr, 140 * dpr, 118 * dpr, { kit, look: Sprites.me(), facing: 'down', t: 0 });
  },

  playerCard() {
    const s = Game.state, p = s.player;
    const ovr = Player.overall(p);
    const ovrI = Player.overall(p, true);
    const exp = expectedAtAge(p.age);
    const club = Game.club();
    const stars = Math.round(U.clamp((p.potential - 75) / 4.5, 1, 5));
    const meter = (ic, l, v, cls) => `<div class="mt-row">${Icon(ic)}<span>${l}</span>${UI.bar(v, cls)}<b>${Math.round(v)}</b></div>`;
    return `
      <div class="pc${typeof Support !== 'undefined' && Support.has('silver') ? ' sup-frame' : ''}">
        <div class="pc-hero" style="--c1:${club.c1};--c2:${club.c2}">
          <canvas class="pc-fig" aria-hidden="true"></canvas>
          <div class="pc-id">
            <div class="pc-num">${p.shirt}</div>
            <div class="pc-name">${U.esc(p.name)} <b>${U.esc(p.surname)}</b></div>
            <div class="pc-sub">${p.age} YAŞ · ${POSITIONS[p.position].l.toUpperCase()} · ${Game.nation().code}</div>
            <div class="pc-sub">${U.esc(Game.teamName())}</div>
          </div>
          <div class="pc-ovr ${UI.statColor(ovr)}"><b>${ovr}</b><span>GÜÇ${ovrI > ovr ? ` +${ovrI - ovr}` : ''}</span></div>
        </div>
        ${typeof ShareCard !== 'undefined' ? `<button class="btn btn-ghost sh-btn" data-share="player">${Icon('share')} Oyuncu kartını paylaş</button>` : ''}
        ${typeof Poster !== 'undefined' && Diamond.enabled() && Diamond.active ? `<button class="btn btn-ghost sh-btn dia-sh" data-poster>${Diamond.gem(16)} Kariyer posteri${Diamond.active ? '' : ' · Diamond'}</button>` : ''}
        ${p.injuryWeeks ? `<div class="pc-inj">${Icon('injury')} Sakat · ${p.injuryWeeks} hafta</div>` : ''}
        <div class="pc-meta">
          <span class="pot">${'★'.repeat(stars)}<i>${'★'.repeat(5 - stars)}</i> potansiyel</span>
          ${Game.isYouth() ? `<span class="${ovr >= exp ? 'up' : 'down'}">Yaş ort. ${Math.round(exp)} · ${ovr >= exp + 8 ? 'çok üstündesin' : ovr >= exp ? 'üstündesin' : 'gerisindesin'}</span>` : ''}
        </div>
        <div class="pc-stats">
          ${STATS.map((st) => {
            const v = p.stats[st.k];
            return `<div class="ps" title="${U.esc(st.d)}"><b class="${UI.statColor(v)}">${Math.floor(v)}</b><span>${st.l}</span>${UI.bar(v, UI.statColor(v))}</div>`;
          }).join('')}
        </div>
        <div class="pc-sec">Durum</div>
        ${meter('bolt', 'Enerji', p.energy, 'c-energy')}
        ${meter('smile', 'Moral', p.morale, 'c-morale')}
        ${meter('star', 'Ün', p.fame, 'c-fame')}
        <div class="pc-sec">İlişkiler</div>
        ${meter('whistle', 'Hoca', p.rel.coach, 'c-rel')}
        ${meter('team', 'Takım', p.rel.team, 'c-rel')}
        ${meter('fans', 'Taraftar', p.rel.fans, 'c-rel')}
        <div class="pc-contract">${Icon('contract')}<span>${Game.isYouth()
          ? `Altyapı oyuncusu · Harçlık <b>${U.money(Game.weeklyIncome())}</b>/hafta`
          : `<b>${U.money(s.contract.wage)}</b>/hafta · ${s.contract.years} yıl kaldı${typeof PayRise !== 'undefined' && !Game.inStreet() ? ' <button class="linkbtn" data-payrise>Maaş artışı iste</button>' : ''}${typeof Contract !== 'undefined' && !Game.inStreet() ? ' <button class="linkbtn" data-contract>Sözleşmeyi gör</button>' : ''}`}</span></div>
      </div>`;
  },

  home() {
    const s = Game.state, p = s.player;
    const fx = Game.nextFixture();
    let next = '';
    if (s.pendingCup && s.cups && s.cups[s.pendingCup] && Cups.opponent(s, s.cups[s.pendingCup])) {
      const cup = s.cups[s.pendingCup];
      const op = Cups.opponent(s, cup);
      const opp = op.opp;
      const lp = cup.fmt === 'swiss' && cup.phase === 'league';
      next = `<div class="nm-vs"><div class="nm-team">${UI.shirt(Game.club(), 'big')}<b>${U.esc(Game.club().name)}${cup.youth ? ' U19' : ''}</b></div><span class="vs">VS</span><div class="nm-team">${UI.shirt(Game.club(opp), 'big')}<b>${U.esc(Game.club(opp).name)}${cup.youth ? ' U19' : ''}</b></div></div>
        <div class="nm-meta">${U.esc(String(cup.name || '').toLocaleUpperCase('tr'))} · ${U.esc(String(op.stage || '').toLocaleUpperCase('tr'))} · ${lp ? 'Puan tablosu için oynanır' : 'Tek maç, kaybeden elenir'}</div>`;
    } else if (Game.inStreet() && s.street.trials) {
      next = `<div class="nm-vs"><div class="nm-team">${UI.shirt(Game.club(), 'big')}<b>Seçme Günü</b></div></div>
        <div class="nm-meta">ALTYAPI SEÇMELERİ · 3 istasyon: ${({ FW: 'bitiricilik, sürat, slalom', MF: 'pas, top sektirme, slalom', DF: 'ikili mücadele, omuz omuza, kafa', GK: 'refleks, uçuş, hava topu' })[p.position] || ''}. Tribünde kulüplerin scoutları var!</div>`;
    } else if (Game.inStreet()) {
      next = `<div class="nm-vs"><div class="nm-team">${UI.shirt(Game.club(), 'big')}<b>Bizim Sokak</b></div><span class="vs">VS</span><div class="nm-team">${UI.shirt({ id: 'ARK', c1: '#2a6fdb', c2: '#ffffff' }, 'big')}<b>Arka Sokak</b></div></div>
        <div class="nm-meta">MAHALLE MAÇI · Kenarda bir scout izliyor. İyi oynarsan seni bir altyapıya götürecek!</div>`;
    }
    const crest = (name, club, sub) => `<div class="nm-team">${club ? UI.shirt(club, 'big') : `<span class="nat">${sub}</span>`}<b>${U.esc(name)}</b></div>`;
    // sıra maç oynatmayla aynı: önce kupa maçı, sonra milli maç, sonra lig
    if (s.pendingIntl && !(s.pendingCup && next)) {
      const n = Game.nation(), o = Game.nat(s.pendingIntl), cat = Game.intlCat(), sx = cat ? ' ' + cat : '';
      next = `<div class="nm-vs">${crest(n.name + sx, null, n.code)}<span class="vs">VS</span>${crest(o.name + sx, null, o.code)}</div>
        <div class="nm-meta">${cat ? `${cat} MİLLİ MAÇ · Rakip gücü ${o.rating - Game.catOffset(cat)} · Geleceğin yıldızları sahada` : `MİLLİ MAÇ · Rakip gücü ${o.rating} · Yıldızlar: ${U.esc(Game.natStars(o.code).slice(0, 2).join(', ') || '—')}`}</div>`;
    } else if (fx && !next) {
      const opp = fx.home === s.clubId ? fx.away : fx.home;
      const oppC = Game.club(opp);
      const tbl = World.sortedTable(Game.league());
      const oppPos = tbl.findIndex((r) => r.id === opp) + 1;
      const star = !Game.isYouth() && (oppC.roster.find((x) => x.star) || null);
      next = `<div class="nm-vs">${crest(Game.teamName(fx.home), Game.club(fx.home))}<span class="vs">VS</span>${crest(Game.teamName(fx.away), Game.club(fx.away))}</div>
        <div class="nm-meta">${U.esc(Game.leagueName())} · ${s.season.round + 1}. HAFTA · ${fx.home === s.clubId ? 'İÇ SAHA' : 'DEPLASMAN'}</div>
        <div class="nm-meta"><span>Rakip ${oppPos}. sırada</span> · <span>Güç ${Game.teamRating(opp)} / Senin takımın ${Game.teamRating(s.clubId)}</span>${star ? ` · <span>Yıldızı: ${U.esc(star.n)}</span>` : ''}</div>`;
    }
    let nTheme = null;
    if (s.pendingIntl && !(s.pendingCup && s.cups && s.cups[s.pendingCup])) { nTheme = CompTheme.get('intl', p.nation); if (Game.intlCat() && nTheme) nTheme = Object.assign({}, nTheme, { l: `${nTheme.l} ${Game.intlCat()}` }); }
    else if (s.pendingCup && s.cups && s.cups[s.pendingCup]) { const c = s.cups[s.pendingCup]; nTheme = CompTheme.get(c.youth ? 'ygl' : c.dom ? 'dom' : c.id); }
    const ovr = Player.overall(p, true);
    const intlNext = s.pendingIntl && !(s.pendingCup && s.cups && s.cups[s.pendingCup]);
    const roleK = p.injuryWeeks ? 'inj' : Game.roleFor(ovr, intlNext ? Game.nation().rating - Game.catOffset(Game.intlCat()) : Game.teamRating(s.clubId), Game.isYouth() && !intlNext, true);
    const role = { inj: 'Sakatsın, bu maçta oynayamazsın', starter: "Muhtemelen ilk 11'desin", bench: 'Muhtemelen yedeksin', out: 'Kadroya girmen zor' }[roleK];
    const focusL = STATS.find((x) => x.k === s.trainFocus).l;
    const keyTxt = '★ mevkin için önemli';
    const acts = [
      ['train', 'train', 'Antrenman', 'Normal gelişim', '−12 enerji'],
      ['intense', 'fire', 'Yoğun Antrenman', '×1.8 gelişim · sakatlık riski', '−24 enerji'],
      ['coach', 'coach', 'Özel Hoca', '×2.3 gelişim', U.money(Game.coachCost())],
      ['rest', 'rest', 'Dinlen', 'Moral de artar', '+20 enerji'],
      ['team', 'team', 'Takımla Takıl', 'Takım ilişkisi artar', '−5 enerji'],
      ['talk', 'talk', 'Hocayla Konuş', s.week.coachTalk ? 'Bu hafta konuştun' : 'Hoca ilişkisi artar', ''],
      ['fans', 'phone', 'Sosyal Medya', 'Paylaşım yap, takipçi kazan', '−3 enerji'],
    ];
    return `
      <div class="grid2">
        <section class="card next ${CompTheme.cls(nTheme)}" style="${CompTheme.vars(nTheme)}">
          <div class="card-h"><span>${Icon('whistle')} Maç Günü</span><span class="tag role-${roleK}">${role}</span></div>
          ${nTheme ? `<div class="ct-badge">${nTheme.fx === 'stars' ? '<i class="ct-star"></i>' : ''}${U.esc(nTheme.l)}</div>` : ''}
          ${next}
          ${typeof Phone !== 'undefined' && Phone.matchLabel && next ? `<div class="nm-meta nm-date">${Phone.matchLabel()}</div>` : ''}
          ${p.energy < 40 ? `<div class="warn">${Icon('bolt')} Enerjin düşük. Performansın düşer, sakatlık riski artar.</div>` : ''}
          ${UI.physioTip()}
          ${UI.adInjury()}${UI.adInjury() && typeof Star !== 'undefined' ? Star.noAds('noads_injury') : ''}
          <button class="btn btn-play" data-go="match">${Icon('play')} ${Game.inStreet() && s.street.trials ? 'Seçmelere Katıl' : 'Maça Çık'}</button>
          ${typeof Undo !== 'undefined' ? Undo.button() + FF.button() : ''}
          ${s.ap > 0 ? `<div class="hint">Bu hafta ${s.ap} aksiyon hakkın daha var.</div>` : ''}
        </section>
        ${UI.report()}
        ${typeof Scenario !== 'undefined' ? Scenario.card() : ''}${typeof LPath !== 'undefined' ? LPath.card() : ''}
        ${typeof Missions !== 'undefined' ? Missions.card() : ''}
        <section class="card plan">
          <div class="card-h"><span>${Icon('train')} Haftalık Plan</span><span class="ap-pips ${s.ap ? '' : 'done'}" title="Aksiyon hakkı">${[0, 1, 2].map((i) => `<i class="${i < s.ap ? 'on' : ''}"></i>`).join('')}<b>${s.ap ? `${s.ap} hak` : 'Maç günü'}</b></span></div>
          ${UI.adAp()}
          ${UI.adEnergy()}
          ${(UI.adAp() || UI.adEnergy()) && typeof Star !== 'undefined' ? Star.noAds('noads_plan') : ''}
          ${UI.stockBar()}
          <div class="lbl">Antrenman odağı <small>${keyTxt}</small></div>
          <div class="focus" role="radiogroup" aria-label="Antrenman odağı">${STATS.map((st) => {
            const v = p.stats[st.k];
            const key = (POSITIONS[p.position].w[st.k] || 0) >= 0.12;
            return `<button class="fc ${s.trainFocus === st.k ? 'on' : ''} ${key ? 'key' : ''}" data-focus="${st.k}" role="radio" aria-checked="${s.trainFocus === st.k}">
              <span>${st.l}${key ? '<i>★</i>' : ''}</span><b class="${UI.statColor(v)}">${Math.floor(v)}</b>${UI.bar(v, UI.statColor(v))}
            </button>`;
          }).join('')}</div>
          <div class="lbl">Antrenman <small>${focusL} odaklı · tahmini gelişim</small></div>
          <div class="tr-row">${acts.slice(0, 3).map(([k, ic, l, d, cost], i) => `<button class="tr-card tr-${k}" data-act="${k}" ${s.ap <= 0 ? 'disabled' : ''}>
            <span class="tr-ic">${Icon(ic)}</span>
            <b>${l}</b>
            <span class="tr-int" aria-label="Yoğunluk">${[0, 1, 2].map((j) => `<i class="${j <= i ? 'on' : ''}"></i>`).join('')}</span>
            <span class="tr-gain">+${Game.estGain([1, 1.8, 2.3][i]).toFixed(2)}</span>
            <em class="tr-cost ${cost.startsWith('−') ? 'neg' : ''}">${cost}</em>
            <small>${d}</small>
          </button>`).join('')}</div>
          <div class="lbl">Aktiviteler</div>
          <div class="ac-row">${acts.slice(3).map(([k, ic, l, d, cost]) => `<button class="ac-tile ac-${k}" data-act="${k}" ${s.ap <= 0 ? 'disabled' : ''}>
            <span class="ac-ic">${Icon(ic)}</span><span class="ac-t"><b>${l}</b><small>${d}</small></span>${cost ? `<em class="${cost.startsWith('−') ? 'neg' : ''}">${cost}</em>` : ''}
          </button>`).join('')}</div>
        </section>
      </div>
      ${typeof Life !== 'undefined' ? Life.homeCard() : ''}
      ${typeof TReq !== 'undefined' ? TReq.card() : ''}${typeof YReq !== 'undefined' ? YReq.card() : ''}
      ${s.offers.length ? `
      <section class="card">
        <div class="card-h"><span>${Icon('mail')} Transfer Teklifleri</span>${Game.tWindow(s.season.round) ? `<span class="tw-tag">${Game.tWindow(s.season.round).name} · ${Game.tWindow(s.season.round).to - s.season.round + 1} hafta kaldı</span>` : ''}</div>
        <div class="offers">${s.offers.map((o, i) => UI.offerRow(o, i, 'mid')).join('')}</div>
        <button class="btn btn-ghost" data-reject="1">Teklifleri Reddet</button>
        ${typeof Star !== 'undefined' && Star.on() && !(typeof C2 !== 'undefined' && C2.on()) && !s.offers.some((o) => o.req) ? `<button class="btn btn-ghost st-req" data-star="transfer">${Icon('star')} Kendi transferini talep et</button>` : ''}
      </section>` : ''}
      ${Social.render(false)}
      ${UI.inbox()}
${UI.paper()}`;
  },

  offerRow(o, i, ctx) {
    const st = Game.state, p = st.player;
    const c = Game.club(o.clubId);
    const lg = LEAGUES.find((l) => l.id === c.league) || { name: '', flag: '' };
    const ovr = Player.overall(p, true);
    const role = Game.roleFor(ovr, c.rating, false, true);
    const roleL = { starter: 'İlk 11 adayı', bench: 'Rotasyon oyuncusu', out: 'Yedek, şans bekler' }[role];
    const tbl = st.world.leagues[c.league] ? World.sortedTable(st.world.leagues[c.league]) : [];
    const pos = tbl.findIndex((r) => r.id === c.id) + 1;
    const eu = pos ? Cups.qualifies(c.league, pos) : null;
    const curWage = st.contract && st.contract.wage ? st.contract.wage : 0;
    const diff = !o.youth && curWage ? Math.round(((o.wage - curWage) / curWage) * 100) : null;
    const bar = (v) => `<i style="width:${U.clamp(v, 0, 99)}%"></i>`;
    return `<div class="ofc ${o.own ? 'own' : ''}" style="--c1:${c.c1};--c2:${c.c2}">
      <div class="ofc-band"></div>
      <div class="ofc-head">
        ${UI.shirt(c, 'big')}
        <div class="ofc-id"><b>${U.esc(c.name)}</b><small>${U.esc(lg.name)}${pos ? ` · ${pos}. sırada` : ''}</small>
          ${o.story ? '<span class="ofc-tag story">Efsane yolu</span>' : ''}${o.own ? '<span class="ofc-tag">Mevcut kulübün</span>' : eu ? `<span class="ofc-tag eu z-${eu.id}">${U.esc(eu.name.replace('Avrupa ', ''))} yolunda</span>` : ''}</div>
      </div>
      <div class="ofc-bars">
        <div><span>Kulüp gücü</span><em>${bar(c.rating)}</em><b>${c.rating}</b></div>
        <div><span>Senin gücün</span><em class="me">${bar(ovr)}</em><b>${ovr}</b></div>
      </div>
      <div class="ofc-terms">
        ${o.youth ? '<div><span>Teklif</span><b>Altyapı transferi</b></div><div><span>Tesisler</span><b>Daha iyi</b></div>' : `<div><span>Haftalık maaş</span><b>${U.money(o.wage)}</b>${diff != null ? `<small class="${diff >= 0 ? 'up' : 'down'}">${diff >= 0 ? '+' : ''}${diff}%</small>` : ''}</div><div><span>Süre</span><b>${o.years} yıl</b></div>`}
        ${!o.own && !o.youth && o.feeType ? `<div class="ofc-fee ${o.feeType}"><span>${o.feeType === 'free' ? 'Bonservis' : o.feeType === 'youth' ? 'Yetiştirme bedeli' : 'Bonservis bedeli'}</span><b>${o.feeType === 'free' ? 'Serbest' : U.val(o.fee)}</b></div>` : ''}
        <div><span>Rolün</span><b class="role-${role}">${roleL}</b></div>
      </div>
      <button class="btn btn-big ofc-btn" data-offer="${i}" data-ctx="${ctx}">${o.own ? 'Sözleşmeyi İmzala' : 'Teklifi Kabul Et'}</button>
      ${typeof Nego !== 'undefined' && !o.youth && o.wage ? Nego.btn(o, i, ctx) : ''}
    </div>`;
  },

  league() {
    const s = Game.state;
    const nav = UI.viewNav('lgView', [['table', 'table', 'Puan'], ['fix', 'whistle', 'Fikstür'], ['kings', 'ball', 'Krallık'], ['cups', 'career', 'Kupalar'], ['world', 'globe', 'Dünya']]);
    if (UI.lgView === 'world') return nav + UI.world();
    if (Game.inStreet()) return nav.replace(/data-vnav="lgView:(table|fix|kings|cups)"/g, 'disabled') + `<section class="card"><div class="card-h"><span>${Icon('squad')} Henüz bir kulübün yok</span></div><p class="muted">Önce mahalle maçında kendini göster. Scout seni bir altyapıya götürünce takımın ve ligin burada görünecek.</p></section>`;
    const lg = Game.league();
    const tbl = World.sortedTable(lg);
    const name = (id) => Game.teamName(id);
    const clubOf = (id) => s.world.clubs[id];
    const myRes = lg.results.filter((r) => r.h === s.clubId || r.a === s.clubId).sort((x, y) => x.round - y.round);
    const res = (r, id) => { const gf = r.h === id ? r.hs : r.as, ga = r.h === id ? r.as : r.hs; return gf > ga ? 'W' : gf < ga ? 'L' : 'D'; };
    const form = (id) => lg.results.filter((r) => r.h === id || r.a === id).sort((x, y) => x.round - y.round).slice(-5).map((r) => res(r, id));
    const pill = (k) => `<i class="fm fm-${k}">${{ W: 'G', D: 'B', L: 'M' }[k]}</i>`;
    const pos = tbl.findIndex((r) => r.id === s.clubId) + 1;
    const me = tbl[pos - 1];
    const leader = tbl[0];
    const myLid = Game.club().league;
    const relegate = !Game.isYouth() && !!LEAGUE_DOWN[myLid];
    const promote = !Game.isYouth() && !!LEAGUE_UP[myLid];
    const euro = (i) => (Game.isYouth() ? null : Cups.qualifies(myLid, i + 1));
    const zone = (i) => {
      if (i === 0) return 'z-champ';
      if (promote && i < 3) return 'z-up';
      if (relegate && i >= tbl.length - 3) return 'z-down';
      const q = euro(i);
      return q ? `z-${q.id}` : '';
    };
    const view = UI.lgView || 'table';
    const zonesUsed = new Set(tbl.map((_, i) => euro(i)).filter(Boolean).map((d) => d.id));
    const nextFx = Game.nextFixture();
    const gap = leader.id === s.clubId ? (tbl[1] ? me.pts - tbl[1].pts : 0) : leader.pts - me.pts;
    const fxFrom = Math.max(0, Math.min(s.season.round - 3, Game.rounds() - 8));
    const cupRows = UI.cupFixtures();
    const fixtures = lg.fixtures.map((round, i) => {
      const f = round.find(([h, a]) => h === s.clubId || a === s.clubId);
      if (!f) return '';
      if (!UI.more.fix && (i < fxFrom || i >= fxFrom + 8)) return '';
      return (cupRows[i] || []).join('') + UI.fxRow(round, i, f, myRes, res, name, clubOf);
    }).join('');
    const scorers = World.topScorers(lg, 10);
    const meName = Player.fullName(Game.p);
    const maxG = scorers.length ? scorers[0].g : 1;
    const nextOpp = nextFx ? (nextFx.home === s.clubId ? nextFx.away : nextFx.home) : null;
    return `
      <section class="card lg-head" style="--c1:${Game.club().c1}">
        <div class="sq-id">${Icon('table')}<div><h2>${U.esc(Game.leagueName())}</h2><small>${s.season.year} sezonu · ${Math.min(s.season.round + 1, Game.rounds())}. hafta / ${Game.rounds()}</small></div></div>
        <div class="sq-stats">
          <div><span>Sıran</span><b>${pos}.</b></div>
          <div><span>Puan</span><b>${me.pts}</b></div>
          <div><span>${leader.id === s.clubId ? 'Farkın (2. ile)' : 'Lidere fark'}</span><b>${leader.id === s.clubId ? '+' : '−'}${Math.abs(gap)}</b></div>
          <div><span>Son 5 maç</span><b class="form">${form(s.clubId).map(pill).join('') || '<small class="muted">—</small>'}</b></div>
        </div>
        ${nextOpp ? `<p class="muted sq-note">Sıradaki rakip: <b>${U.esc(name(nextOpp))}</b> (${tbl.findIndex((r) => r.id === nextOpp) + 1}. sırada)</p>` : ''}
      </section>
      ${nav}
      ${view === 'cups' ? Cups.screen(s) : ''}
      ${view === 'kings' ? UI.kings(lg, name, clubOf, Game.leagueName()) : ''}
      ${view === 'table' ? `<section class="card">
        <div class="card-h"><span>${Icon('table')} Puan Durumu</span><small class="lg-legend"><i class="z-champ"></i>Şampiyonluk${zonesUsed.has('ucl') ? '<i class="z-ucl"></i>Şampiyonlar K.' : ''}${zonesUsed.has('uel') ? '<i class="z-uel"></i>Federasyon K.' : ''}${zonesUsed.has('uecl') ? '<i class="z-uecl"></i>Kıta K.' : ''}${zonesUsed.has('csa') ? '<i class="z-csa"></i>G. Amerika K.' : ''}${zonesUsed.has('ccc') ? '<i class="z-ccc"></i>K. Amerika K.' : ''}${zonesUsed.has('acl') ? '<i class="z-acl"></i>Asya K.' : ''}${promote ? '<i class="z-up"></i>Üst lig' : ''}${relegate ? '<i class="z-down"></i>Küme düşme' : ''}</small></div>
        <div class="tscroll"><table class="tbl lgt">
          <tr><th>#</th><th class="l">Takım</th><th>O</th><th>G</th><th>B</th><th>M</th><th class="hide-s">A</th><th class="hide-s">Y</th><th>AV</th><th class="hide-s">Form</th><th>P</th></tr>
          ${tbl.map((r, i) => `<tr class="${r.id === s.clubId ? 'hl' : ''} ${zone(i)}">
            <td><span class="rk">${i + 1}</span></td>
            <td class="l"><span class="tm">${UI.shirt(clubOf(r.id))}${U.esc(name(r.id))}</span></td>
            <td>${r.p}</td><td>${r.w}</td><td>${r.d}</td><td>${r.l}</td><td class="hide-s">${r.gf}</td><td class="hide-s">${r.ga}</td>
            <td class="${r.gf - r.ga > 0 ? 'pos' : r.gf - r.ga < 0 ? 'neg' : ''}">${r.gf - r.ga > 0 ? '+' : ''}${r.gf - r.ga}</td>
            <td class="hide-s"><span class="form">${form(r.id).map(pill).join('')}</span></td>
            <td><b class="pts">${r.pts}</b></td>
          </tr>`).join('')}
        </table></div>
      </section>` : ''}
      ${view === 'fix' ? `<section class="card"><div class="card-h"><span>${Icon('whistle')} Fikstürün</span><small class="muted">${myRes.length}/${Game.rounds()} oynandı</small></div><div class="fixtures">${fixtures}</div>${UI.moreBtn('fix', 'Tüm fikstür')}</section>` : ''}`;
  },

  // Lig fikstür satırı
  fxRow(round, i, f, myRes, res, name, clubOf) {
    const s = Game.state;
    const r = myRes.find((x) => x.round === i);
    const k = r ? res(r, s.clubId) : null;
    return `<div class="mc ${i === s.season.round ? 'cur' : ''} ${r ? 'played' : ''}">
        <span class="wk">${i + 1}</span>
        <div class="mc-t h"><span class="nm-l">${U.esc(name(f[0]))}</span><span class="nm-s">${U.esc(clubOf(f[0]).short)}</span>${UI.shirt(clubOf(f[0]))}</div>
        <div class="mc-s ${k ? 'r-' + k : ''}">${r ? `${r.hs} - ${r.as}` : i === s.season.round ? (s.pendingCup ? 'SONRA' : 'SIRADA') : '-'}</div>
        <div class="mc-t">${UI.shirt(clubOf(f[1]))}<span class="nm-l">${U.esc(name(f[1]))}</span><span class="nm-s">${U.esc(clubOf(f[1]).short)}</span></div>
      </div>`;
  },

  // Avrupa ve ülke kupası maçların: oynandığı haftanın lig maçından önce gösterilir
  cupFixtures() {
    const s = Game.state, me = s.clubId, out = {};
    if (!s.cups || Game.inStreet()) return out;
    const w = s.world;
    const nm = (cup, id) => (w.clubs[id] ? w.clubs[id].name : id) + (cup.youth ? ' U19' : '');
    const sh = (id) => (w.clubs[id] ? w.clubs[id].short : id);
    const abbr = (cup) => ({ ucl: 'ŞK', uel: 'FK', uecl: 'KK', csa: 'GA', ccc: 'KA', acl: 'AŞ', ygl: 'U19' }[cup.id] || 'KUP');
    Object.values(s.cups).forEach((cup) => {
      if (!!cup.youth !== Game.isYouth() || !Cups.everIn(s, cup)) return;
      const wk = Cups.weeks(Game.rounds(), cup);
      const th = CompTheme.get(cup.youth ? 'ygl' : cup.dom ? 'dom' : cup.id);
      const swiss = cup.fmt === 'swiss', mds = cup.mds || 8;
      // eleme turlarının adları (lig aşamasından sonra)
      const koBase = swiss ? (mds === 8 ? ['Play-off', 'Son 16', 'Çeyrek Final', 'Yarı Final', 'Final'] : ['Çeyrek Final', 'Yarı Final', 'Final']) : null;
      // çift maçlı kupada final dışındaki her eleme turu iki hafta sürer
      const koNames = !swiss ? null : cup.legs2 ? koBase.flatMap((n) => (n === 'Final' ? [n] : [`${n} · İlk maç`, `${n} · Rövanş`])) : koBase;
      const koPos = (st) => (st === 'po' ? 0 : mds === 8 ? 1 + Math.round(Math.log2(16 / st)) : Math.round(Math.log2(8 / st)));
      const swissIdx = (st, leg) => (typeof st === 'string' && st.startsWith('md') ? +st.slice(2) - 1 : mds + (cup.legs2 ? 2 * koPos(st) + ((leg || 1) - 1) : koPos(st)));
      const row = (idx, h, a, score, kls, stage) => {
        const at = wk[idx];
        if (at == null) return;
        const team = (id) => (id ? `<span class="nm-l">${U.esc(nm(cup, id))}</span><span class="nm-s">${U.esc(sh(id))}</span>` : '<span class="nm-l">Kura</span><span class="nm-s">?</span>');
        const shirt = (id) => (id ? UI.shirt(w.clubs[id] || Game.club()) : '<span class="tbd-shirt">?</span>');
        (out[at] = out[at] || []).push(`<div class="mc cupfx ${kls}" style="${CompTheme.vars(th)}">
          <span class="wk ck">${abbr(cup)}</span>
          <div class="mc-t h">${team(h)}${shirt(h)}</div>
          <div class="mc-s ${kls}">${score}</div>
          <div class="mc-t">${shirt(a)}${team(a)}</div>
          <small class="mc-cup">${U.esc(cup.name.replace('Avrupa ', ''))} · ${U.esc(stage)}</small>
        </div>`);
      };
      const mine = cup.log.filter((m) => m.h === me || m.a === me);
      mine.forEach((m, i) => {
        const idx = swiss ? swissIdx(m.stage, m.leg) : i;
        const gf = m.h === me ? m.hs : m.as, ga = m.h === me ? m.as : m.hs;
        const k = m.w ? (m.w === me ? 'W' : 'L') : gf > ga ? 'W' : gf < ga ? 'L' : 'D';
        const st0 = typeof m.stage === 'string' && m.stage.startsWith('md') ? `Lig aşaması ${m.stage.slice(2)}. maç` : m.stage === 'po' ? 'Play-off' : STAGE_NAMES[m.stage] || '';
        const stage = m.leg ? `${st0} · ${m.leg === 2 ? `Rövanş · Toplam ${m.agg[0]}-${m.agg[1]}` : 'İlk maç'}` : st0;
        row(idx, m.h, m.a, `${m.hs} - ${m.as}${m.pens ? ' (p)' : ''}`, `played r-${m.leg === 1 ? (gf > ga ? 'W' : gf < ga ? 'L' : 'D') : k}`, stage);
      });
      if (cup.winner) return;
      const waitR16 = swiss && cup.phase === 'po' && cup.direct.includes(me);
      if (!Cups.inCup(s, cup) && !waitR16) return;
      const cur = s.pendingCup === cup.id;
      let from;
      if (waitR16) from = cup.legs2 ? mds + 2 : cup.stage + 1;
      else if (swiss && cup.phase === 'league') {
        // lig aşamasının kalan bütün maçları baştan belli
        for (let k = cup.md; k < mds; k++) {
          const f = (cup.fx[k] || []).find(([h, a]) => h === me || a === me);
          if (f) row(k, f[0], f[1], cur && k === cup.md ? 'SIRADA' : '-', cur && k === cup.md ? 'cur' : 'next', `Lig aşaması ${k + 1}. maç`);
        }
        from = mds;
      } else {
        const op = Cups.opponent(s, cup);
        if (op) row(cup.stage, op.h, op.a, cur ? 'SIRADA' : '-', cur ? 'cur' : 'next', op.stage);
        from = cup.stage + 1;
      }
      // sonraki eleme turları: rakip henüz belli değil
      for (let idx = from; idx < wk.length; idx++) {
        const stage = swiss ? koNames[idx - mds] : STAGE_NAMES[cup.alive.length >> (idx - cup.stage)];
        if (!stage) continue;
        row(idx, me, null, '-', 'tbd', `${stage} · tur atlarsan`);
      }
    });
    return out;
  },

  // Sekme içi görünüm seçici (premium segment)
  viewNav(key, items) {
    const cur = UI[key] || items[0][0];
    return `<nav class="vnav" role="tablist">${items.map(([k, ic, l]) => `<button role="tab" class="${k === cur ? 'on' : ''}" data-vnav="${key}:${k}">${Icon(ic)}<span>${l}</span></button>`).join('')}</nav>`;
  },

  // Gol ve asist krallığı (tek kart, sekmeli)
  kings(lg, name, clubOf, title) {
    const me = Player.fullName(Game.p);
    const tab = UI.kingTab || 'g';
    const list = tab === 'g' ? World.topScorers(lg, 10) : World.topAssists(lg, 10);
    const unit = tab === 'g' ? 'gol' : 'asist';
    const max = list.length ? list[0].g : 1;
    const lead = list[0];
    return `<section class="card kings">
      <div class="card-h"><span>${Icon(tab === 'g' ? 'ball' : 'boot')} ${tab === 'g' ? 'Gol Krallığı' : 'Asist Krallığı'}</span>
        <div class="seg kseg"><button class="${tab === 'g' ? 'on' : ''}" data-king="g">Gol</button><button class="${tab === 'a' ? 'on' : ''}" data-king="a">Asist</button></div></div>
      <small class="muted">${U.esc(title || '')}</small>
      ${lead ? `<div class="k-lead ${lead.name === me ? 'me' : ''}" style="--c1:${clubOf(lead.club).c1};--c2:${clubOf(lead.club).c2}">
        <div class="k-crown">1</div>${UI.shirt(clubOf(lead.club), 'big')}
        <div class="k-id"><b>${U.esc(lead.name)}</b><small>${U.esc(name(lead.club))}</small></div>
        <div class="k-num"><b>${lead.g}</b><small>${unit}</small></div>
      </div>
      <div class="k-list">${list.slice(1).map((x, i) => `<div class="k-row ${x.name === me ? 'me' : ''}">
        <span class="k-rk r${i + 2}">${i + 2}</span>${UI.shirt(clubOf(x.club))}
        <div class="k-t"><b>${U.esc(x.name)}</b><small>${U.esc(name(x.club))}</small><i class="k-bar"><i style="width:${(x.g / max) * 100}%"></i></i></div>
        <b class="k-v">${x.g}</b></div>`).join('')}</div>` : `<p class="muted">Henüz ${unit} yok.</p>`}
    </section>`;
  },

  table(tbl, name, hl) {
    return `<table class="tbl"><tr><th>#</th><th class="l">Takım</th><th>O</th><th>G</th><th>B</th><th>M</th><th>A</th><th>Y</th><th>AV</th><th>P</th></tr>
      ${tbl.map((r, i) => `<tr class="${r.id === hl ? 'hl' : ''}"><td>${i + 1}</td><td class="l">${U.esc(name(r.id))}</td><td>${r.p}</td><td>${r.w}</td><td>${r.d}</td><td>${r.l}</td><td>${r.gf}</td><td>${r.ga}</td><td>${r.gf - r.ga}</td><td><b>${r.pts}</b></td></tr>`).join('')}
    </table>`;
  },

  scorers(lg, name) {
    const me = Player.fullName(Game.p);
    const list = World.topScorers(lg, 12);
    if (!list.length) return '<div class="muted">Henüz gol atılmadı.</div>';
    return `<table class="tbl">${list.map((x, i) => `<tr class="${x.name === me ? 'hl' : ''}"><td>${i + 1}</td><td class="l">${U.esc(x.name)}<small class="muted"> ${U.esc(name(x.club))}</small></td><td><b>${x.g}</b></td></tr>`).join('')}</table>`;
  },

  squad() {
    const s = Game.state, p = s.player;
    if (Game.inStreet()) return `<section class="card"><div class="card-h"><span>${Icon('squad')} Henüz bir kulübün yok</span></div><p class="muted">Önce mahalle maçında kendini göster. Scout seni bir altyapıya götürünce takımın ve ligin burada görünecek.</p></section>`;
    const club = Game.club();
    const me = { n: Player.fullName(p), pos: p.position, r: Player.overall(p), age: p.age, me: true, num: p.shirt };
    Shirt.map();
    const roster = Game.teamRoster(s.clubId).slice();
    const all = roster.concat([me]);
    const posL = { GK: 'Kaleci', DF: 'Defans', MF: 'Orta Saha', FW: 'Forvet' };
    const posS = { GK: 'KL', DF: 'DF', MF: 'OS', FW: 'FV' };
    // İlk 11: 4-3-3, her mevkide en güçlüler (sen ilk 11 adayıysan dahil)
    const role = Game.roleFor(Player.overall(p, true), Game.teamRating(s.clubId), Game.isYouth(), true);
    const need = { GK: 1, DF: 4, MF: 3, FW: 3 };
    const xi = {};
    Object.keys(need).forEach((k) => {
      let pool = roster.filter((x) => x.pos === k).sort((x, y) => y.r - x.r);
      if (k === p.position && role === 'starter') pool = [me].concat(pool);
      xi[k] = pool.slice(0, need[k]);
    });
    const inXi = new Set(Object.values(xi).flat());
    const bench = all.filter((x) => !inXi.has(x)).sort((x, y) => ({ GK: 0, DF: 1, MF: 2, FW: 3 }[x.pos] - { GK: 0, DF: 1, MF: 2, FW: 3 }[y.pos]) || y.r - x.r);
    const rows = { FW: 18, MF: 42, DF: 66, GK: 88 };
    const chip = (x, left, top) => `
      <div class="pp ${x.me ? 'me' : ''}" style="left:${left}%;top:${top}%">
        <div class="pp-shirt">${UI.shirt(club, 'big')}<i>${x.num}</i></div>
        <b>${U.esc(x.me ? 'SEN' : x.n.split(' ').slice(-1)[0])}${x.me && Captain.is() ? ' <i class="armband sm">C</i>' : ''}</b>
        <span class="${UI.statColor(x.r)}">${x.r}</span>
      </div>`;
    let pitch = '';
    Object.keys(xi).forEach((k) => {
      const list = xi[k];
      list.forEach((x, i) => { pitch += chip(x, ((i + 1) / (list.length + 1)) * 100, rows[k]); });
    });
    const sorted = all.slice().sort((x, y) => y.r - x.r);
    const myRank = sorted.indexOf(me) + 1;
    const avg = (arr) => Math.round(arr.reduce((t, x) => t + x.r, 0) / Math.max(1, arr.length));
    const lineAvg = (k) => avg(all.filter((x) => x.pos === k));
    const tbl = World.sortedTable(Game.league());
    const pos = tbl.findIndex((r) => r.id === s.clubId) + 1;
    const top = sorted[0];
    return `
      <section class="card sq-head" style="--c1:${club.c1};--c2:${club.c2}">
        <div class="sq-id">${UI.shirt(club, 'big')}<div><h2>${U.esc(Game.teamName())}</h2><small>${U.esc(Game.leagueName())}</small></div></div>
        <div class="sq-stats">
          <div><span>Takım gücü</span><b>${Game.teamRating(s.clubId)}</b></div>
          <div><span>Lig sırası</span><b>${pos}.</b></div>
          <div><span>Kadrodaki yerin</span><b>${myRank}/${all.length}</b></div>
          <div><span>Durumun</span><b class="role-${role}">${{ starter: "İlk 11", bench: 'Yedek', out: 'Kadro dışı' }[role]}</b></div>
        </div>
        <div class="sq-lines">${['FW', 'MF', 'DF', 'GK'].map((k) => `<div><span>${posL[k]}</span>${UI.bar(lineAvg(k), UI.statColor(lineAvg(k)))}<b>${lineAvg(k)}</b></div>`).join('')}</div>
        ${top ? `<p class="muted sq-note">Takımın en iyisi: <b>${top.me ? `Sen (${U.esc(top.n)})` : U.esc(top.n)}</b> (${top.r})${top.star ? ' · yıldız oyuncu' : ''}</p>` : ''}
      </section>
      <div class="grid2">${Captain.card()}${Shirt.card()}</div>
      <div class="grid2 sq-grid">
        <section class="card">
          <div class="card-h"><span>${Icon('squad')} Muhtemel İlk 11</span><small class="muted">4-3-3</small></div>
          <div class="formation">${pitch}</div>
        </section>
        <section class="card">
          <div class="card-h"><span>${Icon('team')} Yedekler ve Rotasyon</span><small class="muted">${bench.length} oyuncu</small></div>
          <div class="bench">${bench.map((x) => `
            <div class="bc ${x.me ? 'me' : ''}">
              <div class="pp-shirt">${UI.shirt(club, 'big')}<i>${x.num}</i></div>
              <div class="bc-t"><b>${U.esc(x.me ? x.n + ' (SEN)' : x.n)}</b><small>${posL[x.pos]} · ${x.age || '-'} yaş${x.star ? ' · yıldız' : ''}</small></div>
              <span class="pos">${posS[x.pos]}</span>
              <b class="rt ${UI.statColor(x.r)}">${x.r}</b>
            </div>`).join('')}</div>
        </section>
      </div>`;
  },

  // o (1.0.24 telefon): { tabs: gösterilecek reyonlar, luxCats: yaşam tarzı reyonundaki kategoriler, excl: gösterilmeyecek ürünler, title }
  shop(o) {
    const p = Game.p;
    const ageBand = p.age <= 12 ? 'Çocuk' : p.age <= 17 ? 'Genç' : 'Profesyonel';
    const allowed = o && o.tabs;
    let tab = UI.shopTab || 'bag';
    if (allowed && !allowed.includes(tab)) tab = allowed[0];
    const cats = {
      boots: ['boot', 'Kramponlar', 'Tek krampon giyilir (en iyisi) · 30-40 maçta eskir'],
      gear: ['gear', 'Antrenman Ekipmanı', 'Antrenman gelişimini artırır (en iyisi geçerli)'],
      food: ['food', 'Beslenme', 'Haftalık enerji yenilenmesi (en iyisi geçerli)'],
      life: ['smile', 'Hobi ve Eğlence', 'Her hafta moral (hepsi birikir)'],
      ride: ['fast', 'Ulaşım', 'Moral ve ün (hepsi birikir)'],
      style: ['star', 'Stil ve Lüks', 'Ün ağırlıklı (hepsi birikir)'],
      balls: ['ball', 'Kozmetik Toplar', 'Maçta ve antrenmanda kullandığın top'],
    };
    const tabs = [['bag', 'bolt', 'Çanta'], ['cons', 'heart', 'Bakım'], ['kit', 'boot', 'Ekipman'], ['lux', 'star', 'Yaşam Tarzı'], ['balls', 'ball', 'Toplar']].filter(([k]) => !allowed || allowed.includes(k));
    const excl = (o && o.excl) || [];
    const card = (art, color, name, desc, right, cls = '', skin) => `
      <div class="sh-item ${cls}">
        <div class="sh-art">${skin ? `<img class="ball-thumb" alt="" src="${Balls.thumb(BALL_STYLES[skin], 96)}">` : ShopArt.svg(art, color)}</div>
        <div class="sh-t"><b>${U.esc(name)}</b><small>${U.esc(desc)}</small></div>
        <div class="sh-act">${right}</div>
      </div>`;
    const itemsOf = (c) => {
      const list = ITEMS.filter((i) => i.cat === c && !excl.includes(i.id) && (p.items.includes(i.id) || (p.age >= i.minAge && (!i.maxAge || p.age <= i.maxAge)))).sort((a, b) => a.price - b.price);
      const locked = ITEMS.filter((i) => i.cat === c && !excl.includes(i.id) && i.minAge > p.age && !p.items.includes(i.id)).sort((x, y) => x.minAge - y.minAge).slice(0, 2);
      if (!list.length && !locked.length) return '';
      const owned = list.filter((i) => p.items.includes(i.id)).length;
      const body = (c === 'balls' ? card(null, null, 'Lig Topu', 'Her ligin ve turnuvanın kendi topu', !p.ballSkin ? `<span class="tag own">${Icon('star')} Kullanılıyor</span>` : '<button class="btn btn-ghost btn-buy" data-ball="">Kullan</button>', !p.ballSkin ? 'own' : '', 'tr') : '') + list.map((it) => {
        const own = p.items.includes(it.id);
        let right = own ? `<span class="tag own">${Icon('star')} Sende</span>` : `<button class="btn btn-buy" data-buy="${it.id}" ${p.money < it.price ? 'disabled' : ''}>${U.money(it.price)}</button>`;
        if (own && it.cat === 'boots') {
          const life = Player.bootLife(p, it.id);
          const on = Player.activeBoot(p) === it;
          right = `<span class="tag own ${life <= 5 ? 'warn' : ''}">${on ? Icon('star') + ' Giyiliyor' : 'Yedek'} · ${life} maç</span>`;
        }
        const desc = it.cat === 'boots' && !own ? `${it.desc} · 30-40 maç dayanır` : it.desc;
        if (own && it.skin) right = p.ballSkin === it.skin ? `<span class="tag own">${Icon('star')} Kullanılıyor</span>` : `<button class="btn btn-ghost btn-buy" data-ball="${it.skin}">Kullan</button>`;
        return card(it.art, ShopArt.tierColor(it.price), it.name, desc, right, own ? 'own' : '', it.skin);
      }).join('') + locked.map((it) => card(it.art, '#5d6878', it.name, `${it.minAge} yaşında açılır`, `<span class="tag">${U.money(it.price)}</span>`, 'locked', it.skin)).join('');
      const [ic, tt, d] = cats[c];
      return `<div class="sh-sec"><div class="sh-sec-h">${Icon(ic)}<span><b>${tt}</b><small>${d}</small></span><em>${owned}/${list.length}</em></div><div class="sh-grid">${body}</div></div>`;
    };
    let body = '';
    if (tab === 'bag') {
      body = Object.keys(Shop.STOCK).map((id) => {
        const c = CONSUMABLES.find((x) => x.id === id);
        if (!c || !Shop.available(c)) return '';
        const n = Shop.stock(id), max = Shop.STOCK[id], price = Shop.price(c), room = max - n;
        const fill = Math.min(room, 5);
        const canUse = n > 0 && (id !== 'physio' || p.injuryWeeks > 0);
        return `<div class="bag-item">
          <div class="sh-art">${ShopArt.svg(c.art, '#4fb3ff')}</div>
          <div class="bag-t"><b>${U.esc(c.name)}</b><small>${U.esc(c.desc)}</small>
            <div class="bag-pips">${Array.from({ length: max }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}<em>${n}/${max}</em></div></div>
          <div class="bag-act">
            <button class="btn btn-buy" data-stbuy="${id}:1" ${room < 1 || p.money < price ? 'disabled' : ''}>+1 · ${U.money(price)}</button>
            ${fill > 1 ? `<button class="btn btn-ghost btn-buy" data-stbuy="${id}:${fill}" ${p.money < price * fill ? 'disabled' : ''}>+${fill} · ${U.money(price * fill)}</button>` : ''}
            <button class="btn btn-ghost btn-buy" data-stuse="${id}" ${canUse ? '' : 'disabled'}>Kullan</button>
          </div>
        </div>`;
      }).join('') + '<p class="muted bag-note">Çantandaki ürünleri Merkez › Haftalık Plan\'dan mağazaya gelmeden kullanabilirsin.</p>';
    } else if (tab === 'cons') {
      body = `<div class="sh-grid">${CONSUMABLES.filter((c) => Shop.available(c) && !Shop.STOCK[c.id]).map((c) => {
        const used = Shop.usedThisSeason(c), price = Shop.price(c);
        return card(c.art, '#4fb3ff', c.name, c.desc, used ? '<span class="tag">Bu sezon kullandın</span>' : `<button class="btn btn-buy" data-use="${c.id}" ${p.money < price ? 'disabled' : ''}>${U.money(price)}</button>`);
      }).join('')}</div>`;
    } else if (tab === 'kit') body = ['boots', 'gear', 'food'].map(itemsOf).join('');
    else if (tab === 'lux') body = ((o && o.luxCats) || ['life', 'ride', 'style']).map(itemsOf).join('');
    else body = itemsOf('balls');
    return `${typeof Premium !== 'undefined' && !o ? Premium.card() : ''}
      <section class="card shop-head">
        <div class="card-h"><span>${Icon('shop')} ${(o && o.title) || 'Mağaza'}</span><span class="tag">${ageBand} reyonu · ${p.age} yaş</span></div>
        <div class="shop-wallet">${Icon('wallet')}<span><small>Bakiyen</small><b>${U.money(p.money)}</b></span><span><small>Eşyaların</small><b>${p.items.length}</b></span><span><small>Çanta</small><b>${Shop.stock('drink')} + ${Shop.stock('physio')}</b></span></div>
        ${tabs.length > 1 ? `<nav class="sh-tabs">${tabs.map(([k, ic, l]) => `<button class="${k === tab ? 'on' : ''}" data-shtab="${k}">${Icon(ic)}<span>${l}</span></button>`).join('')}</nav>` : ''}
      </section>
      <section class="card shop-body">${body || '<p class="muted">Bu reyonda şimdilik ürün yok.</p>'}</section>`;
  },

  // Haftalık plandaki çanta: stoklu ürünleri mağazaya gitmeden kullan
  stockBar() {
    const p = Game.p;
    if (typeof Shop === 'undefined' || Game.inStreet()) return '';
    const item = (id, ic, label) => {
      const c = CONSUMABLES.find((x) => x.id === id);
      if (!c || !Shop.available(c)) return '';
      const n = Shop.stock(id), price = Shop.price(c);
      const canUse = n > 0 && (id !== 'physio' || p.injuryWeeks > 0);
      return `<div class="stk">
        <button class="stk-use" data-stuse="${id}" ${canUse ? '' : 'disabled'}>${Icon(ic)}<span>${label}</span><b>${n}/${Shop.STOCK[id]}</b></button>
        <button class="stk-buy" data-stbuy="${id}:1" ${n >= Shop.STOCK[id] || p.money < price ? 'disabled' : ''} aria-label="Satın al">+1 Al · ${U.money(price)}</button>
      </div>`;
    };
    return `<div class="lbl">Çantan <small>dokun ve kullan</small></div><div class="stockbar">${item('drink', 'bolt', 'Enerji İçeceği')}${item('physio', 'injury', 'Fizyoterapi')}</div>`;
  },

  career() {
    const p = Game.p, t0 = p.totals;
    // özet: profesyonel kariyer başladıysa profesyonel sayılar, altyapı ayrı tabloda
    const sp = typeof CStats !== 'undefined' ? CStats.split(p) : null;
    const t = sp && sp.y.apps && sp.pro.apps ? Object.assign({}, t0, sp.pro) : t0;
    const hist = p.history.slice().reverse();
    return `${typeof CStats !== 'undefined' ? CStats.card() : ''}${typeof Pers !== 'undefined' ? Pers.card() : ''}${typeof Traits !== 'undefined' ? Rival.card() + Peers.card() + Traits.card() + Records.card() : ''}
      <div class="card">
        <div class="card-h"><span>${Icon('career')} Kariyer Özeti</span></div>
        <div class="ms-grid big">
          <div><span>Maç</span><b>${t.apps}</b></div>
          <div><span>Gol</span><b>${t.goals}</b></div>
          <div><span>Asist</span><b>${t.assists}</b></div>
          <div><span>Ort. Reyting</span><b>${t.apps ? (t.ratingSum / t.apps).toFixed(2) : '-'}</b></div>
          <div><span>Maçın Adamı</span><b>${t0.motm}</b></div>
          ${p.position === 'GK' && typeof CStats !== 'undefined' ? (() => { const c = CStats.ensure(p); return `<div><span>Gol Yemeden Biten Maç</span><b>${c.cs || 0}</b></div><div><span>Kurtarış</span><b>${c.sv || 0}</b></div><div><span>Penaltı Kurtarışı</span><b>${c.ps || 0}</b></div>`; })() : ''}
          <div><span>Milli Maç</span><b>${p.intl.caps} (${p.intl.goals} gol)</b></div>${['U21', 'U19'].filter((c) => p.intlY && p.intlY[c]).map((c) => `<div><span>${c} Milli Maç</span><b>${p.intlY[c].caps} (${p.intlY[c].goals} gol)</b></div>`).join('')}
          ${Game.inStreet() ? '' : `<div${typeof Market !== 'undefined' ? ' class="mv-tap" data-mvopen role="button"' : ''}><span>Piyasa Değeri</span><b>${U.val(Game.marketValue(p))}</b></div>`}
          ${p.best && p.best.fee ? `<div><span>Rekor Bonservis</span><b>${U.val(p.best.fee)}</b></div>` : ''}
        </div>
        ${sp ? CStats.splitHtml(p) : ''}
      </div>
      <div class="card">
        <div class="card-h"><span>${Icon('table')} Sezonlar</span></div>
        <div class="seasons">${[UI.liveSeason()].concat(hist).filter(Boolean).map((h) => {
          const tro = p.trophies.filter((t) => t.startsWith(`${h.year}:`)).map((t) => U.plain(t.split(': ').slice(1).join(': ')).replace(/\s*\(\d+\)$/, ''));
          const tr = (p.transfers || []).filter((x) => x.y === h.year);
          return `<div class="sn ${h.live ? 'live' : ''}">
            <div class="sn-y"><b>${h.year}</b><small>${h.age} yaş</small>${h.live ? '<small class="live-dot">canlı</small>' : ''}</div>
            <div class="sn-c"><b>${U.esc(h.club)}</b><small>${U.esc(h.league)}${h.pos ? ` · <em>${h.pos}.</em>` : ''}</small></div>
            <div class="sn-st"><span><b>${h.apps}</b><small>Maç</small></span>${h.cs != null ? `<span><b>${h.cs}</b><small>GY</small></span><span><b>${h.sv}</b><small>Kurt.</small></span>` : `<span><b>${h.goals}</b><small>Gol</small></span><span><b>${h.assists}</b><small>Asist</small></span>`}<span><b>${h.avg ? h.avg.toFixed(1) : '-'}</b><small>Ort.</small></span><span class="ovr"><b>${h.ovr}</b><small>Güç</small></span></div>
            ${tro.length || h.europe || tr.length ? `<div class="hist-tro">${tro.map((t) => `<span>${U.esc(t)}</span>`).join('')}${h.europe ? `<span class="eu">${U.esc(h.europe)} bileti</span>` : ''}${tr.map((x) => `<span class="tf">${U.esc(x.to)} · ${x.fee ? U.val(x.fee) : 'bonservissiz'}</span>`).join('')}</div>` : ''}
          </div>`;
        }).join('')}</div>
      </div>
      <section class="card">
        <div class="card-h"><span>${Icon('career')} Kupa Vitrini</span><small class="muted">${p.trophies.length} kupa ve ödül</small></div>
        <div class="cabinet">${p.trophies.length ? p.trophies.slice().reverse().map((x) => {
          const [yr, ...rest] = U.plain(x).split(':');
          const txt = rest.join(':').trim();
          return `<div class="trophy">${Trophy.svg(Trophy.kind(txt))}<b>${U.esc(txt.replace(/\s*\(\d+\)$/, ''))}</b><small>${U.esc(yr)}</small></div>`;
        }).join('') : '<div class="cab-empty">Vitrin şimdilik boş. İlk kupan burada parlayacak.</div>'}</div>
      </section>
      <section class="card">
        <div class="card-h"><span>${Icon('star')} Maçın Adamı Ödülleri</span><small class="muted">${p.totals.motm} ödül</small></div>
        ${(p.motmAwards || []).length ? `<div class="motm-shelf">${p.motmAwards.slice(-12).reverse().map((m) => `<div class="motm-mini">${Trophy.svg('motm')}<b>${m.r.toFixed(1)}</b><small>${m.y} · ${U.esc(m.opp)}</small><small>${m.g} gol · ${m.a} asist</small></div>`).join('')}</div>` : '<div class="cab-empty">Maçın adamı seçildiğinde yıldız kupan burada sergilenir.</div>'}
      </section>
      <section class="card">
        <div class="card-h"><span>${Icon('star')} Başarımlar</span><small class="muted">${Object.keys(p.ach || {}).length}/${ACHIEVEMENTS.length}</small></div>
        ${UI.bar((Object.keys(p.ach || {}).length / ACHIEVEMENTS.length) * 100, 'c-mid')}
        <div class="ach-cats">${ACH_CATS.map((c) => {
          const list = ACHIEVEMENTS.filter((a) => a.cat === c.id);
          const got = list.filter((a) => (p.ach || {})[a.id]).length;
          return `<details class="ach-cat"><summary><b>${c.l}</b><span class="muted">${got}/${list.length}</span><i class="ach-prog"><i style="width:${(got / list.length) * 100}%"></i></i></summary>
            <div class="medals">${list.map((a) => {
              const y = (p.ach || {})[a.id];
              return `<div class="medal ${y ? 'got' : ''}" title="${U.esc(a.desc)}">${Trophy.medal(a.tier, !!y)}<b>${U.esc(a.name)}</b><small>${y ? y : U.esc(a.desc)}</small></div>`;
            }).join('')}</div></details>`;
        }).join('')}</div>
      </section>
`;
  },

  // Puan verme ve görüş bildirme: mutsuz oyuncu 1 yıldız yerine bize yazabilsin
  feedbackCard() {
    const C = window.Capacitor;
    const plat = C && C.isNativePlatform && C.isNativePlatform() ? C.getPlatform() : 'web';
    const rate = plat === 'ios' ? 'https://apps.apple.com/app/id6819292902?action=write-review'
      : plat === 'android' ? 'https://play.google.com/store/apps/details?id=app.vercel.starfoot.twa' : '';
    const ver = typeof APP_VER !== 'undefined' ? APP_VER : '';
    const body = encodeURIComponent(`\n\n---\nStarFoot ${ver} · ${plat} · ${I18N.lang}`);
    return `<section class="card settings fb-card">
      <div class="card-h"><span>${Icon('star')} StarFoot'u birlikte büyütelim</span></div>
      <p class="muted">Oyunu sevdiysen bir puan bırakman bizim için çok değerli. Bir şey eksik ya da hatalıysa önce bize yaz, hemen düzeltelim.</p>
      <div class="set-links">
        ${rate ? `<a class="btn btn-play" href="${rate}" target="_blank" rel="noopener" data-fb="rate">${Icon('star')} Puan ver</a>` : ''}
        <a class="btn btn-ghost" href="mailto:arda@bagce.dev?subject=${encodeURIComponent(`StarFoot görüş (${ver})`)}&body=${body}" data-fb="mail">${Icon('mail')} Öneri / hata bildir</a>
      </div>
    </section>`;
  },

  // Profil › Ayarlar: dil, zorluk, oynanış, Premium, gizlilik, oyun yönetimi
  settings() {
    const s = Game.state, p = s.player;
    const row = (label, sub, ctrl) => `<div class="set-row"><span><b>${label}</b>${sub ? `<small>${sub}</small>` : ''}</span>${ctrl}</div>`;
    const appVer = (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()) ? `StarFoot ${typeof APP_VER !== 'undefined' ? APP_VER : ''}` : 'StarFoot (web)';
    return `
      <section class="card settings">
        <div class="card-h"><span>${Icon('sound')} Ses ve titreşim</span></div>
        <label class="drill-tg"><input type="checkbox" id="mus-tg" ${typeof Sfx !== 'undefined' && Sfx.mus ? 'checked' : ''}><span><b>Müzik</b><small>Menülerde arka plan müziği. Maçta tribün sesi öne çıkar.</small></span></label>
        <label class="drill-tg"><input type="checkbox" id="sfx-tg" ${typeof Sfx !== 'undefined' && Sfx.on ? 'checked' : ''}><span><b>Ses efektleri</b><small>Tribün, düdük, vuruş ve gol sesleri.</small></span></label>
        <label class="drill-tg"><input type="checkbox" id="hap-tg" ${typeof Sfx !== 'undefined' && Sfx.hap ? 'checked' : ''}><span><b>Titreşim</b><small>Golde, vuruşta ve kritik anlarda telefon titrer.</small></span></label>
      </section>
      <section class="card settings">
        <div class="card-h"><span>${Icon('cog')} Genel</span></div>
        ${row('Para birimi', `Otomatik: telefonun bölgesine göre (${U.CUR[U.curAuto()].sym})`, `<div class="seg" data-noi18n>${[['', 'Oto'], ['TRY', '₺'], ['USD', '$'], ['EUR', '€'], ['GBP', '£']].map(([k, l]) => { let cur = ''; try { cur = localStorage.getItem('starfoot_cur') || ''; } catch (e) { /* yok */ } return `<button data-setcur="${k}" class="${cur === k ? 'on' : ''}">${l}</button>`; }).join('')}</div>`)}
        ${row('Dil / Language', '', `<select class="lang-sel" data-setlang data-noi18n>${Object.entries(I18N.LANGS).map(([k, n]) => `<option value="${k}"${k === I18N.lang ? ' selected' : ''}>${n}</option>`).join('')}</select>`)}
        ${row('Zorluk', DIFFS[s.difficulty || 'normal'].d, `<div class="seg">${Object.entries(DIFFS).map(([k, v]) => `<button data-setdiff="${k}" class="${k === (s.difficulty || 'normal') ? 'on' : ''}">${v.l}</button>`).join('')}</div>`)}
        ${typeof Hub !== 'undefined' ? `<label class="drill-tg"><input type="checkbox" id="hub-tg" ${Hub.classic() ? 'checked' : ''}><span><b>Klasik ana ekran</b><small>Eski ana ekranı kullan: bütün bölümler tek sayfada, aşağı kaydırarak.</small></span></label>` : ''}
        ${typeof SFA !== 'undefined' ? `<label class="drill-tg"><input type="checkbox" id="sfa-tg" ${SFA.off() ? '' : 'checked'}><span><b>Menü animasyonları</b><small>Sekme geçişleri, kartların girişi, düğme efektleri.</small></span></label>` : ''}
      </section>
      <section class="card settings">
        <div class="card-h"><span>${Icon('train')} Oynanış</span></div>
        ${typeof MiniGame !== 'undefined' && MiniGame.replayOn ? row('Gol tekrarı', 'Attığın golü ağır çekimde (0.75x) yeniden izle. Tekrarı "Geç" ile atlayabilirsin.', `<div class="seg">${[['on', 'Açık'], ['off', 'Kapalı']].map(([k, l]) => `<button data-replay="${k}" class="${(MiniGame.replayOn() ? 'on' : 'off') === k ? 'on' : ''}">${l}</button>`).join('')}</div>`) : ''}
        ${typeof MiniGame !== 'undefined' && MiniGame.style ? row('Vuruş tarzı', MiniGame.style() === 'aim' ? 'Dokunuş: geri çekip nişan al, sonra topun bir noktasına dokun. Yanlar falso, alt kısım aşırtma verir.' : 'StarFoot: geri çek ve bırak; çizginin yönü falsoyu belirler.', `<div class="seg">${[['swipe', 'StarFoot'], ['aim', 'Dokunuş']].map(([k, l]) => `<button data-shot="${k}" class="${MiniGame.style() === k ? 'on' : ''}">${l}</button>`).join('')}</div>`) : ''}
        ${typeof Perf !== 'undefined' ? (() => { const pf = Perf.pref(), cur = pf === '1' ? 'lite' : pf === '0' ? 'high' : 'auto';
          const d = cur === 'lite' ? 'Hafif: daha düşük çözünürlük ve az efekt. Eski telefonlarda akıcı oyun.' : cur === 'high' ? 'Yüksek: tam çözünürlük ve tüm efektler.' : (Perf.low ? 'Otomatik: telefonun için hafif mod açık.' : 'Otomatik: telefon yavaşsa grafikler kendiliğinden hafifler.');
          return row('Performans', d, `<div class="seg">${[['auto', 'Otomatik'], ['lite', 'Hafif'], ['high', 'Yüksek']].map(([k, l]) => `<button data-perf="${k}" class="${cur === k ? 'on' : ''}">${l}</button>`).join('')}</div>`); })() : ''}
        <label class="drill-tg"><input type="checkbox" id="drill-tg" ${s.drills !== false ? 'checked' : ''}><span><b>Antrenman mini oyunları</b><small>Odak statına göre çalışma oynanır. İyi oynarsan gelişim ×1,5'e kadar çıkar.</small></span></label>
        ${typeof Edit !== 'undefined' ? row('Editör', 'Lig, kulüp ve oyuncu isimlerini değiştir, düzenleme dosyası paylaş.', `<button class="btn btn-ghost" data-edopen>${Icon('pen')} Aç</button>`) : ''}
        ${typeof GKHelp !== 'undefined' && p && p.position === 'GK' ? `<label class="drill-tg"><input type="checkbox" id="gkhelp-tg" ${GKHelp.on() ? 'checked' : ''}><span><b>Kaleci ipuçları</b><small>Kaleci anlarında ne yapacağını anlatan yazılar. İlk 3 maçta açıktır.</small></span></label>` : ''}
        ${typeof Support !== 'undefined' ? Support.row() : ''}
        ${typeof WhatsNew !== 'undefined' ? row('Yenilikler', `${WN_VER} güncelleme notları`, '<button class="btn btn-ghost" data-wnopen>Göster</button>') : ''}
        ${typeof Notify !== 'undefined' && Notify.plugin() ? `<label class="drill-tg"><input type="checkbox" id="notif-tg" ${Notify.on() ? 'checked' : ''}><span><b>Bildirimler</b><small>Günlük ödül ve enerji hatırlatmaları.</small></span></label>` : ''}
      </section>
      ${typeof Cloud !== 'undefined' && (Cloud.pl || GC.pl) ? `<section class="card settings"><div class="card-h"><span>${Icon('save')} Yedek ve Game Center</span></div>${Cloud.card()}${GC.card()}</section>` : ''}
      <section class="card settings">
        <div class="card-h"><span>${Icon('save')} Kariyer</span><small class="muted">Oyun her hafta otomatik kaydedilir</small></div>
        <div class="row-btns">
          <button class="btn btn-ghost" data-sys="menu">${Icon('exit')} Ana Menü</button>
          ${p.age >= 33 ? `<button class="btn btn-ghost" data-sys="retire">${Icon('wave')} Emekli Ol</button>` : ''}
          <button class="btn btn-danger" data-sys="delete">${Icon('trash')} Kariyeri Sil</button>
        </div>
      </section>
      ${UI.feedbackCard()}
      <section class="card settings">
        <div class="card-h"><span>${Icon('shield')} Gizlilik</span></div>
        <div class="set-links">
          ${window.StarfootAds && window.StarfootAds.privacyRequired && window.StarfootAds.privacyRequired() ? `<button class="btn btn-ghost" data-adprivacy>${Icon('shield')} Reklam gizlilik seçenekleri</button>` : ''}
          <a class="btn btn-ghost" href="privacy.html" data-privacy>Gizlilik Politikası</a>
          <a class="btn btn-ghost" href="mailto:arda@bagce.dev?subject=StarFoot">Destek: arda@bagce.dev</a>
        </div>
        <p class="muted set-credits">Krediler: tribün sesleri Gregor Quendel (CC BY 4.0) · müzik "It Takes A Hero", Mjorlaja (CC0) · çim dokusu ambientCG (CC0)</p>
      </section>
      ${typeof Premium !== 'undefined' ? Premium.card() : ''}
      <p class="set-ver">${appVer}</p>`;
  },

  world() {
    const s = Game.state;
    const sel = UI.worldLeague || (s.world.leagues[Game.club().league] ? Game.club().league : 'TR1');
    const lg = s.world.leagues[sel];
    const selL = LEAGUES.find((l) => l.id === sel);
    const name = (id) => s.world.clubs[id].name;
    return `
      ${UI.viewNav('wView', [['league', 'table', 'Ligler'], ['nations', 'shield', 'Milli Takımlar'], ['stars', 'star', 'Yıldızlar']])}
      ${(UI.wView || 'league') === 'league' ? `
      ${UI.leaguePicker(sel)}
      <div class="grid2">
        <div class="card"><div class="card-h"><span>${Icon('table')} Puan Durumu</span><small class="muted">${U.esc(selL.name)}</small></div>${UI.table(World.sortedTable(lg), name, Game.isYouth() ? null : s.clubId)}</div>
        ${UI.kings(lg, name, (id) => s.world.clubs[id], selL.name)}
      </div>` : ''}
      ${UI.wView === 'nations' ? Nations.screen(s) : ''}
      ${UI.wView === 'stars' ? `${typeof Ballon !== 'undefined' ? Ballon.card() : ''}
      <section class="card">
        <div class="card-h"><span>${Icon('star')} Dönemin Yıldızları</span><small class="muted">${s.season.year}</small></div>
        <div class="scorers">${UI.topPlayers(25).map((x, i) => `<div class="scr ${x.me ? 'me' : ''}"><span class="rk">${i + 1}</span>${UI.shirt(s.world.clubs[x.club] || Game.club())}<div class="scr-t"><b>${U.esc(x.n)}${x.me ? ' (sen)' : ''}</b><small>${U.esc((s.world.clubs[x.club] || {}).name || '')} · ${x.age} yaş · ${{ GK: 'Kaleci', DF: 'Defans', MF: 'Orta Saha', FW: 'Forvet' }[x.pos]}</small></div><b class="g">${x.r}</b></div>`).join('')}</div>
      </section>` : ''}`;
  },

  // Dönemin en iyileri: efsaneler, kulüp kadrolarındaki en güçlü oyuncular ve sen
  topPlayers(n) {
    const s = Game.state, w = s.world;
    const out = Legends.active(w).map((x) => ({ n: x.n, r: x.r, club: x.L.club, age: x.age, pos: x.pos }));
    const seen = new Set(out.map((x) => x.n));
    Object.values(w.clubs).forEach((c) => {
      if (!LEAGUES.find((l) => l.id === c.league)) return;
      (c.roster || []).forEach((pl) => { if (pl.r >= 76 && !seen.has(pl.n)) { seen.add(pl.n); out.push({ n: pl.n, r: pl.r, club: c.id, age: pl.age, pos: pl.pos }); } });
    });
    if (!Game.inStreet() && !Game.isYouth()) out.push({ n: Player.fullName(s.player), r: Player.overall(s.player), club: s.clubId, age: s.player.age, pos: s.player.position, me: true });
    return out.sort((a, b) => b.r - a.r).slice(0, n);
  },

  // Lig seçici: varsayılan kapalı, ülkelere göre gruplu
  leaguePicker(sel) {
    const L = LEAGUES.find((l) => l.id === sel);
    const groups = {};
    LEAGUES.forEach((l) => { (groups[l.country] = groups[l.country] || []).push(l); });
    return `<details class="lpick" ${UI.lpickOpen ? 'open' : ''}>
      <summary><span class="lp-flag">${LEAGUE_CC[L.id]}</span><span class="lp-t"><small>${U.esc(L.country)}${L.level === 2 ? ' · 2. lig' : ''}</small><b>${U.esc(L.name)}</b></span><span class="lp-btn">Lig değiştir ${Icon('chevron')}</span></summary>
      <div class="lp-grid">${Object.entries(groups).map(([c, ls]) => `<div class="lp-c"><span><i class="lp-cc">${LEAGUE_CC[ls[0].id]}</i>${U.esc(c)}</span>${ls.map((l) => `<button class="${l.id === sel ? 'on' : ''}" data-wl="${l.id}">${U.esc(l.name)}${l.level === 2 ? ' <small>2. lig</small>' : ''}</button>`).join('')}</div>`).join('')}</div>
    </details>`;
  },

  bind(root) {
    if (typeof Life !== 'undefined') Life.bind(root);
    U.$$('[data-focus]', root).forEach((b) => (b.onclick = () => { Game.state.trainFocus = b.dataset.focus; Game.render(); }));
    U.$$('[data-act]', root).forEach((b) => (b.onclick = () => Game.act(b.dataset.act)));
    U.$$('[data-more]', root).forEach((b) => (b.onclick = () => { UI.more[b.dataset.more] = !UI.more[b.dataset.more]; Game.render(); }));
    const dtg = root.querySelector('#drill-tg');
    if (dtg) dtg.onchange = () => { Game.state.drills = dtg.checked; Game.save(); };
    const gtg = root.querySelector('#gkhelp-tg');
    if (gtg) gtg.onchange = () => GKHelp.set(gtg.checked);
    const stg = root.querySelector('#sfx-tg'), htg = root.querySelector('#hap-tg');
    if (stg) stg.onchange = () => { Sfx.setOn(stg.checked); if (stg.checked) Sfx.play('whistle'); };
    if (htg) htg.onchange = () => { Sfx.setHap(htg.checked); if (htg.checked) Sfx.buzz('medium'); };
    const mtg = root.querySelector('#mus-tg');
    if (mtg) mtg.onchange = () => Sfx.setMusic(mtg.checked);
    const sft = root.querySelector('#sfa-tg');
    if (sft) sft.onchange = () => SFA.setOff(!sft.checked);
    const hbt = root.querySelector('#hub-tg');
    if (hbt) hbt.onchange = () => { Hub.setClassic(hbt.checked); if (typeof SetSheet !== 'undefined' && SetSheet.close) SetSheet.close(); Game.render(); };
    U.$$('[data-go=match]', root).forEach((b) => (b.onclick = () => {
      const s = Game.state;
      if (s.ap > 0) {
        Game.modal(`<h3>Maça çıkılsın mı?</h3><p>Bu hafta kullanılmamış <b>${s.ap}</b> aksiyon hakkın var. Maça çıkarsan bu haklar kaybolacak.</p>`, [
          { t: 'Vazgeç', cls: 'btn-ghost' },
          { t: 'Maça Çık', fn: () => Game.playNext() },
        ]);
      } else Game.playNext();
    }));
    U.$$('[data-celeb]', root).forEach((b) => (b.onclick = () => { Game.p.celeb = b.dataset.celeb; Game.save(); Game.toast('Gol sevincin seçildi', 'good'); Game.render(); }));
    U.$$('[data-dialock]', root).forEach((b) => (b.onclick = () => Diamond.pitch(b.dataset.dialock)));
    U.$$('[data-post]', root).forEach((b) => (b.onclick = () => Social.open(b.dataset.post)));
    U.$$('[data-offer]', root).forEach((b) => (b.onclick = () => Game.acceptOffer(+b.dataset.offer)));
    U.$$('[data-reject]', root).forEach((b) => (b.onclick = () => { Game.state.offers = []; Game.save(); Game.render(); }));
    if (typeof TReq !== 'undefined') TReq.bind(root);
    U.$$('[data-buy]', root).forEach((b) => (b.onclick = () => {
      const it = ITEMS.find((i) => i.id === b.dataset.buy);
      const p = Game.p;
      if (p.money < it.price) return;
      // araba ve motor için önce ehliyet (1.0.19)
      if (typeof LifeX !== 'undefined' && LifeX.needLicense(it)) return Game.modal(`<h3>🚗 Önce ehliyet almalısın</h3><p>${U.esc(it.name)} kullanmak için ehliyet gerekiyor. Sınav 3 sorudan oluşuyor.</p>`, [{ t: 'Vazgeç', cls: 'btn-ghost' }, { t: 'Sınava gir', cls: 'btn-big', fn: () => LifeX.licenseExam((ok) => { if (ok) b.click(); else Game.render(); }) }]);
      p.money -= it.price;
      if (typeof StarLife !== 'undefined') StarLife.ledger('Alışveriş', -it.price, it.name);
      p.items.push(it.id);
      if (it.cat === 'boots') { p.wear = p.wear || {}; p.wear[it.id] = U.randi(30, 40); }
      if (it.skin) p.ballSkin = it.skin;
      if (['life', 'ride', 'style'].includes(it.cat) && it.price >= 1000) Social.post('life', `Kendime küçük bir hediye: ${it.name}.`, 1.2);
      if (it.fame) Player.addFame(p, typeof Mall !== 'undefined' ? Mall.fameFor(it.fame) : it.fame);
      Ach.check();
      Game.toast(`${it.name} satın alındı`, 'good');
      Game.save();
      Game.render();
    }));
    U.$$('[data-setdiff]', root).forEach((b) => (b.onclick = () => { Game.state.difficulty = b.dataset.setdiff; Game.save(); Game.toast(`Zorluk: ${DIFFS[b.dataset.setdiff].l}`, 'good'); Game.render(); }));
    U.$$('[data-use]', root).forEach((b) => (b.onclick = () => Shop.use(b.dataset.use)));
    U.$$('[data-stbuy]', root).forEach((b) => (b.onclick = () => { const [id, n] = b.dataset.stbuy.split(':'); Shop.buyStock(id, +n || 1); }));
    U.$$('[data-stuse]', root).forEach((b) => (b.onclick = () => Shop.useStock(b.dataset.stuse)));
    U.$$('[data-shtab]', root).forEach((b) => (b.onclick = () => { UI.shopTab = b.dataset.shtab; Game.render(); }));
    const nAsk = root.querySelector('#num-ask');
    if (nAsk) nAsk.onclick = () => Shirt.ask(root.querySelector('#num-sel').value);
    U.$$('[data-ball]', root).forEach((b) => (b.onclick = () => {
      Game.p.ballSkin = b.dataset.ball || null;
      Game.toast(Game.p.ballSkin ? `${BALL_STYLES[Game.p.ballSkin].name} artık maçlarda kullanılıyor` : 'Lig topları kullanılıyor', 'good');
      Game.save(); Game.render();
    }));
    U.$$('details.shop-cat', root).forEach((d) => d.addEventListener('toggle', () => { (UI.shopOpen = UI.shopOpen || {})[d.dataset.cat] = d.open; }));
    U.$$('[data-wl]', root).forEach((b) => (b.onclick = () => { UI.worldLeague = b.dataset.wl; UI.lpickOpen = false; Game.render(); }));
    U.$$('details.lpick', root).forEach((d) => d.addEventListener('toggle', () => { UI.lpickOpen = d.open; }));
    U.$$('[data-vnav]', root).forEach((b) => (b.onclick = () => { const [k, v] = b.dataset.vnav.split(':'); UI[k] = v; Game.render(); }));
    U.$$('[data-king]', root).forEach((b) => (b.onclick = () => { UI.kingTab = b.dataset.king; Game.render(); }));
    U.$$('[data-cupsel]', root).forEach((b) => (b.onclick = () => { UI.cupSel = b.dataset.cupsel; Game.render(); }));
    U.$$('[data-physio]', root).forEach((b) => (b.onclick = () => { Shop.use('physio'); Game.render(); }));
    U.$$('[data-adenergy]', root).forEach((b) => (b.onclick = () => {
      b.disabled = true;
      Ads.show().then((ok) => {
        const s = Game.state;
        if (ok) {
          const v = (typeof AD_CONFIG !== 'undefined' && AD_CONFIG.energyReward) || 25;
          s.adEnergy = UI.wkAd();
          Player.addEnergy(Game.p, v); Game.save();
          Game.toast(`+${v} enerji`, 'good');
        }
        Game.render();
      });
    }));
    U.$$('[data-bonusx2]', root).forEach((b) => (b.onclick = () => {
      b.disabled = true;
      Ads.show().then((ok) => {
        const r = Game.state.lastReport;
        if (ok && r && r.bonus > 0 && !r.bonusX2) {
          r.bonusX2 = true;
          Game.p.money += r.bonus;
          Game.save();
          Game.toast(`Prim 2 katına çıktı: +${U.money(r.bonus)}`, 'good');
        }
        Game.render();
      });
    }));
    U.$$('[data-mission-claim]', root).forEach((b) => (b.onclick = () => Missions.claim()));
    U.$$('[data-share="player"]', root).forEach((b) => (b.onclick = () => ShareCard.preview(ShareCard.player(), ShareCard.text())));
    U.$$('[data-poster]', root).forEach((b) => (b.onclick = () => Poster.open('player')));
    const ntg = root.querySelector('#notif-tg');
    if (ntg) ntg.onchange = () => Notify.setOn(ntg.checked);
    U.$$('[data-fb]', root).forEach((b) => b.addEventListener('click', () => { if (typeof Premium !== 'undefined') Premium.track('feedback_' + b.dataset.fb); }));
    U.$$('[data-prem-buy]', root).forEach((b) => (b.onclick = () => { b.disabled = true; Premium.src = 'card'; Premium.buy(); }));
    U.$$('[data-prem-restore]', root).forEach((b) => (b.onclick = () => { b.disabled = true; Premium.restore(); }));
    U.$$('[data-plus-buy]', root).forEach((b) => (b.onclick = () => { b.disabled = true; Plus.buy('card').then(() => { b.disabled = false; }); }));
    U.$$('[data-adreward]', root).forEach((b) => (b.onclick = () => {
      b.disabled = true;
      const kind = b.dataset.adreward;
      Ads.show().then((ok) => {
        const s = Game.state, p = Game.p;
        if (ok && kind === 'ap') {
          s.adAp = UI.wkAd();
          s.ap = Math.min(3, s.ap + 1);
          Game.toast('+1 aksiyon hakkı', 'good');
        } else if (ok && kind === 'injury' && p.injuryWeeks > 0) {
          p.injAdUsed = true;
          p.injuryWeeks = Math.max(0, p.injuryWeeks - 1);
          if (p.injuryWeeks === 0) Game.news('💪 Sakatlığın geçti, tekrar sahalara dönebilirsin!', 'good');
          Game.toast(p.injuryWeeks ? `Sakatlık kısaldı: ${p.injuryWeeks} hafta kaldı` : 'Sakatlığın geçti!', 'good');
        }
        if (ok) Game.save();
        Game.render();
      });
    }));
    U.$$('[data-adprivacy]', root).forEach((b) => (b.onclick = () => window.StarfootAds.privacyOptions()));
    if (typeof Cloud !== 'undefined') { Cloud.bind(root); GC.bind(root); }
    U.$$('[data-setcur]', root).forEach((b) => (b.onclick = () => { try { if (b.dataset.setcur) localStorage.setItem('starfoot_cur', b.dataset.setcur); else localStorage.removeItem('starfoot_cur'); } catch (e) { /* yok */ } Game.render(); }));
    U.$$('select[data-setlang]', root).forEach((b) => (b.onchange = () => { if (b.value !== I18N.lang) { Game.save(); I18N.set(b.value); } }));
    U.$$('[data-perf]', root).forEach((b) => (b.onclick = () => { const k = b.dataset.perf; Perf.set(k === 'auto' ? null : k === 'lite'); Game.toast(k === 'lite' ? 'Performans: Hafif' : k === 'high' ? 'Performans: Yüksek' : 'Performans: Otomatik', 'good'); Game.render(); }));
    U.$$('[data-replay]', root).forEach((b) => (b.onclick = () => { MiniGame.setReplay(b.dataset.replay === 'on'); Game.toast(b.dataset.replay === 'on' ? 'Gol tekrarı açık' : 'Gol tekrarı kapalı', 'good'); Game.render(); }));
    U.$$('[data-shot]', root).forEach((b) => (b.onclick = () => { if (MiniGame.style() === b.dataset.shot) return; MiniGame.setStyle(b.dataset.shot); Game.toast(b.dataset.shot === 'aim' ? 'Vuruş tarzı: Dokunuş' : 'Vuruş tarzı: StarFoot', 'good'); Game.render(); }));
    U.$$('[data-sys]', root).forEach((b) => (b.onclick = () => {
      const k = b.dataset.sys;
      if (k === 'save') { Game.save(); Game.toast('💾 Kaydedildi', 'good'); }
      if (k === 'menu') Game.toMenu();
      if (k === 'retire') Game.modal('<h3>Emekli olmak istediğine emin misin?</h3><p>Kariyerin sona erecek.</p>', [{ t: 'Vazgeç', cls: 'btn-ghost' }, { t: 'Emekli Ol', fn: () => Game.retire() }]);
      if (k === 'delete') Game.modal('<h3>Kariyer silinsin mi?</h3><p>Bu işlem geri alınamaz.</p>', [{ t: 'Vazgeç', cls: 'btn-ghost' }, { t: 'Sil', cls: 'btn-danger', fn: () => { Game.wipe(); Game.state = null; Game.toMenu(); } }]);
    }));
  },
};

// ---------- Modal ----------
Game.modal = function (html, buttons, opts = {}) {
  const m = document.getElementById('modal');
  m.innerHTML = `<div class="modal-card ${opts.wide ? 'wide' : ''}${opts.cls ? ' ' + opts.cls : ''}">${html}<div class="modal-btns"></div></div>`;
  // satın alma pencereleri (js/paywall.js): alttan açılan şık görünüm; diğer pencerelerde sınıf kalkar
  m.classList.toggle('pw-on', !!opts.pw);
  const box = m.querySelector('.modal-btns');
  (buttons || [{ t: 'Tamam' }]).forEach((b) => {
    const el = U.el(`<button class="btn ${b.cls || ''}">${b.t}</button>`);
    el.onclick = () => {
      if (!b.keep) { m.classList.add('hidden'); m.innerHTML = ''; }
      if (b.fn) b.fn();
    };
    box.appendChild(el);
  });
  UI.strip(m);
  m.classList.remove('hidden');
  return m;
};

// ---------- Sezon sonu ekranı ----------
const SeasonEnd = {
  show() {
    const s = Game.state, se = s && s.seasonEnd, p = s && s.player;
    if (!se) return;
    if (se.forceRetire) {
      return Game.modal(`<h2>👋 Veda Zamanı</h2><p>${p.age} yaşındasın ve vücudun artık üst düzey futbolu kaldıramıyor. Kariyerini noktalama vakti geldi.</p>`, [{ t: 'Kariyer Özeti', fn: () => Game.retire() }]);
    }
    // kurtarma: zorunlu sezon sonunda teklif kalmadıysa (ör. tüm görüşmeler bozulduysa) yeni teklifler gelir
    if (se.mandatory && !(se.offers && se.offers.length)) {
      try {
        se.offers = Game.makeOffers(3, true).map((o) => Object.assign(o, { pro: true, neg: 'no' }));
        se.msg = (se.msg || []).concat('Yeni kulüpler seninle ilgileniyor. Birini seçerek kariyerine devam et.');
        Game.save();
      } catch (e) { if (typeof ScreenGuard !== 'undefined' && ScreenGuard.report) ScreenGuard.report(e.message, 'seasonEnd', 0, e); }
    }
    const ch = Object.entries(se.changes).filter(([, v]) => Math.abs(v) >= 0.5)
      .map(([k, v]) => `<span class="chg ${v > 0 ? 'up' : 'down'}">${STATS.find((x) => x.k === k).l} ${v > 0 ? '+' : ''}${v.toFixed(1)}</span>`).join('');
    const ss = se.stats;
    const awards = (se.trophies || []).concat(se.cupWins || []);
    const medal = se.pos <= 3 && !Game.isYouth() ? ['gold', 'silver', 'bronze'][se.pos - 1] : se.pos === 1 ? 'gold' : null;
    if (awards.length && typeof Nudge !== 'undefined') Nudge.later('trophy', 'Kupalarını kaldırdın! Premium ile bu anlar kariyer belgeseline ve Starpedia sayfana işlenir, profilinde altın onay rozeti parlar.');
    const relTag = se.relegated ? '<div class="cer-tag down">Küme düştük</div>' : se.promoted ? '<div class="cer-tag up">Üst lige yükseldik!</div>' : '';
    const html = `
      <div class="ceremony">
        <div class="cer-rays"></div>
        <div class="cer-kicker">${se.year} Sezonu · ${U.esc(se.compName)}</div>
        <h2 class="cer-title">${awards.length ? 'Ödül Töreni' : 'Sezon Sona Erdi'}</h2>
        <div class="cer-pos ${medal || ''}"><b>${se.pos}.</b><span>Lig sıralaması</span></div>
        ${relTag}
        ${se.europe ? `<div class="cer-ticket z-${se.europe.id}">${Icon('globe')}<span><small>Gelecek sezon</small><b>${U.esc(se.europe.name)}</b></span></div>` : ''}
        ${awards.length ? `<div class="cer-awards">${awards.map((t, i) => { const txt = U.plain(t).replace(/\s*\(\d+\)$/, ''); return `<div class="cer-aw" style="animation-delay:${0.25 + i * 0.25}s">${Trophy.svg(Trophy.kind(txt))}<b>${U.esc(txt)}</b></div>`; }).join('')}</div>` : '<p class="muted cer-none">Bu sezon kupa yok. Gelecek sezon vitrine bir şey koyalım!</p>'}
        ${se.prize ? `<div class="cer-prize">${Icon('coin')} Başarı primi <b>${U.money(se.prize)}</b></div>` : ''}
      </div>
      <div class="ms-stats se-stats">
        ${[['table', 'Sıra', `${se.pos}.`], ['whistle', 'Maç', ss.apps], ['ball', 'Gol', ss.goals], ['boot', 'Asist', ss.assists], ['star', 'Ort. Reyting', se.avg ? se.avg.toFixed(2) : '-'], ['train', 'Güç', `${se.ovrBefore}→${se.ovrAfter}`]].map(([ic, l, v]) => `<div class="mst"><i>${Icon(ic)}</i><b>${v}</b><span>${l}</span></div>`).join('')}
      </div>
      <p>🎂 Artık <b>${p.age}</b> yaşındasın! ${ch ? 'Doğal gelişim:' : ''}</p>
      <div class="chgs">${ch}</div>
      ${se.msg.map((m) => `<p class="se-msg">${m}</p>`).join('')}
      ${se.offers.length ? `<div class="offers">${se.offers.map((o, i) => UI.offerRow(o, i, 'end')).join('')}</div>` : ''}
      ${typeof ShareCard !== 'undefined' ? `<button class="btn btn-ghost sh-btn" data-share="season">${Icon('share')} Sezon kartını paylaş</button>` : ''}`;
    const btns = [];
    if (!se.mandatory) btns.push({ t: se.offers.length ? (Game.isYouth() ? 'Altyapıda Devam Et' : 'Kulübümde Kal') : 'Yeni Sezona Başla', fn: () => Game.startNewSeason(null) });
    if (se.canRetire) btns.push({ t: '👋 Emekli Ol', cls: 'btn-ghost', fn: () => Game.retire() });
    const m = Game.modal(html, btns, { wide: true });
    U.$$('[data-share="season"]', m).forEach((b) => (b.onclick = () => ShareCard.preview(ShareCard.season(), ShareCard.text())));
    U.$$('[data-offer]', m).forEach((b) => (b.onclick = () => {
      const o = se.offers[+b.dataset.offer];
      if (!o) return;
      m.classList.add('hidden'); m.innerHTML = '';
      try { Game.startNewSeason(o); } catch (e) {
        if (typeof ScreenGuard !== 'undefined' && ScreenGuard.report) ScreenGuard.report(e.message, 'seasonOffer', 0, e);
        // yarım kalan geçişte ekran boş kalmasın: sezon sonu durduysa ekranı yeniden göster
        if (Game.state && Game.state.seasonEnd) SeasonEnd.show(); else Game.render();
      }
    }));
  },
};

// ---------- Rastgele olaylar ----------
const Events = {
  list: [
    {
      id: 'party', cond: () => true,
      text: () => `Takım arkadaşın ${Events.mate()} bu akşam doğum günü partisi veriyor. Sen de davetlisin.`,
      opts: [
        { t: '🎉 Partiye git', fx: (p) => { Player.addRel(p, 'team', 6); Player.addEnergy(p, -15); Player.addMorale(p, 5); return 'Harika bir gece! Takım arkadaşlarınla bağın güçlendi.'; } },
        { t: '🏠 Evde kal', fx: (p) => { Player.addRel(p, 'team', -2); Player.addEnergy(p, 5); return 'Erken yattın ama arkadaşların biraz bozuldu.'; } },
      ],
    },
    {
      id: 'interview', cond: (p) => !Game.isYouth() || p.fame > 8,
      text: () => 'Bir spor gazetecisi seninle röportaj yapmak istiyor.',
      opts: [
        { t: '🙂 Alçakgönüllü konuş', fx: (p) => { Player.addRel(p, 'coach', 3); Player.addRel(p, 'fans', 1); return 'Takım odaklı sözlerin hocanın hoşuna gitti.'; } },
        { t: '😎 İddialı konuş', fx: (p) => { Player.addRel(p, 'fans', 5); Player.addRel(p, 'coach', -3); Player.addFame(p, 2); return 'Manşetlere çıktın! Taraftarlar sevdi ama hoca pek memnun değil.'; } },
        { t: '🙅 Reddet', fx: (p) => { Player.addRel(p, 'fans', -2); return 'Röportajı reddettin.'; } },
      ],
    },
    {
      id: 'school', cond: (p) => p.age < 17 && !(typeof School !== 'undefined' && School.enabled()),
      text: () => 'Okulda sınav haftası! Ailen bu hafta ders çalışmanı istiyor.',
      opts: [
        { t: '📚 Ders çalış', fx: (p) => { Player.addMorale(p, 4); Game.state.ap = Math.max(0, Game.state.ap - 1); return 'Sınavların iyi geçti, ailen gurur duyuyor. (1 aksiyon hakkı harcandı)'; } },
        { t: '⚽ Antrenmana git', fx: (p) => { const k = U.pick(STATS).k; const g = Player.train(p, k, 1, Game.facility()); Player.addMorale(p, -5); return `${STATS.find((x) => x.k === k).l} +${g.toFixed(2)} ama ailen sana kırgın.`; } },
      ],
    },
    {
      id: 'sponsor', cond: (p) => p.fame >= 20,
      text: () => `Bir spor markası seninle sponsorluk anlaşması yapmak istiyor: ${U.money(Events.sponsorAmt())}`,
      opts: [
        { t: '🤝 Kabul et', fx: (p) => { const a = Events.sponsorAmt(); p.money += a; Player.addFame(p, 2); return `${U.money(a)} hesabına yattı!`; } },
        { t: '❌ Reddet', fx: () => 'Teklifi geri çevirdin.' },
      ],
    },
    {
      id: 'charity', cond: () => true,
      text: () => 'Bir yardım kuruluşu, çocuklar için düzenlenen futbol şenliğine seni davet ediyor.',
      opts: [
        { t: '❤️ Katıl', fx: (p) => { Player.addRel(p, 'fans', 5); Player.addFame(p, 1); Player.addEnergy(p, -8); Player.addMorale(p, 4); return 'Çocukların mutluluğu sana da iyi geldi.'; } },
        { t: '🙁 Katılma', fx: () => 'Davete katılmadın.' },
      ],
    },
    {
      id: 'extra', cond: () => true,
      text: () => 'Hoca antrenman sonrası seninle ekstra çalışmak istiyor.',
      opts: [
        { t: '💪 Kal ve çalış', fx: (p) => { const k = Game.state.trainFocus; const g = Player.train(p, k, 1.2, Game.facility()); Player.addRel(p, 'coach', 3); Player.addEnergy(p, -12); return `Hoca etkilendi! ${STATS.find((x) => x.k === k).l} +${g.toFixed(2)}`; } },
        { t: '🏠 Eve git', fx: (p) => { Player.addRel(p, 'coach', -1); return 'Eve gittin, hoca biraz hayal kırıklığına uğradı.'; } },
      ],
    },
    {
      id: 'games', cond: () => true,
      text: () => 'Arkadaşların bütün gece oyun oynamak için seni çağırıyor.',
      opts: [
        { t: '🎮 Katıl', fx: (p) => { Player.addMorale(p, 6); Player.addEnergy(p, -18); return 'Çok eğlendin ama uykusuz kaldın.'; } },
        { t: '😴 Erken yat', fx: (p) => { Player.addEnergy(p, 6); return 'Dinlenmiş uyandın.'; } },
      ],
    },
    {
      id: 'rival', cond: () => true,
      text: () => `Takımdaki rakibin ${Events.mate()} basına senin hakkında laf attı.`,
      opts: [
        { t: '🗯️ Cevap ver', fx: (p) => { Player.addRel(p, 'fans', 3); Player.addRel(p, 'team', -5); return 'Taraftarlar arkanda ama soyunma odasında hava gergin.'; } },
        { t: '🤐 Görmezden gel', fx: (p) => { Player.addRel(p, 'coach', 2); Player.addMorale(p, -2); return 'Olgun davrandın, hoca bunu fark etti.'; } },
      ],
    },
    {
      id: 'scout', cond: () => Game.isYouth() && Object.values(Game.state.world.clubs).some((c) => c.rating > Game.club().rating),
      text: () => `Bir gözlemcinin ${U.pick(Object.values(Game.state.world.clubs).filter((c) => c.rating > Game.club().rating)).name} adına maçlarını izlediği konuşuluyor!`,
      opts: [{ t: '🔥 Kendimi göstereceğim', fx: (p) => { Player.addMorale(p, 5); Player.addFame(p, 0.5); return 'Motivasyonun tavan!'; } }],
    },
    {
      id: 'ankle', cond: (p) => p.injuryWeeks === 0,
      text: () => 'Antrenmanda bileğin hafifçe burkuldu.',
      opts: [
        { t: '🧊 Dinlen', fx: (p) => { Player.addEnergy(p, 8); Game.state.ap = Math.max(0, Game.state.ap - 1); return 'Bir gün dinlendin, ağrı geçti. (1 aksiyon hakkı harcandı)'; } },
        { t: '😤 Devam et', fx: (p) => { if (U.chance(0.4)) { Game.injure(2, 'Burkulan bileğin kötüleşti,'); return 'Maalesef sakatlık ciddileşti.'; } return 'Şanslıydın, sorun çıkmadı.'; } },
      ],
    },
    {
      id: 'gift', cond: (p) => Game.isYouth(),
      text: () => 'Deden futboldaki başarıların için sana harçlık gönderdi!',
      opts: [{ t: '😊 Teşekkürler dede!', fx: (p) => { const a = U.randi(2, 6) * 100; p.money += a; Player.addMorale(p, 3); return `+${U.money(a)}`; } }],
    },
    {
      id: 'signing', cond: (p) => !Game.isYouth(),
      text: () => 'Taraftar derneği bir imza günü düzenliyor.',
      opts: [
        { t: '✍️ Git', fx: (p) => { Player.addRel(p, 'fans', 6); Player.addFame(p, 1); Player.addEnergy(p, -6); return 'Yüzlerce taraftarla buluştun!'; } },
        { t: '🙁 Gitme', fx: (p) => { Player.addRel(p, 'fans', -2); return 'Taraftarlar biraz kırıldı.'; } },
      ],
    },
  ],

  mate() {
    const r = Game.teamRoster(Game.state.clubId);
    return Events._mate || (Events._mate = U.pick(r).n);
  },
  sponsorAmt() {
    if (!Events._amt) Events._amt = Math.round((Game.p.fame * Game.p.fame * (Game.isYouth() ? 20 : 800) + 1000) / 100) * 100;
    return Events._amt;
  },

  reset() { Events._mate = null; Events._amt = null; Events._senior = null; Events._legend = null; Events._tip = null; },

  roll() {
    const p = Game.p;
    Events.reset();
    const pool = Events.list.filter((e) => e.cond(p));
    const ev = pool.length ? U.weighted(pool, (e) => e.w || 1) : null;
    if (ev) Game.state.pendingEvent = ev.id;
    Events.reset();
  },

  show() {
    const s = Game.state;
    const ev = Events.list.find((e) => e.id === s.pendingEvent);
    if (!ev) { s.pendingEvent = null; return; }
    Events.reset();
    const text = ev.text();
    Game.modal(`<div class="ev-tag">Olay</div><h3>${U.esc(text)}</h3>`, ev.opts.map((o) => ({
      t: o.t,
      fn: () => {
        const res = o.fx(s.player);
        s.pendingEvent = null;
        Game.save();
        Game.render();
        Game.toast(res, 'good');
        Game.checkPending();
      },
    })));
  },
};

// ---------- Karakter oluşturma ----------
const Create = {
  alloc: {},
  points: 20,
  pos: 'FW',
  diff: 'normal',
  foot: 'R',
  POS_INFO: {
    FW: { ic: 'ball', num: 9, d: 'Gol atar, şutlarla maçın kaderini belirler.' },
    MF: { ic: 'team', num: 8, d: 'Oyunu kurar, pas ve asistlerle parlar.' },
    DF: { ic: 'shield', num: 4, d: 'Savunmanın lideri; top kapar, kafa toplarında söz sahibi.' },
    GK: { ic: 'shield', num: 1, d: 'Kalenin bekçisi; kurtarışlar, penaltılar ve gol yememe.' },
  },
  open() {
    Create.alloc = {};
    STATS.forEach((s) => (Create.alloc[s.k] = 0));
    Create.manual = false;
    Create.auto();
    Game.show('create');
    window.scrollTo(0, 0);
    const el = document.getElementById('create');
    // önce ana ülkeler, sonra diğerleri (oyunun dilindeki ada göre sıralı)
    const tn = (n) => (I18N.t ? I18N.t(n.name) : n.name);
    const others = (typeof WC_NATIONS !== 'undefined' ? WC_NATIONS : []).slice().sort((a, b) => tn(a).localeCompare(tn(b), I18N.lang));
    const opt = (n) => `<option value="${n.code}">${n.name}</option>`;
    const natOpts = NATIONS.map(opt).join('') + (others.length ? `<optgroup label="Diğer ülkeler">${others.map(opt).join('')}</optgroup>` : '');
    el.innerHTML = `
      <div class="cr-wrap">
        <header class="cr-hero">
          <div class="cr-hero-bg" aria-hidden="true"><i></i><i></i></div>
          <div class="cr-hero-t">
            <span class="cr-kicker">Kariyer modu</span>
            <h1>Yeni <span>Kariyer</span></h1>
            <p>Mahalle maçından Dünya Şampiyonası finaline. Hikâyeni yaz, scoutların gözüne gir, efsane ol.</p>
          </div>
        </header>
        <div class="cr-layout">
          <aside class="cr-pv">
            <div class="cr-card-fx">
              <div class="pv-top"><b class="pv-ovr" id="pv-ovr">--</b><span class="pv-pos" id="pv-pos"></span><span class="pv-flag" id="pv-flag"></span></div>
              <canvas id="pv-art" width="300" height="300" aria-hidden="true"></canvas>
              <div class="pv-name" id="pv-name">EMRE YILDIZ</div>
              <div class="pv-meta" id="pv-meta"></div>
            </div>
          </aside>
          <div class="cr-steps">
            <section class="cr-step">
              <div class="cr-step-h"><i>1</i><div><b>Kimliğin</b><small>Formanın arkasında yazacak isim</small></div></div>
              <div class="cr-row2">
                <label class="cr-f"><span>Adın</span><input id="cr-name" maxlength="16" placeholder="Örn: Emre" autocomplete="off"></label>
                <label class="cr-f"><span>Soyadın</span><input id="cr-sur" maxlength="18" placeholder="Örn: Yıldız" autocomplete="off"></label>
              </div>
            </section>
            <section class="cr-step">
              <div class="cr-step-h"><i>2</i><div><b>Kökenin</b><small>Farklıysa iki milli takımdan da davet alabilirsin</small></div></div>
              <div class="cr-row2">
                <label class="cr-f"><span>Baba memleketi</span><select id="cr-nat">${natOpts}</select></label>
                <label class="cr-f"><span>Anne memleketi</span><select id="cr-mom">${natOpts}</select></label>
              </div>
            </section>
            <section class="cr-step">
              <div class="cr-step-h"><i>3</i><div><b>Başlangıç</b><small id="cr-era">O dönemin yıldızlarıyla oynarsın</small></div></div>
              <div class="cr-row2">
                <label class="cr-f"><span>Başlangıç yılı</span><select id="cr-year">${Array.from({ length: 2026 - 1980 + 1 }, (_, i) => 2026 - i).map((y) => `<option value="${y}">${y}</option>`).join('')}</select></label>
                <label class="cr-f"><span>Başlangıç yaşı</span><select id="cr-age">${Array.from({ length: 11 }, (_, i) => 8 + i).map((a) => `<option value="${a}">${a} yaş</option>`).join('')}</select></label>
              </div>
              <p class="cr-note" id="cr-age-note"></p>
              <label class="cr-fast" id="cr-fast-w"><input type="checkbox" id="cr-fast"><span><b>⚡ Hızlı altyapı</b><small>Altyapı sezonları 14 maç sürer (normalde 38): çocukluk yılları daha hızlı geçer. Gelişimin biraz daha yavaş olur (%90).</small></span></label>
              <div class="cr-f"><span>Kullandığın ayak</span>
                <div class="cr-toggle" id="cr-foot">${[['L', 'Sol'], ['R', 'Sağ']].map(([k, l]) => `<button type="button" data-foot="${k}" class="${k === Create.foot ? 'on' : ''}">${l}</button>`).join('')}</div>
              </div>
            </section>
            <section class="cr-step">
              <div class="cr-step-h"><i>4</i><div><b>Mevkin</b><small>Antrenmanda öne çıkan yetenekleri belirler</small></div></div>
              <div class="cr-cards" id="cr-pos">
                ${Object.entries(POSITIONS).filter(([k]) => k !== 'GK' || (typeof Plus !== 'undefined' && Plus.on())).map(([k, v]) => `<button type="button" data-pos="${k}" class="cr-opt ${k === Create.pos ? 'on' : ''} ${k === 'GK' && !Plus.has() ? 'plus-lock' : ''}">${Icon(Create.POS_INFO[k].ic)}<b>${v.l}${k === 'GK' && !Plus.has() ? ' <i class="pl-tag">Premium+</i>' : ''}</b><small>${Create.POS_INFO[k].d}</small></button>`).join('')}
              </div>
            </section>
            <section class="cr-step">
              <div class="cr-step-h"><i>5</i><div><b>Zorluk</b><small>İstediğin zaman Kariyer sekmesinden değiştirebilirsin</small></div></div>
              <div class="cr-cards" id="cr-diff">
                ${Object.entries(DIFFS).map(([k, v]) => `<button type="button" data-diff="${k}" class="cr-opt d-${k} ${k === Create.diff ? 'on' : ''}"><b>${v.l}</b><small>${v.d}</small></button>`).join('')}
              </div>
            </section>
            ${typeof Pers !== 'undefined' ? Pers.createStep() : ''}
            <section class="cr-step">
              <div class="cr-step-h"><i>${typeof C2 !== 'undefined' && C2.feat() ? 7 : 6}</i><div><b>Yeteneklerin</b><small id="cr-pts-note"></small></div><span class="cr-pts" id="cr-pts"></span></div>
              <div class="cr-auto"><button type="button" class="btn btn-ghost" id="cr-auto">${Icon('bolt')} Otomatik dağıt</button><button type="button" class="btn btn-ghost" id="cr-reset">Sıfırla</button></div>
              <div class="cr-stats" id="cr-stats"></div>
            </section>
            <div class="cr-cta">
              <button class="btn btn-ghost" id="cr-back">Geri</button>
              <button class="btn btn-big" id="cr-go">${Icon('play')} Kariyere Başla</button>
            </div>
          </div>
        </div>
      </div>`;
    const pick = (sel, attr, fn) => U.$$(`${sel} [data-${attr}]`).forEach((b) => (b.onclick = () => {
      if (b.classList.contains('plus-lock')) return Plus.pitch('Kaleci kariyeri', 'gk', 'Kaleci olarak oyna: köşelere uçan kurtarışlar, penaltı düelloları, karşı karşıya pozisyonlar ve gol yemeden kapanan maçlar. Kaleci kariyeri Premium+ ile açılır.');
      U.$$(`${sel} [data-${attr}]`).forEach((x) => x.classList.toggle('on', x === b));
      fn(b.dataset[attr]);
    }));
    pick('#cr-diff', 'diff', (v) => { Create.diff = v; });
    if (typeof Pers !== 'undefined') Pers.bindCreate();
    pick('#cr-pos', 'pos', (v) => { Create.pos = v; if (!Create.manual) Create.auto(); Create.drawStats(); });
    pick('#cr-foot', 'foot', (v) => { Create.foot = v; Create.preview(); });
    document.getElementById('cr-back').onclick = () => Game.init();
    ['cr-name', 'cr-sur'].forEach((id) => (document.getElementById(id).oninput = () => Create.preview()));
    ['cr-nat', 'cr-mom'].forEach((id) => (document.getElementById(id).onchange = () => Create.preview()));
    // varsayılan memleket: oyunun diline göre (Türkçede Türkiye, İspanyolcada İspanya…)
    const hm = I18N.home();
    if (Game.allNations().some((n) => n.code === hm)) ['cr-nat', 'cr-mom'].forEach((id) => (document.getElementById(id).value = hm));
    const ageSel = document.getElementById('cr-age'), yearSel = document.getElementById('cr-year');
    const updAge = () => {
      const a = +ageSel.value;
      document.getElementById('cr-age-note').textContent = a <= 12 ? 'İlk maçın bir mahalle maçı; scout seni izleyecek' : `Altyapı seçmelerine katılırsın (${ageGroupName(a)}); kulübünü scoutlar belirler`;
      const fw = document.getElementById('cr-fast-w'); if (fw) fw.classList.toggle('hidden', a > 15);
      Create.drawStats();
    };
    const updYear = () => {
      const y = +yearSel.value;
      document.getElementById('cr-era').textContent = y < 1990 ? '80\'ler: efsanelerin dönemi' : y < 2000 ? '90\'lar: Avrupa\'nın altın yılları' : y < 2010 ? '2000\'ler: yıldızlar çağı' : y < 2020 ? '2010\'lar: modern futbol' : 'Bugünün yıldızlarıyla oynarsın';
      Create.preview();
    };
    ageSel.onchange = updAge; yearSel.onchange = updYear;
    updAge(); updYear();
    const H = Create.heir;
    if (H) {
      const sur = document.getElementById('cr-sur');
      sur.value = H.surname; sur.readOnly = true;
      document.getElementById('cr-nat').value = H.nation; document.getElementById('cr-mom').value = H.mother;
      if (yearSel.querySelector(`option[value="${H.year}"]`)) yearSel.value = H.year;
      const pb = el.querySelector(`#cr-pos [data-pos="${H.position}"]`); if (pb) pb.click();
      const fb = el.querySelector(`#cr-foot [data-foot="${H.foot}"]`); if (fb) fb.click();
      el.querySelector('.cr-hero-t').insertAdjacentHTML('beforeend', `<div class="heir-tag">👶 ${H.gen}. nesil · Baban ${U.esc(H.father)} · Miras: +${H.stat} tüm yetenekler, ${H.fame} ün</div>`);
      UI.strip(el.querySelector('.heir-tag'));
      updYear();
    }
    let going = false;
    document.getElementById('cr-go').onclick = () => {
      if (going) return;
      const name = document.getElementById('cr-name').value.trim() || I18N.defName()[0];
      const surname = document.getElementById('cr-sur').value.trim() || I18N.defName()[1];
      const opts = {
        name, surname, nation: document.getElementById('cr-nat').value, mother: document.getElementById('cr-mom').value, foot: Create.foot,
        position: Create.pos, alloc: Create.alloc, difficulty: Create.diff,
        year: +yearSel.value, age: +ageSel.value, heir: Create.heir || null,
        fastYouth: +ageSel.value <= 15 && !!(document.getElementById('cr-fast') || {}).checked,
      };
      const start = () => {
        Game.newCareer(opts);
        if (typeof Pers !== 'undefined' && C2.feat() && Game.state) { Pers.init(Create.pers || 'pro'); Game.save(); }
        Create.heir = null;
      };
      // Android: dünya oluşturma ağır bir iş; önce "Yükleniyor…" çizilir, iş sonraki dilimde yapılır
      // (devam et düğmesindeki gibi; çift dokunuş ikinci kariyer açmaz). iOS'ta aynen hemen başlar.
      if (!Perf.android) return start();
      going = true;
      Game.busy(true);
      setTimeout(() => { try { start(); } finally { going = false; Game.busy(false); } }, 40);
    };
  },
  // Oyuncunun başlayacağı yaşa göre taban stat (Player.create ile aynı)
  base() {
    const el = document.getElementById('cr-age');
    const age = el ? +el.value : 8;
    return Math.max(12, Math.round(expectedAtAge(age) - 6));
  },
  left() { return Create.points - Object.values(Create.alloc).reduce((a, b) => a + b, 0); },
  // Puanları mevkinin önemli yeteneklerine göre otomatik dağıtır (her yetenekte en fazla 8)
  auto() {
    const w = POSITIONS[Create.pos].w;
    STATS.forEach((st) => (Create.alloc[st.k] = 0));
    const ks = STATS.map((st) => st.k).sort((a, b) => (w[b] || 0) - (w[a] || 0));
    const sum = ks.reduce((a, k) => a + (w[k] || 0), 0) || 1;
    ks.forEach((k) => (Create.alloc[k] = Math.min(8, Math.floor(Create.points * (w[k] || 0) / sum))));
    for (let i = 0; Create.left() > 0 && i < 200; i++) {
      const k = ks[i % ks.length];
      if (Create.alloc[k] < 8 && (w[k] || 0) > 0) Create.alloc[k]++;
      else if (i >= ks.length && Create.alloc[k] < 8) Create.alloc[k]++;
    }
  },
  ovr() {
    const w = POSITIONS[Create.pos].w, b = Create.base();
    let t = 0, sw = 0;
    Object.entries(w).forEach(([k, x]) => { t += (b + Create.alloc[k]) * x; sw += x; });
    return Math.round(t / sw);
  },
  // Canlı oyuncu kartı
  preview() {
    const g = (id) => document.getElementById(id);
    if (!g('pv-art')) return;
    const name = (g('cr-name').value.trim() || I18N.defName()[0]);
    const sur = (g('cr-sur').value.trim() || I18N.defName()[1]);
    const nat = g('cr-nat').value, mom = g('cr-mom').value;
    const natName = (c) => (Game.nat(c) || {}).name || c;
    g('pv-name').textContent = `${name} ${sur}`.toLocaleUpperCase(I18N.lang);
    g('pv-ovr').textContent = Create.ovr();
    g('pv-pos').textContent = POSITIONS[Create.pos].short;
    g('pv-flag').textContent = nat === mom ? natName(nat) : `${natName(nat)} / ${natName(mom)}`;
    g('pv-meta').innerHTML = `<span>${g('cr-age').value} yaş</span><span>${Create.foot === 'L' ? 'Sol ayak' : 'Sağ ayak'}</span><span>${g('cr-year').value}</span>`;
    const cv = g('pv-art'), c = cv.getContext('2d');
    c.clearRect(0, 0, cv.width, cv.height);
    const cols = (typeof NAT_COLORS !== 'undefined' && NAT_COLORS[nat]) || ['#c8102e', '#ffffff'];
    const kit = Sprites.kits({ id: 'NAT' + nat, c1: cols[0], c2: cols[1] }, { id: 'X', c1: '#111', c2: '#fff' }).own;
    let seed = 0; for (const ch of name + sur) seed = (seed * 31 + ch.charCodeAt(0)) % 9973;
    Sprites.figure(c, 150, 286, 250, { kit, look: Sprites.look(seed + 1), facing: 'down', number: Create.POS_INFO[Create.pos].num, t: 0, noShadow: false });
  },
  drawStats() {
    const w = POSITIONS[Create.pos].w, base = Create.base();
    const left = Create.left();
    document.getElementById('cr-pts').innerHTML = `<b>${left}</b><small>puan</small>`;
    document.getElementById('cr-pts').classList.toggle('done', left === 0);
    document.getElementById('cr-pts-note').textContent = `${document.getElementById('cr-age').value} yaşındaki bir çocuğun ortalaması ${base} · ★ mevkin için önemli`;
    document.getElementById('cr-stats').innerHTML = STATS.map((s) => {
      const v = base + Create.alloc[s.k], key = w[s.k] >= 0.12;
      return `<div class="cs ${key ? 'key' : ''}">
        <span class="cs-l" title="${U.esc(s.d)}">${s.l}${key ? ' <i>★</i>' : ''}</span>
        <div class="cs-bar"><i style="width:${Math.min(100, v)}%"></i><em style="width:${Create.alloc[s.k] * 1}%;left:${base}%"></em></div>
        <button type="button" data-d="-1" data-k="${s.k}" ${Create.alloc[s.k] <= 0 ? 'disabled' : ''}>−</button>
        <b>${v}</b>
        <button type="button" data-d="1" data-k="${s.k}" ${Create.alloc[s.k] >= 8 || left <= 0 ? 'disabled' : ''}>+</button>
      </div>`;
    }).join('');
    U.$$('#cr-stats button').forEach((b) => (b.onclick = () => {
      const k = b.dataset.k, d = +b.dataset.d;
      const v = Create.alloc[k] + d;
      if (v < 0 || v > 8 || (d > 0 && Create.left() <= 0)) return;
      Create.alloc[k] = v;
      Create.manual = true;
      Create.drawStats();
    }));
    const au = document.getElementById('cr-auto'), rs = document.getElementById('cr-reset');
    if (au) au.onclick = () => { Create.manual = false; Create.auto(); Create.drawStats(); };
    if (rs) rs.onclick = () => { Create.manual = true; STATS.forEach((st) => (Create.alloc[st.k] = 0)); Create.drawStats(); };
    Create.preview();
  },
};

// Ana menüye dönüş: sayfayı yenilemeden (iOS uygulamasında yenileme siyah ekran bırakıyordu)
Game.toMenu = function () {
  if (Game.state) Game.save();
  ['match', 'modal'].forEach((id) => { const e = document.getElementById(id); if (e) e.classList.add('hidden'); });
  Game.init();
  window.scrollTo(0, 0);
  window.dispatchEvent(new Event('resize'));
};
// ---------- Bildirim merkezi: kısa süreli bildirimlerin geçmişi ----------
const Notifs = {
  push(msg, type) {
    const s = Game.state;
    if (!s || !s.season) return;
    s.notifs = s.notifs || [];
    s.notifs.unshift({ t: U.plain(String(msg)), type: type || '', w: `${s.season.year} · ${Math.min(s.season.round + 1, Game.rounds())}. Hafta` });
    s.notifs = s.notifs.slice(0, 60);
    s.notifUnread = Math.min(99, (s.notifUnread || 0) + 1);
    Notifs.badge();
  },
  badge() {
    const n = document.getElementById('notif-n');
    if (!n) return;
    const c = (Game.state && Game.state.notifUnread) || 0;
    n.textContent = c > 9 ? '9+' : c;
    n.classList.toggle('hidden', !c);
  },
  open() {
    const s = Game.state;
    if (!s) return;
    const list = s.notifs || [];
    s.notifUnread = 0; Notifs.badge(); Game.save();
    Game.modal(`<div class="nf-head"><h3>Bildirimler</h3><small class="muted">Son ${list.length} bildirim</small></div>
      <div class="nf-list">${list.length ? list.map((x) => `<div class="nf-item ${x.type}"><i></i><span>${U.esc(x.t)}</span><small>${U.esc(x.w)}</small></div>`).join('') : '<p class="muted">Henüz bildirim yok.</p>'}</div>`,
    [...(list.length ? [{ t: 'Temizle', cls: 'btn-ghost', fn: () => { s.notifs = []; Game.save(); } }] : []), { t: 'Kapat' }]);
  },
};

// Dil değişince açık ekranı yeniden çiz
I18N.onChange = () => {
  const vis = (id) => !document.getElementById(id).classList.contains('hidden');
  if (Game.state && vis('hub')) Game.render();
  else if (vis('create')) Create.open();
  else if (!Game.state) Game.init();
  window.dispatchEvent(new Event('resize'));
};

window.addEventListener('DOMContentLoaded', () => {
  U.$$('#tabs button[data-tab]').forEach((b) => (b.onclick = () => { Game.tab = b.dataset.tab; Game.render(); window.scrollTo(0, 0); }));
  document.getElementById('logo').onclick = () => { if (Game.state && Game.state.mode === 'wc' && typeof WC !== 'undefined') return WC.askExit(); if (Game.state) { Game.tab = 'home'; Game.render(); } };
  document.getElementById('notif-btn').onclick = () => Notifs.open();
  document.getElementById('set-btn').onclick = () => SetSheet.open();
  Game.init();
  // web deposu silinmiş ya da bozulmuşsa kariyerleri uygulamanın dosya yedeğinden geri getir
  if (typeof SaveBak !== 'undefined') SaveBak.check([...Game.allSlots(), 'wc', 'lp', 'legends'].map((x) => Game.key(x))).then((n) => {
    if (n && !Game.state && !document.getElementById('title').classList.contains('hidden')) { Game.init(); Game.toast('💾 Kariyerlerin yedekten geri yüklendi', 'good'); }
  }).catch(() => {});
});

// ---------- Ayarlar paneli (üst çubuktaki dişli) ----------
const SetSheet = {
  el: null,
  open() {
    if (!Game.state) return;
    if (!SetSheet.el) {
      const el = document.createElement('div');
      el.id = 'set-sheet'; el.className = 'set-sheet';
      el.innerHTML = `<div class="ss-bg" data-ssx></div><div class="ss-panel" role="dialog" aria-label="Ayarlar"><div class="ss-h"><b>${Icon('cog')} Ayarlar</b><span class="ss-hr"><button class="ss-prem hidden" data-ssprem>${Icon('star')} Premium</button><button class="ss-x" data-ssx aria-label="Kapat">✕</button></span></div><div class="ss-body" id="ss-body"></div></div>`;
      document.body.appendChild(el);
      el.addEventListener('click', (e) => {
        if (e.target.closest('[data-ssx]')) SetSheet.close();
        else if (e.target.closest('[data-ssprem]')) { SetSheet.close(); Star.pitch(null, 'settings_star'); }
      });
      SetSheet.el = el;
    }
    SetSheet.fill();
    document.body.classList.add('ss-on');
    requestAnimationFrame(() => SetSheet.el.classList.add('on'));
  },
  fill() {
    const body = document.getElementById('ss-body');
    if (!body) return;
    const pb = SetSheet.el && SetSheet.el.querySelector('.ss-prem');
    if (pb) pb.classList.toggle('hidden', !(typeof Star !== 'undefined' && Star.canSell()));
    const y = body.scrollTop;
    try { body.innerHTML = UI.settings(); } catch (e) {
      // kariyer dışı modlarda (ör. Dünya Şampiyonası) yalın ayarlar
      const tg = (id, on, t, d) => `<label class="drill-tg"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}><span><b>${t}</b><small>${d}</small></span></label>`;
      body.innerHTML = `<section class="card settings"><div class="card-h"><span>${Icon('sound')} Ses ve titreşim</span></div>
        ${tg('mus-tg', Sfx.mus, 'Müzik', 'Menülerde arka plan müziği. Maçta tribün sesi öne çıkar.')}${tg('sfx-tg', Sfx.on, 'Ses efektleri', 'Tribün, düdük, vuruş ve gol sesleri.')}${tg('hap-tg', Sfx.hap, 'Titreşim', 'Golde, vuruşta ve kritik anlarda telefon titrer.')}</section>
        <section class="card settings"><div class="card-h"><span>${Icon('cog')} Genel</span></div><div class="set-row"><span><b>Dil / Language</b></span><select class="lang-sel" data-setlang data-noi18n>${Object.entries(I18N.LANGS).map(([k, n]) => `<option value="${k}"${k === I18N.lang ? ' selected' : ''}>${n}</option>`).join('')}</select></div>
        <div class="row-btns"><button class="btn btn-ghost" data-sys="menu">${Icon('exit')} Ana Menü</button></div></section>`;
    }
    try { UI.bind(body); } catch (e) { /* yalın görünüm */ }
    U.$$('[data-edopen]', body).forEach((b) => (b.onclick = () => { SetSheet.close(); Edit.open(); }));
    U.$$('[data-wnopen]', body).forEach((b) => (b.onclick = () => { SetSheet.close(); WhatsNew.show(); }));
    // ana menü, emeklilik ve silme önce paneli kapatır
    U.$$('[data-sys]', body).forEach((b) => { const f = b.onclick; b.onclick = (ev) => { if (b.dataset.sys === 'menu') SetSheet.close(); if (f) f.call(b, ev); }; });
    body.scrollTop = y;
  },
  isOpen() { return !!(SetSheet.el && SetSheet.el.classList.contains('on')); },
  close() {
    if (!SetSheet.el) return;
    SetSheet.el.classList.remove('on');
    document.body.classList.remove('ss-on');
  },
};
// ayar değişince ekran yeniden çizilir: açık paneli de tazele
(() => {
  const r = Game.render;
  Game.render = function () { const out = r.apply(this, arguments); if (SetSheet.isOpen()) SetSheet.fill(); return out; };
  const tm = Game.toMenu;
  if (tm) Game.toMenu = function () { SetSheet.close(); return tm.apply(this, arguments); };
})();
