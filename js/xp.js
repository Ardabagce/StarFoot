// Yıldız Deneyimleri: Yıldız Token ile yaşanan, başka yoldan ulaşılamayan özel anlar (telefonda "Deneyim" uygulaması).
// Ödüller hissedilir ama küçüktür; maçı parayla kazandırmaz. Her deneyim haftada bir (özel antrenman ve VIP gece sezonda bir).
// Token yetmezse token penceresi açılır (satın alma mantığı js/tokens.js'te; burada yalnız harcanır).
// Kayıt: player.xp = { w: 'yıl-hafta', done: { k: 1 }, sy: { k: yıl } }
const StarXP = (() => {
  const LIST = [
    { k: 'school', sc: ['g_fschool', 'pen'], n: 'Çocuk futbol okulunu ziyaret', d: 'Minik futbolcularla antrenman, imza ve bol fotoğraf.', cost: 3, img: 'academy', fx: { fans: 6, fam: 3, fame: 0.3 } },
    { k: 'backstage', sc: ['concert', 'backstage'], n: 'Konserde sahne arkası', d: 'Sevdiğin sanatçıyla kulis sohbeti ve sahne önünde bir gece.', cost: 3, img: 'club', fx: { m: 8, fame: 0.3 } },
    { k: 'chef', sc: ['rest', 'chef'], n: 'Ünlü bir şefle akşam yemeği', d: 'Şehrin en iyi restoranında, sana özel menü.', cost: 4, img: 'resto', fx: { m: 5, gf: 8 }, alt: { m: 5, fam: 6 } },
    { k: 'spa', sc: ['spa', 'massage'], n: 'Özel iyileşme günü', d: 'Fizyoterapist, kriyoterapi ve uzun bir uyku. Sakatsan iyileşmen hızlanır.', cost: 4, img: 'spa', fx: { e: 25 }, heal: 1 },
    { k: 'video', sc: ['stadium', 'tact'], n: 'Analiz uzmanıyla birebir seans', d: 'Maçlarını kare kare izleyip hocanın planını birlikte çözüyorsunuz.', cost: 5, img: 'tv', fx: { coach: 6, team: 3, m: 2 } },
    { k: 'legend', sc: ['train', 'shoot'], n: 'Efsane bir hocayla özel antrenman', d: 'Bir efsaneden birebir ders. Antrenman odağındaki özelliğin kalıcı olarak +1.', cost: 6, img: 'camp', fx: { coach: 2 }, stat: 1, season: 1 },
    { k: 'nyparty', sc: ['club', 'dance'], n: 'Yılbaşı gecesi partisi', d: 'Şehrin en güzel terasında havai fişekler ve sevdiklerinle yeni yıl.', cost: 4, img: 'party', fx: { m: 10, gf: 6 }, alt: { m: 10, fam: 5 }, when: () => typeof Winter !== 'undefined' && Winter.on() },
    { k: 'gala', sc: ['c_gala', 'dine'], n: 'Yıldızlar gecesi, VIP masa', d: 'Kırmızı halı, ünlü konuklar ve bütün kameralar sende.', cost: 7, img: 'gala', fx: { m: 6, fame: 1 }, season: 1, min: 30 },
  ];
  const T2 = (x) => (typeof I18N !== 'undefined' && I18N.t ? I18N.t(x) : x);
  const esc = (x) => (typeof U !== 'undefined' && U.esc ? U.esc(String(x)) : String(x));
  const P = () => Game.state && Game.state.player;
  const on = () => { try { const s = Game.state; return !!(s && s.player && !Game.inStreet() && s.player.age >= 15); } catch (e) { return false; } };
  const wk = () => { const s = Game.state; return `${s.season.year}-${s.season.round}`; };
  function D() {
    const p = P(); if (!p.xp || typeof p.xp !== 'object') p.xp = { w: '', done: {}, sy: {} };
    const x = p.xp; x.sy = x.sy || {};
    if (x.w !== wk()) { x.w = wk(); x.done = {}; }
    return x;
  }
  const gf = () => { try { return (P().life || {}).gf || null; } catch (e) { return null; } };
  const fxOf = (x) => (x.alt && !gf() ? x.alt : x.fx);
  function state(x) {
    const p = P(), d = D(), y = Game.state.season.year;
    if (x.min && (p.fame || 0) < x.min) return 'fame';
    if (x.season && d.sy[x.k] === y) return 'season';
    if (d.done[x.k]) return 'week';
    return 'ok';
  }
  function chips(x) {
    const f = fxOf(x), out = [];
    const L = { m: 'Moral', e: 'Enerji', fam: 'Aile', gf: 'İlişki', coach: 'Hoca', team: 'Takım', fans: 'Taraftar', fame: 'Ün' };
    Object.keys(f).forEach((k) => out.push(`<span class="sl-chip pos"><i>${esc(T2(L[k]))}</i> <b>+${f[k]}</b></span>`));
    if (x.stat) out.push(`<span class="sl-chip pos"><i>${esc(T2('Özellik'))}</i> <b>+${x.stat}</b></span>`);
    if (x.heal) out.push(`<span class="sl-chip pos"><i>${esc(T2('Sakatlık'))}</i> <b>-1 ${esc(T2('hafta'))}</b></span>`);
    return out.join('');
  }
  const img = (k) => `<img class="sl-img" src="${typeof SLArt !== 'undefined' ? SLArt.url(k) : ''}" alt="" loading="lazy" decoding="async">`;
  const tok = (n) => `<span class="xp-tok"><svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9z" fill="#ffd84a"/></svg>${n}</span>`;

  function view() {
    const left = typeof Tokens !== 'undefined' ? Tokens.left() : 0;
    const card = (x) => {
      const s = state(x);
      const btn = s === 'ok' ? `<button class="sl-btn xp-go" data-xp="${x.k}" type="button">${esc(T2('Yaşa'))} ${tok(x.cost)}</button>`
        : `<span class="sl-tag ${s === 'fame' ? 'lock' : 'own'}">${esc(T2(s === 'week' ? 'Bu hafta yaşadın' : s === 'season' ? 'Bu sezon yaşadın' : 'Ün gerekli'))}${s === 'fame' ? ` ${x.min}` : ''}</span>`;
      return `<div class="sl-card xp-card${s === 'ok' ? '' : ' done'}">${img(x.img)}<div class="sl-cb"><b>${esc(T2(x.n))}</b><small>${esc(T2(x.d))}</small><div class="sl-chips">${chips(x)}</div><div class="sl-pr"><span></span>${btn}</div></div></div>`;
    };
    const top = Phone.ui && Phone.ui.top ? Phone.ui.top(T2('Deneyim')) : '';
    return `<div class="ph-appv sl xp">${top}<div class="ph-body">
      <div class="xp-head"><div><b>${esc(T2('Yıldız Deneyimleri'))}</b><small>${esc(T2('Tokenle yaşanan, başka yoldan ulaşılamayan anlar.'))}</small></div><div class="xp-bal">${tok(left)}<button class="xp-buy" data-xp="buy" type="button">${esc(T2('Token al'))}</button></div></div>
      ${LIST.filter((x) => !x.when || x.when()).map(card).join('')}
      <p class="ph-note">${esc(T2(Tokens.per('Haftalık tokenlerin her oyun haftası yenilenir. Satın aldığın tokenler kalıcıdır.', 'Günlük tokenlerin her gün yenilenir. Satın aldığın tokenler kalıcıdır.')))}</p>
    </div></div>`;
  }
  function apply(x) {
    const p = P(), f = fxOf(x), out = [];
    const L = { m: 'Moral', e: 'Enerji', fam: 'Aile', gf: 'İlişki', coach: 'Hoca', team: 'Takım', fans: 'Taraftar', fame: 'Ün' };
    Object.keys(f).forEach((k) => {
      const v = f[k];
      if (k === 'm') Player.addMorale(p, v); else if (k === 'e') Player.addEnergy(p, v); else if (k === 'fame') Player.addFame(p, v);
      else if (k === 'gf') { const g = gf(); if (g) g.rel = U.clamp((g.rel || 0) + v, 0, 100); } else if (k === 'fam') Player.addRel(p, 'family', v);
      else Player.addRel(p, k, v);
      out.push(`${T2(L[k])} +${v}`);
    });
    if (x.stat) {
      const st = Game.state, key = (p.stats && p.stats[st.trainFocus] != null) ? st.trainFocus : Object.keys(p.stats)[0];
      const before = p.stats[key], cap = Math.min(99, (p.potential || 90) + 4);
      if (before < cap) { p.stats[key] = Math.min(cap, before + x.stat); out.push(`${T2((typeof STATS !== 'undefined' && (STATS.find((q) => q.k === key) || {}).l) || key)} +${p.stats[key] - before}`); }
      else out.push(T2('Bu özellikte zirvedesin'));
    }
    if (x.heal && p.injuryWeeks > 0) { p.injuryWeeks = Math.max(0, p.injuryWeeks - 1); out.push(`${T2('Sakatlık')} -1 ${T2('hafta')}`); }
    return out;
  }
  function run(k) {
    const x = LIST.find((q) => q.k === k), p = P();
    if (!x || !p || !on() || state(x) !== 'ok' || typeof Tokens === 'undefined' || (x.when && !x.when())) return;
    if (Tokens.left() < x.cost) {
      const need = x.cost - Tokens.left();
      try { Premium.track('xp_need', { k, cost: x.cost, need }); } catch (e) { /* yok */ }
      Game.modal(`<h3>${esc(T2('Token yetmiyor'))}</h3><p>${esc(T2(x.n))}: ${tok(x.cost)}</p><p class="muted">${esc(T2('{n} token daha gerekiyor.').replace('{n}', need))}</p>`, [
        { t: esc(T2('Token al')), cls: 'btn-big', fn: () => Tokens.shop({ src: 'xp' }) },
        { t: esc(T2('Kapat')), cls: 'btn-ghost' },
      ]);
      return;
    }
    // hepsi ya da hiçbiri, tek 'sf:token' olayı (Yıldız Hayatı seviyesi deneyimi bir aktivite sayar)
    const ok = typeof Places !== 'undefined' && Places.tok && Places.tok.spend ? Places.tok.spend(x.cost, { k: 'xp', a: k }) : (() => { for (let i = 0; i < x.cost; i++) if (!Tokens.spend({ k: 'xp', a: k })) return false; return true; })();
    if (!ok) return;
    const d = D(); d.done[k] = 1; if (x.season) d.sy[k] = Game.state.season.year;
    const res = apply(x);
    try { Premium.track('xp_do', { k, cost: x.cost }); } catch (e) { /* yok */ }
    try { Game.news(`${T2(x.n)}: ${res.join(' · ')}`, 'good'); } catch (e) { /* yok */ }
    try { Game.save(); } catch (e) { /* yok */ }
    if (typeof Tokens !== 'undefined' && Tokens.refreshUI) try { Tokens.refreshUI(); } catch (e) { /* yok */ }
    const card = () => Game.modal(`${img(x.img)}<h3>${esc(T2(x.n))}</h3><p>${res.map(esc).join(' · ')}</p>`, [{ t: esc(T2('Harika!')), cls: 'btn-big' }], { cls: 'xp-done' });
    // ödül ve token yukarıda kesinleşti; 3D sahnesi yalnız gösterim (açılamazsa kart hemen gelir)
    if (x.sc && typeof Places !== 'undefined' && Places.stage) {
      try { if (Phone.open && Phone.close) Phone.close(); } catch (e) { /* yok */ }
      try { Places.stage(x.sc[0], x.sc[1], card); return; } catch (e) { console.error(e); }
    }
    card();
    if (Phone.open) Phone.render();
  }
  function install() {
    if (typeof Phone === 'undefined' || typeof Game === 'undefined') return;
    Phone.ext = Phone.ext || []; Phone.views = Phone.views || {};
    const ic = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.4 6.8 19l1-5.8L3.5 9.2l5.9-.9z"/><path d="M19 3v4M17 5h4"/></svg>';
    Phone.ext.push({ k: 'xp', n: 'Deneyim', bg: 'linear-gradient(135deg,#ffb347,#c2185b)', ic, on, badge: () => { try { return on() && LIST.some((x) => (!x.when || x.when()) && state(x) === 'ok') && D().seen !== wk() ? 1 : 0; } catch (e) { return 0; } } });
    Phone.views.xp = () => { try { D().seen = wk(); } catch (e) { /* yok */ } return view(); };
    document.addEventListener('click', (e) => {
      const b = e.target && e.target.closest && e.target.closest('[data-xp]');
      if (!b) return;
      e.stopPropagation();
      try { if (b.dataset.xp === 'buy') Tokens.shop({ src: 'xp' }); else run(b.dataset.xp); } catch (err) { console.error(err); }
    }, true);
  }
  install();
  return { LIST, run, state, view };
})();
if (typeof window !== 'undefined') window.StarXP = StarXP;
