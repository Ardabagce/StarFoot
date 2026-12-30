// Uygulama geneli uzaktan yönetim (StarFoot 1.0.41 ve sonrası). Teke Tek'ten bağımsızdır; aynı veritabanını ve paneli kullanır.
//  • /v1/app (GET): panelden yazılan uygulama ayarları (duyuru, kampanya, Premium kartı, reklam, token, etkinlik, güncelleme, hediye, kapatma anahtarları)
//  • /v1/ping: günlük kullanım (cihaz başına günde bir satır; kişisel veri yok: rastgele cihaz kodu, sürüm, platform, dil, bölge, üyelik)
//  • /v1/err: uygulamadaki JS hataları (imza başına günlük sayaç ve etkilenen cihaz sayısı)
//  • /v1/iap: uygulamanın "satın alma tamamlandı" dediği işlemler (RevenueCat kaydıyla eşleşmeyenler panelde şüpheli görünür)
//  • /v1/rc: RevenueCat webhook (gerçek satın almalar, iadeler). Coolify'da DUEL_RC_AUTH ayarlıysa açılır.
// Her değer doğrulanır ve güvenli aralıklara sıkıştırılır; bozuk ayar kaydedilmez. Uygulama sunucuya ulaşamazsa son bilinen
// ayarla, o da yoksa kendi varsayılanlarıyla (bugünkü davranış) çalışır.
import crypto from 'node:crypto';

export const LANGS = ['tr', 'en', 'es', 'pt', 'de', 'fr', 'it', 'id', 'ar', 'ja', 'zh'];
const KINDS = ['info', 'gold', 'red'];
const LINKS = ['', 'premium', 'plus', 'dia', 'duel', 'update', 'tokens', 'quests'];
const ITEMS = ['prem', 'plus', 'dia'];
const EV_KINDS = ['quest', 'daily'];
export const KILLS = ['duel', 'sale', 'card', 'ann', 'winter', 'quests', 'album', 'gift', 'upd', 'lite3d'];
const VER = /^\d{1,3}\.\d{1,3}\.\d{1,3}$/;
const MAXT = 4102444800000; // 2100

const clean = (x, n) => String(x == null ? '' : x).replace(/[<>]/g, '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const int = (v, a, b) => { const n = Number(v); return Number.isInteger(n) && n >= a && n <= b ? n : null; };
const time = (v) => { const n = Number(v); return Number.isFinite(n) && n >= 0 && n <= MAXT ? Math.round(n) : null; };
const bool = (v) => (typeof v === 'boolean' ? v : null);

// çok dilli metin: Türkçe ya da İngilizce en az biri dolu olmalı; diğer diller isteğe bağlı (boşsa İngilizcesi, o da yoksa Türkçesi görünür)
function txt(o, n, req) {
  const out = {};
  if (o && typeof o === 'object') for (const l of LANGS) { const s = clean(o[l], n); if (s) out[l] = s; }
  if (req && !out.tr && !out.en) return null;
  return out;
}
function span(o, e, what) {
  const from = o.from == null || o.from === '' ? 0 : time(o.from), to = o.to == null || o.to === '' ? 0 : time(o.to);
  if (from == null || to == null) { e.push(what + ': tarih geçersiz'); return null; }
  if (from && to && to <= from) { e.push(what + ': bitiş başlangıçtan sonra olmalı'); return null; }
  return { from, to };
}

// Panelden gelen ayarı doğrular. Dönüş: { cfg, errs } — errs doluysa kaydedilmez.
export function validApp(b) {
  const e = [], c = {};
  if (!b || typeof b !== 'object') return { cfg: null, errs: ['Ayar boş'] };
  if (b.ann != null) {
    const a = b.ann, t = txt(a.txt, 160, true), s = span(a, e, 'Duyuru');
    if (!t) e.push('Duyuru: Türkçe ya da İngilizce metin gerekli');
    if (!KINDS.includes(a.kind)) e.push('Duyuru: renk geçersiz');
    if (!LINKS.includes(a.link || '')) e.push('Duyuru: bağlantı geçersiz');
    if (!['all', 'android', 'ios'].includes(a.plat || 'all')) e.push('Duyuru: platform geçersiz');
    if (t && s) c.ann = { txt: t, kind: a.kind, link: a.link || '', plat: a.plat || 'all', from: s.from, to: s.to };
  }
  if (b.sale != null) {
    const a = b.sale, s = span(a, e, 'Kampanya'), t = txt(a.txt, 60, false), pct = int(a.pct, 5, 90), rem = int(a.remind, 0, 3);
    const items = Array.isArray(a.items) ? a.items.filter((x) => ITEMS.includes(x)) : [];
    if (bool(a.on) == null) e.push('Kampanya: açık/kapalı geçersiz');
    if (a.on && (!s || !s.from || !s.to)) e.push('Kampanya: başlangıç ve bitiş gerekli');
    if (a.on && s && s.to && s.to - s.from > 62 * 864e5) e.push('Kampanya: en çok 62 gün sürebilir');
    if (pct == null) e.push('Kampanya: indirim oranı 5-90 olmalı');
    if (rem == null) e.push('Kampanya: hatırlatma sayısı 0-3 olmalı');
    if (!items.length || items.length !== new Set(items).size) e.push('Kampanya: en az bir ürün seçilmeli');
    if (s && pct != null && rem != null && items.length) c.sale = { on: !!a.on, from: s.from, to: s.to, pct, remind: rem, items, band: a.band !== false, txt: t || {} };
  }
  if (b.card != null) {
    const a = b.card, hd = int(a.hideDays, 1, 30), mn = int(a.minApps, 0, 100);
    if (bool(a.on) == null || hd == null || mn == null) e.push('Premium kartı: kapatınca gizleme 1-30 gün, en az maç 0-100 olmalı');
    else c.card = { on: a.on, hideDays: hd, minApps: mn };
  }
  if (b.ads != null) {
    const a = b.ads, gap = int(a.itGap, 60, 1800), en = int(a.energy, 5, 50);
    const bs = ['itStart', 'itMid', 'itFirst', 'offA', 'offI'].map((k) => bool(a[k]));
    if (gap == null) e.push('Reklam: geçiş reklamı aralığı 60-1800 sn olmalı');
    if (en == null) e.push('Reklam: enerji ödülü 5-50 olmalı');
    if (bs.some((x) => x == null)) e.push('Reklam: seçimler geçersiz');
    if (!['rw', 'rwi'].includes(a.rwFirst)) e.push('Reklam: önce denenecek birim geçersiz');
    if (!e.some((x) => x.startsWith('Reklam'))) c.ads = { itGap: gap, energy: en, itStart: bs[0], itMid: bs[1], itFirst: bs[2], offA: bs[3], offI: bs[4], rwFirst: a.rwFirst };
  }
  if (b.tok != null) {
    const a = b.tok, f = int(a.free, 1, 10), p = int(a.prem, 1, 20), d = int(a.dia, 1, 40), ad = int(a.ads, 0, 5);
    if (bool(a.daily) == null || f == null || p == null || d == null || ad == null) e.push('Token: ücretsiz 1-10, Premium 1-20, Diamond 1-40, reklam 0-5 olmalı');
    else if (!(f <= p && p <= d)) e.push('Token: ücretsiz ≤ Premium ≤ Diamond olmalı');
    else c.tok = { daily: a.daily, free: f, prem: p, dia: d, ads: ad };
  }
  if (b.ev != null) {
    if (!Array.isArray(b.ev) || b.ev.length > 6) e.push('Etkinlik: en çok 6');
    else {
      c.ev = [];
      b.ev.forEach((a, i) => {
        const s = span(a || {}, e, 'Etkinlik ' + (i + 1)), t = txt(a && a.txt, 80, false), mult = [1.5, 2, 3].includes(Number(a && a.mult)) ? Number(a.mult) : null;
        if (!a || !EV_KINDS.includes(a.kind)) { e.push('Etkinlik ' + (i + 1) + ': tür geçersiz'); return; }
        if (mult == null) { e.push('Etkinlik ' + (i + 1) + ': kat 1.5, 2 ya da 3 olmalı'); return; }
        if (!s || !s.from || !s.to) { e.push('Etkinlik ' + (i + 1) + ': başlangıç ve bitiş gerekli'); return; }
        if (s.to - s.from > 14 * 864e5) { e.push('Etkinlik ' + (i + 1) + ': en çok 14 gün sürebilir'); return; }
        c.ev.push({ id: /^[a-z0-9]{6,16}$/.test(String(a.id || '')) ? String(a.id) : crypto.randomBytes(5).toString('hex'), kind: a.kind, mult, from: s.from, to: s.to, txt: t || {} });
      });
      const k = c.ev.map((x) => x.kind);
      for (const x of c.ev) if (c.ev.some((y) => y !== x && y.kind === x.kind && y.from < x.to && x.from < y.to)) { e.push('Etkinlik: aynı türden iki etkinlik çakışıyor'); break; }
      void k;
    }
  }
  if (b.upd != null) {
    const a = b.upd, t = txt(a.txt, 140, false);
    if ((a.a && !VER.test(a.a)) || (a.i && !VER.test(a.i))) e.push('Güncelleme: sürüm 1.0.41 biçiminde olmalı');
    else c.upd = { a: a.a || '', i: a.i || '', txt: t || {} };
  }
  if (b.gift != null) {
    const a = b.gift, s = span(a, e, 'Herkese hediye'), amt = int(a.amount, 1, 20), t = txt(a.txt, 80, false);
    if (amt == null) e.push('Herkese hediye: miktar 1-20 olmalı');
    if (s && (!s.from || !s.to)) e.push('Herkese hediye: başlangıç ve bitiş gerekli');
    if (s && s.to - s.from > 31 * 864e5) e.push('Herkese hediye: en çok 31 gün açık kalabilir');
    if (amt != null && s && s.from && s.to) c.gift = { id: /^[a-z0-9]{6,16}$/.test(String(a.id || '')) ? String(a.id) : crypto.randomBytes(5).toString('hex'), amount: amt, from: s.from, to: s.to, txt: t || {} };
  }
  if (b.kill != null) {
    c.kill = {};
    for (const k of KILLS) if (b.kill[k] === true) c.kill[k] = true;
  }
  return { cfg: e.length ? null : c, errs: e };
}

const sev = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const cleanDid = (s) => (/^[a-z0-9-]{8,40}$/i.test(String(s || '')) ? String(s) : null);
const cleanVer = (s) => (VER.test(String(s || '')) ? String(s) : '');
const plat = (s) => (['android', 'ios', 'web'].includes(s) ? s : 'web');
const dayOf = (t = Date.now()) => new Date(t + 3 * 3600e3).toISOString().slice(0, 10);

export function install(d) {
  const { db, get, all, run, meta, txSafe, send } = d;
  db.exec(`CREATE TABLE IF NOT EXISTS pings (day TEXT, did TEXT, v TEXT, plat TEXT, lang TEXT, reg TEXT, tier INT, fresh INT DEFAULT 0, t INT, PRIMARY KEY (day, did));
CREATE INDEX IF NOT EXISTS pg_day ON pings (day);
CREATE TABLE IF NOT EXISTS errs (sig TEXT, day TEXT, n INT DEFAULT 0, devs INT DEFAULT 0, msg TEXT, file TEXT, line INT, stack TEXT, scr TEXT, v TEXT, plat TEXT, eng TEXT, first INT, last INT, PRIMARY KEY (sig, day));
CREATE INDEX IF NOT EXISTS er_day ON errs (day);
CREATE TABLE IF NOT EXISTS errdev (sig TEXT, day TEXT, did TEXT, PRIMARY KEY (sig, day, did));
CREATE TABLE IF NOT EXISTS iapc (tx TEXT PRIMARY KEY, tx2 TEXT, sku TEXT, plat TEXT, v TEXT, did TEXT, u TEXT, t INT, rec INT DEFAULT 0);
CREATE INDEX IF NOT EXISTS ic_t ON iapc (t);
CREATE TABLE IF NOT EXISTS iaps (id TEXT PRIMARY KEY, type TEXT, sku TEXT, store TEXT, env TEXT, tx TEXT, otx TEXT, price REAL, cur TEXT, usd REAL, country TEXT, u TEXT, t INT, rt INT);
CREATE INDEX IF NOT EXISTS is_t ON iaps (t); CREATE INDEX IF NOT EXISTS is_tx ON iaps (tx); CREATE INDEX IF NOT EXISTS is_u ON iaps (u, sku);
CREATE TABLE IF NOT EXISTS wel (tx TEXT PRIMARY KEY, k TEXT, n INT, did TEXT, t INT);`);
  // hoş geldin tokeni: Premium+ 25, Diamond 100; satın alma işlem numarası başına bir kez (silme / yeniden kurulumda tekrar verilmez).
  // Premium+'tan Diamond'a yükseltmede yalnız fark verilir (prev = Premium+ işlem numarası). Bu kayıt silinmez.
  const WEL = { plus: 25, dia: 100 };
  const RC_AUTH = String(process.env.DUEL_RC_AUTH || '');
  let APP = {}, APPJ = '{"v":1}';
  function load() {
    let c = {}; try { c = JSON.parse(meta('app') || '{}') || {}; } catch (e) { c = {}; }
    const v = validApp(c); APP = v.cfg || {};
    APPJ = JSON.stringify(Object.assign({ v: 1 }, APP));
  }
  load();
  // eski kayıtlar: kullanım 120 gün, hatalar 45 gün, uygulama satın alma bildirimleri 180 gün (RevenueCat kayıtları silinmez)
  let pruned = 0;
  function prune() {
    if (Date.now() - pruned < 6 * 3600e3) return; pruned = Date.now();
    try {
      run('DELETE FROM pings WHERE day<?', dayOf(Date.now() - 120 * 864e5));
      run('DELETE FROM errs WHERE day<?', dayOf(Date.now() - 45 * 864e5));
      run('DELETE FROM errdev WHERE day<?', dayOf(Date.now() - 45 * 864e5));
      run('DELETE FROM iapc WHERE t<?', Date.now() - 180 * 864e5);
    } catch (e) { console.error(e); }
  }
  // hata kaydı sınırı: cihaz başına günde 30, toplamda dakikada 1200 (hata fırtınası sunucuyu yormasın)
  const errMin = { m: 0, n: 0 }, errDev = new Map();
  const H = {
    ping(b) {
      const did = cleanDid(b.did); if (!did) return [400, { err: 'bad' }];
      const day = dayOf();
      run(`INSERT INTO pings (day,did,v,plat,lang,reg,tier,fresh,t) VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(day,did) DO UPDATE SET v=excluded.v, tier=excluded.tier, t=excluded.t`,
        day, did, cleanVer(b.v), plat(b.plat), clean(b.lang, 5).toLowerCase(), clean(b.reg, 2).toUpperCase(), int(b.tier, 0, 3) || 0, b.fresh === true ? 1 : 0, Date.now());
      return [200, { ok: true }];
    },
    err(b) {
      const did = cleanDid(b.did); if (!did) return [400, { err: 'bad' }];
      const min = Math.floor(Date.now() / 60e3);
      if (errMin.m !== min) { errMin.m = min; errMin.n = 0; if (errDev.size > 50000) errDev.clear(); }
      if (++errMin.n > 1200) return [200, { ok: false }];
      const day = dayOf(), dk = day + did, dn = (errDev.get(dk) || 0) + 1; errDev.set(dk, dn);
      if (dn > 30) return [200, { ok: false }];
      const msg = clean(b.msg, 160), file = clean(b.file, 40), line = int(b.line, 0, 1e7) || 0, stack = clean(b.stack, 120);
      if (!msg) return [400, { err: 'bad' }];
      const v = cleanVer(b.v), sig = sev(msg.replace(/\d+/g, '#') + '|' + file + '|' + line).slice(0, 16), now = Date.now();
      run(`INSERT INTO errs (sig,day,n,devs,msg,file,line,stack,scr,v,plat,eng,first,last) VALUES (?,?,1,0,?,?,?,?,?,?,?,?,?,?)
        ON CONFLICT(sig,day) DO UPDATE SET n=n+1, last=excluded.last, v=excluded.v, scr=excluded.scr, plat=excluded.plat, eng=excluded.eng, stack=excluded.stack`,
        sig, day, msg, file, line, stack, clean(b.scr, 30), v, plat(b.plat), clean(b.eng, 30), now, now);
      if (run('INSERT OR IGNORE INTO errdev (sig,day,did) VALUES (?,?,?)', sig, day, did).changes) run('UPDATE errs SET devs=devs+1 WHERE sig=? AND day=?', sig, day);
      return [200, { ok: true }];
    },
    wel(b) {
      const did = cleanDid(b.did), tx = clean(b.tx, 80), k = String(b.k || ''), prev = clean(b.prev, 80);
      if (!did || !tx || !WEL[k] || prev === tx) return [400, { err: 'bad' }];
      let n = 0;
      txSafe(() => {
        if (get('SELECT 1 x FROM wel WHERE tx=?', tx)) return;
        const p0 = prev ? get('SELECT n FROM wel WHERE tx=?', prev) : null;
        n = Math.max(0, WEL[k] - (p0 ? Number(p0.n) || 0 : 0));
        run('INSERT INTO wel (tx,k,n,did,t) VALUES (?,?,?,?,?)', tx, k, n, did, Date.now());
      });
      return [200, { ok: true, n }];
    },
    iap(b) {
      const did = cleanDid(b.did), tx = clean(b.tx, 80), sku = clean(b.sku, 80);
      if (!did || !tx || !sku) return [400, { err: 'bad' }];
      run('INSERT OR IGNORE INTO iapc (tx,tx2,sku,plat,v,did,u,t,rec) VALUES (?,?,?,?,?,?,?,?,?)', tx, clean(b.tx2, 80), sku, plat(b.plat), cleanVer(b.v), did, b.u ? sev('u:' + clean(b.u, 120)).slice(0, 24) : '', Date.now(), b.rec ? 1 : 0);
      return [200, { ok: true }];
    },
  };
  // RevenueCat webhook: yalnız Authorization başlığı Coolify'daki DUEL_RC_AUTH ile birebir aynıysa kaydedilir
  function rc(req, res, body) {
    if (RC_AUTH.length < 16) return send(res, 404, { err: 'not_found' });
    const h = String(req.headers.authorization || ''), ok = h.length === RC_AUTH.length && crypto.timingSafeEqual(Buffer.from(h), Buffer.from(RC_AUTH));
    const ok2 = !ok && h.startsWith('Bearer ') && h.slice(7).length === RC_AUTH.length && crypto.timingSafeEqual(Buffer.from(h.slice(7)), Buffer.from(RC_AUTH));
    if (!ok && !ok2) return send(res, 401, { err: 'auth' });
    let j; try { j = JSON.parse(body || '{}'); } catch (e) { return send(res, 400, { err: 'bad' }); }
    const ev = j && j.event; if (!ev || !ev.id) return send(res, 200, { ok: true });
    const num = (x) => (Number.isFinite(Number(x)) ? Number(x) : null);
    txSafe(() => run(`INSERT OR IGNORE INTO iaps (id,type,sku,store,env,tx,otx,price,cur,usd,country,u,t,rt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      clean(ev.id, 80), clean(ev.type, 40), clean(ev.product_id, 80), clean(ev.store, 20), clean(ev.environment, 20), clean(ev.transaction_id, 80), clean(ev.original_transaction_id, 80),
      num(ev.price_in_purchased_currency), clean(ev.currency, 5), num(ev.price), clean(ev.country_code, 3), ev.app_user_id ? sev('u:' + clean(ev.app_user_id, 120)).slice(0, 24) : '',
      num(ev.purchased_at_ms) || num(ev.event_timestamp_ms) || Date.now(), Date.now()));
    return send(res, 200, { ok: true });
  }
  // istemci uçları. Dönüş: true = bu modül cevapladı
  function route(req, res, url, ip, limited) {
    const p = url.pathname;
    if (p === '/v1/app' && req.method === 'GET') {
      if (limited('i:' + ip)) return send(res, 429, { err: 'rate' }), true;
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' });
      res.end(APPJ.slice(0, -1) + ',"now":' + Date.now() + '}');
      return true;
    }
    const m = /^\/v1\/(ping|err|iap|wel|rc)$/.exec(p);
    if (!m || req.method !== 'POST') return false;
    if (m[1] !== 'rc' && limited('i:' + ip)) return send(res, 429, { err: 'rate' }), true;
    let body = '';
    req.on('data', (c) => { body += c; if (body.length > (m[1] === 'rc' ? 60000 : 4000)) req.destroy(); });
    req.on('end', () => {
      try {
        prune();
        if (m[1] === 'rc') return rc(req, res, body);
        const b = JSON.parse(body || '{}');
        const [c, o] = H[m[1]](b);
        send(res, c, o);
      } catch (e) { send(res, 400, { err: 'bad' }); }
    });
    return true;
  }
  // ---------- panel ----------
  const daysQ = (q, d, mx) => Math.max(1, Math.min(mx, Math.round(Number(q.get('days')) || d)));
  const ADM = {
    app() {
      let hist = []; try { hist = JSON.parse(meta('apphist') || '[]'); } catch (e) { hist = []; }
      return { cfg: APP, langs: LANGS, kills: KILLS, hist: hist.map((h) => ({ t: h.t, what: h.what })), rcOn: RC_AUTH.length >= 16, now: Date.now() };
    },
    usage(q) {
      const days = daysQ(q, 30, 120), from = dayOf(Date.now() - (days - 1) * 864e5), wk = dayOf(Date.now() - 6 * 864e5);
      const rows = all(`SELECT day, COUNT(*) n, SUM(plat='android') a, SUM(plat='ios') i, SUM(fresh) f, SUM(tier>0) paid FROM pings WHERE day>=? GROUP BY day ORDER BY day`, from);
      const grp = (col) => all(`SELECT ${col} k, COUNT(DISTINCT did) n FROM pings WHERE day>=? GROUP BY ${col} ORDER BY n DESC LIMIT 15`, wk);
      const tiers = all('SELECT tier k, COUNT(DISTINCT did) n FROM pings WHERE day>=? GROUP BY tier ORDER BY tier', wk);
      const wau = get('SELECT COUNT(DISTINCT did) n FROM pings WHERE day>=?', wk).n, mau = get('SELECT COUNT(DISTINCT did) n FROM pings WHERE day>=?', dayOf(Date.now() - 29 * 864e5)).n;
      return { rows, wau, mau, vers: all(`SELECT plat, v k, COUNT(DISTINCT did) n FROM pings WHERE day>=? GROUP BY plat, v ORDER BY n DESC LIMIT 20`, wk), langs: grp('lang'), regs: grp('reg'), tiers };
    },
    errors(q) {
      const days = daysQ(q, 7, 45), from = dayOf(Date.now() - (days - 1) * 864e5);
      const rows = all(`SELECT sig, SUM(n) n, SUM(devs) devs, MAX(last) last, MIN(first) first, msg, file, line, MAX(v) v, GROUP_CONCAT(DISTINCT plat) plat, COUNT(DISTINCT day) days
        FROM errs WHERE day>=? GROUP BY sig ORDER BY devs DESC, n DESC LIMIT 100`, from);
      const daily = all('SELECT day, SUM(n) n, SUM(devs) devs FROM errs WHERE day>=? GROUP BY day ORDER BY day', from);
      const dau = Object.fromEntries(all('SELECT day, COUNT(*) n FROM pings WHERE day>=? GROUP BY day', from).map((r) => [r.day, r.n]));
      return { rows, daily: daily.map((r) => Object.assign(r, { dau: dau[r.day] || 0 })) };
    },
    error(q) {
      const sig = String(q.get('sig') || '').slice(0, 16);
      return { rows: all('SELECT day, n, devs, msg, file, line, stack, scr, v, plat, eng, first, last FROM errs WHERE sig=? ORDER BY day DESC LIMIT 45', sig) };
    },
    purchases(q) {
      const days = daysQ(q, 30, 180), from = Date.now() - days * 864e5, prod = "env='PRODUCTION'";
      const buys = "type IN ('INITIAL_PURCHASE','NON_RENEWING_PURCHASE','RENEWAL')";
      const daily = all(`SELECT date((t+10800000)/1000,'unixepoch') day, COUNT(*) n, ROUND(SUM(COALESCE(usd,0)),2) usd, SUM(store='PLAY_STORE') a, SUM(store='APP_STORE') i FROM iaps WHERE ${prod} AND ${buys} AND t>=? GROUP BY day ORDER BY day`, from);
      const bySku = all(`SELECT sku, store, COUNT(*) n, ROUND(SUM(COALESCE(usd,0)),2) usd FROM iaps WHERE ${prod} AND ${buys} AND t>=? GROUP BY sku, store ORDER BY usd DESC`, from);
      const refunds = all(`SELECT type, sku, store, usd, country, t FROM iaps WHERE ${prod} AND type IN ('CANCELLATION','REFUND','REFUND_REVERSED') AND t>=? ORDER BY t DESC LIMIT 100`, from);
      const recent = all(`SELECT type, sku, store, env, price, cur, usd, country, t FROM iaps WHERE t>=? ORDER BY t DESC LIMIT 100`, from);
      const total = get(`SELECT COUNT(*) n FROM iaps`).n;
      // şüpheli: uygulama "satın alındı" dedi ama 3 saat içinde RevenueCat'ten aynı işlem gelmedi (işlem numarası ya da aynı kullanıcı+ürün)
      const sus = total ? all(`SELECT c.tx, c.sku, c.plat, c.v, c.did, c.t, c.rec FROM iapc c WHERE c.t>=? AND c.t<? AND NOT EXISTS (SELECT 1 FROM iaps s WHERE (s.tx<>'' AND s.tx IN (c.tx, NULLIF(c.tx2,''))) OR (s.otx<>'' AND s.otx IN (c.tx, NULLIF(c.tx2,''))) OR (c.u<>'' AND s.u=c.u AND s.sku=c.sku AND ABS(s.t-c.t)<10800000)) ORDER BY c.t DESC LIMIT 200`, from, Date.now() - 3 * 3600e3)
        .map((r) => Object.assign(r, { tx: r.tx.slice(0, 10) + '…', did: r.did.slice(0, 8) })) : [];
      const susDev = total ? all(`SELECT c.did, COUNT(*) n, GROUP_CONCAT(DISTINCT c.sku) skus, MAX(c.t) t FROM iapc c WHERE c.t>=? AND c.t<? AND NOT EXISTS (SELECT 1 FROM iaps s WHERE (s.tx<>'' AND s.tx IN (c.tx, NULLIF(c.tx2,''))) OR (s.otx<>'' AND s.otx IN (c.tx, NULLIF(c.tx2,''))) OR (c.u<>'' AND s.u=c.u AND s.sku=c.sku AND ABS(s.t-c.t)<10800000)) GROUP BY c.did ORDER BY n DESC LIMIT 50`, from, Date.now() - 3 * 3600e3)
        .map((r) => Object.assign(r, { did: r.did.slice(0, 8) })) : [];
      const reported = get('SELECT COUNT(*) n FROM iapc WHERE t>=?', from).n;
      return { rcOn: RC_AUTH.length >= 16, total, daily, bySku, refunds, recent, sus, susDev, reported };
    },
  };
  function adminPost(name, b) {
    if (name !== 'app') return null;
    if (b && b.undo) {
      let hist = []; try { hist = JSON.parse(meta('apphist') || '[]'); } catch (e) { hist = []; }
      const h = hist[Number(b.undo) - 1]; if (!h) return [400, { err: 'Geri alınacak kayıt yok' }];
      b = { cfg: h.prev };
    }
    const v = validApp(b && b.cfg);
    if (!v.cfg) return [400, { err: v.errs.join(' · ') }];
    const prev = APP, what = Object.keys(Object.assign({}, prev, v.cfg)).filter((k) => JSON.stringify(prev[k]) !== JSON.stringify(v.cfg[k]));
    if (!what.length) return [400, { err: 'Değişiklik yok' }];
    const NAMES = { ann: 'duyuru', sale: 'kampanya', card: 'Premium kartı', ads: 'reklam', tok: 'token', ev: 'etkinlik', upd: 'güncelleme', gift: 'herkese hediye', kill: 'kapatma anahtarları' };
    txSafe(() => {
      meta('app', JSON.stringify(v.cfg));
      let hist = []; try { hist = JSON.parse(meta('apphist') || '[]'); } catch (e) { hist = []; }
      hist.unshift({ t: Date.now(), what: (b && b.cfg && b.undo ? 'geri alındı: ' : '') + what.map((k) => NAMES[k] || k).join(', '), prev });
      meta('apphist', JSON.stringify(hist.slice(0, 20)));
    });
    load();
    console.log('yönetim: uygulama ayarı', what.join(','));
    return [200, ADM.app()];
  }
  return { route, ADM, adminPost, get app() { return APP; } };
}

// panel: Uygulama, Kullanım, Hatalar, Satın almalar (Teke Tek panelinin içine eklenir)
export const APP_NAV = '<span class="navsep">Uygulama</span><button data-v="appcfg">Ayarlar</button><button data-v="usage">Kullanım</button><button data-v="errors">Hatalar</button><button data-v="purchases">Satın almalar</button>';
export const APP_CSS = `.navsep.first{margin-left:0;padding-left:0;border-left:0}
.navsep{flex:none;align-self:center;margin:0 4px 0 10px;padding-left:12px;border-left:1px solid var(--line);font-size:11px;font-weight:700;color:var(--mut);text-transform:uppercase;letter-spacing:.08em}
.sec{background:linear-gradient(180deg,var(--panel2),var(--panel));border:1px solid var(--line2);border-radius:16px;padding:14px 16px;margin-bottom:14px}.sec h3{margin:0 0 4px;font-size:15px;display:flex;align-items:center;gap:8px;flex-wrap:wrap}.sec h3 small{font-weight:600;color:var(--mut);font-size:12px}
.sec .st{font-size:11px;font-weight:700;padding:2px 8px;border-radius:20px;background:rgba(255,255,255,.07);color:var(--mut)}.sec .st.live{background:rgba(94,224,160,.15);color:var(--green)}.sec .st.off{background:rgba(255,123,128,.12);color:var(--red)}
.grid2{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:8px 12px;margin:8px 0}.grid2>div{display:flex;flex-direction:column;gap:4px;min-width:0}.grid2>div>span{font-size:12px;color:var(--mut);font-weight:600}.grid2 input,.grid2 select{width:100%}
details.lg{margin:6px 0}details.lg summary{cursor:pointer;color:var(--blue);font-weight:600;font-size:13px}
.prev{margin:8px 0;padding:10px 12px;border-radius:12px;font-weight:600}.prev.info{background:#0c2547;color:#9cc3ff}.prev.gold{background:#3a2d05;color:#ffd76a}.prev.red{background:#3a0c12;color:#ffb3b4}
.savebar{position:sticky;bottom:0;z-index:4;display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:12px 14px;margin-top:10px;border-radius:14px;background:rgba(9,14,36,.92);border:1px solid var(--line);backdrop-filter:blur(8px)}
.warnbox{padding:10px 12px;border-radius:12px;background:rgba(255,207,63,.08);border:1px solid rgba(255,207,63,.35);color:#ffe7a3;font-size:13px;margin:8px 0}
pre.st2{white-space:pre-wrap;word-break:break-all;margin:0;font-size:12px;color:var(--mut)}`;
// Not: bu metin Teke Tek panelinin <script> bloğunun İÇİNE eklenir; ters eğik çizgi ve ters tırnak kullanılmaz.
export const APP_JS = `
const LN={tr:'Türkçe',en:'English',es:'Español',pt:'Português',de:'Deutsch',fr:'Français',it:'Italiano',id:'Indonesia',ar:'العربية',ja:'日本語',zh:'中文'};
const loc2=(t)=>{if(!t)return'';const d=new Date(t);d.setMinutes(d.getMinutes()-d.getTimezoneOffset());return d.toISOString().slice(0,16);};
const unloc=(v)=>v?Date.parse(v):0;
const keepT=(o,v)=>(o&&loc2(o)===v)?o:unloc(v);
// yazma: sunucunun Türkçe hata metnini gösterir (hangi alanın hatalı olduğu)
const apiP=async(v,body)=>{const r=await fetch('/admin/api/'+v,{method:'POST',headers:{'X-Admin-Key':KEY,'Content-Type':'application/json'},body:JSON.stringify(body)});if(r.status===401||r.status===403){logout('Anahtar hatalı');throw new Error('auth');}const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.err||('http '+r.status));return j;};
const fld=(label,inp)=>el('div',null,[el('span',{text:label}),inp]);
const chk2=(v,t)=>{const c=el('input',{type:'checkbox'});c.checked=!!v;return [c,el('label',null,[c,' '+t])];};
const sel2=(opts,v)=>{const s=el('select');opts.forEach(([a,b])=>s.appendChild(el('option',{value:a,text:b})));s.value=v;return s;};
const status=(a)=>{const n=Date.now();if(!a)return el('span',{class:'st',text:'kapalı'});if(a.on===false)return el('span',{class:'st off',text:'kapalı'});if(a.from&&n<a.from)return el('span',{class:'st',text:'planlandı · '+dt(a.from)});if(a.to&&n>a.to)return el('span',{class:'st',text:'bitti'});return el('span',{class:'st live',text:'yayında'+(a.to?' · '+dt(a.to)+' bitiyor':'')});};
function langBox(o,n,ph){const ins={};const main=el('div',{class:'grid2'});const more=el('div',{class:'grid2'});Object.keys(LN).forEach((l)=>{const i=el('input',{maxlength:String(n),placeholder:LN[l]+(l==='tr'||l==='en'?'':' (boşsa İngilizcesi)'),value:(o&&o[l])||''});ins[l]=i;(l==='tr'||l==='en'?main:more).appendChild(fld(LN[l],i));});
 const d=el('details',{class:'lg'},[el('summary',{text:'Diğer diller (isteğe bağlı)'}),more]);return {box:el('div',null,[main,d]),val:()=>{const r={};Object.keys(ins).forEach((l)=>{const v=ins[l].value.trim();if(v)r[l]=v;});return r;},ins};}
Object.assign(V,{
 async appcfg(q){const o=await api('app');const m=$('#main');m.textContent='';const c=JSON.parse(JSON.stringify(o.cfg||{}));const msg=el('p');const get={};if(q==='ok'){msg.className='ok';msg.textContent='Kaydedildi ve yayınlandı ✓ Oyuncular uygulamayı açınca ya da en geç 30 dk içinde alır.';}
  m.appendChild(el('p',{class:'muted',text:'Bu ayarlar StarFoot 1.0.41 ve sonrasında geçerli. Oyuncu uygulamayı açınca ya da arka plandan dönünce (en geç 30 dk içinde) yeni ayarı alır. İnternet yoksa son bilinen ayar, o da yoksa uygulamanın kendi varsayılanı geçerli. Değerler güvenli aralıkların dışına çıkamaz; her kayıt geçmişe yazılır ve geri alınabilir.'}));
  const sec=(title,sub,st,kids)=>{const s=el('div',{class:'sec'},[el('h3',null,[title,st||'',sub?el('small',{text:sub}):'']) ].concat(kids));m.appendChild(s);return s;};
  /* duyuru */
  {const a=c.ann||{kind:'info',link:'',plat:'all',txt:{}};const L=langBox(a.txt,160);const kind=sel2([['info','Mavi (bilgi)'],['gold','Altın (ödül/kampanya)'],['red','Kırmızı (önemli)']],a.kind);const link=sel2([['','Bağlantı yok'],['premium','Premium penceresi'],['plus','Premium+ penceresi'],['dia','Diamond penceresi'],['tokens','Token mağazası'],['duel','Teke Tek'],['quests','Günlük görevler'],['update','Mağazada güncelle']],a.link||'');const pl=sel2([['all','Herkes'],['android','Yalnız Android'],['ios','Yalnız iOS']],a.plat||'all');
   const from=el('input',{type:'datetime-local',value:loc2(a.from)}),to=el('input',{type:'datetime-local',value:loc2(a.to)});const on=chk2(!!c.ann,'Duyuru açık');const pv=el('div',{class:'prev'});const paint=()=>{pv.className='prev '+kind.value;pv.textContent=L.ins.tr.value||L.ins.en.value||'(önizleme)';};[kind,L.ins.tr,L.ins.en].forEach((x)=>x.addEventListener('input',paint));paint();
   sec('📣 Duyuru şeridi','ana ekranın üstünde, oyuncu kapatabilir',status(c.ann),[on[1],L.box,el('div',{class:'grid2'},[fld('Renk',kind),fld('Dokununca',link),fld('Kime',pl),fld('Başlangıç (boşsa hemen)',from),fld('Bitiş (boşsa süresiz)',to)]),pv]);
   get.ann=()=>on[0].checked?{txt:L.val(),kind:kind.value,link:link.value,plat:pl.value,from:keepT(a.from,from.value),to:keepT(a.to,to.value)}:null;}
  /* kampanya */
  {const a=c.sale||{on:false,pct:30,remind:2,items:['prem','plus','dia'],band:true,txt:{}};const on=chk2(a.on,'Kampanya açık');const from=el('input',{type:'datetime-local',value:loc2(a.from)}),to=el('input',{type:'datetime-local',value:loc2(a.to)});
   const pct=el('input',{type:'number',min:'5',max:'90',value:String(a.pct)});const rem=sel2([['0','Hiç'],['1','1 kez'],['2','2 kez'],['3','3 kez']],String(a.remind));const it={};const its=[['prem','Premium'],['plus','Premium+'],['dia','Diamond']].map(([k,t])=>{const x=chk2((a.items||[]).includes(k),t);it[k]=x[0];return x[1];});const band=chk2(a.band!==false,'Ana ekranda indirim bandı');const L=langBox(a.txt,60);
   sec('🏷️ İndirim kampanyası','pencerelerde rozet, ana ekranda bant, hatırlatma',status(c.sale),[el('div',{class:'warnbox',text:'Önce indirimi Google Play ve App Store Connect’te kendin ayarla. Uygulama fiyatı her zaman mağazadan canlı okur; burada yalnız kampanyanın duyurusu, tarihleri ve hangi ürünlerin öne çıkacağı belirlenir. Burada kampanya yoksa uygulamanın kendi yılbaşı takvimi (12 Aralık–1 Ocak) geçerli olur.'}),
    el('div',{class:'row'},[on[1],band[1]].concat(its)),el('div',{class:'grid2'},[fld('Başlangıç',from),fld('Bitiş',to),fld('İndirim oranı (%) — rozette görünür',pct),fld('Kampanya boyunca hatırlatma penceresi',rem)]),el('p',{class:'muted',text:'Başlık (boşsa “İndirim · %30”):'}),L.box]);
   get.sale=()=>({on:on[0].checked,from:keepT(a.from,from.value),to:keepT(a.to,to.value),pct:Math.round(+pct.value),remind:+rem.value,items:Object.keys(it).filter((k)=>it[k].checked),band:band[0].checked,txt:L.val()});
   get.saleKeep=()=>!!c.sale||on[0].checked;}
  /* premium kartı */
  {const a=c.card||{on:false,hideDays:3,minApps:3};const on=chk2(a.on,'Kart açık');const hd=el('input',{type:'number',min:'1',max:'30',value:String(a.hideDays)});const mn=el('input',{type:'number',min:'0',max:'100',value:String(a.minApps)});
   sec('⭐ Ana ekran Premium kartı','oyuncunun alabileceği bir sonraki paketi fiyatıyla gösterir; Diamond sahibine hiç görünmez',el('span',{class:'st'+(a.on?' live':''),text:a.on?'açık':'kapalı'}),[on[1],el('div',{class:'grid2'},[fld('Kapatınca kaç gün gizlensin',hd),fld('En az kaç maç oynamış oyuncuya',mn)])]);
   get.card=()=>({on:on[0].checked,hideDays:Math.round(+hd.value),minApps:Math.round(+mn.value)});get.cardKeep=()=>!!c.card||on[0].checked;}
  /* reklam */
  {const a=c.ads||{itGap:180,energy:25,itStart:true,itMid:true,itFirst:false,offA:false,offI:false,rwFirst:'rw'};const gap=el('input',{type:'number',min:'60',max:'1800',value:String(a.itGap)});const en=el('input',{type:'number',min:'5',max:'50',value:String(a.energy)});
   const s1=chk2(a.itStart,'Sezon başında geçiş reklamı'),s2=chk2(a.itMid,'Sezon ortasında geçiş reklamı'),s3=chk2(a.itFirst,'Kariyerin ilk sezonunda da'),o1=chk2(a.offA,'Android’de bütün reklamları kapat'),o2=chk2(a.offI,'iOS’ta bütün reklamları kapat');const rf=sel2([['rw','Ödüllü (önerilen)'],['rwi','Ödüllü geçiş']],a.rwFirst);
   sec('📺 Reklam','geçiş sıklığı, ödüllü birim sırası, ödül',el('span',{class:'st'+(c.ads?' live':''),text:c.ads?'panelden':'uygulama varsayılanı'}),[el('div',{class:'row'},[s1[1],s2[1],s3[1]]),el('div',{class:'grid2'},[fld('İki geçiş reklamı arası en az (sn)',gap),fld('Ödüllü reklamla enerji',en),fld('Ödüllü reklamda önce denenecek birim',rf)]),el('div',{class:'row'},[o1[1],o2[1]]),el('p',{class:'muted',text:'13 yaş altına (Android) reklam hiçbir ayarla açılmaz. Premium oyunculara geçiş reklamı zaten gösterilmez.'})]);
   get.ads=()=>({itGap:Math.round(+gap.value),energy:Math.round(+en.value),itStart:s1[0].checked,itMid:s2[0].checked,itFirst:s3[0].checked,offA:o1[0].checked,offI:o2[0].checked,rwFirst:rf.value});get.adsKeep=()=>!!c.ads;}
  /* token */
  {const a=c.tok||{daily:true,free:3,prem:5,dia:10,ads:2};const dl=chk2(a.daily,'Günlük token açık (yeni oyuncular gerçek günde yenilenir)');const f=el('input',{type:'number',min:'1',max:'10',value:String(a.free)}),p=el('input',{type:'number',min:'1',max:'20',value:String(a.prem)}),d=el('input',{type:'number',min:'1',max:'40',value:String(a.dia)}),ad=el('input',{type:'number',min:'0',max:'5',value:String(a.ads)});
   sec('🪙 Günlük token','1.0.41 ve sonrası buradan okur; eski sürümler Vercel’deki dosyayı okumaya devam eder',el('span',{class:'st'+(c.tok?' live':''),text:c.tok?'panelden':'Vercel dosyası'}),[dl[1],el('div',{class:'grid2'},[fld('Ücretsiz oyuncu / gün',f),fld('Premium / gün',p),fld('Diamond / gün',d),fld('Reklamla token / gün',ad)])]);
   get.tok=()=>({daily:dl[0].checked,free:Math.round(+f.value),prem:Math.round(+p.value),dia:Math.round(+d.value),ads:Math.round(+ad.value)});get.tokKeep=()=>!!c.tok;}
  /* etkinlik */
  {const list=(c.ev||[]).slice();const box=el('div');const rows=[];const KN={quest:'Görev ödülü katlama (günlük görev tokenleri)',daily:'Günlük giriş ödülü katlama (para)'};
   const add=(a)=>{a=a||{kind:'quest',mult:2,txt:{}};const kind=sel2(Object.entries(KN),a.kind);const mult=sel2([['1.5','×1,5'],['2','×2'],['3','×3']],String(a.mult));const from=el('input',{type:'datetime-local',value:loc2(a.from)}),to=el('input',{type:'datetime-local',value:loc2(a.to)});const L=langBox(a.txt,80);const r={id:a.id,kind,mult,from,to,L,a};
    const del=el('button',{class:'warn',text:'Sil',on:()=>{rows.splice(rows.indexOf(r),1);w.remove();}});const w=el('div',{class:'sec',style:'background:var(--bg2)'},[el('h3',null,['Etkinlik',status(a.from?a:null)]),el('div',{class:'grid2'},[fld('Tür',kind),fld('Kat',mult),fld('Başlangıç',from),fld('Bitiş',to)]),el('p',{class:'muted',text:'Ana ekranda görünecek başlık (boşsa otomatik: “Görev ödülleri ×2!”):'}),L.box,del]);rows.push(r);box.appendChild(w);};
   list.forEach(add);sec('🎉 Etkinlikler','en çok 6, en çok 14 gün; ana ekranda küçük rozetle duyurulur',null,[box,el('button',{text:'+ Etkinlik ekle',on:()=>{if(rows.length<6)add();}})]);
   get.ev=()=>rows.map((r)=>({id:r.id,kind:r.kind.value,mult:+r.mult.value,from:keepT(r.a.from,r.from.value),to:keepT(r.a.to,r.to.value),txt:r.L.val()}));get.evKeep=()=>!!c.ev||rows.length>0;}
  /* hediye */
  {const a=c.gift||{amount:3,txt:{}};const on=chk2(!!c.gift,'Herkese hediye açık');const amt=el('input',{type:'number',min:'1',max:'20',value:String(a.amount)});const from=el('input',{type:'datetime-local',value:loc2(a.from)}),to=el('input',{type:'datetime-local',value:loc2(a.to)});const L=langBox(a.txt,80);
   sec('🎁 Herkese hediye token','bu tarihler arasında uygulamayı açan herkes bir kez alır (cihaz başına)',status(c.gift),[on[1],el('div',{class:'grid2'},[fld('Miktar (1-20)',amt),fld('Başlangıç',from),fld('Bitiş',to)]),el('p',{class:'muted',text:'Hediye notu (ör. “Yeni yıl hediyesi”):'}),L.box,el('p',{class:'muted',text:'Kimliği belli tek oyuncuya ya da çekilişle göndermek için Teke Tek › Hediye sekmesini kullan. Yeni bir hediye için kapatıp yeniden aç: her açılış yeni bir hediyedir.'})]);
   get.gift=()=>on[0].checked?{id:(c.gift&&c.gift.amount===Math.round(+amt.value)?c.gift.id:''),amount:Math.round(+amt.value),from:keepT(a.from,from.value),to:keepT(a.to,to.value),txt:L.val()}:null;}
  /* güncelleme */
  {const a=c.upd||{a:'',i:'',txt:{}};const va=el('input',{placeholder:'ör. 1.0.41',value:a.a||''}),vi=el('input',{placeholder:'ör. 1.0.41',value:a.i||''});const L=langBox(a.txt,140);
   sec('⬆️ Güncelleme uyarısı','bu sürümden eski olanlara ana ekranda kapatılabilir “Güncelle” kartı (günde bir)',el('span',{class:'st'+((a.a||a.i)?' live':''),text:(a.a||a.i)?'açık':'kapalı'}),[el('div',{class:'grid2'},[fld('Android en düşük sürüm (boş = kapalı)',va),fld('iOS en düşük sürüm (boş = kapalı)',vi)]),el('p',{class:'muted',text:'Metin (boşsa “Yeni sürüm hazır! Güncelleyip yeniliklere göz at.”):'}),L.box,el('div',{class:'warnbox',text:'Sürümü yalnız mağazada herkese açıldıktan sonra yaz; aşamalı yayında henüz alamayan oyuncu “güncelle” der ama bulamaz.'})]);
   get.upd=()=>(va.value.trim()||vi.value.trim())?{a:va.value.trim(),i:vi.value.trim(),txt:L.val()}:null;}
  /* kapatma */
  {const KN={duel:'Teke Tek',sale:'İndirim bandı ve rozetleri',card:'Premium kartı',ann:'Duyuru şeridi',winter:'Kış şenliği',quests:'Günlük görevler',album:'Anı albümü',gift:'Herkese hediye',upd:'Güncelleme kartı',lite3d:'Android 3D hafif mod (gölge yok, düşük çözünürlük, NPC yürümez)'};const ks={};const items=o.kills.map((k)=>{const x=chk2(c.kill&&c.kill[k],KN[k]||k);ks[k]=x[0];return x[1];});
   sec('🛑 Acil kapatma anahtarları','işaretli özellik oyuncuların ekranından kalkar (veriler silinmez); işareti kaldırınca geri gelir',Object.keys(c.kill||{}).length?el('span',{class:'st off',text:Object.keys(c.kill).length+' kapalı'}):null,[el('div',{class:'row'},items)]);
   get.kill=()=>{const r={};Object.keys(ks).forEach((k)=>{if(ks[k].checked)r[k]=true;});return r;};}
  const save=async()=>{const cfg={};const a=get.ann();if(a)cfg.ann=a;if(get.saleKeep())cfg.sale=get.sale();if(get.cardKeep())cfg.card=get.card();if(get.adsKeep()||c.ads)cfg.ads=get.ads();if(get.tokKeep()||c.tok)cfg.tok=get.tok();if(get.evKeep())cfg.ev=get.ev();const g=get.gift();if(g)cfg.gift=g;const u=get.upd();if(u)cfg.upd=u;const k=get.kill();if(Object.keys(k).length)cfg.kill=k;
   msg.className='muted';msg.textContent='Kaydediliyor…';try{await apiP('app',{cfg});V.appcfg('ok');}catch(e){msg.className='flag';msg.textContent='Kaydedilemedi: '+(e.message||'');}};
  const useAds=el('button',{text:'Reklam ve token ayarlarını panelden yönet',on:()=>{c.ads=c.ads||{itGap:180,energy:25,itStart:true,itMid:true,itFirst:false,offA:false,offI:false,rwFirst:'rw'};c.tok=c.tok||{daily:true,free:3,prem:5,dia:10,ads:2};save();}});
  m.appendChild(el('div',{class:'savebar'},[el('button',{class:'on',text:'Kaydet ve yayınla',on:save}),(!c.ads||!c.tok)?useAds:'',msg]));
  m.appendChild(el('h2',{text:'Geçmiş'}));m.appendChild(table([['Zaman',(r)=>dt(r.t)],['Değişiklik',(r)=>r.what],['',(r,i)=>el('a',{text:'bundan önceki hale dön',on:async()=>{if(!confirm('Bu değişiklikten önceki ayara dönülsün mü?'))return;try{await apiP('app',{undo:o.hist.indexOf(r)+1});V.appcfg('ok');}catch(e){alert(e.message);}}})]],o.hist));},
 async usage(q){const o=await api('usage',q||'days=30');const m=$('#main');m.textContent='';const R=o.rows,last=R[R.length-1]||{};
  const s=sel2([['14','Son 14 gün'],['30','Son 30 gün'],['60','Son 60 gün'],['120','Son 120 gün']],(new URLSearchParams(q||'days=30')).get('days')||'30');s.onchange=()=>V.usage('days='+s.value);m.appendChild(el('div',{class:'row'},['Dönem: ',s]));
  m.appendChild(el('p',{class:'muted',text:'1.0.41 ve sonrasını kullanan cihazlar sayılır (günde bir kez, kişisel veri yok). Eski sürümdekiler burada görünmez.'}));
  m.appendChild(el('div',{class:'cards'},[card('Bugün aktif',last.n||0,(last.a||0)+' Android · '+(last.i||0)+' iOS'),card('Son 7 gün',o.wau),card('Son 30 gün',o.mau),card('Bugün yeni',last.f||0),card('Bugün üye (Premium+)',last.paid||0,last.n?Math.round(100*(last.paid||0)/last.n)+'%':'')]));
  const L=R.map((r)=>r.day);if(R.length>1){const c=el('div',{class:'charts'});m.appendChild(c);
  c.appendChild(chart('Günlük aktif cihaz',L,[{name:'Android',color:'#5ee0a0',vals:R.map((r)=>r.a)},{name:'iOS',color:'#6ea8ff',vals:R.map((r)=>r.i)}]));c.appendChild(chart('Yeni cihaz / üye',L,[{name:'Yeni',color:'#ffcf3f',vals:R.map((r)=>r.f)},{name:'Üye',color:'#b48cff',vals:R.map((r)=>r.paid)}]));}
  const bars=(t,rows,fmt)=>{m.appendChild(el('h2',{text:t}));const mx=Math.max(1,...rows.map((r)=>r.n));const w=el('div',{class:'sec'});rows.forEach((r)=>w.appendChild(el('div',{class:'bar'},[el('span',{text:fmt(r)}),el('i',{style:'width:'+Math.max(2,Math.round(260*r.n/mx))+'px'}),el('b',{text:String(r.n)})])));m.appendChild(w);};
  bars('Sürümler (son 7 gün)',o.vers,(r)=>(r.plat==='ios'?'iOS ':r.plat==='android'?'Android ':'Web ')+(r.k||'?'));bars('Üyelik (son 7 gün)',o.tiers,(r)=>['Ücretsiz','Premium','Premium+','Diamond'][r.k]||'?');bars('Dil (son 7 gün)',o.langs,(r)=>LN[r.k]||r.k||'?');bars('Bölge (son 7 gün)',o.regs,(r)=>r.k||'?');},
 async errors(q){const o=await api('errors',q||'days=7');const m=$('#main');m.textContent='';
  const s=sel2([['1','Bugün'],['7','Son 7 gün'],['14','Son 14 gün'],['30','Son 30 gün']],(new URLSearchParams(q||'days=7')).get('days')||'7');s.onchange=()=>V.errors('days='+s.value);m.appendChild(el('div',{class:'row'},['Dönem: ',s]));
  const D=o.daily,lastD=D[D.length-1]||{};m.appendChild(el('div',{class:'cards'},[card('Bugün hata',lastD.n||0),card('Bugün etkilenen cihaz',lastD.devs||0,lastD.dau?'aktiflerin %'+(Math.round(1000*(lastD.devs||0)/lastD.dau)/10):''),card('Farklı hata',o.rows.length)]));
  if(D.length>1){const c=el('div',{class:'charts'});m.appendChild(c);c.appendChild(chart('Hatadan etkilenen cihaz',D.map((r)=>r.day),[{name:'Cihaz',color:'#ff7b80',vals:D.map((r)=>r.devs)}]));}
  if(!o.rows.length){m.appendChild(el('p',{class:'ok',text:'Bu dönemde kayıtlı hata yok.'}));return;}
  m.appendChild(table([['Cihaz',(r)=>r.devs],['Sayı',(r)=>r.n],['Hata',(r)=>el('a',{text:(r.msg||'').slice(0,90),on:()=>V.error('sig='+r.sig)})],['Yer',(r)=>(r.file||'')+':'+r.line],['Sürüm',(r)=>r.v],['Platform',(r)=>r.plat],['Son',(r)=>dt(r.last)]],o.rows));},
 async error(q){const o=await api('error',q);const m=$('#main');m.textContent='';m.appendChild(el('a',{text:'← Hatalar',on:()=>V.errors()}));const f=o.rows[0]||{};
  m.appendChild(el('div',{class:'sec'},[el('h3',{text:f.msg||''}),el('pre',{class:'st2',text:'Dosya: '+(f.file||'')+':'+f.line+'\\nYığın: '+(f.stack||'')+'\\nEkran: '+(f.scr||'')+'\\nMotor: '+(f.eng||'')})]));
  m.appendChild(table([['Gün',(r)=>r.day],['Sayı',(r)=>r.n],['Cihaz',(r)=>r.devs],['Sürüm',(r)=>r.v],['Platform',(r)=>r.plat],['Ekran',(r)=>r.scr],['Motor',(r)=>r.eng],['Yığın',(r)=>r.stack]],o.rows));},
 async purchases(q){const o=await api('purchases',q||'days=30');const m=$('#main');m.textContent='';
  const s=sel2([['7','Son 7 gün'],['30','Son 30 gün'],['90','Son 90 gün'],['180','Son 180 gün']],(new URLSearchParams(q||'days=30')).get('days')||'30');s.onchange=()=>V.purchases('days='+s.value);m.appendChild(el('div',{class:'row'},['Dönem: ',s]));
  if(!o.rcOn)m.appendChild(el('div',{class:'warnbox',text:'RevenueCat bağlantısı kapalı. Açmak için: Coolify’da DUEL_RC_AUTH adında en az 16 karakterlik gizli bir değer ekle ve yeniden başlat; sonra RevenueCat › Project settings › Integrations › Webhooks’ta adres olarak https://duel.bagce.dev/v1/rc, Authorization header olarak aynı değeri gir.'}));
  else if(!o.total)m.appendChild(el('div',{class:'warnbox',text:'Bağlantı açık ama RevenueCat’ten henüz kayıt gelmedi. RevenueCat › Webhooks’ta “Send test event” ile deneyebilirsin.'}));
  const D=o.daily,sum=D.reduce((a,r)=>a+r.usd,0),n=D.reduce((a,r)=>a+r.n,0);
  m.appendChild(el('div',{class:'cards'},[card('Satın alma',n,'RevenueCat'),card('Ciro (USD, tahmini)',Math.round(sum*100)/100),card('İade',o.refunds.filter((r)=>r.type!=='REFUND_REVERSED').length),card('Uygulamanın bildirdiği',o.reported,'1.0.41 ve sonrası'),card('Eşleşmeyen',o.sus.length,'şüpheli')]));
  if(D.length>1){const c=el('div',{class:'charts'});m.appendChild(c);c.appendChild(chart('Günlük satın alma',D.map((r)=>r.day),[{name:'Android',color:'#5ee0a0',vals:D.map((r)=>r.a)},{name:'iOS',color:'#6ea8ff',vals:D.map((r)=>r.i)}]));c.appendChild(chart('Günlük ciro (USD)',D.map((r)=>r.day),[{name:'USD',color:'#ffcf3f',vals:D.map((r)=>r.usd)}]));}
  m.appendChild(el('h2',{text:'Ürünler'}));m.appendChild(table([['Ürün',(r)=>r.sku],['Mağaza',(r)=>r.store],['Adet',(r)=>r.n],['USD',(r)=>r.usd]],o.bySku));
  m.appendChild(el('h2',{text:'Eşleşmeyen satın almalar (şüpheli)'}));m.appendChild(el('p',{class:'muted',text:'Uygulama “satın alındı” dedi ama 3 saat içinde RevenueCat’ten aynı işlem gelmedi. Değiştirilmiş (crack’li) uygulamalar ve sahte satın almalar burada görünür. Yalnız RevenueCat bağlantısı açıksa anlamlıdır. Kod: cihazın rastgele kodunun ilk 8 harfi.'}));
  m.appendChild(table([['Cihaz',(r)=>r.did],['Adet',(r)=>r.n],['Ürünler',(r)=>r.skus],['Son',(r)=>dt(r.t)]],o.susDev));m.appendChild(table([['Zaman',(r)=>dt(r.t)],['Ürün',(r)=>r.sku],['Platform',(r)=>r.plat],['Sürüm',(r)=>r.v],['Cihaz',(r)=>r.did],['İşlem',(r)=>r.tx],['',(r)=>r.rec?'kurtarılan':'']],o.sus));
  m.appendChild(el('h2',{text:'İadeler ve iptaller'}));m.appendChild(table([['Zaman',(r)=>dt(r.t)],['Tür',(r)=>r.type],['Ürün',(r)=>r.sku],['Mağaza',(r)=>r.store],['USD',(r)=>r.usd],['Ülke',(r)=>r.country]],o.refunds));
  m.appendChild(el('h2',{text:'Son kayıtlar'}));m.appendChild(table([['Zaman',(r)=>dt(r.t)],['Tür',(r)=>r.type],['Ürün',(r)=>r.sku],['Mağaza',(r)=>r.store],['Ortam',(r)=>r.env],['Fiyat',(r)=>r.price!=null?r.price+' '+r.cur:''],['USD',(r)=>r.usd],['Ülke',(r)=>r.country]],o.recent));},
});
`;
