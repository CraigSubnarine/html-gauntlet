// Rules check, no browser: node tools/check.js
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert');
for (const f of ['data.js', 'engine.js']) vm.runInThisContext(fs.readFileSync(path.join(__dirname, '../js', f), 'utf8'));
vm.runInThisContext(`this.T = { newRun, draftPick, skipDraft, reroll, revive, battle, chooseEvolution, DATA, opponentTeam, statsAt, bestMove, REGION_LIST }`);

assert.deepStrictEqual(T.statsAt([45, 49, 49, 65, 65, 45], 10), [29, 14, 14, 18, 18, 14]);
assert.strictEqual(T.bestMove(['electric'], ['ground']).eff, 0);
assert.strictEqual(T.bestMove(['water'], ['fire', 'rock']).eff, 4);

const badges = [];
let wins = 0;
for (let n = 0; n < 600; n++) {
  const region = T.REGION_LIST[n % 9];
  const run = T.newRun(n, region);
  for (let step = 0; step < 200 && !['won', 'lost'].includes(run.status); step++) {
    if (run.status === 'draft') {
      assert(run.draft.pool.length, 'empty draft ' + region);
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
badges.sort((a, b) => a - b);
const a = T.newRun(5, 'kanto'), b = T.newRun(5, 'kanto');
assert.deepStrictEqual(a, b, 'same seed, same run');
console.log('OK. 600 naive runs: median badges', badges[300], ', wins', wins);
