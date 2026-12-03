// Where the pack's content (skills, instructions, Methods, Mandates, FORMAT.md,
// the CEEWire connection) lives, and how to read it.
//
// Single source: the repository. plugins/capinaut/skills/ is the only copy of
// the skills. The published npm package carries a copy in assets/, made by
// scripts/prepack.ts, with the same layout as the repository.

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url)); // installer/src or installer/dist
export const packageRoot = resolve(here, '..');

export function contentRoot(): string {
  const repo = resolve(packageRoot, '..');
  if (existsSync(join(repo, '.claude-plugin', 'marketplace.json')) && existsSync(join(repo, 'plugins', 'capinaut', 'skills'))) {
    return repo;
  }
  const assets = join(packageRoot, 'assets');
  if (existsSync(join(assets, 'plugins', 'capinaut', 'skills'))) return assets;
  throw new Error(`Capinaut content not found next to ${packageRoot}. Reinstall the capinaut package.`);
}

/** Paths, relative to the content root, that the npm package bundles. */
export const BUNDLED_PATHS = [
  'FORMAT.md',
  'instructions',
  'methods',
  'mandates',
  'plugins/capinaut/skills',
  'plugins/capinaut/.mcp.json',
];

export function packSkillsDir(): string {
  return join(contentRoot(), 'plugins', 'capinaut', 'skills');
}

export function packVersion(): string {
  const pkg = JSON.parse(readFileSync(join(packageRoot, 'package.json'), 'utf8'));
  return pkg.version;
}

export interface RemoteServer {
  name: string;
  url: string;
  /** Environment variable holding the bearer token. Never the token itself. */
  bearerEnvVar: string;
}

/** The CEEWire connection, read from the plugin's .mcp.json so the URL lives in one place. */
export function ceewireServer(): RemoteServer {
  const config = JSON.parse(readFileSync(join(contentRoot(), 'plugins', 'capinaut', '.mcp.json'), 'utf8'));
  const server = config.mcpServers?.ceewire;
  if (!server?.url) throw new Error('plugins/capinaut/.mcp.json has no ceewire server');
  const auth: string = server.headers?.Authorization ?? '';
  const match = /^Bearer \$\{([A-Z_][A-Z0-9_]*)\}$/.exec(auth);
  if (!match) throw new Error('plugins/capinaut/.mcp.json: Authorization must be "Bearer ${ENV_VAR}"');
  return { name: 'ceewire', url: server.url, bearerEnvVar: match[1] };
}
