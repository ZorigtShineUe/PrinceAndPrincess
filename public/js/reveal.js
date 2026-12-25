// Проектор дээрх тодруулах дэлгэц — баярын дарааллаар гурван хэсэгтэй:
//   0. QR код — зочид утсаараа уншуулна (админ гаргаж, хаана)
//   1. санал хураалт (мод, санал өгсөн хүний тоо, тоолуур)
//   2. тодруулга — тоолуур дуусахад (эсвэл админ тодруулахад) ханхүү, дараа нь гүнжийг титэмтэй нь гаргана
//   3. азтан сугалааны машин (lucky.js) — админ «Азтан сугалаа» дарахад
// Нээлтийн болон тоололтын бичлэг (film.js) аль ч үед эдгээрийн дээгүүр тоглоно.
(function () {
  const { api, candidateEl, markChosen } = Shine;
  const $ = (s) => document.querySelector(s);
  const adminKey = localStorage.getItem('shine2027-admin');

  ShineFx.snow($('#snow'));
  const confetti = ShineFx.confetti($('#confetti'));
  const fireworks = ShineFx.fireworks($('#fireworks'));
  const reduce = ShineFx.reduceMotion;

  const tree = ShineTree.animate(ShineTree.build($('#tree')));
  tree.pause();
  if (reduce) {
    ShineCurtains.open(0);
    tree.progress(1);
  } else {
    ShineCurtains.open();
    gsap.delayedCall(0.9, () => tree.play());
  }

  let shown = null; // одоо харагдаж буй төлөв: 'qr' | 'wait' | 'lucky' | 'final'
  let playing = false;

  ShineLucky.init({ confetti, fireworks });
  let hasGuests = false;

  async function poll() {
    const asked = Date.now();
    try {
      const s = await api('/api/status?screen');
      ShineScreen.online();
      ShineFilm.sync(s.film, s.now, asked);
      hasGuests = s.hasGuests;
      $('#count').textContent = s.totalVoters;
      $('#qr-named').textContent = s.named;
      $('#qr-count').hidden = !hasGuests;
      const note = $('#round-note');
      note.hidden = s.round.n < 2;
      if (s.round.n > 1) {
        const roles = Object.keys(s.round.roles).map((r) => (r === 'prince' ? 'ханхүүгийн' : 'гүнжийн')).join(', ');
        note.textContent = `${s.round.n}-р шат: ${roles} дахин санал хураалт`;
      }
      const timerWasRunning = deadline != null;
      deadline = s.revealed ? null : Shine.deadlineFrom(s.revealAt, s.now);
      tickTimer();
      if (playing) return;
      // тоолуураар шууд тодорсон бол тоолуур өөрөө 0 хүрсэн тул 3-2-1-ийг алгасна
      if (s.luckyStage) {
        if (shown !== 'lucky') showLucky(shown != null);
      } else if (s.revealed) {
        // сугалаанаас буцаж ирэхэд ялагчдыг дахин тоолохгүй, шууд харуулна
        if (shown !== 'final') await showWinners(shown === 'wait' || shown === 'qr', timerWasRunning);
      } else if (s.qr) {
        if (shown !== 'qr') showQr();
      } else if (shown !== 'wait') showWait();
    } catch { /* дахин оролдоно */ }
  }

  // ---------- тоолуур ----------
  let deadline = null;
  let lastPollAtZero = 0;
  function tickTimer() {
    const box = $('#big-timer');
    const running = deadline != null;
    box.hidden = !running;
    $('#reveal-btn').hidden = !adminKey || running || shown !== 'wait';
    if (!running) return;
    const left = Math.max(0, deadline - Date.now());
    $('#big-timer-value').textContent = Shine.clock(left);
    box.classList.toggle('urgent', left > 0 && left <= 10000);
    if (left === 0 && Date.now() - lastPollAtZero > 1000) {
      lastPollAtZero = Date.now();
      poll();
    }
  }
  setInterval(tickTimer, 250);

  function showQr() {
    shown = 'qr';
    $('#to-lucky').hidden = true;
    $('#qr-next').hidden = !adminKey;
    fireworks.stop();
    ShineLucky.leave();
    gsap.to(['#wait', '#final'], { autoAlpha: 0, duration: 0.5, overwrite: true });
    gsap.to('#qr', { autoAlpha: 1, duration: 0.8, overwrite: true });
    tickTimer();
  }
  function hideQr() {
    $('#qr-next').hidden = true;
    gsap.to('#qr', { autoAlpha: 0, duration: 0.5, overwrite: true });
  }

  function showWait() {
    shown = 'wait';
    hideQr();
    $('#to-lucky').hidden = true;
    fireworks.stop();
    ShineLucky.leave();
    gsap.to('#final', { autoAlpha: 0, duration: 0.5 });
    gsap.to('#wait', { autoAlpha: 1, duration: 0.8 });
    tickTimer();
  }

  // Тодруулгын дараа: хөшиг хаагдаж, нээгдэхэд тайзан дээр азтан сугалааны машин
  function showLucky(dramatic) {
    playing = true;
    shown = 'lucky';
    hideQr();
    ShineScreen.dismiss();
    $('#to-lucky').hidden = true;
    fireworks.stop();
    tickTimer();
    const tl = gsap.timeline({ onComplete: () => { playing = false; } });
    if (dramatic && !reduce) {
      tl.add(ShineCurtains.close(1.4), 0)
        .to(['#wait', '#final'], { autoAlpha: 0, duration: 0.6 }, 0.8)
        .call(() => ShineLucky.enter())
        .add(ShineCurtains.open(2.2), '+=0.4');
    } else {
      tl.to(['#wait', '#final'], { autoAlpha: 0, duration: 0.5 })
        .call(() => ShineLucky.enter());
    }
  }

  async function showWinners(dramatic, fromTimer) {
    playing = true;
    $('#reveal-btn').hidden = true;
    let w;
    try {
      w = await api('/api/winners');
    } catch {
      playing = false;
      return;
    }
    shown = 'final';
    hideQr();
    ShineScreen.dismiss();

    const sides = {};
    for (const role of ['prince', 'princess']) {
      const box = document.querySelector(`[data-side="${role}"] .people`);
      box.innerHTML = '';
      // санал тэнцсэн бүх хүн дэлгэцэд багтана: олон бол хэд хэдэн мөрөөр, жижгэрнэ (--k — хэмжээ)
      const n = w[role].length;
      const rows = n < 4 ? 1 : n < 7 ? 2 : n < 13 ? 3 : Math.ceil(Math.sqrt(n / 1.3));
      box.style.setProperty('--cols', Math.ceil(n / rows) || 1);
      box.style.setProperty('--k', rows === 1 ? [1, 1, 0.9, 0.68][n] : [0.5, 0.32][rows - 2] || 0.88 / rows);
      box.classList.toggle('dense', rows > 2);
      sides[role] = w[role].map((c) => {
        const node = candidateEl(c, { votes: c.votes });
        box.appendChild(node);
        return node;
      });
      if (!w[role].length) box.innerHTML = '<p class="dept">Санал ирээгүй</p>';
    }
    const tied = [w.tie.prince && 'Ханхүүгийн', w.tie.princess && 'Гүнжийн'].filter(Boolean);
    $('#tie-note').textContent = tied.length ? `${tied.join(', ')} санал тэнцсэн тул дахин санал хураана` : '';
    gsap.set('#tie-note', { autoAlpha: 0 });
    // дэлгэц намхан, тэнхимийн нэр хоёр мөр болсон ч доод ирмэгээс гарахгүй: багтах хүртэл нь жижгэрүүлнэ
    const people = [...document.querySelectorAll('#final .people')];
    const tooTall = () => innerWidth > 760 && $('#final .duo').getBoundingClientRect().bottom > innerHeight * 0.97;
    for (let i = 0; i < 12 && tooTall(); i++) people.forEach((p) => p.style.setProperty('--k', p.style.getPropertyValue('--k') * 0.93));

    const tl = gsap.timeline({ onComplete: () => {
      playing = false;
      // дараагийн алхам: азтан сугалаа (санал тэнцсэн бол эхлээд дахин санал хураана)
      $('#to-lucky').hidden = !adminKey || !hasGuests || tied.length > 0;
    } });

    if (dramatic && !reduce) {
      // хөшиг хаагдаж, хилэн дээр 3-2-1 гараад, хөшиг нээгдэхэд ялагчид тайзан дээр байна
      tl.add(ShineCurtains.close(1.4), 0)
        .to('#wait', { autoAlpha: 0, duration: 0.6 }, 0.8)
        .call(() => ShineLucky.leave(), null, 0.8);
      for (const n of fromTimer ? [] : ['3', '2', '1']) {
        tl.call(() => { $('#countdown').textContent = n; })
          .set('#countdown', { autoAlpha: 1 })
          .fromTo('#countdown', { scale: 1.6, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.35, ease: 'power2.out' })
          .to('#countdown', { opacity: 0, scale: 0.7, duration: 0.45, delay: 0.25 });
      }
      tl.set('#countdown', { autoAlpha: 0 })
        .set('#final', { autoAlpha: 1 })
        .add(ShineCurtains.open(2.4))
        .from('#final h2', { opacity: 0, y: -20, duration: 0.6 }, '-=1.4');
    } else {
      ShineLucky.leave();
      tl.to('#wait', { autoAlpha: 0, duration: 0.6 })
        .set('#final', { autoAlpha: 1 })
        .from('#final h2', { opacity: 0, y: -20, duration: 0.6 });
    }
    // хөшиг нээгдэх үеэс арын салют тасралтгүй буудна
    tl.call(() => fireworks.start(), null, '<');

    const d = reduce ? 0.01 : 1;
    ['prince', 'princess'].forEach((role, idx) => {
      const head = `[data-side="${role}"] h3`;
      tl.set(head, { visibility: 'visible' })
        .from(head, { opacity: 0, y: 20, duration: 0.5 * d }, idx ? '+=1.4' : '+=0.2')
        .fromTo(sides[role], { autoAlpha: 0, scale: 0.6 }, { autoAlpha: 1, scale: 1, duration: 0.8 * d, ease: 'back.out(1.6)', stagger: 0.2 })
        .call(() => {
          sides[role].forEach((n) => markChosen(n, true));
          const box = document.querySelector(`[data-side="${role}"]`).getBoundingClientRect();
          confetti.burst(box.left + box.width / 2, box.top + box.height * 0.35, 200);
        });
    });
    tl.call(() => confetti.burst(innerWidth / 2, innerHeight * 0.2, 260), null, '+=1.2');
    if (tied.length) tl.fromTo('#tie-note', { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: 0.6 });
  }

  // админ энэ компьютер дээр нэвтэрсэн бол проектороос шууд тоолуур эхлүүлж болно
  let armed = 0; // санамсаргүй нэг даралтаар тоолуур эхлэхгүй (confirm нь бүтэн дэлгэцээс гаргадаг)
  $('#reveal-btn').addEventListener('click', async () => {
    if (Date.now() - armed > 5000) {
      armed = Date.now();
      return ShineScreen.say('Тоолуур эхлүүлэх бол дахин нэг дарна уу');
    }
    armed = 0;
    try {
      await api('/api/admin/countdown', { method: 'POST', headers: { 'x-admin-key': adminKey } });
      poll();
    } catch (err) {
      ShineScreen.say(err.message);
    }
  });

  $('#to-lucky').addEventListener('click', async () => {
    $('#to-lucky').hidden = true;
    try {
      await api('/api/admin/lucky-stage', { method: 'POST', headers: { 'x-admin-key': adminKey }, body: { open: true } });
      poll();
    } catch (err) {
      $('#to-lucky').hidden = false;
      ShineScreen.say(err.message);
    }
  });

  $('#qr-next').addEventListener('click', async () => {
    $('#qr-next').hidden = true;
    try {
      await api('/api/admin/qr-stage', { method: 'POST', headers: { 'x-admin-key': adminKey }, body: { open: false } });
      poll();
    } catch (err) {
      $('#qr-next').hidden = false;
      ShineScreen.say(err.message);
    }
  });

  gsap.set('#final', { autoAlpha: 0 });
  // секунд тутам: админ товч дармагц дэлгэц хариулна. Сул сүлжээнд хүсэлтүүд давхарлахгүй.
  (async function loop() {
    await poll();
    setTimeout(loop, 1000);
  })();
})();
