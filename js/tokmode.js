// Günlük Yıldız Token (yalnız bu sürümle gelen YENİ oyuncular): haftalık hak oyun haftası yerine gerçek günde yenilenir.
//  • Kimin yeni olduğu: tanıtım (js/onboarding.js) yeni oyuncuyu doğrulayıp 'done'/'skipped' olarak işaretlediği an 'sf_tokmode' = 'd'.
//    Eski oyuncular ('old' ya da hiç işaretsiz) eski haftalık sistemde kalır. Karar bir kez verilir ve yedeklenen kayıtla birlikte saklanır.
//  • Uzaktan ayar (yalnız bu sistem için): starfoot.vercel.app/cfg/tok.json. Okunamazsa son bilinen ayar, o da yoksa aşağıdaki varsayılan.
//    Açılışı hiç bekletmez (3 sn zaman aşımı, arka planda); değerler güvenli aralıklara sıkıştırılır, bozuk dosya yok sayılır.
//  • Satın alınan ve hediye tokenlere, satın alma akışına dokunmaz; yalnız haftalık/günlük hakkı ve reklam hakkını belirler.
const TokMode = (() => {
  const K = 'sf_tokmode', CK = 'sf_tokcfg';
  const DEF = { daily: true, free: 3, prem: 5, dia: 10, ads: 2, test: false };
  const TTL = 6 * 3600e3;
  const num = (v, a, b, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(b, Math.max(a, n)) : d; };
  function norm(c) {
    c = c && typeof c === 'object' ? c : {};
    return {
      daily: typeof c.daily === 'boolean' ? c.daily : DEF.daily,
      free: num(c.free, 1, 10, DEF.free), prem: num(c.prem, 1, 20, DEF.prem), dia: num(c.dia, 1, 40, DEF.dia),
      ads: num(c.ads, 0, 5, DEF.ads), test: c.test === true,
    };
  }
  let memo = null;
  function cfg() {
    // 1.0.40+: panelden (duel.bagce.dev/admin › Uygulama › Günlük token) ayar varsa o geçerli; yoksa Vercel dosyası
    try { const r = typeof Remote !== 'undefined' ? Remote.tok() : null; if (r) return norm(r); } catch (e) { /* yok */ }
    if (memo) return memo;
    let c = null; try { c = JSON.parse(localStorage.getItem(CK) || 'null'); } catch (e) { c = null; }
    memo = norm(c && c.c);
    return memo;
  }
  const cohort = () => { try { return localStorage.getItem(K) === 'd'; } catch (e) { return false; } };
  const on = () => cohort() && cfg().daily;
  // Vercel projesinin kendi adresi (bagce.dev başka sunucuda); dosya: depodaki cfg/tok.json
  const url = () => {
    try { if (location.hostname === 'starfoot.vercel.app') return '/cfg/tok.json'; } catch (e) { /* yok */ }
    return 'https://starfoot.vercel.app/cfg/tok.json';
  };
  let busy = false;
  function pull(force) {
    if (busy || typeof fetch !== 'function') return;
    let last = 0; try { last = (JSON.parse(localStorage.getItem(CK) || 'null') || {}).t || 0; } catch (e) { last = 0; }
    if (!force && Date.now() - last < TTL) return;
    busy = true;
    const ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const to = setTimeout(() => { try { if (ac) ac.abort(); } catch (e) { /* yok */ } }, 3000);
    fetch(url() + '?t=' + Math.floor(Date.now() / 600e3), { cache: 'no-store', signal: ac ? ac.signal : undefined })
      .then((r) => (r && r.ok ? r.json() : null))
      .then((j) => {
        if (!j || typeof j !== 'object' || j.v !== 1) return;
        const c = norm(j);
        try { localStorage.setItem(CK, JSON.stringify({ t: Date.now(), c })); } catch (e) { /* yok */ }
        memo = c;
        try { if (typeof Tokens !== 'undefined' && Tokens.refreshUI) Tokens.refreshUI(); } catch (e) { /* yok */ }
      })
      .catch(() => {})
      .then(() => { clearTimeout(to); busy = false; });
  }
  // gün anahtarı (cihazın yerel tarihi)
  const day = () => { const d = new Date(); return `D${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
  // test: uzaktan 'test' açıkken Ayarlar'daki sürüm yazısına 7 kez dokunmak bu cihazda günlük/haftalık arasında geçiş yapar
  let taps = 0, tapT = 0;
  function tap() {
    if (!cfg().test) return;
    const now = Date.now(); if (now - tapT > 4000) taps = 0; tapT = now; taps += 1;
    if (taps < 7) return;
    taps = 0;
    const next = cohort() ? 'w' : 'd';
    try { localStorage.setItem(K, next); } catch (e) { return; }
    try { if (Game.toast) Game.toast(next === 'd' ? 'Test: günlük token AÇIK' : 'Test: günlük token KAPALI (haftalık)', 'good'); } catch (e) { /* yok */ }
    try { if (Tokens.refreshUI) Tokens.refreshUI(); } catch (e) { /* yok */ }
  }
  function install() {
    // yeni oyuncu doğrulandığı an (tanıtımı bitirdi ya da atladı) günlük sisteme alınır
    try {
      if (typeof Onboarding !== 'undefined' && Onboarding.mark && !Onboarding.mark.__tk) {
        const m0 = Onboarding.mark;
        Onboarding.mark = function (v) {
          try {
            if ((v === 'done' || v === 'skipped') && localStorage.getItem('sf_onb_p') === '1' && !localStorage.getItem(K)) localStorage.setItem(K, 'd');
          } catch (e) { /* yok */ }
          return m0.apply(this, arguments);
        };
        Onboarding.mark.__tk = 1;
      }
    } catch (e) { /* yok */ }
    try {
      const F = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.FirebaseAnalytics;
      if (F && F.setUserProperty) F.setUserProperty({ key: 'tok_mode', value: cohort() ? 'daily' : 'weekly' }).catch(() => {});
    } catch (e) { /* yok */ }
    document.addEventListener('click', (e) => { try { if (e.target && e.target.closest && e.target.closest('.set-ver')) tap(); } catch (x) { /* yok */ } }, true);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(() => pull(false), 1500); });
    setTimeout(() => pull(false), 2500);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install); else install();
  return { on, cohort, cfg, day, pull, norm, K, CK, _reset: () => { memo = null; } };
})();
if (typeof window !== 'undefined') window.TokMode = TokMode;
