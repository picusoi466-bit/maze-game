// The minimap: a parchment-dark panel where explored corridors fill in gold
// as the keeper walks, so the map itself is the record of the run. The exit
// appears once discovered — or from the start, once the compass is found.
// Keys, gates and braziers mark themselves after they have been seen.

import { TILE } from './maze-generator.js';
import { tileKey } from './pathfinding.js';

/**
 * Draw the map inside the given rectangle. Returns nothing; the HUD panel
 * around it is the renderer's job.
 */
export function drawMinimap(ctx, rect, maze, keeper, animTime) {
  const { x, y, w, h } = rect;
  ctx.save();
  // Panel backing: near-black blue with a hairline gold frame.
  ctx.fillStyle = '#0a0e22';
  roundRect(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(232,197,120,0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const pad = 8;
  const cell = Math.min((w - pad * 2) / maze.cols, (h - pad * 2) / maze.rows);
  const mapW = cell * maze.cols;
  const mapH = cell * maze.rows;
  const ox = x + (w - mapW) / 2;
  const oy = y + (h - mapH) / 2;

  for (let ty = 0; ty < maze.rows; ty++) {
    for (let tx = 0; tx < maze.cols; tx++) {
      const tile = maze.grid[ty * maze.cols + tx];
      const seen = keeper.explored.has(tileKey(tx, ty));
      const px = ox + tx * cell;
      const py = oy + ty * cell;
      if (!seen) {
        // Unexplored stone is barely a rumour.
        ctx.fillStyle = tile === TILE.WALL ? '#11162e' : '#0d1226';
      } else if (tile === TILE.WALL) {
        ctx.fillStyle = '#39466e';
      } else if (tile === TILE.GATE) {
        const gate = maze.gates.find((g) => g.x === tx && g.y === ty);
        ctx.fillStyle = gate && gate.open ? '#8a6a3b' : '#c98a2d';
      } else {
        ctx.fillStyle = '#e8c578';
      }
      ctx.fillRect(px, py, Math.ceil(cell), Math.ceil(cell));
    }
  }

  const dot = (tx, ty, color, radius) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(ox + (tx + 0.5) * cell, oy + (ty + 0.5) * cell, radius, 0, Math.PI * 2);
    ctx.fill();
  };

  // Seen braziers and unclaimed keys earn a marker; claimed ones vanish.
  for (const brazier of maze.braziers) {
    if (keeper.explored.has(tileKey(brazier.x, brazier.y))) dot(brazier.x, brazier.y, '#ff9a3c', Math.max(2, cell * 0.32));
  }
  for (const key of maze.keys) {
    if (!key.taken && keeper.explored.has(tileKey(key.x, key.y))) dot(key.x, key.y, '#ffe9a8', Math.max(2, cell * 0.3));
  }

  // Exit: a pulsing teal ring once known, a faint rumour with the compass.
  const exitSeen = keeper.explored.has(tileKey(maze.exit.x, maze.exit.y));
  if (exitSeen || keeper.hasCompass) {
    const ex = ox + (maze.exit.x + 0.5) * cell;
    const ey = oy + (maze.exit.y + 0.5) * cell;
    const pulse = 1 + Math.sin(animTime * 4) * 0.25;
    ctx.strokeStyle = '#2ee6c8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ex, ey, Math.max(4, cell * 0.75) * pulse, 0, Math.PI * 2);
    ctx.stroke();
    dot(maze.exit.x, maze.exit.y, '#2ee6c8', Math.max(2.2, cell * 0.34));
  }

  // Start rune and the keeper herself, ringed so she is never lost on the map.
  dot(maze.start.x, maze.start.y, '#9fb4ff', Math.max(2, cell * 0.3));
  const kx = ox + keeper.x * cell;
  const ky = oy + keeper.y * cell;
  ctx.fillStyle = 'rgba(255,217,138,0.35)';
  ctx.beginPath();
  ctx.arc(kx, ky, Math.max(6, cell * 1.15), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff3d6';
  ctx.strokeStyle = '#b97e1e';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(kx, ky, Math.max(3, cell * 0.45), 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** Small rounded-rectangle path helper shared by map and HUD panels. */
export function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}
