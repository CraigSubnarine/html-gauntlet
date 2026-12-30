// Battle backdrops in the games' pixel-art style: painted on a 180x300 canvas with hard edges and three-tone
// shading, then scaled up unsmoothed. One room per type, a pillared hall for the Elite Four and the Champion.
const GYM_W = 180, GYM_H = 300, HORIZON = 124;

// wall [shadow, mid, light], floor [shadow, mid, light], wall and floor textures, what stands along the wall
const GYMS = {
  normal:  { w: ['#9c7a54', '#c8a878', '#e8d0a0'], f: ['#8a5c34', '#b98650', '#d8a86c'], wall: 'brick', floor: 'wood', prop: 'window' },
  fire:    { w: ['#3a1210', '#6e221a', '#a04028'], f: ['#2a1614', '#4c2a24', '#6c4034'], wall: 'rock', floor: 'lava', prop: 'brazier' },
  water:   { w: ['#14507c', '#2478a8', '#48a0d0'], f: ['#1c6cb0', '#3490d8', '#88d0f8'], wall: 'brick', floor: 'water', prop: 'fall' },
  electric:{ w: ['#20243c', '#343a5c', '#505884'], f: ['#50546a', '#747890', '#9ca0b8'], wall: 'panel', floor: 'metal', prop: 'coil' },
  grass:   { w: ['#1f5a30', '#2f8040', '#58a850'], f: ['#3c8434', '#5cac48', '#90d068'], wall: 'hedge', floor: 'grass', prop: 'tree' },
  ice:     { w: ['#4c7cac', '#7cb0d8', '#c0e4f8'], f: ['#88c0dc', '#bce4f4', '#eefcff'], wall: 'rock', floor: 'ice', prop: 'crystal' },
  fighting:{ w: ['#5c2c1c', '#884830', '#b86c44'], f: ['#8c6c34', '#c4a060', '#e4c888'], wall: 'plank', floor: 'mat', prop: 'bag' },
  poison:  { w: ['#2c1438', '#4c2460', '#6c3884'], f: ['#302438', '#4c3c58', '#6c587c'], wall: 'panel', floor: 'ooze', prop: 'vat' },
  ground:  { w: ['#8c5428', '#b87838', '#e0a858'], f: ['#a87438', '#d0a058', '#ecc880'], wall: 'rock', floor: 'sand', prop: 'cactus' },
  flying:  { w: ['#5890d8', '#88bcf0', '#c8e8ff'], f: ['#8490a8', '#b0bcd0', '#d8e0ec'], wall: 'sky', floor: 'tile', prop: 'column' },
  psychic: { w: ['#2c1048', '#501c70', '#7c3498'], f: ['#3c1c54', '#5c2c78', '#8448a0'], wall: 'stars', floor: 'tile', prop: 'orb' },
  bug:     { w: ['#2c4418', '#446424', '#6c8c34'], f: ['#54481c', '#7c6c30', '#a49448'], wall: 'hedge', floor: 'grass', prop: 'cocoon' },
  rock:    { w: ['#4c3828', '#74583c', '#9c7c54'], f: ['#7c6448', '#a48a64', '#c4ac84'], wall: 'rock', floor: 'stone', prop: 'boulder' },
  ghost:   { w: ['#100c24', '#201a40', '#383064'], f: ['#1c1830', '#2c2648', '#443c68'], wall: 'brick', floor: 'tile', prop: 'grave' },
  dragon:  { w: ['#181050', '#2c2078', '#4838a8'], f: ['#28205c', '#3c3480', '#5850a8'], wall: 'brick', floor: 'scale', prop: 'fang' },
  dark:    { w: ['#08080c', '#18161e', '#2c2834'], f: ['#1c1a22', '#302c38', '#48424f'], wall: 'brick', floor: 'tile', prop: 'lamp' },
  steel:   { w: ['#404c58', '#64707c', '#909ca8'], f: ['#606c78', '#8894a0', '#b4c0cc'], wall: 'panel', floor: 'metal', prop: 'gear' },
  fairy:   { w: ['#c8689c', '#ec94c0', '#ffc8e0'], f: ['#c878ac', '#eca4d0', '#ffd4ec'], wall: 'stars', floor: 'tile', prop: 'bloom' },
  hall:    { w: ['#282050', '#403478', '#605098'], f: ['#3c3460', '#58507c', '#7c74a0'], wall: 'brick', floor: 'tile', prop: 'column' },
  champion:{ w: ['#584010', '#8c6c1c', '#c09c30'], f: ['#6c5424', '#9c8040', '#c8ac64'], wall: 'brick', floor: 'tile', prop: 'column' },
};

const gymCache = new Map();

function paintGym(type, index, bare) {
  const champion = index === 12, elite = index >= 8 && !champion;
  const g = champion ? GYMS.champion : GYMS[type] || GYMS.hall;
  const [wd, wm, wl] = g.w, [fd, fm, fl] = g.f;
  const accent = COLORS[type] || '#d8a020';
  const canvas = document.createElement('canvas');
  canvas.width = GYM_W;
  canvas.height = GYM_H;
  const c = canvas.getContext('2d');
  const r = rngFor(`gym:${type}:${index}`);
  const n = (a, b) => Math.floor(a + r() * (b - a + 1));
  const OUT = '#18101c';

  // Only whole-pixel fills, so nothing is ever smoothed.
  const box = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h))); };
  const oval = (x, y, rx, ry, col) => { for (let dy = -Math.round(ry); dy <= ry; dy++) { const w = Math.round(rx * Math.sqrt(Math.max(0, 1 - (dy / (ry + 0.5)) ** 2))); box(x - w, y + dy, w * 2 + 1, 1, col); } };
  const poly = (pts, col) => {
    const ys = pts.map((p) => p[1]);
    for (let y = Math.round(Math.min(...ys)); y < Math.max(...ys); y++) {
      const xs = [];
      pts.forEach(([x1, y1], i) => { const [x2, y2] = pts[(i + 1) % pts.length]; if ((y1 <= y + 0.5) !== (y2 <= y + 0.5)) xs.push(x1 + ((y + 0.5 - y1) * (x2 - x1)) / (y2 - y1)); });
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) box(xs[k], y, xs[k + 1] - xs[k], 1, col);
    }
  };
  const block = (x, y, w, h, [d, m, l]) => { box(x - 1, y - 1, w + 2, h + 2, OUT); box(x, y, w, h, m); box(x, y, w, 2, l); box(x, y, 2, h, l); box(x + w - 3, y, 3, h, d); box(x, y + h - 2, w, 2, d); };
  const ball = (x, y, rad, [d, m, l]) => { oval(x, y, rad + 1, rad + 1, OUT); oval(x, y, rad, rad, d); oval(x - 1, y - 1, rad - 1, rad - 1, m); oval(x - rad / 3, y - rad / 3, rad / 3, rad / 3, l); };
  const dither = (y, h, col) => { for (let j = 0; j < h; j++) for (let x = (j % 2) * 2; x < GYM_W; x += 4) box(x, y + j, 1, 1, col); };

  // ---- back wall ----
  box(0, 0, GYM_W, HORIZON, wm);
  box(0, 0, GYM_W, 34, wd);
  dither(34, 8, wd);
  const walls = {
    brick: () => { for (let y = 0; y < HORIZON; y += 11) for (let x = (y / 11) % 2 ? -11 : 0; x < GYM_W; x += 22) { box(x, y, 22, 1, wd); box(x, y, 1, 11, wd); box(x + 2, y + 2, 17, 1, wl); if (r() < 0.14) box(x + 3, y + 4, 15, 5, wd); } },
    plank: () => { for (let x = 0; x < GYM_W; x += 14) { box(x, 0, 2, HORIZON, wd); box(x + 2, 0, 1, HORIZON, wl); for (let k = 0; k < 4; k++) box(x + n(4, 11), n(4, 110), 1, n(5, 14), wd); } box(0, 58, GYM_W, 6, wd); box(0, 58, GYM_W, 2, wl); },
    panel: () => { for (let y = 2; y < HORIZON - 20; y += 34) for (let x = 2; x < GYM_W; x += 36) { block(x + 1, y + 1, 31, 29, [wd, wm, wl]); for (const [a, b] of [[4, 4], [26, 4], [4, 24], [26, 24]]) box(x + a, y + b, 2, 2, wd); } },
    rock: () => { for (let k = 0; k < 90; k++) { const x = n(-6, 184), y = n(4, 114), s = n(7, 17); const pts = [[x - s, y + s * 0.4], [x - s * 0.6, y - s * 0.5], [x + s * 0.2, y - s * 0.7], [x + s, y - s * 0.1], [x + s * 0.7, y + s * 0.6], [x - s * 0.2, y + s * 0.7]]; poly(pts.map(([a, b]) => [a + 1, b + 2]), wd); poly(pts, wm); poly([pts[1], pts[2], pts[3], [x, y]], wl); } },
    hedge: () => { for (let y = 16; y < HORIZON; y += 9) for (let x = (y % 2) * 7; x < GYM_W + 8; x += 14) { const a = x + n(-3, 3); oval(a, y + 2, 9, 7, wd); oval(a, y, 8, 6, wm); box(a - 4, y - 4, 4, 2, wl); box(a + 1, y - 2, 2, 2, wl); } },
    sky: () => { box(0, 0, GYM_W, 40, wd); box(0, 40, GYM_W, 44, wm); box(0, 84, GYM_W, 40, wl); dither(38, 4, wm); dither(82, 4, wl); for (const [x, y, s] of [[26, 50, 9], [112, 26, 12], [160, 66, 8], [66, 92, 11]]) { oval(x, y + 2, s + 7, s / 2, wm); oval(x - s / 2, y, s / 1.6, s / 2, '#fff'); oval(x + s / 3, y - 3, s / 1.5, s / 1.7, '#fff'); oval(x, y + 2, s + 5, s / 2.6, '#fff'); } },
    stars: () => { for (let k = 0; k < 110; k++) { const x = n(0, 179), y = n(2, 108); box(x, y, 1, 1, r() < 0.3 ? '#fff' : wl); if (k % 14 === 0) { box(x - 2, y, 5, 1, '#fff'); box(x, y - 2, 1, 5, '#fff'); } } },
  };
  walls[g.wall]();

  // banners in the leader's colour
  if (!champion) for (const x of [50, 116]) { box(x - 1, 30, 16, 2, OUT); box(x, 32, 14, 40, OUT); box(x + 1, 32, 12, 38, accent); box(x + 1, 32, 3, 38, '#ffffff55'); box(x + 10, 32, 3, 38, '#00000044'); poly([[x, 72], [x + 7, 64], [x + 14, 72]], wm); oval(x + 7, 48, 4, 4, '#fff'); box(x + 3, 48, 9, 1, OUT); box(x + 6, 47, 3, 3, OUT); }

  // ---- what stands along the wall, feet on the horizon ----
  const B = HORIZON;
  const stone = ['#585064', '#888098', '#b8b0c4'], wood = ['#4c2c14', '#7c4c24', '#a87038'], metal = ['#48505c', '#78828e', '#b4bcc8'], gold = ['#8c5c08', '#d8a020', '#ffd860'];
  const props = {
    window: (x) => { box(x - 13, 46, 26, 46, OUT); box(x - 11, 48, 22, 42, wood[1]); box(x - 8, 51, 16, 36, '#88ccf0'); poly([[x - 8, 80], [x + 8, 56], [x + 8, 66], [x - 8, 87]], '#c8ecff'); box(x - 1, 51, 2, 36, wood[0]); box(x - 8, 68, 16, 2, wood[0]); box(x - 14, 90, 28, 4, wood[2]); },
    brazier: (x) => { block(x - 8, B - 24, 16, 24, stone); block(x - 12, B - 31, 24, 7, gold); for (const [dx, h, col] of [[-6, 24, '#d83818'], [5, 30, '#d83818'], [-1, 36, '#f86820'], [3, 20, '#ffb020'], [-3, 16, '#ffe860']]) poly([[x + dx - 7, B - 31], [x + dx + n(-3, 3), B - 31 - h], [x + dx + 7, B - 31]], col); for (let k = 0; k < 7; k++) box(x + n(-14, 14), n(40, B - 60), 1, 2, '#ffb020'); },
    fall: (x) => { block(x - 17, 12, 34, 8, stone); box(x - 13, 20, 26, B - 20, '#88d0f8'); for (let k = 0; k < 40; k++) box(x + n(-12, 10), n(20, B - 12), n(1, 2), n(5, 13), r() < 0.5 ? '#eefcff' : '#58a8e0'); for (let k = 0; k < 9; k++) oval(x + n(-17, 17), B - n(0, 5), n(3, 7), n(2, 4), r() < 0.5 ? '#fff' : '#c8ecff'); },
    coil: (x) => { block(x - 10, B - 16, 20, 16, metal); block(x - 4, B - 52, 8, 36, metal); for (let y = B - 46; y < B - 18; y += 7) block(x - 9, y, 18, 3, gold); ball(x, B - 61, 9, gold); let px = x, py = B - 70; for (let k = 0; k < 6; k++) { const nx = x + n(-13, 13), ny = py - n(3, 8); poly([[px - 1, py], [px + 2, py], [nx + 1, ny], [nx - 1, ny]], k % 2 ? '#fff' : '#ffe040'); px = nx; py = ny; } },
    tree: (x) => { block(x - 5, B - 30, 10, 30, wood); for (const [dx, dy, s] of [[-13, -34, 12], [13, -34, 12], [0, -44, 17], [-7, -57, 11], [8, -55, 10]]) ball(x + dx, B + dy, s, ['#2c7034', '#48a048', '#88d060']); for (let k = 0; k < 6; k++) box(x + n(-18, 18), B - n(34, 62), 2, 2, '#f86878'); },
    crystal: (x) => { for (const [dx, w, h] of [[-13, 7, 36], [12, 8, 44], [0, 11, 66]]) { const t = B - h; poly([[x + dx - w - 1, B], [x + dx - w, t + 14], [x + dx, t - 2], [x + dx + w, t + 14], [x + dx + w + 1, B]], OUT); poly([[x + dx - w, B], [x + dx - w + 1, t + 14], [x + dx, t], [x + dx, B]], '#d8f4ff'); poly([[x + dx, B], [x + dx, t], [x + dx + w - 1, t + 14], [x + dx + w, B]], '#78b8e8'); box(x + dx - 3, t + 18, 1, h - 26, '#fff'); } },
    bag: (x) => { box(x - 1, 20, 2, 46, '#282028'); for (let y = 24; y < 66; y += 5) box(x - 2, y, 4, 2, metal[1]); block(x - 10, 66, 20, 42, ['#781810', '#b83428', '#e06048']); box(x - 10, 74, 20, 3, '#f0d8a0'); box(x - 10, 98, 20, 3, '#f0d8a0'); },
    vat: (x) => { block(x - 3, 8, 7, B - 66, metal); block(x - 16, B - 46, 32, 46, metal); box(x - 12, B - 40, 24, 34, '#589828'); box(x - 12, B - 32, 24, 26, '#88d038'); for (let k = 0; k < 8; k++) oval(x + n(-9, 9), B - n(9, 30), n(1, 3), n(1, 3), '#d0ff80'); box(x - 10, B - 40, 2, 34, '#ffffff66'); },
    cactus: (x) => { const green = ['#2c6428', '#48943c', '#78c058']; block(x - 6, B - 52, 12, 52, green); block(x - 17, B - 40, 7, 18, green); block(x - 12, B - 28, 7, 6, green); block(x + 11, B - 46, 7, 20, green); block(x + 6, B - 30, 7, 6, green); oval(x, B, 18, 3, fd); },
    column: (x) => { const s = champion ? ['#a89050', '#e8d890', '#fff8c8'] : ['#8880a8', '#c0b8d8', '#ece8f8']; block(x - 8, 24, 16, B - 30, s); for (const dx of [-3, 3]) box(x + dx, 28, 1, B - 38, s[0]); block(x - 13, 16, 26, 7, gold); block(x - 13, B - 8, 26, 8, gold); },
    orb: (x) => { block(x - 7, B - 28, 14, 28, stone); block(x - 11, B - 34, 22, 6, gold); oval(x, B - 52, 17, 17, '#f8589844'); ball(x, B - 50, 12, ['#a81860', '#f05898', '#ffc0e0']); for (let k = 0; k < 8; k++) box(x + Math.cos(k) * 22, B - 50 + Math.sin(k) * 20, 2, 2, '#ffc0e0'); },
    cocoon: (x) => { for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4; for (let q = 3; q < 30; q++) box(x + Math.cos(a) * q, 52 + Math.sin(a) * q, 1, 1, '#e8f0d8'); } for (const q of [10, 19, 27]) for (let a = 0; a < 6.3; a += 0.09) box(x + Math.cos(a) * q, 52 + Math.sin(a) * q, 1, 1, '#c8d8b0'); oval(x, B - 24, 12, 25, OUT); oval(x, B - 24, 11, 24, '#c8c098'); oval(x - 3, B - 30, 6, 16, '#ece8c8'); for (let y = B - 40; y < B - 6; y += 7) box(x - 10, y, 20, 1, '#8c845c'); },
    boulder: (x) => { ball(x - 9, B - 12, 13, ['#54402c', '#8c7050', '#bc9c74']); ball(x + 10, B - 9, 10, ['#54402c', '#8c7050', '#bc9c74']); ball(x + 2, B - 30, 11, ['#54402c', '#8c7050', '#bc9c74']); poly([[x - 9, 0], [x + 9, 0], [x + 1, n(26, 40)]], wd); poly([[x - 5, 0], [x + 1, 0], [x + 1, 24]], wm); },
    grave: (x) => { oval(x, B - 34, 12, 11, OUT); box(x - 12, B - 34, 25, 34, OUT); oval(x, B - 33, 10, 9, stone[1]); box(x - 10, B - 33, 21, 33, stone[1]); box(x - 10, B - 33, 3, 33, stone[2]); box(x - 1, B - 36, 3, 18, stone[0]); box(x - 5, B - 31, 11, 3, stone[0]); const y = n(38, 60); oval(x, y, 9, 9, '#8870f844'); poly([[x - 5, y + 2], [x, y - 12], [x + 5, y + 2]], '#a890ff'); oval(x, y + 2, 5, 4, '#d8c8ff'); },
    fang: (x) => { block(x - 11, B - 10, 22, 10, stone); poly([[x - 13, B - 10], [x - 8, B - 56], [x, B - 74], [x + 8, B - 56], [x + 13, B - 10]], OUT); poly([[x - 11, B - 10], [x - 6, B - 55], [x, B - 71], [x + 6, B - 55], [x + 11, B - 10]], '#584cb8'); box(x - 5, B - 52, 2, 34, '#9088e8'); ball(x, B - 40, 6, ['#981830', '#e83858', '#ffb0b8']); },
    lamp: (x) => { block(x - 2, B - 56, 5, 56, metal); block(x - 7, B - 5, 15, 5, metal); oval(x, B - 62, 17, 17, '#f8e08833'); ball(x, B - 62, 7, ['#a88820', '#f0d860', '#fffce0']); block(x - 8, B - 72, 17, 4, metal); },
    gear: (x) => { const y = n(52, 76); for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4; block(x + Math.cos(a) * 18 - 3, y + Math.sin(a) * 18 - 3, 7, 7, metal); } ball(x, y, 17, metal); ball(x, y, 6, [wd, wm, wl]); block(x - 3, y + 24, 6, B - y - 24, metal); },
    bloom: (x) => { block(x - 8, B - 18, 16, 18, ['#c87090', '#f0a0c0', '#ffd0e0']); ball(x, B - 30, 13, ['#2c7848', '#48a860', '#90d888']); for (const [dx, dy] of [[-11, -34], [10, -30], [-1, -45], [3, -24]]) { for (let k = 0; k < 5; k++) oval(x + dx + Math.cos(k * 1.256) * 4, B + dy + Math.sin(k * 1.256) * 4, 3, 3, '#fff0f8'); oval(x + dx, B + dy, 2, 2, '#ffc830'); } },
  };
  for (const x of champion || elite ? [14, 42, 138, 166] : [22, 90, 158]) props[champion || elite ? 'column' : g.prop](x);

  // skirting along the join
  box(0, HORIZON - 3, GYM_W, 3, wd);
  box(0, HORIZON, GYM_W, 2, OUT);
  box(0, HORIZON + 2, GYM_W, 3, fd);

  // ---- floor: rows get taller towards the front ----
  box(0, HORIZON + 5, GYM_W, GYM_H - HORIZON - 5, fm);
  const rows = (f) => { for (let y = HORIZON + 5, h = 6, i = 0; y < GYM_H; y += h, h += 2, i++) f(y, h, i); };
  const vanish = (k, y) => 90 + (k * (y - 40)) / 8; // board and tile joints, in perspective
  const joints = () => rows((y, h) => { box(0, y, GYM_W, 1, fd); box(0, y + 1, GYM_W, 1, fl); for (let k = -10; k <= 10; k++) poly([[vanish(k * 2, y), y], [vanish(k * 2, y) + 1, y], [vanish(k * 2, y + h) + 1, y + h], [vanish(k * 2, y + h), y + h]], fd); });
  const speckle = (count, cols, w = 2) => { for (let k = 0; k < count; k++) box(n(0, 178), n(HORIZON + 6, 298), w, 1, cols[k % cols.length]); };
  const floors = {
    tile: () => { rows((y, h, i) => { for (let k = -12; k < 12; k++) if ((k + i) % 2 === 0) poly([[vanish(k * 2, y), y], [vanish(k * 2 + 2, y), y], [vanish(k * 2 + 2, y + h), y + h], [vanish(k * 2, y + h), y + h]], fl); }); joints(); },
    wood: () => rows((y, h) => { box(0, y, GYM_W, 1, fd); box(0, y + 1, GYM_W, 1, fl); for (let k = 0; k < 4; k++) box(n(0, 178), y, 1, h, fd); for (let k = 0; k < 8; k++) box(n(0, 170), y + n(2, Math.max(2, h - 2)), n(5, 16), 1, fd); }),
    metal: () => { joints(); rows((y, h) => { for (let x = 6; x < GYM_W; x += 20) { box(x, y + h / 2, 2, 2, fd); box(x, y + h / 2, 1, 1, fl); } }); },
    stone: () => { for (let k = 0; k < 70; k++) { const x = n(0, 180), y = n(HORIZON + 8, 296), s = n(3, 9); oval(x, y + 1, s, s / 3, fd); oval(x, y, s - 1, s / 3, k % 3 ? fm : fl); } for (let k = 0; k < 26; k++) { let x = n(4, 174), y = n(HORIZON + 10, 290); for (let q = 0; q < 8; q++) { box(x, y, 1, 1, fd); x += n(-1, 2); y += n(0, 1); } } speckle(260, [fd, fl]); },
    water: () => { rows((y, h, i) => { for (let x = -8 + (i % 2) * 9; x < GYM_W; x += 19) { const a = x + n(-3, 3), yy = y + n(1, h - 2); box(a, yy + 1, 4, 1, fd); box(a + 4, yy, 6, 1, fl); box(a + 10, yy + 1, 3, 1, fd); } }); speckle(45, ['#fff'], 1); },
    lava: () => { floors.stone(); for (let k = 0; k < 9; k++) { let x = n(-10, 170), y = n(HORIZON + 10, 288); for (let q = 0; q < 12; q++) { box(x - 1, y - 1, 7, 5, '#a82810'); box(x, y, 5, 3, '#f86820'); box(x + 1, y + 1, 2, 1, '#ffe040'); x += 4; y += n(-2, 2); } } },
    sand: () => { rows((y, h) => { for (let x = 0; x < GYM_W; x++) box(x, y + Math.sin(x / 13 + y) * 2, 1, 1, fd); }); speckle(420, [fd, fl, fl], 1); },
    grass: () => { speckle(380, [fd, fl]); for (let k = 0; k < 120; k++) { const x = n(0, 178), y = n(HORIZON + 10, 298); box(x, y - 3, 1, 3, fd); box(x - 2, y - 2, 1, 2, fd); box(x + 2, y - 2, 1, 2, fd); box(x, y - 4, 1, 1, fl); } if (type === 'grass') for (let k = 0; k < 34; k++) { const x = n(2, 176), y = n(HORIZON + 10, 296), col = ['#fff', '#ffd838', '#f87898'][k % 3]; box(x - 1, y, 3, 1, col); box(x, y - 1, 1, 3, col); box(x, y, 1, 1, '#e88820'); } },
    ice: () => { joints(); for (let k = 0; k < 16; k++) { const x = n(0, 168), y = n(HORIZON + 14, 286); for (let q = 0; q < 9; q++) box(x + q, y - q * 0.7, q % 3 ? 1 : 2, 1, '#fff'); } speckle(60, ['#fff'], 1); },
    mat: () => { rows((y, h, i) => { for (let k = -10; k < 10; k++) if ((k + i) % 2 === 0) poly([[vanish(k * 3, y), y], [vanish(k * 3 + 3, y), y], [vanish(k * 3 + 3, y + h), y + h], [vanish(k * 3, y + h), y + h]], fd); }); speckle(300, [fl], 1); },
    ooze: () => { joints(); for (let k = 0; k < 16; k++) { const x = n(6, 174), y = n(HORIZON + 14, 292), s = n(6, 15); oval(x, y + 1, s, s / 3, '#582870'); oval(x, y, s - 2, s / 3 - 1, '#9048b8'); box(x - s / 2, y - 1, 3, 1, '#e0a8ff'); } },
    scale: () => rows((y, h, i) => { for (let x = (i % 2) * 6 - 6; x < GYM_W; x += 12) for (let q = 0; q <= 12; q++) { const yy = y + Math.sin((q / 12) * Math.PI) * (h * 0.8); box(x + q, yy, 1, 1, fd); box(x + q, yy + 1, 1, 1, fl); } }),
  };
  floors[g.floor]();

  // ---- the battle court: lines, then the two raised spots the Pokémon stand on ----
  if (!bare) {
    const edge = champion ? '#ffd860' : '#f8f8f0';
    const court = [[52, 133], [164, 133], [178, 262], [2, 262]];
    court.forEach(([x1, y1], i) => { const [x2, y2] = court[(i + 1) % 4]; const steps = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1)); for (let q = 0; q <= steps; q++) box(x1 + ((x2 - x1) * q) / steps, y1 + ((y2 - y1) * q) / steps, 2, 2, edge); });
    if (champion || elite) { poly([[78, HORIZON + 2], [102, HORIZON + 2], [142, 300], [38, 300]], '#ffd860'); poly([[81, HORIZON + 2], [99, HORIZON + 2], [136, 300], [44, 300]], champion ? '#b82838' : accent); }
    oval(90, 184, 27, 11, edge); oval(90, 184, 23, 9, accent); box(65, 183, 51, 3, edge); oval(90, 184, 8, 4, OUT); oval(90, 184, 6, 3, '#fff');
    for (const [x, y, rx, ry] of [[47, 238, 43, 13], [133, 137, 38, 10]]) { oval(x, y + 4, rx + 1, ry, OUT); oval(x, y + 3, rx, ry, fd); oval(x, y, rx + 1, ry, OUT); oval(x, y, rx, ry - 1, fl); oval(x, y + 1, rx - 6, ry - 4, fm); oval(x, y + 1, rx - 14, ry - 7, fl); for (let k = 0; k < 14; k++) box(x + n(-rx + 8, rx - 8), y + n(-ry + 4, ry - 4), 2, 1, fd); }
    // gym statues on plinths
    for (const [x, y] of [[13, 172], [167, 208]]) { oval(x, y + 1, 13, 4, '#00000055'); block(x - 9, y - 12, 18, 12, stone); block(x - 6, y - 18, 12, 6, stone); ball(x, y - 27, 9, champion || elite ? gold : stone); box(x - 9, y - 27, 19, 2, OUT); box(x - 2, y - 29, 5, 5, OUT); box(x - 1, y - 28, 3, 3, accent); box(x - 6, y - 8, 12, 3, accent); }
  }
  // dark under the message box, so the floor never fights with it
  dither(268, 32, '#00000055');
  return canvas.toDataURL();
}

// `bare` leaves out the court, spots and statues, for using a room as scenery on other screens.
function gymArt(type, index, bare = false) {
  const key = `${type}:${index}:${bare}`;
  if (!gymCache.has(key)) gymCache.set(key, paintGym(type, index, bare));
  return `<img class="gym" src="${gymCache.get(key)}" alt="">`;
}
