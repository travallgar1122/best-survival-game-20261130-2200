// The island: a height field shaped by noise and a radial falloff, the resources scattered on it,
// a one-thing-per-tile occupancy grid for trees, rocks, walls and fires, and circle collision.
import { HEIGHT_CELL, LEVEL, MAP_TILES, RESOURCES, TILE, WORLD_PX } from './config.js';
import { createRng, fractalNoise } from './random.js';

const H_SIZE = WORLD_PX / HEIGHT_CELL;

/** Raw island height at a world pixel: high in the middle, sinking into the sea at the edges. */
function islandHeight(x, y, seed) {
  const nx = x / WORLD_PX - 0.5;
  const ny = y / WORLD_PX - 0.5;
  const d = Math.sqrt(nx * nx + ny * ny) * 2;
  const broad = fractalNoise(x / 700, y / 700, seed, 4);
  const detail = fractalNoise(x / 170, y / 170, seed + 7, 2);
  return broad * 0.55 + detail * 0.12 + 0.55 - d * d * 0.95;
}

/** How lush (forested) a point is, in [0, 1). Shared by terrain colouring and tree placement. */
export function lushness(x, y, seed) {
  return fractalNoise(x / 420, y / 420, seed + 31, 3);
}

export function generateWorld(seed) {
  const heights = new Float32Array(H_SIZE * H_SIZE);
  for (let j = 0; j < H_SIZE; j++) {
    for (let i = 0; i < H_SIZE; i++) {
      heights[j * H_SIZE + i] = islandHeight((i + 0.5) * HEIGHT_CELL, (j + 0.5) * HEIGHT_CELL, seed);
    }
  }
  const world = {
    seed,
    heights,
    occupant: new Array(MAP_TILES * MAP_TILES).fill(null),
    resources: [],
    spawn: { x: WORLD_PX / 2, y: WORLD_PX / 2 },
  };
  world.spawn = findSpawn(world);
  scatterResources(world, seed);
  return world;
}

export function heightAt(world, x, y) {
  const i = Math.floor(x / HEIGHT_CELL);
  const j = Math.floor(y / HEIGHT_CELL);
  if (i < 0 || j < 0 || i >= H_SIZE || j >= H_SIZE) return 0;
  return world.heights[j * H_SIZE + i];
}

export function isLand(world, x, y) {
  return heightAt(world, x, y) > LEVEL.water;
}

/** True when a whole tile is dry ground: its centre and four inner corners are above the waterline. */
export function isTileDry(world, tx, ty) {
  if (tx < 1 || ty < 1 || tx >= MAP_TILES - 1 || ty >= MAP_TILES - 1) return false;
  const x0 = tx * TILE;
  const y0 = ty * TILE;
  return (
    isLand(world, x0 + 16, y0 + 16) &&
    isLand(world, x0 + 3, y0 + 3) &&
    isLand(world, x0 + 29, y0 + 3) &&
    isLand(world, x0 + 3, y0 + 29) &&
    isLand(world, x0 + 29, y0 + 29)
  );
}

export function tileIndex(tx, ty) {
  return ty * MAP_TILES + tx;
}

export function occupantAt(world, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= MAP_TILES || ty >= MAP_TILES) return null;
  return world.occupant[tileIndex(tx, ty)];
}

export function setOccupant(world, tx, ty, thing) {
  world.occupant[tileIndex(tx, ty)] = thing;
}

/** The dry tile closest to the island's middle with room around it: where the survivor wakes up. */
function findSpawn(world) {
  const mid = MAP_TILES / 2;
  let best = null;
  let bestScore = Infinity;
  for (let ty = 2; ty < MAP_TILES - 2; ty++) {
    for (let tx = 2; tx < MAP_TILES - 2; tx++) {
      const h = heightAt(world, tx * TILE + 16, ty * TILE + 16);
      if (h < LEVEL.sand + 0.05 || h > LEVEL.highland) continue;
      if (!isTileDry(world, tx, ty)) continue;
      const score = Math.hypot(tx - mid, ty - mid);
      if (score < bestScore) {
        bestScore = score;
        best = { tx, ty };
      }
    }
  }
  if (!best) best = { tx: mid, ty: mid };
  return { x: best.tx * TILE + 16, y: best.ty * TILE + 16, tx: best.tx, ty: best.ty };
}

export function makeResource(kind, tx, ty, variant) {
  const spec = RESOURCES[kind];
  return {
    type: 'resource',
    kind,
    tx,
    ty,
    x: tx * TILE + 16 + (variant - 0.5) * 8,
    y: ty * TILE + 18 + (((variant * 7) % 1) - 0.5) * 6,
    stock: spec.stock,
    maxStock: spec.stock,
    radius: spec.radius,
    solid: kind !== 'bush',
    depleted: false,
    regrowIn: 0,
    shake: 0,
    variant,
  };
}

function scatterResources(world, seed) {
  const rng = createRng(seed * 31 + 7);
  const { spawn } = world;
  for (let ty = 1; ty < MAP_TILES - 1; ty++) {
    for (let tx = 1; tx < MAP_TILES - 1; tx++) {
      if (!isTileDry(world, tx, ty)) continue;
      // Keep a small clearing where the survivor starts.
      if (Math.hypot(tx - spawn.tx, ty - spawn.ty) < 3.2) continue;
      const cx = tx * TILE + 16;
      const cy = ty * TILE + 16;
      const h = heightAt(world, cx, cy);
      const lush = lushness(cx, cy, seed);
      const stony = fractalNoise(cx / 260, cy / 260, seed + 57, 2);
      const beach = h < LEVEL.sand;
      let kind = null;
      if (!beach && lush > 0.56 && rng.chance(0.42)) kind = 'tree';
      else if (!beach && rng.chance(0.022)) kind = 'tree';
      else if ((stony > 0.6 || h > LEVEL.highland) && rng.chance(0.16)) kind = 'rock';
      else if (rng.chance(0.006)) kind = 'rock';
      else if (!beach && lush > 0.38 && lush < 0.62 && rng.chance(0.03)) kind = 'bush';
      if (!kind) continue;
      const res = makeResource(kind, tx, ty, rng.next());
      world.resources.push(res);
      setOccupant(world, tx, ty, res);
    }
  }
}

function circleHitsRect(x, y, r, rx, ry, rw, rh) {
  const nx = Math.max(rx, Math.min(x, rx + rw));
  const ny = Math.max(ry, Math.min(y, ry + rh));
  return (x - nx) * (x - nx) + (y - ny) * (y - ny) < r * r;
}

/** The solid thing (tree, rock, wall or fire) a circle at (x, y) would overlap, or null. */
export function solidAt(world, x, y, r) {
  const tx0 = Math.floor((x - r) / TILE) - 1;
  const ty0 = Math.floor((y - r) / TILE) - 1;
  const tx1 = Math.floor((x + r) / TILE) + 1;
  const ty1 = Math.floor((y + r) / TILE) + 1;
  for (let ty = ty0; ty <= ty1; ty++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      const thing = occupantAt(world, tx, ty);
      if (!thing || !thing.solid) continue;
      if (thing.type === 'wall') {
        if (circleHitsRect(x, y, r, tx * TILE + 2, ty * TILE + 2, TILE - 4, TILE - 4)) return thing;
      } else if (thing.type === 'resource' && thing.depleted) {
        continue;
      } else {
        const rr = r + thing.radius;
        if ((x - thing.x) ** 2 + (y - thing.y) ** 2 < rr * rr) return thing;
      }
    }
  }
  return null;
}

/** True when a walking body of radius r cannot stand at (x, y): water, map edge, or something solid. */
export function isBlocked(world, x, y, r) {
  if (x < r || y < r || x > WORLD_PX - r || y > WORLD_PX - r) return true;
  const k = r * 0.75;
  if (!isLand(world, x, y) || !isLand(world, x + k, y) || !isLand(world, x - k, y) || !isLand(world, x, y + k) || !isLand(world, x, y - k)) {
    return true;
  }
  return solidAt(world, x, y, r) !== null;
}

/**
 * Moves a body by (dx, dy), sliding along whatever stops it one axis at a time.
 * Returns the solid it bumped into (or true for water), or null when the move was clear.
 */
export function moveBody(world, body, dx, dy) {
  let bumped = null;
  if (dx !== 0) {
    if (!isBlocked(world, body.x + dx, body.y, body.r)) body.x += dx;
    else bumped = solidAt(world, body.x + dx, body.y, body.r) ?? true;
  }
  if (dy !== 0) {
    if (!isBlocked(world, body.x, body.y + dy, body.r)) body.y += dy;
    else bumped = bumped ?? solidAt(world, body.x, body.y + dy, body.r) ?? true;
  }
  return bumped;
}

/** A free, dry tile near (x, y) at least `minDist` tiles away, searching outward; null if none. */
export function freeTileNear(world, x, y, minDist = 0, maxDist = 8) {
  const cx = Math.floor(x / TILE);
  const cy = Math.floor(y / TILE);
  for (let ring = Math.max(0, Math.floor(minDist)); ring <= maxDist; ring++) {
    for (let dy = -ring; dy <= ring; dy++) {
      for (let dx = -ring; dx <= ring; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
        const tx = cx + dx;
        const ty = cy + dy;
        if (isTileDry(world, tx, ty) && !occupantAt(world, tx, ty)) return { tx, ty };
      }
    }
  }
  return null;
}
