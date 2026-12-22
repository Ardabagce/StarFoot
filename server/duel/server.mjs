// StarFoot "Teke Tek" sunucusu (eşzamansız online maç + haftalık 20 kişilik ligler).
// Bağımlılık yok: Node 22+ (node:http, node:sqlite, node:crypto). Veri: DATA_DIR/duel.db (kalıcı birim).
// Ligler: 0 Amatör, 1 Profesyonel, 2 Yıldız, 3 Efsane; her lig 20 kişilik gruplara bölünür.
// Hafta: Pazartesi 00:00 (Türkiye saati). Hafta sonunda her grupta ilk 3 bir üst lige çıkar, son 3 bir alta düşer
// (Amatörden aşağı, Efsaneden yukarı yok). Ödül: gerçek oyuncular arasındaki sıraya göre ilk 3 (birinci 50-80-110-140,
// ikinci yarısı, üçüncü onun yarısı); grupta en az 10 gerçek aktif oyuncu (≥3 maç) olmalı, ödül alan haftada en az 10 maç oynamış olmalı.
// Maç (biçim 2): 10 bölüm = 5 şut (0-100) + 5 mini oyun (başarılı 80, yarım 40, başarısız 0). Rakip, aynı ligdeki gerçek
// bir oyuncunun kayıtlı oyunudur; gerçek rakip yoksa oyuncunun kendi seviyesine göre ayarlanan bot (kazanma oranı ~%20-25).
// Teke Tek kaydı tek karaktere bağlıdır (cid); karakter değişikliği 7 günde bir, hafta puanını sıfırlar, lig gücüne göre yeniden yerleşir.
// Botlar: gerçek oyuncu arttıkça kendiliğinden azalır (BOT_OFF); DUEL_BOTS=0 ile tamamen kapanır (uygulama güncellemesi gerekmez).
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const PORT = +(process.env.PORT || 8080);
const DATA = process.env.DATA_DIR || './data';
fs.mkdirSync(DATA, { recursive: true });
const db = new DatabaseSync(path.join(DATA, 'duel.db'));
db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=3000;
CREATE TABLE IF NOT EXISTS players (id TEXT PRIMARY KEY, sk TEXT NOT NULL, nm TEXT, ovr INT, pos TEXT, c1 TEXT, c2 TEXT, tier INT DEFAULT 0, grp INT, mmr INT DEFAULT 1000, created INT, last INT);
CREATE TABLE IF NOT EXISTS runs (id INTEGER PRIMARY KEY AUTOINCREMENT, pid TEXT, week TEXT, seed INT, tier INT, ovr INT, rounds TEXT, total INT, created INT, bot INT DEFAULT 0);
CREATE TABLE IF NOT EXISTS matches (id TEXT PRIMARY KEY, week TEXT, day TEXT, pid TEXT, opp_pid TEXT, opp_run INT, seed INT, tier INT, status TEXT, my_run INT, my_total INT, opp_total INT, res TEXT, created INT, finished INT, seen INT DEFAULT 0);
CREATE TABLE IF NOT EXISTS standings (week TEXT, pid TEXT, tier INT, grp INT, pts INT DEFAULT 0, w INT DEFAULT 0, d INT DEFAULT 0, l INT DEFAULT 0, played INT DEFAULT 0, sf INT DEFAULT 0, PRIMARY KEY (week, pid));
CREATE TABLE IF NOT EXISTS rewards (week TEXT, pid TEXT, tier INT, amount INT, moved INT, claimed INT DEFAULT 0, PRIMARY KEY (week, pid));
CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT);
CREATE INDEX IF NOT EXISTS runs_pick ON runs (week, tier, pid);
CREATE INDEX IF NOT EXISTS m_pid ON matches (pid, day);
CREATE INDEX IF NOT EXISTS m_opp ON matches (opp_pid, seen);`);
// sonradan eklenen sütun: oyuncunun milli takımı (bayrak için, 3 harfli kod)
const addCol = (t, c, d) => { if (!db.prepare(`PRAGMA table_info(${t})`).all().some((x) => x.name === c)) db.exec(`ALTER TABLE ${t} ADD COLUMN ${c} ${d}`); };
addCol('players', 'nat', 'TEXT');
// karakter bağlama: cid (kariyer kimliği), cid_at (son değişiklik), since (kart istatistiklerinin başladığı an)
addCol('players', 'cid', 'TEXT'); addCol('players', 'cid_at', 'INT DEFAULT 0'); addCol('players', 'since', 'INT DEFAULT 0');
// maç biçimi: 1 = eski 5 şut, 2 = 10 bölüm
addCol('runs', 'fmt', 'INT DEFAULT 1'); addCol('matches', 'fmt', 'INT DEFAULT 1'); addCol('rewards', 'place', 'INT DEFAULT 0');
// maç ilerlemesi: her bölümden sonra istemci gönderir; yarım kalan maç bu puanla biter
addCol('matches', 'prog', 'TEXT');
db.exec('CREATE INDEX IF NOT EXISTS st_grp ON standings (week, tier, grp)');
// Ligleri ve geçmişi sıfırlama: Coolify'da DUEL_RESET yeni bir değere ayarlanıp yeniden başlatılınca bir kez çalışır
// (aynı değerle tekrar başlatmak bir şey silmez; yeniden sıfırlamak için değeri değiştir).
{
  const want = String(process.env.DUEL_RESET || '').trim();
  const r0 = db.prepare("SELECT v FROM meta WHERE k='reset'").get();
  if (want && (!r0 || r0.v !== want)) {
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec('DELETE FROM players; DELETE FROM runs; DELETE FROM matches; DELETE FROM standings; DELETE FROM rewards;');
      db.prepare("INSERT INTO meta (k,v) VALUES ('reset',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").run(want);
      db.exec('COMMIT');
      console.log('teke tek: ligler ve geçmiş sıfırlandı (DUEL_RESET=' + want + ')');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
  }
}
const cleanNat = (x) => { const v = String(x || '').toUpperCase(); return /^[A-Z]{3}$/.test(v) ? v : null; };
const BOT_NAT = ['TUR', 'TUR', 'TUR', 'BRA', 'ARG', 'FRA', 'ESP', 'GER', 'ENG', 'ITA', 'POR', 'NED', 'BEL', 'CRO', 'USA', 'MEX', 'JPN', 'KSA', 'MAR', 'SEN', 'NGA', 'URU', 'COL', 'POL', 'DEN', 'SUI'];

const GROUP = 20, UP = 3, DOWN = 3, MAX_DAY = 10, FMT = 2;
// bölüm türleri (istemcideki sırayla aynı): şutlar ve mini oyunlar
const KINDS = ['shot', 'dribble', 'shot', 'header', 'shot', 'onetwo', 'shot', 'tackle', 'sprint', 'shot'];
const ROUNDS = KINDS.length;
const MINI = { success: 80, partial: 40 };
const SWITCH_MS = 7 * 864e5;
const BOTS_ON = process.env.DUEL_BOTS !== '0';
const BOT_OFF = +(process.env.DUEL_BOT_OFF || 200); // bir ligde haftalık gerçek oyuncu bu sayıya ulaşınca yeni bot eklenmez
const REWARD = [[50, 80, 110, 140], [25, 40, 55, 70], [13, 20, 28, 35]]; // [sıra][lig]
const REWARD_MIN_REAL = 10, REWARD_MIN_PLAYED = 10, ACTIVE_MIN = 3;
const TIERS = ['Amatör', 'Profesyonel', 'Yıldız', 'Efsane'];
const COST = [0, 0, 0, 1, 1, 1, 2, 3, 4, 5]; // istemci bu tabloya göre token alır (4. ve 5. maç reklamla da olur); sunucu günlük sınırı uygular
const AD_OK = [3, 4]; // reklamla oynanabilen maçlar (0'dan sayılır)

// ---------- zaman (Türkiye: UTC+3, yaz saati yok) ----------
const TR = 3 * 3600e3;
const dayOf = (t = Date.now()) => new Date(t + TR).toISOString().slice(0, 10);
function weekOf(t = Date.now()) {
  const d = new Date(t + TR); const wd = (d.getUTCDay() + 6) % 7; // Pazartesi 0
  const mon = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - wd));
  return mon.toISOString().slice(0, 10);
}
const weekEnd = (w) => Date.parse(w + 'T00:00:00Z') + 7 * 864e5 - TR;
const prevWeek = (w) => new Date(Date.parse(w + 'T00:00:00Z') - 7 * 864e5).toISOString().slice(0, 10);

// ---------- yardımcılar ----------
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const tierOf = (ovr) => (ovr >= 80 ? 3 : ovr >= 60 ? 2 : ovr >= 40 ? 1 : 0);
const clampI = (v, a, b) => Math.max(a, Math.min(b, Math.round(Number(v) || 0)));
const cleanName = (s) => String(s || '').replace(/[<>"'`\\/{}[\]]/g, '').replace(/\s+/g, ' ').trim().slice(0, 18) || 'Oyuncu';
const cleanCid = (s) => (/^[a-z0-9-]{8,40}$/i.test(String(s || '')) ? String(s) : null);
const cleanColor = (s) => (/^#[0-9a-f]{6}$/i.test(String(s || '')) ? String(s) : '#1f6feb');
const get = (sql, ...a) => db.prepare(sql).get(...a);
const all = (sql, ...a) => db.prepare(sql).all(...a);
const run = (sql, ...a) => db.prepare(sql).run(...a);
const meta = (k, v) => { if (v === undefined) { const r = get('SELECT v FROM meta WHERE k=?', k); return r ? r.v : null; } run('INSERT INTO meta (k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v', k, String(v)); };
function tx(fn) { db.exec('BEGIN IMMEDIATE'); try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } }

// ---------- gruplar ----------
function groupCounts(week, tier) {
  return all('SELECT grp, COUNT(*) n FROM standings WHERE week=? AND tier=? GROUP BY grp', week, tier);
}
// oyuncuyu bu haftanın bir grubuna yerleştirir (boş yeri olan en küçük numaralı grup, yoksa yeni grup)
function ensureGroup(p, week) {
  const s = get('SELECT * FROM standings WHERE week=? AND pid=?', week, p.id);
  if (s) return s;
  const counts = groupCounts(week, p.tier);
  let g = counts.filter((c) => c.n < GROUP).sort((a, b) => a.grp - b.grp)[0];
  let grp = g ? g.grp : null;
  if (grp == null && !isBot(p.id)) {
    // gruplar dolu: botu olan bir gruptan bir bot yer açar (gerçek oyuncular yayılmasın)
    const b = get("SELECT s.grp, s.pid FROM standings s WHERE s.week=? AND s.tier=? AND s.pid LIKE 'bot-%' ORDER BY s.played ASC LIMIT 1", week, p.tier);
    if (b) { run('DELETE FROM standings WHERE week=? AND pid=?', week, b.pid); grp = b.grp; }
  }
  if (grp == null) grp = counts.length ? Math.max(...counts.map((c) => c.grp)) + 1 : 1;
  run('INSERT INTO standings (week,pid,tier,grp) VALUES (?,?,?,?)', week, p.id, p.tier, grp);
  run('UPDATE players SET grp=? WHERE id=?', grp, p.id);
  if (!isBot(p.id)) fillBots(week, p.tier, grp);
  return get('SELECT * FROM standings WHERE week=? AND pid=?', week, p.id);
}
// ---------- hazır oyuncular (bot) ----------
// Lig yeni açıldığında tablo boş görünmesin, tek başına oynayan da rakip ve sıralama bulsun diye her grup
// FILL kişiye kadar botla dolar. Botlar gün içinde maç oynar (puanları sunucuda, güçlerine göre), kayıtlı oyunları rakip havuzundadır.
const FILL = 14;
const isBot = (id) => String(id).startsWith('bot-');
const BN = ['Deniz', 'Mert', 'Kaan', 'Emir', 'Arda', 'Can', 'Efe', 'Yusuf', 'Ali', 'Baran', 'Lucas', 'Mateo', 'Noah', 'Leo', 'Rafael', 'Diego', 'Hugo', 'Luca', 'Yuki', 'Omar', 'Karim', 'Tiago', 'Jonas', 'Elias', 'Theo', 'Malik', 'Ivan', 'Pablo', 'Enzo', 'Kerem'];
const BS = 'ABCDEFGHIKLMNOPRSTUVYZ';
function fillBots(week, tier, grp) {
  if (!BOTS_ON) return;
  if (get("SELECT COUNT(*) n FROM standings WHERE week=? AND tier=? AND pid NOT LIKE 'bot-%'", week, tier).n >= BOT_OFF) return;
  const n = get('SELECT COUNT(*) n FROM standings WHERE week=? AND tier=? AND grp=?', week, tier, grp).n;
  const lo = [20, 40, 60, 80][tier], hi = [39, 59, 79, 95][tier];
  for (let i = n; i < FILL; i++) {
    const id = 'bot-' + crypto.randomBytes(8).toString('hex');
    const nm = BN[crypto.randomInt(BN.length)] + ' ' + BS[crypto.randomInt(BS.length)] + '.';
    const ovr = lo + crypto.randomInt(hi - lo + 1);
    const pal = [['#c0392b', '#ffffff'], ['#1f6feb', '#ffffff'], ['#27ae60', '#ffffff'], ['#f1c40f', '#1d2433'], ['#8e44ad', '#ffffff'], ['#111827', '#f4f4f4'], ['#e67e22', '#ffffff']][crypto.randomInt(7)];
    run('INSERT INTO players (id,sk,nm,ovr,pos,c1,c2,tier,created,last,nat) VALUES (?,?,?,?,?,?,?,?,?,?,?)', id, sha(crypto.randomBytes(16).toString('hex')), nm, ovr, 'FW', pal[0], pal[1], tier, Date.now(), Date.now(), BOT_NAT[crypto.randomInt(BOT_NAT.length)]);
    run('INSERT INTO standings (week,pid,tier,grp) VALUES (?,?,?,?)', week, id, tier, grp);
    run('UPDATE players SET grp=? WHERE id=?', grp, id);
  }
}
// botların bu haftaki maçları: her bot günde 1-3 maç hızında; çağrıldıkça eksik maçlar tamamlanır
function botTick(week, tier, grp) {
  const bots = all("SELECT s.*, p.ovr FROM standings s JOIN players p ON p.id=s.pid WHERE s.week=? AND s.tier=? AND s.grp=? AND s.pid LIKE 'bot-%'", week, tier, grp);
  if (!bots.length) return;
  const days = Math.min(7, (Date.now() - (weekEnd(week) - 7 * 864e5)) / 864e5);
  for (const b of bots) {
    const rate = 1 + (parseInt(b.pid.slice(4, 6), 16) % 3); // 1-3 maç/gün
    const want = Math.min(Math.floor(days * rate), 10 * 7);
    for (let k = b.played; k < want; k++) {
      const seed = crypto.randomInt(1, 2 ** 31 - 1), me = botRun(seed, tier, b.ovr), op = botRun(seed ^ 0x9e3779b9, tier, [20, 40, 60, 80][tier] + 10 + crypto.randomInt(10));
      const res = me.total > op.total ? 'W' : me.total < op.total ? 'L' : 'D', pts = res === 'W' ? 3 : res === 'D' ? 1 : 0;
      run('UPDATE standings SET pts=pts+?, w=w+?, d=d+?, l=l+?, played=played+1, sf=sf+? WHERE week=? AND pid=?', pts, +(res === 'W'), +(res === 'D'), +(res === 'L'), me.total, week, b.pid);
      if (k === want - 1) run('INSERT INTO runs (pid,week,seed,tier,ovr,rounds,total,created,bot,fmt) VALUES (?,?,?,?,?,?,?,?,2,?)', b.pid, week, seed, tier, b.ovr, JSON.stringify(me.rounds), me.total, Date.now(), FMT);
    }
  }
}
// hafta bittiyse bir kez: sıralama, lig atlama/düşme, ödüller. Yeni haftada gruplar oyuncu geldikçe yeniden dolar.
function rollover() {
  const cur = weekOf();
  const done = meta('week');
  if (done === cur) return;
  tx(() => {
    if (meta('week') === cur) return;
    const last = done || prevWeek(cur);
    // geçen haftadan yarım kalan maçlar sıralamadan önce o ana kadarki puanla biter
    for (const m of all("SELECT * FROM matches WHERE week=? AND status='open' AND fmt=?", last, FMT)) { const pl = get('SELECT * FROM players WHERE id=?', m.pid); if (pl) settle(m, pl, cleanRounds(parseProg(m.prog))); }
    const groups = all('SELECT tier, grp FROM standings WHERE week=? GROUP BY tier, grp', last);
    for (const { tier, grp } of groups) {
      const rows = all('SELECT * FROM standings WHERE week=? AND tier=? AND grp=? ORDER BY pts DESC, played ASC, sf DESC', last, tier, grp);
      const active = rows.filter((r) => r.played > 0);
      active.forEach((r, i) => {
        let moved = 0;
        if (active.length >= 4) {
          if (i < UP && tier < 3) moved = 1;
          else if (i >= active.length - DOWN && tier > 0) moved = -1;
        }
        // gücü liginin üstünde kalan oyuncu (ör. zayıf karakterle başlayıp güçlenen) en az gücünün ligine çıkar
        const pl = get('SELECT ovr FROM players WHERE id=?', r.pid);
        const nt = Math.min(3, Math.max(tier + moved, isBot(r.pid) || !pl ? 0 : tierOf(pl.ovr)));
        if (nt !== tier) { run('UPDATE players SET tier=? WHERE id=?', nt, r.pid); moved = nt - tier; }
        run('INSERT OR IGNORE INTO rewards (week,pid,tier,amount,moved) VALUES (?,?,?,?,?)', last, r.pid, tier, 0, moved);
      });
      // token ödülü: yalnız gerçek oyuncular arasındaki sıra; grupta yeterli gerçek rekabet yoksa ödül yok
      const real = active.filter((r) => !isBot(r.pid));
      if (real.filter((r) => r.played >= ACTIVE_MIN).length >= REWARD_MIN_REAL) {
        real.slice(0, 3).forEach((r, i) => { if (r.played >= REWARD_MIN_PLAYED) run('UPDATE rewards SET amount=?, place=? WHERE week=? AND pid=?', REWARD[i][tier], i + 1, last, r.pid); });
      }
    }
    meta('week', cur);
  });
}

// ---------- rakip seçimi ----------
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// bot oyunu: her bölümün türüne göre başarı ihtimali (şutlarda pozisyonun zorluğu dahil), g güç çarpanı
const SHOT_P = [0.6, 0.5, 0.35, 0.65, 0.75]; // açık alan, savunma arası, serbest vuruş, yakın mesafe, penaltı
const MINI_P = { dribble: 0.55, header: 0.5, onetwo: 0.6, tackle: 0.5, sprint: 0.55 };
function botRoundsP(g) {
  let si = 0;
  return KINDS.map((k) => Math.max(0.03, Math.min(0.97, (k === 'shot' ? SHOT_P[si++] : MINI_P[k]) * g)));
}
// beklenen toplam (gol ortalama ~66 puan; mini oyunda başarılı 80, başarısızın yarısı "yarım" 40)
function botExpect(g) { return botRoundsP(g).reduce((a, p, i) => a + (KINDS[i] === 'shot' ? p * 66 + (1 - p) * 0.25 * 5 : p * 80 + (1 - p) * 0.5 * 40), 0); }
function botRun(seed, tier, ovr, target) {
  const r = mulberry(seed ^ 0x5bd1e995);
  // hedef toplam verilmişse güç çarpanını ona göre bul; yoksa lige göre sabit
  let g = [0.8, 0.88, 0.95, 1.02][tier] || 0.9;
  if (target != null) { let lo = 0.05, hi = 2.2; for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; if (botExpect(mid) < target) lo = mid; else hi = mid; } g = (lo + hi) / 2; }
  const ps = botRoundsP(g);
  const once = () => {
    const rounds = KINDS.map((k, i) => {
      const ok = r() < ps[i];
      if (k === 'shot') return ok ? { o: 'goal', s: 52 + Math.round(r() * 28) } : r() < 0.25 ? { o: 'post', s: 5 } : { o: 'saved', s: 0 };
      return ok ? { o: 'success', s: MINI.success } : r() < 0.5 ? { o: 'partial', s: MINI.partial } : { o: 'fail', s: 0 };
    });
    return { rounds, total: rounds.reduce((a, x) => a + x.s, 0) };
  };
  if (target == null) return once();
  // hedefe yakın bir oyun seç (bot sürpriz yapmasın: kazanma oranı oyuncunun kendi tutarlılığına bağlı kalsın)
  let best = once();
  for (let i = 0; i < 60 && Math.abs(best.total - target) > 12; i++) { const c = once(); if (Math.abs(c.total - target) < Math.abs(best.total - target)) best = c; }
  return best;
}
// oyuncuya göre ayarlanan bot hedefi: oyuncunun son 20 maçındaki puanlarının ~%22'lik dilimi (bot bu puanı geçerse
// kazanır, yani yaklaşık 4-5 maçta 1); botlara karşı gerçekleşen oran %22'den saparsa hedef kendini düzeltir.
function botTarget(p) {
  const last = all("SELECT my_total, res, opp_pid FROM matches WHERE pid=? AND status='done' AND fmt=? ORDER BY finished DESC LIMIT 20", p.id, FMT);
  if (last.length < 3) return 300;
  const tot = last.map((m) => m.my_total).sort((a, b) => a - b);
  const x = 0.2 * (tot.length - 1), q = tot[Math.floor(x)] + (tot[Math.ceil(x)] - tot[Math.floor(x)]) * (x - Math.floor(x));
  const vb = last.filter((m) => /^bot[-:]/.test(String(m.opp_pid)));
  const rate = vb.length >= 6 ? vb.filter((m) => m.res === 'L').length / vb.length : 0.22; // botun kazandığı oran
  return Math.max(100, q * (1 + 0.8 * (0.21 - rate)));
}
const BOT_NAMES = ['Deniz K.', 'Mert A.', 'Kaan S.', 'Emir T.', 'Arda Y.', 'Can B.', 'Efe Ç.', 'Yusuf D.', 'Ali R.', 'Baran O.'];
function pickOpponent(p, st, week, day) {
  const faced = new Set(all('SELECT opp_pid FROM matches WHERE pid=? AND day=?', p.id, day).map((r) => r.opp_pid));
  const latest = (rows) => { const m = new Map(); for (const r of rows) if (!m.has(r.pid) || m.get(r.pid).id < r.id) m.set(r.pid, r); return [...m.values()]; };
  // 1) aynı grup, bu hafta; 2) aynı lig, bu ya da geçen hafta; gücü en yakın olan
  // önce gerçek oyuncular (aynı grup, sonra aynı lig), en son grup botları
  const tries = [
    () => all(`SELECT r.* FROM runs r JOIN standings s ON s.pid=r.pid AND s.week=? WHERE r.week=? AND s.tier=? AND s.grp=? AND r.pid<>? AND r.bot=0 AND r.fmt=?`, week, week, st.tier, st.grp, p.id, FMT),
    () => all(`SELECT * FROM runs WHERE week IN (?,?) AND tier=? AND pid<>? AND bot=0 AND fmt=? ORDER BY id DESC LIMIT 400`, week, prevWeek(week), st.tier, p.id, FMT),
    () => (BOTS_ON ? all(`SELECT r.* FROM runs r JOIN standings s ON s.pid=r.pid AND s.week=? WHERE r.week=? AND s.tier=? AND s.grp=? AND r.bot=2 AND r.fmt=?`, week, week, st.tier, st.grp, FMT) : []),
  ];
  for (const f of tries) {
    const c = latest(f()).filter((r) => !faced.has(r.pid));
    if (c.length) {
      c.sort((a, b) => Math.abs(a.ovr - p.ovr) - Math.abs(b.ovr - p.ovr));
      const top = c.slice(0, 3);
      return top[Math.floor(Math.random() * top.length)];
    }
  }
  return null;
}

// ---------- uç noktalar ----------
const handlers = {
  // kimlik + oyuncu kartı; ilk girişte lig gücüne göre belirlenir
  hello(b) {
    if (!/^[a-z0-9-]{16,64}$/i.test(String(b.id || '')) || String(b.sk || '').length < 16) return [400, { err: 'bad_id' }];
    const ovr = clampI(b.ovr, 1, 99), now = Date.now();
    let p = get('SELECT * FROM players WHERE id=?', b.id);
    if (p && p.sk !== sha(b.sk)) return [403, { err: 'auth' }];
    const cid = cleanCid(b.cid);
    if (!p) {
      run('INSERT INTO players (id,sk,nm,ovr,pos,c1,c2,tier,created,last,nat,cid) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)', b.id, sha(b.sk), cleanName(b.nm), ovr, String(b.pos || 'FW').slice(0, 2), cleanColor(b.c1), cleanColor(b.c2), tierOf(ovr), now, now, cleanNat(b.nat), cid);
    } else if (cid && !p.cid) {
      // bağlamadan önceki kayıtlar: ilk açan karaktere bağlanır; yanlışsa ilk değişiklik hemen yapılabilir (cid_at=0)
      run('UPDATE players SET cid=? WHERE id=?', cid, b.id);
      p = get('SELECT * FROM players WHERE id=?', b.id);
    }
    if (p && p.cid && cid && p.cid !== cid) {
      // başka karakterle açıldı: ligdeki kayıt değişmez; istemci "kayıtlı karakterin" ekranını gösterir
      return [200, { wrongChar: true, bound: { nm: p.nm, ovr: p.ovr, tier: p.tier, tierName: TIERS[p.tier] }, canSwitch: now - (p.cid_at || 0) >= SWITCH_MS, nextSwitch: (p.cid_at || 0) + SWITCH_MS }];
    }
    if (p && (!p.cid || cid === p.cid)) {
      run('UPDATE players SET nm=?, ovr=?, pos=?, c1=?, c2=?, last=?, nat=COALESCE(?, nat) WHERE id=?', cleanName(b.nm), ovr, String(b.pos || 'FW').slice(0, 2), cleanColor(b.c1), cleanColor(b.c2), now, cleanNat(b.nat), b.id);
    }
    p = get('SELECT * FROM players WHERE id=?', b.id);
    tx(() => closeOpen(p, false));
    const week = weekOf(), st = ensureGroup(p, week);
    const today = get("SELECT COUNT(*) n FROM matches WHERE pid=? AND day=?", p.id, dayOf()).n;
    const rw = get('SELECT * FROM rewards WHERE pid=? AND claimed=0 AND (amount>0 OR moved<>0) ORDER BY week DESC LIMIT 1', p.id);
    const inbox = get('SELECT COUNT(*) n FROM matches WHERE opp_pid=? AND status=? AND seen=0', p.id, 'done').n;
    return [200, { fmt: FMT, kinds: KINDS, tier: st.tier, tierName: TIERS[st.tier], grp: st.grp, week, weekEnd: weekEnd(week), today, max: MAX_DAY, cost: COST[today] ?? null, costs: COST, ad: AD_OK.includes(today), prizes: REWARD, prizeRule: { real: REWARD_MIN_REAL, played: REWARD_MIN_PLAYED }, reward: rw ? { week: rw.week, amount: rw.amount, moved: rw.moved, tier: rw.tier, place: rw.place || 0 } : null, inbox }];
  },
  start(b, p) {
    if ((+b.v || 1) < FMT) return [426, { err: 'upgrade' }];
    if (p.cid && cleanCid(b.cid) !== p.cid) return [409, { err: 'wrong_char' }];
    const week = weekOf(), day = dayOf(), st = ensureGroup(p, week);
    tx(() => botTick(week, st.tier, st.grp));
    // yarım kalan maç: aynı maçı geri ver (ücret yeniden alınmasın)
    // hiç bölüm oynanmamış yeni bir maç (ör. bağlantı koptu, istek tekrarlandı): aynı maç, ücret yeniden alınmaz
    const open = get("SELECT * FROM matches WHERE pid=? AND status='open' AND fmt=? AND created>? AND (prog IS NULL OR prog='[]') ORDER BY created DESC LIMIT 1", p.id, FMT, Date.now() - 2 * 60e3);
    if (open) return [200, Object.assign(matchView(open), { resumed: true })];
    // yarıda bırakılmış maçlar o ana kadarki puanla biter
    tx(() => closeOpen(p, true));
    const today = get('SELECT COUNT(*) n FROM matches WHERE pid=? AND day=?', p.id, day).n;
    if (today >= MAX_DAY) return [429, { err: 'daily_limit', max: MAX_DAY }];
    const seed = crypto.randomInt(1, 2 ** 31 - 1);
    let opp = pickOpponent(p, st, week, day), oppPid = opp ? opp.pid : null, oppRun = opp ? opp.id : null;
    if (!opp || opp.bot === 2) {
      // bot rakip: kayıtlı oyunu yerine oyuncunun seviyesine göre yeni oyun (grup botuysa adı ve tablodaki yeri aynı kalır)
      const b2 = botRun(seed, st.tier, p.ovr, botTarget(p));
      const botId = opp ? opp.pid : 'bot:' + BOT_NAMES[seed % BOT_NAMES.length];
      const r = run('INSERT INTO runs (pid,week,seed,tier,ovr,rounds,total,created,bot,fmt) VALUES (?,?,?,?,?,?,?,?,1,?)', botId, week, seed, st.tier, opp ? opp.ovr : clampI(p.ovr + (seed % 7) - 3, 1, 99), JSON.stringify(b2.rounds), b2.total, Date.now(), FMT);
      oppPid = botId; oppRun = Number(r.lastInsertRowid);
    }
    const id = crypto.randomUUID();
    // pozisyonları rakibin oynadığı tohumla aynı yap: iki taraf birebir aynı şutları oynar
    const or = get('SELECT * FROM runs WHERE id=?', oppRun);
    run("INSERT INTO matches (id,week,day,pid,opp_pid,opp_run,seed,tier,status,created,fmt) VALUES (?,?,?,?,?,?,?,?,'open',?,?)", id, week, day, p.id, oppPid, oppRun, or.seed, st.tier, Date.now(), FMT);
    return [200, Object.assign(matchView(get('SELECT * FROM matches WHERE id=?', id)), { n: today + 1, cost: COST[today], ad: AD_OK.includes(today) })];
  },
  finish(b, p) {
    const m = get('SELECT * FROM matches WHERE id=? AND pid=?', String(b.mid || ''), p.id);
    if (!m) return [404, { err: 'no_match' }];
    if (m.status === 'done') return [200, resultView(m)];
    if ((m.fmt || 1) !== FMT) { run("UPDATE matches SET status='void' WHERE id=?", m.id); return [404, { err: 'no_match' }]; }
    let clean = cleanRounds(b.rounds);
    // sunucudaki ilerleme daha uzunsa o esas alınır (telefonda son bölümler kaybolmuş olabilir)
    const pr = cleanRounds(parseProg(m.prog));
    if (played(pr) > played(clean)) clean = pr;
    // her pozisyon en az ~1,5 sn sürer: imkânsız hızdaki gönderimleri reddet
    if (Date.now() - m.created < 1500 * played(clean)) return [400, { err: 'too_fast' }];
    return tx(() => settle(m, p, clean));
  },
  // bölüm bitince ilerleme kaydı (maç yarıda kalırsa bu puanla biter)
  progress(b, p) {
    const m = get("SELECT * FROM matches WHERE id=? AND pid=? AND status='open'", String(b.mid || ''), p.id);
    if (!m || (m.fmt || 1) !== FMT) return [200, { ok: false }];
    const clean = cleanRounds(b.rounds), n = played(clean);
    if (Date.now() - m.created < 1500 * n) return [400, { err: 'too_fast' }];
    if (n < played(cleanRounds(parseProg(m.prog)))) return [200, { ok: true, kept: true }];
    run('UPDATE matches SET prog=? WHERE id=?', JSON.stringify(clean.slice(0, n)), m.id);
    return [200, { ok: true, n }];
  },
  league(b, p) {
    tx(() => closeOpen(p, false));
    const week = weekOf(), st = ensureGroup(p, week);
    tx(() => botTick(week, st.tier, st.grp));
    const rows = all(`SELECT s.*, pl.nm, pl.ovr, pl.c1, pl.nat FROM standings s JOIN players pl ON pl.id=s.pid WHERE s.week=? AND s.tier=? AND s.grp=? ORDER BY s.pts DESC, s.played ASC, s.sf DESC`, week, st.tier, st.grp);
    const realActive = rows.filter((r) => !isBot(r.pid) && r.played >= ACTIVE_MIN).length;
    return [200, { week, weekEnd: weekEnd(week), tier: st.tier, tierName: TIERS[st.tier], grp: st.grp, up: st.tier < 3 ? UP : 0, down: st.tier > 0 ? DOWN : 0,
      prizes: REWARD.map((x) => x[st.tier]), prizeOn: realActive >= REWARD_MIN_REAL, realActive, need: REWARD_MIN_REAL, minPlayed: REWARD_MIN_PLAYED,
      rows: rows.map((r) => ({ me: r.pid === p.id, real: !isBot(r.pid), nm: r.nm, ovr: r.ovr, c1: r.c1, nat: r.nat, pts: r.pts, w: r.w, d: r.d, l: r.l, played: r.played, sf: r.sf })) }];
  },
  inbox(b, p) {
    const rows = all("SELECT m.*, pl.nm, pl.ovr, pl.nat FROM matches m JOIN players pl ON pl.id=m.pid WHERE m.opp_pid=? AND m.status='done' AND m.seen=0 ORDER BY m.finished DESC LIMIT 20", p.id);
    run("UPDATE matches SET seen=1 WHERE opp_pid=? AND status='done' AND seen=0", p.id);
    // rakip açısından: senin kayıtlı oyunun (opp_total) karşısında onun skoru (my_total)
    return [200, { items: rows.map((r) => ({ nm: r.nm, ovr: r.ovr, nat: r.nat, mine: r.opp_total, theirs: r.my_total, res: r.res === 'W' ? 'L' : r.res === 'L' ? 'W' : 'D', t: r.finished })) }];
  },
  // oyuncu kartı: tüm zamanlar G-B-M, istatistikler, son 10 maç (kendi oynadıkların ve senin kaydınla oynananlar)
  me(b, p) {
    const week = weekOf(), st = ensureGroup(p, week);
    const since = p.since || 0;
    const tot = get("SELECT COUNT(*) n, SUM(res='W') w, SUM(res='D') d, SUM(res='L') l, AVG(my_total) avg, MAX(my_total) best FROM matches WHERE pid=? AND status='done' AND finished>? AND fmt=?", p.id, since, FMT);
    const def = get("SELECT SUM(res='L') w, SUM(res='D') d, SUM(res='W') l FROM matches WHERE opp_pid=? AND status='done' AND finished>?", p.id, since);
    // gol isabeti: yalnız şut bölümleri
    let goals = 0, shots = 0;
    for (const r of all('SELECT rounds FROM runs WHERE pid=? AND bot=0 AND fmt=? AND created>?', p.id, FMT, since)) {
      JSON.parse(r.rounds).forEach((x, i) => { if (KINDS[i] === 'shot') { shots++; if (x.o === 'goal') goals++; } });
    }
    const last = all(`SELECT m.*, COALESCE(op.nm, substr(m.opp_pid, 5)) onm, op.nat onat, r.ovr oovr FROM matches m LEFT JOIN players op ON op.id=m.opp_pid LEFT JOIN runs r ON r.id=m.opp_run
      WHERE m.pid=? AND m.status='done' AND m.finished>? AND m.fmt=? ORDER BY m.finished DESC LIMIT 10`, p.id, since, FMT);
    const wk = get('SELECT * FROM standings WHERE week=? AND pid=?', week, p.id);
    return [200, { nm: p.nm, ovr: p.ovr, pos: p.pos, c1: p.c1, c2: p.c2, nat: p.nat, tier: st.tier, tierName: TIERS[st.tier], grp: st.grp,
      w: tot.w || 0, d: tot.d || 0, l: tot.l || 0, played: tot.n || 0, avg: Math.round(tot.avg || 0), best: tot.best || 0,
      goals, shots, defW: def.w || 0, defD: def.d || 0, defL: def.l || 0, week: { pts: wk.pts, played: wk.played, w: wk.w, d: wk.d, l: wk.l },
      last: last.map((m) => ({ res: m.res, my: m.my_total, opp: m.opp_total, nm: m.onm, nat: m.onat, ovr: m.oovr, bot: String(m.opp_pid).startsWith('bot:'), t: m.finished })) }];
  },
  // karakter değişikliği: 7 günde bir; hafta puanı sıfırlanır, lig yeni karakterin gücüne göre belirlenir
  bind(b, p) {
    const cid = cleanCid(b.cid), now = Date.now();
    if (!cid) return [400, { err: 'bad_cid' }];
    if (p.cid === cid) return [200, { ok: true, same: true }];
    if (now - (p.cid_at || 0) < SWITCH_MS) return [429, { err: 'too_soon', nextSwitch: (p.cid_at || 0) + SWITCH_MS }];
    if (get("SELECT COUNT(*) n FROM matches WHERE pid=? AND status='open' AND created>?", p.id, now - 30 * 60e3).n) return [409, { err: 'open_match' }];
    const ovr = clampI(b.ovr, 1, 99), week = weekOf();
    return tx(() => {
      run('DELETE FROM standings WHERE week=? AND pid=?', week, p.id);
      run('UPDATE players SET cid=?, cid_at=?, since=?, nm=?, ovr=?, pos=?, c1=?, c2=?, nat=COALESCE(?, nat), tier=?, last=? WHERE id=?', cid, now, now, cleanName(b.nm), ovr, String(b.pos || 'FW').slice(0, 2), cleanColor(b.c1), cleanColor(b.c2), cleanNat(b.nat), tierOf(ovr), now, p.id);
      const np = get('SELECT * FROM players WHERE id=?', p.id), st = ensureGroup(np, week);
      return [200, { ok: true, tier: st.tier, tierName: TIERS[st.tier], grp: st.grp, nextSwitch: now + SWITCH_MS }];
    });
  },
  claim(b, p) {
    const rw = get('SELECT * FROM rewards WHERE pid=? AND week=? AND claimed=0', p.id, String(b.week || ''));
    if (!rw) return [200, { amount: 0 }];
    run('UPDATE rewards SET claimed=1 WHERE pid=? AND week=?', p.id, rw.week);
    return [200, { amount: rw.amount, moved: rw.moved, tier: rw.tier, place: rw.place || 0 }];
  },
};
function parseProg(x) { try { const v = JSON.parse(x || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
const played = (clean) => clean.filter((r) => r.o !== 'quit').length;
// istemcinin bölümleri: sınırlar ve puanlar sunucuda uygulanır; eksik bölümler 'quit' (0)
function cleanRounds(arr) {
  const rounds = Array.isArray(arr) ? arr.slice(0, ROUNDS) : [];
  while (rounds.length < ROUNDS) rounds.push({ o: 'quit', s: 0 });
  return rounds.map((r, i) => {
    const o = String(r && r.o || 'miss').slice(0, 10);
    let s = clampI(r && r.s, 0, 100);
    if (o === 'quit') s = 0;
    else if (KINDS[i] === 'shot') { if (o === 'goal') { if (s < 50) s = 50; } else s = (o === 'post' || o === 'bar') ? Math.min(s, 5) : 0; }
    else s = MINI[o] || 0; // mini oyun puanı sunucuda belirlenir
    return { o, s };
  });
}
// maçı sonuçlandırır (çağıran işlem/transaction içinde): kayıt, tablo, güç puanı
function settle(m, p, clean) {
  const total = clean.reduce((a, r) => a + r.s, 0);
  const opp = get('SELECT * FROM runs WHERE id=?', m.opp_run);
  const res = total > opp.total ? 'W' : total < opp.total ? 'L' : 'D';
  const st = ensureGroup(p, m.week);
  const r = run('INSERT INTO runs (pid,week,seed,tier,ovr,rounds,total,created,fmt) VALUES (?,?,?,?,?,?,?,?,?)', p.id, m.week, m.seed, st.tier, p.ovr, JSON.stringify(clean), total, Date.now(), m.fmt || 1);
  run("UPDATE matches SET status='done', my_run=?, my_total=?, opp_total=?, res=?, finished=? WHERE id=?", Number(r.lastInsertRowid), total, opp.total, res, Date.now(), m.id);
  const pts = res === 'W' ? 3 : res === 'D' ? 1 : 0;
  run(`UPDATE standings SET pts=pts+?, w=w+?, d=d+?, l=l+?, played=played+1, sf=sf+? WHERE week=? AND pid=?`, pts, +(res === 'W'), +(res === 'D'), +(res === 'L'), total, m.week, p.id);
  const k = 24, exp = 1 / (1 + 10 ** (((opp.ovr - p.ovr) * 8) / 400));
  run('UPDATE players SET mmr=mmr+? WHERE id=?', Math.round(k * ((res === 'W' ? 1 : res === 'D' ? 0.5 : 0) - exp)), p.id);
  return [200, resultView(get('SELECT * FROM matches WHERE id=?', m.id))];
}
// yarım kalan maçlar: STALE süresi geçince (ya da yeni maç başlatılınca) o ana kadarki puanla biter
const STALE = 10 * 60e3;
function closeOpen(p, all2) {
  const rows = all("SELECT * FROM matches WHERE pid=? AND status='open' AND fmt=?" + (all2 ? '' : ' AND created<?'), ...(all2 ? [p.id, FMT] : [p.id, FMT, Date.now() - STALE]));
  for (const m of rows) settle(m, p, cleanRounds(parseProg(m.prog)));
  return rows.length;
}
function matchView(m) {
  const r = get('SELECT * FROM runs WHERE id=?', m.opp_run);
  const bot = String(m.opp_pid).startsWith('bot:');
  const op = bot ? { nm: m.opp_pid.slice(4), ovr: r.ovr, c1: '#5b6b8c', c2: '#ffffff', bot: true } : (() => { const x = get('SELECT nm, ovr, c1, c2, nat FROM players WHERE id=?', m.opp_pid) || {}; return { nm: x.nm, ovr: r.ovr, c1: x.c1, c2: x.c2, nat: x.nat, bot: false }; })();
  return { mid: m.id, seed: m.seed, tier: m.tier, opp: op, oppRounds: JSON.parse(r.rounds), oppTotal: r.total };
}
function resultView(m) { return { mid: m.id, res: m.res, my: m.my_total, opp: m.opp_total }; }

// ---------- HTTP ----------
const hits = new Map(); // basit hız sınırı: IP başına dakikada 120 istek
function limited(ip) {
  const now = Date.now(), k = ip + ':' + Math.floor(now / 60e3);
  const n = (hits.get(k) || 0) + 1; hits.set(k, n);
  if (hits.size > 5000) for (const key of hits.keys()) if (!key.endsWith(':' + Math.floor(now / 60e3))) hits.delete(key);
  return n > 120;
}
const send = (res, code, obj) => {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'POST, GET, OPTIONS', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
};
const server = http.createServer((req, res) => {
  if (req.method === 'OPTIONS') return send(res, 204, {});
  const url = new URL(req.url, 'http://x');
  if (req.method === 'GET' && url.pathname === '/health') return send(res, 200, { ok: true, week: weekOf() });
  const m = /^\/v1\/(hello|start|finish|progress|league|inbox|claim|me|bind)$/.exec(url.pathname);
  if (req.method !== 'POST' || !m) return send(res, 404, { err: 'not_found' });
  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  if (limited(ip)) return send(res, 429, { err: 'rate' });
  let body = '';
  req.on('data', (c) => { body += c; if (body.length > 20000) req.destroy(); });
  req.on('end', () => {
    try {
      const b = JSON.parse(body || '{}');
      rollover();
      if (m[1] === 'hello') { const [c, o] = handlers.hello(b); return send(res, c, o); }
      const p = get('SELECT * FROM players WHERE id=?', String(b.id || ''));
      if (!p || p.sk !== sha(b.sk)) return send(res, 403, { err: 'auth' });
      const [c, o] = handlers[m[1]](b, p);
      send(res, c, o);
    } catch (e) {
      console.error(e);
      send(res, 500, { err: 'server' });
    }
  });
});
if (process.env.DUEL_NO_LISTEN !== '1') server.listen(PORT, () => console.log(`teke tek: ${PORT}, veri: ${DATA}`));
export { server, db, weekOf, dayOf, rollover, handlers, meta, botRun, botTarget, KINDS };
