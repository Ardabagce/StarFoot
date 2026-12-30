// Hoş geldin tokeni (1.0.42+): Premium+ sahibine bir kez 25, Diamond sahibine bir kez 100 Yıldız Token (hediye token).
// Premium+'tan Diamond'a yükseltmede yalnız fark (75) verilir. Eski sahipler de bir kez alır.
// Sunucu (duel.bagce.dev /v1/wel) satın alma işlem numarasına göre bir kez verir: uygulama silinip yeniden kurulsa da,
// satın almalar geri yüklense de ikinci kez verilmez. Sunucuya ulaşılamazsa hediye o an verilmez, sonra yeniden sorulur.
// Satın alma akışına, ürünlere ve fiyatlara dokunmaz; yalnız RevenueCat'in bildirdiği sahiplik ve işlem numarasını okur.
const WelcomeGift = (() => {
  const K = 'sf_wel'; // { işlemNo: verilenToken } (bu cihazda tekrar sormamak için; asıl kayıt sunucuda)
  const T2 = (x) => (typeof I18N !== 'undefined' && I18N.t ? I18N.t(x) : x);
  const get = () => { try { const v = JSON.parse(localStorage.getItem(K) || '{}'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } };
  const put = (v) => { try { localStorage.setItem(K, JSON.stringify(v)); } catch (e) { /* yok */ } };
  let busy = false, tries = 0;
  // ürün listesindeki en eski geçerli satın almanın işlem numarası (iade / bekleyen hariç)
  function txOf(ids) {
    try {
      const l = ((typeof RCStore !== 'undefined' && RCStore.info && RCStore.info.nonSubscriptionTransactions) || [])
        .filter((t) => t && ids.includes(t.productIdentifier) && t.transactionIdentifier && !/pending|refund|revok/i.test(String(t.purchaseState || '')))
        .sort((a, b) => String(a.purchaseDate || '').localeCompare(String(b.purchaseDate || '')));
      return l.length ? String(l[0].transactionIdentifier).slice(0, 80) : '';
    } catch (e) { return ''; }
  }
  function want() {
    const dia = typeof Diamond !== 'undefined' && Diamond.active, plus = typeof Plus !== 'undefined' && Plus.active;
    if (!dia && !plus) return null;
    const plusTx = typeof PLUS_ALL !== 'undefined' ? txOf(PLUS_ALL) : '';
    if (dia) { const tx = typeof DIA_ALL !== 'undefined' ? txOf(DIA_ALL) : ''; return tx ? { k: 'dia', tx, prev: plusTx && plusTx !== tx ? plusTx : '' } : null; }
    return plusTx ? { k: 'plus', tx: plusTx, prev: '' } : null;
  }
  function check() {
    try {
      if (busy || typeof Remote === 'undefined' || !Remote.post || !Remote.did || typeof Tokens === 'undefined') return;
      const w = want(); if (!w) return;
      const rec = get(); if (rec[w.tx] != null) return;
      busy = true;
      Remote.post('wel', { did: Remote.did(), k: w.k, tx: w.tx, prev: w.prev }).then((r) => {
        busy = false;
        if (!r || r.ok !== true) { if (++tries < 4) setTimeout(check, 60000 * tries); return; }
        const n = Math.max(0, Math.min(100, Math.floor(Number(r.n) || 0)));
        const rec2 = get(); if (rec2[w.tx] != null) return;
        rec2[w.tx] = n; put(rec2);
        if (!n) return;
        Tokens.addGift(n);
        try { Premium.track('welcome_tokens', { k: w.k, tokens: n }); } catch (e) { /* yok */ }
        try { Game.toast(`🎁 ${T2('Hoş geldin hediyesi: {n} Yıldız Token').replace('{n}', n)}`, 'good'); } catch (e) { /* yok */ }
        try { if (typeof Tokens.refreshUI === 'function') Tokens.refreshUI(); } catch (e) { /* yok */ }
      }).catch(() => { busy = false; });
    } catch (e) { busy = false; }
  }
  function start() {
    // RevenueCat bilgisi açılıştan birkaç saniye sonra gelir; satın almadan sonra da sahiplik değişir
    setTimeout(check, 8000);
    setTimeout(check, 25000);
    try {
      ['Plus', 'Diamond'].forEach((n) => {
        const o = window[n] || (n === 'Plus' && typeof Plus !== 'undefined' ? Plus : n === 'Diamond' && typeof Diamond !== 'undefined' ? Diamond : null);
        if (!o || typeof o.set !== 'function' || o.set.__wel) return;
        const s0 = o.set; o.set = function (v) { const r = s0.apply(this, arguments); if (v) setTimeout(check, 4000); return r; }; o.set.__wel = true;
      });
    } catch (e) { /* yok */ }
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(check, 3000); });
  }
  if (document.readyState === 'complete') start(); else window.addEventListener('load', start);
  return { check, want, txOf, _get: get, _reset: () => { try { localStorage.removeItem(K); } catch (e) { /* yok */ } tries = 0; busy = false; } };
})();
