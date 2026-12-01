// Minimal Chrome DevTools Protocol driver (Node 22 stdlib + global WebSocket): starts the local game
// server and a headless Chromium, opens one page and lets the tools send CDP commands to it.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const CHROME = join(homedir(), '.cache/ms-playwright/chromium-1248/chrome-linux64/chrome');
export const GAME_URL = 'http://127.0.0.1:8080/';
const DEBUG_PORT = 9347;

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(check, timeoutMs, what) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    try {
      const v = await check();
      if (v) return v;
    } catch (err) {
      if (err.fatal) throw err;
    }
    await sleep(150);
  }
  throw new Error(`timed out waiting for ${what}`);
}

export async function startServer() {
  const proc = spawn(process.execPath, ['serve.ts'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'inherit'] });
  await waitFor(async () => (await fetch(GAME_URL)).ok, 10000, 'node serve.ts on 8080');
  return proc;
}

/** Launches headless Chromium and returns a page session: { send, on, close }. */
export async function openBrowser() {
  const profile = mkdtempSync(join(tmpdir(), 'emberfall-chrome-'));
  const chrome = spawn(
    CHROME,
    [
      '--headless=new',
      `--remote-debugging-port=${DEBUG_PORT}`,
      `--user-data-dir=${profile}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--hide-scrollbars',
      '--mute-audio',
      '--window-size=1280,800',
      '--use-gl=swiftshader',
      '--enable-unsafe-swiftshader',
      // Chromium refuses to run as root with its sandbox on (as in this container).
      ...(process.getuid?.() === 0 ? ['--no-sandbox'] : []),
      'about:blank',
    ],
    { stdio: 'ignore' },
  );
  let exited = false;
  chrome.on('exit', () => {
    exited = true;
  });
  const version = await waitFor(async () => {
    if (exited) throw Object.assign(new Error('Chromium exited during start-up'), { fatal: true });
    return (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/version`)).json();
  }, 15000, 'Chromium DevTools').catch((err) => {
    chrome.kill('SIGTERM');
    throw err;
  });
  const ws = new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((ok, fail) => {
    ws.onopen = ok;
    ws.onerror = fail;
  });
  let nextId = 1;
  const pending = new Map();
  const listeners = new Map();
  ws.onmessage = (msg) => {
    const data = JSON.parse(msg.data);
    if (data.id && pending.has(data.id)) {
      const { ok, fail } = pending.get(data.id);
      pending.delete(data.id);
      if (data.error) fail(new Error(`${data.error.message}`));
      else ok(data.result);
    } else if (data.method) {
      for (const fn of listeners.get(data.method) ?? []) fn(data.params);
    }
  };
  const raw = (method, params = {}, sessionId) =>
    new Promise((ok, fail) => {
      const id = nextId++;
      pending.set(id, { ok, fail });
      ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
  const { targetId } = await raw('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await raw('Target.attachToTarget', { targetId, flatten: true });
  const send = (method, params) => raw(method, params, sessionId);
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  return {
    send,
    on(method, fn) {
      if (!listeners.has(method)) listeners.set(method, []);
      listeners.get(method).push(fn);
    },
    async evaluate(expression) {
      const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(`page error: ${r.exceptionDetails.text} ${r.exceptionDetails.exception?.description ?? ''}`);
      return r.result.value;
    },
    async waitForPage(expression, timeoutMs = 20000) {
      const r = await send('Runtime.evaluate', { expression: 'document.readyState', returnByValue: true });
      void r;
      return waitFor(async () => {
        const v = await send('Runtime.evaluate', { expression, returnByValue: true });
        return v.result.value === true;
      }, timeoutMs, expression);
    },
    async close() {
      try {
        ws.close();
      } catch {
        // already closed
      }
      chrome.kill('SIGTERM');
      await sleep(300);
      rmSync(profile, { recursive: true, force: true });
    },
  };
}

/** Width and height read from a JPEG's start-of-frame marker. */
export function jpegSize(buf) {
  if (buf[0] !== 0xff || buf[1] !== 0xd8) throw new Error('not a JPEG');
  let i = 2;
  while (i < buf.length) {
    if (buf[i] !== 0xff) {
      i++;
      continue;
    }
    const marker = buf[i + 1];
    const len = buf.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    }
    i += 2 + len;
  }
  throw new Error('no SOF marker');
}
