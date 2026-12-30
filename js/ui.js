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
  window.scrollTo(0, 0);
}
document.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-act]');
  if (b && !b.disabled) ACT[b.dataset.act](b.dataset.arg);
});

const account = createArcade('html-gauntlet');

function menu() {
  view(`<h1>Gauntlet</h1><p class="sub">13 battles. 8 gyms, the Elite Four, the Champion.<br>One loss ends the run.</p>
    <p class="sub">Best: ${best.badges} wins · ${best.score} points</p>
    ${!over() ? `<button class="go" data-act="resume">Continue · ${cap(run.region)} · ${run.badges}/13</button>` : ''}
    <button class="${over() ? 'go' : ''}" data-act="regions">New run</button>
    <div class="row"><button data-act="rules">How to play</button><button data-act="settings">Settings</button></div>
    <div class="row push"><a class="btn" href="../">Back to Arcade</a><button class="flag" data-suggest aria-label="Send a suggestion">${ARCADE_FLAG}</button></div>`);
}

function regions() {
  view(`<h2>Pick a region</h2><div class="grid">${REGION_LIST.map((r) => `<button class="card" data-act="start" data-arg="${r}">${spriteImg(DATA.starters[r][0])}<b>${cap(r)}</b>${best.wins[r] ? '<span class="win">★ Cleared</span>' : ''}</button>`).join('')}</div>
    <button data-act="start" data-arg="">Surprise me</button><button class="push" data-act="menu">Back</button>`);
}

const header = () => `<div class="bar"><span>${cap(run.region)} · ${run.badges}/13</span><span>🎟 ${run.tokens}</span><button data-act="pause" aria-label="Pause">⏸</button></div>${badgeBar()}`;

function monRow(m, i, order) {
  const d = DATA.dex[m.dex];
  return `<div class="mon ${m.fainted ? 'out' : ''}">${spriteImg(m.dex)}<div class="info"><b>${d.n}</b> <small>${m.fainted ? 'Fainted' : 'Lv' + playerLevel(run.badges)}</small><br>${chips(m.dex)}</div>
    ${order ? `<button data-act="up" data-arg="${i}" aria-label="Move ${d.n} up" ${i ? '' : 'disabled'}>▲</button>` : ''}</div>`;
}

function draftScreen() {
  const d = run.draft, first = run.badges === 0;
  view(`${header()}<h2>${d.route}</h2><p class="sub">${first ? `Pick ${run.team.length + 1} of 3` : 'Add one to your team'}</p>
    <div class="grid">${d.pool.map((i) => `<button class="card" data-act="pick" data-arg="${i}">${spriteImg(i)}<b>${DATA.dex[i].n}</b><span>${chips(i)}</span></button>`).join('')}</div>
    <div class="row"><button data-act="reroll" ${run.tokens ? '' : 'disabled'}>New route (🎟 1)</button>${first ? '' : '<button data-act="skip">Skip</button>'}</div>
    ${run.team.length ? `<p class="sub">Your team</p>${run.team.map((m, i) => monRow(m, i, false)).join('')}` : ''}`);
}

function readyScreen() {
  const leader = DATA.leaders[run.region][run.badges];
  const lead = opponentTeam(run, run.badges)[0];
  const down = run.team.some((m) => m.fainted), none = run.team.every((m) => m.fainted);
  view(`${header()}
    <div class="leader" style="--c:${COLORS[leader.type] || '#6a5acd'}"><img class="face" src="assets/trainers/${leader.slug}.png" alt="">
      <div><b>${leader.name}</b><br><small>${leader.title}${leader.type ? ' · ' + leader.type : ''}</small><br><small>Leads with ${DATA.dex[lead.dex].n}</small></div>${spriteImg(lead.dex, 'lead')}</div>
    <p class="sub">Your lead fights first. ▲ changes the order.</p>
    ${run.team.map((m, i) => monRow(m, i, true)).join('')}
    <div class="push"></div>
    ${down ? `<button data-act="revive" ${run.tokens ? '' : 'disabled'}>Revive the whole team (🎟 1)</button>` : ''}
    <button class="go" data-act="fight" ${none ? 'disabled' : ''}>Battle!</button>
    ${none && !run.tokens ? '<button data-act="giveUp">No revives left: end run</button>' : ''}`);
}

function evolveScreen() {
  const p = run.pending[0];
  view(`${header()}<h2>${DATA.dex[p.from].n} can become…</h2>
    <div class="grid">${p.options.map((i) => `<button class="card" data-act="evolve" data-arg="${i}">${spriteImg(i)}<b>${DATA.dex[i].n}</b><span>${chips(i)}</span></button>`).join('')}</div>`);
}

function overScreen() {
  const won = run.status === 'won';
  view(`<h1 class="${won ? 'win' : 'lose'}">${won ? 'Champion!' : 'Run over'}</h1>
    <p class="sub">${cap(run.region)} · ${run.badges}/13 wins</p>${badgeBar()}
    <h2>${scoreOf(run)} points</h2><p class="sub">Best: ${best.score}</p>
    ${run.team.map((m, i) => monRow(m, i, false)).join('')}
    <button class="go push" data-act="start" data-arg="${run.region}">Play again</button>
    <div class="row"><button data-act="regions">Change region</button><button data-act="menu">Main menu</button></div>`);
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
  view(`<div class="bar"><span>${cap(run.region)} · Battle ${b.index + 1}/13</span><span class="row"><button data-act="speed">${settings.speed}×</button><button data-act="skipShow">Skip</button><button data-act="pause" aria-label="Pause">⏸</button></span></div><div id="stage" style="display:flex;flex-direction:column;flex:1"></div>`);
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
  up(i) { moveUp(run, +i); save(); route(); },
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
