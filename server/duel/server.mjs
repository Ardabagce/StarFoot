// StarFoot "Teke Tek" sunucusu (eşzamansız online maç + haftalık 20 kişilik ligler).
// Bağımlılık yok: Node 22+ (node:http, node:sqlite, node:crypto). Veri: DATA_DIR/duel.db (kalıcı birim).
// Ligler: 0 Amatör, 1 Profesyonel, 2 Yıldız, 3 Efsane; her lig 20 kişilik gruplara bölünür.
// Hafta: Pazartesi 00:00 (Türkiye saati). Hafta sonunda her grupta ilk 3 bir üst lige çıkar, son 3 bir alta düşer
// (Amatörden aşağı, Efsaneden yukarı yok). Ödül: her grupta gerçek oyuncular arasındaki sıraya göre ilk 3 şartsız alır
// (o hafta en az 1 maç): birinci 50-80-110-140, ikinci yarısı, üçüncü onun yarısı. Botlar ödül almaz, sırayı da kapmaz.
// Maç (biçim 2): 10 bölüm = 5 şut (0-100) + 5 mini oyun (başarılı 80, yarım 40, başarısız 0).
// Eşleşme (istemci v3): iki taraf da oynar. Maça başlayan, aynı gruptaki/ligdeki rakip bekleyen bir maç varsa onu alır ve
// aynı pozisyonları oynar; bitince iki maç birlikte sonuçlanır, iki oyuncu da puanını kendisi kazanır. Bekleyen maç yoksa
// kendi maçını oynar ve maç "rakip bekleniyor" olur. Her oyun yalnız bir kez rakip olur. 2 saat içinde gerçek rakip
// çıkmazsa maç, oyuncunun seviyesine göre ayarlanan botla sonuçlanır (kazanma oranı ~%20-25).
// Eski istemciler (v2) bekleyen maç varsa onu alır, yoksa hemen botla oynar (kendi maçları beklemeye girmez).
// Teke Tek kaydı tek karaktere bağlıdır (cid); karakter değişikliği 7 günde bir, hafta puanını sıfırlar, lig gücüne göre yeniden yerleşir.
// Botlar: gerçek oyuncu arttıkça kendiliğinden azalır (BOT_OFF); DUEL_BOTS=0 ile tamamen kapanır (uygulama güncellemesi gerekmez).
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { install as installApp, APP_NAV, APP_CSS, APP_JS } from './app.mjs';

const PORT = +(process.env.PORT || 8080);
const DATA = process.env.DATA_DIR || './data';
fs.mkdirSync(DATA, { recursive: true });
const db = new DatabaseSync(path.join(DATA, 'duel.db'));
db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA busy_timeout=3000;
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
// ödül alma kodu: aynı kodla tekrar istenirse aynı ödül döner (bağlantı koparsa kayıp ya da çift ödeme olmaz)
addCol('rewards', 'claim_nonce', 'TEXT');
// panelden hediye token: rewards tablosunda week='g-<kod>' satırı (aynı kayıpsız ödül alma yolu); note: oyuncuya görünen kısa not
addCol('rewards', 'note', 'TEXT'); addCol('rewards', 'created', 'INT');
// etkinlikler (panelden küçük yarışmalar): ölçüt, zaman aralığı, ödüller; bitince ödüller hediye olarak dağıtılır
db.exec('CREATE INDEX IF NOT EXISTS m_fin ON matches (finished)');
db.exec('CREATE TABLE IF NOT EXISTS events (id TEXT PRIMARY KEY, cfg TEXT, created INT, paid INT DEFAULT 0, cancelled INT DEFAULT 0)');
// iki taraflı eşleşme: slot=1 rakip bekleyen (kurucu) maç; pair = eşleşen maçın kimliği; wt = kurucunun oyunu bitirdiği an
addCol('matches', 'slot', 'INT DEFAULT 0'); addCol('matches', 'pair', 'TEXT'); addCol('matches', 'wt', 'INT');
db.exec('CREATE INDEX IF NOT EXISTS m_wait ON matches (status, week, tier, wt)');
// yönetim paneli için: maçın ücreti (token), reklamla açılıp açılmadığı (eski istemcide bilinmez: NULL), istemci sürümü
addCol('matches', 'for_pid', 'TEXT'); addCol('matches', 'pg_at', 'INT'); addCol('matches', 'live', 'INT DEFAULT 0');
addCol('matches', 'fee', 'INT'); addCol('matches', 'ad', 'INT'); addCol('matches', 'cv', 'INT');
db.exec('CREATE INDEX IF NOT EXISTS m_day ON matches (day)');
// ad koruması: nm_bad (otomatik süzgeç), nm_hide (1 = panelden gizlendi, -1 = panelden onaylandı), hid (başkalarına gizli mi)
addCol('players', 'nm_bad', 'INT DEFAULT 0'); addCol('players', 'nm_hide', 'INT DEFAULT 0'); addCol('players', 'hid', 'INT DEFAULT 0');
db.exec(`CREATE TABLE IF NOT EXISTS reports (by_pid TEXT, pid TEXT, created INT, PRIMARY KEY (by_pid, pid));
CREATE TABLE IF NOT EXISTS blocks (by_pid TEXT, pid TEXT, created INT, PRIMARY KEY (by_pid, pid));`);
// sorgu hızları için dizinler (oyuncu sayısı arttıkça tam tarama olmasın)
db.exec('CREATE INDEX IF NOT EXISTS m_for ON matches (for_pid); CREATE INDEX IF NOT EXISTS m_pair ON matches (pair); CREATE INDEX IF NOT EXISTS r_pid ON rewards (pid, claimed); CREATE INDEX IF NOT EXISTS rp_pid ON reports (pid); CREATE INDEX IF NOT EXISTS bl_pid ON blocks (pid); CREATE INDEX IF NOT EXISTS m_pidst ON matches (pid, status)');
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

const GROUP = 20, UP = 3, DOWN = 3, FMT = 2;
let MAX_DAY = 10; // panelden değiştirilebilir
// bölüm türleri (istemcideki sırayla aynı): şutlar ve mini oyunlar
const KINDS = ['shot', 'dribble', 'shot', 'header', 'shot', 'onetwo', 'shot', 'tackle', 'sprint', 'shot'];
const ROUNDS = KINDS.length;
const MINI = { success: 80, partial: 40 };
const SWITCH_MS = 7 * 864e5;
const BOTS_ENV = process.env.DUEL_BOTS !== '0';
let BOTS_ON = BOTS_ENV;
const BOT_OFF = +(process.env.DUEL_BOT_OFF || 200); // bir ligde haftalık gerçek oyuncu bu sayıya ulaşınca yeni bot eklenmez
const REWARD_DEF = [[50, 80, 110, 140], [25, 40, 55, 70], [13, 20, 28, 35]]; // [sıra][lig]
let REWARD = REWARD_DEF.map((x) => x.slice()); // panelden değiştirilebilir (meta 'cfg'); hafta kapanışında o anki değerler verilir
const REWARD_MIN_REAL = 1, REWARD_MIN_PLAYED = 1, ACTIVE_MIN = 1; // ödül şartsız: o hafta en az 1 maç oynayan ilk 3 gerçek oyuncu
const TIERS = ['Amatör', 'Profesyonel', 'Yıldız', 'Efsane'];
const COST_DEF = [0, 0, 0, 1, 1, 1, 2, 3, 4, 5];
let COST = COST_DEF.slice(); // istemci bu tabloya göre token alır (4. ve 5. maç reklamla da olur); sunucu günlük sınırı uygular
const AD_DEF = [3, 4];
let AD_OK = AD_DEF.slice(); // reklamla oynanabilen maçlar (0'dan sayılır)
const PAIR_V = 3; // bu sürümden itibaren istemci rakip bekleyen maç oluşturabilir
const WAIT_DEF = Math.max(1, +(process.env.DUEL_WAIT_MIN || 120));
let WAIT_MS = WAIT_DEF * 60e3; // rakip bekleme süresi (sonra bot)
const SWEEP_OPEN = 30 * 60e3;
// özellik anahtarları (uygulama güncellemesi gerekmeden Coolify'dan): DUEL_LIVE=0 canlı katılımı, DUEL_REMATCH=0 rövanşı kapatır
const LIVE_ENV = process.env.DUEL_LIVE !== '0', RM_ENV = process.env.DUEL_REMATCH !== '0';
let LIVE_ON = LIVE_ENV, RM_ON = RM_ENV, BOT_WIN = 0.21;
const LIVE_WIN = 90e3; // yeni başlamış (bu süre içinde) maça ikinci oyuncu canlı katılabilir
const LIVE_IDLE = 5 * 60e3; // canlı eşleşmede bu süre hiç ilerleme göndermeyen oyuncunun maçı o ana kadarki puanla biter // terk edilmiş açık maçlar bu süreden sonra o ana kadarki puanla biter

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
// ---------- ad süzgeci (çok dilli; harf oyunlarını yakalar) ----------
// Uzun ve ayırt edici kökler ad içinde geçerse; kısa olanlar yalnız tek başına bir kelimeyse yakalanır (yanlış alarm olmasın).
const BAD_SUB = ['orospu', 'orspu', 'oruspu', 'aminakoy', 'aminakoi', 'aminagoy', 'amcik', 'sikerim', 'sikeyim', 'siktir', 'sikik', 'sikis', 'yarrak', 'yarak', 'pezevenk', 'kahpe', 'kaltak', 'gavat', 'tasak', 'anani', 'anasini', 'avradini', 'serefsiz', 'ibne',
  'fuck', 'bitch', 'cunt', 'nigger', 'nigga', 'faggot', 'whore', 'pussy', 'asshole', 'retard', 'hitler', 'porn', 'dildo', 'motherf', 'bullshit', 'shithead', 'shitty',
  'puta', 'mierda', 'cabron', 'pendejo', 'maricon', 'gilipollas', 'caralho', 'buceta', 'arrombado', 'scheisse', 'fotze', 'hurensohn', 'wichser', 'putain', 'salope', 'connard', 'encule', 'cazzo', 'stronzo', 'puttana', 'vaffanculo', 'coglione',
  'bangsat', 'kontol', 'ngentot', 'bajingan', 'sharmouta', 'sharmuta',
  'شرموط', 'منيوك', 'ちんこ', 'まんこ', '死ね', '操你', '傻逼', '妈的', '鸡巴', '婊子'];
const BAD_WORD = ['sik', 'sk', 'amk', 'aq', 'oc', 'pic', 'got', 'mal', 'pust', 'dick', 'cock', 'fag', 'ass', 'shit', 'slut', 'rape', 'rapist', 'sex', 'nazi', 'penis', 'fuk', 'cul', 'merde', 'porra', 'merda', 'troia', 'cono', 'viado', 'memek', 'anjing', 'kuss', 'kys', 'كس', 'كسم', 'زب', 'くそ'];
const LEET = { '0': 'o', '1': 'i', '!': 'i', '|': 'i', '3': 'e', '4': 'a', '@': 'a', '5': 's', '$': 's', '7': 't', '8': 'b', '9': 'g', 'ı': 'i', 'ş': 's', 'ğ': 'g', 'ü': 'u', 'ö': 'o', 'ç': 'c', 'â': 'a', 'î': 'i', 'û': 'u', 'é': 'e', 'è': 'e', 'ê': 'e', 'á': 'a', 'à': 'a', 'ã': 'a', 'í': 'i', 'ó': 'o', 'õ': 'o', 'ú': 'u', 'ñ': 'n' };
function badName(nm) {
  const low = String(nm || '').toLocaleLowerCase('tr-TR').normalize('NFC');
  const map = (x) => [...x].map((ch) => LEET[ch] ?? ch).join('');
  const words = map(low).split(/[^\p{L}\p{N}]+/u).filter(Boolean).map((w) => w.replace(/(.)\1+/gu, '$1'));
  const glued = words.join(''); // araya nokta/boşluk koyarak yazılanlar
  const raw = low.replace(/\s+/g, '');
  const subs = BAD_SUB.map((w) => map(w.toLocaleLowerCase('tr-TR')).replace(/(.)\1+/gu, '$1'));
  if (subs.some((w) => glued.includes(w) || raw.includes(w))) return true;
  const ws = new Set(BAD_WORD.map((w) => map(w).replace(/(.)\1+/gu, '$1')));
  return words.some((w) => ws.has(w)) || ws.has(glued);
}
// başkalarına görünen ad: gizliyse "Oyuncu 1234" (kişi kendi adını görmeye devam eder)
const anonName = (id) => 'Oyuncu ' + (1000 + (parseInt(sha('nm:' + id).slice(0, 6), 16) % 9000));
let REPORT_HIDE = 3;
function refreshHid(id) {
  const p = get('SELECT nm_bad, nm_hide FROM players WHERE id=?', id);
  if (!p) return;
  const reps = get('SELECT COUNT(*) n FROM reports WHERE pid=?', id).n;
  const hid = p.nm_hide === 1 ? 1 : p.nm_hide === -1 ? 0 : p.nm_bad || reps >= REPORT_HIDE ? 1 : 0;
  run('UPDATE players SET hid=? WHERE id=?', hid, id);
}
// ad değiştiyse: süzgeç yeniden, eski bildirimler ve panel kararı sıfırlanır
function nameChanged(id, oldNm, newNm) {
  if (oldNm === newNm) return;
  run('UPDATE players SET nm_bad=?, nm_hide=0 WHERE id=?', badName(newNm) ? 1 : 0, id);
  run('DELETE FROM reports WHERE pid=?', id);
  refreshHid(id);
}
const rk = (pid) => sha('rk:' + pid).slice(0, 16); // tabloda kimliği açığa vurmadan bildir/engelle için kısa kod
function blockedBy(viewer) { return new Set(all('SELECT pid FROM blocks WHERE by_pid=?', viewer).map((r) => r.pid)); }
function shownName(viewer, pid, nm, hid, blk) {
  if (pid === viewer || isBotId(pid)) return nm;
  return hid || (blk && blk.has(pid)) ? anonName(pid) : nm;
}
const cleanCid = (s) => (/^[a-z0-9-]{8,40}$/i.test(String(s || '')) ? String(s) : null);
const cleanColor = (s) => (/^#[0-9a-f]{6}$/i.test(String(s || '')) ? String(s) : '#1f6feb');
// hazırlanmış sorgular önbellekte (her istekte yeniden derlenmez)
const STMT = new Map();
const stmt = (sql) => { let x = STMT.get(sql); if (!x) { if (STMT.size > 800) STMT.clear(); x = db.prepare(sql); STMT.set(sql, x); } return x; };
const get = (sql, ...a) => stmt(sql).get(...a);
const all = (sql, ...a) => stmt(sql).all(...a);
const run = (sql, ...a) => stmt(sql).run(...a);
const meta = (k, v) => { if (v === undefined) { const r = get('SELECT v FROM meta WHERE k=?', k); return r ? r.v : null; } run('INSERT INTO meta (k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v', k, String(v)); };
// ---------- panelden ayarlar: ödüller ve Teke Tek duyuru şeridi ----------
let ANN = null; // { tr, en, kind: 'info'|'gold'|'red', from, to, id }
function cleanAnnText(x) { return String(x || '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 160); }
function validReward(r) {
  return Array.isArray(r) && r.length === 3 && r.every((row) => Array.isArray(row) && row.length === 4 && row.every((v) => Number.isInteger(v) && v >= 0 && v <= 1000));
}
function loadCfg() {
  let c = {}; try { c = JSON.parse(meta('cfg') || '{}') || {}; } catch (e) { c = {}; }
  REWARD = validReward(c.reward) ? c.reward.map((x) => x.slice()) : REWARD_DEF.map((x) => x.slice());
  ANN = c.ann && (c.ann.tr || c.ann.en) ? c.ann : null;
  const g = validGame(c.game) ? c.game : {};
  COST = g.costs ? g.costs.slice() : COST_DEF.slice(); MAX_DAY = COST.length;
  AD_OK = g.adOk ? g.adOk.slice() : AD_DEF.slice();
  WAIT_MS = (g.waitMin || WAIT_DEF) * 60e3;
  LIVE_ON = typeof g.live === 'boolean' ? g.live : LIVE_ENV; RM_ON = typeof g.rematch === 'boolean' ? g.rematch : RM_ENV;
  BOTS_ON = BOTS_ENV && (typeof g.bots === 'boolean' ? g.bots : true);
  BOT_WIN = g.botWin || 0.21; REPORT_HIDE = g.reportHide || 3;
}
// oyun ayarları: maç ücretleri (dizinin uzunluğu = günlük maç sayısı), reklamla açılan maçlar, bekleme, özellikler
function validGame(g) {
  if (!g || typeof g !== 'object') return false;
  if (g.costs !== undefined && !(Array.isArray(g.costs) && g.costs.length >= 1 && g.costs.length <= 20 && g.costs.every((v) => Number.isInteger(v) && v >= 0 && v <= 50))) return false;
  const n = g.costs ? g.costs.length : COST_DEF.length;
  if (g.adOk !== undefined && !(Array.isArray(g.adOk) && g.adOk.length <= 5 && g.adOk.every((v) => Number.isInteger(v) && v >= 0 && v < n))) return false;
  if (g.waitMin !== undefined && !(Number.isInteger(g.waitMin) && g.waitMin >= 10 && g.waitMin <= 720)) return false;
  if (g.botWin !== undefined && !(typeof g.botWin === 'number' && g.botWin >= 0.1 && g.botWin <= 0.4)) return false;
  if (g.reportHide !== undefined && !(Number.isInteger(g.reportHide) && g.reportHide >= 2 && g.reportHide <= 20)) return false;
  for (const k of ['live', 'rematch', 'bots']) if (g[k] !== undefined && typeof g[k] !== 'boolean') return false;
  return true;
}
function annNow() {
  const a = ANN, t = Date.now();
  if (!a || (a.from && t < a.from) || (a.to && t > a.to)) return null;
  return { id: a.id, tr: a.tr || '', en: a.en || a.tr || '', kind: a.kind || 'info' };
}
function tx(fn) { db.exec('BEGIN IMMEDIATE'); try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } }
// token ve lig sonucu gibi kayıtlar diske tam yazılarak (elektrik kesintisinde bile kaybolmaz); diğerleri WAL + NORMAL (hızlı, bozulmaz)
function txSafe(fn) { db.exec('PRAGMA synchronous=FULL'); try { return tx(fn); } finally { db.exec('PRAGMA synchronous=NORMAL'); } }
loadCfg();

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
  txSafe(() => {
    if (meta('week') === cur) return;
    const last = done || prevWeek(cur);
    // geçen haftadan yarım kalan maçlar sıralamadan önce o ana kadarki puanla biter
    for (const m of all("SELECT * FROM matches WHERE week=? AND status='open' AND fmt=?", last, FMT)) { const pl = get('SELECT * FROM players WHERE id=?', m.pid); if (pl) finishMatch(m, pl, cleanRounds(parseProg(m.prog))); else run("UPDATE matches SET status='void' WHERE id=?", m.id); }
    // rakip bekleyen maçlar: hafta kapanmadan sonuçlanır (eşleşen maç bittiyse onun oyunuyla, değilse botla)
    for (const a of all("SELECT * FROM matches WHERE week=? AND status='wait'", last)) resolveWait(a);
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
  const rate = vb.length >= 6 ? vb.filter((m) => m.res === 'L').length / vb.length : BOT_WIN; // botun kazandığı oran
  return Math.max(100, q * (1 + 0.8 * (BOT_WIN - rate)));
}
const BOT_NAMES = ['Deniz K.', 'Mert A.', 'Kaan S.', 'Emir T.', 'Arda Y.', 'Can B.', 'Efe Ç.', 'Yusuf D.', 'Ali R.', 'Baran O.'];
// adaptif bot rakibin adı: oyuncunun grubundaki bir bot (tablodaki adıyla), yoksa isimli yapay rakip
function botFoe(week, tier, pid, seed, ovr) {
  const g = BOTS_ON ? get("SELECT s.pid, pl.ovr FROM standings s JOIN players pl ON pl.id=s.pid WHERE s.week=? AND s.tier=? AND s.grp=(SELECT grp FROM standings WHERE week=? AND pid=?) AND s.pid LIKE 'bot-%' ORDER BY random() LIMIT 1", week, tier, week, pid) : null;
  return g ? { pid: g.pid, ovr: g.ovr } : { pid: 'bot:' + BOT_NAMES[seed % BOT_NAMES.length], ovr: clampI(ovr + (seed % 7) - 3, 1, 99) };
}
function botRunFor(p, week, tier, seed) {
  const foe = botFoe(week, tier, p.id, seed, p.ovr), b = botRun(seed, tier, p.ovr, botTarget(p));
  const r = run('INSERT INTO runs (pid,week,seed,tier,ovr,rounds,total,created,bot,fmt) VALUES (?,?,?,?,?,?,?,?,1,?)', foe.pid, week, seed, tier, foe.ovr, JSON.stringify(b.rounds), b.total, Date.now(), FMT);
  return { pid: foe.pid, run: Number(r.lastInsertRowid) };
}
// bugün karşılaştığı (ya da son 24 saatte sonuçlanan maçlarda karşısına çıkan) oyuncular
function facedSet(p, day) {
  const f = new Set(all('SELECT opp_pid FROM matches WHERE pid=? AND day=? AND opp_pid IS NOT NULL', p.id, day).map((r) => r.opp_pid));
  for (const r of all('SELECT pid FROM matches WHERE opp_pid=? AND (day=? OR finished>?)', p.id, day, Date.now() - 864e5)) f.add(r.pid);
  return f;
}
// rakip bul (bu hafta, aynı lig): 1) yeni başlamış bir maça canlı katıl (yalnız v3), 2) rakip bekleyen maçlar; önce aynı grup, en eski önce.
// Kendi maçı, bugün karşılaştığı kişi ve başkasına ayrılmış rövanş maçları alınmaz.
function takeSlot(p, st, week, day, v3) {
  const faced = facedSet(p, day), now = Date.now();
  const sel = "SELECT m.* FROM matches m JOIN standings s ON s.week=m.week AND s.pid=m.pid WHERE m.slot=1 AND m.pair IS NULL AND m.for_pid IS NULL AND m.week=? AND m.tier=? AND m.pid<>? AND m.fmt=?";
  const tries = [];
  if (v3 && LIVE_ON) {
    const lv = sel + " AND m.status='open' AND m.created>?";
    tries.push(() => all(lv + ' AND s.grp=? ORDER BY m.created ASC LIMIT 30', week, st.tier, p.id, FMT, now - LIVE_WIN, st.grp));
    tries.push(() => all(lv + ' ORDER BY m.created ASC LIMIT 60', week, st.tier, p.id, FMT, now - LIVE_WIN));
  }
  const wt = sel + " AND m.status='wait' AND m.wt>?";
  tries.push(() => all(wt + ' AND s.grp=? ORDER BY m.wt ASC LIMIT 60', week, st.tier, p.id, FMT, now - WAIT_MS, st.grp));
  tries.push(() => all(wt + ' ORDER BY m.wt ASC LIMIT 200', week, st.tier, p.id, FMT, now - WAIT_MS));
  for (const f of tries) { const a = f().find((x) => !faced.has(x.pid)); if (a) return a; }
  return null;
}
// bana ayrılmış rövanş maçı (rakip başlattı; oynuyor ya da bitirdi, süresi dolmadı)
function rematchFor(p, id) {
  const m = get("SELECT * FROM matches WHERE id=? AND for_pid=? AND pair IS NULL AND slot=1 AND week=? AND (status='open' OR (status='wait' AND wt>?))", String(id || ''), p.id, weekOf(), Date.now() - WAIT_MS);
  return m && (m.status === 'wait' || !m.prog || played(cleanRounds(parseProg(m.prog))) < ROUNDS) ? m : null;
}
const isBotId = (x) => /^bot[-:]/.test(String(x || ''));
// ---------- etkinlikler ----------
const EV_METRICS = ['best', 'wins', 'points', 'goals', 'matches'];
function validEvent(e) {
  if (!e || typeof e !== 'object') return 'bad';
  if (!cleanAnnText(e.tr) && !cleanAnnText(e.en)) return 'Etkinlik adı boş';
  if (!EV_METRICS.includes(e.metric)) return 'Ölçüt geçersiz';
  if (!(Number.isFinite(e.from) && Number.isFinite(e.to) && e.to > e.from && e.to - e.from <= 31 * 864e5)) return 'Zaman aralığı geçersiz (en çok 31 gün)';
  if (!(Array.isArray(e.prizes) && e.prizes.length >= 1 && e.prizes.length <= 10 && e.prizes.every((v) => Number.isInteger(v) && v >= 0 && v <= 500))) return 'Ödüller 1-10 sıra, 0-500 token';
  if (e.tier != null && ![0, 1, 2, 3].includes(e.tier)) return 'Lig geçersiz';
  if (!(Number.isInteger(e.minMatches) && e.minMatches >= 1 && e.minMatches <= 100)) return 'En az maç 1-100';
  return null;
}
// sıralama: ölçüt değeri büyükten küçüğe; eşitlikte daha az maç, sonra o değere önce ulaşan
const evCache = new Map(); // etkinlik sıralaması 20 sn önbellekte (her istekte yeniden hesaplanmaz)
function eventRank(e, limit) {
  const key = e.id + ':' + Math.floor(Date.now() / 20e3), c = evCache.get(e.id);
  const rows = c && c.key === key ? c.rows : eventRankNow(e);
  if (!c || c.key !== key) { evCache.set(e.id, { key, rows }); if (evCache.size > 100) evCache.clear(); }
  return limit ? rows.slice(0, limit) : rows;
}
function eventRankNow(e) {
  const tierSql = e.tier == null ? '' : ' AND m.tier=' + Number(e.tier);
  const rows = all(`SELECT m.pid, COUNT(*) n, MAX(m.my_total) best, SUM(m.res='W') w, SUM(CASE m.res WHEN 'W' THEN 3 WHEN 'D' THEN 1 ELSE 0 END) pts, MAX(m.finished) lastAt,
      GROUP_CONCAT(m.my_run) runs FROM matches m WHERE m.status='done' AND m.fmt=? AND m.pid NOT LIKE 'bot%' AND m.finished>=? AND m.finished<=? AND m.created>=?${tierSql} GROUP BY m.pid HAVING n>=?`, FMT, e.from, e.to, e.from, e.minMatches);
  for (const r of rows) {
    if (e.metric === 'goals') { let g = 0; for (const id of String(r.runs || '').split(',').filter(Boolean)) { const x = get('SELECT rounds FROM runs WHERE id=?', +id); if (x) JSON.parse(x.rounds).forEach((q, i) => { if (KINDS[i] === 'shot' && q.o === 'goal') g++; }); } r.v = g; }
    else r.v = e.metric === 'best' ? r.best : e.metric === 'wins' ? r.w : e.metric === 'points' ? r.pts : r.n;
    delete r.runs;
  }
  rows.sort((a, b) => b.v - a.v || a.n - b.n || a.lastAt - b.lastAt || (a.pid < b.pid ? -1 : 1));
  return rows;
}
function eventsAll() { return all('SELECT * FROM events WHERE cancelled=0 ORDER BY created DESC LIMIT 50').map((r) => Object.assign(JSON.parse(r.cfg), { id: r.id, paid: r.paid })); }
// bitmiş etkinliklerin ödülleri (bir kez): hediye satırı olarak; oyuncu Teke Tek'i açınca alır
function payEvents() {
  const now = Date.now();
  for (const r of all('SELECT * FROM events WHERE paid=0 AND cancelled=0')) {
    const e = JSON.parse(r.cfg);
    if (now <= e.to + 60e3) continue;
    txSafe(() => {
      if (get('SELECT paid FROM events WHERE id=?', r.id).paid) return;
      const rk = eventRankNow(Object.assign({ id: r.id }, e)).slice(0, e.prizes.length), note = (e.tr || e.en).slice(0, 60);
      rk.forEach((x, i) => { const amt = e.prizes[i] || 0; if (amt > 0) run('INSERT OR IGNORE INTO rewards (week,pid,tier,amount,moved,place,note,created) VALUES (?,?,0,?,0,?,?,?)', 'g-ev' + r.id + '-' + (i + 1), x.pid, amt, i + 1, note + ' · ' + (i + 1) + '.', now); });
      run('UPDATE events SET paid=? WHERE id=?', now, r.id);
    });
    console.log('etkinlik ödülleri dağıtıldı', r.id);
  }
}
// çekiliş havuzu: bu hafta en az N maç oynamış gerçek oyuncular (isteğe bağlı lig), son 7 günde görülmüş
function drawPool(b) {
  const minM = Math.max(0, Math.min(70, Math.round(Number(b.minMatches) || 0))), tier = [0, 1, 2, 3].includes(b.tier) ? b.tier : null;
  return all(`SELECT p.id FROM players p JOIN standings s ON s.pid=p.id AND s.week=? WHERE p.id NOT LIKE 'bot-%' AND s.played>=? ${tier == null ? '' : 'AND s.tier=?'} AND p.last>?`,
    ...[weekOf(), minM].concat(tier == null ? [] : [tier]).concat([Date.now() - 7 * 864e5]));
}
// bana gelen rövanş davetleri (engellediklerim hariç)
function invitesFor(p, blk) {
  if (!RM_ON) return [];
  blk = blk || blockedBy(p.id);
  return all(`SELECT m.id, m.pid, m.status, m.wt, pl.nm, pl.hid, pl.nat, pl.ovr FROM matches m JOIN players pl ON pl.id=m.pid WHERE m.for_pid=? AND m.pair IS NULL AND m.slot=1 AND m.week=?
      AND (m.status='open' OR (m.status='wait' AND m.wt>?)) ORDER BY m.created DESC LIMIT 5`, p.id, weekOf(), Date.now() - WAIT_MS)
    .filter((r) => !blk.has(r.pid)).map((r) => ({ id: r.id, nm: shownName(p.id, r.pid, r.nm, r.hid, blk), nat: r.nat, ovr: r.ovr, playing: r.status === 'open', until: r.wt ? r.wt + WAIT_MS : null }));
}
// tablodaki/maçtaki kısa koddan oyuncu: yalnız grubundakiler, son rakiplerin ve davet gönderenler arasından
function refPid(p, code) {
  code = String(code || '');
  if (!/^[0-9a-f]{16}$/.test(code)) return null;
  const st = get('SELECT tier, grp FROM standings WHERE week=? AND pid=?', weekOf(), p.id);
  const cands = new Set();
  if (st) for (const r of all('SELECT pid FROM standings WHERE week=? AND tier=? AND grp=?', weekOf(), st.tier, st.grp)) cands.add(r.pid);
  for (const r of all('SELECT opp_pid FROM matches WHERE pid=? AND opp_pid IS NOT NULL ORDER BY created DESC LIMIT 60', p.id)) cands.add(r.opp_pid);
  for (const r of all('SELECT pid FROM matches WHERE opp_pid=? OR for_pid=? ORDER BY created DESC LIMIT 60', p.id, p.id)) cands.add(r.pid);
  for (const r of all('SELECT pid FROM matches WHERE id IN (SELECT pair FROM matches WHERE pid=? AND pair IS NOT NULL ORDER BY created DESC LIMIT 20)', p.id)) cands.add(r.pid);
  for (const c of cands) if (c && c !== p.id && !isBotId(c) && rk(c) === code) return c;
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
      nameChanged(b.id, null, cleanName(b.nm));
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
      nameChanged(b.id, p.nm, cleanName(b.nm));
    }
    p = get('SELECT * FROM players WHERE id=?', b.id);
    tx(() => closeOpen(p, false));
    const week = weekOf(), st = ensureGroup(p, week);
    const today = get("SELECT COUNT(*) n FROM matches WHERE pid=? AND day=?", p.id, dayOf()).n;
    // alınmamış bütün haftaların ödülleri toplanır (oyuncu birkaç hafta girmese de kaybolmaz); lig bilgisi en son haftadan
    // hediyeler (panelden) ayrı sayılır; lig bilgisi en son lig ödülünden
    let rw = get("SELECT * FROM rewards WHERE pid=? AND claimed=0 AND (amount>0 OR moved<>0) AND week NOT LIKE 'g-%' ORDER BY week DESC LIMIT 1", p.id);
    const gift = get("SELECT COALESCE(SUM(amount),0) n, MAX(created) t FROM rewards WHERE pid=? AND claimed=0 AND week LIKE 'g-%'", p.id);
    const gNote = gift.n > 0 ? (get("SELECT note FROM rewards WHERE pid=? AND claimed=0 AND week LIKE 'g-%' ORDER BY created DESC LIMIT 1", p.id) || {}).note || '' : '';
    if (!rw && gift.n > 0) rw = { week, amount: 0, moved: 0, tier: st.tier, place: 0 };
    if (rw) rw.amount = get('SELECT COALESCE(SUM(amount),0) n FROM rewards WHERE pid=? AND claimed=0', p.id).n;
    const inbox = get("SELECT COUNT(*) n FROM matches WHERE pid=? AND wt IS NOT NULL AND status='done' AND seen=0", p.id).n;
    const invites = invitesFor(p).length;
    const waiting = get("SELECT COUNT(*) n FROM matches WHERE pid=? AND status='wait'", p.id).n;
    return [200, { fmt: FMT, kinds: KINDS, tier: st.tier, tierName: TIERS[st.tier], grp: st.grp, week, weekEnd: weekEnd(week), today, max: MAX_DAY, cost: COST[today] ?? null, costs: COST, ad: AD_OK.includes(today), prizes: REWARD, prizeRule: { real: REWARD_MIN_REAL, played: REWARD_MIN_PLAYED }, reward: rw ? { week: rw.week, amount: rw.amount, moved: rw.moved, tier: rw.tier, place: rw.place || 0, gift: gift.n || 0, note: gNote } : null, inbox, waiting, invites, waitMin: WAIT_MS / 60e3, ann: annNow(), events: eventsAll().filter((e) => e.from <= Date.now() + 864e5 && e.to >= Date.now() - 2 * 864e5).length,
      feat: { live: LIVE_ON, rematch: RM_ON, report: true, block: true, waitMin: WAIT_MS / 60e3, liveIdleMin: LIVE_IDLE / 60e3, poll: 2500 } }];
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
    const id = crypto.randomUUID(), v3 = (+b.v || 1) >= PAIR_V;
    // rövanş: kabul (rakibin bana ayırdığı maç) ya da isteme (son maçımın gerçek rakibine)
    let rmTake = null, rmFor = null;
    if ((b.rm || b.rmOf) && !RM_ON) return [403, { err: 'rematch_off' }];
    if (v3 && b.rm) {
      rmTake = rematchFor(p, b.rm);
      if (!rmTake || rmTake.tier !== st.tier) return [410, { err: 'rematch_gone' }];
    } else if (v3 && b.rmOf) {
      const om = get("SELECT * FROM matches WHERE id=? AND pid=? AND status='done'", String(b.rmOf), p.id);
      if (!om || isBotId(om.opp_pid) || !get('SELECT id FROM players WHERE id=?', om.opp_pid)) return [400, { err: 'rematch_bad' }];
      // aynı hafta ve rakip şu an aynı ligde olmalı (lig/karakter değiştiyse rövanş yok)
      const ost = get('SELECT tier FROM standings WHERE week=? AND pid=?', week, om.opp_pid);
      if (om.week !== week || !ost || ost.tier !== st.tier) return [400, { err: 'rematch_bad' }];
      if (get("SELECT COUNT(*) n FROM matches WHERE pid=? AND for_pid=? AND day=?", p.id, om.opp_pid, day).n) return [409, { err: 'rematch_sent' }];
      if (get('SELECT 1 x FROM blocks WHERE (by_pid=? AND pid=?) OR (by_pid=? AND pid=?)', p.id, om.opp_pid, om.opp_pid, p.id)) return [403, { err: 'rematch_blocked' }];
      rmFor = om.opp_pid;
    }
    // ücret kaydı (yalnız panel için; ücreti istemci alır): v3 reklamla açtıysa bildirir, eskilerde reklam hakkı olan maç bilinmez
    const adOk = AD_OK.includes(today), ad = adOk ? (v3 ? (b.ad ? 1 : 0) : null) : 0, fee = ad === 1 ? 0 : COST[today];
    tx(() => {
      const a = rmTake || (rmFor ? null : takeSlot(p, st, week, day, v3));
      if (a) {
        // rakibin maçını al: aynı tohum (birebir aynı pozisyonlar); her oyun bir kez rakip olur. Rakip hâlâ oynuyorsa canlı.
        const live = a.status === 'open' ? 1 : 0;
        run('UPDATE matches SET pair=?, live=? WHERE id=?', id, live, a.id);
        run("INSERT INTO matches (id,week,day,pid,opp_pid,opp_run,seed,tier,status,created,fmt,pair,live) VALUES (?,?,?,?,?,?,?,?,'open',?,?,?,?)", id, week, day, p.id, a.pid, a.my_run || null, a.seed, st.tier, Date.now(), FMT, a.id, live);
        return;
      }
      const seed = crypto.randomInt(1, 2 ** 31 - 1);
      if (v3) {
        // rakip yok: oyuncu kendi maçını oynar; biri katılırsa canlı, bitince rakip bekler (rövanşta rakibe ayrılır)
        run("INSERT INTO matches (id,week,day,pid,seed,tier,status,created,fmt,slot,for_pid) VALUES (?,?,?,?,?,?,'open',?,?,1,?)", id, week, day, p.id, seed, st.tier, Date.now(), FMT, rmFor);
        return;
      }
      // eski istemci: oyuncunun seviyesine göre ayarlanan bot
      const bf = botRunFor(p, week, st.tier, seed);
      run("INSERT INTO matches (id,week,day,pid,opp_pid,opp_run,seed,tier,status,created,fmt) VALUES (?,?,?,?,?,?,?,?,'open',?,?)", id, week, day, p.id, bf.pid, bf.run, seed, st.tier, Date.now(), FMT);
    });
    run('UPDATE matches SET fee=?, ad=?, cv=? WHERE id=?', fee, ad, clampI(b.v, 1, 99), id);
    return [200, Object.assign(matchView(get('SELECT * FROM matches WHERE id=?', id)), { n: today + 1, cost: COST[today], ad: AD_OK.includes(today) })];
  },
  finish(b, p) {
    const m = get('SELECT * FROM matches WHERE id=? AND pid=?', String(b.mid || ''), p.id);
    if (!m) return [404, { err: 'no_match' }];
    if (m.status === 'done' || m.status === 'wait') return [200, resultView(m)];
    if (m.status !== 'open') return [404, { err: 'no_match' }];
    if ((m.fmt || 1) !== FMT) { run("UPDATE matches SET status='void' WHERE id=?", m.id); return [404, { err: 'no_match' }]; }
    let clean = cleanRounds(b.rounds);
    // sunucudaki ilerleme daha uzunsa o esas alınır (telefonda son bölümler kaybolmuş olabilir)
    const pr = cleanRounds(parseProg(m.prog));
    if (played(pr) > played(clean)) clean = pr;
    // her pozisyon en az ~1,5 sn sürer: imkânsız hızdaki gönderimleri reddet
    if (Date.now() - m.created < 1500 * played(clean)) return [400, { err: 'too_fast' }];
    const out = tx(() => finishMatch(m, p, clean));
    if (out[1] && out[1].res) run('UPDATE matches SET seen=1 WHERE id=?', m.id); // sonucu maç ekranında gördü
    return out;
  },
  // canlı durum: rakibin şu ana kadarki bölümleri (ya da bitmiş oyunu) ve maçın sonucu; maç sırasında ve sonrasında birkaç saniyede bir istenir
  live(b, p) {
    const m = get('SELECT * FROM matches WHERE id=? AND pid=?', String(b.mid || ''), p.id);
    if (!m) return [404, { err: 'no_match' }];
    const o = liveView(m);
    if (m.status === 'done' && b.seen) run('UPDATE matches SET seen=1 WHERE id=?', m.id);
    return [200, o];
  },
  // bölüm bitince ilerleme kaydı (maç yarıda kalırsa bu puanla biter)
  progress(b, p) {
    const m = get("SELECT * FROM matches WHERE id=? AND pid=? AND status='open'", String(b.mid || ''), p.id);
    if (!m || (m.fmt || 1) !== FMT) return [200, { ok: false }];
    const clean = cleanRounds(b.rounds), n = played(clean);
    if (Date.now() - m.created < 1500 * n) return [400, { err: 'too_fast' }];
    if (n < played(cleanRounds(parseProg(m.prog)))) { run('UPDATE matches SET pg_at=? WHERE id=?', Date.now(), m.id); return [200, { ok: true, kept: true }]; }
    run('UPDATE matches SET prog=?, pg_at=? WHERE id=?', JSON.stringify(clean.slice(0, n)), Date.now(), m.id);
    return [200, { ok: true, n }];
  },
  league(b, p) {
    tx(() => closeOpen(p, false));
    const week = weekOf(), st = ensureGroup(p, week);
    tx(() => botTick(week, st.tier, st.grp));
    const blk = blockedBy(p.id);
    const rows = all(`SELECT s.*, pl.nm, pl.hid, pl.ovr, pl.c1, pl.nat FROM standings s JOIN players pl ON pl.id=s.pid WHERE s.week=? AND s.tier=? AND s.grp=? ORDER BY s.pts DESC, s.played ASC, s.sf DESC`, week, st.tier, st.grp);
    const realActive = rows.filter((r) => !isBot(r.pid) && r.played >= ACTIVE_MIN).length;
    return [200, { week, weekEnd: weekEnd(week), tier: st.tier, tierName: TIERS[st.tier], grp: st.grp, up: st.tier < 3 ? UP : 0, down: st.tier > 0 ? DOWN : 0,
      prizes: REWARD.map((x) => x[st.tier]), prizeOn: realActive >= REWARD_MIN_REAL, realActive, need: REWARD_MIN_REAL, minPlayed: REWARD_MIN_PLAYED,
      rows: rows.map((r) => ({ me: r.pid === p.id, real: !isBot(r.pid), nm: shownName(p.id, r.pid, r.nm, r.hid, blk), rk: r.pid === p.id || isBot(r.pid) ? undefined : rk(r.pid), blk: blk.has(r.pid) || undefined, ovr: r.ovr, c1: r.c1, nat: r.nat, pts: r.pts, w: r.w, d: r.d, l: r.l, played: r.played, sf: r.sf })) }];
  },
  // rakip bekleyen maçların, sonuçlanan maçların (tekrar izlemek için bölümleriyle) ve sana gelen rövanş davetleri.
  // items: görülmemiş sonuçlar (eski istemciler de bunu okur)
  inbox(b, p) {
    const blk = blockedBy(p.id), today = dayOf();
    const q = `SELECT m.*, COALESCE(op.nm, substr(m.opp_pid, 5)) onm, op.hid ohid, op.nat onat, r.ovr oovr, r.rounds orounds, mr.rounds mrounds FROM matches m LEFT JOIN players op ON op.id=m.opp_pid
      LEFT JOIN runs r ON r.id=m.opp_run LEFT JOIN runs mr ON mr.id=m.my_run WHERE m.pid=? AND m.wt IS NOT NULL AND m.status='done'`;
    const myT = (get('SELECT tier FROM standings WHERE week=? AND pid=?', weekOf(), p.id) || {}).tier;
    const sameTier = (pid) => { const x = get('SELECT tier FROM standings WHERE week=? AND pid=?', weekOf(), pid); return !!x && x.tier === myT; };
    const sent = new Set(all('SELECT for_pid FROM matches WHERE pid=? AND for_pid IS NOT NULL AND day=?', p.id, today).map((r) => r.for_pid));
    const view = (r) => { const real = !isBotId(r.opp_pid);
      return { mid: r.id, nm: shownName(p.id, r.opp_pid, r.onm, r.ohid, blk), ovr: r.oovr, nat: r.onat, mine: r.my_total, theirs: r.opp_total, res: r.res, bot: !real, nw: !r.seen, t: r.finished, live: !!r.live,
        myRounds: r.mrounds ? JSON.parse(r.mrounds) : [], oppRounds: r.orounds ? JSON.parse(r.orounds) : [], rk: real ? rk(r.opp_pid) : undefined,
        canRm: RM_ON && real && !blk.has(r.opp_pid) && !sent.has(r.opp_pid) && r.week === weekOf() && sameTier(r.opp_pid) }; };
    const items = all(q + ' AND m.seen=0 ORDER BY m.finished DESC LIMIT 20', p.id).map(view);
    const recent = all(q + ' AND m.finished>? ORDER BY m.finished DESC LIMIT 6', p.id, Date.now() - 2 * 864e5).map(view);
    run("UPDATE matches SET seen=1 WHERE pid=? AND wt IS NOT NULL AND status='done' AND seen=0", p.id);
    const waiting = all("SELECT my_total, wt, pair, for_pid FROM matches WHERE pid=? AND status='wait' ORDER BY wt DESC LIMIT 10", p.id)
      .map((w) => ({ my: w.my_total, t: w.wt, until: w.wt + WAIT_MS, playing: !!w.pair, rematch: !!w.for_pid }));
    return [200, { items, recent, waiting, invites: invitesFor(p, blk) }];
  },
  // etkinlikler: süren ve son 2 günde biten; ilk 10 ve senin yerin
  events(b, p) {
    const now = Date.now(), blk = blockedBy(p.id), mine = ensureGroup(p, weekOf());
    const out = eventsAll().filter((e) => e.from <= now + 864e5 && e.to >= now - 2 * 864e5).map((e) => {
      const started = now >= e.from, rk = started ? eventRank(e) : [], i = rk.findIndex((x) => x.pid === p.id);
      const top = rk.slice(0, 10).map((x, k) => { const pl = get('SELECT nm, hid, nat FROM players WHERE id=?', x.pid) || {}; return { me: x.pid === p.id, nm: shownName(p.id, x.pid, pl.nm, pl.hid, blk), nat: pl.nat, v: x.v, n: x.n, prize: e.prizes[k] || 0 }; });
      return { id: e.id, tr: e.tr, en: e.en, metric: e.metric, from: e.from, to: e.to, tier: e.tier, minMatches: e.minMatches, prizes: e.prizes, live: started && now <= e.to, ended: now > e.to, paid: !!e.paid,
        eligible: e.tier == null || e.tier === mine.tier, top, me: i >= 0 ? { rank: i + 1, v: rk[i].v, n: rk[i].n } : null, players: rk.length };
    });
    return [200, { items: out }];
  },
  // bildir: tabloda ya da maçta karşılaştığın oyuncunun adı (3 farklı kişi bildirirse ad gizlenir)
  report(b, p) {
    const t = refPid(p, b.rk);
    if (!t) return [404, { err: 'no_player' }];
    if (get('SELECT COUNT(*) n FROM reports WHERE by_pid=? AND created>?', p.id, Date.now() - 864e5).n >= 20) return [429, { err: 'too_many' }];
    tx(() => { run('INSERT OR IGNORE INTO reports (by_pid, pid, created) VALUES (?,?,?)', p.id, t, Date.now()); refreshHid(t); });
    return [200, { ok: true }];
  },
  // engelle: o oyuncunun adı sana gizlenir, rövanş daveti gelmez/gönderilmez. Eşleşmeyi ve ligi etkilemez.
  block(b, p) {
    const t = refPid(p, b.rk);
    if (!t) return [404, { err: 'no_player' }];
    if (b.off) { run('DELETE FROM blocks WHERE by_pid=? AND pid=?', p.id, t); return [200, { ok: true, blocked: false }]; }
    if (get('SELECT COUNT(*) n FROM blocks WHERE by_pid=?', p.id).n >= 50) return [429, { err: 'too_many' }];
    run('INSERT OR IGNORE INTO blocks (by_pid, pid, created) VALUES (?,?,?)', p.id, t, Date.now());
    return [200, { ok: true, blocked: true }];
  },
  // oyuncu kartı: tüm zamanlar G-B-M, istatistikler, son 10 maç (kendi oynadıkların ve senin kaydınla oynananlar)
  me(b, p) {
    const week = weekOf(), st = ensureGroup(p, week);
    const since = p.since || 0;
    const tot = get("SELECT COUNT(*) n, SUM(res='W') w, SUM(res='D') d, SUM(res='L') l, AVG(my_total) avg, MAX(my_total) best FROM matches WHERE pid=? AND status='done' AND created>? AND fmt=?", p.id, since, FMT);
    const def = get("SELECT SUM(res='W') w, SUM(res='D') d, SUM(res='L') l FROM matches WHERE pid=? AND slot=1 AND status='done' AND created>?", p.id, since);
    // gol isabeti: yalnız şut bölümleri
    let goals = 0, shots = 0;
    for (const r of all('SELECT rounds FROM runs WHERE pid=? AND bot=0 AND fmt=? AND created>?', p.id, FMT, since)) {
      JSON.parse(r.rounds).forEach((x, i) => { if (KINDS[i] === 'shot') { shots++; if (x.o === 'goal') goals++; } });
    }
    const blk = blockedBy(p.id);
    const last = all(`SELECT m.*, COALESCE(op.nm, substr(m.opp_pid, 5)) onm, op.hid ohid, op.nat onat, r.ovr oovr FROM matches m LEFT JOIN players op ON op.id=m.opp_pid LEFT JOIN runs r ON r.id=m.opp_run
      WHERE m.pid=? AND m.status='done' AND m.created>? AND m.fmt=? ORDER BY m.finished DESC LIMIT 10`, p.id, since, FMT);
    const wk = get('SELECT * FROM standings WHERE week=? AND pid=?', week, p.id);
    const rewards = all("SELECT week, tier, place, amount, claimed, note, created FROM rewards WHERE pid=? AND amount>0 ORDER BY COALESCE(created, 0) DESC, week DESC LIMIT 12", p.id)
      .map((r) => (r.week.startsWith('g-') ? { gift: true, amount: r.amount, claimed: r.claimed, note: r.note || '', t: r.created, tier: st.tier, place: 0, week: weekOf(r.created || Date.now()) } : { week: r.week, tier: r.tier, place: r.place, amount: r.amount, claimed: r.claimed }));
    const prizes = REWARD.map((x) => x[st.tier]);
    return [200, { nm: p.nm, ovr: p.ovr, pos: p.pos, c1: p.c1, c2: p.c2, nat: p.nat, tier: st.tier, tierName: TIERS[st.tier], grp: st.grp,
      w: tot.w || 0, d: tot.d || 0, l: tot.l || 0, played: tot.n || 0, avg: Math.round(tot.avg || 0), best: tot.best || 0,
      goals, shots, defW: def.w || 0, defD: def.d || 0, defL: def.l || 0, week: { pts: wk.pts, played: wk.played, w: wk.w, d: wk.d, l: wk.l },
      rewards, prizes,
      last: last.map((m) => ({ res: m.res, my: m.my_total, opp: m.opp_total, nm: shownName(p.id, m.opp_pid, m.onm, m.ohid, blk), nat: m.onat, ovr: m.oovr, bot: /^bot[-:]/.test(String(m.opp_pid)), t: m.finished })), waiting: get("SELECT COUNT(*) n FROM matches WHERE pid=? AND status='wait'", p.id).n }];
  },
  // karakter değişikliği: 7 günde bir; hafta puanı sıfırlanır, lig yeni karakterin gücüne göre belirlenir
  bind(b, p) {
    const cid = cleanCid(b.cid), now = Date.now();
    if (!cid) return [400, { err: 'bad_cid' }];
    if (p.cid === cid) return [200, { ok: true, same: true }];
    if (now - (p.cid_at || 0) < SWITCH_MS) return [429, { err: 'too_soon', nextSwitch: (p.cid_at || 0) + SWITCH_MS }];
    if (get("SELECT COUNT(*) n FROM matches WHERE pid=? AND status='open' AND created>?", p.id, now - 30 * 60e3).n) return [409, { err: 'open_match' }];
    const ovr = clampI(b.ovr, 1, 99), week = weekOf();
    return txSafe(() => {
      // yarım kalmış maçlar eski karakterin hesabına sonuçlanır, sonra hafta sıfırlanır
      closeOpen(p, true);
      run('DELETE FROM standings WHERE week=? AND pid=?', week, p.id);
      run('UPDATE players SET cid=?, cid_at=?, since=?, nm=?, ovr=?, pos=?, c1=?, c2=?, nat=COALESCE(?, nat), tier=?, last=? WHERE id=?', cid, now, now, cleanName(b.nm), ovr, String(b.pos || 'FW').slice(0, 2), cleanColor(b.c1), cleanColor(b.c2), cleanNat(b.nat), tierOf(ovr), now, p.id);
      nameChanged(p.id, p.nm, cleanName(b.nm));
      const np = get('SELECT * FROM players WHERE id=?', p.id), st = ensureGroup(np, week);
      return [200, { ok: true, tier: st.tier, tierName: TIERS[st.tier], grp: st.grp, nextSwitch: now + SWITCH_MS }];
    });
  },
  // ödül alma: alınmamış bütün ödüller tek seferde; istemci kodu (n) ile tekrar istenirse aynı sonuç döner
  claim(b, p) {
    const n = /^[a-z0-9-]{8,40}$/i.test(String(b.n || '')) ? String(b.n) : null;
    if (n) {
      const prev = get('SELECT COUNT(*) c, COALESCE(SUM(amount),0) a, MAX(week) w FROM rewards WHERE pid=? AND claim_nonce=?', p.id, n);
      if (prev.c) { const last = get("SELECT * FROM rewards WHERE pid=? AND claim_nonce=? ORDER BY (week LIKE 'g-%'), week DESC LIMIT 1", p.id, n); return [200, { amount: prev.a, moved: last.week.startsWith('g-') ? 0 : last.moved, tier: last.tier, place: last.week.startsWith('g-') ? 0 : last.place || 0, again: true }]; }
    }
    return txSafe(() => {
      const rows = all("SELECT * FROM rewards WHERE pid=? AND claimed=0 ORDER BY (week LIKE 'g-%'), week DESC", p.id);
      if (!rows.length) return [200, { amount: 0 }];
      run('UPDATE rewards SET claimed=1, claim_nonce=? WHERE pid=? AND claimed=0', n, p.id);
      const amount = rows.reduce((a, r) => a + (r.amount || 0), 0), last = rows[0], g = last.week.startsWith('g-');
      return [200, { amount, moved: g ? 0 : last.moved, tier: last.tier, place: g ? 0 : last.place || 0, gift: rows.filter((r) => r.week.startsWith('g-')).reduce((a, r) => a + r.amount, 0) }];
    });
  },
  // ana ekrandan hediye (uygulama 1.0.41+): yalnız panelden gönderilen hediyeler; haftalık lig ödülü Teke Tek sayfasında alınır
  gifts(b, p) {
    const rows = all("SELECT amount, note FROM rewards WHERE pid=? AND claimed=0 AND week LIKE 'g-%' AND amount>0", p.id);
    return [200, { total: rows.reduce((a, r) => a + r.amount, 0), items: rows.map((r) => ({ amount: r.amount, note: r.note || '' })) }];
  },
  // hediye alma: istemci kodu (n) ile; aynı kodla tekrar istenirse aynı miktar döner (çift ödeme yok), Teke Tek ödül almayla aynı satırları kilitli işler
  claimg(b, p) {
    const n = /^[a-z0-9-]{8,40}$/i.test(String(b.n || '')) ? String(b.n) : null;
    if (!n) return [400, { err: 'bad' }];
    const prev = get('SELECT COUNT(*) c, COALESCE(SUM(amount),0) a FROM rewards WHERE pid=? AND claim_nonce=?', p.id, n);
    if (prev.c) return [200, { amount: prev.a, again: true }];
    return txSafe(() => {
      const rows = all("SELECT amount, note FROM rewards WHERE pid=? AND claimed=0 AND week LIKE 'g-%'", p.id);
      if (!rows.length) return [200, { amount: 0 }];
      run("UPDATE rewards SET claimed=1, claim_nonce=? WHERE pid=? AND claimed=0 AND week LIKE 'g-%'", n, p.id);
      return [200, { amount: rows.reduce((a, r) => a + (r.amount || 0), 0), note: rows[0].note || '' }];
    });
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
// puan, tablo ve güç puanı (çağıran işlem içinde)
function applyResult(week, p, res, total, oppOvr) {
  const pts = res === 'W' ? 3 : res === 'D' ? 1 : 0;
  run(`UPDATE standings SET pts=pts+?, w=w+?, d=d+?, l=l+?, played=played+1, sf=sf+? WHERE week=? AND pid=?`, pts, +(res === 'W'), +(res === 'D'), +(res === 'L'), total, week, p.id);
  const k = 24, exp = 1 / (1 + 10 ** (((oppOvr - p.ovr) * 8) / 400));
  run('UPDATE players SET mmr=mmr+? WHERE id=?', Math.round(k * ((res === 'W' ? 1 : res === 'D' ? 0.5 : 0) - exp)), p.id);
}
function insertRun(m, p, clean) {
  const total = clean.reduce((a, r) => a + r.s, 0), st = ensureGroup(p, m.week);
  const r = run('INSERT INTO runs (pid,week,seed,tier,ovr,rounds,total,created,fmt) VALUES (?,?,?,?,?,?,?,?,?)', p.id, m.week, m.seed, st.tier, p.ovr, JSON.stringify(clean), total, Date.now(), m.fmt || 1);
  return { id: Number(r.lastInsertRowid), total };
}
// açık maçı bitirir. Rakibi bot olan (eski istemci) maç hemen sonuçlanır. Eşleşmeli maçlarda oyun kaydedilir ve maç
// beklemeye geçer; iki taraf da bitirince ikisi birlikte sonuçlanır. Kimse katılmamış kendi maçı yarıda bırakıldıysa
// başkasına rakip olmaz, hemen botla sonuçlanır.
function finishMatch(m, p, clean) {
  if (!m.slot && !m.pair) return settle(m, p, clean);
  const mine = insertRun(m, p, clean);
  run("UPDATE matches SET status='wait', my_run=?, my_total=?, wt=? WHERE id=? AND status='open'", mine.id, mine.total, Date.now(), m.id);
  const a = get('SELECT * FROM matches WHERE id=?', m.id);
  if (a.pair) {
    const o = get('SELECT * FROM matches WHERE id=?', a.pair);
    if (o && o.status === 'wait' && o.my_run) resolvePair(a, o);
    else if (o && o.status === 'done' && o.my_run) resolveSlot(a, o.pid, o.my_run);
    else if (!o || o.status === 'void') resolveBot(a);
  } else if (played(clean) < ROUNDS) resolveBot(a);
  return [200, resultView(get('SELECT * FROM matches WHERE id=?', m.id))];
}
// rakibi bot olan maç (eski istemci)
function settle(m, p, clean) {
  const mine = insertRun(m, p, clean), total = mine.total;
  const opp = get('SELECT * FROM runs WHERE id=?', m.opp_run);
  const res = total > opp.total ? 'W' : total < opp.total ? 'L' : 'D';
  run("UPDATE matches SET status='done', my_run=?, my_total=?, opp_total=?, res=?, finished=? WHERE id=?", mine.id, total, opp.total, res, Date.now(), m.id);
  applyResult(m.week, p, res, total, opp.ovr);
  return [200, resultView(get('SELECT * FROM matches WHERE id=?', m.id))];
}
function resolvePair(a, o) { resolveSlot(a, o.pid, o.my_run); resolveSlot(o, a.pid, a.my_run); }
// bekleyen maçı rakibin oyunuyla sonuçlandırır; puan yalnız bu maçı başlatan karaktere yazılır (sonradan karakter değiştiyse yazılmaz)
function resolveSlot(a, oppPid, oppRun) {
  const or = get('SELECT * FROM runs WHERE id=?', oppRun);
  if (!or) return false;
  const res = a.my_total > or.total ? 'W' : a.my_total < or.total ? 'L' : 'D';
  const u = run("UPDATE matches SET status='done', opp_pid=?, opp_run=?, opp_total=?, res=?, finished=?, seen=0 WHERE id=? AND status='wait'", oppPid, oppRun, or.total, res, Date.now(), a.id);
  if (!u.changes) return false;
  const p = get('SELECT * FROM players WHERE id=?', a.pid);
  if (p && a.created >= (p.since || 0)) applyResult(a.week, p, res, a.my_total, or.ovr);
  return true;
}
// süresi dolan bekleyen maç: oyuncunun seviyesine göre ayarlanan bot (bot oyuncunun bu maçtaki puanını bilmez)
function resolveBot(a) {
  const p = get('SELECT * FROM players WHERE id=?', a.pid) || { id: a.pid, ovr: 50 };
  const bf = botRunFor(p, a.week, a.tier, a.seed);
  return resolveSlot(a, bf.pid, bf.run);
}
// bekleyen maç kapanışı (süre doldu ya da hafta bitti): eşi bittiyse onunla, eşi hâlâ oynuyorsa bekler, eşi yoksa bot
function resolveWait(a) {
  if (a.pair) {
    const o = get('SELECT * FROM matches WHERE id=?', a.pair);
    if (o && o.status === 'open') return false;
    if (o && o.status === 'wait' && o.my_run) { resolvePair(a, o); return true; }
    if (o && o.status === 'done' && o.my_run) return resolveSlot(a, o.pid, o.my_run);
  }
  return resolveBot(a);
}
// yarım kalan maçlar: STALE süresi geçince (ya da yeni maç başlatılınca) o ana kadarki puanla biter
const STALE = 10 * 60e3;
function closeOpen(p, all2) {
  const rows = all("SELECT * FROM matches WHERE pid=? AND status='open' AND fmt=?" + (all2 ? '' : ' AND created<?'), ...(all2 ? [p.id, FMT] : [p.id, FMT, Date.now() - STALE]));
  for (const m of rows) finishMatch(m, p, cleanRounds(parseProg(m.prog)));
  return rows.length;
}
// genel süpürme (en çok 20 sn'de bir): terk edilmiş açık maçlar biter, süresi dolan bekleyen maçlar botla sonuçlanır
let lastSweep = 0;
function sweep(force) {
  const now = Date.now();
  if (!force && now - lastSweep < 20e3 && now >= lastSweep) return;
  lastSweep = now;
  tx(() => {
    // canlı eşleşmede uzun süre ilerleme göndermeyen (uygulamayı kapatan) oyuncu: o ana kadarki puanla biter, rakibi beklemez
    const idle = all("SELECT * FROM matches WHERE status='open' AND fmt=? AND pair IS NOT NULL AND COALESCE(pg_at, created)<? ORDER BY created LIMIT 500", FMT, now - LIVE_IDLE);
    for (const m of idle.concat(all("SELECT * FROM matches WHERE status='open' AND fmt=? AND created<? ORDER BY created LIMIT 500", FMT, now - SWEEP_OPEN))) {
      if (get('SELECT status FROM matches WHERE id=?', m.id).status !== 'open') continue;
      const p = get('SELECT * FROM players WHERE id=?', m.pid);
      if (p) finishMatch(m, p, cleanRounds(parseProg(m.prog))); else run("UPDATE matches SET status='void' WHERE id=?", m.id);
    }
    for (const a of all("SELECT * FROM matches WHERE status='wait' AND wt<? ORDER BY wt LIMIT 500", now - WAIT_MS)) resolveWait(a);
  });
  payEvents();
}
function foeInfo(pid, ovr, viewer) {
  if (String(pid).startsWith('bot:')) return { nm: pid.slice(4), ovr, c1: '#5b6b8c', c2: '#ffffff', bot: true };
  const x = get('SELECT nm, hid, ovr, c1, c2, nat FROM players WHERE id=?', pid) || {};
  const blk = viewer ? get('SELECT 1 b FROM blocks WHERE by_pid=? AND pid=?', viewer, pid) : null;
  return { nm: shownName(viewer, pid, x.nm, x.hid, blk ? new Set([pid]) : null), ovr: ovr ?? x.ovr, c1: x.c1, c2: x.c2, nat: x.nat, bot: isBotId(pid), rk: isBotId(pid) ? undefined : rk(pid) };
}
// eşin şu ana kadarki bölümleri (oynanan kadarı) ya da bitmiş oyunu
function foeRounds(o) {
  if (o.my_run) { const r = get('SELECT rounds, total FROM runs WHERE id=?', o.my_run); return { rounds: JSON.parse(r.rounds), done: true, total: r.total }; }
  const c = cleanRounds(parseProg(o.prog)), n = played(c);
  return { rounds: c.slice(0, n), done: false, total: c.slice(0, n).reduce((a, x) => a + x.s, 0) };
}
function matchView(m) {
  const base = { mid: m.id, seed: m.seed, tier: m.tier, waitMin: WAIT_MS / 60e3 };
  if (m.opp_run) { const r = get('SELECT * FROM runs WHERE id=?', m.opp_run); return Object.assign(base, { opp: foeInfo(m.opp_pid, r.ovr, m.pid), oppRounds: JSON.parse(r.rounds), oppTotal: r.total, live: false }); }
  if (m.pair) { const o = get('SELECT * FROM matches WHERE id=?', m.pair), fr = foeRounds(o); return Object.assign(base, { opp: foeInfo(o.pid, null, m.pid), oppRounds: fr.rounds, oppTotal: fr.total, oppDone: fr.done, live: true }); }
  return Object.assign(base, { wait: true, opp: null, oppRounds: null, oppTotal: null, rematch: !!m.for_pid });
}
function liveView(m) {
  const o = m.pair ? get('SELECT * FROM matches WHERE id=?', m.pair) : null;
  const out = { mid: m.id, status: m.status, my: m.my_total, opp: null, oppRounds: [], oppDone: false };
  if (m.status === 'done') { const r = get('SELECT * FROM runs WHERE id=?', m.opp_run); Object.assign(out, { res: m.res, oppTotal: m.opp_total, opp: foeInfo(m.opp_pid, r && r.ovr, m.pid), oppRounds: r ? JSON.parse(r.rounds) : [], oppDone: true }); }
  else if (o) { const fr = foeRounds(o); Object.assign(out, { opp: foeInfo(o.pid, null, m.pid), oppRounds: fr.rounds, oppDone: fr.done, oppTotal: fr.total, oppLeft: o.status !== 'open' && !fr.done }); }
  if (m.status === 'wait') out.until = (m.wt || Date.now()) + WAIT_MS;
  return out;
}
function resultView(m) {
  if (m.status === 'wait') return { mid: m.id, pending: true, my: m.my_total, until: (m.wt || Date.now()) + WAIT_MS, waitMin: WAIT_MS / 60e3, live: !!m.pair };
  return { mid: m.id, res: m.res, my: m.my_total, opp: m.opp_total };
}

// ---------- yönetim paneli (yalnız okuma) ----------
// DUEL_ADMIN_KEY (en az 24 karakter) tanımlı değilse panel kapalıdır. Anahtar istek başlığında (X-Admin-Key) gelir.
const ADMIN_KEY = String(process.env.DUEL_ADMIN_KEY || '');
const adminOn = () => ADMIN_KEY.length >= 24;
function adminOk(req) {
  if (!adminOn()) return false;
  const a = crypto.createHash('sha256').update(String(req.headers['x-admin-key'] || '')).digest();
  const b = crypto.createHash('sha256').update(ADMIN_KEY).digest();
  return crypto.timingSafeEqual(a, b);
}
const adminFails = new Map(); // IP başına yanlış anahtar sayısı (dakikalık)
function adminLimited(ip) { const k = ip + ':' + Math.floor(Date.now() / 60e3); return (adminFails.get(k) || 0) >= 10; }
function adminFail(ip) { const k = ip + ':' + Math.floor(Date.now() / 60e3); adminFails.set(k, (adminFails.get(k) || 0) + 1); if (adminFails.size > 2000) adminFails.clear(); }
const ADMIN = {
  overview() {
    const week = weekOf(), day = dayOf();
    const one = (sql, ...a) => get(sql, ...a).n;
    return {
      week, day, weekEnd: weekEnd(week), botsOn: BOTS_ON, botOff: BOT_OFF,
      players: one("SELECT COUNT(*) n FROM players WHERE id NOT LIKE 'bot-%'"),
      activeWeek: one("SELECT COUNT(*) n FROM standings WHERE week=? AND pid NOT LIKE 'bot-%' AND played>0", week),
      activeToday: one("SELECT COUNT(DISTINCT pid) n FROM matches WHERE day=?", day),
      bots: one("SELECT COUNT(*) n FROM standings WHERE week=? AND pid LIKE 'bot-%'", week),
      matchesToday: one("SELECT COUNT(*) n FROM matches WHERE day=?", day),
      matchesWeek: one("SELECT COUNT(*) n FROM matches WHERE week=?", week),
      vsBotWeek: one("SELECT COUNT(*) n FROM matches WHERE week=? AND (opp_pid LIKE 'bot-%' OR opp_pid LIKE 'bot:%')", week),
      openMatches: one("SELECT COUNT(*) n FROM matches WHERE status='open'"),
      waitingMatches: one("SELECT COUNT(*) n FROM matches WHERE status='wait'"),
      pairedWeek: one("SELECT COUNT(*) n FROM matches WHERE week=? AND slot=1 AND status='done' AND opp_pid NOT LIKE 'bot%'", week),
      rewardsPending: get("SELECT COUNT(*) n, COALESCE(SUM(amount),0) s FROM rewards WHERE claimed=0 AND amount>0"),
      rewardsClaimed: get("SELECT COUNT(*) n, COALESCE(SUM(amount),0) s FROM rewards WHERE claimed=1 AND amount>0"),
      tiers: all("SELECT tier, COUNT(DISTINCT grp) groups, SUM(pid NOT LIKE 'bot-%') real, SUM(pid LIKE 'bot-%') bots, SUM(CASE WHEN pid NOT LIKE 'bot-%' AND played>0 THEN 1 ELSE 0 END) active FROM standings WHERE week=? GROUP BY tier ORDER BY tier", week),
    };
  },
  leagues(q) {
    const week = /^\d{4}-\d{2}-\d{2}$/.test(q.get('week') || '') ? q.get('week') : weekOf();
    const groups = all('SELECT tier, grp, COUNT(*) n, SUM(pid NOT LIKE \'bot-%\') real, SUM(pid LIKE \'bot-%\') bots, SUM(played) played FROM standings WHERE week=? GROUP BY tier, grp ORDER BY tier DESC, grp', week);
    for (const g of groups) {
      g.top = all(`SELECT s.pid, pl.nm, s.pts, s.played, s.w, s.d, s.l, s.sf FROM standings s JOIN players pl ON pl.id=s.pid WHERE s.week=? AND s.tier=? AND s.grp=? AND s.pid NOT LIKE 'bot-%' AND s.played>0 ORDER BY s.pts DESC, s.played ASC, s.sf DESC LIMIT 3`, week, g.tier, g.grp)
        .map((r, i) => Object.assign(r, { prize: REWARD[i][g.tier] }));
    }
    return { week, groups, weeks: all('SELECT DISTINCT week FROM standings ORDER BY week DESC LIMIT 12').map((x) => x.week) };
  },
  group(q) {
    const week = /^\d{4}-\d{2}-\d{2}$/.test(q.get('week') || '') ? q.get('week') : weekOf();
    const tier = clampI(q.get('tier'), 0, 3), grp = clampI(q.get('grp'), 1, 100000);
    const rows = all(`SELECT s.*, pl.nm, pl.ovr, pl.nat, (SELECT ROUND(AVG(my_total)) FROM matches m WHERE m.pid=s.pid AND m.week=s.week AND m.status='done') avg FROM standings s JOIN players pl ON pl.id=s.pid WHERE s.week=? AND s.tier=? AND s.grp=? ORDER BY s.pts DESC, s.played ASC, s.sf DESC`, week, tier, grp);
    return { week, tier, grp, rows: rows.map((r) => ({ pid: r.pid, bot: isBot(r.pid), nm: r.nm, ovr: r.ovr, nat: r.nat, pts: r.pts, played: r.played, w: r.w, d: r.d, l: r.l, sf: r.sf, avg: r.avg })) };
  },
  winners() {
    return { rows: all(`SELECT r.week, r.tier, r.place, r.amount, r.claimed, r.pid, pl.nm FROM rewards r JOIN players pl ON pl.id=r.pid WHERE r.amount>0 AND r.week NOT LIKE 'g-%' ORDER BY r.week DESC, r.tier DESC, r.place ASC LIMIT 500`) };
  },
  events() {
    return { items: eventsAll().map((e) => Object.assign(e, { top: eventRank(e, 15).map((x) => Object.assign(x, { nm: (get('SELECT nm FROM players WHERE id=?', x.pid) || {}).nm })) })), metrics: EV_METRICS, tiers: TIERS };
  },
  // gönderilen hediyeler
  gifts() {
    return { rows: all(`SELECT r.week code, r.amount, r.claimed, r.note, r.created, r.pid, pl.nm FROM rewards r JOIN players pl ON pl.id=r.pid WHERE r.week LIKE 'g-%' ORDER BY r.created DESC LIMIT 500`),
      total: get("SELECT COUNT(*) n, COALESCE(SUM(amount),0) s, COALESCE(SUM(CASE WHEN claimed=1 THEN amount END),0) c FROM rewards WHERE week LIKE 'g-%'") };
  },
  players(q) {
    const week = weekOf(), day = dayOf(), sort = { matches: 'wk DESC', wins: 'w DESC', avg: 'avg DESC', recent: 'p.last DESC' }[q.get('sort')] || 'wk DESC';
    const rows = all(`SELECT p.id, p.nm, p.ovr, p.tier, p.grp, p.nat, p.last, p.cid_at, p.created,
        (SELECT COUNT(*) FROM matches m WHERE m.pid=p.id AND m.day=?) td,
        (SELECT COUNT(*) FROM matches m WHERE m.pid=p.id AND m.week=?) wk,
        (SELECT COUNT(*) FROM matches m WHERE m.pid=p.id AND m.status='done') tot,
        (SELECT SUM(res='W') FROM matches m WHERE m.pid=p.id AND m.status='done') w,
        (SELECT SUM(res='D') FROM matches m WHERE m.pid=p.id AND m.status='done') d,
        (SELECT SUM(res='L') FROM matches m WHERE m.pid=p.id AND m.status='done') l,
        (SELECT ROUND(AVG(my_total)) FROM matches m WHERE m.pid=p.id AND m.status='done') avg,
        (SELECT MAX(my_total) FROM matches m WHERE m.pid=p.id AND m.status='done') best,
        (SELECT COALESCE(SUM(amount),0) FROM rewards r WHERE r.pid=p.id) won
      FROM players p WHERE p.id NOT LIKE 'bot-%'${q.get('q') ? ' AND (p.nm LIKE ? OR p.id LIKE ?)' : ''} ORDER BY ${sort} LIMIT 300`, day, week, ...(q.get('q') ? ['%' + String(q.get('q')).slice(0, 40) + '%', String(q.get('q')).slice(0, 40) + '%'] : []));
    return { rows };
  },
  // günlük gidişat: aktif/yeni oyuncu, maç, tutma (1. ve 7. gün), token ve reklam
  daily(q) {
    const n = clampI(q.get('days') || 30, 7, 90), today = dayOf(), DAY = 864e5;
    const days = []; for (let i = n - 1; i >= 0; i--) days.push(dayOf(Date.now() - i * DAY));
    const from = days[0], horizon = dayOf(Date.parse(from + 'T12:00:00Z') - 8 * DAY);
    const act = new Map(); // gün -> oyuncular
    for (const r of all("SELECT DISTINCT day, pid FROM matches WHERE day>=? AND pid NOT LIKE 'bot%'", horizon)) { if (!act.has(r.day)) act.set(r.day, new Set()); act.get(r.day).add(r.pid); }
    const cohort = new Map(); // ilk maç günü -> oyuncular
    for (const r of all("SELECT pid, MIN(day) d FROM matches WHERE pid NOT LIKE 'bot%' GROUP BY pid")) { if (!cohort.has(r.d)) cohort.set(r.d, []); cohort.get(r.d).push(r.pid); }
    const plus = (d, k) => dayOf(Date.parse(d + 'T12:00:00Z') - TR + k * DAY);
    const agg = new Map(all(`SELECT day, COUNT(*) m, COALESCE(SUM(fee),0) tok, SUM(ad=1) ads, SUM(ad IS NULL) adq, COUNT(DISTINCT CASE WHEN fee>0 THEN pid END) payers, SUM(slot=1) slots,
        SUM(status='done' AND res IS NOT NULL) done FROM matches WHERE day>=? GROUP BY day`, from).map((r) => [r.day, r]));
    const ret = (d, k) => { const c = cohort.get(d) || []; const t = plus(d, k); if (t > today || !c.length) return null; const s = act.get(t) || new Set(); return Math.round((100 * c.filter((x) => s.has(x)).length) / c.length); };
    const rows = days.map((d) => { const a = agg.get(d) || {}; const s = act.get(d) || new Set(); return { day: d, active: s.size, fresh: (cohort.get(d) || []).length, matches: a.m || 0, perPlayer: s.size ? +((a.m || 0) / s.size).toFixed(1) : 0,
      tok: a.tok || 0, ads: a.ads || 0, adUnknown: a.adq || 0, payers: a.payers || 0, d1: ret(d, 1), d7: ret(d, 7) }; });
    const weeks = all(`SELECT week, COUNT(*) m, COALESCE(SUM(fee),0) tok, SUM(ad=1) ads, COUNT(DISTINCT pid) players, COUNT(DISTINCT CASE WHEN fee>0 THEN pid END) payers FROM matches WHERE pid NOT LIKE 'bot%' GROUP BY week ORDER BY week DESC LIMIT 8`);
    for (const w of weeks) { const r = get('SELECT COALESCE(SUM(amount),0) s, COALESCE(SUM(CASE WHEN claimed=1 THEN amount ELSE 0 END),0) c FROM rewards WHERE week=?', w.week); w.prize = r.s; w.prizeClaimed = r.c; }
    return { rows, weeks, costs: COST, adOk: AD_OK };
  },
  // eşleşme sağlığı: bekleme süreleri, gerçek rakip / bot oranı, botun kazanma oranı
  matchmaking() {
    const week = weekOf(), since = Date.now() - 7 * 864e5;
    const now = get("SELECT COUNT(*) n, SUM(pair IS NOT NULL) playing, MIN(wt) oldest FROM matches WHERE status='wait'");
    const sl = all("SELECT opp_pid, res, finished - wt w, tier, my_run FROM matches WHERE slot=1 AND status='done' AND wt IS NOT NULL AND finished>?", since);
    const hum = sl.filter((r) => !/^bot/.test(r.opp_pid)), bot = sl.filter((r) => /^bot/.test(r.opp_pid));
    const ws = hum.map((r) => r.w).sort((a, b) => a - b), q = (p) => (ws.length ? Math.round(ws[Math.min(ws.length - 1, Math.floor(p * ws.length))] / 60e3) : null);
    const bucket = [['5 dk içinde', 0, 5], ['5-30 dk', 5, 30], ['30-60 dk', 30, 60], ['1-2 saat', 60, 121]].map(([l, a, b]) => ({ l, n: hum.filter((r) => r.w >= a * 60e3 && r.w < b * 60e3).length }));
    bucket.push({ l: 'Rakip çıkmadı (bot)', n: bot.length });
    const v2bot = get("SELECT COUNT(*) n, SUM(res='L') l FROM matches WHERE slot=0 AND pair IS NULL AND status='done' AND opp_pid LIKE 'bot%' AND finished>?", since);
    const taken = get("SELECT COUNT(*) n FROM matches WHERE slot=0 AND pair IS NOT NULL AND finished>?", since).n;
    const byTier = [0, 1, 2, 3].map((t) => { const a = sl.filter((r) => r.tier === t); return { tier: t, slots: a.length, human: a.filter((r) => !/^bot/.test(r.opp_pid)).length, groups: get('SELECT COUNT(DISTINCT grp) n FROM standings WHERE week=? AND tier=?', week, t).n,
      real: get("SELECT COUNT(*) n FROM standings WHERE week=? AND tier=? AND pid NOT LIKE 'bot-%' AND played>0", week, t).n }; });
    const ver = all("SELECT COALESCE(cv,2) v, COUNT(*) n FROM matches WHERE created>? GROUP BY v ORDER BY v", since);
    return { waitMin: WAIT_MS / 60e3, waiting: now.n || 0, playing: now.playing || 0, oldestMin: now.oldest ? Math.round((Date.now() - now.oldest) / 60e3) : 0,
      slots: sl.length, human: hum.length, bot: bot.length, humanPct: sl.length ? Math.round((100 * hum.length) / sl.length) : 0,
      medianMin: q(0.5), p90Min: q(0.9), buckets: bucket, botWinPct: bot.length ? Math.round((100 * bot.filter((r) => r.res === 'L').length) / bot.length) : null,
      oldClientBot: v2bot.n || 0, oldClientBotWinPct: v2bot.n ? Math.round((100 * (v2bot.l || 0)) / v2bot.n) : null, taken, byTier, versions: ver };
  },
  // oyuncu detayı: profil, maçlar, haftalar, ödüller, işaretler
  player(q) {
    const id = String(q.get('id') || '');
    const p = get('SELECT id, nm, ovr, pos, tier, grp, nat, mmr, created, last, cid_at, since FROM players WHERE id=?', id);
    if (!p) return { err: 'yok' };
    const ms = all(`SELECT m.id, m.day, m.created, m.finished, m.wt, m.status, m.slot, m.pair, m.my_total, m.opp_total, m.res, m.fee, m.ad, m.cv, m.prog, m.opp_pid, COALESCE(op.nm, substr(m.opp_pid, 5)) onm
      FROM matches m LEFT JOIN players op ON op.id=m.opp_pid WHERE m.pid=? ORDER BY m.created DESC LIMIT 150`, id)
      .map((m) => ({ day: m.day, t: m.created, dur: m.finished && m.status === 'done' && !m.slot ? Math.round((m.finished - m.created) / 1000) : m.wt ? Math.round((m.wt - m.created) / 1000) : null,
        status: m.status, kind: m.slot ? 'Kendi maçı (rakip bekledi)' : m.pair ? 'Bekleyen maçı aldı' : /^bot/.test(String(m.opp_pid)) ? 'Bot (eski sürüm)' : 'Diğer',
        opp: m.onm, oppBot: /^bot/.test(String(m.opp_pid)), my: m.my_total, op: m.opp_total, res: m.res, fee: m.fee, ad: m.ad, cv: m.cv, waitMin: m.slot && m.wt && m.finished && m.status === 'done' ? Math.round((m.finished - m.wt) / 60e3) : null }));
    const tot = get("SELECT COUNT(*) n, SUM(res='W') w, SUM(res='D') d, SUM(res='L') l, ROUND(AVG(my_total)) avg, MAX(my_total) best, COALESCE(SUM(fee),0) tok, SUM(ad=1) ads FROM matches WHERE pid=? AND status='done'", id);
    const weeks = all('SELECT week, tier, grp, pts, played, w, d, l, sf FROM standings WHERE pid=? ORDER BY week DESC LIMIT 12', id);
    const rewards = all('SELECT week, tier, place, amount, moved, claimed FROM rewards WHERE pid=? ORDER BY week DESC LIMIT 20', id);
    const opps = all("SELECT COALESCE(op.nm, substr(m.opp_pid,5)) nm, m.opp_pid, COUNT(*) n, SUM(m.res='W') w FROM matches m LEFT JOIN players op ON op.id=m.opp_pid WHERE m.pid=? AND m.status='done' AND m.opp_pid NOT LIKE 'bot%' GROUP BY m.opp_pid ORDER BY n DESC LIMIT 10", id);
    const flags = ADMIN.suspicious().rows.filter((r) => r.pid === id).map((r) => r.why);
    p.reps = get('SELECT COUNT(*) n FROM reports WHERE pid=?', id).n; p.blocks = get('SELECT COUNT(*) n FROM blocks WHERE pid=?', id).n;
    const n2 = get('SELECT hid, nm_bad, nm_hide FROM players WHERE id=?', id); Object.assign(p, n2, { shown: n2.hid ? anonName(id) : p.nm });
    return { p, tot, matches: ms, weeks, rewards, opps, flags };
  },
  config() {
    let log = []; try { log = JSON.parse(meta('cfglog') || '[]'); } catch (e) { log = []; }
    let c = {}; try { c = JSON.parse(meta('cfg') || '{}') || {}; } catch (e) { c = {}; }
    return { reward: REWARD, rewardDef: REWARD_DEF, ann: ANN, annNow: annNow(), log, tiers: TIERS,
      game: { costs: COST, adOk: AD_OK, waitMin: WAIT_MS / 60e3, live: LIVE_ON, rematch: RM_ON, bots: BOTS_ON, botWin: BOT_WIN, reportHide: REPORT_HIDE },
      gameDef: { costs: COST_DEF, adOk: AD_DEF, waitMin: WAIT_DEF, live: LIVE_ENV, rematch: RM_ENV, bots: BOTS_ENV, botWin: 0.21, reportHide: 3 }, gameSaved: c.game || null, botsEnvOff: !BOTS_ENV };
  },
  // adlar: süzgece takılan, bildirilen, gizlenen
  names() {
    return { rows: all(`SELECT p.id, p.nm, p.hid, p.nm_bad, p.nm_hide, p.last, (SELECT COUNT(*) FROM reports r WHERE r.pid=p.id) reps,
        (SELECT COUNT(*) FROM blocks b WHERE b.pid=p.id) blocks FROM players p WHERE p.id NOT LIKE 'bot-%' AND (p.hid=1 OR p.nm_bad=1 OR p.nm_hide<>0 OR reps>0 OR blocks>0) ORDER BY reps DESC, p.last DESC LIMIT 300`) };
  },
  // şüpheli işaretler: her biri nedeniyle
  suspicious() {
    const out = [];
    const add = (r, why) => out.push({ pid: r.pid || r.id, nm: r.nm, why });
    for (const r of all(`SELECT m.pid, pl.nm, COUNT(*) n, AVG(m.my_total) a FROM matches m JOIN players pl ON pl.id=m.pid WHERE m.status='done' AND m.fmt=? GROUP BY m.pid HAVING n>=5 AND a>=880`, FMT)) add(r, `Çok yüksek ortalama: ${Math.round(r.a)} / 1000 (${r.n} maç)`);
    for (const r of all(`SELECT m.pid, pl.nm, COUNT(*) n, AVG((m.finished-m.created)/1000.0) t FROM matches m JOIN players pl ON pl.id=m.pid WHERE m.status='done' AND m.fmt=? AND (m.prog IS NULL OR m.prog<>'[]') GROUP BY m.pid HAVING n>=5 AND t<25`, FMT)) add(r, `Maçlar çok hızlı bitiyor: ortalama ${Math.round(r.t)} sn (${r.n} maç)`);
    for (const r of all(`SELECT m.pid, pl.nm, COUNT(*) n, SUM(m.res='W') w FROM matches m JOIN players pl ON pl.id=m.pid WHERE m.status='done' GROUP BY m.pid HAVING n>=20 AND w*1.0/n>=0.95`)) add(r, `Kazanma oranı %${Math.round((100 * r.w) / r.n)} (${r.n} maç)`);
    for (const r of all(`SELECT r.pid, pl.nm, COUNT(*) n, SUM(r.total) t FROM runs r JOIN players pl ON pl.id=r.pid WHERE r.bot=0 AND r.fmt=? AND r.total>=950 GROUP BY r.pid HAVING n>=3`, FMT)) add(r, `${r.n} maçta 950+ puan`);
    for (const r of all(`SELECT p.id, p.nm, p.cid_at FROM players p WHERE p.id NOT LIKE 'bot-%' AND p.cid_at>?`, Date.now() - 30 * 864e5)) add(r, 'Son 30 günde karakter değiştirdi');
    return { rows: out };
  },
};
const ADMIN_HTML = `<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Teke Tek · Yönetim</title>
<style>
:root{color-scheme:dark;--bg:#070b19;--bg2:#0c1330;--panel:#111a3d;--panel2:#16214b;--line:#26315f;--line2:#1d2750;--ink:#eef1fb;--mut:#97a3c9;--gold:#ffcf3f;--gold2:#ffb21a;--blue:#6ea8ff;--green:#5ee0a0;--red:#ff7b80;--violet:#b48cff}
*{box-sizing:border-box}
body{margin:0;font:14px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--ink);background:radial-gradient(1200px 500px at 85% -10%,rgba(110,168,255,.14),transparent 60%),radial-gradient(900px 420px at -10% 0%,rgba(255,207,63,.10),transparent 55%),var(--bg);background-attachment:fixed;min-height:100vh}
header{position:sticky;top:0;z-index:5;display:flex;align-items:center;gap:14px;padding:10px max(16px,env(safe-area-inset-left)) 10px max(16px,env(safe-area-inset-right));background:rgba(9,14,36,.86);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border-bottom:1px solid var(--line2)}
.brand{display:flex;align-items:center;gap:10px;flex:none}.brand i{width:34px;height:34px;border-radius:10px;display:grid;place-items:center;font-style:normal;font-size:18px;background:linear-gradient(135deg,var(--gold),#ff8a3d);box-shadow:0 6px 18px rgba(255,178,26,.35)}
.brand b{font-size:15px;letter-spacing:.02em;line-height:1.15}.brand b small{display:block;font-size:11px;font-weight:600;color:var(--mut);letter-spacing:.08em;text-transform:uppercase}
nav{display:flex;gap:4px;overflow-x:auto;scrollbar-width:none;flex:1;min-width:0;padding:2px}nav::-webkit-scrollbar{display:none}
nav button{flex:none;border:0;background:transparent;color:var(--mut);padding:8px 12px;border-radius:10px;font-weight:600;white-space:nowrap}nav button:hover{background:rgba(255,255,255,.06);color:var(--ink)}
nav button.on{background:linear-gradient(135deg,var(--gold),var(--gold2));color:#1d1300;box-shadow:0 4px 14px rgba(255,190,40,.28)}
#out{flex:none;background:transparent;border:1px solid var(--line);color:var(--mut)}
button,select,input{font:inherit;border-radius:10px;border:1px solid var(--line);background:var(--panel2);color:var(--ink);padding:8px 12px;outline:none;transition:border-color .15s,box-shadow .15s,background .15s}
input:focus,select:focus{border-color:var(--blue);box-shadow:0 0 0 3px rgba(110,168,255,.2)}
button{cursor:pointer;font-weight:600}button:hover{border-color:#3b4a88}button:disabled{opacity:.55;cursor:default}
button.on{background:linear-gradient(135deg,var(--gold),var(--gold2));color:#1d1300;border-color:transparent}button.warn{background:rgba(255,123,128,.08);border-color:rgba(255,123,128,.55);color:#ffc0c2}
main{padding:20px max(16px,env(safe-area-inset-left)) 48px;max-width:1280px;margin:0 auto}
h2{display:flex;align-items:center;gap:10px;font-size:16px;margin:26px 0 12px}h2::before{content:"";width:4px;height:18px;border-radius:4px;background:linear-gradient(var(--gold),var(--gold2))}
.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:12px;margin-bottom:18px}
.card{position:relative;overflow:hidden;background:linear-gradient(180deg,var(--panel2),var(--panel));border:1px solid var(--line2);border-radius:16px;padding:14px 16px 13px;box-shadow:0 8px 24px rgba(0,0,0,.25)}
.card::before{content:"";position:absolute;inset:0 0 auto 0;height:3px;background:var(--acc,var(--blue))}
.card:nth-child(5n+1){--acc:var(--gold)}.card:nth-child(5n+2){--acc:var(--blue)}.card:nth-child(5n+3){--acc:var(--green)}.card:nth-child(5n+4){--acc:var(--violet)}.card:nth-child(5n+5){--acc:#ff9a5c}
.card small{display:block;color:var(--mut);font-size:12px;font-weight:600;letter-spacing:.02em}.card b{display:block;font-size:26px;line-height:1.2;margin-top:4px;font-variant-numeric:tabular-nums}.card i{display:block;font-style:normal;font-size:12px;color:var(--mut);margin-top:2px}
.tw{overflow-x:auto;margin-bottom:20px;background:var(--panel);border:1px solid var(--line2);border-radius:14px}
table{border-collapse:collapse;width:100%;min-width:560px}th,td{text-align:left;padding:9px 12px;white-space:nowrap}
thead th{position:sticky;top:0;background:#141e46;font-size:11px;font-weight:700;color:var(--mut);text-transform:uppercase;letter-spacing:.06em;border-bottom:1px solid var(--line)}
tbody tr{border-bottom:1px solid var(--line2)}tbody tr:last-child{border-bottom:0}tbody tr:nth-child(even){background:rgba(255,255,255,.018)}tbody tr:hover{background:rgba(110,168,255,.07)}
td input{padding:6px 10px}tr.bot td{opacity:.45}
a{color:var(--blue);cursor:pointer;font-weight:600;text-decoration:none}a:hover{text-decoration:underline}
.flag{color:var(--red)}.ok{color:var(--green)}.muted{color:var(--mut)}p.muted{max-width:860px}
.charts{display:grid;grid-template-columns:repeat(auto-fill,minmax(520px,1fr));gap:14px;margin-bottom:14px}
.chart{background:linear-gradient(180deg,var(--panel2),var(--panel));border:1px solid var(--line2);border-radius:16px;padding:12px 14px 10px}.chart b{font-size:13px}.chart svg{width:100%;height:auto;display:block;margin-top:6px}.chart .muted span{font-size:12px;font-weight:600}
.bar{display:flex;align-items:center;gap:10px;margin:6px 0}.bar span{width:170px;color:var(--mut);font-weight:600}.bar i{display:block;height:16px;border-radius:6px;background:linear-gradient(90deg,var(--gold2),var(--gold))}.bar b{font-variant-numeric:tabular-nums}
.row{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:12px}
label{display:inline-flex;align-items:center;gap:6px;padding:6px 10px;border:1px solid var(--line);border-radius:10px;background:var(--panel2);cursor:pointer}input[type=checkbox]{width:16px;height:16px;accent-color:var(--gold)}
.res-W{color:var(--green)}.res-L{color:var(--red)}.res-D{color:#ffd76a}
#login{max-width:420px;margin:12vh auto 0;padding:32px 28px;text-align:center;background:linear-gradient(180deg,var(--panel2),var(--panel));border:1px solid var(--line);border-radius:22px;box-shadow:0 20px 60px rgba(0,0,0,.45)}
#login .lg{width:64px;height:64px;margin:0 auto 14px;border-radius:18px;display:grid;place-items:center;font-size:32px;background:linear-gradient(135deg,var(--gold),#ff8a3d);box-shadow:0 10px 30px rgba(255,178,26,.35)}
#login h1{font-size:22px;margin:0 0 6px}#login input{width:100%;margin:16px 0 10px;padding:12px 14px;text-align:center}#login #go{width:100%;padding:12px;background:linear-gradient(135deg,var(--gold),var(--gold2));color:#1d1300;border:0}
${APP_CSS}
@media (max-width:720px){header{flex-wrap:wrap;gap:8px}.brand{flex:1}nav{order:3;flex-basis:100%}main{padding-top:14px}.cards{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.card b{font-size:20px}.charts{grid-template-columns:1fr}.bar span{width:120px}h2{font-size:15px}}
</style></head><body>
<div id="login"><div class="lg">⚽</div><h1>Teke Tek · Yönetim</h1><p class="muted">Coolify'daki DUEL_ADMIN_KEY değerini gir. Anahtar yalnız bu tarayıcı sekmesinde tutulur.</p><input id="key" type="password" autocomplete="off" placeholder="Yönetim anahtarı"><button id="go">Giriş yap</button><p id="err" class="flag"></p></div>
<div id="app" hidden><header><div class="brand"><i>⚽</i><b>Teke Tek<small>Yönetim</small></b></div><nav><span class="navsep first">Teke Tek</span><button data-v="overview" class="on">Genel</button><button data-v="daily">Günlük</button><button data-v="matchmaking">Eşleşme</button><button data-v="leagues">Ligler</button><button data-v="winners">Kazananlar</button><button data-v="gifts">Hediye</button><button data-v="events">Etkinlik</button><button data-v="players">Oyuncular</button><button data-v="names">Adlar</button><button data-v="suspicious">Şüpheli</button><button data-v="config">Ayarlar</button>${APP_NAV}</nav><button id="out">Çıkış</button></header><main id="main"></main></div>
<script>
(function(){
const TIER=['Amatör','Profesyonel','Yıldız','Efsane'];
let KEY='';try{KEY=sessionStorage.getItem('ttk_admin')||'';}catch(e){}
const $=(s)=>document.querySelector(s);
function el(tag,attrs,kids){const e=document.createElement(tag);if(attrs)for(const k in attrs){if(k==='text')e.textContent=attrs[k];else if(k==='on')e.addEventListener('click',attrs[k]);else e.setAttribute(k,attrs[k]);}(kids||[]).forEach((c)=>e.appendChild(typeof c==='string'?document.createTextNode(c):c));return e;}
async function api(v,q,body){const r=await fetch('/admin/api/'+v+(q?'?'+q:''),body?{method:'POST',headers:{'X-Admin-Key':KEY,'Content-Type':'application/json'},body:JSON.stringify(body)}:{headers:{'X-Admin-Key':KEY}});if(r.status===401||r.status===403){logout('Anahtar hatalı');throw new Error('auth');}if(!r.ok)throw new Error('http '+r.status);return r.json();}
function table(cols,rows,rowCls){const t=el('table');const h=el('tr');cols.forEach((c)=>h.appendChild(el('th',{text:c[0]})));t.appendChild(el('thead',null,[h]));const b=el('tbody');rows.forEach((r)=>{const tr=el('tr',rowCls?{class:rowCls(r)||''}:null);cols.forEach((c)=>{const v=c[1](r);const td=el('td');if(v instanceof Node)td.appendChild(v);else td.textContent=v==null?'':String(v);tr.appendChild(td);});b.appendChild(tr);});t.appendChild(b);return el('div',{class:'tw'},[t]);}
const dt=(t)=>t?new Date(t).toLocaleString('tr-TR'):'';
const card=(l,v,sub)=>el('div',{class:'card'},[el('small',{text:l}),el('b',{text:String(v)})].concat(sub?[el('i',{text:sub})]:[]));
const who=(nm,id)=>el('a',{text:nm||'?',on:()=>show('player','id='+encodeURIComponent(id))});
const NS='http://www.w3.org/2000/svg';
function svg(tag,a){const e=document.createElementNS(NS,tag);for(const k in a)e.setAttribute(k,a[k]);return e;}
// çizgi/sütun grafik: series = [{name, color, vals, bars}]
let chN=0;
function chart(title,labels,series){const W=innerWidth<720?Math.max(300,Math.round(innerWidth-58)):560,H=W<500?180:190,pl=36,pr=40,pb=20,pt=14,id='cg'+(chN++);
 const last=series[0]&&series[0].vals.length?series[0].vals[series[0].vals.length-1]:null;
 const box=el('div',{class:'chart'},[el('div',{style:'display:flex;justify-content:space-between;align-items:baseline;gap:8px'},[el('b',{text:title}),el('span',{class:'muted',style:'font-size:12px',text:last==null?'':'Son: '+last})])]);
 const g=svg('svg',{viewBox:'0 0 '+W+' '+H,role:'img','aria-label':title});const defs=svg('defs',{});g.appendChild(defs);
 const max=Math.max(1,...series.flatMap((s)=>s.vals.map((v)=>v==null?0:v)));const x=(i)=>pl+(W-pl-pr)*(labels.length<2?0.5:i/(labels.length-1));const y=(v)=>H-pb-(H-pb-pt)*(v/max);
 for(let k=0;k<=2;k++){const v=Math.round(max*k/2);g.appendChild(svg('line',{x1:pl,x2:W-pr+10,y1:y(v),y2:y(v),stroke:k?'#1f2a55':'#2c3870','stroke-dasharray':k?'3 5':''}));const t=svg('text',{x:pl-8,y:y(v)+4,fill:'#8a93b8','font-size':11,'text-anchor':'end'});t.textContent=String(v);g.appendChild(t);}
 [0,Math.floor((labels.length-1)/2),labels.length-1].forEach((i,k)=>{if(labels[i]==null)return;const t=svg('text',{x:x(i),y:H-4,fill:'#8a93b8','font-size':11,'text-anchor':k===0?'start':k===2?'end':'middle'});t.textContent=labels[i].slice(5).replace('-','.');g.appendChild(t);});
 series.forEach((s,si)=>{const gid=id+'_'+si;const lg=svg('linearGradient',{id:gid,x1:0,y1:0,x2:0,y2:1});lg.appendChild(svg('stop',{offset:'0','stop-color':s.color,'stop-opacity':s.bars?1:.35}));lg.appendChild(svg('stop',{offset:'1','stop-color':s.color,'stop-opacity':s.bars?.55:0}));defs.appendChild(lg);
  if(s.bars){const bw=Math.max(3,(W-pl-pr)/labels.length*0.62);s.vals.forEach((v,i)=>{if(!v)return;const r=svg('rect',{x:x(i)-bw/2,y:y(v),width:bw,height:Math.max(1,H-pb-y(v)),rx:Math.min(3,bw/3),fill:'url(#'+gid+')'});const tt=svg('title',{});tt.textContent=labels[i]+': '+v;r.appendChild(tt);g.appendChild(r);});}
  else{const pts=[];s.vals.forEach((v,i)=>{if(v!=null)pts.push([x(i),y(v),v,i]);});if(!pts.length)return;
   const d=pts.map((p,k)=>(k?'L':'M')+p[0].toFixed(1)+','+p[1].toFixed(1)).join('');
   g.appendChild(svg('path',{d:d+'L'+pts[pts.length-1][0].toFixed(1)+','+(H-pb)+'L'+pts[0][0].toFixed(1)+','+(H-pb)+'Z',fill:'url(#'+gid+')'}));
   g.appendChild(svg('path',{d,fill:'none',stroke:s.color,'stroke-width':2.4,'stroke-linejoin':'round','stroke-linecap':'round'}));
   const lp=pts[pts.length-1];g.appendChild(svg('circle',{cx:lp[0],cy:lp[1],r:4,fill:s.color,stroke:'#0c1330','stroke-width':2}));const vt=svg('text',{x:lp[0]+7,y:lp[1]+4,fill:s.color,'font-size':11,'font-weight':700});vt.textContent=String(lp[2]);g.appendChild(vt);}});
 box.appendChild(g);box.appendChild(el('div',{class:'muted'},series.map((s)=>el('span',{style:'margin-right:14px;color:'+s.color,text:'● '+s.name}))));return box;}
const V={
 async overview(){const o=await api('overview');const m=$('#main');m.textContent='';
  m.appendChild(el('div',{class:'cards'},[card('Hafta',o.week),card('Gerçek oyuncu',o.players),card('Bu hafta aktif',o.activeWeek),card('Bugün aktif',o.activeToday),card('Bugün maç',o.matchesToday),card('Bu hafta maç',o.matchesWeek),card('Bu hafta bota karşı',o.vsBotWeek),card('Şu an oynanan',o.openMatches),card('Rakip bekleyen',o.waitingMatches),card('Bu hafta gerçek rakipli',o.pairedWeek),card('Bot (bu hafta)',o.bots+(o.botsOn?'':' · kapalı')),card('Bekleyen ödül',o.rewardsPending.n+' · '+o.rewardsPending.s+' ⭐'),card('Alınan ödül',o.rewardsClaimed.n+' · '+o.rewardsClaimed.s+' ⭐')]));
  m.appendChild(el('h2',{text:'Ligler (bu hafta)'}));m.appendChild(table([['Lig',(r)=>TIER[r.tier]],['Grup',(r)=>r.groups],['Gerçek',(r)=>r.real],['Aktif',(r)=>r.active],['Bot',(r)=>r.bots]],o.tiers));},
 async daily(q){const o=await api('daily',q||'days=30');const m=$('#main');m.textContent='';const R=o.rows,L=R.map((r)=>r.day),last=R[R.length-1]||{},w=o.weeks[0]||{};
  const s=el('select');[['14','Son 14 gün'],['30','Son 30 gün'],['60','Son 60 gün'],['90','Son 90 gün']].forEach(([v,t])=>s.appendChild(el('option',{value:v,text:t})));s.value=(new URLSearchParams(q||'days=30')).get('days')||'30';s.onchange=()=>V.daily('days='+s.value);m.appendChild(el('div',{class:'row'},['Dönem: ',s]));
  const avg=(k)=>{const v=R.slice(-7).map((r)=>r[k]).filter((x)=>x!=null);return v.length?Math.round(v.reduce((a,b)=>a+b,0)/v.length):'—';};
  m.appendChild(el('div',{class:'cards'},[card('Bugün aktif',last.active||0,'7 gün ort. '+avg('active')),card('Bugün yeni oyuncu',last.fresh||0,'7 gün ort. '+avg('fresh')),card('Bugün maç',last.matches||0,'oyuncu başına '+(last.perPlayer||0)),card('1. gün geri dönen',(avg('d1')==='—'?'—':avg('d1')+'%'),'son 7 günün ortalaması'),card('7. gün geri dönen',(avg('d7')==='—'?'—':avg('d7')+'%'),'son 7 günün ortalaması'),card('Bu hafta harcanan token',w.tok||0,'tahmini · '+(w.payers||0)+' kişi ücretli maç oynadı'),card('Bu hafta reklamlı maç',w.ads||0),card('Bu hafta dağıtılan ödül',(w.prize||0)+' ⭐','haftalık ilk 3')]));
  const c=el('div',{class:'charts'});m.appendChild(c);
  c.appendChild(chart('Aktif ve yeni oyuncu',L,[{name:'Aktif',color:'#ffcf3f',vals:R.map((r)=>r.active)},{name:'Yeni',color:'#7ee2a8',vals:R.map((r)=>r.fresh)}]));
  c.appendChild(chart('Maç sayısı',L,[{name:'Maç',color:'#8fb4ff',vals:R.map((r)=>r.matches),bars:true}]));
  c.appendChild(chart('Geri dönme (%)',L,[{name:'1. gün',color:'#ffcf3f',vals:R.map((r)=>r.d1)},{name:'7. gün',color:'#ff8a8c',vals:R.map((r)=>r.d7)}]));
  c.appendChild(chart('Token ve reklam',L,[{name:'Harcanan token (tahmini)',color:'#ffcf3f',vals:R.map((r)=>r.tok),bars:true},{name:'Reklamlı maç',color:'#7ee2a8',vals:R.map((r)=>r.ads)}]));
  m.appendChild(el('p',{class:'muted',text:'Token tahmini: günün kaçıncı maçı olduğuna göre ücret tablosundan ('+o.costs.join(', ')+'). 4. ve 5. maç reklamla açıldıysa 0 sayılır; eski sürümde bu bilinmez ve token sayılır. Geri dönme: o gün ilk kez Teke Tek oynayanların ertesi gün / 7 gün sonra tekrar oynama oranı.'}));
  m.appendChild(el('h2',{text:'Haftalar'}));m.appendChild(table([['Hafta',(r)=>r.week],['Oyuncu',(r)=>r.players],['Maç',(r)=>r.m],['Token (tahmini)',(r)=>r.tok],['Reklamlı maç',(r)=>r.ads],['Ücretli maç oynayan',(r)=>r.payers+' ('+(r.players?Math.round(100*r.payers/r.players):0)+'%)'],['Dağıtılan ödül',(r)=>r.prize+' ⭐'],['Alınan',(r)=>r.prizeClaimed+' ⭐']],o.weeks));
  m.appendChild(el('h2',{text:'Günler'}));m.appendChild(table([['Gün',(r)=>r.day],['Aktif',(r)=>r.active],['Yeni',(r)=>r.fresh],['Maç',(r)=>r.matches],['Oyuncu başı',(r)=>r.perPlayer],['Token',(r)=>r.tok],['Reklam',(r)=>r.ads],['Ücretli oynayan',(r)=>r.payers],['1. gün',(r)=>r.d1==null?'':r.d1+'%'],['7. gün',(r)=>r.d7==null?'':r.d7+'%']],R.slice().reverse(),(r)=>r.matches||r.active?'':'bot'));},
 async matchmaking(){const o=await api('matchmaking');const m=$('#main');m.textContent='';
  m.appendChild(el('div',{class:'cards'},[card('Rakip bekleyen (şu an)',o.waiting,o.playing+' tanesinde rakip oynuyor'),card('En eski bekleyen',o.oldestMin+' dk','sınır '+o.waitMin+' dk, sonra bot'),card('Gerçek rakip bulan',o.humanPct+'%',o.human+' / '+o.slots+' (son 7 gün)'),card('Ortanca bekleme',o.medianMin==null?'—':o.medianMin+' dk','%90: '+(o.p90Min==null?'—':o.p90Min+' dk')),card('Bota kalan',o.bot),card('Botun kazandığı',o.botWinPct==null?'—':o.botWinPct+'%','hedef ~%22'),card('Eski sürüm bot maçı',o.oldClientBot,o.oldClientBotWinPct==null?'':'bot kazandı %'+o.oldClientBotWinPct),card('Alınan maç (7 gün)',o.taken)]));
  m.appendChild(el('h2',{text:'Bekleme süresi (gerçek rakip)'}));const mx=Math.max(1,...o.buckets.map((b)=>b.n));o.buckets.forEach((b)=>m.appendChild(el('div',{class:'bar'},[el('span',{text:b.l}),el('i',{style:'width:'+Math.max(2,Math.round(300*b.n/mx))+'px'}),el('b',{text:String(b.n)})])));
  m.appendChild(el('h2',{text:'Liglere göre (son 7 gün)'}));m.appendChild(table([['Lig',(r)=>TIER[r.tier]],['Grup',(r)=>r.groups],['Bu hafta aktif gerçek oyuncu',(r)=>r.real],['Bekleyen maç',(r)=>r.slots],['Gerçek rakip',(r)=>r.human+(r.slots?' ('+Math.round(100*r.human/r.slots)+'%)':'')]],o.byTier));
  m.appendChild(el('h2',{text:'Uygulama sürümü (maçlar, 7 gün)'}));m.appendChild(table([['İstemci',(r)=>r.v>=3?'Yeni (v'+r.v+')':'Eski (v'+r.v+')'],['Maç',(r)=>r.n]],o.versions));},
 async leagues(q){const o=await api('leagues',q||'');const m=$('#main');m.textContent='';const sel=el('select');o.weeks.forEach((w)=>{const op=el('option',{value:w,text:w});if(w===o.week)op.selected=true;sel.appendChild(op);});sel.onchange=()=>V.leagues('week='+sel.value);m.appendChild(el('p',null,['Hafta: ',sel]));
  const top=(t,i,full)=>t[i]?el('span',null,[who(t[i].nm,t[i].pid),' ('+t[i].pts+' p'+(full?', '+t[i].played+' m':'')+') +'+t[i].prize]):'—';
  m.appendChild(table([['Lig',(r)=>TIER[r.tier]],['Grup',(r)=>el('a',{text:String(r.grp),on:()=>V.group('week='+o.week+'&tier='+r.tier+'&grp='+r.grp)})],['Gerçek',(r)=>r.real],['Bot',(r)=>r.bots],['Maç',(r)=>r.played],['1.',(r)=>top(r.top,0,true)],['2.',(r)=>top(r.top,1)],['3.',(r)=>top(r.top,2)]],o.groups));},
 async group(q){const o=await api('group',q);const m=$('#main');m.textContent='';m.appendChild(el('h2',{text:TIER[o.tier]+' '+o.grp+' · '+o.week}));m.appendChild(el('p',null,[el('a',{text:'← Ligler',on:()=>V.leagues('week='+o.week)})]));
  m.appendChild(table([['#',(r)=>o.rows.indexOf(r)+1],['Oyuncu',(r)=>r.bot?r.nm+' (bot)':who(r.nm,r.pid)],['Güç',(r)=>r.ovr],['Puan',(r)=>r.pts],['Maç',(r)=>r.played],['G-B-M',(r)=>r.w+'-'+r.d+'-'+r.l],['Toplam oyun puanı',(r)=>r.sf],['Ort.',(r)=>r.avg==null?'':r.avg]],o.rows,(r)=>r.bot?'bot':''));},
 async winners(){const o=await api('winners');const m=$('#main');m.textContent='';m.appendChild(table([['Hafta',(r)=>r.week],['Lig',(r)=>TIER[r.tier]],['Sıra',(r)=>r.place],['Oyuncu',(r)=>who(r.nm,r.pid)],['Ödül',(r)=>r.amount+' ⭐'],['Durum',(r)=>r.claimed?'Alındı':'Bekliyor']],o.rows));},
 async players(q){const o=await api('players',q||'');const m=$('#main');m.textContent='';const P0=new URLSearchParams(q||'');const s=el('select');[['matches','Bu hafta maç'],['wins','Galibiyet'],['avg','Ortalama puan'],['recent','Son görülme']].forEach(([v,t])=>s.appendChild(el('option',{value:v,text:t})));s.value=P0.get('sort')||'matches';
  const inp=el('input',{placeholder:'Ad ya da kimlik ara',value:P0.get('q')||''});const go=()=>V.players('sort='+s.value+(inp.value.trim()?'&q='+encodeURIComponent(inp.value.trim()):''));s.onchange=go;inp.addEventListener('keydown',(e)=>{if(e.key==='Enter')go();});
  m.appendChild(el('div',{class:'row'},[inp,el('button',{text:'Ara',on:go}),'Sırala: ',s]));
  m.appendChild(table([['Oyuncu',(r)=>who(r.nm,r.id)],['Lig',(r)=>TIER[r.tier]+' '+(r.grp||'')],['Güç',(r)=>r.ovr],['Bugün',(r)=>r.td],['Bu hafta',(r)=>r.wk],['Toplam',(r)=>r.tot],['G-B-M',(r)=>(r.w||0)+'-'+(r.d||0)+'-'+(r.l||0)],['Ort.',(r)=>r.avg==null?'':r.avg],['En iyi',(r)=>r.best==null?'':r.best],['Kazandığı ⭐',(r)=>r.won],['Son görülme',(r)=>dt(r.last)]],o.rows));},
 async player(q){const o=await api('player',q);const m=$('#main');m.textContent='';if(o.err){m.textContent='Oyuncu bulunamadı';return;}const p=o.p,t=o.tot;
  m.appendChild(el('p',null,[el('a',{text:'← Oyuncular',on:()=>show('players')})]));
  m.appendChild(el('h2',{text:p.nm+(p.hid?'  (başkalarına: '+p.shown+')':'')}));
  m.appendChild(el('div',{class:'cards'},[card('Lig',TIER[p.tier]+' '+(p.grp||'')),card('Güç',p.ovr),card('Maç',t.n||0,'G-B-M '+(t.w||0)+'-'+(t.d||0)+'-'+(t.l||0)),card('Ortalama',t.avg||0,'en iyi '+(t.best||0)),card('Harcadığı token',t.tok||0,'tahmini · reklamlı '+(t.ads||0)),card('Kayıt',dt(p.created)),card('Son görülme',dt(p.last)),card('Karakter değişikliği',p.cid_at?dt(p.cid_at):'yok'),card('Bildirim / engelleyen',p.reps+' / '+p.blocks)]));
  if(o.flags.length){m.appendChild(el('h2',{text:'İşaretler'}));o.flags.forEach((f)=>m.appendChild(el('p',{class:'flag',text:f})));}
  m.appendChild(el('h2',{text:'Ad'}));const st=el('span',{text:p.nm_hide===1?'Panelden gizlendi':p.nm_hide===-1?'Panelden onaylandı (görünür)':p.hid?'Otomatik gizli ('+(p.nm_bad?'süzgeç':'bildirim')+')':'Görünür'});
  const act=async(h)=>{await api('name','',{id:p.id,hide:h});V.player(q);};
  m.appendChild(el('div',{class:'row'},[st,el('button',{class:'warn',text:'Adı gizle',on:()=>act(1)}),el('button',{text:'Adı göster (onayla)',on:()=>act(-1)}),el('button',{text:'Otomatiğe bırak',on:()=>act(0)})]));
  {m.appendChild(el('h2',{text:'Token gönder'}));const a=el('input',{type:'number',min:'1',max:'500',value:'20',style:'width:80px'}),nt=el('input',{maxlength:'80',placeholder:'Not (isteğe bağlı)',style:'width:240px'}),gm=el('span',{class:'ok'});let gcode=Array.from(crypto.getRandomValues(new Uint8Array(8)),(x)=>x.toString(16).padStart(2,'0')).join('');
   m.appendChild(el('div',{class:'row'},[a,' ⭐ ',nt,el('button',{class:'on',text:'Gönder',on:async(ev)=>{ev.target.disabled=true;try{const r=await api('gift','',{id:p.id,amount:Math.round(Number(a.value)),note:nt.value,code:gcode});gm.className='ok';gm.textContent=r.sent?'Gönderildi':'Bu gönderim zaten yapılmıştı';gcode=Array.from(crypto.getRandomValues(new Uint8Array(8)),(x)=>x.toString(16).padStart(2,'0')).join('');}catch(e){gm.className='flag';gm.textContent='Gönderilemedi (1-500)';}ev.target.disabled=false;}}),gm]));}
  m.appendChild(el('h2',{text:'Son maçlar'}));m.appendChild(table([['Tarih',(r)=>dt(r.t)],['Tür',(r)=>r.kind],['Rakip',(r)=>r.opp?(r.oppBot?r.opp+' (bot)':r.opp):'—'],['Skor',(r)=>r.my==null?'':r.my+' – '+(r.op==null?'?':r.op)],['Sonuç',(r)=>el('b',{class:'res-'+(r.res||''),text:r.res==='W'?'G':r.res==='L'?'M':r.res==='D'?'B':r.status==='wait'?'rakip bekleniyor':r.status==='open'?'oynanıyor':''})],['Süre',(r)=>r.dur==null?'':r.dur+' sn'],['Bekleme',(r)=>r.waitMin==null?'':r.waitMin+' dk'],['Ücret',(r)=>r.ad===1?'reklam':r.fee==null?'':r.fee+' ⭐'],['Sürüm',(r)=>r.cv||'']],o.matches));
  m.appendChild(el('h2',{text:'En çok karşılaştığı'}));m.appendChild(table([['Rakip',(r)=>who(r.nm,r.opp_pid)],['Maç',(r)=>r.n],['Kazandığı',(r)=>r.w]],o.opps));
  m.appendChild(el('h2',{text:'Haftalar'}));m.appendChild(table([['Hafta',(r)=>r.week],['Lig',(r)=>TIER[r.tier]+' '+r.grp],['Puan',(r)=>r.pts],['Maç',(r)=>r.played],['G-B-M',(r)=>r.w+'-'+r.d+'-'+r.l]],o.weeks));
  m.appendChild(el('h2',{text:'Ödüller'}));m.appendChild(table([['Hafta',(r)=>r.week],['Lig',(r)=>TIER[r.tier]],['Sıra',(r)=>r.place||''],['Ödül',(r)=>r.amount+' ⭐'],['Durum',(r)=>r.claimed?'Alındı':'Bekliyor']],o.rewards));},
 async gifts(){const o=await api('gifts');const m=$('#main');m.textContent='';const code=()=>Array.from(crypto.getRandomValues(new Uint8Array(8)),(x)=>x.toString(16).padStart(2,'0')).join('');
  m.appendChild(el('h2',{text:'Çekiliş'}));const msg=el('p',{class:'ok'});
  const minM=el('input',{type:'number',min:'0',max:'70',value:'1',style:'width:70px'}),tier=el('select'),cnt=el('input',{type:'number',min:'1',max:'100',value:'10',style:'width:70px'}),amt=el('input',{type:'number',min:'1',max:'500',value:'20',style:'width:80px'}),note=el('input',{maxlength:'80',placeholder:'Oyuncuya not (ör. Haftanın çekilişi!)',style:'width:260px'});
  [['','Tüm ligler'],['0','Amatör'],['1','Profesyonel'],['2','Yıldız'],['3','Efsane']].forEach(([v,t])=>tier.appendChild(el('option',{value:v,text:t})));
  m.appendChild(el('div',{class:'row'},['Bu hafta en az ',minM,' maç oynayanlar · ',tier,' · Kazanan: ',cnt,' · Kişi başı ⭐: ',amt]));m.appendChild(el('div',{class:'row'},[note]));
  const body=()=>({minMatches:Number(minM.value),tier:tier.value===''?null:Number(tier.value),count:Math.round(Number(cnt.value)),amount:Math.round(Number(amt.value)),note:note.value});
  let pend=null;const conf=el('div',{class:'row'});
  const prev=async()=>{try{const r=await api('draw','',Object.assign(body(),{preview:1,code:code()}));pend=Object.assign(body(),{code:code()});conf.textContent='';conf.appendChild(el('span',{text:'Havuzda '+r.pool+' oyuncu var. '+Math.min(r.pool,pend.count)+' kişiye '+pend.amount+' ⭐ gönderilecek (toplam '+Math.min(r.pool,pend.count)*pend.amount+' ⭐). '}));conf.appendChild(el('button',{class:'on',text:'Onayla ve gönder',on:send}));}catch(e){msg.className='flag';msg.textContent='Geçersiz: kazanan 1-100, miktar 1-500';}};
  const send=async()=>{if(!pend)return;const b=pend;pend=null;conf.textContent='Gönderiliyor…';try{const r=await api('draw','',b);conf.textContent='';msg.className='ok';msg.textContent='Gönderildi: '+r.sent+' kişi — '+r.winners.join(', ');setTimeout(()=>V.gifts(),2500);}catch(e){conf.textContent='';msg.className='flag';msg.textContent='Gönderilemedi';}};
  m.appendChild(el('div',{class:'row'},[el('button',{text:'Önizle',on:prev})]));m.appendChild(conf);m.appendChild(msg);
  m.appendChild(el('p',{class:'muted',text:'Tek bir oyuncuya göndermek için: Oyuncular → oyuncuya tıkla → Token gönder. Oyuncu Teke Tek sayfasını açınca hediyeyi görür ve tek dokunuşla alır; bağlantı kopsa da kaybolmaz, iki kez verilmez.'}));
  m.appendChild(el('h2',{text:'Gönderilen hediyeler · '+o.total.n+' · '+o.total.s+' ⭐ (alınan '+o.total.c+' ⭐)'}));m.appendChild(table([['Zaman',(r)=>dt(r.created)],['Oyuncu',(r)=>who(r.nm,r.pid)],['⭐',(r)=>r.amount],['Not',(r)=>r.note||''],['Durum',(r)=>r.claimed?'Alındı':'Bekliyor']],o.rows));},
 async events(){const o=await api('events');const m=$('#main');m.textContent='';const ML={best:'En yüksek tek maç puanı',wins:'En çok galibiyet',points:'En çok puan (G=3, B=1)',goals:'En çok gol',matches:'En çok maç'};const msg=el('p',{class:'ok'});
  m.appendChild(el('h2',{text:'Yeni etkinlik'}));
  const tr=el('input',{maxlength:'60',placeholder:'Ad (Türkçe) ör. Hafta Sonu Gol Kralı',style:'width:300px'}),en=el('input',{maxlength:'60',placeholder:'Name (English)',style:'width:300px'}),met=el('select'),tier=el('select'),from=el('input',{type:'datetime-local'}),to=el('input',{type:'datetime-local'}),minM=el('input',{type:'number',min:'1',max:'100',value:'1',style:'width:70px'}),pr=el('input',{value:'100, 50, 25',style:'width:220px'});
  Object.entries(ML).forEach(([k,v])=>met.appendChild(el('option',{value:k,text:v})));[['','Tüm ligler'],['0','Amatör'],['1','Profesyonel'],['2','Yıldız'],['3','Efsane']].forEach(([v,t])=>tier.appendChild(el('option',{value:v,text:t})));
  const loc=(t)=>{const d=new Date(t);d.setMinutes(d.getMinutes()-d.getTimezoneOffset());return d.toISOString().slice(0,16);};from.value=loc(Date.now());to.value=loc(Date.now()+2*864e5);
  m.appendChild(el('div',{class:'row'},[tr,en]));m.appendChild(el('div',{class:'row'},['Ölçüt: ',met,' Lig: ',tier,' En az maç: ',minM]));m.appendChild(el('div',{class:'row'},['Başlangıç: ',from,' Bitiş: ',to]));m.appendChild(el('div',{class:'row'},['Ödüller (sırayla 1., 2., 3. …, token): ',pr]));
  let ecode=Array.from(crypto.getRandomValues(new Uint8Array(6)),(x)=>x.toString(16).padStart(2,'0')).join('');
  m.appendChild(el('div',{class:'row'},[el('button',{class:'on',text:'Etkinliği başlat',on:async()=>{try{await api('event','',{code:ecode,tr:tr.value,en:en.value,metric:met.value,tier:tier.value===''?null:Number(tier.value),minMatches:Number(minM.value),from:Date.parse(from.value),to:Date.parse(to.value),prizes:pr.value.split(/[ ,;]+/).filter(Boolean).map(Number)});V.events();}catch(e){msg.className='flag';msg.textContent='Kaydedilemedi: ad, ölçüt, zaman (en çok 31 gün, bitiş gelecekte), ödüller 1-10 sıra × 0-500';}}}),msg]));
  m.appendChild(el('p',{class:'muted',text:'Etkinlik süresince oynanan Teke Tek maçları sayılır. Bitince ödüller sıradakilere kendiliğinden hediye olarak gider (oyuncu Teke Tek sayfasını açınca alır). Eşitlikte daha az maçla ulaşan, sonra önce ulaşan öne geçer.'}));
  o.items.forEach((e)=>{const now=Date.now(),stt=e.paid?'Bitti · ödüller dağıtıldı':now<e.from?'Başlamadı':now>e.to?'Bitti · ödüller dağıtılıyor':'Sürüyor';
   m.appendChild(el('h2',{text:(e.tr||e.en)+' · '+stt}));m.appendChild(el('p',{class:'muted',text:ML[e.metric]+' · '+(e.tier==null?'tüm ligler':o.tiers[e.tier])+' · en az '+e.minMatches+' maç · '+dt(e.from)+' → '+dt(e.to)+' · ödüller '+e.prizes.join(' / ')}));
   if(!e.paid)m.appendChild(el('button',{class:'warn',text:'İptal et',on:async()=>{await api('event','',{cancel:e.id});V.events();}}));
   m.appendChild(table([['#',(r)=>e.top.indexOf(r)+1],['Oyuncu',(r)=>who(r.nm,r.pid)],['Değer',(r)=>r.v],['Maç',(r)=>r.n],['Ödül',(r)=>(e.prizes[e.top.indexOf(r)]||0)+' ⭐']],e.top));});},
 async names(){const o=await api('names');const m=$('#main');m.textContent='';m.appendChild(el('p',{class:'muted',text:'Süzgece takılan, bildirilen ya da engellenen adlar. Gizli ad başkalarına "Oyuncu ####" görünür; kişi kendi adını görür. 3 farklı kişi bildirince ad kendiliğinden gizlenir.'}));
  if(!o.rows.length){m.appendChild(el('p',{class:'muted',text:'Şu an bir şey yok.'}));return;}
  const act=async(id,h)=>{await api('name','',{id,hide:h});V.names();};
  m.appendChild(table([['Ad',(r)=>who(r.nm,r.id)],['Durum',(r)=>el('span',{class:r.hid?'flag':'ok',text:r.nm_hide===1?'Gizlendi (panel)':r.nm_hide===-1?'Onaylandı (panel)':r.hid?'Gizli ('+(r.nm_bad?'süzgeç':'bildirim')+')':'Görünür'})],['Bildirim',(r)=>r.reps],['Engelleyen',(r)=>r.blocks],['Son görülme',(r)=>dt(r.last)],['',(r)=>el('span',null,[el('button',{class:'warn',text:'Gizle',on:()=>act(r.id,1)}),' ',el('button',{text:'Göster',on:()=>act(r.id,-1)}),' ',el('button',{text:'Otomatik',on:()=>act(r.id,0)})])]],o.rows));},
 async config(){const o=await api('config');const m=$('#main');m.textContent='';const msg=el('p',{class:'ok'});
  m.appendChild(el('h2',{text:'Duyuru şeridi (Teke Tek sayfasının üstünde)'}));
  const a=o.ann||{};const tr=el('input',{maxlength:'160',style:'width:100%;box-sizing:border-box',placeholder:'Türkçe metin (en çok 160 karakter)',value:a.tr||''});const en=el('input',{maxlength:'160',style:'width:100%;box-sizing:border-box',placeholder:'English text (diğer dillerde bu görünür; boşsa Türkçesi)',value:a.en||''});
  const kind=el('select');[['info','Mavi (bilgi)'],['gold','Altın (ödül/etkinlik)'],['red','Kırmızı (önemli)']].forEach(([v,t])=>kind.appendChild(el('option',{value:v,text:t})));kind.value=a.kind||'info';
  const loc=(t)=>{if(!t)return'';const d=new Date(t);d.setMinutes(d.getMinutes()-d.getTimezoneOffset());return d.toISOString().slice(0,16);};
  const from=el('input',{type:'datetime-local',value:loc(a.from)}),to=el('input',{type:'datetime-local',value:loc(a.to)});
  const prev=el('div',{style:'margin:8px 0;padding:10px 12px;border-radius:10px;font-weight:600'});const paint=()=>{prev.textContent=tr.value||en.value||'(önizleme)';prev.style.background=kind.value==='gold'?'#3a2d05':kind.value==='red'?'#3a0c12':'#0c2547';prev.style.color=kind.value==='gold'?'#ffd76a':kind.value==='red'?'#ffb3b4':'#9cc3ff';};[tr,en,kind].forEach((x)=>x.addEventListener('input',paint));paint();
  m.appendChild(el('div',null,[tr]));m.appendChild(el('div',{style:'margin-top:6px'},[en]));m.appendChild(el('div',{class:'row',style:'margin-top:6px'},['Renk: ',kind,' Başlangıç: ',from,' Bitiş: ',to]));m.appendChild(prev);
  m.appendChild(el('p',{class:'muted',text:o.annNow?'Şu an oyunda görünüyor.':o.ann?'Kayıtlı ama şu an görünmüyor (zaman aralığı dışında).':'Şu an duyuru yok.'}));
  const saveAnn=async()=>{try{await api('config','',{ann:{tr:tr.value,en:en.value,kind:kind.value,from:from.value?Date.parse(from.value):0,to:to.value?Date.parse(to.value):0}});V.config();}catch(e){msg.className='flag';msg.textContent='Kaydedilemedi';}};
  m.appendChild(el('div',{class:'row'},[el('button',{class:'on',text:'Duyuruyu yayınla',on:saveAnn}),el('button',{class:'warn',text:'Duyuruyu kaldır',on:async()=>{await api('config','',{ann:null});V.config();}})]));
  m.appendChild(el('h2',{text:'Oyun ayarları'}));const g=o.game;
  const costs=el('input',{style:'width:100%;box-sizing:border-box',value:g.costs.join(', ')});const ads=el('input',{style:'width:160px',value:g.adOk.map((x)=>x+1).join(', ')});
  const wait=el('input',{type:'number',min:'10',max:'720',step:'5',style:'width:90px',value:String(g.waitMin)});const bw=el('input',{type:'number',min:'10',max:'40',step:'1',style:'width:80px',value:String(Math.round(g.botWin*100))});const rh=el('input',{type:'number',min:'2',max:'20',step:'1',style:'width:70px',value:String(g.reportHide)});
  const chk=(v)=>{const c=el('input',{type:'checkbox'});c.checked=!!v;return c;};const live=chk(g.live),rm=chk(g.rematch),bots=chk(g.bots);
  m.appendChild(el('div',null,['Maç ücretleri (token, sırayla; kaç tane yazarsan günde o kadar maç): ',costs]));
  m.appendChild(el('div',{class:'row',style:'margin-top:8px'},['Reklamla da açılabilen maçlar (kaçıncı maç): ',ads,' Rakip bekleme (dk): ',wait,' Botun kazanma hedefi (%): ',bw,' Adı gizlemek için bildirim: ',rh]));
  m.appendChild(el('div',{class:'row'},[el('label',null,[live,' Canlı maç']),el('label',null,[rm,' Rövanş']),el('label',null,[bots,' Botlar (tabloyu doldurur, rakip çıkmazsa oynar)'+(o.botsEnvOff?' — Coolify DUEL_BOTS=0 ile kapalı':'')])]));
  m.appendChild(el('p',{class:'muted',text:'Değişiklik hemen uygulanır; oyuncu Teke Tek sayfasını açınca yeni değerleri görür. Ödeme her maçta sunucunun o anki ücretine göre alınır.'}));
  const saveGame=async()=>{const c=costs.value.split(/[ ,;]+/).filter(Boolean).map(Number),a=ads.value.split(/[ ,;]+/).filter(Boolean).map((x)=>Number(x)-1);
   const body={costs:c,adOk:a,waitMin:Math.round(Number(wait.value)),botWin:Math.round(Number(bw.value))/100,reportHide:Math.round(Number(rh.value)),live:live.checked,rematch:rm.checked,bots:bots.checked};
   try{await api('config','',{game:body});V.config();}catch(e){msg.className='flag';msg.textContent='Kaydedilemedi: ücretler 0-50 (1-20 maç), reklamlı maç numarası maç sayısı içinde, bekleme 10-720 dk, bot hedefi %10-40, bildirim 2-20 olmalı';}};
  m.appendChild(el('div',{class:'row'},[el('button',{class:'on',text:'Oyun ayarlarını kaydet',on:saveGame}),el('button',{text:'Varsayılana döndür',on:async()=>{await api('config','',{game:null});V.config();}})]));
  m.appendChild(el('h2',{text:'Haftalık ödüller (token)'}));m.appendChild(el('p',{class:'muted',text:'Her grupta gerçek oyuncular arasında ilk 3. Değişiklik bu haftanın kapanışında verilecek ödüllere uygulanır ve oyunda hemen görünür. 0-1000 arası.'}));
  const inputs=[0,1,2].map((i)=>[0,1,2,3].map((t)=>el('input',{type:'number',min:'0',max:'1000',step:'1',style:'width:90px',value:String(o.reward[i][t])})));
  const tb=el('table');const hr=el('tr',null,[el('th',{text:'Sıra'})].concat(o.tiers.map((t)=>el('th',{text:t}))));tb.appendChild(el('thead',null,[hr]));const bd=el('tbody');inputs.forEach((row,i)=>{bd.appendChild(el('tr',null,[el('td',{text:(i+1)+'.'})].concat(row.map((x)=>el('td',null,[x])))));});tb.appendChild(bd);m.appendChild(el('div',{class:'tw'},[tb]));
  const saveRw=async()=>{const r=inputs.map((row)=>row.map((x)=>Math.round(Number(x.value))));if(r.flat().some((v)=>!Number.isFinite(v)||v<0||v>1000)){msg.className='flag';msg.textContent='Ödüller 0-1000 arası olmalı';return;}try{await api('config','',{reward:r});V.config();}catch(e){msg.className='flag';msg.textContent='Kaydedilemedi';}};
  m.appendChild(el('div',{class:'row'},[el('button',{class:'on',text:'Ödülleri kaydet',on:saveRw}),el('button',{text:'Varsayılana döndür ('+o.rewardDef.map((r)=>r.join('/')).join(' · ')+')',on:async()=>{await api('config','',{reward:null});V.config();}})]));m.appendChild(msg);
  m.appendChild(el('h2',{text:'Değişiklik geçmişi'}));m.appendChild(table([['Zaman',(r)=>dt(r.t)],['Değişiklik',(r)=>r.what]],o.log));},
 async suspicious(){const o=await api('suspicious');const m=$('#main');m.textContent='';if(!o.rows.length){m.appendChild(el('p',{class:'muted',text:'Şüpheli bir durum yok.'}));return;}m.appendChild(table([['Oyuncu',(r)=>who(r.nm,r.pid)],['Neden',(r)=>el('span',{class:'flag',text:r.why})]],o.rows));},
};
${APP_JS}
function show(v,q){document.querySelectorAll('header button[data-v]').forEach((b)=>b.classList.toggle('on',b.dataset.v===v||(v==='player'&&b.dataset.v==='players')||(v==='error'&&b.dataset.v==='errors')));window.scrollTo(0,0);V[v](q).catch((e)=>{if(e.message!=='auth'){$('#main').textContent='Hata: '+e.message;}});}
function logout(msg){KEY='';try{sessionStorage.removeItem('ttk_admin');}catch(e){}$('#app').hidden=true;$('#login').hidden=false;$('#err').textContent=msg||'';}
async function login(){KEY=$('#key').value.trim();try{await api('overview');try{sessionStorage.setItem('ttk_admin',KEY);}catch(e){}$('#login').hidden=true;$('#app').hidden=false;show('overview');}catch(e){if(e.message!=='auth')$('#err').textContent='Bağlanılamadı';}}
$('#go').onclick=login;$('#key').addEventListener('keydown',(e)=>{if(e.key==='Enter')login();});$('#out').onclick=()=>logout('');
document.querySelectorAll('header button[data-v]').forEach((b)=>b.onclick=()=>show(b.dataset.v));
if(KEY){api('overview').then(()=>{$('#login').hidden=true;$('#app').hidden=false;show('overview');}).catch(()=>{});}
})();
</script></body></html>`;
function adminRoute(req, res, url, ip) {
  if (!adminOn()) return send(res, 404, { err: 'not_found' });
  if (url.pathname === '/admin' || url.pathname === '/admin/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'" });
    return res.end(ADMIN_HTML);
  }
    if (url.pathname === '/admin/api/name' && req.method === 'POST') {
    // tek yazma işlemi: oyuncu adını herkese gizle (1), süzgeç/bildirimlere rağmen göster (-1) ya da otomatiğe bırak (0)
    if (adminLimited(ip)) return send(res, 429, { err: 'rate' });
    if (!adminOk(req)) { adminFail(ip); return send(res, 401, { err: 'auth' }); }
    let body = ''; req.on('data', (c) => { body += c; if (body.length > 2000) req.destroy(); });
    req.on('end', () => { try { const b = JSON.parse(body || '{}'); const id = String(b.id || ''), h = [1, 0, -1].includes(b.hide) ? b.hide : null;
      if (h == null || !get('SELECT id FROM players WHERE id=?', id)) return send(res, 400, { err: 'bad' });
      txSafe(() => { run('UPDATE players SET nm_hide=? WHERE id=?', h, id); refreshHid(id); }); console.log('yönetim: ad', id.slice(0, 10), h);
      return send(res, 200, { ok: true, hid: get('SELECT hid FROM players WHERE id=?', id).hid }); } catch (e) { return send(res, 400, { err: 'bad' }); } });
    return;
  }
  if ((url.pathname === '/admin/api/gift' || url.pathname === '/admin/api/draw') && req.method === 'POST') {
    // hediye token: tek oyuncuya ya da çekilişle. Her istek kendi kodunu taşır (çift tıklama ikinci kez göndermez).
    if (adminLimited(ip)) return send(res, 429, { err: 'rate' });
    if (!adminOk(req)) { adminFail(ip); return send(res, 401, { err: 'auth' }); }
    let body = ''; req.on('data', (c) => { body += c; if (body.length > 4000) req.destroy(); });
    req.on('end', () => { try {
      const b = JSON.parse(body || '{}');
      const amount = Number(b.amount), code = String(b.code || ''), note = cleanAnnText(b.note).slice(0, 80);
      if (!Number.isInteger(amount) || amount < 1 || amount > 500) return send(res, 400, { err: 'Miktar 1-500 arası olmalı' });
      if (!/^[a-z0-9]{8,24}$/.test(code)) return send(res, 400, { err: 'bad' });
      // aynı kodla daha önce gönderildiyse (çift tıklama, yeniden deneme) tekrar gönderilmez
      if (!b.preview) { const prev = all("SELECT r.pid, p.nm FROM rewards r JOIN players p ON p.id=r.pid WHERE r.week=? OR r.week LIKE ?", 'g-' + code, 'g-' + code + '-%'); if (prev.length) return send(res, 200, { ok: true, sent: 0, again: true, winners: prev.map((x) => x.nm) }); }
      let ids;
      if (url.pathname === '/admin/api/gift') {
        const id = String(b.id || ''); if (!get("SELECT id FROM players WHERE id=? AND id NOT LIKE 'bot-%'", id)) return send(res, 400, { err: 'Oyuncu yok' });
        ids = [id];
      } else {
        const cand = drawPool(b);
        const n = Number(b.count); if (!Number.isInteger(n) || n < 1 || n > 100) return send(res, 400, { err: 'Kazanan sayısı 1-100 olmalı' });
        if (b.preview) return send(res, 200, { pool: cand.length });
        // sunucuda adil rastgele seçim
        const pick = cand.slice(); for (let i = pick.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [pick[i], pick[j]] = [pick[j], pick[i]]; }
        ids = pick.slice(0, n).map((r) => r.id);
        if (!ids.length) return send(res, 400, { err: 'Şartlara uyan oyuncu yok' });
      }
      const now = Date.now(); let sent = 0;
      txSafe(() => { ids.forEach((id, k) => { const wk = 'g-' + code + (ids.length > 1 ? '-' + k : ''); sent += run('INSERT OR IGNORE INTO rewards (week,pid,tier,amount,moved,place,note,created) VALUES (?,?,0,?,0,0,?,?)', wk, id, amount, note, now).changes; }); });
      let log = []; try { log = JSON.parse(meta('cfglog') || '[]'); } catch (e) { log = []; }
      log.unshift({ t: now, what: (ids.length > 1 ? 'çekiliş: ' + sent + ' kişi' : 'hediye: ' + ((get('SELECT nm FROM players WHERE id=?', ids[0]) || {}).nm || '?')) + ' × ' + amount + ' ⭐' + (note ? ' (' + note + ')' : '') }); meta('cfglog', JSON.stringify(log.slice(0, 30)));
      console.log('yönetim: hediye', sent, amount);
      return send(res, 200, { ok: true, sent, winners: ids.map((id) => (get('SELECT nm FROM players WHERE id=?', id) || {}).nm) });
    } catch (e) { console.error(e); return send(res, 400, { err: 'bad' }); } });
    return;
  }
  if (url.pathname === '/admin/api/event' && req.method === 'POST') {
    // etkinlik oluştur / iptal et (başlamamış ya da sürüyorsa; ödül dağıtılmışsa iptal yok)
    if (adminLimited(ip)) return send(res, 429, { err: 'rate' });
    if (!adminOk(req)) { adminFail(ip); return send(res, 401, { err: 'auth' }); }
    let body = ''; req.on('data', (c) => { body += c; if (body.length > 4000) req.destroy(); });
    req.on('end', () => { try {
      const b = JSON.parse(body || '{}'); const now = Date.now(); let what;
      if (b.cancel) { const r = get('SELECT * FROM events WHERE id=?', String(b.cancel)); if (!r || r.paid) return send(res, 400, { err: 'İptal edilemez' }); run('UPDATE events SET cancelled=1 WHERE id=?', r.id); what = 'etkinlik iptal: ' + (JSON.parse(r.cfg).tr || ''); }
      else {
        const e = { tr: cleanAnnText(b.tr).slice(0, 60), en: cleanAnnText(b.en).slice(0, 60), metric: b.metric, from: +b.from, to: +b.to, tier: b.tier == null || b.tier === '' ? null : +b.tier, minMatches: Math.round(+b.minMatches || 1), prizes: Array.isArray(b.prizes) ? b.prizes.map(Number) : [] };
        const err = validEvent(e); if (err) return send(res, 400, { err });
        if (e.to < now) return send(res, 400, { err: 'Bitiş geçmişte' });
        const id = /^[a-z0-9]{8,24}$/.test(String(b.code || '')) ? String(b.code) : crypto.randomBytes(6).toString('hex');
        if (get('SELECT id FROM events WHERE id=?', id)) return send(res, 200, ADMIN.events());
        txSafe(() => run('INSERT INTO events (id, cfg, created) VALUES (?,?,?)', id, JSON.stringify(e), now)); what = 'etkinlik: ' + (e.tr || e.en) + ' (' + e.metric + ', ' + e.prizes.join('/') + ')';
      }
      let log = []; try { log = JSON.parse(meta('cfglog') || '[]'); } catch (e2) { log = []; }
      log.unshift({ t: now, what }); meta('cfglog', JSON.stringify(log.slice(0, 30)));
      return send(res, 200, ADMIN.events());
    } catch (e) { console.error(e); return send(res, 400, { err: 'bad' }); } });
    return;
  }
  if (url.pathname === '/admin/api/app' && req.method === 'POST') {
    // uygulama geneli ayarlar (app.mjs doğrular; geçmişe yazar)
    if (adminLimited(ip)) return send(res, 429, { err: 'rate' });
    if (!adminOk(req)) { adminFail(ip); return send(res, 401, { err: 'auth' }); }
    let body = ''; req.on('data', (c) => { body += c; if (body.length > 40000) req.destroy(); });
    req.on('end', () => { try { const [c, o] = APPM.adminPost('app', JSON.parse(body || '{}')); return send(res, c, o); } catch (e) { console.error(e); return send(res, 400, { err: 'bad' }); } });
    return;
  }
  if (url.pathname === '/admin/api/config' && req.method === 'POST') {
    // ödüller ve duyuru şeridi: doğrulanır, kaydedilir, geçmişe yazılır
    if (adminLimited(ip)) return send(res, 429, { err: 'rate' });
    if (!adminOk(req)) { adminFail(ip); return send(res, 401, { err: 'auth' }); }
    let body = ''; req.on('data', (c) => { body += c; if (body.length > 5000) req.destroy(); });
    req.on('end', () => { try {
      const b = JSON.parse(body || '{}'); let c = {}; try { c = JSON.parse(meta('cfg') || '{}') || {}; } catch (e) { c = {}; }
      const what = [];
      if (b.reward !== undefined) { if (b.reward === null) { delete c.reward; what.push('ödüller varsayılana döndü'); } else { if (!validReward(b.reward)) return send(res, 400, { err: 'Ödüller 0-1000 arası tam sayı olmalı' }); c.reward = b.reward; what.push('ödüller: ' + b.reward.map((r) => r.join('/')).join(' · ')); } }
      if (b.game !== undefined) {
        if (b.game === null) { delete c.game; what.push('oyun ayarları varsayılana döndü'); }
        else { if (!validGame(b.game)) return send(res, 400, { err: 'Geçersiz oyun ayarı' }); c.game = b.game;
          what.push('oyun: ' + Object.entries(b.game).map(([k, v]) => k + '=' + (Array.isArray(v) ? v.join('/') : v)).join(', ')); }
      }
      if (b.ann !== undefined) {
        if (b.ann === null) { delete c.ann; what.push('duyuru kaldırıldı'); }
        else { const a = { tr: cleanAnnText(b.ann.tr), en: cleanAnnText(b.ann.en), kind: ['info', 'gold', 'red'].includes(b.ann.kind) ? b.ann.kind : 'info', from: +b.ann.from || 0, to: +b.ann.to || 0 };
          if (!a.tr && !a.en) return send(res, 400, { err: 'Duyuru metni boş' });
          if (a.to && a.from && a.to <= a.from) return send(res, 400, { err: 'Bitiş başlangıçtan sonra olmalı' });
          a.id = sha(JSON.stringify(a) + Date.now()).slice(0, 10); c.ann = a; what.push('duyuru: ' + (a.tr || a.en)); }
      }
      if (!what.length) return send(res, 400, { err: 'Değişiklik yok' });
      txSafe(() => meta('cfg', JSON.stringify(c))); loadCfg();
      let log = []; try { log = JSON.parse(meta('cfglog') || '[]'); } catch (e) { log = []; }
      log.unshift({ t: Date.now(), what: what.join('; ') }); meta('cfglog', JSON.stringify(log.slice(0, 30)));
      console.log('yönetim: ayar', what.join('; '));
      return send(res, 200, ADMIN.config());
    } catch (e) { return send(res, 400, { err: 'bad' }); } });
    return;
  }
  const ma = /^\/admin\/api\/(app|usage|errors|error|purchases)$/.exec(url.pathname);
  if (ma && req.method === 'GET') {
    if (adminLimited(ip)) return send(res, 429, { err: 'rate' });
    if (!adminOk(req)) { adminFail(ip); return send(res, 401, { err: 'auth' }); }
    try { return send(res, 200, APPM.ADM[ma[1]](url.searchParams)); } catch (e) { console.error(e); return send(res, 500, { err: 'server' }); }
  }
  const m = /^\/admin\/api\/(overview|daily|matchmaking|leagues|group|winners|gifts|events|players|player|names|config|suspicious)$/.exec(url.pathname);
  if (!m || req.method !== 'GET') return send(res, 404, { err: 'not_found' });
  if (adminLimited(ip)) return send(res, 429, { err: 'rate' });
  if (!adminOk(req)) { adminFail(ip); return send(res, 401, { err: 'auth' }); }
  try { rollover(); return send(res, 200, ADMIN[m[1]](url.searchParams)); } catch (e) { console.error(e); return send(res, 500, { err: 'server' }); }
}

// ---------- HTTP ----------
// hız sınırı: IP başına dakikada 900 (mobil operatörlerde çok kişi aynı IP'yi paylaşır), oyuncu başına dakikada 240
const hits = new Map(); let hitMin = 0;
const IP_MAX = +(process.env.DUEL_IP_MAX || 900), PL_MAX = +(process.env.DUEL_PL_MAX || 240);
function limited(key, max) {
  const min = Math.floor(Date.now() / 60e3);
  if (min !== hitMin) { hits.clear(); hitMin = min; } // dakika değişince sıfırla (her istekte tarama yok)
  const n = (hits.get(key) || 0) + 1; hits.set(key, n);
  return n > max;
}
const send = (res, code, obj) => {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'POST, GET, OPTIONS', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
};
// uygulama geneli uzaktan yönetim (app.mjs): ayarlar, kullanım, hatalar, satın almalar
const APPM = installApp({ db, get, all, run, meta, txSafe, send });
const server = http.createServer((req, res) => {
  if (req.method === 'OPTIONS') return send(res, 204, {});
  const url = new URL(req.url, 'http://x');
  if (req.method === 'GET' && url.pathname === '/health') return send(res, 200, { ok: true, week: weekOf() });
  if (url.pathname === '/admin' || url.pathname.startsWith('/admin/')) return adminRoute(req, res, url, String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim());
  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  if (url.pathname === '/v1/app' || /^\/v1\/(ping|err|iap|wel|rc)$/.test(url.pathname)) { if (APPM.route(req, res, url, ip, (k) => limited(k, IP_MAX))) return; }
  const m = /^\/v1\/(hello|start|finish|progress|live|league|inbox|events|report|block|claim|me|bind|gifts|claimg)$/.exec(url.pathname);
  if (req.method !== 'POST' || !m) return send(res, 404, { err: 'not_found' });
  if (limited('i:' + ip, IP_MAX)) return send(res, 429, { err: 'rate' });
  let body = '';
  req.on('data', (c) => { body += c; if (body.length > 20000) req.destroy(); });
  req.on('end', () => {
    try {
      const b = JSON.parse(body || '{}');
      if (limited('p:' + String(b.id || '').slice(0, 64), PL_MAX)) return send(res, 429, { err: 'rate' });
      rollover();
      sweep();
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
if (process.env.DUEL_NO_LISTEN !== '1') {
  server.listen(PORT, () => console.log(`teke tek: ${PORT}, veri: ${DATA}`));
  // istek gelmese de (gece) süresi dolan bekleyen maçlar dakikada bir sonuçlanır
  setInterval(() => { try { rollover(); sweep(true); } catch (e) { console.error(e); } }, 60e3).unref();
}
export { APPM, badName, server, db, weekOf, dayOf, rollover, sweep, handlers, meta, botRun, botTarget, KINDS, ADMIN, WAIT_MS };
