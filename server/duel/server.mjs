// StarFoot "Teke Tek" sunucusu (eşzamansız online maç + haftalık 20 kişilik ligler).
// Bağımlılık yok: Node 22+ (node:http, node:sqlite, node:crypto). Veri: DATA_DIR/duel.db (kalıcı birim).
// Ligler: 0 Amatör, 1 Profesyonel, 2 Yıldız, 3 Efsane; her lig 20 kişilik gruplara bölünür.
// Hafta: Pazartesi 00:00 (Türkiye saati). Hafta sonunda her grupta ilk 3 bir üst lige çıkar, son 3 bir alta düşer
// (Amatörden aşağı, Efsaneden yukarı yok). Grubunda birinci olan (en az 3 maçla) ligine göre hediye token alır (2-4-8-10).
// Maç: aynı tohumla üretilen 5 pozisyon; her şut 0-100 puan. Rakip, aynı ligdeki gerçek bir oyuncunun kayıtlı oyunudur.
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
if (!db.prepare('PRAGMA table_info(players)').all().some((c) => c.name === 'nat')) db.exec('ALTER TABLE players ADD COLUMN nat TEXT');
const cleanNat = (x) => { const v = String(x || '').toUpperCase(); return /^[A-Z]{3}$/.test(v) ? v : null; };
const BOT_NAT = ['TUR', 'TUR', 'TUR', 'BRA', 'ARG', 'FRA', 'ESP', 'GER', 'ENG', 'ITA', 'POR', 'NED', 'BEL', 'CRO', 'USA', 'MEX', 'JPN', 'KSA', 'MAR', 'SEN', 'NGA', 'URU', 'COL', 'POL', 'DEN', 'SUI'];

const GROUP = 20, UP = 3, DOWN = 3, MAX_DAY = 10, ROUNDS = 5;
const REWARD = [2, 4, 8, 10];
const TIERS = ['Amatör', 'Profesyonel', 'Yıldız', 'Efsane'];
const COST = [1, 1, 1, 5, 10, 20, 30, 40, 50, 60]; // istemci bu tabloya göre token alır; sunucu günlük sınırı uygular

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
      if (k === want - 1) run('INSERT INTO runs (pid,week,seed,tier,ovr,rounds,total,created,bot) VALUES (?,?,?,?,?,?,?,?,2)', b.pid, week, seed, tier, b.ovr, JSON.stringify(me.rounds), me.total, Date.now());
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
    const groups = all('SELECT tier, grp FROM standings WHERE week=? GROUP BY tier, grp', last);
    for (const { tier, grp } of groups) {
      const rows = all('SELECT * FROM standings WHERE week=? AND tier=? AND grp=? ORDER BY pts DESC, sf DESC, played ASC', last, tier, grp);
      const active = rows.filter((r) => r.played > 0);
      active.forEach((r, i) => {
        let moved = 0;
        if (active.length >= 4) {
          if (i < UP && tier < 3) moved = 1;
          else if (i >= active.length - DOWN && tier > 0) moved = -1;
        }
        if (moved) run('UPDATE players SET tier=? WHERE id=?', tier + moved, r.pid);
        const amount = i === 0 && r.played >= 3 ? REWARD[tier] : 0;
        run('INSERT OR IGNORE INTO rewards (week,pid,tier,amount,moved) VALUES (?,?,?,?,?)', last, r.pid, tier, amount, moved);
      });
    }
    meta('week', cur);
  });
}

// ---------- rakip seçimi ----------
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// yapay rakip: gerçek rakip bulunamazsa (ör. lig yeni açıldığında); puanları güce göre
function botRun(seed, tier, ovr) {
  const r = mulberry(seed ^ 0x5bd1e995);
  const p = Math.min(0.92, 0.55 + ovr / 300 + tier * 0.03);
  const rounds = Array.from({ length: ROUNDS }, () => { if (r() > p) return { o: r() < 0.3 ? 'post' : 'saved', s: 0 }; return { o: 'goal', s: 50 + Math.round(r() * 22 + ovr / 10) }; });
  rounds.forEach((x) => { x.s = clampI(x.s, 0, 100); });
  return { rounds, total: rounds.reduce((a, x) => a + x.s, 0) };
}
const BOT_NAMES = ['Deniz K.', 'Mert A.', 'Kaan S.', 'Emir T.', 'Arda Y.', 'Can B.', 'Efe Ç.', 'Yusuf D.', 'Ali R.', 'Baran O.'];
function pickOpponent(p, st, week, day) {
  const faced = new Set(all('SELECT opp_pid FROM matches WHERE pid=? AND day=?', p.id, day).map((r) => r.opp_pid));
  const latest = (rows) => { const m = new Map(); for (const r of rows) if (!m.has(r.pid) || m.get(r.pid).id < r.id) m.set(r.pid, r); return [...m.values()]; };
  // 1) aynı grup, bu hafta; 2) aynı lig, bu ya da geçen hafta; gücü en yakın olan
  const tries = [
    () => all(`SELECT r.* FROM runs r JOIN standings s ON s.pid=r.pid AND s.week=? WHERE r.week=? AND s.tier=? AND s.grp=? AND r.pid<>? AND r.bot<>1`, week, week, st.tier, st.grp, p.id),
    () => all(`SELECT * FROM runs WHERE week IN (?,?) AND tier=? AND pid<>? AND bot<>1 ORDER BY id DESC LIMIT 400`, week, prevWeek(week), st.tier, p.id),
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
    if (!p) {
      run('INSERT INTO players (id,sk,nm,ovr,pos,c1,c2,tier,created,last,nat) VALUES (?,?,?,?,?,?,?,?,?,?,?)', b.id, sha(b.sk), cleanName(b.nm), ovr, String(b.pos || 'FW').slice(0, 2), cleanColor(b.c1), cleanColor(b.c2), tierOf(ovr), now, now, cleanNat(b.nat));
    } else {
      run('UPDATE players SET nm=?, ovr=?, pos=?, c1=?, c2=?, last=?, nat=COALESCE(?, nat) WHERE id=?', cleanName(b.nm), ovr, String(b.pos || 'FW').slice(0, 2), cleanColor(b.c1), cleanColor(b.c2), now, cleanNat(b.nat), b.id);
    }
    p = get('SELECT * FROM players WHERE id=?', b.id);
    const week = weekOf(), st = ensureGroup(p, week);
    const today = get("SELECT COUNT(*) n FROM matches WHERE pid=? AND day=?", p.id, dayOf()).n;
    const rw = get('SELECT * FROM rewards WHERE pid=? AND claimed=0 AND (amount>0 OR moved<>0) ORDER BY week DESC LIMIT 1', p.id);
    const inbox = get('SELECT COUNT(*) n FROM matches WHERE opp_pid=? AND status=? AND seen=0', p.id, 'done').n;
    return [200, { tier: st.tier, tierName: TIERS[st.tier], grp: st.grp, week, weekEnd: weekEnd(week), today, max: MAX_DAY, cost: COST[today] ?? null, costs: COST, reward: rw ? { week: rw.week, amount: rw.amount, moved: rw.moved, tier: rw.tier } : null, inbox }];
  },
  start(b, p) {
    const week = weekOf(), day = dayOf(), st = ensureGroup(p, week);
    tx(() => botTick(week, st.tier, st.grp));
    // yarım kalan maç: aynı maçı geri ver (ücret yeniden alınmasın)
    const open = get("SELECT * FROM matches WHERE pid=? AND status='open' AND created>? ORDER BY created DESC LIMIT 1", p.id, Date.now() - 30 * 60e3);
    if (open) return [200, Object.assign(matchView(open), { resumed: true })];
    const today = get('SELECT COUNT(*) n FROM matches WHERE pid=? AND day=?', p.id, day).n;
    if (today >= MAX_DAY) return [429, { err: 'daily_limit', max: MAX_DAY }];
    const seed = crypto.randomInt(1, 2 ** 31 - 1);
    let opp = pickOpponent(p, st, week, day), oppPid = opp ? opp.pid : null, oppRun = opp ? opp.id : null;
    if (!opp) {
      const b2 = botRun(seed, st.tier, p.ovr);
      const botId = 'bot:' + BOT_NAMES[seed % BOT_NAMES.length];
      const r = run('INSERT INTO runs (pid,week,seed,tier,ovr,rounds,total,created,bot) VALUES (?,?,?,?,?,?,?,?,1)', botId, week, seed, st.tier, clampI(p.ovr + (seed % 7) - 3, 1, 99), JSON.stringify(b2.rounds), b2.total, Date.now());
      oppPid = botId; oppRun = Number(r.lastInsertRowid);
    }
    const id = crypto.randomUUID();
    // pozisyonları rakibin oynadığı tohumla aynı yap: iki taraf birebir aynı şutları oynar
    const or = get('SELECT * FROM runs WHERE id=?', oppRun);
    run("INSERT INTO matches (id,week,day,pid,opp_pid,opp_run,seed,tier,status,created) VALUES (?,?,?,?,?,?,?,?,'open',?)", id, week, day, p.id, oppPid, oppRun, or.seed, st.tier, Date.now());
    return [200, Object.assign(matchView(get('SELECT * FROM matches WHERE id=?', id)), { n: today + 1, cost: COST[today] })];
  },
  finish(b, p) {
    const m = get('SELECT * FROM matches WHERE id=? AND pid=?', String(b.mid || ''), p.id);
    if (!m) return [404, { err: 'no_match' }];
    if (m.status === 'done') return [200, resultView(m)];
    const rounds = Array.isArray(b.rounds) ? b.rounds.slice(0, ROUNDS) : [];
    while (rounds.length < ROUNDS) rounds.push({ o: 'quit', s: 0 });
    const clean = [];
    for (const r of rounds) {
      const o = String(r && r.o || 'miss').slice(0, 10);
      let s = clampI(r && r.s, 0, 100);
      if (o === 'goal') { if (s < 50) s = 50; } else s = (o === 'post' || o === 'bar') ? Math.min(s, 5) : 0;
      clean.push({ o, s });
    }
    // her pozisyon en az ~1,5 sn sürer: imkânsız hızdaki gönderimleri reddet
    if (Date.now() - m.created < 1500 * clean.filter((r) => r.o !== 'quit').length) return [400, { err: 'too_fast' }];
    const total = clean.reduce((a, r) => a + r.s, 0);
    const opp = get('SELECT * FROM runs WHERE id=?', m.opp_run);
    const res = total > opp.total ? 'W' : total < opp.total ? 'L' : 'D';
    return tx(() => {
      const st = ensureGroup(p, m.week);
      const r = run('INSERT INTO runs (pid,week,seed,tier,ovr,rounds,total,created) VALUES (?,?,?,?,?,?,?,?)', p.id, m.week, m.seed, st.tier, p.ovr, JSON.stringify(clean), total, Date.now());
      run("UPDATE matches SET status='done', my_run=?, my_total=?, opp_total=?, res=?, finished=? WHERE id=?", Number(r.lastInsertRowid), total, opp.total, res, Date.now(), m.id);
      const pts = res === 'W' ? 3 : res === 'D' ? 1 : 0;
      run(`UPDATE standings SET pts=pts+?, w=w+?, d=d+?, l=l+?, played=played+1, sf=sf+? WHERE week=? AND pid=?`, pts, +(res === 'W'), +(res === 'D'), +(res === 'L'), total, m.week, p.id);
      const k = 24, exp = 1 / (1 + 10 ** (((opp.ovr - p.ovr) * 8) / 400));
      run('UPDATE players SET mmr=mmr+? WHERE id=?', Math.round(k * ((res === 'W' ? 1 : res === 'D' ? 0.5 : 0) - exp)), p.id);
      return [200, resultView(get('SELECT * FROM matches WHERE id=?', m.id))];
    });
  },
  league(b, p) {
    const week = weekOf(), st = ensureGroup(p, week);
    tx(() => botTick(week, st.tier, st.grp));
    const rows = all(`SELECT s.*, pl.nm, pl.ovr, pl.c1, pl.nat FROM standings s JOIN players pl ON pl.id=s.pid WHERE s.week=? AND s.tier=? AND s.grp=? ORDER BY s.pts DESC, s.sf DESC, s.played ASC`, week, st.tier, st.grp);
    return [200, { week, weekEnd: weekEnd(week), tier: st.tier, tierName: TIERS[st.tier], grp: st.grp, up: st.tier < 3 ? UP : 0, down: st.tier > 0 ? DOWN : 0,
      rows: rows.map((r) => ({ me: r.pid === p.id, nm: r.nm, ovr: r.ovr, c1: r.c1, nat: r.nat, pts: r.pts, w: r.w, d: r.d, l: r.l, played: r.played, sf: r.sf })) }];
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
    const tot = get("SELECT COUNT(*) n, SUM(res='W') w, SUM(res='D') d, SUM(res='L') l, AVG(my_total) avg, MAX(my_total) best FROM matches WHERE pid=? AND status='done'", p.id);
    const def = get("SELECT SUM(res='L') w, SUM(res='D') d, SUM(res='W') l FROM matches WHERE opp_pid=? AND status='done'", p.id);
    const goals = all("SELECT rounds FROM runs WHERE pid=? AND bot=0", p.id).reduce((a, r) => a + JSON.parse(r.rounds).filter((x) => x.o === 'goal').length, 0);
    const shots = get("SELECT COUNT(*) n FROM runs WHERE pid=? AND bot=0", p.id).n * ROUNDS;
    const last = all(`SELECT m.*, COALESCE(op.nm, substr(m.opp_pid, 5)) onm, op.nat onat, r.ovr oovr FROM matches m LEFT JOIN players op ON op.id=m.opp_pid LEFT JOIN runs r ON r.id=m.opp_run
      WHERE m.pid=? AND m.status='done' ORDER BY m.finished DESC LIMIT 10`, p.id);
    const wk = get('SELECT * FROM standings WHERE week=? AND pid=?', week, p.id);
    return [200, { nm: p.nm, ovr: p.ovr, pos: p.pos, c1: p.c1, c2: p.c2, nat: p.nat, tier: st.tier, tierName: TIERS[st.tier], grp: st.grp,
      w: tot.w || 0, d: tot.d || 0, l: tot.l || 0, played: tot.n || 0, avg: Math.round(tot.avg || 0), best: tot.best || 0,
      goals, shots, defW: def.w || 0, defD: def.d || 0, defL: def.l || 0, week: { pts: wk.pts, played: wk.played, w: wk.w, d: wk.d, l: wk.l },
      last: last.map((m) => ({ res: m.res, my: m.my_total, opp: m.opp_total, nm: m.onm, nat: m.onat, ovr: m.oovr, bot: String(m.opp_pid).startsWith('bot:'), t: m.finished })) }];
  },
  claim(b, p) {
    const rw = get('SELECT * FROM rewards WHERE pid=? AND week=? AND claimed=0', p.id, String(b.week || ''));
    if (!rw) return [200, { amount: 0 }];
    run('UPDATE rewards SET claimed=1 WHERE pid=? AND week=?', p.id, rw.week);
    return [200, { amount: rw.amount, moved: rw.moved, tier: rw.tier }];
  },
};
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
  const m = /^\/v1\/(hello|start|finish|league|inbox|claim|me)$/.exec(url.pathname);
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
export { server, db, weekOf, dayOf, rollover, handlers, meta };
