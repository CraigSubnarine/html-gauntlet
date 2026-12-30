// Battle playback: turns the engine's events into animation. Web Animations only, so pause and speed are easy.
const COLORS = { normal:'#a8a77a', fire:'#ee8130', water:'#6390f0', electric:'#f7d02c', grass:'#7ac74c', ice:'#96d9d6', fighting:'#c22e28', poison:'#a33ea1', ground:'#e2bf65', flying:'#a98ff3', psychic:'#f95587', bug:'#a6b91a', rock:'#b6a136', ghost:'#735797', dragon:'#6f35fc', dark:'#705746', steel:'#b7b7ce', fairy:'#d685ad' };
const SPRITES = 'https://cdn.jsdelivr.net/gh/PokeAPI/sprites@master/sprites/pokemon/';
const spriteUrl = (dex, back) => `${SPRITES}other/showdown/${back ? 'back/' : ''}${dex}.gif`;
// A few species have no moving sprite: fall back to the still one.
const spriteImg = (dex, cls = '', back = false) =>
  `<img class="${cls}" src="${spriteUrl(dex, back)}" alt="" draggable="false" onerror="this.onerror=null;this.src='${SPRITES}${dex}.png'">`;

// The Champion Badge: a piece for each of the Elite Four (the ring) and the last from the Champion (the middle).
let badgeId = 0;
function puzzle(have, fresh = 0) {
  const at = (deg, r) => [100 + r * Math.sin((deg * Math.PI) / 180), 100 - r * Math.cos((deg * Math.PI) / 180)].map((v) => v.toFixed(1));
  const circle = (c, r, fill) => `<circle cx="${c[0]}" cy="${c[1]}" r="${r}" fill="${fill}"/>`;
  const id = 'badge' + ++badgeId, mid = [100, 100];
  const art = `${circle(mid, 96, '#ffc21f')}${circle(mid, 89, '#ffe270')}${circle(mid, 82, '#4a2f9e')}
    ${[22, 67, 112, 157, 202, 247, 292, 337].map((a) => `<path d="M100 100L${at(a - 6, 82)}L${at(a + 6, 82)}Z" fill="#6a4ac8"/>`).join('')}
    ${['#e8434f', '#3d8bf0', '#4fc46a', '#f5912e'].map((c, k) => `<path d="M${at(k * 90 + 45, 82)}L${at(k * 90 + 56, 66)}L${at(k * 90 + 45, 50)}L${at(k * 90 + 34, 66)}Z" fill="${c}" stroke="#fff6c8" stroke-width="4"/>`).join('')}`;
  const centre = `${circle(mid, 42, '#ffc21f')}${circle(mid, 36, '#fff')}<path d="M64 100a36 36 0 0 1 72 0Z" fill="#e8434f"/><path d="M64 100h72" stroke="#171233" stroke-width="7"/>
    ${circle(mid, 12, '#171233')}${circle(mid, 7, '#fff')}<path d="M80 80l-3-22 12 10 11-16 11 16 12-10-3 22Z" fill="#ffd23a" stroke="#171233" stroke-width="3" stroke-linejoin="round"/>`;
  const masks = [0, 1, 2, 3].map((k) => `<mask id="${id}-${k}" maskUnits="userSpaceOnUse" x="-20" y="-20" width="240" height="240">
    <path d="M100 100L${at(k * 90, 100)}A100 100 0 0 1 ${at(k * 90 + 90, 100)}Z" fill="#fff"/>${circle(at(k * 90 + 8, 69), 12, '#000')}${circle(at(k * 90 + 98, 69), 12, '#fff')}${circle(mid, 43, '#000')}</mask>`).join('');
  const pieces = [0, 1, 2, 3, 4].map((k) => {
    if (k >= have) {
      return k < 4 ? `<g mask="url(#${id}-${k})" opacity=".55">${circle(mid, 96, '#100a26')}</g>` : `<circle cx="100" cy="100" r="41" fill="#100a26" fill-opacity=".55" stroke="#c8c0ee" stroke-width="2" stroke-dasharray="6 5"/>`;
    }
    const [dx, dy] = k < 4 ? at(k * 90 + 45, 90).map((v) => v - 100) : [0, -90];
    const gap = have < 5 && k < 4 ? at(k * 90 + 45, 3).map((v) => (v - 100).toFixed(1)) : [0, 0];
    const body = k < 4 ? `<g mask="url(#${id}-${k})">${art}</g>` : centre;
    return `<g transform="translate(${gap})"><g class="piece${k + 1 === fresh ? ' new' : ''}" style="--dx:${dx}px;--dy:${dy}px">${body}</g></g>`;
  }).join('');
  return `<svg class="puzzle" viewBox="0 0 200 200" role="img" aria-label="Champion Badge, ${have} of 5 pieces"><defs>${masks}</defs>${pieces}</svg>`;
}

const el = (html) => {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstChild;
};

let audio = null;
function beep(freq, len = 0.08, type = 'square', slide = 0, vol = 0.06) {
  if (!settings.sound) return;
  try {
    audio ||= new AudioContext();
    audio.resume();
    const o = audio.createOscillator(), g = audio.createGain(), now = audio.currentTime;
    o.type = type;
    o.frequency.setValueAtTime(freq, now);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), now + len);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + len);
    o.connect(g).connect(audio.destination);
    o.start(now);
    o.stop(now + len);
  } catch {}
}

// One playback at a time. `show.skip` jumps to the end, `show.paused` freezes it.
let show = null;

async function wait(ms) {
  const me = show;
  let left = ms;
  while (me === show && !me.skip && (left > 0 || me.paused)) {
    await new Promise((r) => setTimeout(r, 16));
    if (!me.paused) left -= 16 * settings.speed;
  }
}

function anim(node, frames, ms, opts = {}) {
  if (!show || show.skip) return Promise.resolve();
  const a = node.animate(frames, { duration: ms / settings.speed, easing: 'ease-out', ...opts });
  if (show.paused) a.pause();
  return wait(ms);
}

function setPaused(on) {
  if (!show) return;
  show.paused = on;
  for (const a of document.getAnimations()) on ? a.pause() : a.play();
}

async function playBattle(root, b) {
  const me = (show = { skip: false, paused: false });
  const teams = [b.mine, b.theirs];
  const hp = teams.map((t) => t.map((m) => ({ hp: m.fainted ? 0 : m.hp })));
  const color = COLORS[b.leader.type] || '#6a5acd';
  const foe = b.leader.name; // may be another player's name: only ever written as text
  const arena = el(`<div class="arena">${gymArt(b.leader.type, b.index)}
    <div class="spot s0"></div><div class="spot s1"></div>
    <div class="hpbox s0" hidden></div><div class="hpbox s1" hidden></div>
    <div class="flash"></div><div class="msg" role="status"></div></div>`);
  root.replaceChildren(arena);
  const $ = (s) => arena.querySelector(s);
  const spot = [$('.spot.s0'), $('.spot.s1')], box = [$('.hpbox.s0'), $('.hpbox.s1')], msg = $('.msg');
  const active = [null, null];
  const nameOf = (s) => monName(teams[s][active[s]]);
  const say = (text) => (msg.textContent = text);

  const balls = (s) => `<span class="balls">${hp[s].map((m) => `<i class="${m.hp <= 0 ? 'out' : ''}"></i>`).join('')}</span>`;
  const drawBox = (s) => {
    const m = teams[s][active[s]], v = hp[s][active[s]].hp;
    if (box[s].dataset.i !== String(active[s])) {
      box[s].dataset.i = active[s];
      box[s].innerHTML = `<div class="top"><span>${monName(m)}</span><span>Lv${m.level}</span></div><div class="hp"><i></i></div><div class="top"><span class="pips"></span><span class="num"></span></div>`;
    }
    const fill = box[s].querySelector('.hp i');
    fill.style.width = v + '%';
    fill.style.backgroundColor = v > 50 ? '' : v > 20 ? '#f5b82e' : '#e8434f';
    box[s].querySelector('.num').textContent = Math.round(v) + '%';
    box[s].querySelector('.pips').innerHTML = balls(s);
  };
  const centre = (s) => {
    const a = arena.getBoundingClientRect(), r = spot[s].getBoundingClientRect();
    return [r.left - a.left + r.width / 2, r.top - a.top + r.height * 0.55];
  };
  const spawn = (html, [x, y]) => {
    const n = el(html);
    n.style.left = x + 'px';
    n.style.top = y + 'px';
    arena.append(n);
    return n;
  };
  const burst = (at, c, count) => {
    for (let k = 0; k < count; k++) {
      const n = spawn(`<div class="spark" style="--c:${c}"></div>`, at);
      const angle = (k / count) * Math.PI * 2, far = 40 + Math.random() * 45;
      anim(n, [{ transform: 'translate(-50%,-50%)', opacity: 1 }, { transform: `translate(${Math.cos(angle) * far}px,${Math.sin(angle) * far}px) rotate(200deg) scale(.3)`, opacity: 0 }], 420, { fill: 'forwards' }).then(() => n.remove());
    }
  };

  // Leader entrance
  const face = b.leader.slug ? `<img src="assets/trainers/${b.leader.slug}.png" alt="">` : '<img src="assets/trophy.svg" alt="">';
  const intro = el(`<div class="intro" style="--c:${color}">${face}<h2></h2><p class="sub"></p></div>`);
  intro.querySelector('h2').textContent = foe;
  intro.querySelector('p').textContent = b.leader.title;
  arena.append(intro);
  beep(220, 0.3, 'sawtooth', 440);
  if (b.syn) {
    const on = [...b.syn.mine.duos.map((d) => '💞 ' + DUOS[d].n), ...b.syn.mine.tags.filter((t) => t.level).map((t) => `${TAGS[t.id].icon} ${TAGS[t.id].n}`)];
    if (on.length) intro.append(el(`<p class="boosts">Your boosts<br><b>${on.join(' · ')}</b></p>`));
    if (b.syn.theirs.id) intro.append(el(`<p class="boosts">Theirs<br><b>${TAGS[b.syn.theirs.id].icon} ${TAGS[b.syn.theirs.id].n}</b></p>`));
  }
  await anim(intro.querySelector('img'), [{ transform: 'translateX(120%) scale(.8)' }, { transform: 'translateX(-8%) scale(1.08)' }, { transform: 'none' }], 650);
  await wait(700);
  await anim(intro, [{ opacity: 1 }, { opacity: 0, transform: 'scale(1.15)' }], 300, { fill: 'forwards' });
  intro.remove();

  async function sendOut(e) {
    const { s } = e;
    active[s] = e.i;
    hp[s][e.i].hp = e.hp;
    say(s === 0 ? `Go, ${nameOf(s)}!` : `${foe} sends out ${nameOf(s)}!`);
    spot[s].replaceChildren();
    const at = centre(s);
    const ball = spawn('<div class="ball"></div>', at);
    const from = s === 0 ? -140 : 140;
    await anim(ball, [{ transform: `translate(${from}px,40px)` }, { transform: `translate(${from / 2}px,-90px) rotate(360deg)` }, { transform: 'translate(-50%,0) rotate(720deg)' }], 420, { fill: 'forwards' });
    ball.remove();
    beep(600, 0.12, 'square', 500);
    spot[s].innerHTML = spriteImg(monArt(teams[s][e.i]), 'pk', s === 0);
    const img = spot[s].firstChild;
    img.onload = () => (img.style.width = Math.min(img.naturalWidth * 2.2, spot[s].clientWidth) + 'px');
    burst(at, '#fff', 8);
    box[s].hidden = false;
    drawBox(s);
    await anim(img, [{ transform: 'scale(.1)', filter: 'brightness(8)' }, { transform: 'scale(1.15)', filter: 'brightness(3)' }, { transform: 'none', filter: 'none' }], 380);
    await wait(150);
  }

  async function hit(e) {
    const s = e.s, d = 1 - s, c = COLORS[e.type];
    const from = centre(s), to = centre(d), dx = to[0] - from[0], dy = to[1] - from[1];
    const img = spot[s].firstChild, target = spot[d].firstChild;
    say(`${nameOf(s)} attacks! (${e.type})`);
    if (e.physical) {
      beep(180, 0.1, 'sawtooth', 200);
      await anim(img, [{ transform: 'none' }, { transform: `translate(${-dx * 0.08}px,${-dy * 0.08}px) scale(.95)`, offset: 0.3 }, { transform: `translate(${dx * 0.65}px,${dy * 0.65}px) scale(1.1)`, offset: 0.75 }, { transform: 'none' }], 380, { easing: 'ease-in' });
    } else {
      beep(300, 0.3, 'triangle', 600);
      anim(img, [{ filter: 'none' }, { filter: `drop-shadow(0 0 14px ${c}) brightness(1.6)` }, { filter: 'none' }], 320);
      const shots = [0, 1, 2].map(async (k) => {
        const orb = spawn(`<div class="orb" style="--c:${c}"></div>`, from);
        orb.style.opacity = 0;
        await anim(orb, [{ transform: 'translate(-50%,-50%) scale(.4)', opacity: 1 }, { transform: `translate(${dx}px,${dy + (k - 1) * 14}px) scale(1.2)`, opacity: 1 }], 330, { delay: (k * 70) / settings.speed, easing: 'ease-in' });
        orb.remove();
      });
      await Promise.all(shots);
      await wait(120);
    }
    if (e.eff === 0) {
      say(`It has no effect on ${nameOf(d)}.`);
      spawn('<div class="dmg">0</div>', to).animate([{ opacity: 1 }, { opacity: 0 }], { duration: 700, fill: 'forwards' });
      return wait(600);
    }
    const big = e.eff > 1;
    const lost = Math.round(Math.min(e.dmg, hp[d][active[d]].hp)); // a knockout never reads past what was left
    hp[d][active[d]].hp = e.hp;
    drawBox(d);
    beep(big ? 140 : 110, big ? 0.28 : 0.14, 'square', -80, big ? 0.12 : 0.08);
    burst(to, c, big ? 16 : 8);
    const n = spawn(`<div class="dmg${big ? ' big' : ''}">-${lost}%</div>`, to);
    anim(n, [{ transform: 'translate(-50%,-20px) scale(.5)' }, { transform: 'translate(-50%,-55px) scale(1.25)', offset: 0.3 }, { transform: 'translate(-50%,-80px)', opacity: 0 }], 750, { fill: 'forwards' }).then(() => n.remove());
    const k = big ? 12 : e.eff < 1 ? 3 : 6;
    anim(arena, [0, 1, -1, 0.6, -0.4, 0].map((m) => ({ transform: `translateY(${m * k}px)` })), 220);
    if (big) anim($('.flash'), [{ opacity: 0.85 }, { opacity: 0 }], 200);
    say(big ? "It's super effective!" : e.eff < 1 ? "It's not very effective..." : `${nameOf(d)} takes a hit.`);
    await anim(target, [{ transform: 'none', filter: 'brightness(5)' }, { transform: `translateX(${d ? 16 : -16}px)`, opacity: 0.2 }, { transform: 'translateX(0)', opacity: 1 }, { opacity: 0.3 }, { opacity: 1, filter: 'none' }], 380);
    await wait(big ? 300 : 160);
  }

  async function heal(e) {
    hp[e.s][active[e.s]].hp = e.hp;
    drawBox(e.s);
    say(`${nameOf(e.s)} healed with its Leftovers.`);
    beep(700, 0.1, 'sine', 300);
    await wait(280);
  }

  // Synergy: picking up what a fallen teammate left, and Counter.
  async function pickedUp(e) {
    say(`${TAGS[e.id].icon} ${TAGS[e.id].n}! ${nameOf(e.s)} is stronger!`);
    beep(520, 0.25, 'triangle', 500);
    burst(centre(e.s), '#ffd23a', 16);
    await anim(spot[e.s].firstChild, [{ transform: 'none', filter: 'none' }, { transform: 'scale(1.2)', filter: 'brightness(1.8) drop-shadow(0 0 12px #ffd23a)' }, { transform: 'none', filter: 'none' }], 480);
    await wait(350);
  }
  async function countered(e) {
    const d = 1 - e.s, lost = Math.round(hp[d][active[d]].hp - e.hp);
    hp[d][active[d]].hp = e.hp;
    drawBox(d);
    say(`🛡️ ${nameOf(e.s)} sends damage back!`);
    beep(260, 0.15, 'square', 120);
    burst(centre(d), '#ffd23a', 8);
    const n = spawn(`<div class="dmg">-${lost}%</div>`, centre(d));
    anim(n, [{ transform: 'translate(-50%,-20px)' }, { transform: 'translate(-50%,-70px)', opacity: 0 }], 700, { fill: 'forwards' }).then(() => n.remove());
    await wait(420);
  }

  async function faint(e) {
    const img = spot[e.s].firstChild;
    say(`${nameOf(e.s)} fainted!`);
    hp[e.s][e.i].hp = 0;
    drawBox(e.s);
    beep(400, 0.5, 'sawtooth', -350);
    await anim(img, [{ transform: 'none', opacity: 1 }, { transform: 'translateY(70%) scaleY(.2)', opacity: 0, filter: 'grayscale(1)' }], 500, { fill: 'forwards', easing: 'ease-in' });
    spot[e.s].replaceChildren();
    await wait(200);
  }

  for (const e of b.events) {
    if (me.skip || me !== show) break;
    if (e.t === 'send') await sendOut(e);
    else if (e.t === 'hit') await hit(e);
    else if (e.t === 'faint') await faint(e);
    else if (e.t === 'heal') await heal(e);
    else if (e.t === 'syn') await pickedUp(e);
    else if (e.t === 'counter') await countered(e);
  }
  if (me !== show) return;
  if (!me.skip) {
    say(b.won ? `You beat ${foe}!` : `${foe} wins.`);
    if (b.won) {
      const [w, h] = [arena.clientWidth / 2, arena.clientHeight * 0.4];
      // A gym leader's own badge; the Elite Four and the Champion give pieces of the Champion Badge.
      const piece = !b.pvp && b.index >= 8 ? b.index - 7 : 0;
      const badge = spawn(piece ? `<div class="badge jigsaw${piece === 5 ? ' done' : ''}">${puzzle(piece, piece)}</div>`
        : `<img class="badge art" src="${b.badge || 'assets/trophy.svg'}" alt="">`, [w, h]);
      if (piece) say(piece === 5 ? 'The Champion Badge is complete!' : `You won a piece of the Champion Badge! (${piece} of 5)`);
      else if (!b.pvp) say(b.badge.includes('items/') ? `You won ${foe}'s Z-Crystal!` : `You won ${foe}'s badge!`);
      anim(badge, [{ transform: 'translate(-50%,-50%) scale(0) rotate(-220deg)' }, { transform: 'translate(-50%,-50%) scale(1.35) rotate(10deg)' }, { transform: 'translate(-50%,-50%) scale(1)' }], 600, { fill: 'forwards' });
      burst([w, h], '#ffd23a', 20);
    }
    (b.won ? [523, 659, 784, 1047] : [392, 330, 262]).forEach((f, k) => setTimeout(() => beep(f, 0.22), k * 130));
    await wait(!b.pvp && b.index >= 8 ? 2800 : 1800);
  }
  show = null;
}

// The white-silhouette evolution scene.
async function playEvolution(root, from, to) {
  const me = (show = { skip: false, paused: false });
  const view = el(`<div class="arena" style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;background:radial-gradient(#4a3d8a,#171233)">
    ${spriteImg(from, 'evo')}<div class="msg" role="status">What? ${DATA.dex[from].n} is evolving!</div></div>`);
  root.replaceChildren(view);
  const img = view.querySelector('img'), msg = view.querySelector('.msg');
  await wait(500);
  for (let k = 0; k < 6 && !me.skip; k++) {
    img.src = spriteUrl(k % 2 ? to : from);
    beep(300 + k * 120, 0.15, 'triangle', 200);
    await anim(img, [{ filter: 'brightness(0) invert(1)', transform: 'scale(.7)' }, { filter: 'brightness(0) invert(1)', transform: 'scale(1.2)' }], 340 - k * 40);
  }
  img.src = spriteUrl(to);
  msg.textContent = `${DATA.dex[from].n} evolved into ${DATA.dex[to].n}!`;
  [523, 659, 784].forEach((f, k) => setTimeout(() => beep(f, 0.25), k * 120));
  await anim(img, [{ transform: 'scale(1.6)', filter: 'brightness(6)' }, { transform: 'none', filter: 'none' }], 600);
  await wait(900);
  if (me === show) show = null;
}
