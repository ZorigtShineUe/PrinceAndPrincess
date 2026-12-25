// Удирдлагын хэсэг: нэр дэвшигчдийн хүснэгт, санал хураалтын тохиргоо.
(function () {
  const KEY_STORE = 'shine2027-admin';
  const ROLE_LABEL = { prince: 'Ханхүү', princess: 'Гүнж' };
  const { esc, fullName } = Shine;
  const $ = (s) => document.querySelector(s);

  let key = localStorage.getItem(KEY_STORE) || '';
  let rows = [];
  let departments = []; // [{ name, abbr, color, was }] — was: серверт хадгалагдсан нэр (нэр солиход зочид дагана)
  let deptColors = [];
  let guestList = [];
  let counts = {};
  let settings = {};
  let pollTimer = null;

  const call = (url, opts = {}) => Shine.api(url, { ...opts, headers: { 'x-admin-key': key } });

  function say(el, text, isErr) {
    el.textContent = text;
    el.classList.toggle('err', !!isErr);
  }

  // Баталгаажуулах цонх. Хөтчийн confirm()-ийг зарим хөтөч (апп доторх браузер) харуулалгүй «үгүй» гэж хариулдаг.
  // Enter санамсаргүй дарвал юу ч устахгүй: анхны товч нь «Үгүй».
  function ask(text, yes = 'Тийм', danger = /УСТАНА|устга|устна|цуцл|цэвэрл/i.test(text)) {
    const box = $('#ask');
    if (box.open) return Promise.resolve(false);
    $('#ask-text').textContent = text;
    $('#ask-yes').textContent = yes;
    $('#ask-yes').classList.toggle('danger', danger);
    box.returnValue = '';
    box.showModal();
    $('#ask-no').focus();
    return new Promise((resolve) => {
      box.addEventListener('close', () => resolve(box.returnValue === 'yes'), { once: true });
    });
  }

  // ---------- нэвтрэх ----------
  $('#login').addEventListener('submit', async (e) => {
    e.preventDefault();
    // Кирилл үсгийг браузер сервер рүү илгээдэггүй: «сервертэй холбогдсонгүй» гэхийн оронд гарын хэлийг сануулна
    if (/[^\x20-\x7e]/.test($('#pw').value)) return say($('#login-msg'), 'Нууц үг буруу байна. Гарын хэлийг англи (ENG) болгоод дахин бичнэ үү.', true);
    key = $('#pw').value;
    try {
      await loadAll();
      localStorage.setItem(KEY_STORE, key);
    } catch (err) {
      say($('#login-msg'), err.message, true);
    }
  });

  $('#logout').addEventListener('click', () => {
    localStorage.removeItem(KEY_STORE);
    location.reload();
  });

  async function loadAll() {
    const data = await call('/api/admin/overview');
    rows = data.candidates.map((c) => ({ ...c }));
    departments = data.departments.map((d) => ({ ...d, was: d.name }));
    applyOverview(data);
    renderRows();
    renderDepartments();
    $('#login').hidden = true;
    $('#panel').hidden = false;
    clearInterval(pollTimer);
    pollTimer = setInterval(refreshStats, 5000);
  }

  let fails = 0;
  let asking = false;
  async function refreshStats() {
    if (asking) return; // сул сүлжээнд хүсэлтүүд давхарлахгүй
    asking = true;
    const seq = applied;
    try {
      const data = await call('/api/admin/overview');
      if (seq === applied) applyOverview(data); // энэ хооронд товч дарсан бол хуучин хариуг хаяна
      fails = 0;
    } catch (err) {
      fails += 1;
      $('#offline').textContent = `Сервертэй холбогдохгүй байна — дэлгэц дээрх мэдээлэл хуучирсан байж болно. ${err.message}`;
    }
    asking = false;
    $('#offline').hidden = fails < 2;
  }
  let applied = 0;

  function applyOverview(data) {
    applied += 1;
    counts = {};
    for (const role of ['prince', 'princess']) data.results[role].list.forEach((c) => { counts[c.id] = c.votes; });
    settings = data.settings;
    deptColors = data.deptColors;
    $('#total').textContent = data.totalVoters;
    $('#s-open').checked = settings.votingOpen;
    // ялагчид гарсан үед нээвэл сугалаа дэлгэцээс алга болж, дараа нь ч нээгдэхгүй (эхлээд «Тодруулгыг нуух»)
    $('#s-open').disabled = settings.revealed && !settings.votingOpen;
    $('#s-ip').checked = settings.onePerIp;
    $('#restart').disabled = !(data.totalVoters || settings.revealed || settings.revealAt || data.round.n > 1);
    $('#reveal').textContent = settings.revealed ? 'Тодруулгыг нуух' : 'Ханхүү, Гүнж тодруулах';
    deadline = Shine.deadlineFrom(settings.revealAt, data.now);
    if (document.activeElement !== $('#cd-min')) $('#cd-min').value = settings.countdownSeconds / 60;
    tickTimer();
    renderResults(data);
    renderRunoff(data);
    renderLucky(data.lucky);
    renderGuests(data.guests);
    film = data.film;
    program = data.program;
    candidateCount = data.candidates.length;
    live = data;
    serverOffset = data.now - Date.now();
    renderProgram();
    renderLive();
  }

  // ---------- шууд удирдлага: цаг, дараагийн алхам, бэлэн байдал ----------
  let live = null; // сүүлийн overview
  let serverOffset = 0;
  // Утас, компьютерийн цаг буруу байж болох тул серверийн цагийг Улаанбаатарын бүсээр харуулна
  const ubFormat = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ulaanbaatar', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const ubTime = (ms) => ubFormat.format(new Date(ms));
  const ubNow = () => minutes(ubTime(Date.now() + serverOffset));

  // Андуурч эсвэл туршиж хаасан санал хураалтыг дахин нээхийг санал болгоно. Харин тодруулахын өмнөхөн
  // гараар хаасан (тэнцлийг урьдчилж харах) эсвэл сугалаа эхэлсэн бол дууссанд тооцно.
  const voteOver = () => {
    const at = minutes((program.find((p) => p.action === 'reveal') || {}).time);
    return isDone('lucky') || (live.totalVoters > 0 && at != null && at + shift() - ubNow() <= 15);
  };
  // Баяр хуваариас эрт, хожуу эхэлж болох тул эхлэлийг цагаар биш, санал хураалт анх нээгдсэнээр тооцно.
  // Түүнээс 10-аас дээш минутын өмнөх бичлэг, сугалаа бол туршилт (дуу, дүрс, машиныг шалгасан).
  const trial = (at) => {
    if (!at || !program.some((p) => p.action === 'vote')) return false;
    if (!live.played.vote) return !settings.votingOpen;
    return Date.parse(at) < Date.parse(live.played.vote) - 10 * 60000;
  };
  // Бодит явц хуваариас хэдэн минут зөрж байна (+ хоцорсон, − түрүүлсэн): хамгийн сүүлийн хийсэн алхмаар
  function shift() {
    const done = { vote: live.played.vote, film1: live.played[1], film2: live.played[2], reveal: settings.revealed && live.played.reveal };
    let by = 0;
    for (const p of program) {
      const due = minutes(p.time);
      if (done[p.action] && due != null && !trial(done[p.action])) by = minutes(ubTime(Date.parse(done[p.action]))) - due;
    }
    return Math.abs(by) <= 180 ? by : 0; // өдрийн туршилт хуваарийг хөдөлгөхгүй
  }
  // Нээсэн санал хураалтыг дундуур нь хаасан: дараагийн алхам нь дахин нээх, хуваарийн цаг хамаагүй
  const reopening = (step) => !!step && step.action === 'vote' && !!live.played.vote;
  // Хөтөлбөрийн аль мөрөнд явж байна: зөрүүг тооцно, хийгдээгүй алхмыг өнгөрөөхгүй
  function programNow() {
    const step = nextStep();
    const due = step && step.action !== 'qr' && !reopening(step) ? minutes(step.time) : null;
    const now = ubNow() - shift();
    return due != null && now > due ? due : now;
  }
  const drawn = () => live.lucky.draws.some((d) => !trial(d.at)); // жинхэнэ сугалаа эхэлсэн
  const isDone = (action) => ({
    qr: () => !!live.played.qr && Date.now() + serverOffset - Date.parse(live.played.qr) < 90 * 60000, // түүнээс өмнөх нь туршилт
    vote: () => settings.votingOpen || settings.revealed || live.round.n > 1 || voteOver(),
    film1: () => !!live.played[1],
    film2: () => !!live.played[2],
    reveal: () => settings.revealed,
    lucky: () => settings.luckyOpen || drawn(),
  })[action]();
  // Тодорсон ялагчид тэнцсэн бол сугалаанаас өмнө дахин санал хураана
  const tiedRoles = () => (settings.revealed ? ['prince', 'princess'].filter((r) => live.results[r].tied.length) : []);
  // Дэлгэцийн дараагийн алхам: хамгийн сүүлд хийснээс хойших эхний мөр
  function nextStep() {
    const steps = program.filter((p) => p.action);
    if (!steps.length && !settings.qrOpen) return null;
    // тоолуур явж байхад, дахин санал хураах үед тоглуулаагүй үлдсэн бичлэгийг санал болгохгүй
    if (settings.revealAt || ((tiedRoles().length || (live.round.n > 1 && !settings.revealed)) && !isDone('lucky'))) return steps.find((p) => p.action === 'reveal') || null;
    const vote = steps.find((p) => p.action === 'vote');
    // QR код проектор дээр байвал дараагийн алхам нь түүнийг хаах
    if (settings.qrOpen) return steps.find((p) => p.action === 'qr') || { action: 'qr', time: '', title: 'QR код' };
    if (vote && !isDone('vote')) {
      const qr = steps.slice(0, steps.indexOf(vote)).find((p) => p.action === 'qr');
      const late = minutes(vote.time) != null && ubNow() >= minutes(vote.time); // эхлэх цаг болсон бол QR-ыг алгасна
      return qr && !isDone('qr') && !late ? qr : vote; // бичлэгийг түрүүлж тоглуулсан ч санал хураалтыг алгасахгүй
    }
    let last = -1;
    steps.forEach((p, i) => { if (isDone(p.action) && !trial(live.played[p.action.slice(4)])) last = i; });
    return steps[last + 1] || null;
  }

  // Товлосон цагаас нь эрт, давтаж, эсвэл проектор холбогдоогүй үед асууна
  async function sure(action) {
    if (!live) return true;
    const film = action === 'film1' || action === 'film2';
    if (film && !live.screens.length && !(await ask('Проекторын дэлгэц холбогдоогүй байна. Бичлэгийг эхлүүлэх үү?'))) return false;
    if (!settings.partyMode) return true; // туршиж байхад саад болохгүй
    const part = film && Number(action.slice(4));
    if (part && live.played[part]) return ask(`Энэ бичлэг ${ubTime(Date.parse(live.played[part]))}-д тоглосон. Дахин тоглуулах уу?`);
    const row = program.find((p) => p.action === action);
    const at = row && minutes(row.time);
    if (at != null && at + shift() - ubNow() > 15) return ask(`«${row.title}» хөтөлбөрт ${/\d{1,2}:\d{2}/.exec(row.time)[0]} цагт байна, одоо ${ubTime(Date.now() + serverOffset)}. Одоо эхлүүлэх үү?`);
    return true;
  }

  function renderLive() {
    if (!live) return;
    const now = ubNow();
    $('#lv-clock').textContent = ubTime(Date.now() + serverOffset);
    document.body.classList.toggle('party', settings.partyMode);
    $('#lv-party').checked = settings.partyMode;
    if (settings.votingOpen && /^Бэлэн боллоо/.test($('#lv-msg').textContent)) say($('#lv-msg'), ''); // санал хураалт нээгдсэн бол «хаалттай» гэсэн мэдээ үлдэхгүй

    const screenOn = live.screens[0];
    const playing = screenOn && screenOn.playing;
    const by = shift();
    const pace = Math.abs(by) < 5 ? '' : ` · ${Math.abs(by)} минут ${by > 0 ? 'хоцорч' : 'түрүүлж'} явна`;
    const row = programNow();
    const start = program.map((p) => minutes(p.time));
    const at = program.map((p, i) => i).filter((i) => start[i] != null && row >= start[i] && row < endOf(i, start));
    let text = at.length ? `Хөтөлбөрөөр одоо: ${program[at[at.length - 1]].title}` : 'Хөтөлбөрөөр одоо: —';
    if (film) {
      const left = playing && playing.d ? Math.max(0, playing.d - playing.t - (Date.now() + serverOffset - screenOn.at) / 1000) : null;
      text = `${film.part === 1 ? 'Нээлтийн' : 'Тоололтын'} бичлэг явж байна${left != null ? ` — ${Shine.clock(left * 1000)} үлдсэн` : ''}`;
    } else if (settings.qrOpen) text = `Проектор дээр QR код байна — ${live.guests.linked} зочин нэрээ сонгосон`;
    else if (deadline != null) text = `Тодруулга хүртэл ${Shine.clock(Math.max(0, deadline - Date.now()))}`;
    $('#lv-now').textContent = text + pace;

    const step = nextStep();
    const b = step && actionButton(step.action);
    const planned = step && !reopening(step) ? minutes(step.time) : null;
    const due = planned == null ? null : planned + by;
    const diff = due == null ? null : due - now;
    const about = due == null || !pace ? '' : ` (одоогийн явцаар ~${String(Math.floor(due / 60) % 24).padStart(2, '0')}:${String(due % 60).padStart(2, '0')})`;
    const when = diff == null ? '' : diff > 60 ? '' : diff > 0 ? ` — ${diff} минутын дараа` : diff === 0 ? ' — яг одоо' : ` — ${-diff} минут хоцорч байна`;
    $('#lv-next').textContent = settings.qrOpen ? 'Зочид уншуулж дууссаны дараа «Дараагийн хэсэг рүү шилжих» дарна.' : reopening(step) ? 'Санал хураалт хаалттай байна. Үргэлжлүүлэх бол дахин нээнэ.' : step ? `Дэлгэцийн дараагийн алхам: ${step.time} ${step.title}${about}${when}`
      : settings.luckyOpen ? `Сугалаа: машин гарч ирмэгц проектор дээр Space, эсвэл доорх «Азтан сугалах» хэсэгт «${$('#lk-draw').textContent}» дарна.` : 'Дэлгэцийн бүх алхам хийгдсэн.';
    $('#lv-next').classList.toggle('late', diff != null && diff <= 0 && diff > -180);
    $('#lv-go').hidden = !b || b.off;
    if (b) { $('#lv-go').textContent = b.text; $('#lv-go').dataset.action = step.action; }

    const qr = actionButton('qr');
    $('#qr-btn').textContent = qr.text;
    $('#qr-btn').disabled = !!qr.off;
    $('#qr-btn').classList.toggle('ghost', !settings.qrOpen);
    $('#qr-named').textContent = `${live.guests.linked} / ${live.guests.guests}`;

    const checks = [];
    const add = (ok, good, bad) => checks.push(`<li${ok ? '' : ' class="bad"'}>${esc(ok ? good : bad)}</li>`);
    // туршилтын санал, тоглуулсан бичлэг, азтан баярт үлдвэл дүн, дараагийн алхмыг буруу болгоно
    const first = minutes((program.find((p) => p.action && p.action !== 'qr') || {}).time);
    if (first != null && first - now > 60 && (live.totalVoters || live.lucky.draws.length || live.played.vote || settings.revealed)) {
      add(false, '', `Туршилтын мэдээлэл үлдсэн (${live.totalVoters} санал, ${live.lucky.draws.length} азтан): туршиж дуусаад баярын горимыг унтрааж, «Туршилтыг цэвэрлэж, баярт бэлтгэх» дарна`);
    }
    // цуцлаагүй үлдсэн туршилтын азтаны утсанд алтан тасалбар, сугалааны эхэнд проектор дээр нэр нь гарна
    if (live.lucky.draws.length && !drawn()) {
      add(false, '', `Туршилтын ${live.lucky.draws.length} азтан үлдсэн: утсанд нь алтан тасалбар гарна. Доорх «Азтан сугалах» хэсэгт «Сүүлийн азтаныг цуцлах» дарна`);
    }
    // нээсний дараа андуурч хаасан бол бүх утас хүлээсээр үлдэнэ (хараахан нээгээгүйг «дараагийн алхам» сануулна)
    if (live.played.vote && !settings.votingOpen && !settings.revealed && live.round.n === 1 && !drawn()) {
      add(false, '', 'Санал хураалт хаалттай: зочид одоо санал өгч чадахгүй. Нээх бол доорх хөтөлбөрийн «Санал хураалт нээх» товч');
    }
    add(!!screenOn, 'Проекторын дэлгэц холбогдсон', 'Проекторын дэлгэц холбогдоогүй: тэр компьютерийн браузерт энд нэвтэрч, «Проекторын дэлгэц»-ийг нээнэ');
    if (screenOn) {
      add(live.screens.length < 2, 'Проекторын хуудас нэг цонхонд нээлттэй', `Проекторын хуудас ${live.screens.length} цонхонд нээлттэй: дуу давхцана, нэгийг нь үлдээнэ`);
      [[1, 'Нээлтийн бичлэг'], [2, 'Тоололтын бичлэг']].forEach(([n, name]) => {
        const r = screenOn.films[n];
        add(r === 1, `${name} проекторт татагдсан`, r < 0 ? `${name}: сайт дээр файл алга` : `${name} татагдаж байна: ${Math.round(r * 100)}%`);
      });
      add(screenOn.sound && !(playing && playing.muted), 'Проекторын дуу нээлттэй', 'Проекторын дуу хаалттай: проектор дээр «Дэлгэцийг эхлүүлэх» дарна');
      add(screenOn.full, 'Проектор бүтэн дэлгэцтэй', 'Проектор бүтэн дэлгэц биш: проектор дээр F дарна');
    }
    add(live.guests.guests > 0, `Зочид: ${live.guests.guests}, нэрээ сонгосон ${live.guests.linked}, санал өгсөн ${live.totalVoters}`, 'Зочдын жагсаалт хоосон байна');
    add(!settings.onePerIp, 'IP хаягийн хязгаарлалт унтраалттай', 'IP хаягийн хязгаарлалт асаалттай: гар утасны дата ашигласан зочид санал өгч чадахгүй');
    add(settings.partyMode, 'Баярын горим асаалттай', 'Баярын горим унтраалттай: жагсаалт, санал санамсаргүй устаж болно');
    const html = checks.join('');
    if ($('#lv-checks').dataset.html !== html) {
      $('#lv-checks').dataset.html = html;
      $('#lv-checks').innerHTML = html;
    }
  }
  setInterval(renderLive, 1000);

  async function runAction(btn, msgEl) {
    const action = btn.dataset.action;
    let b = actionButton(action);
    if (!b || b.off || btn.disabled) return;
    if (!b.stop) {
      if (!(await sure(action))) return;
      b = actionButton(action); // асууж байх хооронд өөр цонхноос эхэлсэн байж болно
      if (!b || b.off || b.stop) return;
    }
    btn.disabled = true;
    try {
      const data = await b.run();
      if (data) applyOverview(data);
      say(msgEl, b.msg || '');
      setTimeout(() => { if (msgEl.textContent === b.msg) say(msgEl, ''); }, 10000); // хуучирсан мэдээ үлдэхгүй
    } catch (err) {
      say(msgEl, err.message, true);
      setTimeout(() => { if (msgEl.textContent === err.message) say(msgEl, ''); }, 15000); // холболт сэргэсний дараа хуучин алдаа үлдэхгүй
    }
    btn.disabled = false;
  }
  // Дараагийн алхмын товч дарсны дараа өөр алхам болж солигддог тул давхар даралтаас 2 секунд хамгаална
  $('#lv-go').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    if (btn.dataset.hold) return;
    btn.dataset.hold = '1';
    btn.style.opacity = .4;
    await runAction(btn, $('#lv-msg'));
    setTimeout(() => { delete btn.dataset.hold; btn.style.opacity = ''; }, 2000); // сул сүлжээнд ч товч солигдсоноос хойш 2 секунд
  });

  // Дарсны дараа байрандаа эсрэг үйлдэл болж солигддог товчнууд (эхлүүлэх ↔ зогсоох): хоёр товшсон хүний
  // хоёр дахь товшилт дөнгөж эхэлсэн бичлэг, тоолуур, сугалааг буцааж зогсоохгүй
  let pressed = -1000;
  addEventListener('click', (e) => {
    if (!e.target.closest('#program button, #qr-btn, #lk-stage, #cd-start, #cd-stop')) return;
    if (e.timeStamp - pressed < 1000) e.stopPropagation();
    else pressed = e.timeStamp;
  }, true);

  $('#lv-party').addEventListener('change', async (e) => {
    const on = e.target.checked;
    if (!on && !(await ask('Баярын горимыг унтраах уу? Жагсаалт, санал устгах хэсгүүд нээгдэнэ.'))) { e.target.checked = true; return; }
    // туршилтын санал, азтан баярын дүнд орчихгүй
    if (on && live.totalVoters + live.guests.linked + live.lucky.draws.length && !(await ask(`Одоо ${live.totalVoters} санал, ${live.guests.linked} сонгосон нэр, ${live.lucky.draws.length} азтан бүртгэлтэй байна.\n\nТуршилтынх бол «Үгүй» дараад улаан «Туршилтыг цэвэрлэж, баярт бэлтгэх» товчийг дарна уу.\n\nБүгдийг хэвээр үлдээгээд баярын горимыг асаах уу?`))) { e.target.checked = false; return; }
    try {
      applyOverview(await call('/api/admin/party-mode', { method: 'POST', body: { on } }));
      say($('#lv-msg'), on ? 'Баярын горим аслаа.' : 'Баярын горим унтарлаа.');
    } catch (err) {
      e.target.checked = !on;
      say($('#lv-msg'), err.message, true);
    }
  });
  $('#lv-prepare').addEventListener('click', async () => {
    if (!(await ask(`УСТАНА: ${live.totalVoters} хүний санал, ${live.guests.linked} сонгосон нэр, ${live.lucky.draws.length} азтан. Баяр эхэлсэн бол «Үгүй» дарна уу!\n\nТуршилтын энэ бүхнийг устгаж, санал хураалтыг хаагаад баярын горимыг асаах уу? Зочид, нэр дэвшигч, хөтөлбөр хэвээр үлдэнэ. Буцаах боломжгүй.`))) return;
    try {
      applyOverview(await call('/api/admin/party-prepare', { method: 'POST' }));
      say($('#lv-msg'), 'Бэлэн боллоо. Санал хураалт хаалттай — баяр эхлэхэд «Санал хураалт нээх» дарна.');
    } catch (err) {
      say($('#lv-msg'), err.message, true);
    }
  });

  // ---------- баярын хөтөлбөр ----------
  // Мөрийн товч: бичлэг тоглуулах, ханхүү гүнжийн тоолуур, сугалааны машин
  let program = [];
  let film = null;
  let programDirty = false;
  let candidateCount = 0;
  const ACTIONS = { qr: 'QR', vote: 'Санал', film1: 'Бичлэг 1', film2: 'Бичлэг 2', reveal: 'Тодруулга', lucky: 'Сугалаа' };
  function actionButton(action) {
    if (action === 'qr') {
      return settings.qrOpen
        ? { text: 'Дараагийн хэсэг рүү шилжих ›', stop: true, run: () => call('/api/admin/qr-stage', { method: 'POST', body: { open: false } }), msg: 'QR код хаагдаж, проектор санал хураалтын дэлгэц рүү шилжлээ.' }
        : { text: 'QR код гаргах', off: settings.revealed || settings.luckyOpen || !!settings.revealAt,
          run: () => call('/api/admin/qr-stage', { method: 'POST', body: { open: true } }), msg: 'QR код проектор дээр гарлаа.' };
    }
    if (action === 'vote') {
      if (settings.votingOpen) return { text: '✓ Санал хураалт нээлттэй', off: true };
      return { text: 'Санал хураалт нээх', off: settings.revealed || !candidateCount, msg: 'Санал хураалт нээгдлээ.',
        run: async () => { await call('/api/admin/settings', { method: 'POST', body: { votingOpen: true } }); return call('/api/admin/overview'); } };
    }
    if (action === 'film1' || action === 'film2') {
      const part = Number(action.slice(4));
      return film && film.part === part
        ? { text: '■ Бичлэгийг зогсоох', stop: true, run: () => call('/api/admin/film', { method: 'POST', body: { part: 0 } }), msg: 'Бичлэгийг зогсоолоо.' }
        : { text: part === 1 ? '▶ Нээлтийн бичлэг' : '▶ Тоололтын бичлэг', off: !!film,
          run: () => call('/api/admin/film', { method: 'POST', body: { part } }), msg: 'Бичлэг проектор дээр эхэлж байна.' };
    }
    if (action === 'reveal') {
      const tied = tiedRoles();
      if (tied.length) return { text: 'Тэнцсэн: дахин санал хураах', run: () => startRunoff(tied) };
      if (settings.revealed) return { text: '✓ Тодорсон', off: true };
      if (deadline != null) return { text: 'Тоолуур явж байна', off: true };
      return { text: 'Тодруулах тоолуур эхлүүлэх', run: startCountdown };
    }
    if (action === 'lucky') {
      return settings.luckyOpen
        ? { text: '✓ Проектор дээр байна', off: true }
        : { text: 'Сугалаа руу шилжүүлэх', off: settings.votingOpen, run: () => luckyStage(true) };
    }
    return null;
  }
  // «19:05-19:10» → эхлэх, дуусах минут. Дуусах цаггүй бол дараагийн мөр эхлэх хүртэл.
  // Шөнө дунд өнгөрсөн цаг (00:00–05:59) нь тэр оройн үргэлжлэл.
  const minutes = (t) => { const m = /(\d{1,2}):(\d{2})/.exec(t || ''); return m ? (m[1] < 6 ? Number(m[1]) + 24 : m[1]) * 60 + Number(m[2]) : null; };
  const endOf = (i, start) => minutes(program[i].time.split(/[-–]/)[1]) ?? start.slice(i + 1).find((x) => x != null && x > start[i]) ?? start[i] + 60;
  function renderProgram() {
    const now = programNow();
    const start = program.map((p) => minutes(p.time));
    const html = program.map((p, i) => {
      const end = start[i] == null ? 0 : endOf(i, start);
      const b = actionButton(p.action);
      return `<li class="${start[i] != null && now >= start[i] && now < end ? 'now' : ''}"><time>${esc(p.time)}</time>
        <span>${esc(p.title)}${p.who || p.note ? `<small>${esc([p.who, p.note].filter(Boolean).join(' · '))}</small>` : ''}</span>
        ${b ? `<button class="btn" type="button" data-action="${p.action}"${b.off ? ' disabled' : ''}>${b.text}</button>` : ''}</li>`;
    }).join('') || '<li><span class="hint">Хөтөлбөр оруулаагүй байна</span></li>';
    if ($('#program').dataset.html !== html) { // дарж байх үед товчийг дахин зурахгүй
      $('#program').dataset.html = html;
      $('#program').innerHTML = html;
    }
    if (!programDirty) {
      $('#p-text').value = program.map((p) => [p.time, p.title, p.who, p.note, ACTIONS[p.action] || ''].join('\t').trimEnd()).join('\n');
    }
  }
  $('#program').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (btn) runAction(btn, $('#p-msg'));
  });

  $('#qr-btn').addEventListener('click', (e) => runAction(e.currentTarget, $('#qr-msg')));

  $('#p-text').addEventListener('input', () => { programDirty = true; });
  // Дэлгэц багана хоосон бол гарчгаас нь таана (Excel-ийн хөтөлбөрт энэ багана байхгүй)
  function guessAction(title) {
    if (/^угтах|\bqr\b/i.test(title)) return 'qr';
    if (/^хөтлөгчийн үг/i.test(title)) return 'vote';
    if (/нээлтийн бичлэг/i.test(title)) return 'film1';
    if (/^оргилуун/i.test(title)) return 'film2';
    if (/^хан ?хүү/i.test(title)) return 'reveal';
    return /^сугалаа/i.test(title) ? 'lucky' : '';
  }
  function parseProgram(text) {
    return text.split(/\r?\n/).filter((l) => l.trim()).map((line) => {
      let cells = line.split('\t').map((c) => c.trim());
      // эхний дугаарын багана; хоосон дугаартай мөрөнд цаг нь хоёр дахь нүдэнд байна
      if (/^\d+$/.test(cells[0]) || (!cells[0] && /^\d{1,2}:\d{2}/.test(cells[1] || ''))) cells = cells.slice(1);
      const [time = '', title = '', who = '', note = '', screen = ''] = cells;
      const named = Object.keys(ACTIONS).find((k) => ACTIONS[k].toLowerCase() === screen.toLowerCase());
      return {
        time: time.replace(/(\d{1,2}:\d{2}):\d{2}/g, '$1'), title, who,
        note: named ? note : [note, screen].filter(Boolean).join(' · '), action: named || guessAction(title),
      };
    }).filter((p) => p.title && p.title !== 'Хөтөлбөр');
  }
  $('#p-save').addEventListener('click', async () => {
    const items = parseProgram($('#p-text').value);
    if (!items.length && !(await ask('Хөтөлбөр хоосон байна. Устгах уу?'))) return;
    try {
      const data = await call('/api/admin/program', { method: 'PUT', body: { program: items } });
      programDirty = false;
      applyOverview(data);
      say($('#p-msg'), `Хөтөлбөрийг хадгаллаа — ${data.program.length} мөр.`);
    } catch (err) {
      say($('#p-msg'), err.message, true);
    }
  });

  // ---------- азтан сугалах ----------
  // Ганц азтан: тодорсны дараа бариулын товч нуугдаж, азтаны нэр харагдана
  function renderLucky(l) {
    const w = l.current;
    const landed = w ? Shine.deadlineFrom(w.at, l.now) : 0;
    const done = landed <= Date.now();
    // машин эргэж байхад азтан хэн болохыг тоо, хүснэгтээр ч урьдчилж мэдэгдэхгүй
    $('#lk-eligible').textContent = done ? l.eligible : w.of;
    $('#lk-winner').hidden = !w;
    if (w) {
      $('#lk-winner-name').textContent = done ? w.name : '…';
      $('#lk-winner-note').textContent = done
        ? `Азтан${w.dept ? ` · ${w.dept}` : ''}${w.claimed ? ' · утсаа холбосон' : ''}` : 'сугалаа явж байна';
    }
    $('#lk-stage').textContent = settings.luckyOpen ? 'Проекторыг буцаах' : 'Проекторыг сугалаа руу шилжүүлэх';
    $('#lk-stage').classList.toggle('ghost', !!settings.luckyOpen);
    $('#lk-draw').hidden = !settings.luckyOpen;
    $('#lk-draw').textContent = w ? 'Дараагийн азтаныг сугалах' : 'Бариул татах';
    $('#lk-draw').disabled = !l.eligible || landed + 3000 > Date.now();
    $('#lk-undo').hidden = $('#lk-reset').hidden = !w;
    Object.assign($('#lk-undo').dataset, { id: w ? w.id : '', name: w && done ? `${w.name}: ` : '' });
    if (!done) return;
    $('#lk-list-box').hidden = !l.draws.length;
    $('#lk-list').innerHTML = l.draws.map((d) => `<li>${esc(d.name)} ${Shine.deptTag(d)}</li>`).join('');
    const pct = (x) => `${(x * 100).toFixed(1)}%`;
    $('#lk-odds').innerHTML = l.odds.map((o) => `<tr><td>${o.dept ? `${Shine.deptTag(o)} ${esc(o.dept)}` : 'Тэнхимгүй'}</td>
      <td>${o.people}</td><td>${o.wins || '—'}</td><td>${Math.round(o.weight * 1000) / 10}%</td><td><b>${pct(o.chance)}</b></td></tr>`).join('');
  }

  // Сугалааны тэнхим: «Тэнхим», «… нэрс» баганатай Excel. Нэгтгэсэн, хоосон нүд дээд тэнхимээ дагана,
  // хаалтан доторх орчуулга, албан тушаалыг хасна. «Орох бол 1» баганад 0 гэсэн хүнийг алгасна.
  function parseLots(rows) {
    const bare = (c) => (c || '').replace(/\s*\([^)]*\)\s*/g, ' ').trim();
    const deptCol = (r) => r.findIndex((c) => /^(тэнхим|харьяалал|харъяалал)/i.test(c));
    const nameCol = (r) => r.findIndex((c, i) => i !== deptCol(r) && /(^|\s)нэр(с|$|\s)/i.test(c));
    const h = rows.slice(0, 10).findIndex((r) => deptCol(r) >= 0 && nameCol(r) >= 0);
    if (h < 0) throw new Error('«Тэнхим», «Нэр» гэсэн гарчигтай багана олдсонгүй');
    const d = deptCol(rows[h]), n = nameCol(rows[h]), last = rows[h].findIndex((c) => /^овог$/i.test(c)), come = rows[h].findIndex((c) => /^орох бол/i.test(c));
    let dept = '';
    return rows.slice(h + 1).map((r) => {
      dept = bare(r[d]) || dept;
      return { dept, name: `${last >= 0 && last !== n ? `${bare(r[last])} ` : ''}${bare(r[n])}`.trim(), out: come >= 0 && r[come] === '0' };
    }).filter((x) => x.name && x.dept && !x.out).map(({ dept: to, name }) => ({ dept: to, name }));
  }
  $('#lk-file').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    try {
      const [first] = await ShineSheet.read(f);
      const data = await call('/api/admin/lucky-depts', { method: 'PUT', body: { rows: parseLots(first.rows) } });
      applyOverview(data);
      departments = data.departments.map((x) => ({ ...x, was: x.name }));
      renderDepartments();
      const { matched, depts, unknown, without } = data.lots;
      const list = (a) => a.slice(0, 5).join(', ') + (a.length > 5 ? '…' : '');
      say($('#lk-file-msg'), `Хадгаллаа — ${matched} зочин, ${depts} тэнхим.${unknown.length ? ` Зочдын жагсаалтад байхгүй ${unknown.length}: ${list(unknown)}.` : ''}${
        without.length ? ` Файлд байхгүй ${without.length} зочин харьяаллаараа орно: ${list(without)}.` : ''}`, unknown.length + without.length > 0);
    } catch (err) {
      say($('#lk-file-msg'), err.message || 'Файлыг уншиж чадсангүй', true);
    }
  });

  // ---------- зочдын жагсаалт ----------
  let guestsDirty = false;
  // Excel-ийнхтэй ижил: харьяалал, овог, нэр — таб-аар тусгаарласан. Дутуу баганыг орхино.
  const guestLine = (g) => (g.dept ? [g.dept, g.lastName, g.firstName] : g.lastName ? [g.lastName, g.firstName] : [g.firstName]).join('\t');
  function renderGuests(g) {
    guestList = g.list;
    $('#g-total').textContent = g.guests;
    $('#g-linked').textContent = g.linked;
    $('#g-unlink').hidden = !g.linked;
    renderRelease();
    // засаж байх үед 5 секунд тутмын шинэчлэл бичсэнийг дарж бичихгүй
    if (!guestsDirty) $('#g-paste').value = g.list.map(guestLine).join('\n');
    // харьяалал тус бүрийн товчлол, өнгө, зочдын тоо
    const byDept = new Map();
    g.list.forEach((x) => { if (x.dept) byDept.set(x.dept, { ...x, n: (byDept.get(x.dept) || { n: 0 }).n + 1 }); });
    $('#g-depts').innerHTML = [...byDept.values()].map((d) => `<li>${Shine.deptTag(d)} ${esc(d.dept)} <small>${d.n}</small></li>`).join('');
    // дутуу мэдээлэл, ялгагдахгүй зочдыг админд анхааруулна
    const count = {};
    g.list.forEach((x) => { const k = x.name + (x.abbr ? ` (${x.abbr})` : ''); count[k] = (count[k] || 0) + 1; });
    const same = Object.keys(count).filter((n) => count[n] > 1);
    const some = (list) => list.slice(0, 5).map((x) => x.name).join(', ') + (list.length > 5 ? '…' : '');
    const noDept = g.list.filter((x) => !x.dept), noLast = g.list.filter((x) => !x.lastName);
    const notes = [
      noDept.length && `Харьяалалгүй ${noDept.length} зочин: ${some(noDept)}. Нэрийн доор нь товчлол, өнгө гарахгүй.`,
      noLast.length && `Овоггүй ${noLast.length} зочин: ${some(noLast)}.`,
      same.length && `Нэр, харьяалал нь ижил зочид: ${same.map((n) => `${n} × ${count[n]}`).join(', ')}. Азтан болоход ялгагдахгүй.`,
    ].filter(Boolean);
    $('#g-same').hidden = !notes.length;
    $('#g-same').innerHTML = notes.map(esc).join('<br>');
  }

  // Нэрээ сонгосон зочид: нэрийг нь чөлөөлөх товчтой
  let releaseHtml = '';
  function renderRelease() {
    const q = $('#g-find').value.trim().toLowerCase();
    const linked = guestList.filter((g) => g.linked);
    const hits = linked.filter((g) => [g.name, `${g.firstName} ${g.lastName}`, g.dept, g.abbr].some((t) => (t || '').toLowerCase().includes(q)));
    const html = hits.map((g) => `<li><b>${esc(g.name)}</b> ${Shine.deptTag(g)} <small>${g.voted ? 'санал өгсөн' : 'санал өгөөгүй'}</small>
      <button class="btn ghost" type="button" data-release="${g.id}">Чөлөөлөх</button>
      ${g.voted && settings.votingOpen && !settings.revealed ? `<button class="btn danger" type="button" data-release="${g.id}" data-drop="1">Саналыг цуцалж чөлөөлөх</button>` : ''}</li>`).join('')
      || `<li><small>${linked.length ? 'Ийм нэр олдсонгүй.' : 'Нэрээ сонгосон зочин хараахан алга.'}</small></li>`;
    if (html === releaseHtml) return; // 5 секунд тутмын шинэчлэл гүйлгэсэн байрлал, фокусыг алдуулахгүй
    releaseHtml = html;
    $('#g-release').innerHTML = html;
  }
  $('#g-find').addEventListener('input', renderRelease);
  $('#g-release').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-release]');
    if (!btn) return;
    const g = guestList.find((x) => x.id === btn.dataset.release);
    const dropVote = !!btn.dataset.drop;
    if (!g || !(await ask(dropVote
      ? `${g.name}: өгсөн саналыг цуцалж, нэрийг чөлөөлөх үү?`
      : `${g.name}: нэрийг чөлөөлөх үү?${g.voted ? ' Өгсөн санал хэвээр үлдэнэ.' : ''}`))) return;
    try {
      applyOverview(await call('/api/admin/guest-release', { method: 'POST', body: { guestId: g.id, dropVote } }));
      say($('#g-rel-msg'), `${g.name} — нэр чөлөөтэй боллоо. Зочин одоо утсаараа нэрээ сонгоно.`);
    } catch (err) {
      say($('#g-rel-msg'), err.message, true);
    }
  });

  $('#g-paste').addEventListener('input', () => { guestsDirty = true; });

  // Мөр бүр нэг зочин: «Харьяалал, Овог, Нэр». Гарчиг мөртэй бол баганууд ямар ч дараалалтай байж болно;
  // гарчиггүй бол тэнхимийн баганыг таньж олно (бүртгэлтэй нэр, товчлол эсвэл «… тэнхим» гэсэн үг).
  // Дугаар, ширээний баганыг алгасна.
  const HEADS = [
    ['dept', /^(харьяалал|харъяалал|тэнхим|хэлтэс|алба|нэгж|баг|department|dept)(ийн нэр|ын нэр|ны нэр)?$/i],
    ['last', /^(овог|эцэг\/эхийн нэр|last ?name|surname)$/i],
    ['first', /^(нэр|өөрийн нэр|first ?name|name)$/i],
    ['full', /^(овог,? ?нэр|нэрс|зочин|зочны нэр|full ?name)$/i],
    ['role', /^(төрөл|хүйс|gender|sex|role)/i],
    ['skip', /^(ширээ( №| дугаар|ний дугаар)?|table|№|#|д\/д)$/i],
  ];
  const JUNK = /^№?\s*\d+[.)]?$|ширээ/i;
  const headOf = (c) => (HEADS.find(([, re]) => re.test(c)) || [''])[0];
  // Гарчиг мөр: хүснэгтийн дээр «Шинэ жилийн жагсаалт» гэх мэт мөр байвал түүнийг алгасаж олно
  const headRow = (rows) => rows.slice(0, 10).findIndex((r) => r.filter(headOf).length > 1);

  // Ханхүү/Гүнж, хүйс → төрөл. Нэг үсгийг (Х, Г) зөвхөн төрлийн баганад зөвшөөрнө: «Г» нь овгийн үсэг байж болно
  function roleOf(cell, letters) {
    const c = cell.toLowerCase().replace(/\.$/, '');
    if (/^(гүнж|эмэгтэй)|^(эм|princess|female|girl)$/.test(c) || (letters && /^[гf]$/.test(c))) return 'princess';
    if (/^(ханхүү|эрэгтэй)|^(эр|prince|male|boy)$/.test(c) || (letters && /^[хm]$/.test(c))) return 'prince';
    return '';
  }

  // Excel, CSV файлыг уншиж, буулгасантай адил текст болгож талбарт нь тавина
  function fileInto(input, area, msg, next) {
    input.addEventListener('change', async () => {
      const f = input.files[0];
      input.value = '';
      if (!f) return;
      say(msg, 'Файлыг уншиж байна…');
      try {
        const [first, ...rest] = await ShineSheet.read(f);
        const rows = first.rows.slice(Math.max(0, headRow(first.rows)));
        area.value = rows.map((r) => r.join('\t')).join('\n');
        area.dispatchEvent(new Event('input'));
        say(msg, `«${f.name}» уншигдлаа. ${rest.length
          ? `Зөвхөн «${first.name}» хуудсыг авсан, ${rest.map((s) => `«${s.name}»`).join(', ')} хуудсыг авсангүй. ` : ''}${next}`, rest.length > 0);
      } catch (err) {
        say(msg, err.message || 'Файлыг уншиж чадсангүй', true);
      }
    });
  }

  function splitName(text) { // «Батболд Тэмүүлэн», «О.Жишээ (Нябо)» → овог, нэр
    text = text.replace(/\s*\([^)]*\)\s*$/, '');
    const initial = /^(\S{1,3}\.)\s*(\S.*)$/.exec(text);
    if (initial) return { lastName: initial[1], firstName: initial[2] };
    const words = text.split(/\s+/).filter(Boolean);
    let firstName = words.pop() || '';
    if (words.length > 1 && /^(II|III|IV|Jr\.?|Sr\.?)$/.test(firstName)) firstName = `${words.pop()} ${firstName}`; // «… Smith III»
    return { lastName: words.join(' '), firstName };
  }
  function parseGuests(text) {
    const rows = ShineSheet.split(text);
    if (!rows.length) return [];
    const head = rows[0].map(headOf);
    const col = (name) => head.indexOf(name);
    const make = (dept, last, first) => ({ dept: dept || '', ...(last ? { lastName: last, firstName: first || '' } : splitName(first || '')) });
    let out;
    if (head.some(Boolean)) {
      rows.shift();
      const nameCol = col('first') >= 0 ? col('first') : col('full');
      out = nameCol < 0 && col('last') < 0
        ? parseGuestRows(rows.map((r) => r.filter((c, i) => head[i] !== 'skip' && head[i] !== 'role')), make) // зөвхөн «Харьяалал», «№» гэх мэт гарчиг
        : rows.map((r) => make(r[col('dept')], r[col('last')], r[nameCol]));
    } else out = parseGuestRows(rows, make);
    // нэр хоосон, овог бичигдсэн бол түүнийг нэр гэж үзнэ
    return out.map((g) => (g.firstName ? g : { ...g, lastName: '', firstName: g.lastName })).filter((g) => g.firstName);
  }
  function parseGuestRows(rows, make) {
    const known = new Set(departments.flatMap((d) => [d.name, d.abbr]).filter(Boolean).map((x) => x.toLowerCase()));
    const isDept = (c) => known.has(c.toLowerCase()) || /(тэнхим|хэлтэс|алба|захиргаа|нэгж)$/i.test(c);
    const isCode = (c) => /^[А-ЯЁӨҮA-Z]{2,6}$/.test(c);
    rows = rows.map((r) => (r.length > 1 ? r : [r[0].replace(/^\d+[.)]\s*/, '')]));
    // бүх нүд нь дугаар эсвэл ширээ байгаа баганыг хасна
    let width = Math.max(0, ...rows.map((r) => r.length));
    const junk = new Set();
    for (let i = 0; i < width; i++) {
      const cells = rows.map((r) => r[i]).filter(Boolean);
      if (cells.length && (cells.every((c) => JUNK.test(c)) || cells.every((c) => roleOf(c)))) junk.add(i);
    }
    rows = rows.map((r) => r.filter((c, i) => !junk.has(i)));
    width = Math.max(0, ...rows.map((r) => r.length));
    // харьяаллын багана
    const share = (i, test) => {
      const cells = rows.map((r) => r[i]).filter(Boolean);
      return cells.length ? cells.filter(test).length / cells.length : 0;
    };
    const kinds = (i) => new Set(rows.map((r) => r[i])).size;
    const cols = Array.from({ length: width }, (_, i) => i);
    let dept = width > 1 ? cols.filter((i) => share(i, isDept) >= 0.5).sort((a, b) => share(b, isDept) - share(a, isDept))[0] : undefined;
    if (dept === undefined && (width > 2 || (width === 2 && cols.some((i) => share(i, (c) => c.includes(' ')) >= 0.5)))) {
      dept = cols.filter((i) => share(i, isCode) >= 0.5).sort((a, b) => kinds(a) - kinds(b))[0];
    }
    if (dept === undefined && width > 2) dept = 0;
    return rows.map((r) => {
      let at = dept;
      if (r.length < width) at = r.findIndex((c) => isDept(c)); // богино мөр: харьяалал эсвэл овог дутуу
      const rest = r.filter((c, i) => i !== at);
      const [a = '', b = ''] = rest;
      return make(at >= 0 ? r[at] : '', rest.length > 1 ? a : '', rest.length > 1 ? b : a);
    });
  }

  $('#g-save').addEventListener('click', async () => {
    const guests = parseGuests($('#g-paste').value);
    if (!guests.length && $('#g-paste').value.trim()) {
      return say($('#g-msg'), 'Унших мөр олдсонгүй. Мөр бүрт нэг зочны нэр байх ёстой.', true);
    }
    if (!guests.length && !(await ask('Жагсаалт хоосон байна. Бүх зочдыг устгах уу?'))) return;
    try {
      guestsDirty = false;
      const data = await call('/api/admin/guests', { method: 'PUT', body: { guests } });
      applyOverview(data);
      // жагсаалтад байсан шинэ харьяаллууд доорх харьяаллуудад нэмэгдэнэ
      const added = data.departments.filter((d) => !departments.some((x) => x.name === d.name || x.was === d.name));
      departments.push(...added.map((d) => ({ ...d, was: d.name })));
      renderDepartments();
      if (added.length) renderRows();
      say($('#g-msg'), `Хадгаллаа — ${guests.length} зочин.${added.length
        ? ` Шинэ харьяалал: ${added.map((d) => `${d.name} (${d.abbr})`).join(', ')}. Товчлол, өнгийг доорх «Харьяаллууд» хэсэгт засна.` : ''}`);
    } catch (err) {
      guestsDirty = true;
      say($('#g-msg'), err.message, true);
    }
  });

  $('#g-unlink').addEventListener('click', async () => {
    if (!(await ask('Бүх зочны утасны холболтыг цэвэрлэх үү? Зочид нэрээ дахин сонгох хэрэгтэй болно.'))) return;
    try {
      applyOverview(await call('/api/admin/claims-clear', { method: 'POST' }));
      say($('#g-msg'), 'Утасны холболтыг цэвэрлэлээ.');
    } catch (err) {
      say($('#g-msg'), err.message, true);
    }
  });

  async function luckyStage(open) {
    const data = await call('/api/admin/lucky-stage', { method: 'POST', body: { open } });
    say($('#lk-msg'), open ? 'Проектор сугалааны машин руу шилжиж байна. Машин гарч ирмэгц «Бариул татах» дарна.' : 'Проектор буцлаа.');
    return data;
  }
  $('#lk-stage').addEventListener('click', async () => {
    if (!settings.luckyOpen && !(await sure('lucky'))) return;
    try {
      applyOverview(await luckyStage(!settings.luckyOpen));
    } catch (err) {
      say($('#lk-msg'), err.message, true);
    }
  });

  $('#lk-draw').addEventListener('click', async () => {
    const btn = $('#lk-draw');
    btn.disabled = true;
    try {
      const l = await call('/api/admin/lucky-draw', { method: 'POST' });
      renderLucky(l);
      say($('#lk-msg'), 'Машин эргэж байна — проектор дээр харагдана.');
    } catch (err) {
      say($('#lk-msg'), err.message, true);
    } finally {
      setTimeout(refreshStats, 12300); // азтан тодроод (~9 + 3 секунд) товч дахин идэвхжинэ
    }
  });

  const cancelLucky = (path, question, done) => async (e) => {
    const { id, name = '' } = e.currentTarget.dataset;
    if (!(await ask(name + question))) return;
    say($('#lk-msg'), 'Цуцалж байна…');
    try {
      renderLucky(await call(path, { method: 'POST', body: { id } }));
      say($('#lk-msg'), done);
    } catch (err) {
      say($('#lk-msg'), err.message, true);
    }
  };
  $('#lk-undo').addEventListener('click', cancelLucky('/api/admin/lucky-undo',
    'Сүүлийн азтаныг цуцлах уу? Нэр нь сугалаанд буцаж орно, тэнхимийнх нь боломж өмнөх хэмжээндээ буцна.', 'Сүүлийн азтаныг цуцаллаа.'));
  $('#lk-reset').addEventListener('click', cancelLucky('/api/admin/lucky-reset',
    'БҮХ азтаныг цуцлаад эхнээс нь эхлэх үү? Энэ үйлдлийг буцаах боломжгүй.', 'Бүх азтаныг цуцаллаа. Сугалаа эхнээсээ эхэлнэ.'));

  // ---------- тоолуур ----------
  let deadline = null;

  function tickTimer() {
    const running = deadline != null;
    const left = running ? Math.max(0, deadline - Date.now()) : 0;
    $('#cd-left').textContent = running ? Shine.clock(left) : '—';
    $('#cd-label').textContent = running
      ? 'үлдсэн — дуусахад ялагчид автоматаар тодорно'
      : settings.revealed ? 'ялагчид тодорсон' : 'тоолуур эхлээгүй';
    $('#cd-start').hidden = running || settings.revealed;
    $('#cd-stop').hidden = !running;
    if (running && left === 0) {
      deadline = null;
      setTimeout(refreshStats, 800);
    }
  }
  setInterval(() => { if (deadline != null) tickTimer(); }, 250);

  $('#cd-min').addEventListener('change', async (e) => {
    const seconds = Math.round(parseFloat(e.target.value) * 60);
    if (!Number.isFinite(seconds) || seconds < 10) return say($('#ctrl-msg'), 'Хугацаа хамгийн багадаа 10 секунд байна.', true);
    try {
      await call('/api/admin/settings', { method: 'POST', body: { countdownSeconds: seconds } });
      say($('#ctrl-msg'), `Тоолуурын хугацаа: ${Shine.clock(seconds * 1000)}.${deadline != null ? ' Одоо явж буй тоолуур өөрчлөгдөхгүй.' : ''}`);
    } catch (err) {
      say($('#ctrl-msg'), err.message, true);
    }
  });

  async function startCountdown() {
    const seconds = Math.round(parseFloat($('#cd-min').value) * 60);
    if (Number.isFinite(seconds) && seconds >= 10) {
      await call('/api/admin/settings', { method: 'POST', body: { countdownSeconds: seconds } });
    }
    return call('/api/admin/countdown', { method: 'POST' });
  }
  $('#cd-start').addEventListener('click', async () => {
    if (!(await sure('reveal'))) return;
    try {
      applyOverview(await startCountdown());
      say($('#ctrl-msg'), 'Тоолуур эхэллээ. Хугацаа дуусахад ялагчид автоматаар тодорно.');
    } catch (err) {
      say($('#ctrl-msg'), err.message, true);
    }
  });

  $('#cd-stop').addEventListener('click', async () => {
    try {
      applyOverview(await call('/api/admin/countdown-cancel', { method: 'POST' }));
      say($('#ctrl-msg'), 'Тоолуурыг зогсоолоо. Санал хураалт нээлттэй хэвээр байна.');
    } catch (err) {
      say($('#ctrl-msg'), err.message, true);
    }
  });

  function renderResults(data) {
    const html = ['prince', 'princess'].map((role) => {
      const res = data.results[role];
      const items = res.list.slice().sort((x, y) => y.votes - x.votes);
      const max = Math.max(1, ...items.map((c) => c.votes));
      const roundNote = res.round > 1 ? ` <small class="hint">${res.round}-р шат · дахин санал хураалт</small>` : '';
      const tieNote = res.tied.length
        ? `<p class="tie">Санал тэнцсэн: ${items.filter((c) => res.tied.includes(c.id)).map((c) => esc(c.firstName)).join(', ')}</p>`
        : '';
      return `<div><h2>${ROLE_LABEL[role]}${roundNote}</h2>${tieNote}${items.map((c) => `
        <div class="bar-row">
          <span class="label" title="${esc(c.department)}">${esc(fullName(c))}</span>
          <span class="bar"><i style="width:${(c.votes / max) * 100}%"></i></span>
          <b>${c.votes}</b>
        </div>`).join('') || '<p class="hint">Нэр дэвшигч алга</p>'}</div>`;
    });
    const box = $('#results');
    const at = [...box.children].map((x) => x.scrollTop); // 5 секунд тутмын шинэчлэл гүйлгэсэн байрлалыг алдуулахгүй
    box.innerHTML = html.join('');
    [...box.children].forEach((x, i) => { x.scrollTop = at[i] || 0; });
  }

  // Санал тэнцсэн үед зөвхөн тэнцсэн нэр дэвшигчдийн дунд дахин санал хураах
  function renderRunoff(data) {
    const box = $('#runoff');
    const tied = ['prince', 'princess'].filter((r) => data.results[r].tied.length);
    const parts = [];
    if (data.round.n > 1 && data.settings.votingOpen) { // дууссан шатыг цуцалбал тодорсон ялагч устна
      const roles = Object.keys(data.round.roles).map((r) => ROLE_LABEL[r]).join(', ');
      parts.push(`<p>Одоо <b>${data.round.n}-р шат</b> явагдаж байна: ${roles} — зөвхөн тэнцсэн нэр дэвшигчдийн дунд дахин санал хураалт.</p>
        <button class="btn ghost" type="button" data-runoff-cancel>Энэ шатыг цуцлах</button>`);
    }
    if (tied.length && data.settings.votingOpen) {
      parts.push('<p>Санал тэнцсэн байна. Дахин санал хураахын тулд эхлээд «Санал хураалт нээлттэй»-г унтраана уу.</p>');
    } else if (tied.length) {
      parts.push(`<p>Санал тэнцсэн байна. Тэнцсэн нэр дэвшигчдийн дунд дахин санал хураах боломжтой. Бүх хүн шинэ шатанд дахин нэг удаа санал өгнө.</p>
        <div class="controls">${tied.map((r) => `<button class="btn" type="button" data-runoff="${r}">${ROLE_LABEL[r]}: дахин санал хураах</button>`).join('')}
        ${tied.length === 2 ? '<button class="btn" type="button" data-runoff="prince,princess">Хоёуланд нь дахин санал хураах</button>' : ''}</div>`);
    }
    const sig = JSON.stringify([data.round.n, data.settings.votingOpen, tied,data.results.prince.tied, data.results.princess.tied]);
    if (box.dataset.sig === sig) return; // товчнууд дарагдаж байх үед дахин зурахгүй
    box.dataset.sig = sig;
    box.hidden = !parts.length;
    box.innerHTML = parts.join('');
    box.querySelectorAll('[data-runoff]').forEach((btn) => btn.addEventListener('click', () => startRunoff(btn.dataset.runoff.split(',')).catch(() => {})));
    const cancel = box.querySelector('[data-runoff-cancel]');
    if (cancel) cancel.addEventListener('click', cancelRunoff);
  }

  async function startRunoff(roles) {
    const names = roles.map((r) => ROLE_LABEL[r]).join(', ');
    if (!(await ask(`${names} — тэнцсэн нэр дэвшигчдийн дунд дахин санал хураах уу? Санал хураалт дахин нээгдэж, тодруулга нуугдана.`))) return;
    try {
      applyOverview(await call('/api/admin/runoff', { method: 'POST', body: { roles } }));
      say($('#ctrl-msg'), `Дахин санал хураалт эхэллээ (${names}).`);
    } catch (err) {
      say($('#ctrl-msg'), err.message, true);
      throw err; // том товчноос эхлүүлсэн бол runAction алдааг товчны дэргэд харуулна
    }
  }

  async function cancelRunoff() {
    if (!(await ask('Энэ шатыг цуцлах уу? Энэ шатанд өгсөн саналууд устна.'))) return;
    try {
      applyOverview(await call('/api/admin/runoff-cancel', { method: 'POST' }));
      say($('#ctrl-msg'), 'Дахин санал хураалтыг цуцаллаа. Санал хураалт хаалттай, өмнөх шатны дүн хэвээр.');
    } catch (err) {
      say($('#ctrl-msg'), err.message, true);
    }
  }

  // ---------- тохиргоо ----------
  async function setSetting(patch, msg) {
    try {
      const r = await call('/api/admin/settings', { method: 'POST', body: patch });
      settings = r.settings;
      say($('#ctrl-msg'), msg);
      refreshStats();
    } catch (err) {
      say($('#ctrl-msg'), err.message, true);
    }
  }

  $('#s-open').addEventListener('change', async (e) => {
    const on = e.target.checked;
    if (settings.partyMode && !on && !(await ask(`Санал хураалтыг хаах уу? Зочид санал өгч чадахгүй болно.${deadline != null ? ' Тоолуур мөн зогсож, ялагчид өөрөө тодрохгүй.' : ''}`))) { e.target.checked = true; return; }
    if (on && !(await sure('vote'))) { e.target.checked = false; return; }
    setSetting({ votingOpen: on }, on ? 'Санал хураалт нээгдлээ.' : 'Санал хураалт хаагдлаа.');
  });
  $('#s-ip').addEventListener('change', (e) =>
    setSetting({ onePerIp: e.target.checked }, e.target.checked ? 'Нэг IP хаягаас нэг л санал авна.' : 'IP хаягийн хязгаарлалт унтарлаа.'));

  $('#reveal').addEventListener('click', async () => {
    const on = !settings.revealed;
    if (!(await ask(on
      ? 'Ханхүү, Гүнжийг тоолуургүйгээр ШУУД тодруулах уу? Санал хураалт хаагдаж, ялагчид проектор болон бүх утсан дээр гарна.'
      : 'Тодруулгыг нуух уу? Проектор эхний дэлгэц рүү буцна.'))) return;
    const patch = on ? { revealed: true, votingOpen: false } : { revealed: false };
    setSetting(patch, on ? 'Ялагчид тодорлоо! Санал хураалт хаагдсан.' : 'Тодруулгыг нууллаа.');
  });

  // Баярын горимд ч ажиллана: санал, ялагчид, тэнцсэн шатуудыг цэвэрлэнэ. Сонгосон нэр, азтан, жагсаалт хэвээр.
  $('#restart').addEventListener('click', async () => {
    if (!(await ask(`УСТАНА: ${live.totalVoters} хүний санал${settings.revealed ? ', тодорсон ханхүү, гүнж' : ''}.\n\nХанхүү, гүнжийн санал хураалтыг эхнээс нь эхлүүлэх үү? Бүх хүн дахин санал өгч болно. Зочдын сонгосон нэр, сугалааны азтан, жагсаалт хэвээр үлдэнэ. Буцаах боломжгүй.`, 'Тийм, эхнээс нь', true))) return;
    try {
      applyOverview(await call('/api/admin/vote-restart', { method: 'POST' }));
      say($('#ctrl-msg'), 'Цэвэрлэлээ. Санал хураалт хаалттай — эхлэхдээ «Санал хураалт нээлттэй»-г асаана.');
    } catch (err) {
      say($('#ctrl-msg'), err.message, true);
    }
  });

  // ---------- нэр дэвшигчдийн хүснэгт ----------
  function renderRows() {
    const tbody = $('#rows');
    tbody.innerHTML = '';
    rows.forEach((r, i) => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><select data-f="role" aria-label="Төрөл">
          <option value="prince"${r.role === 'prince' ? ' selected' : ''}>Ханхүү</option>
          <option value="princess"${r.role === 'princess' ? ' selected' : ''}>Гүнж</option></select></td>
        <td><select data-f="department" aria-label="Харьяалал">${deptOptions(r.department)}</select></td>
        <td><input type="text" data-f="lastName" value="${esc(r.lastName)}" aria-label="Овог"></td>
        <td><input type="text" data-f="firstName" value="${esc(r.firstName)}" aria-label="Нэр"></td>
        <td><button class="icon-btn" type="button" data-del title="Мөр устгах" aria-label="Мөр устгах">🗑</button></td>`;
      tr.querySelectorAll('[data-f]').forEach((inp) =>
        inp.addEventListener('input', () => {
          r[inp.dataset.f] = inp.value;
          if (inp.dataset.f === 'department') renderDepartments(); // харьяалал тус бүрийн тоо шинэчлэгдэнэ
          dirty();
        }));
      tr.querySelector('[data-del]').addEventListener('click', async () => {
        const votes = counts[r.id] || 0;
        if (votes && !(await ask(`${r.firstName} ${votes} санал авсан байна. Устгах уу?`))) return;
        if (rows.includes(r)) rows.splice(rows.indexOf(r), 1);
        renderRows();
        renderDepartments();
        dirty();
      });
      tbody.appendChild(tr);
    });
  }

  function dirty() {
    say($('#save-msg'), 'Өөрчлөлтийг хадгалахын тулд «Хадгалах» дарна уу.');
  }

  // ---------- харьяаллууд ----------
  function deptOptions(selected) {
    const names = departments.map((d) => d.name);
    const list = selected && !names.includes(selected) ? [...names, selected] : names;
    return `<option value="">— Харьяалал сонгох —</option>` + list.map((d) =>
      `<option value="${esc(d)}"${d === selected ? ' selected' : ''}>${esc(d)}</option>`).join('');
  }

  function renderDepartments() {
    const box = $('#dept-list');
    if (!departments.length) {
      box.innerHTML = '<p class="hint">Харьяалал алга. Доор нэрийг нь бичээд «Харьяалал нэмэх» дарна уу.</p>';
      return;
    }
    box.innerHTML = departments.map((d, i) => {
      const n = rows.filter((r) => r.department === d.name).length;
      const g = guestsIn(d);
      return `<li class="dept-chip">
        <input type="color" data-color="${i}" value="${esc(d.color)}" title="Өнгө" aria-label="${esc(d.name)} — өнгө">
        <input type="text" data-abbr="${i}" value="${esc(d.abbr)}" maxlength="8" placeholder="авто" title="Товчлол" aria-label="${esc(d.name)} — товчлол">
        <span>${esc(d.name)}</span><small>${n} нэр дэвшигч${g ? `, ${g} зочин` : ''}${lotsIn(d) ? `, сугалаанд ${lotsIn(d)}` : ''}</small>
        <button class="icon-btn" type="button" data-rename="${i}" title="Нэр солих" aria-label="${esc(d.name)} — нэр солих">✎</button>
        <button class="icon-btn" type="button" data-remove="${i}" title="Устгах" aria-label="${esc(d.name)} — устгах">×</button>
      </li>`;
    }).join('');
    const paint = (i) => {
      const abbr = box.querySelector(`[data-abbr="${i}"]`);
      abbr.style.background = departments[i].color;
      abbr.style.color = Shine.inkOn(departments[i].color);
    };
    departments.forEach((d, i) => paint(i));
    box.querySelectorAll('[data-color]').forEach((inp) => inp.addEventListener('input', () => {
      departments[+inp.dataset.color].color = inp.value;
      paint(+inp.dataset.color);
      dirty();
    }));
    box.querySelectorAll('[data-abbr]').forEach((inp) => inp.addEventListener('input', () => {
      departments[+inp.dataset.abbr].abbr = inp.value.trim().toUpperCase();
      dirty();
    }));
    box.querySelectorAll('[data-remove]').forEach((b) => b.addEventListener('click', () => {
      const d = departments[+b.dataset.remove];
      const used = rows.filter((r) => r.department === d.name).length;
      if (used) return say($('#dept-msg'), `«${d.name}»-д ${used} нэр дэвшигч бүртгэлтэй тул эхлээд тэднийг өөр харьяалалд шилжүүлнэ үү.`, true);
      if (guestsIn(d)) return say($('#dept-msg'), `«${d.name}»-д ${guestsIn(d)} зочин бүртгэлтэй тул эхлээд зочдын жагсаалтад харьяаллыг нь солино уу.`, true);
      if (lotsIn(d)) return say($('#dept-msg'), `«${d.name}» сугалаанд ${lotsIn(d)} зочинтой тул устгах боломжгүй.`, true);
      departments.splice(+b.dataset.remove, 1);
      renderDepartments();
      renderRows();
      dirty();
    }));
    box.querySelectorAll('[data-rename]').forEach((b) => b.addEventListener('click', () => {
      const d = departments[+b.dataset.rename];
      const old = d.name;
      const name = (prompt('Харьяаллын шинэ нэр', old) || '').replace(/\s+/g, ' ').trim();
      if (!name || name === old) return;
      if (departments.some((x) => x.name === name)) return say($('#dept-msg'), `«${name}» харьяалал аль хэдийн байна.`, true);
      d.name = name;
      rows.forEach((r) => { if (r.department === old) r.department = name; });
      renderDepartments();
      renderRows();
      dirty();
    }));
  }

  const guestsIn = (d) => guestList.filter((g) => d.was && g.dept === d.was).length;
  const lotsIn = (d) => guestList.filter((g) => d.was && g.lot === d.was).length; // сугалааны тэнхим

  function addDepartment(name) {
    name = String(name || '').replace(/\s+/g, ' ').trim();
    if (!name || departments.some((d) => d.name === name)) return false;
    const used = departments.map((d) => d.color);
    const color = deptColors.find((c) => !used.includes(c)) || deptColors[departments.length % deptColors.length];
    departments.push({ name, abbr: '', color }); // товчлолыг хадгалахад сервер бүрдүүлнэ
    return true;
  }

  $('#dept-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('#dept-name').value.trim();
    if (!name) return;
    if (!addDepartment(name)) return say($('#dept-msg'), `«${name}» харьяалал аль хэдийн байна.`, true);
    $('#dept-name').value = '';
    say($('#dept-msg'), `«${name}» нэмэгдлээ. Товчлолыг нь бичээд «Харьяаллуудыг хадгалах» дарна уу (хоосон бол автоматаар бүрдэнэ).`);
    renderDepartments();
    renderRows();
    dirty();
  });

  document.querySelectorAll('[data-add]').forEach((b) =>
    b.addEventListener('click', () => {
      rows.push({ role: b.dataset.add, department: '', lastName: '', firstName: '' });
      renderRows();
      renderDepartments();
      $('#rows').lastElementChild.querySelector('[data-f=department]').focus();
    }));

  async function save() {
    const abbrs = departments.map((d) => d.abbr).filter(Boolean);
    const twice = abbrs.find((a, i) => abbrs.indexOf(a) !== i);
    if (twice) throw new Error(`«${twice}» товчлол хоёр харьяалалд давхардсан байна. Харьяалал бүрт өөр товчлол өгнө үү.`);
    const missing = rows.filter((r) => !String(r.firstName || '').trim()).length;
    const noDept = rows.filter((x) => String(x.firstName || '').trim() && !x.department).length;
    const r = await call('/api/admin/candidates', { method: 'PUT', body: { candidates: rows, departments } });
    rows = r.candidates.map((c) => ({ ...c }));
    departments = r.departments.map((d) => ({ ...d, was: d.name }));
    applyOverview(r);
    say($('#dept-msg'), '');
    renderRows();
    renderDepartments();
    if (noDept) {
      return say($('#save-msg'), `Хадгаллаа. ${noDept} нэр дэвшигчид харьяалал сонгоогүй байна — тэд «Бусад» хэсэгт харагдана.`, true);
    }
    say($('#save-msg'), missing
      ? `Хадгаллаа. Нэр бичээгүй ${missing} мөрийг алгаслаа.`
      : `Хадгаллаа — ${rows.length} нэр дэвшигч.`);
  }

  $('#save').addEventListener('click', () => save().catch((err) => say($('#save-msg'), err.message, true)));
  $('#dept-save').addEventListener('click', () => save()
    .then(() => say($('#dept-msg'), 'Харьяаллуудыг хадгаллаа.'))
    .catch((err) => say($('#dept-msg'), err.message, true)));

  // ---------- Excel / CSV-ээс оруулах ----------
  // Гарчиг мөртэй бол багана ямар ч дараалалтай байж болно. Гарчиггүй бол: (Төрөл,) Харьяалал, Овог, Нэр —
  // төрөл/хүйсийн нүд хаана ч байсан таньж авна. noRole: төрөл нь танигдаагүй мөрийн тоо.
  function parseTable(text, defaultRole) {
    let rows = ShineSheet.split(text);
    const h = headRow(rows);
    const head = h < 0 ? [] : rows[h].map(headOf);
    const col = (name) => head.indexOf(name);
    const name = col('first') >= 0 ? col('first') : col('full');
    if (h >= 0) rows = rows.slice(h + 1);
    else if (rows.length && rows[0].some((c) => headOf(c))) rows.shift();
    const out = [];
    let noRole = 0;
    for (const r of rows) {
      let role = '';
      let department = '', lastName = '', firstName = '';
      if (name >= 0) {
        role = r.map((c, i) => (head[i] === 'role' ? roleOf(c, true) : '')).find(Boolean) || '';
        department = r[col('dept')] || '';
        firstName = r[name] || '';
        if (col('last') >= 0) lastName = r[col('last')] || '';
        else ({ lastName, firstName } = splitName(firstName)); // «Овог нэр» нэг баганад
      } else {
        const cells = r.filter((c, i) => head[i] !== 'skip');
        if (cells.length > 1 && JUNK.test(cells[0])) cells.shift(); // мөрийн дугаар
        const at = roleOf(cells[0], cells.length > 1) ? 0 : cells.findIndex((c) => roleOf(c));
        if (at >= 0) role = roleOf(cells.splice(at, 1)[0], true);
        while (cells.length && !cells[cells.length - 1]) cells.pop();
        if (cells.length >= 3) [department, lastName, firstName] = cells;
        else if (cells.length === 2) [lastName, firstName] = cells;
        else firstName = cells[0] || '';
      }
      if (!firstName) continue;
      if (!role) noRole += 1;
      out.push({ role: role || defaultRole, department, lastName, firstName });
    }
    return { rows: out, noRole };
  }

  fileInto($('#csv'), $('#paste'), $('#import-msg'), 'Доорх мөрүүдийг шалгаад «Хүснэгтэд нэмэх» дарна уу.');
  fileInto($('#g-file'), $('#g-paste'), $('#g-msg'), 'Мөрүүдийг шалгаад «Жагсаалтыг хадгалах» дарна уу.');

  $('#import').addEventListener('click', () => {
    const { rows: added, noRole } = parseTable($('#paste').value, $('#paste-role').value);
    if (!added.length) return say($('#import-msg'), 'Унших мөр олдсонгүй. Харьяалал, овог, нэр гэсэн баганатай эсэхийг шалгана уу.', true);
    rows = $('#paste-replace').checked ? added : rows.concat(added);
    // хүснэгтэд байсан шинэ харьяаллуудыг жагсаалтад автоматаар нэмнэ
    const newDepts = [...new Set(added.map((r) => r.department))].filter((d) => addDepartment(d));
    if ($('#paste-replace').checked) { // бүхэлд нь сольсон бол зочдод файлын дарааллаар харагдана
      const order = [...new Set(added.map((r) => r.department))];
      const at = (d) => (order.includes(d.name) ? order.indexOf(d.name) : order.length);
      departments.sort((a, b) => at(a) - at(b));
    }
    renderDepartments();
    renderRows();
    $('#paste').value = '';
    const princes = added.filter((r) => r.role === 'prince').length;
    const guessed = noRole && noRole < added.length; // зарим мөрийн хүйс дутуу
    say($('#import-msg'), `${added.length} мөр (${princes} ханхүү, ${added.length - princes} гүнж) хүснэгтэд нэмэгдлээ${newDepts.length ? `, ${newDepts.length} шинэ харьяалал жагсаалтад орлоо` : ''}. ${guessed
      ? `${noRole} мөрийн хүйс тодорхойгүй тул «${ROLE_LABEL[$('#paste-role').value]}» болгосон — дээрх хүснэгтээс шалгана уу. ` : ''}Дээрх «Хадгалах» товчийг дарна уу.`, guessed);
    dirty();
  });

  // Хуудас ачаалах мөчид сүлжээ тасарсан бол нэвтрэлтийг мартахгүй, холбогдтол дахин оролдоно
  (async function resume() {
    while (key && $('#panel').hidden) {
      try {
        await loadAll();
      } catch (err) {
        if (err.status === 401) { // нууц үг солигдсон
          localStorage.removeItem(KEY_STORE);
          key = '';
          return;
        }
        say($('#login-msg'), `${err.message}. Дахин холбогдож байна…`, true);
        await new Promise((done) => setTimeout(done, 3000));
      }
    }
  })();
})();
