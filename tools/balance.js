// How far bots get in Synergy with different teams: node tools/balance.js [runs]   (tune js/synergy.js with it)
const fs = require('fs'), vm = require('vm'), path = require('path');
for (const f of ['data', 'engine', 'synergy']) vm.runInThisContext(fs.readFileSync(path.join(__dirname, `../js/${f}.js`), 'utf8'));
vm.runInThisContext(`this.T = { newRun, draftPick, revive, battle, chooseEvolution, REGION_LIST, lineEnd, sumOf, tagsOf, duosOf, synergies, leaderSynergy, opponentTeam, leaderOf, simulate, rngFor, TAGS, DUOS, D }`);
const N = +process.argv[2] || 150, final = (i) => T.sumOf(i) + 0.3 * T.sumOf(T.lineEnd(i)); // good now, and a little for later

// The best of 40 orders against the next leader (it knows their team, like a player who has seen the type and lead).
function order(run) {
  const theirs = T.opponentTeam(run, run.badges), r = T.rngFor(run.seed + ':bot' + run.badges);
  const syn = run.mode === 'synergy', foes = syn ? theirs.map((m, i) => ({ ...m, syn: T.leaderSynergy(theirs, T.leaderOf(run, run.badges).type).boosts[i] })) : theirs;
  let top = null;
  for (let k = 0; k < 40; k++) {
    const team = k ? [...run.team].sort(() => r() - 0.5) : run.team, b = syn && T.synergies(team).boosts;
    const f = T.simulate(b ? team.map((m, i) => ({ ...m, syn: b[i] })) : team, foes, T.rngFor('guess' + k));
    const score = f.won * 100 + f.team.filter((m) => !m.fainted).length;
    if (!top || score > top.score) top = { score, team };
  }
  run.team = top.team;
  return top.score >= 100;
}
function play(seed, mode, value, tag) {
  const run = T.newRun(seed, T.REGION_LIST[seed % 9], { mode });
  for (let step = 0; step < 200 && !['won', 'lost'].includes(run.status); step++) {
    if (run.status === 'draft') T.draftPick(run, [...run.draft.pool].sort((a, b) => value(run, b) - value(run, a))[0]);
    else if (run.status === 'evolve') { const o = run.pending[0].options; T.chooseEvolution(run, [...o].sort((a, b) => value(run, b) - value(run, a))[0]); }
    else {
      if (tag && run.start === undefined) run.start = run.team.filter((m) => T.tagsOf(m.dex).includes(tag)).length;
      if (!order(run) && T.revive(run)) order(run); T.battle(run);
    }
  }
  return run;
}
const only = (tag) => (run, i) => (T.tagsOf(i).includes(tag) ? 1000 : 0) + final(i);
const duo = (id) => (run, i) => (T.duosOf(i).includes(id) && !run.team.some((m) => m.dex === i && i !== 290) ? 1000 : 0) + final(i);
const weak = (run, i) => (T.tagsOf(i).length ? 1000 : 0) + final(i);
const mix = (run, i) => final(i) + (run.mode === 'synergy' ? 60 * T.tagsOf(i).filter((t) => run.team.some((m) => T.tagsOf(m.dex).includes(t))).length : 0) + (T.duosOf(i).length ? 60 : 0);
const rows = [['strongest', 'synergy', (r, i) => final(i)], ['mix', 'synergy', mix], ['all weak, no boosts', 'classic', weak], ['all weak', 'synergy', weak],
  ...Object.keys(T.TAGS).map((t) => [t, 'synergy', only(t)]), ...Object.keys(T.DUOS).map((d) => [d, 'synergy', duo(d)])];
const pick = process.argv[3];
for (const [name, mode, value] of rows.filter((r) => !pick || pick.split(',').includes(r[0]))) {
  const runs = Array.from({ length: N }, (_, k) => play(k, mode, value, T.TAGS[name] && name)), b = runs.map((r) => r.badges).sort((x, y) => x - y);
  const got = T.TAGS[name] ? runs.filter((r) => r.team.filter((m) => T.tagsOf(m.dex).includes(name)).length >= 3) : T.DUOS[name] ? runs.filter((r) => T.DUOS[name].ids.every((i) => r.team.some((m) => m.dex === i))) : [];
  const avg = (l) => (l.length ? (l.reduce((s, r) => s + r.badges, 0) / l.length).toFixed(1) : '-');
  console.log(name.padEnd(20), 'average', avg(runs), ' median', b[N >> 1], ' 13-0', Math.round((100 * runs.filter((r) => r.status === 'won').length) / N) + '%', T.TAGS[name] ? ` 3+ after the first picks: ${Math.round((100 * runs.filter((r) => r.start >= 3).length) / N)}%, 2+: ${Math.round((100 * runs.filter((r) => r.start >= 2).length) / N)}%` : '', got.length ? ` with it complete (${got.length}): ${avg(got)}` : '');
}
