// Maze generation: a recursive-backtracker labyrinth, braided with loops so a
// wrong turn can still become a shortcut, then dressed with the run's tools —
// lanterns that widen your light, brass keys and the locked gates they open,
// braziers that refill lantern oil, a compass, gems, and warden spawn points.
// Everything is placed off the solution path's neighbourhood where possible, so
// detours are a choice with a price, never a tax. Gates only ever block a
// braided shortcut: the long way round always exists, key or no key.

import { SeededRandom } from './seeded-random.js';
import { DIRECTIONS, distanceField, farthestTile, findPath, tileKey } from './pathfinding.js';

export const TILE = { WALL: 0, FLOOR: 1, GATE: 2 };

/** Carve a perfect maze into a wall-filled grid with an iterative backtracker. */
function carvePerfectMaze(cols, rows, rng) {
  const grid = new Uint8Array(cols * rows); // all WALL
  const at = (x, y) => y * cols + x;
  const stack = [{ x: 1, y: 1 }];
  grid[at(1, 1)] = TILE.FLOOR;
  while (stack.length > 0) {
    const cur = stack[stack.length - 1];
    const options = [];
    for (const d of DIRECTIONS) {
      const nx = cur.x + d.x * 2;
      const ny = cur.y + d.y * 2;
      if (nx > 0 && ny > 0 && nx < cols - 1 && ny < rows - 1 && grid[at(nx, ny)] === TILE.WALL) {
        options.push({ nx, ny, wx: cur.x + d.x, wy: cur.y + d.y });
      }
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const step = rng.pick(options);
    grid[at(step.wx, step.wy)] = TILE.FLOOR;
    grid[at(step.nx, step.ny)] = TILE.FLOOR;
    stack.push({ x: step.nx, y: step.ny });
  }
  return grid;
}

/** Knock through some dead-end walls, turning the perfect maze into loops. */
function braidLoops(grid, cols, rows, rng, braidRatio) {
  const at = (x, y) => y * cols + x;
  const deadEnds = [];
  for (let y = 1; y < rows - 1; y++) {
    for (let x = 1; x < cols - 1; x++) {
      if (grid[at(x, y)] !== TILE.FLOOR) continue;
      const open = DIRECTIONS.filter((d) => grid[at(x + d.x, y + d.y)] !== TILE.WALL);
      if (open.length === 1) deadEnds.push({ x, y });
    }
  }
  rng.shuffle(deadEnds);
  const loopTiles = [];
  const wanted = Math.round(deadEnds.length * braidRatio * 2);
  for (const end of deadEnds) {
    if (loopTiles.length >= wanted) break;
    const walls = DIRECTIONS.filter((d) => {
      const wx = end.x + d.x;
      const wy = end.y + d.y;
      const bx = end.x + d.x * 2;
      const by = end.y + d.y * 2;
      return bx > 0 && by > 0 && bx < cols - 1 && by < rows - 1
        && grid[at(wx, wy)] === TILE.WALL && grid[at(bx, by)] === TILE.FLOOR;
    });
    if (walls.length === 0) continue;
    const d = rng.pick(walls);
    const wx = end.x + d.x;
    const wy = end.y + d.y;
    grid[at(wx, wy)] = TILE.FLOOR;
    loopTiles.push({ x: wx, y: wy });
  }
  return loopTiles;
}

/** Dead-end floor tiles, the natural treasure nooks of a maze. */
function collectDeadEnds(grid, cols, rows) {
  const at = (x, y) => y * cols + x;
  const ends = [];
  for (let y = 1; y < rows - 1; y++) {
    for (let x = 1; x < cols - 1; x++) {
      if (grid[at(x, y)] !== TILE.FLOOR) continue;
      const open = DIRECTIONS.filter((d) => grid[at(x + d.x, y + d.y)] !== TILE.WALL);
      if (open.length === 1) ends.push({ x, y });
    }
  }
  return ends;
}

/**
 * Build one level. Returns the grid plus every placed thing, all derived from
 * `seed` alone. Placement keeps a respectful distance from the start, spreads
 * items apart, and verifies the exit and every key stay reachable with all
 * gates shut — a gate is a shortcut toll, never a soft-lock.
 */
export function generateMaze(level, seed) {
  const { cols, rows } = level;
  const rng = new SeededRandom(seed);
  const grid = carvePerfectMaze(cols, rows, rng);
  const loopTiles = braidLoops(grid, cols, rows, rng, level.braid);
  const at = (x, y) => y * cols + x;
  const start = { x: 1, y: 1 };
  const openFloor = (x, y) => grid[at(x, y)] === TILE.FLOOR;

  const exitInfo = farthestTile(cols, rows, openFloor, start);
  const exit = { x: exitInfo.x, y: exitInfo.y };
  const solution = findPath(cols, rows, openFloor, start, exit) || [];
  const onSolution = new Set(solution.map((t) => tileKey(t.x, t.y)));
  const distFromStart = distanceField(cols, rows, openFloor, start);

  // Gates sit on braided loop tiles. Because each loop tile was carved last,
  // shutting it can never disconnect the maze: the original perfect-maze route
  // always remains as the long way round, so a gate is a toll, not a lock-out.
  const gateCandidates = rng.shuffle(loopTiles.filter((t) => {
    const d = distFromStart.get(tileKey(t.x, t.y)) || 0;
    return d > 6;
  }));
  const gates = [];
  for (const tile of gateCandidates) {
    if (gates.length >= level.gates) break;
    if (gates.some((g) => Math.abs(g.x - tile.x) + Math.abs(g.y - tile.y) < 8)) continue;
    grid[at(tile.x, tile.y)] = TILE.GATE;
    gates.push({ x: tile.x, y: tile.y, open: false });
  }
  // If braiding produced too few off-spine loops, accept fewer gates rather
  // than ever risk blocking the only way through.

  const taken = new Set([tileKey(start.x, start.y), tileKey(exit.x, exit.y)]);
  for (const g of gates) taken.add(tileKey(g.x, g.y));
  const placed = [];
  const farEnough = (tile, spacing) =>
    placed.every((p) => Math.abs(p.x - tile.x) + Math.abs(p.y - tile.y) >= spacing);

  // Prefer dead ends off the solution path (rewarding exploration), then any
  // quiet floor tile. Items keep their distance from the start and each other.
  const deadEnds = rng.shuffle(collectDeadEnds(grid, cols, rows));
  const allFloor = [];
  for (let y = 1; y < rows - 1; y++) {
    for (let x = 1; x < cols - 1; x++) {
      if (grid[at(x, y)] === TILE.FLOOR) allFloor.push({ x, y });
    }
  }
  rng.shuffle(allFloor);
  const pools = [
    deadEnds.filter((t) => !onSolution.has(tileKey(t.x, t.y))),
    deadEnds,
    allFloor.filter((t) => !onSolution.has(tileKey(t.x, t.y))),
    allFloor,
  ];

  function place(count, minStartDistance, spacing) {
    const found = [];
    // Two passes: honour the spacing first, then relax it rather than ever
    // leaving a level short of braziers or keys on a tight seed.
    for (const gap of [spacing, Math.max(2, Math.floor(spacing / 2))]) {
      for (const pool of pools) {
        for (const tile of pool) {
          if (found.length >= count) return found;
          const key = tileKey(tile.x, tile.y);
          if (taken.has(key)) continue;
          if ((distFromStart.get(key) || 0) < minStartDistance) continue;
          if (!farEnough(tile, gap)) continue;
          taken.add(key);
          placed.push(tile);
          found.push({ x: tile.x, y: tile.y });
        }
      }
    }
    return found;
  }

  const keys = place(level.keys, 5, 6).map((t) => ({ ...t, taken: false }));
  const lanterns = place(level.lanterns, 4, 7).map((t) => ({ ...t, taken: false }));
  const compass = level.compass ? place(1, 6, 5).map((t) => ({ ...t, taken: false }))[0] || null : null;
  const braziers = place(level.braziers, 8, 9).map((t) => ({ ...t, lit: true }));
  const gems = place(level.gems, 3, 4).map((t) => ({ ...t, taken: false }));

  // Wardens wake far from the start, ideally guarding the exit's approach.
  const wardenSpawns = [];
  const spawnPool = allFloor
    .filter((t) => (distFromStart.get(tileKey(t.x, t.y)) || 0) > exitInfo.distance * 0.55)
    .filter((t) => !taken.has(tileKey(t.x, t.y)));
  rng.shuffle(spawnPool);
  for (const tile of spawnPool) {
    if (wardenSpawns.length >= level.wardens) break;
    if (wardenSpawns.some((s) => Math.abs(s.x - tile.x) + Math.abs(s.y - tile.y) < 10)) continue;
    wardenSpawns.push({ x: tile.x, y: tile.y });
  }

  return {
    cols, rows, grid, start, exit, solution,
    solutionLength: solution.length,
    gates, keys, lanterns, compass, braziers, gems, wardenSpawns,
  };
}

/** Walkability test shared by player, wardens and click-to-move. */
export function isWalkable(maze, x, y, { throughGates = false } = {}) {
  if (x < 0 || y < 0 || x >= maze.cols || y >= maze.rows) return false;
  const tile = maze.grid[y * maze.cols + x];
  if (tile === TILE.FLOOR) return true;
  if (tile === TILE.GATE) {
    if (throughGates) return true;
    const gate = maze.gates.find((g) => g.x === x && g.y === y);
    return Boolean(gate && gate.open);
  }
  return false;
}
