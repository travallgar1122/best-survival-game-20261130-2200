// Night threats. Wolves run on the ground, prowl at the edge of firelight, gnaw through walls in their
// way and now and then lunge past a carried torch. Shadow wraiths (from day 2) float over everything
// but burn in any light. At dawn the wolves slink away and the wraiths dissolve.
import { CREATURES, SPAWN, WALL } from './config.js';
import { isHuntingTime } from './clock.js';
import { isBlocked, moveBody } from './world.js';
import { removeWall } from './building.js';
import { hurtPlayer } from './player.js';
import { burst, floatText } from './particles.js';

export function makeCreature(kind, x, y, rng) {
  const spec = CREATURES[kind];
  return {
    kind,
    x,
    y,
    r: spec.radius,
    hp: spec.hp,
    maxHp: spec.hp,
    speed: spec.speed * rng.range(0.9, 1.1),
    damage: spec.damage,
    heading: 0,
    kx: 0,
    ky: 0,
    retreat: 0,
    flash: 0,
    biteCooldown: 0,
    boldTimer: rng.range(5, 11),
    bold: 0,
    circleDir: rng.chance(0.5) ? 1 : -1,
    anim: rng.range(0, 10),
    fade: kind === 'wraith' ? 0 : 1,
    gone: false,
  };
}

/** A spot out of sight, out of every light, where a creature of this kind can stand; null if none found. */
function findSpawnPoint(state, lights, kind) {
  const p = state.player;
  const rng = state.rng;
  for (let attempt = 0; attempt < 24; attempt++) {
    const a = rng.range(0, Math.PI * 2);
    const d = rng.range(SPAWN.minDist, SPAWN.maxDist);
    const x = p.x + Math.cos(a) * d;
    const y = p.y + Math.sin(a) * d;
    if (kind === 'wolf' && isBlocked(state.world, x, y, CREATURES.wolf.radius)) continue;
    if (kind === 'wraith' && isBlocked(state.world, x, y, 2)) continue;
    if (lights.some((l) => l.fear > 0 && Math.hypot(x - l.x, y - l.y) < l.r + 40)) continue;
    return { x, y };
  }
  return null;
}

/** During the night, adds creatures over time up to a cap that grows with each day survived. */
export function updateSpawning(state, dt, lights) {
  if (!isHuntingTime(state.clock.phase)) {
    state.spawnTimer = 1.5;
    return;
  }
  state.spawnTimer -= dt;
  if (state.spawnTimer > 0) return;
  const rng = state.rng;
  const day = state.clock.day;
  const cap = Math.min(SPAWN.maxCap, SPAWN.baseCap + (day - 1) * SPAWN.capPerDay);
  state.spawnTimer = rng.range(2.5, 5) / (1 + (day - 1) * 0.2);
  const alive = state.creatures.filter((c) => !c.gone).length;
  if (alive >= cap) return;
  const kind = day >= SPAWN.firstWraithDay && rng.chance(0.35) ? 'wraith' : 'wolf';
  const at = findSpawnPoint(state, lights, kind);
  if (!at) return;
  state.creatures.push(makeCreature(kind, at.x, at.y, rng));
  // Wolves often come in pairs.
  if (kind === 'wolf' && alive + 1 < cap && rng.chance(0.45)) {
    const x = at.x + rng.range(-40, 40);
    const y = at.y + rng.range(-40, 40);
    if (!isBlocked(state.world, x, y, CREATURES.wolf.radius)) state.creatures.push(makeCreature('wolf', x, y, rng));
  }
}

/** Steering away from every light the creature fears, plus a sideways pull so it prowls around the edge. */
function lightAvoidance(c, lights) {
  let sx = 0;
  let sy = 0;
  let burning = false;
  for (const l of lights) {
    if (l.kind === 'self') continue;
    if (c.kind === 'wolf' && l.kind === 'torch' && c.bold > 0) continue;
    const dx = c.x - l.x;
    const dy = c.y - l.y;
    const d = Math.hypot(dx, dy) || 1;
    const edge = l.fear + c.r;
    if (d < edge + 40) {
      const push = Math.min(2.5, (edge + 40 - d) / 40);
      const nx = dx / d;
      const ny = dy / d;
      sx += nx * push * 1.6 - ny * c.circleDir * push * 0.7;
      sy += ny * push * 1.6 + nx * c.circleDir * push * 0.7;
    }
    if (c.kind === 'wraith' && d < l.r * 0.8) burning = true;
  }
  return { sx, sy, burning };
}

function gnawWall(state, c, wall, dt) {
  wall.hp -= WALL.biteDamagePerSecond * dt;
  wall.hit = 1;
  if (state.rng.chance(dt * 8)) burst(state, wall.x, wall.y - 16, 2, ['#a8743f', '#6f4a26'], { speed: 90, life: 0.4, size: 3 });
  if (wall.hp <= 0) {
    removeWall(state, wall);
    burst(state, wall.x, wall.y - 14, 18, ['#a8743f', '#6f4a26', '#d9a066'], { speed: 160, life: 0.7, size: 4 });
    floatText(state, wall.x, wall.y - 40, 'Wall broken!', '#ff9a8a');
    state.sfx.push('break');
  }
}

export function updateCreatures(state, dt, lights) {
  const hunting = isHuntingTime(state.clock.phase);
  const p = state.player;
  const rng = state.rng;
  for (const c of state.creatures) {
    c.anim += dt;
    c.flash = Math.max(0, c.flash - dt * 5);
    c.biteCooldown -= dt;
    c.retreat -= dt;
    if (c.hp <= 0) {
      c.gone = true;
      continue;
    }
    if (c.kind === 'wraith') c.fade = hunting ? Math.min(1, c.fade + dt * 1.5) : c.fade - dt * 0.6;
    if (c.fade <= 0 && !hunting) {
      burst(state, c.x, c.y - 10, 14, ['#8a63d2', '#3a2266', '#cdb8ff'], { speed: 60, life: 1, gravity: -40, size: 4, shape: 'round' });
      c.gone = true;
      continue;
    }

    const toPx = p.x - c.x;
    const toPy = p.y - c.y;
    const dist = Math.hypot(toPx, toPy) || 1;
    let dx = toPx / dist;
    let dy = toPy / dist;
    if (!hunting) {
      dx = -dx;
      dy = -dy;
      if (dist > SPAWN.despawnDist) {
        c.gone = true;
        continue;
      }
    }
    if (c.retreat > 0) {
      dx = -dx;
      dy = -dy;
    }

    c.boldTimer -= dt;
    c.bold -= dt;
    if (c.boldTimer <= 0) {
      c.bold = 1.8;
      c.boldTimer = rng.range(7, 13);
    }

    const { sx, sy, burning } = lightAvoidance(c, lights);
    if (burning && hunting) {
      c.hp -= CREATURES.wraith.lightBurn * dt;
      c.flash = Math.max(c.flash, 0.4);
      if (rng.chance(dt * 18)) burst(state, c.x, c.y - 10, 1, ['#cdb8ff', '#8a63d2'], { speed: 40, life: 0.8, gravity: -50, glow: true });
      if (c.hp <= 0) {
        floatText(state, c.x, c.y - 30, 'Burned away', '#d9c8ff');
        burst(state, c.x, c.y - 10, 18, ['#8a63d2', '#cdb8ff'], { speed: 120, life: 0.8, glow: true });
      }
    }
    let vx = dx + sx;
    let vy = dy + sy;
    const vl = Math.hypot(vx, vy) || 1;
    vx /= vl;
    vy /= vl;
    let speed = c.speed * (hunting ? 1 : 1.25);
    if (c.kind === 'wolf' && hunting && c.retreat <= 0 && dist < CREATURES.wolf.lungeRange) speed *= CREATURES.wolf.lungeBoost;

    const mx = (vx * speed + c.kx) * dt;
    const my = (vy * speed + c.ky) * dt;
    const fade = Math.max(0, 1 - dt * 8);
    c.kx *= fade;
    c.ky *= fade;
    if (c.kind === 'wolf') {
      const bumped = moveBody(state.world, c, mx, my);
      if (bumped && bumped !== true && bumped.type === 'wall' && hunting) gnawWall(state, c, bumped, dt);
      else if (bumped) moveBody(state.world, c, -vy * speed * dt * c.circleDir, vx * speed * dt * c.circleDir);
    } else {
      c.x += mx;
      c.y += my;
    }
    const want = Math.atan2(vy, vx);
    let turn = want - c.heading;
    while (turn > Math.PI) turn -= Math.PI * 2;
    while (turn < -Math.PI) turn += Math.PI * 2;
    c.heading += turn * Math.min(1, dt * 10);

    if (hunting && c.biteCooldown <= 0 && Math.hypot(p.x - c.x, p.y - c.y) < c.r + p.r + 5) {
      if (hurtPlayer(state, c.damage, c.x, c.y)) {
        c.biteCooldown = 1.1;
        c.retreat = 0.7;
        if (c.kind === 'wolf') state.sfx.push('bite');
      }
    }
  }
  separateCreatures(state.creatures);
  state.creatures = state.creatures.filter((c) => !c.gone);
}

/** Keeps creatures from stacking on one another. */
function separateCreatures(list) {
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i];
      const b = list[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 1;
      const min = a.r + b.r;
      if (d < min) {
        const push = (min - d) * 0.25;
        a.kx -= (dx / d) * push * 30;
        a.ky -= (dy / d) * push * 30;
        b.kx += (dx / d) * push * 30;
        b.ky += (dy / d) * push * 30;
      }
    }
  }
}
