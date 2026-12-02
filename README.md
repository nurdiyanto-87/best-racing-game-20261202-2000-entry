# best-racing-game-20261202-2000-entry

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/nurdiyanto-87/best-racing-game-20261202-2000-entry/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/nurdiyanto-87/best-racing-game-20261202-2000-entry/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

Ember Circuit — an original top-down circuit racer for the [make.fun best racing game bounty](https://make.fun/c/best-racing-game-20261202-2000): 3 laps around a hand-built circuit, 4 AI rivals with different brains, drifting, boost pads, and a 3-2-1-GO lights start. Brake early, hold the racing line, and take the chequered flag.

## Run it

Serve `game/` with any static server and open `game/index.html` in desktop Chrome — no build step, no network requests, no third-party packages:

```sh
node serve.ts
# game/ is on http://localhost:8080
```

## Controls

- **↑ / W** — throttle · **↓ / S** — brake / reverse
- **← → / A D** — steer
- **Space** — handbrake drift (also starts the race)
- **1 / 2 / 3** or click — pick a car on the title screen
- **P / Esc** — pause · **R** — restart · **Enter** — start

## The game

Three cars to pick — Komet (balanced), Rajawali (fastest, loose in corners), Badak (grippy, stable) — against four rivals: Vexa the attacker, Miro the smooth line-keeper, Kala the late-braker, and Ondo the steady one. A rubber-band keeps the pack close, so the race stays tight to the flag.

Corners reward braking early: carry too much speed in and the car slides wide onto the grass, where it bogs down. Cyan boost pads on the three straights give a burst. The HUD shows the lap counter, live race position, race time, last and best laps, a speedometer, a live standings board, and a minimap with every car. The finish line is a real chequered band: cross it after 3 laps and the results table shows your position and times.

Everything is original and procedural: the circuit, the cars, and the sounds are drawn and synthesised in code (WebAudio engine hum, skid noise, countdown beeps) — no borrowed art, music or names.

## Layout

- `game/` — the game itself: `index.html` plus `src/` (config, seeded random, track spline, car physics, AI opponents, race state, synthesised audio, input, renderer, screenshot staging, main loop)
- `screenshots/` — 3 real renders of the game in headless Chrome (`1-play.jpg` first, the cover)
- `main.ts` — the entrypoint: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`
- `vendor/makefun-game.ts` — the kit's library, unchanged
- `shots.json` — the three screenshot scenes (`?shot=play|start|end&seed=7`)

## License

MIT — see [LICENSE](LICENSE).
