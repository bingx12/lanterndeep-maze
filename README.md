# Lanterndeep — The Cartographer's Maze

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/bingx12/best-maze-game-20261212-1200/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/bingx12/best-maze-game-20261212-1200/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

You are a lantern-bearer mapping a drowned undercroft. Twelve procedurally
generated depths grow from a 15×11 vestibule to a 41×29 heart, rotating
recursive-backtracker, Prim's and Kruskal generation, with braiding that
opens loops in the deeper levels. Your lantern reveals nearby stone; every
cell you chart stays inked on the parchment cartographer's map beside the
maze, so the map fills in as you go.

## How to play

- Find the brass keys hidden at the dead ends (1–3 per depth) to unseal the
  golden gate, then reach the gate to descend.
- Optional gems are worth +150 score each.
- Wisps patrol the corridors and hunt by lantern-light. A touch costs
  +10 seconds and knocks you back to your last junction — tension, not death.
- Every run is timed (tenths of a second) and counted in moves, against
  **par**: the shortest route through every key to the gate. Efficiency,
  1–3 stars, best times per depth and a running score track your charting.

## Controls

- **WASD / arrow keys** — walk (hold to keep going, turns are buffered)
- **Mouse click** — click any charted cell to auto-walk the chalk route there
- **P / Esc** — pause · **R** — restart depth · **M** — mute
- On-screen Pause / Restart / Mute buttons work too

## Features

- Fog of war with line-of-sight lantern reveal and a filling parchment
  minimap (entrance, keys, gems, EXIT gate, compass, legend, % charted)
- Smooth tweened movement with lantern sway, dust motes and sparkles
- Synthesized WebAudio only — footsteps, key chimes, gate fanfare, wisp
  warnings and a drowned ambient arpeggio; no audio files
- All art drawn in canvas; no images, no network requests, no build step
- Progress, stars and best times persist in `localStorage`

## Run it

Serve `game/` with any static server, or from this repo:

```sh
node serve.ts   # then open http://localhost:8080
```

Screenshots live in `screenshots/` (cover first): mid-run with the gate
unsealed, the title screen, a deeper braided depth mid-hunt, and a
depth-complete panel. They are real browser renders staged deterministically
via `?shot=play|start|deep|end&seed=1`, which walks the bearer along real
routes before freezing the frame.

## Structure

- `game/src/maze.js` — generation algorithms, braiding, BFS routes, par
- `game/src/levels.js` — the twelve named depths
- `game/src/render.js` — stone, lantern light and canvas sprites
- `game/src/hud.js` — timed/counted HUD, parchment map, panels
- `game/src/audio.js` — synthesized sound and ambient music
- `game/src/main.js` — game state, input, wisps, screenshot staging
- `main.ts` — hands `game/` + `screenshots/` in with a dossier

---

Built for the make.fun maze bounty. Join make.fun with my referral:
https://make.fun/r/k6eq9xtw
