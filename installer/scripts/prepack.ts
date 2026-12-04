// Runs on `npm pack` / `npm publish` (and `--clean` on postpack).
//
// 1. dist/: the TypeScript sources with types stripped by Node's own
//    module.stripTypeScriptTypes (no compiler, no dependencies). Needed because
//    Node refuses to strip types in files under node_modules, which is where
//    npm installs the package.
// 2. assets/: a copy of the pack's content (skills, instructions, Methods,
//    Mandates, FORMAT.md, the Data Provider connections) from the repository, the
//    single source. Not checked in.
// 3. LICENSE copied from the repository root.

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BUNDLED_PATHS } from '../src/content.ts';

const pkg = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repo = resolve(pkg, '..');
const out = { dist: join(pkg, 'dist'), assets: join(pkg, 'assets'), license: join(pkg, 'LICENSE') };

for (const path of Object.values(out)) rmSync(path, { recursive: true, force: true });
if (process.argv.includes('--clean')) process.exit(0);

function stripFile(source: string): string {
  const js = stripTypeScriptTypes(source, { mode: 'strip' });
  // Relative imports point at .ts files in the sources; the output is .js.
  return js.replace(/(from\s+|import\s*\(\s*)(['"])(\.{1,2}\/[^'"]+)\.ts\2/g, '$1$2$3.js$2');
}

mkdirSync(out.dist, { recursive: true });
for (const file of readdirSync(join(pkg, 'src'))) {
  if (!file.endsWith('.ts')) continue;
  writeFileSync(join(out.dist, file.replace(/\.ts$/, '.js')), stripFile(readFileSync(join(pkg, 'src', file), 'utf8')));
}

for (const rel of BUNDLED_PATHS) {
  const from = join(repo, rel);
  if (!existsSync(from)) throw new Error(`missing ${from}`);
  cpSync(from, join(out.assets, rel), { recursive: true });
}
cpSync(join(repo, 'LICENSE'), out.license);
console.log(`prepack: dist/ (${readdirSync(out.dist).length} files), assets/ (${BUNDLED_PATHS.join(', ')}), LICENSE`);
