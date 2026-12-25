// Нүүр хуудас: гацуур мод зурагдана → 5 секундын дараа ханхүү, гүнжийн санал хураалт нээгдэнэ.
(function () {
  const INTRO_HOLD = 5; // мод зурагдаж дууссанаас хойш хүлээх секунд
  // Cookie, хадгалалтыг хориглосон хөтөч localStorage дээр алдаа өгдөг: тэмдэглэлээ санах ойд хадгална
  const localStorage = (() => {
    try {
      window.localStorage.getItem('');
      return window.localStorage;
    } catch {
      const m = new Map();
      return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
    }
  })();
  const ROLE_LABEL = { prince: 'Ханхүү', princess: 'Гүнж' };
  // шат бүрт тусдаа (дахин санал хураалтад дахин санал өгнө). Саналыг устгахад шатны id шинэчлэгдэнэ.
  const votedKey = () => `shine2027-voted-${state.round.id}`;
  const { api, candidateEl, markChosen, fullName, esc } = Shine;

  const $ = (s) => document.querySelector(s);
  const stage = $('#stage');
  const ballot = $('#ballot');
  const tray = $('#tray');
  const skip = $('#skip');
  const dialog = $('#confirm');
  const desktop = window.matchMedia('(min-width: 900px)');

  // Хоёр товшдог хүний хоёр дахь товшилт хуруун доор дөнгөж гарч ирсэн нэр, товч дээр буухгүй
  let lastTap = -400;
  addEventListener('click', (e) => {
    if (!e.isTrusted || !e.detail) return; // гарын товчлуур, кодоор дарсан
    if (e.timeStamp - lastTap < 400) {
      e.preventDefault();
      e.stopPropagation();
    } else lastTap = e.timeStamp;
  }, true);

  ShineFx.snow($('#snow'));
  gsap.set(tray, { y: 0, yPercent: 110 });
  const confetti = ShineFx.confetti($('#confetti'));
  const fireworks = ShineFx.fireworks($('#fireworks'));

  const OTHER_DEPT = 'Бусад';
  let candidates = [];
  let departments = [];
  let state = null;
  const picks = { prince: null, princess: null };
  let entered = false;
  let holdCall = null;

  const loadLists = () => Promise.all([api('/api/candidates'), api('/api/departments')]).then(([c, d]) => {
    candidates = c;
    departments = d;
  });
  // Зочдын жагсаалт (азтан сугалаанд нэрээ сонгоход)
  let guests = [];
  let identifying = false; // «Солих» дарсан
  const SKIP_KEY = 'shine2027-guest-skip';
  const loadGuests = () => api('/api/guests').then((g) => { guests = g; });

  // Тоолуур, азтаныг хариу ирсэн даруйд нь тооцно: интро дуустал хүлээвэл хариуны цаг (now) хуучирч, хоцорно
  const loadAll = () => Promise.all([loadLists(), api('/api/status').then((s) => {
    state = s;
    setDeadline();
    checkLucky(s);
  })]).then(() => (state.hasGuests ? loadGuests() : null));
  let dataReady = loadAll();
  dataReady.catch(() => {}); // алдааг enterVoting харуулж, дахин оролдоно

  // ---------- интро ----------
  const parts = ShineTree.build($('#tree'));
  const intro = ShineTree.animate(parts, () => {
    holdCall = gsap.delayedCall(INTRO_HOLD, enterVoting);
  });
  intro.from('.stage-title .greet', { opacity: 0, y: 16, duration: 0.8 }, 1.2)
    .from('.stage-title .year', { opacity: 0, letterSpacing: '0.4em', duration: 1.2, ease: 'power3.out' }, 1.6);

  // Балетын эхлэл шиг: хөшиг нээгдэж эхлэхэд мод зурагдаж эхэлнэ
  intro.pause();
  if (ShineFx.reduceMotion) {
    ShineCurtains.open(0);
    intro.progress(1);
  } else {
    ShineCurtains.open();
    gsap.delayedCall(0.9, () => intro.play());
  }

  skip.addEventListener('click', () => {
    if (!ShineCurtains.isOpen) ShineCurtains.open(0.6);
    intro.progress(1);
    enterVoting();
  });

  // ---------- интро → санал хураалт ----------
  async function enterVoting() {
    if (entered) return;
    entered = true;
    if (holdCall) holdCall.kill();
    gsap.to(skip, { autoAlpha: 0, duration: 0.3 });

    for (;;) {
      try {
        await dataReady;
        break;
      } catch (err) { // сүлжээ сул байвал зочин хуудсаа дахин ачаалах шаардлагагүй
        renderError(err);
        await new Promise((done) => setTimeout(done, 3000 + Math.random() * 2000));
        dataReady = loadAll();
      }
    }
    markLocalVote();
    tickTimer();

    const d = ShineFx.reduceMotion ? 0 : 1.1;
    document.body.classList.add('voting');
    if (desktop.matches) {
      const treeW = Math.min(innerWidth * 0.3, innerHeight * 0.46, 380);
      gsap.fromTo(stage, { width: innerWidth }, { width: innerWidth * 0.4, duration: d, ease: 'power3.inOut', clearProps: 'width' });
      gsap.to('.stage-tree', { width: treeW, duration: d, ease: 'power3.inOut', clearProps: 'width' });
    } else {
      gsap.fromTo(stage, { opacity: 1 }, { opacity: 0.14, duration: d, clearProps: 'opacity',
        onComplete: () => { // бүдэг мод утасны хүчийг барахгүй
          gsap.killTweensOf('#tree .bulb, #tree .ornament, #tree .treeStarOutline');
          gsap.killTweensOf('#tree .particle', 'opacity'); // нисэж яваа оч ниссээр унтарна, зөвхөн анивчихаа болино
        } });
    }

    render();
    gsap.fromTo(ballot, { autoAlpha: 0, x: desktop.matches ? 40 : 0, y: desktop.matches ? 0 : 30 },
      { autoAlpha: 1, x: 0, y: 0, duration: d * 0.8, delay: d * 0.5, ease: 'power2.out' });
    gsap.fromTo(ballot.querySelectorAll('.candidate, .dept-item'), { autoAlpha: 0, y: 24 },
      { autoAlpha: 1, y: 0, duration: 0.5, stagger: 0.06, delay: d * 0.8, clearProps: 'opacity,visibility,transform' });

    poll(); // интроны хооронд санал хураалт нээгдсэн, хаагдсан байж болно
    setInterval(tickTimer, 250);
    // утас унтраад асахад азтан болсон эсэхээ шууд мэдэнэ
    document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });
  }

  // Сугалааны үеэр 5, бусад үед 8 секунд тутам (тасалбар сугалснаас ~12 секундын дараа гардаг тул амжина).
  // Дэлгэц унтарсан үед асуухгүй — асмагц шууд асууна. 128 утас нэг зэрэг асуухгүйн тулд бага зэрэг зөрүүлнэ.
  let pollTimer = null;
  function schedulePoll() {
    clearTimeout(pollTimer);
    const wait = (state.luckyStage ? 5000 : 8000) * (0.9 + Math.random() * 0.2);
    pollTimer = setTimeout(() => (document.hidden ? schedulePoll() : poll()), wait);
  }

  // ---------- азтан ----------
  // Сервер зөвхөн азтаны утсанд won=true өгнө. Машин at-д зогсоод,
  // проектор тасалбараа ойролцоогоор TICKET_LAG-ийн дараа гаргана — утас тэр мөчид гэрэлтэнэ.
  const TICKET_LAG = 2800;
  const luckyKey = (id) => `shine2027-lucky-${id}`;
  const wonId = (s) => (s.lucky && s.lucky.won ? s.lucky.id : null);
  let luckyFor = null;
  let luckyTimer = null;
  function checkLucky(s) {
    const id = wonId(s);
    if (luckyFor && luckyFor !== id) { // админ цуцалсан (азтан зааланд байгаагүй г.м.) — тасалбарыг буцаана
      clearTimeout(luckyTimer);
      luckyFor = null;
      $('#lucky-win').hidden = true;
    }
    if (!id || luckyFor || localStorage.getItem(luckyKey(id))) return;
    luckyFor = id;
    const wait = Math.max(0, Shine.deadlineFrom(s.lucky.at, s.now) + TICKET_LAG - Date.now());
    luckyTimer = setTimeout(() => showLucky(s.lucky), wait);
  }

  function showLucky(l) {
    const box = $('#lucky-win');
    $('#lucky-ticket').innerHTML = Shine.goldTicket({ ...l, stub: 'Тайз руу гарч энэ тасалбараа үзүүлээрэй' });
    box.hidden = false;
    $('#lucky-win-close').focus({ preventScroll: true });
    if (navigator.vibrate) navigator.vibrate([400, 150, 400, 150, 800]);
    if (ShineFx.reduceMotion) {
      gsap.from(box, { opacity: 0, duration: 0.3 });
      return;
    }
    // тасалбар доороос эргэлдэн гарч ирээд, гарчиг араас нь бууна
    gsap.timeline()
      .from(box, { opacity: 0, duration: 0.3 })
      .from('#lucky-ticket', { yPercent: 60, rotation: -10, scale: 0.85, opacity: 0, duration: 1, ease: 'expo.out' }, 0.1)
      .from('#lucky-win h2', { y: -24, opacity: 0, duration: 0.6, ease: 'power3.out' }, 0.5)
      .from('#lucky-win-close', { opacity: 0, duration: 0.4 }, 1.4);
    [0.4, 1.3, 2.2].forEach((t) => gsap.delayedCall(t, () => confetti.burst(innerWidth / 2, innerHeight * 0.4, 160)));
  }

  $('#lucky-win-close').addEventListener('click', () => {
    localStorage.setItem(luckyKey(luckyFor), '1');
    $('#lucky-win').hidden = true;
    if (state.luckyStage && !identifying) render();
  });

  // ---------- тоолуур ----------
  let deadline = null;
  let lastPollAtZero = 0;
  function syncTimer() {
    setDeadline();
    tickTimer();
  }
  function setDeadline() {
    deadline = state.revealed ? null : Shine.deadlineFrom(state.revealAt, state.now);
  }

  function tickTimer() {
    const box = $('#timer');
    document.body.classList.toggle('has-timer', deadline != null);
    if (deadline == null) {
      box.hidden = true;
      return;
    }
    const left = Math.max(0, deadline - Date.now());
    box.hidden = false;
    $('#timer-value').textContent = Shine.clock(left);
    box.classList.toggle('urgent', left > 0 && left <= 10000);
    // хугацаа дуусмагц серверээс ялагчдыг нэн даруй асууна
    if (left === 0 && Date.now() - lastPollAtZero > 1500) {
      lastPollAtZero = Date.now();
      poll();
    }
  }

  // Зочдын жагсаалттай бол сервер нэрээр нь мэднэ, браузерын тэмдэглэл хэрэггүй
  function markLocalVote() {
    state.alreadyVotedHere = !state.hasGuests && !state.myVote && !!localStorage.getItem(votedKey());
  }

  // Нэр сонгох, санал өгөхөөс өмнө илгээсэн асуулга хоцорч ирээд шинэ төлөвийг дарахгүй
  let stateSeq = 0;
  function setState(s) {
    stateSeq += 1;
    state = s;
    markLocalVote();
    schedulePoll();
  }

  // Одоогийн шатанд санал хураагдаж буй төрлүүд ба тэдгээрийн нэр дэвшигчид
  const openRoles = () => Object.keys(state.round.roles);
  function contenders(role) {
    const ids = state.round.roles[role];
    return candidates.filter((c) => c.role === role && (!ids || ids.includes(c.id)));
  }

  let drawn = 0; // сүүлд зурсан дэлгэцийн дугаар: хоцорсон хариу шинэ дэлгэцийг дарахгүй
  function render() {
    drawn += 1;
    behind = false;
    if (dialog.open) dialog.close(); // хуучин асуулт шинэ дэлгэц, алтан тасалбарын дээр үлдэхгүй
    if (identifying || (state.hasGuests && !state.me && !localStorage.getItem(SKIP_KEY))) return renderIdentify();
    if (state.luckyStage) return renderLuckyStage();
    if (state.revealed) return renderWinners();
    fireworks.stop(); // тодруулгыг нуусан эсвэл дахин санал хураалт эхэлсэн
    if (state.myVote || state.alreadyVotedHere) return renderThanks();
    if (!state.votingOpen) return renderClosed();
    if (state.hasGuests && !state.me) return renderNeedName();
    renderBallot();
  }

  // «Миний нэр жагсаалтад алга» дарсан хүн: дүн, сугалааг харна, санал өгөхгүй
  function renderNeedName() {
    hideTray();
    ballot.innerHTML = `
      <div class="notice">
        <h2>Санал өгөхийн тулд нэрээ сонгоно уу</h2>
        <p>Нэг нэрээр нэг л удаа санал өгнө. Нэр тань жагсаалтад алга бол зохион байгуулагчид хандана уу.</p>
        <p><button type="button" class="btn" data-change-me>Нэрээ сонгох</button></p>
      </div>`;
  }

  // ---------- та хэн бэ: эхлээд харьяаллаа, дараа нь нэрээ сонгоно ----------
  // Өөр хүний нэрийг андуурч дарахгүйн тулд нэг удаад зөвхөн нэг харьяаллын нэрс харагдана.
  // Аль харьяалалд байгаагаа олохгүй хүн (жишээ нь удирдлагын багийн багш) нэрээрээ хайна.
  const FIND = Symbol('нэрээр хайх');
  let idStep = null; // null — харьяаллууд, FIND — хайлт, бусад нь сонгосон харьяалал
  let idSince = 0; // энэ алхам гарч ирсэн мөч
  let idRows = '';
  let claiming = false;

  const byName = (a, b) => a.firstName.localeCompare(b.firstName, 'mn') || a.name.localeCompare(b.name, 'mn');
  const guestGroups = () => groupByDept(guests.slice().sort(byName), (g) => g.dept);
  // «бат эрдэнэ», «БатЭрдэнэ», ө/ү-гүй гараар бичсэн нэр ч олдоно
  const plain = (t) => t.toLowerCase().replace(/ө/g, 'о').replace(/ү/g, 'у').replace(/[\s.,-]/g, '');

  function renderIdentify() {
    hideTray();
    if ($('#id-step')) return fillStep(); // сонгож байх үед нь төлөв өөрчлөгдвөл алхам, хайлт нь хэвээр үлдэнэ
    ballot.innerHTML = `
      <header class="ballot-head">
        <h2>Та хэн бэ?</h2>
        <p>Нэг нэрээр нэг л удаа санал өгнө. Азтан болбол алтан тасалбар энэ утсанд гарна.</p>
      </header>
      <section class="round" aria-labelledby="h-id">
        <h3 id="h-id"></h3>
        <div class="step" id="id-step"></div>
      </section>`;
    $('#id-step').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      // харьяаллаа хоёр товшсон хүний хоёр дахь товшилт дөнгөж гарч ирсэн нэр дээр буухгүй
      if (!b || claiming || performance.now() - idSince < 400) return;
      if (b.dataset.guest) claim(b);
      else if (b.dataset.dept) openStep(b.dataset.dept, 1);
      else if (b.dataset.go === 'find') openStep(FIND, 1);
      else if (b.dataset.go === 'back') openStep(null, -1);
      else if (b.dataset.go === 'leave') {
        if (!state.me) localStorage.setItem(SKIP_KEY, '1');
        leaveIdentify();
      }
    });
    openStep(idStep);
  }

  // dir: 1 — урагш, −1 — буцах, байхгүй бол хөдөлгөөнгүй
  function openStep(step, dir) {
    const from = idStep;
    idStep = step;
    idSince = performance.now();
    idRows = '';
    const groups = guestGroups();
    const find = step === FIND;
    const depts = step === null && groups.length > 1; // харьяалалгүй жагсаалт шууд нэрсээрээ гарна
    const box = $('#id-step');
    ballot.querySelector('.ballot-head').hidden = step !== null; // нэрс дэлгэцийн дээрээс эхэлнэ
    $('#h-id').innerHTML = depts ? 'Таны харьяалал <small>эхлээд харьяаллаа сонгоно</small>'
      : `Таны нэр <small>${find ? 'нэрээрээ хайна' : 'жагсаалтаас сонгоно'}</small>`;
    box.innerHTML = `${step === null ? '' : `<div class="step-bar">
        <button type="button" class="back-btn" data-go="back">‹ Буцах</button>
        ${find ? '' : `${Shine.deptTag((groups.find(([d]) => d === step) || [0, []])[1][0])}<span class="step-dept">${esc(step)}</span>`}
      </div>`}
      <p class="error-text" id="id-error" role="alert"></p>
      ${find ? '<input class="name-search" id="id-search" type="search" placeholder="Нэрээ бичнэ үү" aria-label="Нэрээрээ хайх" autocomplete="off" autocorrect="off" spellcheck="false">' : ''}
      <ul class="dept-menu" id="id-list"></ul>
      <p class="me-line" id="id-none" hidden>Ийм нэр олдсонгүй. Зохион байгуулагчид хандана уу.</p>
      ${find ? '' : `<p class="id-foot">${depts ? 'Харьяаллаа олохгүй байна уу?' : 'Нэр тань энд алга уу?'} <button type="button" class="link-btn" data-go="find">Нэрээрээ хайх</button></p>`}
      ${step === null || (find && !state.me) ? `<p class="id-foot"><button type="button" class="link-btn" data-go="leave">${state.me ? '‹ Буцах' : 'Миний нэр жагсаалтад алга'}</button></p>` : ''}`;
    if (find) $('#id-search').addEventListener('input', fillStep);
    fillStep();
    if (!dir) return;
    slideIn(box, dir);
    const focus = find ? $('#id-search') : box.querySelector('.back-btn')
      || [...box.querySelectorAll('[data-dept]')].find((b) => b.dataset.dept === from);
    if (dir < 0 && focus) focus.scrollIntoView({ block: 'center' }); // гарсан харьяалал нь харагдана
    else scrollTo(0, 0);
    if (focus) focus.focus({ preventScroll: true });
    if (dir > 0) {
      holdBack();
      freshGuests();
    }
  }
  // энэ хооронд бусдын авсан (эсвэл админы чөлөөлсөн) нэрсийг тэмдэглэнэ
  const freshGuests = () => loadGuests().then(() => { if ($('#id-step') && !claiming) fillStep(); }, () => {});

  function fillStep() {
    const groups = guestGroups();
    const find = idStep === FIND;
    if (idStep !== null && !find && !groups.some(([d]) => d === idStep)) return openStep(null); // админ харьяаллыг нь өөрчилжээ
    let rows;
    if (idStep === null && groups.length > 1) {
      rows = groups.map(([d, people]) => {
        const here = state.me && people.some((g) => g.id === state.me.id);
        return `<li><button type="button" class="dept-item${here ? ' has-pick' : ''}" data-dept="${esc(d)}">
          <span class="dept-name">${esc(d)}</span>
          <span class="dept-meta">${Shine.deptTag(people[0])}${here ? `<b>✓ ${esc(state.me.name)}</b>` : `${people.length} хүн`}</span>
          <span class="chev" aria-hidden="true">›</span></button></li>`;
      });
    } else {
      const q = find ? plain($('#id-search').value) : '';
      const starts = (g) => plain(g.firstName).startsWith(q);
      const people = !find ? (groups.find(([d]) => d === idStep) || groups[0] || [0, []])[1]
        : q.length < 2 ? []
          : guests.filter((g) => [g.lastName + g.firstName, g.firstName + g.lastName].some((n) => plain(n).includes(q)))
            .sort((a, b) => starts(b) - starts(a) || byName(a, b));
      $('#id-none').hidden = !find || q.length < 2 || people.length > 0;
      rows = people.map((g) => {
        const mine = state.me && state.me.id === g.id;
        const note = mine ? '<b>✓ Та</b>' : g.taken ? 'өөр утсаар сонгогдсон' : '';
        return `<li><button type="button" class="dept-item${mine ? ' has-pick' : g.taken ? ' taken' : ''}" data-guest="${g.id}">
          <span class="dept-name">${Shine.nameHtml(g)}</span>
          <span class="dept-meta">${find ? Shine.deptTag(g) : ''}${note}</span>
          <span class="chev" aria-hidden="true">›</span></button></li>`;
      });
    }
    // өөрчлөгдөөгүй бол дахин зурахгүй: дарж байгаа товч хуруун доороос алга болохгүй
    rows = rows.join('');
    if (rows !== idRows) $('#id-list').innerHTML = idRows = rows;
  }

  function leaveIdentify() {
    identifying = false;
    idStep = null;
    render();
    scrollTo(0, 0);
  }

  async function claim(btn) {
    claiming = true;
    btn.disabled = true;
    try {
      const s = await api('/api/guests/claim', { method: 'POST', body: { guestId: btn.dataset.guest } });
      localStorage.removeItem(SKIP_KEY);
      if (!$('#id-step')) return void (idStep = null); // ээлжит асуулт түрүүлж дэлгэц шинэчлэгдсэн: эхэлсэн сонголтыг нь арилгахгүй
      setState(s);
      leaveIdentify();
    } catch (err) {
      await loadGuests().catch(() => {});
      if (!$('#id-step')) return;
      idRows = '';
      fillStep();
      $('#id-error').textContent = err.message;
      $('#id-error').scrollIntoView({ block: 'center' });
    } finally {
      claiming = false;
    }
  }

  // Ханхүү, гүнж тодорсны дараа: проектор дээр азтан сугалааны машин
  function renderLuckyStage() {
    hideTray();
    // тасалбараа хаасны дараа л — хүрдэвч зогсохоос өмнө азтаныг урьдчилж мэдэгдэхгүй
    if (state.lucky && state.lucky.won && localStorage.getItem(luckyKey(state.lucky.id))) {
      ballot.innerHTML = `
        <div class="notice">
          <h2>Та азтан болсон!</h2>
          <p>${esc(state.lucky.name)}, баяр хүргэе! Тайз руу гарч шагналаа аваарай.</p>
        </div>`;
      return;
    }
    ballot.innerHTML = `
      <div class="notice">
        ${meLine()}
        <h2>Азтан сугалаа</h2>
        <p>Тайз руу хараарай!${state.me ? ' Таны нэр сугалаанд байгаа — азтан болбол алтан тасалбар энэ утсанд гарна.' : ''}</p>
      </div>`;
  }

  // Санал өгөх, баярлалаа хуудсуудын дээд талд: хэн гэж холбогдсон, солих
  function meLine() {
    if (!state.hasGuests) return '';
    return state.me
      ? `<p class="me-line">Та: <b>${esc(state.me.name)}</b> ${Shine.deptTag(state.me)}${state.myVote ? '' : ' · <button type="button" class="link-btn" data-change-me>Солих</button>'}</p>`
      : `<p class="me-line"><button type="button" class="link-btn" data-change-me>Нэрээ сонгох</button> — азтан болбол алтан тасалбар энэ утсанд гарна</p>`;
  }

  ballot.addEventListener('click', (e) => {
    if (!e.target.closest('[data-change-me]')) return;
    identifying = true;
    render();
    scrollTo(0, 0);
    holdBack();
    freshGuests();
  });

  // ---------- утасны «буцах» товч ----------
  // Жагсаалт дотроос дарвал сайтаас гаргаж интрог эхнээс нь тоглуулахгүй, харин нэг алхам буцаана.
  // Нээлттэй алхам бүрд түүхийн нэг мөр нэмнэ; pushed — одоо байгаа мөрийн тоо.
  history.scrollRestoration = 'manual';
  let pushed = (history.state && history.state.step) || 0;
  const openLists = () => [...ballot.querySelectorAll('[data-step] .back-btn')].sort((a, b) => a.dataset.at - b.dataset.at);
  const depth = () => ($('#id-step') ? (idStep !== null) + identifying : openLists().length);
  function holdBack() {
    while (pushed < depth()) history.pushState({ step: (pushed += 1) }, '');
  }
  addEventListener('popstate', (e) => {
    const to = (e.state && e.state.step) || 0;
    const back = to < pushed;
    pushed = to;
    if (!back) return;
    if (dialog.open) {
      dialog.close();
      holdBack();
    } else if ($('#id-step')) {
      if (idStep !== null) openStep(null, -1);
      else if (identifying) leaveIdentify();
    } else if (openLists().length) openLists().pop().click(); // сүүлд нээсэн жагсаалт
  });

  // ---------- санал өгөх хуудас ----------
  function renderBallot() {
    const roles = openRoles();
    picks.prince = picks.princess = null;
    const runoff = state.round.n > 1;
    const names = roles.map((r) => ROLE_LABEL[r].toLowerCase()).join(', ');
    ballot.innerHTML = `
      <header class="ballot-head">
        ${meLine()}
        <h2>${runoff ? 'Дахин санал хураалт' : 'Ханхүү, Гүнж 2027'}</h2>
        <p>${runoff
          ? `Санал тэнцсэн тул тэнцсэн нэр дэвшигчдээс ${names} сонгоно уу. Энэ шатанд дахин нэг л удаа санал өгнө.`
          : 'Нэг ханхүү, нэг гүнжийг сонгоод саналаа өгнө үү. Нэг нэрээр нэг л удаа санал өгнө.'}</p>
      </header>
      ${roles.map((r) => round(r, ROLE_LABEL[r])).join('')}`;
    document.querySelectorAll('.tray-picks [data-pick]').forEach((el) => { el.hidden = !roles.includes(el.dataset.pick); });

    for (const role of roles) {
      if (!contenders(role).length) {
        stepBox(role).innerHTML = `<p class="dept">Нэр дэвшигч хараахан бүртгэгдээгүй байна.</p>`;
      } else if (runoff) {
        // дахин санал хураалтад харьяалал сонгохгүй — тэнцсэн хүмүүс дэлгэцийг тэнцүү хуваана
        renderPeople(role, null);
      } else {
        renderDepts(role);
      }
    }
    updateTray();
  }

  function round(role, title) {
    return `<section class="round" aria-labelledby="h-${role}" data-round="${role}">
      <h3 id="h-${role}">${title} <small></small></h3>
      <div class="step" data-step="${role}"></div>
    </section>`;
  }

  const stepBox = (role) => ballot.querySelector(`[data-step="${role}"]`);
  const deptName = (c) => c.department || OTHER_DEPT;

  // Харьяаллууд админы жагсаасан дарааллаар, жагсаалтад байхгүй нь араас, харьяалалгүй нь «Бусад»
  function groupByDept(list, deptOf) {
    const groups = new Map(departments.map((d) => [d, []]));
    for (const p of list) {
      const d = deptOf(p) || OTHER_DEPT;
      if (!groups.has(d)) groups.set(d, []);
      groups.get(d).push(p);
    }
    return [...groups].filter(([, people]) => people.length);
  }
  const deptGroups = (role) => groupByDept(contenders(role), (c) => c.department);

  // 1-р алхам: харьяалал сонгох
  const stepHint = (role, text) => { ballot.querySelector(`#h-${role} small`).textContent = text; };
  function renderDepts(role, focusDept) {
    const box = stepBox(role);
    stepHint(role, 'нэр дэвшигчийн харьяаллыг сонгоно');
    const pick = picks[role];
    box.innerHTML = `<ul class="dept-menu">${deptGroups(role).map(([name, list]) => {
      const here = pick && deptName(pick) === name;
      return `<li><button type="button" class="dept-item${here ? ' has-pick' : ''}" data-dept="${esc(name)}">
        <span class="dept-name">${esc(name)}</span>
        <span class="dept-meta">${here ? `<b>✓ ${esc(fullName(pick))}</b> сонгогдсон` : `${list.length} нэр дэвшигч`}</span>
        <span class="chev" aria-hidden="true">›</span>
      </button></li>`;
    }).join('')}</ul>`;
    box.querySelectorAll('.dept-item').forEach((b) =>
      b.addEventListener('click', () => {
        renderPeople(role, b.dataset.dept);
        slideIn(box, 1);
        showTop(box);
        holdBack();
        box.querySelector('.back-btn').focus({ preventScroll: true });
      }));
    if (focusDept != null) {
      const btn = [...box.querySelectorAll('.dept-item')].find((b) => b.dataset.dept === focusDept);
      if (btn) {
        btn.scrollIntoView({ block: 'center' });
        btn.focus({ preventScroll: true });
      }
    }
  }

  // 2-р алхам: тухайн харьяаллын нэр дэвшигчид (dept === null бол бүгд — дахин санал хураалт)
  function renderPeople(role, dept) {
    const box = stepBox(role);
    stepHint(role, 'нэгийг сонгоно');
    const items = contenders(role).filter((c) => dept == null || deptName(c) === dept);
    box.innerHTML = `${dept == null ? '' : `<div class="step-bar">
        <button type="button" class="back-btn">‹ Буцах</button>
        <span class="step-dept">${esc(dept)}</span>
      </div>`}<ul class="candidates"></ul>`;
    const list = box.querySelector('.candidates');
    if (dept == null && items.length <= (desktop.matches ? 3 : 2)) { // олон хүн тэнцвэл ердийн тороор, уншигдахаар
      list.classList.add('split');
      list.style.setProperty('--cols', Math.max(items.length, 1));
    }
    for (const c of items) {
      const li = document.createElement('li');
      const btn = candidateEl(c, { tag: 'button' });
      btn.setAttribute('aria-label', `${c.lastName} ${c.firstName}, ${c.department}`);
      btn.addEventListener('click', () => choose(role, c, btn, list));
      li.appendChild(btn);
      list.appendChild(li);
      if (picks[role] && picks[role].id === c.id) markChosen(btn, true, true);
    }
    list.classList.toggle('has-choice', !!list.querySelector('.chosen'));
    const back = box.querySelector('.back-btn');
    if (back) {
      back.dataset.at = performance.now();
      back.addEventListener('click', () => {
        renderDepts(role, dept);
        slideIn(box, -1);
      });
    }
  }

  // Доод мөрийг дарсан ч шинэ алхам эхнээсээ харагдана, жагсаалтын дундаас эхлэхгүй
  function showTop(box) {
    const part = box.closest('.round');
    if (part.getBoundingClientRect().top < parseFloat(getComputedStyle(part).scrollMarginTop)) part.scrollIntoView();
  }

  // алхам солигдох хөдөлгөөн: урагш бол баруунаас, буцахад зүүнээс
  // (visibility биш opacity — гарын товчлуурын фокус алдагдахгүй)
  function slideIn(box, dir) {
    if (ShineFx.reduceMotion) return;
    gsap.fromTo(box.children, { opacity: 0, x: 28 * dir }, { opacity: 1, x: 0, duration: 0.4, ease: 'power2.out', clearProps: 'opacity,transform' });
    gsap.fromTo(box.querySelectorAll('.dept-item, .candidate'), { opacity: 0, y: 12 },
      { opacity: 1, y: 0, duration: 0.35, stagger: 0.04, delay: 0.08, clearProps: 'opacity,transform' });
  }

  function choose(role, c, btn, list) {
    const prev = list.querySelector('.candidate.chosen');
    if (prev === btn) {
      markChosen(btn, false);
      picks[role] = null;
    } else {
      if (prev) markChosen(prev, false);
      markChosen(btn, true);
      picks[role] = c;
    }
    list.classList.toggle('has-choice', !!list.querySelector('.chosen'));
    updateTray();
    // ханхүүгээ сонгосон бол гүнжийн хэсэг рүү зөөлөн гүйлгэнэ
    const next = openRoles().find((r) => r !== role && !picks[r]);
    if (picks[role] && next) {
      setTimeout(() => ballot.querySelector(`[data-round="${next}"]`)
        ?.scrollIntoView({ behavior: ShineFx.reduceMotion ? 'auto' : 'smooth', block: 'start' }), 700);
    }
  }

  let trayShown = false;
  function updateTray() {
    $('#pick-prince').textContent = picks.prince ? fullName(picks.prince) : 'сонгоогүй';
    $('#pick-princess').textContent = picks.princess ? fullName(picks.princess) : 'сонгоогүй';
    $('#submit').disabled = !openRoles().every((r) => picks[r]);
    const show = !!(picks.prince || picks.princess);
    if (show !== trayShown) {
      trayShown = show;
      gsap.to(tray, { yPercent: show ? 0 : 110, duration: 0.45, ease: 'power3.out' });
    }
  }

  $('#submit').addEventListener('click', () => {
    for (const role of ['prince', 'princess']) {
      $(`#confirm-${role}`).textContent = picks[role] ? fullName(picks[role]) : '';
      $(`#confirm-${role}`).parentElement.hidden = !openRoles().includes(role);
    }
    $('#confirm-error').textContent = '';
    $('#confirm-me').hidden = !state.me;
    if (state.me) $('#confirm-me').innerHTML = `Санал өгөгч: <b>${esc(state.me.name)}</b> ${Shine.deptTag(state.me)}`;
    dialog.showModal();
  });

  $('#confirm-yes').addEventListener('click', async (e) => {
    e.preventDefault();
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.textContent = 'Илгээж байна…';
    try {
      const body = {};
      for (const role of openRoles()) body[role + 'Id'] = picks[role].id;
      setState(await api('/api/vote', { method: 'POST', body }));
      localStorage.setItem(votedKey(), '1');
      dialog.close();
      hideTray();
      renderThanks();
      scrollTo(0, 0); // «бүртгэгдлээ» гэсэн гарчиг харагдана
      confetti.burst(innerWidth * (desktop.matches ? 0.7 : 0.5), innerHeight * 0.4, 140);
    } catch (err) {
      $('#confirm-error').textContent = err.message;
      if (/аль хэдийн|нэрээ сонгоно/.test(err.message)) {
        if (!state.hasGuests) localStorage.setItem(votedKey(), '1');
        const s = await api('/api/status').catch(() => null);
        if (s) setState(s);
        else markLocalVote();
        if (state.hasGuests) await loadGuests().catch(() => {});
        setTimeout(() => { dialog.close(); hideTray(); render(); scrollTo(0, 0); }, 1600);
      }
    } finally {
      btn.disabled = false;
      btn.textContent = 'Санал өгөх';
    }
  });

  function hideTray() {
    trayShown = false;
    gsap.to(tray, { yPercent: 110, duration: 0.4 });
  }

  // ---------- баярлалаа ----------
  function renderThanks() {
    hideTray();
    const mine = state.myVote;
    ballot.innerHTML = `
      <div class="notice">
        ${meLine()}
        <h2>${state.round.n > 1 ? 'Дахин санал хураалтад өгсөн саналаа бүртгүүллээ' : 'Таны санал бүртгэгдлээ'}</h2>
        <p>Баярлалаа! Хамгийн олон санал авсан ханхүү, гүнжийг шинэ жилийн баяр дээр тодруулна. Тодруулсны дараа энэ хуудсанд автоматаар харагдана.</p>
        <div class="my-picks"></div>
      </div>`;
    if (!mine) return;
    const box = ballot.querySelector('.my-picks');
    for (const id of [mine.princeId, mine.princessId]) {
      const c = id && candidates.find((x) => x.id === id);
      if (!c) continue;
      const node = candidateEl(c);
      box.appendChild(node);
      markChosen(node, true, true);
    }
  }

  function renderClosed() {
    hideTray();
    const before = state.round.n === 1 && !state.totalVoters; // нэг ч санал ирээгүй бол хараахан эхлээгүй
    ballot.innerHTML = `
      <div class="notice">
        ${meLine()}
        <h2>${before ? 'Санал хураалт удахгүй эхэлнэ' : 'Санал хураалт хаагдсан'}</h2>
        <p>${before
          ? 'Эхлэхэд энэ хуудсанд автоматаар нээгдэнэ. Утсаа ойрхон байлгаарай!'
          : 'Ханхүү, гүнжийг удахгүй тодруулна. Тодруулсны дараа энэ хуудсанд автоматаар харагдана.'}</p>
      </div>`;
  }

  // ---------- ялагчид ----------
  async function renderWinners() {
    hideTray();
    const turn = drawn;
    let w;
    try {
      w = await api('/api/winners');
    } catch (err) {
      if (turn !== drawn) return;
      behind = true;
      return renderError(err);
    }
    if (turn !== drawn) return;
    ballot.innerHTML = `
      <div class="notice">
        ${meLine()}
        <h2>2027 оны Ханхүү, Гүнж</h2>
        <p>${w.tie.prince || w.tie.princess
          ? `${[w.tie.prince && 'Ханхүүгийн', w.tie.princess && 'Гүнжийн'].filter(Boolean).join(', ')} санал тэнцсэн байна.`
          : 'Баяр хүргэе!'}</p>
        <div class="winners">
          ${group('Ханхүү', 'prince')}
          ${group('Гүнж', 'princess')}
        </div>
      </div>`;
    for (const role of ['prince', 'princess']) {
      const box = ballot.querySelector(`[data-win="${role}"]`);
      if (!w[role].length) box.insertAdjacentHTML('beforeend', '<p class="dept">Санал ирээгүй</p>');
      w[role].forEach((c, i) => {
        const node = candidateEl(c, { votes: c.votes });
        box.appendChild(node);
        gsap.delayedCall(0.4 + i * 0.3, () => markChosen(node, true));
      });
    }
    confetti.burst(innerWidth * (desktop.matches ? 0.7 : 0.5), innerHeight * 0.35, 220);
    fireworks.start(); // ялагчид харагдаж байх хугацаанд тасралтгүй
  }

  function group(title, role) {
    return `<div class="winner-group" data-win="${role}"><h3>${title}</h3></div>`;
  }

  function renderError(err) {
    gsap.set(ballot, { autoAlpha: 1 });
    if (!desktop.matches) gsap.set(stage, { opacity: 0.14 }); // мод бичгийг халхлахгүй
    ballot.innerHTML = `<div class="notice"><h2>Холбогдож чадсангүй</h2>
      <p>${esc(err.message)}. Дахин холбогдож байна…</p></div>`;
  }

  // ---------- шинэчлэл ----------
  // Өөрчлөлт ирсэн ч жагсаалт нь татагдаж амжаагүй (сүлжээ тасарсан) бол дэлгэц хуучин хэвээр:
  // дараагийн асуултаар дахин оролдоно, эс бөгөөс зочин хуучин хуудсан дээрээ гацна
  let behind = false;
  async function poll() {
    const seq = stateSeq;
    try {
      const s = await api('/api/status');
      if (seq !== stateSeq) return;
      const prev = state;
      setState(s);
      syncTimer();
      checkLucky(s);
      // шинэ шат (дахин санал хураалт) эхэлсэн, эсвэл тодруулга/нээлттэй байдал өөрчлөгдсөн
      behind = behind || s.revealed !== prev.revealed || s.round.id !== prev.round.id
        || (s.votingOpen !== prev.votingOpen && !s.myVote && !s.alreadyVotedHere)
        || s.hasGuests !== prev.hasGuests // админ зочдын жагсаалт оруулсан/устгасан
        || (s.me && s.me.id) !== (prev.me && prev.me.id) // админ нэрийг чөлөөлсөн
        || (s.myVote && !prev.myVote) // санал бүртгэгдсэн ч хариу нь замдаа алдагдсан
        || s.luckyStage !== prev.luckyStage // сугалаа эхэлсэн/дууссан
        || (s.luckyStage && wonId(s) !== wonId(prev)); // «Та азтан болсон!» цуцлагдсан
      if (behind) {
        const turn = drawn; // жагсаалт дараагийн асуултаас удаан ирсэн ч зурна
        if (!s.revealed && s.votingOpen) await loadLists();
        if (s.hasGuests) await loadGuests();
        if (turn !== drawn) return; // энэ хооронд нэрээ сонгосон бол дэлгэц аль хэдийн шинэ
        const step = $('#id-step');
        render();
        if (!step || step !== $('#id-step')) scrollTo(0, 0); // шинэ хуудас гарчгаасаа эхэлнэ (нэрээ хайж байгаа хүнийг хөдөлгөхгүй)
      }
    } catch {
      schedulePoll(); // сүлжээ түр тасарсан — дараагийн удаа дахин оролдоно
    }
  }
})();
