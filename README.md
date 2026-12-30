# Gauntlet (html-gauntlet)

The Gauntlet from the old CS-TCG site, rebuilt for the Arcade. Pokémon, 13 battles, automatic fights with animation, plus The Very Best, VS, King of the Hill and weekly leaderboards. Plan and Craig's calls: `../gauntlet-plan.md`.

- Run: any static server (`node -e "require('./tools/server').serve('.').then(s=>console.log(s.url))"`).
- Check the rules: `node tools/check.js`. Play it headless: `node tools/playtest.js` (about 30 seconds; name a part, like `short`, to run just that one; NODE_PATH as in `../CLAUDE.md`).
- Rebuild the data and leader art: `python tools/build-data.py`.
- Type icons in `assets/types/`: duiker101/pokemon-type-svg-icons (MIT).
- Synergy mode's tags and duos: `js/synergy.js`. After changing a number, run `node tools/balance.js 270` (bots; "strongest" should stay a bit behind the tag teams, and no tag far ahead).
- Replay hooks: score, seeded runs, 9 regions, a 9-round campaign, weekly boards, VS matches, a throne per region.
- Database for VS and King of the Hill: `supabase/gauntlet.sql` (already applied to the Arcade project).
- The browser test stands in a fake server for the signed-in screens; a real Google sign-in can't run headless.
- Lesson: on Android, an installed app is drawn under the navigation bar. Keep `viewport-fit=cover` and pad by `env(safe-area-inset-bottom)`; a headless phone-size test cannot catch this.
- Lesson: a quick touch drag makes Chrome swallow the next tap (it thinks it's stopping a scroll fling). `touch-action: none` isn't enough: also `preventDefault()` in a non-passive `touchmove`.
- Lesson: top-level `const top` or `const history` breaks a plain script, because `window` already owns the name.
