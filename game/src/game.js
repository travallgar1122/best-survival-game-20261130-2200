// One run of EMBERFALL: the state a new game starts from and the fixed step that moves it forward,
// tying together the clock, weather, survivor, fires, creatures, regrowth and camera.
import { DAY_SECONDS, SCORE, START_PHASE, VIEW_H, VIEW_W, WORLD_PX } from './config.js';
import { createRng } from './random.js';
import { generateWorld, isBlocked } from './world.js';
import { advanceClock, createClock } from './clock.js';
import { createWeather, updateWeather } from './weather.js';
import { createPlayer, updatePlayer } from './player.js';
import { lightsOf, updateFires } from './building.js';
import { updateCreatures, updateSpawning } from './creatures.js';
import { updateParticles } from './particles.js';

export function createGame(seed) {
  const world = generateWorld(seed);
  const player = createPlayer(world.spawn.x, world.spawn.y);
  const state = {
    seed,
    rng: createRng(seed * 7919 + 13),
    world,
    clock: createClock(START_PHASE, 1),
    weather: createWeather(),
    player,
    inventory: { wood: 0, stone: 0, fruit: 2, torch: 0, meat: 0 },
    build: null,
    fires: [],
    walls: [],
    creatures: [],
    pickups: [],
    particles: [],
    texts: [],
    sfx: [],
    banner: { text: 'Day 1. Gather wood and stone before dark.', life: 5 },
    stats: { gathered: 0, kills: 0, built: 0, cooked: 0, nights: 0 },
    camera: { x: 0, y: 0, shake: 0 },
    spawnTimer: 2,
    hitstop: 0,
    time: 0,
    over: false,
  };
  snapCamera(state);
  return state;
}

export function score(state) {
  return state.stats.nights * SCORE.perDay + state.stats.gathered * SCORE.perResource + state.stats.kills * SCORE.perKill;
}

function showBanner(state, text, life = 4) {
  state.banner = { text, life };
}

function handleClockEvents(state, events) {
  for (const e of events) {
    if (e === 'dusk') {
      showBanner(state, 'The sun is sinking. Build a fire before night.');
      state.sfx.push('dusk');
    } else if (e === 'nightfall') {
      showBanner(state, `Night ${state.clock.day}. Stay in the firelight.`);
      state.sfx.push('howl');
    } else if (e === 'dawn') {
      state.stats.nights += 1;
      showBanner(state, `Dawn! You lived through night ${state.stats.nights}.`);
      state.sfx.push('dawn');
    } else if (e === 'newday') {
      showBanner(state, `Day ${state.clock.day}. The nights grow longer in teeth.`);
    }
  }
}

function regrowResources(state, dt) {
  const p = state.player;
  for (const r of state.world.resources) {
    if (!r.depleted) {
      r.shake = Math.max(0, r.shake - dt * 4);
      continue;
    }
    r.regrowIn -= dt;
    if (r.regrowIn > 0) continue;
    // Never regrow on top of anyone.
    if (r.solid && Math.hypot(p.x - r.x, p.y - r.y) < r.radius + p.r + 4) continue;
    r.depleted = false;
    r.stock = r.maxStock;
  }
}

/** Where the camera wants to be: on the survivor, leaning a little toward where they aim. */
function cameraTarget(state, aimX, aimY) {
  const p = state.player;
  const lx = Math.max(-160, Math.min(160, (aimX - p.x) * 0.2));
  const ly = Math.max(-110, Math.min(110, (aimY - p.y) * 0.2));
  return {
    x: Math.max(0, Math.min(WORLD_PX - VIEW_W, p.x + lx - VIEW_W / 2)),
    y: Math.max(0, Math.min(WORLD_PX - VIEW_H, p.y + ly - VIEW_H / 2)),
  };
}

export function snapCamera(state, aimX = state.player.x, aimY = state.player.y) {
  const t = cameraTarget(state, aimX, aimY);
  state.camera.x = t.x;
  state.camera.y = t.y;
}

/** Advances the whole game by one fixed step of dt seconds. */
export function stepGame(state, dt, controls) {
  if (state.over) return;
  state.time += dt;
  if (state.hitstop > 0) {
    state.hitstop -= dt;
    return;
  }
  handleClockEvents(state, advanceClock(state.clock, dt));
  updateWeather(state.weather, state.rng, dt);
  updatePlayer(state, controls, dt);
  updateFires(state, dt);
  const lights = lightsOf(state);
  updateSpawning(state, dt, lights);
  updateCreatures(state, dt, lights);
  regrowResources(state, dt);
  updateParticles(state, dt);
  for (const item of state.pickups) item.bob += dt;
  if (state.banner) {
    state.banner.life -= dt;
    if (state.banner.life <= 0) state.banner = null;
  }
  const t = cameraTarget(state, controls.aimX, controls.aimY);
  const k = Math.min(1, dt * 6);
  state.camera.x += (t.x - state.camera.x) * k;
  state.camera.y += (t.y - state.camera.y) * k;
  state.camera.shake = Math.max(0, state.camera.shake - dt * 30);
  if (state.player.health <= 0) {
    state.over = true;
    state.sfx.push('death');
  }
}

/** Time alive in whole days and hours, for the game-over card. */
export function timeAlive(state) {
  const days = state.clock.day - 1 + state.clock.phase - START_PHASE;
  return Math.max(0, days * DAY_SECONDS);
}

/** True if the survivor could stand here: used by staged scenes. */
export function canStand(state, x, y) {
  return !isBlocked(state.world, x, y, state.player.r);
}
