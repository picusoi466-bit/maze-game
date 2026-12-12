// The lantern keeper: smooth keyboard movement with wall sliding, click-to-move
// path following, lantern oil that drains and refills, and the explored-tile
// memory that fills the minimap as you go. Positions are in tile units; the
// keeper's centre is (x, y) and a tile (tx, ty) spans [tx, tx+1) x [ty, ty+1).

import { isWalkable } from './maze-generator.js';
import { findPath, tileKey } from './pathfinding.js';

const KEEPER_RADIUS = 0.30;
const WALK_SPEED = 5.2; // tiles per second
const DRY_SPEED = 3.4; // slower when the lantern has run dry

export class LanternKeeper {
  constructor(maze) {
    this.reset(maze);
  }

  reset(maze) {
    this.x = maze.start.x + 0.5;
    this.y = maze.start.y + 0.5;
    this.facing = 0; // radians, for the lantern swing
    this.moving = false;
    this.path = []; // click-to-move waypoints (tile centres)
    this.clickTarget = null;
    this.steps = 0;
    this.lastTile = { x: maze.start.x, y: maze.start.y };
    this.oil = 100;
    this.keysHeld = 0;
    this.lanternsFound = 0;
    this.gemsFound = 0;
    this.hasCompass = false;
    this.explored = new Set();
    this.stepPhase = 0; // drives bobbing and footstep sounds
    this.hurtFlash = 0;
  }

  get tileX() { return Math.floor(this.x); }
  get tileY() { return Math.floor(this.y); }

  /** Light radius in tiles: base flame, widened by lanterns, starved by dry oil. */
  lightRadius() {
    const base = 3.1 + this.lanternsFound * 0.85;
    return this.oil <= 0 ? Math.max(1.6, base * 0.45) : base;
  }

  /** Can the keeper's circle stand at (x, y)? Gates need a key or an open gate. */
  canStand(maze, x, y) {
    const r = KEEPER_RADIUS;
    const corners = [
      [x - r, y - r], [x + r, y - r], [x - r, y + r], [x + r, y + r],
    ];
    return corners.every(([cx, cy]) => {
      const tx = Math.floor(cx);
      const ty = Math.floor(cy);
      if (isWalkable(maze, tx, ty)) return true;
      // A shut gate is passable only while carrying a brass key to spend.
      const gate = maze.gates.find((g) => g.x === tx && g.y === ty && !g.open);
      return Boolean(gate && this.keysHeld > 0);
    });
  }

  /** Plan a click-to-move route; routes may pass gates only with a key in hand. */
  planRoute(maze, goalTile) {
    const passable = (x, y) => isWalkable(maze, x, y)
      || (this.keysHeld > 0 && maze.gates.some((g) => g.x === x && g.y === y && !g.open));
    const path = findPath(maze.cols, maze.rows, passable,
      { x: this.tileX, y: this.tileY }, goalTile);
    if (!path || path.length === 0) {
      this.path = [];
      this.clickTarget = null;
      return false;
    }
    this.path = path;
    this.clickTarget = goalTile;
    return true;
  }

  cancelRoute() {
    this.path = [];
    this.clickTarget = null;
  }

  /**
   * Advance one frame. `input` is a normalised {x, y} wish direction from the
   * keyboard (zero when idle); keyboard input always overrides a click route.
   * Returns event names the caller turns into sound and particles.
   */
  update(maze, input, dt) {
    const events = [];
    let vx = input.x;
    let vy = input.y;
    if (vx !== 0 || vy !== 0) {
      this.cancelRoute();
    } else if (this.path.length > 0) {
      const next = this.path[0];
      const dx = next.x + 0.5 - this.x;
      const dy = next.y + 0.5 - this.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 0.08) {
        this.path.shift();
        if (this.path.length === 0) this.clickTarget = null;
      } else {
        vx = dx / dist;
        vy = dy / dist;
      }
    }

    const speed = this.oil <= 0 ? DRY_SPEED : WALK_SPEED;
    this.moving = vx !== 0 || vy !== 0;
    if (this.moving) {
      this.facing = Math.atan2(vy, vx);
      const stepX = vx * speed * dt;
      const stepY = vy * speed * dt;
      // Axis-separated movement gives natural wall sliding around corners.
      if (this.canStand(maze, this.x + stepX, this.y)) this.x += stepX;
      else if (Math.abs(stepX) > 0.001) events.push('bump');
      if (this.canStand(maze, this.x, this.y + stepY)) this.y += stepY;
      else if (Math.abs(stepY) > 0.001) events.push('bump');
      const before = this.stepPhase;
      this.stepPhase += dt * speed * 1.9;
      if (Math.floor(before) !== Math.floor(this.stepPhase)) events.push('footstep');
    }

    // Count a step each time a new tile is entered — the run's odometer.
    if (this.tileX !== this.lastTile.x || this.tileY !== this.lastTile.y) {
      this.steps += Math.abs(this.tileX - this.lastTile.x) + Math.abs(this.tileY - this.lastTile.y);
      this.lastTile = { x: this.tileX, y: this.tileY };
      events.push('entered-tile');
    }
    if (this.hurtFlash > 0) this.hurtFlash = Math.max(0, this.hurtFlash - dt * 1.6);
    return events;
  }

  /** Mark every tile inside the light radius as explored (the filling map). */
  revealAround(maze) {
    const radius = this.lightRadius() + 0.6;
    const x0 = Math.max(0, Math.floor(this.x - radius));
    const x1 = Math.min(maze.cols - 1, Math.ceil(this.x + radius));
    const y0 = Math.max(0, Math.floor(this.y - radius));
    const y1 = Math.min(maze.rows - 1, Math.ceil(this.y + radius));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - this.x;
        const dy = y + 0.5 - this.y;
        if (dx * dx + dy * dy <= radius * radius) this.explored.add(tileKey(x, y));
      }
    }
  }

  /** Fraction of the maze's floor the keeper has seen — shown on the HUD. */
  exploredFraction(maze) {
    let floor = 0;
    let seen = 0;
    for (let y = 0; y < maze.rows; y++) {
      for (let x = 0; x < maze.cols; x++) {
        if (maze.grid[y * maze.cols + x] !== 0) {
          floor++;
          if (this.explored.has(tileKey(x, y))) seen++;
        }
      }
    }
    return floor === 0 ? 0 : seen / floor;
  }
}
