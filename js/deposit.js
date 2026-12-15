// Banka: vadeli hesap. Oyuncu parasının bir kısmını 4, 12 ya da 24 haftalığına yatırır, vade sonunda faiziyle geri alır.
// Erken bozulursa yalnız ana para döner (faiz yanar). Getiri yatırımlardan (kiralık daire vb.) düşük tutulur; ekonomi bozulmaz.
// Kayıt: player.dep = [{ id, a: ana para, w: vade (hafta), r: toplam getiri oranı, left: kalan hafta }]
const Deposit = (() => {
  const TERMS = [{ w: 4, r: 0.004 }, { w: 12, r: 0.015 }, { w: 24, r: 0.036 }];
  const MAX_N = 3, MIN_A = 5000;
  const P = () => Game.state && Game.state.player;
  const list = () => { const p = P(); if (!p) return []; if (!Array.isArray(p.dep)) p.dep = []; return p.dep; };
  const on = () => { try { const s = Game.state; return !!(s && s.player && !Game.inStreet()); } catch (e) { return false; } };
  const money = (n) => U.money(n);
  const esc = (s) => U.esc(String(s));
  const pct = (r) => { const v = +(r * 100).toFixed(1); const tr = typeof I18N === 'undefined' || I18N.lang === 'tr'; return tr ? '%' + String(v).replace('.', ',') : v + '%'; };
  // bir vadeli hesaba yatırılabilecek en yüksek tutar: maaşla orantılı (zenginlik çoğaltma aracı olmasın)
  const cap = () => { let inc = 0; try { inc = Game.weeklyIncome() || 0; } catch (e) { inc = 0; } return Math.max(100000, Math.round(inc * 60)); };
  const maxNow = () => { const p = P(); return Math.max(0, Math.min(p ? Math.floor(p.money) : 0, cap())); };
  const interest = (d) => Math.round(d.a * d.r);
  const ledger = (t, n) => { try { if (typeof StarLife !== 'undefined' && StarLife.ledger) StarLife.ledger(t, n); } catch (e) { /* yok */ } };
  const total = () => list().reduce((t, d) => t + d.a, 0);
  const rerender = () => { try { Game.save(); } catch (e) { /* yok */ } if (typeof Phone !== 'undefined' && Phone.open) Phone.render(); else if (Game.render) Game.render(); };

  function open(i) {
    const t = TERMS[i], p = P();
    if (!t || !p || !on()) return;
    if (list().length >= MAX_N) return Game.toast('En fazla 3 vadeli hesabın olabilir.', 'bad');
    const mx = maxNow();
    if (mx < MIN_A) return Game.toast('Vadeli hesap için yeterli paran yok.', 'bad');
    const opts = [0.25, 0.5, 1].map((f) => Math.max(MIN_A, Math.floor((mx * f) / 1000) * 1000)).filter((a, k, arr) => a <= p.money && arr.indexOf(a) === k);
    const btns = opts.map((a) => ({ t: `${money(a)} · +${money(Math.round(a * t.r))}`, cls: 'btn-big', fn: () => put(i, a) }));
    btns.push({ t: 'Vazgeç', cls: 'btn-ghost' });
    Game.modal(`<h3>${t.w} haftalık vadeli hesap</h3><p>Ne kadar yatırmak istiyorsun?</p><p class="muted">Vade sonunda ana paran faiziyle hesabına geçer. Erken bozarsan faiz yanar.</p>`, btns);
  }
  function put(i, a) {
    const t = TERMS[i], p = P();
    if (!t || !p || !on()) return;
    a = Math.floor(a);
    if (!(a >= MIN_A) || a > p.money || a > cap() || list().length >= MAX_N) return Game.toast('Vadeli hesap açılamadı.', 'bad');
    p.money -= a;
    list().push({ id: Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36), a, w: t.w, r: t.r, left: t.w });
    ledger('Vadeli hesaba yatırıldı', -a);
    Game.toast(`Vadeli hesap açıldı: ${money(a)}`, 'good');
    rerender();
  }
  function ask(id) {
    const d = list().find((x) => x.id === id);
    if (!d) return;
    Game.modal(`<h3>Vadeyi bozmak istiyor musun?</h3><p>Ana paran (${money(d.a)}) hesabına geri döner.</p><p class="muted">Faiz yanar: +${money(interest(d))} alamazsın.</p>`, [
      { t: 'Vadeyi boz', cls: 'btn-ghost', fn: () => brk(id) },
      { t: 'Vazgeç', cls: 'btn-big' },
    ]);
  }
  function brk(id) {
    const L = list(), i = L.findIndex((x) => x.id === id), p = P();
    if (i < 0 || !p) return;
    const d = L.splice(i, 1)[0];
    p.money += d.a;
    ledger('Vadeli hesap bozuldu', d.a);
    Game.toast('Vade bozuldu, ana paran hesabında.', 'info');
    rerender();
  }
  // haftalık: vadesi dolan hesap faiziyle vadesiz hesaba geçer
  function week() {
    const p = P();
    if (!p || !Array.isArray(p.dep) || !p.dep.length) return;
    const keep = [];
    p.dep.forEach((d) => {
      if (!d || !(d.a > 0)) return;
      d.left = (d.left | 0) - 1;
      if (d.left > 0) { keep.push(d); return; }
      const g = interest(d);
      p.money += d.a + g;
      ledger('Vadeli hesap faizi', g);
      ledger('Vadeli hesap ana para', d.a);
      try { Game.news(`🏦 Vadeli hesabın doldu: ${money(d.a + g)} hesabına geçti (faiz +${money(g)}).`, 'good'); } catch (e) { /* yok */ }
    });
    p.dep = keep;
  }
  // emeklilikte açık hesaplar işlemiş faiziyle kapanır
  function settle() {
    const p = P();
    if (!p || !Array.isArray(p.dep) || !p.dep.length) return;
    p.dep.forEach((d) => { if (d && d.a > 0) { const done = Math.max(0, Math.min(1, (d.w - (d.left | 0)) / d.w)); p.money += d.a + Math.round(interest(d) * done); } });
    p.dep = [];
  }

  function html() {
    if (!on()) return '';
    const L = list();
    const rows = L.map((d) => `<div class="ph-tx dep-row"><span class="ph-ti dep-ic"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#9fc2ff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10l9-6 9 6"/><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18"/></svg></span><span>${d.w} haftalık vadeli<small><i>Vadeye ${Math.max(1, d.left | 0)} hafta</i> · <i>+${money(interest(d))}</i></small></span><b>${money(d.a)}</b><button class="dep-brk" type="button" data-dep="b:${esc(d.id)}">Boz</button></div>`).join('');
    const full = L.length >= MAX_N;
    const cards = TERMS.map((t, i) => `<button class="dep-term" type="button" data-dep="o:${i}"${full ? ' disabled' : ''}><b>${t.w} haftalık</b><span>Getiri</span><em>${pct(t.r)}</em></button>`).join('');
    return `<div class="ph-secl">Vadeli hesap</div><div class="dep-box">${rows}${L.length ? `<div class="ph-tx tot"><span></span><span>Vadelideki paran</span><b>${money(total())}</b></div>` : '<p class="dep-note">Paranı vadeye yatır, vade sonunda faiziyle geri al.</p>'}<div class="dep-terms">${cards}</div>${full ? '<p class="dep-note">En fazla 3 vadeli hesabın olabilir.</p>' : ''}</div>`;
  }

  function install() {
    if (typeof Phone === 'undefined' || typeof Game === 'undefined') return;
    // maaş kartlarının hemen altında, hesap hareketlerinden önce
    const prevTx = Phone.bankTx;
    Phone.bankTx = () => { let h = ''; try { h = html(); } catch (e) { console.error(e); } return h + (prevTx ? prevTx() : ''); };
    document.addEventListener('click', (e) => {
      const b = e.target && e.target.closest && e.target.closest('[data-dep]');
      if (!b || b.disabled) return;
      const [c, arg] = String(b.dataset.dep).split(':');
      e.stopPropagation();
      try { if (c === 'o') open(+arg); else if (c === 'b') ask(arg); } catch (err) { console.error(err); }
    }, true);
    const aw = Game.advanceWeek;
    Game.advanceWeek = function () {
      try { if (Game.state && Game.state.player) week(); } catch (e) { console.error(e); }
      return aw.apply(this, arguments);
    };
    const ret = Game.retire;
    if (typeof ret === 'function') Game.retire = function () { try { settle(); } catch (e) { console.error(e); } return ret.apply(this, arguments); };
  }
  install();
  return { TERMS, list, total, week, settle, put, brk, cap, html };
})();
