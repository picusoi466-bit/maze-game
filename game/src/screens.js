// Full-screen moments: the title with its level-select descent, pause,
// level-complete with stars, and the final victory after the Heart of the
// Deep. Each screen registers its clickable buttons into state.buttons so the
// main loop can route mouse clicks without knowing any layout details.

import { LEVELS, formatClock } from './levels.js';
import { PALETTE, VIEW, drawLanternIcon, drawGemIcon, drawKeyIcon } from './renderer.js';
import { roundRect } from './minimap.js';

function dimBackdrop(ctx, alpha = 0.72) {
  ctx.fillStyle = `rgba(5,7,15,${alpha})`;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(13,18,42,0.96)';
  roundRect(ctx, x, y, w, h, 16);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(232,197,120,0.16)';
  roundRect(ctx, x + 7, y + 7, w - 14, h - 14, 12);
  ctx.stroke();
}

function button(ctx, state, id, x, y, w, h, label, { primary = false, sub = '' } = {}) {
  const hovered = state.mouse.x >= x && state.mouse.x <= x + w
    && state.mouse.y >= y && state.mouse.y <= y + h;
  ctx.fillStyle = primary
    ? (hovered ? '#f2d491' : '#e8c578')
    : (hovered ? 'rgba(70,89,138,0.95)' : 'rgba(38,50,92,0.92)');
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = primary ? '#8a6a3b' : PALETTE.panelEdge;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = primary ? '#2c2110' : PALETTE.parchment;
  ctx.font = `700 ${sub ? 18 : 20}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 - (sub ? 11 : 0));
  if (sub) {
    ctx.fillStyle = primary ? '#5a4517' : PALETTE.dimText;
    ctx.font = '13px Georgia, serif';
    ctx.fillText(sub, x + w / 2, y + h / 2 + 15);
  }
  state.buttons.push({ id, x, y, w, h });
}

function centredText(ctx, text, y, font, color) {
  ctx.fillStyle = color;
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, VIEW.width / 2, y);
}

/** Five gold stars, `earned` of them lit — shared by results screens. */
export function drawStars(ctx, cx, cy, earned, size = 22) {
  for (let i = 0; i < 3; i++) {
    const x = cx + (i - 1) * size * 2.5;
    const lit = i < earned;
    ctx.save();
    ctx.translate(x, cy);
    ctx.fillStyle = lit ? '#ffd98a' : 'rgba(154,163,199,0.35)';
    ctx.strokeStyle = lit ? '#b97e1e' : 'rgba(154,163,199,0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let point = 0; point < 10; point++) {
      const radius = point % 2 === 0 ? size : size * 0.45;
      const angle = -Math.PI / 2 + point * Math.PI / 5;
      const px = Math.cos(angle) * radius;
      const py = Math.sin(angle) * radius;
      if (point === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * Title screen over a dimmed living maze: name, the keeper's brief, how to
 * play, and the five descents as a level select (locked ones stay shut until
 * the level before them is escaped; best times ride along).
 */
export function drawTitleScreen(ctx, state) {
  dimBackdrop(ctx, 0.62);
  panel(ctx, 240, 56, 800, 688);
  drawLanternIcon(ctx, 640, 138, 34, state.animTime);
  centredText(ctx, 'LANTERNDEEP', 212, '700 64px Georgia, serif', PALETTE.parchment);
  centredText(ctx, 'Five mazes beneath the world. One lantern. Every wrong turn costs you.',
    252, 'italic 18px Georgia, serif', PALETTE.gold);

  const brief = [
    'Walk with WASD / arrow keys, or click a corridor and pathfind there.',
    'Your light reveals the map as you go — the minimap fills with gold.',
    'Lanterns widen your light · brass keys open gated shortcuts ·',
    'braziers refill your oil · the compass needle finds the teal portal.',
    'Beware the warden: its touch costs +10 seconds and banishes you.',
  ];
  brief.forEach((line, i) => {
    centredText(ctx, line, 292 + i * 25, '16.5px Georgia, serif', '#c9cfe8');
  });

  centredText(ctx, 'CHOOSE YOUR DESCENT', 436, '700 14px Georgia, serif', PALETTE.dimText);
  const buttonW = 724;
  const startX = 640 - buttonW / 2;
  LEVELS.forEach((level, i) => {
    const y = 456 + i * 52;
    const locked = i > state.unlockedLevel;
    const best = state.bestTimes[i];
    const label = locked
      ? `${i + 1}.  ${level.name}   —   locked`
      : `${i + 1}.  ${level.name}`;
    const sub = locked
      ? 'Escape the level above to open this descent'
      : `${level.cols}×${level.rows} maze · par ${formatClock(level.parSeconds)}${best ? ` · your best ${formatClock(best)}` : ''}`;
    if (locked) {
      ctx.save();
      ctx.globalAlpha = 0.45;
      button(ctx, state, `locked-${i}`, startX, y, buttonW, 44, label, { sub });
      ctx.restore();
      state.buttons.pop(); // locked rows are scenery, not buttons
    } else {
      button(ctx, state, `level-${i}`, startX, y, buttonW, 44, label, { sub, primary: i === state.unlockedLevel });
    }
  });
  centredText(ctx, 'Press Enter to descend · 1–5 to pick a level · M for sound',
    724, '14px Georgia, serif', PALETTE.dimText);
}

export function drawPauseScreen(ctx, state) {
  dimBackdrop(ctx, 0.66);
  panel(ctx, 440, 226, 400, 348);
  drawLanternIcon(ctx, 640, 288, 22, state.animTime);
  centredText(ctx, 'The lantern rests', 338, '700 34px Georgia, serif', PALETTE.parchment);
  centredText(ctx, `Level ${state.levelIndex + 1} — ${state.level.name} · ${formatClock(state.elapsed)} · ${state.keeper.steps} steps`,
    374, '15px Georgia, serif', PALETTE.dimText);
  button(ctx, state, 'resume', 520, 402, 240, 48, 'Keep walking', { primary: true });
  button(ctx, state, 'restart', 520, 462, 240, 44, 'Restart level (R)');
  button(ctx, state, 'title', 520, 516, 240, 44, 'Back to title');
}

export function drawLevelComplete(ctx, state) {
  dimBackdrop(ctx, 0.58);
  const result = state.lastResult;
  panel(ctx, 390, 170, 500, 460);
  centredText(ctx, 'THE PORTAL TAKES YOU', 228, '700 15px Georgia, serif', PALETTE.teal);
  centredText(ctx, `${state.level.name} — escaped!`, 268, '700 34px Georgia, serif', PALETTE.parchment);
  drawStars(ctx, 640, 326, result.stars, 26);

  const rows = [
    ['Time', formatClock(result.seconds), `par ${formatClock(state.level.parSeconds)}`],
    ['Steps', String(result.steps), `shortest way ${state.maze.solutionLength}`],
    ['Gems', `${result.gems} / ${state.level.gems}`, result.gems >= Math.ceil(state.level.gems * 0.6) ? 'a rich haul' : 'more glitter below'],
    ['Map explored', `${Math.round(result.explored * 100)}%`, result.penalties ? `${result.penalties} warden touch${result.penalties > 1 ? 'es' : ''}` : 'never caught'],
  ];
  rows.forEach(([label, value, note], i) => {
    const y = 384 + i * 42;
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.dimText;
    ctx.font = '600 16px Georgia, serif';
    ctx.fillText(label, 470, y);
    ctx.fillStyle = PALETTE.parchment;
    ctx.font = '700 22px Georgia, serif';
    ctx.fillText(value, 620, y);
    ctx.fillStyle = PALETTE.dimText;
    ctx.font = 'italic 14px Georgia, serif';
    ctx.fillText(note, 730, y);
  });

  const isFinal = state.levelIndex >= LEVELS.length - 1;
  button(ctx, state, isFinal ? 'victory' : 'next', 500, 556, 280, 52,
    isFinal ? 'Face the dawn →' : `Descend to level ${state.levelIndex + 2} →`, { primary: true });
}

export function drawVictoryScreen(ctx, state) {
  dimBackdrop(ctx, 0.6);
  panel(ctx, 340, 130, 600, 540);
  drawLanternIcon(ctx, 560, 196, 26, state.animTime);
  drawGemIcon(ctx, 640, 196, 26, state.animTime);
  drawKeyIcon(ctx, 722, 196, 26, state.animTime);
  centredText(ctx, 'OUT OF THE DEEP', 262, '700 46px Georgia, serif', PALETTE.parchment);
  centredText(ctx, 'Five mazes walked, one lantern still burning. The dark keeps',
    304, 'italic 17px Georgia, serif', PALETTE.gold);
  centredText(ctx, 'your wrong turns — you keep the way home.',
    330, 'italic 17px Georgia, serif', PALETTE.gold);

  const totals = state.totals;
  const rows = [
    ['Total time', formatClock(totals.seconds)],
    ['Total steps', String(totals.steps)],
    ['Gems gathered', String(totals.gems)],
    ['Warden touches', String(totals.penalties)],
  ];
  rows.forEach(([label, value], i) => {
    const y = 392 + i * 44;
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.dimText;
    ctx.font = '600 17px Georgia, serif';
    ctx.fillText(label, 480, y);
    ctx.fillStyle = PALETTE.parchment;
    ctx.font = '700 24px Georgia, serif';
    ctx.fillText(value, 690, y);
  });
  drawStars(ctx, 640, 588, state.lastResult ? state.lastResult.stars : 3, 20);
  button(ctx, state, 'again', 500, 622, 280, 48, 'Descend again', { primary: true });
}
