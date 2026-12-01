// Full-screen cards drawn over the live world: the title menu, the pause card and the game-over card.
import { FONT_TITLE, FONT_UI, VIEW_H, VIEW_W } from './config.js';
import { drawFlame } from './art.js';
import { drawPanel } from './hud.js';
import { score } from './game.js';

function label(ctx, str, x, y, size, color, { font = FONT_UI, weight = '600', align = 'center' } = {}) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillText(str, x + 2, y + 2);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function vignette(ctx, strength) {
  const g = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, 200, VIEW_W / 2, VIEW_H / 2, 780);
  g.addColorStop(0, `rgba(10,6,4,${strength * 0.25})`);
  g.addColorStop(1, `rgba(10,6,4,${strength})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

/** The big ember-gold game title with a flame on each side. */
function drawLogo(ctx, cx, cy, t) {
  drawFlame(ctx, cx - 330, cy + 30, 1.25, t, 1);
  drawFlame(ctx, cx + 330, cy + 30, 1.25, t, 4);
  ctx.save();
  ctx.font = `700 104px ${FONT_TITLE}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(255,120,30,0.9)';
  ctx.shadowBlur = 30;
  const grad = ctx.createLinearGradient(0, cy - 50, 0, cy + 40);
  grad.addColorStop(0, '#fff2b0');
  grad.addColorStop(0.5, '#ffb347');
  grad.addColorStop(1, '#d9481f');
  ctx.fillStyle = grad;
  ctx.fillText('EMBERFALL', cx, cy);
  ctx.shadowBlur = 0;
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(90,30,10,0.8)';
  ctx.strokeText('EMBERFALL', cx, cy);
  ctx.restore();
}

export function drawTitle(ctx, t, best) {
  vignette(ctx, 0.75);
  const cx = VIEW_W / 2;
  drawLogo(ctx, cx, 190, t);
  label(ctx, 'Survive the Long Night', cx, 268, 30, '#ffe2b8', { font: FONT_TITLE, weight: '400' });

  drawPanel(ctx, cx - 330, 318, 660, 268);
  label(ctx, 'Wash up on a nameless island. Chop, mine and forage by day.', cx, 350, 17, '#f3e6cc');
  label(ctx, 'Build a campfire before dark: wolves and wraiths fear its light.', cx, 376, 17, '#f3e6cc');
  const rows = [
    ['WASD / Arrows', 'walk'],
    ['Click', 'strike / gather in reach'],
    ['E', 'gather nearest / feed fire'],
    ['1 / 2 / 3', 'campfire / wall / torch'],
    ['F  /  Q', 'eat fruit / eat meat'],
    ['P  ·  M  ·  Esc', 'pause · mute · cancel build'],
  ];
  rows.forEach(([key, what], i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = cx - 300 + col * 320;
    const y = 420 + row * 34;
    label(ctx, key, x + 120, y, 16, '#ffd27a', { weight: '700', align: 'right' });
    label(ctx, what, x + 134, y, 16, '#e8d8b8', { align: 'left' });
  });
  label(ctx, 'Score: nights survived ×100 + resources ×2 + creatures ×15', cx, 556, 14, '#c9b28c');

  const pulse = 0.55 + 0.45 * Math.sin(t * 3);
  ctx.globalAlpha = pulse;
  label(ctx, 'Press ENTER or click to begin', cx, 636, 28, '#fff4dc', { font: FONT_TITLE, weight: '700' });
  ctx.globalAlpha = 1;
  if (best > 0) label(ctx, `Best score: ${best}`, cx, 680, 17, '#ffd27a');
  label(ctx, 'An original game. All art and sound are made in code.', cx, VIEW_H - 24, 13, 'rgba(240,220,190,0.7)');
}

export function drawPause(ctx) {
  ctx.fillStyle = 'rgba(8,6,12,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawPanel(ctx, VIEW_W / 2 - 200, VIEW_H / 2 - 80, 400, 160);
  label(ctx, 'PAUSED', VIEW_W / 2, VIEW_H / 2 - 28, 44, '#ffd27a', { font: FONT_TITLE, weight: '700' });
  label(ctx, 'Press P to keep surviving', VIEW_W / 2, VIEW_H / 2 + 30, 18, '#f3e6cc');
}

export function drawGameOver(ctx, state, best, t) {
  ctx.fillStyle = 'rgba(30,4,4,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  vignette(ctx, 0.7);
  const cx = VIEW_W / 2;
  label(ctx, 'THE EMBERS FADE', cx, 200, 70, '#ff8a5a', { font: FONT_TITLE, weight: '700' });
  drawPanel(ctx, cx - 250, 270, 500, 260);
  const s = score(state);
  const rows = [
    ['Nights survived', state.stats.nights],
    ['Reached', `Day ${state.clock.day}`],
    ['Resources gathered', state.stats.gathered],
    ['Creatures driven off', state.stats.kills],
    ['Things built', state.stats.built],
  ];
  rows.forEach(([k, v], i) => {
    label(ctx, k, cx - 200, 310 + i * 34, 19, '#e8d8b8', { align: 'left' });
    label(ctx, String(v), cx + 200, 310 + i * 34, 19, '#fff4dc', { align: 'right', weight: '700' });
  });
  label(ctx, `Score ${s}`, cx, 494, 30, '#ffd27a', { font: FONT_TITLE, weight: '700' });
  if (s >= best && s > 0) label(ctx, 'A new best!', cx, 560, 20, '#ffe2a8');
  else if (best > 0) label(ctx, `Best ${best}`, cx, 560, 18, '#c9b28c');
  ctx.globalAlpha = 0.55 + 0.45 * Math.sin(t * 3);
  label(ctx, 'Press R to rise again', cx, 620, 28, '#fff4dc', { font: FONT_TITLE, weight: '700' });
  ctx.globalAlpha = 1;
}
