// Screens. Runs are kept in localStorage, one per mode; every change goes through save().
const SAVE = 'gauntlet-v1';
const stored = (() => { try { return JSON.parse(localStorage.getItem(SAVE)) || {}; } catch { return {}; } })();
const settings = { sound: true, speed: 1, ...stored.settings };
// Slots: 'classic', 'tvb' and 'vs:<match>'. `run` is the one being played.
const runs = stored.runs || (stored.run ? { classic: stored.run } : {});
const slotOf = (r) => (r.mode === 'vs' ? 'vs:' + r.match : r.mode === 'tvb' ? 'tvb' : 'classic');
let run = runs[stored.cur || 'classic'] || null;
let best = stored.best || { score: 0, badges: 0, wins: {} };
const save = () => {
  if (run) runs[slotOf(run)] = run;
  try { localStorage.setItem(SAVE, JSON.stringify({ settings, runs, cur: run && slotOf(run), best })); } catch {}
  if (run?.mode === 'vs') pushVs(run);
};

const screen = document.getElementById('screen');
const overlay = document.getElementById('overlay');
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const chip = (t) => `<span class="type" style="--c:${COLORS[t]}">${t}</span>`;
const chips = (dex) => DATA.dex[dex].t.map(chip).join(' ');
const badgeBar = () => `<div class="badges" aria-label="${run.badges} of 13 wins">${Array.from({ length: 13 }, (_, i) => `<i class="${i < run.badges ? 'on' : ''}"></i>`).join('')}</div>`;
const over = () => !run || run.status === 'won' || run.status === 'lost';

// Every button carries data-act; handlers live in ACT.
// `page` names the screen showing, so late network answers don't draw over another one.
let page = '', token = 0, names = [];
// Another player's name: a placeholder, filled in as text once the screen is drawn.
const who = (n) => `<b data-n="${names.push(n) - 1}"></b>`;
function view(html, id = '') {
  page = id;
  token++;
  screen.innerHTML = html;
  for (const e of screen.querySelectorAll('[data-n]')) e.textContent = names[e.dataset.n];
  names = [];
  screen.scrollTop = 0;
}
document.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-act]');
  if (b && !b.disabled) ACT[b.dataset.act](b.dataset.arg);
});

const PAUSE_ICON = '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>';
const typeColor = (t) => COLORS[t] || '#6a5acd';
const monColor = (dex) => typeColor(DATA.dex[dex].t[0]);
// A room from the battle backdrops, used as scenery behind a panel.
const hero = (type, index, html, cls = '') => `<section class="hero ${cls}">${gymArt(type, index, true)}<div class="on">${html}</div></section>`;
// Buttons that must never end up under the phone's own bar: they stick to the bottom of the screen.
const dock = (html) => `<div class="dock">${html}</div>`;

function menu() {
  const parade = [6, 25, 9, 3].map((i) => spriteImg(i)).join('');
  const me = account.user ? `<button data-act="profile">👤 ${who(account.name ?? 'Player')}</button>` : account.online ? '<button data-act="signIn">Sign in with Google</button>' : '';
  view(`${hero(undefined, 12, `<img class="trophy" src="assets/trophy.svg" alt=""><h1>Gauntlet</h1><div class="parade">${parade}</div>`, 'title')}
    <div class="stats"><span><b>${best.badges}</b>best wins</span><span><b>${best.tvb || 0}</b>${best.vbest ? '★ Very Best' : 'best TVB'}</span><span><b>${Object.keys(best.wins).length}/9</b>regions</span></div>
    ${dock(`${!over() ? `<button class="go" data-act="resume">Continue · ${label()} · ${run.badges}/13</button>` : ''}
    <div class="row"><button class="${over() ? 'go' : ''}" data-act="regions">New run</button><button data-act="tvb">The Very Best</button></div>
    <div class="row"><button data-act="versus">VS</button><button data-act="koth">King of the Hill</button></div>
    <div class="row"><button data-act="board">Leaderboard</button><button data-act="rules">How to play</button><button data-act="settings">Settings</button></div>
    ${me ? `<div class="row">${me}</div>` : ''}
    <div class="row"><a class="btn" href="../">Back to Arcade</a><button class="flag" data-suggest aria-label="Send a suggestion">${ARCADE_FLAG}</button></div>`)}`, 'menu');
}

function regions() {
  view(`<h2>Pick a region</h2><div class="regions">${REGION_LIST.map((r) => `<button class="region" data-act="start" data-arg="${r}" style="--c:${monColor(DATA.starters[r][GEN[r] % 3])}"><b>${cap(r)}${best.wins[r] ? ' <span class="win">★</span>' : ''}</b><span>${DATA.starters[r].map((i) => spriteImg(i)).join('')}</span></button>`).join('')}</div>
    ${dock(`<div class="row"><button data-act="menu">Back</button><button class="go" data-act="start" data-arg="">Surprise me</button></div>`)}`);
}

const label = () => (run.mode === 'tvb' ? `Round ${run.round}/9` : (run.mode === 'vs' ? 'VS · ' : '') + cap(run.region));
const header = () => `<div class="bar"><span>${label()} · ${run.badges}/13</span><span>🎟 ${run.tokens}</span><button data-act="pause" aria-label="Pause">${PAUSE_ICON}</button></div>${badgeBar()}`;

const itemTag = (m) => (m.item ? `${ITEMS[m.item].icon} ${ITEMS[m.item].n}` : '');
// A team, two to a row. With `act`, touching one does that with its position.
const teamGrid = (team, act, level) => `<div class="team">${team.map((m, i) => {
  const n = monName(m), tag = act ? 'button' : 'div';
  return `<${tag} class="mon ${m.fainted ? 'out' : ''}" style="--c:${monColor(m.dex)}" ${act ? `data-act="${act}" data-arg="${i}" aria-label="Make ${n} the lead"` : ''}>
    <span class="pic">${spriteImg(monArt(m))}</span><span class="info"><b>${act ? i + 1 + '. ' : ''}${n}</b><small>${m.fainted ? 'Fainted' : 'Lv' + (level || m.level)} ${m.item ? `<i title="${itemTag(m)}">${ITEMS[m.item].icon}</i>` : ''}</small><span class="types">${monTypes(m).map(chip).join(' ')}</span></span></${tag}>`;
}).join('')}</div>`;

const tray = () => `<div class="tray" aria-label="Your team">${Array.from({ length: 6 }, (_, i) => {
  const m = run.team[i];
  return m ? `<span class="${m.fainted ? 'out' : ''}" style="--c:${monColor(m.dex)}">${spriteImg(monArt(m))}</span>` : '<span></span>';
}).join('')}</div>`;

const card = (dex, act) => `<button class="card" data-act="${act}" data-arg="${dex}" style="--c:${monColor(dex)}"><span class="pic">${spriteImg(dex)}</span><b>${DATA.dex[dex].n}</b><span class="types">${chips(dex)}</span></button>`;

function draftScreen() {
  const d = run.draft, first = !run.team.length || (run.badges === 0 && run.team.length < 3);
  const legendary = run.mode === 'tvb' && run.round >= 2 && !d.legendary;
  view(`${header()}${tray()}${hero(dominantType(d.pool)[0], 0, `<h2>${d.legendary ? 'Legendary roll' : d.route}</h2><p>${first ? `Pick ${run.team.length + 1} of 3` : 'Add one to your team'}</p>`, 'route')}
    <div class="fill"><div class="grid${d.pool.length > 9 ? ' many' : ''}">${d.pool.map((i) => card(i, 'pick')).join('')}</div></div>
    ${dock(`${legendary ? `<button data-act="legendary" ${canLegendary(run) ? '' : 'disabled'}>Legendary roll (🎟 ${legendaryCost(run)})</button>` : ''}
    <div class="row"><button data-act="reroll" ${run.tokens && !d.legendary ? '' : 'disabled'}>New route (🎟 1)</button>${first ? '' : '<button data-act="skip">Skip</button>'}</div>`)}`);
}

function readyScreen() {
  const index = run.badges, leader = leaderOf(run, index);
  const theirs = opponentTeam(run, index), lead = theirs[0];
  const down = run.team.some((m) => m.fainted), none = run.team.every((m) => m.fainted);
  view(`${header()}
    ${teamGrid(run.team, 'lead', levelOf(run))}
    <p class="sub">1 fights first. Tap a Pokémon to move it to the front.</p>
    ${hero(leader.type, index, `<img class="face" src="assets/trainers/${leader.slug}.png" alt=""><div class="who"><h2>${leader.name}</h2><p>${leader.title}${leader.type ? ' · ' + cap(leader.type) : ''}${run.mode === 'tvb' ? ' · ' + cap(leader.region) : ''}</p>
      <span class="balls" aria-label="${theirs.length} Pokémon">${'<i></i>'.repeat(theirs.length)}</span></div><figure>${spriteImg(monArt(lead), 'lead')}<figcaption>Leads with ${DATA.dex[lead.dex].n}${lead.item ? ' ' + ITEMS[lead.item].icon : ''}</figcaption></figure>`, 'versus')}
    ${dock(`${down ? `<button data-act="revive" ${run.tokens ? '' : 'disabled'}>Revive the whole team (🎟 1)</button>` : ''}
    <button class="go" data-act="fight" ${none ? 'disabled' : ''}>Battle!</button>
    ${none && !run.tokens ? '<button data-act="giveUp">No revives left: end run</button>' : ''}`)}`);
}

function evolveScreen() {
  const p = run.pending[0];
  view(`${header()}<h2>${DATA.dex[p.from].n} can become…</h2>
    <div class="grid">${p.options.map((i) => card(i, 'evolve')).join('')}</div>`);
}

// Between TVB rounds: one trophy, and who carries on.
let sel = null;
function breakScreen(scroll = 0) {
  const b = run.break;
  if (!sel || sel.key !== run.seed + ':' + run.round) sel = { key: run.seed + ':' + run.round, trophy: null, keep: [0, 1, 2].filter((i) => i < b.pool.length), item: null, target: null };
  const max = keepLimit([...run.trophies, sel.trophy]), min = Math.min(3, b.pool.length);
  const on = (yes) => (yes ? ' on' : '');
  const itemInfo = (id) => (id.startsWith('mega:') ? { icon: '💎', n: MEGAS[id.slice(5)].n + ' stone', desc: `Mega-evolves your ${DATA.dex[id.slice(5)].n}.` } : ITEMS[id]);
  const gift = (t, act, id, chosen) => `<button class="gift${on(chosen)}" data-act="${act}" data-arg="${id}"><span>${t.icon}</span><b>${t.n}</b><small>${t.desc}</small></button>`;
  const bag = sel.trophy === 'item_bag';
  const ready = sel.trophy && sel.keep.length >= min && sel.keep.length <= max && (!sel.item || sel.keep.includes(sel.target));
  view(`<h2>Round ${run.round} cleared!</h2>
    <div class="fill"><p class="sub">1. Choose a trophy</p><div class="gifts">${b.trophies.map((t) => gift(TROPHIES[t], 'trophy', t, sel.trophy === t)).join('')}</div>
    <p class="sub">2. Keep ${min === max ? min : min + ' to ' + max} (you can recruit from the Champion) · ${sel.keep.length}/${max}</p>
    <div class="grid">${b.pool.map((m, i) => `<button class="card${on(sel.keep.includes(i))}" data-act="keep" data-arg="${i}" aria-pressed="${sel.keep.includes(i)}" style="--c:${monColor(m.dex)}"><span class="pic">${spriteImg(monArt(m))}</span><b>${monName(m)}</b><small>${m.from === 'champion' ? 'Champion’s' : 'Yours'} ${m.item ? ITEMS[m.item].icon : ''}</small></button>`).join('')}</div>
    ${bag ? `<p class="sub">3. Take one thing from the bag</p><div class="gifts">${b.items.map((t) => gift(itemInfo(t), 'item', t, sel.item === t)).join('')}</div>` : ''}
    ${bag && sel.item ? `<p class="sub">Give it to</p><div class="row wrap">${sel.keep.filter((i) => !sel.item.startsWith('mega:') || b.pool[i].dex === +sel.item.slice(5)).map((i) => `<button class="${on(sel.target === i)}" data-act="target" data-arg="${i}">${monName(b.pool[i])}</button>`).join('') || '<p class="sub">Keep that Pokémon to use the stone.</p>'}</div>` : ''}</div>
    ${dock(`<button class="go" data-act="nextRound" ${ready ? '' : 'disabled'}>Start round ${run.round + 1}</button>`)}`, 'break');
  screen.querySelector('.fill').scrollTop = scroll;
}
const redrawBreak = () => breakScreen(screen.querySelector('.fill').scrollTop);

function overScreen() {
  const won = run.status === 'won';
  const index = Math.min(run.badges, 12), leader = leaderOf(run, index);
  const where = run.mode === 'tvb' ? `round ${run.round}` : cap(run.region);
  view(`${hero(won ? undefined : leader.type, won ? 12 : index, `<h1 class="${won ? 'win' : 'lose'}">${won ? (run.mode === 'tvb' ? 'The Very Best!' : 'Champion!') : 'Run over'}</h1>
      ${won ? `<div class="crest">${puzzle(5)}</div>` : `<img class="face" src="assets/trainers/${leader.slug}.png" alt="">`}<p>${won ? (run.mode === 'tvb' ? 'You beat every trainer there is' : `You cleared ${where}`) : `${leader.name} stopped you in ${where}`}</p>`, 'result')}
    ${badgeBar()}
    <div class="stats"><span><b>${run.mode === 'tvb' ? winsTotal(run) : run.badges + '/13'}</b>wins</span><span><b>${scoreOf(run)}</b>points</span><span><b>${run.mode === 'tvb' ? best.tvb || 0 : best.badges}</b>best wins</span></div>
    <div class="fill">${!won && run.badges > 8 ? `<div class="pieces"><span>${puzzle(run.badges - 8)}</span>Champion Badge: ${run.badges - 8} of 5 pieces</div>` : ''}<p class="sub" id="rank"></p>
    ${teamGrid(run.team, null, levelOf(run))}</div>
    ${dock(run.mode === 'vs' ? `<button class="go" data-act="match" data-arg="${run.match}">Back to the match</button><button data-act="menu">Main menu</button>`
      : `<button class="go" data-act="again">Play again</button>
    <div class="row">${run.mode === 'tvb' ? '<button data-act="board" data-arg="tvb">Leaderboard</button>' : '<button data-act="regions">Change region</button>'}<button data-act="menu">Main menu</button></div>`)}`, 'over');
  if (run.mode !== 'vs') showRank(run);
}

function route() {
  if (!run) return menu();
  ({ draft: draftScreen, ready: readyScreen, evolve: evolveScreen, break: () => breakScreen(), won: overScreen, lost: overScreen })[run.status]();
}

function record() {
  if (run.mode === 'tvb') {
    best.tvb = Math.max(best.tvb || 0, winsTotal(run));
    if (run.status === 'won') best.vbest = true;
  }
  if (run.status !== 'won' && run.status !== 'lost') return;
  run.week ||= weekKey();
  if (run.mode !== 'tvb') best.badges = Math.max(best.badges, run.badges);
  best.score = Math.max(best.score, scoreOf(run));
  if (run.status === 'won' && run.mode === 'classic') best.wins[run.region] = true;
  publish(run);
}

// Plays one battle on screen. False if the player left in the middle.
let watching = null; // a replay or a King fight, which has no run behind it
async function playFight(title, b) {
  view(`<div class="bar"><span>${title}</span><span class="row"><button data-act="speed">${settings.speed}×</button><button data-act="skipShow">Skip</button><button data-act="pause" aria-label="Pause">${PAUSE_ICON}</button></span></div><div id="stage" style="display:flex;flex-direction:column;flex:1"></div>`, 'fight');
  const mine = document.getElementById('stage');
  await playBattle(mine, b);
  return document.getElementById('stage') === mine && mine;
}

async function fight() {
  const b = battle(run);
  if (!b) return;
  record();
  save(); // the result is decided before the show, so closing the app can't re-roll it
  const stage = await playFight(`${label()} · Battle ${b.index + 1}/13`, b);
  if (!stage) return;
  for (const e of b.evolved) {
    await playEvolution(stage, e.from, e.to);
    if (document.getElementById('stage') !== stage) return;
  }
  route();
}

// A fight between players: nothing changes afterwards, it's just watched.
async function watch(title, f, foe, then) {
  watching = then;
  const done = await playFight(title, { ...f, index: 12, badge: null, pvp: true, leader: { name: foe, title: 'Player battle', type: null, slug: null } });
  watching = null;
  if (done) then();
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
  <button data-act="speedSetting">Battle speed: ${settings.speed}×</button>
  <button data-act="lift">Buttons hidden? Raise them: ${settings.lift ? '+' + settings.lift : 'off'}</button><button class="go" data-act="${back}">Back</button><p class="sub">${screenInfo()}</p>`;
// Numbers to send back if a phone still hides the buttons.
function screenInfo() {
  const probe = document.body.appendChild(document.createElement('div'));
  probe.style.cssText = 'position:fixed;visibility:hidden;padding:env(safe-area-inset-top,0px) 0 env(safe-area-inset-bottom,0px)';
  const { paddingTop, paddingBottom } = getComputedStyle(probe);
  probe.remove();
  return `Screen ${innerWidth}×${innerHeight} · device ${window.screen.height}/${window.screen.availHeight} · edges ${parseInt(paddingTop)}/${parseInt(paddingBottom)} · ${matchMedia('(display-mode: standalone)').matches ? 'app' : 'browser'}`;
}
const applyLift = () => document.documentElement.style.setProperty('--lift', (settings.lift || 0) + 'px');
applyLift();
let settingsBack = 'close';
function pause() {
  setPaused(true);
  modal(`<h2>Paused</h2><button class="go" data-act="close">Resume</button><button data-act="pauseSettings">Settings</button>
    <button data-act="menu">Main menu</button>${watching ? '' : '<button data-act="giveUp">Give up this run</button>'}`);
}

function startRun(region, opts) {
  run = newRun(crypto.getRandomValues(new Uint32Array(1))[0], region, opts);
  save();
  route();
}

const ACT = {
  menu() { show = null; watching = null; close(); menu(); },
  regions,
  resume: route,
  lead(i) { makeLead(run, +i); save(); route(); },
  start(region) { startRun(region || null, {}); },
  tvb() { if (runs.tvb && !['won', 'lost'].includes(runs.tvb.status)) { run = runs.tvb; save(); route(); } else startRun(null, { mode: 'tvb' }); },
  again() { startRun(run.region, { mode: run.mode === 'tvb' ? 'tvb' : 'classic' }); },
  legendary() { legendaryRoll(run); save(); route(); },
  trophy(t) { sel.trophy = t; sel.item = sel.target = null; sel.keep = sel.keep.slice(0, keepLimit([...run.trophies, t])); redrawBreak(); },
  keep(i) {
    const k = sel.keep.indexOf(+i);
    if (k >= 0) sel.keep.splice(k, 1); else if (sel.keep.length < keepLimit([...run.trophies, sel.trophy])) sel.keep.push(+i);
    if (!sel.keep.includes(sel.target)) sel.target = null;
    redrawBreak();
  },
  item(id) { sel.item = sel.item === id ? null : id; sel.target = null; redrawBreak(); },
  target(i) { sel.target = +i; redrawBreak(); },
  nextRound() { if (advanceRound(run, sel.keep, sel.trophy, sel.item, sel.target)) { save(); route(); } },
  pick(i) { draftPick(run, +i); save(); route(); },
  reroll() { reroll(run); save(); route(); },
  skip() { skipDraft(run); save(); route(); },
  revive() { revive(run); save(); route(); },
  evolve(i) { const from = run.pending[0].from; chooseEvolution(run, +i); record(); save(); view('<div id="stage" style="display:flex;flex-direction:column;flex:1"></div>'); playEvolution(document.getElementById('stage'), from, +i).then(route); },
  fight,
  skipShow() { if (show) show.skip = true; },
  speed() { settings.speed = settings.speed === 1 ? 2 : 1; save(); document.querySelector('[data-act=speed]').textContent = settings.speed + '×'; },
  pause,
  close,
  settings() { settingsBack = 'close'; modal(settingsBody(settingsBack)); },
  pauseSettings() { settingsBack = 'pause'; modal(settingsBody(settingsBack)); },
  lift() { settings.lift = ((settings.lift || 0) + 40) % 160; applyLift(); save(); modal(settingsBody(settingsBack)); },
  sound() { settings.sound = !settings.sound; save(); modal(settingsBody(settingsBack)); },
  speedSetting() { settings.speed = settings.speed === 1 ? 2 : 1; save(); modal(settingsBody(settingsBack)); },
  giveUp() { show = null; delete run.break; run.status = 'lost'; record(); save(); close(); route(); },
  rules() {
    modal(`<h2>How to play</h2><ul>
      <li>Pick 3 Pokémon, then add one after each win, up to 6.</li>
      <li>Battles play by themselves. Your lead fights first, so order your team to beat the next leader.</li>
      <li>Type matchups matter most. The faster Pokémon strikes first.</li>
      <li>A fainted Pokémon is gone unless you revive.</li>
      <li>🎟 Tokens revive your team or change the route. You start with 3 and earn one every 3 wins.</li>
      <li>Your team gains levels with every win and evolves after wins 3 and 6, then every win from 8.</li>
      <li><b>The Very Best:</b> 9 rounds of 13 against trainers from every region. Between rounds, take a trophy and keep a few Pokémon. Legendaries, held items and Mega Stones show up later.</li>
      <li><b>VS:</b> you and a friend get the same region and the same offers. Your teams fight at 2, 5 and 8 wins, and again if you both go 13–0.</li>
      <li><b>King of the Hill:</b> the first 13–0 in a region each week takes its throne. Clear it yourself to challenge for it.</li>
      <li>Boards and thrones reset every Friday.</li></ul>
      <button class="go" data-act="close">Got it</button>`);
  },
};

document.addEventListener('keydown', (e) => {
  if (e.target.matches('input, select, textarea')) return;
  if ((e.key === 'Escape' || e.key.toLowerCase() === 'p') && (watching || !over())) overlay.hidden ? pause() : close();
});
document.addEventListener('visibilitychange', () => { if (document.hidden && show) pause(); });
document.addEventListener('click', (e) => { if (e.target.closest('[data-suggest]')) account.openSuggest(); });
