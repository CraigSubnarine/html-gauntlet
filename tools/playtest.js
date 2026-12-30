// Plays the real page at phone size: node tools/playtest.js  (screenshots in playtest-output/)
const path = require('path'), fs = require('fs'), assert = require('assert');
let pw; try { pw = require('playwright'); } catch { pw = require('playwright-core'); }
const { serve } = require('./server');

(async () => {
  const root = path.join(__dirname, '..'), out = path.join(root, 'playtest-output');
  fs.mkdirSync(out, { recursive: true });
  const site = await serve(root);
  const browser = await pw.chromium.launch();
  const page = await browser.newPage({ viewport: { width: 360, height: 700 }, hasTouch: true, isMobile: true });
  const errors = [], missing = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (r) => r.status() >= 400 && missing.push(r.url()));
  const shot = (n) => page.screenshot({ path: path.join(out, n + '.png') });
  const wide = async (n) => assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'sideways scroll on ' + n);
  const tap = (act) => page.locator(`[data-act="${act}"]`).first().click();

  await page.goto(site.url + '/index.html');
  await page.waitForSelector('[data-act=regions]'); await shot('1-menu');
  await tap('regions'); await page.waitForTimeout(2500); await wide('regions'); await shot('2-regions');
  await page.locator('[data-arg=kanto]').click();
  // Main buttons must be on screen without scrolling (they were hidden under a phone's bar).
  const inView = async (sel) => assert(await page.locator(sel).first().evaluate((e) => e.getBoundingClientRect().bottom <= innerHeight + 1), 'off screen: ' + sel);
  await inView('[data-act=reroll]');
  await page.waitForTimeout(2000); await wide('draft'); await shot('3-draft');
  for (let k = 0; k < 3; k++) await tap('pick');
  await page.waitForTimeout(1500); await wide('ready'); await shot('4-ready'); await inView('[data-act=fight]');
  await tap('fight');
  await page.waitForTimeout(600); await shot('5-intro');
  await page.waitForTimeout(2600); await shot('6-battle');
  for (let k = 0; k < 12; k++) { await page.waitForTimeout(350); await shot(`7-battle-${k}`); }
  await tap('pause'); await shot('8-pause'); await tap('close');
  await tap('skipShow');
  // Play the rest of the run, skipping the shows.
  for (let step = 0; step < 150; step++) {
    await page.waitForTimeout(80);
    if (await page.locator('[data-act=start]').count()) break;
    const act = await page.evaluate(() => {
      if (show) return 'skipShow';
      for (const a of ['pick', 'evolve', 'revive', 'fight', 'giveUp']) if (document.querySelector(`#screen [data-act=${a}]:not([disabled])`)) return a;
    });
    if (act === 'revive' && !(await page.evaluate(() => run.team.every((m) => m.fainted)))) await tap('fight');
    else if (act) await page.evaluate((a) => document.querySelector(`[data-act=${a}]`)?.click(), act);
  }
  await page.waitForTimeout(1000); await wide('over'); await shot('9-over');

  // Every animation path: an evolution scene and a later, bigger battle at double speed.
  await page.evaluate(() => { run = newRun(7, 'kanto'); for (let k = 0; k < 3; k++) draftPick(run, run.draft.pool[0]); settings.speed = 2; readyScreen(); });
  await page.evaluate(() => { view('<div id="stage"></div>'); playEvolution(document.getElementById('stage'), 4, 5); });
  await page.waitForTimeout(500); await shot('10-evolving');
  await page.waitForTimeout(2000); await shot('11-evolved');
  await page.evaluate(() => { run.team.forEach((m) => (m.dex = 150)); run.badges = 2; readyScreen(); });
  await tap('fight');
  await page.waitForFunction(() => !show, null, { timeout: 90000 });
  await shot('12-after-battle');
  await page.evaluate(() => { run = newRun(3, 'kanto'); for (let k = 0; k < 3; k++) draftPick(run, run.draft.pool[0]); run.team.forEach((m) => (m.dex = 150)); settings.speed = 1; readyScreen(); });
  await tap('fight');
  await page.locator('.badge').waitFor({ timeout: 90000 }); await page.waitForTimeout(700); await shot('13-badge');

  // A short phone with a full team: nothing may need the page to scroll, and the main button must be on screen.
  await page.setViewportSize({ width: 360, height: 640 });
  for (const [name, setup, button] of [
    ['14-draft-full', 'run.badges = 4; run.draft = rollRoute(run, 5); run.status = "draft"', 'reroll'],
    ['15-ready-full', 'run.status = "ready"; run.team[1].fainted = true', 'fight'],
    ['16-over-full', 'run.status = "lost"; run.badges = 11', 'again'],
    ['17-menu', 'run = null', 'regions'],
  ]) {
    await page.evaluate((s) => { if (!run) return; run.team = [25, 6, 9, 3, 130, 143].map((dex, i) => ({ slot: i, dex, level: 26, hp: 100, fainted: false })); eval(s); route(); }, setup);
    await page.waitForTimeout(1500); await shot(name);
    assert(await page.evaluate(() => screen.scrollHeight <= screen.clientHeight + 1), name + ' scrolls');
    await inView(`[data-act=${button}]`);
  }
  // Every choice list of ordinary size shows in full on that short phone; a huge one scrolls by itself.
  await page.evaluate(() => { run = newRun(5, 'sinnoh'); run.draft.pool = Object.keys(DATA.dex).slice(0, 16).map(Number); route(); });
  await page.waitForTimeout(1500); await shot('17b-draft-16'); await inView('[data-act=reroll]');
  await page.evaluate(() => regions()); await page.waitForTimeout(800); await shot('17c-regions-short');
  assert(await page.evaluate(() => screen.scrollHeight <= screen.clientHeight + 1), 'regions scroll');
  // Champion Badge pieces after an Elite Four win.
  await page.evaluate(() => { run = newRun(3, 'kanto'); for (let k = 0; k < 3; k++) draftPick(run, run.draft.pool[0]); run.team.forEach((m) => Object.assign(m, { dex: 150, hp: 1e12 })); run.badges = 10; run.status = 'ready'; settings.speed = 2; route(); });
  await tap('fight');
  await page.locator('.badge.jigsaw').waitFor({ timeout: 90000 }); await page.waitForTimeout(1200); await shot('17d-piece');
  await page.waitForFunction(() => !show, null, { timeout: 90000 });
  await page.evaluate(() => { settings.speed = 1; settings.lift = 0; menu(); });
  await tap('settings'); await shot('17e-settings'); await tap('lift'); await tap('close');
  assert(await page.evaluate(() => screen.getBoundingClientRect().height === innerHeight - 40), 'raise setting');
  await page.evaluate(() => { settings.lift = 0; applyLift(); });

  // ---- guest online screens, against the real backend ----
  await page.evaluate(() => menu());
  for (const [act, n, ready] of [['board', '18-board-guest', 'text=Nobody yet'], ['koth', '19-koth-guest', 'text=Nobody holds'], ['versus', '20-vs-guest', 'text=Sign in to play']]) {
    await tap(act);
    await page.locator(`#screen >> ${ready}`).waitFor({ timeout: 15000 }).catch(() => {});
    await shot(n); await wide(n);
    await page.evaluate(() => menu());
  }

  // ---- signed in, with a stand-in for the server ----
  await page.evaluate(() => {
    const tables = { profiles: [{ id: 'me', display_name: 'Tester' }, { id: 'pal', display_name: 'Rival_One' }], gauntlet_matches: [], gauntlet_sides: [], gauntlet_orders: [], gauntlet_kings: [], scores: [] };
    let n = 0;
    const from = (table) => {
      const filters = [];
      let change = null, single = false;
      const q = {
        select: () => q, order: () => q, limit: () => q,
        eq: (k, v) => (filters.push((r) => r[k] === v), q),
        in: (k, v) => (filters.push((r) => v.includes(r[k])), q),
        ilike: (k, v) => (filters.push((r) => r[k].toLowerCase() === v.replace(/\\/g, '').toLowerCase()), q),
        maybeSingle: () => ((single = true), q),
        insert: (row) => (tables[table].push({ id: 'id' + ++n, challenger: 'me', user_id: 'me', status: 'pending', created_at: new Date().toISOString(), ...row }), q),
        upsert: (row) => { const old = tables[table].find((r) => r.match_id === row.match_id && r.user_id === row.user_id); if (old) Object.assign(old, row, { updated_at: new Date().toISOString() }); else tables[table].push({ ...row, updated_at: new Date().toISOString() }); return q; },
        update: (patch) => ((change = patch), q),
        then: (ok, bad) => { const rows = tables[table].filter((r) => filters.every((f) => f(r))); if (change) rows.forEach((r) => Object.assign(r, change)); return Promise.resolve({ data: single ? rows[0] || null : JSON.parse(JSON.stringify(rows)), error: null }).then(ok, bad); },
      };
      return q;
    };
    const rpc = async (name, a) => {
      if (name === 'gauntlet_claim_throne') tables.gauntlet_kings.push({ region: a.p_region, week: weekKey(), user_id: 'me', team: a.p_team, defenses: 0, since: 'a' });
      return { data: true, error: null };
    };
    db = { from, rpc };
    window.fake = tables;
    Object.assign(account, { user: { id: 'me' }, name: 'Tester', post: async (score, mode, seed) => (tables.scores.push({ game: 'html-gauntlet', user_id: 'me', score, mode, seed }), true), standing: async () => ({ rank: 1, of: 4 }), sync: async (d) => d });
    run = null;
    for (const k of Object.keys(runs)) delete runs[k];
    menu();
  });
  const fits = async (n, button) => {
    await page.waitForTimeout(700); await shot(n); await wide(n);
    assert(await page.evaluate(() => screen.scrollHeight <= screen.clientHeight + 1), n + ' scrolls');
    if (button) await inView(button);
  };
  const skipAll = async () => { for (let k = 0; k < 40; k++) { if (!(await page.evaluate(() => page === 'fight'))) return; await page.evaluate(() => { if (show) show.skip = true; }); await page.waitForTimeout(150); } };
  await fits('21-menu-signed', '[data-suggest]');
  await tap('profile'); await shot('22-name'); await tap('close');

  // The Very Best: a full team at the end of round 1, then the trophy screen and into round 2.
  await tap('tvb');
  await fits('23-tvb-draft', '[data-act=reroll]');
  await page.evaluate(() => {
    for (let k = 0; k < 3; k++) draftPick(run, run.draft.pool[0]);
    run.team = [150, 384, 249, 483, 6, 643].map((dex, i) => ({ slot: i, dex, level: 19, hp: 1e12, fainted: false }));
    run.badges = 12; route();
  });
  await fits('24-tvb-ready', '[data-act=fight]');
  await tap('fight'); await page.waitForTimeout(500); await skipAll();
  for (let k = 0; k < 8 && (await page.evaluate(() => run.status !== 'break')); k++) { await page.evaluate(() => run.status === 'evolve' && ACT.evolve(run.pending[0].options[0])); await page.waitForTimeout(600); await skipAll(); }
  await page.evaluate(() => { run.break.trophies = ['item_bag', 'big_bag', 'lucky_charm']; run.break.items = ['mega:6', 'life_orb', 'leftovers']; run.break.pool[0] = { dex: 6, from: 'team' }; route(); });
  await fits('25-break', '[data-act=nextRound]');
  await page.locator('[data-act=trophy]').first().click();
  await page.locator('[data-act=item]').first().click();
  await page.locator('[data-act=target]').first().click();
  await fits('26-break-picked', '[data-act=nextRound]');
  await tap('nextRound');
  assert(await page.evaluate(() => run.round === 2 && run.team[0].mega && run.status === 'ready'));
  await fits('27-round2', '[data-act=fight]');
  await page.evaluate(() => { run.status = 'draft'; run.team.length = 5; run.draft = rollDraft(run, 5); route(); });
  await tap('legendary'); await fits('28-legendary', '[data-act=skip]');

  // A clear takes the throne, gets posted and shows the rank.
  await page.evaluate(() => { run = newRun(3, 'kanto'); for (let k = 0; k < 3; k++) draftPick(run, run.draft.pool[0]); run.team.forEach((m) => Object.assign(m, { dex: 150, hp: 1e12 })); run.badges = 12; run.status = 'ready'; route(); });
  await tap('fight'); await page.waitForTimeout(500); await skipAll();
  for (let k = 0; k < 8 && (await page.evaluate(() => run.status !== 'won')); k++) { await page.waitForTimeout(600); await skipAll(); }
  await page.locator('#rank >> text=#1 of 4').waitFor();
  await fits('29-champion', '[data-act=again]');
  await page.evaluate(() => { fake.gauntlet_kings[0].user_id = 'pal'; menu(); });
  await tap('koth'); await page.locator('[data-act=kothOrder]').waitFor(); await fits('30-koth', '[data-act=kothOrder]');
  await tap('kothOrder'); await fits('31-koth-order', '[data-act=lockIn]');
  await tap('lockIn'); await page.waitForTimeout(1500); await shot('32-koth-fight'); await skipAll();
  await page.locator('[data-act=menu]').waitFor();
  assert(await page.evaluate(() => runs.classic.kothUsed), 'clear not used up');
  await page.evaluate(() => menu());
  await tap('board'); await page.locator('.entry').first().waitFor(); await fits('33-board', '[data-act=menu]');

  // VS: challenge, play my side to 13-0, their side arrives, showdown.
  await page.evaluate(() => menu());
  await tap('versus'); await page.locator('#foe').fill('rival_one'); await page.selectOption('#vsRegion', 'kanto'); await tap('challenge');
  await page.locator('[data-act=answer]').waitFor(); await fits('34-vs-list', '[data-act=menu]');
  await page.evaluate(() => { fake.gauntlet_matches[0].status = 'accepted'; versus(); });
  await page.locator('[data-act=match]').click(); await page.locator('[data-act=vsRun]').waitFor(); await fits('35-match', '[data-act=vsRun]');
  await tap('vsRun');
  await page.evaluate(() => {
    for (let k = 0; k < 40 && run.status !== 'won'; k++) {
      if (run.status === 'draft') draftPick(run, run.draft.pool[0]);
      else if (run.status === 'evolve') chooseEvolution(run, run.pending[0].options[0]);
      else { run.team.forEach((m) => Object.assign(m, { dex: 150, hp: 1e12, fainted: false })); battle(run); }
    }
    run.team.forEach((m) => (m.hp = 100));
    save();
    fake.gauntlet_sides.push({ match_id: run.match, user_id: 'pal', run: JSON.parse(JSON.stringify(run)), updated_at: new Date().toISOString() });
    route();
  });
  await fits('36-vs-over', '[data-act=match]');
  await tap('match'); await page.locator('[data-act=vsOrder]').waitFor(); await fits('37-showdown', '[data-act=vsOrder]');
  await tap('vsOrder'); await fits('38-order', '[data-act=lockIn]');
  await page.evaluate(() => fake.gauntlet_orders.push({ match_id: matchId, user_id: 'pal', team: fake.gauntlet_sides.find((s) => s.user_id === 'pal').run.team }));
  await tap('lockIn'); await page.locator('[data-act=replay]').nth(3).waitFor(); await fits('39-result', '[data-act=versus]');
  await page.locator('[data-act=replay]').first().click(); await page.waitForTimeout(3000); await shot('40-replay'); await skipAll();
  await page.locator('[data-act=replay]').first().waitFor();

  assert.deepStrictEqual(errors, []);
  console.log('OK. Missing files:', missing);
  await browser.close(); site.close();
})().catch((e) => { console.error(e); process.exit(1); });
