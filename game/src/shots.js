// Staged scenes for the screenshots, chosen by ?shot=<name>&seed=<n>. Each builds a real game state with
// the real world generator and rules, then poses it: a fixed hour, a stocked pack, structures, creatures
// and effects. The frame is frozen so the same seed always gives the same picture. With no ?shot=
// the game plays normally.
import { TILE } from './config.js';
import { createGame, snapCamera, canStand } from './game.js';
import { addStructure, makeFire, makeWall } from './building.js';
import { makeCreature } from './creatures.js';
import { freeTileNear, isTileDry, makeResource, occupantAt, setOccupant } from './world.js';
import { burst, floatText, updateParticles } from './particles.js';

export const SHOT_NAMES = ['title', 'gather', 'build', 'night'];

export function readShotRequest(search) {
  const q = new URLSearchParams(search);
  const name = q.get('shot');
  if (!name || !SHOT_NAMES.includes(name)) return null;
  const seed = Number.parseInt(q.get('seed') ?? '1', 10);
  return { name, seed: Number.isFinite(seed) ? seed : 1 };
}

/** Makes sure a resource of `kind` stands within `radius` of (x, y), planting one if needed. */
function ensureResourceNear(state, kind, x, y, radius) {
  const found = state.world.resources.find((r) => r.kind === kind && !r.depleted && Math.hypot(r.x - x, r.y - y) < radius);
  if (found) return found;
  const spot = freeTileNear(state.world, x, y, 3, 7);
  if (!spot) return null;
  const res = makeResource(kind, spot.tx, spot.ty, 0.6);
  state.world.resources.push(res);
  setOccupant(state.world, spot.tx, spot.ty, res);
  return res;
}

/** Places the player next to `target`, trying each side until one is free. */
function standBeside(state, target, dist) {
  const sides = [
    [-1, 0],
    [1, 0],
    [0, 1],
    [-0.7, 0.7],
    [0.7, 0.7],
  ];
  for (const [sx, sy] of sides) {
    const x = target.x + sx * dist;
    const y = target.y - 8 + sy * dist;
    if (canStand(state, x, y)) {
      state.player.x = x;
      state.player.y = y;
      return;
    }
  }
}

/** Puts a campfire on a free tile near the player and returns it. */
function lightFireNear(state, fuel) {
  const p = state.player;
  const spot = freeTileNear(state.world, p.x + 70, p.y, 0, 4);
  return addStructure(state, makeFire(spot.tx, spot.ty, fuel));
}

/** Wall segments on a ring of tiles around a fire, along the given angular arc. */
function fenceAround(state, fire, ringTiles, fromAngle, toAngle) {
  const steps = Math.ceil(ringTiles * 2 * (toAngle - fromAngle));
  for (let i = 0; i <= steps; i++) {
    const a = fromAngle + ((toAngle - fromAngle) * i) / steps;
    const tx = fire.tx + Math.round(Math.cos(a) * ringTiles);
    const ty = fire.ty + Math.round(Math.sin(a) * ringTiles);
    if (!isTileDry(state.world, tx, ty)) continue;
    const there = occupantAt(state.world, tx, ty);
    if (there && there.type === 'wall') continue;
    if (there) {
      if (there.type !== 'resource') continue;
      state.world.resources = state.world.resources.filter((r) => r !== there);
    }
    const px = state.player;
    if (Math.abs(tx * TILE + 16 - px.x) < 30 && Math.abs(ty * TILE + 16 - px.y) < 30) continue;
    addStructure(state, makeWall(tx, ty));
  }
}

function placeCreature(state, kind, x, y, faceX, faceY) {
  const c = makeCreature(kind, x, y, state.rng);
  c.heading = Math.atan2(faceY - y, faceX - x);
  c.fade = 1;
  state.creatures.push(c);
  return c;
}

/** Builds the posed state for a shot: returns { state, mode, mouse } where mouse is in canvas pixels. */
export function stageShot(name, seed) {
  const state = createGame(seed);
  const p = state.player;
  state.banner = null;
  let mode = 'play';
  let mouse = { x: 640, y: 400 };

  if (name === 'title') {
    mode = 'title';
    state.clock.phase = 0.2;
    ensureResourceNear(state, 'bush', p.x, p.y, 260);
    p.facing = 0.4;
    snapCamera(state);
  } else if (name === 'gather') {
    state.clock.phase = 0.3;
    state.time = 12.4;
    Object.assign(state.inventory, { wood: 5, stone: 3, fruit: 2, torch: 0, meat: 0 });
    state.stats.gathered = 11;
    p.hunger = 81;
    p.health = 96;
    ensureResourceNear(state, 'rock', p.x, p.y, 300);
    ensureResourceNear(state, 'bush', p.x, p.y, 300);
    const tree = ensureResourceNear(state, 'tree', p.x, p.y, 400);
    standBeside(state, tree, 40);
    tree.stock = 2;
    tree.shake = 0.8;
    p.facing = Math.atan2(tree.y - 10 - p.y, tree.x - p.x);
    p.swingAngle = p.facing;
    p.swing = 0.1;
    p.moving = false;
    burst(state, tree.x, tree.y - 18, 14, ['#c89458', '#8b5a2b', '#e6c08a'], { speed: 150, life: 0.6, size: 3.5 });
    burst(state, tree.x, tree.y - 44, 6, ['#4f8a3c', '#6fae4d'], { speed: 60, life: 1, gravity: 60, size: 3 });
    updateParticles(state, 0.09);
    floatText(state, tree.x, tree.y - 40, '+1 wood', '#fff1c8');
    floatText(state, p.x - 30, p.y - 70, '+1 wood', '#fff1c8');
    state.texts[1].life = 0.7;
    state.texts[1].y -= 20;
    snapCamera(state, tree.x, tree.y);
    mouse = { x: tree.x - state.camera.x, y: tree.y - 14 - state.camera.y };
  } else if (name === 'build') {
    state.clock.day = 2;
    state.clock.phase = 0.545;
    state.time = 30.2;
    state.stats.nights = 1;
    state.stats.gathered = 27;
    state.stats.kills = 1;
    Object.assign(state.inventory, { wood: 6, stone: 2, fruit: 3, torch: 1, meat: 1 });
    p.health = 88;
    p.hunger = 62;
    const fire = lightFireNear(state, 140);
    fenceAround(state, fire, 3, -Math.PI * 0.95, -Math.PI * 0.05);
    p.x = fire.x - 40;
    p.y = fire.y + 22;
    p.facing = -0.9;
    state.build = 'wall';
    snapCamera(state);
    // The cursor previews the next wall segment on the ring.
    const nx = fire.tx + 3;
    const ny = fire.ty + 1;
    mouse = { x: nx * TILE + 16 - state.camera.x, y: ny * TILE + 16 - state.camera.y };
    const wolf = placeCreature(state, 'wolf', fire.x + 560, fire.y + 120, fire.x, fire.y);
    wolf.anim = 0.4;
    state.banner = { text: 'The sun is sinking. Build a fire before night.', life: 3 };
  } else if (name === 'night') {
    state.clock.day = 3;
    state.clock.phase = 0.74;
    state.time = 47.3;
    state.weather.rain = 0.35;
    state.weather.wind = 0.9;
    state.stats.nights = 2;
    state.stats.gathered = 48;
    state.stats.kills = 3;
    state.stats.built = 9;
    Object.assign(state.inventory, { wood: 4, stone: 1, fruit: 1, torch: 1, meat: 2 });
    p.health = 64;
    p.hunger = 48;
    p.torchLeft = 46;
    const fire = lightFireNear(state, 150);
    fenceAround(state, fire, 3, Math.PI * 0.1, Math.PI * 0.9);
    p.x = fire.x + 52;
    p.y = fire.y - 30;
    p.facing = 0.2;
    p.swing = 0.12;
    p.swingAngle = 0.2;
    const ring = 220;
    const around = (a, d = ring) => [fire.x + Math.cos(a) * d, fire.y + Math.sin(a) * d];
    for (const a of [-0.35, 2.75, 1.25, -2.4]) {
      const [x, y] = around(a);
      placeCreature(state, 'wolf', x, y, fire.x, fire.y).anim = a * 3;
    }
    const struck = placeCreature(state, 'wolf', p.x + 58, p.y + 8, p.x, p.y);
    struck.hp = 2;
    struck.flash = 1;
    burst(state, struck.x - 8, struck.y - 6, 10, ['#f0f0f0', '#c23a3a', '#8a1f24'], { speed: 150, life: 0.45, angle: 0, spread: 0.9 });
    const [wx, wy] = around(-1.6, 250);
    placeCreature(state, 'wraith', wx, wy, fire.x, fire.y);
    const [ox, oy] = around(-0.2, 820);
    placeCreature(state, 'wolf', ox, oy, fire.x, fire.y);
    for (let i = 0; i < 16; i++) burst(state, fire.x + (i % 5) * 3 - 6, fire.y - 14 - i * 6, 1, ['#ffb347', '#ffe08a'], { speed: 20, life: 1.4, gravity: -40, glow: true, size: 2.4 });
    updateParticles(state, 0.08);
    floatText(state, struck.x, struck.y - 34, '-1', '#ffe08a');
    state.banner = { text: 'Night 3. Stay in the firelight.', life: 3 };
    snapCamera(state, fire.x, fire.y);
    mouse = { x: struck.x - state.camera.x, y: struck.y - 8 - state.camera.y };
  }
  return { state, mode, mouse };
}
