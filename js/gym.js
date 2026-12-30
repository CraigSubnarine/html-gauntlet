// Battle backdrops, drawn as SVG: one gym per type, a pillared hall for the Elite Four, a gold one for the Champion.
// [wall top, wall bottom, floor, floor detail, floor pattern, wall props]
const GYMS = {
  normal:  ['#c9b48f', '#e8d8b4', '#c08a50', '#8f5f30', 'planks', 'window'],
  fire:    ['#3a0d0a', '#a8321a', '#4a2a24', '#ff8a1f', 'lava', 'flame'],
  water:   ['#0d4f8b', '#57b7e8', '#2f8fd0', '#bfe9ff', 'waves', 'fall'],
  electric:['#1b1f3a', '#3b4270', '#6b6f80', '#ffd633', 'plates', 'bolt'],
  grass:   ['#8fd3f4', '#d8f3c8', '#5fae4a', '#3c8233', 'tufts', 'tree'],
  ice:     ['#3f6f9f', '#cdeeff', '#bfe6f5', '#ffffff', 'cracks', 'spike'],
  fighting:['#6b2a1e', '#b0573a', '#d8b878', '#8d6b35', 'mats', 'bag'],
  poison:  ['#24102f', '#6a2f7a', '#4b3a58', '#b765d6', 'ooze', 'pipe'],
  ground:  ['#e0a55a', '#f6d99a', '#c89452', '#9a6a30', 'sand', 'mesa'],
  flying:  ['#4a90e2', '#cfeaff', '#b9c6d6', '#8796ac', 'tiles', 'cloud'],
  psychic: ['#2a0f45', '#8a3f8f', '#5a2a6a', '#ff8fd0', 'rings', 'orb'],
  bug:     ['#24421f', '#6f9a3a', '#7a6a3a', '#b8c94a', 'tufts', 'web'],
  rock:    ['#4a3b30', '#8a735c', '#9c8468', '#5f4c3a', 'cracks', 'boulder'],
  ghost:   ['#0d0a1f', '#342a5c', '#2b2540', '#8a7ad0', 'tiles', 'wisp'],
  dragon:  ['#1a1250', '#4a3aa8', '#3a3470', '#9a7aff', 'scales', 'fang'],
  dark:    ['#08080d', '#2a2430', '#33303a', '#6a6272', 'tiles', 'moon'],
  steel:   ['#4c5866', '#9fb0c0', '#8894a2', '#4e5a68', 'plates', 'gear'],
  fairy:   ['#f7a8d0', '#ffe3f1', '#e9a6d0', '#ffffff', 'rings', 'star'],
};

// `bare` leaves out the badge sign and the fighting circles, for using a room as scenery on other screens.
function gymArt(type, index, bare = false) {
  const id = `${type}${index}${bare ? 'b' : ''}`;
  const champion = index === 12, elite = index >= 8 && !champion;
  const [w1, w2, floor, ink, pattern, prop] = GYMS[type] || ['#3a2a6a', '#8a6ad0', '#5a4a80', '#c8b8ff', 'tiles', 'star'];
  const r = rngFor(`gym:${type}:${index}`);
  const n = (a, b) => Math.round(a + r() * (b - a));
  const many = (count, f) => Array.from({ length: count }, (_, i) => f(i)).join('');
  const path = (d, fill, extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`;
  const line = (d, colour, width, opacity = 1) => `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${width}" opacity="${opacity}" stroke-linecap="round"/>`;
  const dot = (x, y, rad, fill, opacity = 1) => `<circle cx="${x}" cy="${y}" r="${rad}" fill="${fill}" opacity="${opacity}"/>`;

  // Floor texture, between y=250 and y=600; marks grow towards the front.
  const rows = (count, f) => many(count, (i) => { const t = i / count; return f(250 + 350 * t * t, i, 0.5 + t); });
  const floors = {
    planks: () => rows(12, (y, i, s) => line(`M0 ${y}H360`, ink, 2 * s) + many(4, () => line(`M${n(0, 360)} ${y}v${24 * s}`, ink, 1.5))),
    tiles: () => rows(11, (y) => line(`M0 ${y}H360`, ink, 1.5, 0.7)) + many(13, (i) => line(`M${180 + (i * 90 - 540) * 0.2045} 250L${i * 90 - 360} 600`, ink, 1.5, 0.5)),
    plates: () => floors.tiles() + rows(9, (y, i, s) => many(4, () => dot(n(10, 350), y + 8 * s, 2.5 * s, ink))),
    waves: () => rows(14, (y, i, s) => line(`M${-40 + (i % 2) * 20} ${y}${' q10 -7 20 0 t20 0'.repeat(11)}`, ink, 1.8 * s, 0.55)),
    cracks: () => many(38, () => { const x = n(0, 360), y = n(260, 590); return line(`M${x} ${y}l${n(-18, 18)} ${n(4, 14)}l${n(-18, 18)} ${n(2, 12)}`, ink, 2, 0.8); }),
    lava: () => many(9, () => { const x = n(-20, 330), y = n(265, 575), d = `M${x} ${y}q20 ${n(-14, 14)} 40 ${n(-6, 14)}t40 ${n(-10, 10)}`; return line(d, ink, 9, 0.9) + line(d, '#ffe04a', 3); }) + floors.cracks().replaceAll(ink, '#1e100d'),
    sand: () => many(240, () => { const y = n(255, 598); return dot(n(0, 360), y, (y - 200) / 160, ink, 0.6); }) + rows(7, (y) => line(`M0 ${y}q90 -14 180 0t180 0`, ink, 2, 0.4)),
    tufts: () => many(90, () => { const x = n(0, 360), y = n(262, 595), s = (y - 180) / 160; return line(`M${x} ${y}l${-4 * s} ${-9 * s}M${x} ${y}v${-12 * s}M${x} ${y}l${4 * s} ${-9 * s}`, ink, 1.8); }) + (type === 'grass' ? many(26, () => dot(n(0, 360), n(270, 590), n(2, 4), ['#fff', '#ffd23a', '#ff8fb0'][n(0, 2)])) : ''),
    mats: () => rows(7, (y, i) => many(6, (k) => (k + i) % 2 ? `<rect x="${k * 60}" y="${y}" width="60" height="${350 * ((i + 1) ** 2 - i * i) / 49}" fill="${ink}" opacity=".35"/>` : '')),
    ooze: () => many(14, () => { const x = n(0, 360), y = n(270, 590), s = n(14, 34); return `<ellipse cx="${x}" cy="${y}" rx="${s}" ry="${s / 3}" fill="${ink}" opacity=".55"/>` + dot(x + n(-9, 9), y - 2, n(2, 5), '#e8b8ff', 0.8); }),
    rings: () => many(6, (i) => `<ellipse cx="180" cy="430" rx="${40 + i * 42}" ry="${18 + i * 22}" fill="none" stroke="${ink}" stroke-width="3" opacity="${0.6 - i * 0.07}"/>`),
    scales: () => rows(15, (y, i, s) => many(17, (k) => line(`M${k * 24 - (i % 2) * 12} ${y}q12 ${13 * s} 24 0`, ink, 1.5, 0.55))),
  };

  // Things along the back wall, standing on y=250.
  const props = {
    window: (x) => `<rect x="${x - 24}" y="90" width="48" height="80" rx="24" fill="#aee3ff" stroke="#8f5f30" stroke-width="6"/>` + line(`M${x} 92v76M${x - 22} 135h44`, '#8f5f30', 3),
    flame: (x) => { const h = n(60, 100); return path(`M${x - 22} 250q-6 -34 14 -${h * 0.55}q2 18 12 20q-4 -36 10 -${h * 0.7}q30 50 8 ${h * 0.7}z`, '#ff7a1a') + path(`M${x - 8} 250q-8 -26 10 -44q18 24 8 44z`, '#ffd23a'); },
    fall: (x) => `<rect x="${x - 20}" y="60" width="40" height="190" fill="#bfe9ff" opacity=".5"/>` + many(6, () => line(`M${x + n(-16, 16)} ${n(65, 180)}v${n(20, 60)}`, '#fff', 3, 0.8)) + many(6, () => dot(x + n(-28, 28), n(236, 252), n(6, 11), '#fff', 0.8)),
    bolt: (x) => `<rect x="${x - 14}" y="120" width="28" height="130" fill="#2a2f50" stroke="#ffd633" stroke-width="2"/>` + path(`M${x + 8} 58l-24 40h13l-8 34l28 -46h-13z`, '#ffd633', 'stroke="#fff" stroke-width="1.5"'),
    tree: (x) => `<rect x="${x - 7}" y="185" width="14" height="66" fill="#7a5230"/>` + dot(x, 165, 36, '#3c8233') + dot(x - 24, 190, 26, '#4a9a3c') + dot(x + 24, 190, 26, '#4a9a3c') + dot(x - 8, 148, 20, '#5fb84a'),
    spike: (x) => path(`M${x - 34} 250l20 -${n(80, 130)}l16 50l14 -${n(30, 60)}l20 ${n(80, 120)}z`, '#e8f8ff', 'opacity=".9" stroke="#7fc0e8" stroke-width="2"') + path(`M${x - 14} 0h28l-14 ${n(36, 80)}z`, '#e8f8ff', 'opacity=".75"'),
    bag: (x) => line(`M${x} 0V100`, '#2a1a14', 3) + `<rect x="${x - 17}" y="98" width="34" height="86" rx="16" fill="#c22e28" stroke="#4a1410" stroke-width="3"/>` + line(`M${x - 17} 122h34M${x - 17} 160h34`, '#f0d8a0', 4),
    pipe: (x) => `<rect x="${x - 15}" y="0" width="30" height="${n(120, 180)}" fill="#5a6a5a" stroke="#1a1020" stroke-width="3"/>` + line(`M${x - 6} 182q6 30 0 66`, '#9be050', 8, 0.85) + `<ellipse cx="${x - 6}" cy="250" rx="30" ry="7" fill="#9be050" opacity=".8"/>`,
    mesa: (x) => path(`M${x - 56} 250l14 -${n(70, 110)}h${n(50, 70)}l20 ${n(70, 110)}z`, '#b86a34') + line(`M${x - 40} 205h80M${x - 46} 226h94`, '#8a4a20', 4, 0.7),
    cloud: (x) => { const y = n(60, 180); return dot(x - 24, y, 20, '#fff', 0.9) + dot(x, y - 12, 28, '#fff', 0.9) + dot(x + 26, y, 21, '#fff', 0.9) + `<rect x="${x - 10}" y="200" width="20" height="50" fill="#e8eef8"/><rect x="${x - 18}" y="192" width="36" height="10" fill="#fff"/>`; },
    orb: (x) => { const y = n(90, 180); return dot(x, y, 30, '#ff8fd0', 0.25) + dot(x, y, 17, '#f95587') + dot(x - 5, y - 6, 5, '#fff', 0.8) + line(`M${x - 34} ${y}a34 11 0 0 0 68 0`, '#ffd0ec', 2, 0.8); },
    web: (x) => { const y = n(60, 110); return many(8, (i) => line(`M${x} ${y}l${Math.round(52 * Math.cos(i * Math.PI / 4))} ${Math.round(52 * Math.sin(i * Math.PI / 4))}`, '#fff', 1, 0.7)) + [16, 30, 45].map((q) => `<circle cx="${x}" cy="${y}" r="${q}" fill="none" stroke="#fff" opacity=".55"/>`).join('') + dot(x, 215, 44, '#3f6a28'); },
    boulder: (x) => path(`M${x - 46} 250l8 -${n(40, 70)}l30 -${n(14, 34)}l32 ${n(10, 24)}l20 ${n(40, 60)}z`, '#7a634c', 'stroke="#3d2f22" stroke-width="3"') + path(`M${x - 24} 0h48l-24 ${n(30, 74)}z`, '#5f4c3a'),
    wisp: (x) => { const y = n(80, 170); return path(`M${x - 16} 250v-62a16 16 0 0 1 32 0v62z`, '#4a4468', 'stroke="#1a1530" stroke-width="3"') + dot(x, y, 16, '#8a7ad0', 0.3) + path(`M${x} ${y - 22}q18 22 0 34q-18 -12 0 -34z`, '#b8a8ff'); },
    fang: (x) => path(`M${x - 26} 250q-4 -90 26 -150q30 60 26 150z`, '#2a2260', 'stroke="#9a7aff" stroke-width="2"') + dot(x, 170, 9, '#ff5d6c') + dot(x, 170, 4, '#ffd23a'),
    moon: (x, i) => (i === 1 ? dot(x, 80, 30, '#f4eec8') + dot(x + 12, 72, 26, w1) : many(5, () => dot(x + n(-50, 50), n(20, 150), 1.5, '#fff', 0.8))) + path(`M${x - 40} 250v-${n(40, 90)}h26v-${n(10, 30)}h24v${n(30, 50)}h30v${n(20, 40)}z`, '#111018'),
    gear: (x) => { const y = n(90, 170); return `<g transform="translate(${x} ${y})" fill="#5c6875">${many(8, (i) => `<rect x="-6" y="-38" width="12" height="16" transform="rotate(${i * 45})"/>`)}<circle r="28"/><circle r="10" fill="${w2}"/></g>`; },
    star: (x) => many(3, () => { const sx = x + n(-30, 30), sy = n(50, 200), s = n(6, 15); return path(`M${sx} ${sy - s}q${s / 5} ${s * 0.8} ${s} ${s}q-${s * 0.8} ${s / 5} -${s} ${s}q-${s / 5} -${s * 0.8} -${s} -${s}q${s * 0.8} -${s / 5} ${s} -${s}z`, '#fff'); }),
  };

  const badge = COLORS[type] || '#6a5acd';
  // Elite Four and Champion rooms: pillars, banners, and a carpet up the middle.
  const hall = !elite && !champion ? '' :
    path('M150 250h60l70 350h-200z', champion ? '#b8202e' : badge, 'opacity=".75" stroke="#ffd23a" stroke-width="4"') +
    [26, 334, 106, 254].map((x, i) => `<rect x="${x - 15}" y="40" width="30" height="210" fill="${champion ? '#e8d8a0' : '#d8d4e8'}"/>` + line(`M${x - 6} 48v194M${x + 6} 48v194`, '#0003', 3) + `<rect x="${x - 21}" y="30" width="42" height="14" rx="3" fill="#ffd23a"/><rect x="${x - 21}" y="244" width="42" height="12" rx="3" fill="#ffd23a"/>` +
      (i < 2 ? '' : path(`M${x - 13} 60h26v80l-13 -14l-13 14z`, badge, 'stroke="#ffd23a" stroke-width="3"'))).join('');

  return `<svg class="gym" viewBox="0 0 360 600" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs><linearGradient id="gw${id}" x2="0" y2="1"><stop stop-color="${w1}"/><stop offset="1" stop-color="${w2}"/></linearGradient>
      <linearGradient id="gf${id}" x2="0" y2="1"><stop stop-color="#000" stop-opacity=".35"/><stop offset=".5" stop-color="#000" stop-opacity="0"/></linearGradient></defs>
    <rect width="360" height="250" fill="url(#gw${id})"/>
    ${[30, 180, 330].map((x, i) => (champion || elite ? '' : props[prop](x, i))).join('')}
    <rect y="250" width="360" height="350" fill="${champion ? '#8a6a30' : floor}"/>
    ${floors[champion ? 'tiles' : pattern]()}
    <rect y="250" width="360" height="350" fill="url(#gf${id})"/>
    <rect y="246" width="360" height="8" fill="#0005"/>
    ${hall}
    ${bare ? '' : `<g transform="translate(180 205)"><circle r="27" fill="${badge}" stroke="#ffd23a" stroke-width="5"/><path d="M-27 0h54" stroke="#fff" stroke-width="4" opacity=".7"/><circle r="8" fill="#fff" stroke="#222" stroke-width="3"/></g>
    <g fill="#0004" stroke="#fff" stroke-width="3" stroke-opacity=".55"><ellipse cx="94" cy="476" rx="84" ry="24"/><ellipse cx="266" cy="270" rx="78" ry="19"/></g>`}
  </svg>`;
}
