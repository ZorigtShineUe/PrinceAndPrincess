// Хадгалах газар. Компьютер дээр data/db.json файл, Vercel дээр Upstash Redis.
// Хоёулаа ижил функцуудтай:
//   getState / setState — нэр дэвшигч, тэнхим, тохиргоо, шатууд (нэг JSON)
//   countVotes / allVotes / addVote / dropVote / dropVotes — шат бүрийн санал (roundId-аар).
//     vote.voterId — саналын түлхүүр (зочны нэр эсвэл жагсаалтгүй үед браузер), vote.phone — браузер
//   putPhoto / getPhoto — нэр дэвшигчийн зураг
//   withLock — админы үйлдлүүдийг нэг нэгээр нь (state-ийг зэрэг бичиж бие биеийнхээ өөрчлөлтийг дарахгүй)
//   setScreen / allScreens / clearScreens — проекторын хуудасны төлөв (бичлэг татагдсан эсэх г.м)
//   claimGuest / myGuest / allVoterGuests / allClaims / releaseGuest / clearClaims — зочин нэрээ утсандаа холбох
const fs = require('fs');
const path = require('path');

function fileStore(dataDir) {
  const DB_FILE = path.join(dataDir, 'db.json');
  const COPY_FILE = path.join(dataDir, 'db.copy.json'); // автомат хуулбар: db.json эвдэрвэл эндээс сэргээнэ
  const UPLOAD_DIR = path.join(dataDir, 'uploads');
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });

  // data = { state, votes: {roundId: {voterId: vote}}, ips: {roundId: {ip: voterId}},
  //          claims: {guestId: voterId}, voterGuest: {voterId: guestId} }
  const data = load() || { state: null, votes: {}, ips: {}, claims: {}, voterGuest: {} };
  function read(file) {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
    return raw.state ? { votes: {}, ips: {}, claims: {}, voterGuest: {}, ...raw } : migrate(raw);
  }
  function load() {
    try {
      return read(DB_FILE);
    } catch (err) {
      if (err.code === 'ENOENT') {
        if (!fs.existsSync(COPY_FILE)) return null; // анх удаа — хоосон
        console.error('\n  АНХААР: data/db.json алга байна. Автомат хуулбараас (data/db.copy.json) эхэлж байна.');
        fs.copyFileSync(COPY_FILE, DB_FILE); // жишээ нэрээр эхэлж хуулбарыг дарж бичихгүй
        return load();
      }
      if (err.code) throw err; // файл түр түгжээтэй: хоосон жагсаалтаар эхэлж дарж бичихгүй, start.bat дахин асаана
      console.error(`\n  АНХААР: data/db.json эвдэрсэн байна (${err.message}).`);
      let copy;
      try {
        copy = read(COPY_FILE);
      } catch { // жишээ нэрээр эхэлж дарж бичихгүй
        console.error('  Автомат хуулбар (data/db.copy.json) алга тул сервер асаагүй. Юу ч дарж бичээгүй.\n  Нөөц хуулбараа data/db.json нэрээр тавиад дахин асаана уу.\n');
        process.exit(4);
      }
      fs.copyFileSync(DB_FILE, path.join(dataDir, `db.broken-${Date.now()}.json`));
      fs.copyFileSync(COPY_FILE, DB_FILE);
      console.error('  Автомат хуулбараас (data/db.copy.json) сэргээлээ. Сүүлийн хагас минутын өөрчлөлт дутуу байж магадгүй.\n');
      return copy;
    }
  }

  // Хуучин хэлбэр: { candidates, votes: [{round: n, ...}], settings, rounds, departments }
  function migrate(raw) {
    const { votes = [], ...state } = raw;
    const out = { state, votes: {}, ips: {}, claims: {}, voterGuest: {} };
    const rounds = Array.isArray(state.rounds) ? state.rounds : [];
    for (const v of votes) {
      const round = rounds.find((r) => r.n === (v.round || 1));
      if (!round || !round.id) continue;
      const { ip, round: _n, ...vote } = v;
      (out.votes[round.id] ||= {})[v.voterId] = vote;
      if (ip) (out.ips[round.id] ||= {})[ip] ||= v.voterId;
    }
    return out;
  }

  // Санах ойд байгаа нь үнэн, файл нь нөөц. Вирусны програм, нөөцлөлт файлыг яг тэр мөчид барьж байвал
  // (Windows: EPERM) зочинд алдаа харуулахгүй — чөлөөлөгдмөгц дахин хадгална.
  let retry = null;
  let failed = 0;
  let copying = null;
  const keepCopy = () => {
    copying ||= setTimeout(() => {
      copying = null;
      fs.writeFile(COPY_FILE, JSON.stringify(data, null, 2), () => {});
    }, 20000).unref();
  };
  if (data.state) keepCopy();
  function persist() {
    clearTimeout(retry);
    keepCopy();
    const tmp = DB_FILE + '.tmp';
    try {
      fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { flush: true }); // тог тасарсан ч файл бүтэн үлдэнэ
      fs.renameSync(tmp, DB_FILE);
      failed = 0;
    } catch (err) {
      failed += 1;
      if (failed === 20) console.error(`\n  АНХААР: data/db.json хадгалагдахгүй байна (${err.message}). Дискээ шалгана уу.`);
      retry = setTimeout(persist, 250);
    }
  }

  let queue = Promise.resolve();
  const screens = {}; // түр зуурын тул файлд бичихгүй

  return {
    kind: 'file',
    withLock(fn) {
      const run = queue.then(fn);
      queue = run.catch(() => {});
      return run;
    },
    async setScreen(id, info) { screens[id] = info; },
    async allScreens() { return { ...screens }; },
    async clearScreens() { for (const id of Object.keys(screens)) delete screens[id]; },
    async getState() { return data.state; },
    async setState(state) { data.state = state; persist(); },
    async countVotes(roundId) { return Object.keys(data.votes[roundId] || {}).length; },
    async allVotes(roundId) { return Object.values(data.votes[roundId] || {}); },
    // 'ok' | 'voted' (энэ хүн өгсөн) | 'ip' (энэ IP-ээс өгсөн)
    async addVote(roundId, vote, ip, onePerIp) {
      const votes = (data.votes[roundId] ||= {});
      const ips = (data.ips[roundId] ||= {});
      if (votes[vote.voterId]) return 'voted';
      if (onePerIp && ips[ip] && ips[ip] !== vote.voterId) return 'ip';
      const phone = 'phone:' + vote.phone; // нэг утас нэрээ сольж дахин санал өгөхгүй
      if (ips[phone] && ips[phone] !== vote.voterId) return 'voted';
      ips[phone] = vote.voterId;
      ips[ip] ||= vote.voterId;
      votes[vote.voterId] = vote;
      persist();
      return 'ok';
    },
    async dropVotes(roundIds) {
      for (const id of roundIds) { delete data.votes[id]; delete data.ips[id]; }
      persist();
    },
    async dropVote(roundId, voterId) {
      const ips = data.ips[roundId] || {};
      delete (data.votes[roundId] || {})[voterId];
      for (const k of Object.keys(ips)) if (ips[k] === voterId) delete ips[k];
      persist();
    },
    // 'ok' | 'taken' (өөр утас энэ нэрийг авсан). Нэг утас өөр нэр сонгвол өмнөхөө чөлөөлнө.
    async claimGuest(guestId, voterId) {
      const owner = data.claims[guestId];
      if (owner && owner !== voterId) return 'taken';
      const old = data.voterGuest[voterId];
      if (old && old !== guestId && data.claims[old] === voterId) delete data.claims[old];
      data.claims[guestId] = voterId;
      data.voterGuest[voterId] = guestId;
      persist();
      return 'ok';
    },
    async myGuest(voterId) { return data.voterGuest[voterId] || null; },
    async allVoterGuests() { return { ...data.voterGuest }; },
    async allClaims() { return { ...data.claims }; },
    async releaseGuest(guestId) {
      const owner = data.claims[guestId];
      delete data.claims[guestId];
      if (owner && data.voterGuest[owner] === guestId) delete data.voterGuest[owner];
      persist();
    },
    async clearClaims() { data.claims = {}; data.voterGuest = {}; persist(); },
    async putPhoto(name, buf) { fs.writeFileSync(path.join(UPLOAD_DIR, name), buf); },
    async getPhoto(name) {
      try { return fs.readFileSync(path.join(UPLOAD_DIR, path.basename(name))); } catch { return null; }
    },
  };
}

// Upstash Redis-ийн REST API (нэмэлт сангүй, fetch ашиглана)
function redisStore(url, token) {
  const P = 'shine:';
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

  // Зөвхөн уншдаг команд түр саатвал нэг удаа дахин оролдоно (бичих командыг давтахгүй)
  const READS = new Set(['GET', 'HGET', 'HGETALL', 'HLEN', 'HEXISTS']);
  async function pipe(cmds) {
    try {
      return await send(cmds);
    } catch (err) {
      if (!cmds.every(([c]) => READS.has(c))) throw err;
      return send(cmds);
    }
  }
  async function send(cmds) {
    const res = await fetch(`${url}/pipeline`, { method: 'POST', headers, body: JSON.stringify(cmds), signal: AbortSignal.timeout(5000) });
    if (!res.ok) throw new Error(`Redis алдаа (${res.status})`);
    const out = await res.json();
    const bad = out.find((r) => r.error);
    if (bad) throw new Error(`Redis алдаа: ${bad.error}`);
    return out.map((r) => r.result);
  }
  const cmd = async (...args) => (await pipe([args]))[0];
  const hash = async (key) => { // HGETALL → { талбар: утга }
    const flat = (await cmd('HGETALL', key)) || [];
    const out = {};
    for (let i = 0; i < flat.length; i += 2) out[flat[i]] = flat[i + 1];
    return out;
  };

  const UNLOCK = "if redis.call('GET',KEYS[1])==ARGV[1] then return redis.call('DEL',KEYS[1]) end return 0";

  return {
    kind: 'redis',
    async withLock(fn) {
      const token = Math.random().toString(36).slice(2) + Date.now();
      const until = Date.now() + 9000;
      while ((await cmd('SET', P + 'lock', token, 'NX', 'PX', '8000')) !== 'OK') {
        if (Date.now() > until) throw new Error('Өөр үйлдэл хийгдэж байна. Дахин дарна уу');
        await new Promise((r) => setTimeout(r, 60 + Math.random() * 60));
      }
      try {
        return await fn();
      } finally {
        await cmd('EVAL', UNLOCK, '1', P + 'lock', token).catch(() => {}); // болохгүй бол 8 секундын дараа өөрөө тайлагдана
      }
    },
    async setScreen(id, info) { await cmd('HSET', P + 'screens', id, JSON.stringify(info)); },
    async allScreens() {
      const all = await hash(P + 'screens');
      return Object.fromEntries(Object.entries(all).map(([id, v]) => [id, JSON.parse(v)]));
    },
    async clearScreens() { await cmd('DEL', P + 'screens'); },
    async getState() {
      const raw = await cmd('GET', P + 'state');
      return raw ? JSON.parse(raw) : null;
    },
    async setState(state) { await cmd('SET', P + 'state', JSON.stringify(state)); },
    async countVotes(roundId) { return Number(await cmd('HLEN', P + 'votes:' + roundId)) || 0; },
    async allVotes(roundId) {
      return Object.values(await hash(P + 'votes:' + roundId)).map((v) => JSON.parse(v));
    },
    // HSETNX тул нэг хүн хоёр удаа зэрэг илгээсэн ч нэг л санал бүртгэгдэнэ
    async addVote(roundId, vote, ip, onePerIp) {
      const votesKey = P + 'votes:' + roundId;
      const ipsKey = P + 'ips:' + roundId;
      const phone = 'phone:' + vote.phone; // нэг утас нэрээ сольж дахин санал өгөхгүй
      const [exists, , owner] = await pipe([
        ['HEXISTS', votesKey, vote.voterId],
        ['HSETNX', ipsKey, ip, vote.voterId],
        ['HGET', ipsKey, ip],
      ]);
      if (Number(exists)) return 'voted';
      if (onePerIp && owner && owner !== vote.voterId) return 'ip';
      const [, votedAs] = await pipe([['HSETNX', ipsKey, phone, vote.voterId], ['HGET', ipsKey, phone]]);
      if (votedAs !== vote.voterId) return 'voted';
      const added = await cmd('HSETNX', votesKey, vote.voterId, JSON.stringify(vote));
      return Number(added) ? 'ok' : 'voted';
    },
    async dropVotes(roundIds) {
      if (!roundIds.length) return;
      await cmd('DEL', ...roundIds.flatMap((id) => [P + 'votes:' + id, P + 'ips:' + id]));
    },
    async dropVote(roundId, voterId) {
      const ips = await hash(P + 'ips:' + roundId);
      const mine = Object.keys(ips).filter((k) => ips[k] === voterId);
      await pipe([
        ['HDEL', P + 'votes:' + roundId, voterId],
        ...(mine.length ? [['HDEL', P + 'ips:' + roundId, ...mine]] : []),
      ]);
    },
    // HSETNX тул хоёр утас нэг нэрийг зэрэг сонговол эхнийх нь л авна
    async claimGuest(guestId, voterId) {
      const [, owner, old] = await pipe([
        ['HSETNX', P + 'claims', guestId, voterId],
        ['HGET', P + 'claims', guestId],
        ['HGET', P + 'voterGuest', voterId],
      ]);
      if (owner !== voterId) return 'taken';
      const cmds = [['HSET', P + 'voterGuest', voterId, guestId]];
      if (old && old !== guestId && (await cmd('HGET', P + 'claims', old)) === voterId) cmds.push(['HDEL', P + 'claims', old]);
      await pipe(cmds);
      return 'ok';
    },
    async myGuest(voterId) { return (await cmd('HGET', P + 'voterGuest', voterId)) || null; },
    async allVoterGuests() { return hash(P + 'voterGuest'); },
    async allClaims() { return hash(P + 'claims'); },
    async releaseGuest(guestId) {
      const owner = await cmd('HGET', P + 'claims', guestId);
      if (!owner) return;
      const cmds = [['HDEL', P + 'claims', guestId]];
      if ((await cmd('HGET', P + 'voterGuest', owner)) === guestId) cmds.push(['HDEL', P + 'voterGuest', owner]);
      await pipe(cmds);
    },
    async clearClaims() { await cmd('DEL', P + 'claims', P + 'voterGuest'); },
    async putPhoto(name, buf) { await cmd('SET', P + 'photo:' + name, buf.toString('base64')); },
    async getPhoto(name) {
      const raw = await cmd('GET', P + 'photo:' + name);
      return raw ? Buffer.from(raw, 'base64') : null;
    },
  };
}

// Vercel дээр Redis заавал хэрэгтэй (файлын систем түр зуурынх тул санал алдагдана)
function missingStore() {
  const fail = async () => {
    throw new Error('Мэдээллийн сан холбогдоогүй байна. Vercel → Storage хэсгээс Upstash Redis нэмнэ үү');
  };
  return new Proxy({ kind: 'missing' }, { get: (t, k) => (k in t ? t[k] : fail) });
}

function createStore(dataDir) {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) return redisStore(url.replace(/\/$/, ''), token);
  if (process.env.VERCEL) return missingStore();
  return fileStore(dataDir);
}

module.exports = { createStore };
