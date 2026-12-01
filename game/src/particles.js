// Short-lived effects: chips, sparks, embers, blood and smoke as particles, and the "+1 wood" style
// numbers that float up from whatever was hit or gathered.

const MAX_PARTICLES = 700;

export function burst(state, x, y, count, color, opts = {}) {
  const rng = state.rng;
  const speed = opts.speed ?? 120;
  const life = opts.life ?? 0.6;
  for (let i = 0; i < count && state.particles.length < MAX_PARTICLES; i++) {
    const a = opts.angle !== undefined ? opts.angle + rng.range(-opts.spread, opts.spread) : rng.range(0, Math.PI * 2);
    const v = rng.range(speed * 0.35, speed);
    state.particles.push({
      x: x + rng.range(-3, 3),
      y: y + rng.range(-3, 3),
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - (opts.lift ?? 0),
      life: rng.range(life * 0.6, life),
      max: life,
      size: rng.range((opts.size ?? 3) * 0.6, opts.size ?? 3),
      color: Array.isArray(color) ? rng.pick(color) : color,
      gravity: opts.gravity ?? 260,
      drag: opts.drag ?? 2.5,
      glow: opts.glow ?? false,
      shape: opts.shape ?? 'square',
    });
  }
}

export function floatText(state, x, y, text, color = '#fff6d8') {
  state.texts.push({ x, y, text, color, life: 1.1, max: 1.1 });
  if (state.texts.length > 30) state.texts.shift();
}

export function updateParticles(state, dt) {
  const list = state.particles;
  let w = 0;
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    p.life -= dt;
    if (p.life <= 0) continue;
    const drag = Math.max(0, 1 - p.drag * dt);
    p.vx *= drag;
    p.vy = p.vy * drag + p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    list[w++] = p;
  }
  list.length = w;
  for (const t of state.texts) {
    t.life -= dt;
    t.y -= 38 * dt;
  }
  state.texts = state.texts.filter((t) => t.life > 0);
}
