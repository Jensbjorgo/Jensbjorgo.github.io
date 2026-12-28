/* Scroll-styrt CV i pikselkunst-stil: en figur går gjennom jobber og utdanning.

   Hvordan det virker:
   - Verdenen beskrives som SVG (lett å tegne i kode), men vises aldri direkte.
   - Ved oppstart tegnes alt som står stille én gang inn i lavoppløste canvas-lag
     (1 piksel = U verdensenheter). Hver form får skarpe kanter, mørkere omriss
     og dithered skygge, slik at det ser ut som pikselkunst.
   - Hvert bilde: lagene limes inn med heltalls-forskyvning, og bare det som beveger
     seg (figuren, noen få folk, dører, lapper ...) tegnes på nytt.
   - Canvaset skaleres opp med image-rendering: pixelated.
   - Tekst på skilt ligger i et eget SVG-lag over, i pikselfont, så den er lesbar. */
(() => {
  const src = document.getElementById('src');
  const canvas = document.getElementById('px');
  const ctx = canvas.getContext('2d');
  const lab = document.getElementById('lab');
  const track = document.getElementById('track');
  const hero = document.getElementById('hero');

  const U = 3;                       // verdensenheter per piksel
  const X0 = -999, Y0 = -100;        // øvre venstre hjørne av lagene (bakken havner på hel piksel)
  const LW = 4536, LH = 400;         // lagstørrelse i piksler
  const GA = 560;                    // bakkenivå for jobber
  const GB = 761;                    // bakkenivå for utdanning (et hakk ned)
  const EDGE = 7600;                 // kanten der man hopper ned
  const WALK = 0.9;                  // scroll-px per verdensenhet når man går
  const SKIN = '#f1c7a5';

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  const env = (t, a = .15, b = .12) => Math.min(ease(clamp(t / a)), ease(clamp((1 - t) / b)));
  const groundAt = x => (x < EDGE ? GA : GB);
  const snap = (v, o) => o + Math.round((v - o) / U) * U;

  function shade(hex, f = .8) {
    const n = parseInt(hex.slice(1), 16);
    const c = [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.min(255, Math.round(v * f)));
    return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
  }
  const R = (x, y, w, h, f, ex = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}" ${ex}/>`;
  const T = (x, y, s, size, f, ex = '') =>
    `<text x="${x}" y="${y}" font-size="${ex.includes('mono') ? size * 1.5 : size}" fill="${f}" ${ex}>${s}</text>`;

  /* ------------------------------------------------------------------ */
  /*  Tidslinje                                                          */
  /* ------------------------------------------------------------------ */
  const SEG_DEF = [
    { k: 'walk', x0: 300, x1: 1120, o: 'casual' },
    { k: 'walk', x0: 1120, x1: 1620, o: 'bakery' },
    { k: 'hold', x: 1620, d: 700, o: 'bakery', pose: 'serve', id: 'serve' },
    { k: 'walk', x0: 1620, x1: 1900, o: 'bakery' },
    { k: 'walk', x0: 1900, x1: 2455, o: 'casual' },
    { k: 'walk', x0: 2455, x1: 2900, o: 'military' },
    { k: 'walk', x0: 2900, x1: 3300, o: 'military', rifle: 1, pose: 'rifle' },
    { k: 'hold', x: 3300, d: 650, o: 'military', rifle: 1, pose: 'aim', id: 'aim' },
    { k: 'walk', x0: 3300, x1: 4000, o: 'military', rifle: 1, pose: 'rifle' },
    { k: 'hold', x: 4000, d: 550, o: 'military', rifle: 1, pose: 'drop', id: 'drop' },
    { k: 'walk', x0: 4000, x1: 4355, o: 'military' },
    { k: 'walk', x0: 4355, x1: 4835, o: 'prison' },
    { k: 'hold', x: 4835, d: 750, o: 'prison', pose: 'lock', id: 'lock' },
    { k: 'walk', x0: 4835, x1: 5470, o: 'prison' },
    { k: 'walk', x0: 5470, x1: 5920, o: 'casual' },
    { k: 'walk', x0: 5920, x1: 6551, o: 'lab' },
    { k: 'hold', x: 6551, d: 800, o: 'lab', pose: 'sit', id: 'sit' },
    { k: 'walk', x0: 6551, x1: 7370, o: 'lab' },
    { k: 'walk', x0: 7370, x1: 7570, o: 'student' },
    { k: 'jump', x0: 7570, x1: 7790, d: 340, o: 'student', id: 'jump' },
    { k: 'walk', x0: 7790, x1: 8530, o: 'student' },
    { k: 'hold', x: 8530, d: 700, o: 'student', pose: 'type', id: 'type' },
    { k: 'walk', x0: 8530, x1: 8900, o: 'student' },
    { k: 'hold', x: 8900, d: 700, o: 'student', pose: 'write', id: 'write' },
    { k: 'walk', x0: 8900, x1: 9790, o: 'student' },
    { k: 'walk', x0: 9790, x1: 10490, o: 'ntnu' },
    { k: 'hold', x: 10490, d: 800, o: 'ntnu', pose: 'postit', id: 'postit' },
    { k: 'walk', x0: 10490, x1: 11560, o: 'ntnu' },
    { k: 'hold', x: 11560, d: 260, o: 'ntnu', pose: 'wave', id: 'end' },
  ];
  let TOTAL = 0;
  const SEGS = SEG_DEF.map(s => {
    const len = s.k === 'walk' ? Math.abs(s.x1 - s.x0) * WALK : s.d;
    const o = { ...s, u0: TOTAL, len };
    TOTAL += len;
    return o;
  });
  SEGS.forEach((s, i) => {
    s.rampIn = !(SEGS[i - 1] && SEGS[i - 1].k === 'walk');
    s.rampOut = !(SEGS[i + 1] && SEGS[i + 1].k === 'walk');
  });
  const HOLDS = Object.fromEntries(SEGS.filter(s => s.id).map(s => [s.id, s]));
  const holdT = (id, u) => clamp((u - HOLDS[id].u0) / HOLDS[id].len);

  function stateAt(u) {
    u = clamp(u, 0, TOTAL);
    const s = SEGS.find(s => u <= s.u0 + s.len) || SEGS[SEGS.length - 1];
    const t = s.len ? clamp((u - s.u0) / s.len) : 1;
    const st = { seg: s, t, o: s.o, pose: s.pose || 'walk', rifle: !!s.rifle, amp: 0 };
    if (s.k === 'walk') {
      st.x = lerp(s.x0, s.x1, t);
      st.y = groundAt(st.x);
      let a = 1;
      if (s.rampIn) a = Math.min(a, (st.x - s.x0) / 30);
      if (s.rampOut) a = Math.min(a, (s.x1 - st.x) / 30);
      st.amp = clamp(a);
      st.camG = groundAt(st.x);
    } else if (s.k === 'hold') {
      st.x = s.x; st.y = groundAt(s.x); st.camG = st.y;
    } else {
      st.x = lerp(s.x0, s.x1, t);
      st.y = GA - 4 * 70 * t * (1 - t) + (GB - GA) * t;
      st.pose = 'jump';
      st.camG = lerp(GA, GB, ease(t));
    }
    return st;
  }
  function unitsForX(x) {
    for (const s of SEGS) {
      if (s.k === 'walk' && x >= Math.min(s.x0, s.x1) && x <= Math.max(s.x0, s.x1))
        return s.u0 + (x - s.x0) / (s.x1 - s.x0) * s.len;
    }
    return 0;
  }

  /* Kapitler: x-start og himmelfarger (topp, horisont) */
  const SCENES = [
    { id: 'intro', x: -1e9, sky: ['#3f9fe3', '#c4ebf8'] },
    { id: 'bakery', x: 950, sky: ['#4aa6e6', '#ffe0ae'] },
    { id: 'military', x: 2150, sky: ['#4fa9e0', '#d2f1e2'] },
    { id: 'ila', x: 4130, sky: ['#6f88b8', '#d5dbe6'] },
    { id: 'dnv', x: 5600, sky: ['#3a95e0', '#c6eefc'] },
    { id: 'edu', x: 7380, sky: ['#5f6fd8', '#f6c6d8'] },
    { id: 'vgs', x: 7900, sky: ['#4b9de6', '#ffe0bf'] },
    { id: 'ntnu', x: 9550, sky: ['#4e3f96', '#f7a06c'] },
    { id: 'next', x: 11350, sky: ['#3a347f', '#f4986f'] },
  ];
  const sceneAt = x => { let c = SCENES[0]; for (const s of SCENES) if (x >= s.x) c = s; return c; };

  /* ------------------------------------------------------------------ */
  /*  Tegnehjelpere (SVG-strenger)                                       */
  /* ------------------------------------------------------------------ */
  const HAIR = 'M-16 -174 C-21 -199 6 -210 22 -193 C25 -189 24 -186 22 -183 C14 -191 3 -192 -3 -186 C-5 -180 -9 -171 -14 -166 Z';

  function head(sk, hair, extra = '') {
    return `<rect x="-5" y="-164" width="10" height="16" fill="${sk}" data-sk="fill"/>
      <circle cx="3" cy="-178" r="19" fill="${sk}"/>
      <path d="${HAIR}" fill="${hair}"/>
      <circle cx="-1" cy="-176" r="4" fill="${shade(sk, .88)}" data-sk="fill"/>
      <rect x="12" y="-183" width="3" height="6" fill="#1d1a22" data-sk="fill"/>
      <rect x="6" y="-171" width="6" height="3" fill="#f19a8a" data-sk="fill"/>
      <rect x="12" y="-168" width="6" height="3" fill="#8a4b3a" data-sk="fill"/>${extra}`;
  }
  function npcArm(c, sk, a, b, item = '') {
    return `<g transform="translate(0,-142) rotate(${a})">
      <rect x="-6" y="-2" width="12" height="34" rx="6" fill="${c}"/>
      <g transform="translate(0,30) rotate(${b})"><rect x="-5" y="0" width="10" height="31" rx="5" fill="${c}"/>
      <circle cy="32" r="6" fill="${sk}"/>${item}</g></g>`;
  }
  function npc(x, gy, o) {
    const f = o.face || 1, sk = o.skin || SKIN, P = o.pants, S = o.shirt, H = o.hair || '#4a3324';
    const dy = o.sit ? 34 : 0;
    let g = `<g transform="translate(${snap(x, X0)},${gy}) scale(${f},1)">`;
    if (o.sit) {
      g += R(-8, -60, 40, 14, shade(P), 'rx="7"') + R(20, -56, 12, 52, shade(P), 'rx="6"')
        + R(-6, -58, 42, 14, P, 'rx="7"') + R(24, -52, 12, 50, P, 'rx="6"')
        + R(22, -8, 20, 8, '#2a2a2a', 'rx="4"');
    } else {
      g += R(-9, -90, 13, 84, shade(P), 'rx="6"') + R(-9, -8, 20, 8, '#222', 'rx="4"')
        + R(-2, -90, 13, 84, P, 'rx="6"') + R(-2, -8, 20, 8, '#2a2a2a', 'rx="4"');
    }
    // overkroppen (inkl. bakarmen) flyttes ned når personen sitter
    g += `<g transform="translate(0,${dy})">`;
    g += npcArm(shade(S), shade(sk, .88), o.armB ?? 6, o.foreB ?? -10);
    g += R(-18, -152, 36, 70, S, 'rx="12"');
    g += head(sk, H, o.extraHead || '');
    g += npcArm(S, sk, o.armF ?? -4, o.foreF ?? -12, o.item || '');
    g += `</g></g>`;
    return g;
  }
  /* personer som går frem og tilbake av seg selv */
  const WALKERS = [];
  function walker(x0, x1, gy, o) {
    const id = 'walker' + WALKERS.length;
    const S = o.shirt, P = o.pants, sk = o.skin || SKIN, d = o.dur || .6;
    WALKERS.push({ id, x0, x1, gy, d, speed: 46 / d, off: WALKERS.length * 1.7 });
    return `<g id="${id}" transform="translate(${x0},${gy})">
      <g transform="translate(0,-142)"><g class="warm">${R(-6, -2, 12, 62, shade(S), 'rx="6"')}<circle cy="62" r="6" fill="${shade(sk, .9)}"/></g></g>
      <g transform="translate(-2,-88)"><g class="wleg">${R(-7, -2, 14, 86, shade(P), 'rx="6"')}${R(-6, 78, 21, 9, '#262626', 'rx="4.5"')}</g></g>
      <g transform="translate(2,-88)"><g class="wleg">${R(-7, -2, 14, 86, P, 'rx="6"')}${R(-6, 78, 21, 9, '#2a2a2a', 'rx="4.5"')}</g></g>
      ${R(-18, -152, 36, 70, S, 'rx="12"')}${o.body || ''}
      ${head(sk, o.hair || '#4a3324', o.hat || '')}
      <g transform="translate(2,-142)"><g class="warm">${R(-6, -2, 12, 62, S, 'rx="6"')}<circle cy="62" r="6" fill="${sk}"/>${o.item || ''}</g></g>
    </g>`;
  }
  function pine(x, gy, s = 1, c = '#3f7a3a') {
    return `<g transform="translate(${x},${gy}) scale(${s})">
      ${R(-6, -40, 12, 40, '#6b4a2e')}
      <path d="M0 -210 L34 -140 L-34 -140Z M0 -170 L44 -95 L-44 -95Z M0 -130 L54 -40 L-54 -40Z" fill="${c}"/>
      <path d="M0 -210 L34 -140 L10 -140Z M0 -170 L44 -95 L14 -95Z M0 -130 L54 -40 L18 -40Z" fill="${shade(c, .78)}" data-sk="fill"/>
      <path d="M0 -206 L-16 -172 L-6 -172Z M0 -166 L-22 -126 L-8 -126Z" fill="${shade(c, 1.25)}" data-sk="fill"/></g>`;
  }
  function leafy(x, gy, s = 1) {
    return `<g transform="translate(${x},${gy}) scale(${s})">${R(-7, -90, 14, 90, '#6b4a2e')}
      <circle cx="-28" cy="-110" r="38" fill="#5aa443"/><circle cx="24" cy="-118" r="42" fill="#6cb84d"/>
      <circle cx="0" cy="-150" r="40" fill="#7fc95a"/>
      <circle cx="-10" cy="-164" r="14" fill="#a6e07a" data-sk="fill"/><circle cx="32" cy="-130" r="10" fill="#a6e07a" data-sk="fill"/></g>`;
  }
  function bush(x, gy, s = 1, c = '#5fa845') {
    return `<g transform="translate(${x},${gy}) scale(${s})"><ellipse cx="-16" cy="-14" rx="20" ry="16" fill="${shade(c, .85)}"/>
      <ellipse cx="12" cy="-18" rx="24" ry="20" fill="${c}"/><ellipse cx="34" cy="-10" rx="14" ry="11" fill="${shade(c, .85)}"/>
      <ellipse cx="6" cy="-28" rx="9" ry="5" fill="${shade(c, 1.3)}" data-sk="fill"/></g>`;
  }
  function flowers(x, gy, n = 5) {
    let s = '';
    const cols = ['#ff6f9a', '#ffd84d', '#ffffff', '#b58cf0'];
    for (let i = 0; i < n; i++) {
      const fx = x + i * 18, h = 12 + (i * 7) % 10;
      s += R(fx, gy - h, 3, h, '#3f8a2f', 'data-sk="fill"') + R(fx - 3, gy - h - 6, 9, 6, cols[i % 4], 'data-sk="fill"');
    }
    return s;
  }
  function win(x, y, w, h, frame = '#fff7e6', glass = '#7fc4e8') {
    return `${R(x - 4, y - 4, w + 8, h + 8, frame)}${R(x, y, w, h, glass, 'data-sk="fill"')}
      ${R(x + 3, y + 3, 6, h * .5, '#d6f1ff', 'data-sk="fill"')}${R(x + w / 2 - 1.5, y, 3, h, frame, 'data-sk="fill"')}`;
  }
  const RIFLE = `<path d="M-34 -2 L-8 -4 L-8 6 L-30 12 Z" fill="#7a5436"/>
    ${R(-10, -5, 48, 10, '#2b2e2a', 'rx="2"')}${R(36, -2.5, 36, 4, '#2b2e2a')}
    ${R(8, 4, 8, 14, '#2b2e2a', 'rx="2" transform="rotate(12 12 4)"')}${R(2, -9, 16, 4, '#2b2e2a', 'rx="1"')}`;
  function note(x, y, rot = 0, id = '', c = '#ffd84d') {
    return `<g ${id ? `id="${id}"` : ''} transform="translate(${x},${y}) rotate(${rot})">
      ${R(-15, -13, 30, 27, c)}${R(-15, -13, 30, 6, shade(c, .9), 'data-sk="fill"')}
      ${R(-9, -1, 18, 3, shade(c, .7), 'data-sk="fill"')}${R(-9, 5, 12, 3, shade(c, .7), 'data-sk="fill"')}</g>`;
  }
  const MUG = `<g transform="translate(0,30) rotate(115)">
    ${R(-8, -18, 15, 18, '#d0533a', 'rx="3"')}<path d="M7 -14 q7 0 7 5 q0 5 -7 5" fill="none" stroke="#d0533a" stroke-width="3"/></g>`;

  /* ------------------------------------------------------------------ */
  /*  Verden                                                             */
  /* ------------------------------------------------------------------ */
  function buildClouds() {
    // et mønster på 1600 enheter som gjentas, så skyene kan drive sømløst
    let base = '', seed = 7;
    const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
    for (let x = 0; x < 1600; x += 360 + rnd() * 240) {
      const y = 40 + rnd() * 160, k = .8 + rnd() * .7;
      base += `<g transform="translate(${x},${y}) scale(${k})">
        <path fill="#cfe2f2" d="M-66 10 Q-74 -6 -50 -8 Q-48 -30 -22 -26 Q-10 -46 16 -36 Q42 -42 46 -16 Q70 -12 64 10Z"/>
        <path fill="#ffffff" d="M-62 2 Q-70 -14 -46 -16 Q-44 -38 -18 -34 Q-6 -54 20 -44 Q46 -50 50 -24 Q72 -20 64 2 Q40 6 0 4 Q-40 6 -62 2Z"/></g>`;
    }
    let s = '';
    for (let k = -1; k < 4; k++) s += `<g transform="translate(${k * 1600},0)">${base}</g>`;
    return s;
  }
  function buildHills() {
    let s = `<rect x="${X0}" y="${GA + 1}" width="${LW * U}" height="900" fill="#4f8f5a" data-sk="none"/>`;
    for (let x = -1200; x < 9000; x += 620) {
      const h = 120 + ((x * 7) % 90);
      s += `<path d="M${x - 420} ${GA + 2} Q${x} ${GA - h * 2} ${x + 420} ${GA + 2}Z" fill="#7cb98a"/>`;
    }
    for (let x = -900; x < 9000; x += 480) {
      const h = 70 + ((x * 13) % 60);
      s += `<path d="M${x - 300} ${GA + 2} Q${x} ${GA - h * 2} ${x + 300} ${GA + 2}Z" fill="#5e9f68"/>`;
    }
    return s;
  }

  function buildMid() {
    let s = '';
    /* ---------- start ---------- */
    s += `<g>${R(-300, 400, 300, 160, '#fbe7cf')}<path d="M-320 404 L-150 300 L20 404Z" fill="#d9604a"/>
      ${win(-250, 440, 60, 50)}
      ${R(-110, 460, 60, 100, '#7b5236', 'rx="3"')}<circle cx="-62" cy="512" r="4" fill="#e7c36a"/>
      ${R(-200, 312, 26, 50, '#a0523f')}</g>`;
    s += leafy(460, GA, 1.05) + bush(160, GA) + bush(860, GA, .8) + flowers(40, GA, 6) + flowers(560, GA, 4);
    s += `<g>${R(726, 440, 8, 120, '#6b4a2e')}
      <g transform="translate(730,452) rotate(-3)">${R(-4, -12, 150, 32, '#fff3d6', 'rx="3"')}
      ${T(66, 10, 'Arbeid →', 17, '#3d2a1c', 'text-anchor="middle"')}</g>
      <g transform="translate(730,496) rotate(4)">${R(-4, -12, 150, 32, '#fff3d6', 'rx="3"')}
      ${T(66, 10, 'Utdanning ↘', 17, '#3d2a1c', 'text-anchor="middle"')}</g></g>`;
    s += walker(120, 640, GA, { shirt: '#ff5d7d', pants: '#3a3f58', hair: '#1d1410', dur: .42 });

    /* ---------- bakeri ---------- */
    s += `<g>${R(1790, 236, 34, 56, '#a0523f')}
      ${R(1000, 300, 900, 260, '#f7d9a8')}${R(990, 288, 920, 18, '#7a4a2e', 'rx="4"')}
      ${R(1000, 306, 900, 8, '#d9b57e', 'data-sk="fill"')}
      ${R(1235, 312, 450, 58, '#5a3a26', 'rx="6"')}
      ${T(1460, 350, 'WB Samson', 30, '#ffe7b8', 'text-anchor="middle" font-weight="700"')}
      ${T(1460, 365, 'bakeri · kafé · Rykkinn', 11, '#e8cfa8', 'text-anchor="middle"')}`;
    for (let i = 0; i < 14; i++) {
      const c = i % 2 ? '#fff6e8' : '#e0473a', x = 1180 + i * 50;
      s += R(x, 374, 50, 22, c, 'data-sk="fill"') + `<path d="M${x} 396 a25 14 0 0 0 50 0Z" fill="${c}"/>`;
    }
    s += `${R(1180, 410, 700, 150, '#ffeed6')}${R(1180, 410, 700, 10, '#e9cfa8', 'data-sk="fill"')}
      ${R(1050, 420, 80, 140, '#7b4f33', 'rx="3"')}${win(1066, 434, 48, 54)}<circle cx="1118" cy="508" r="4" fill="#e7c36a"/>
      ${R(1200, 452, 160, 6, '#a0714c')}${R(1200, 500, 160, 6, '#a0714c')}`;
    for (let i = 0; i < 5; i++) s += `<ellipse cx="${1216 + i * 32}" cy="445" rx="14" ry="8" fill="#d8954b"/><ellipse cx="${1216 + i * 32}" cy="493" rx="13" ry="7" fill="#c47f3c"/>`;
    s += `${R(1380, 500, 260, 60, '#b98d63')}${R(1400, 458, 58, 42, '#3b3f46', 'rx="3"')}${R(1410, 466, 38, 10, '#7f8790', 'rx="2"')}
      ${R(1700, 424, 90, 64, '#fffaf0', 'rx="3"')}${R(1712, 440, 66, 34, '#f4b860', 'data-sk="fill"')}
      ${R(1726, 448, 14, 14, '#e0473a', 'data-sk="fill"')}${R(1748, 452, 18, 10, '#6caa5e', 'data-sk="fill"')}
      ${[1020, 1120, 1220, 1320, 1420, 1520, 1620, 1720, 1820].map(x => `<circle cx="${x + 30}" cy="408" r="5" fill="#ffe38a" data-sk="fill"/>`).join('')}</g>`;
    s += walker(1900, 2140, GA, { shirt: '#9b6fd0', pants: '#4a4a5a', hair: '#e0e0e0', dur: .9,
      item: `${R(-8, 62, 16, 18, '#e9c58a', 'rx="3"')}` });

    /* ---------- forsvaret ---------- */
    let fence = '';
    for (let x = 2180; x <= 2900; x += 40) {
      if (x > 2350 && x < 2560) continue;
      fence += R(x, 470, 6, 90, '#6b6f73', 'data-sk="fill"');
    }
    fence += `<path d="M2180 482 H2370 M2180 514 H2370 M2180 546 H2370 M2540 482 H2900 M2540 514 H2900 M2540 546 H2900" stroke="#8d9297" stroke-width="3" fill="none"/>`;
    for (let x = 2185; x < 2900; x += 15) if (x < 2360 || x > 2545) fence += `<circle cx="${x}" cy="466" r="6" fill="none" stroke="#8d9297" stroke-width="3"/>`;
    s += `<g>${fence}
      ${R(2652, 300, 6, 260, '#c2c7cc')}
      <g transform="translate(2658,304)">${R(0, 0, 66, 46, '#d21f3c')}${R(18, 0, 12, 46, '#fff', 'data-sk="fill"')}${R(0, 17, 66, 12, '#fff', 'data-sk="fill"')}${R(21, 0, 6, 46, '#1d3b8a', 'data-sk="fill"')}${R(0, 20, 66, 6, '#1d3b8a', 'data-sk="fill"')}</g>
      ${R(2560, 452, 64, 108, '#86956f')}${win(2572, 470, 40, 26, '#c9d3b8')}${R(2554, 442, 76, 12, '#3e4a3c', 'rx="2"')}
      <g>${R(2700, 436, 124, 84, '#5a6a3c', 'rx="8"')}${R(2706, 446, 112, 6, '#4b5830', 'data-sk="fill"')}${R(2706, 470, 112, 6, '#4b5830', 'data-sk="fill"')}
      ${R(2822, 462, 62, 58, '#677a45', 'rx="6"')}${R(2848, 470, 28, 22, '#a9d2e3', 'rx="2"')}
      ${R(2694, 514, 196, 16, '#2f3424', 'rx="3"')}
      ${[2735, 2790, 2856].map(x => `<circle cx="${x}" cy="534" r="21" fill="#2a2a2a"/><circle cx="${x}" cy="534" r="8" fill="#9a9f90" data-sk="fill"/>`).join('')}</g>
      ${R(2370, 382, 34, 178, '#7a8670')}${R(2506, 382, 34, 178, '#7a8670')}
      ${R(2356, 354, 198, 34, '#2f3a2c', 'rx="3"')}
      ${T(2455, 377, 'CYBERFORSVARET', 15, '#f1e7bf', 'text-anchor="middle" font-weight="700" letter-spacing="1"')}
      <g transform="translate(2455,310)"><circle r="36" fill="#14263f"/><circle r="30" fill="none" stroke="#d4ae4a" stroke-width="4"/>
        <path d="M0 -22 L17 -14 V2 C17 14 0 23 0 23 C0 23 -17 14 -17 2 V-14 Z" fill="#d4ae4a"/>
        <path d="M3 -14 L-7 3 H0 L-3 15 L8 -3 H1Z" fill="#14263f" data-sk="fill"/></g>
      <g id="boom">${R(2404, 474, 104, 9, '#fff', 'rx="2"')}${[0, 2, 4].map(i => R(2412 + i * 18, 474, 16, 9, '#e0332f', 'data-sk="fill"')).join('')}</g>
      ${R(2398, 466, 14, 26, '#3b3f46', 'rx="2"')}</g>`;
    s += walker(2190, 2350, GA, { shirt: '#5f6d45', pants: '#56633f', hair: '#3a2a1a', dur: .75,
      hat: `<path d="M-18 -189 Q-6 -207 18 -199 Q27 -195 23 -190 Q4 -188 -18 -185Z" fill="#3c4a2f"/>` });
    // skog
    const trees = [[2930, .95], [3010, 1.2], [3100, .8], [3240, 1.1], [3400, .9], [3470, 1.25], [3620, 1], [3720, 1.15], [3820, .85], [3900, 1.05], [4120, .9]];
    s += trees.map(([x, k], i) => pine(x, GA, k, i % 2 ? '#3a8a3e' : '#46994a')).join('');
    s += `<path d="M3110 560 L3180 478 L3250 560Z" fill="#6b7d40"/><path d="M3180 478 L3172 560 L3196 560Z" fill="#2f3824" data-sk="fill"/>
      <g>${R(3596, 470, 8, 90, '#6b4a2e')}<circle cx="3600" cy="470" r="30" fill="#fff"/>
      <circle cx="3600" cy="470" r="20" fill="#e0332f" data-sk="fill"/><circle cx="3600" cy="470" r="11" fill="#fff" data-sk="fill"/><circle cx="3600" cy="470" r="4" fill="#e0332f" data-sk="fill"/>
      <g id="hits" opacity="0">${R(3594, 464, 4, 4, '#222')}${R(3605, 475, 4, 4, '#222')}</g></g>
      <g>${R(4040, 480, 8, 80, '#6b4a2e')}${R(4108, 480, 8, 80, '#6b4a2e')}${R(4034, 490, 88, 8, '#7d5a38', 'rx="2"')}
      <g id="rackRifle" opacity="0" transform="translate(4066,556) rotate(-78) translate(34,0)">${RIFLE}</g></g>`;

    /* ---------- Ila ---------- */
    let wire = '';
    for (let x = 4186; x < 5520; x += 18) wire += `<circle cx="${x}" cy="232" r="8" fill="none" stroke="#6e7077" stroke-width="3"/>`;
    s += `<g>${R(4180, 250, 1340, 310, '#c9c3b6')}${R(4170, 240, 1360, 14, '#8d887e')}${wire}
      ${R(4195, 272, 230, 66, '#2d3340', 'rx="4"')}
      ${T(4310, 302, 'ILA FENGSEL', 22, '#fff', 'text-anchor="middle" font-weight="700"')}
      ${T(4310, 326, 'og forvaringsanstalt', 13, '#cfd3da', 'text-anchor="middle"')}
      ${R(4300, 380, 112, 180, '#3a3f48')}${R(4312, 392, 88, 168, '#23272e', 'data-sk="fill"')}
      ${R(4440, 300, 1060, 260, '#e8e2d4')}${R(4440, 470, 1060, 6, '#cfc9bd', 'data-sk="fill"')}${R(4440, 476, 1060, 72, '#d9d3c5', 'data-sk="fill"')}${R(4440, 548, 1060, 12, '#bfb9ad')}
      ${[4600, 4790, 5300].map(x => R(x - 30, 300, 60, 8, '#fff7cf', 'rx="2"')).join('')}
      ${R(4436, 302, 26, 12, '#3d4249', 'rx="2"')}${R(4458, 305, 6, 6, '#e0332f', 'data-sk="fill"')}
      ${[4520, 4660].map(x => `${R(x, 396, 72, 152, '#97a0aa', 'rx="2"')}${R(x + 24, 416, 24, 14, '#2f343b')}<circle cx="${x + 62}" cy="480" r="4" fill="#3d4249"/>`).join('')}
      ${R(5220, 380, 220, 120, '#d2ccc0', 'rx="3"')}${T(5330, 414, 'AVDELING A', 15, '#555', 'text-anchor="middle" font-weight="700"')}
      ${T(5330, 440, 'høysikkerhet', 13, '#666', 'text-anchor="middle"')}
      ${R(4890, 330, 300, 218, '#b3ada2')}
      ${win(5084, 358, 48, 38, '#8a8f96', '#9fc4d9')}<path d="M5096 358 V396 M5120 358 V396" stroke="#3d4249" stroke-width="4"/>
      ${R(5060, 506, 120, 16, '#6d8aa8', 'rx="2"')}${R(5150, 496, 28, 12, '#f2f2f2', 'rx="4"')}${R(5066, 522, 6, 26, '#4d5866')}${R(5168, 522, 6, 26, '#4d5866')}
      ${npc(4985, GA - 12, { face: -1, shirt: '#8b8f96', pants: '#6f737a', hair: '#3a2a20', armF: 2, armB: -4 })}</g>`;

    /* ---------- DNV ---------- */
    let glass = '';
    for (let x = 5800; x < 7340; x += 62) glass += R(x, 226, 52, 74, '#8fcdef', 'rx="1"') + R(x + 6, 232, 8, 30, '#d6f1ff', 'data-sk="fill"');
    s += `<g>${R(5780, 210, 1580, 350, '#eef3f6')}${R(5770, 198, 1600, 16, '#0f204b')}${glass}
      ${T(6570, 186, 'DNV', 60, '#0f204b', 'text-anchor="middle" font-weight="700" letter-spacing="4"')}
      ${R(5880, 420, 84, 140, '#a9d4ec')}${R(5918, 430, 6, 120, '#6f8fa6', 'data-sk="fill"')}
      ${R(5850, 330, 140, 60, '#0f204b', 'rx="3"')}${T(5920, 357, 'DNV · Høvik', 15, '#fff', 'text-anchor="middle" font-weight="700"')}
      ${T(5920, 379, 'IKM Rada AS', 12, '#b9c6dd', 'text-anchor="middle"')}
      ${R(6000, 318, 1340, 242, '#f7fbfd')}${R(6000, 548, 1340, 12, '#d6dde3')}
      ${R(6020, 334, 190, 30, '#0f204b', 'rx="3"')}${T(6115, 355, 'BIOLABORATORIUM', 14, '#fff', 'text-anchor="middle" font-weight="700"')}
      ${R(6240, 380, 260, 6, '#b8c4cf')}${R(6240, 430, 260, 6, '#b8c4cf')}`;
    const bottles = ['#5fc0ee', '#f6b45a', '#8ed86f', '#f2807f', '#5fc0ee', '#c49af2', '#f6b45a'];
    bottles.forEach((c, i) => {
      s += R(6252 + i * 34, 352, 18, 28, c, 'rx="2"') + R(6255 + i * 34, 346, 12, 7, '#55657a', 'rx="1"');
      s += R(6256 + i * 34, 404, 14, 26, bottles[(i + 3) % 7], 'rx="2"');
    });
    s += `${R(6640, 360, 110, 130, '#fff', 'rx="2"')}
      ${T(6695, 386, 'Bunnfauna', 15, '#0f204b', 'text-anchor="middle" font-weight="700"')}
      <path d="M6660 430 q20 -24 40 0 q20 24 40 0" stroke="#3e8db5" stroke-width="4" fill="none"/>
      <path d="M6670 462 q10 -12 22 -2 q10 10 22 -2 q10 -10 22 0" stroke="#c0784a" stroke-width="5" fill="none"/>
      ${R(6930, 350, 190, 198, '#dde6ee', 'rx="3"')}${R(6945, 370, 160, 100, '#bfe6f6')}${R(6945, 480, 160, 8, '#b8c4cf')}
      ${T(7025, 514, 'AVTREKK', 12, '#55657a', 'text-anchor="middle"')}
      ${R(6528, 505, 46, 9, '#3b4a5a', 'rx="3"')}${R(6547, 514, 8, 42, '#55657a')}${R(6533, 554, 36, 6, '#3b4a5a', 'rx="2"')}</g>`;
    s += walker(6080, 6400, GA, { shirt: '#ffffff', pants: '#3f5f8f', hair: '#8a4b2a', dur: .75,
      body: `<path d="M-20 -151 Q-21 -100 -23 -46 L23 -46 Q21 -100 20 -151Z" fill="#fff"/>`,
      item: R(-10, 50, 20, 26, '#c9a46a', 'rx="2"') });

    /* ---------- utdanning-skilt ---------- */
    s += `<g>${R(7466, 470, 8, 90, '#6b4a2e')}${R(7390, 432, 160, 50, '#fff3d6', 'rx="4"')}
      ${T(7470, 465, 'UTDANNING ↓', 18, '#3d2a1c', 'text-anchor="middle" font-weight="700"')}</g>`;
    s += bush(7300, GA, .9, '#6fae50');

    /* ---------- Sandvika VGS ---------- */
    let bricks = '';
    for (let y = 530; y < 760; y += 21) for (let x = 7960 + ((y / 21) % 2) * 21; x < 8140; x += 42) bricks += R(x, y, 36, 15, '#d88a62', 'data-sk="fill"');
    s += `<g>${R(7950, 470, 1500, 291, '#e9a77c')}${bricks}${R(7940, 458, 1520, 16, '#7d4a35')}
      ${R(7950, 474, 1500, 42, '#8a4f37')}
      ${T(8700, 503, 'SANDVIKA VIDEREGÅENDE SKOLE', 20, '#fff', 'text-anchor="middle" font-weight="700" letter-spacing="1"')}
      ${R(8020, 620, 84, 141, '#5c3626', 'rx="2"')}${win(8036, 636, 52, 44)}
      ${R(8150, 530, 1290, 231, '#fff4e2')}${R(8150, 749, 1290, 12, '#e6d6bf')}
      ${R(8180, 560, 110, 60, '#2b3a55', 'rx="3"')}${T(8235, 588, 'IT1 · IT2', 13, '#fff', 'text-anchor="middle" class="mono"')}
      ${T(8235, 608, 'print(&quot;hei&quot;)', 10, '#9fd0a0', 'text-anchor="middle" class="mono"')}
      ${R(8330, 560, 120, 60, '#fff')}${T(8390, 588, 'R1 · R2', 17, '#d0392b', 'text-anchor="middle" font-weight="700"')}
      ${T(8390, 608, 'y = ax² + bx + c', 11, '#555', 'text-anchor="middle"')}
      ${R(8598, 588, 154, 96, '#20262e', 'rx="4"')}${R(8605, 595, 140, 76, '#0f1720', 'data-sk="fill"')}${R(8666, 684, 18, 8, '#20262e')}
      ${T(8611, 611, '', 10, '#7fc8f8', 'class="mono" id="code0"')}
      ${T(8611, 626, '', 10, '#c3e88d', 'class="mono" id="code1"')}
      ${T(8611, 641, '', 10, '#ffcb6b', 'class="mono" id="code2"')}
      ${T(8611, 656, '', 10, '#f07178', 'class="mono" id="code3"')}
      ${R(8876, 556, 348, 132, '#9aa3ad', 'rx="3"')}${R(8882, 562, 336, 120, '#fff', 'data-sk="fill"')}${R(8890, 682, 320, 6, '#7d8590')}
      ${T(8946, 590, '', 17, '#d0392b', 'id="f0" font-weight="700"')}
      ${T(8946, 615, '', 17, '#1f4fa0', 'id="f1"')}
      ${T(8946, 640, '', 17, '#1f4fa0', 'id="f2"')}
      ${T(8946, 665, '', 17, '#2a7a4a', 'id="f3"')}
      ${R(9270, 722, 44, 8, '#5c3626', 'rx="2"')}${R(9286, 730, 8, 31, '#5c3626')}
      ${npc(9296, GB, { sit: 1, face: 1, shirt: '#5b9c6e', pants: '#34405a', hair: '#2a1d14', armF: -55, foreF: -35, armB: -48, foreB: -42 })}</g>`;
    s += leafy(7880, GB, .9) + bush(7700, GB, .9) + flowers(7760, GB, 5);

    /* ---------- NTNU ---------- */
    s += `<g>${R(9600, 400, 1760, 361, '#2f4166')}${R(9590, 388, 1780, 16, '#1c2638')}
      ${T(9640, 470, 'NTNU', 60, '#fff', 'font-weight="700" letter-spacing="2"')}
      ${T(9642, 496, 'Informatikk · Trondheim', 14, '#c3d0e6')}
      ${R(9690, 620, 92, 141, '#1c2638', 'rx="2"')}${win(9704, 636, 64, 52, '#3a4f7a', '#ffd98a')}
      ${R(9880, 520, 1460, 241, '#f1f4f9')}${R(9880, 749, 1460, 12, '#d5dae3')}`;
    for (let x = 9900; x < 11240; x += 140) s += R(x, 528, 100, 6, '#ffeeb0', 'data-sk="fill"');
    // scrum-tavle
    s += `${R(10514, 540, 452, 166, '#5d6b80', 'rx="3"')}${R(10520, 546, 440, 154, '#fdfdf8', 'data-sk="fill"')}
      ${T(10566, 568, 'TODO', 12, '#555', 'text-anchor="middle" class="mono"')}
      ${T(10740, 568, 'DOING', 12, '#555', 'text-anchor="middle" class="mono"')}
      ${T(10886, 568, 'DONE', 12, '#555', 'text-anchor="middle" class="mono"')}
      ${R(10664, 554, 3, 140, '#c8c8c8', 'data-sk="fill"')}${R(10814, 554, 3, 140, '#c8c8c8', 'data-sk="fill"')}
      ${note(10586, 600, 3)}${note(10586, 638, -2, '', '#ff9ec0')}
      ${note(10740, 600, -3, '', '#9fd8ff')}
      ${note(10860, 600, 2)}${note(10900, 600, -4, '', '#b8f08f')}${note(10860, 640, 3)}
      ${note(10560, 676, 0, 'noteA')}${note(10712, 646, 0, 'noteB', '#ff9ec0')}
      ${note(10548, 602, -4, 'newNote', '#ffc94d')}`;
    s += '</g>';
    s += npc(11040, GB, { face: -1, shirt: '#3f8d6b', pants: '#2f3540', hair: '#7a5230', armF: -55, foreF: -60, item: MUG });
    s += walker(11120, 11320, GB, { shirt: '#d64f7a', pants: '#2f3540', hair: '#e2b25a', dur: .6,
      item: R(-14, 50, 28, 20, '#8b93a1', 'rx="2"') });

    /* ---------- slutt ---------- */
    s += `<g>${R(11636, 596, 108, 165, '#1f2430', 'rx="2"')}${R(11644, 604, 92, 157, '#fff1c9')}
      <path d="M11644 604 L11690 614 L11690 750 L11644 761Z" fill="#e0573a"/><circle cx="11682" cy="684" r="4" fill="#fff"/>
      ${R(11590, 548, 200, 38, '#1f2430', 'rx="4"')}${T(11690, 574, 'Din bedrift? →', 18, '#fff', 'text-anchor="middle" font-weight="700"')}</g>`;
    s += leafy(11900, GB, 1.1) + bush(11800, GB) + flowers(11760, GB, 6);
    return s;
  }

  function buildChar() {
    const leg = (id, c) => `<g id="th${id}"><rect class="pants${c}" x="-7" y="-2" width="14" height="46" rx="7"/>
      <g id="sh${id}"><rect class="pants${c}" x="-6" y="0" width="12" height="42" rx="6"/><rect class="shoe" x="-7" y="37" width="21" height="9" rx="4.5"/></g></g>`;
    return `<g id="char" class="o-casual">
      <g id="upB"><g id="arB"><rect class="sleeveB" x="-6" y="-2" width="12" height="34" rx="6"/>
        <g id="foB"><rect class="foreB" x="-5" y="0" width="10" height="31" rx="5"/><circle class="handB" cy="32" r="6"/>
        <g class="acc a-lab"><rect x="-5.5" y="24" width="11" height="6" rx="2" fill="#d9ad25"/></g></g></g></g>
      <g id="legs">${leg('B', 'B')}${leg('F', '')}</g>
      <g id="up">
        <g class="acc a-pack"><rect x="-33" y="-147" width="17" height="52" rx="7" fill="#2d3b4f"/><rect x="-31" y="-122" width="13" height="16" rx="4" fill="#3a4b63"/></g>
        <path class="acc a-hood shirtB" d="M-15 -160 Q-27 -150 -16 -138 L-3 -150Z"/>
        <rect class="shirt" x="-18" y="-152" width="36" height="70" rx="12"/>
        <g class="acc a-hood"><path class="shirtB" d="M-2 -102 L17 -102 L15 -90 L0 -90Z"/><rect x="7" y="-150" width="3" height="15" fill="#fff"/></g>
        <g class="acc a-ntnu"><rect x="-9" y="-126" width="18" height="9" fill="#fff"/></g>
        <g class="acc a-military"><ellipse cx="-6" cy="-130" rx="7" ry="4" fill="#4b5836"/><ellipse cx="8" cy="-112" rx="8" ry="4" fill="#4b5836"/>
          <ellipse cx="-9" cy="-98" rx="6" ry="3.5" fill="#6f7c52"/><rect x="-18" y="-91" width="36" height="6" fill="#3b3424"/></g>
        <g class="acc a-prison"><rect x="-18" y="-92" width="36" height="6" fill="#0d0f13"/><rect x="9" y="-92" width="6" height="6" fill="#d4b65e"/>
          <rect x="0" y="-84" width="6" height="12" fill="#d4b65e"/>
          <rect x="5" y="-138" width="9" height="11" rx="2" fill="#d4b65e"/><rect x="-14" y="-152" width="22" height="6" rx="2" fill="#111a2c"/></g>
        <g class="acc a-bakery"><path d="M3 -130 L19 -130 Q22 -100 21 -52 L1 -52 Z" fill="#7b4a30"/><rect x="-2" y="-152" width="4" height="22" fill="#7b4a30"/>
          <rect x="-18" y="-101" width="22" height="4" fill="#7b4a30"/></g>
        <g class="acc a-lab"><path d="M-20 -151 Q-21 -100 -23 -40 L23 -40 Q21 -100 20 -151 Q0 -158 -20 -151Z" fill="#fff"/>
          <path class="shirt" d="M3 -152 L13 -152 L8 -138Z"/><rect x="12" y="-131" width="7" height="6" fill="#0f204b"/></g>
        ${head(SKIN, '#9a7245')}
        <g class="acc a-military"><path d="M-18 -189 Q-6 -207 18 -199 Q27 -195 23 -190 Q4 -188 -18 -185Z" fill="#3c4a2f"/><rect x="11" y="-198" width="4" height="4" fill="#d4ae4a"/></g>
        <g class="acc a-lab"><rect x="8" y="-187" width="18" height="10" rx="2" fill="#9fdcff"/><rect x="-12" y="-183" width="20" height="3" fill="#5a7a8a"/></g>
        <g id="rifle" style="display:none">${RIFLE}<path id="flash" d="M72 0 L88 -7 L84 0 L90 7Z" fill="#ffc94d" style="display:none"/></g>
        <g id="arF"><rect class="sleeve" x="-6" y="-2" width="12" height="34" rx="6"/>
          <g id="foF"><rect class="fore" x="-5" y="0" width="10" height="31" rx="5"/><circle class="hand" cy="32" r="6"/>
          <g class="acc a-lab"><rect x="-5.5" y="24" width="11" height="6" rx="2" fill="#f4c430"/></g>
          <g id="item">
            <g id="itCup" style="display:none"><rect x="-7" y="-17" width="14" height="16" rx="2" fill="#fff"/><rect x="7" y="-13" width="5" height="8" fill="none" stroke="#fff" stroke-width="3"/></g>
            <g id="itKey" style="display:none"><circle cx="-2" cy="-4" r="5" fill="#d4ae4a"/><rect x="2" y="-5.5" width="16" height="4" fill="#d4ae4a"/></g>
            <g id="itPen" style="display:none"><rect x="-3" y="-20" width="6" height="18" rx="2" fill="#1f4fa0"/></g>
            <g id="itNote" style="display:none">${R(-13, -24, 26, 24, '#ffc94d')}</g>
          </g></g></g>
      </g>
    </g>`;
  }

  function buildFg() {
    let s = '';
    // bakeri: disk + kunde
    s += `${R(1440, 472, 290, 88, '#9a6543', 'rx="3"')}${R(1434, 466, 302, 10, '#5d3b26', 'rx="2"')}
      ${R(1450, 492, 270, 3, '#7a4e33', 'data-sk="fill"')}${R(1450, 520, 270, 3, '#7a4e33', 'data-sk="fill"')}
      ${R(1500, 426, 140, 40, '#c8eaf3')}`;
    for (let i = 0; i < 4; i++) s += `<circle cx="${1518 + i * 34}" cy="452" r="12" fill="#e09a4b"/><ellipse cx="${1518 + i * 34}" cy="446" rx="6" ry="3" fill="#fff6e6" data-sk="fill"/>`;
    s += `${R(1448, 438, 44, 28, '#2e3238', 'rx="2"')}${R(1454, 443, 32, 10, '#7fd1a8', 'data-sk="fill"')}`;
    s += npc(1780, GA, { face: -1, shirt: '#6caa5e', pants: '#40465a', hair: '#2d2219', armF: -40, foreF: -40 });
    s += `<g id="custCup" opacity="0" transform="translate(1726,466)">
      <rect x="-7" y="-17" width="14" height="16" rx="2" fill="#fff"/>
      <circle cx="-22" cy="-8" r="10" fill="#e09a4b"/></g>
      <g id="thanks" opacity="0" transform="translate(1790,330)">
      ${R(-46, -30, 94, 40, '#fff', 'rx="6"')}<path d="M0 8 L-4 24 L14 8Z" fill="#fff" data-sk="fill"/>
      ${T(1, -3, 'Takk!', 17, '#1d1a22', 'text-anchor="middle" font-weight="700"')}</g>`;
    // skog: busker foran
    s += [2990, 3260, 3540, 3860].map(x => bush(x, GA, .75, '#55a044')).join('');
    // fengsel: sprinkler + celledør
    let bars = '';
    for (let x = 5052; x < 5190; x += 15) bars += R(x, 330, 6, 218, '#3d4249', 'data-sk="fill"');
    let door = '';
    for (let x = 4904; x < 5044; x += 15) door += R(x, 330, 6, 218, '#3d4249', 'data-sk="fill"');
    s += `${bars}${R(4886, 324, 308, 9, '#3d4249')}${R(4886, 324, 8, 224, '#3d4249')}${R(5188, 324, 6, 224, '#3d4249')}
      <g id="cellDoor" transform="translate(140,0)">${door}${R(4898, 410, 150, 7, '#3d4249', 'data-sk="fill"')}${R(4898, 520, 150, 7, '#3d4249', 'data-sk="fill"')}</g>
      ${R(4878, 448, 20, 28, '#2b2f36', 'rx="2"')}<rect id="lockLed" x="4885" y="453" width="6" height="6" fill="#4cd07d"/>
      <g id="lockTag" opacity="0" transform="translate(4888,404)">${R(-30, -18, 60, 26, '#e0332f', 'rx="3"')}
      ${T(0, 1, 'LÅST', 14, '#fff', 'text-anchor="middle" font-weight="700"')}</g>`;
    // DNV: labbenk
    s += `${R(6584, 472, 350, 10, '#e8ecef', 'rx="2"')}${R(6594, 482, 330, 78, '#c9d4de')}
      ${R(6604, 492, 150, 28, '#b6c3cf', 'rx="2"')}${R(6764, 492, 150, 28, '#b6c3cf', 'rx="2"')}
      ${R(6604, 526, 150, 28, '#b6c3cf', 'rx="2"')}${R(6764, 526, 150, 28, '#b6c3cf', 'rx="2"')}
      <g><path d="M6612 472 H6660 V464 H6612Z" fill="#2d3a4a"/>${R(6640, 410, 9, 56, '#2d3a4a')}
      <path d="M6644 414 L6616 432 L6622 438 L6648 424Z" fill="#3d4d60"/>${R(6610, 430, 22, 8, '#2d3a4a', 'rx="2" transform="rotate(-30 6620 434)"')}
      ${R(6612, 446, 30, 4, '#8fa3b5', 'data-sk="fill"')}</g>
      ${R(6680, 462, 84, 10, '#f4f4f4', 'rx="1"')}`;
    for (let i = 0; i < 5; i++) {
      s += `${R(6792 + i * 18, 438, 12, 34, '#eef8fc', 'rx="1"')}${R(6793 + i * 18, 454, 10, 17, '#5fc0ee', 'data-sk="fill"')}${R(6791 + i * 18, 434, 14, 6, ['#e0332f', '#3e8db5', '#2a8a4a', '#f4c430', '#7b5bbf'][i], 'data-sk="fill"')}`;
    }
    s += `${R(6890, 424, 34, 48, '#eef8fc', 'rx="2"')}${R(6892, 446, 30, 12, '#5fc0ee', 'data-sk="fill"')}${R(6892, 458, 30, 12, '#8a6a4a', 'data-sk="fill"')}`;
    for (let i = 0; i < 5; i++) s += `<rect id="spec${i}" x="0" y="0" width="7" height="4" fill="${i % 2 ? '#c0784a' : '#a85d3d'}"/>`;
    // VGS: pult med tastatur
    s += `${R(8560, 692, 240, 10, '#b5845a', 'rx="2"')}${R(8572, 702, 8, 59, '#8a613f')}${R(8780, 702, 8, 59, '#8a613f')}
      ${R(8600, 686, 64, 6, '#3a3f46', 'rx="1"')}${R(8250, 702, 140, 10, '#b5845a', 'rx="2"')}${R(8262, 712, 8, 49, '#8a613f')}${R(8372, 712, 8, 49, '#8a613f')}
      ${R(9320, 668, 120, 10, '#b5845a', 'rx="2"')}${R(9330, 678, 8, 83, '#8a613f')}${R(9424, 678, 8, 83, '#8a613f')}
      <g>${R(9346, 628, 54, 36, '#1d2430', 'rx="2"')}${R(9352, 635, 26, 3, '#c3e88d', 'data-sk="fill"')}${R(9352, 643, 36, 3, '#7fc8f8', 'data-sk="fill"')}${R(9352, 651, 18, 3, '#ffcb6b', 'data-sk="fill"')}${R(9340, 664, 66, 4, '#8b93a1', 'rx="1"')}</g>`;
    // NTNU: studenter som koder
    const studs = [
      [9990, '#e0673a', '#33405a', '#2b1d15'], [10170, '#8c6bd8', '#2f3540', '#c79a5a'], [10350, '#3e9dd5', '#40465a', '#1d1410'],
    ];
    for (const [x, sh, pa, ha] of studs) {
      s += `${R(x - 44, GB - 52, 46, 8, '#55657a', 'rx="3"')}${R(x - 25, GB - 44, 8, 44, '#55657a')}`;
      s += npc(x - 12, GB, { sit: 1, shirt: sh, pants: pa, hair: ha, armF: -55, foreF: -35, armB: -48, foreB: -42 });
      s += `${R(x + 20, GB - 92, 130, 10, '#c09264', 'rx="2"')}${R(x + 30, GB - 82, 8, 82, '#9a6f47')}${R(x + 134, GB - 82, 8, 82, '#9a6f47')}
        <g>${R(x + 46, GB - 132, 58, 40, '#1d2430', 'rx="2"')}
        ${[[6, 30, '#7fc8f8'], [12, 36, '#c3e88d'], [12, 22, '#ffcb6b'], [6, 40, '#f07178']].map(([dx, w, c], j) => R(x + 46 + dx, GB - 126 + j * 8, w, 3, c, 'data-sk="fill"')).join('')}
        ${R(x + 40, GB - 93, 70, 4, '#8b93a1', 'rx="1"')}</g>`;
    }
    s += bush(11420, GB, .8);
    return s;
  }

  src.innerHTML = `<g id="root">
    <g id="clouds">${buildClouds()}</g>
    <g id="hills">${buildHills()}</g>
    <g id="mid">${buildMid()}</g>
    ${buildChar()}
    <g id="fg">${buildFg()}</g>
  </g>`;

  /* ------------------------------------------------------------------ */
  /*  Rasterisering                                                      */
  /* ------------------------------------------------------------------ */
  const $ = id => document.getElementById(id);
  const mkCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + .5) / 16);
  const BASE = new DOMMatrix([1 / U, 0, 0, 1 / U, -X0 / U, -Y0 / U]);
  const hex2rgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };

  const chainOf = e => { const a = []; for (let n = e; n && n.id !== 'root'; n = n.parentNode) a.push(n); return a.reverse(); };
  const ownMat = n => {
    const tl = n.transform && n.transform.baseVal;
    return tl && tl.numberOfItems ? DOMMatrix.fromMatrix(tl.consolidate().matrix) : null;
  };
  function matOf(e) { let m = new DOMMatrix(); for (const n of chainOf(e)) { const o = ownMat(n); if (o) m = m.multiply(o); } return m; }
  function opOf(e) { let o = 1; for (const n of chainOf(e)) { const a = n.getAttribute('opacity'); if (a !== null) o *= +a; } return o; }

  function styleOf(e) {
    const cs = getComputedStyle(e);
    const col = v => (!v || v === 'none' || v.startsWith('url')) ? null : v;
    return {
      fill: col(cs.fill), stroke: col(cs.stroke), sw: parseFloat(cs.strokeWidth) || 1,
      fo: parseFloat(cs.fillOpacity), so: parseFloat(cs.strokeOpacity), cap: cs.strokeLinecap,
    };
  }
  function pathOf(e) {
    const t = e.tagName, n = a => parseFloat(e.getAttribute(a)) || 0;
    if (t === 'path') return e._p || (e._p = new Path2D(e.getAttribute('d') || ''));
    const p = new Path2D();
    if (t === 'rect') {
      const w = n('width'), h = n('height'), r = Math.min(n('rx') || n('ry'), w / 2, h / 2);
      if (r > 0 && p.roundRect) p.roundRect(n('x'), n('y'), w, h, r); else p.rect(n('x'), n('y'), w, h);
    } else if (t === 'circle') p.arc(n('cx'), n('cy'), n('r'), 0, Math.PI * 2);
    else if (t === 'ellipse') p.ellipse(n('cx'), n('cy'), n('rx'), n('ry'), 0, 0, Math.PI * 2);
    else return null;
    return p;
  }
  function paint(c, e, st) {
    const p = pathOf(e);
    if (!p) return;
    const fa = e.getAttribute('fill');
    const fill = fa ? (fa === 'none' || fa.startsWith('url') ? null : fa) : st.fill;
    if (fill) { c.fillStyle = fill; c.fill(p); }
    if (st.stroke) {
      c.strokeStyle = st.stroke; c.lineWidth = Math.max(st.sw, U * 1.05);
      c.lineCap = st.cap || 'butt'; c.lineJoin = 'round'; c.stroke(p);
    }
  }

  /* skarpe kanter (terskel på dekning), mørkt omriss og dithered skygge */
  let opBuf = new Uint8Array(1);
  /* behandler et utsnitt (rx,ry,w,h) av et bilde med bredde SWD */
  function processRegion(d, SWD, rx, ry, w, h, outline, shadeIt) {
    const n = w * h;
    if (opBuf.length < n) opBuf = new Uint8Array(n);
    const op = opBuf;
    let y0 = h, y1 = -1;
    for (let y = 0; y < h; y++) {
      let k = ((ry + y) * SWD + rx) * 4 + 3, i = y * w;
      for (let x = 0; x < w; x++, k += 4, i++) {
        if (d[k] >= 128) { op[i] = 1; d[k] = 255; if (y < y0) y0 = y; y1 = y; }
        else { op[i] = 0; d[k] = 0; }
      }
    }
    if (y1 < 0) return false;
    if (shadeIt) {
      const span = Math.max(1, y1 - y0);
      for (let y = y0; y <= y1; y++) {
        const t = (y - y0) / span;
        if (t <= .58 && t >= .14) continue;
        for (let x = 0; x < w; x++) {
          if (!op[y * w + x]) continue;
          const b = BAYER[(y & 3) * 4 + (x & 3)];
          let f = 1;
          if (t > .58 && b < (t - .58) / .42 * .75) f = .86;
          else if (t < .14 && b < (.14 - t) / .14 * .6) f = 1.1;
          if (f !== 1) { const k = ((ry + y) * SWD + rx + x) * 4; d[k] = Math.min(255, d[k] * f); d[k + 1] = Math.min(255, d[k + 1] * f); d[k + 2] = Math.min(255, d[k + 2] * f); }
        }
      }
    }
    if (outline) {
      for (let y = y0; y <= y1; y++) for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (!op[i]) continue;
        if (x === 0 || x === w - 1 || y === 0 || y === h - 1 || !op[i - 1] || !op[i + 1] || !op[i - w] || !op[i + w]) {
          const k = ((ry + y) * SWD + rx + x) * 4; d[k] *= .58; d[k + 1] *= .58; d[k + 2] *= .6;
        }
      }
    }
    return true;
  }
  const processImg = (img, w, h, outline, shadeIt) => processRegion(img.data, w, 0, 0, w, h, outline, shadeIt);

  /* Statiske former tegnes inn i et atlas (mange former side om side), og hele atlaset
     leses tilbake på én gang. Det er mye raskere enn å lese tilbake hver form for seg. */
  const AW = 2048, AH = 2048;
  const atlas = mkCanvas(AW, AH);
  const actx = atlas.getContext('2d', { willReadFrequently: true });
  let jobs = [], shX = 0, shY = 0, shH = 0;

  function flush(lctx) {
    if (!jobs.length) return;
    const tiles = jobs.filter(j => j.tile);
    if (tiles.length) {
      const img = actx.getImageData(0, 0, AW, Math.min(AH, shY + shH));
      for (const j of tiles) j.ok = processRegion(img.data, AW, j.ax, j.ay, j.w, j.h, j.outline, j.shade);
      actx.putImageData(img, 0, 0);
    }
    for (const j of jobs) {
      if (j.tile) {
        if (!j.ok) continue;
        lctx.globalAlpha = j.alpha; lctx.drawImage(atlas, j.ax, j.ay, j.w, j.h, j.px0, j.py0, j.w, j.h);
      } else {
        lctx.setTransform(BASE.multiply(j.m)); lctx.globalAlpha = j.alpha; paint(lctx, j.e, j.st);
        lctx.setTransform(1, 0, 0, 1, 0, 0);
      }
    }
    lctx.globalAlpha = 1;
    actx.setTransform(1, 0, 0, 1, 0, 0); actx.clearRect(0, 0, AW, AH);
    jobs = []; shX = 0; shY = 0; shH = 0;
  }

  function rasterLeaf(lctx, e, outlineOK) {
    if (e.tagName === 'path' && !e.getAttribute('d')) return;
    const st = styleOf(e);
    const fa = e.getAttribute('fill');
    const hasFill = fa ? !(fa === 'none' || fa.startsWith('url')) : !!st.fill;
    if (!hasFill && !st.stroke) return;
    const alpha = opOf(e) * (hasFill ? st.fo : st.so);
    if (alpha < .03) return;
    const m = matOf(e);
    let bb;
    try { bb = e.getBBox(); } catch (err) { return; }
    const pad = st.stroke ? Math.max(st.sw, U) : 0;
    let mnx = 1e9, mny = 1e9, mxx = -1e9, mxy = -1e9;
    for (const [x, y] of [[bb.x - pad, bb.y - pad], [bb.x + bb.width + pad, bb.y - pad], [bb.x - pad, bb.y + bb.height + pad], [bb.x + bb.width + pad, bb.y + bb.height + pad]]) {
      const p = m.transformPoint(new DOMPoint(x, y));
      mnx = Math.min(mnx, p.x); mny = Math.min(mny, p.y); mxx = Math.max(mxx, p.x); mxy = Math.max(mxy, p.y);
    }
    const px0 = Math.floor((mnx - X0) / U) - 1, py0 = Math.floor((mny - Y0) / U) - 1;
    const px1 = Math.ceil((mxx - X0) / U) + 1, py1 = Math.ceil((mxy - Y0) / U) + 1;
    if (px1 < 0 || py1 < 0 || px0 > LW || py0 > LH) return;
    const w = px1 - px0, h = py1 - py0;
    const mode = e.getAttribute('data-sk');
    if (w > AW || h > AH / 2 || mode === 'none') { jobs.push({ e, st, m, alpha }); return; }
    // finn plass i atlaset (hyller)
    if (shX + w > AW) { shX = 0; shY += shH + 1; shH = 0; }
    if (shY + h > AH) { flush(lctx); }
    const ax = shX, ay = shY;
    shX += w + 1; shH = Math.max(shH, h);
    actx.save(); actx.setTransform(1, 0, 0, 1, 0, 0); actx.beginPath(); actx.rect(ax, ay, w, h); actx.clip();
    actx.setTransform(new DOMMatrix([1 / U, 0, 0, 1 / U, -X0 / U - px0 + ax, -Y0 / U - py0 + ay]).multiply(m));
    paint(actx, e, st);
    actx.restore();
    const solid = hasFill;
    jobs.push({ tile: true, ax, ay, w, h, px0, py0, alpha,
      outline: outlineOK && solid && mode !== 'fill' && w >= 7 && h >= 7, shade: solid && mode !== 'fill' && w >= 16 && h >= 16 });
  }
  function rasterGroup(lctx, g, outline, top = true) {
    for (const ch of g.children) {
      if (ch._dyn) continue;
      if (ch.tagName === 'g') rasterGroup(lctx, ch, outline, false);
      else if (ch.tagName !== 'text') rasterLeaf(lctx, ch, outline);
    }
    if (top) flush(lctx);
  }

  /* bakken: gress / fortau med sikksakk-jord under, tegnet piksel for piksel */
  function drawGround(lctx) {
    const r0 = (GA - Y0) / U, rows = LH - r0;
    const img = lctx.createImageData(LW, rows), d = img.data;
    const P = {
      g: ['#b4ea6a', '#6dbb3c', '#4a8f2a', '#b5743f', '#8e552b'],
      w: ['#f3ead6', '#ddd0b6', '#b9aa8c', '#a39684', '#86796a'],
      a: ['#c3c6c6', '#a2a5a6', '#808385', '#8b8277', '#6e665c'],
    };
    const pal = Object.fromEntries(Object.entries(P).map(([k, v]) => [k, v.map(hex2rgb)]));
    const zones = [[-3000, 950, 'g', GA], [950, 2150, 'w', GA], [2150, 2900, 'a', GA], [2900, 4150, 'g', GA], [4150, 5600, 'a', GA],
      [5600, EDGE, 'w', GA], [EDGE, 9550, 'g', GB], [9550, 14000, 'w', GB]];
    const col = x => Math.round((x - X0) / U);
    const put = (c, r, rgb) => { const k = (r * LW + c) * 4; d[k] = rgb[0]; d[k + 1] = rgb[1]; d[k + 2] = rgb[2]; d[k + 3] = 255; };
    for (const [a, b, type, gy] of zones) {
      const c0 = Math.max(0, col(a)), c1 = Math.min(LW, col(b)), top = (gy - Y0) / U - r0, p = pal[type];
      for (let c = c0; c < c1; c++) {
        for (let r = top; r < rows; r++) {
          const dr = r - top;
          let k;
          if (dr === 0) k = p[0];
          else if (type === 'g' && dr < 6) k = (dr === 1 && (c % 7 === 0)) ? p[0] : p[1];
          else if (type === 'g' && dr < 9 && (c % 8) < (dr === 6 ? 7 : dr === 7 ? 5 : 3)) k = p[2];
          else if (type !== 'g' && dr < 6) k = dr === 5 ? p[2] : ((c % 14) === 0 ? p[2] : p[1]);
          else {
            const zz = (dr + Math.abs((c % 16) - 8)) % 12;
            k = zz < 4 ? p[4] : p[3];
            if (((c * 7 + dr * 13) % 53) === 0) k = p[2];
          }
          put(c, r, k);
        }
      }
    }
    // skrenten der man hopper ned
    const ce = col(EDGE), cliff = hex2rgb('#8a5a32'), cliff2 = hex2rgb('#6d4424'), cliffT = hex2rgb('#a87445');
    for (let c = ce - 8; c < ce; c++) for (let r = 0; r < rows; r++) put(c, r, c === ce - 1 ? cliff2 : (r + c * 3) % 11 < 2 ? cliff2 : r % 6 === 0 ? cliffT : cliff);
    lctx.putImageData(img, 0, r0);
  }

  /* tekst flyttes til et eget SVG-lag i pikselfont */
  const textSync = [];
  for (const t of [...src.querySelectorAll('text')]) {
    const m = matOf(t);
    const anc = t.closest('#thanks,#lockTag');
    t.setAttribute('transform', `matrix(${m.a} ${m.b} ${m.c} ${m.d} ${m.e} ${m.f})`);
    lab.appendChild(t);
    if (anc) textSync.push([t, anc]);
  }

  /* det som beveger seg tegnes på nytt hvert bilde */
  const DYN_MID = [...WALKERS.map(w => w.id), 'boom', 'hits', 'rackRifle', 'noteA', 'noteB', 'newNote', 'char'];
  const DYN_FG = ['cellDoor', 'lockLed', 'lockTag', 'custCup', 'thanks', 'spec0', 'spec1', 'spec2', 'spec3', 'spec4'];
  const dynRoot = id => {
    const e = $(id);
    e._dyn = true;
    let x0 = -1e9, x1 = 1e9;
    if (id !== 'char' && !id.startsWith('walker')) {
      const bb = e.getBBox(), m = matOf(e);
      const a = m.transformPoint(new DOMPoint(bb.x, bb.y)), b = m.transformPoint(new DOMPoint(bb.x + bb.width, bb.y));
      x0 = Math.min(a.x, b.x) - 250; x1 = Math.max(a.x, b.x) + 250;
    }
    return { e, pm: matOf(e.parentNode), x0, x1 };
  };
  const dynMid = DYN_MID.map(dynRoot), dynFg = DYN_FG.map(dynRoot);
  WALKERS.forEach((w, i) => { dynMid[i].x0 = w.x0 - 60; dynMid[i].x1 = w.x1 + 60; });

  const t0 = performance.now();
  // bygges på CPU-canvas (billig å kopiere mange små biter inn), så flyttes hvert lag én gang til GPU
  const cpuLayer = () => { const c = mkCanvas(LW, LH); return [c, c.getContext('2d', { willReadFrequently: true })]; };
  const toGpu = c => { const g = mkCanvas(LW, LH); g.getContext('2d').drawImage(c, 0, 0); return g; };
  const [cl, clx] = cpuLayer(), [hl, hlx] = cpuLayer(), [sl, stx] = cpuLayer(), [fl, flx] = cpuLayer();
  rasterGroup(clx, $('clouds'), false);
  rasterGroup(hlx, $('hills'), false);
  drawGround(stx);
  rasterGroup(stx, $('mid'), true);
  rasterGroup(flx, $('fg'), true);
  const cloudsC = toGpu(cl), hillsC = toGpu(hl), staticC = toGpu(sl), fgC = toGpu(fl);
  window.__rasterMs = Math.round(performance.now() - t0);

  /* ------------------------------------------------------------------ */
  /*  Oppslag                                                            */
  /* ------------------------------------------------------------------ */
  const el = {};
  ['char', 'upB', 'up', 'legs', 'thF', 'shF', 'thB', 'shB', 'arF', 'foF', 'arB', 'foB',
    'rifle', 'flash', 'item', 'itCup', 'itKey', 'itPen', 'itNote', 'boom', 'hits', 'rackRifle', 'custCup', 'thanks',
    'cellDoor', 'lockLed', 'lockTag', 'noteA', 'noteB', 'newNote',
    'code0', 'code1', 'code2', 'code3', 'f0', 'f1', 'f2', 'f3'].forEach(id => el[id] = $(id));
  const specs = [0, 1, 2, 3, 4].map(i => $('spec' + i));
  const walkers = WALKERS.map(w => ({ ...w, el: $(w.id), legs: [...$(w.id).querySelectorAll('.wleg')], arms: [...$(w.id).querySelectorAll('.warm')] }));
  const flocks = [0, 1, 2, 3, 4, 5].map(i => ({ x: 600 + i * 2000, y: 100 + (i * 37) % 90, sp: 26 + (i * 7) % 14 }));
  const SMOKE = [[-187, 300, 1], [1807, 226, 1], [2690, 518, .5], [1430, 452, .45]];
  const cards = [...document.querySelectorAll('.card')];
  const navBtns = [...document.querySelectorAll('.chapters button')];

  const CODE_NO = ['# IT2: mitt spill', 'import pygame', 'for fiende in fiender:', '  fiende.flytt()'];
  const CODE_EN = ['# IT2: my game', 'import pygame', 'for enemy in enemies:', '  enemy.move()'];
  let CODE = CODE_NO;
  const FORM = ['R1:  f(x) = x² − 4x + 3', "f′(x) = 2x − 4 = 0 ⇒ x = 2", 'R2:  ∫ sin x dx = −cos x + C', 'lim (1 + 1/n)ⁿ = e'];
  let CODE_LEN = 0;

  /* engelsk tekst på skilt og tavler (navn som DNV, NTNU og Cyberforsvaret står som de er) */
  const LABEL_EN = {
    'Arbeid →': 'Work →', 'Utdanning ↘': 'Education ↘', 'bakeri · kafé · Rykkinn': 'bakery · café · Rykkinn',
    'ILA FENGSEL': 'ILA PRISON', 'og forvaringsanstalt': 'and detention centre', 'AVDELING A': 'UNIT A',
    'høysikkerhet': 'high security', 'BIOLABORATORIUM': 'BIOLOGY LAB', 'Bunnfauna': 'Benthos',
    'AVTREKK': 'FUME HOOD', 'UTDANNING ↓': 'EDUCATION ↓', 'SANDVIKA VIDEREGÅENDE SKOLE': 'SANDVIKA UPPER SECONDARY',
    'print("hei")': 'print("hi")', 'Informatikk · Trondheim': 'Informatics · Trondheim',
    'Din bedrift? →': 'Your company? →', 'Takk!': 'Thanks!', 'LÅST': 'LOCKED',
  };
  const labTexts = [...lab.querySelectorAll('text')].filter(t => !t.id).map(t => [t, t.textContent]);
  function applyLang(l) {
    const en = l === 'en';
    labTexts.forEach(([t, no]) => { t.textContent = en ? (LABEL_EN[no] ?? no) : no; });
    CODE = en ? CODE_EN : CODE_NO;
    CODE_LEN = CODE.reduce((a, s) => a + s.length, 0);
    el.code0 && CODE.forEach((_, i) => { el['code' + i].textContent = ''; });
  }
  applyLang(window.LANG);
  addEventListener('langchange', e => applyLang(e.detail));

  /* ------------------------------------------------------------------ */
  /*  Størrelse                                                          */
  /* ------------------------------------------------------------------ */
  let W = 0, H = 0, PX = 3, CW = 1, CH = 1, dynC, dctx, skyC, skyX, skyKey = '';
  function resize() {
    W = innerWidth; H = innerHeight;
    PX = clamp(Math.round(Math.min(H / 270, W / 250)), 2, 6);
    CW = Math.ceil(W / PX); CH = Math.ceil(H / PX);
    canvas.width = CW; canvas.height = CH;
    canvas.style.width = CW * PX + 'px'; canvas.style.height = CH * PX + 'px';
    ctx.imageSmoothingEnabled = false;
    dynC = mkCanvas(CW, CH); dctx = dynC.getContext('2d', { willReadFrequently: true });
    skyC = mkCanvas(CW, CH); skyX = skyC.getContext('2d'); skyKey = '';
    track.style.height = (TOTAL + H) + 'px';
  }
  addEventListener('resize', resize);
  resize();

  function paintSky(a, b) {
    const img = skyX.createImageData(CW, CH), d = img.data, N = 7;
    const A = hex2rgb(a), B = hex2rgb(b);
    const cols = Array.from({ length: N }, (_, i) => A.map((v, j) => Math.round(lerp(v, B[j], i / (N - 1)))));
    for (let y = 0; y < CH; y++) {
      const f = clamp(y / (CH * .78)) * (N - 1), i = Math.min(N - 2, Math.floor(f)), fr = f - i;
      for (let x = 0; x < CW; x++) {
        const c = BAYER[(y & 3) * 4 + (x & 3)] < fr ? cols[i + 1] : cols[i], k = (y * CW + x) * 4;
        d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; d[k + 3] = 255;
      }
    }
    skyX.putImageData(img, 0, 0);
  }
  function blit(c, sx, sy) {
    let dx = 0, dy = 0, w = CW, h = CH;
    if (sx < 0) { dx = -sx; w += sx; sx = 0; }
    if (sy < 0) { dy = -sy; h += sy; sy = 0; }
    w = Math.min(w, c.width - sx); h = Math.min(h, c.height - sy);
    if (w > 0 && h > 0) ctx.drawImage(c, sx, sy, w, h, dx, dy, w, h);
  }

  /* tegn et levende SVG-tre direkte (brukes for figuren og det som beveger seg) */
  let VER = 0;
  function drawTree(c, e, m) {
    const tag = e.tagName;
    if (tag === 'text') return;
    if (e.style.display === 'none') return;
    if (e._dv !== VER) { e._disp = getComputedStyle(e).display; e._dv = VER; }
    if (e._disp === 'none') return;
    const op = e.getAttribute('opacity');
    if (op !== null && +op < .5) return;
    const o = ownMat(e);
    if (o) m = m.multiply(o);
    if (tag === 'g') { for (const ch of e.children) drawTree(c, ch, m); return; }
    if (e._sv !== VER) { e._st = styleOf(e); e._sv = VER; }
    c.setTransform(m);
    paint(c, e, e._st);
  }
  function drawLayer(list, VIEW, camX, vw) {
    dctx.setTransform(1, 0, 0, 1, 0, 0);
    dctx.clearRect(0, 0, CW, CH);
    let any = false;
    for (const r of list) {
      if (r.x1 < camX || r.x0 > camX + vw) continue;
      drawTree(dctx, r.e, VIEW.multiply(r.pm));
      any = true;
    }
    if (!any) return;
    dctx.setTransform(1, 0, 0, 1, 0, 0);
    const img = dctx.getImageData(0, 0, CW, CH);
    if (processImg(img, CW, CH, true, false)) { dctx.putImageData(img, 0, 0); ctx.drawImage(dynC, 0, 0); }
  }

  /* ------------------------------------------------------------------ */
  /*  Positur                                                            */
  /* ------------------------------------------------------------------ */
  let walkBlend = 0, facing = 1, lastX = null, lastOutfit = null, poofT = -9, poofX = 0, poofY = 0;

  function computePose(st, time) {
    const A = st.amp * walkBlend, ph = st.x * 0.04, sn = Math.sin(ph), cs = Math.cos(ph);
    const p = {
      thF: -sn * 28 * A, thB: sn * 28 * A,
      shF: 34 * Math.max(0, cs) * A, shB: 34 * Math.max(0, -cs) * A,
      arF: -sn * 22 * A + 4, foF: -12, arB: sn * 22 * A + 4, foB: -12,
      bodyY: -Math.abs(cs) * 3 * A, rot: 0, rifle: null, item: null, flash: false,
    };
    const t = st.t;
    const carry = { x: 6, y: -118, r: -32 };
    switch (st.pose) {
      case 'rifle':
        p.arF = -50; p.foF = -78; p.arB = -24; p.foB = -86; p.rifle = carry; break;
      case 'aim': {
        const k = env(t, .25, .2);
        p.arF = lerp(-50, -84, k); p.foF = lerp(-78, -6, k); p.arB = lerp(-24, -62, k); p.foB = lerp(-86, -72, k);
        p.rifle = { x: lerp(6, 14, k), y: lerp(-118, -147, k), r: lerp(-32, 0, k) };
        p.flash = (t > .45 && t < .5) || (t > .6 && t < .65);
        break;
      }
      case 'drop': {
        const k = t < .5 ? ease(t / .5) : 1 - ease((t - .5) / .5);
        p.rot = 22 * k;
        p.arF = lerp(-50, -20, k); p.foF = lerp(-78, -30, k); p.arB = lerp(-24, 4, Math.min(1, k * 2)); p.foB = lerp(-86, -12, Math.min(1, k * 2));
        if (t < .55) p.rifle = { x: lerp(6, 40, k), y: lerp(-118, -84, k), r: lerp(-32, -80, k) };
        else { p.arF = lerp(4, -20, k); p.foF = lerp(-12, -30, k); }
        break;
      }
      case 'serve': {
        const k = env(t, .45, .25);
        p.arF = lerp(4, -76, k); p.foF = lerp(-12, -14, k);
        if (t < .62) p.item = 'itCup';
        break;
      }
      case 'lock': {
        const k = env(t, .2, .15);
        p.arF = lerp(4, -45, k); p.foF = lerp(-12, -30, k);
        if (t > .55 && t < .72) p.foF += -Math.sin((t - .55) / .17 * Math.PI) * 18;
        p.item = 'itKey';
        break;
      }
      case 'sit': {
        const k = env(t, .14, .1);
        p.bodyY = 36 * k;
        p.thF = -86 * k; p.thB = -82 * k; p.shF = 86 * k; p.shB = 82 * k;
        p.arF = lerp(4, -60, k); p.foF = lerp(-12, -38, k) + Math.sin(t * 70) * 7 * k;
        p.arB = lerp(4, -50, k); p.foB = lerp(-12, -44, k);
        break;
      }
      case 'type': {
        const k = env(t, .15, .12);
        p.arF = lerp(4, -46, k); p.foF = lerp(-12, -46, k) + Math.sin(time * 22) * 5 * k;
        p.arB = lerp(4, -40, k); p.foB = lerp(-12, -50, k) + Math.sin(time * 22 + 2) * 5 * k;
        break;
      }
      case 'write': {
        const k = env(t, .15, .12);
        p.arF = lerp(4, -128, k); p.foF = lerp(-12, -22, k) + Math.sin(t * 45) * 7 * k;
        p.item = k > .5 ? 'itPen' : null;
        break;
      }
      case 'postit': {
        const k = env(t, .14, .12);
        p.arF = lerp(4, -134, k); p.foF = lerp(-12, -4, k);
        if (t < .32 && k > .3) p.item = 'itNote';
        break;
      }
      case 'jump': {
        const k = Math.sin(Math.PI * t);
        p.arF = -150 * k + 4; p.arB = -130 * k + 4; p.foF = -10; p.foB = -10;
        p.thF = -38 * k; p.shF = 55 * k; p.thB = -8 * k; p.shB = 45 * k;
        break;
      }
      case 'wave': {
        const k = ease(clamp(t / .5));
        p.arF = lerp(4, -165, k); p.foF = lerp(-12, -20 + Math.sin(time * 7) * 25, k);
        break;
      }
    }
    if (st.rifle && !p.rifle && st.pose !== 'drop') p.rifle = carry;
    return p;
  }

  /* ------------------------------------------------------------------ */
  /*  Render                                                             */
  /* ------------------------------------------------------------------ */
  const tf = (e, v) => { if (e._t !== v) { e._t = v; e.setAttribute('transform', v); } };
  const show = (e, on) => { const v = on ? '' : 'none'; if (e.style.display !== v) e.style.display = v; };
  const setOp = (e, v) => { v = +v.toFixed(3); if (e._o !== v) { e._o = v; e.setAttribute('opacity', v); } };
  const setText = (e, v) => { if (e.textContent !== v) e.textContent = v; };
  const mix = (a, b, t) => { const A = hex2rgb(a), B = hex2rgb(b); return '#' + A.map((v, i) => Math.round(lerp(v, B[i], t)).toString(16).padStart(2, '0')).join(''); };

  let cur = scrollY, activeScene = '';
  const qs = new URLSearchParams(location.search);
  const DBG = qs.has('u') ? +qs.get('u') : null; // ?u=1234 viser et bestemt punkt (for testing)
  if (DBG !== null) cur = DBG;

  function frame(now) {
    const time = now / 1000;
    const target = clamp(DBG ?? scrollY, 0, TOTAL);
    cur += (target - cur) * 0.14;
    if (Math.abs(target - cur) < .05) cur = target;
    const u = cur;
    const st = stateAt(u);

    const vel = lastX === null ? 0 : st.x - lastX;
    lastX = st.x;
    walkBlend += ((Math.abs(vel) > .15 ? 1 : 0) - walkBlend) * 0.18;
    if (st.seg.k !== 'walk') facing = 1;
    else if (vel > .15) facing = 1;
    else if (vel < -.15) facing = -1;

    /* kamera (i hele piksler) */
    const vw = CW * U;
    const ratio = lerp(.5, .36, ease(clamp(u / 700)));
    const camX = st.x - vw * ratio;
    const camTop = st.camG - .79 * CH * U;
    const ox = Math.round((camX - X0) / U), oy = Math.round((camTop - Y0) / U);
    const VIEW = new DOMMatrix([1 / U, 0, 0, 1 / U, -X0 / U - ox, -Y0 / U - oy]);
    const toPx = (wx, wy) => [Math.round((wx - X0) / U - ox), Math.round((wy - Y0) / U - oy)];

    /* figur */
    const p = computePose(st, time);
    tf(el.char, `translate(${snap(st.x, X0)},${snap(st.y, Y0)}) scale(${facing},1)`);
    const by = Math.round(p.bodyY / U) * U;
    const upT = `translate(0,${by}) rotate(${p.rot.toFixed(1)},0,-88)`;
    tf(el.up, upT); tf(el.upB, upT);
    tf(el.legs, `translate(0,${by})`);
    tf(el.thF, `translate(3,-88) rotate(${p.thF.toFixed(1)})`);
    tf(el.shF, `translate(0,42) rotate(${p.shF.toFixed(1)})`);
    tf(el.thB, `translate(-3,-88) rotate(${p.thB.toFixed(1)})`);
    tf(el.shB, `translate(0,42) rotate(${p.shB.toFixed(1)})`);
    tf(el.arF, `translate(2,-142) rotate(${p.arF.toFixed(1)})`);
    tf(el.foF, `translate(0,30) rotate(${p.foF.toFixed(1)})`);
    tf(el.arB, `translate(-3,-142) rotate(${p.arB.toFixed(1)})`);
    tf(el.foB, `translate(0,30) rotate(${p.foB.toFixed(1)})`);
    show(el.rifle, !!p.rifle);
    if (p.rifle) tf(el.rifle, `translate(${p.rifle.x.toFixed(1)},${p.rifle.y.toFixed(1)}) rotate(${p.rifle.r.toFixed(1)})`);
    show(el.flash, p.flash);
    ['itCup', 'itKey', 'itPen', 'itNote'].forEach(k => show(el[k], p.item === k));
    tf(el.item, `translate(0,32) rotate(${(-(p.rot + p.arF + p.foF)).toFixed(1)})`);

    if (st.o !== lastOutfit) {
      el.char.setAttribute('class', 'o-' + st.o);
      VER++;
      if (lastOutfit !== null) { poofT = time; poofX = st.x; poofY = st.y - 100; }
      lastOutfit = st.o;
    }

    /* folk som går */
    for (const w of walkers) {
      const L = w.x1 - w.x0;
      const q = (time * w.speed + w.off * 97) % (2 * L);
      const x = q < L ? w.x0 + q : w.x1 - (q - L);
      tf(w.el, `translate(${snap(x, X0)},${w.gy}) scale(${q < L ? 1 : -1},1)`);
      const a = Math.sin(time * Math.PI / w.d) * 18;
      w.legs.forEach((g, i) => tf(g, `rotate(${(i ? -a : a).toFixed(1)})`));
      w.arms.forEach((g, i) => tf(g, `rotate(${(i ? a : -a).toFixed(1)})`));
    }

    /* verdens-animasjoner */
    tf(el.boom, `rotate(${(-82 * clamp((st.x - 2300) / 90)).toFixed(1)},2410,478)`);
    const ts = holdT('serve', u);
    setOp(el.custCup, ts >= .62 ? 1 : 0);
    setOp(el.thanks, ts > .7 ? 1 : 0);
    setOp(el.hits, holdT('aim', u) > .5 ? 1 : 0);
    setOp(el.rackRifle, holdT('drop', u) >= .55 ? 1 : 0);
    const tl = holdT('lock', u);
    tf(el.cellDoor, `translate(${snap(140 * (1 - ease(clamp((tl - .08) / .4))), 0)},0)`);
    el.lockLed.setAttribute('fill', tl > .64 ? '#ff4a3f' : '#4cd07d');
    setOp(el.lockTag, tl > .66 ? 1 : 0);
    const tsit = holdT('sit', u);
    specs.forEach((sp, i) => {
      const k = ease(clamp((tsit - .18 - i * .13) / .11));
      const x0 = 6690 + i * 15, y0 = 464, x1 = 6796 + i * 18, y1 = 450;
      sp.setAttribute('x', lerp(x0, x1, k).toFixed(1));
      sp.setAttribute('y', (lerp(y0, y1, k) - Math.sin(k * Math.PI) * 26).toFixed(1));
    });
    const tt = holdT('type', u);
    let n = Math.floor(clamp((tt - .12) / .74) * CODE_LEN);
    CODE.forEach((line, i) => {
      const take = Math.max(0, Math.min(line.length, n));
      n -= line.length;
      setText(el['code' + i], line.slice(0, take) + (take > 0 && take < line.length ? '█' : ''));
    });
    const tw = holdT('write', u);
    FORM.forEach((line, i) => {
      const k = clamp((tw - .14 - i * .18) / .16);
      setText(el['f' + i], line.slice(0, Math.round(k * line.length)));
    });
    const tp = holdT('postit', u);
    setOp(el.newNote, tp > .32 ? 1 : 0);
    const kA = ease(clamp((tp - .4) / .2)), kB = ease(clamp((tp - .58) / .2));
    tf(el.noteA, `translate(${lerp(10560, 10700, kA).toFixed(1)},${(lerp(676, 646, kA) - Math.sin(kA * Math.PI) * 18).toFixed(1)}) rotate(${(kA * 4 - 2).toFixed(1)})`);
    tf(el.noteB, `translate(${lerp(10712, 10900, kB).toFixed(1)},${(lerp(646, 642, kB) - Math.sin(kB * Math.PI) * 18).toFixed(1)}) rotate(${(kB * -5).toFixed(1)})`);
    for (const [t, a] of textSync) t.setAttribute('opacity', a.getAttribute('opacity') ?? 1);

    /* ---------- tegn bildet ---------- */
    let i = 0;
    while (i < SCENES.length - 1 && st.x >= SCENES[i + 1].x) i++;
    let sky1 = SCENES[i].sky[0], sky2 = SCENES[i].sky[1];
    const nxt = SCENES[i + 1];
    if (nxt) {
      const k = Math.round(clamp((st.x - (nxt.x - 300)) / 300) * 12) / 12;
      if (k > 0) { sky1 = mix(sky1, nxt.sky[0], k); sky2 = mix(sky2, nxt.sky[1], k); }
    }
    if (sky1 + sky2 !== skyKey) { skyKey = sky1 + sky2; paintSky(sky1, sky2); }
    ctx.drawImage(skyC, 0, 0);

    const lift = st.camG - GA;
    blit(cloudsC, Math.round((camX * .15 - (time * 5) % 1600 - X0) / U), oy - Math.round(lift * .95 / U));
    blit(hillsC, Math.round((camX * .45 - X0) / U), oy - Math.round(lift / U));
    blit(staticC, ox, oy);

    // røyk fra piper og damp
    for (const [sx, sy, sz] of SMOKE) {
      if (sx < camX - 100 || sx > camX + vw + 100) continue;
      for (let j = 0; j < 5; j++) {
        const age = (time * .32 + j / 5) % 1;
        const [qx, qy] = toPx(sx + age * 20 * sz + Math.sin(time * 2 + j) * 3, sy - age * 80 * sz);
        const r = Math.max(1, Math.round((2 + age * 4) * sz));
        ctx.fillStyle = `rgba(255,255,255,${(.85 * (1 - age)).toFixed(2)})`;
        ctx.fillRect(qx - r, qy - r, r * 2, r * 2);
      }
    }

    drawLayer(dynMid, VIEW, camX, vw);
    blit(fgC, ox, oy);
    drawLayer(dynFg, VIEW, camX, vw);

    // fugler
    ctx.fillStyle = '#25304d';
    for (const f of flocks) {
      const fx = f.x + ((time * f.sp + f.x) % 1600) - 800;
      if (fx < camX - 50 || fx > camX + vw + 50) continue;
      for (let b = 0; b < 3; b++) {
        const [bx, bY] = toPx(fx + b * 26 - (b === 2 ? 60 : 0), f.y + b * 9 + Math.sin(time + b) * 6 + lift);
        const up = (Math.floor(time * 5 + b) % 2) === 0;
        ctx.fillRect(bx - 2, bY + (up ? -1 : 1), 1, 1); ctx.fillRect(bx - 1, bY, 1, 1);
        ctx.fillRect(bx, bY + 1, 1, 1); ctx.fillRect(bx + 1, bY, 1, 1); ctx.fillRect(bx + 2, bY + (up ? -1 : 1), 1, 1);
      }
    }
    // "poff" ved klesbytte
    const pk = (time - poofT) / .5;
    if (pk >= 0 && pk < 1) {
      ctx.fillStyle = '#ffffff';
      for (let j = 0; j < 10; j++) {
        const a = j / 10 * Math.PI * 2, rr = (6 + pk * 22) * U;
        const [qx, qy] = toPx(poofX + Math.cos(a) * rr, poofY + Math.sin(a) * rr * .8);
        const s = Math.max(1, Math.round(4 * (1 - pk)));
        ctx.fillRect(qx - s, qy - s, s * 2, s * 2);
      }
    }

    // tekstlaget følger samme kamera
    tf(lab, `translate(${-ox * PX},${-oy * PX}) scale(${PX / U}) translate(${-X0},${-Y0})`);

    /* hero, kort, nav */
    const heroO = 1 - clamp(u / 380);
    hero.style.opacity = heroO.toFixed(3);
    hero.style.visibility = heroO < .01 ? 'hidden' : 'visible';
    const sc = sceneAt(st.x).id;
    if (sc !== activeScene) {
      activeScene = sc;
      cards.forEach(c => c.classList.toggle('on', c.dataset.scene === sc));
    }
    const navId = scrollY > TOTAL + H * .5 ? 'contact' : (sc === 'edu' ? 'vgs' : sc === 'next' ? 'ntnu' : sc);
    navBtns.forEach(b => b.classList.toggle('on', b.dataset.go === navId));

    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  /* navigasjon */
  const JUMP_X = { intro: 300, bakery: 1300, military: 2500, ila: 4400, dnv: 5980, vgs: 7950, ntnu: 9850 };
  navBtns.forEach(b => b.addEventListener('click', () => {
    const id = b.dataset.go;
    if (id === 'contact') { $('contact').scrollIntoView({ behavior: 'smooth' }); return; }
    scrollTo({ top: id === 'intro' ? 0 : unitsForX(JUMP_X[id]), behavior: 'smooth' });
  }));
  /* prosjektvideoene spilles bare når de er synlige (og ikke hvis brukeren har bedt om mindre bevegelse) */
  if ('IntersectionObserver' in window) {
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    const io = new IntersectionObserver(list => list.forEach(en => {
      if (en.isIntersecting && !still.matches) en.target.play().catch(() => {});
      else en.target.pause();
    }), { threshold: .35 });
    document.querySelectorAll('.p-media video').forEach(v => io.observe(v));
  }
  $('again').addEventListener('click', e => { e.preventDefault(); scrollTo({ top: 0, behavior: 'smooth' }); });
})();
