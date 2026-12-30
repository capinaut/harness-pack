// `capinaut init`: a research folder per FORMAT.md, with the standing
// instructions, the shipped Methods and Mandates, and Claude Code permission
// rules that enforce "agent proposes, analyst signs".

import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { contentRoot, providerConnections } from './content.ts';

export const FORMAT_ID = 'capinaut-research-folder/0';

// Every path rule is anchored with a leading "/", which Claude Code resolves
// against the project root. An unanchored rule matches at any depth: in the
// #484 prototype `Write(notes/**)` also matched dossiers/*/notes/ and blocked
// the first evidence note.
const AGENT_WRITES = [
  '/dossiers/*/dossier.md',
  '/dossiers/*/notes/**',
  '/dossiers/*/calcs/**',
  '/dossiers/*/proposals/**',
  '/dossiers/*/memos/**',
  '/dossiers/*/model/**',
  '/dossiers/*/events.md',
];

const ANALYST_ONLY = [
  '/dossiers/*/thesis*.md',
  '/dossiers/*/history/**',
  '/dossiers/*/drafts/**',
  '/dossiers/*/decisions/**',
  '/dossiers/*/field-notes/**',
  '/methods/**',
  '/mandates/**',
  '/notes/**',
  '/capinaut.yaml',
  '/AGENTS.md',
  '/CLAUDE.md',
  '/FORMAT.md',
];

const NEVER_READ = ['/dossiers/*/field-notes/private/**'];

export function claudeSettings() {
  const both = (paths: string[]) => paths.flatMap((p) => [`Write(${p})`, `Edit(${p})`]);
  return {
    permissions: {
      allow: [
        // Data Provider tools are read-only by protocol: mcp__ceewire,
        // mcp__plugin_capinaut_ceewire, mcp__sec, mcp__plugin_capinaut_sec. The
        // plugin_ name is the same connection when it comes from the capinaut plugin.
        ...providerConnections().flatMap((c) => [`mcp__${c.name}`, `mcp__plugin_capinaut_${c.name}`]),
        'Read',
        'Grep',
        'Glob',
        'WebSearch',
        'WebFetch',
        ...both(AGENT_WRITES),
      ],
      deny: [...both(ANALYST_ONLY), ...NEVER_READ.map((p) => `Read(${p})`)],
    },
  };
}

export interface InitResult {
  written: string[];
  kept: string[];
  merged: string[];
}

function mergeSettings(existing: any, ours: ReturnType<typeof claudeSettings>) {
  const out = { ...existing, permissions: { ...(existing.permissions ?? {}) } };
  for (const key of ['allow', 'deny'] as const) {
    const current: string[] = Array.isArray(out.permissions[key]) ? out.permissions[key] : [];
    out.permissions[key] = [...current, ...ours.permissions[key].filter((r) => !current.includes(r))];
  }
  return out;
}

export function initResearchFolder(folder: string, opts: { force?: boolean } = {}): InitResult {
  const src = contentRoot();
  const result: InitResult = { written: [], kept: [], merged: [] };
  mkdirSync(folder, { recursive: true });

  const put = (rel: string, content: string) => {
    const path = join(folder, rel);
    if (existsSync(path) && !opts.force) {
      result.kept.push(rel);
      return;
    }
    mkdirSync(join(path, '..'), { recursive: true });
    writeFileSync(path, content);
    result.written.push(rel);
  };
  const copyTree = (fromRel: string, toRel: string) => {
    const from = join(src, fromRel);
    for (const file of listFiles(from)) {
      put(join(toRel, relative(from, file)), readFileSync(file, 'utf8'));
    }
  };

  put('capinaut.yaml', `format: ${FORMAT_ID}\nhome_currency: EUR\nresearch_cutoff: null\n`);
  put('AGENTS.md', readFileSync(join(src, 'instructions', 'AGENTS.md'), 'utf8'));
  put('CLAUDE.md', '@AGENTS.md\n');
  put('FORMAT.md', readFileSync(join(src, 'FORMAT.md'), 'utf8'));
  copyTree('methods', 'methods');
  copyTree('mandates', 'mandates');
  put('notes/README.md', '# Notes\n\nYour own research notes. The agent reads them as dated evidence and never edits them.\n');
  put('dossiers/README.md', '# Dossiers\n\nOne folder per company (`dossiers/<ID>/`). See FORMAT.md. `/deep-dive` creates them.\n');
  put('.gitignore', '.claude/settings.local.json\n');

  const settingsRel = join('.claude', 'settings.json');
  const settingsPath = join(folder, settingsRel);
  const ours = claudeSettings();
  if (existsSync(settingsPath) && !opts.force) {
    const merged = mergeSettings(JSON.parse(readFileSync(settingsPath, 'utf8')), ours);
    writeFileSync(settingsPath, JSON.stringify(merged, null, 2) + '\n');
    result.merged.push(settingsRel);
  } else {
    put(settingsRel, JSON.stringify(ours, null, 2) + '\n');
  }
  return result;
}

function listFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) out.push(...listFiles(path));
    else out.push(path);
  }
  return out.sort();
}

