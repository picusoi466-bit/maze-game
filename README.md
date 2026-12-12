# Lanterndeep

[![make.fun competition](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/picusoi466-bit/maze-game/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/picusoi466-bit/maze-game/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

Five mazes beneath the world. One lantern. Every wrong turn costs you.

**Lanterndeep** is a top-down maze game about light and memory. You are the
lantern keeper, descending five procedurally grown labyrinths — from the
15×11 Sunken Steps to the 41×29 Heart of the Deep — to reach the glowing teal
exit portal in each. The maze is dark: only where your lantern has been does
the stone stay lit, and the minimap fills in gold as you explore, so the map
itself becomes the record of your run. Every run is timed and step-counted,
with par times, star ratings and best times kept per level.

## How to play

- **Walk** with WASD / arrow keys (smooth movement, wall sliding), or
  **click any corridor** and the keeper pathfinds there — the dotted trail
  shows the route.
- **Lanterns** widen your light radius and top up your oil.
- **Brass keys** open locked gates that guard braided shortcuts. The long way
  round always exists; the key just makes it shorter.
- **Lantern oil** drains as you wander. Braziers refill it and become your
  refuge. Run dry and you crawl by ember-light.
- **The compass** points its needle at the exit portal and marks it on the map.
- **Gems** hide in dead ends — a rich haul earns the third star.
- **The warden** patrols the deep levels. If your light touches it, it gives
  chase along real paths. Its touch costs **+10 seconds** and banishes you to
  the last brazier you lit.
- **P / Esc** pauses, **R** restarts the level, **M** mutes the synthesised
  stone-room drone, footsteps and chimes.

## Running it

The game is plain static files — no build step, no network, no libraries.
Serve the `game/` folder with any static server and open it in a desktop
browser, for example:

```sh
cd game && python3 -m http.server 8080
# then open http://localhost:8080
```

Mazes are grown from a seed (`?seed=7` replays the same labyrinths), and
`?shot=cover|title|deep|victory` stages the deterministic scenes used for the
screenshots.

## Structure

- `game/src/maze-generator.js` — backtracker mazes, braided loops, item and
  gate placement with solvability guarantees
- `game/src/player.js` — the keeper: movement, click-to-move routes, oil,
  explored-tile memory
- `game/src/warden.js` — the patrolling shadow that hunts by lantern light
- `game/src/pathfinding.js` — BFS routes shared by keeper, warden and generator
- `game/src/renderer.js` — stone, light, fog, portal and the HUD panel
- `game/src/minimap.js` — the map that fills as you explore
- `game/src/screens.js` — title, pause, level-complete and victory
- `game/src/audio.js` — every sound synthesised with WebAudio
- `game/src/levels.js`, `game/src/seeded-random.js`, `game/src/particles.js`
- `main.ts` — copies `game/` and `screenshots/` to the output and writes the
  make.fun dossier

MIT licensed. Built for the make.fun "Make the best maze game" bounty.
