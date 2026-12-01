// Hands in EMBERFALL (Node 22 standard library only): copies game/ and screenshots/ into the output
// directory and writes dossier.json there with the kit's own buildDossier.
// The output directory is MAKEFUN_OUTPUT_DIR when set (for local runs), otherwise /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const projectDir = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The same limits the gate scores against.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyInto(name: string): void {
  const from = join(projectDir, name);
  const to = join(outputDir, name);
  mkdirSync(to, { recursive: true });
  if (existsSync(from)) cpSync(from, to, { recursive: true });
}

/** A short list of what looks wrong in the output, to print beside a refusal. */
function quickChecks(): string[] {
  const notes: string[] = [];
  const index = join(outputDir, 'game', 'index.html');
  if (!existsSync(index)) notes.push('game/index.html is missing');
  const shotsDir = join(outputDir, 'screenshots');
  const shots = existsSync(shotsDir) ? readdirSync(shotsDir).filter((n) => !n.startsWith('.')) : [];
  if (shots.length < 3 || shots.length > 4) notes.push(`screenshots/ holds ${shots.length} files (3 or 4 expected)`);
  for (const name of shots) {
    const bytes = lstatSync(join(shotsDir, name)).size;
    if (bytes > caps.screenshots!.max_bytes!) notes.push(`screenshots/${name} is ${bytes} bytes (max ${caps.screenshots!.max_bytes})`);
  }
  return notes;
}

mkdirSync(outputDir, { recursive: true });
copyInto('game');
copyInto('screenshots');

try {
  const dossier = buildDossier(outputDir, caps);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  console.log(`dossier.json written to ${join(outputDir, 'dossier.json')} (${dossier.byteLength} bytes)`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  for (const note of quickChecks()) console.error(`  - ${note}`);
  process.exitCode = 1;
}
