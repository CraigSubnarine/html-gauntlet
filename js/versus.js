// Player-against-player rules: VS matches, King of the Hill fights and the weekly boards. Pure, like engine.js.
const HOUR = 3600 * 1000, WEEK = 7 * 24 * HOUR;

// The boards and the throne reset on Friday 15:00 UTC (1 Jan 1970 was a Thursday).
function weekKey(now = Date.now()) {
  const off = 24 * HOUR + 15 * HOUR;
  return new Date(Math.floor((now - off) / WEEK) * WEEK + off).toISOString().slice(0, 10);
}

// Whatever another phone sends is only ever trusted as numbers naming things we already know.
const num = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.floor(+v) || lo));
function cleanTeam(team) {
  return (Array.isArray(team) ? team : []).filter((m) => m && Object.hasOwn(DATA.dex, m.dex)).slice(0, 6).map((m) => {
    const out = { dex: +m.dex, level: num(m.level, 1, 100), hp: 100, fainted: false };
    if (Object.hasOwn(ITEMS, m.item)) out.item = m.item;
    if (m.mega && MEGAS[m.dex]) out.mega = true;
    return out;
  });
}

// What a VS match needs to know about one side's run.
function cleanRun(run) {
  if (!run || typeof run !== 'object') return null;
  const team = Array.isArray(run.team) ? run.team : [], checkpoints = {};
  for (const n of CHECKPOINTS) {
    const t = cleanTeam(run.checkpoints?.[n]);
    if (t.length) checkpoints[n] = t;
  }
  return { badges: num(run.badges, 0, 13), done: run.status === 'won' || run.status === 'lost', won: run.status === 'won',
    alive: team.slice(0, 6).filter((m) => m && !m.fainted).length, team: cleanTeam(team), checkpoints };
}

// A full-health fight between two teams, `a` in the near corner.
function pvp(a, b, key) {
  const mine = cleanTeam(a), theirs = cleanTeam(b);
  const { won, events } = simulate(mine, theirs, rngFor(key));
  return { mine, theirs, won, events };
}

// The same fight seen from the other corner.
const flip = (f) => ({ mine: f.theirs, theirs: f.mine, won: !f.won,
  events: f.events.map((e) => (e.t === 'end' ? { ...e, won: !e.won } : { ...e, s: 1 - e.s })) });

// Everything about a match, worked out from the stored facts.
// match: { id, challenger, opponent, seed, status, created (ms) }
// sides: { userId: { run, at (ms) } }   orders: { userId: team }
function vsState(match, sides, orders, now = Date.now()) {
  const ids = [match.challenger, match.opponent];
  const runs = ids.map((u) => cleanRun(sides[u]?.run));
  const out = { status: match.status, ids, runs, checkpoints: [], winner: null, showdown: null, clinched: null };
  const ends = match.created + 48 * HOUR;
  if (match.status === 'pending') { if (now > ends) out.status = 'expired'; return out; }
  if (match.status !== 'accepted' && match.status !== 'done') return out;
  const wins = [0, 0];
  for (const n of CHECKPOINTS) {
    const [a, b] = runs.map((r) => r?.checkpoints[n]);
    const fight = a && b ? pvp(a, b, `${match.seed}:checkpoint:${n}`) : null;
    if (fight) wins[fight.won ? 0 : 1]++;
    out.checkpoints.push({ badges: n, reached: [!!a, !!b], fight });
  }
  const byScore = () => {
    const key = (s) => [runs[s]?.badges || 0, wins[s], runs[s]?.alive || 0];
    const [a, b] = [key(0), key(1)], k = a.findIndex((v, i) => v !== b[i]);
    out.status = 'complete';
    out.winner = k < 0 ? null : ids[a[k] > b[k] ? 0 : 1];
  };
  if (runs.every((r) => r?.done)) {
    if (!runs.every((r) => r.won)) { byScore(); return out; }
    out.deadline = Math.max(...ids.map((u) => sides[u].at)) + 24 * HOUR;
    if (!ids.every((u) => orders[u]) && now <= out.deadline) { out.status = 'showdown'; return out; }
    out.showdown = pvp(orders[ids[0]] || runs[0].team, orders[ids[1]] || runs[1].team, `${match.seed}:showdown`);
    out.status = 'complete';
    out.winner = ids[out.showdown.won ? 0 : 1];
  } else if (now > ends) byScore();
  else {
    out.status = 'racing';
    out.ends = ends;
    for (const s of [0, 1]) if (runs[1 - s]?.done && !runs[s]?.done && (runs[s]?.badges || 0) > runs[1 - s].badges) out.clinched = ids[s];
  }
  return out;
}

// Which of two copies of the same run has got further.
const progress = (r) => (r ? r.badges * 1000 + (r.status === 'won' || r.status === 'lost' ? 500 : 0) + r.used.length * 10 + r.team.length : -1);
