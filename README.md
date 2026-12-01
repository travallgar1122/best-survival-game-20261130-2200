# EMBERFALL: Survive the Long Night
[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/travallgar1122/best-survival-game-20261130-2200/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/travallgar1122/best-survival-game-20261130-2200/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

A top-down 2D survival game for the desktop browser. You wake on a small procedural island. By day you
chop, mine and forage. Before dark you build a campfire, because wolves and, from day 2, shadow wraiths
hunt at night and only fear the light. Rain makes fires burn their wood faster. Every piece of wood has
three possible uses (fuel, a wall, or a torch), so each one is a choice.

Score = nights survived × 100 + resources gathered × 2 + creatures driven off × 15.

## Controls

| Key / button | Action |
| --- | --- |
| WASD / arrow keys | walk |
| Left click (hold to keep swinging) | strike a creature or gather the tree / rock / bush you aim at, in reach |
| E | gather the nearest thing in reach, or feed a nearby fire with wood |
| 1 / 2 / 3 | build mode: campfire (3 wood + 2 stone) / wall (2 wood) / torch (2 wood), click to place or craft |
| Esc / right click | leave build mode |
| F / Q | eat fruit / eat meat (cooked beside a burning fire it heals; raw it makes you sick) |
| P / M | pause / mute |
| Enter / R | start / restart after game over |

## Run it

Plain static files with no build step and no network use. Node 22 or later:

```sh
node serve.ts          # then open http://localhost:8080
```

- `node tools/screenshots.mjs` retakes the four screenshots in `screenshots/` (headless Chromium over CDP, scenes from `shots.json`).
- `node tools/playtest.mjs` plays the game with real key and mouse events and checks it.
- `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` writes the make.fun output with `dossier.json`.

## Originality

EMBERFALL is an original game. Its name, world, creatures, code, art and sound were all made for this
entry. Every picture is drawn with canvas paths and every sound is synthesised with WebAudio at run time.
There are no image, audio, font or library files. `vendor/makefun-game.ts` and `LICENSE` (MIT) come from
the make.fun kit.

<sub>Entered on [make.fun](https://make.fun/?ref=h0zvrf0h&utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>
