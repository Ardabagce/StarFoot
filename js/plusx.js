// Premium+ oyun özellikleri: geri al (son maç) ve hızlı ilerleme
// ---------- Geri al ----------
// Her maçtan önce kaydın bellekte bir kopyası tutulur (oyun kapanınca silinir).
// Premium+ sahibi sezonda bir kez son maçı geri alıp yeniden oynayabilir.
const Undo = {
  snap: null, // { slot, y, json }
  last: null, // { slot, y, res, opp } son oynanan maç
  take() {
    const s = Game.state;
    if (!s || s.mode === 'wc' || Game.inStreet() || typeof Plus === 'undefined' || !Plus.has()) return;
    if (Undo.used(s)) { Undo.snap = null; return; }
    try { Undo.snap = { slot: Game.slot, y: s.season.year, json: JSON.stringify(s, Game.packRoster) }; } catch (e) { Undo.snap = null; }
  },
  used(s) { return s.undoY === s.season.year; },
  // maç bitti: sonuç not edilir (tanıtım yalnız yenilgide gösterilir)
  played(sum, ctx) {
    const s = Game.state;
    if (!s || !sum || !sum.played) return;
    const opp = ctx && (ctx.side === 'home' ? ctx.away : ctx.home);
    Undo.last = { slot: Game.slot, y: s.season.year, res: sum.res, opp: opp ? opp.name : '' };
  },
  can() {
    const s = Game.state, u = Undo.snap;
    return !!(s && u && u.slot === Game.slot && u.y === s.season.year && Undo.last && Undo.last.slot === Game.slot && !Undo.used(s));
  },
  // ana ekrandaki düğme: Premium+'ta kullanılabilir hak, yoksa yalnız yenilgiden sonra kilitli tanıtım
  button() {
    const s = Game.state, L = Undo.last;
    if (!s || !L || L.slot !== Game.slot || L.y !== s.season.year || s.mode === 'wc') return '';
    if (typeof Plus !== 'undefined' && Plus.has()) {
      if (!Undo.can()) return '';
      return `<button class="btn btn-ghost undo-btn" data-undo>↶ Son maçı geri al <small>sezonda 1 hak</small></button>`;
    }
    if (L.res !== 'L' || typeof Plus === 'undefined' || !Plus.on()) return '';
    return `<button class="btn btn-ghost undo-btn locked" data-undo>↶ Son maçı geri al <small>Premium+</small></button>`;
  },
  run() {
    if (typeof Plus !== 'undefined' && !Plus.has()) return Plus.pitch('Geri al', 'undo', 'Kötü giden maçı geri al ve yeniden oyna. Premium+ ile her sezon bir kez son maçını geri alabilirsin.');
    if (!Undo.can()) return Game.toast('Geri alınacak maç yok.', 'info');
    const L = Undo.last;
    Game.modal(`<h3>↶ Son maç geri alınsın mı?</h3><p>${L.opp ? `<b>${U.esc(L.opp)}</b> maçı ve ` : ''}maçtan sonra olan her şey silinir; maç öncesine dönersin. Bu sezon için tek hakkın.</p>`, [
      { t: 'Vazgeç', cls: 'btn-ghost' },
      { t: 'Geri al', cls: 'btn-big', fn: () => {
        try {
          const st = JSON.parse(Undo.snap.json, Game.unpackRoster);
          st.undoY = st.season.year;
          Game.state = st; Undo.snap = null; Undo.last = null;
          Game.save(); Game.render();
          Premium.track('plus_undo');
          Game.toast('↶ Maç geri alındı. Yeniden oynayabilirsin.', 'good');
        } catch (e) { Game.toast('Geri alma yapılamadı.', 'bad'); }
      } },
    ]);
  },
};
document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('[data-undo]') && Game.state) Undo.run(); });

// ---------- Hızlı ilerleme ----------
// Seçilen hedefe kadar maçlar simüle edilir; aksiyon hakları seçilen plana göre kullanılır.
// Karar gerektiren bir pencere, yeni transfer teklifi ya da sezon sonu gelince durur.
// Ücretsiz hızlı ilerleme: Premium+ olmayanlara tüm kariyerler boyunca toplam 10 HAFTA (cihaz başına),
// haftalar bitince günde bir kez reklam izleyerek 1 hafta daha. Simüle edilen her lig haftası 1 hafta düşer.
// Eski sürümde sayılan kullanım sayısı (KU) bir kez haftaya çevrilir: her eski kullanım 1 hafta sayılır.
const FFree = {
  MAX: 10, KU: 'starfoot_ff_used', KW: 'starfoot_ff_wk', KA: 'starfoot_ff_ad', KB: 'starfoot_ff_bonus',
  g(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  s(k, v) { try { localStorage.setItem(k, String(v)); } catch (e) { /* yok */ } },
  used() {
    let w = FFree.g(FFree.KW);
    if (w === null) { w = Math.min(FFree.MAX, Math.max(0, parseInt(FFree.g(FFree.KU), 10) || 0)); FFree.s(FFree.KW, w); }
    return Math.max(0, parseInt(w, 10) || 0);
  },
  left() { return Math.max(0, FFree.MAX - FFree.used()); },
  bonus() { return Math.max(0, parseInt(FFree.g(FFree.KB), 10) || 0); },
  avail() { return FFree.left() + FFree.bonus(); },
  today() { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; },
  adToday() { return FFree.g(FFree.KA) === FFree.today(); },
  can() { return FFree.avail() > 0; },
  // n hafta düşer: önce ücretsiz haftalar, sonra reklamla kazanılanlar
  consume(n) {
    for (let i = 0; i < n; i++) {
      if (FFree.left() > 0) FFree.s(FFree.KW, FFree.used() + 1);
      else if (FFree.bonus() > 0) FFree.s(FFree.KB, FFree.bonus() - 1);
    }
  },
  // hakları bitince: günde bir reklamla 1 hak ya da Premium+
  out() {
    const canAd = typeof Ads !== 'undefined' && !FFree.adToday();
    if (!canAd) return Plus.pitch('Hızlı ilerleme', 'ff_out', 'Ücretsiz hızlı ilerleme haftaların bitti. Premium+ ile sınırsız hızlı ilerle, kötü giden maçı geri al ve çok daha fazlası. Yarın reklam izleyerek 1 hafta daha kazanabilirsin.');
    if (typeof Premium !== 'undefined') Premium.track('ff_out_view', { source: 'ff_out' });
    const m = Game.modal(`<div class="ev-tag">Hızlı ilerleme</div><h2>⏩ Ücretsiz hakların bitti</h2>
      <p>10 haftalık ücretsiz hızlı ilerlemeni kullandın. Günde bir kez reklam izleyerek 1 hafta daha kazanabilir ya da Premium+ ile sınırsız ilerleyebilirsin.</p>`, [
      { t: 'Kapat', cls: 'btn-ghost' },
      { t: `${Icon('play')} Reklam izle · 1 hafta`, cls: 'btn-ghost', fn: () => {
        Ads.show().then((ok) => {
          if (ok) { FFree.s(FFree.KA, FFree.today()); FFree.s(FFree.KB, FFree.bonus() + 1); if (typeof Premium !== 'undefined') Premium.track('ff_ad_reward', {}); Game.toast('+1 hafta hızlı ilerleme', 'good'); }
          Game.render();
        });
      } },
      { t: `${Icon('star')} Premium+ · sınırsız`, cls: 'btn-big', fn: () => setTimeout(() => Plus.pitch('Hızlı ilerleme', 'ff_out'), 80) },
    ], { wide: true });
    return m;
  },
};

const FF = {
  on: false, stop: false,
  PLANS: [
    ['bal', 'Dengeli', 'Enerjin iyiyse antrenman yaparsın, düşükse dinlenirsin.'],
    ['train', 'Antrenman', 'Her hak antrenmana gider; enerji çok düşükse dinlenirsin.'],
    ['intense', 'Yoğun', 'Daha hızlı gelişim; daha çok yorgunluk ve sakatlık riski.'],
    ['rest', 'Dinlen', 'Hakları dinlenmeye harcarsın, enerjin hep yüksek kalır.'],
  ],
  euCup(id) { const c = Game.state.cups && Game.state.cups[id]; return !!(c && !c.dom && !c.youth); },
  button() {
    const s = Game.state;
    if (!s || s.mode === 'wc' || Game.inStreet() || typeof Plus === 'undefined' || !Plus.on()) return '';
    // lig fikstürü yokken (ör. seçme kampı) hızlı ilerleme gösterilmez
    let lg = null; try { lg = Game.league(); } catch (e) { lg = null; }
    if (!lg || !lg.fixtures || !lg.table) return '';
    if (Plus.has()) return '<button class="btn btn-ghost ff-btn" data-ff>⏩ Hızlı ilerle</button>';
    const tag = FFree.left() > 0 ? `Ücretsiz ${FFree.left()}/${FFree.MAX} hf` : FFree.bonus() > 0 ? `${FFree.bonus()} hf` : 'Premium+';
    return `<button class="btn btn-ghost ff-btn ${FFree.can() ? '' : 'locked'}" data-ff>⏩ Hızlı ilerle <small>${tag}</small></button>`;
  },
  // kalan lig maçları (bu haftaki maç hariç: o zaten sıradaki maç)
  fixtures() {
    const s = Game.state, lg = Game.league(), me = s.clubId;
    const rank = {};
    World.sortedTable(lg).forEach((x, i) => (rank[x.id] = i + 1));
    const out = [];
    for (let r = s.season.round + 1; r < lg.fixtures.length; r++) {
      const f = (lg.fixtures[r] || []).find(([h, a]) => h === me || a === me);
      if (!f) continue;
      const home = f[0] === me, opp = home ? f[1] : f[0];
      out.push({ r, opp, home, rank: rank[opp], derby: typeof Big !== 'undefined' && !Game.isYouth() ? Big.derby(f[0], f[1]) : null });
    }
    return out;
  },
  open() {
    let lg0 = null; try { lg0 = Game.league(); } catch (e) { lg0 = null; }
    if (!lg0 || !lg0.fixtures || !lg0.table) return Game.toast('Hızlı ilerleme lig maçları başlayınca açılır.', 'info');
    if (!Plus.has() && !FFree.can()) return FFree.out();
    const s = Game.state;
    const fx = FF.fixtures();
    if (!fx.length) return Game.toast('Bu sezon atlanacak maç kalmadı.', 'info');
    // ücretsiz oyuncu: yalnız kalan haftası kadar ilerideki maçlar seçilebilir
    const free = !Plus.has(), cap = free ? FFree.avail() : Infinity;
    const okR = (x) => x.r - s.season.round <= cap;
    const fxOk = fx.filter(okR);
    if (!fxOk.length) return FFree.out();
    let def = (FF.last && fxOk.find((x) => x.r === FF.last.r)) || fxOk.find((x) => x.derby) || fxOk[Math.min(3, fxOk.length - 1)];
    const plan = (FF.last && FF.last.p) || 'bal';
    const focusL = STATS.find((x) => x.k === s.trainFocus).l;
    const club = (id) => s.world.clubs[id] || { id, name: id };
    const rows = fx.map((x) => `<label class="ffx-row ${x.derby ? 'derby' : ''}${okR(x) ? '' : ' locked'}"><input type="radio" name="ffr" value="${x.r}" ${x.r === def.r ? 'checked' : ''}${okR(x) ? '' : ' disabled'}>
        <span class="ffx-w"><b>${x.r + 1}</b><small>Hafta</small></span>
        <span class="ffx-t">${UI.shirt(club(x.opp))}<span class="ffx-n"><b>${U.esc(Game.teamName(x.opp))}</b><small>${x.home ? 'İç saha' : 'Deplasman'}${x.rank ? ` · ${x.rank}. sırada` : ''}</small></span></span>
        ${!okR(x) ? '<i class="ffx-tag ffx-lk">Premium+</i>' : x.derby ? `<i class="ffx-tag">${U.esc(x.derby)}</i>` : `<span class="ffx-in">${x.r - s.season.round} hf sonra</span>`}
      </label>`).join('');
    const seg = FF.PLANS.map(([k, l]) => `<label class="ffp-seg"><input type="radio" name="ffp" value="${k}" ${k === plan ? 'checked' : ''}><span>${l}</span></label>`).join('');
    const m = Game.modal(`<div class="ffx">
      <h2>Hızlı ilerle</h2>
      <p class="muted ffx-sub">Seçtiğin maça kadar haftalar simüle edilir, o maçı sen oynarsın.</p>
      ${free ? `<p class="ffx-free">Ücretsiz hızlı ilerleme: <b>${FFree.avail()}</b> hafta kaldı · Premium+ ile sınırsız</p>` : ''}
      <div class="ffx-lbl">Hangi maça kadar?</div>
      <div class="ffx-list">${rows}</div>
      <div class="ffx-lbl">Aradaki haftalarda aksiyon hakların <small>Odak: ${U.esc(focusL)}</small></div>
      <div class="ffp">${seg}</div>
      <p class="ffp-d" id="ffp-d">${FF.PLANS.find((x) => x[0] === plan)[2]}</p>
      <div class="ffx-opts">
        <label class="ffx-tg"><input type="checkbox" id="ff-cup" ${FF.last && FF.last.cup === false ? '' : 'checked'}><span>Kupa ve Avrupa maçlarında dur, onları ben oynayayım</span></label>
        <label class="ffx-tg"><input type="checkbox" id="ff-off" ${FF.last && FF.last.off === false ? '' : 'checked'}><span>Transfer teklifi gelince dur</span></label>
      </div>
    </div>`, [
      { t: 'Vazgeç', cls: 'btn-ghost' },
      { t: '⏩ Başlat', cls: 'btn-big', keep: true, fn: () => {
        let r = +(NZ((m.querySelector('input[name="ffr"]:checked') || {}).value, def.r));
        if (free && r - Game.state.season.round > FFree.avail()) r = def.r;
        const pl = (m.querySelector('input[name="ffp"]:checked') || {}).value || 'bal';
        const cup = m.querySelector('#ff-cup').checked, off = m.querySelector('#ff-off').checked;
        FF.last = { r, p: pl, cup, off };
        m.classList.add('hidden'); m.innerHTML = '';
        FF.run({ r, cup, off }, pl);
      } },
    ], { wide: true });
    m.querySelectorAll('input[name="ffp"]').forEach((i) => (i.onchange = () => { m.querySelector('#ffp-d').textContent = FF.PLANS.find((x) => x[0] === i.value)[2]; }));
    const sel = m.querySelector('input[name="ffr"]:checked');
    if (sel) sel.closest('.ffx-row').scrollIntoView({ block: 'center' });
  },
  // bir aksiyon hakkını plana göre kullanır
  useAp(plan, tally) {
    const s = Game.state, p = s.player;
    const train = (k, cost) => {
      Player.addEnergy(p, -cost);
      tally.gain += Player.train(p, s.trainFocus, k * 0.85, Game.facility()) || 0;
      tally.train++;
      if (k > 1.5 && U.chance(Player.injuryChance(p, 0.035))) Game.injure(U.randi(1, 3), 'yoğun antrenmanda');
    };
    const rest = () => { Player.addEnergy(p, 20); Player.addMorale(p, 2); tally.rest++; };
    if (p.injuryWeeks > 0 || plan === 'rest') rest();
    else if (plan === 'intense') { if (p.energy >= 55) train(1.8, 24); else rest(); }
    else if (plan === 'train') { if (p.energy >= 30) train(1, 12); else rest(); }
    else { if (p.energy >= 55) train(1, 12); else rest(); }
    s.ap--;
  },
  // sıradaki maçtan önce durulacak mı
  why(t, start) {
    const s = Game.state;
    if (FF.stop) return 'Durduruldu.';
    if (s.pendingCup && t.cup) return FF.euCup(s.pendingCup) ? 'Avrupa maçı geldi.' : 'Kupa maçı geldi.';
    // milli maçlar (hazırlık dahil) her zaman oyuncuya bırakılır; ilerleme bir milli maçla başladıysa o ilk maç simüle edilir
    if (s.pendingIntl && !(start.intl && start.first)) return 'Milli maçlar seni bekliyor!';
    if (!s.pendingCup && !s.pendingIntl) {
      if (!Game.nextFixture()) return 'Sezonun son maçı oynandı.';
      if (s.season.round >= t.r) return 'Seçtiğin maça geldin.';
    }
    if (t.off && (s.offers || []).length > start.offers) return 'Yeni transfer teklifi geldi.';
    return '';
  },
  // açık pencere: tek düğmeli bilgi penceresiyse kapatılır, seçim gerekiyorsa ilerleme durur
  modalGate() {
    const m = document.getElementById('modal');
    if (!m || m.classList.contains('hidden')) return 'ok';
    // hızlı ilerlemede güvenle seçilebilen seçenek (ör. hediye paketini normal aç)
    const safe = m.querySelector('[data-ffsafe]');
    if (safe) { safe.closest('button').click(); return 'ok'; }
    const bs = m.querySelectorAll('.modal-btns button');
    const extra = m.querySelectorAll('[data-offer], [data-street], input, select, .ev-opts button, .press-a button');
    if (bs.length <= 1 && !extra.length) { if (bs[0]) bs[0].click(); else { m.classList.add('hidden'); m.innerHTML = ''; } return 'ok'; }
    return 'stop';
  },
  ov(txt) {
    let el = document.getElementById('ffov');
    if (txt === null) { if (el) el.remove(); return; }
    if (!el) {
      el = U.el('<div id="ffov"><div class="ffov-c"><i class="busy-s"></i><b></b><small></small><button class="btn btn-ghost" id="ff-stop">Durdur</button></div></div>');
      document.body.appendChild(el);
      el.querySelector('#ff-stop').onclick = () => { FF.stop = true; el.querySelector('small').textContent = 'Bu maçtan sonra duracak…'; };
    }
    el.querySelector('b').textContent = txt;
  },
  async run(t, plan) {
    const s0 = Game.state;
    if (!s0 || FF.on) return;
    FF.on = true; FF.stop = false;
    const start = { tw: !!Game.tWindow(s0.season.round), offers: (s0.offers || []).length, y: s0.season.year, intl: !!s0.pendingIntl, first: true };
    const tally = { m: 0, g: 0, a: 0, r: 0, w: 0, d: 0, l: 0, train: 0, rest: 0, gain: 0 };
    const t0 = { g: s0.player.totals.goals, a: s0.player.totals.assists, apps: s0.player.totals.apps, rs: s0.player.totals.ratingSum };
    let weeks = 0, reason = '', lastRound = s0.season.round, guard = 0;
    const free = !(typeof Plus !== 'undefined' && Plus.has());
    Premium.track('plus_ff', { weeks: t.r - s0.season.round, plan });
    try {
      while (guard++ < 160) {
        const s = Game.state;
        if (FF.modalGate() === 'stop') {
          const m = document.getElementById('modal');
          // teklif, sezon sonu gibi büyük kararlarda dur; olaylarda seçim yapılınca devam et
          if (m.querySelector('[data-offer], [data-street], .ceremony')) { reason = 'Karar vermen gereken bir durum var.'; break; }
          FF.ov(null);
          const card = m.querySelector('.modal-card');
          if (card && !card.querySelector('.ff-note')) card.insertBefore(U.el('<p class="ff-note">⏩ Seçimini yap, hızlı ilerleme kaldığı yerden devam edecek.</p>'), card.querySelector('.modal-btns'));
          await new Promise((res) => { const iv = setInterval(() => { if (m.classList.contains('hidden') || FF.stop) { clearInterval(iv); res(); } }, 150); });
          if (FF.stop) { reason = 'Durduruldu.'; break; }
          await new Promise((r) => setTimeout(r, 250));
          continue;
        }
        if (s.season.year !== start.y) { reason = 'Yeni sezon başladı.'; break; }
        reason = FF.why(t, start);
        // ücretsiz haftalar bitti: sıradaki lig maçından önce dur (bekleyen kupa/milli maç hafta düşürmez)
        if (!reason && free && !FFree.can() && !s.pendingCup && !s.pendingIntl) reason = 'Ücretsiz hızlı ilerleme haftaların bitti.';
        start.first = false;
        if (reason) break;
        FF.ov(`⏩ ${s.season.year} · ${Math.min(s.season.round + 1, Game.rounds())}. hafta simüle ediliyor`);
        while (s.ap > 0) FF.useAp(plan, tally);
        await Promise.race([Game.playNext(), new Promise((r) => setTimeout(r, 15000))]);
        await new Promise((r) => setTimeout(r, 60));
        const s2 = Game.state;
        if (s2.season.round !== lastRound) {
          const dw = Math.max(1, s2.season.round - lastRound);
          weeks += dw; lastRound = s2.season.round;
          if (free) FFree.consume(dw);
        }
        Undo.snap = null; // hızlı ilerlemede geri al yok
      }
    } catch (e) { reason = 'Bir hata oluştu, ilerleme durdu.'; console.error(e); }
    FF.on = false; FF.ov(null);
    if (free && typeof Premium !== 'undefined') Premium.track('ff_free_use', { weeks, left: FFree.left(), bonus: FFree.bonus() });
    const p = Game.p, T = p.totals;
    const apps = T.apps - t0.apps, g = T.goals - t0.g, a = T.assists - t0.a, avg = apps ? (T.ratingSum - t0.rs) / apps : 0;
    Game.save(); Game.render();
    const res = `<div class="ff-sum"><h3>⏩ Hızlı ilerleme bitti</h3><p>${reason || ''}</p>
      <div class="ms-grid"><div><span>Hafta</span><b>${weeks}</b></div><div><span>Maç</span><b>${apps}</b></div><div><span>Gol</span><b>${g}</b></div><div><span>Asist</span><b>${a}</b></div><div><span>Ort. reyting</span><b>${apps ? avg.toFixed(2) : '-'}</b></div><div><span>Antrenman / dinlenme</span><b>${tally.train} / ${tally.rest}</b></div></div>
      ${tally.gain ? `<p class="muted">${STATS.find((x) => x.k === Game.state.trainFocus).l} +${tally.gain.toFixed(2)}</p>` : ''}</div>`;
    const m = document.getElementById('modal');
    if (m && !m.classList.contains('hidden')) {
      // karar penceresi açık: özeti bildirim olarak göster
      Game.toast(`⏩ ${weeks} hafta · ${apps} maç · ${g} gol · ${a} asist. ${reason}`, 'info');
    } else Game.modal(res, [{ t: 'Tamam' }]);
  },
};
document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('[data-ff]') && Game.state) FF.open(); });
