// The warden: a shadow that patrols the deep levels. It wanders corridor to
// corridor, but if your lantern light touches it, it gives chase along real
// paths. Its touch costs ten seconds and banishes you back to the last
// brazier you lit — a wrong turn made expensive, never a sudden game over.

import { isWalkable } from './maze-generator.js';
import { findPath } from './pathfinding.js';
import { SeededRandom } from './seeded-random.js';

const SIGHT_RADIUS = 4.5; // tiles; lantern light betrays you
const TOUCH_RADIUS = 0.55;
const REPATH_SECONDS = 0.45;

export class Warden {
  constructor(spawn, speed, seed) {
    this.x = spawn.x + 0.5;
    this.y = spawn.y + 0.5;
    this.speed = speed;
    this.rng = new SeededRandom(seed);
    this.path = [];
    this.repathTimer = 0;
    this.chasing = false;
    this.cooldown = 0; // brief mercy after a touch
    this.wobble = this.rng.next() * Math.PI * 2;
  }

  get tileX() { return Math.floor(this.x); }
  get tileY() { return Math.floor(this.y); }

  /** Pick a wandering destination: a random reachable tile a good walk away. */
  chooseWanderGoal(maze) {
    for (let attempt = 0; attempt < 24; attempt++) {
      const x = this.rng.int(1, maze.cols - 2);
      const y = this.rng.int(1, maze.rows - 2);
      if (!isWalkable(maze, x, y)) continue;
      if (Math.abs(x - this.tileX) + Math.abs(y - this.tileY) < 6) continue;
      const path = findPath(maze.cols, maze.rows,
        (px, py) => isWalkable(maze, px, py),
        { x: this.tileX, y: this.tileY }, { x, y });
      if (path && path.length > 4) return path;
    }
    return [];
  }

  /**
   * Advance the patrol. Returns 'touched' on the frame it catches the keeper,
   * 'spotted' when a chase begins, otherwise null.
   */
  update(maze, keeper, dt) {
    this.wobble += dt * 3;
    if (this.cooldown > 0) this.cooldown -= dt;
    const distToKeeper = Math.hypot(keeper.x - this.x, keeper.y - this.y);
    const wasChasing = this.chasing;
    this.chasing = distToKeeper < SIGHT_RADIUS && this.cooldown <= 0;

    this.repathTimer -= dt;
    if (this.chasing && this.repathTimer <= 0) {
      this.repathTimer = REPATH_SECONDS;
      const path = findPath(maze.cols, maze.rows,
        (px, py) => isWalkable(maze, px, py),
        { x: this.tileX, y: this.tileY },
        { x: keeper.tileX, y: keeper.tileY });
      if (path) this.path = path;
    } else if (!this.chasing && this.path.length === 0) {
      this.path = this.chooseWanderGoal(maze);
    }

    if (this.path.length > 0) {
      const next = this.path[0];
      const dx = next.x + 0.5 - this.x;
      const dy = next.y + 0.5 - this.y;
      const dist = Math.hypot(dx, dy);
      const pace = this.speed * (this.chasing ? 1 : 0.62);
      if (dist < 0.07) {
        this.path.shift();
      } else {
        const move = Math.min(dist, pace * dt);
        this.x += (dx / dist) * move;
        this.y += (dy / dist) * move;
      }
    }

    if (this.cooldown <= 0 && distToKeeper < TOUCH_RADIUS) {
      this.cooldown = 3;
      this.chasing = false;
      this.path = [];
      return 'touched';
    }
    if (this.chasing && !wasChasing) return 'spotted';
    return null;
  }
}
