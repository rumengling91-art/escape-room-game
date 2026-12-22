// FLOODGATE ARCHIVE hand-in: copy game/ + screenshots/ to output, write dossier.json.
import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

function validateFloodgateEntry(): string[] {
  const problems: string[] = [];
  if (!existsSync(join(here, 'game', 'index.html'))) problems.push('game/index.html missing');
  // The ambience layer (generated sound, keyboard play, announcements) is
  // part of the shipped game; fail loudly rather than hand in a silent room.
  for (const script of ['puzzles.js', 'game.js', 'ambience.js', 'logbook.js']) {
    if (!existsSync(join(here, 'game', 'src', script))) problems.push(`game/src/${script} missing`);
  }
  if (!existsSync(join(here, 'vendor', 'makefun-game.ts'))) problems.push('vendor/makefun-game.ts missing');
  const shots = existsSync(join(here, 'screenshots')) ? readdirSync(join(here, 'screenshots')) : [];
  if (shots.length < 3 || shots.length > 4) problems.push(`screenshots must be 3-4, found ${shots.length}`);
  return problems;
}
const problems = validateFloodgateEntry();
if (problems.length) { console.error(`FLOODGATE ARCHIVE entry incomplete: ${problems.join('; ')}`); process.exit(1); }
mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
console.log('FLOODGATE ARCHIVE dossier.json written');
