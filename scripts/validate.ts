// Repository checks run in CI: manifests parse and agree, skills have valid
// front matter and exist only once, Methods point at real Playbooks, the
// example folder conforms to FORMAT.md, and no personal data slipped into the
// shipped content. Run: node scripts/validate.ts

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { checkPath, formatFindings } from '../installer/src/check.ts';
import { readFrontMatter } from '../installer/src/frontmatter.ts';
import { BUNDLED_PATHS, parseConnection } from '../installer/src/content.ts';
import { findSkills, SKILL_NAME } from '../installer/src/skills.ts';

const root = resolve(import.meta.dirname, '..');
const errors: string[] = [];
const fail = (msg: string) => errors.push(msg);
const json = (rel: string) => {
  try {
    return JSON.parse(readFileSync(join(root, rel), 'utf8'));
  } catch (err) {
    fail(`${rel}: ${(err as Error).message}`);
    return {};
  }
};
const walk = (dir: string, skip = new Set(['.git', 'node_modules'])): string[] =>
  readdirSync(dir).flatMap((e) => {
    const p = join(dir, e);
    if (skip.has(e)) return [];
    return statSync(p).isDirectory() ? walk(p, skip) : [p];
  });

// --- Manifests ---------------------------------------------------------------
const version = json('installer/package.json').version;
const market = json('.claude-plugin/marketplace.json');
if (!/^[a-z0-9][a-z0-9._-]*$/.test(market.name ?? '')) fail('marketplace.json: invalid or missing name');
if (!market.owner?.name) fail('marketplace.json: owner.name is required');
if (!Array.isArray(market.plugins) || market.plugins.length === 0) fail('marketplace.json: plugins[] is required');
if (market.metadata?.version !== version) fail(`marketplace.json: metadata.version ${market.metadata?.version} ≠ package version ${version}`);
for (const entry of market.plugins ?? []) {
  if (!entry.name || !entry.source) fail('marketplace.json: each plugin needs name and source');
  if (typeof entry.source !== 'string' || !entry.source.startsWith('./') || entry.source.includes('..')) {
    fail(`marketplace.json: ${entry.name}: source must be a relative path starting with ./`);
    continue;
  }
  const dir = join(root, entry.source);
  const manifest = json(join(relative(root, dir), '.claude-plugin', 'plugin.json'));
  if (manifest.name !== entry.name) fail(`${entry.source}: plugin.json name "${manifest.name}" ≠ marketplace entry "${entry.name}"`);
  for (const [what, v] of [['plugin.json', manifest.version], ['marketplace entry', entry.version]]) {
    if (v !== version) fail(`${entry.source}: ${what} version ${v} ≠ package version ${version}`);
  }
  if (existsSync(join(dir, '.mcp.json'))) {
    const mcp = json(join(relative(root, dir), '.mcp.json'));
    const servers = Object.entries<any>(mcp.mcpServers ?? {});
    if (!servers.length) fail(`${entry.source}/.mcp.json: no servers`);
    for (const [name, server] of servers) {
      const where = `${entry.source}/.mcp.json: ${name}`;
      // Connection names become tool prefixes (mcp__<name>__…) and permission rules; keep them short and stable.
      if (!/^[a-z][a-z0-9]*$/.test(name)) fail(`${where}: connection names must be lowercase letters and digits`);
      if (server.url && server.type !== 'http') fail(`${where}: remote servers need "type": "http"`);
      if (server.command && server.type !== 'stdio') fail(`${where}: local servers need "type": "stdio"`);
      for (const [h, value] of Object.entries<string>(server.headers ?? {})) {
        if (/^Bearer /.test(value) && !/^Bearer \$\{[A-Z_][A-Z0-9_]*\}$/.test(value)) fail(`${where}: ${h} must reference an env var, never a literal token`);
      }
      // The installer reads this file too (one source of truth): every entry must be one it can write,
      // with env values that only pass a variable through, never a literal value.
      try {
        parseConnection(name, server);
      } catch (err) {
        fail((err as Error).message);
      }
    }
  }
}

// --- Skills: valid, and one source only ---------------------------------------------
const skillsRoot = join(root, 'plugins', 'capinaut', 'skills');
const { skills, problems } = findSkills(skillsRoot);
for (const p of problems) fail(`${relative(root, p.path)}: ${p.problem}`);
for (const s of skills) {
  const rel = relative(root, s.dir);
  const fm = readFrontMatter(readFileSync(join(s.dir, 'SKILL.md'), 'utf8'))!;
  if (s.name !== relative(skillsRoot, s.dir)) fail(`${rel}: name "${s.name}" must match its folder`);
  if (!SKILL_NAME.test(s.name)) fail(`${rel}: invalid name`);
  if (!fm.keys.get('argument-hint')) fail(`${rel}: missing argument-hint`);
  if (s.description.length > 1024) fail(`${rel}: description longer than 1024 characters`);
  if (/\$ARGUMENTS|\$\{CLAUDE_/.test(fm.body)) fail(`${rel}: harness-specific placeholder in body (skills must work in every harness)`);
}
const expected = ['comps', 'decision', 'deep-dive', 'memo', 'monitor', 'thesis'];
if (skills.map((s) => s.name).join() !== expected.join()) fail(`skills: expected ${expected.join(', ')}, found ${skills.map((s) => s.name).join(', ')}`);
// Any other SKILL.md in the repository would be a second source to keep in sync.
for (const file of walk(root, new Set(['.git', 'node_modules', 'assets']))) {
  if (file.endsWith('SKILL.md') && !file.startsWith(skillsRoot)) fail(`${relative(root, file)}: skills live only in plugins/capinaut/skills/`);
}
// The npm package's copy (installer/assets, made by prepack) must match when present.
const assets = join(root, 'installer', 'assets');
if (existsSync(assets)) {
  for (const rel of BUNDLED_PATHS) {
    const src = join(root, rel);
    const files = statSync(src).isDirectory() ? walk(src) : [src];
    for (const f of files) {
      const copy = join(assets, relative(root, f));
      if (!existsSync(copy) || readFileSync(copy, 'utf8') !== readFileSync(f, 'utf8')) fail(`installer/assets is stale: ${relative(root, f)} (re-run npm pack, or delete installer/assets)`);
    }
  }
}

// --- Methods and Mandates -------------------------------------------------------------
for (const file of readdirSync(join(root, 'methods')).filter((f) => f.endsWith('.md'))) {
  const text = readFileSync(join(root, 'methods', file), 'utf8');
  const fm = readFrontMatter(text);
  if (fm?.keys.get('kind') !== 'method' || !fm.keys.get('name')) fail(`methods/${file}: needs kind: method and name`);
  const mandate = fm?.keys.get('default_mandate');
  if (mandate && !existsSync(join(root, mandate))) fail(`methods/${file}: default_mandate ${mandate} does not exist`);
  const playbooks = [...text.matchAll(/^ {2}- (playbooks\/\S+\.md)$/gm)].map((m) => m[1]);
  if (!playbooks.length) fail(`methods/${file}: no playbooks listed`);
  for (const p of playbooks) if (!existsSync(join(root, 'methods', p))) fail(`methods/${file}: ${p} does not exist`);
}
for (const file of readdirSync(join(root, 'mandates'))) {
  const fm = readFrontMatter(readFileSync(join(root, 'mandates', file), 'utf8'));
  if (fm?.keys.get('kind') !== 'mandate' || !fm.keys.get('name')) fail(`mandates/${file}: needs kind: mandate and name`);
}

// --- Example folder conforms ---------------------------------------------------------
const findings = checkPath(join(root, 'examples', 'research'));
if (findings.length) fail(`examples/research does not conform:\n${formatFindings(findings)}`);

// --- No personal data in shipped content -------------------------------------------
for (const rel of BUNDLED_PATHS) {
  const src = join(root, rel);
  for (const f of statSync(src).isDirectory() ? walk(src) : [src]) {
    const text = readFileSync(f, 'utf8');
    if (/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z]{2,}/.test(text)) fail(`${relative(root, f)}: looks like it contains an email address`);
    if (/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/.test(text)) fail(`${relative(root, f)}: contains a UUID (internal id?)`);
  }
}

if (errors.length) {
  console.error(errors.map((e) => `✘ ${e}`).join('\n'));
  process.exit(1);
}
console.log(`✔ validate: manifests (v${version}), ${skills.length} skills, methods, mandates, example folder, no personal data`);
