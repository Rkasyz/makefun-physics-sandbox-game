# Tumbleforge — Build, Break, Launch

[![make.fun bounty](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Rkasyz/makefun-physics-sandbox-game/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Rkasyz/makefun-physics-sandbox-game/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

A complete 2D physics sandbox game that runs offline in a desktop browser
from static files. Build beams, balls, boxes, motor wheels, ropes and
springs; pin things down or blow them up; chase three build goals — bridge
the chasm, touch the sky flag, land a ball in the target ring. Everything is
original: a custom Verlet physics engine, hand-drawn canvas art and
synthesised WebAudio sound, no libraries and no network requests.

## Play

Serve `game/` with any static server and open `game/index.html` in desktop
Chrome (or run `node serve.ts` and open http://localhost:8080):

- **Tools (keys 1–0):** Grab, Beam, Ball, Box, Wheel, Rope, Spring, Pin,
  Bomb, Erase — plus Wood / Steel / Rubber materials.
- **Mouse:** drag to build and to grab parts; flick a grabbed part to throw
  it. Beams snap when overloaded, so triangulate.
- **Keys:** Space pause · Z undo · C clear · G gravity on/off · M mute.
- **Goals:** Bridge the Gap (hold the crate up 5 s), Touch the Sky (reach
  the golden flag), Bullseye Launch (rest a ball in the target ring).

## Layout

- `game/index.html` — the page, toolbar and HUD
- `game/src/config.js` — world constants, tools, challenges
- `game/src/random.js` — seeded RNG for reproducible scenes
- `game/src/physics.js` — the Verlet engine: particles, constraints, collisions
- `game/src/world.js` — parts, builders, challenges, undo, demo scenes
- `game/src/render.js` — canvas drawing: materials, motion, debris
- `game/src/audio.js` — synthesised WebAudio effects, no audio files
- `game/src/input.js` — mouse + keyboard
- `game/src/shots.js` — deterministic screenshot scenes (`?shot=build|collapse|flight|play`)
- `game/src/main.js` — game loop and UI wiring
- `main.ts` — the hand-in program: copies `game/` + `screenshots/` to
  `/output` and writes `dossier.json` with `vendor/makefun-game.ts`
- `screenshots/` — 4 real renders of the game's own code

## License

MIT — see `LICENSE`.
