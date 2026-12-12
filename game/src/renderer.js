// Rendering Lanterndeep: raised stone walls with cracks and moss, warm floors
// where the lantern has been, a radial pool of light around the keeper, the
// teal exit portal leaking its glow through the dark, and the HUD panel with
// the filling minimap, clock, step counter, oil gauge and compass dial.
// Everything is drawn with canvas paths — no image files anywhere.

import { TILE } from './maze-generator.js';
import { tileKey } from './pathfinding.js';
import { tileHash } from './seeded-random.js';
import { formatClock } from './levels.js';
import { drawMinimap, roundRect } from './minimap.js';

export const VIEW = { width: 1280, height: 800 };
export const MAZE_RECT = { x: 24, y: 84, w: 888, h: 688 };
export const PANEL_RECT = { x: 928, y: 84, w: 328, h: 688 };

export const PALETTE = {
  ink: '#070a18',
  panel: '#101736',
  panelEdge: 'rgba(232,197,120,0.45)',
  parchment: '#f0e3c0',
  dimText: '#9aa3c7',
  gold: '#e8c578',
  amber: '#ffb35c',
  teal: '#2ee6c8',
  danger: '#ff7a6b',
};

/** Pixel transform fitting the whole maze inside MAZE_RECT, centred. */
export function mazeTransform(maze) {
  const cell = Math.min(MAZE_RECT.w / maze.cols, MAZE_RECT.h / maze.rows);
  return {
    cell,
    ox: MAZE_RECT.x + (MAZE_RECT.w - cell * maze.cols) / 2,
    oy: MAZE_RECT.y + (MAZE_RECT.h - cell * maze.rows) / 2,
  };
}

/** Inverse of mazeTransform for mouse clicks; null outside the maze. */
export function pixelToTile(maze, px, py) {
  const { cell, ox, oy } = mazeTransform(maze);
  const tx = Math.floor((px - ox) / cell);
  const ty = Math.floor((py - oy) / cell);
  if (tx < 0 || ty < 0 || tx >= maze.cols || ty >= maze.rows) return null;
  return { x: tx, y: ty };
}

function drawBackdrop(ctx) {
  const gradient = ctx.createRadialGradient(640, 380, 120, 640, 400, 900);
  gradient.addColorStop(0, '#16204a');
  gradient.addColorStop(0.55, '#0b1026');
  gradient.addColorStop(1, '#05070f');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // A few drifting dust motes in the dark beyond the maze.
  ctx.fillStyle = 'rgba(232,197,120,0.25)';
  for (let i = 0; i < 40; i++) {
    const x = tileHash(i, 3, 11) * VIEW.width;
    const y = tileHash(i, 7, 13) * VIEW.height;
    ctx.fillRect(x, y, 2, 2);
  }
}

function drawTopBar(ctx, state) {
  ctx.save();
  ctx.fillStyle = 'rgba(7,10,24,0.72)';
  ctx.fillRect(0, 0, VIEW.width, 72);
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.beginPath();
  ctx.moveTo(0, 72.5);
  ctx.lineTo(VIEW.width, 72.5);
  ctx.stroke();

  drawLanternIcon(ctx, 44, 36, 15, state.animTime);
  ctx.fillStyle = PALETTE.parchment;
  ctx.font = '700 30px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('LANTERNDEEP', 70, 37);

  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = '600 21px Georgia, serif';
  ctx.fillText(`Level ${state.levelIndex + 1} of 5 — ${state.level.name}`, 640, 30);
  ctx.fillStyle = PALETTE.dimText;
  ctx.font = 'italic 14px Georgia, serif';
  ctx.fillText(state.level.tagline, 640, 54);

  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.parchment;
  ctx.font = '700 26px "Courier New", monospace';
  ctx.fillText(formatClock(state.elapsed), 1252, 30);
  ctx.fillStyle = PALETTE.dimText;
  ctx.font = '13px Georgia, serif';
  ctx.fillText(state.muted ? 'muted (M) · pause (P)' : 'sound on (M) · pause (P)', 1252, 55);
  ctx.restore();
}

/** One stone wall block: shadowed base, lit top face, cracks, occasional moss. */
function drawWallTile(ctx, px, py, cell, tx, ty, seen) {
  const inset = Math.max(1, cell * 0.045);
  if (!seen) {
    // Unexplored stone is a cold silhouette: the maze's shape is a rumour the
    // keeper can plan around, but only explored stone earns colour and light.
    ctx.fillStyle = '#182146';
    ctx.fillRect(px, py, cell, cell);
    ctx.fillStyle = '#212c58';
    ctx.fillRect(px + inset, py + inset, cell - inset * 2, cell - inset * 2);
    return;
  }
  // Drop shadow onto the floor below, then the block itself.
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(px + cell * 0.06, py + cell * 0.14, cell, cell * 0.92);
  const body = ctx.createLinearGradient(px, py, px, py + cell);
  body.addColorStop(0, '#4a5c92');
  body.addColorStop(0.72, '#33436e');
  body.addColorStop(1, '#232f52');
  ctx.fillStyle = body;
  roundRect(ctx, px + inset, py + inset, cell - inset * 2, cell - inset * 2, cell * 0.14);
  ctx.fill();
  // Lit top face.
  ctx.fillStyle = 'rgba(190,205,255,0.20)';
  roundRect(ctx, px + inset * 1.6, py + inset * 1.4, cell - inset * 3.2, cell * 0.34, cell * 0.1);
  ctx.fill();
  // Deterministic cracks and moss so walls feel quarried, not tiled.
  const crack = tileHash(tx, ty, 21);
  if (crack > 0.62) {
    ctx.strokeStyle = 'rgba(10,14,32,0.55)';
    ctx.lineWidth = Math.max(1, cell * 0.035);
    ctx.beginPath();
    const cx = px + cell * (0.25 + crack * 0.4);
    ctx.moveTo(cx, py + cell * 0.18);
    ctx.lineTo(cx - cell * 0.08, py + cell * 0.42);
    ctx.lineTo(cx + cell * 0.06, py + cell * 0.62);
    ctx.lineTo(cx - cell * 0.03, py + cell * 0.82);
    ctx.stroke();
  }
  if (tileHash(tx, ty, 33) > 0.78) {
    ctx.fillStyle = 'rgba(94,168,110,0.5)';
    ctx.beginPath();
    ctx.arc(px + cell * 0.78, py + cell * 0.8, cell * 0.13, 0, Math.PI * 2);
    ctx.arc(px + cell * 0.66, py + cell * 0.86, cell * 0.09, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** One floor tile: warm flagstone where explored, cold rumour where not. */
function drawFloorTile(ctx, px, py, cell, tx, ty, seen) {
  if (!seen) {
    ctx.fillStyle = (tx + ty) % 2 === 0 ? '#0c1128' : '#0a0f24';
    ctx.fillRect(px, py, cell, cell);
    return;
  }
  const warm = (tx + ty) % 2 === 0;
  ctx.fillStyle = warm ? '#5d4966' : '#513f5c';
  ctx.fillRect(px, py, cell, cell);
  ctx.strokeStyle = 'rgba(16,12,28,0.5)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, cell - 1, cell - 1);
  if (tileHash(tx, ty, 47) > 0.8) {
    ctx.fillStyle = 'rgba(240,227,192,0.13)';
    ctx.beginPath();
    ctx.arc(px + cell * (0.3 + tileHash(tx, ty, 48) * 0.4), py + cell * 0.6, cell * 0.07, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** A locked gate: iron bars, brass frame, padlock. Open gates slump aside. */
function drawGate(ctx, px, py, cell, gate, seen, animTime) {
  drawFloorTile(ctx, px, py, cell, gate.x, gate.y, seen);
  if (!seen) return;
  ctx.save();
  if (gate.open) ctx.globalAlpha = 0.45;
  ctx.strokeStyle = '#c98a2d';
  ctx.lineWidth = Math.max(2, cell * 0.09);
  ctx.strokeRect(px + cell * 0.12, py + cell * 0.08, cell * 0.76, cell * 0.84);
  ctx.strokeStyle = '#d7deef';
  ctx.lineWidth = Math.max(1.6, cell * 0.07);
  for (const fx of [0.3, 0.5, 0.7]) {
    ctx.beginPath();
    ctx.moveTo(px + cell * fx, py + cell * 0.1);
    ctx.lineTo(px + cell * fx, py + cell * 0.9);
    ctx.stroke();
  }
  if (!gate.open) {
    const glow = 0.75 + Math.sin(animTime * 3) * 0.25;
    ctx.fillStyle = `rgba(255,217,138,${glow})`;
    roundRect(ctx, px + cell * 0.38, py + cell * 0.42, cell * 0.24, cell * 0.26, cell * 0.05);
    ctx.fill();
    ctx.fillStyle = '#5a3d10';
    ctx.beginPath();
    ctx.arc(px + cell * 0.5, py + cell * 0.55, cell * 0.045, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawMazeTiles(ctx, state, t) {
  const { maze, keeper } = state;
  // Maze plinth.
  ctx.fillStyle = 'rgba(4,6,16,0.85)';
  roundRect(ctx, MAZE_RECT.x - 6, MAZE_RECT.y - 6, MAZE_RECT.w + 12, MAZE_RECT.h + 12, 12);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1;
  ctx.stroke();

  for (let ty = 0; ty < maze.rows; ty++) {
    for (let tx = 0; tx < maze.cols; tx++) {
      const tile = maze.grid[ty * maze.cols + tx];
      const seen = keeper.explored.has(tileKey(tx, ty));
      const px = t.ox + tx * t.cell;
      const py = t.oy + ty * t.cell;
      if (tile === TILE.WALL) drawWallTile(ctx, px, py, t.cell, tx, ty, seen);
      else if (tile === TILE.GATE) {
        const gate = maze.gates.find((g) => g.x === tx && g.y === ty);
        drawGate(ctx, px, py, t.cell, gate, seen, state.animTime);
      } else drawFloorTile(ctx, px, py, t.cell, tx, ty, seen);
    }
  }

  // Click-to-move route: a dotted trail of lantern sparks to the target.
  if (keeper.path.length > 0) {
    ctx.save();
    ctx.fillStyle = 'rgba(255,217,138,0.85)';
    let prev = { x: keeper.x, y: keeper.y };
    for (const node of keeper.path) {
      const nx = node.x + 0.5;
      const ny = node.y + 0.5;
      const steps = 3;
      for (let i = 1; i <= steps; i++) {
        const fx = prev.x + (nx - prev.x) * (i / steps);
        const fy = prev.y + (ny - prev.y) * (i / steps);
        ctx.beginPath();
        ctx.arc(t.ox + fx * t.cell, t.oy + fy * t.cell, Math.max(1.6, t.cell * 0.07), 0, Math.PI * 2);
        ctx.fill();
      }
      prev = { x: nx, y: ny };
    }
    if (keeper.clickTarget) {
      const cx = t.ox + (keeper.clickTarget.x + 0.5) * t.cell;
      const cy = t.oy + (keeper.clickTarget.y + 0.5) * t.cell;
      const pulse = 1 + Math.sin(state.animTime * 6) * 0.18;
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, t.cell * 0.34 * pulse, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
}

/** The exit portal: a teal arch with a swirling core. Its glow leaks through
 *  unexplored dark as a beacon — the way out is always worth finding. */
function drawExitPortal(ctx, state, t) {
  const { maze, keeper } = state;
  const cx = t.ox + (maze.exit.x + 0.5) * t.cell;
  const cy = t.oy + (maze.exit.y + 0.5) * t.cell;
  const seen = keeper.explored.has(tileKey(maze.exit.x, maze.exit.y));
  const pulse = 0.85 + Math.sin(state.animTime * 3.2) * 0.15;

  const beacon = ctx.createRadialGradient(cx, cy, 2, cx, cy, t.cell * (seen ? 2.4 : 1.7) * pulse);
  beacon.addColorStop(0, seen ? 'rgba(46,230,200,0.55)' : 'rgba(46,230,200,0.5)');
  beacon.addColorStop(1, 'rgba(46,230,200,0)');
  ctx.fillStyle = beacon;
  ctx.beginPath();
  ctx.arc(cx, cy, t.cell * 2.4 * pulse, 0, Math.PI * 2);
  ctx.fill();
  if (!seen) {
    // A rising column of sparks marks the rumour of the way out.
    ctx.fillStyle = 'rgba(46,230,200,0.8)';
    for (let i = 0; i < 3; i++) {
      const rise = ((state.animTime * 0.7 + i / 3) % 1) * t.cell * 1.1;
      ctx.globalAlpha = 1 - rise / (t.cell * 1.1);
      ctx.beginPath();
      ctx.arc(cx + Math.sin(state.animTime * 2 + i * 2.1) * t.cell * 0.16, cy - rise, Math.max(1.6, t.cell * 0.06), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    return;
  }

  ctx.save();
  ctx.translate(cx, cy);
  const r = t.cell * 0.46;
  // Stone arch.
  ctx.strokeStyle = '#9fb4d8';
  ctx.lineWidth = Math.max(2.5, t.cell * 0.13);
  ctx.beginPath();
  ctx.arc(0, r * 0.25, r, Math.PI, 0);
  ctx.moveTo(-r, r * 0.25);
  ctx.lineTo(-r, r * 1.05);
  ctx.moveTo(r, r * 0.25);
  ctx.lineTo(r, r * 1.05);
  ctx.stroke();
  // Swirling core.
  const core = ctx.createRadialGradient(0, 0, 1, 0, 0, r);
  core.addColorStop(0, '#eafffb');
  core.addColorStop(0.45, '#2ee6c8');
  core.addColorStop(1, 'rgba(18,120,110,0.15)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.ellipse(0, r * 0.28, r * 0.78, r * 0.95, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(234,255,251,0.85)';
  ctx.lineWidth = Math.max(1.4, t.cell * 0.05);
  for (let arm = 0; arm < 3; arm++) {
    const a0 = state.animTime * 2.4 + arm * (Math.PI * 2 / 3);
    ctx.beginPath();
    ctx.arc(0, r * 0.28, r * 0.5, a0, a0 + 1.5);
    ctx.stroke();
  }
  ctx.restore();
}

/** Small drawn icons, shared by the maze, HUD and title screen. */
export function drawLanternIcon(ctx, cx, cy, size, animTime = 0) {
  const flicker = 0.85 + Math.sin(animTime * 9) * 0.1 + Math.sin(animTime * 23) * 0.05;
  const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, size * 2.1 * flicker);
  glow.addColorStop(0, 'rgba(255,190,90,0.75)');
  glow.addColorStop(1, 'rgba(255,150,50,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 2.1 * flicker, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8a6a3b';
  ctx.lineWidth = Math.max(1.4, size * 0.12);
  ctx.beginPath();
  ctx.arc(cx, cy - size * 0.78, size * 0.34, Math.PI, 0);
  ctx.stroke();
  ctx.fillStyle = '#3a2c14';
  roundRect(ctx, cx - size * 0.42, cy - size * 0.62, size * 0.84, size * 1.24, size * 0.14);
  ctx.fill();
  ctx.fillStyle = '#ffd98a';
  roundRect(ctx, cx - size * 0.28, cy - size * 0.44, size * 0.56, size * 0.88, size * 0.1);
  ctx.fill();
  ctx.fillStyle = '#fff3d6';
  ctx.beginPath();
  ctx.ellipse(cx, cy + size * 0.05, size * 0.14, size * 0.3 * flicker, 0, 0, Math.PI * 2);
  ctx.fill();
}

export function drawKeyIcon(ctx, cx, cy, size, animTime = 0) {
  ctx.save();
  ctx.translate(cx, cy + Math.sin(animTime * 3) * size * 0.08);
  ctx.rotate(-0.6);
  ctx.strokeStyle = '#ffd98a';
  ctx.fillStyle = '#ffd98a';
  ctx.lineWidth = Math.max(2, size * 0.16);
  ctx.beginPath();
  ctx.arc(-size * 0.42, 0, size * 0.34, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-size * 0.1, 0);
  ctx.lineTo(size * 0.72, 0);
  ctx.stroke();
  ctx.fillRect(size * 0.42, 0, size * 0.14, size * 0.34);
  ctx.fillRect(size * 0.66, 0, size * 0.14, size * 0.44);
  ctx.restore();
}

export function drawGemIcon(ctx, cx, cy, size, animTime = 0) {
  const bob = Math.sin(animTime * 2.6 + cx) * size * 0.08;
  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.fillStyle = '#7ee8fa';
  ctx.beginPath();
  ctx.moveTo(0, -size * 0.62);
  ctx.lineTo(size * 0.5, -size * 0.12);
  ctx.lineTo(0, size * 0.68);
  ctx.lineTo(-size * 0.5, -size * 0.12);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.moveTo(0, -size * 0.62);
  ctx.lineTo(size * 0.5, -size * 0.12);
  ctx.lineTo(0, -size * 0.12);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawCompassIcon(ctx, cx, cy, size, angle) {
  ctx.save();
  ctx.fillStyle = '#1c2447';
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, size, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = PALETTE.dimText;
  ctx.font = `700 ${Math.max(9, size * 0.42)}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('N', cx, cy - size * 0.68);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.fillStyle = PALETTE.teal;
  ctx.beginPath();
  ctx.moveTo(size * 0.72, 0);
  ctx.lineTo(-size * 0.2, -size * 0.2);
  ctx.lineTo(-size * 0.2, size * 0.2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = PALETTE.gold;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.13, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBrazier(ctx, cx, cy, cell, animTime, seen) {
  if (!seen) {
    const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, cell * 1.1);
    glow.addColorStop(0, 'rgba(255,140,60,0.28)');
    glow.addColorStop(1, 'rgba(255,140,60,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, cell * 1.1, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.fillStyle = '#2c2118';
  ctx.beginPath();
  ctx.moveTo(cx - cell * 0.34, cy + cell * 0.1);
  ctx.lineTo(cx + cell * 0.34, cy + cell * 0.1);
  ctx.lineTo(cx + cell * 0.18, cy + cell * 0.38);
  ctx.lineTo(cx - cell * 0.18, cy + cell * 0.38);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#57402a';
  ctx.lineWidth = Math.max(1.6, cell * 0.06);
  ctx.beginPath();
  ctx.moveTo(cx - cell * 0.16, cy + cell * 0.38);
  ctx.lineTo(cx - cell * 0.22, cy + cell * 0.48);
  ctx.moveTo(cx + cell * 0.16, cy + cell * 0.38);
  ctx.lineTo(cx + cell * 0.22, cy + cell * 0.48);
  ctx.stroke();
  const flicker = 0.85 + Math.sin(animTime * 11 + cx) * 0.16;
  for (const [fx, scale, color] of [[-0.14, 0.7, '#ff7a2d'], [0.13, 0.8, '#ff9a3c'], [0, 1, '#ffd98a']]) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(cx + cell * fx, cy - cell * 0.08 * scale, cell * 0.13 * scale, cell * 0.3 * scale * flicker, fx * 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawItems(ctx, state, t) {
  const { maze, keeper } = state;
  const centre = (tile) => [t.ox + (tile.x + 0.5) * t.cell, t.oy + (tile.y + 0.5) * t.cell];
  const seen = (tile) => keeper.explored.has(tileKey(tile.x, tile.y));

  for (const brazier of maze.braziers) {
    const [cx, cy] = centre(brazier);
    drawBrazier(ctx, cx, cy, t.cell, state.animTime, seen(brazier));
  }
  for (const gem of maze.gems) {
    if (gem.taken || !seen(gem)) continue;
    const [cx, cy] = centre(gem);
    drawGemIcon(ctx, cx, cy, t.cell * 0.34, state.animTime);
  }
  for (const lantern of maze.lanterns) {
    if (lantern.taken || !seen(lantern)) continue;
    const [cx, cy] = centre(lantern);
    drawLanternIcon(ctx, cx, cy, t.cell * 0.34, state.animTime);
  }
  for (const key of maze.keys) {
    if (key.taken || !seen(key)) continue;
    const [cx, cy] = centre(key);
    drawKeyIcon(ctx, cx, cy, t.cell * 0.4, state.animTime);
  }
  if (maze.compass && !maze.compass.taken && seen(maze.compass)) {
    const [cx, cy] = centre(maze.compass);
    const angle = Math.atan2(maze.exit.y - maze.compass.y, maze.exit.x - maze.compass.x);
    drawCompassIcon(ctx, cx, cy, t.cell * 0.36, angle);
  }
  // Start rune.
  const [sx, sy] = centre(maze.start);
  ctx.strokeStyle = 'rgba(159,180,255,0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(sx, sy, t.cell * 0.34, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(159,180,255,0.8)';
  ctx.font = `700 ${Math.max(9, t.cell * 0.34)}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('S', sx, sy + 1);
}

/** The keeper: hooded cloak, swinging lantern, soft shadow, hurt flash. */
function drawKeeper(ctx, state, t) {
  const { keeper } = state;
  const cx = t.ox + keeper.x * t.cell;
  const bob = keeper.moving ? Math.abs(Math.sin(keeper.stepPhase * Math.PI)) * t.cell * 0.05 : 0;
  const cy = t.oy + keeper.y * t.cell - bob;
  const r = t.cell * 0.42;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + r * 0.95, r * 0.85, r * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloak.
  const cloak = ctx.createLinearGradient(cx, cy - r, cx, cy + r);
  cloak.addColorStop(0, '#8a4b6e');
  cloak.addColorStop(1, '#4c2740');
  ctx.fillStyle = keeper.hurtFlash > 0.4 ? '#c94f4f' : cloak;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 1.05);
  ctx.quadraticCurveTo(cx + r * 1.05, cy - r * 0.2, cx + r * 0.8, cy + r * 1.0);
  ctx.quadraticCurveTo(cx, cy + r * 0.72, cx - r * 0.8, cy + r * 1.0);
  ctx.quadraticCurveTo(cx - r * 1.05, cy - r * 0.2, cx, cy - r * 1.05);
  ctx.fill();
  // Hood and face in shadow, two bright eyes toward the facing direction.
  ctx.fillStyle = '#33182b';
  ctx.beginPath();
  ctx.arc(cx, cy - r * 0.42, r * 0.52, 0, Math.PI * 2);
  ctx.fill();
  const lookX = Math.cos(keeper.facing) * r * 0.16;
  const lookY = Math.sin(keeper.facing) * r * 0.1;
  ctx.fillStyle = '#ffe9a8';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(cx + side * r * 0.2 + lookX, cy - r * 0.42 + lookY, Math.max(1.4, r * 0.09), 0, Math.PI * 2);
    ctx.fill();
  }
  // Scarf knot.
  ctx.fillStyle = '#e8c578';
  ctx.beginPath();
  ctx.arc(cx, cy + r * 0.08, r * 0.17, 0, Math.PI * 2);
  ctx.fill();
  // Lantern held out toward the facing side, swinging with each step.
  const swing = Math.sin(keeper.stepPhase * Math.PI) * 0.35;
  const handAngle = keeper.facing + 0.85 + swing * 0.4;
  const lx = cx + Math.cos(handAngle) * r * 1.25;
  const ly = cy + Math.sin(handAngle) * r * 0.8 + r * 0.25;
  ctx.strokeStyle = '#33182b';
  ctx.lineWidth = Math.max(2, r * 0.16);
  ctx.beginPath();
  ctx.moveTo(cx, cy + r * 0.1);
  ctx.lineTo(lx, ly - r * 0.3);
  ctx.stroke();
  drawLanternIcon(ctx, lx, ly, Math.max(7, r * 0.62), state.animTime);
  ctx.restore();
}

/** The warden: a horned shadow with violet eyes; only its eyes show in the dark. */
function drawWarden(ctx, state, t, warden) {
  const { keeper } = state;
  const cx = t.ox + warden.x * t.cell;
  const cy = t.oy + warden.y * t.cell;
  const dist = Math.hypot(warden.x - keeper.x, warden.y - keeper.y);
  const visible = dist < keeper.lightRadius() + 1.2;
  const r = t.cell * 0.42;
  ctx.save();
  if (visible) {
    const body = ctx.createRadialGradient(cx, cy - r * 0.3, 2, cx, cy, r * 1.5);
    body.addColorStop(0, 'rgba(70,44,110,0.95)');
    body.addColorStop(1, 'rgba(18,10,36,0.9)');
    ctx.fillStyle = body;
    ctx.beginPath();
    const wobble = Math.sin(warden.wobble) * r * 0.08;
    ctx.moveTo(cx, cy - r * 1.25 + wobble);
    ctx.quadraticCurveTo(cx + r * 1.1, cy - r * 0.3, cx + r * 0.75, cy + r * 1.05);
    ctx.quadraticCurveTo(cx + r * 0.3, cy + r * 0.7, cx, cy + r * 1.1);
    ctx.quadraticCurveTo(cx - r * 0.3, cy + r * 0.7, cx - r * 0.75, cy + r * 1.05);
    ctx.quadraticCurveTo(cx - r * 1.1, cy - r * 0.3, cx, cy - r * 1.25 + wobble);
    ctx.fill();
    // Horns.
    ctx.strokeStyle = '#cbb8ff';
    ctx.lineWidth = Math.max(2, r * 0.14);
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx + side * r * 0.45, cy - r * 1.0);
      ctx.quadraticCurveTo(cx + side * r * 0.95, cy - r * 1.35, cx + side * r * 0.8, cy - r * 0.75);
      ctx.stroke();
    }
  }
  // Eyes burn through darkness at any range — a warning, and a landmark.
  const eyeGlow = visible || dist < 9 ? 1 : 0.35;
  ctx.fillStyle = `rgba(196,141,255,${eyeGlow})`;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(cx + side * r * 0.3, cy - r * 0.45, Math.max(1.6, r * 0.13), Math.max(2.2, r * 0.2), side * 0.35, 0, Math.PI * 2);
    ctx.fill();
  }
  if (warden.chasing && visible) {
    ctx.fillStyle = PALETTE.danger;
    ctx.font = `700 ${Math.max(12, t.cell * 0.5)}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.fillText('!', cx, cy - r * 1.75);
  }
  ctx.restore();
}

/** Warm pool of lantern light, plus a darkness falloff beyond it. Explored
 *  stone stays readable in the gloom; the light is where you truly are. */
function drawLightAndFog(ctx, state, t) {
  const { keeper } = state;
  const cx = t.ox + keeper.x * t.cell;
  const cy = t.oy + keeper.y * t.cell;
  const radius = keeper.lightRadius() * t.cell;
  ctx.save();
  ctx.beginPath();
  ctx.rect(MAZE_RECT.x - 6, MAZE_RECT.y - 6, MAZE_RECT.w + 12, MAZE_RECT.h + 12);
  ctx.clip();
  const warm = ctx.createRadialGradient(cx, cy, 4, cx, cy, radius);
  warm.addColorStop(0, 'rgba(255,205,120,0.34)');
  warm.addColorStop(0.55, 'rgba(255,170,80,0.16)');
  warm.addColorStop(1, 'rgba(255,150,60,0)');
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = warm;
  ctx.fillRect(MAZE_RECT.x - 6, MAZE_RECT.y - 6, MAZE_RECT.w + 12, MAZE_RECT.h + 12);
  ctx.globalCompositeOperation = 'source-over';
  const gloom = ctx.createRadialGradient(cx, cy, radius * 0.55, cx, cy, radius * 2.1);
  gloom.addColorStop(0, 'rgba(3,5,16,0)');
  gloom.addColorStop(1, 'rgba(3,5,16,0.42)');
  ctx.fillStyle = gloom;
  ctx.fillRect(MAZE_RECT.x - 6, MAZE_RECT.y - 6, MAZE_RECT.w + 12, MAZE_RECT.h + 12);
  if (keeper.hurtFlash > 0) {
    ctx.fillStyle = `rgba(220,60,50,${keeper.hurtFlash * 0.22})`;
    ctx.fillRect(MAZE_RECT.x - 6, MAZE_RECT.y - 6, MAZE_RECT.w + 12, MAZE_RECT.h + 12);
  }
  ctx.restore();
}

function hudStat(ctx, x, y, label, value, color = PALETTE.parchment) {
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.dimText;
  ctx.font = '700 11px Georgia, serif';
  ctx.fillText(label, x, y);
  ctx.fillStyle = color;
  ctx.font = '700 24px Georgia, serif';
  ctx.fillText(value, x, y + 26);
}

/** Right-hand panel: minimap, run statistics, oil gauge, compass, controls. */
function drawHudPanel(ctx, state) {
  const { x, y, w, h } = PANEL_RECT;
  const { keeper, maze, level } = state;
  ctx.save();
  ctx.fillStyle = 'rgba(16,23,54,0.92)';
  roundRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1;
  ctx.stroke();

  const innerX = x + 18;
  const innerW = w - 36;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = '700 15px Georgia, serif';
  ctx.fillText('MAP — FILLS AS YOU EXPLORE', innerX, y + 30);
  const exploredPct = Math.round(keeper.exploredFraction(maze) * 100);
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.parchment;
  ctx.fillText(`${exploredPct}%`, x + w - 18, y + 30);
  drawMinimap(ctx, { x: innerX, y: y + 42, w: innerW, h: 218 }, maze, keeper, state.animTime);

  const statsY = y + 292;
  hudStat(ctx, innerX, statsY, 'TIME', formatClock(state.elapsed));
  hudStat(ctx, innerX + 150, statsY, 'STEPS', String(keeper.steps));
  hudStat(ctx, innerX, statsY + 58, 'GEMS', `${keeper.gemsFound} / ${level.gems}`, '#7ee8fa');
  hudStat(ctx, innerX + 150, statsY + 58, 'KEYS HELD', String(keeper.keysHeld), '#ffd98a');
  hudStat(ctx, innerX, statsY + 116, 'LANTERNS', `${keeper.lanternsFound} found`, PALETTE.amber);
  const best = state.bestTimes[state.levelIndex];
  hudStat(ctx, innerX + 150, statsY + 116, 'BEST / PAR',
    `${best ? formatClock(best) : '—'} / ${formatClock(level.parSeconds)}`, PALETTE.dimText);

  // Lantern oil gauge: the cost of wandering. Braziers refill it.
  const oilY = statsY + 168;
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.dimText;
  ctx.font = '700 11px Georgia, serif';
  ctx.fillText(keeper.oil <= 0 ? 'LANTERN OIL — DRY! FIND A BRAZIER' : 'LANTERN OIL', innerX, oilY);
  ctx.fillStyle = '#0a0e22';
  roundRect(ctx, innerX, oilY + 8, innerW, 16, 8);
  ctx.fill();
  const oilFrac = Math.max(0, Math.min(1, keeper.oil / 100));
  const oilGradient = ctx.createLinearGradient(innerX, 0, innerX + innerW, 0);
  oilGradient.addColorStop(0, '#ff7a2d');
  oilGradient.addColorStop(1, '#ffd98a');
  ctx.fillStyle = keeper.oil < 25 ? PALETTE.danger : oilGradient;
  if (oilFrac > 0.01) {
    roundRect(ctx, innerX + 2, oilY + 10, (innerW - 4) * oilFrac, 12, 6);
    ctx.fill();
  }
  ctx.strokeStyle = PALETTE.panelEdge;
  roundRect(ctx, innerX, oilY + 8, innerW, 16, 8);
  ctx.stroke();

  // Compass dial, or the promise of one.
  const compassY = oilY + 62;
  if (keeper.hasCompass) {
    const angle = Math.atan2((maze.exit.y + 0.5) - keeper.y, (maze.exit.x + 0.5) - keeper.x);
    drawCompassIcon(ctx, innerX + 30, compassY + 8, 28, angle);
    ctx.fillStyle = PALETTE.parchment;
    ctx.font = '600 15px Georgia, serif';
    ctx.fillText('Compass needle', innerX + 72, compassY);
    ctx.fillStyle = PALETTE.dimText;
    ctx.font = '13px Georgia, serif';
    ctx.fillText('points to the exit portal', innerX + 72, compassY + 20);
  } else if (level.compass) {
    ctx.fillStyle = PALETTE.dimText;
    ctx.font = 'italic 14px Georgia, serif';
    ctx.fillText('A compass sleeps somewhere in the dark…', innerX, compassY + 12);
  } else {
    ctx.fillStyle = PALETTE.dimText;
    ctx.font = 'italic 14px Georgia, serif';
    ctx.fillText('Follow the teal glow to the way out.', innerX, compassY + 12);
  }

  // Controls footer.
  ctx.strokeStyle = 'rgba(232,197,120,0.25)';
  ctx.beginPath();
  ctx.moveTo(innerX, y + h - 86);
  ctx.lineTo(x + w - 18, y + h - 86);
  ctx.stroke();
  ctx.fillStyle = PALETTE.dimText;
  ctx.font = '13.5px Georgia, serif';
  const lines = [
    'WASD / arrows — walk      Click — pathfind there',
    'P / Esc — pause      R — restart level      M — mute',
  ];
  lines.forEach((line, i) => ctx.fillText(line, innerX, y + h - 58 + i * 22));
  ctx.restore();
}

/** Transient toast along the bottom of the maze (pickups, penalties, hints). */
function drawMessage(ctx, state) {
  if (!state.message || state.messageTimer <= 0) return;
  ctx.save();
  ctx.font = '600 19px Georgia, serif';
  const width = ctx.measureText(state.message).width + 44;
  const x = MAZE_RECT.x + (MAZE_RECT.w - width) / 2;
  const y = MAZE_RECT.y + MAZE_RECT.h - 52;
  ctx.globalAlpha = Math.min(1, state.messageTimer);
  ctx.fillStyle = 'rgba(7,10,24,0.88)';
  roundRect(ctx, x, y, width, 40, 20);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.stroke();
  ctx.fillStyle = PALETTE.parchment;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(state.message, x + width / 2, y + 21);
  ctx.restore();
}

/** Full playing frame: backdrop, maze, entities, light, HUD, toast. */
export function drawPlayScene(ctx, state) {
  drawBackdrop(ctx);
  const t = mazeTransform(state.maze);
  drawMazeTiles(ctx, state, t);
  drawExitPortal(ctx, state, t);
  drawItems(ctx, state, t);
  for (const warden of state.wardens) drawWarden(ctx, state, t, warden);
  drawKeeper(ctx, state, t);
  state.particles.draw(ctx,
    (tileX) => t.ox + tileX * t.cell,
    (tileY) => t.oy + tileY * t.cell,
    t.cell);
  drawLightAndFog(ctx, state, t);
  drawTopBar(ctx, state);
  drawHudPanel(ctx, state);
  drawMessage(ctx, state);
}
