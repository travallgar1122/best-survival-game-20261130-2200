// The heads-up display, drawn as wooden plaques in the same hand-made style as the world: health and
// hunger, the day with a dawn-to-night timeline, the island map, the inventory, the build bar, a hint
// for what to do next, the news banner, and arrows at the screen edge for threats still out of sight.
import { COSTS, FIRE, FONT_TITLE, FONT_UI, PLAYER, TORCH, VIEW_H, VIEW_W, WORLD_PX } from './config.js';
import { DAWN_AT, DUSK_AT, NIGHT_AT, isHuntingTime, phaseName, secondsUntilChange } from './clock.js';
import { weatherLabel } from './weather.js';
import { BUILD_MENU, canAfford, fireNear } from './building.js';
import { drawIcon } from './art.js';
import { score } from './game.js';

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** A dark wooden plaque with a lighter rim and brass nails. */
export function drawPanel(ctx, x, y, w, h, glow = false) {
  roundRectPath(ctx, x, y, w, h, 9);
  ctx.fillStyle = 'rgba(32,21,14,0.86)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = glow ? '#ffb347' : '#7a5232';
  ctx.stroke();
  roundRectPath(ctx, x + 4, y + 4, w - 8, h - 8, 6);
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(255,205,140,0.13)';
  ctx.stroke();
  ctx.fillStyle = '#c9a66b';
  for (const [nx, ny] of [
    [x + 7, y + 7],
    [x + w - 7, y + 7],
    [x + 7, y + h - 7],
    [x + w - 7, y + h - 7],
  ]) {
    ctx.beginPath();
    ctx.arc(nx, ny, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
}

function text(ctx, str, x, y, { size = 15, color = '#f3e6cc', align = 'left', weight = '600', font = FONT_UI, shadow = true } = {}) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  if (shadow) {
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillText(str, x + 1, y + 1.5);
  }
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function bar(ctx, x, y, w, h, frac, colA, colB, pulse) {
  roundRectPath(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fill();
  const fw = Math.max(0, Math.min(1, frac)) * (w - 4);
  if (fw > 1) {
    roundRectPath(ctx, x + 2, y + 2, fw, h - 4, (h - 4) / 2);
    const grad = ctx.createLinearGradient(0, y, 0, y + h);
    grad.addColorStop(0, colA);
    grad.addColorStop(1, colB);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(x + 6, y + 3, Math.max(0, fw - 8), 2);
  }
  if (pulse) {
    roundRectPath(ctx, x, y, w, h, h / 2);
    ctx.strokeStyle = `rgba(255,80,60,${0.5 + 0.5 * Math.sin(performance.now() / 120)})`;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

function formatClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function drawVitals(ctx, state) {
  const p = state.player;
  const torch = p.torchLeft > 0;
  drawPanel(ctx, 16, 16, 300, torch ? 112 : 92);
  drawIcon(ctx, 'heart', 40, 40, 1);
  bar(ctx, 60, 30, 200, 20, p.health / PLAYER.maxHealth, '#ff6a5a', '#b3202c', p.health < 30);
  text(ctx, `${Math.ceil(p.health)}`, 288, 40, { size: 15, align: 'right' });
  drawIcon(ctx, 'hunger', 40, 72, 1);
  bar(ctx, 60, 62, 200, 20, p.hunger / PLAYER.maxHunger, '#ffc95a', '#c47a1c', p.hunger < 25);
  text(ctx, `${Math.ceil(p.hunger)}`, 288, 72, { size: 15, align: 'right' });
  if (torch) {
    drawIcon(ctx, 'torch', 40, 103, 0.8);
    bar(ctx, 60, 96, 200, 12, p.torchLeft / TORCH.burnSeconds, '#ffe08a', '#ff8a2a', false);
  }
}

/** A strip showing the whole day: dawn, day, dusk, night, with a sun or moon at the current hour. */
function drawDayPanel(ctx, state) {
  const w = 330;
  const x = VIEW_W / 2 - w / 2;
  const y = 14;
  const phase = state.clock.phase;
  const night = isHuntingTime(phase);
  drawPanel(ctx, x, y, w, 84, night);
  text(ctx, `DAY ${state.clock.day}`, x + 18, y + 24, { size: 24, font: FONT_TITLE, weight: '700', color: '#ffd27a' });
  text(ctx, `${phaseName(phase)} · ${weatherLabel(state.weather)}`, x + w - 18, y + 24, { size: 14, align: 'right', color: '#e8d8b8' });
  const sx = x + 18;
  const sw = w - 36;
  const sy = y + 46;
  const grad = ctx.createLinearGradient(sx, 0, sx + sw, 0);
  grad.addColorStop(0, '#e99a8a');
  grad.addColorStop(0.07, '#8fd0f0');
  grad.addColorStop(DUSK_AT - 0.02, '#a8dcf2');
  grad.addColorStop(DUSK_AT + 0.04, '#ff9a3c');
  grad.addColorStop(NIGHT_AT + 0.01, '#2c2a5a');
  grad.addColorStop(DAWN_AT - 0.01, '#1c1c44');
  grad.addColorStop(1, '#e99a8a');
  roundRectPath(ctx, sx, sy, sw, 12, 6);
  ctx.fillStyle = grad;
  ctx.fill();
  const mx = sx + phase * sw;
  if (night) {
    ctx.fillStyle = '#f4f1ff';
    ctx.beginPath();
    ctx.arc(mx, sy + 6, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2c2a5a';
    ctx.beginPath();
    ctx.arc(mx + 4, sy + 3, 8, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = 'rgba(255,220,90,0.45)';
    ctx.beginPath();
    ctx.arc(mx, sy + 6, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd84a';
    ctx.beginPath();
    ctx.arc(mx, sy + 6, 8, 0, Math.PI * 2);
    ctx.fill();
  }
  const until = secondsUntilChange(phase);
  text(ctx, night ? `Dawn in ${formatClock(until)}` : `Night in ${formatClock(until)}`, x + 18, y + 72, {
    size: 13,
    color: night ? '#b8c4ff' : until < 30 ? '#ffb070' : '#e8d8b8',
  });
  text(ctx, `Score ${score(state)}`, x + w - 18, y + 72, { size: 13, align: 'right', color: '#ffe2a8' });
}

function drawMinimap(ctx, state, minimap) {
  const size = 150;
  const x = VIEW_W - size - 26;
  const y = 16;
  drawPanel(ctx, x - 10, y, size + 20, size + 20);
  ctx.drawImage(minimap, x, y + 10, size, size);
  const k = size / WORLD_PX;
  const cam = state.camera;
  ctx.strokeStyle = 'rgba(255,240,200,0.6)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + cam.x * k, y + 10 + cam.y * k, VIEW_W * k, VIEW_H * k);
  for (const f of state.fires) {
    ctx.fillStyle = f.fuel > 0 ? '#ffb347' : '#666';
    ctx.fillRect(x + f.x * k - 2, y + 10 + f.y * k - 2, 4, 4);
  }
  for (const c of state.creatures) {
    ctx.fillStyle = c.kind === 'wolf' ? '#ff4a3a' : '#b48cff';
    ctx.fillRect(x + c.x * k - 1.5, y + 10 + c.y * k - 1.5, 3, 3);
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(x + state.player.x * k, y + 10 + state.player.y * k, 3, 0, Math.PI * 2);
  ctx.fill();
}

const INVENTORY = [
  ['wood', 'Wood'],
  ['stone', 'Stone'],
  ['fruit', 'Fruit', 'F eat'],
  ['torch', 'Torch'],
  ['meat', 'Meat', 'Q eat'],
];

function drawInventory(ctx, state) {
  const slot = 62;
  const gap = 8;
  const invW = INVENTORY.length * (slot + gap) - gap + 24;
  const buildW = BUILD_MENU.length * (118 + gap) - gap + 24;
  const total = invW + 16 + buildW;
  let x = VIEW_W / 2 - total / 2;
  const y = VIEW_H - slot - 34;
  drawPanel(ctx, x, y, invW, slot + 22);
  text(ctx, 'PACK', x + 14, y + 10, { size: 10, color: '#b89a72', weight: '700' });
  INVENTORY.forEach(([key, , action], i) => {
    const sx = x + 12 + i * (slot + gap);
    const sy = y + 14;
    roundRectPath(ctx, sx, sy, slot, slot - 6, 7);
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.fill();
    const count = state.inventory[key];
    ctx.globalAlpha = count > 0 ? 1 : 0.35;
    drawIcon(ctx, key, sx + slot / 2, sy + 22, 1.15);
    ctx.globalAlpha = 1;
    text(ctx, String(count), sx + slot - 7, sy + slot - 16, { size: 15, align: 'right', color: count > 0 ? '#fff4dc' : '#8a7a66', weight: '700' });
    if (action) text(ctx, action, sx + 6, sy + slot - 16, { size: 9, color: '#c9b28c' });
  });

  x += invW + 16;
  drawPanel(ctx, x, y, buildW, slot + 22);
  text(ctx, 'BUILD', x + 14, y + 10, { size: 10, color: '#b89a72', weight: '700' });
  BUILD_MENU.forEach((item, i) => {
    const sx = x + 12 + i * (118 + gap);
    const sy = y + 14;
    const selected = state.build === item.id;
    const afford = canAfford(state.inventory, item.id);
    roundRectPath(ctx, sx, sy, 118, slot - 6, 7);
    ctx.fillStyle = selected ? 'rgba(255,150,50,0.28)' : 'rgba(0,0,0,0.38)';
    ctx.fill();
    if (selected) {
      ctx.strokeStyle = '#ffb347';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.globalAlpha = afford ? 1 : 0.45;
    drawIcon(ctx, item.id, sx + 22, sy + 24, 1.05);
    ctx.globalAlpha = 1;
    text(ctx, item.key, sx + 8, sy + 9, { size: 11, color: '#ffd27a', weight: '700' });
    text(ctx, item.label, sx + 42, sy + 15, { size: 13, color: afford ? '#fff4dc' : '#a89880', weight: '700' });
    const cost = COSTS[item.id];
    let cx = sx + 46;
    for (const k of Object.keys(cost)) {
      drawIcon(ctx, k, cx, sy + 36, 0.55);
      const enough = state.inventory[k] >= cost[k];
      text(ctx, String(cost[k]), cx + 10, sy + 37, { size: 12, color: enough ? '#d8f0b0' : '#ff8a7a' });
      cx += 34;
    }
  });
}

/** One line telling the player the most useful thing to do right now. */
export function hintFor(state) {
  const p = state.player;
  const inv = state.inventory;
  const phase = state.clock.phase;
  const hunting = isHuntingTime(phase);
  const near = fireNear(state, 260);
  if (p.hunger < 25) {
    if (inv.meat > 0) return 'Starving! Press Q to eat meat (cook it beside a burning fire).';
    if (inv.fruit > 0) return 'Starving! Press F to eat fruit.';
    return 'Starving! Pick red berries from bushes, or hunt wolves for meat.';
  }
  if (near && near.fuel > 0 && near.fuel < 30 && inv.wood > 0) return 'Your fire is dying: stand by it and press E to feed it wood.';
  if (near && near.fuel <= 0 && inv.wood > 0) return 'Press E beside the cold fire to relight it with wood.';
  if (state.build === 'torch') return 'Click to craft a torch. It lights itself when darkness falls.';
  if (state.build) return 'Click a tile near you to build. Right-click or Esc cancels.';
  if (hunting && !near) return 'Night! Get back to your fire. Wolves fear its light.';
  if (hunting) return 'Hold the light. Click wolves in reach to strike them. Walls slow them down.';
  if (state.fires.length === 0 && canAfford(inv, 'campfire')) return 'Press 1 and click to build a campfire before night.';
  if (state.fires.length === 0) return 'Click trees for wood and rocks for stone. A campfire needs 3 wood + 2 stone.';
  if (phase > 0.4 && near && near.fuel < FIRE.fullAt && inv.wood > 0) return 'Night is coming. Feed the fire (E) so its light reaches far.';
  if (phase > 0.4 && inv.torch === 0 && canAfford(inv, 'torch')) return 'Press 3 and click to craft a torch for the night.';
  if (inv.meat > 0 && near && near.fuel > 0) return 'Press Q by the fire to eat cooked meat (+45 food, +14 health).';
  return 'Gather and build: walls (2) around your fire keep wolves out.';
}

function drawHint(ctx, state) {
  const hint = hintFor(state);
  ctx.font = `600 15px ${FONT_UI}`;
  const w = ctx.measureText(hint).width + 32;
  const x = VIEW_W / 2 - w / 2;
  const y = VIEW_H - 130;
  roundRectPath(ctx, x, y, w, 28, 14);
  ctx.fillStyle = 'rgba(20,14,10,0.7)';
  ctx.fill();
  text(ctx, hint, VIEW_W / 2, y + 14, { size: 15, align: 'center', color: '#ffe8c0' });
}

function drawBanner(ctx, state) {
  const b = state.banner;
  if (!b) return;
  const a = Math.min(1, b.life, 1);
  ctx.globalAlpha = Math.max(0, a);
  text(ctx, b.text, VIEW_W / 2, 136, { size: 26, align: 'center', font: FONT_TITLE, weight: '700', color: '#ffe2a8' });
  ctx.globalAlpha = 1;
}

/** Red (wolf) and violet (wraith) arrows on the screen edge pointing at threats not yet in view. */
export function drawThreatArrows(ctx, state) {
  const cam = state.camera;
  const margin = 30;
  for (const c of state.creatures) {
    const sx = c.x - cam.x;
    const sy = c.y - cam.y;
    if (sx > 0 && sy > 0 && sx < VIEW_W && sy < VIEW_H) continue;
    const dist = Math.hypot(c.x - state.player.x, c.y - state.player.y);
    if (dist > 1100) continue;
    const cx = VIEW_W / 2;
    const cy = VIEW_H / 2;
    const dx = sx - cx;
    const dy = sy - cy;
    const k = Math.min((cx - margin) / Math.abs(dx || 1), (cy - margin) / Math.abs(dy || 1));
    const ax = cx + dx * k;
    const ay = cy + dy * k;
    const ang = Math.atan2(dy, dx);
    const alpha = Math.max(0.3, 1 - (dist - 500) / 700);
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(ang);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = c.kind === 'wolf' ? '#ff4a3a' : '#b48cff';
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(-8, -10);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-8, 10);
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
    ctx.restore();
  }
}

export function drawHud(ctx, state, minimap, muted) {
  drawVitals(ctx, state);
  drawDayPanel(ctx, state);
  drawMinimap(ctx, state, minimap);
  drawInventory(ctx, state);
  drawHint(ctx, state);
  drawBanner(ctx, state);
  text(ctx, `P pause · M ${muted ? 'unmute' : 'mute'} · E use/feed`, VIEW_W - 18, VIEW_H - 14, { size: 12, align: 'right', color: '#d8c8a8' });
}
