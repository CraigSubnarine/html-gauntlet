// Gauntlet rules, ported from cs-tcg's gauntlet/engine.py, engine_utils.py, tvb_engine.py and gateway.py.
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

// ---- held items and Mega Evolution (The Very Best) ----
// Stat order everywhere: hp, atk, def, spa, spd, spe.
const ITEMS = {
  leftovers: { n: 'Leftovers', icon: '🍖', desc: 'Heals a little after every exchange.' },
  life_orb: { n: 'Life Orb', icon: '🔮', desc: '+30% damage dealt.' },
  focus_sash: { n: 'Focus Sash', icon: '🎗️', desc: 'From full HP, survives a knockout hit once a battle.' },
  choice_band: { n: 'Choice Band', icon: '💪', desc: '+50% Attack.', stat: [1] },
  choice_specs: { n: 'Choice Specs', icon: '👓', desc: '+50% Special Attack.', stat: [3] },
  assault_vest: { n: 'Assault Vest', icon: '🦺', desc: '+50% Special Defense.', stat: [4] },
  eviolite: { n: 'Eviolite', icon: '🪨', desc: '+50% both defenses, only while it can still evolve.', stat: [2, 4] },
};
// art: PokeAPI's number for the mega form's sprite.
const mega = (n, art, t, s) => ({ n: 'Mega ' + n, art, t: t.split(' '), s });
const MEGAS = {
  3: mega('Venusaur', 10033, 'grass poison', [80, 100, 123, 122, 120, 80]),
  6: mega('Charizard X', 10034, 'fire dragon', [78, 130, 111, 130, 85, 100]),
  9: mega('Blastoise', 10036, 'water', [79, 103, 120, 135, 115, 78]),
  15: mega('Beedrill', 10090, 'bug poison', [65, 150, 40, 15, 80, 145]),
  18: mega('Pidgeot', 10073, 'normal flying', [83, 80, 80, 135, 80, 121]),
  65: mega('Alakazam', 10037, 'psychic', [55, 50, 65, 175, 105, 150]),
  94: mega('Gengar', 10038, 'ghost poison', [60, 65, 80, 170, 95, 130]),
  115: mega('Kangaskhan', 10039, 'normal', [105, 125, 100, 60, 100, 100]),
  130: mega('Gyarados', 10041, 'water dark', [95, 155, 109, 70, 130, 81]),
  142: mega('Aerodactyl', 10042, 'rock flying', [80, 135, 85, 70, 95, 150]),
  150: mega('Mewtwo X', 10043, 'psychic fighting', [106, 190, 100, 154, 100, 130]),
  448: mega('Lucario', 10059, 'fighting steel', [70, 145, 88, 140, 70, 112]),
};
const megaOf = (m) => (m.mega ? MEGAS[m.dex] : null);
const monName = (m) => megaOf(m)?.n || D(m.dex).n;
const monTypes = (m) => megaOf(m)?.t || D(m.dex).t;
const monArt = (m) => megaOf(m)?.art || m.dex;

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

const MAX_OFFERS = 16;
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
  let out = [...new Set(pool)];
  if (!out.length) out = bestPerFamily(raw);
  if (out.length > MAX_OFFERS) out = shuffle(out, r).slice(0, MAX_OFFERS);
  return out.sort((a, b) => a - b);
}

function ownedFamilies(team) {
  return new Set(team.flatMap((m) => [m.dex, ...D(m.dex).fam]));
}

function rollRoute(run, slot) {
  const region = run.region, max = GEN[region];
  let routes = DATA.routes[region].filter(([name]) => !run.used.includes(name));
  if (!routes.length) routes = DATA.routes[region];
  // In VS both players must be shown the same offers, so what you already own isn't taken out.
  let exclude = run.mode === 'vs' ? new Set() : ownedFamilies(run.team);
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

// ---- The Very Best: every region at once, nine rounds of thirteen ----
const TVB_ROUNDS = 9, TVB_FINAL_FORMS = 4, TVB_EXTRAS = 5;
const winsTotal = (run) => ((run.round || 1) - 1) * 13 + run.badges;
const levelOf = (run) => (run.mode === 'tvb' ? 10 + Math.round(0.7 * winsTotal(run)) : playerLevel(run.badges));
const allDex = () => Object.keys(DATA.dex).map(Number);
const legendaryDex = () => allDex().filter((i) => D(i).leg && !D(i).ban);

// Who you face next. Classic takes the region's list in order; TVB deals every region's trainers
// across the nine rounds, so nobody shows up twice.
function leaderOf(run, index) {
  if (run.mode !== 'tvb') return { ...DATA.leaders[run.region][index], region: run.region, k: index };
  const [from, to] = index < 8 ? [0, 8] : index < 12 ? [8, 12] : [12, 13];
  const all = REGION_LIST.flatMap((region) => DATA.leaders[region].slice(from, to).map((l, k) => ({ ...l, region, k: from + k })));
  return shuffle(all, rngFor(`${run.seed}:roster:${from}`))[(run.round - 1) * (to - from) + index - from];
}

// A gym leader's badge picture. Alola has no badges: its captains give their type's Z-Crystal.
// The Elite Four and Champion (null) give puzzle pieces instead.
const Z_NAMES = { normal: 'normalium', fighting: 'fightinium', water: 'waterium', fire: 'firium', grass: 'grassium', rock: 'rockium', electric: 'electrium', ghost: 'ghostium',
  ground: 'groundium', dark: 'darkinium', fairy: 'fairium', dragon: 'dragonium', bug: 'buginium', steel: 'steelium', ice: 'icium', psychic: 'psychium', flying: 'flyinium', poison: 'poisonium' };
function badgeArt(leader, index) {
  if (index >= 8) return null;
  if (leader.region !== 'alola') return `assets/badges/${leader.region}-${leader.k}.png`;
  return `https://cdn.jsdelivr.net/gh/PokeAPI/sprites@master/sprites/items/${Z_NAMES[leader.type] || 'normalium'}-z--held.png`;
}

function tvbStageOk(i, level) {
  const st = D(i).st, lm = maxStage(i);
  if (st > stageCap(level)) return false;
  if (level >= 50) return st >= lm;
  return !(level >= 25 && st === 1 && lm === 3);
}

// 6-10 wild Pokémon from anywhere, no type more than twice.
function tvbPool(run) {
  const level = levelOf(run), owned = ownedFamilies(run.team);
  const eligible = allDex().filter((i) => usable(i) && tvbStageOk(i, level));
  const list = shuffle(bestPerFamily(eligible).filter((i) => !owned.has(i)), rngFor(`${run.seed}:tvbroute:${run.round}:${run.used.length}`));
  const picks = [], seen = {};
  for (const i of list) {
    if (picks.length >= 10) break;
    if (D(i).t.some((t) => seen[t] >= 2)) continue;
    picks.push(i);
    for (const t of D(i).t) seen[t] = (seen[t] || 0) + 1;
  }
  for (const i of list) if (picks.length < 6 && !picks.includes(i)) picks.push(i);
  return picks.sort((a, b) => a - b);
}

function rollDraft(run, slot) {
  if (run.mode !== 'tvb') {
    const draft = rollRoute(run, slot);
    return run.mode === 'synergy' ? offerPartners(run, draft) : draft;
  }
  const pool = tvbPool(run);
  run.used.push('wild');
  return { slot, route: 'Wild Encounter', pool };
}

const legendaryCost = (run) => (run.trophies.includes('poachers_license') ? 1 : 2);
const canLegendary = (run) => run.mode === 'tvb' && run.status === 'draft' && run.round >= 2 && !run.draft.legendary && run.tokens >= legendaryCost(run);
function legendaryRoll(run) {
  if (!canLegendary(run)) return false;
  run.tokens -= legendaryCost(run);
  const r = rngFor(`${run.seed}:legendary:${run.round}:${run.badges}:${run.used.length}`);
  run.draft = { ...run.draft, pool: shuffle(legendaryDex(), r).slice(0, 6).sort((a, b) => a - b), legendary: true };
  return true;
}

// ---- opponents ----
function opponentTeam(run, index) {
  if (run.mode === 'tvb') return tvbOpponents(run, index);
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

function tvbOpponents(run, index) {
  const leader = leaderOf(run, index), size = OPP_SIZES[index];
  const level = levelOf(run) + (index < 8 ? 0 : index < 12 ? 3 : 5);
  const r = rngFor(`${run.seed}:battle:${run.round}:${index}`);
  const all = allDex();
  const hasEvolution = new Set(all.map((i) => D(i).from).filter(Boolean));
  const finals = run.round >= TVB_FINAL_FORMS || index >= 8;
  const eligible = (type) => all.filter((i) => usable(i) && (!type || D(i).t.includes(type)) && D(i).st <= stageCap(level) && !(finals && hasEvolution.has(i)));
  let picks = shuffle(eligible(leader.type), r).slice(0, size);
  if (picks.length < size) picks = picks.concat(shuffle(eligible(null).filter((i) => !picks.includes(i)), r).slice(0, size - picks.length));
  const extras = run.round >= TVB_EXTRAS;
  if (extras) {
    let legends = legendaryDex().filter((i) => !leader.type || D(i).t.includes(leader.type));
    if (!legends.length) legends = legendaryDex();
    shuffle(legends, r).slice(0, Math.min(3, picks.length - 1)).forEach((i, k) => (picks[k] = i));
  }
  const team = picks.map((dex) => ({ dex, level, hp: 100, fainted: false }));
  if (extras) for (const m of shuffle(team, r).slice(0, 3)) m.item = pickOne(Object.keys(ITEMS), r);
  return team;
}

// ---- battle ----
function statsAt(base, level) {
  return base.map((b, k) => Math.floor((2 * b * level) / 100) + (k === 0 ? level + 10 : 5));
}

// How hard one attacking type hits these defending types.
const typeEff = (a, def) => def.reduce((p, d) => p * (DATA.chart[a]?.[d] ?? 1), 1);

// Best multiplier among the attacker's types, and which type that is.
function bestMove(att, def) {
  let eff = -1, type = att[0];
  for (const a of att) {
    const m = typeEff(a, def);
    if (m > eff) { eff = m; type = a; }
  }
  return { eff, type };
}

// Stats as they are in the fight: mega form and held item included.
function fightStats(m) {
  const st = statsAt(megaOf(m)?.s || D(m.dex).s, m.level);
  const item = ITEMS[m.item];
  if (item?.stat && !(m.item === 'eviolite' && !evolutionsOf(m.dex).length)) for (const k of item.stat) st[k] = Math.round(st[k] * 1.5);
  return st;
}

// Sequential 1v1s. Events carry team indexes so the screen can animate the right Pokémon.
function simulate(mine, theirs, r) {
  const teams = [mine.map((m) => ({ ...m, sashed: false })), theirs.map((m) => ({ ...m, sashed: false }))];
  const events = [];
  const next = (s) => teams[s].findIndex((m) => !m.fainted);
  const active = [next(0), next(1)];
  const carry = [{}, {}]; // Synergy: what the fallen leave for the next one in
  const send = (s) => {
    const got = teams[s][active[s]].syn ? pickUp(carry[s], teams[s][active[s]]) : [];
    events.push({ t: 'send', s, i: active[s], hp: Math.floor(teams[s][active[s]].hp) });
    for (const id of got) events.push({ t: 'syn', s, id });
  };
  const faint = (s) => { teams[s][active[s]].fainted = true; teams[s][active[s]].hp = 0; events.push({ t: 'faint', s, i: active[s] }); };
  active.forEach((i, s) => i >= 0 && send(s));

  while (active[0] >= 0 && active[1] >= 0) {
    const mons = [teams[0][active[0]], teams[1][active[1]]];
    const st = mons.map((m) => boosted(fightStats(m), m));
    const move = [0, 1].map((s) => bestMove(monTypes(mons[s]), monTypes(mons[1 - s])));
    const quick = mons.map((m) => !!m.syn?.first);
    const first = quick[0] !== quick[1] ? (quick[0] ? 0 : 1) : st[0][5] === st[1][5] ? (r() < 0.5 ? 0 : 1) : st[0][5] > st[1][5] ? 0 : 1;
    for (let round = 0; round < 200 && !mons[0].fainted && !mons[1].fainted; round++) {
      for (const s of [first, 1 - first].flatMap((s) => (round && mons[s].syn?.twice ? [s, s] : [s]))) {
        if (mons[0].fainted || mons[1].fainted) break;
        const d = 1 - s, a = st[s], b = st[d];
        const physical = a[1] >= a[3];
        const { type } = move[s], eff = mons[d].syn?.wonder && move[s].eff <= 1 ? 0 : move[s].eff;
        let dmg = 0;
        if (eff > 0) {
          dmg = Math.max(1, ((((2 * mons[s].level) / 5 + 2) * 60 * (physical ? a[1] : a[3]) / (physical ? b[2] : b[4])) / 50 + 2) * 1.5 * eff * (0.85 + r() * 0.15));
          if (mons[s].item === 'life_orb') dmg *= 1.3;
        }
        const pct = (dmg / b[0]) * 100;
        const full = mons[d].hp >= 100;
        mons[d].hp = Math.max(0, mons[d].hp - pct);
        if (mons[d].hp <= 0 && full && mons[d].item === 'focus_sash' && !mons[d].sashed) { mons[d].hp = 1; mons[d].sashed = true; }
        const out = mons[d].hp <= 0;
        events.push({ t: 'hit', s, type, physical, eff,
          dmg: out ? Math.round(pct) : Math.min(99, Math.round(pct)),
          hp: out ? 0 : Math.max(1, Math.floor(mons[d].hp)) });
        if (out) { leaveBehind(carry[d], mons[d], st[d][5]); faint(d); } else if (mons[d].syn?.counter && dmg) {
          mons[s].hp = Math.max(0, mons[s].hp - (dmg * mons[d].syn.counter / a[0]) * 100);
          events.push({ t: 'counter', s: d, hp: mons[s].hp <= 0 ? 0 : Math.max(1, Math.floor(mons[s].hp)) });
          if (mons[s].hp <= 0) { leaveBehind(carry[s], mons[s], st[s][5]); faint(s); }
        }
      }
      for (const s of [0, 1]) {
        const m = mons[s];
        if (m.item !== 'leftovers' || mons[0].fainted || mons[1].fainted || m.hp >= 100) continue;
        m.hp = Math.min(100, m.hp + 6);
        events.push({ t: 'heal', s, hp: Math.floor(m.hp) });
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
  return { won, events, team: teams[0].map(({ sashed, syn, up, ...m }) => m) };
}

// ---- the run ----
const REGION_LIST = Object.keys(GEN);

// opts: { mode: 'classic' | 'synergy' | 'tvb' | 'vs', match }
function newRun(seed, region, opts = {}) {
  const mode = opts.mode || 'classic';
  region = mode === 'tvb' ? null : region || pickOne(REGION_LIST, rngFor(`${seed}:region`));
  const run = { seed, region, mode, status: 'draft', team: [], badges: 0, tokens: 3, used: [], lastType: null, nextSlot: 0 };
  if (mode === 'tvb') Object.assign(run, { round: 1, trophies: [] });
  if (mode === 'vs') Object.assign(run, { match: opts.match, checkpoints: {} });
  run.draft = rollDraft(run, 0);
  return run;
}

function afterDraft(run) {
  if (run.badges === 0 && run.team.length < 3) run.draft = rollDraft(run, run.team.length);
  else { run.draft = null; run.status = 'ready'; }
}

function draftPick(run, dex) {
  if (run.status !== 'draft' || !run.draft.pool.includes(dex)) return false;
  run.team.push({ slot: run.nextSlot++, dex, level: levelOf(run), hp: 100, fainted: false });
  afterDraft(run);
  return true;
}

function reroll(run) {
  if (run.status !== 'draft' || run.tokens <= 0) return false;
  run.tokens--;
  run.draft = rollDraft(run, run.draft.slot);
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

function makeLead(run, i) {
  if (i > 0 && i < run.team.length) run.team.unshift(...run.team.splice(i, 1));
}

const baseStats = (m) => megaOf(m)?.s || D(m.dex).s;
const bst = (m) => baseStats(m).reduce((a, b) => a + b);
// Everything it can still become, next step first.
const laterForms = (dex) => evolutionsOf(dex).flatMap((i) => [i, ...laterForms(i)]);
const evolutionsOf = (dex) => D(dex).fam.filter((f) => D(f).from === dex && !D(f).ban);

// VS: the team as it stands at 2, 5 and 8 wins fights the other player's. Everyone is revived for it.
const CHECKPOINTS = [2, 5, 8];
const snapshot = (team) => team.map((m) => ({ dex: m.dex, level: m.level }));

// The 13th win of a TVB round (but the last): pick a trophy and who carries on.
function intermission(run, champions) {
  const r = rngFor(`${run.seed}:intermission:${run.round}`);
  const offer = [];
  const megable = [...new Set(run.team.filter((m) => MEGAS[m.dex] && !m.mega).map((m) => m.dex))];
  if (megable.length && r() < 0.7) offer.push('mega:' + pickOne(megable, r)); // only ever a stone for one of yours
  offer.push(...shuffle(Object.keys(ITEMS), r).slice(0, 3 - offer.length));
  const keep = (m, from) => ({ dex: m.dex, item: m.item, mega: m.mega, from });
  run.break = { trophies: shuffle(Object.keys(TROPHIES), r).slice(0, 3), items: offer,
    pool: [...run.team.map((m) => keep(m, 'team')), ...champions.map((m) => keep(m, 'champion'))] };
  run.status = 'break';
}

const TROPHIES = {
  lucky_charm: { n: 'Lucky Charm', icon: '🍀', desc: '+1 extra token at the start of every round (stacks).' },
  poachers_license: { n: "Poacher's License", icon: '📜', desc: 'Legendary rolls cost 1 token instead of 2.' },
  big_bag: { n: 'Big Bag', icon: '🎒', desc: 'Keep 4 Pokémon between rounds instead of 3 (5 if taken twice).' },
  item_bag: { n: 'Item Bag', icon: '👜', desc: 'Take a held item, or a Mega Stone for one you keep.' },
};
const keepLimit = (trophies) => 3 + Math.min(trophies.filter((t) => t === 'big_bag').length, 2);

// keep: positions in run.break.pool. item: one of run.break.items, given to pool position `target`.
function advanceRound(run, keep, trophy, item, target) {
  const b = run.status === 'break' && run.break;
  if (!b || !b.trophies.includes(trophy)) return false;
  const trophies = [...run.trophies, trophy];
  if (keep.length < Math.min(3, b.pool.length) || keep.length > keepLimit(trophies) || new Set(keep).size !== keep.length || keep.some((i) => !b.pool[i])) return false;
  if (item && (trophy !== 'item_bag' || !b.items.includes(item) || !keep.includes(target) || (item.startsWith('mega:') && +item.slice(5) !== b.pool[target].dex))) return false;
  run.round++;
  run.badges = 0;
  run.trophies = trophies;
  run.tokens += 3 + trophies.filter((t) => t === 'lucky_charm').length;
  run.nextSlot = 0;
  run.team = keep.map((i) => {
    const p = b.pool[i];
    const m = { slot: run.nextSlot++, dex: p.dex, level: levelOf(run), hp: 100, fainted: false };
    if (p.item) m.item = p.item;
    if (p.mega) m.mega = true;
    if (item && i === target) item.startsWith('mega:') ? (m.mega = true) : (m.item = item);
    return m;
  });
  delete run.break;
  run.status = 'ready';
  return true;
}

function afterWin(run, champions) {
  if (run.mode === 'vs' && CHECKPOINTS.includes(run.badges) && !run.checkpoints[run.badges]) {
    for (const m of run.team) Object.assign(m, { fainted: false, hp: 100, level: playerLevel(run.badges) });
    run.checkpoints[run.badges] = snapshot(run.team);
  }
  if (run.badges >= 13) {
    if (run.mode === 'tvb' && run.round < TVB_ROUNDS) intermission(run, champions);
    else run.status = 'won';
  } else if (run.team.length < 6) { run.draft = rollDraft(run, run.team.length); run.status = 'draft'; }
  else run.status = 'ready';
}

// Fight the next leader. Returns what the screen needs to play it back.
function battle(run) {
  if (run.status !== 'ready' || !run.team.some((m) => !m.fainted)) return null;
  const index = run.badges, leader = leaderOf(run, index);
  for (const m of run.team) if (!m.fainted) m.level = levelOf(run);
  const mine = run.team.map((m) => ({ ...m }));
  const theirs = opponentTeam(run, index);
  const syn = run.mode === 'synergy' ? { mine: synergies(run.team), theirs: leaderSynergy(theirs, leader.type) } : null;
  const armed = (team, side) => (syn ? team.map((m, i) => ({ ...m, syn: syn[side].boosts[i] })) : team);
  const result = simulate(armed(run.team, 'mine'), armed(theirs, 'theirs'), rngFor(`${run.seed}:fight:${run.round || 1}:${index}`));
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
    if (pending.length) { run.pending = pending; run.status = 'evolve'; run.champions = run.badges >= 13 ? theirs : undefined; }
    else afterWin(run, theirs);
  }
  return { index, leader, badge: badgeArt(leader, index), mine, theirs, won: result.won, events: result.events, evolved, syn };
}

function chooseEvolution(run, to) {
  const p = run.status === 'evolve' && run.pending[0];
  if (!p || !p.options.includes(to)) return false;
  run.team.find((m) => m.slot === p.slot).dex = to;
  run.pending.shift();
  if (!run.pending.length) { delete run.pending; afterWin(run, run.champions || []); delete run.champions; }
  return true;
}

// Score: wins first, then survivors and unspent tokens (capped, so they never outweigh a win).
function scoreOf(run) {
  return winsTotal(run) * 100 + run.team.filter((m) => !m.fainted).length * 10 + Math.min(run.tokens, 7) * 5;
}
