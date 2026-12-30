// Screens. Runs are kept in localStorage, one per mode; every change goes through save().
const SAVE = 'gauntlet-v1';
const stored = (() => { try { return JSON.parse(localStorage.getItem(SAVE)) || {}; } catch { return {}; } })();
const settings = { sound: true, speed: 1, ...stored.settings };
// Slots: 'classic', 'tvb' and 'vs:<match>'. `run` is the one being played.
const runs = stored.runs || (stored.run ? { classic: stored.run } : {});
const slotOf = (r) => (r.mode === 'vs' ? 'vs:' + r.match : r.mode);
// ponytail: runs saved before routes were capped at 16; delete once those are finished
for (const r of Object.values(runs)) if (r.draft?.pool.length > MAX_OFFERS) r.draft.pool.length = MAX_OFFERS;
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
// Right under the team: badges won, then the types of the gyms still to come, then the Champion Badge as its
// pieces come in. Touching it lists all 13 leaders.
const badgeRow = () => `<button class="badges" data-act="road" aria-label="${run.badges} of 13 wins. See every leader">${Array.from({ length: 8 }, (_, i) => {
  const l = leaderOf(run, i);
  return `<span class="${i === run.badges ? 'next' : ''}">${i < run.badges ? `<img src="${badgeArt(l, i)}" alt="">` : l.type ? typeIcon(l.type) : ''}</span>`;
}).join('')}${puzzle(Math.max(0, run.badges - 8))}</button>`;
const typeOf = (l) => (l.type ? chip(l.type) : '<span class="type" style="--c:#6a5acd">mixed</span>');
function road() {
  modal(`<h2>${run.mode === 'tvb' ? `Round ${run.round}` : cap(run.region)}: who’s ahead</h2><div class="list">${Array.from({ length: 13 }, (_, i) => {
    const l = leaderOf(run, i), won = i < run.badges;
    return `<div class="entry ${i === run.badges ? 'me' : ''} ${won ? 'beaten' : ''}"><i>${won ? '✓' : i + 1}</i><img src="assets/trainers/${l.slug}.png" alt=""><span><b>${l.name}</b><small>${l.title}${run.mode === 'tvb' ? ' · ' + cap(l.region) : ''}${i === run.badges ? ' · next' : ''}</small></span>${typeOf(l)}</div>`;
  }).join('')}</div><div class="row"><button class="go" data-act="close">Back</button></div>`, 'sheet road');
  overlay.querySelector('.me')?.scrollIntoView({ block: 'center' });
}
const done = (r) => !r || r.status === 'won' || r.status === 'lost';
const over = () => done(run);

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
  if (!b && ev.target === overlay && overlay.querySelector('.sheet')) return close(); // tapped outside the details
  if (b?.closest('.sheet')) close();
  if (b && !b.disabled) ACT[b.dataset.act](b.dataset.arg);
});

const PAUSE_ICON = '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>';
const typeColor = (t) => COLORS[t] || '#6a5acd';
const monColor = (dex) => typeColor(DATA.dex[dex].t[0]);
// A room from the battle backdrops, used as scenery behind a panel.
const hero = (type, index, html, cls = '') => `<section class="hero ${cls}">${gymArt(type, index, true)}<div class="on">${html}</div></section>`;
// Buttons that must never end up under the phone's own bar: they stick to the bottom of the screen.
const dock = (html) => `<div class="dock">${html}</div>`;

// The menu's scenery: every room in turn, fading into the next.
const ROOMS = shuffle(Object.keys(GYMS), Math.random);
let room = 0;
const roomArt = () => gymArt(ROOMS[room], ROOMS[room] === 'champion' ? 12 : ROOMS[room] === 'hall' ? 8 : 0, true);
setInterval(() => {
  if (page !== 'menu' || document.hidden) return;
  room = (room + 1) % ROOMS.length;
  const back = screen.querySelector('.backdrop');
  while (back.children.length > 1) back.firstChild.remove();
  back.insertAdjacentHTML('beforeend', roomArt());
}, 6000);

function menu() {
  const me = account.user ? `<button data-act="profile">${who(account.name ?? 'Player')}</button>` : account.online ? '<button data-act="signIn">Sign in</button>' : '';
  const regionsWon = Object.keys(best.wins).length;
  const record = [best.badges && `Best ${best.badges}/13`, regionsWon && `${regionsWon}/9 regions`, best.vbest ? '★ The Very Best' : best.tvb && `Very Best ${best.tvb} wins`].filter(Boolean).join(' · ');
  view(`<div class="backdrop">${roomArt()}</div><header class="title"><img src="assets/trophy.svg" alt=""><h1>Gauntlet</h1>${record ? `<p>${record}</p>` : ''}</header>
    ${dock(`${!over() ? `<button class="go" data-act="resume">Continue · ${label()} · ${run.badges}/13</button>` : ''}
    <button class="${over() ? 'go' : ''}" data-act="modes">New game</button>
    <div class="row"><button data-act="board">Leaderboard</button><button data-act="settings">Settings</button></div>
    <div class="row quiet"><a class="btn" href="../">← Arcade</a><a class="btn" href="https://cs-tcg.com/">← CS-TCG</a>${me}<button class="flag" data-suggest aria-label="Send a suggestion">${ARCADE_FLAG}</button></div>`)}`, 'menu');
}

function modes() {
  const going = (r) => (done(r) ? '' : ' <em>In progress</em>');
  const mode = (act, dex, name, text) => `<button class="mode" data-act="${act}" style="--c:${monColor(dex)}">${spriteImg(dex)}<span><b>${name}</b><small>${text}</small></span></button>`;
  view(`<h2>Choose a mode</h2><div class="fill modes">
    ${mode('regions', 6, 'Region run' + going(runs.classic), '8 gyms, the Elite Four and the Champion. Win all 13 to face the region’s king.')}
    ${mode('tvb', 150, 'The Very Best' + going(runs.tvb), '9 rounds of 13 against every region, with legendaries and items.')}
    ${mode('synergy', 291, 'Synergy' + going(runs.synergy), 'A region run where weak Pokémon and old partners boost each other.')}
    ${mode('versus', 448, 'VS a friend', 'Same region, same offers. Your teams fight along the way.')}</div>
    ${dock('<div class="row"><button data-act="menu">Back</button><button data-act="rules">How to play</button></div>')}`, 'modes');
}

let regionMode = 'classic'; // or 'synergy'
function regions() {
  const c = done(runs[regionMode]) ? null : runs[regionMode];
  view(`<h2>${regionMode === 'synergy' ? 'Synergy: pick' : 'Pick'} a region</h2><div class="regions">${REGION_LIST.map((r) => `<button class="region" data-act="start" data-arg="${r}" style="--c:${monColor(DATA.starters[r][GEN[r] % 3])}"><b>${cap(r)}${best.wins[r] ? ' <span class="win">★</span>' : ''}</b><span>${DATA.starters[r].map((i) => spriteImg(i)).join('')}</span></button>`).join('')}</div>
    ${dock(`${c ? `<p class="sub">A new run replaces the one you have going.</p><button class="go" data-act="resume" data-arg="${regionMode}">Continue ${cap(c.region)} · ${c.badges}/13</button>` : ''}
    <div class="row"><button data-act="modes">Back</button><button class="${c ? '' : 'go'}" data-act="start" data-arg="">Surprise me</button></div>`)}`, 'regions');
}

const label = () => (run.mode === 'tvb' ? `Round ${run.round}/9` : ({ vs: 'VS · ', synergy: 'Synergy · ' }[run.mode] || '') + cap(run.region));
const infoButton = '<button data-act="types" aria-label="Type chart" class="chartbtn">i</button>';
const nextUp = () => {
  const l = run.badges < 13 && leaderOf(run, run.badges);
  return l ? `<small>Next: ${l.name} ${typeOf(l)}</small>` : '';
};
const header = () => `<div class="bar"><span>${label()} · ${run.badges}/13${nextUp()}</span><span>🎟 ${run.tokens}</span>${infoButton}<button data-act="pause" aria-label="Pause">${PAUSE_ICON}</button></div>`;

// A team, two to a row. Touching one shows its details. With `act` ('lead' or 'front') it can also be
// dragged onto another to swap places, and the details offer a move to the front.
let shownTeam = null;
const teamGrid = (team, act, level) => {
  shownTeam = { team, act, level };
  return `<div class="team">${team.map((m, i) => `<button class="mon ${m.fainted ? 'out' : ''} ${act ? 'drag' : ''}" style="--c:${monColor(m.dex)}" data-act="mon" data-arg="${i}">
    <span class="pic">${spriteImg(monArt(m))}</span><span class="info"><b>${act ? i + 1 + '. ' : ''}${monName(m)}</b><small>${m.fainted ? 'Fainted' : 'Lv' + (level || m.level)} · ${team === run?.team ? bstTags(m) : 'BST ' + bst(m)}${m.item ? ' ' + ITEMS[m.item].icon : ''}</small><span class="types">${monTypes(m).map(chip).join(' ')}</span></span></button>`).join('')}</div>`;
};

const tray = () => {
  shownTeam = { team: run.team, level: levelOf(run) };
  return `<div class="tray" aria-label="Your team">${Array.from({ length: 6 }, (_, i) => {
    const m = run.team[i];
    return m ? `<button class="${m.fainted ? 'out' : ''}" data-act="mon" data-arg="${i}" aria-label="${monName(m)}" style="--c:${monColor(m.dex)}">${spriteImg(monArt(m))}</button>` : '<span></span>';
  }).join('')}</div>`;
};

// A choice: touching it shows the details, which hold the button that takes it.
const card = (dex, act) => `<button class="card" data-act="offer" data-arg="${act}:${dex}" style="--c:${monColor(dex)}"><span class="pic">${spriteImg(dex)}</span><b>${DATA.dex[dex].n}</b><em>${bstTags({ dex })}</em><span class="types">${chips(dex)}</span></button>`;

// ---- Synergy: tags and duos ----
const synOn = () => run?.mode === 'synergy';
// The BST, and in Synergy the tags; the word gives way to them so it all stays on one line.
const bstTags = (m) => {
  const icons = synOn() ? tagsOf(m.dex).map((t) => TAGS[t].icon).join('') + (duosOf(m.dex).length ? '💞' : '') : '';
  return icons ? `${bst(m)} <span class="tagi">${icons}</span>` : 'BST ' + bst(m);
};
// What's on, or nearly on, for the team. Touching it explains all of them.
const synRow = () => {
  if (!synOn()) return '';
  const { tags, duos } = synergies(run.team);
  const waiting = [...new Set(run.team.filter((m) => !m.fainted).flatMap((m) => duosOf(m.dex)))].filter((d) => !duos.includes(d));
  const bits = [...(duos.length ? [`<span class="on">💞 ${duos.length > 1 ? '×' + duos.length : '2/2'}</span>`] : []), ...tags.sort((a, b) => b.count - a.count).map((t) => `<span class="${t.level ? 'on' : ''}">${TAGS[t.id].icon} ${t.count}/${t.count < 2 ? 2 : 3}</span>`), ...(waiting.length ? ['<span>💞 1/2</span>'] : [])];
  return `<button class="synrow${bits.length > 5 ? ' tight' : ''}" data-act="boosts" aria-label="Boosts">${bits.join('') || '<span>Boosts: none yet. Tap to see them</span>'}</button>`;
};
const tagLevels = (id, level = 0) => TAGS[id].at.map((v, l) => `<small class="${level === l + 1 ? 'on' : ''}"><b>${l ? '3+' : '2'}</b> ${TAGS[id].desc(v, l)}</small>`).join('');
function boosts() {
  const now = synergies(run.team), of = (id) => now.tags.find((t) => t.id === id) || { count: 0, level: 0 };
  modal(`<h2>Boosts</h2><p class="sub">Only members get the boost, and fainted Pokémon don't count.</p>
    ${Object.entries(TAGS).map(([id, t]) => `<div class="boost ${of(id).level ? 'on' : ''}"><b>${t.icon} ${t.n} <i>${of(id).count} on your team</i></b><small>${t.who}</small>${tagLevels(id, of(id).level)}</div>`).join('')}
    <p class="sub">Duos: have both. Once you have one, the other is offered next.</p>
    ${Object.entries(DUOS).map(([id, d]) => `<div class="boost duo ${now.duos.includes(id) ? 'on' : ''}">${d.ids.map((i) => spriteImg(i)).join('')}<span><b>${d.n}</b><small>${d.desc}</small></span></div>`).join('')}
    <div class="row"><button class="go" data-act="close">Back</button></div>`, 'sheet');
}
const tagInfo = (dex) => {
  const have = synergies(run.team);
  return tagsOf(dex).map((id) => `<div class="boost"><b>${TAGS[id].icon} ${TAGS[id].n} <i>${have.tags.find((t) => t.id === id)?.count || 0} on your team</i></b>${tagLevels(id)}</div>`).join('')
    + duosOf(dex).map((id) => `<div class="boost duo">${DUOS[id].ids.map((i) => spriteImg(i)).join('')}<span><b>💞 ${DUOS[id].n}</b><small>${DUOS[id].desc}</small></span></div>`).join('');
};

// ---- the type chart ----
const TYPES = Object.keys(DATA.chart);
const typeIcon = (t) => `<i class="ticon" style="--i:url(../assets/types/${t}.svg);--c:${COLORS[t]}" role="img" aria-label="${t}"></i>`;
const typeLine = (name, list) => (list.length ? `<p class="tline"><b>${name}</b><span class="types">${list.map(chip).join(' ')}</span></p>` : '');
// What hits these types hard, and what barely touches them.
const defends = (types) => {
  const by = (m) => TYPES.filter((a) => typeEff(a, types) === m);
  return typeLine('Weak to 4×', by(4)) + typeLine('Weak to 2×', by(2)) + typeLine('Resists ½', by(0.5)) + typeLine('Resists ¼', by(0.25)) + typeLine('No damage', by(0));
};
let chartType = 'normal', chartBack = 'close';
function typeChart() {
  const hits = (m) => TYPES.filter((d) => typeEff(chartType, [d]) === m);
  const mark = { 0: ['0', 'none'], 0.5: ['½', 'weak'], 1: ['', ''], 2: ['2', 'super'] };
  modal(`<h2>Type chart</h2><div class="pick">${TYPES.map((t) => `<button data-act="types" data-arg="${t}" aria-pressed="${t === chartType}" style="--c:${COLORS[t]}">${typeIcon(t)}<span>${t}</span></button>`).join('')}</div>
    <div class="tinfo"><h3>${cap(chartType)} attacks</h3>${typeLine('Strong 2×', hits(2))}${typeLine('Weak ½', hits(0.5))}${typeLine('No effect', hits(0))}
    <h3>${cap(chartType)} Pokémon</h3>${defends([chartType])}</div>
    <p class="sub">Every type: the row attacks the column.</p>
    <table class="chart"><tr><th></th>${TYPES.map((d) => `<th>${typeIcon(d)}</th>`).join('')}</tr>${TYPES.map((a) => `<tr class="${a === chartType ? 'on' : ''}"><th>${typeIcon(a)}</th>${TYPES.map((d) => { const [text, cls] = mark[typeEff(a, [d])]; return `<td class="${cls}">${text}</td>`; }).join('')}</tr>`).join('')}</table>
    <div class="foot"><button class="go" data-act="${chartBack}">Back</button></div>`, 'types-box');
}

const STATS = ['HP', 'Attack', 'Defense', 'Sp. Atk', 'Sp. Def', 'Speed'];
function details(m, buttons = '', level = 0) {
  const later = laterForms(m.dex), s = baseStats(m);
  modal(`<div class="who"><span class="pic">${spriteImg(monArt(m))}</span><div><h2>${monName(m)}</h2><span class="types">${monTypes(m).map(chip).join(' ')}</span><p>BST <b>${bst(m)}</b>${level ? ` · Lv${level}` : ''}</p></div></div>
    <dl>${STATS.map((n, k) => `<dt>${n}</dt><dd><b>${s[k]}</b><i><u style="width:${Math.min(100, s[k] / 1.8)}%;background:hsl(${Math.min(150, s[k])} 75% 55%)"></u></i></dd>`).join('')}</dl>
    ${synOn() && ['', 'over'].includes(page) ? tagInfo(m.dex) : ''}<div class="tinfo">${defends(monTypes(m))}</div>
    ${m.item ? `<p class="sub">${ITEMS[m.item].icon} ${ITEMS[m.item].n}: ${ITEMS[m.item].desc}</p>` : ''}
    <p class="sub">${m.mega ? 'Mega Evolved' : !later.length ? 'Fully evolved' : evolutionsOf(m.dex).length > 1 ? 'Can evolve. You choose which:' : 'Evolves into'}</p>
    ${later.length && !m.mega ? `<div class="later">${later.map((i) => `<div>${spriteImg(i)}<b>${DATA.dex[i].n}</b><small>BST ${bst({ dex: i })}</small><span class="types">${chips(i)}</span></div>`).join('')}</div>` : ''}
    <div class="row">${'<button data-act="close">Back</button>' + buttons}</div>`, 'sheet');
}

function draftScreen() {
  const d = run.draft, first = !run.team.length || (run.badges === 0 && run.team.length < 3);
  const legendary = run.mode === 'tvb' && run.round >= 2 && !d.legendary;
  view(`${header()}${tray()}${badgeRow()}${synRow()}${hero(dominantType(d.pool)[0], 0, `<h2>${d.legendary ? 'Legendary roll' : d.route}</h2><p>${first ? `Pick ${run.team.length + 1} of 3` : 'Add one'}</p>`, 'route')}
    <div class="fill"><div class="grid${d.pool.length > 9 ? ' many' : ''}">${d.pool.map((i) => card(i, 'pick')).join('')}</div></div>
    ${dock(`${legendary ? `<button data-act="legendary" ${canLegendary(run) ? '' : 'disabled'}>Legendary roll (🎟 ${legendaryCost(run)})</button>` : ''}
    <div class="row"><button data-act="reroll" ${run.tokens && !d.legendary ? '' : 'disabled'}>New route (🎟 1)</button>${first ? '' : '<button data-act="skip">Skip</button>'}</div>`)}`);
}

function readyScreen() {
  const index = run.badges, leader = leaderOf(run, index);
  const theirs = opponentTeam(run, index), lead = theirs[0];
  const foeTag = synOn() && leaderSynergy(theirs, leader.type).id;
  const down = run.team.some((m) => m.fainted), none = run.team.every((m) => m.fainted);
  view(`${header()}
    ${teamGrid(run.team, 'lead', levelOf(run))}${badgeRow()}${synRow()}
    <p class="sub">1 fights first. Drag to swap places, tap for stats.</p>
    ${hero(leader.type, index, `<img class="face" src="assets/trainers/${leader.slug}.png" alt=""><div class="who"><h2>${leader.name}</h2><p>${leader.title}${leader.type ? ' · ' + cap(leader.type) : ''}${run.mode === 'tvb' ? ' · ' + cap(leader.region) : ''}</p>
      <span class="balls" aria-label="${theirs.length} Pokémon">${'<i></i>'.repeat(theirs.length)}</span>${foeTag ? `<p class="foetag">${TAGS[foeTag].icon} ${TAGS[foeTag].n}</p>` : ''}</div><figure>${spriteImg(monArt(lead), 'lead')}<figcaption>Leads with ${DATA.dex[lead.dex].n}${lead.item ? ' ' + ITEMS[lead.item].icon : ''}</figcaption></figure>`, 'versus')}
    ${dock(`${down ? `<button data-act="revive" ${run.tokens ? '' : 'disabled'}>Revive the whole team (🎟 1)</button>` : ''}
    <button class="go" data-act="fight" ${none ? 'disabled' : ''}>Battle!</button>
    ${none && !run.tokens ? '<button data-act="giveUp">No revives left: end run</button>' : ''}`)}`);
}

function evolveScreen() {
  const p = run.pending[0];
  view(`${header()}${tray()}${badgeRow()}${synRow()}<h2>${DATA.dex[p.from].n} can become…</h2>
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
    <div class="grid">${b.pool.map((m, i) => `<button class="card${on(sel.keep.includes(i))}" data-act="peek" data-arg="${i}" aria-pressed="${sel.keep.includes(i)}" style="--c:${monColor(m.dex)}"><span class="pic">${spriteImg(monArt(m))}</span><b>${monName(m)}</b><em>BST ${bst(m)}</em><small>${m.from === 'champion' ? 'Champion’s' : 'Yours'} ${m.item ? ITEMS[m.item].icon : ''}</small></button>`).join('')}</div>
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
    <div class="stats"><span><b>${run.mode === 'tvb' ? winsTotal(run) : run.badges + '/13'}</b>wins</span><span><b>${scoreOf(run)}</b>points</span><span><b>${{ tvb: best.tvb, synergy: best.syn }[run.mode] ?? (run.mode === 'tvb' || synOn() ? 0 : best.badges)}</b>best wins</span></div>
    <div class="fill"><p class="sub" id="rank"></p>
    ${teamGrid(run.team, null, levelOf(run))}${badgeRow()}</div>
    ${dock(run.mode === 'vs' ? `<button class="go" data-act="match" data-arg="${run.match}">Back to the match</button><button data-act="menu">Main menu</button>`
      : `${won && run.mode === 'classic' && !run.kothUsed ? `<button class="go" data-act="koth" data-arg="${run.region}">👑 King of the Hill</button>` : ''}<button class="go" data-act="again">Play again</button>
    <div class="row">${run.mode === 'tvb' ? '<button data-act="board" data-arg="tvb">Leaderboard</button>' : '<button data-act="modes">New game</button>'}<button data-act="menu">Main menu</button></div>`)}`, 'over');
  if (run.mode === 'classic' || run.mode === 'tvb') showRank(run);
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
  if (synOn()) { best.syn = Math.max(best.syn || 0, run.badges); return; } // off the boards while it's being balanced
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
function modal(html, cls = '') {
  overlay.innerHTML = `<div class="box ${cls}">${html}</div>`;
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
  modal(`<h2>Paused</h2><button class="go" data-act="close">Resume</button><button data-act="types" data-arg="@pause">Type chart</button><button data-act="pauseSettings">Settings</button>
    <button data-act="menu">Main menu</button>${watching ? '' : '<button data-act="giveUp">Give up this run</button>'}`);
}

function startRun(region, opts) {
  run = newRun(crypto.getRandomValues(new Uint32Array(1))[0], region, opts);
  save();
  route();
}

const ACT = {
  menu() { show = null; watching = null; close(); menu(); },
  modes,
  regions() { regionMode = 'classic'; regions(); },
  synergy() { regionMode = 'synergy'; regions(); },
  road,
  boosts,
  resume(slot) { if (slot) { run = runs[slot]; save(); } route(); },
  // A type picks it; '@name' says which panel Back returns to.
  types(arg) {
    if (TYPES.includes(arg)) chartType = arg;
    else {
      chartBack = arg ? arg.slice(1) : 'close';
      if (run?.status === 'ready') chartType = leaderOf(run, run.badges).type || chartType;
    }
    const top_ = TYPES.includes(arg) ? overlay.querySelector('.box').scrollTop : 0;
    typeChart();
    overlay.querySelector('.box').scrollTop = top_;
  },
  mon(i) {
    const { team, act, level } = shownTeam, m = team[i];
    details(m, act && +i ? `<button class="go" data-act="${act}" data-arg="${i}">Move to front</button>` : '', level || m.level);
  },
  offer(arg) {
    const [act, dex] = arg.split(':');
    details({ dex: +dex }, `<button class="go" data-act="${act}" data-arg="${dex}">${act === 'pick' ? 'Add to team' : 'Evolve'}</button>`);
  },
  peek(i) {
    const kept = sel.keep.includes(+i), full = sel.keep.length >= keepLimit([...run.trophies, sel.trophy]);
    details(run.break.pool[i], `<button class="go" data-act="keep" data-arg="${i}" ${!kept && full ? 'disabled' : ''}>${kept ? 'Don’t keep' : full ? 'Team is full' : 'Keep'}</button>`);
  },
  lead(i) { makeLead(run, +i); save(); route(); },
  start(region) { startRun(region || null, { mode: regionMode }); },
  tvb() { if (runs.tvb && !['won', 'lost'].includes(runs.tvb.status)) { run = runs.tvb; save(); route(); } else startRun(null, { mode: 'tvb' }); },
  again() { startRun(run.region, { mode: run.mode === 'vs' ? 'classic' : run.mode }); },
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
  evolve(i) { const from = run.pending[0].from; chooseEvolution(run, +i); record(); save(); view('<div id="stage" style="display:flex;flex-direction:column;flex:1"></div>'); playEvolution(document.getElementById('stage'), from, +i).then(((t) => () => t === token && route())(token)); },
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
      <li><b>Synergy:</b> a region run where weak Pokémon carry tags. Two or three of a tag, or both of a famous duo, switch on a boost. Some leaders have one too. No leaderboard yet.</li>
      <li><b>VS:</b> you and a friend get the same region and the same offers. Your teams fight at 2, 5 and 8 wins, and again if you both go 13–0.</li>
      <li><b>King of the Hill:</b> the first 13–0 in a region each week takes its throne. Win a region run after that and you can challenge the king.</li>
      <li>Boards and thrones reset every Friday.</li></ul>
      <button data-act="types" data-arg="@rules">Type chart</button><button class="go" data-act="close">Got it</button>`);
  },
};

document.addEventListener('keydown', (e) => {
  if (e.target.matches('input, select, textarea')) return;
  if ((e.key === 'Escape' || e.key.toLowerCase() === 'p') && (watching || !over())) overlay.hidden ? pause() : close();
});
document.addEventListener('visibilitychange', () => { if (document.hidden && show) pause(); });
document.addEventListener('click', (e) => { if (e.target.closest('[data-suggest]')) account.openSuggest(); });

// ---- dragging a Pokémon onto another swaps them ----
let drag = null, dragged = false;
const dropSpot = (e) => document.elementFromPoint(e.clientX, e.clientY)?.closest('.mon.drag');
const endDrag = () => {
  drag?.el.removeAttribute('data-held');
  if (drag) drag.el.style.translate = '';
  drag?.over?.classList.remove('over');
  drag = null;
};
document.addEventListener('pointerdown', (e) => {
  if (drag) return; // a second finger never takes over
  dragged = false;
  const el = e.button === 0 && e.target.closest('.mon.drag');
  if (el) drag = { el, id: e.pointerId, x: e.clientX, y: e.clientY, over: null };
});
document.addEventListener('pointermove', (e) => {
  if (e.pointerId !== drag?.id) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!dragged && Math.hypot(dx, dy) < 8) return; // still a tap
  dragged = true;
  drag.el.dataset.held = '';
  drag.el.style.translate = `${dx}px ${dy}px`;
  const over = dropSpot(e);
  if (over !== drag.over) { drag.over?.classList.remove('over'); over?.classList.add('over'); drag.over = over; }
});
document.addEventListener('pointerup', (e) => {
  if (e.pointerId !== drag?.id) return;
  const { el, over } = drag;
  endDrag();
  if (!dragged || !over || !el.isConnected) return;
  const { team, act } = shownTeam, a = +el.dataset.arg, b = +over.dataset.arg;
  [team[a], team[b]] = [team[b], team[a]];
  ACT[act](0); // saves and redraws
});
document.addEventListener('pointercancel', (e) => { if (e.pointerId === drag?.id) endDrag(); });
// Otherwise Chrome takes a quick drag for a scroll fling and swallows the next tap.
document.addEventListener('touchmove', (e) => { if (drag && e.cancelable) e.preventDefault(); }, { passive: false });
document.addEventListener('click', (e) => { if (dragged) { dragged = false; e.stopPropagation(); e.preventDefault(); } }, true);

// ---- the phone's Back button: close what's open, then go to the menu, and only then leave ----
const guard = () => { if (history.state !== 'in') history.pushState('in', ''); };
document.addEventListener('click', guard);
addEventListener('popstate', () => {
  if (!overlay.hidden) close();
  else if (page === 'fight') pause();
  else if (page !== 'menu') ACT.menu();
  else return history.back();
  guard();
});
