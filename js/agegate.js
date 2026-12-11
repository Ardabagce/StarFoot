// Yönlendirmesiz yaş ekranı (Google Play Aile politikası, karma kitle). Yalnız Android uygulamasında, bir kez.
// Oyuncu doğum yılını seçer; hiçbir seçenek önceden seçili değildir ve hangi yaşın neyi değiştirdiği söylenmez.
// 13 yaş ve altı (doğum yılına göre, temkinli): AdMob hiç başlatılmaz (reklam yok, reklam kimliği gitmez),
// Firebase'de reklam izinleri reddedilir. Diğer herkes için uygulama önceki gibi çalışır.
// Meta SDK, manifestte varsayılan kapalıdır; yalnız yaşı büyük oyuncuda yerel eklentiyle açılır.
// Web ve iOS'ta ekran gösterilmez, AgeGate.kid() false döner ve AgeGate.ready hemen çözülür.
(function () {
  const Cap = window.Capacitor;
  const android = !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform() && Cap.getPlatform && Cap.getPlatform() === 'android');
  const KEY = 'starfoot_by';
  const NOW = new Date().getFullYear();
  const get = () => { try { const v = parseInt(localStorage.getItem(KEY), 10); return v >= 1900 && v <= NOW ? v : null; } catch (e) { return null; } };
  let by = get();
  let resolveReady;
  const ready = new Promise((r) => { resolveReady = r; });
  const kid = () => android && by !== null && NOW - by <= 13;
  const plugin = (n) => { try { return Cap.registerPlugin ? Cap.registerPlugin(n) : Cap.Plugins[n]; } catch (e) { return null; } };

  // yaş belli olunca bir kez: veri toplama ayarları
  function apply() {
    if (!android) return;
    const F = Cap.Plugins && Cap.Plugins.FirebaseAnalytics;
    if (kid()) {
      if (F && F.setConsent) ['AD_STORAGE', 'AD_USER_DATA', 'AD_PERSONALIZATION'].forEach((type) => { try { F.setConsent({ type, status: 'DENIED' }).catch(() => {}); } catch (e) { /* yok */ } });
      return;
    }
    const P = plugin('StarfootPrivacy');
    try { if (P && P.adult) P.adult().catch(() => {}); } catch (e) { /* eklenti yok */ }
  }
  function done() { apply(); resolveReady(kid()); }

  function show() {
    const t = (s) => (typeof I18N !== 'undefined' && I18N.t ? I18N.t(s) : s);
    const el = document.createElement('div');
    el.id = 'agegate';
    el.setAttribute('role', 'dialog');
    el.style.cssText = 'position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;background:#0a1530;padding:24px;';
    const yrs = [];
    for (let y = NOW; y >= NOW - 100; y--) yrs.push(`<option value="${y}">${y}</option>`);
    el.innerHTML = `<div style="width:100%;max-width:340px;text-align:center;color:#fff;font-family:inherit">
      <h2 style="margin:0 0 8px;font-size:22px">${t('Doğum yılın')}</h2>
      <p style="margin:0 0 18px;opacity:.75;font-size:14px;line-height:1.4">${t('Devam etmek için doğum yılını seç.')}</p>
      <select id="agegate-y" style="width:100%;font-size:18px;padding:12px;border-radius:12px;border:1px solid rgba(255,255,255,.25);background:#14213f;color:#fff;margin-bottom:16px">
        <option value="" selected disabled>—</option>${yrs.join('')}
      </select>
      <button id="agegate-ok" class="btn btn-big" style="width:100%" disabled>${t('Devam')}</button></div>`;
    const mount = () => {
      document.body.appendChild(el);
      const sel = el.querySelector('#agegate-y'), ok = el.querySelector('#agegate-ok');
      sel.onchange = () => { ok.disabled = !sel.value; };
      ok.onclick = () => {
        const v = parseInt(sel.value, 10);
        if (!(v >= NOW - 100 && v <= NOW)) return;
        by = v;
        try { localStorage.setItem(KEY, String(v)); } catch (e) { /* yok */ }
        el.remove();
        done();
      };
    };
    if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);
  }

  window.AgeGate = { android, kid, known: () => !android || by !== null, ready };
  if (!android) resolveReady(false);
  else if (by !== null) done();
  else show();
})();
