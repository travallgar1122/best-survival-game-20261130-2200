// Light and colour over the world: a darkness layer with holes cut by every flame, a warm additive glow
// around fires and torches, the orange wash of dusk and dawn, and a grey cast when it rains.
import { VIEW_H, VIEW_W } from './config.js';
import { sunlight, warmGlow } from './clock.js';

export function createLightLayer() {
  const canvas = document.createElement('canvas');
  canvas.width = VIEW_W;
  canvas.height = VIEW_H;
  return canvas;
}

/** How dark the scene is, 0 (noon, clear) to about 0.95 (midnight in rain). */
export function darknessOf(state) {
  return Math.min(0.95, (1 - sunlight(state.clock.phase)) * 0.84 + state.weather.rain * 0.1);
}

/** Draws the light pass over the world. `lights` are in world space; `cam` is the camera's top-left. */
export function drawLighting(ctx, layer, state, lights, cam) {
  const phase = state.clock.phase;
  const dark = darknessOf(state);
  const glow = warmGlow(phase);

  if (glow > 0.01) {
    ctx.save();
    ctx.globalCompositeOperation = 'overlay';
    ctx.fillStyle = `rgba(255,110,40,${glow * 0.45})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = `rgba(255,120,60,${glow * 0.12})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.restore();
  }

  if (state.weather.rain > 0.02) {
    ctx.fillStyle = `rgba(50,62,82,${state.weather.rain * 0.22})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }

  if (dark > 0.02) {
    const g = layer.getContext('2d');
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, VIEW_W, VIEW_H);
    g.fillStyle = `rgba(6,9,28,${dark})`;
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    g.globalCompositeOperation = 'destination-out';
    for (const l of lights) {
      const x = l.x - cam.x;
      const y = l.y - cam.y;
      if (x < -l.r || y < -l.r || x > VIEW_W + l.r || y > VIEW_H + l.r) continue;
      const grad = g.createRadialGradient(x, y, 0, x, y, l.r);
      const core = l.kind === 'self' ? 0.55 : 1;
      grad.addColorStop(0, `rgba(0,0,0,${core})`);
      grad.addColorStop(0.5, `rgba(0,0,0,${core * 0.85})`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grad;
      g.beginPath();
      g.arc(x, y, l.r, 0, Math.PI * 2);
      g.fill();
    }
    g.globalCompositeOperation = 'source-over';
    ctx.drawImage(layer, 0, 0);
  }

  // Warm light that adds to whatever it falls on.
  const warmth = 0.12 + dark * 0.3;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const l of lights) {
    if (l.kind === 'self') continue;
    const x = l.x - cam.x;
    const y = l.y - cam.y;
    const r = l.r * 0.75;
    if (x < -r || y < -r || x > VIEW_W + r || y > VIEW_H + r) continue;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, `rgba(255,150,60,${warmth})`);
    grad.addColorStop(0.4, `rgba(255,100,30,${warmth * 0.45})`);
    grad.addColorStop(1, 'rgba(255,80,20,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
