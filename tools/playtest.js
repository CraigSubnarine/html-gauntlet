// Plays the real page at phone size: node tools/playtest.js [part ...]
// The parts don't depend on each other and run side by side. Screenshots go in playtest-output/.
const path = require('path'), fs = require('fs'), assert = require('assert');
let pw; try { pw = require('playwright'); } catch { pw = require('playwright-core'); }
const { serve } = require('./server');

(async () => {
  const root = path.join(__dirname, '..'), out = path.join(root, 'playtest-output');
  fs.mkdirSync(out, { recursive: true });
  const site = await serve(root);
  const browser = await pw.chromium.launch();
  const missing = [];
  const part = async (name, play) => {
    const page = await browser.newPage({ viewport: { width: 360, height: 700 }, hasTouch: true, isMobile: true });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('response', (r) => r.status() >= 400 && missing.push(r.url()));
    const shot = (n) => page.screenshot({ path: path.join(out, n + '.png') });
    page.setDefaultTimeout(15000);
    const wide = async (n) => {
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'sideways scroll on ' + n);
      // Every button must be big enough for a thumb.
      assert.deepStrictEqual(await page.evaluate(() => [...document.querySelectorAll('button, a.btn, select, input')].filter((b) => b.offsetWidth && (b.offsetHeight < 44 || b.offsetWidth < 44)).map((b) => b.outerHTML.slice(0, 90) + b.offsetWidth + 'x' + b.offsetHeight)), [], 'small buttons on ' + n);
    };
    const tap = (act) => page.locator(`[data-act="${act}"]`).first().click();

    // Main buttons must be on screen without scrolling (they were hidden under a phone's bar).
    const inView = async (sel) => assert(await page.locator(sel).first().evaluate((e) => e.getBoundingClientRect().bottom <= innerHeight + 1), 'off screen: ' + sel);
    const touch = await page.context().newCDPSession(page);
    const middle = (sel, n) => page.locator(sel).nth(n).evaluate((e) => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    const dragTouch = async (from, to, shoot) => {
      const a = await middle('.mon.drag', from), b = await middle('.mon.drag', to);
      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [a] });
      for (let k = 1; k <= 8; k++) await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: a.x + ((b.x - a.x) * k) / 8, y: a.y + ((b.y - a.y) * k) / 8 }] });
      if (shoot) await shot(shoot);
      await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await page.waitForTimeout(200);
    };
    const fits = async (n, button) => {
      await page.waitForTimeout(700); await shot(n); await wide(n);
      assert(await page.evaluate(() => screen.scrollHeight <= screen.clientHeight + 1), n + ' scrolls');
      if (button) await inView(button);
    };
    const skipAll = async () => { for (let k = 0; k < 40; k++) { if (!(await page.evaluate(() => page === 'fight'))) return; await page.evaluate(() => { if (show) show.skip = true; }); await page.waitForTimeout(150); } };
    await page.goto(site.url + '/index.html');
    await play({ page, shot, wide, tap, inView, dragTouch, fits, skipAll });
    assert.deepStrictEqual(errors, []);
    await page.close();
    console.log('ok', name);
  };
  const parts = {
    run: async ({ page, shot, wide, tap, inView, dragTouch, fits, skipAll }) => {
      await page.waitForSelector('[data-act=modes]'); await shot('1-menu'); await wide('menu');
      const roomNow = () => page.evaluate(() => document.querySelector('.backdrop').lastChild.src);
      const firstRoom = await roomNow();
      await page.waitForTimeout(8000); await shot('1a-menu-next');
      assert.notStrictEqual(await roomNow(), firstRoom, 'the menu scenery never changes');
      assert(await page.evaluate(() => new Set(ROOMS.map((_, i) => ((room = i), roomArt()))).size === 20), 'a room is missing');
      await tap('modes'); await page.waitForTimeout(1000); await wide('modes'); await shot('1b-modes');
      await tap('regions'); await page.waitForTimeout(2500); await wide('regions'); await shot('2-regions');
      await page.locator('[data-arg=kanto]').click();
      await inView('[data-act=reroll]');
      await page.waitForTimeout(2000); await wide('draft'); await shot('3-draft');
      await page.locator('[data-act=offer]').first().click(); await page.waitForTimeout(500); await wide('details'); await shot('3b-details');
      await page.goBack(); // the phone's Back button closes the details and stays in the game
      assert(await page.evaluate(() => overlay.hidden && run.team.length === 0 && page === ''), 'back left the draft');
      for (let k = 0; k < 3; k++) { await page.locator('[data-act=offer]').first().click(); await tap('pick'); }
      await page.waitForTimeout(1500); await wide('ready'); await shot('4-ready'); await inView('[data-act=fight]');
      // Real touches: drag the first Pokémon onto the third and they swap; a tap opens details instead.
      const order = () => page.evaluate(() => run.team.map((m) => m.slot).join());
      await dragTouch(0, 2, '4b-drag');
      assert.strictEqual(await order(), '2,1,0', 'drag did not swap');
      assert(await page.evaluate(() => overlay.hidden && JSON.parse(localStorage['gauntlet-v1']).runs.classic.team[0].slot === 2), 'drag not saved');
      assert(await page.locator('.bar small').innerText().then((t) => /Next: Brock/.test(t) && /rock/i.test(t)), 'next leader');
      await page.locator('.badges').tap(); await page.waitForTimeout(900); await wide('road'); await shot('4f-road'); await inView('.sheet .go');
      assert.strictEqual(await page.locator('.road .entry').count(), 13); await tap('close');
      await page.locator('.chartbtn').tap(); await page.waitForTimeout(400); await wide('type chart'); await shot('4d-types');
      assert(await page.evaluate(() => chartType === 'rock' && document.querySelectorAll('.chart td').length === 324), 'chart opens on the leader type');
      await page.locator('.pick [data-arg=fairy]').tap(); await page.waitForTimeout(200);
      assert(await page.locator('.tinfo').innerText().then((t) => /steel/i.test(t) && /dragon/i.test(t)), 'fairy details');
      await page.locator('.box').evaluate((e) => (e.scrollTop = 9999)); await shot('4e-types-grid'); await inView('.foot button'); await tap('close');
      await page.locator('.mon.drag').nth(2).tap(); await page.waitForTimeout(300); await shot('4c-team-details'); await tap('lead');
      assert.strictEqual(await order(), '0,2,1', 'move to front');
      await tap('fight');
      await page.waitForTimeout(600); await shot('5-intro');
      await page.waitForTimeout(2600); await shot('6-battle');
      for (let k = 0; k < 12; k++) { await page.waitForTimeout(350); await shot(`7-battle-${k}`); }
      await tap('pause'); await shot('8-pause'); await page.locator('#overlay [data-act=types]').click(); await page.locator('.pick [data-arg=water]').click();
      assert(await page.evaluate(() => show.paused), 'the chart let the battle run on'); await page.locator('.foot button').click(); await page.locator('text=Paused').waitFor(); await tap('close');
      await tap('skipShow');
      // Play the rest of the run, skipping the shows.
      for (let step = 0; step < 150; step++) {
        await page.waitForTimeout(80);
        if (await page.evaluate(() => over())) break;
        const act = await page.evaluate(() => {
          if (show) return 'skipShow';
          for (const a of ['offer', 'revive', 'fight', 'giveUp']) if (document.querySelector(`#screen [data-act=${a}]:not([disabled])`)) return a;
        });
        if (act === 'revive' && !(await page.evaluate(() => run.team.every((m) => m.fainted)))) await tap('fight');
        else if (act === 'offer') { await page.locator('#screen [data-act=offer]').first().click(); await page.locator('.sheet .go').click(); }
        else if (act) await page.evaluate((a) => document.querySelector(`[data-act=${a}]`)?.click(), act);
      }
      await page.waitForTimeout(1000); await wide('over'); await shot('9-over');
    },
    evolution: async ({ page, shot, wide, tap, inView, dragTouch, fits, skipAll }) => {
      // Every animation path: an evolution scene and a later, bigger battle at double speed.
      await page.evaluate(() => { run = newRun(7, 'kanto'); for (let k = 0; k < 3; k++) draftPick(run, run.draft.pool[0]); settings.speed = 2; readyScreen(); });
      await page.evaluate(() => { view('<div id="stage"></div>'); playEvolution(document.getElementById('stage'), 4, 5); });
      await page.waitForTimeout(500); await shot('10-evolving');
      await page.waitForTimeout(2000); await shot('11-evolved');
      await page.evaluate(() => { run.team.forEach((m) => (m.dex = 150)); run.badges = 2; readyScreen(); });
      await tap('fight');
      await page.waitForFunction(() => !show, null, { timeout: 90000 });
      await shot('12-after-battle');
    },
    badge: async ({ page, shot, wide, tap, inView, dragTouch, fits, skipAll }) => {
      await page.evaluate(() => { run = newRun(3, 'kanto'); for (let k = 0; k < 3; k++) draftPick(run, run.draft.pool[0]); run.team.forEach((m) => (m.dex = 150)); settings.speed = 1; readyScreen(); });
      await tap('fight');
      await page.locator('.badge').waitFor({ timeout: 90000 }); await page.waitForTimeout(700); await shot('13-badge');
    },
    short: async ({ page, shot, wide, tap, inView, dragTouch, fits, skipAll }) => {
      // A short phone with a full team: nothing may need the page to scroll, and the main button must be on screen.
      await page.setViewportSize({ width: 360, height: 640 });
      await page.evaluate(() => { run = newRun(1, 'kanto'); });
      for (const [name, setup, button] of [
        ['14-draft-full', 'run.badges = 4; run.draft = rollRoute(run, 5); run.status = "draft"', 'reroll'],
        ['15-ready-full', 'run.status = "ready"; run.team[1].fainted = true', 'fight'],
        ['16-over-full', 'run.status = "lost"; run.badges = 11', 'again'],
        ['16b-menu-continue', 'run.status = "ready"; best.badges = 9; best.tvb = 14; route = menu', 'resume'],
        ['17-menu', 'run = null', 'modes'],
      ]) {
        await page.evaluate((s) => { window.routed ||= route; route = routed; if (!run) return; run.team = [25, 6, 9, 3, 130, 143].map((dex, i) => ({ slot: i, dex, level: 26, hp: 100, fainted: false })); eval(s); route(); }, setup);
        await page.waitForTimeout(1500); await shot(name); await wide(name);
        assert.deepStrictEqual(await page.evaluate(() => [...document.querySelectorAll('.mon')].filter((m) => m.querySelector('.types').lastChild.getBoundingClientRect().right > m.getBoundingClientRect().right).map((m) => m.innerText)), [], 'types spill out on ' + name);
        assert(await page.evaluate(() => screen.scrollHeight <= screen.clientHeight + 1), name + ' scrolls');
        await inView(`[data-act=${button}]`);
      }
      // Every choice list of ordinary size shows in full on that short phone; a huge one scrolls by itself.
      await page.evaluate(() => { run = newRun(5, 'sinnoh'); run.badges = 3; run.draft.pool = Object.keys(DATA.dex).slice(0, 16).map(Number); route(); });
      await page.waitForTimeout(1500); await shot('17b-draft-16'); await inView('[data-act=reroll]');
      await page.setViewportSize({ width: 360, height: 740 }); await shot('17b1-draft-16-usual');
      assert(await page.locator('.fill').evaluate((e) => e.scrollHeight - e.clientHeight) <= 1, '16 offers do not all fit: ' + await page.locator('.fill').evaluate((e) => e.scrollHeight - e.clientHeight));
      await page.evaluate(() => { run = newRun(4, 'alola'); run.badges = 6; run.pending = [{ slot: 0, from: 133, options: evolutionsOf(133) }]; run.team = [{ slot: 0, dex: 133, level: 30, hp: 100 }]; run.status = 'evolve'; route(); }); await page.waitForTimeout(1000); await shot('17b5-evolve-choice');
      assert.strictEqual(await page.locator('.badges img').count(), 6, 'badges won');
      await page.evaluate(() => details({ dex: 133 })); await page.waitForTimeout(800); await shot('17b2-eevee'); await page.evaluate(() => { close(); run = newRun(5, 'sinnoh'); route(); });
      await page.setViewportSize({ width: 740, height: 360 }); await shot('17b3-sideways'); await inView('[data-act=reroll]'); await page.setViewportSize({ width: 360, height: 640 });
      await page.evaluate(() => { run = null; modes(); }); await page.waitForTimeout(500); await shot('17b4-modes-short'); await wide('modes'); await inView('[data-act=rules]');
      await page.evaluate(() => regions()); await page.waitForTimeout(800); await shot('17c-regions-short');
      assert(await page.evaluate(() => screen.scrollHeight <= screen.clientHeight + 1), 'regions scroll');
    },
    pieces: async ({ page, shot, wide, tap, inView, dragTouch, fits, skipAll }) => {
      // Champion Badge pieces after an Elite Four win.
      await page.evaluate(() => { run = newRun(3, 'kanto'); for (let k = 0; k < 3; k++) draftPick(run, run.draft.pool[0]); run.team.forEach((m) => Object.assign(m, { dex: 150, hp: 1e12 })); run.badges = 10; run.status = 'ready'; settings.speed = 2; route(); });
      await tap('fight');
      await page.locator('.badge.jigsaw').waitFor({ timeout: 90000 }); await page.waitForTimeout(1200); await shot('17d-piece');
      await page.waitForFunction(() => !show, null, { timeout: 90000 });
      await page.evaluate(() => { settings.speed = 1; settings.lift = 0; menu(); });
      await tap('settings'); await shot('17e-settings'); await tap('lift'); await tap('close');
      assert(await page.evaluate(() => screen.getBoundingClientRect().height === innerHeight - 40), 'raise setting');
      await page.evaluate(() => { settings.lift = 0; applyLift(); });
    },
    synergy: async ({ page, shot, wide, tap, inView, fits }) => {
      await page.setViewportSize({ width: 360, height: 640 });
      await tap('modes'); await fits('50-modes', '[data-act=rules]');
      await tap('synergy'); await fits('51-syn-regions', '[data-act=modes]');
      await page.locator('[data-arg=hoenn]').click(); await fits('52-syn-draft', '[data-act=reroll]');
      assert.strictEqual(await page.evaluate(() => run.mode), 'synergy');
      await page.evaluate(() => { run.team = [290, 263].map((dex, i) => ({ slot: i, dex, level: 10, hp: 100, fainted: false })); run.nextSlot = 2; run.draft = rollDraft(run, 2); route(); });
      await fits('53-syn-draft-2'); await page.locator('.synrow').tap(); await page.waitForTimeout(700); await wide('boosts'); await shot('54-boosts'); await tap('close');
      await page.locator('[data-arg="pick:290"]').click(); await page.waitForTimeout(700); assert.strictEqual(await page.locator('.sheet .boost').count(), 1, 'duo in the details'); await shot('55-syn-details'); await page.locator('.sheet .go').click();
      // A full team with everything on, against a Bug leader with Swarm.
      await page.evaluate(() => { run.team = [291, 292, 311, 312, 264, 185].map((dex, i) => ({ slot: i, dex, level: 26, hp: 100, fainted: false })); run.badges = 1; run.region = 'johto'; run.draft = null; run.status = 'ready'; route(); });
      await fits('56-syn-ready', '[data-act=fight]');
      assert.strictEqual(await page.locator('.foetag').count(), 1, 'Bugsy has no Swarm');
      // scrollWidth misses what centring pushes off the left, so measure the chips.
      const chipsFit = () => page.locator('.synrow').evaluate((e) => { const r = e.getBoundingClientRect(); return [...e.children].every((c) => { const b = c.getBoundingClientRect(); return b.left >= r.left - 1 && b.right <= r.right + 1; }); });
      assert(await chipsFit(), 'boost row cut off');
      assert(await page.evaluate(() => { const el = document.querySelector('.synrow'), keep = el.outerHTML; el.className = 'synrow tight'; el.innerHTML = '<span class="on">💞 2/2</span>' + Object.values(TAGS).map((t) => `<span class="on">${t.icon} 3/3</span>`).join('') + '<span>💞 1/2</span>'; const r = el.getBoundingClientRect(), ok = [...el.children].every((c) => { const b = c.getBoundingClientRect(); return b.left >= r.left - 1 && b.right <= r.right + 1; }); el.outerHTML = keep; return ok; }), 'fullest boost row cut off');
      // Level 100 is the longest line; it has to stay inside its tile.
      const spill = await page.evaluate(() => [...document.querySelectorAll('.mon')].map((e) => { const s = e.querySelector('small'), keep = s.innerHTML; s.innerHTML = keep.replace(/Lv\d+/, 'Lv100'); const r = document.createRange(); r.selectNodeContents(s); const over = r.getBoundingClientRect().right - e.getBoundingClientRect().right; s.innerHTML = keep; return Math.round(over); }));
      assert(spill.every((x) => x <= 0), 'tag icons spill: ' + spill);
      await page.locator('.mon').nth(5).tap(); await page.waitForTimeout(600); await shot('56b-syn-mon'); await tap('close');
      await page.setViewportSize({ width: 360, height: 740 });
      await tap('fight'); await page.waitForTimeout(900); await shot('57-syn-intro'); await page.evaluate(() => (show.skip = true)); await page.waitForTimeout(500);
      // Every new battle effect, played out.
      await page.evaluate(() => {
        settings.speed = 2;
        const mon = (dex, level = 40) => ({ dex, level, hp: 100, fainted: false }), mine = [mon(202), mon(185), mon(20, 5), mon(162)], theirs = [mon(16, 45), mon(143, 60)], s = synergies(mine);
        const f = simulate(mine.map((m, i) => ({ ...m, syn: s.boosts[i] })), theirs, rngFor('show'));
        window.kinds = new Set(f.events.map((e) => e.t));
        playFight('Test', { index: 1, leader: { name: 'Bugsy', title: 'Leader', type: 'bug', slug: 'bugsy' }, badge: null, pvp: true, mine, theirs, won: f.won, events: f.events, syn: { mine: s, theirs: { id: 'swarm' } } });
      });
      assert(await page.evaluate(() => kinds.has('counter') && kinds.has('syn')), 'effects not in the test fight');
      await page.locator('.msg', { hasText: 'sends damage back' }).waitFor({ timeout: 30000 }); await shot('58-counter');
      await page.locator('.msg', { hasText: 'is stronger' }).waitFor({ timeout: 45000 }); await shot('59-pickup');
      await page.waitForFunction(() => !show, null, { timeout: 60000 });
      // The end of a run stays off the normal record and the boards.
      await page.evaluate(() => { const was = best.badges; run.status = 'lost'; run.badges = 12; record(); save(); window.kept = best.badges === was && best.syn === 12 && !run.week && runs.synergy === run; route(); });
      assert(await page.evaluate(() => kept), 'Synergy leaked into the normal record'); await fits('60-syn-over', '[data-act=again]');
    },
    online: async ({ page, shot, wide, tap, inView, dragTouch, fits, skipAll }) => {
      // ---- guest online screens, against the real backend ----
      await page.evaluate(() => menu());
      for (const [act, n, ready] of [['board', '18-board-guest', 'text=Nobody yet'], ['koth', '19-koth-guest', 'text=Nobody holds'], ['versus', '20-vs-guest', 'text=Sign in to play']]) {
        await tap(act === 'versus' ? 'modes' : 'board');
        if (act === 'board') await page.evaluate(() => menu());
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
      await fits('21-menu-signed', '[data-suggest]'); await inView('[href="https://cs-tcg.com/"]');
      assert(await page.evaluate(() => { const c = [...document.querySelectorAll('.quiet > *')].map((e) => e.getBoundingClientRect()); const lines = [...document.querySelectorAll('.quiet > a')].map((e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect().height; }); return c.every((r) => r.left >= 0 && r.right <= innerWidth) && lines.every((h) => h < 30) && (() => { const b = document.querySelector('.quiet b'), keep = b.textContent; b.textContent = 'Player-4821'; const ok = b.scrollWidth <= b.clientWidth; b.textContent = keep; return ok; })(); }), 'menu links wrap, spill or squeeze the name');
      await tap('profile'); await shot('22-name'); await tap('close');

      // The Very Best: a full team at the end of round 1, then the trophy screen and into round 2.
      await tap('modes'); await tap('tvb');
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
      await fits('29-champion', '[data-act=again]'); await inView('[data-act=menu]');
      await tap('koth'); await page.locator('text=This throne is yours').waitFor(); await tap('resume'); await page.locator('[data-act=again]').waitFor();
      await page.evaluate(() => { fake.gauntlet_kings[0].user_id = 'pal'; menu(); });
      await tap('board'); await tap('koth'); await page.locator('[data-act=kothOrder]').waitFor(); await fits('30-koth', '[data-act=kothOrder]');
      await tap('kothOrder'); await fits('31-koth-order', '[data-act=lockIn]');
      await page.evaluate(() => { picking.team.push({ dex: 25, level: 62, hp: 100, fainted: false }); orderScreen(); });
      const last = await page.evaluate(() => picking.team.length - 1);
      await dragTouch(last, 0);
      assert(await page.evaluate(() => picking.team[0].dex === 25), 'order screen drag');
      await dragTouch(last, 0);
      await page.evaluate(() => { picking.team.pop(); orderScreen(); });
      await tap('lockIn'); await page.waitForTimeout(1500); await shot('32-koth-fight'); await skipAll();
      await page.locator('#screen [data-act=board]').waitFor();
      assert(await page.evaluate(() => runs.classic.kothUsed), 'clear not used up');
      await page.evaluate(() => menu());
      await tap('board'); await page.locator('.entry').first().waitFor(); await fits('33-board', '[data-act=menu]');
      await page.locator('.tabs:not(.two) [data-arg=paldea]').tap(); await page.locator('text=Nobody yet').waitFor(); await fits('33b-board-paldea', '[data-act=menu]');
      assert(await page.locator('.tabs:not(.two) [data-arg=paldea]').evaluate((e) => e.ariaSelected === 'true' && e.getBoundingClientRect().right <= innerWidth), 'chosen tab off screen');
      await page.locator('.tabs [data-arg=tvb]').tap(); await fits('33c-board-tvb', '[data-act=menu]');
      assert.strictEqual(await page.locator('.tabs').count(), 1, 'regions shown on The Very Best');
      await page.locator('.tabs button').first().tap(); await page.waitForTimeout(300);
      assert.strictEqual(await page.evaluate(() => boardRegion), 'paldea', 'lost the region');

      // VS: challenge, play my side to 13-0, their side arrives, showdown.
      await page.evaluate(() => menu());
      await tap('modes'); await tap('versus'); await page.locator('#foe').fill('rival_one'); await page.selectOption('#vsRegion', 'kanto'); await tap('challenge');
      await page.locator('[data-act=answer]').waitFor(); await fits('34-vs-list', '[data-act=modes]');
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
    },
  };
  const wanted = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(parts);
  const results = await Promise.allSettled(wanted.map((n) => part(n, parts[n])));
  await browser.close(); site.close();
  results.forEach((r, k) => r.status === 'rejected' && console.error('FAILED', wanted[k], r.reason));
  if (results.some((r) => r.status === 'rejected')) process.exit(1);
  console.log('OK. Missing files:', missing);
})().catch((e) => { console.error(e); process.exit(1); });
