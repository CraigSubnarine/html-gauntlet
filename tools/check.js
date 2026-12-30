// Rules check, no browser: node tools/check.js
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert');
for (const f of ['data.js', 'engine.js', 'versus.js']) vm.runInThisContext(fs.readFileSync(path.join(__dirname, '../js', f), 'utf8'));
vm.runInThisContext(`this.T = { newRun, draftPick, skipDraft, reroll, revive, battle, chooseEvolution, DATA, opponentTeam, statsAt, bestMove, REGION_LIST, leaderOf, advanceRound, legendaryRoll, simulate, rngFor, fightStats, vsState, pvp, flip, weekKey, cleanTeam, ITEMS, MEGAS, TROPHIES, levelOf, scoreOf, laterForms, bst, typeEff }`);

assert.deepStrictEqual(T.statsAt([45, 49, 49, 65, 65, 45], 10), [29, 14, 14, 18, 18, 14]);
assert.strictEqual(T.bestMove(['electric'], ['ground']).eff, 0);
assert.strictEqual(T.bestMove(['water'], ['fire', 'rock']).eff, 4);
assert.strictEqual(T.typeEff('rock', ['fire', 'flying']), 4);
assert.strictEqual(T.typeEff('ground', ['fire', 'flying']), 0);
assert.strictEqual(T.typeEff('grass', ['grass', 'poison']), 0.25);

const badges = [];
let wins = 0, biggest = 0;
for (let n = 0; n < 600; n++) {
  const region = T.REGION_LIST[n % 9];
  const run = T.newRun(n, region);
  for (let step = 0; step < 200 && !['won', 'lost'].includes(run.status); step++) {
    if (run.status === 'draft') {
      assert(run.draft.pool.length, 'empty draft ' + region);
      assert(run.draft.pool.length <= 16, 'more than 16 on a route');
      biggest = Math.max(biggest, run.draft.pool.length);
      // naive bot: strongest base stats
      const total = (i) => T.DATA.dex[i].s.reduce((a, b) => a + b);
      assert(T.draftPick(run, [...run.draft.pool].sort((a, b) => total(b) - total(a))[0]));
    } else if (run.status === 'evolve') T.chooseEvolution(run, run.pending[0].options[0]);
    else {
      if (run.team.every((m) => m.fainted)) assert(T.revive(run));
      const b = T.battle(run);
      assert(b.theirs.length === [2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6][b.index], 'team size ' + region);
    }
  }
  assert(['won', 'lost'].includes(run.status));
  assert(run.team.length <= 6);
  badges.push(run.badges);
  wins += run.status === 'won';
}
assert.strictEqual(biggest, 16, 'the cap was never needed');
assert.strictEqual(T.laterForms(133).length, 8);
assert.deepStrictEqual(T.laterForms(4), [5, 6]);
assert.strictEqual(T.bst({ dex: 6 }), 534);
assert.strictEqual(T.bst({ dex: 6, mega: true }), 634);
badges.sort((a, b) => a - b);
const a = T.newRun(5, 'kanto'), b = T.newRun(5, 'kanto');
assert.deepStrictEqual(a, b, 'same seed, same run');
console.log('OK. 600 naive runs: median badges', badges[300], ', wins', wins);

// ---- The Very Best: force wins with a strong team, so all nine rounds get built ----
let extras = 0;
const faced = new Set();
const tvb = T.newRun(11, null, { mode: 'tvb' });
for (let step = 0; step < 600 && tvb.status !== 'won'; step++) {
  if (tvb.status === 'draft') {
    assert(tvb.draft.pool.length >= 3, 'thin TVB pool');
    if (tvb.round === 2 && !tvb.draft.legendary && T.legendaryRoll(tvb)) assert(tvb.draft.pool.every((i) => T.DATA.dex[i].leg));
    assert(T.draftPick(tvb, tvb.draft.pool[0]));
  } else if (tvb.status === 'evolve') assert(T.chooseEvolution(tvb, tvb.pending[0].options[0]));
  else if (tvb.status === 'break') {
    const b = tvb.break;
    assert.strictEqual(b.trophies.length, 3);
    assert(!T.advanceRound(tvb, [0], b.trophies[0]), 'kept too few');
    const trophy = b.trophies.includes('item_bag') ? 'item_bag' : b.trophies[0];
    const item = trophy === 'item_bag' ? b.items.find((i) => !i.startsWith('mega:')) : null;
    assert(T.advanceRound(tvb, [0, 1, 2], trophy, item, 0));
    if (item) assert.strictEqual(tvb.team[0].item, item);
  } else {
    const leader = T.leaderOf(tvb, tvb.badges);
    assert(!faced.has(leader.region + ':' + leader.slug), 'faced twice ' + leader.slug);
    faced.add(leader.region + ':' + leader.slug);
    tvb.team.forEach((m, i) => Object.assign(m, { dex: [150, 249, 384, 483, 643, 487][i], mega: i === 0, fainted: false, hp: 100 }));
    const theirs = T.opponentTeam(tvb, tvb.badges);
    extras += theirs.filter((m) => m.item).length;
    assert(tvb.round >= 5 || !theirs.some((m) => m.item || T.DATA.dex[m.dex].leg), 'extras too early');
    // Winning isn't what's being tested here: give the team endless health.
    tvb.team.forEach((m) => (m.hp = 1e12));
    assert(T.battle(tvb).won);
  }
}
assert.strictEqual(tvb.status, 'won', 'TVB stuck at round ' + tvb.round + ' ' + tvb.badges + ' ' + tvb.status);
assert(tvb.round === 9 && extras > 0);

// ---- held items ----
const one = (dex, extra) => [{ dex, level: 50, hp: 100, fainted: false, ...extra }];
assert(T.fightStats(one(25, { item: 'choice_specs' })[0])[3] > T.fightStats(one(25)[0])[3]);
assert.strictEqual(T.fightStats(one(25, { item: 'eviolite' })[0])[2] > T.fightStats(one(25)[0])[2], true);
assert.deepStrictEqual(T.fightStats(one(150, { item: 'eviolite' })[0]), T.fightStats(one(150)[0]));
const sash = T.simulate(one(10, { item: 'focus_sash' }), one(150), T.rngFor('x'));
assert.strictEqual(sash.events.find((e) => e.t === 'hit' && e.s === 1).hp, 1);
assert(T.simulate(one(143, { item: 'leftovers' }), one(143), T.rngFor('y')).events.some((e) => e.t === 'heal'));

// ---- VS: two players, same offers, fights at 2, 5, 8 and a showdown ----
const play = (seed, dexes) => {
  const run = T.newRun(seed, 'kanto', { mode: 'vs', match: 'm' });
  for (let step = 0; step < 100 && !['won', 'lost'].includes(run.status); step++) {
    if (run.status === 'draft') T.draftPick(run, run.draft.pool[0]);
    else if (run.status === 'evolve') T.chooseEvolution(run, run.pending[0].options[0]);
    else { run.team.forEach((m, i) => Object.assign(m, { dex: dexes[i], fainted: false, hp: 100 })); T.battle(run); }
  }
  return run;
};
const x = play(21, [150, 384, 249, 483, 643, 487]), y = play(21, [150, 384, 249, 483, 643, 487]);
assert.deepStrictEqual(x.used, y.used, 'same routes for both');
const match = { id: 'm', challenger: 'a', opponent: 'b', seed: 21, status: 'accepted', created: 0 };
const half = T.vsState(match, { a: { run: x, at: 1000 } }, {}, 2000);
assert.strictEqual(half.status, 'racing');
assert(!half.checkpoints[0].fight);
assert.strictEqual(T.vsState({ ...match, status: 'pending' }, {}, {}, 49 * 3600e3).status, 'expired');
assert.strictEqual(T.vsState(match, { a: { run: x, at: 1000 } }, {}, 49 * 3600e3).winner, 'a', 'no-show loses');
if (x.status === 'won') {
  const sides = { a: { run: x, at: 1000 }, b: { run: y, at: 2000 } };
  const open = T.vsState(match, sides, { a: x.team }, 3000);
  assert.strictEqual(open.status, 'showdown');
  assert(open.checkpoints.every((c) => c.fight), 'all three checkpoint fights');
  const done = T.vsState(match, sides, { a: x.team, b: y.team }, 3000);
  assert.strictEqual(done.status, 'complete');
  assert(done.showdown && ['a', 'b'].includes(done.winner));
  assert.strictEqual(T.vsState(match, sides, {}, 2000 + 25 * 3600e3).status, 'complete', 'deadline settles it');
  const f = done.showdown, g = T.flip(f);
  assert(g.won !== f.won && g.mine === f.theirs && T.flip(g).won === f.won);
} else assert.fail('VS sample run did not clear, got ' + x.badges);

assert.strictEqual(T.weekKey(Date.UTC(2026, 11, 30, 12)), '2026-12-25');
assert.strictEqual(T.weekKey(Date.UTC(2026, 11, 25, 14, 59)), '2026-12-18');
assert.strictEqual(T.weekKey(Date.UTC(2026, 11, 25, 15, 0)), '2026-12-25');
assert.deepStrictEqual(T.cleanTeam([{ dex: '<img>', level: 5 }, { dex: 25, level: 1e9, item: 'x' }]), [{ dex: 25, level: 100, hp: 100, fainted: false }]);
console.log('OK. The Very Best runs all nine rounds, items work, VS settles.');
