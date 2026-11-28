/**
 * Entry program for the UPFALL entry.
 *
 * The grader runs this with MAKEFUN_OUTPUT_DIR pointing at /output (or, locally, at ./out).
 * It assembles a submission there: a clean copy of the playable game, a copy of the
 * screenshots, and the dossier.json that the scorer regenerates from the two.
 */

import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

/** The repository this file lives in; sources are read relative to it, never the caller's cwd. */
const repoRoot = dirname(fileURLToPath(import.meta.url));

/** Where the entry is assembled: the grader's /output, or MAKEFUN_OUTPUT_DIR when run by hand. */
const outputDir = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

/** The gate's caps, handed to buildDossier so a game past them fails here as it would there. */
const caps = {
  text_max_bytes: 163_840,
  screenshots: { max: 4, max_bytes: 262_144 },
  game_max_files: 993,
  game_max_bytes: 50_331_648,
  game_path_max_bytes: 1_000,
};

/**
 * Replace outputDir/<name> with a fresh copy of repoRoot/<name>.
 * The old copy is removed first so a renamed or deleted file cannot survive from an earlier run.
 */
function install(name: string): void {
  const from = join(repoRoot, name);
  const to = join(outputDir, name);
  if (!existsSync(from)) throw new Error(`missing ${name}/ in ${repoRoot}`);
  rmSync(to, { recursive: true, force: true });
  cpSync(from, to, { recursive: true, force: true });
}

if (outputDir === repoRoot) {
  throw new Error('refusing to write over the repository root: set MAKEFUN_OUTPUT_DIR to a separate directory');
}

mkdirSync(outputDir, { recursive: true });
install('game');
install('screenshots');

const dossier = buildDossier(outputDir, caps);
writeFileSync(join(outputDir, 'dossier.json'), dossier);

console.log(`wrote ${join(outputDir, 'dossier.json')} (${dossier.byteLength} bytes)`);
