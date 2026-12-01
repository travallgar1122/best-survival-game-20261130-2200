// Draws one frame: the baked island, everything standing on it sorted by depth, particles, the build
// preview, rain, the light pass, things that glow through the dark, floating numbers, threat arrows,
// the hurt vignette, the HUD and whichever card (title, pause, game over) the current mode shows.
import { TILE, VIEW_H, VIEW_W } from './config.js';
import { bakeMinimap, bakeTerrain, drawWaterGlints } from './terrain.js';
import {
  drawBush,
  drawCampfire,
  drawCreatureEyes,
  drawMeatPickup,
  drawPlayer,
  drawRock,
  drawTree,
  drawWall,
  drawWraith,
  drawWolf,
} from './art.js';
import { createLightLayer, darknessOf, drawLighting } from './lighting.js';
import { lightsOf, placementProblem, tileUnder } from './building.js';
import { drawHud, drawThreatArrows } from './hud.js';
import { drawGameOver, drawPause, drawTitle } from './screens.js';
import { BUILD_RANGE, FONT_UI } from './config.js';

export function createRenderer(ctx) {
  let bakedFor = null;
  let terrain = null;
  let minimap = null;
  const lightLayer = createLightLayer();

  function ensureBaked(world) {
    if (bakedFor === world) return;
    terrain = bakeTerrain(world);
    minimap = bakeMinimap(world, 150);
    bakedFor = world;
  }

  function drawWorldThings(state, cam) {
    const t = state.time;
    const wind = state.weather.wind;
    const inView = (x, y, pad) => x > cam.x - pad && x < cam.x + VIEW_W + pad && y > cam.y - pad && y < cam.y + VIEW_H + pad + 60;
    const things = [];
    for (const r of state.world.resources) if (inView(r.x, r.y, 80)) things.push(r);
    for (const w of state.walls) if (inView(w.x, w.y, 40)) things.push(w);
    for (const f of state.fires) if (inView(f.x, f.y, 40)) things.push(f);
    for (const c of state.creatures) if (inView(c.x, c.y, 60)) things.push(c);
    for (const i of state.pickups) if (inView(i.x, i.y, 20)) things.push(i);
    things.push(state.player);
    things.sort((a, b) => a.y - b.y);
    for (const th of things) {
      if (th === state.player) drawPlayer(ctx, th, t);
      else if (th.type === 'resource') {
        if (th.kind === 'tree') drawTree(ctx, th, t, wind, state.player);
        else if (th.kind === 'rock') drawRock(ctx, th);
        else drawBush(ctx, th, t);
      } else if (th.type === 'wall') drawWall(ctx, th);
      else if (th.type === 'fire') drawCampfire(ctx, th, t);
      else if (th.kind === 'wolf') drawWolf(ctx, th, t);
      else if (th.kind === 'wraith') drawWraith(ctx, th, t);
      else if (th.kind === 'meat') drawMeatPickup(ctx, th);
    }
  }

  function drawParticles(state, glowing) {
    for (const p of state.particles) {
      if (p.glow !== glowing) continue;
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life / (p.max * 0.5)));
      ctx.fillStyle = p.color;
      if (p.shape === 'round') {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawBuildPreview(state, mouseWorld) {
    if (!state.build || state.build === 'torch') return;
    const p = state.player;
    ctx.strokeStyle = 'rgba(255,230,170,0.25)';
    ctx.setLineDash([6, 8]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, BUILD_RANGE, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    const { tx, ty } = tileUnder(mouseWorld.x, mouseWorld.y);
    const problem = placementProblem(state, state.build, tx, ty);
    ctx.fillStyle = problem ? 'rgba(255,70,50,0.28)' : 'rgba(120,255,120,0.25)';
    ctx.strokeStyle = problem ? '#ff6a4a' : '#9dff8a';
    ctx.fillRect(tx * TILE, ty * TILE, TILE, TILE);
    ctx.strokeRect(tx * TILE + 1, ty * TILE + 1, TILE - 2, TILE - 2);
    if (problem) {
      ctx.font = `600 13px ${FONT_UI}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd0c0';
      ctx.fillText(problem, tx * TILE + 16, ty * TILE - 8);
    }
  }

  function drawRain(state) {
    const rain = state.weather.rain;
    if (rain < 0.03) return;
    const count = Math.floor(260 * rain);
    const t = state.time;
    ctx.strokeStyle = `rgba(190,210,235,${0.25 + rain * 0.25})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const sx = (i * 137.5 + Math.sin(i) * 300) % VIEW_W;
      const speed = 700 + (i % 7) * 60;
      const y = ((i * 91.3 + t * speed) % (VIEW_H + 40)) - 20;
      const x = (sx + VIEW_W + y * 0.25) % VIEW_W;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 5, y - 16);
    }
    ctx.stroke();
  }

  function drawTexts(state, cam) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 15px ${FONT_UI}`;
    for (const tx of state.texts) {
      ctx.globalAlpha = Math.min(1, tx.life / (tx.max * 0.4));
      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      ctx.fillText(tx.text, tx.x - cam.x + 1, tx.y - cam.y + 1.5);
      ctx.fillStyle = tx.color;
      ctx.fillText(tx.text, tx.x - cam.x, tx.y - cam.y);
    }
    ctx.globalAlpha = 1;
  }

  function drawHurtVignette(state) {
    const p = state.player;
    const low = p.health < 30 ? (0.25 + 0.15 * Math.sin(state.time * 6)) * (1 - p.health / 30) : 0;
    const a = Math.max(p.hurtFlash * 0.55, low);
    if (a <= 0.01) return;
    const g = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, 260, VIEW_W / 2, VIEW_H / 2, 760);
    g.addColorStop(0, 'rgba(160,0,0,0)');
    g.addColorStop(1, `rgba(170,10,10,${a})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }

  /** view: { mode: 'title'|'play'|'paused'|'over', mouse (canvas px), best, muted, t (seconds) } */
  function draw(state, view) {
    ensureBaked(state.world);
    const shake = state.camera.shake;
    const cam = {
      x: Math.round(state.camera.x + (shake > 0 ? Math.sin(state.time * 90) * shake : 0)),
      y: Math.round(state.camera.y + (shake > 0 ? Math.cos(state.time * 77) * shake : 0)),
    };
    const mouseWorld = { x: view.mouse.x + cam.x, y: view.mouse.y + cam.y };
    ctx.fillStyle = '#16395a';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.drawImage(terrain, cam.x, cam.y, VIEW_W, VIEW_H, 0, 0, VIEW_W, VIEW_H);

    ctx.save();
    ctx.translate(-cam.x, -cam.y);
    drawWaterGlints(ctx, state.world, cam, state.time);
    drawWorldThings(state, cam);
    drawParticles(state, false);
    if (view.mode === 'play') drawBuildPreview(state, mouseWorld);
    ctx.restore();

    drawRain(state);
    const lights = lightsOf(state);
    drawLighting(ctx, lightLayer, state, lights, cam);

    const dark = darknessOf(state);
    ctx.save();
    ctx.translate(-cam.x, -cam.y);
    ctx.globalCompositeOperation = 'lighter';
    drawParticles(state, true);
    ctx.globalCompositeOperation = 'source-over';
    // Moonlight: creatures stay faintly visible in the dark so danger reads before it reaches the fire.
    if (dark > 0.3) {
      ctx.globalAlpha = Math.min(0.4, dark * 0.45);
      for (const c of state.creatures) {
        if (c.kind === 'wolf') drawWolf(ctx, c, state.time);
        else drawWraith(ctx, c, state.time);
      }
      ctx.globalAlpha = 1;
    }
    for (const c of state.creatures) drawCreatureEyes(ctx, c, dark);
    ctx.restore();

    if (view.mode === 'title') {
      drawTitle(ctx, view.t, view.best);
      return;
    }
    drawTexts(state, cam);
    drawThreatArrows(ctx, state);
    drawHurtVignette(state);
    drawHud(ctx, state, minimap, view.muted);
    if (view.mode === 'paused') drawPause(ctx);
    if (view.mode === 'over') drawGameOver(ctx, state, view.best, view.t);
  }

  return { draw };
}
