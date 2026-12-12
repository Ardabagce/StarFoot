// Satın alma pencereleri için ortak görünüm (yalnız sunum katmanı).
// Satın alma mantığına (Tokens.buy, Premium.buy, Plus.buy, Diamond.buy, Packs.buy, ürün kimlikleri, olaylar) dokunmaz:
// düğmeler aynı işlevleri aynı bağımsız değişkenlerle çağırır. Game.modal kullanılır (aynı kapanma/üst üste binme davranışı).
const Paywall = {
  t(x) { return typeof I18N !== 'undefined' && I18N.t ? I18N.t(x) : x; },
  esc(x) { return typeof U !== 'undefined' && U.esc ? U.esc(x) : String(x); },
  check: '<svg class="pw-ck" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.2 4.2L19 7"/></svg>',
  // Yıldız Token madeni parası
  coin(cls) {
    return `<svg class="pw-coin ${cls || ''}" viewBox="0 0 48 48" aria-hidden="true"><defs><radialGradient id="pwcg" cx=".34" cy=".28" r=".85"><stop offset="0" stop-color="#fff6c4"/><stop offset=".42" stop-color="#ffd24a"/><stop offset="1" stop-color="#b98507"/></radialGradient></defs><circle cx="24" cy="24" r="21.5" fill="url(#pwcg)" stroke="#8d6203" stroke-width="1.4"/><circle cx="24" cy="24" r="16.5" fill="none" stroke="rgba(125,82,0,.45)" stroke-width="1.3"/><path d="M24 12.8l3.3 6.7 7.4 1.1-5.35 5.2 1.26 7.37L24 29.7l-6.6 3.47 1.26-7.37-5.35-5.2 7.4-1.1z" fill="#fff9de" stroke="#9a6b00" stroke-width="1.1" stroke-linejoin="round"/></svg>`;
  },
  // kademeye göre üst üste madeni paralar (1–4)
  coins(n) { let s = ''; for (let i = 0; i < n; i++) s += Paywall.coin('c' + i); return `<span class="pw-coins n${n}">${s}</span>`; },
  // yuvarlak madalyon: içinde ikon (Premium yıldızı, Premium+ yıldız ve artı, mod ikonu, kalp)
  emblem(kind, inner) {
    let ic = inner;
    if (!ic) {
      if (kind === 'tok') ic = Paywall.coin('big');
      else if (kind === 'dia' && typeof Diamond !== 'undefined') ic = Diamond.gem(60);
      else if (kind === 'plus') ic = `${Icon('star', 'pw-st')}<b class="pw-plus" aria-hidden="true">+</b>`;
      else if (kind === 'sup') ic = Icon('heart', 'pw-st');
      else ic = Icon('star', 'pw-st');
    }
    return `<div class="pw-emb" aria-hidden="true"><i class="pw-halo"></i><span class="pw-medal">${ic}</span></div>`;
  },
  store() {
    let a = false;
    try { a = !!window.Capacitor && window.Capacitor.getPlatform && window.Capacitor.getPlatform() === 'android'; } catch (e) { a = false; }
    return a ? 'Google Play ile güvenli ödeme' : 'App Store ile güvenli ödeme';
  },
  trust(list) {
    return `<ul class="pw-trust">${list.filter(Boolean).map((s) => `<li>${Paywall.check}<span>${Paywall.esc(s)}</span></li>`).join('')}</ul>`;
  },
  // tek seferlik satın almaların güven satırı
  trustOnce() { return Paywall.trust(['Tek seferlik satın alma', 'Abonelik yok', 'Tüm kariyerlerinde geçerli', Paywall.store()]); },
  // ana düğme: ikon + metin + (varsa) mağazadan gelen fiyat
  cta(ic, label, price, priceCls) {
    return `<span class="pw-cta-l">${ic || ''}<span>${label}</span></span>${price || priceCls ? `<span class="pw-cta-p${priceCls ? ' ' + priceCls : ''}">${Paywall.esc(price || '')}</span>` : ''}`;
  },
  // "bu deneyim için n token gerekiyor": sendeki / gereken ve ilerleme çubuğu
  need(n, have) {
    const T = Paywall.t, e = Paywall.esc;
    return `<div class="pw-need"><b>${e(T('Bu deneyim için {n} Yıldız Token gerekiyor').replace('{n}', n))}</b><p>${e(T('Sende {h} token var. {m} token daha gerekiyor.').replace('{h}', have).replace('{m}', Math.max(0, n - have)))}</p><div class="pw-meter"><i style="width:${Math.max(0, Math.min(100, Math.round((have / Math.max(1, n)) * 100)))}%"></i></div><div class="pw-meter-l"><span>${have}</span><span>${n}</span></div></div>`;
  },
  // Pencereyi açar. o: { kind, tag, title, titleLang, sub, hero, body, foot, btns, wide, heroCls, emblem, mini }
  open(o) {
    // Yılbaşı indirimi rozeti (js/sale.js): yalnız indirimdeki ürünlerin satın alma penceresinde, kampanya süresince
    let sale = '';
    try { if (typeof Sale !== 'undefined' && Sale.wants(o)) sale = Sale.badge(); } catch (e) { sale = ''; }
    const html = `<button type="button" class="pw-x" aria-label="Kapat">${Icon('close')}</button>
      <div class="pw-scroll"><header class="pw-hero${o.heroCls ? ' ' + o.heroCls : ''}">${sale}${Paywall.emblem(o.kind, o.emblem)}${o.tag ? `<div class="pw-tag">${o.tag}</div>` : ''}<h2 class="pw-title"${o.titleLang ? ` lang="${o.titleLang}"` : ''}>${o.title}</h2>${o.sub ? `<p class="pw-sub">${o.sub}</p>` : ''}${o.hero || ''}</header>
      <div class="pw-body">${o.body || ''}</div>${o.foot || ''}</div>`;
    const m = Game.modal(html, o.btns, { wide: !!o.wide, cls: `pw pw-k-${o.kind}${o.mini ? ' pw-mini' : ''}`, pw: true });
    const x = m && m.querySelector && m.querySelector('.pw-x');
    if (x) x.onclick = () => Paywall.close();
    return m;
  },
  // "Kapat" ile aynı: pencereyi gizler ve boşaltır
  close() { const m = document.getElementById('modal'); if (!m) return; m.classList.add('hidden'); m.innerHTML = ''; },
  isOpen(kind) { return !!document.querySelector(`#modal:not(.hidden) .pw-k-${kind}`); },

  // ---------- satın alma sonrası teşekkür (mantığı değiştirmez; yalnız başarılı satın almadan sonra gösterilir) ----------
  thanks(kind, k) {
    try {
      const old = document.querySelector('.pw-ty'); if (old) old.remove();
      let title = '', sub = '', list = '', emb = '';
      if (kind === 'prem') { title = 'Premium aktif'; sub = 'Desteğin için teşekkürler!'; list = typeof Star !== 'undefined' ? Star.perksHtml() : ''; }
      else if (kind === 'plus') { title = 'Premium+ aktif'; sub = 'Desteğin için teşekkürler!'; list = Plus.perksHtml(false); }
      else if (kind === 'dia') { title = '<span lang="en">StarFoot Diamond</span>'; sub = 'Diamond sende! Her şey açık.'; list = `<ul class="prem-l">${["3 oyun modu dahil", "Premium'un tamamı", "Premium+'ın tamamı", "Altın koleksiyon", "Gelecekteki tüm modlar"].map((s) => `<li><b>${s}</b></li>`).join('')}</ul>`; }
      else if (kind === 'pack' && typeof PACKS !== 'undefined' && PACKS[k]) { const x = PACKS[k]; title = Paywall.esc(x.t); sub = `${x.t} açıldı! İyi eğlenceler.`; list = `<ul class="prem-l">${x.f.slice(0, 4).map((s) => `<li><b>${s}</b></li>`).join('')}</ul>`; emb = Icon(x.ic, 'pw-st'); }
      if (!title) return;
      const el = document.createElement('div');
      el.className = `pw-ty pw-k-${kind}`;
      el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
      el.innerHTML = `<div class="pw-ty-card"><div class="pw-spark" aria-hidden="true">${'<i></i>'.repeat(12)}</div>${Paywall.emblem(kind, emb)}<div class="pw-tag">Teşekkürler!</div><h2 class="pw-title">${title}</h2><p class="pw-sub">${Paywall.esc(sub)}</p>
        <div class="pw-ty-h">Açılan ayrıcalıklar</div>${list}<p class="pw-ty-note">Satın alımın tüm kariyerlerinde geçerli; telefon değiştirirsen geri yükleyebilirsin.</p>
        <button type="button" class="btn btn-big pw-cta pw-ty-ok">Harika!</button></div>`;
      const root = document.documentElement;
      const shut = () => { el.classList.add('out'); setTimeout(() => { el.remove(); if (!document.querySelector('.pw-ty')) root.classList.remove('pw-ty-on'); }, 220); };
      el.addEventListener('click', (e) => { if (e.target === el || (e.target.closest && e.target.closest('.pw-ty-ok'))) shut(); });
      document.body.appendChild(el);
      root.classList.add('pw-ty-on');
      try { if (typeof UI !== 'undefined' && UI.strip) UI.strip(el); } catch (e) { /* yok */ }
      try { if (typeof Sfx !== 'undefined' && Sfx.play) Sfx.play('fanfare'); } catch (e) { /* yok */ }
      const b = el.querySelector('.pw-ty-ok'); if (b) setTimeout(() => { try { b.focus({ preventScroll: true }); } catch (e) { /* yok */ } }, 60);
    } catch (e) { /* teşekkür ekranı gösterilemezse satın alma yine tamamdır */ }
  },
};
if (typeof window !== 'undefined') window.Paywall = Paywall;
