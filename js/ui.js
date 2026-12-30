// Screens. One run is kept in localStorage; every change goes through save().
const SAVE = 'gauntlet-v1';
const stored = (() => { try { return JSON.parse(localStorage.getItem(SAVE)) || {}; } catch { return {}; } })();
const settings = { sound: true, speed: 1, ...stored.settings };
let run = stored.run || null;
let best = stored.best || { score: 0, badges: 0, wins: {} };
const save = () => { try { localStorage.setItem(SAVE, JSON.stringify({ settings, run, best })); } catch {} };

const screen = document.getElementById('screen');
const overlay = document.getElementById('overlay');
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const chips = (dex) => DATA.dex[dex].t.map((t) => `<span class="type" style="--c:${COLORS[t]}">${t}</span>`).join(' ');
const badgeBar = () => `<div class="badges" aria-label="${run.badges} of 13 wins">${Array.from({ length: 13 }, (_, i) => `<i class="${i < run.badges ? 'on' : ''}"></i>`).join('')}</div>`;
const over = () => !run || run.status === 'won' || run.status === 'lost';

// Every button carries data-act; handlers live in ACT.
function view(html) {
  screen.innerHTML = html;
  screen.scrollTop = 0;
}
document.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-act]');
  if (b && !b.disabled) ACT[b.dataset.act](b.dataset.arg);
});

const account = createArcade('html-gauntlet');

const PAUSE_ICON = '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>';
const typeColor = (t) => COLORS[t] || '#6a5acd';
const monColor = (dex) => typeColor(DATA.dex[dex].t[0]);
// A room from the battle backdrops, used as scenery behind a panel.
const hero = (type, index, html, cls = '') => `<section class="hero ${cls}">${gymArt(type, index, true)}<div class="on">${html}</div></section>`;
// Buttons that must never end up under the phone's own bar: they stick to the bottom of the screen.
const dock = (html) => `<div class="dock">${html}</div>`;

function menu() {
  const parade = [6, 25, 9, 3].map((i) => spriteImg(i)).join('');
  view(`${hero(undefined, 12, `<img class="trophy" src="assets/trophy.svg" alt=""><h1>Gauntlet</h1><div class="parade">${parade}</div>`, 'title')}
    <div class="stats"><span><b>${best.badges}</b>best wins</span><span><b>${best.score}</b>best score</span><span><b>${Object.keys(best.wins).length}/9</b>regions</span></div>
    ${dock(`${!over() ? `<button class="go" data-act="resume">Continue · ${cap(run.region)} · ${run.badges}/13</button>` : ''}
    <button class="${over() ? 'go' : ''}" data-act="regions">New run</button>
    <div class="row"><button data-act="rules">How to play</button><button data-act="settings">Settings</button></div>
    <div class="row"><a class="btn" href="../">Back to Arcade</a><button class="flag" data-suggest aria-label="Send a suggestion">${ARCADE_FLAG}</button></div>`)}`);
}

function regions() {
  view(`<h2>Pick a region</h2><div class="regions">${REGION_LIST.map((r) => `<button class="region" data-act="start" data-arg="${r}" style="--c:${monColor(DATA.starters[r][GEN[r] % 3])}"><b>${cap(r)}${best.wins[r] ? ' <span class="win">★</span>' : ''}</b><span>${DATA.starters[r].map((i) => spriteImg(i)).join('')}</span></button>`).join('')}</div>
    ${dock(`<div class="row"><button data-act="menu">Back</button><button class="go" data-act="start" data-arg="">Surprise me</button></div>`)}`);
}

const header = () => `<div class="bar"><span>${cap(run.region)} · ${run.badges}/13</span><span>🎟 ${run.tokens}</span><button data-act="pause" aria-label="Pause">${PAUSE_ICON}</button></div>${badgeBar()}`;

// The team, two to a row. With `tap`, touching one sends it to the front.
const teamGrid = (tap) => `<div class="team">${run.team.map((m, i) => {
  const d = DATA.dex[m.dex], tag = tap ? 'button' : 'div';
  return `<${tag} class="mon ${m.fainted ? 'out' : ''}" style="--c:${monColor(m.dex)}" ${tap ? `data-act="lead" data-arg="${i}" aria-label="Make ${d.n} the lead"` : ''}>
    <span class="pic">${spriteImg(m.dex)}</span><span class="info"><b>${tap ? i + 1 + '. ' : ''}${d.n}</b><small>${m.fainted ? 'Fainted' : 'Lv' + playerLevel(run.badges)}</small><span class="types">${chips(m.dex)}</span></span></${tag}>`;
}).join('')}</div>`;

const tray = () => `<div class="tray" aria-label="Your team">${Array.from({ length: 6 }, (_, i) => {
  const m = run.team[i];
  return m ? `<span class="${m.fainted ? 'out' : ''}" style="--c:${monColor(m.dex)}">${spriteImg(m.dex)}</span>` : '<span></span>';
}).join('')}</div>`;

function draftScreen() {
  const d = run.draft, first = run.badges === 0;
  view(`${header()}${tray()}${hero(dominantType(d.pool)[0], 0, `<h2>${d.route}</h2><p>${first ? `Pick ${run.team.length + 1} of 3` : 'Add one to your team'}</p>`, 'route')}
    <div class="fill"><div class="grid">${d.pool.map((i) => `<button class="card" data-act="pick" data-arg="${i}" style="--c:${monColor(i)}"><span class="pic">${spriteImg(i)}</span><b>${DATA.dex[i].n}</b><span class="types">${chips(i)}</span></button>`).join('')}</div></div>
    ${dock(`<div class="row"><button data-act="reroll" ${run.tokens ? '' : 'disabled'}>New route (🎟 1)</button>${first ? '' : '<button data-act="skip">Skip</button>'}</div>`)}`);
}

function readyScreen() {
  const index = run.badges, leader = DATA.leaders[run.region][index];
  const theirs = opponentTeam(run, index), lead = theirs[0];
  const down = run.team.some((m) => m.fainted), none = run.team.every((m) => m.fainted);
  view(`${header()}
    ${teamGrid(true)}
    <p class="sub">1 fights first. Tap a Pokémon to move it to the front.</p>
    ${hero(leader.type, index, `<img class="face" src="assets/trainers/${leader.slug}.png" alt=""><div class="who"><h2>${leader.name}</h2><p>${leader.title}${leader.type ? ' · ' + cap(leader.type) : ''}</p>
      <span class="balls" aria-label="${theirs.length} Pokémon">${'<i></i>'.repeat(theirs.length)}</span></div><figure>${spriteImg(lead.dex, 'lead')}<figcaption>Leads with ${DATA.dex[lead.dex].n}</figcaption></figure>`, 'versus')}
    ${dock(`${down ? `<button data-act="revive" ${run.tokens ? '' : 'disabled'}>Revive the whole team (🎟 1)</button>` : ''}
    <button class="go" data-act="fight" ${none ? 'disabled' : ''}>Battle!</button>
    ${none && !run.tokens ? '<button data-act="giveUp">No revives left: end run</button>' : ''}`)}`);
}

function evolveScreen() {
  const p = run.pending[0];
  view(`${header()}<h2>${DATA.dex[p.from].n} can become…</h2>
    <div class="grid">${p.options.map((i) => `<button class="card" data-act="evolve" data-arg="${i}" style="--c:${monColor(i)}"><span class="pic">${spriteImg(i)}</span><b>${DATA.dex[i].n}</b><span class="types">${chips(i)}</span></button>`).join('')}</div>`);
}

function overScreen() {
  const won = run.status === 'won';
  const index = Math.min(run.badges, 12), leader = DATA.leaders[run.region][index];
  view(`${hero(won ? undefined : leader.type, won ? 12 : index, `<h1 class="${won ? 'win' : 'lose'}">${won ? 'Champion!' : 'Run over'}</h1>
      <img class="${won ? 'trophy' : 'face'}" src="${won ? 'assets/trophy.svg' : `assets/trainers/${leader.slug}.png`}" alt=""><p>${won ? `You cleared ${cap(run.region)}` : `${leader.name} stopped you in ${cap(run.region)}`}</p>`, 'result')}
    ${badgeBar()}
    <div class="stats"><span><b>${run.badges}/13</b>wins</span><span><b>${scoreOf(run)}</b>points</span><span><b>${best.score}</b>best</span></div>
    ${teamGrid(false)}
    ${dock(`<button class="go" data-act="start" data-arg="${run.region}">Play again</button>
    <div class="row"><button data-act="regions">Change region</button><button data-act="menu">Main menu</button></div>`)}`);
}

function route() {
  if (!run) return menu();
  ({ draft: draftScreen, ready: readyScreen, evolve: evolveScreen, won: overScreen, lost: overScreen })[run.status]();
}

function record() {
  if (run.status !== 'won' && run.status !== 'lost') return;
  best.score = Math.max(best.score, scoreOf(run));
  best.badges = Math.max(best.badges, run.badges);
  if (run.status === 'won') best.wins[run.region] = true;
}

async function fight() {
  const b = battle(run);
  if (!b) return;
  record();
  save(); // the result is decided before the show, so closing the app can't re-roll it
  view(`<div class="bar"><span>${cap(run.region)} · Battle ${b.index + 1}/13</span><span class="row"><button data-act="speed">${settings.speed}×</button><button data-act="skipShow">Skip</button><button data-act="pause" aria-label="Pause">${PAUSE_ICON}</button></span></div><div id="stage" style="display:flex;flex-direction:column;flex:1"></div>`);
  const stage = () => document.getElementById('stage');
  const mine = stage();
  await playBattle(mine, b);
  if (stage() !== mine) return; // left for the menu mid-battle
  for (const e of b.evolved) {
    await playEvolution(mine, e.from, e.to);
    if (stage() !== mine) return;
  }
  route();
}

// ---- overlays ----
function modal(html) {
  overlay.innerHTML = `<div class="box">${html}</div>`;
  overlay.hidden = false;
}
function close() {
  overlay.hidden = true;
  setPaused(false);
}
const settingsBody = (back) => `<h2>Settings</h2><button data-act="sound">Sound: ${settings.sound ? 'On' : 'Off'}</button>
  <button data-act="speedSetting">Battle speed: ${settings.speed}×</button><button class="go" data-act="${back}">Back</button>`;
let settingsBack = 'close';
function pause() {
  setPaused(true);
  modal(`<h2>Paused</h2><button class="go" data-act="close">Resume</button><button data-act="pauseSettings">Settings</button>
    <button data-act="menu">Main menu</button><button data-act="giveUp">Give up this run</button>`);
}

const ACT = {
  menu() { show = null; close(); menu(); },
  regions,
  resume: route,
  start(region) { run = newRun(crypto.getRandomValues(new Uint32Array(1))[0], region || null); save(); route(); },
  pick(i) { draftPick(run, +i); save(); route(); },
  reroll() { reroll(run); save(); route(); },
  skip() { skipDraft(run); save(); route(); },
  lead(i) { makeLead(run, +i); save(); route(); },
  revive() { revive(run); save(); route(); },
  evolve(i) { const from = run.pending[0].from; chooseEvolution(run, +i); record(); save(); view('<div id="stage" style="display:flex;flex-direction:column;flex:1"></div>'); playEvolution(document.getElementById('stage'), from, +i).then(route); },
  fight,
  skipShow() { if (show) show.skip = true; },
  speed() { settings.speed = settings.speed === 1 ? 2 : 1; save(); document.querySelector('[data-act=speed]').textContent = settings.speed + '×'; },
  pause,
  close,
  settings() { settingsBack = 'close'; modal(settingsBody(settingsBack)); },
  pauseSettings() { settingsBack = 'pause'; modal(settingsBody(settingsBack)); },
  sound() { settings.sound = !settings.sound; save(); modal(settingsBody(settingsBack)); },
  speedSetting() { settings.speed = settings.speed === 1 ? 2 : 1; save(); modal(settingsBody(settingsBack)); },
  giveUp() { show = null; run.status = 'lost'; record(); save(); close(); route(); },
  rules() {
    modal(`<h2>How to play</h2><ul>
      <li>Pick 3 Pokémon, then add one after each win, up to 6.</li>
      <li>Battles play by themselves. Your lead fights first, so order your team to beat the next leader.</li>
      <li>Type matchups matter most. The faster Pokémon strikes first.</li>
      <li>A fainted Pokémon is gone unless you revive.</li>
      <li>🎟 Tokens revive your team or change the route. You start with 3 and earn one every 3 wins.</li>
      <li>Your team gains 4 levels per win and evolves after wins 3 and 6, then every win from 8.</li></ul>
      <button class="go" data-act="close">Got it</button>`);
  },
};

document.addEventListener('keydown', (e) => {
  if ((e.key === 'Escape' || e.key.toLowerCase() === 'p') && !over()) overlay.hidden ? pause() : close();
});
document.addEventListener('visibilitychange', () => { if (document.hidden && show) pause(); });
document.addEventListener('click', (e) => { if (e.target.closest('[data-suggest]')) account.openSuggest(); });

menu();
