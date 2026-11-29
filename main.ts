// Toppleworks — make.fun entrypoint (program/v1).
// Copies game/ and screenshots/ into the output directory and writes
// dossier.json from the kit's dossier library. Node 22, standard library only.
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(process.env.MAKEFUN_OUTPUT_DIR || '/output');

const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function fail(message: string): never {
  console.error(`toppleworks: ${message}`);
  process.exit(1);
}

mkdirSync(outDir, { recursive: true });

const gameSrc = join(here, 'game');
const shotsSrc = join(here, 'screenshots');
if (!existsSync(gameSrc)) fail('game/ is missing from the entry directory');
if (!existsSync(shotsSrc)) fail('screenshots/ is missing from the entry directory');

cpSync(gameSrc, join(outDir, 'game'), { recursive: true });
cpSync(shotsSrc, join(outDir, 'screenshots'), { recursive: true });

let dossier: Uint8Array;
try {
  dossier = buildDossier(outDir, caps);
} catch (err) {
  if (err instanceof DossierError) fail(`dossier refused: ${err.message}`);
  throw err;
}

writeFileSync(join(outDir, 'dossier.json'), dossier);
console.log(`toppleworks: wrote ${join(outDir, 'dossier.json')} (${dossier.length} bytes)`);
