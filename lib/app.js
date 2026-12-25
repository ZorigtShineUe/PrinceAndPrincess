// Ханхүү, гүнж сонгох API. Компьютер дээр server.js, Vercel дээр api/index.js үүнийг дуудна.
const path = require('path');
const crypto = require('crypto');
const { createStore } = require('./store');

// Vercel дээр нууц үгийг заавал ADMIN_PASSWORD орчны хувьсагчаар өгнө (код нийтэд ил тул)
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || (process.env.VERCEL ? '' : 'shine2027');
const store = createStore(path.join(__dirname, '..', 'data'));

const SAMPLE_CANDIDATES = () => [
  { role: 'prince', department: 'Математикийн тэнхим', lastName: 'Батболд', firstName: 'Тэмүүлэн' },
  { role: 'prince', department: 'Физикийн тэнхим', lastName: 'Ганзориг', firstName: 'Билгүүн' },
  { role: 'prince', department: 'Англи хэлний тэнхим', lastName: 'Мөнхбат', firstName: 'Анхбаяр' },
  { role: 'princess', department: 'Математикийн тэнхим', lastName: 'Энхтөр', firstName: 'Номин' },
  { role: 'princess', department: 'Химийн тэнхим', lastName: 'Сүхбаатар', firstName: 'Ану' },
  { role: 'princess', department: 'Монгол хэлний тэнхим', lastName: 'Цэрэндорж', firstName: 'Үүрцайх' },
].map((c) => ({ id: newId(), photo: '', ...c }));

function newId() {
  return crypto.randomBytes(6).toString('hex');
}

// Шат (round): 1-р шатанд бүх нэр дэвшигч өрсөлдөнө. Санал тэнцвэл зөвхөн тэнцсэн
// нэр дэвшигчдийн дунд дахин санал хураах шинэ шат нээгдэнэ.
// roles[role] === null бол тухайн төрлийн бүх нэр дэвшигч, массив бол зөвхөн тэдгээр id.
const FIRST_ROUND = () => ({ n: 1, id: newId(), roles: { prince: null, princess: null } });

// ---------- тэнхимийн товчлол, өнгө ----------
// Проектор, утас, тасалбар дээр зочны нэрийн доор тэнхимийн товчлол өнгөтэйгөө гарна.
// Сургуулийн лого (хөх #1d3687, шар #ffcb04, цагаан) ба шинэ жилийн өнгөнүүд: логоны хөх, улаан,
// гацуур ногоон, логоны шар, цас, бордо, мөсөн цэнхэр, гүн ногоон, чихрийн ягаан, мөнгөлөг, хүрэл алт, шөнийн хөх.
// Хүрдэвчийн нүдний дэвсгэр болно; админ солих боломжтой.
const DEPT_COLORS = ['#1d3687', '#c8202f', '#146b3a', '#ffcb04', '#f6f9ff', '#6e1423',
  '#93bdec', '#0c4031', '#f3b6bb', '#b4bfcc', '#8a5c12', '#0a1b47'];
const cleanText = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();

// «Монгол хэлний тэнхим» → МХТ, «Захиргаа» → ЗАХ. Давхардвал эхний үгээс үсэг нэмнэ (МТ → МУТ).
function autoAbbr(name, taken) {
  const words = name.split(/[\s,.\-–/()]+/).filter((w) => w && !/^(ба|болон|and)$/i.test(w));
  if (!words.length) words.push(name);
  const rest = words.slice(1).map((w) => w[0]).join('');
  const first = words.length > 1 ? 1 : words[0].length <= 5 ? words[0].length : 3;
  for (let k = first; k <= words[0].length; k++) {
    const abbr = (words[0].slice(0, k) + rest).toUpperCase().slice(0, 8);
    if (!taken.has(abbr)) return abbr;
  }
  for (let n = 2; ; n++) {
    const abbr = `${(words[0].slice(0, first) + rest).toUpperCase().slice(0, 6)}${n}`;
    if (!taken.has(abbr)) return abbr;
  }
}

// Тэнхим бүр давтагдашгүй товчлол, өнгөтэй болно. Админы өгснийг хадгалж, дутууг нь нөхнө.
function fillDeptStyles(s) {
  const old = new Map(Object.entries(s.deptStyles || {}));
  const taken = new Set();
  const styles = new Map(s.departments.map((d) => {
    const cur = old.get(d) || {};
    const abbr = cleanText(cur.abbr).toUpperCase().slice(0, 8);
    const keep = abbr && !taken.has(abbr);
    if (keep) taken.add(abbr);
    return [d, { abbr: keep ? abbr : '', color: /^#[0-9a-f]{6}$/i.test(cur.color) ? cur.color.toLowerCase() : '' }];
  }));
  const used = new Set([...styles.values()].map((x) => x.color));
  let i = 0;
  for (const [d, st] of styles) {
    if (!st.abbr) taken.add(st.abbr = autoAbbr(d, taken));
    if (!st.color) used.add(st.color = DEPT_COLORS.find((c) => !used.has(c)) || DEPT_COLORS[i % DEPT_COLORS.length]);
    i++;
  }
  s.deptStyles = Object.fromEntries(styles);
}

// Жагсаалтад тэнхимийг бүтэн нэрээр эсвэл товчлолоор нь бичиж болно. Шинэ бол тэнхимүүдэд нэмнэ.
function resolveDept(s, value) {
  const v = cleanText(value);
  const key = v.toLowerCase();
  if (!v) return '';
  const hit = s.departments.find((d) => d.toLowerCase() === key)
    || s.departments.find((d) => s.deptStyles[d].abbr.toLowerCase() === key);
  if (hit) return hit;
  s.departments.push(v);
  fillDeptStyles(s);
  return v;
}

// Хуучин жагсаалтад зөвхөн name байсан: «Батболд Тэмүүлэн» → овог, нэр
function toGuest(g) {
  if (typeof g.firstName === 'string') return g;
  const words = cleanText(g.name).split(' ');
  const firstName = words.pop();
  return { id: g.id, lastName: words.join(' '), firstName, dept: '' };
}
// Овгийн эхний үсэгтэй бол зайгүй: «О.Жишээ»
const guestName = (g) => (g.lastName ? `${g.lastName}${/^\S{1,3}\.$/.test(g.lastName) ? '' : ' '}${g.firstName}` : g.firstName);

// ---------- баярын хөтөлбөр ----------
// Админы хуудсан дээрх дараалал: [{ time, title, who, note, action }]. action — тухайн мөрөөс проекторт
// гаргах зүйл: QR код, бичлэгийн 1, 2-р хэсэг, ханхүү гүнжийн тодруулга, сугалаа. Зөвхөн админд харагдана.
const PROGRAM_ACTIONS = ['qr', 'vote', 'film1', 'film2', 'reveal', 'lucky'];
const cleanProgram = (items) => items.slice(0, 100).map((x) => ({
  time: cleanText(x && x.time).slice(0, 20),
  title: cleanText(x && x.title).slice(0, 200),
  who: cleanText(x && x.who).slice(0, 200),
  note: cleanText(x && x.note).slice(0, 300),
  action: PROGRAM_ACTIONS.includes(x && x.action) ? x.action : '',
})).filter((x) => x.title);

function normalize(s) {
  if (!Array.isArray(s.candidates)) s.candidates = [];
  if (!s.settings) s.settings = { votingOpen: true, revealed: false, onePerIp: false };
  if (!Array.isArray(s.rounds) || !s.rounds.length) s.rounds = [FIRST_ROUND()];
  // Тэнхимийн жагсаалт: админ dropdown-оос сонгоно. Анх удаа нэр дэвшигчдийн тэнхимээс бүрдүүлнэ.
  if (!Array.isArray(s.departments)) {
    s.departments = [...new Set(s.candidates.map((c) => c.department).filter(Boolean))];
  }
  fillDeptStyles(s);
  // Тоолуур: revealAt цаг болоход санал хураалт хаагдаж, ялагчид автоматаар тодорно
  if (!Number.isFinite(s.settings.countdownSeconds)) s.settings.countdownSeconds = 120;
  if (!('revealAt' in s.settings)) s.settings.revealAt = null;
  // Азтан сугалаа: draws = [{ id, n, voterId, at }], at — проектор дээр азтан тодрох мөч
  if (!s.lucky || !Array.isArray(s.lucky.draws)) s.lucky = { draws: [] };
  s.guests = Array.isArray(s.guests) ? s.guests.map(toGuest) : []; // [{ id, lastName, firstName, dept }]
  s.settings.luckyOpen = s.settings.luckyOpen === true; // проектор дээр сугалааны машин гарсан эсэх
  s.settings.qrOpen = s.settings.qrOpen === true; // проектор дээр зочдын утсаар уншуулах QR код гарсан эсэх
  // боломж нь үргэлж 10% бага тэнхим
  if (!s.settings.luckyLessDept) s.settings.luckyLessDept = (s.departments || []).find((d) => /^удирдлаг/i.test(d)) || '';
  s.program = Array.isArray(s.program) ? s.program : [];
  if (!s.film) s.film = null; // проектор дээр тоглож буй бичлэг: { id, part, at }
  if (!s.played) s.played = {}; // бичлэгийн хэсэг бүр хамгийн сүүлд хэзээ эхэлсэн: { 1: ISO, 2: ISO }; vote — санал хураалт анх нээгдсэн, reveal — ялагчид тодорсон мөч
  s.settings.partyMode = s.settings.partyMode === true; // баярын горим: жагсаалт, санал устгах үйлдлүүд түгжигдэнэ
  return s;
}

// Баярын дараалал: санал хураалт → ханхүү, гүнж тодруулга → азтан сугалаа (админ проекторыг шилжүүлнэ).
// Хугацаа дуусахад санал хураалт хаагдаж, ялагчид шууд тодорно. Хадгалахгүй — дараагийн
// админ үйлдэл хадгална, тэр болтол хүсэлт бүр ингэж тооцоолно (Vercel дээр байнга ажиллах таймер байхгүй).
function applyDeadline(s) {
  if (s.settings.revealAt && Date.now() >= Date.parse(s.settings.revealAt)) {
    s.settings.phonesAt = Date.parse(s.settings.revealAt) + 9000; // утсанд проекторын хөшиг нээгдсэний дараа гарна
    if (s.played) s.played.reveal = s.settings.revealAt;
    s.settings.revealAt = null;
    s.settings.votingOpen = false;
    s.settings.revealed = true;
  }
  return s;
}

// Бүх утас хэдэн секунд тутам status асууна. Богино хугацаанд санах ойгоос өгч, зэрэг ирсэн хүсэлтүүд
// нэг уншилтыг хуваалцана — мэдээллийн сангийн ачаалал утасны тооноос хамаарахгүй (Upstash команд бүрийг тоолдог).
function shared(ms, load) {
  let hit = null; // { key, value, at }
  let pending = null; // { key, promise }
  let gen = 0; // бичилтээс өмнө эхэлсэн уншилт шинэ утгыг дарж бичихгүй
  return {
    async get(key) {
      if (hit && hit.key === key && Date.now() - hit.at < ms) return hit.value;
      if (pending && pending.key === key) return pending.promise;
      const g = gen;
      const p = { key, promise: load(key) };
      pending = p;
      try {
        const value = await p.promise;
        if (g === gen) hit = { key, value, at: Date.now() };
        return value;
      } catch (err) {
        // мэдээллийн сан түр саатвал сүүлийн мэдэгдэж буй утгыг өгнө — утас, проектор тасрахгүй
        if (hit && hit.key === key && Date.now() - hit.at < 60000) return hit.value;
        throw err;
      } finally {
        if (pending === p) pending = null;
      }
    },
    set(key, value) { gen += 1; pending = null; hit = { key, value, at: Date.now() }; },
    clear() { gen += 1; pending = null; hit = null; },
  };
}

const stateCache = shared(1000, readState);
async function readState() {
  let s = await store.getState();
  if (!s) {
    s = normalize({ candidates: SAMPLE_CANDIDATES() });
    await store.setState(s);
  }
  return normalize(s);
}

async function loadState({ fresh = false } = {}) {
  return applyDeadline(await (fresh ? readState() : stateCache.get('state')));
}

async function saveState(s) {
  await store.setState(s);
  stateCache.set('state', s);
}

// Аль утас аль зочных, энэ шатанд хэн санал өгсөн. Нэр сонгох, санал өгөх бүрд clear() хийнэ.
const people = shared(2000, async (roundId) => {
  const [votes, guestOf] = await Promise.all([store.allVotes(roundId), store.allVoterGuests()]);
  return { votes, guestOf };
});

// Зочдын жагсаалттай үед нэг нэрээс нэг санал: саналын түлхүүр нь браузер биш, зочин
const guestVoter = (guestId) => 'guest:' + guestId;

// Дараагийн хэсэг рүү шилжихэд QR код өөрөө хаагдана. played.qr — хаагдсан мөч
function closeQr(s) {
  if (!s.settings.qrOpen) return;
  s.settings.qrOpen = false;
  s.played.qr = new Date().toISOString();
}

function startCountdown(s, seconds = s.settings.countdownSeconds) {
  closeQr(s);
  s.settings.revealAt = new Date(Date.now() + seconds * 1000).toISOString();
  s.settings.votingOpen = true;
  s.played.vote ||= new Date().toISOString();
  s.settings.revealed = false;
  s.settings.luckyOpen = false;
}

// ---------- туслах функцууд ----------

const MIME = { '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg' };

function sendJson(res, status, body, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(JSON.stringify(body));
}

async function readBody(req, limit = 4 * 1024 * 1024) {
  // Vercel хүсэлтийн биеийг өөрөө уншиж req.body-д өгдөг
  if (req.body !== undefined) {
    if (Buffer.isBuffer(req.body) || typeof req.body === 'string') {
      try { return JSON.parse(String(req.body) || '{}'); } catch { throw new Error('JSON буруу байна'); }
    }
    return req.body || {};
  }
  // Биегүй хүсэлт: Vercel урсгалыг аль хэдийн уншсан байдаг тул 'end'-ийг хүлээвэл гацна
  if (req.readableEnded || (!Number(req.headers['content-length']) && !req.headers['transfer-encoding'])) return {};
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('Хэт том хүсэлт'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => {
      try {
        resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {});
      } catch {
        reject(new Error('JSON буруу байна'));
      }
    });
    req.on('error', reject);
  });
}

function parseCookies(req) {
  const out = {};
  (req.headers.cookie || '').split(';').forEach((p) => {
    const i = p.indexOf('=');
    if (i > 0) out[p.slice(0, i).trim()] = p.slice(i + 1).trim();
  });
  return out;
}

function clientIp(req) {
  return (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || '';
}

function isAdmin(req) {
  if (!ADMIN_PASSWORD) return false;
  const key = req.headers['x-admin-key'] || '';
  const a = Buffer.from(String(key));
  const b = Buffer.from(ADMIN_PASSWORD);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function publicCandidate(c) {
  return { id: c.id, role: c.role, department: c.department, lastName: c.lastName, firstName: c.firstName, photo: c.photo };
}

const ROLE_ACC = { prince: 'Ханхүүгээ', princess: 'Гүнжээ' };
const ROLE_GEN = { prince: 'Ханхүүгийн', princess: 'Гүнжийн' };

const currentRound = (s) => s.rounds[s.rounds.length - 1];

// Тухайн шатанд өрсөлдөж буй нэр дэвшигчид
function contenders(s, round, role) {
  const ids = round.roles[role];
  return s.candidates.filter((c) => c.role === role && (!ids || ids.includes(c.id)));
}

// Тухайн төрлийг хамгийн сүүлд санал хураасан шат
function lastRoundFor(s, role) {
  for (let i = s.rounds.length - 1; i >= 0; i--) if (role in s.rounds[i].roles) return s.rounds[i];
  return s.rounds[0];
}

async function tallyRound(round) {
  const counts = {};
  for (const v of await store.allVotes(round.id)) {
    if (v.princeId) counts[v.princeId] = (counts[v.princeId] || 0) + 1;
    if (v.princessId) counts[v.princessId] = (counts[v.princessId] || 0) + 1;
  }
  return counts;
}

// Төрөл бүрийн дүн: хамгийн сүүлийн шатных. Тэнцсэн бол tied массивт 2+ id байна.
async function roleResult(s, role) {
  const round = lastRoundFor(s, role);
  const counts = await tallyRound(round);
  const list = contenders(s, round, role).map((c) => ({ ...publicCandidate(c), votes: counts[c.id] || 0 }));
  const max = Math.max(0, ...list.map((c) => c.votes));
  const top = max > 0 ? list.filter((c) => c.votes === max) : [];
  return { round: round.n, list, top, tied: top.length > 1 ? top.map((c) => c.id) : [] };
}

async function winners(s) {
  const [prince, princess, totalVoters] = await Promise.all([
    roleResult(s, 'prince'), roleResult(s, 'princess'), store.countVotes(currentRound(s).id),
  ]);
  return {
    prince: prince.top,
    princess: princess.top,
    tie: { prince: prince.tied.length > 0, princess: princess.tied.length > 0 },
    round: currentRound(s).n,
    totalVoters,
  };
}

// ---------- зочид ба азтан сугалаа ----------
// Зочдын нэрсийн жагсаалтыг админ оруулна. Зочин бүр утсан дээрээ нэрээ сонгож
// утсаа холбоно — азтан болбол алтан тасалбар тэр утсанд гарна. Жагсаалтад байгаа бүх зочин
// сугалаанд орно (санал өгсөн эсэхээс үл хамаарна).

// Машины нэрсийн хүрдэвч ингэж удаан эргээд зогсоно. Утаснууд 5 секунд тутам
// асуудаг тул энэ хугацаанд азтаны утас мэдээгээ авч, яг тодрох мөчид тасалбар гарна.
const SPIN_MS = 9000;

const RESULT_MS = 3000; // азтан тодорсны дараа дараагийн сугалаа ингэж хүлээнэ (товчийг хоёр дарсан ч алгасахгүй)

// Боломжийн дүрэм: тэнхим бүр хүнийхээ тооноос үл хамааран ижил боломжтой (жин 1), тэнхим дотроо хүн бүр ижил.
// Удирдлагын баг үргэлж 10% бага. Тэнхим азтан болох бүрд дараагийн сугалаанаас эхлэн 30% багасна
// (хоёр удаа бол 0.7 × 0.7). Азтан өөрөө жагсаалтаас хасагдана.
const LESS = 0.9; // Удирдлагын баг
const WIN = 0.7; // азтан бүрийн дараа
function deptWeight(s, dept) {
  if (!dept) return 1;
  const wins = s.lucky.draws.filter((d) => d.dept === dept).length;
  return (dept === s.settings.luckyLessDept ? LESS : 1) * WIN ** wins;
}
function pickWeighted(s, pool) {
  const size = {};
  for (const g of pool) size[lotOf(g)] = (size[lotOf(g)] || 0) + 1;
  const weights = pool.map((g) => deptWeight(s, lotOf(g)) / size[lotOf(g)]);
  const total = weights.reduce((a, b) => a + b, 0);
  const MAX = 2 ** 48 - 1;
  let left = (crypto.randomInt(MAX) / MAX) * total;
  for (let i = 0; i < pool.length; i++) {
    left -= weights[i];
    if (left < 0) return pool[i];
  }
  return pool[pool.length - 1];
}

const lastDraw = (s) => s.lucky.draws[s.lucky.draws.length - 1] || null;
// Нэр, тэнхим, товчлол, өнгө. Зочин ба хадгалсан азтан хоёуланд нь (хуучин азтанд зөвхөн name бий).
function person(s, g) {
  const style = s.deptStyles[g.dept] || {};
  const p = toGuest(g);
  return {
    lastName: p.lastName, firstName: p.firstName, name: guestName(p),
    dept: g.dept || '', abbr: style.abbr || '', color: style.color || '',
  };
}
const publicGuest = (s, g) => ({ id: g.id, ...person(s, g) });
// Сугалаа тэнхимээр явна: санал өгөхдөө харьяаллаа (dept) сонгодог ч сугалаанд g.lot (тэнхим) хэрэглэнэ.
// Тэнхим оруулаагүй зочин харьяаллаараа орно.
const lotOf = (g) => g.lot || g.dept || '';
const luckyGuest = (s, g) => ({ id: g.id, ...person(s, { ...g, dept: lotOf(g) }) });
const nameKey = (v) => String(v ?? '').replace(/\([^)]*\)/g, '').replace(/\s+/g, '').toLowerCase();

function eligibleGuests(s) {
  const won = new Set(s.lucky.draws.map((d) => d.guestId));
  return s.guests.filter((g) => !won.has(g.id));
}

// Жагсаалт, тэнхимийн өнгө өөрчлөгдсөнийг проектор мэдэж, нэрсээ дахин ачаална
const guestsRev = (s) => crypto.createHash('sha1')
  .update(JSON.stringify(s.guests.map((g) => [publicGuest(s, g), luckyGuest(s, g)]))).digest('hex').slice(0, 10);

async function luckyInfo(s) {
  const pool = eligibleGuests(s);
  const last = lastDraw(s);
  return {
    guests: s.guests.length,
    guestsRev: guestsRev(s),
    eligible: pool.length,
    winners: s.lucky.draws.length,
    won: s.lucky.draws.map((d) => d.guestId), // хүрдэвчээс хасагдах нэрс
    // проектор машинаа азтан дээр зогсоохын тулд ялагчийг урьдчилж мэдэнэ (хэдэн секундын өмнө)
    current: last ? {
      id: last.id, n: last.n, ...person(s, last), guestId: last.guestId, claimed: last.claimed, at: last.at,
      of: last.of || pool.length + 1, // хэдэн зочноос сугалсан
    } : null,
    now: Date.now(),
  };
}

// Админд: азтануудын жагсаалт, тэнхим бүрийн дараагийн сугалаанд азтан болох боломж
async function luckyAdmin(s) {
  const pool = eligibleGuests(s);
  const depts = [...new Set([...s.departments, ...s.guests.map(lotOf)])];
  // үлдсэн хүнгүй тэнхим сугалаанд орохгүй
  const total = [...new Set(pool.map(lotOf))].reduce((a, dept) => a + deptWeight(s, dept), 0);
  return {
    ...(await luckyInfo(s)),
    draws: s.lucky.draws.map((d) => ({ id: d.id, n: d.n, ...person(s, d), claimed: d.claimed, at: d.at })),
    odds: depts.map((dept) => {
      const people = pool.filter((g) => lotOf(g) === dept);
      return {
        ...person(s, { firstName: '', dept }), people: people.length,
        wins: s.lucky.draws.filter((d) => d.dept === dept).length,
        less: !!dept && dept === s.settings.luckyLessDept,
        weight: deptWeight(s, dept),
        chance: people.length ? deptWeight(s, dept) / total : 0,
      };
    }).filter((o) => o.people || o.wins),
  };
}

async function guestsInfo(s) {
  const [claims, votes] = await Promise.all([store.allClaims(), store.allVotes(currentRound(s).id)]);
  const voted = new Set(votes.map((v) => v.voterId));
  return {
    guests: s.guests.length,
    linked: s.guests.filter((g) => claims[g.id]).length,
    list: s.guests.map((g) => ({ ...publicGuest(s, g), lot: g.lot || '', linked: !!claims[g.id], voted: voted.has(guestVoter(g.id)) })),
  };
}

async function status(s, voterId, screen) {
  const round = currentRound(s);
  const { votes, guestOf } = await people.get(round.id);
  // Vercel дээр нэрээ өөр серверт дөнгөж сонгосон байж болно — олдоогүй бол сангаас шууд асууна
  const guestId = guestOf[voterId] || (s.guests.length && !screen ? await store.myGuest(voterId) : null);
  const me = guestId && s.guests.find((g) => g.id === guestId);
  const mine = (me && votes.find((v) => v.voterId === guestVoter(me.id)))
    || votes.find((v) => (v.phone || v.voterId) === voterId);
  // азтан олон болох тул энэ зочны өөрийнх нь сугалаа: утас нь унтарч байгаад хожим асахад ч тасалбар гарна
  const draw = (me && s.lucky.draws.find((d) => d.guestId === me.id)) || lastDraw(s);
  return {
    votingOpen: s.settings.votingOpen,
    revealed: s.settings.revealed && (screen || Date.now() >= (s.settings.phonesAt || 0)), // утас проекторыг түрүүлэхгүй
    round: { n: round.n, id: round.id, roles: round.roles },
    totalVoters: votes.length,
    myVote: mine ? { princeId: mine.princeId || null, princessId: mine.princessId || null } : null,
    // тоолуур: үйлчлүүлэгч өөрийн цагийн зөрүүг now-оор засна
    revealAt: s.settings.revealAt,
    hasGuests: s.guests.length > 0,
    // luckyStage: админ проекторыг сугалааны машин руу шилжүүлсэн
    luckyStage: s.settings.luckyOpen,
    ...(screen ? { qr: s.settings.qrOpen, named: new Set(Object.values(guestOf)).size } : {}),
    film: s.film,
    me: me ? publicGuest(s, me) : null,
    // won зөвхөн азтаны өөрийнх нь утсанд true
    lucky: draw ? {
      id: draw.id, n: draw.n, at: draw.at, won: !!me && draw.guestId === me.id,
      ...(me && draw.guestId === me.id ? person(s, draw) : {}),
    } : null,
    now: Date.now(),
  };
}

// Нээлттэй байгаа проекторын хуудсууд (сүүлийн 15 секундэд мэдээлсэн)
async function activeScreens() {
  const now = Date.now();
  return Object.values(await store.allScreens()).filter((x) => now - x.at < 15000).sort((a, b) => b.at - a.at);
}

async function overview(s) {
  const [prince, princess, totalVoters, lucky, guests, screens] = await Promise.all([
    roleResult(s, 'prince'), roleResult(s, 'princess'), store.countVotes(currentRound(s).id), luckyAdmin(s), guestsInfo(s), activeScreens(),
  ]);
  return {
    candidates: s.candidates,
    departments: s.departments.map((name) => ({ name, ...s.deptStyles[name] })),
    deptColors: DEPT_COLORS,
    settings: s.settings,
    round: currentRound(s),
    totalVoters,
    results: { prince, princess },
    lucky,
    guests,
    program: s.program,
    film: s.film,
    played: s.played,
    screens,
    now: Date.now(),
  };
}

// ---------- API ----------

async function handleApi(req, res, url) {
  const route = `${req.method} ${url.pathname}`;
  const cookies = parseCookies(req);
  let voterId = cookies.voter;
  const setCookie = {};
  if (!voterId || !/^[a-f0-9]{32}$/.test(voterId)) {
    voterId = crypto.randomBytes(16).toString('hex');
    const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
    setCookie['Set-Cookie'] = `voter=${voterId}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax${secure}`;
  }

  if (route === 'GET /api/departments') {
    return sendJson(res, 200, (await loadState()).departments, setCookie);
  }

  if (route === 'GET /api/candidates') {
    return sendJson(res, 200, (await loadState()).candidates.map(publicCandidate), setCookie);
  }

  // ?screen — проектор: кэшгүй уншина. Vercel дээр хоёр серверийн кэш зөрвөл бичлэг, сугалаа ухарч харагдана.
  const screen = url.searchParams.has('screen');
  if (route === 'GET /api/status') {
    return sendJson(res, 200, await status(await loadState({ fresh: screen }), voterId, screen), setCookie);
  }

  if (route === 'GET /api/winners') {
    const s = await loadState();
    if (!s.settings.revealed && !isAdmin(req)) return sendJson(res, 403, { error: 'Ялагчийг хараахан зарлаагүй байна' });
    return sendJson(res, 200, await winners(s));
  }

  if (route === 'GET /api/lucky') {
    return sendJson(res, 200, await luckyInfo(await loadState({ fresh: screen })), setCookie);
  }

  // Зочдын жагсаалт: аль нэрийг өөр утас авсныг taken-ээр харуулна
  if (route === 'GET /api/guests') {
    const s = await loadState({ fresh: url.searchParams.has('lucky') });
    if (url.searchParams.has('lucky')) return sendJson(res, 200, s.guests.map((g) => luckyGuest(s, g)), setCookie); // проекторын хүрдэвч
    const claims = await store.allClaims();
    return sendJson(res, 200, s.guests.map((g) => ({
      ...publicGuest(s, g), taken: !!claims[g.id] && claims[g.id] !== voterId,
    })), setCookie);
  }

  if (route === 'POST /api/guests/claim') {
    if (setCookie['Set-Cookie']) return sendJson(res, 400, { error: 'Хуудсаа шинэчлээд дахин оролдоно уу. Болохгүй бол өөр хөтчөөр (Chrome, Safari) нээнэ үү' }, setCookie);
    const s = await loadState();
    const body = await readBody(req);
    const guest = s.guests.find((g) => g.id === body.guestId);
    if (!guest) return sendJson(res, 400, { error: 'Нэрээ жагсаалтаас сонгоно уу' });
    // санал өгсний дараа нэрээ солихгүй — эс бөгөөс нэг утас олон нэрээр санал өгнө
    const old = await store.myGuest(voterId);
    if (old && old !== guest.id && s.guests.some((g) => g.id === old)) {
      const votes = (await Promise.all(s.rounds.map((r) => store.allVotes(r.id)))).flat();
      if (votes.some((v) => v.voterId === guestVoter(old))) {
        return sendJson(res, 409, { error: 'Та энэ нэрээр санал өгсөн тул солих боломжгүй. Зохион байгуулагчид хандана уу' });
      }
    }
    const result = await store.claimGuest(guest.id, voterId);
    people.clear();
    if (result === 'taken') {
      return sendJson(res, 409, { error: 'Энэ нэрийг өөр утсаар сонгосон байна. Зохион байгуулагчид хандана уу' });
    }
    return sendJson(res, 200, await status(s, voterId));
  }

  if (route === 'POST /api/vote') {
    const body = await readBody(req); // эхлээд бүтнээр нь уншина: хаагдсаны дараа ирсэн санал тоологдохгүй
    const s = await loadState({ fresh: true });
    if (!s.settings.votingOpen) return sendJson(res, 409, { error: 'Санал хураалт хаагдсан байна' }, setCookie);
    if (setCookie['Set-Cookie']) {
      return sendJson(res, 400, { error: 'Хуудсаа шинэчлээд дахин оролдоно уу' }, setCookie);
    }
    const round = currentRound(s);
    // Жагсаалттай бол зөвхөн нэрээ сонгосон зочин, нэг нэрээс нэг л санал
    const guestId = s.guests.length ? await store.myGuest(voterId) : null;
    if (s.guests.length && !s.guests.some((g) => g.id === guestId)) {
      return sendJson(res, 403, { error: 'Санал өгөхийн тулд эхлээд нэрээ сонгоно уу' });
    }
    const vote = { voterId: guestId ? guestVoter(guestId) : voterId, phone: voterId, at: new Date().toISOString() };
    for (const role of Object.keys(round.roles)) {
      const id = body[role + 'Id'];
      if (!contenders(s, round, role).some((c) => c.id === id)) {
        return sendJson(res, 400, { error: `${ROLE_ACC[role]} сонгоно уу` });
      }
      vote[role + 'Id'] = id;
    }
    const result = await store.addVote(round.id, vote, clientIp(req), s.settings.onePerIp);
    people.clear();
    if (result === 'voted') return sendJson(res, 409, { error: 'Та аль хэдийн санал өгсөн байна' });
    if (result === 'ip') return sendJson(res, 409, { error: 'Энэ төхөөрөмжөөс аль хэдийн санал өгсөн байна' });
    return sendJson(res, 200, await status(s, voterId));
  }

  // --- админ ---
  if (url.pathname.startsWith('/api/admin/')) {
    if (!ADMIN_PASSWORD) {
      return sendJson(res, 503, { error: 'Админы нууц үг тохируулаагүй байна. Vercel → Settings → Environment Variables хэсэгт ADMIN_PASSWORD нэмнэ үү' });
    }
    if (!isAdmin(req)) return sendJson(res, 401, { error: 'Нууц үг буруу байна' });
    if (req.method === 'GET') return adminApi(route, req, res);
    if (req.body === undefined) req.body = await readBody(req);
    if (route === 'POST /api/admin/screen') return screenReport(req, res);
    return store.withLock(() => adminApi(route, req, res));
  }

  return sendJson(res, 404, { error: 'Олдсонгүй' });
}

// Проекторын хуудас 5 секунд тутам төлөвөө мэдээлнэ — админ баяр эхлэхээс өмнө бүгд бэлэн эсэхийг харна
async function screenReport(req, res) {
  const b = await readBody(req);
  if (!/^[a-z0-9]{6,20}$/.test(b.id || '')) return sendJson(res, 400, { error: 'Буруу хүсэлт' });
  const num = (x) => (Number.isFinite(x) ? x : 0);
  const films = b.films || {};
  await store.setScreen(b.id, {
    at: Date.now(),
    films: { 1: num(films[1]), 2: num(films[2]) }, // 0…1 татагдсан хэсэг, −1 файл алга
    sound: b.sound === true, full: b.full === true,
    playing: b.playing ? { part: num(b.playing.part), t: num(b.playing.t), d: num(b.playing.d), muted: b.playing.muted === true } : null,
  });
  return sendJson(res, 200, { ok: true });
}

// Баярын горимд түгжигдэх үйлдлүүд: санамсаргүй дарвал баярын мэдээлэл алдагдана
const LOCKED = new Set([
  'PUT /api/admin/candidates', 'PUT /api/admin/guests', 'POST /api/admin/claims-clear', 'POST /api/admin/reset-votes',
  'POST /api/admin/lucky-reset', 'POST /api/admin/party-prepare', 'PUT /api/admin/lucky-depts',
]);

function clearShow(s) {
  s.lucky = { draws: [] };
  s.rounds = [FIRST_ROUND()];
  s.settings.revealed = false;
  s.settings.revealAt = null;
  s.settings.luckyOpen = false;
  s.settings.qrOpen = false;
  s.film = null;
  s.played = {};
}

// Бичих үйлдлүүд store.withLock дотор нэг нэгээрээ ажиллана
async function adminApi(route, req, res) {
  const s = await loadState({ fresh: true });
  if (s.settings.partyMode && LOCKED.has(route)) {
    return sendJson(res, 409, { error: 'Баярын горим асаалттай тул түгжээтэй байна. Засах бол эхлээд баярын горимыг унтраана уу' });
  }
  {
    if (route === 'POST /api/admin/party-mode') {
      s.settings.partyMode = (await readBody(req)).on === true;
      await saveState(s);
      return sendJson(res, 200, await overview(s));
    }

    // Сургуулилтын дараа: туршилтын санал, азтан, утасны холболтыг цэвэрлэж, санал хураалтыг хаалттай үлдээнэ.
    // Зочид, нэр дэвшигч, хөтөлбөр хэвээр. Баярын горим асна.
    if (route === 'POST /api/admin/party-prepare') {
      await store.dropVotes(s.rounds.map((r) => r.id));
      await store.clearClaims();
      await store.clearScreens();
      people.clear();
      clearShow(s);
      s.settings.votingOpen = false;
      s.settings.onePerIp = false;
      s.settings.partyMode = true;
      await saveState(s);
      return sendJson(res, 200, await overview(s));
    }

    if (route === 'GET /api/admin/overview') {
      return sendJson(res, 200, await overview(s));
    }

    if (route === 'PUT /api/admin/candidates') {
      const body = await readBody(req);
      if (!Array.isArray(body.candidates)) return sendJson(res, 400, { error: 'Жагсаалт буруу байна' });
      const clean = [];
      for (const c of body.candidates) {
        const role = c.role === 'princess' ? 'princess' : c.role === 'prince' ? 'prince' : null;
        const firstName = String(c.firstName || '').trim();
        if (!role || !firstName) continue;
        clean.push({
          id: typeof c.id === 'string' && /^[a-f0-9]{12}$/.test(c.id) ? c.id : newId(),
          role,
          department: String(c.department || '').trim(),
          lastName: String(c.lastName || '').trim(),
          firstName,
          photo: typeof c.photo === 'string' && c.photo.startsWith('/uploads/') ? c.photo : '',
        });
      }
      // Тэнхим: { name, abbr, color, was } — was нь нэр солихоос өмнөх нэр, зочдын тэнхим дагаж солигдоно
      const depts = Array.isArray(body.departments) ? body.departments : s.departments;
      const cleanDepts = [];
      const styles = {};
      const renamed = new Map();
      for (const x of depts) {
        const d = typeof x === 'string' ? { name: x } : x || {};
        const name = cleanText(d.name);
        if (!name || cleanDepts.includes(name)) continue;
        cleanDepts.push(name);
        styles[name] = typeof x === 'string' ? s.deptStyles[name] : { abbr: d.abbr, color: d.color };
        if (typeof d.was === 'string' && d.was && d.was !== name) renamed.set(d.was, name);
      }
      for (const g of [...s.guests, ...s.lucky.draws]) if (renamed.has(g.dept)) g.dept = renamed.get(g.dept);
      for (const g of s.guests) if (renamed.has(g.lot)) g.lot = renamed.get(g.lot);
      if (renamed.has(s.settings.luckyLessDept)) s.settings.luckyLessDept = renamed.get(s.settings.luckyLessDept);
      for (const d of [...clean.map((c) => c.department), ...s.guests.flatMap((g) => [g.dept, g.lot])]) {
        if (!d || cleanDepts.includes(d)) continue;
        cleanDepts.push(d);
        styles[d] = s.deptStyles[d];
      }
      s.departments = cleanDepts;
      s.deptStyles = styles;
      fillDeptStyles(s);
      s.candidates = clean;
      await saveState(s);
      return sendJson(res, 200, await overview(s));
    }

    if (route === 'POST /api/admin/upload') {
      const body = await readBody(req);
      const m = /^data:image\/(jpeg|png|webp);base64,(.+)$/.exec(body.dataUrl || '');
      if (!m) return sendJson(res, 400, { error: 'Зөвхөн JPG, PNG, WEBP зураг оруулна' });
      const name = `${newId()}.${m[1] === 'jpeg' ? 'jpg' : m[1]}`;
      await store.putPhoto(name, Buffer.from(m[2], 'base64'));
      return sendJson(res, 200, { url: `/uploads/${name}` });
    }

    if (route === 'POST /api/admin/settings') {
      const body = await readBody(req);
      if (s.settings.partyMode) delete body.onePerIp;
      const wasRevealed = s.settings.revealed;
      for (const k of ['votingOpen', 'revealed', 'onePerIp']) {
        if (typeof body[k] === 'boolean') s.settings[k] = body[k];
      }
      if (body.votingOpen === true) s.played.vote ||= new Date().toISOString(); // баяр бодитоор эхэлсэн мөч
      if (body.revealed === true && !wasRevealed) s.played.reveal = new Date().toISOString();
      if (body.revealed === true) s.settings.phonesAt = Date.now() + 13000; // проектор 3-2-1 тоолоод нээнэ, утас түүний дараа
      // гараар тодруулсан/хаасан бол тоолуур зогсоно
      if (body.revealed === true || body.votingOpen === false) s.settings.revealAt = null;
      if (typeof body.revealed === 'boolean' || body.votingOpen === true) {
        s.settings.luckyOpen = false;
        closeQr(s);
      }
      if (Number.isFinite(body.countdownSeconds)) {
        s.settings.countdownSeconds = Math.min(3600, Math.max(10, Math.round(body.countdownSeconds)));
      }
      await saveState(s);
      return sendJson(res, 200, { settings: s.settings });
    }

    if (route === 'POST /api/admin/countdown') {
      // андуурч дарвал ялагчид, сугалаа проектороос алга болж, санал хураалт дахин нээгдэх тул
      if (s.settings.revealed) return sendJson(res, 409, { error: 'Ялагчид аль хэдийн тодорсон байна. Дахин тоолох бол эхлээд «Тодруулгыг нуух» дарна уу' });
      startCountdown(s);
      await saveState(s);
      return sendJson(res, 200, await overview(s));
    }

    if (route === 'POST /api/admin/countdown-cancel') {
      s.settings.revealAt = null;
      await saveState(s);
      return sendJson(res, 200, await overview(s));
    }

    if (route === 'POST /api/admin/runoff') {
      const body = await readBody(req);
      const roles = (Array.isArray(body.roles) ? body.roles : []).filter((r) => r === 'prince' || r === 'princess');
      if (!roles.length) return sendJson(res, 400, { error: 'Аль төрлөөр дахин санал хураахаа сонгоно уу' });
      const next = { n: currentRound(s).n + 1, id: newId(), roles: {} };
      for (const role of roles) {
        const { tied } = await roleResult(s, role);
        if (!tied.length) return sendJson(res, 409, { error: `${ROLE_GEN[role]} санал тэнцээгүй байна` });
        next.roles[role] = tied;
      }
      s.rounds.push(next);
      startCountdown(s); // дахин санал хураалт ч мөн тоолуураар дуусна
      await saveState(s);
      return sendJson(res, 200, await overview(s));
    }

    if (route === 'POST /api/admin/runoff-cancel') {
      if (s.rounds.length < 2) return sendJson(res, 409, { error: 'Цуцлах дахин санал хураалт алга' });
      const { id } = s.rounds.pop();
      s.settings.revealAt = null;
      s.settings.votingOpen = s.settings.revealed = false; // өмнөх шат хаалттай хэвээр, дүн нь өөрчлөгдөхгүй
      await store.dropVotes([id]);
      people.clear();
      await saveState(s);
      return sendJson(res, 200, await overview(s));
    }

    // Проектор дээр QR код гаргах, эсвэл хааж дараагийн хэсэг рүү шилжих
    if (route === 'POST /api/admin/qr-stage') {
      const { open } = await readBody(req);
      if (open) {
        if (s.settings.revealAt) return sendJson(res, 409, { error: 'Тоолуур явж байна — QR код гаргавал тоолуур халхлагдана' });
        if (s.settings.revealed || s.settings.luckyOpen) return sendJson(res, 409, { error: 'Проектор дээр ялагчид эсвэл сугалаа гарсан байна — эхлээд буцаана уу' });
        s.settings.qrOpen = true;
      } else closeQr(s);
      await saveState(s);
      return sendJson(res, 200, await overview(s));
    }

    // Проекторыг сугалааны машин руу шилжүүлэх, буцаах
    if (route === 'POST /api/admin/lucky-stage') {
      const { open } = await readBody(req);
      if (open && s.settings.votingOpen) {
        return sendJson(res, 409, { error: 'Санал хураалт нээлттэй байна — эхлээд ханхүү, гүнжийг тодруулна уу' });
      }
      if (open && !s.guests.length) return sendJson(res, 409, { error: 'Зочдын жагсаалт хоосон байна — доор оруулна уу' });
      s.settings.luckyOpen = !!open;
      if (open) closeQr(s);
      await saveState(s);
      return sendJson(res, 200, await overview(s));
    }

    // Проектор дээр бичлэг тоглуулах: part 1 | 2, бусад утгаар зогсооно. id өгвөл зөвхөн тэр тоглолтыг
    // зогсооно (дууссан бичлэгийн мэдээ шинээр эхэлсэн бичлэгийг зогсоохгүй).
    if (route === 'POST /api/admin/film') {
      const { part, id } = await readBody(req);
      if (part === 1 || part === 2) {
        // хоёр цонхноос зэрэг дарвал дөнгөж эхэлсэн бичлэг эхнээсээ дахин эхлэхгүй
        if (s.film && s.film.part === part && Date.now() - Date.parse(s.film.at) < 10000) return sendJson(res, 200, await overview(s));
        s.film = { id: newId(), part, at: new Date().toISOString(), before: s.played[part] };
        s.played[part] = s.film.at;
        closeQr(s);
      } else if (!id || (s.film && s.film.id === id)) {
        // андуурч эхлүүлээд гараар (id-гүй) шууд зогсоосон бичлэг «тоглосон»-д тооцогдохгүй
        if (!id && s.film && Date.now() - Date.parse(s.film.at) < 30000) s.played[s.film.part] = s.film.before;
        s.film = null;
      }
      await saveState(s);
      return sendJson(res, 200, await overview(s));
    }

    if (route === 'PUT /api/admin/program') {
      const body = await readBody(req);
      if (!Array.isArray(body.program)) return sendJson(res, 400, { error: 'Хөтөлбөр буруу байна' });
      s.program = cleanProgram(body.program);
      await saveState(s);
      return sendJson(res, 200, await overview(s));
    }

    // Азтаныг сервер crypto-гоор, дээрх боломжийн дүрмээр (pickWeighted) сонгоно. Проекторын машин
    // зөвхөн энэ үр дүнг харуулна. Олон удаа сугалж болно, өмнөх азтанууд дахин орохгүй.
    if (route === 'POST /api/admin/lucky-draw') {
      const last = lastDraw(s);
      if (last && Date.parse(last.at) + RESULT_MS > Date.now()) return sendJson(res, 409, { error: 'Сугалаа явж байна' });
      if (!s.settings.luckyOpen) return sendJson(res, 409, { error: 'Эхлээд проекторыг сугалаа руу шилжүүлнэ үү' });
      const pool = eligibleGuests(s);
      if (!pool.length) {
        return sendJson(res, 409, { error: s.guests.length ? 'Бүх зочин азтан болсон байна' : 'Зочдын жагсаалт хоосон байна — доор оруулна уу' });
      }
      const guest = pickWeighted(s, pool);
      const claims = await store.allClaims();
      s.lucky.draws.push({
        id: newId(),
        n: s.lucky.draws.length + 1,
        guestId: guest.id,
        lastName: guest.lastName,
        firstName: guest.firstName,
        dept: lotOf(guest),
        of: pool.length,
        claimed: !!claims[guest.id], // утсаа холбосон эсэх — проектор «утсаа шалгаарай» гэх эсэх
        at: new Date(Date.now() + SPIN_MS).toISOString(),
      });
      await saveState(s);
      return sendJson(res, 200, await luckyAdmin(s));
    }

    // Зочдын жагсаалтыг бүхэлд нь солино. Ижил зочны id хадгалагдана (утсаа холбосон хүмүүсийн
    // холболт алдагдахгүй): эхлээд нэр+тэнхим, дараа нь бүтэн нэр, эцэст нь овоггүй байсан зочинд
    // овог нэмсэн тохиолдол. Ижил нэртэй хоёр зочин хоёулаа сугалаанд үлдэнэ.
    if (route === 'PUT /api/admin/guests') {
      const body = await readBody(req);
      if (!Array.isArray(body.guests)) return sendJson(res, 400, { error: 'Жагсаалт буруу байна' });
      const clean = [];
      for (const x of body.guests) {
        const g = x && typeof x.firstName === 'string' ? x : toGuest({ name: x && x.name });
        const firstName = cleanText(g.firstName);
        if (firstName) clean.push({ id: '', lastName: cleanText(g.lastName), firstName, dept: resolveDept(s, x.dept) });
      }
      let left = s.guests.slice();
      const keepIds = (key, from = () => true, unique = false) => {
        const count = (list, k) => list.filter((g) => key(g) === k).length;
        for (const g of clean.filter((c) => !c.id)) {
          const k = key(g);
          const hit = left.find((o) => from(o) && key(o) === k);
          if (!hit || (unique && (count(clean, k) > 1 || count(s.guests, k) > 1))) continue;
          g.id = hit.id;
          if (hit.lot) g.lot = hit.lot; // сугалааны тэнхим нь хэвээр
          left = left.filter((o) => o !== hit);
        }
      };
      keepIds((g) => JSON.stringify([guestName(g), g.dept]));
      keepIds(guestName);
      keepIds((g) => g.firstName, (o) => !o.lastName, true);
      for (const g of clean) if (!g.id) g.id = newId();
      s.guests = clean;
      await saveState(s);
      return sendJson(res, 200, await overview(s));
    }

    // Сугалааны тэнхим: [{ name, dept }] — зочдыг нэрээр нь олж, тэнхимийг нь тавина. Харьяалал, санал хөндөгдөхгүй.
    if (route === 'PUT /api/admin/lucky-depts') {
      const body = await readBody(req);
      const byName = new Map((Array.isArray(body.rows) ? body.rows : [])
        .filter((x) => x && nameKey(x.name) && cleanText(x.dept)).map((x) => [nameKey(x.name), x]));
      if (!byName.size) return sendJson(res, 400, { error: 'Файлд тэнхим, нэр олдсонгүй' });
      const had = new Set(s.departments);
      const hit = new Set();
      for (const g of s.guests) {
        const key = nameKey(guestName(g));
        delete g.lot;
        if (!byName.has(key)) continue;
        g.lot = resolveDept(s, byName.get(key).dept);
        hit.add(key);
      }
      if (!hit.size) return sendJson(res, 400, { error: 'Файлын нэрс зочдын жагсаалттай таарсангүй' });
      // сугалаанд орох тэнхимүүд хоорондоо өөр өнгөтэй байна (байсан тэнхим өнгөө хадгална)
      const lots = [...new Set(s.guests.map(lotOf).filter(Boolean))].sort((a, b) => had.has(b) - had.has(a));
      const used = new Set();
      for (const d of lots) {
        const st = s.deptStyles[d];
        if (used.has(st.color)) {
          const all = lots.map((x) => s.deptStyles[x].color);
          st.color = DEPT_COLORS.find((c) => !used.has(c) && !all.includes(c)) || DEPT_COLORS.find((c) => !used.has(c)) || st.color;
        }
        used.add(st.color);
      }
      await saveState(s);
      return sendJson(res, 200, {
        ...(await overview(s)),
        lots: {
          matched: s.guests.filter((g) => g.lot).length, depts: new Set(s.guests.map((g) => g.lot).filter(Boolean)).size,
          unknown: [...byName].filter(([k]) => !hit.has(k)).map(([, x]) => cleanText(x.name)),
          without: s.guests.filter((g) => !g.lot).map(guestName),
        },
      });
    }

    if (route === 'POST /api/admin/claims-clear') {
      await store.clearClaims();
      people.clear();
      return sendJson(res, 200, await overview(s));
    }

    // Нэг зочны нэрийг чөлөөлөх: утас нь солигдсон (санал хэвээр) эсвэл өөр хүн нэрийг нь авсан
    // (dropVote — энэ шатны саналыг нь хасаж, зочин өөрөө дахин өгнө)
    if (route === 'POST /api/admin/guest-release') {
      const { guestId, dropVote } = await readBody(req);
      if (!s.guests.some((g) => g.id === guestId)) return sendJson(res, 400, { error: 'Зочин олдсонгүй' });
      if (dropVote && (!s.settings.votingOpen || s.settings.revealed)) {
        return sendJson(res, 409, { error: 'Санал хураалт хаагдсан тул саналыг цуцлах боломжгүй' });
      }
      await store.releaseGuest(guestId);
      if (dropVote) await store.dropVote(currentRound(s).id, guestVoter(guestId));
      people.clear();
      return sendJson(res, 200, await overview(s));
    }

    // Сүүлийн азтаныг цуцлах: нэр нь жагсаалтдаа, тэнхимийн боломж өмнөх хэмжээндээ буцна
    if (route === 'POST /api/admin/lucky-undo') {
      const { id } = await readBody(req); // сул сүлжээнд хоёр дарсан ч харагдаж байсан нэг азтан л цуцлагдана
      if (!id || (lastDraw(s) || {}).id === id) s.lucky.draws.pop();
      await saveState(s);
      return sendJson(res, 200, await luckyAdmin(s));
    }

    if (route === 'POST /api/admin/lucky-reset') {
      s.lucky = { draws: [] };
      await saveState(s);
      return sendJson(res, 200, await luckyAdmin(s));
    }

    // Ханхүү, гүнжийн санал хураалтыг эхнээс нь: баярын горимд ч болно. Сонгосон нэр, азтан, жагсаалт хэвээр.
    if (route === 'POST /api/admin/vote-restart') {
      await store.dropVotes(s.rounds.map((r) => r.id));
      people.clear();
      s.rounds = [FIRST_ROUND()];
      Object.assign(s.settings, { votingOpen: false, revealed: false, revealAt: null, luckyOpen: false });
      closeQr(s);
      await saveState(s);
      return sendJson(res, 200, await overview(s));
    }

    if (route === 'POST /api/admin/reset-votes') {
      await store.dropVotes(s.rounds.map((r) => r.id));
      people.clear();
      clearShow(s);
      s.settings.votingOpen = true;
      await saveState(s);
      return sendJson(res, 200, { ok: true });
    }
  }

  return sendJson(res, 404, { error: 'Олдсонгүй' });
}

// /uploads/<нэр> — нэр дэвшигчийн зураг (нэр нь санамсаргүй тул удаан кэшлэнэ)
async function handleUpload(req, res, url) {
  const name = path.basename(decodeURIComponent(url.pathname.slice('/uploads/'.length)));
  const type = MIME[path.extname(name).toLowerCase()];
  const buf = type && /^[a-f0-9]{12}\.\w+$/.test(name) ? await store.getPhoto(name) : null;
  if (!buf) return sendJson(res, 404, { error: 'Файл олдсонгүй' });
  res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'public, max-age=31536000, immutable' });
  res.end(buf);
}

// «//», буруу Host зэрэг хачин хаягнаас сервер унахгүй: зөвхөн зам, асуулгыг нь уншина
const siteUrl = (req) => new URL(req.url.replace(/^[\\/]+/, '/'), 'http://localhost');

// /api/* болон /uploads/* хүсэлтийг боловсруулна. Бусад замд false буцаана.
async function handle(req, res) {
  try {
    const url = siteUrl(req);
    if (url.pathname.startsWith('/api/')) { await handleApi(req, res, url); return true; }
    if (url.pathname.startsWith('/uploads/')) { await handleUpload(req, res, url); return true; }
    return false;
  } catch (err) {
    const msg = err.message || 'Алдаа гарлаа';
    if (res.headersSent) res.destroy();
    else sendJson(res, err.code === 'ERR_INVALID_URL' || /JSON|Хэт том/.test(msg) ? 400 : 500, { error: msg });
    return true;
  }
}

module.exports = { handle, siteUrl, ADMIN_PASSWORD, storeKind: store.kind };
