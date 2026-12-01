// All the game's pictures, drawn with canvas paths: no image files. Each function draws one thing at
// its world position on an already camera-translated context; icons are drawn at HUD positions.
import { FIRE } from './config.js';
import { hash2 } from './random.js';

const TAU = Math.PI * 2;

function ellipse(ctx, x, y, rx, ry, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fill();
}

function circle(ctx, x, y, r, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

export function drawShadow(ctx, x, y, rx, ry, alpha = 0.28) {
  ellipse(ctx, x, y, rx, ry, `rgba(10,20,10,${alpha})`);
}

// ---------- resources ----------

/** `player` is used to fade the canopy while the survivor stands behind it, so they are never hidden. */
export function drawTree(ctx, tree, t, wind, player) {
  const { x, y, variant } = tree;
  const shake = tree.shake > 0 ? Math.sin(t * 60) * tree.shake * 3 : 0;
  if (tree.depleted) {
    drawShadow(ctx, x + 2, y + 1, 11, 5);
    ellipse(ctx, x, y - 3, 10, 6, '#6b4526');
    ellipse(ctx, x, y - 5, 8, 4.5, '#c9a06a');
    ctx.strokeStyle = '#8f6a40';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(x, y - 5, 4, 2.2, 0, 0, TAU);
    ctx.stroke();
    return;
  }
  const sway = Math.sin(t * (1.2 + wind) + x * 0.01) * (1 + wind * 2.5) + shake;
  drawShadow(ctx, x + 8, y + 2, 28, 10, 0.3);
  ctx.fillStyle = '#5a3a20';
  ctx.fillRect(x - 4, y - 24, 8, 25);
  ctx.fillStyle = '#7a5230';
  ctx.fillRect(x - 4, y - 24, 3, 25);
  const cx = x + sway;
  const hidesPlayer = player && player.y < y - 2 && player.y > y - 80 && Math.abs(player.x - x) < 36;
  if (hidesPlayer) ctx.globalAlpha = 0.42;
  if (variant < 0.42) {
    // Pine: stacked dark tiers.
    const tiers = [
      [y - 14, 26, '#21452a'],
      [y - 32, 21, '#2b5934'],
      [y - 48, 15, '#357040'],
      [y - 60, 9, '#3f8049'],
    ];
    for (const [ty, w, col] of tiers) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(cx - w, ty);
      ctx.lineTo(cx + w, ty);
      ctx.lineTo(cx + sway * 0.3, ty - w * 1.15);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(160,220,140,0.25)';
    ctx.beginPath();
    ctx.moveTo(cx - 4, y - 36);
    ctx.lineTo(cx - 14, y - 32);
    ctx.lineTo(cx - 3, y - 52);
    ctx.fill();
  } else {
    // Broadleaf: overlapping round clumps, lit from the upper left.
    const cy = y - 40;
    const tone = variant > 0.8 ? ['#3e6b26', '#56862f', '#78a83f'] : ['#2f5d2a', '#3f7a34', '#5c9a45'];
    circle(ctx, cx, cy + 6, 27, tone[0]);
    circle(ctx, cx - 10, cy - 1, 20, tone[1]);
    circle(ctx, cx + 11, cy - 3, 19, tone[1]);
    circle(ctx, cx + 1, cy - 12, 17, tone[1]);
    circle(ctx, cx - 9, cy - 10, 10, tone[2]);
    circle(ctx, cx + 6, cy - 17, 6, tone[2]);
    if (hash2(tree.tx, tree.ty, 4) < 0.3) {
      circle(ctx, cx + 12, cy + 4, 2.5, '#e0503c');
      circle(ctx, cx - 6, cy + 10, 2.5, '#e0503c');
    }
  }
  ctx.globalAlpha = 1;
}

export function drawRock(ctx, rock) {
  const { x, y, tx, ty } = rock;
  if (rock.depleted) {
    ellipse(ctx, x - 6, y - 2, 4, 3, '#7d8288');
    ellipse(ctx, x + 5, y, 3, 2, '#8d9298');
    ellipse(ctx, x + 1, y - 5, 2.5, 2, '#6d7278');
    return;
  }
  const shake = rock.shake > 0 ? Math.sin(rock.shake * 40) * rock.shake * 2 : 0;
  const scale = 0.65 + 0.35 * (rock.stock / rock.maxStock);
  drawShadow(ctx, x + 4, y + 1, 19 * scale, 7 * scale, 0.32);
  ctx.save();
  ctx.translate(x + shake, y - 8 * scale);
  ctx.scale(scale, scale);
  const pts = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    const r = 15 + hash2(tx * 8 + i, ty, 21) * 6;
    pts.push([Math.cos(a) * r * 1.15, Math.sin(a) * r * 0.85]);
  }
  ctx.fillStyle = '#6f747b';
  ctx.beginPath();
  pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#9ea3a9';
  ctx.beginPath();
  pts.forEach(([px, py], i) => (i ? ctx.lineTo(px * 0.8 - 2, py * 0.7 - 4) : ctx.moveTo(px * 0.8 - 2, py * 0.7 - 4)));
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#c3c7cc';
  ctx.beginPath();
  ctx.ellipse(-5, -9, 6, 3, -0.3, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(40,44,50,0.55)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(3, -10);
  ctx.lineTo(6, -2);
  ctx.lineTo(2, 5);
  ctx.stroke();
  if (hash2(tx, ty, 22) < 0.5) {
    circle(ctx, 9, 3, 2, '#e8d48a');
    circle(ctx, -8, 5, 1.5, '#e8d48a');
  }
  ctx.restore();
}

export function drawBush(ctx, bush, t) {
  const { x, y } = bush;
  const shake = bush.shake > 0 ? Math.sin(t * 50) * bush.shake * 2 : 0;
  drawShadow(ctx, x + 3, y + 1, 17, 6);
  const bx = x + shake;
  circle(ctx, bx - 8, y - 8, 10, '#2f6b2c');
  circle(ctx, bx + 8, y - 8, 10, '#2f6b2c');
  circle(ctx, bx, y - 14, 11, '#3d8236');
  circle(ctx, bx - 4, y - 17, 5, '#55a04a');
  if (bush.depleted) return;
  const spots = [
    [-9, -9],
    [7, -12],
    [1, -5],
    [-3, -18],
    [10, -5],
  ];
  for (let i = 0; i < bush.stock; i++) {
    const [ox, oy] = spots[i];
    circle(ctx, bx + ox, y + oy, 3.4, '#c8203c');
    circle(ctx, bx + ox - 1, y + oy - 1, 1.2, '#ff9aa8');
  }
}

// ---------- fire ----------

/** A flickering flame of height ~40*scale whose base is at (x, y). */
export function drawFlame(ctx, x, y, scale, t, seed = 0) {
  const layers = [
    ['rgba(255,80,20,0.9)', 1],
    ['rgba(255,160,40,0.95)', 0.72],
    ['rgba(255,236,150,1)', 0.42],
  ];
  for (const [col, k] of layers) {
    const h = (38 + Math.sin(t * 11 + seed) * 5 + Math.sin(t * 17 + seed * 2) * 3) * scale * k;
    const w = 14 * scale * k;
    const lean = Math.sin(t * 7 + seed) * 4 * scale * k;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(x - w, y);
    ctx.bezierCurveTo(x - w * 1.2, y - h * 0.45, x - w * 0.2 + lean, y - h * 0.7, x + lean * 1.5, y - h);
    ctx.bezierCurveTo(x + w * 0.3 + lean, y - h * 0.6, x + w * 1.25, y - h * 0.4, x + w, y);
    ctx.closePath();
    ctx.fill();
  }
}

export function drawCampfire(ctx, fire, t) {
  const { x, y } = fire;
  drawShadow(ctx, x, y + 2, 20, 7, 0.3);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    ellipse(ctx, x + Math.cos(a) * 16, y + Math.sin(a) * 9 - 2, 5, 3.6, i % 2 ? '#7c7f85' : '#93979c');
  }
  ellipse(ctx, x, y - 2, 11, 6, '#2a1d14');
  ctx.save();
  ctx.translate(x, y - 3);
  ctx.fillStyle = '#6a4424';
  ctx.rotate(0.5);
  ctx.fillRect(-13, -3, 26, 6);
  ctx.rotate(-1);
  ctx.fillStyle = '#7d5230';
  ctx.fillRect(-13, -3, 26, 6);
  ctx.restore();
  if (fire.fuel > 0) {
    const k = Math.min(1, fire.fuel / FIRE.fullAt);
    drawFlame(ctx, x, y - 2, 0.45 + 0.6 * Math.sqrt(k), t, fire.tx);
    circle(ctx, x - 5, y - 1, 2, '#ffde7a');
    circle(ctx, x + 6, y - 2, 1.6, '#ffb347');
  } else {
    circle(ctx, x - 3, y - 3, 2, '#5a5550');
    circle(ctx, x + 4, y - 2, 2, '#4a4642');
  }
}

// ---------- walls ----------

export function drawWall(ctx, wall) {
  const x0 = wall.tx * 32;
  const y0 = wall.ty * 32;
  const damaged = 1 - wall.hp / wall.maxHp;
  const flash = wall.hit > 0 ? Math.sin(wall.hit * 30) * 1.5 : 0;
  drawShadow(ctx, x0 + 18, y0 + 30, 18, 5, 0.3);
  const stakes = 4;
  for (let i = 0; i < stakes; i++) {
    if (damaged > 0.6 && i === 2) continue;
    const sx = x0 + 2 + i * 7.5 + flash;
    const top = y0 - 6 + (i % 2) * 3;
    ctx.fillStyle = damaged > 0.35 ? '#6e4a2a' : '#8a5a32';
    ctx.fillRect(sx, top, 6.5, 36 - (i % 2) * 3);
    ctx.fillStyle = '#a8743f';
    ctx.fillRect(sx, top, 2.5, 36 - (i % 2) * 3);
    ctx.fillStyle = '#5e3c1f';
    ctx.beginPath();
    ctx.moveTo(sx, top);
    ctx.lineTo(sx + 3.25, top - 7);
    ctx.lineTo(sx + 6.5, top);
    ctx.fill();
  }
  ctx.fillStyle = '#c9a66b';
  ctx.fillRect(x0 + 1, y0 + 8, 30, 3);
  ctx.fillRect(x0 + 1, y0 + 20, 30, 3);
  if (damaged > 0.2) {
    ctx.strokeStyle = 'rgba(30,15,5,0.7)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x0 + 10, y0 + 2);
    ctx.lineTo(x0 + 13, y0 + 12);
    ctx.lineTo(x0 + 9, y0 + 18);
    ctx.stroke();
  }
}

// ---------- the survivor ----------

export function drawPlayer(ctx, p, t) {
  const { x, y } = p;
  const step = p.moving ? Math.sin(p.walk * 13) : 0;
  const bob = Math.abs(step) * 1.5;
  const fx = Math.cos(p.facing);
  const fy = Math.sin(p.facing);
  if (p.invuln > 0 && Math.floor(p.invuln * 20) % 2 === 0) ctx.globalAlpha = 0.55;
  drawShadow(ctx, x, y + 2, 13, 5, 0.35);
  // Boots.
  ellipse(ctx, x - 5, y - 1 + step * 2, 3.5, 2.5, '#3a2618');
  ellipse(ctx, x + 5, y - 1 - step * 2, 3.5, 2.5, '#3a2618');
  // Torch in the off hand.
  const torchSide = fx >= 0 ? -1 : 1;
  if (p.torchLeft > 0) {
    const hx = x + torchSide * 13;
    const hy = y - 16 - bob;
    ctx.strokeStyle = '#6a4424';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(hx, hy + 8);
    ctx.lineTo(hx + torchSide * 2, hy - 6);
    ctx.stroke();
    drawFlame(ctx, hx + torchSide * 2, hy - 5, 0.32, t, 3);
  }
  // Cloak and body.
  ellipse(ctx, x, y - 11 - bob, 12, 13, '#a2471f');
  ellipse(ctx, x, y - 13 - bob, 10, 10, '#c9622d');
  ctx.fillStyle = '#4b2e1a';
  ctx.fillRect(x - 10, y - 10 - bob, 20, 3);
  circle(ctx, x, y - 8.5 - bob, 1.8, '#e3b04b');
  // Head with hood.
  const hx = x + fx * 1.5;
  const hy = y - 27 - bob;
  circle(ctx, hx, hy, 9, '#6e2f17');
  circle(ctx, hx + fx * 1.5, hy + Math.max(0, fy) * 1.5, 7, '#f0c9a0');
  if (fy > -0.4) {
    circle(ctx, hx + fx * 3 - 2.6, hy + 1 + fy, 1.4, '#2a1a10');
    circle(ctx, hx + fx * 3 + 2.6, hy + 1 + fy, 1.4, '#2a1a10');
  }
  ctx.fillStyle = '#6e2f17';
  ctx.beginPath();
  ctx.arc(hx, hy - 1, 9, Math.PI * 1.05, Math.PI * 1.95);
  ctx.fill();
  // Axe, swung in an arc toward the aim when attacking.
  const swingT = p.swing > 0 ? 1 - p.swing / 0.26 : 1;
  const base = p.swing > 0 ? p.swingAngle : p.facing;
  const arc = p.swing > 0 ? -1.3 + swingT * 2.6 : 0.9;
  const a = base + arc * (fx >= 0 ? 1 : -1);
  const ax = x + Math.cos(base) * 6;
  const ay = y - 14 - bob;
  const tipX = ax + Math.cos(a) * 22;
  const tipY = ay + Math.sin(a) * 22;
  ctx.strokeStyle = '#7a5230';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(tipX, tipY);
  ctx.stroke();
  ctx.save();
  ctx.translate(tipX, tipY);
  ctx.rotate(a);
  ctx.fillStyle = '#c8ccd2';
  ctx.beginPath();
  ctx.moveTo(-4, -2);
  ctx.lineTo(3, -8);
  ctx.lineTo(5, 0);
  ctx.lineTo(3, 8);
  ctx.lineTo(-4, 2);
  ctx.fill();
  ctx.restore();
  circle(ctx, ax, ay, 3.2, '#f0c9a0');
  if (p.swing > 0) {
    ctx.strokeStyle = `rgba(255,250,230,${0.6 * (1 - swingT)})`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    const dir = fx >= 0 ? 1 : -1;
    ctx.arc(ax, ay, 26, base - 1.3 * dir, a, dir < 0);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

// ---------- creatures ----------

export function drawWolf(ctx, c, t) {
  const { x, y } = c;
  const run = Math.sin(c.anim * 16);
  drawShadow(ctx, x, y + 3, 20, 7, 0.35);
  ctx.save();
  ctx.translate(x, y - 6);
  ctx.rotate(c.heading);
  const fur = c.flash > 0.5 ? '#ffffff' : '#6f737b';
  const back = c.flash > 0.5 ? '#ffe0e0' : '#4b4e55';
  // Legs.
  ctx.fillStyle = '#3c3e44';
  ctx.fillRect(7 + run * 4, -10, 5, 4);
  ctx.fillRect(7 - run * 4, 6, 5, 4);
  ctx.fillRect(-11 - run * 4, -10, 5, 4);
  ctx.fillRect(-11 + run * 4, 6, 5, 4);
  // Tail.
  ctx.strokeStyle = fur;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-15, 0);
  ctx.quadraticCurveTo(-24, Math.sin(c.anim * 9) * 6, -29, Math.sin(c.anim * 9 + 1) * 4);
  ctx.stroke();
  ctx.lineCap = 'butt';
  // Body with darker spine.
  ellipse(ctx, 0, 0, 18, 9.5, fur);
  ellipse(ctx, -2, 0, 13, 4.5, back);
  // Head, ears, snout.
  circle(ctx, 16, 0, 8, fur);
  ctx.fillStyle = back;
  ctx.beginPath();
  ctx.moveTo(12, -6);
  ctx.lineTo(9, -13);
  ctx.lineTo(16, -8);
  ctx.moveTo(12, 6);
  ctx.lineTo(9, 13);
  ctx.lineTo(16, 8);
  ctx.fill();
  ellipse(ctx, 24, 0, 6, 4, '#8b8e95');
  circle(ctx, 29, 0, 1.8, '#1a1a1e');
  ctx.restore();
  drawHealthPips(ctx, c);
}

export function drawWraith(ctx, c, t) {
  const { x } = c;
  const y = c.y - 14 + Math.sin(c.anim * 3) * 4;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, c.fade)) * 0.92;
  drawShadow(ctx, x, c.y + 4, 14, 5, 0.25);
  const glow = ctx.createRadialGradient(x, y, 2, x, y, 30);
  glow.addColorStop(0, 'rgba(120,70,200,0.55)');
  glow.addColorStop(1, 'rgba(60,20,120,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, 30, 0, TAU);
  ctx.fill();
  ctx.fillStyle = c.flash > 0.3 ? '#e8dcff' : '#2b1748';
  ctx.beginPath();
  ctx.moveTo(x - 13, y);
  ctx.bezierCurveTo(x - 14, y - 22, x + 14, y - 22, x + 13, y);
  for (let i = 0; i <= 4; i++) {
    const px = x + 13 - i * 6.5;
    const py = y + 14 + Math.sin(c.anim * 8 + i * 1.7) * 4 + (i % 2) * 4;
    ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(150,110,230,0.45)';
  ctx.beginPath();
  ctx.ellipse(x - 4, y - 9, 5, 7, -0.4, 0, TAU);
  ctx.fill();
  ctx.restore();
  drawHealthPips(ctx, c);
}

function drawHealthPips(ctx, c) {
  if (c.hp >= c.maxHp || c.hp <= 0) return;
  for (let i = 0; i < c.maxHp; i++) {
    circle(ctx, c.x - (c.maxHp - 1) * 4 + i * 8, c.y - 38, 2.6, i < Math.ceil(c.hp) ? '#ff5a4a' : 'rgba(0,0,0,0.5)');
  }
}

/** Eyes that shine through the dark: drawn after the night overlay so they glow. */
export function drawCreatureEyes(ctx, c, darkness) {
  if (darkness < 0.15) return;
  const a = Math.min(1, darkness * 1.3) * (c.kind === 'wraith' ? Math.max(0, c.fade) : 1);
  let e1x;
  let e1y;
  let e2x;
  let e2y;
  let col;
  if (c.kind === 'wolf') {
    const cos = Math.cos(c.heading);
    const sin = Math.sin(c.heading);
    const at = (fx, fy) => [c.x + fx * cos - fy * sin, c.y - 6 + fx * sin + fy * cos];
    [e1x, e1y] = at(20, -3.5);
    [e2x, e2y] = at(20, 3.5);
    col = '255,210,70';
  } else {
    const y = c.y - 14 + Math.sin(c.anim * 3) * 4;
    [e1x, e1y, e2x, e2y] = [c.x - 4, y - 8, c.x + 4, y - 8];
    col = '120,240,255';
  }
  for (const [ex, ey] of [
    [e1x, e1y],
    [e2x, e2y],
  ]) {
    const g = ctx.createRadialGradient(ex, ey, 0, ex, ey, 9);
    g.addColorStop(0, `rgba(${col},${a})`);
    g.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(ex, ey, 9, 0, TAU);
    ctx.fill();
    circle(ctx, ex, ey, 1.8, `rgba(255,255,240,${a})`);
  }
}

// ---------- pickups and icons ----------

export function drawMeatPickup(ctx, item) {
  const y = item.y - 6 + Math.sin(item.bob * 4) * 2;
  drawShadow(ctx, item.x, item.y + 2, 9, 3);
  drawMeatIcon(ctx, item.x, y, 1);
}

function drawMeatIcon(ctx, x, y, s) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.rotate(-0.6);
  ctx.fillStyle = '#f2ead8';
  ctx.fillRect(4, -1.8, 9, 3.6);
  circle(ctx, 13, -2.2, 2.4, '#f2ead8');
  circle(ctx, 13, 2.2, 2.4, '#f2ead8');
  ellipse(ctx, -2, 0, 9, 7, '#a8442c');
  ellipse(ctx, -4, -2, 5, 3, '#d06a46');
  ctx.restore();
}

/** HUD icons, centred on (x, y), about 24*s pixels across. */
export function drawIcon(ctx, kind, x, y, s = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  switch (kind) {
    case 'wood':
      ctx.fillStyle = '#7d5230';
      ctx.fillRect(-11, -5, 20, 10);
      ellipse(ctx, 9, 0, 3.5, 5, '#d9b07a');
      ellipse(ctx, 9, 0, 1.6, 2.4, '#a8743f');
      ctx.fillStyle = '#5a3a20';
      ctx.fillRect(-9, -2, 14, 1.5);
      break;
    case 'stone':
      ellipse(ctx, 0, 2, 11, 8, '#7d8288');
      ellipse(ctx, -2, -1, 7, 5, '#a8adb3');
      ellipse(ctx, -4, -3, 3, 1.6, '#d0d4d8');
      break;
    case 'fruit':
      circle(ctx, 0, 2, 8, '#c8203c');
      circle(ctx, -3, -1, 2.5, '#ff8d9c');
      ctx.fillStyle = '#4c9a3a';
      ctx.beginPath();
      ctx.ellipse(4, -7, 5, 2.4, -0.5, 0, TAU);
      ctx.fill();
      break;
    case 'torch':
      ctx.strokeStyle = '#7a5230';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-5, 11);
      ctx.lineTo(3, -3);
      ctx.stroke();
      drawFlame(ctx, 4, -2, 0.33, performance.now() / 1000, 1);
      break;
    case 'meat':
      drawMeatIcon(ctx, 0, 0, 0.95);
      break;
    case 'campfire':
      ellipse(ctx, 0, 7, 12, 4, '#8a8d92');
      ctx.fillStyle = '#7d5230';
      ctx.fillRect(-9, 3, 18, 4);
      drawFlame(ctx, 0, 5, 0.4, performance.now() / 1000, 2);
      break;
    case 'wall':
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = '#8a5a32';
        ctx.fillRect(-11 + i * 6, -7, 5, 18);
        ctx.fillStyle = '#5e3c1f';
        ctx.beginPath();
        ctx.moveTo(-11 + i * 6, -7);
        ctx.lineTo(-8.5 + i * 6, -12);
        ctx.lineTo(-6 + i * 6, -7);
        ctx.fill();
      }
      ctx.fillStyle = '#c9a66b';
      ctx.fillRect(-12, -1, 24, 2.5);
      break;
    case 'heart':
      ctx.fillStyle = '#e0404a';
      ctx.beginPath();
      ctx.moveTo(0, 9);
      ctx.bezierCurveTo(-14, 0, -9, -12, 0, -4);
      ctx.bezierCurveTo(9, -12, 14, 0, 0, 9);
      ctx.fill();
      circle(ctx, -4.5, -4, 2, '#ff9aa2');
      break;
    case 'hunger':
      drawMeatIcon(ctx, 0, 0, 0.85);
      break;
    default:
      break;
  }
  ctx.restore();
}
