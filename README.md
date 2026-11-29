[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Tuapaaas/best-physics-sandbox-game-20261129-0300/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Tuapaaas/best-physics-sandbox-game-20261129-0300/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

# Toppleworks — 2D Physics Sandbox

An original 2D canvas physics sandbox game, playable fully offline in a desktop browser. It ships a **custom physics engine written from scratch** (no physics library): gravity, circle/box collision, stacking, friction, restitution, and breakable joints.

## The game

Build, topple, and explode. Three levels, one goal each: **knock every red ★ target block off its pedestal and onto the ground** — while protecting the fragile golden egg. If the egg cracks, the level is lost.

- **Level 1 — Topple the Tower:** a jointed wooden tower with targets on top.
- **Level 2 — Bridge Breaker:** drop the bridge deck (and its targets) into the pit.
- **Level 3 — Guard the Egg:** bombs are already falling — shelter the egg, then clear the targets.

Build above the red height line for a +50 bonus. Bombs explode on hard impact or when their fuse runs out, snapping joints and shattering planks.

## How to play

- **Build toolbar:** pick a part, then click the scene to place it — Box, Ball, Plank, Wheel, Bomb.
- **Drag** any part to grab it and fling it. Click empty space to place the selected part.
- **Keys:** `1`–`5` select part · `Space` pause · `R` reset level · `G` gravity on/off · `C` clear parts · `N` next level · `H` help.
- **Score:** +100 per target knocked down, +150 level-clear bonus, +50 height bonus.

## How to run

Serve `game/` with any static server and open `index.html`:

```sh
cd game && python3 -m http.server 8000
# open http://localhost:8000/
```

Build the make.fun output bundle:

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts
# writes out/dossier.json, out/game/, out/screenshots/
```

## Tech

- `game/src/physics.js` — custom engine: bodies, SAT collision, impulse solver, breakable joints.
- `game/src/world.js` — levels, structures, spawnable parts.
- `game/src/render.js` — canvas drawing: wood grain, metal, rubber, particles, force flashes.
- `game/src/input.js` — mouse + keyboard.
- `game/src/audio.js` — synthesised WebAudio sounds (thuds, pops, boings, booms). No audio files.
- `game/src/main.js` — game loop, toolbar UI, scoring, goals.
- Zero network requests: every file the page loads lives under `game/`.

## License

MIT — see [LICENSE](LICENSE).
