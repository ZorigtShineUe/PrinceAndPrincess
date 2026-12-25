// Тодруулах дэлгэцийн (reveal.html) сүүлийн хэсэг — ханхүү, гүнж тодорсны дараах
// азтан сугалаа: театрын тайз шиг сугалааны машин (slot machine), хоёр талд нь гацуур мод, бөмбөрчин.
// Бариул татагдахад нэрсийн хүрдэвч эргэж, азтан дээр зогсоно. Азтаныг сервер сонгосон байх ба
// машин зөвхөн түүнийг харуулна. Азтан утсаа холбосон бол яг тэр мөчид утсанд нь алтан тасалбар
// гарна. reveal.js ShineLucky.enter/leave-ээр удирдана.
(function () {
  const { api } = Shine;
  const $ = (s) => document.querySelector(s);
  const NS = 'http://www.w3.org/2000/svg';
  const adminKey = localStorage.getItem('shine2027-admin');
  const CRIMSON = '#b51f36', IVORY = '#f7ecd8', GOLD = '#e2b955';

  // цас, хөшиг, confetti, салютыг тодруулах дэлгэц (reveal.js) эзэмшинэ — init-ээр дамжуулна
  let confetti = null;
  let fireworks = null;
  const reduce = ShineFx.reduceMotion;

  const el = (tag, attrs) => {
    const node = document.createElementNS(NS, tag);
    for (const k in attrs) node.setAttribute(k, attrs[k]);
    return node;
  };
  const polar = (deg, r) => {
    const a = (deg - 90) * Math.PI / 180; // 0° = дээд тал, цагийн зүүний дагуу
    return [Math.cos(a) * r, Math.sin(a) * r];
  };

  // ---------- машины хоёр талын зураг: хавтгай геометр хэлбэр, налуу өнгө, ширхэгтэй бүтэц ----------
  // Ширхэгтэй бүтэц (grain): дүрсийн дээр жижиг бараан цэгүүд нэмнэ
  const grain = (id) => `<filter id="${id}" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="1.2" numOctaves="2" seed="7" result="n"/>
      <feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.1 0.6" result="dots"/>
      <feComposite in="dots" in2="SourceAlpha" operator="in" result="speck"/>
      <feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="speck"/></feMerge>
    </filter>`;
  const star = (cx, cy, r) => {
    const pts = [];
    for (let i = 0; i < 10; i++) pts.push(polar(i * 36, i % 2 ? r * 0.45 : r).map((v, j) => (v + (j ? cy : cx)).toFixed(2)).join(','));
    return pts.join(' ');
  };

  // Бөмбөрчин Щелкунчик (160×360) — өндөр улаан малгай, хар сахал, бөмбөр барьсан
  function drummer() {
    const K = '#1a1416', SKIN = 'url(#nc-skin)', RED = 'url(#nc-red)', GOLDF = 'url(#nc-gold)', TEAL = 'url(#nc-teal)', CREAM = '#f3e2b8';
    const frogs = [184, 198, 212, 226].map((y) => `<path d="M63 ${y}h34" stroke="${GOLDF}" stroke-width="2.4" stroke-linecap="round"/>
      <circle cx="63" cy="${y}" r="2.4" fill="${GOLD}"/><circle cx="97" cy="${y}" r="2.4" fill="${GOLD}"/>`).join('');
    const fringe = (x0) => [0, 4, 8, 12, 16, 20].map((d) => `<path d="M${x0 + d} 174v9" stroke="${GOLD}" stroke-width="2.2" stroke-linecap="round"/>`).join('');
    const zig = [];
    for (let x = 44, i = 0; x <= 116; x += 9, i++) zig.push(`${x},${i % 2 ? 296 : 254}`);
    const hair = 'M62 120l-16 2 9 5-14 5 12 3-11 8 13 0-6 9 14-6 4 4z';
    return `<svg viewBox="0 0 160 360">
      <defs>
        <linearGradient id="nc-red" x1="0" x2="1"><stop offset="0" stop-color="#cc2e40"/><stop offset="1" stop-color="#8a1222"/></linearGradient>
        <linearGradient id="nc-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f8e19b"/><stop offset=".55" stop-color="#d9ab4c"/><stop offset="1" stop-color="#a87a2a"/></linearGradient>
        <linearGradient id="nc-teal" x1="0" x2="1"><stop offset="0" stop-color="#1f6b70"/><stop offset="1" stop-color="#0c3236"/></linearGradient>
        <linearGradient id="nc-skin" x1="0" x2="1"><stop offset="0" stop-color="#fbe2c9"/><stop offset="1" stop-color="#ecbd99"/></linearGradient>
        ${grain('nc-grain')}
      </defs>
      <ellipse cx="80" cy="351" rx="54" ry="7" fill="#000" opacity=".35"/>
      <g filter="url(#nc-grain)">
        <path d="M50 246h15l-2 86-16-4z" fill="${RED}"/><path d="M95 246h15l3 82-16 4z" fill="#7a0f1d"/>
        <rect x="63" y="300" width="14" height="42" fill="${TEAL}"/><rect x="83" y="300" width="14" height="42" fill="${TEAL}"/>
        <path d="M65 308l10 6-10 6 10 6-10 6M85 308l10 6-10 6 10 6-10 6" stroke="${GOLD}" stroke-width="1.6" fill="none"/>
        <rect x="63" y="300" width="14" height="4" fill="${GOLD}"/><rect x="83" y="300" width="14" height="4" fill="${GOLD}"/>
        <rect x="56" y="338" width="22" height="10" rx="5" fill="${K}"/><rect x="82" y="338" width="22" height="10" rx="5" fill="${K}"/>
        <path d="M52 168h56l4 94H48z" fill="${RED}"/>
        <rect x="74" y="166" width="12" height="90" fill="${K}"/>
        ${frogs}
        <rect x="66" y="159" width="28" height="10" rx="2" fill="${GOLDF}"/>
        <path d="${hair}" fill="${K}"/><path d="${hair}" fill="${K}" transform="translate(160 0) scale(-1 1)"/>
        <rect x="58" y="116" width="44" height="44" rx="6" fill="${SKIN}"/>
        <path d="M65 132q4.5-4.5 9 0M86 132q4.5-4.5 9 0" stroke="${K}" stroke-width="2" fill="none" stroke-linecap="round"/>
        <circle cx="64" cy="142" r="5.5" fill="#ef8a7d" opacity=".75"/><circle cx="96" cy="142" r="5.5" fill="#ef8a7d" opacity=".75"/>
        <ellipse cx="80" cy="139" rx="3.6" ry="4.2" fill="#e7a283"/>
        <g class="jaw">
          <rect x="66" y="149" width="28" height="12" rx="4" fill="${SKIN}"/>
          <rect x="72" y="150" width="16" height="3" rx="1.5" fill="#5a1018"/>
          <path d="M70 158h20l-4 10h-12z" fill="${K}"/>
        </g>
        <path d="M80 145c-6-5-14-5-20 0c-4 3-8 2-10-2c0 6 6 10 13 8c6-1 11-3 17-4c6 1 11 3 17 4c7 2 13-2 13-8c-2 4-6 5-10 2c-6-5-14-5-20 0z" fill="${K}"/>
        <path d="M56 116l-4-72q28-8 56 0l-4 72z" fill="${RED}"/>
        <ellipse cx="80" cy="43" rx="28" ry="6" fill="${GOLDF}"/><ellipse cx="80" cy="42" rx="23" ry="3.6" fill="#6e0d19"/>
        <rect x="78" y="31" width="4" height="9" fill="${GOLD}"/><circle cx="80" cy="30" r="5.5" fill="${GOLDF}"/>
        <path d="M66 54l4 7-4 7-4-7zM80 51l5 9-5 9-5-9zM94 54l4 7-4 7-4-7z" fill="${GOLDF}"/>
        <circle cx="80" cy="91" r="13" fill="${GOLDF}"/><circle cx="80" cy="91" r="10" fill="${TEAL}"/>
        <polygon points="${star(80, 91, 7)}" fill="${GOLD}"/>
        <rect x="54" y="106" width="52" height="10" rx="2" fill="${CREAM}"/><rect x="54" y="106" width="52" height="2.5" fill="${GOLD}"/>
        <ellipse cx="51" cy="170" rx="13" ry="6" fill="${GOLDF}"/>${fringe(41)}
        <ellipse cx="109" cy="170" rx="13" ry="6" fill="${GOLDF}"/>${fringe(99)}
        <rect x="44" y="246" width="72" height="58" fill="${TEAL}"/>
        <polyline points="${zig.join(' ')}" fill="none" stroke="${GOLD}" stroke-width="1.6"/>
        <rect x="42" y="296" width="76" height="9" rx="3" fill="${GOLDF}"/>
        <rect x="42" y="243" width="76" height="9" rx="3" fill="${GOLDF}"/>
        <ellipse cx="80" cy="243" rx="37" ry="6.5" fill="${CREAM}" stroke="${GOLD}" stroke-width="1.5"/>
        <g class="arm-l">
          <rect x="40" y="172" width="14" height="54" rx="7" fill="${RED}"/><rect x="40" y="218" width="14" height="6" fill="${GOLDF}"/>
          <g class="stick-l"><path d="M47 230L69 243" stroke="${CREAM}" stroke-width="3" stroke-linecap="round"/><circle cx="71" cy="245" r="4.5" fill="${TEAL}"/></g>
          <circle cx="47" cy="230" r="7" fill="${SKIN}"/>
        </g>
        <g class="arm-r">
          <rect x="106" y="172" width="14" height="54" rx="7" fill="${RED}"/><rect x="106" y="218" width="14" height="6" fill="${GOLDF}"/>
          <g class="stick-r"><path d="M113 230L91 243" stroke="${CREAM}" stroke-width="3" stroke-linecap="round"/><circle cx="89" cy="245" r="4.5" fill="${TEAL}"/></g>
          <circle cx="113" cy="230" r="7" fill="${SKIN}"/>
        </g>
      </g>
    </svg>`;
  }

  // Гацуур мод, доор нь боодолтой бэлэг (220×360) — бөмбөрчинтэй ижил хэв маяг
  function xmasTree() {
    const tiers = [[150, 282, 92], [104, 226, 74], [62, 170, 56], [26, 118, 38]];
    const tierSvg = tiers.map(([a, b, w]) => `<polygon points="110,${a} ${110 - w},${b} 110,${b + 7}" fill="url(#xt-dark)"/>
      <polygon points="110,${a} ${110 + w},${b} 110,${b + 7}" fill="url(#xt-light)"/>`).join('');
    const garland = tiers.map(([, b, w]) => `<path d="M${110 - w * 0.78} ${b - 16}Q110 ${b + 4} ${110 + w * 0.7} ${b - 30}" fill="none"
      stroke="${GOLD}" stroke-width="2.6" stroke-dasharray="0 6.5" stroke-linecap="round"/>`).join('');
    const balls = [
      [86, 100, 5, CRIMSON], [128, 92, 4.5, GOLD], [100, 146, 5.5, IVORY], [140, 154, 6, CRIMSON], [70, 160, 5, GOLD],
      [118, 196, 6, GOLD], [62, 210, 6, CRIMSON], [152, 212, 5.5, IVORY], [92, 258, 6.5, CRIMSON], [44, 268, 6, IVORY],
      [176, 270, 6.5, GOLD], [134, 252, 5, CRIMSON], [104, 60, 4, GOLD],
    ].map(([x, y, r, c]) => `<g class="bauble"><circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>
      <circle cx="${x - r * 0.35}" cy="${y - r * 0.35}" r="${r * 0.3}" fill="#fff" opacity=".55"/></g>`).join('');
    return `<svg viewBox="0 0 220 360">
      <defs>
        <linearGradient id="xt-dark" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a5c50"/><stop offset="1" stop-color="#0b302b"/></linearGradient>
        <linearGradient id="xt-light" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2f8a68"/><stop offset="1" stop-color="#1a5c47"/></linearGradient>
        <linearGradient id="xt-red" x1="0" x2="1"><stop offset="0" stop-color="#cc2e40"/><stop offset="1" stop-color="#8a1222"/></linearGradient>
        <linearGradient id="xt-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f8e19b"/><stop offset=".55" stop-color="#d9ab4c"/><stop offset="1" stop-color="#a87a2a"/></linearGradient>
        <radialGradient id="xt-halo"><stop offset="0" stop-color="${GOLD}" stop-opacity=".55"/><stop offset="1" stop-color="${GOLD}" stop-opacity="0"/></radialGradient>
        ${grain('xt-grain')}
      </defs>
      <ellipse cx="110" cy="351" rx="96" ry="8" fill="#000" opacity=".35"/>
      <circle class="halo" cx="110" cy="24" r="34" fill="url(#xt-halo)"/>
      <g filter="url(#xt-grain)">
        <rect x="100" y="272" width="20" height="40" fill="#4a2a1a"/>
        ${tierSvg}
        ${garland}
        ${balls}
        <polygon class="topstar" points="${star(110, 24, 17)}" fill="url(#xt-gold)"/>
        <g class="gift">
          <rect x="66" y="288" width="88" height="58" fill="url(#xt-red)"/>
          <rect x="104" y="288" width="12" height="58" fill="url(#xt-gold)"/>
          <rect x="66" y="288" width="88" height="5" fill="#000" opacity=".2"/>
          <g class="lid">
            <rect x="60" y="275" width="100" height="16" rx="2" fill="#a11a2c"/>
            <rect x="104" y="275" width="12" height="16" fill="url(#xt-gold)"/>
            <path d="M110 275C94 254 76 266 88 275zM110 275C126 254 144 266 132 275z" fill="url(#xt-gold)"/>
            <path d="M106 275l-8 16h5zM114 275l8 16h-5z" fill="#c79436"/>
            <circle cx="110" cy="274" r="5.5" fill="#c79436"/>
          </g>
        </g>
      </g>
    </svg>`;
  }

  $('.figure.tree').innerHTML = xmasTree();
  $('.figure.soldier').innerHTML = drummer();
  const soldier = $('.figure.soldier svg');
  const tree = $('.figure.tree svg');
  const jaws = soldier.querySelector('.jaw');
  const stickL = soldier.querySelector('.stick-l');
  const stickR = soldier.querySelector('.stick-r');
  const lid = tree.querySelector('.lid');
  gsap.set(stickL, { svgOrigin: '47 230' });
  gsap.set(stickR, { svgOrigin: '113 230' });
  gsap.set(lid, { svgOrigin: '110 291' });
  gsap.set(tree.querySelector('.halo'), { svgOrigin: '110 24' });
  // гацуурын чимэглэл аажуу анивчина, оддын туяа амьсгална
  if (!reduce) {
    gsap.to(tree.querySelectorAll('.bauble'), { opacity: 0.7, duration: 0.9, yoyo: true, repeat: -1, ease: 'sine.inOut', stagger: { each: 0.35, from: 'random' } });
    gsap.to(tree.querySelector('.halo'), { scale: 1.25, opacity: 0.6, duration: 1.6, yoyo: true, repeat: -1, ease: 'sine.inOut' });
  }

  // ---------- машины гэрэл ----------
  // Гэрлүүд дээд нуман чимэглэл, цонхны хүрээг дагаж жигд зайтай байрлана
  const bulbs = [];
  function placeBulbs(path, count, closed) {
    const len = path.getTotalLength();
    for (let i = 0; i < count; i++) {
      const p = path.getPointAtLength((len * i) / (closed ? count : count - 1));
      const b = el('circle', { cx: p.x.toFixed(1), cy: p.y.toFixed(1), r: 3.2, fill: '#fff1c2' });
      $('#bulbs').appendChild(b);
      bulbs.push(b);
    }
  }
  placeBulbs($('#bulb-arch'), 25, false);
  placeBulbs($('#bulb-frame'), 48, true);

  // гэрлүүд ээлжлэн асна: зогсонги үед удаан, эргэх үед хурдан
  let chaseCall = null;
  let chaseOn = 0;
  function chase(interval) {
    if (chaseCall) chaseCall.kill();
    chaseCall = null;
    if (!interval) return;
    const step = () => {
      chaseOn ^= 1;
      bulbs.forEach((b, i) => b.setAttribute('fill-opacity', i % 2 === chaseOn ? 1 : 0.25));
      chaseCall = gsap.delayedCall(interval, step);
    };
    step();
  }

  // ---------- бариул ----------
  // Урдаас харсан бариул: бөмбөлөг доошоо татагдахдаа үзэгч рүү ойртож томорно, тавихад савлаж буцна
  const LEVER_UP = 118, LEVER_DOWN = 322, LEVER_PIVOT = 226;
  const lever = { y: LEVER_UP };
  function drawLever() {
    const near = 1 - Math.min(1, Math.abs(lever.y - LEVER_PIVOT) / (LEVER_PIVOT - LEVER_UP));
    $('#lever-arm').setAttribute('y2', lever.y.toFixed(1));
    $('#lever-ball').setAttribute('transform', `translate(534 ${lever.y.toFixed(1)}) scale(${(1 + near * 0.28).toFixed(3)})`);
  }
  drawLever();
  let leverTl = null;
  function pullLever() {
    if (reduce) return;
    if (leverTl) leverTl.kill();
    leverTl = gsap.timeline({ onUpdate: drawLever })
      .to(lever, { y: LEVER_DOWN, duration: 0.4, ease: 'power2.in' })
      .to(lever, { y: LEVER_UP, duration: 1.3, ease: 'elastic.out(1, 0.45)' }, '+=0.12');
  }

  // ---------- хүрдэвч ----------
  // Хүрдэвч бол цилиндр: нүд бүр гадаргуу дээр STEP өнцгөөр байрлана. pos — цонхны голд буй нүдний
  // дугаар (бутархай), өсөхөд нүднүүд дээрээс доош урсана. Хөдөлгөөн бүр цагаас тооцогдох тул
  // кадр алдсан ч серверийн заасан мөчид яг зогсоно.
  const STEP = 0.735;
  // нүднүүдийн ирмэг цилиндр дээр яг залгана: төв ба өндрийг ирмэгүүдийн проекцоос бодно
  const MOVE = Math.cos(STEP / 2) / STEP, FLAT = (2 * Math.sin(STEP / 2)) / STEP;
  const CELLS = 7;
  const CRUISE = 13; // нүд/секунд
  const KICK = -3; // эхлэхдээ бага зэрэг дээшээ ухарна
  const DRIFT = 0.35; // зогсонги үеийн аажуу урсгал
  const OVER = 0.14, SETTLE = 0.35; // зогсохдоо бага зэрэг давж, буцаж тогтоно

  const measure = document.createElement('canvas').getContext('2d');
  // үсгийн хэмжээ: цонхны өндөр ба өргөн хоёуланд нь багтана — урт нэр жижгэрнэ, тасдахгүй
  function fitSize(item) {
    measure.font = "100px 'Yeseva One', 'Times New Roman', serif";
    const ratio = Math.max(0.5, measure.measureText(item.label).width / 100);
    return `min(${item.abbr ? 20 : 24}cqh, ${(92 / ratio).toFixed(2)}cqw)`;
  }

  function makeReel(node, blur) {
    const strip = node.querySelector('.strip');
    const cells = Array.from({ length: CELLS }, () => {
      const c = document.createElement('div');
      c.className = 'cell';
      c.innerHTML = '<span class="who"></span><span class="abbr"></span>';
      strip.appendChild(c);
      return { node: c, who: c.firstChild, abbr: c.lastChild, item: null };
    });
    const r = {
      node, cells, items: [{ key: '', label: '★' }], offset: 0, pos: 0, v: 0, mode: 'still', stop: null, blurred: 0,
      at(i) {
        const n = r.items.length;
        return r.items[(((i + r.offset) % n) + n) % n];
      },
      setItems(items) {
        r.items = items.length ? items : [{ key: '', label: '★' }];
      },
      render() {
        const base = Math.round(r.pos);
        for (let k = -3; k <= 3; k++) {
          const i = base + k;
          const cell = cells[((i % CELLS) + CELLS) % CELLS];
          const ang = (i - r.pos) * STEP;
          const item = r.at(i);
          if (cell.item !== item) {
            cell.item = item;
            cell.who.textContent = item.label;
            cell.who.style.fontSize = fitSize(item);
            cell.abbr.textContent = item.abbr || '';
            // нүд бүхэлдээ тэнхимийнхээ өнгөтэй; тэнхимгүй зочных зааны ясан өнгөтэй хэвээр
            cell.node.style.backgroundColor = item.color || '';
            cell.node.style.color = item.color ? Shine.inkOn(item.color) : '';
          }
          const hidden = Math.abs(ang) > 1.45;
          cell.node.style.visibility = hidden ? 'hidden' : 'inherit';
          // нүдний өндөр = R × STEP тул R нь өндрийн 1/STEP дахин
          if (!hidden) cell.node.style.transform = `translateY(${(-Math.sin(ang) * MOVE * 100).toFixed(2)}%) scaleY(${(Math.cos(ang) * FLAT).toFixed(4)})`;
          cell.node.classList.toggle('mid', k === 0);
        }
        // хурдан эргэхэд босоо чиглэлд бүдгэрнэ
        const blurPx = Math.abs(r.v) < 2.5 ? 0 : Math.round(Math.min(5, Math.abs(r.v) * 0.24) * (innerHeight / 720) * 2) / 2;
        if (blurPx !== r.blurred) {
          r.blurred = blurPx;
          if (blurPx) blur.setAttribute('stdDeviation', `0 ${blurPx}`);
          strip.style.filter = blurPx ? `url(#${blur.parentNode.id})` : 'none';
        }
      },
      // GSAP-ийн үлдээсэн opacity-г арилгахгүй бол алтан мөр дараагийн эргэлтэд асаалттай үлдэнэ
      unlight() {
        node.classList.remove('won');
        const pay = node.querySelector('.pay');
        gsap.killTweensOf(pay);
        gsap.set(pay, { clearProps: 'opacity' });
      },
      idle() {
        r.stop = null;
        r.v = reduce ? 0 : DRIFT;
        r.mode = reduce ? 'still' : 'run';
        r.target = r.v;
        r.unlight();
        r.render();
      },
      start() {
        r.unlight();
        r.stop = null;
        if (reduce) {
          r.saved = r.items;
          r.setItems([{ key: '', label: '…' }]);
          r.mode = 'still';
          r.render();
          return;
        }
        r.v = KICK;
        r.target = CRUISE;
        r.mode = 'run';
      },
      // key-тэй нүдийг цонхны голд endAt мөчид зогсооно; сүүлийн slow секундэд удааширна
      stopAt(items, key, endAt, slow, done) {
        const win = Math.max(0, items.findIndex((x) => x.key === key));
        if (reduce) {
          later(endAt - Date.now(), () => { r.show(items, key); done(); });
          return;
        }
        r.setItems(items);
        const t0 = Date.now();
        const T = Math.max(0.6, (endAt - t0) / 1000 - SETTLE);
        const D = Math.min(slow, T);
        const C = T - D;
        const goal = Math.round(r.pos + CRUISE * (C + D / 3) - OVER);
        // бүдгэрсэн үед дарааллыг шилжүүлж, зогсох нүдийг азтан болгоно — нүдэнд мэдэгдэхгүй
        r.offset = win - goal;
        r.stop = { t0, T, C, D, goal, from: r.pos, V: (goal + OVER - r.pos) / (C + D / 3), done };
        r.mode = 'stop';
      },
      show(items, key) {
        r.setItems(items);
        r.pos = Math.round(r.pos);
        r.offset = Math.max(0, items.findIndex((x) => x.key === key)) - r.pos;
        r.v = 0;
        r.mode = 'still';
        r.render();
      },
      tick(dt) {
        if (r.mode === 'still') return;
        if (r.mode === 'run') {
          r.v += Math.max(-40 * dt, Math.min(40 * dt, r.target - r.v));
          r.pos += r.v * dt;
          return r.render();
        }
        const s = r.stop;
        const t = (Date.now() - s.t0) / 1000;
        const before = r.pos;
        let done = false;
        if (t < s.C) r.pos = s.from + s.V * t;
        else if (t < s.T) r.pos = s.from + s.V * (s.C + (s.D / 3) * (1 - (1 - (t - s.C) / s.D) ** 3));
        else {
          const k = Math.min(1, (t - s.T) / SETTLE);
          r.pos = s.goal + OVER * (0.5 + 0.5 * Math.cos(Math.PI * k));
          done = k === 1;
        }
        r.v = done ? 0 : (r.pos - before) / Math.max(dt, 0.001);
        if (done) {
          r.mode = 'still';
          r.stop = null;
        }
        r.render();
        if (done) s.done();
      },
    };
    return r;
  }

  const reel = makeReel($('#reel-name'), $('#blur-name feGaussianBlur'));
  gsap.ticker.add((time, deltaMs) => {
    if (active) reel.tick(Math.min(deltaMs, 100) / 1000);
  });
  // вэб фонт ачаалагдсаны дараа үсгийн хэмжээг дахин тооцно
  document.fonts.ready.then(() => reel.cells.forEach((c) => {
    if (c.item) c.who.style.fontSize = fitSize(c.item);
  }));

  // Хүрдэвч дээр сугалаанд үлдсэн зочдын нэр холимог урсана: өмнөх азтанууд хасагдсан, одоогийн азтан байгаа.
  let everyone = [];
  let loading = false;
  function nameItems(winner) {
    const won = new Set(info ? info.won : []);
    const rows = gsap.utils.shuffle(everyone.filter((g) => !won.has(g.id) || (winner && g.id === winner.guestId)));
    if (winner && !rows.some((g) => g.id === winner.guestId)) rows.push({ ...winner, id: winner.guestId });
    return rows.map((g) => ({ key: g.id, label: g.name, abbr: g.abbr, color: g.color }));
  }
  async function loadNames() {
    if (loading) return;
    loading = true;
    try {
      everyone = await api('/api/guests?lucky');
    } catch { return; } finally { loading = false; }
    if (phase === 'idle') {
      reel.setItems(nameItems());
      reel.render();
    }
  }

  // ---------- бөмбөрчин ба гацуурын хөдөлгөөн ----------
  let march = null;
  const chomp = () => gsap.to(jaws, { y: 5, duration: 0.1, yoyo: true, repeat: 3, ease: 'power1.inOut' });
  if (!reduce) gsap.delayedCall(3, function idleChomp() {
    if (phase === 'idle') chomp();
    gsap.delayedCall(5 + Math.random() * 3, idleChomp);
  });
  // хүрдэвч эргэх зуур бөмбөр дэлдэнэ: хоёр саваа ээлжлэн өргөгдөж бөмбөрийн толгойг цохино,
  // бөмбөрчин өөрөө хөдөлгөөнгүй зогсоно. Саваа доошоо хурдсаж цохино (power2.in), буцахдаа удааширна.
  function startMarch() {
    if (reduce) return;
    if (march) march.kill();
    const hit = (stick, lift) => gsap.fromTo(stick, { rotation: lift }, { rotation: 0, duration: 0.13, yoyo: true, repeat: -1, ease: 'power2.in' });
    march = gsap.timeline()
      .add(hit(stickL, -45), 0)
      .add(hit(stickR, 45), 0.13);
  }
  function stopMarch() {
    if (march) march.kill();
    march = null;
    gsap.to([stickL, stickR], { rotation: 0, duration: 0.2 });
  }
  // азтан тодроход: бөмбөрчин хоёр саваагаа өргөнө, бэлгийн таг дээш үсэрнэ
  function cheer(animate) {
    const t = animate && !reduce ? 0.6 : 0;
    gsap.to(stickL, { rotation: -110, duration: t, ease: 'back.out(2)', overwrite: true });
    gsap.to(stickR, { rotation: 110, duration: t, ease: 'back.out(2)', delay: t ? 0.08 : 0, overwrite: true });
    if (!t) return gsap.set(lid, { y: -12, rotation: -8 });
    gsap.timeline()
      .to(lid, { y: -26, rotation: -14, duration: 0.35, ease: 'power3.out' })
      .to(lid, { y: -12, rotation: -8, duration: 0.5, ease: 'bounce.out' });
  }
  function rest() {
    gsap.to([stickL, stickR], { rotation: 0, duration: 0.5 });
    gsap.to(lid, { y: 0, rotation: 0, duration: 0.5 });
  }

  // зогссон хүрдэвчний голын нүд алтаар гэрэлтэж, бусад нь бүдгэрнэ
  function highlight(amount) {
    reel.node.classList.add('won');
    gsap.fromTo(reel.node.querySelector('.pay'), { opacity: 0 }, { opacity: 1, duration: 0.18, yoyo: true, repeat: 4 });
    const box = reel.node.getBoundingClientRect();
    confetti.burst(box.left + box.width / 2, box.top + box.height / 2, amount);
  }
  function flashBulbs() {
    chase(null);
    gsap.fromTo(bulbs, { attr: { 'fill-opacity': 1 } }, { attr: { 'fill-opacity': 0.2 }, duration: 0.15, yoyo: true, repeat: 7 });
  }

  // ---------- төлвүүд ----------
  let active = false;
  let info = null;
  let seenId = undefined; // эхний асуултаар одоогийн сугалааг «харсан» гэж тэмдэглэнэ
  let seenN = 0;
  let settled = false; // азтаны хөдөлгөөн дууссан — дараагийн сугалаа руу шилжиж болно
  let phase = 'idle'; // 'idle' | 'drawing' | 'result'
  let namesRev = ''; // хүрдэвч дээрх нэрс аль жагсаалтынх вэ
  let timers = [];
  const later = (ms, fn) => timers.push(gsap.delayedCall(Math.max(0, ms) / 1000, fn));
  const clearTimers = () => {
    timers.forEach((t) => t.kill());
    timers = [];
  };
  function stopReel() { // админ эргэлтийн дундуур цуцалбал зогсооно
    reel.stop = null;
    reel.v = 0;
    reel.mode = 'still';
    reel.render();
  }

  function setCounts() {
    if (!info || !active) return; // сугалаанаас гарсны дараа товчнууд буцаж гарахгүй
    $('#lk-count').textContent = phase === 'idle' || !info.current ? info.eligible : info.current.of;
    $('#lk-empty').hidden = !(phase === 'idle' && info.guests === 0);
    const ready = !!adminKey && phase === 'idle';
    $('#lk-draw').hidden = !ready;
    // азтан тодорсны дараа «Дараагийн сугалаа» машиныг буцааж гаргана, бариулыг тусад нь татна
    $('#lk-next').hidden = !(adminKey && phase === 'result' && settled && info.eligible > 0);
    $('#lk-draw').disabled = !info.eligible;
    $('#lever').classList.toggle('ready', ready && info.eligible > 0);
  }

  function showIdle() {
    phase = 'idle';
    clearTimers();
    fireworks.stop();
    stopMarch();
    $('#lk-title').textContent = info && info.winners ? 'Дараагийн азтан' : 'Азтан тодруулах';
    gsap.killTweensOf(['#machine', '.figure', '.reel .strip']);
    gsap.set('.reel .strip', { opacity: 1 });
    gsap.to('#lk-result', { autoAlpha: 0, duration: 0.4 });
    gsap.to(['#machine', '.figure'], { autoAlpha: 1, duration: 0.6 });
    rest();
    idleReel();
    chase(reduce ? null : 0.6);
    setCounts();
  }

  function idleReel() {
    namesRev = info ? info.guestsRev : '';
    reel.setItems(nameItems());
    reel.idle();
    loadNames();
  }

  // end — азтан тодрох мөч, энэ төхөөрөмжийн цагаар (ms)
  function playDraw(draw, end) {
    phase = 'drawing';
    clearTimers();
    fireworks.stop();
    setCounts();
    gsap.killTweensOf(['#machine', '.figure', '.reel .strip']);
    gsap.set('.reel .strip', { opacity: 1 });
    gsap.set('#lk-result', { autoAlpha: 0 });
    gsap.set(['#machine', '.figure'], { autoAlpha: 1 });
    gsap.set([stickL, stickR], { rotation: 0 });
    gsap.set(lid, { y: 0, rotation: 0 });

    $('#lk-title').textContent = 'Азтаныг сугалж байна…';
    chase(reduce ? null : 0.08);
    startMarch();
    chomp();
    // бариул доод цэгтээ хүрэхэд хүрдэвч хөдөлнө; дундаас нь нээсэн дэлгэцэд шууд эргэж байна
    const fromStart = !reduce && end - Date.now() > 6000;
    if (fromStart) pullLever();
    later(fromStart ? 380 : 0, () => reel.start());
    later(fromStart ? 1200 : 0, () => reel.stopAt(nameItems(draw), draw.guestId, end, 4.6, () => land(draw)));
  }

  function land(draw) {
    stopMarch();
    highlight(220);
    flashBulbs();
    // бөмбөрчин саваагаа өргөж, бэлгийн таг үсэрнэ
    cheer(true);
    showResult(draw, true);
  }

  function showResult(draw, fromDraw) {
    phase = 'result';
    settled = false;
    clearTimers();
    setCounts();
    $('#lk-title').textContent = 'Азтан тодорлоо!';
    $('#lk-ticket').innerHTML = Shine.goldTicket({
      ...draw, stub: draw.claimed ? 'Азтаны утсанд очлоо' : 'Тайз дээр гардуулна',
    });
    $('#lk-result-name').innerHTML = Shine.nameHtml(draw);
    $('#lk-result-name').style.setProperty('--len', Math.max(...Shine.nameLines(draw).map((l) => l.length)));
    $('#lk-result-dept').innerHTML = Shine.deptTag(draw);
    $('#lk-result-text').textContent = draw.claimed
      ? 'Утсаа шалгаарай — алтан тасалбар таны утсанд!'
      : 'Тайз руу ирж алтан тасалбараа аваарай!';
    // тасалбар машины нүхнээс гарч ирээд байрандаа нисэж очно
    const slot = $('#ticket-slot').getBoundingClientRect();
    const spot = $('#lk-ticket').getBoundingClientRect();
    const from = fromDraw && !reduce
      ? { x: slot.left + slot.width / 2 - spot.left - spot.width / 2, y: slot.top - spot.top - spot.height / 2, scale: 0.25, rotation: 0, opacity: 0 }
      : { scale: 0.6, rotation: -16, opacity: 0 };
    gsap.set(['#lk-result-name', '#lk-result-dept', '#lk-result-text'], { opacity: 0 });
    timers.push(gsap.timeline({ delay: fromDraw && !reduce ? 1.6 : 0 })
      .set('#lk-result', { autoAlpha: 1 })
      .fromTo('#lk-result .gold-ticket', from, { x: 0, y: 0, scale: 1, rotation: -4, duration: reduce ? 0.3 : 1.2, ease: 'expo.inOut' }, 0)
      .to('#lk-result .gold-ticket', { opacity: 1, duration: 0.25 }, 0)
      .to(['#machine', '.figure'], { autoAlpha: 0.1, duration: 0.6 }, reduce ? 0 : 0.35)
      .to('.reel .strip', { opacity: 0, duration: 0.6 }, '<') // хүрдэн дээрх нэр азтаны нэрийн ард давхардахгүй
      .fromTo('#lk-result-name', { y: 24, opacity: 0 }, { y: 0, opacity: 1, duration: 0.6 }, '-=0.3')
      .fromTo(['#lk-result-dept', '#lk-result-text'], { opacity: 0 }, { opacity: 1, duration: 0.6 }, '-=0.3')
      .call(() => {
        fireworks.start();
        const b = $('#lk-result .gold-ticket').getBoundingClientRect();
        confetti.burst(b.left + b.width / 2, b.top + b.height * 0.3, 240);
        settled = true;
        setCounts();
      }));
  }

  // ---------- сервертэй холбоо ----------
  function apply(next) {
    if (!active) return; // тайзнаас гарсны дараа ирсэн хоцорсон хариу «Бариул татах» товчийг буцааж гаргахгүй
    info = next;
    const cur = info.current;
    const first = seenId === undefined;
    if (cur && cur.id !== seenId) {
      const undone = !first && cur.n < seenN; // админ сүүлийн азтаныг цуцалсан — өмнөх азтаныг дахин гаргахгүй
      seenId = cur.id;
      seenN = cur.n;
      if (undone) return showIdle();
      const end = Shine.deadlineFrom(cur.at, info.now);
      if (end - Date.now() > 2500) return playDraw(cur, end);
      // хөдөлгөөн эхлэхээс өмнө тодорсон, эсвэл дэлгэцийг дахин ачааллав — азтан хэвээр харагдана
      if (first) cheer(false);
      stopReel();
      reel.show(nameItems(cur), cur.guestId);
      return showResult(cur, false);
    }
    if (!cur && seenId) { // админ азтануудыг цэвэрлэв
      seenId = null;
      seenN = 0;
      return showIdle();
    }
    if (first) {
      seenId = null;
      return showIdle();
    }
    // зочдын жагсаалт өөрчлөгдвөл зогсонги үед хүрдэвчийг шинэчилнэ; сүлжээ тасарч нэрс ирээгүй бол дахин татна
    if (phase === 'idle' && namesRev !== info.guestsRev) idleReel();
    else if (!everyone.length && info.guests) loadNames();
    setCounts();
  }

  async function poll() {
    try {
      apply(await api('/api/lucky?screen'));
    } catch { /* дахин оролдоно */ }
  }

  // админ энэ компьютер дээр нэвтэрсэн бол проектороос шууд эргүүлж болно
  async function draw(e) {
    if (!adminKey || phase !== 'idle' || !info || !info.eligible || e.timeStamp < leverFrom) return;
    $('#lk-draw').hidden = true;
    try {
      apply(await api('/api/admin/lucky-draw', { method: 'POST', headers: { 'x-admin-key': adminKey } }));
    } catch (err) {
      setCounts();
      ShineScreen.say(err.message);
    }
  }

  // ---------- тодруулах дэлгэцтэй холбох ----------
  let pollTimer = null;
  // «Дараагийн сугалаа»-г хоёр товшиход дараагийн азтан шууд сугалагдахгүй: бариул 1 секундын дараа ажиллана.
  // Товшсон мөчөөр нь (timeStamp) шүүнэ — компьютер удааширч хоцорч боловсруулсан ч тооцогдохгүй
  let leverFrom = 0;

  function next() {
    leverFrom = Infinity;
    setTimeout(() => { leverFrom = performance.now(); }, 1000);
    $('#lk-next').blur(); // дараагийн Space товчийг биш бариулыг татна
    showIdle();
  }

  $('#lk-draw').addEventListener('click', draw);
  $('#lk-next').addEventListener('click', next);
  $('#lever').addEventListener('click', draw); // бариулыг өөрийг нь дарж болно

  addEventListener('keydown', (e) => {
    if (!active || ShineFilm.playing || e.code !== 'Space' || e.repeat || e.target.closest('button, input, textarea')) return;
    e.preventDefault();
    if (!$('#lk-next').hidden) next();
    else draw(e);
  });

  gsap.set(['#lucky', '#lk-result'], { autoAlpha: 0 });

  window.ShineLucky = {
    init(fx) {
      ({ confetti, fireworks } = fx);
    },
    enter() {
      if (active) return;
      active = true;
      seenId = undefined; // дахин ачаалсан мэт: дууссан сугалаа байвал азтан шууд харагдана
      seenN = 0; // эс бөгөөс туршилтыг цэвэрлэсний дараах эхний азтаныг «цуцалсан» гэж үзээд харуулахгүй
      phase = 'idle';
      gsap.to('#lucky', { autoAlpha: 1, duration: 0.6 });
      // эхлээд нэрс, дараа нь сугалааны төлөв; эхний хүсэлтүүд нь амжилтгүй болсон ч секунд тутам дахин асууна
      let asked = false;
      loadNames().then(() => { asked = true; if (active) poll(); });
      pollTimer = setInterval(() => { if (asked) poll(); }, 1000);
    },
    leave() {
      if (!active) return;
      active = false;
      clearInterval(pollTimer);
      clearTimers();
      stopReel();
      stopMarch();
      chase(null);
      fireworks.stop();
      $('#lk-draw').hidden = true;
      $('#lk-next').hidden = true;
      gsap.to('#lucky', { autoAlpha: 0, duration: 0.6 });
    },
  };
})();
