// Проекторын бэлтгэл (/reveal, зөвхөн админаар нэвтэрсэн браузерт): баяр эхлэхээс өмнө бичлэг татагдсан эсэхийг
// харуулж, дууг нээж, бүтэн дэлгэц болгоно. Дараа нь төлөвөө 5 секунд тутам админы хуудсанд мэдээлнэ.
(function () {
  const { api } = Shine;
  const $ = (s) => document.querySelector(s);
  const adminKey = localStorage.getItem('shine2027-admin');
  const box = $('#setup');
  const LABEL = { 1: 'Нээлтийн бичлэг', 2: 'Тоололтын бичлэг' };
  const active = () => !!(navigator.userActivation && navigator.userActivation.hasBeenActive);

  // ---------- дэлгэц унтрахгүй ----------
  let lock = null;
  async function stayAwake() {
    if (!navigator.wakeLock || document.visibilityState !== 'visible' || (lock && !lock.released)) return;
    lock = await navigator.wakeLock.request('screen').catch(() => null);
  }
  document.addEventListener('visibilitychange', stayAwake);

  async function fullScreen() {
    // keyboardLock — Firefox-д, доорх keyboard.lock — Chrome-д
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen({ keyboardLock: 'browser' }).catch(() => {});
    // Esc бүтэн дэлгэцээс гаргахын оронд бичлэгийг зогсооно (гарах бол Esc-ийг удаан дарна)
    if (navigator.keyboard && navigator.keyboard.lock) navigator.keyboard.lock(['Escape']).catch(() => {});
  }

  // ---------- бэлтгэлийн цонх ----------
  function render() {
    if (box.hidden) return;
    for (const n of [1, 2]) {
      const r = ShineFilm.ready[n];
      const li = $(`#setup-film-${n}`);
      li.className = r === 1 ? 'ok' : r < 0 ? 'bad' : '';
      li.textContent = `${LABEL[n]} — ${r === 1 ? 'бэлэн' : r < 0 ? 'сайт дээр файл алга' : `татаж байна ${Math.round(r * 100)}%`}`;
    }
  }
  function dismiss() { box.hidden = true; }

  let sound = null;
  $('#setup-sound').addEventListener('click', () => {
    sound ||= new (window.AudioContext || window.webkitAudioContext)();
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => { // До мажор — хонхны дуу
      const at = sound.currentTime + 0.05 + i * 0.22;
      const osc = sound.createOscillator();
      const vol = sound.createGain();
      osc.frequency.value = f;
      vol.gain.setValueAtTime(0, at);
      vol.gain.linearRampToValueAtTime(0.35, at + 0.02);
      vol.gain.exponentialRampToValueAtTime(0.001, at + 1.4);
      osc.connect(vol).connect(sound.destination);
      osc.start(at);
      osc.stop(at + 1.5);
    });
    $('#setup-sound').textContent = 'Дуу дахин шалгах';
  });
  $('#setup-go').addEventListener('click', () => {
    fullScreen();
    stayAwake();
    dismiss();
  });
  addEventListener('pointerdown', stayAwake);
  addEventListener('keydown', (e) => {
    if (e.target.closest('input, textarea') || e.ctrlKey || e.altKey || e.metaKey) return;
    if ((e.code === 'KeyF') && adminKey) { fullScreen(); dismiss(); }
  });

  // ---------- мэдээлэх ----------
  let id = sessionStorage.getItem('shine2027-screen'); // дахин ачаалахад нэг л дэлгэц хэвээр
  if (!id) {
    id = Math.random().toString(36).slice(2, 12).padEnd(10, '0');
    sessionStorage.setItem('shine2027-screen', id);
  }
  async function report() {
    await api('/api/admin/screen', {
      method: 'POST', headers: { 'x-admin-key': adminKey },
      body: {
        id, films: ShineFilm.ready, sound: active(),
        full: !!document.fullscreenElement || (innerHeight >= screen.height - 2 && innerWidth >= screen.width - 2),
        playing: ShineFilm.report,
      },
    }).catch(() => {});
    setTimeout(report, 5000);
  }

  // Сервертэй 8 секундээс удаан холбогдоогүй бол буланд жижиг улаан цэг (үзэгчдэд анзаарагдахгүй)
  let heard = Date.now();
  setInterval(() => { $('#net-dot').hidden = !adminKey || Date.now() - heard < 8000; if (ShineFilm.playing) dismiss(); render(); }, 1000);

  // Алдааг alert-ээр бус буланд харуулна (alert бүтэн дэлгэцээс гаргадаг)
  let sayTimer;
  function say(text) {
    $('#screen-msg').textContent = text;
    $('#screen-msg').hidden = false;
    clearTimeout(sayTimer);
    sayTimer = setTimeout(() => { $('#screen-msg').hidden = true; }, 6000);
  }

  if (adminKey) {
    box.hidden = active();
    render();
    report();
  } else { // админы хуудсанд нэвтэрмэгц энэ хуудас өөрөө холбогдоно, F5 дарах шаардлагагүй
    addEventListener('storage', (e) => { if (e.key === 'shine2027-admin' && e.newValue) location.reload(); });
  }

  window.ShineScreen = { dismiss, say, online() { heard = Date.now(); } };
})();
