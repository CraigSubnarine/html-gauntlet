// Synergy mode: weak Pokémon get tags and named partners get duos. Pure, like engine.js, which calls in here
// only when a Pokémon in the fight carries `syn` (its boosts). Tune the numbers here: `node tools/balance.js`.
const WEAK = 450; // a line counts as weak if the strongest thing it ends as is under this
const sumOf = (i) => D(i).s.reduce((a, b) => a + b);
const bulk = (i) => D(i).s[0] + D(i).s[2] + D(i).s[4];

// at: what each level gives. Level 1 is 2 on the team, level 2 is 3 or more.
const pct = (v) => Math.round(v * 100) + '%';
const TAGS = {
  swarm: { n: 'Swarm', icon: '🐝', who: 'Weak Bug Pokémon', is: (i) => D(i).t.includes('bug'), at: [0.55, 0.5],
    desc: (v, l) => (l ? `+${pct(v)} power for each other member` : `+${pct(v)} power`) },
  trick: { n: 'Trick Room', icon: '⏳', who: 'Weak, slow Pokémon', is: (i) => D(i).s[5] <= 50, at: [1, 1.1],
    desc: (v) => 'Strikes first' + (v > 1 ? `, +${pct(v - 1)} power` : '') },
  pack: { n: 'Pack', icon: '🐺', who: 'Weak Normal Pokémon, and Mightyena', is: (i) => D(i).t.includes('normal') || i === 262, at: [1.7, 2.4],
    desc: (v) => `When one faints, the next member in gets +${pct(v - 1)} power` },
  counter: { n: 'Counter', icon: '🛡️', who: 'Weak but tough Pokémon', is: (i) => bulk(i) >= 230, at: [0.2, 0.35],
    desc: (v) => `Sends back ${pct(v)} of the damage from hits it survives` },
  baton: { n: 'Baton Pass', icon: '🏃', who: 'Weak, quick Pokémon', is: (i) => D(i).s[5] >= 75, at: [1.2, 1.4],
    desc: (v) => `When one faints, the next member in gets its Speed and +${pct(v - 1)} power` },
};
// ids: the pair. give: what each of them gets while both can fight.
const DUOS = {
  shed: { n: 'Shed Skin', ids: [291, 292], give: [{ twice: true }, { wonder: true }], desc: 'Ninjask keeps speeding up and strikes twice after its first turn. Shedinja is only hurt by super effective hits.' },
  cheer: { n: 'Plus and Minus', ids: [311, 312], give: [{ atk: 1.6 }, { atk: 1.6 }], desc: 'Both hit 60% harder.' },
  firefly: { n: 'Firefly Dance', ids: [313, 314], give: [{ spe: 1.5, def: 1.5 }, { spe: 1.5, def: 1.5 }], desc: 'Both are 50% faster and tougher.' },
  eclipse: { n: 'Eclipse', ids: [337, 338], give: [{ def: 1.5 }, { def: 1.5 }], desc: 'Sun and moon cover each other: both are 50% tougher.' },
  rivals: { n: 'Old Rivals', ids: [335, 336], give: [{ atk: 1.7, def: 0.85 }, { atk: 1.7, def: 0.85 }], desc: 'Both hit 70% harder but take a little more damage.' },
  commander: { n: 'Commander', ids: [978, 977], give: [{}, { atk: 1.5, def: 1.5 }], desc: 'Tatsugiri gives Dondozo orders: Dondozo hits 50% harder and is 50% tougher.' },
};

// What a Pokémon's line ends as (the strongest, if it splits), so a tag never changes when it evolves.
const lineEnd = (i) => [i, ...laterForms(i)].filter((f) => !evolutionsOf(f).length).sort((a, b) => sumOf(b) - sumOf(a))[0] ?? i;
function tagsOf(dex) {
  const end = lineEnd(dex);
  return usable(end) && sumOf(end) < WEAK ? Object.keys(TAGS).filter((t) => TAGS[t].is(end)) : [];
}
const duosOf = (dex) => Object.keys(DUOS).filter((d) => [dex, ...laterForms(dex)].some((f) => DUOS[d].ids.includes(f)));

// Counts a team up. Only Pokémon that can still fight count, and only members get anything.
function synergies(team) {
  const up = team.map((m) => (m.fainted ? [] : tagsOf(m.dex)));
  const tags = Object.keys(TAGS).map((id) => {
    const count = up.filter((t) => t.includes(id)).length;
    return { id, count, level: count >= 3 ? 2 : count === 2 ? 1 : 0 };
  }).filter((t) => t.count);
  const alive = (i) => team.some((m) => !m.fainted && m.dex === i);
  const duos = Object.keys(DUOS).filter((d) => DUOS[d].ids.every(alive));
  const boosts = team.map((m, k) => {
    const b = { atk: 1, def: 1, spe: 1 };
    if (m.fainted) return b;
    for (const { id, count, level } of tags) if (level && up[k].includes(id)) addTag(b, id, level, count);
    for (const d of duos) {
      const g = DUOS[d].give[DUOS[d].ids.indexOf(m.dex)];
      if (g) for (const [key, v] of Object.entries(g)) b[key] = v === true || v * b[key];
    }
    return b;
  });
  return { tags, duos, boosts };
}
function addTag(b, id, level, count) {
  const v = TAGS[id].at[level - 1];
  if (id === 'swarm') b.atk *= 1 + v * (count - 1);
  else if (id === 'trick') { b.first = true; b.atk *= v; } else b[id] = v;
}

// Leaders of a fitting type bring that tag, at level 1, for their Pokémon of that type.
const LEADER_TAGS = { bug: 'swarm', psychic: 'trick', normal: 'pack', rock: 'counter', flying: 'baton' };
function leaderSynergy(team, type) {
  const id = LEADER_TAGS[type], mine = (m) => id && D(m.dex).t.includes(type);
  const on = team.filter(mine).length >= 2;
  return { id: on ? id : null, boosts: team.map((m) => { const b = { atk: 1, def: 1, spe: 1 }; if (on && mine(m)) addTag(b, id, 1, 2); return b; }) };
}

// Stats in the fight, with the boosts and whatever a fallen teammate passed on.
function boosted(st, m) {
  if (!m.syn) return st;
  const { atk, def, spe } = m.syn, up = m.up || {}, power = atk * (up.power || 1);
  return [st[0], st[1] * power, st[2] * def * (up.tough || 1), st[3] * power, st[4] * def * (up.tough || 1), Math.max(st[5] * spe, up.spe || 0)];
}
// A Pack or Baton Pass member leaves something for the next member to come in.
function leaveBehind(carry, m, spe) {
  if (m.syn?.pack) carry.pack = (carry.pack || 1) * m.syn.pack;
  if (m.syn?.baton) carry.baton = { power: (carry.baton?.power || 1) * m.syn.baton, spe };
}
function pickUp(carry, m) {
  const got = [];
  m.up = { power: 1, tough: 1 };
  if (m.syn?.pack && carry.pack) { m.up.power *= carry.pack; got.push('pack'); }
  if (m.syn?.baton && carry.baton) { m.up.power *= carry.baton.power; m.up.spe = carry.baton.spe; got.push('baton'); }
  return got;
}

// Whoever has one of a duo is offered the other until they take it, and a started tag always has two more on offer.
function offerPartners(run, draft) {
  const have = new Set(run.team.map((m) => m.dex)), { pool } = draft, r = rngFor(`${run.seed}:partner:${run.used.length}`), added = [];
  const add = (i) => {
    added.push(i);
    if (pool.length >= MAX_OFFERS) pool.splice(pool.indexOf(pickOne(pool.filter((p) => !added.includes(p)), r)), 1);
    pool.push(i);
  };
  for (const id of Object.keys(DUOS)) {
    const { ids } = DUOS[id], mine = run.team.filter((m) => duosOf(m.dex).includes(id));
    if (!mine.length || mine.length >= 2) continue;
    // A Nincada could still become either, so any other one will do.
    const want = ids.find((i) => !have.has(i)), offer = draftStageOk(want, run.badges) ? want : appropriateForm(want, run.badges);
    if (pool.includes(offer)) added.push(offer); else add(offer);
  }
  const tag = synergies(run.team).tags.sort((a, b) => b.count - a.count)[0]?.id;
  if (tag) {
    const fits = (i) => tagsOf(i).includes(tag), there = pool.filter(fits), owned = ownedFamilies(run.team);
    added.push(...there);
    const wild = [...new Set(DATA.routes[run.region].flatMap((x) => x[1]))].filter((i) => !D(i).ban && D(i).g <= GEN[run.region] && fits(i) && !owned.has(i) && draftStageOk(i, run.badges) && !pool.includes(i));
    for (const i of shuffle(bestPerFamily(wild.sort((a, b) => a - b)), r).slice(0, Math.max(0, 2 - there.length))) add(i);
  }
  pool.sort((a, b) => a - b);
  return draft;
}
