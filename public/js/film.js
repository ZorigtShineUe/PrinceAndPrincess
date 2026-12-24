// Проекторын бичлэг (/reveal): нээлтийн бичлэг, 10-аас 1 хүртэл тоолох бичлэг — тайзан дээгүүр бүтэн дэлгэцээр.
// Админы хуудаснаас, эсвэл проектор дээр 1, 2 товчоор эхэлж, Esc эсвэл 0-оор зогсоно. Дуусахад тайз руугаа буцна.
// Бичлэгүүд сайтад байдаг: public/video/film-1.mp4, film-2.mp4 (git-д ордоггүй). Админаар нэвтэрсэн проектор
// хуудас нээгдмэгц хоёуланг нь бүтнээр нь татаж, энэ компьютерт хадгална — тоглох үед интернэт шаардлагагүй.
(function () {
  const { api } = Shine;
  const $ = (s) => document.querySelector(s);
  const adminKey = localStorage.getItem('shine2027-admin');
  const box = $('#film');
  const video = $('#film-video');
  const ask = $('#film-ask');
  const url = (part) => `/video/film-${part}.mp4`;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  // ---------- урьдчилж татах ----------
  const saved = {}; // бэлэн файлууд: { 1: 'blob:…' } (татсан эсвэл гараар сонгосон)
  const ready = { 1: 0, 2: 0 }; // 0…1 татагдсан хэсэг, −1 сайт дээр файл алга
  const CHUNK = 4 * 1024 * 1024;
  const cacheOpen = async () => (window.caches ? caches.open('shine-films') : null); // http://192.168… дээр caches байхгүй

  // Нэг хэсгийг татна. Сул сүлжээнд тасарвал зөвхөн энэ хэсгээ дахин оролдоно.
  async function piece(part, from, to) {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), 90000);
    try {
      const res = await fetch(url(part), { headers: { Range: `bytes=${from}-${to}` }, cache: 'no-store', signal: stop.signal });
      if (res.status === 404) return { missing: true };
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const total = Number((/\/(\d+)$/.exec(res.headers.get('Content-Range') || '') || [])[1]) || 0;
      return { blob: await res.blob(), total, tag: res.headers.get('ETag') || '', whole: res.status === 200 };
    } finally {
      clearTimeout(timer);
    }
  }

  // Файл бүтэн, энэ браузер тоглуулж чаддагийг шалгана. Ар талд нээгдсэн цонхонд Chrome бичлэг ачаалдаггүй тул
  // шалгахгүй (хэмжээ нь аль хэдийн таарсан; тоглохдоо алдвал сайтаас шууд тоглоно) — эс бөгөөс дахин дахин татна.
  function playable(src) {
    if (document.hidden) return Promise.resolve(true);
    return new Promise((resolve) => {
      const v = document.createElement('video');
      const done = (ok) => { clearTimeout(timer); v.removeAttribute('src'); v.load(); resolve(ok); };
      const timer = setTimeout(() => done(document.hidden), 20000);
      v.preload = 'auto';
      v.muted = true;
      v.addEventListener('canplay', () => done(true), { once: true });
      v.addEventListener('error', () => done(false), { once: true });
      v.src = src;
    });
  }

  async function keep(part, blob) {
    const src = URL.createObjectURL(blob);
    if (!(await playable(src))) { URL.revokeObjectURL(src); return false; }
    saved[part] = src;
    ready[part] = 1;
    return true;
  }

  // Өмнө татсан хуулбарыг энэ компьютерээс гаргана — интернэтгүй байсан ч тоглоно
  const tags = {};
  async function restore(part) {
    try {
      const cache = await cacheOpen();
      const old = cache && await cache.match(url(part));
      if (old && await keep(part, await old.blob())) tags[part] = old.headers.get('X-Tag');
    } catch { /* дахин татна */ }
  }

  async function download(part) {
    const cache = await cacheOpen().catch(() => null);
    for (;;) {
      try {
        const head = await piece(part, 0, 0);
        if (head.missing) { if (!saved[part]) ready[part] = -1; return; }
        if (saved[part] && tags[part] === `${head.tag}/${head.total}`) return; // хуулбар нь сайтынхтай ижил
        const parts = [];
        let size = 0;
        if (head.whole) { parts.push(head.blob); size = head.blob.size; }
        while (!head.whole && size < head.total) {
          let p;
          try {
            p = await piece(part, size, Math.min(size + CHUNK, head.total) - 1);
          } catch { await wait(2000); continue; }
          if (p.missing || p.tag !== head.tag || p.whole) throw new Error('файл солигдсон');
          parts.push(p.blob);
          size += p.blob.size;
          if (!saved[part]) ready[part] = Math.min(0.99, size / head.total);
        }
        const blob = new Blob(parts, { type: 'video/mp4' });
        if (!(await keep(part, blob))) throw new Error('файл гэмтсэн');
        if (cache) {
          await cache.put(url(part), new Response(blob, { headers: { 'Content-Type': 'video/mp4', 'X-Tag': `${head.tag}/${size}` } }))
            .catch(() => {}); // дискэнд зай хүрэхгүй бол энэ удаад санах ойгоос тоглоно
        }
        return;
      } catch {
        await wait(4000);
      }
    }
  }

  const restored = adminKey ? Promise.all([restore(1), restore(2)]) : Promise.resolve();
  async function prepare() {
    await restored;
    // Firefox үүнийг проекторын дэлгэц дээр цонхоор асуудаг тул тэнд алгасна (хуулбар асуухгүйгээр ч хадгалагдана)
    if (!/firefox/i.test(navigator.userAgent) && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    await download(1);
    await download(2);
  }

  // ---------- тоглуулах ----------
  let current; // серверийн мэдэж буй тоглолтын id; undefined — хараахан асуугаагүй
  let part = 0; // дэлгэц дээрх бичлэг, 0 — алга
  let since = 0; // дундаас нь үргэлжлүүлэх бол бичлэг эхэлсэн мөч
  let local = 0; // энэ компьютерээс эхлүүлсэн, сервер хараахан батлаагүй бичлэг
  let doneId = null; // дууссаныг нь серверт мэдэгдэх ёстой тоглолт
  let sending = 0;
  let settled = 0; // сүүлийн үйлдэл серверт хүрсэн мөч: түүнээс өмнө асуусан хариу хуучирсан

  function show(text, { file = false } = {}) {
    $('#film-ask-text').textContent = text;
    $('#film-play').hidden = file;
    $('#film-pick').hidden = !file;
    ask.classList.toggle('over', !file); // дууны асуулт бичлэгийг халхлахгүй
    ask.hidden = false;
  }

  async function load() {
    ask.hidden = true;
    const n = part;
    if (!saved[n]) await Promise.race([restored, wait(3000)]); // хуудас дөнгөж нээгдсэн бол хадгалсан хуулбарыг хүлээнэ
    if (part === n) video.src = saved[n] || url(n);
  }

  async function play() {
    ask.hidden = true;
    video.muted = false;
    try {
      await video.play();
    } catch (err) {
      if (err.name !== 'NotAllowedError') return;
      // хуудсан дээр нэг ч удаа дараагүй бол браузер дууг хаадаг: хар дэлгэцийн оронд дуугүй тоглуулна
      video.muted = true;
      video.play().catch(() => {});
      show('Дуу хаалттай байна — дэлгэц дээр дарна уу');
    }
  }

  function open(film, late) {
    part = film.part;
    since = late ? Date.now() - late * 1000 : 0;
    gsap.killTweensOf([box, video]);
    video.volume = 1;
    box.hidden = false;
    // бичлэг тайзыг бүрэн халхалмагц цас, мод, хөшгийг зурахаа болино — бичлэг гацахгүй
    gsap.fromTo(box, { opacity: 0 }, { opacity: 1, duration: 0.5, onComplete: () => document.body.classList.add('filming') });
    load();
  }

  function close() {
    if (!part) return;
    part = 0;
    ask.hidden = true;
    document.body.classList.remove('filming');
    gsap.killTweensOf([box, video]);
    gsap.to(video, { volume: 0, duration: 0.7 });
    gsap.to(box, {
      opacity: 0, duration: 0.8,
      onComplete: () => {
        video.pause();
        video.removeAttribute('src');
        video.load();
        box.hidden = true;
      },
    });
  }

  function finish() {
    close();
    doneId = current || null;
    if (doneId) send({ part: 0, id: doneId });
  }

  video.addEventListener('loadedmetadata', () => {
    const at = since ? (Date.now() - since) / 1000 : 0;
    if (at >= video.duration) return finish(); // хуудсыг дахин ачаалтал бичлэг аль хэдийн дууссан
    if (at) video.currentTime = at;
    since = 0;
    play();
  });
  video.addEventListener('error', () => {
    if (!part || !video.getAttribute('src')) return;
    if (saved[part]) { // хадгалсан хуулбар гэмтвэл сайтаас шууд, зогссон газраас нь
      since = video.currentTime ? Date.now() - video.currentTime * 1000 : 0;
      delete saved[part];
      return load();
    }
    show(`Бичлэгийн ${part}-р хэсэг ачаалагдсангүй. Энэ компьютерээс файлаа сонгоно уу.`, { file: true });
  });
  video.addEventListener('ended', finish);
  // дууг зөвшөөрөөгүй үед дэлгэцийн хаана ч дарсан болно
  box.addEventListener('click', () => { if (!ask.hidden && !$('#film-play').hidden) play(); });
  $('#film-file').addEventListener('change', (e) => {
    if (!e.target.files[0]) return;
    saved[part] = URL.createObjectURL(e.target.files[0]);
    ready[part] = 1;
    load();
  });

  let queue = Promise.resolve();
  function send(body) {
    if (!adminKey) return Promise.resolve(null);
    sending += 1;
    queue = queue.then(() => api('/api/admin/film', { method: 'POST', headers: { 'x-admin-key': adminKey }, body }))
      .then((o) => { current = o.film ? o.film.id : null; return o; }, () => null) // болоогүй бол дараагийн асуултаар тодорно
      .finally(() => { sending -= 1; settled = Date.now(); });
    return queue;
  }

  // Товчоор эхлүүлэхэд сервер хүлээхгүй шууд тоглоно: интернэт тасарсан ч бичлэг гарна
  async function start(n) {
    local = n;
    open({ part: n }, 0);
    await send({ part: n });
    local = 0;
    if (!part && current) finishLater();
  }
  const finishLater = () => { doneId = current; send({ part: 0, id: doneId }); };
  function stop() {
    close();
    doneId = current || doneId;
    send({ part: 0 });
  }

  // Серверийн төлөвтэй тааруулна. Дундуур нь дахин ачаалсан бол бичлэг яваа газраасаа үргэлжилнэ.
  function sync(film, now, asked = Date.now()) {
    if (sending || local || asked < settled) return; // өөрийн үйлдлийн хариуг хүлээж байна
    const first = current === undefined;
    const id = film ? film.id : null;
    if (id && id === doneId) { send({ part: 0, id }); return; } // дууссаныг сервер мэдээгүй үлджээ
    if (id === (current ?? null)) { current = id; return; }
    current = id;
    if (!film) return close();
    const elapsed = (now - Date.parse(film.at)) / 1000;
    open(film, first && elapsed > 5 ? elapsed : 0);
  }

  addEventListener('keydown', (e) => {
    if (!adminKey || e.repeat || e.ctrlKey || e.altKey || e.metaKey || e.target.closest('input, textarea')) return;
    // Монгол гар дээр эдгээр товч №, -, ? бичдэг тул тоог товчны байрлалаар нь танина
    const key = /^Digit[012]$/.test(e.code) ? e.code[5] : e.key;
    if ((key === 'Escape' || key === '0') && part) stop();
    else if ((key === '1' || key === '2') && !part) start(Number(key));
    else if (part && !ask.hidden && !$('#film-play').hidden) play(); // дуу хаалттай үед аль ч товч дууг нээнэ
  });

  if (adminKey) prepare();

  window.ShineFilm = {
    sync,
    ready,
    get playing() { return part > 0; },
    get report() {
      return part ? { part, t: video.currentTime || 0, d: Number.isFinite(video.duration) ? video.duration : 0, muted: video.muted } : null;
    },
  };
})();
