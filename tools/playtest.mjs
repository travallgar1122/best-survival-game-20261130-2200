// Automated play-test in headless Chromium: starts a real game (no ?shot=), plays it with real key and
// mouse events over CDP, and checks the loop, HUD values, gathering, building, eating, the clock, night
// spawns, pause, death and restart. Fails on any console error, page exception, or request that is not
// to the local game server.
//   node tools/playtest.mjs
import { GAME_URL, openBrowser, sleep, startServer } from './cdp.mjs';

const server = await startServer();
let page;
try {
  page = await openBrowser();
} catch (err) {
  server.kill('SIGTERM');
  throw err;
}
const errors = [];
const requests = [];
page.on('Runtime.exceptionThrown', (p) => errors.push(`exception: ${p.exceptionDetails.exception?.description ?? p.exceptionDetails.text}`));
page.on('Runtime.consoleAPICalled', (p) => {
  if (p.type === 'error' || p.type === 'warning') errors.push(`console.${p.type}: ${p.args.map((a) => a.value ?? a.description).join(' ')}`);
});
page.on('Log.entryAdded', (p) => {
  if (p.entry.level === 'error') errors.push(`log: ${p.entry.text} ${p.entry.url ?? ''}`);
});
page.on('Network.requestWillBeSent', (p) => requests.push(p.request.url));
await page.send('Runtime.enable');
await page.send('Log.enable');
await page.send('Network.enable');
await page.send('Page.enable');

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
}
const game = (expr) => page.evaluate(`(() => { const g = window.__emberfall; const s = g.state; return ${expr}; })()`);
const KEYS = {
  Enter: { key: 'Enter', code: 'Enter', keyCode: 13 },
  KeyD: { key: 'd', code: 'KeyD', keyCode: 68 },
  KeyP: { key: 'p', code: 'KeyP', keyCode: 80 },
  KeyM: { key: 'm', code: 'KeyM', keyCode: 77 },
  KeyF: { key: 'f', code: 'KeyF', keyCode: 70 },
  KeyR: { key: 'r', code: 'KeyR', keyCode: 82 },
  KeyE: { key: 'e', code: 'KeyE', keyCode: 69 },
  Digit1: { key: '1', code: 'Digit1', keyCode: 49 },
};
async function keyDown(name) {
  const k = KEYS[name];
  await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k.key, code: k.code, windowsVirtualKeyCode: k.keyCode });
}
async function keyUp(name) {
  const k = KEYS[name];
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k.key, code: k.code, windowsVirtualKeyCode: k.keyCode });
}
async function tap(name) {
  await keyDown(name);
  await sleep(60);
  await keyUp(name);
  await sleep(120);
}
async function click(x, y) {
  await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await sleep(50);
  await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  await sleep(150);
}

try {
  await page.send('Page.navigate', { url: GAME_URL });
  await page.waitForPage('!!window.__emberfall');
  await sleep(800);
  check('starts on the title menu', (await game('g.mode')) === 'title');

  await tap('Enter');
  check('Enter starts play', (await game('g.mode')) === 'play');

  const t0 = await game('({ x: s.player.x, phase: s.clock.phase, hunger: s.player.hunger, time: s.time })');
  await keyDown('KeyD');
  await sleep(900);
  await keyUp('KeyD');
  const t1 = await game('({ x: s.player.x, phase: s.clock.phase, hunger: s.player.hunger, time: s.time })');
  check('loop runs (game time advances)', t1.time > t0.time + 0.5, `${t0.time.toFixed(2)} -> ${t1.time.toFixed(2)}`);
  check('holding D walks right', t1.x > t0.x + 20, `x ${t0.x.toFixed(1)} -> ${t1.x.toFixed(1)}`);
  check('clock advances', t1.phase > t0.phase, `phase ${t0.phase.toFixed(4)} -> ${t1.phase.toFixed(4)}`);
  check('hunger drains', t1.hunger < t0.hunger, `${t0.hunger.toFixed(2)} -> ${t1.hunger.toFixed(2)}`);

  // Gather: find the nearest tree, stand beside it (test setup), then click it with the real mouse.
  const tree = await game(`(() => {
    const p = s.player;
    const trees = s.world.resources.filter((r) => r.kind === 'tree' && !r.depleted);
    trees.sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
    const t = trees[0];
    p.x = t.x - 40;
    p.y = t.y - 8;
    return { x: t.x, y: t.y, wood: s.inventory.wood };
  })()`);
  await sleep(600);
  const screen = await game(`({ x: ${tree.x} - s.camera.x, y: ${tree.y} - 14 - s.camera.y })`);
  for (let i = 0; i < 2; i++) {
    await click(screen.x, screen.y);
    await sleep(350);
  }
  const wood = await game('s.inventory.wood');
  check('clicking a tree in reach gathers wood', wood >= tree.wood + 1, `wood ${tree.wood} -> ${wood}`);
  const gathered = await game('s.stats.gathered');
  check('score counts gathering', (await game('s.stats.gathered')) > 0, `gathered ${gathered}`);

  // Eat: F eats fruit (the pack starts with 2).
  await game('(s.player.hunger = 50, 0)');
  await tap('KeyF');
  const afterEat = await game('({ hunger: s.player.hunger, fruit: s.inventory.fruit })');
  check('F eats fruit', afterEat.fruit === 1 && afterEat.hunger > 60, JSON.stringify(afterEat));

  // Build: give materials, select campfire with 1, click a free tile beside the player.
  await game('(Object.assign(s.inventory, { wood: 10, stone: 4 }), 0)');
  await tap('Digit1');
  check('1 selects the campfire', (await game('s.build')) === 'campfire');
  const spot = await game(`(() => {
    const p = s.player;
    for (const [dx, dy] of [[64, 0], [-64, 0], [0, 64], [0, -64], [64, 64], [-64, 64], [64, -64], [-64, -64], [96, 0], [-96, 0]]) {
      const tx = Math.floor((p.x + dx) / 32), ty = Math.floor((p.y + dy) / 32);
      if (!s.world.occupant[ty * 96 + tx]) return { x: tx * 32 + 16 - s.camera.x, y: ty * 32 + 16 - s.camera.y };
    }
    return null;
  })()`);
  const firesBefore = await game('s.fires.length');
  if (spot) await click(spot.x, spot.y);
  const afterBuild = await game('({ fires: s.fires.length, wood: s.inventory.wood, stone: s.inventory.stone })');
  check('clicking places a campfire and pays for it', afterBuild.fires === firesBefore + 1 && afterBuild.wood === 7 && afterBuild.stone === 2, JSON.stringify(afterBuild));

  // E beside a full fire, with wood in the pack and a tree in reach, should still gather (second-pass fix).
  const eSetup = await game(`(() => {
    const p = s.player;
    const t = s.world.resources.filter((r) => r.kind === 'tree' && !r.depleted)
      .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
    p.x = t.x - 40; p.y = t.y - 8;
    const f = s.fires[0];
    f.fuel = 200; f.x = p.x - 30; f.y = p.y + 10;
    return { wood: s.inventory.wood };
  })()`);
  await sleep(400);
  await tap('KeyE');
  const eAfter = await game('({ wood: s.inventory.wood, fuel: s.fires[0].fuel })');
  check('E next to a full fire gathers instead of doing nothing', eAfter.wood === eSetup.wood + 1, `wood ${eSetup.wood} -> ${eAfter.wood}`);

  // Pause and mute.
  await tap('KeyP');
  const pausedTime = await game('s.time');
  await sleep(500);
  check('P pauses the game', (await game('g.mode')) === 'paused' && (await game('s.time')) === pausedTime);
  await tap('KeyP');
  check('P resumes', (await game('g.mode')) === 'play');
  await tap('KeyM');
  await tap('KeyM');

  // Night: jump the clock to just before nightfall and let it run.
  await game('(s.clock.phase = 0.598, 0)');
  await sleep(4500);
  const night = await game('({ phase: s.clock.phase, creatures: s.creatures.length, kinds: s.creatures.map((c) => c.kind) })');
  check('night falls and creatures spawn', night.phase > 0.6 && night.creatures > 0, JSON.stringify(night));

  // Death and restart: starve with no health left.
  await game('(s.player.hunger = 0, s.player.health = 0.5, 0)');
  await sleep(800);
  check('health 0 ends the run', (await game('g.mode')) === 'over');
  const oldSeed = await game('s.seed');
  await tap('KeyR');
  await sleep(300);
  const restarted = await game('({ mode: g.mode, seed: s.seed, health: s.player.health, day: s.clock.day })');
  check('R restarts with a fresh island', restarted.mode === 'play' && restarted.seed !== oldSeed && restarted.health === 100 && restarted.day === 1, JSON.stringify(restarted));

  const foreign = requests.filter((u) => !u.startsWith('http://127.0.0.1:8080/') && !u.startsWith('data:'));
  check('no requests beyond the local game files', foreign.length === 0, `${requests.length} requests, foreign: ${JSON.stringify(foreign)}`);
  check('no console errors or exceptions', errors.length === 0, errors.join(' | '));
} finally {
  await page.close();
  server.kill('SIGTERM');
}
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exitCode = failed.length ? 1 : 0;
