// Paints the island once into a big offscreen canvas: sea, foam, beach, meadow and forest floor from
// the height field (one chunky pixel per height cell), then grass tufts, flowers and pebbles. Also
// paints the small map for the HUD and the moving glints on the water.
import { HEIGHT_CELL, LEVEL, WORLD_PX } from './config.js';
import { hash2 } from './random.js';
import { heightAt, lushness } from './world.js';

const DEEP = [22, 58, 92];
const SHALLOW = [44, 120, 150];
const FOAM = [178, 222, 220];
const WET_SAND = [196, 172, 120];
const SAND = [222, 202, 146];
const MEADOW = [124, 170, 80];
const FOREST = [60, 112, 52];
const HIGHLAND = [110, 124, 86];

function mix(a, b, t) {
  t = Math.max(0, Math.min(1, t));
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** The colour of the ground at height h with lushness `lush`. */
function groundColour(h, lush) {
  if (h < LEVEL.deep) return mix([14, 40, 70], DEEP, (h - 0.05) / (LEVEL.deep - 0.05));
  if (h < LEVEL.water - 0.012) return mix(DEEP, SHALLOW, (h - LEVEL.deep) / (LEVEL.water - LEVEL.deep));
  if (h < LEVEL.water) return FOAM;
  if (h < LEVEL.water + 0.012) return WET_SAND;
  if (h < LEVEL.sand) return SAND;
  let c = mix(MEADOW, FOREST, (lush - 0.35) / 0.3);
  if (h < LEVEL.sand + 0.02) c = mix(SAND, c, (h - LEVEL.sand) / 0.02);
  if (h > LEVEL.highland - 0.05) c = mix(c, HIGHLAND, (h - LEVEL.highland + 0.05) / 0.12);
  return c;
}

export function bakeTerrain(world) {
  const size = WORLD_PX / HEIGHT_CELL;
  const small = document.createElement('canvas');
  small.width = size;
  small.height = size;
  const sctx = small.getContext('2d');
  const img = sctx.createImageData(size, size);
  const seed = world.seed;
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const x = (i + 0.5) * HEIGHT_CELL;
      const y = (j + 0.5) * HEIGHT_CELL;
      const h = world.heights[j * size + i];
      const c = groundColour(h, lushness(x, y, seed));
      const grain = (hash2(i, j, seed + 3) - 0.5) * (h > LEVEL.water ? 14 : 6);
      const o = (j * size + i) * 4;
      img.data[o] = c[0] + grain;
      img.data[o + 1] = c[1] + grain;
      img.data[o + 2] = c[2] + grain * 0.6;
      img.data[o + 3] = 255;
    }
  }
  sctx.putImageData(img, 0, 0);

  const big = document.createElement('canvas');
  big.width = WORLD_PX;
  big.height = WORLD_PX;
  const g = big.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.drawImage(small, 0, 0, WORLD_PX, WORLD_PX);
  decorate(g, world);
  return big;
}

/** Grass tufts and flowers on the meadow, pebbles and shells on the beach. */
function decorate(g, world) {
  const seed = world.seed;
  const step = 20;
  for (let y = 0; y < WORLD_PX; y += step) {
    for (let x = 0; x < WORLD_PX; x += step) {
      const r = hash2(x, y, seed + 99);
      const px = x + hash2(x, y, seed + 5) * step;
      const py = y + hash2(x, y, seed + 6) * step;
      const h = heightAt(world, px, py);
      if (h <= LEVEL.water + 0.01) continue;
      if (h < LEVEL.sand) {
        if (r < 0.05) {
          g.fillStyle = r < 0.02 ? '#f2e6d0' : '#a89a80';
          g.fillRect(px, py, 3, 2);
        }
        continue;
      }
      if (r < 0.32) {
        const dark = lushness(px, py, seed) > 0.5;
        g.strokeStyle = dark ? 'rgba(30,70,30,0.55)' : 'rgba(70,120,45,0.6)';
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(px - 3, py);
        g.lineTo(px - 4, py - 5);
        g.moveTo(px, py);
        g.lineTo(px, py - 7);
        g.moveTo(px + 3, py);
        g.lineTo(px + 4, py - 5);
        g.stroke();
      } else if (r < 0.36) {
        const colours = ['#f5e663', '#f2f2f2', '#e88ab0', '#9db8ff'];
        g.fillStyle = colours[Math.floor(hash2(x, y, seed + 8) * colours.length)];
        g.beginPath();
        g.arc(px, py, 2, 0, Math.PI * 2);
        g.fill();
      } else if (r < 0.38) {
        g.fillStyle = 'rgba(90,90,80,0.5)';
        g.fillRect(px, py, 4, 3);
      }
    }
  }
}

/** A small top-down map of the island for the HUD. */
export function bakeMinimap(world, size) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  const cell = WORLD_PX / size;
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const x = (i + 0.5) * cell;
      const y = (j + 0.5) * cell;
      const col = groundColour(heightAt(world, x, y), lushness(x, y, world.seed));
      const o = (j * size + i) * 4;
      img.data[o] = col[0];
      img.data[o + 1] = col[1];
      img.data[o + 2] = col[2];
      img.data[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

/** Twinkling light on open water inside the camera view. */
export function drawWaterGlints(ctx, world, cam, t) {
  const grid = 44;
  const x0 = Math.floor(cam.x / grid) * grid;
  const y0 = Math.floor(cam.y / grid) * grid;
  ctx.strokeStyle = 'rgba(220,245,255,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let y = y0; y < cam.y + 820; y += grid) {
    for (let x = x0; x < cam.x + 1300; x += grid) {
      const jx = x + hash2(x, y, 17) * grid;
      const jy = y + hash2(x, y, 18) * grid;
      if (heightAt(world, jx, jy) > LEVEL.water - 0.02) continue;
      const a = Math.sin(t * 1.4 + hash2(x, y, 19) * 20);
      if (a < 0.75) continue;
      const len = (a - 0.75) * 40;
      ctx.moveTo(jx - len, jy);
      ctx.lineTo(jx + len, jy);
    }
  }
  ctx.stroke();
}
