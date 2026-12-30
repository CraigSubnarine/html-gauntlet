// Plays the real page at phone size: node tools/playtest.js  (screenshots in playtest-output/)
const path = require('path'), fs = require('fs'), assert = require('assert');
let pw; try { pw = require('playwright'); } catch { pw = require('playwright-core'); }
const { serve } = require('./server');

(async () => {
  const root = path.join(__dirname, '..'), out = path.join(root, 'playtest-output');
  fs.mkdirSync(out, { recursive: true });
  const site = await serve(root);
  const browser = await pw.chromium.launch();
  const page = await browser.newPage({ viewport: { width: 375, height: 700 }, hasTouch: true, isMobile: true });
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
  await page.waitForTimeout(2000); await wide('draft'); await shot('3-draft');
  for (let k = 0; k < 3; k++) await tap('pick');
  await page.waitForTimeout(1500); await wide('ready'); await shot('4-ready');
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

  assert.deepStrictEqual(errors, []);
  console.log('OK. Missing files:', missing);
  await browser.close(); site.close();
})().catch((e) => { console.error(e); process.exit(1); });
