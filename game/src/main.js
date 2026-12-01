// Entry point: sets up the canvas, input and sound, runs the title / play / pause / game-over modes on
// a fixed-step loop, turns keys and clicks into game actions, and keeps the best score. With ?shot=
// it shows a frozen staged scene instead and raises window.__shotReady once drawn.
import { STEP } from './config.js';
import { createInput } from './input.js';
import { createSound } from './audio.js';
import { createRenderer } from './render.js';
import { createGame, score, stepGame } from './game.js';
import { tryBuild } from './building.js';
import { eatFruit, eatMeat, interact, swingAt } from './player.js';
import { updateParticles } from './particles.js';
import { readShotRequest, stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const input = createInput(canvas);
const sound = createSound();
const renderer = createRenderer(ctx);
const BEST_KEY = 'emberfall-best';

function loadBest() {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be unavailable (private mode); the best score then lasts for this visit only.
  }
}

function freshSeed() {
  return (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0;
}

const shot = readShotRequest(location.search);
let state;
let mode;
let best = loadBest();
let frozenMouse = null;
if (shot) {
  const staged = stageShot(shot.name, shot.seed);
  state = staged.state;
  mode = staged.mode;
  frozenMouse = staged.mouse;
} else {
  state = createGame(freshSeed());
  mode = 'title';
}

// Browsers only allow sound after a gesture.
window.addEventListener('keydown', () => sound.unlock());
canvas.addEventListener('mousedown', () => sound.unlock());
document.addEventListener('visibilitychange', () => {
  if (document.hidden && mode === 'play') mode = 'paused';
});

function announce(text) {
  if (status && status.textContent !== text) status.textContent = text;
}

function startRun(newWorld) {
  if (newWorld) state = createGame(freshSeed());
  mode = 'play';
  sound.play('start');
  announce('Day 1. Gather wood and stone before dark.');
}

function toggleBuild(id) {
  state.build = state.build === id ? null : id;
}

/** Turns this frame's key presses and clicks into actions for the current mode. */
function handleInput() {
  const mouse = input.mouse;
  if (input.took('KeyM')) sound.toggleMute();
  if (mode === 'title') {
    if (input.took('Enter') || input.took('Space') || mouse.clicked) startRun(false);
    return;
  }
  if (mode === 'over') {
    if (input.took('KeyR') || input.took('Enter')) startRun(true);
    return;
  }
  if (mode === 'paused') {
    if (input.took('KeyP') || input.took('Escape')) mode = 'play';
    return;
  }
  if (input.took('KeyP')) {
    mode = 'paused';
    return;
  }
  if (input.took('Digit1')) toggleBuild('campfire');
  if (input.took('Digit2')) toggleBuild('wall');
  if (input.took('Digit3')) toggleBuild('torch');
  if (input.took('Escape') || mouse.rightClicked) state.build = null;
  if (input.took('KeyE')) interact(state);
  if (input.took('KeyF')) eatFruit(state);
  if (input.took('KeyQ')) eatMeat(state);
  const aimX = mouse.x + state.camera.x;
  const aimY = mouse.y + state.camera.y;
  if (state.build) {
    if (mouse.clicked) tryBuild(state, aimX, aimY);
  } else if (mouse.down) {
    // Holding the button keeps swinging; the cooldown sets the pace.
    swingAt(state, aimX, aimY);
  }
}

function controls() {
  const axis = input.moveAxis();
  return { moveX: axis.x, moveY: axis.y, aimX: input.mouse.x + state.camera.x, aimY: input.mouse.y + state.camera.y };
}

let last = performance.now();
let acc = 0;
let clockT = 0;
let shotFrames = 0;

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (shot) {
    renderer.draw(state, { mode, mouse: frozenMouse, best: 0, muted: false, t: 0.52 });
    shotFrames += 1;
    if (shotFrames >= 2) window.__shotReady = true;
    requestAnimationFrame(frame);
    return;
  }
  clockT += dt;
  handleInput();
  if (mode === 'play') {
    acc += dt;
    const c = controls();
    while (acc >= STEP) {
      stepGame(state, STEP, c);
      acc -= STEP;
    }
    if (state.over) {
      mode = 'over';
      const s = score(state);
      if (s > best) {
        best = s;
        saveBest(best);
      }
      announce(`The embers fade. Score ${s}. Press R to rise again.`);
    } else if (state.banner) {
      announce(state.banner.text);
    }
  } else if (mode === 'title') {
    // The title shows the island gently alive behind the menu.
    state.time += dt;
    state.camera.x += Math.sin(clockT * 0.1) * 0.25;
  } else if (mode === 'over') {
    state.time += dt;
    updateParticles(state, dt);
  }
  for (const name of state.sfx) sound.play(name);
  state.sfx.length = 0;
  renderer.draw(state, { mode, mouse: input.mouse, best, muted: sound.muted, t: clockT });
  input.endFrame();
  requestAnimationFrame(frame);
}

// A read-only window into the running game, used by the automated play-test.
window.__emberfall = {
  get state() {
    return state;
  },
  get mode() {
    return mode;
  },
};

requestAnimationFrame(frame);
