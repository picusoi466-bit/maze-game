// Breadth-first search over the tile grid. One engine serves click-to-move,
// warden patrols, exit placement and the generator's solvability checks, so
// every route the game promises is a route the grid actually allows.

export const DIRECTIONS = [
  { x: 1, y: 0, name: 'east' },
  { x: -1, y: 0, name: 'west' },
  { x: 0, y: 1, name: 'south' },
  { x: 0, y: -1, name: 'north' },
];

export function tileKey(x, y) {
  return y * 4096 + x;
}

/**
 * Shortest path from start to goal as a list of tiles (start excluded, goal
 * included), or null when unreachable. `passable(x, y)` decides what counts
 * as walkable, which is how locked gates stay shut for keyless routes.
 */
export function findPath(cols, rows, passable, start, goal) {
  if (start.x === goal.x && start.y === goal.y) return [];
  const cameFrom = new Map();
  const queue = [{ x: start.x, y: start.y }];
  cameFrom.set(tileKey(start.x, start.y), null);
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    for (const d of DIRECTIONS) {
      const nx = cur.x + d.x;
      const ny = cur.y + d.y;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const key = tileKey(nx, ny);
      if (cameFrom.has(key) || !passable(nx, ny)) continue;
      cameFrom.set(key, cur);
      if (nx === goal.x && ny === goal.y) {
        const path = [];
        let node = { x: nx, y: ny };
        while (node && !(node.x === start.x && node.y === start.y)) {
          path.push(node);
          node = cameFrom.get(tileKey(node.x, node.y));
        }
        return path.reverse();
      }
      queue.push({ x: nx, y: ny });
    }
  }
  return null;
}

/** Distance (in steps) from one tile to every reachable tile. */
export function distanceField(cols, rows, passable, origin) {
  const dist = new Map([[tileKey(origin.x, origin.y), 0]]);
  const queue = [{ x: origin.x, y: origin.y }];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const d0 = dist.get(tileKey(cur.x, cur.y));
    for (const d of DIRECTIONS) {
      const nx = cur.x + d.x;
      const ny = cur.y + d.y;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const key = tileKey(nx, ny);
      if (dist.has(key) || !passable(nx, ny)) continue;
      dist.set(key, d0 + 1);
      queue.push({ x: nx, y: ny });
    }
  }
  return dist;
}

/** The reachable tile farthest from origin — where the exit portal belongs. */
export function farthestTile(cols, rows, passable, origin) {
  const dist = distanceField(cols, rows, passable, origin);
  let best = { x: origin.x, y: origin.y, distance: 0 };
  for (const [key, distance] of dist) {
    if (distance > best.distance) {
      best = { x: key % 4096, y: Math.floor(key / 4096), distance };
    }
  }
  return best;
}
