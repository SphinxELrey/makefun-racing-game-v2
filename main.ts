// Starlight Grand Prix — entry program (Node 22, standard library only).
//
// This program hands the game in: it copies this directory's game/ and
// screenshots/ into /output and writes /output/dossier.json with the vendored
// make.fun library, which the judge reads. Run it locally with:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Serve the game itself with any static server, e.g. `node /tmp/serve.mjs`.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { lstatSync, openSync, closeSync, readSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(outDir, { recursive: true });
cpSync(join(repoRoot, 'game'), join(outDir, 'game'), { recursive: true });
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
if (existsSync(join(repoRoot, 'screenshots'))) {
  cpSync(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, caps));
  console.log('dossier written to', join(outDir, 'dossier.json'));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  for (const line of preflightProblems(outDir, caps)) console.error(`  ${line}`);
  process.exitCode = 1;
}

// ---- local pre-flight: the same caps buildDossier enforces, listed one by one ----

function isDir(path: string): boolean {
  try {
    return lstatSync(path).isDirectory();
  } catch {
    return false;
  }
}

function readDir(path: string): string[] {
  try {
    return readdirSync(path);
  } catch {
    return [];
  }
}

function preflightProblems(dir: string, limits: DossierCaps): string[] {
  const problems: string[] = [];
  const fmt = (n: number): string => n.toLocaleString('en-US');

  // game/ tree: plain files only, within the entry/file/byte caps.
  const gameDir = join(dir, 'game');
  if (!isDir(gameDir)) {
    problems.push('game/ is missing or not a directory');
  } else {
    let entries = 0;
    let bytes = 0;
    const walk = (rel: string): void => {
      for (const name of readDir(rel === '' ? gameDir : join(gameDir, rel))) {
        const relPath = rel === '' ? name : `${rel}/${name}`;
        if (Buffer.byteLength(relPath) > GAME_PATH_MAX_BYTES) {
          problems.push(`game/${relPath} path is over ${GAME_PATH_MAX_BYTES} bytes`);
        }
        entries++;
        const full = join(gameDir, relPath);
        const st = lstatSync(full);
        if (st.isDirectory()) walk(relPath);
        else if (st.isFile()) bytes += st.size;
        else problems.push(`game/${relPath} is not a plain file`);
      }
    };
    walk('');
    if (entries > 993) problems.push(`game/ has ${fmt(entries)} entries (max 993)`);
    if (bytes > 50331648) problems.push(`game/ totals ${fmt(bytes)} bytes (max 48 MiB)`);
    const indexPath = join(gameDir, 'index.html');
    if (!existsSync(indexPath)) problems.push('game/index.html is missing');
    else if (lstatSync(indexPath).size > INDEX_HTML_MAX_BYTES) {
      problems.push(`game/index.html is over ${fmt(INDEX_HTML_MAX_BYTES)} bytes`);
    }
  }

  // screenshots/: 3 or 4 images, each a real PNG or JPEG under 256 KiB.
  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(limits.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(limits.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!isDir(shotsDir)) {
    problems.push('screenshots/ is missing or not a directory');
  } else {
    const shots = readDir(shotsDir).filter((n) => !n.startsWith('.')).sort();
    if (shots.length === 0) problems.push('screenshots/ holds no image');
    if (shots.length > maxShots) problems.push(`screenshots/ has ${shots.length} files (max ${maxShots})`);
    const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        problems.push(`screenshots/${name} has an invalid name`);
      }
      const shotPath = join(shotsDir, name);
      const size = lstatSync(shotPath).size;
      if (size > maxShotBytes) {
        problems.push(`screenshots/${name} is ${fmt(size)} bytes (max ${fmt(maxShotBytes)})`);
      }
      const head = Buffer.alloc(8);
      const fd = openSync(shotPath, 'r');
      try {
        readSync(fd, head, 0, 8, 0);
      } finally {
        closeSync(fd);
      }
      const isPng = head.equals(pngMagic);
      const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
      if (!isPng && !isJpeg) problems.push(`screenshots/${name} is neither a PNG nor a JPEG`);
    }
  }
  return problems;
}
