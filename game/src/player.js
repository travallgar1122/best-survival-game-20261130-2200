// The survivor: walking, hunger and health, the torch they carry, swinging at whatever is in reach
// (creatures first, then trees, rocks and bushes), picking things up and eating.
import { FIRE, FOOD, HUNGER, PLAYER, RESOURCES, DAY_SECONDS, TORCH } from './config.js';
import { moveBody } from './world.js';
import { burst, floatText } from './particles.js';
import { feedFire, fireNear, isNearBurningFire } from './building.js';
import { sunlight } from './clock.js';

export function createPlayer(x, y) {
  return {
    x,
    y,
    r: PLAYER.radius,
    health: PLAYER.maxHealth,
    hunger: PLAYER.maxHunger,
    facing: 0,
    walk: 0,
    moving: false,
    swing: 0,
    swingAngle: 0,
    cooldown: 0,
    invuln: 0,
    hurtFlash: 0,
    kx: 0,
    ky: 0,
    sinceHurt: 99,
    torchLeft: 0,
  };
}

/** One simulation step for the survivor. `controls` holds a move vector and the aim point in world space. */
export function updatePlayer(state, controls, dt) {
  const p = state.player;
  let mx = controls.moveX;
  let my = controls.moveY;
  const len = Math.hypot(mx, my);
  p.moving = len > 0;
  if (len > 0) {
    mx /= len;
    my /= len;
    p.walk += dt;
  }
  const speed = PLAYER.speed * (p.hunger <= 0 ? 0.8 : 1);
  moveBody(state.world, p, (mx * speed + p.kx) * dt, (my * speed + p.ky) * dt);
  const fade = Math.max(0, 1 - dt * 9);
  p.kx *= fade;
  p.ky *= fade;
  p.facing = Math.atan2(controls.aimY - p.y, controls.aimX - p.x);

  p.swing = Math.max(0, p.swing - dt);
  p.cooldown = Math.max(0, p.cooldown - dt);
  p.invuln = Math.max(0, p.invuln - dt);
  p.hurtFlash = Math.max(0, p.hurtFlash - dt * 2.5);
  p.sinceHurt += dt;

  // Hunger drains all the time; an empty belly hurts, a full one heals.
  p.hunger = Math.max(0, p.hunger - HUNGER.drainPerSecond * dt);
  if (p.hunger <= 0) {
    p.health -= HUNGER.starveDamage * dt;
    p.sinceHurt = 0;
  } else if (p.hunger > HUNGER.regenThreshold && p.sinceHurt > HUNGER.regenDelay) {
    const rest = isNearBurningFire(state) ? 1.8 : 1;
    p.health = Math.min(PLAYER.maxHealth, p.health + HUNGER.regenPerSecond * rest * dt);
  }

  // A carried torch lights itself when the light fails and burns down while lit.
  if (p.torchLeft > 0) {
    p.torchLeft = Math.max(0, p.torchLeft - dt);
    if (p.torchLeft === 0) floatText(state, p.x, p.y - 40, 'Torch burnt out', '#ffb08a');
  } else if (state.inventory.torch > 0 && sunlight(state.clock.phase) < 0.45) {
    state.inventory.torch -= 1;
    p.torchLeft = TORCH.burnSeconds;
    floatText(state, p.x, p.y - 40, 'Torch lit', '#ffd27a');
    state.sfx.push('feed');
  }

  collectPickups(state);
}

function collectPickups(state) {
  const p = state.player;
  for (const item of state.pickups) {
    if (Math.hypot(item.x - p.x, item.y - p.y) < 26) {
      item.taken = true;
      state.inventory[item.kind] += 1;
      floatText(state, item.x, item.y - 20, `+1 ${item.kind}`, '#ffd9b0');
      state.sfx.push('pick');
    }
  }
  state.pickups = state.pickups.filter((i) => !i.taken);
}

export function hurtPlayer(state, amount, fromX, fromY) {
  const p = state.player;
  if (p.invuln > 0 || p.health <= 0) return false;
  p.health = Math.max(0, p.health - amount);
  p.invuln = PLAYER.invulnTime;
  p.hurtFlash = 1;
  p.sinceHurt = 0;
  const a = Math.atan2(p.y - fromY, p.x - fromX);
  p.kx = Math.cos(a) * 320;
  p.ky = Math.sin(a) * 320;
  state.camera.shake = Math.max(state.camera.shake, 9);
  burst(state, p.x, p.y - 8, 10, ['#d9303a', '#9e1a24'], { speed: 140, life: 0.5 });
  floatText(state, p.x, p.y - 34, `-${Math.round(amount)}`, '#ff6b6b');
  state.sfx.push('hurt');
  return true;
}

function angleGap(a, b) {
  let d = Math.abs(a - b) % (Math.PI * 2);
  if (d > Math.PI) d = Math.PI * 2 - d;
  return d;
}

/** The creature a swing toward (aimX, aimY) would hit: in reach and roughly where the player aims. */
function creatureInReach(state, aimX, aimY) {
  const p = state.player;
  let best = null;
  let bestScore = Infinity;
  for (const c of state.creatures) {
    if (c.hp <= 0) continue;
    const d = Math.hypot(c.x - p.x, c.y - p.y);
    if (d > PLAYER.reach + c.r) continue;
    const toMouse = Math.hypot(c.x - aimX, c.y - aimY);
    const gap = angleGap(Math.atan2(c.y - p.y, c.x - p.x), p.facing);
    if (toMouse > 70 && gap > 1.1) continue;
    const score = toMouse + gap * 40;
    if (score < bestScore) {
      best = c;
      bestScore = score;
    }
  }
  return best;
}

/** The resource a swing toward (aimX, aimY) would gather, or null. */
export function resourceInReach(state, aimX, aimY, needAim = true) {
  const p = state.player;
  let best = null;
  let bestScore = Infinity;
  for (const r of state.world.resources) {
    if (r.depleted) continue;
    const ry = r.y - 10;
    const d = Math.hypot(r.x - p.x, ry - p.y);
    if (d > PLAYER.reach + 14) continue;
    const toMouse = Math.hypot(r.x - aimX, ry - aimY);
    const gap = angleGap(Math.atan2(ry - p.y, r.x - p.x), p.facing);
    if (needAim && toMouse > 56 && gap > 0.9) continue;
    const score = needAim ? toMouse + gap * 30 : d;
    if (score < bestScore) {
      best = r;
      bestScore = score;
    }
  }
  return best;
}

/** A click with no build selected: strike a creature if one is in reach, otherwise gather. */
export function swingAt(state, aimX, aimY) {
  const p = state.player;
  if (p.cooldown > 0 || p.health <= 0) return;
  p.cooldown = PLAYER.attackCooldown;
  p.swing = PLAYER.swingTime;
  p.swingAngle = Math.atan2(aimY - p.y, aimX - p.x);
  const target = creatureInReach(state, aimX, aimY);
  if (target) {
    strikeCreature(state, target);
    return;
  }
  const res = resourceInReach(state, aimX, aimY);
  if (res) gatherFrom(state, res);
  else state.sfx.push('whoosh');
}

function strikeCreature(state, c) {
  const p = state.player;
  c.hp -= 1;
  c.flash = 1;
  const a = Math.atan2(c.y - p.y, c.x - p.x);
  c.kx = Math.cos(a) * 380;
  c.ky = Math.sin(a) * 380;
  c.retreat = Math.max(c.retreat, 0.45);
  state.camera.shake = Math.max(state.camera.shake, 5);
  state.hitstop = 0.05;
  const colors = c.kind === 'wolf' ? ['#f0f0f0', '#c23a3a', '#8a1f24'] : ['#b48cff', '#e2d4ff', '#6a3fc2'];
  burst(state, c.x, c.y - 6, 12, colors, { speed: 170, life: 0.45, angle: a, spread: 0.9 });
  state.sfx.push('hit');
  if (c.hp <= 0) {
    state.stats.kills += 1;
    if (c.kind === 'wolf') {
      state.pickups.push({ kind: 'meat', x: c.x, y: c.y, bob: state.rng.next() * 6 });
      floatText(state, c.x, c.y - 30, 'Wolf slain', '#ffe2a8');
    } else {
      floatText(state, c.x, c.y - 30, 'Wraith banished', '#d9c8ff');
    }
    burst(state, c.x, c.y - 6, 24, colors, { speed: 220, life: 0.8 });
    state.sfx.push('kill');
  }
}

/** Takes one unit from a tree, rock or bush; a spent one stays as a stump, rubble or bare bush and regrows. */
export function gatherFrom(state, res) {
  const kind = res.kind;
  const item = kind === 'tree' ? 'wood' : kind === 'rock' ? 'stone' : 'fruit';
  res.stock -= 1;
  res.shake = 1;
  state.inventory[item] += 1;
  state.stats.gathered += 1;
  const fx = res.x;
  const fy = res.y - (kind === 'tree' ? 18 : 10);
  if (kind === 'tree') {
    burst(state, fx, fy, 10, ['#c89458', '#8b5a2b', '#e6c08a'], { speed: 150, life: 0.5, size: 3.5 });
    burst(state, fx, fy - 26, 5, ['#4f8a3c', '#6fae4d'], { speed: 60, life: 1, gravity: 60, size: 3 });
    state.sfx.push('chop');
  } else if (kind === 'rock') {
    burst(state, fx, fy, 12, ['#b8bcc2', '#7d8288', '#fff7d0'], { speed: 180, life: 0.45, size: 3 });
    state.sfx.push('mine');
  } else {
    burst(state, fx, fy, 6, ['#d8344a', '#5ea33d'], { speed: 80, life: 0.5, size: 3, shape: 'round' });
    state.sfx.push('pick');
  }
  floatText(state, fx, fy - 18, `+1 ${item}`, '#fff1c8');
  if (res.stock <= 0) {
    res.depleted = true;
    res.regrowIn = RESOURCES[kind].regrowDays * DAY_SECONDS;
    if (kind === 'tree') state.sfx.push('fell');
  }
}

/** The E key: feed a nearby fire if you carry wood, otherwise gather the nearest thing in reach. */
export function interact(state) {
  const fire = fireNear(state, FIRE.feedRange);
  const fireHasRoom = fire && fire.fuel < FIRE.maxFuel - 5;
  if (fireHasRoom && state.inventory.wood > 0) {
    feedFire(state, fire);
    return;
  }
  const p = state.player;
  if (p.cooldown > 0) return;
  const res = resourceInReach(state, p.x, p.y, false);
  if (res) {
    p.cooldown = PLAYER.attackCooldown;
    p.swing = PLAYER.swingTime;
    p.swingAngle = Math.atan2(res.y - 10 - p.y, res.x - p.x);
    gatherFrom(state, res);
  } else if (fire) {
    feedFire(state, fire); // explains why: no wood, or the fire is already full
  } else {
    floatText(state, p.x, p.y - 40, 'Nothing in reach', '#e8dcc0');
  }
}

export function eatFruit(state) {
  const p = state.player;
  if (state.inventory.fruit <= 0) {
    floatText(state, p.x, p.y - 40, 'No fruit', '#ff9a8a');
    state.sfx.push('deny');
    return;
  }
  state.inventory.fruit -= 1;
  p.hunger = Math.min(PLAYER.maxHunger, p.hunger + FOOD.fruit.hunger);
  p.health = Math.min(PLAYER.maxHealth, p.health + FOOD.fruit.health);
  floatText(state, p.x, p.y - 40, `+${FOOD.fruit.hunger} food`, '#9fe08a');
  state.sfx.push('eat');
}

/** Meat is best cooked: beside a burning fire it feeds and heals, eaten raw it makes you sick. */
export function eatMeat(state) {
  const p = state.player;
  if (state.inventory.meat <= 0) {
    floatText(state, p.x, p.y - 40, 'No meat', '#ff9a8a');
    state.sfx.push('deny');
    return;
  }
  state.inventory.meat -= 1;
  if (isNearBurningFire(state)) {
    p.hunger = Math.min(PLAYER.maxHunger, p.hunger + FOOD.cookedMeat.hunger);
    p.health = Math.min(PLAYER.maxHealth, p.health + FOOD.cookedMeat.health);
    state.stats.cooked += 1;
    burst(state, p.x, p.y - 20, 8, ['#c9c9c9', '#a8a8a8'], { speed: 30, life: 1.2, gravity: -60, size: 4, shape: 'round' });
    floatText(state, p.x, p.y - 40, `Cooked meat +${FOOD.cookedMeat.hunger}`, '#ffd27a');
    state.sfx.push('eat');
  } else {
    p.hunger = Math.min(PLAYER.maxHunger, p.hunger + FOOD.rawMeat.hunger);
    p.health = Math.max(1, p.health + FOOD.rawMeat.health);
    p.hurtFlash = 0.6;
    floatText(state, p.x, p.y - 40, `Raw meat! ${FOOD.rawMeat.health} hp`, '#ff9a8a');
    state.sfx.push('hurt');
  }
}
