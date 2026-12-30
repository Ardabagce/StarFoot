// Yıldız Token ile alınan kalıcı ürünler (1.0.42+). Satın alma akışına ve fiyatlara dokunmaz: yalnız Yıldız Token harcanır.
// İki tür:
//   acct   = hesap geneli: bütün kariyerlerde geçerli (localStorage 'sf_tokitems'; iPhone'da iCloud yedeğine girer)
//   career = kariyere özel: yalnız o kariyerde (kariyer kaydında p.tokItems)
// Geçerlilik satın almadan önce onay penceresinde açıkça yazılır. Harcama hepsi ya da hiçbiridir.
// Ürün almak bir "aktivite" değildir: Yıldız Hayatı / görevler için 'sf:token' olayı gönderilmez.
// Olaylar: tok_item_view { item, tokens, scope }, tok_item_buy { item, tokens, scope }.
const TokItems = (() => {
  const K = 'sf_tokitems';
  const ITEMS = {
    t_star: { kind: 'cel', scope: 'acct', cost: 25, ic: '🌠', name: 'Kayan Yıldız', desc: 'Dizlerinin üstünde kayar, gökyüzünden altın bir yıldız kayar.' },
    t_drum: { kind: 'cel', scope: 'acct', cost: 25, ic: '🥁', name: 'Tribün Davulu', desc: 'Tribünün önünde davul çalar, her vuruşta stadyum titrer.' },
  };
  const T2 = (x) => (typeof I18N !== 'undefined' && I18N.t ? I18N.t(x) : x);
  const esc = (x) => (typeof U !== 'undefined' && U.esc ? U.esc(String(x)) : String(x));
  const acct = () => { try { const v = JSON.parse(localStorage.getItem(K) || '{}'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } };
  const putAcct = (v) => { try { localStorage.setItem(K, JSON.stringify(v)); } catch (e) { /* yok */ } };
  const career = () => { try { const p = Game.p; if (!p) return null; if (!p.tokItems || typeof p.tokItems !== 'object') p.tokItems = {}; return p.tokItems; } catch (e) { return null; } };
  function has(id) {
    const it = ITEMS[id]; if (!it) return false;
    if (it.scope === 'acct') return !!acct()[id];
    const c = career(); return !!(c && c[id]);
  }
  const scopeTxt = (it) => T2(it.scope === 'acct' ? 'Tüm kariyerlerinde geçerli' : 'Yalnız bu kariyerde geçerli');
  const on = () => { try { return typeof Tokens !== 'undefined' && !(typeof Remote !== 'undefined' && Remote.off && Remote.off('tokitems')); } catch (e) { return false; } };

  // n token: hepsi ya da hiçbiri. Tek tek harcarken 'sf:token' olayları susturulur (aktivite sayılmasın)
  function spendN(n, id) {
    if (typeof Tokens === 'undefined' || Tokens.left() < n) return false;
    const mute = (e) => { e.stopImmediatePropagation(); };
    let got = 0;
    try {
      window.addEventListener('sf:token', mute, true);
      for (let i = 0; i < n; i++) { if (!Tokens.spend({ k: 'item', a: id })) break; got++; }
    } finally { window.removeEventListener('sf:token', mute, true); }
    if (got < n) {
      // olmaması gerekir (bakiye önceden kontrol edildi): harcananı hediye olarak geri koy
      if (got > 0) try { Tokens.addGift(got); } catch (e) { /* yok */ }
      return false;
    }
    try { Tokens.refreshUI(); } catch (e) { /* yok */ }
    return true;
  }
  function grant(id) {
    const it = ITEMS[id];
    if (it.scope === 'acct') { const a = acct(); a[id] = Date.now(); putAcct(a); }
    else { const c = career(); if (c) c[id] = (Game.state && Game.state.season && Game.state.season.year) || 1; }
    try { Game.save(); } catch (e) { /* yok */ }
  }
  function buy(id) {
    const it = ITEMS[id];
    if (!it || !on() || has(id)) return false;
    if (!spendN(it.cost, id)) return false;
    grant(id);
    try { Premium.track('tok_item_buy', { item: id, tokens: it.cost, scope: it.scope }); } catch (e) { /* yok */ }
    return true;
  }
  // onay penceresi: ne alınıyor, kaç token, nerede geçerli, bakiye
  function offer(id) {
    const it = ITEMS[id];
    if (!it || !on()) return;
    if (has(id)) return;
    try { Premium.track('tok_item_view', { item: id, tokens: it.cost, scope: it.scope }); } catch (e) { /* yok */ }
    const bal = Tokens.left(), enough = bal >= it.cost;
    const body = `<div class="ti-card"><div class="ti-ic" data-emo>${it.ic}</div><b>${esc(T2(it.name))}</b><p>${esc(T2(it.desc))}</p>
      <ul class="ti-facts"><li><span>${esc(T2('Bedel'))}</span><b>${it.cost} ${esc(T2('Yıldız Token'))}</b></li>
      <li><span>${esc(T2('Geçerlilik'))}</span><b>${esc(scopeTxt(it))}</b></li>
      <li><span>${esc(T2('Bakiyen'))}</span><b>${bal}</b></li></ul>
      ${enough ? '' : `<p class="ti-need">${esc(T2('{n} token daha gerekiyor.').replace('{n}', it.cost - bal))}</p>`}</div>`;
    const btns = enough
      ? [{ t: Paywall.cta(Paywall.coin('ti-coin'), esc(T2('Al')), String(it.cost)), cls: 'btn-big pw-cta', fn: () => {
        if (buy(id)) {
          try { Game.toast(`${it.ic} ${T2('{x} artık senin!').replace('{x}', T2(it.name))}`, 'good'); } catch (e) { /* yok */ }
          try { if (it.kind === 'cel' && Game.p) { Game.p.celeb = id; Game.save(); } } catch (e) { /* yok */ }
          try { Game.render(); } catch (e) { /* yok */ }
        } else { try { Game.toast(T2('Token yetmedi, hiçbir şey harcanmadı.'), 'bad'); } catch (e) { /* yok */ } }
      } }, { t: esc(T2('Vazgeç')), cls: 'btn-ghost pw-link' }]
      : [{ t: esc(T2('Token al')), cls: 'btn-big pw-cta', fn: () => { try { Tokens.shop({ need: it.cost }); } catch (e) { /* yok */ } } }, { t: esc(T2('Vazgeç')), cls: 'btn-ghost pw-link' }];
    if (typeof Paywall !== 'undefined' && Paywall.open) Paywall.open({ kind: 'tok', mini: true, title: esc(T2('Kalıcı ürün')), sub: '', body, btns });
  }

  // ---------- gol sevinçleri ----------
  (() => {
    if (typeof CELEBRATIONS === 'undefined' || typeof Celebrate === 'undefined') return;
    Object.keys(ITEMS).forEach((id) => { const it = ITEMS[id]; if (it.kind === 'cel' && !CELEBRATIONS.some((c) => c.id === id)) CELEBRATIONS.push({ id, ic: it.ic, tok: id, goals: 0, name: it.name, desc: it.desc }); });
    const open0 = Celebrate.open;
    Celebrate.open = (p, c) => (c && c.tok ? has(c.tok) : open0(p, c));
    Celebrate.DIA = Celebrate.DIA || {};
    // Kayan Yıldız: dizlerin üstünde kayış, gökten altın yıldız ve izi
    Celebrate.DIA.t_star = (c, t, o) => {
      const { W, H, dpr, f, fx } = o;
      fx.title = 'YILDIZ!';
      let x = W * (0.18 + 0.32 * Math.min(1, t / 0.7)), y = o.ground, rot = 0;
      if (t > 0.7) { const s = Math.min(1, (t - 0.7) / 0.8); x = W * (0.5 + 0.1 * (1 - Math.pow(1 - s, 3))); rot = -0.3 * Math.min(1, s * 3); y = o.ground + o.h * 0.06; f.speed = 0; f.dive = 1; }
      if (t > 1.5) f.armA = Math.min(2.6, (t - 1.5) * 5);
      fx.front = (cc, tt, px, py, ph) => {
        if (tt < 0.8) return;
        const k = Math.min(1, (tt - 0.8) / 0.9), e = 1 - Math.pow(1 - k, 2);
        const sx = W * 0.05, sy = H * 0.08, ex = px, ey = py - ph * 1.25;
        const cx = sx + (ex - sx) * e, cy = sy + (ey - sy) * e - Math.sin(e * Math.PI) * H * 0.06;
        cc.save(); cc.globalCompositeOperation = 'lighter';
        for (let i = 12; i >= 1; i--) {
          const kk = Math.max(0, e - i * 0.035), tx = sx + (ex - sx) * kk, ty = sy + (ey - sy) * kk - Math.sin(kk * Math.PI) * H * 0.06;
          cc.globalAlpha = 0.5 * (1 - i / 13); cc.fillStyle = '#ffd76a'; cc.beginPath(); cc.arc(tx, ty, (10 - i * 0.6) * dpr, 0, Math.PI * 2); cc.fill();
        }
        cc.restore();
        const r = (16 + (k >= 1 ? Math.sin(tt * 8) * 2 : 0)) * dpr;
        cc.save(); cc.translate(cx, cy); cc.rotate(tt * 3); cc.shadowColor = '#ffd76a'; cc.shadowBlur = 24 * dpr; cc.fillStyle = '#ffe58a';
        cc.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r; cc.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } cc.closePath(); cc.fill();
        cc.restore();
        if (k >= 1) {
          cc.save(); cc.globalAlpha = 0.8;
          for (let i = 0; i < 8; i++) { const a = tt * 1.5 + i * 0.785, rr = ph * (0.22 + 0.04 * Math.sin(tt * 5 + i)); cc.fillStyle = i % 2 ? '#ffffff' : '#ffd76a'; cc.beginPath(); cc.arc(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.6, 2.4 * dpr, 0, Math.PI * 2); cc.fill(); }
          cc.restore();
        }
      };
      return { x, y, rot };
    };
    // Tribün Davulu: koşup durur, önündeki davula vurur; her vuruşta halka dalgası ve flaş
    Celebrate.DIA.t_drum = (c, t, o) => {
      const { W, H, dpr, f, fx } = o;
      fx.title = 'DAVUL!';
      const k = Math.min(1, t / 0.8), x = W * (0.18 + 0.32 * (1 - Math.pow(1 - k, 2)));
      if (t < 0.8) return { x };
      f.speed = 0;
      const beat = (t - 0.8) * 4, ph = beat % 1, hit = ph < 0.18;
      f.armA = hit ? 0.2 : 0.75;
      fx.front = (cc, tt, px, py, h) => {
        const dw = h * 0.42, dh = h * 0.24, dx = px, dy = py - h * 0.36;
        const b2 = (tt - 0.8) * 4, p2 = b2 % 1;
        if (p2 < 0.6) {
          cc.save(); cc.globalAlpha = 0.7 * (1 - p2 / 0.6); cc.strokeStyle = '#ffffff'; cc.lineWidth = 4 * dpr;
          cc.beginPath(); cc.ellipse(dx, dy - dh * 0.5, dw * (0.6 + p2 * 2.2), dh * (0.3 + p2 * 1.1), 0, 0, Math.PI * 2); cc.stroke(); cc.restore();
        }
        cc.save();
        const g = cc.createLinearGradient(dx - dw / 2, 0, dx + dw / 2, 0); g.addColorStop(0, '#8a1020'); g.addColorStop(0.5, '#d8223a'); g.addColorStop(1, '#8a1020');
        cc.fillStyle = g; cc.fillRect(dx - dw / 2, dy - dh / 2, dw, dh);
        cc.strokeStyle = '#ffd76a'; cc.lineWidth = 2.5 * dpr;
        for (let i = 0; i < 5; i++) { const xx = dx - dw / 2 + (dw / 4) * i; cc.beginPath(); cc.moveTo(xx, dy - dh / 2); cc.lineTo(xx + (i % 2 ? -1 : 1) * dw * 0.12, dy + dh / 2); cc.stroke(); }
        cc.fillStyle = '#f4efe2'; cc.beginPath(); cc.ellipse(dx, dy - dh / 2, dw / 2, dh * 0.22, 0, 0, Math.PI * 2); cc.fill();
        cc.strokeStyle = '#3a2a10'; cc.stroke();
        cc.restore();
        if (p2 < 0.12) { cc.save(); cc.globalAlpha = 0.18; cc.fillStyle = '#fff'; cc.fillRect(0, 0, W, H); cc.restore(); }
      };
      return { x, y: o.ground + (hit ? o.h * 0.01 : 0) };
    };
  })();

  // ---------- gol sevinci kartı: token sevinçleri bölümü ----------
  (() => {
    if (typeof UI === 'undefined' || typeof UI.celebCard !== 'function') return;
    const card0 = UI.celebCard.bind(UI);
    UI.celebCard = function () {
      let h = card0();
      try {
        if (!on()) return h;
        const p = Game.p, cur = p.celeb || 'arms';
        const cels = Object.keys(ITEMS).filter((id) => ITEMS[id].kind === 'cel');
        if (!cels.length) return h;
        const sec = `<div class="lbl cb-dl ti-lbl">${typeof Paywall !== 'undefined' && Paywall.coin ? Paywall.coin('ti-coin') : ''} ${esc(T2('Token sevinçleri'))}</div><div class="cb-grid">${cels.map((id) => {
          const it = ITEMS[id], own = has(id);
          return own
            ? `<button class="cb ti ${cur === id ? 'on' : ''}" data-celeb="${id}"><b><span data-emo>${it.ic}</span> ${esc(T2(it.name))}</b><small>${esc(T2(it.desc))}</small></button>`
            : `<button class="cb ti lock" data-tokitem="${id}"><b><span data-emo>${it.ic}</span> ${esc(T2(it.name))}</b><small>${esc(T2('{n} Yıldız Token').replace('{n}', it.cost))} · ${esc(scopeTxt(it))}</small></button>`;
        }).join('')}</div>`;
        h = h.replace(/<\/section>\s*$/, `${sec}</section>`);
      } catch (e) { /* kart eskisi gibi */ }
      return h;
    };
    document.addEventListener('click', (e) => {
      const b = e.target && e.target.closest && e.target.closest('[data-tokitem]');
      if (!b) return;
      e.preventDefault();
      offer(b.dataset.tokitem);
    });
  })();

  return { ITEMS, has, buy, offer, scopeTxt, _reset: () => { try { localStorage.removeItem(K); } catch (e) { /* yok */ } try { if (Game.p) delete Game.p.tokItems; } catch (e) { /* yok */ } } };
})();
