// Building and crafting: what each build costs, where it may stand, placing campfires and wall
// segments on the tile grid, crafting torches, keeping fires fed, and the light every flame casts.
import { BUILD_RANGE, COSTS, FIRE, PLAYER, TILE, TORCH, WALL } from './config.js';
import { isTileDry, occupantAt, setOccupant } from './world.js';
import { burst, floatText } from './particles.js';

/** The build menu, in key order (1, 2, 3). */
export const BUILD_MENU = [
  { id: 'campfire', key: '1', label: 'Campfire', note: 'light that wolves fear' },
  { id: 'wall', key: '2', label: 'Wall', note: 'blocks wolves until broken' },
  { id: 'torch', key: '3', label: 'Torch', note: 'carried light for the night' },
];

export function canAfford(inventory, id) {
  const cost = COSTS[id];
  return Object.keys(cost).every((k) => inventory[k] >= cost[k]);
}

function pay(inventory, id) {
  const cost = COSTS[id];
  for (const k of Object.keys(cost)) inventory[k] -= cost[k];
}

export function costText(id) {
  const cost = COSTS[id];
  return Object.keys(cost)
    .map((k) => `${cost[k]} ${k}`)
    .join(' + ');
}

/** The tile under a world point. */
export function tileUnder(x, y) {
  return { tx: Math.floor(x / TILE), ty: Math.floor(y / TILE) };
}

/** Why a build cannot go on this tile (a short reason), or '' when it can. */
export function placementProblem(state, id, tx, ty) {
  if (!canAfford(state.inventory, id)) return `Need ${costText(id)}`;
  const cx = tx * TILE + 16;
  const cy = ty * TILE + 16;
  const p = state.player;
  if (Math.hypot(cx - p.x, cy - p.y) > BUILD_RANGE) return 'Too far away';
  if (!isTileDry(state.world, tx, ty)) return 'Needs dry ground';
  if (occupantAt(state.world, tx, ty)) return 'Something is in the way';
  const half = TILE / 2 + 2;
  const overlaps = (b) => Math.abs(b.x - cx) < half + b.r && Math.abs(b.y - cy) < half + b.r;
  if (overlaps(p)) return 'You are standing there';
  if (state.creatures.some((c) => c.kind === 'wolf' && overlaps(c))) return 'A creature is there';
  return '';
}

export function makeFire(tx, ty, fuel = FIRE.startFuel) {
  return { type: 'fire', tx, ty, x: tx * TILE + 16, y: ty * TILE + 18, fuel, solid: true, radius: 12, flicker: 0 };
}

export function makeWall(tx, ty) {
  return { type: 'wall', tx, ty, x: tx * TILE + 16, y: ty * TILE + 30, hp: WALL.hp, maxHp: WALL.hp, solid: true, hit: 0 };
}

/** Puts a ready-made fire or wall into the world (no cost): used by building and by staged scenes. */
export function addStructure(state, thing) {
  setOccupant(state.world, thing.tx, thing.ty, thing);
  if (thing.type === 'fire') state.fires.push(thing);
  else state.walls.push(thing);
  return thing;
}

export function removeWall(state, wall) {
  setOccupant(state.world, wall.tx, wall.ty, null);
  state.walls = state.walls.filter((w) => w !== wall);
}

/** The player clicked with a build selected: craft a torch, or place a fire or wall at the tile. */
export function tryBuild(state, worldX, worldY) {
  const id = state.build;
  if (id === 'torch') {
    if (!canAfford(state.inventory, 'torch')) {
      floatText(state, state.player.x, state.player.y - 40, `Need ${costText('torch')}`, '#ff9a8a');
      state.sfx.push('deny');
      return false;
    }
    pay(state.inventory, 'torch');
    state.inventory.torch += 1;
    floatText(state, state.player.x, state.player.y - 40, '+1 torch', '#ffd27a');
    state.sfx.push('craft');
    return true;
  }
  const { tx, ty } = tileUnder(worldX, worldY);
  const problem = placementProblem(state, id, tx, ty);
  if (problem) {
    floatText(state, tx * TILE + 16, ty * TILE, problem, '#ff9a8a');
    state.sfx.push('deny');
    return false;
  }
  pay(state.inventory, id);
  const thing = addStructure(state, id === 'campfire' ? makeFire(tx, ty) : makeWall(tx, ty));
  burst(state, thing.x, ty * TILE + 24, 14, ['#b89a72', '#8d7556', '#d8c4a0'], { speed: 90, life: 0.5, gravity: 120 });
  state.sfx.push('build');
  state.stats.built += 1;
  if (id === 'campfire' && !canAfford(state.inventory, 'campfire')) state.build = null;
  if (id === 'wall' && !canAfford(state.inventory, 'wall')) state.build = null;
  return true;
}

export function fireRadius(fire) {
  if (fire.fuel <= 0) return 0;
  const k = Math.min(1, fire.fuel / FIRE.fullAt);
  return FIRE.minRadius + (FIRE.maxRadius - FIRE.minRadius) * Math.sqrt(k);
}

/** The nearest burning or dead fire within `range` of the player, or null. */
export function fireNear(state, range) {
  let best = null;
  let bestD = range;
  for (const f of state.fires) {
    const d = Math.hypot(f.x - state.player.x, f.y - state.player.y);
    if (d < bestD) {
      best = f;
      bestD = d;
    }
  }
  return best;
}

/** True when the player stands in the warm light of a burning fire (for cooking and resting). */
export function isNearBurningFire(state, range = FIRE.cookRange) {
  return state.fires.some((f) => f.fuel > 0 && Math.hypot(f.x - state.player.x, f.y - state.player.y) < range);
}

export function feedFire(state, fire) {
  if (state.inventory.wood <= 0) {
    floatText(state, fire.x, fire.y - 30, 'No wood to burn', '#ff9a8a');
    state.sfx.push('deny');
    return false;
  }
  if (fire.fuel >= FIRE.maxFuel - 5) {
    floatText(state, fire.x, fire.y - 30, 'Fire is full', '#ffe2a8');
    return false;
  }
  state.inventory.wood -= 1;
  const relit = fire.fuel <= 0;
  fire.fuel = Math.min(FIRE.maxFuel, fire.fuel + FIRE.fuelPerWood);
  burst(state, fire.x, fire.y - 8, 18, ['#ffcf4a', '#ff7a22', '#fff1a8'], { speed: 140, life: 0.7, gravity: -160, glow: true, size: 3 });
  floatText(state, fire.x, fire.y - 34, relit ? 'Relit!' : '+fuel', '#ffd27a');
  state.sfx.push('feed');
  return true;
}

export function updateFires(state, dt) {
  const burn = 1 + state.weather.rain * FIRE.rainBurn;
  for (const f of state.fires) {
    if (f.fuel <= 0) continue;
    f.fuel = Math.max(0, f.fuel - dt * burn);
    f.flicker += dt;
    if (state.rng.chance(dt * (6 + 10 * Math.min(1, f.fuel / FIRE.fullAt)))) {
      burst(state, f.x + state.rng.range(-6, 6), f.y - 14, 1, ['#ffb347', '#ff6a1f', '#ffe08a'], {
        speed: 30,
        life: 1.4,
        gravity: -45,
        drag: 0.6,
        glow: true,
        size: 2.4,
      });
    }
    if (f.fuel <= 0) {
      burst(state, f.x, f.y - 10, 12, ['#5a5a5a', '#7a7a7a'], { speed: 40, life: 1.6, gravity: -50, drag: 0.8, size: 5, shape: 'round' });
      floatText(state, f.x, f.y - 30, 'The fire died', '#ffb08a');
      state.sfx.push('fizzle');
    }
  }
  for (const w of state.walls) w.hit = Math.max(0, w.hit - dt * 4);
}

/**
 * Every light in the world: burning fires, the player's lit torch, and a faint glow around the
 * player. `fear` is the radius creatures will not cross (0 for the glow, which they ignore).
 */
export function lightsOf(state) {
  const lights = [];
  for (const f of state.fires) {
    const r = fireRadius(f);
    if (r <= 0) continue;
    const wobble = 1 + Math.sin(state.time * 9 + f.tx) * 0.025 + Math.sin(state.time * 23 + f.ty) * 0.015;
    lights.push({ x: f.x, y: f.y - 8, r: r * wobble, fear: r * FIRE.fear, kind: 'fire' });
  }
  const p = state.player;
  if (p.torchLeft > 0) {
    lights.push({ x: p.x, y: p.y - 10, r: TORCH.radius * (1 + Math.sin(state.time * 13) * 0.03), fear: TORCH.radius * TORCH.fear, kind: 'torch' });
  }
  lights.push({ x: p.x, y: p.y - 8, r: PLAYER.ambientLight, fear: 0, kind: 'self' });
  return lights;
}
