// Takes the entry's screenshots: serves game/, drives headless Chromium over CDP at 1280x800, opens
// each ?shot= scene from shots.json, waits for window.__shotReady plus a second, refuses a blank
// canvas, and saves a JPEG no bigger than 256 KiB (stepping quality down) into screenshots/.
//   node tools/screenshots.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { GAME_URL, ROOT, jpegSize, openBrowser, sleep, startServer } from './cdp.mjs';

const MAX_BYTES = 256 * 1024;
const QUALITIES = [85, 75, 65, 55];

// Samples a grid of canvas pixels in the page: how varied the frame is and how many colours it has.
const BLANK_PROBE = `(() => {
  const c = document.getElementById('game');
  const g = c.getContext('2d');
  const data = g.getImageData(0, 0, c.width, c.height).data;
  const seen = new Set();
  let sum = 0, sumSq = 0, n = 0;
  for (let y = 4; y < c.height; y += 16) {
    for (let x = 4; x < c.width; x += 16) {
      const o = (y * c.width + x) * 4;
      const lum = 0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2];
      sum += lum; sumSq += lum * lum; n++;
      seen.add((data[o] >> 3) + ',' + (data[o + 1] >> 3) + ',' + (data[o + 2] >> 3));
    }
  }
  const mean = sum / n;
  return { variance: sumSq / n - mean * mean, colours: seen.size, samples: n };
})()`;

const shots = JSON.parse(readFileSync(join(ROOT, 'shots.json'), 'utf8'));
const outDir = join(ROOT, 'screenshots');
mkdirSync(outDir, { recursive: true });

const server = await startServer();
let page;
try {
  page = await openBrowser();
} catch (err) {
  server.kill('SIGTERM');
  throw err;
}
const problems = [];
page.on('Runtime.exceptionThrown', (p) => problems.push(`exception: ${p.exceptionDetails.exception?.description ?? p.exceptionDetails.text}`));
page.on('Runtime.consoleAPICalled', (p) => {
  if (p.type === 'error') problems.push(`console.error: ${p.args.map((a) => a.value ?? a.description).join(' ')}`);
});
await page.send('Runtime.enable');
await page.send('Page.enable');

try {
  for (const shot of shots) {
    await page.send('Page.navigate', { url: GAME_URL + shot.query });
    await page.waitForPage('window.__shotReady === true');
    await sleep(1000);
    const probe = await page.evaluate(BLANK_PROBE);
    if (probe.variance < 50 || probe.colours < 40) throw new Error(`${shot.name} looks blank: ${JSON.stringify(probe)}`);
    let saved = null;
    for (const quality of QUALITIES) {
      const { data } = await page.send('Page.captureScreenshot', { format: 'jpeg', quality, fromSurface: true });
      const buf = Buffer.from(data, 'base64');
      if (buf.length <= MAX_BYTES) {
        saved = { buf, quality };
        break;
      }
    }
    if (!saved) throw new Error(`${shot.name} stays over 256 KiB even at quality ${QUALITIES.at(-1)}`);
    const size = jpegSize(saved.buf);
    if (size.width !== 1280 || size.height !== 800) throw new Error(`${shot.name} is ${size.width}x${size.height}, not 1280x800`);
    writeFileSync(join(outDir, shot.name), saved.buf);
    console.log(
      `${shot.name}: ${size.width}x${size.height}, ${saved.buf.length} bytes at quality ${saved.quality}, variance ${probe.variance.toFixed(0)}, ${probe.colours} colours`,
    );
  }
  if (problems.length) throw new Error(`page reported problems:\n${problems.join('\n')}`);
} finally {
  await page.close();
  server.kill('SIGTERM');
}
