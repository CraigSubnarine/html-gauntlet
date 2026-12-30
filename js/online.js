// Everything that needs the Arcade account: sign-in, weekly leaderboards, VS and King of the Hill.
// Nothing here ever blocks play.

// arcade.js keeps its Supabase client to itself; catch it as it's made, so boards and VS share the one sign-in.
let db = null;
if (window.supabase) {
  const make = window.supabase.createClient;
  window.supabase.createClient = (...a) => (db = make(...a));
}
const account = createArcade('html-gauntlet', onAccount);
const OFFLINE = "Can't reach the server. Check your connection.";
const slim = (team) => team.map((m) => ({ dex: m.dex, level: m.level }));
const seed32 = () => crypto.getRandomValues(new Uint32Array(1))[0];

// ---- sign-in ----
let syncedFor = null;
const mergeBest = (a, b = {}) => ({
  score: Math.max(a.score || 0, b.score || 0), badges: Math.max(a.badges || 0, b.badges || 0), tvb: Math.max(a.tvb || 0, b.tvb || 0), syn: Math.max(a.syn || 0, b.syn || 0),
  vbest: !!(a.vbest || b.vbest), wins: { ...b.wins, ...a.wins },
});
async function onAccount() {
  if (account.user && syncedFor !== account.user.id) {
    syncedFor = account.user.id;
    for (const r of [runs.classic, runs.tvb]) if (r) publish(r); // finished as a guest
    save();
    best = await account.sync(best, mergeBest);
    save();
  }
  ({ menu, board: () => board(), vs: () => versus(), koth: () => koth() })[page]?.();
}

function profile() {
  modal(`<h2>Your name</h2><input id="nameInput" maxlength="20" autocomplete="off" aria-label="Player name"><p class="sub" id="nameMsg">Shown on leaderboards.</p>
    <button class="go" data-act="rename">Save</button><button data-act="signOut">Sign out</button><button data-act="close">Back</button>`);
  document.getElementById('nameInput').value = account.name ?? '';
}

// ---- weekly leaderboards ----
let published = Promise.resolve();
const boardOf = (r) => `${r.mode === 'tvb' ? 'tvb' : r.region}-${r.week}`;
// A finished run goes on the board once. The team rides along in the score's `seed` column.
function publish(r) {
  if (!account.user || r.mode === 'vs' || r.mode === 'synergy' || r.posted || !r.week) return;
  r.posted = true;
  published = account.post(scoreOf(r), boardOf(r), r.team.map((m) => m.dex).join('.'));
  // The first full clear of the week takes the throne.
  if (r.mode !== 'tvb' && r.status === 'won' && r.week === weekKey()) db.rpc('gauntlet_claim_throne', { p_region: r.region, p_team: slim(r.team) }).then(() => {}, () => {});
}

async function showRank(r) {
  const out = document.getElementById('rank');
  if (!out || !account.online) return;
  if (!account.user) { out.innerHTML = '<button data-act="signIn">Sign in to get on the leaderboard</button>'; return; }
  await published;
  const s = await account.standing(boardOf(r));
  if (out.isConnected && s) out.textContent = `This week's leaderboard: #${s.rank} of ${s.of}`;
}

const regionSelect = (id, value, extra = '') => `<select id="${id}" aria-label="Region">${extra}${REGION_LIST.map((r) => `<option value="${r}" ${r === value ? 'selected' : ''}>${cap(r)}</option>`).join('')}</select>`;
const teamRow = (team) => `<span class="teamrow">${team.map((m) => spriteImg(monArt(m))).join('')}</span>`;

async function namesOf(ids) {
  const { data } = await db.from('profiles').select('id,display_name').in('id', ids);
  return Object.fromEntries((data || []).map((p) => [p.id, p.display_name]));
}
async function kingOf(region) {
  const { data, error } = await db.from('gauntlet_kings').select('*').eq('region', region).eq('week', weekKey()).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return { ...data, team: cleanTeam(data.team), name: (await namesOf([data.user_id]))[data.user_id] || 'Player' };
}

let boardRegion = null, lastRegion = 'kanto'; // the region tab to go back to from The Very Best
async function board(region) {
  boardRegion = region || boardRegion || run?.region || 'kanto';
  const tvb = boardRegion === 'tvb';
  if (!tvb) lastRegion = boardRegion;
  const tab = (id, name, on) => `<button role="tab" aria-selected="${on}" data-act="board" data-arg="${id}">${name}</button>`;
  const frame = (body) => {
    view(`<h2>This week’s best</h2><div class="tabs two" role="tablist" aria-label="Mode">${tab(lastRegion, 'Region run', !tvb)}${tab('tvb', 'The Very Best', tvb)}</div>
      ${tvb ? '' : `<div class="tabs" role="tablist" aria-label="Region">${REGION_LIST.map((r) => tab(r, cap(r), r === boardRegion)).join('')}</div>`}
      <div class="fill list">${body}</div><p class="sub">Resets Friday.${account.user || !account.online ? '' : ' Sign in to get on it.'}</p>
      ${dock(`<div class="row"><button data-act="menu">Back</button>${tvb ? '' : `<button data-act="koth" data-arg="${boardRegion}">👑 King</button>`}${account.user || !account.online ? '' : '<button class="go" data-act="signIn">Sign in</button>'}</div>`)}`, 'board');
    screen.querySelector('.tabs:not(.two) [aria-selected=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  };
  frame('<p class="sub">Loading…</p>');
  const mine = token;
  try {
    const mode = `${boardRegion}-${weekKey()}`;
    // ponytail: best-per-player is picked here from the top 200 scores; a database view if boards ever get that busy
    const { data, error } = await db.from('scores').select('user_id,score,seed').eq('game', 'html-gauntlet').eq('mode', mode).order('score', { ascending: false }).order('created_at').limit(200);
    if (error) throw error;
    const king = tvb ? null : await kingOf(boardRegion);
    const each = new Map();
    for (const row of data) if (!each.has(row.user_id)) each.set(row.user_id, row);
    let rows = [...each.values()];
    const held = king && (each.get(king.user_id) || { user_id: king.user_id, score: null });
    rows = held ? [held, ...rows.filter((x) => x.user_id !== held.user_id).slice(0, 9)] : rows.slice(0, 10);
    const who_ = rows.length ? await namesOf(rows.map((x) => x.user_id)) : {};
    if (mine !== token) return;
    let place = 0;
    frame(rows.map((x) => {
      const crown = king?.user_id === x.user_id;
      const team = crown ? king.team : cleanTeam(String(x.seed || '').split('.').map((dex) => ({ dex })));
      const wins = x.score == null ? 13 : Math.floor(x.score / 100);
      return `<div class="entry ${x.user_id === account.user?.id ? 'me' : ''}"><i>${crown ? '👑' : ++place}</i><span>${who(who_[x.user_id] || 'Player')}<small>${crown ? `King · held off ${king.defenses}` : `${wins}${tvb ? '' : '/13'} wins · ${Math.floor((x.score % 100) / 10)} standing`}</small></span>${teamRow(team)}</div>`;
    }).join('') || '<p class="sub">Nobody yet this week. Be the first.</p>');
  } catch {
    if (mine === token) frame(`<p class="sub">${OFFLINE}</p>`);
  }
}

// ---- choosing the order for a player fight ----
let picking = null;
function orderScreen() {
  const p = picking;
  view(`<div class="bar"><h2>${p.title}</h2>${infoButton}</div><p class="sub">${p.hint} Drag to swap places, tap for stats.</p>${teamGrid(p.team, 'front')}
    ${dock(`<p class="sub" id="note"></p><button class="go" data-act="lockIn">${p.go}</button><button data-act="orderBack">Back</button>`)}`, 'order');
}
const note = (text) => { const n = document.getElementById('note'); if (n) n.textContent = text; };

// ---- VS ----
let pushing = Promise.resolve();
// Sends this side of a match up. The database keeps the time of the last real change only.
function pushVs(r) {
  const copy = JSON.parse(JSON.stringify(r));
  pushing = pushing.then(async () => {
    if (db && account.user?.id === copy.uid) await db.from('gauntlet_sides').upsert({ match_id: copy.match, user_id: copy.uid, run: copy }, { onConflict: 'match_id,user_id' });
  }).catch(() => {});
  return pushing;
}

async function loadMatches() {
  await pushing;
  const q = await db.from('gauntlet_matches').select('*').order('created_at', { ascending: false }).limit(20);
  if (q.error) throw q.error;
  const ids = q.data.map((m) => m.id);
  const read = async () => {
    const [s, o] = await Promise.all([db.from('gauntlet_sides').select('*').in('match_id', ids), db.from('gauntlet_orders').select('*').in('match_id', ids)]);
    if (s.error || o.error) throw s.error || o.error;
    return [s.data, o.data];
  };
  let [sides, orders] = await read();
  // Anything played offline goes up now.
  const late = q.data.filter((m) => {
    const local = runs['vs:' + m.id];
    return m.status === 'accepted' && local?.uid === account.user.id && progress(local) > progress(sides.find((s) => s.match_id === m.id && s.user_id === local.uid)?.run);
  });
  if (late.length) { for (const m of late) await pushVs(runs['vs:' + m.id]); [sides, orders] = await read(); }
  const people = await namesOf([...new Set(q.data.flatMap((m) => [m.challenger, m.opponent]))]);
  return q.data.filter((m) => REGION_LIST.includes(m.region)).map((m) => {
    const mine = Object.fromEntries(sides.filter((s) => s.match_id === m.id).map((s) => [s.user_id, { run: s.run, at: Date.parse(s.updated_at) }]));
    const sent = Object.fromEntries(orders.filter((o) => o.match_id === m.id).map((o) => [o.user_id, o.team]));
    const state = vsState({ ...m, seed: Number(m.seed), created: Date.parse(m.created_at) }, mine, sent);
    const me = state.ids.indexOf(account.user.id), foe = state.ids[1 - me];
    if (state.status === 'complete' && m.status === 'accepted') db.from('gauntlet_matches').update({ status: 'done' }).eq('id', m.id).then(() => {}, () => {});
    return { ...m, state, me, foe, foeName: people[foe] || 'Player', sides: mine, ordered: !!sent[account.user.id] };
  });
}

const gate = (title, id) => {
  view(`<h2>${title}</h2><div class="fill"><p class="sub">${account.online ? 'Sign in to play other people. Your normal runs stay as they are.' : OFFLINE}</p></div>
    ${dock(`${account.online ? '<button class="go" data-act="signIn">Sign in with Google</button>' : ''}<button data-act="modes">Back</button>`)}`, id);
};

function vsLine(m) {
  const s = m.state, mine = s.runs[m.me], theirs = s.runs[1 - m.me];
  if (s.status === 'racing') return `You ${mine?.badges || 0} · them ${theirs?.badges || 0}`;
  if (s.status === 'showdown') return m.ordered ? 'Waiting for their order' : 'Showdown! Set your order';
  if (s.status === 'complete') return s.winner == null ? 'A draw' : s.winner === account.user.id ? 'You won' : 'You lost';
  return cap(s.status);
}

// A screen that refreshes itself is only redrawn when something on it has changed.
let drawn = '';
function draw(html, id, quiet) {
  const key = html + names.join();
  if (quiet && page === id && key === drawn) { names = []; return; }
  const top_ = screen.querySelector('.fill')?.scrollTop || 0;
  view(html, id);
  drawn = key;
  if (quiet) screen.querySelector('.fill').scrollTop = top_;
}

async function versus(quiet) {
  if (!account.user) return gate('VS', 'vs');
  if (!quiet) view('<h2>VS</h2><p class="sub">Loading…</p>', 'vs');
  const mine = token;
  let list;
  try { list = await loadMatches(); } catch { if (!quiet && mine === token) view(`<h2>VS</h2><div class="fill"><p class="sub">${OFFLINE}</p></div>${dock('<button data-act="modes">Back</button>')}`, 'vs'); return; }
  if (mine !== token) return;
  const row = (m) => {
    const s = m.state.status;
    const act = s === 'pending' && m.opponent === account.user.id ? `<button class="go" data-act="answer" data-arg="${m.id}:accepted">Accept</button><button data-act="answer" data-arg="${m.id}:declined" aria-label="Decline">✕</button>`
      : s === 'pending' ? `<button data-act="answer" data-arg="${m.id}:cancelled">Cancel</button>`
      : s === 'racing' || s === 'showdown' || s === 'complete' ? `<button data-act="match" data-arg="${m.id}">Open</button>` : '';
    const line = s === 'pending' ? (m.opponent === account.user.id ? 'Challenges you' : 'Not answered yet') : vsLine(m);
    return `<div class="entry"><span>${who(m.foeName)}<small>${cap(m.region)} · ${line}</small></span>${act}</div>`;
  };
  draw(`<h2>VS</h2><div class="row"><input id="foe" maxlength="20" placeholder="Friend’s name" aria-label="Friend’s player name" autocomplete="off">${regionSelect('vsRegion', '', '<option value="">Any region</option>')}</div>
    <button class="go" data-act="challenge">Challenge</button><p class="sub" id="note">You are ${who(account.name ?? 'Player')}.</p>
    <div class="fill list">${list.map(row).join('') || '<p class="sub">No matches yet.</p>'}</div>
    ${dock('<button data-act="modes">Back</button>')}`, 'vs', quiet);
}

let matchId = null, shown = null;
async function openMatch(id, quiet) {
  matchId = id;
  if (!account.user) return gate('VS', 'vs');
  if (!quiet) view('<h2>VS</h2><p class="sub">Loading…</p>', 'match');
  const mine = token;
  let m;
  try { m = (await loadMatches()).find((x) => x.id === id); } catch { if (quiet) return; }
  if (mine !== token) return;
  if (!m) return versus();
  shown = m;
  const s = m.state, a = s.runs[m.me], b = s.runs[1 - m.me];
  const hours = s.status === 'racing' ? Math.max(0, Math.ceil((s.ends - Date.now()) / HOUR)) : s.status === 'showdown' ? Math.max(0, Math.ceil((s.deadline - Date.now()) / HOUR)) : null;
  const fightRow = (title, f, waiting) => `<div class="entry"><span><b>${title}</b><small>${f ? ((m.me ? !f.won : f.won) ? 'You won' : 'They won') : waiting}</small></span>${f ? `<button data-act="replay" data-arg="${title}">Watch</button>` : ''}</div>`;
  const rows = s.checkpoints.map((c) => fightRow(`Fight at ${c.badges} wins`, c.fight, c.reached[m.me] ? 'You’re there. Waiting for them.' : c.reached[1 - m.me] ? 'They’re waiting for you' : 'Not reached'));
  if (s.showdown || s.status === 'showdown') rows.push(fightRow('Showdown', s.showdown, 'Both went 13–0'));
  let action = '';
  if (s.status === 'racing' && !a?.done) action = `<button class="go" data-act="vsRun">${a ? 'Continue my run' : 'Start my run'}</button>`;
  if (s.status === 'showdown' && !m.ordered) action = '<button class="go" data-act="vsOrder">Set my showdown order</button>';
  const msg = s.status === 'complete' ? vsLine(m) + '!' : s.clinched === account.user.id ? 'You’ve already won: they can’t catch you.'
    : s.status === 'racing' && a?.done ? 'Your run is in. Waiting for them.' : s.status === 'showdown' ? (m.ordered ? 'Waiting for their order.' : 'One last fight decides it.') : '';
  draw(`<h2>VS ${who(m.foeName)}</h2><p class="sub">${cap(m.region)}${hours == null ? '' : ` · ${hours}h left`}</p>
    <div class="stats"><span><b>${a?.badges || 0}</b>your wins</span><span><b>${b?.badges || 0}</b>their wins</span><span><b>${b?.done ? (b.won ? '13–0' : 'out') : b ? 'racing' : '—'}</b>their run</span></div>
    <p class="sub">${msg}</p><div class="fill list">${rows.join('')}</div>
    ${dock(`${action}<button data-act="versus">Back</button>`)}`, 'match', quiet);
}

// ---- King of the Hill ----
// Part of a region run: reached from a win, or from that region's leaderboard.
let kothRegion = null, kothBack = 'board', throne = null;
async function koth(region) {
  kothRegion = region || kothRegion || runs.classic?.region || 'kanto';
  const frame = (body, action = '') => view(`<h2>King of ${cap(kothRegion)}</h2><div class="fill">${body}</div>
    ${dock(`${action}<p class="sub" id="note"></p><button data-act="${kothBack}">Back</button>`)}`, 'koth');
  frame('<p class="sub">Loading…</p>');
  const mine = token, latest = runs.classic;
  const cleared = latest?.status === 'won' && latest.region === kothRegion;
  try {
    let king = await kingOf(kothRegion);
    if (!king && cleared && account.user && latest.week === weekKey()) { // the claim didn't get through earlier
      await db.rpc('gauntlet_claim_throne', { p_region: kothRegion, p_team: slim(latest.team) });
      king = await kingOf(kothRegion);
    }
    if (mine !== token) return;
    throne = king;
    const need = `Go 13–0 in ${cap(kothRegion)} with your latest run to ${king ? 'challenge' : 'take it'}.`;
    const action = !account.user ? (account.online ? '<button class="go" data-act="signIn">Sign in to challenge</button>' : '')
      : king?.user_id === account.user.id ? '<p class="sub">This throne is yours.</p>'
      : king && cleared && !latest.kothUsed ? '<button class="go" data-act="kothOrder">Challenge</button>'
      : `<p class="sub">${cleared && latest.kothUsed ? 'You’ve used that clear. Win the region again to try again.' : need}</p>`;
    frame(king ? `<div class="entry"><i>👑</i><span>${who(king.name)}<small>Held off ${king.defenses}</small></span></div>${teamGrid(king.team, null)}`
      : '<p class="sub">Nobody holds this throne yet this week.</p>', action);
  } catch {
    if (mine === token) frame(`<p class="sub">${OFFLINE}</p>`);
  }
}

// ---- buttons ----
let busy = false; // one network action at a time, so a double tap can't send twice
const once = (fn) => async (arg) => {
  if (busy) return;
  busy = true;
  try { await fn(arg); } catch { note(OFFLINE); }
  busy = false;
};
Object.assign(ACT, {
  signIn: once(async () => { if (!(await account.signIn())) modal(`<p class="sub">${OFFLINE}</p><button data-act="close">OK</button>`); }),
  signOut: once(async () => { close(); await account.signOut(); }),
  profile,
  rename: once(async () => {
    const error = await account.rename(document.getElementById('nameInput').value);
    if (error) document.getElementById('nameMsg').textContent = error; else close();
  }),
  board(arg) { board(arg); },
  versus() { versus(); },
  koth(region) { kothBack = page === 'over' ? 'resume' : 'board'; koth(region); },
  match(id) { openMatch(id); },
  challenge: once(async () => {
    const wanted = document.getElementById('foe').value.trim(), region = document.getElementById('vsRegion').value || pickOne(REGION_LIST, Math.random);
    if (!wanted) return note('Type your friend’s player name.');
    const { data, error } = await db.from('profiles').select('id').ilike('display_name', wanted.replace(/[\\%_]/g, '\\$&')).limit(3);
    if (error) return note(OFFLINE);
    if (!data.length) return note('No player has that name. Check the spelling.');
    if (data.length > 1) return note('More than one player uses that name. Ask them to change theirs.');
    if (data[0].id === account.user.id) return note('That’s you!');
    const sent = await db.from('gauntlet_matches').insert({ opponent: data[0].id, region, seed: seed32() });
    if (!sent.error) return versus();
    note(sent.error.message.includes('match_already_active') ? 'You already have a match going with them.' : sent.error.message.includes('inbox_full') ? 'Their challenge list is full.' : OFFLINE);
  }),
  answer: once(async (arg) => {
    const [id, status] = arg.split(':');
    const { error } = await db.from('gauntlet_matches').update({ status }).eq('id', id);
    if (error) return note('That challenge can’t be changed any more.');
    status === 'accepted' ? await openMatch(id) : await versus();
  }),
  // The run lives on this phone and on the server; carry on from whichever got further.
  vsRun() {
    const m = shown, local = runs['vs:' + m.id];
    const here = local?.uid === account.user.id ? local : null, there = m.sides[account.user.id]?.run;
    run = progress(there) > progress(here) ? there : here;
    if (!run) { run = newRun(Number(m.seed), m.region, { mode: 'vs', match: m.id }); run.uid = account.user.id; }
    save();
    route();
  },
  replay(title) {
    const m = shown, f = title === 'Showdown' ? m.state.showdown : m.state.checkpoints.find((c) => title === `Fight at ${c.badges} wins`).fight;
    watch(title, m.me ? flip(f) : f, m.foeName, () => openMatch(m.id));
  },
  vsOrder() {
    const m = shown;
    picking = { title: 'Showdown order', hint: 'This is locked once sent.', go: 'Send order', team: [...m.state.runs[m.me].team], back: () => openMatch(m.id),
      done: async () => {
        const { error } = await db.from('gauntlet_orders').insert({ match_id: m.id, team: slim(picking.team) });
        if (error) return note('Couldn’t send it. It may be too late.');
        await openMatch(m.id);
      } };
    orderScreen();
  },
  kothOrder() {
    const king = throne, mine = runs.classic, region = kothRegion;
    picking = { title: `Challenge for ${cap(region)}`, hint: 'You get one try with this team.', go: 'Fight for the crown', team: cleanTeam(mine.team), back: () => koth(region),
      done: async () => {
        const fought = pvp(picking.team, king.team, `${mine.seed}:koth:${king.since}`);
        const { data, error } = await db.rpc('gauntlet_challenge', { p_region: region, p_since: king.since, p_won: fought.won, p_team: slim(picking.team) });
        if (error) return note(OFFLINE);
        if (!data) return note('The throne changed hands. Go back and look again.');
        mine.kothUsed = true;
        save();
        watch(`King of ${cap(region)}`, fought, king.name, () => koth(region));
      } };
    orderScreen();
  },
  front(i) { makeLead(picking, +i); orderScreen(); },
  lockIn: once(() => picking.done()),
  orderBack() { picking.back(); },
});

// The other player moves whenever they like: look again every so often while a VS screen is up.
setInterval(() => {
  const field = document.getElementById('foe');
  if (document.hidden || busy || !overlay.hidden || !account.user || field?.value || (field && document.activeElement === field)) return;
  if (document.activeElement?.tagName === 'SELECT') return;
  if (page === 'vs') versus(true); else if (page === 'match') openMatch(matchId, true);
}, 10000);

menu();
