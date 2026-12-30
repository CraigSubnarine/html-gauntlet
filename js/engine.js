// Gauntlet rules, ported from cs-tcg's gauntlet/engine.py, engine_utils.py and gateway.py (classic mode).
// Pure: a run is a plain object, every roll comes from the run's seed. Needs DATA (data.js).
const OPP_SIZES = [2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6];
const OPP_LEVELS = [10, 14, 18, 24, 28, 32, 36, 40, 44, 48, 52, 56, 62];
const GEN = { kanto: 1, johto: 2, hoenn: 3, sinnoh: 4, unova: 5, kalos: 6, alola: 7, galar: 8, paldea: 9 };
const D = (i) => DATA.dex[i];

// ---- seeded randomness ----
function rngFor(key) {
  let a = 2166136261;
  for (const c of String(key)) a = Math.imul(a ^ c.charCodeAt(0), 16777619);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pickOne = (arr, r) => arr[Math.floor(r() * arr.length)];
function shuffle(arr, r) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ---- species helpers ----
const usable = (i) => !D(i).leg && !D(i).ban;
const stageCap = (level) => (level < 20 ? 1 : level < 36 ? 2 : 99);
const maxStage = (i) => Math.max(...D(i).fam.map((f) => D(f).st));
const famKey = (i) => [...D(i).fam].sort((a, b) => a - b).join(',');
const playerLevel = (badges) => 10 + 4 * badges;

function dominantType(pool) {
  const n = {};
  for (const i of pool) for (const t of D(i).t) n[t] = (n[t] || 0) + 1;
  const top = Object.keys(n).sort((a, b) => n[b] - n[a])[0];
  return top ? [top, n[top] / pool.length] : [null, 0];
}

// ---- draft ----
function draftStageOk(i, badges) {
  const st = D(i).st, lm = maxStage(i);
  if (st > stageCap(playerLevel(badges))) return false;
  if (badges >= 7) return st >= lm;
  if (badges >= 4) return !(st === 1 && lm === 3);
  return true;
}

function appropriateForm(i, badges) {
  const members = [...D(i).fam].filter((f) => !D(f).form).sort((a, b) => D(a).st - D(b).st);
  return members.find((f) => draftStageOk(f, badges)) || members[members.length - 1] || i;
}

function bestPerFamily(list) {
  const best = new Map();
  for (const i of list) {
    const k = famKey(i);
    if (!best.has(k) || D(i).st > D(best.get(k)).st) best.set(k, i);
  }
  return [...best.values()];
}

function buildDraftPool(raw, badges, regionPool, starters, r, owned) {
  let pool = bestPerFamily(raw.filter((i) => draftStageOk(i, badges)));
  // Gyarados shows up as Magikarp early, nearly always.
  if (badges < 6) pool = pool.map((i) => (i === 130 && r() >= 0.1 ? 129 : i));
  const present = new Set(pool.map(famKey));
  if (badges <= 4) {
    for (const s of starters) {
      const form = appropriateForm(s, badges);
      if (owned.has(form) || present.has(famKey(form))) continue;
      if (r() < 0.5) { pool.push(form); present.add(famKey(form)); }
    }
  }
  let [dom, share] = dominantType(pool);
  if (pool.length < 4 || share >= 0.6) {
    const extra = regionPool.filter((i) => !owned.has(i) && !pool.includes(i) && draftStageOk(i, badges) &&
      !present.has(famKey(i)) && !(dom && D(i).t.includes(dom)) && !(badges < 6 && i === 130));
    for (const i of shuffle(extra, r)) {
      if (pool.length >= 4 && share < 0.6) break;
      if (present.has(famKey(i))) continue;
      pool.push(i);
      present.add(famKey(i));
      [dom, share] = dominantType(pool);
    }
  }
  const out = [...new Set(pool)];
  return (out.length ? out : bestPerFamily(raw)).sort((a, b) => a - b);
}

function ownedFamilies(team) {
  return new Set(team.flatMap((m) => [m.dex, ...D(m.dex).fam]));
}

function rollRoute(run, slot) {
  const region = run.region, max = GEN[region];
  let routes = DATA.routes[region].filter(([name]) => !run.used.includes(name));
  if (!routes.length) routes = DATA.routes[region];
  let exclude = ownedFamilies(run.team);
  if (rngFor(`${run.seed}:dupe:${slot}`)() < 0.1) exclude = new Set();
  const inGen = (i) => D(i).g <= max || (D(i).g === max + 1 && rngFor(`${run.seed}:nextgen:${slot}:${i}`)() < 0.01);
  const filtered = (skip) => routes.map(([name, p]) => [name, p.filter((i) => !D(i).ban && !skip.has(i))]).filter((x) => x[1].length);
  let list = filtered(exclude);
  if (!list.length) list = filtered(new Set());
  const gated = list.map(([n, p]) => [n, p.filter(inGen)]).filter((x) => x[1].length);
  if (gated.length) list = gated;
  const other = list.filter(([, p]) => dominantType(p)[0] !== run.lastType);
  if (other.length) list = other;
  const [name, raw] = pickOne(list, rngFor(`${run.seed}:draft:${slot}:${run.used.length}`));
  const regionPool = [...new Set(DATA.routes[region].flatMap((x) => x[1]))]
    .filter((i) => !D(i).ban && inGen(i) && !exclude.has(i)).sort((a, b) => a - b);
  run.lastType = dominantType(raw)[0];
  run.used.push(name);
  return { slot, route: name, pool: buildDraftPool(raw, run.badges, regionPool, DATA.starters[region], rngFor(`${run.seed}:pool:${slot}:${run.used.length}`), exclude) };
}

// ---- opponents ----
function opponentTeam(run, index) {
  const region = run.region, max = GEN[region], level = OPP_LEVELS[index], size = OPP_SIZES[index];
  const leader = DATA.leaders[region][index];
  const r = rngFor(`${run.seed}:battle:${index}`);
  const inGen = Object.keys(DATA.dex).map(Number).filter((i) => D(i).g <= max);
  const local = new Set(DATA.routes[region].flatMap((x) => x[1]).filter((i) => D(i).g <= max));
  for (const i of [...local]) for (const f of D(i).fam) if (D(f).g <= max) local.add(f);
  const candidates = [...local].sort((a, b) => a - b);
  const fallback = inGen.filter((i) => !local.has(i));
  const hasEvolution = new Set([...candidates, ...fallback].map((i) => D(i).from).filter(Boolean));
  const eligible = (pool, type) => pool.filter((i) => usable(i) && (!type || D(i).t.includes(type)) &&
    D(i).st <= stageCap(level) && !(index >= 8 && hasEvolution.has(i)));
  let typed = eligible(candidates, leader.type);
  if (typed.length < size) typed = typed.concat(eligible(fallback, leader.type).filter((i) => !typed.includes(i)));
  let picks = shuffle(typed, r).slice(0, size);
  if (picks.length < size) {
    const filler = eligible([...candidates, ...fallback], null).filter((i) => !picks.includes(i));
    picks = picks.concat(shuffle(filler, r).slice(0, size - picks.length));
  }
  return picks.map((dex) => ({ dex, level, hp: 100, fainted: false }));
}

// ---- battle ----
function statsAt(base, level) {
  return base.map((b, k) => Math.floor((2 * b * level) / 100) + (k === 0 ? level + 10 : 5));
}

// Best multiplier among the attacker's types, and which type that is.
function bestMove(att, def) {
  let eff = -1, type = att[0];
  for (const a of att) {
    const m = def.reduce((p, d) => p * (DATA.chart[a]?.[d] ?? 1), 1);
    if (m > eff) { eff = m; type = a; }
  }
  return { eff, type };
}

// Sequential 1v1s. Events carry team indexes so the screen can animate the right Pokémon.
function simulate(mine, theirs, r) {
  const teams = [mine.map((m) => ({ ...m })), theirs.map((m) => ({ ...m }))];
  const events = [];
  const next = (s) => teams[s].findIndex((m) => !m.fainted);
  const active = [next(0), next(1)];
  const send = (s) => events.push({ t: 'send', s, i: active[s], hp: Math.floor(teams[s][active[s]].hp) });
  const faint = (s) => { teams[s][active[s]].fainted = true; teams[s][active[s]].hp = 0; events.push({ t: 'faint', s, i: active[s] }); };
  active.forEach((i, s) => i >= 0 && send(s));

  while (active[0] >= 0 && active[1] >= 0) {
    const mons = [teams[0][active[0]], teams[1][active[1]]];
    const st = mons.map((m) => statsAt(D(m.dex).s, m.level));
    const move = [0, 1].map((s) => bestMove(D(mons[s].dex).t, D(mons[1 - s].dex).t));
    const first = st[0][5] === st[1][5] ? (r() < 0.5 ? 0 : 1) : st[0][5] > st[1][5] ? 0 : 1;
    for (let round = 0; round < 200 && !mons[0].fainted && !mons[1].fainted; round++) {
      for (const s of [first, 1 - first]) {
        if (mons[0].fainted || mons[1].fainted) break;
        const d = 1 - s, a = st[s], b = st[d];
        const physical = a[1] >= a[3];
        const { eff, type } = move[s];
        let dmg = 0;
        if (eff > 0) {
          dmg = Math.max(1, ((((2 * mons[s].level) / 5 + 2) * 60 * (physical ? a[1] : a[3]) / (physical ? b[2] : b[4])) / 50 + 2) * 1.5 * eff * (0.85 + r() * 0.15));
        }
        const pct = (dmg / b[0]) * 100;
        mons[d].hp = Math.max(0, mons[d].hp - pct);
        const out = mons[d].hp <= 0;
        events.push({ t: 'hit', s, type, physical, eff,
          dmg: out ? Math.round(pct) : Math.min(99, Math.round(pct)),
          hp: out ? 0 : Math.max(1, Math.floor(mons[d].hp)) });
        if (out) faint(d);
      }
    }
    if (!mons[0].fainted && !mons[1].fainted) faint(mons[0].hp <= mons[1].hp ? 0 : 1); // mutual immunity
    for (const s of [0, 1]) {
      if (!teams[s][active[s]].fainted) continue;
      active[s] = next(s);
      if (active[s] >= 0) send(s);
    }
  }
  const won = active[1] < 0;
  events.push({ t: 'end', won });
  return { won, events, team: teams[0] };
}

// ---- the run ----
const REGION_LIST = Object.keys(GEN);

function newRun(seed, region) {
  region = region || pickOne(REGION_LIST, rngFor(`${seed}:region`));
  const run = { seed, region, status: 'draft', team: [], badges: 0, tokens: 3, used: [], lastType: null, nextSlot: 0 };
  run.draft = rollRoute(run, 0);
  return run;
}

function afterDraft(run) {
  if (run.badges === 0 && run.team.length < 3) run.draft = rollRoute(run, run.team.length);
  else { run.draft = null; run.status = 'ready'; }
}

function draftPick(run, dex) {
  if (run.status !== 'draft' || !run.draft.pool.includes(dex)) return false;
  run.team.push({ slot: run.nextSlot++, dex, level: playerLevel(run.badges), hp: 100, fainted: false });
  afterDraft(run);
  return true;
}

function reroll(run) {
  if (run.status !== 'draft' || run.tokens <= 0) return false;
  run.tokens--;
  run.draft = rollRoute(run, run.draft.slot);
  return true;
}

function skipDraft(run) {
  if (run.status !== 'draft' || run.badges < 1) return false;
  run.draft = null;
  run.status = 'ready';
  return true;
}

function revive(run) {
  if (run.status !== 'ready' || run.tokens <= 0 || !run.team.some((m) => m.fainted)) return false;
  run.tokens--;
  for (const m of run.team) { m.fainted = false; m.hp = 100; }
  return true;
}

function moveUp(run, i) {
  if (i > 0 && i < run.team.length) [run.team[i - 1], run.team[i]] = [run.team[i], run.team[i - 1]];
}

const evolutionsOf = (dex) => D(dex).fam.filter((f) => D(f).from === dex && !D(f).ban);

function afterWin(run) {
  if (run.badges >= 13) run.status = 'won';
  else if (run.team.length < 6) { run.draft = rollRoute(run, run.team.length); run.status = 'draft'; }
  else run.status = 'ready';
}

// Fight the next leader. Returns what the screen needs to play it back.
function battle(run) {
  if (run.status !== 'ready' || !run.team.some((m) => !m.fainted)) return null;
  const index = run.badges;
  for (const m of run.team) if (!m.fainted) m.level = playerLevel(run.badges);
  const mine = run.team.map((m) => ({ ...m }));
  const theirs = opponentTeam(run, index);
  const result = simulate(run.team, theirs, rngFor(`${run.seed}:fight:${index}`));
  run.team = result.team;
  const evolved = [];
  if (!result.won) run.status = 'lost';
  else {
    run.badges++;
    if (run.badges % 3 === 0) run.tokens++;
    for (const m of run.team) if (!m.fainted) m.hp = 100;
    const pending = [];
    if (run.badges === 3 || run.badges === 6 || run.badges >= 8) {
      for (const m of run.team) {
        if (m.fainted) continue;
        const to = evolutionsOf(m.dex);
        if (to.length === 1) { evolved.push({ from: m.dex, to: to[0] }); m.dex = to[0]; }
        else if (to.length > 1) pending.push({ slot: m.slot, from: m.dex, options: to });
      }
    }
    if (pending.length) { run.pending = pending; run.status = 'evolve'; }
    else afterWin(run);
  }
  return { index, leader: DATA.leaders[run.region][index], mine, theirs, won: result.won, events: result.events, evolved };
}

function chooseEvolution(run, to) {
  const p = run.status === 'evolve' && run.pending[0];
  if (!p || !p.options.includes(to)) return false;
  run.team.find((m) => m.slot === p.slot).dex = to;
  run.pending.shift();
  if (!run.pending.length) { delete run.pending; afterWin(run); }
  return true;
}

// Score: badges first, then survivors and unspent tokens.
function scoreOf(run) {
  return run.badges * 100 + run.team.filter((m) => !m.fainted).length * 10 + run.tokens * 5;
}
