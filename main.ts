// Lanternfall Command — hand-in program (Node 22, standard library only).
// Copies game/ and screenshots/ from beside this file to the output
// directory (/output in the grader, MAKEFUN_OUTPUT_DIR elsewhere) and
// writes dossier.json with buildDossier from the vendored make.fun library.
// The copy is sorted and every file is chmodded 0644 so two runs produce
// byte-identical output regardless of source permissions.
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

function copyTree(source: string, target: string): number {
  mkdirSync(target, { recursive: true });
  let files = 0;
  const entries = readdirSync(source, { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const entry of entries) {
    const from = join(source, entry.name);
    const to = join(target, entry.name);
    if (entry.isDirectory()) {
      files += copyTree(from, to);
    } else if (entry.isFile()) {
      writeFileSync(to, readFileSync(from), { mode: 0o644 });
      chmodSync(to, 0o644);
      files += 1;
    }
  }
  return files;
}

if (!existsSync(join(here, 'game', 'index.html'))) {
  throw new Error('game/index.html is missing — nothing to hand in');
}
mkdirSync(out, { recursive: true });
const gameFiles = copyTree(join(here, 'game'), join(out, 'game'));
let shotFiles = 0;
if (existsSync(join(here, 'screenshots'))) {
  shotFiles = copyTree(join(here, 'screenshots'), join(out, 'screenshots'));
}
if (shotFiles < 3 || shotFiles > 4) {
  throw new Error(`expected 3-4 screenshots, found ${shotFiles}`);
}
for (const name of readdirSync(join(here, 'screenshots')).sort()) {
  const bytes = readFileSync(join(here, 'screenshots', name)).length;
  if (bytes > 262144) {
    throw new Error(`screenshot ${name} is ${bytes} bytes, over the 262144 cap`);
  }
}

const dossier = buildDossier(out, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
writeFileSync(join(out, 'dossier.json'), dossier, { mode: 0o644 });
chmodSync(join(out, 'dossier.json'), 0o644);
console.log(`handed in ${gameFiles} game files, ${shotFiles} screenshots, dossier ${dossier.length} bytes -> ${relative(process.cwd(), out) || out}`);
