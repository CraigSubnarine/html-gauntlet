# Gauntlet (html-gauntlet)

The Gauntlet from the old CS-TCG site, rebuilt for the Arcade. Pokémon, 13 battles, automatic fights with animation. Plan and Craig's calls: `../gauntlet-plan.md`.

- Run: any static server (`node -e "require('./tools/server').serve('.').then(s=>console.log(s.url))"`).
- Check the rules: `node tools/check.js`. Play it headless: `node tools/playtest.js` (NODE_PATH as in `../CLAUDE.md`).
- Rebuild the data and leader art: `python tools/build-data.py`.
- Replay hooks: a score, seeded runs, 9 regions to clear. Leaderboards and daily run come in step 2.
- Lesson: top-level `const top` or `const history` breaks a plain script, because `window` already owns the name.
