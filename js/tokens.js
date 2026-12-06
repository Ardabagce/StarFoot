// Yıldız Token ⭐: haritadaki mekânlar ve evdeki aktiviteler aksiyon hakkı yerine token harcar.
// Haftalık token (her oyun haftası yenilenir, birikmez): bedava 3, Premium / Premium+ 5, Diamond 10.
// Bedava oyuncu haftada en fazla 2 reklamla +1 token alır; ücretli paket sahiplerine hiç reklam gösterilmez.
// Satın alınan tokenler (ileride paketlerle) kalıcıdır, tüm kariyerlerde geçerlidir ve önce haftalıklar harcanır.
const Tokens = {
  WEEK: { free: 3, prem: 5, dia: 10 },
  AD_MAX: 2,
  BUY_KEY: 'sf_tokens_bought',

  tier() {
    if (typeof Diamond !== 'undefined' && Diamond.active) return 'dia';
    if ((typeof Premium !== 'undefined' && Premium.active) || (typeof Plus !== 'undefined' && Plus.active)) return 'prem';
    return 'free';
  },
  paid() { return Tokens.tier() !== 'free'; },
  weekly() { return Tokens.WEEK[Tokens.tier()]; },

  // bu haftanın kaydı (kariyere bağlı): used = harcanan haftalık, ads = reklamla kazanılan, adUsed = harcanan reklam tokeni
  wk() {
    const s = Game.state;
    if (!s || !s.season) return { w: '', used: 0, ads: 0, adUsed: 0 };
    const key = `${s.season.year}-${s.season.round}`;
    if (!s.tokens || s.tokens.w !== key) s.tokens = { w: key, used: 0, ads: 0, adUsed: 0 };
    return s.tokens;
  },
  bought() { try { return Math.max(0, parseInt(localStorage.getItem(Tokens.BUY_KEY) || '0', 10) || 0); } catch (e) { return 0; } },
  setBought(n) { try { localStorage.setItem(Tokens.BUY_KEY, String(Math.max(0, Math.floor(n)))); } catch (e) { /* yok */ } },
  addBought(n) { Tokens.setBought(Tokens.bought() + Math.max(0, Math.floor(n || 0))); },

  weekLeft() { return Math.max(0, Tokens.weekly() - Tokens.wk().used); },
  adLeft() { const w = Tokens.wk(); return Math.max(0, w.ads - w.adUsed); },
  left() { return Tokens.weekLeft() + Tokens.adLeft() + Tokens.bought(); },
  has() { return Tokens.left() > 0; },

  // reklamla token: yalnız bedava oyuncu, haftada en fazla 2
  adsLeft() { return Tokens.paid() ? 0 : Math.max(0, Tokens.AD_MAX - Tokens.wk().ads); },
  canAd() { return Tokens.adsLeft() > 0 && typeof Ads !== 'undefined' && !!Ads.show; },

  // 1 token harcar: önce haftalık, sonra reklamla kazanılan, en son satın alınan. Harcanamazsa false.
  spend() {
    const w = Tokens.wk();
    if (Tokens.weekLeft() > 0) { w.used += 1; return 'week'; }
    if (Tokens.adLeft() > 0) { w.adUsed += 1; return 'ad'; }
    const b = Tokens.bought();
    if (b > 0) { Tokens.setBought(b - 1); return 'buy'; }
    return false;
  },

  // reklam izlet, tamamlanırsa +1 token (Promise<boolean>)
  watchAd() {
    if (!Tokens.canAd()) return Promise.resolve(false);
    return Promise.resolve(Ads.show()).then((ok) => {
      if (!ok) return false;
      const w = Tokens.wk();
      if (w.ads >= Tokens.AD_MAX) return false;
      w.ads += 1;
      try { Game.save(); } catch (e) { /* yok */ }
      return true;
    }).catch(() => false);
  },

  // token bitince gösterilecek pencere: bedava oyuncuya reklam, ücretliye bilgi. after(): token kazanıldıysa
  ask(after) {
    const T2 = (x) => (typeof I18N !== 'undefined' && I18N.t ? I18N.t(x) : x);
    if (Tokens.canAd()) {
      Game.modal(`<h2>⭐ ${T2('Yıldız Tokenin bitti')}</h2><p>${T2('Kısa bir reklam izleyerek 1 Yıldız Token kazanabilirsin.')}</p><p class="muted">${T2('Bu hafta kalan reklam hakkı')}: ${Tokens.adsLeft()}/${Tokens.AD_MAX}</p>`, [
        { t: T2('Vazgeç'), cls: 'btn-ghost' },
        { t: `📺 ${T2('Reklam izle')}`, cls: 'btn-big', fn: () => { Tokens.watchAd().then((ok) => { if (ok) { if (after) after(); } else if (Game.toast) Game.toast(T2('Reklam tamamlanmadı'), 'bad'); }); } },
      ]);
      return;
    }
    const msg = Tokens.paid() ? 'Bu haftaki Yıldız Tokenlerin bitti. Yeni hafta başladığında yenilenir.' : 'Bu haftaki Yıldız Tokenlerin ve reklam hakların bitti. Yeni hafta başladığında yenilenir.';
    Game.modal(`<h2>⭐ ${T2('Yıldız Tokenin bitti')}</h2><p>${T2(msg)}</p>`, [{ t: T2('Tamam'), cls: 'btn-big' }]);
  },
};
