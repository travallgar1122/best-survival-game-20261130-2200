// Every tuning number for EMBERFALL in one place, so balancing never means hunting through logic files.

export const VIEW_W = 1280;
export const VIEW_H = 800;

export const TILE = 32;
export const MAP_TILES = 96;
export const WORLD_PX = TILE * MAP_TILES;
/** Terrain height is sampled every HEIGHT_CELL pixels: the coast is that fine, and so is water collision. */
export const HEIGHT_CELL = 4;

/** Fixed simulation step in seconds. */
export const STEP = 1 / 60;

/** One whole day-and-night cycle, in seconds. */
export const DAY_SECONDS = 180;
export const START_PHASE = 0.12;

/** Height thresholds: below `deep` is open sea, below `water` is shallows, below `sand` is beach. */
export const LEVEL = { deep: 0.2, water: 0.31, sand: 0.36, highland: 0.86 };

export const PLAYER = {
  speed: 165,
  radius: 12,
  maxHealth: 100,
  maxHunger: 100,
  reach: 72,
  swingTime: 0.26,
  attackCooldown: 0.3,
  invulnTime: 0.55,
  ambientLight: 95,
};

export const HUNGER = {
  drainPerSecond: 0.42,
  starveDamage: 2.2,
  regenThreshold: 55,
  regenPerSecond: 0.9,
  regenDelay: 4,
};

export const FOOD = {
  fruit: { hunger: 16, health: 2 },
  cookedMeat: { hunger: 45, health: 14 },
  rawMeat: { hunger: 18, health: -10 },
};

export const COSTS = {
  campfire: { wood: 3, stone: 2 },
  wall: { wood: 2 },
  torch: { wood: 2 },
};

export const BUILD_RANGE = 170;

export const FIRE = {
  startFuel: 110,
  maxFuel: 200,
  fuelPerWood: 45,
  minRadius: 70,
  maxRadius: 270,
  fullAt: 100,
  rainBurn: 0.9,
  cookRange: 95,
  feedRange: 84,
  /** Creatures stop at this fraction of a fire's light radius. */
  fear: 0.78,
};

export const TORCH = { burnSeconds: 70, radius: 190, fear: 0.5 };

export const WALL = { hp: 50, biteDamagePerSecond: 14 };

export const RESOURCES = {
  tree: { stock: 4, radius: 11, regrowDays: 1.3 },
  rock: { stock: 3, radius: 15, regrowDays: 2 },
  bush: { stock: 3, radius: 0, regrowDays: 0.7 },
};

export const CREATURES = {
  wolf: { radius: 14, hp: 3, speed: 118, damage: 11, lungeRange: 110, lungeBoost: 1.55 },
  wraith: { radius: 13, hp: 2, speed: 96, damage: 8, lightBurn: 1.6 },
};

export const SPAWN = {
  minDist: 640,
  maxDist: 860,
  baseCap: 3,
  capPerDay: 2,
  maxCap: 16,
  firstWraithDay: 2,
  despawnDist: 1000,
};

export const SCORE = { perDay: 100, perResource: 2, perKill: 15 };

export const FONT_UI = '"Trebuchet MS", Verdana, "DejaVu Sans", sans-serif';
export const FONT_TITLE = 'Georgia, "Times New Roman", "DejaVu Serif", serif';
