# sambal-circuit

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/yohanlie2/sambal-circuit/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/yohanlie2/sambal-circuit/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

**Sambal Circuit — Monsoon Market Grand Prix** is a pseudo-3D kart racer
through a wet Indonesian market at dawn, just after the rain. It runs in a
desktop browser from static files, with no network requests and no build step.

Eight karts, three laps, one market loop: spice stalls and kopi stands line
the straights, lantern strings cross the road, puddles shine on the asphalt,
and a cobbled alley shortcut hides inside the long left-hander.

## How it plays

- **W / ↑** drive, **A D / ← →** steer, **S / ↓** brake
- **SHIFT + steer** drifts: charge blue, then orange, release for boost fire
- Drive through a gold **? box** for an item, **SPACE** to use it:
  🌶 Sambal Boost, 🥥 Coconut Shield, 💧 Rain Slick, 🪁 Kite Draft.
  Leaders draw defence, trailers draw fire, so comebacks stay alive
- Chili chevron pads boost on corner exits; the gold-edged **alley shortcut**
  cuts the left-hander if you can hold the narrow cobbles
- Hits spin you exactly once; a coconut shield eats one hit whole
- Live HUD: lap counter, position, standings, market-loop minimap, item slot,
  speed and drift-heat meter. **P** pause, **R** restart, **M** mute.
  Mouse and touch buttons steer too. Engine, chimes and boosts are
  synthesised with WebAudio; no audio files ship

## Layout

- `game/` — the playable game: `index.html`, `style.css`, and ES modules
  under `game/src/` (`track.js` the market loop, `race.js` pure race rules,
  `render.js` pseudo-3D road, karts and HUD, `audio.js` synthesised sound,
  `main.js` input, loop and screenshot staging)
- `screenshots/` — four real renders: lap 2 boost chase, the start grid,
  orange drift through the alley shortcut, and the finish
- `tests/race.test.mjs` — unit tests for track, items, drift and laps
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` via `vendor/makefun-game.ts`
- `serve.ts` — local play-test server: `node serve.ts`, then
  http://localhost:8080

MIT licensed. Original idea, art, sounds and names; no library or engine.
