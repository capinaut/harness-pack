// Where the pack's content (skills, instructions, Methods, Mandates, FORMAT.md,
// the Data Provider connections) lives, and how to read it.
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

/** A Data Provider connection, read from the plugin's .mcp.json (the one source of truth). */
export type ProviderConnection = RemoteConnection | LocalConnection;

export interface RemoteConnection {
  kind: 'remote';
  name: string;
  url: string;
  /** Environment variable holding the bearer token. Never the token itself. */
  bearerEnvVar: string;
}

export interface LocalConnection {
  kind: 'local';
  name: string;
  command: string;
  args: string[];
  /** Environment variables passed through to the server process. Never their values. */
  envVars: string[];
}

/** Environment variables a connection needs at run time. */
export function connectionEnvVars(c: ProviderConnection): string[] {
  return c.kind === 'remote' ? [c.bearerEnvVar] : c.envVars;
}

const ENV_REF = /^\$\{([A-Z_][A-Z0-9_]*)\}$/;

/** Parses one .mcp.json entry. Only env-var references are accepted, never literal secrets or values. */
export function parseConnection(name: string, server: any): ProviderConnection {
  const where = `plugins/capinaut/.mcp.json: ${name}`;
  if (server?.type === 'http') {
    if (!server.url) throw new Error(`${where}: remote server needs a url`);
    const auth: string = server.headers?.Authorization ?? '';
    const match = /^Bearer \$\{([A-Z_][A-Z0-9_]*)\}$/.exec(auth);
    if (!match) throw new Error(`${where}: Authorization must be "Bearer \${ENV_VAR}"`);
    return { kind: 'remote', name, url: server.url, bearerEnvVar: match[1] };
  }
  if ((server?.type ?? 'stdio') === 'stdio' && typeof server?.command === 'string') {
    const args = server.args ?? [];
    if (!Array.isArray(args) || args.some((a: unknown) => typeof a !== 'string')) throw new Error(`${where}: args must be strings`);
    const envVars = Object.entries<unknown>(server.env ?? {}).map(([key, value]) => {
      if (typeof value !== 'string' || ENV_REF.exec(value)?.[1] !== key) throw new Error(`${where}: env.${key} must be "\${${key}}" (pass the variable through; never a value)`);
      return key;
    });
    return { kind: 'local', name, command: server.command, args, envVars };
  }
  throw new Error(`${where}: expected "type": "http" with a url, or "type": "stdio" with a command`);
}

/** Every Data Provider connection the pack ships, in .mcp.json order. */
export function providerConnections(): ProviderConnection[] {
  const config = JSON.parse(readFileSync(join(contentRoot(), 'plugins', 'capinaut', '.mcp.json'), 'utf8'));
  const servers = Object.entries<any>(config.mcpServers ?? {});
  if (!servers.length) throw new Error('plugins/capinaut/.mcp.json has no servers');
  return servers.map(([name, server]) => parseConnection(name, server));
}
