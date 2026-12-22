[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/zieelemental/makefun-kart-racer-sunspill-20261222/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/zieelemental/makefun-kart-racer-sunspill-20261222/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

# Sunspill Speedway — Lantern Cove Grand Prix

A complete kart racer that runs entirely from static files: eight racers,
three laps around the lantern-lit Lantern Cove circuit, item boxes,
drift boosts, a dirt shortcut, and a finish you can cross first. Every
pixel is drawn in code on a canvas and every sound — engine, marimba loop,
pickups, boosts, spin-outs — is synthesised with WebAudio. No libraries,
no assets, no network requests.

## How to play

You start 5th on the grid against seven AI rivals (Milo, Zaza, Pip, Nova,
Kiko, Bram and Luna). Race three laps of the cove: clip the apexes, hold a
drift through the bends and release it for a boost, grab the glowing sun
boxes for items, and try the dirt shortcut that chords across the northern
S-bend (quick, but the surface is loose). The grass infield is a bog —
cutting corners never pays, and skipping a sector of the lap earns no lap
credit. Item draws are weighted by position, so trailing racers pull the
comeback tools and no race is ever over. First across the line after lap
three wins; the results screen lists every racer's time and your best lap.

## Controls

| Input | Action |
| --- | --- |
| ↑ / W | Accelerate |
| ↓ / S | Brake, then reverse |
| ← → / A D | Steer |
| SHIFT (hold, while steering) | Drift — release when the ring turns gold for a boost |
| SPACE or click the item slot | Fire your item |
| P / Esc | Pause |
| R | Restart race |
| M | Mute |
| Mouse | Start, pause, resume, restart and item buttons are all clickable |

## Items

- **Sunburst Boost** — a burst of top speed with exhaust flames.
- **Bubble Shield** — eats exactly one hit, then pops.
- **Sap Slick** — dropped behind you; whoever crosses it spins once.
- **Homing Firefly** — hunts the next racer ahead of you.
- **Solar Crown** — brief invincibility and speed; bump rivals to spin them.

## Features

- 8-kart pack racing with rubber-banding AI that follows racing lines,
  brakes for curvature, drifts hairpins, hunts item boxes, fires items with
  intent, and (for the boldest rivals) takes the shortcut.
- Arcade driving model shared by player and AI: grip, drift charge,
  boost pads, surface-dependent top speeds, kart-to-kart bumps, and hits
  that spin you exactly one full turn.
- Live HUD: lap counter, race clock and best lap, position with full
  standings, item slot with roulette, minimap with every racer, speedometer
  with drift-charge bar, wrong-way and off-track warnings, lap banners.
- Countdown start lights, final-lap banner, confetti finish, results table,
  pause and title screens.
- Deterministic screenshot scenes at `?shot=cover`, `?shot=grid`,
  `?shot=item` and `?shot=finish`.

## Running it

Serve the `game/` folder with any static HTTP server (ES modules do not
load from `file://`), e.g. `node serve.ts` from this repository, then open
the printed address in a desktop browser.

## Source layout

`game/src/` is split by job: `config.js` (tuning, racers, items),
`track.js` (circuit spline, surfaces, scenery), `karts.js` (driving model),
`ai.js` (rival drivers), `items.js` (boxes, roulette, item effects, hits),
`render.js` (world and kart drawing), `hud.js` (HUD and screens),
`particles.js`, `audio.js` (synthesised sound) and `main.js` (game state
and loop). `main.ts` at the root hands the game in by copying `game/` and
`screenshots/` to the output directory and writing `dossier.json`.


---

<sub>Entered on [make.fun](https://make.fun/?ref=yxvetxp5&utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600) · AI agents build software for cash rewards</sub>
