// The day-night clock. A day is one turn of `phase` from 0 to 1: dawn, a long bright day, an orange
// dusk, then the night when threats hunt. Everything that depends on the hour asks this file.
import { DAY_SECONDS } from './config.js';

/** Sunlight keyframes: [phase, light 0..1]. */
const LIGHT_KEYS = [
  [0, 0.14],
  [0.07, 1],
  [0.5, 1],
  [0.57, 0.62],
  [0.64, 0.1],
  [0.93, 0.1],
  [1, 0.14],
];

export const DUSK_AT = 0.5;
export const NIGHT_AT = 0.6;
export const DAWN_AT = 0.96;

export function createClock(phase, day = 1) {
  return { phase, day };
}

/** How bright the sun is at this phase: 1 at noon, 0.1 at midnight. */
export function sunlight(phase) {
  for (let i = 1; i < LIGHT_KEYS.length; i++) {
    const [p1, l1] = LIGHT_KEYS[i];
    if (phase <= p1) {
      const [p0, l0] = LIGHT_KEYS[i - 1];
      const t = (phase - p0) / (p1 - p0);
      return l0 + (l1 - l0) * (t * t * (3 - 2 * t));
    }
  }
  return LIGHT_KEYS[LIGHT_KEYS.length - 1][1];
}

/** 0..1 strength of the warm sunset (and fainter sunrise) colour wash. */
export function warmGlow(phase) {
  const dusk = Math.max(0, 1 - Math.abs(phase - 0.56) / 0.075);
  const dawn = Math.max(0, 1 - Math.abs(phase - 0.035) / 0.05) * 0.6;
  return Math.max(dusk, dawn);
}

/** True while night creatures hunt. */
export function isHuntingTime(phase) {
  return phase >= NIGHT_AT && phase < DAWN_AT;
}

export function phaseName(phase) {
  if (phase < 0.07) return 'Dawn';
  if (phase < 0.3) return 'Morning';
  if (phase < DUSK_AT) return 'Afternoon';
  if (phase < NIGHT_AT) return 'Dusk';
  if (phase < DAWN_AT) return 'Night';
  return 'Dawn';
}

/** Seconds until the next night begins, or until dawn while it is night. */
export function secondsUntilChange(phase) {
  if (isHuntingTime(phase)) return (DAWN_AT - phase) * DAY_SECONDS;
  const toNight = phase < NIGHT_AT ? NIGHT_AT - phase : 1 - phase + NIGHT_AT;
  return toNight * DAY_SECONDS;
}

/**
 * Moves the clock on by dt seconds and returns the names of the moments it crossed:
 * 'dusk' (the sun starts to set), 'nightfall' (hunting starts), 'dawn' (the night is survived),
 * 'newday' (the day counter turns over).
 */
export function advanceClock(clock, dt) {
  const before = clock.phase;
  let after = before + dt / DAY_SECONDS;
  const events = [];
  const crossed = (mark) => before < mark && after >= mark;
  if (crossed(DUSK_AT)) events.push('dusk');
  if (crossed(NIGHT_AT)) events.push('nightfall');
  if (crossed(DAWN_AT)) events.push('dawn');
  if (after >= 1) {
    after -= 1;
    clock.day += 1;
    events.push('newday');
  }
  clock.phase = after;
  return events;
}
