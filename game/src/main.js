// Lanterndeep — main loop and game state. Wires the maze generator, keeper,
// wardens, renderer, minimap, screens and synthesised audio into one run:
// descend five procedurally grown mazes, fill the map with your lantern
// light, spend brass keys on gated shortcuts, keep your oil alive at
// braziers, dodge the warden, and reach the teal portal — timed and counted.

import { LEVELS, oilDrainPerSecond, starRating } from './levels.js';
import { generateMaze, isWalkable } from './maze-generator.js';
import { LanternKeeper } from './player.js';
import { Warden } from './warden.js';
import { ParticleField } from './particles.js';
import { LanternAudio } from './audio.js';
import { drawPlayScene, pixelToTile } from './renderer.js';
import {
  drawTitleScreen, drawPauseScreen, drawLevelComplete, drawVictoryScreen,
} from './screens.js';
import { tileKey } from './pathfinding.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
document.body.classList.add('ready');

const params = new URLSearchParams(window.location.search);
const shotMode = params.get('shot');
const baseSeed = params.get('seed') || `lanterndeep-${Math.floor(Math.random() * 1e9)}`;

function loadStored(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function store(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private browsing may refuse storage; the run itself never depends on it.
  }
}

const state = {
  screen: 'title', // title | playing | paused | complete | victory
  levelIndex: 0,
  level: LEVELS[0],
  maze: null,
  keeper: null,
  wardens: [],
  particles: new ParticleField(),
  audio: new LanternAudio(),
  elapsed: 0,
  penalties: 0,
  checkpoint: null,
  message: '',
  messageTimer: 0,
  animTime: 0,
  muted: false,
  mouse: { x: -100, y: -100 },
  buttons: [],
  bestTimes: loadStored('lanterndeep.bestTimes', [null, null, null, null, null]),
  unlockedLevel: Math.min(4, loadStored('lanterndeep.unlocked', 0)),
  totals: { seconds: 0, steps: 0, gems: 0, penalties: 0 },
  lastResult: null,
  oilWarned: false,
  seed: baseSeed,
};

function say(message, seconds = 3.2) {
  state.message = message;
  state.messageTimer = seconds;
}

/** Grow a fresh maze for a level and reset the run around the keeper. */
function startLevel(levelIndex, seed = state.seed) {
  state.levelIndex = levelIndex;
  state.level = LEVELS[levelIndex];
  state.maze = generateMaze(state.level, `${seed}-level-${levelIndex + 1}`);
  state.keeper = new LanternKeeper(state.maze);
  state.keeper.revealAround(state.maze);
  state.wardens = state.maze.wardenSpawns.map(
    (spawn, i) => new Warden(spawn, state.level.wardenSpeed, `${seed}-warden-${levelIndex}-${i}`),
  );
  state.elapsed = 0;
  state.penalties = 0;
  state.checkpoint = { ...state.maze.start };
  state.particles = new ParticleField();
  state.oilWarned = false;
  state.message = '';
  state.messageTimer = 0;
}

function beginRun(levelIndex) {
  startLevel(levelIndex);
  state.screen = 'playing';
  say(`Level ${levelIndex + 1}: ${state.level.name} — find the teal portal.`, 3.6);
}

/** Everything the keeper can pick up, open, refill or finish by standing on it. */
function checkTileInteractions() {
  const { maze, keeper } = state;
  const tx = keeper.tileX;
  const ty = keeper.tileY;

  for (const gem of maze.gems) {
    if (!gem.taken && gem.x === tx && gem.y === ty) {
      gem.taken = true;
      keeper.gemsFound++;
      state.audio.pickupGem();
      state.particles.burst(tx + 0.5, ty + 0.5, { count: 14, color: '#7ee8fa', speed: 1.8 });
      say(`Gem gathered (${keeper.gemsFound} of ${state.level.gems}).`);
    }
  }
  for (const lantern of maze.lanterns) {
    if (!lantern.taken && lantern.x === tx && lantern.y === ty) {
      lantern.taken = true;
      keeper.lanternsFound++;
      keeper.oil = Math.min(100, keeper.oil + 35);
      keeper.revealAround(maze);
      state.audio.pickupLantern();
      state.particles.burst(tx + 0.5, ty + 0.5, { count: 22, color: '#ffd98a' });
      say('A brighter lantern! Your light reaches further, oil topped up.');
    }
  }
  for (const key of maze.keys) {
    if (!key.taken && key.x === tx && key.y === ty) {
      key.taken = true;
      keeper.keysHeld++;
      state.audio.pickupKey();
      state.particles.burst(tx + 0.5, ty + 0.5, { count: 16, color: '#ffe9a8' });
      say('Brass key in hand — a locked gate will open for you.');
    }
  }
  if (maze.compass && !maze.compass.taken && maze.compass.x === tx && maze.compass.y === ty) {
    maze.compass.taken = true;
    keeper.hasCompass = true;
    state.audio.pickupCompass();
    state.particles.burst(tx + 0.5, ty + 0.5, { count: 18, color: '#2ee6c8' });
    say('Compass found — the needle knows the way out.');
  }
  for (const gate of maze.gates) {
    if (!gate.open && gate.x === tx && gate.y === ty && keeper.keysHeld > 0) {
      gate.open = true;
      keeper.keysHeld--;
      state.audio.gateOpens();
      state.particles.burst(tx + 0.5, ty + 0.5, { count: 20, color: '#c98a2d', speed: 1.6 });
      say('The brass key turns. Shortcut open!');
    }
  }
  for (const brazier of maze.braziers) {
    const near = Math.hypot(brazier.x + 0.5 - keeper.x, brazier.y + 0.5 - keeper.y) < 0.85;
    if (near) {
      state.checkpoint = { x: brazier.x, y: brazier.y };
      if (keeper.oil < 92) {
        keeper.oil = 100;
        state.oilWarned = false;
        state.audio.brazierRefill();
        state.particles.burst(brazier.x + 0.5, brazier.y + 0.3, { count: 18, color: '#ffb35c' });
        say('Brazier warmth: lantern oil refilled. This is your refuge now.');
      }
    }
  }
  if (tx === maze.exit.x && ty === maze.exit.y) completeLevel();
}

function completeLevel() {
  const { keeper } = state;
  const stars = starRating(state.level, state.elapsed, keeper.gemsFound);
  state.lastResult = {
    seconds: state.elapsed,
    steps: keeper.steps,
    gems: keeper.gemsFound,
    stars,
    penalties: state.penalties,
    explored: keeper.exploredFraction(state.maze),
  };
  state.totals.seconds += state.elapsed;
  state.totals.steps += keeper.steps;
  state.totals.gems += keeper.gemsFound;
  state.totals.penalties += state.penalties;
  const previousBest = state.bestTimes[state.levelIndex];
  if (!previousBest || state.elapsed < previousBest) {
    state.bestTimes[state.levelIndex] = state.elapsed;
    store('lanterndeep.bestTimes', state.bestTimes);
  }
  if (state.levelIndex < LEVELS.length - 1 && state.unlockedLevel < state.levelIndex + 1) {
    state.unlockedLevel = state.levelIndex + 1;
    store('lanterndeep.unlocked', state.unlockedLevel);
  }
  state.audio.exitPortal();
  state.particles.burst(state.maze.exit.x + 0.5, state.maze.exit.y + 0.5,
    { count: 60, color: '#2ee6c8', speed: 3.4, life: 1.2 });
  state.screen = 'complete';
}

/** The warden's touch: +10 seconds and banishment to the last brazier. */
function wardenTouch() {
  const { keeper } = state;
  state.elapsed += 10;
  state.penalties++;
  keeper.hurtFlash = 1;
  keeper.cancelRoute();
  keeper.x = state.checkpoint.x + 0.5;
  keeper.y = state.checkpoint.y + 0.5;
  keeper.lastTile = { ...state.checkpoint };
  keeper.revealAround(state.maze);
  state.audio.wardenSting();
  state.particles.burst(keeper.x, keeper.y, { count: 30, color: '#c48dff', speed: 2.6 });
  say('The warden caught you! +10 seconds — banished to the last brazier.', 4);
}

const heldKeys = new Set();

function keyboardDirection() {
  let x = 0;
  let y = 0;
  if (heldKeys.has('arrowleft') || heldKeys.has('a')) x -= 1;
  if (heldKeys.has('arrowright') || heldKeys.has('d')) x += 1;
  if (heldKeys.has('arrowup') || heldKeys.has('w')) y -= 1;
  if (heldKeys.has('arrowdown') || heldKeys.has('s')) y += 1;
  if (x !== 0 && y !== 0) {
    const inv = 1 / Math.hypot(x, y);
    x *= inv;
    y *= inv;
  }
  return { x, y };
}

function updatePlaying(dt) {
  const { maze, keeper } = state;
  state.elapsed += dt;

  // Lantern oil: the price of every wrong turn, paid by the second.
  const drain = oilDrainPerSecond(state.levelIndex) * (keeper.moving ? 1.3 : 0.65);
  keeper.oil = Math.max(0, keeper.oil - drain * dt);
  if (keeper.oil < 25 && keeper.oil > 0 && !state.oilWarned) {
    state.oilWarned = true;
    say('Your lantern is thirsty — find a brazier to refill its oil.', 3.6);
  }
  if (keeper.oil <= 0 && state.messageTimer <= 0) {
    say('The lantern is dry. You crawl by ember-light — find a brazier!', 2.6);
  }

  const events = keeper.update(maze, keyboardDirection(), dt);
  for (const event of events) {
    if (event === 'footstep') state.audio.footstep();
    if (event === 'entered-tile') keeper.revealAround(maze);
  }
  checkTileInteractions();
  if (state.screen !== 'playing') return;

  for (const warden of state.wardens) {
    const wardenEvent = warden.update(maze, keeper, dt);
    if (wardenEvent === 'touched') {
      wardenTouch();
      break;
    }
    if (wardenEvent === 'spotted') say('The warden has your scent — run, or break its line of sight!', 2.8);
  }

  // Ambient embers from braziers and the portal keep the dark alive.
  for (const brazier of maze.braziers) {
    if (keeper.explored.has(tileKey(brazier.x, brazier.y))) {
      state.particles.embers(brazier.x + 0.5, brazier.y + 0.3);
    }
  }
  state.particles.embers(maze.exit.x + 0.5, maze.exit.y + 0.6, '#2ee6c8');
}

function render() {
  state.buttons = [];
  drawPlayScene(ctx, state);
  if (state.screen === 'title') drawTitleScreen(ctx, state);
  else if (state.screen === 'paused') drawPauseScreen(ctx, state);
  else if (state.screen === 'complete') drawLevelComplete(ctx, state);
  else if (state.screen === 'victory') drawVictoryScreen(ctx, state);
}

let lastTimestamp = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTimestamp) / 1000);
  lastTimestamp = now;
  if (!shotMode) {
    state.animTime += dt;
    if (state.messageTimer > 0) state.messageTimer -= dt;
    if (state.screen === 'playing') updatePlaying(dt);
    state.particles.update(dt);
  }
  render();
  requestAnimationFrame(frame);
}

// ---- Input: keyboard for walking and screens, mouse for buttons and routes ----

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' '].includes(key)) event.preventDefault();
  state.audio.unlock();
  heldKeys.add(key);

  if (key === 'm') {
    state.muted = state.audio.toggleMute();
    say(state.muted ? 'Sound off.' : 'Sound on.', 1.6);
    return;
  }
  if (state.screen === 'title') {
    if (key === 'enter' || key === ' ') beginRun(state.unlockedLevel);
    const picked = Number(key) - 1;
    if (picked >= 0 && picked <= state.unlockedLevel) beginRun(picked);
    return;
  }
  if (key === 'p' || key === 'escape') {
    if (state.screen === 'playing') state.screen = 'paused';
    else if (state.screen === 'paused') state.screen = 'playing';
    return;
  }
  if (key === 'r' && (state.screen === 'playing' || state.screen === 'paused')) {
    beginRun(state.levelIndex);
    return;
  }
  if (key === 'enter' && state.screen === 'complete') advanceFromComplete();
  if (key === 'enter' && state.screen === 'victory') state.screen = 'title';
});

window.addEventListener('keyup', (event) => heldKeys.delete(event.key.toLowerCase()));
window.addEventListener('blur', () => heldKeys.clear());

function advanceFromComplete() {
  if (state.levelIndex >= LEVELS.length - 1) state.screen = 'victory';
  else beginRun(state.levelIndex + 1);
}

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (canvas.width / rect.width),
    y: (event.clientY - rect.top) * (canvas.height / rect.height),
  };
}

canvas.addEventListener('mousemove', (event) => {
  state.mouse = canvasPoint(event);
});

canvas.addEventListener('click', (event) => {
  state.audio.unlock();
  const point = canvasPoint(event);
  state.mouse = point;

  if (state.screen !== 'playing') {
    const hit = state.buttons.find((b) =>
      point.x >= b.x && point.x <= b.x + b.w && point.y >= b.y && point.y <= b.y + b.h);
    if (!hit) return;
    state.audio.uiClick();
    if (hit.id.startsWith('level-')) beginRun(Number(hit.id.slice(6)));
    else if (hit.id === 'resume') state.screen = 'playing';
    else if (hit.id === 'restart') beginRun(state.levelIndex);
    else if (hit.id === 'next' || hit.id === 'victory') advanceFromComplete();
    else if (hit.id === 'again' || hit.id === 'title') state.screen = 'title';
    return;
  }

  // Click-to-move: pathfind to the clicked corridor (or its nearest opening).
  const tile = pixelToTile(state.maze, point.x, point.y);
  if (!tile) return;
  const gate = state.maze.gates.find((g) => g.x === tile.x && g.y === tile.y && !g.open);
  if (gate && state.keeper.keysHeld === 0) {
    state.audio.gateLocked();
    say('Locked. A brass key somewhere in the dark opens this gate.');
    return;
  }
  let goal = tile;
  if (!isWalkable(state.maze, tile.x, tile.y) && !gate) {
    let best = null;
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const nx = tile.x + dx;
        const ny = tile.y + dy;
        if (isWalkable(state.maze, nx, ny)) {
          const dist = Math.abs(dx) + Math.abs(dy);
          if (!best || dist < best.dist) best = { x: nx, y: ny, dist };
        }
      }
    }
    if (best) goal = best;
  }
  if (state.keeper.planRoute(state.maze, goal)) {
    state.audio.uiClick();
  } else {
    say('No way through there — click a corridor your light has touched.');
  }
});

// ---- Screenshot staging: ?shot=cover|title|deep|victory&seed=7 builds a
// deterministic mid-run scene (explored map, believable clock and steps) so
// the entry's screenshots show the game exactly as it plays. ----

/** Walk the keeper along the solution, revealing the map as a real run would. */
function stageExploration(fraction, branchDepth = 3) {
  const { maze, keeper } = state;
  const stop = Math.max(2, Math.floor(maze.solution.length * fraction));
  for (let i = 0; i <= stop && i < maze.solution.length; i++) {
    const tile = i === 0 ? maze.start : maze.solution[i - 1];
    keeper.x = tile.x + 0.5;
    keeper.y = tile.y + 0.5;
    keeper.revealAround(maze);
    // Peek down side branches, the way a curious keeper would.
    if (i % 4 === 0) {
      let frontier = [tile];
      const seenLocal = new Set([tileKey(tile.x, tile.y)]);
      for (let depth = 0; depth < branchDepth; depth++) {
        const next = [];
        for (const node of frontier) {
          for (const d of [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }]) {
            const nx = node.x + d.x;
            const ny = node.y + d.y;
            const key = tileKey(nx, ny);
            if (seenLocal.has(key) || !isWalkable(maze, nx, ny, { throughGates: true })) continue;
            seenLocal.add(key);
            keeper.explored.add(key);
            next.push({ x: nx, y: ny });
          }
        }
        frontier = next;
      }
    }
  }
  const here = maze.solution[Math.min(stop, maze.solution.length - 1)] || maze.start;
  keeper.x = here.x + 0.5;
  keeper.y = here.y + 0.5;
  keeper.lastTile = { ...here };
  keeper.facing = -0.5;
  keeper.revealAround(maze);
  return stop;
}

function stageShot(name) {
  state.animTime = 2.35;
  state.bestTimes = [38.2, 66.7, null, null, null];
  if (name === 'title') {
    state.unlockedLevel = 2;
    startLevel(2);
    stageExploration(0.45);
    state.elapsed = 83.4;
    state.screen = 'title';
    return;
  }
  if (name === 'deep') {
    state.unlockedLevel = 4;
    startLevel(4);
    const stop = stageExploration(0.62);
    const { keeper, maze } = state;
    keeper.steps = stop + 96;
    keeper.gemsFound = 7;
    keeper.lanternsFound = 2;
    keeper.keysHeld = 1;
    keeper.hasCompass = true;
    keeper.oil = 44;
    maze.gems.slice(0, 7).forEach((g) => { g.taken = true; });
    maze.lanterns.slice(0, 2).forEach((l) => { l.taken = true; });
    if (maze.compass) maze.compass.taken = true;
    state.elapsed = 214.6;
    state.screen = 'playing';
    say('The warden is hunting — break its line of sight!', 99);
    const ahead = maze.solution[Math.min(maze.solution.length - 1, stop + 9)];
    if (state.wardens[0] && ahead) {
      state.wardens[0].x = ahead.x + 0.5;
      state.wardens[0].y = ahead.y + 0.5;
      state.wardens[0].chasing = true;
      keeper.explored.add(tileKey(ahead.x, ahead.y));
    }
    return;
  }
  if (name === 'victory' || name === 'complete') {
    state.unlockedLevel = 4;
    startLevel(4);
    const stop = stageExploration(0.97, 4);
    const { keeper, maze } = state;
    keeper.x = maze.exit.x + 0.5;
    keeper.y = maze.exit.y + 0.5;
    keeper.steps = stop + 121;
    keeper.gemsFound = 9;
    keeper.lanternsFound = 3;
    keeper.hasCompass = true;
    keeper.oil = 31;
    state.elapsed = 238.9;
    state.lastResult = {
      seconds: 238.9, steps: keeper.steps, gems: 9, stars: 3,
      penalties: 1, explored: keeper.exploredFraction(maze),
    };
    state.totals = { seconds: 612.4, steps: 1487, gems: 31, penalties: 2 };
    state.screen = name === 'victory' ? 'victory' : 'complete';
    return;
  }
  // cover (and the default play scene): level 3 late in a run — map mostly
  // filled, exit portal discovered and glowing, route planned to it, and the
  // warden closing in behind. Everything the game promises, in one frame.
  state.unlockedLevel = 2;
  startLevel(2);
  const stop = stageExploration(0.8);
  const { keeper, maze } = state;
  keeper.steps = stop + 41;
  keeper.gemsFound = 5;
  keeper.lanternsFound = 1;
  keeper.keysHeld = 1;
  keeper.hasCompass = true;
  keeper.oil = 68;
  maze.gems.slice(0, 5).forEach((g) => { g.taken = true; });
  maze.lanterns.slice(0, 1).forEach((l) => { l.taken = true; });
  if (maze.compass) maze.compass.taken = true;
  state.elapsed = 83.4;
  state.screen = 'playing';
  say('The portal is in sight — and the warden is right behind you!', 99);
  // The keeper has scouted the portal's chamber before; show it lit.
  for (let dy = -3; dy <= 3; dy++) {
    for (let dx = -3; dx <= 3; dx++) {
      if (dx * dx + dy * dy <= 11) keeper.explored.add(tileKey(maze.exit.x + dx, maze.exit.y + dy));
    }
  }
  keeper.planRoute(maze, maze.exit);
  const wardenTile = maze.solution[Math.max(0, stop - 6)];
  if (state.wardens[0] && wardenTile) {
    state.wardens[0].x = wardenTile.x + 0.5;
    state.wardens[0].y = wardenTile.y + 0.5;
    state.wardens[0].chasing = true;
    keeper.explored.add(tileKey(wardenTile.x, wardenTile.y));
  }
}

if (shotMode) {
  stageShot(shotMode);
} else {
  startLevel(Math.min(state.unlockedLevel, 2));
  stageExploration(0.3);
  state.screen = 'title';
}

// Exposed for automated smoke tests (movement, click-to-move, console health).
window.__lanterndeep = state;

requestAnimationFrame(frame);
