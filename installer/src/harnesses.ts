// Per-harness locations and Data Provider connection config.
//
// Claude Code (checked against code.claude.com/docs, 2026-12-03):
//   skills   user: ~/.claude/skills/<name>/SKILL.md   project: <dir>/.claude/skills/<name>/SKILL.md
//   MCP      user: ~/.claude.json "mcpServers"         project: <dir>/.mcp.json "mcpServers"
//            { "type": "http", "url": …, "headers": { "Authorization": "Bearer ${VAR}" } }
//            ${VAR} is expanded by Claude Code at connect time, so the key is never written.
// Codex (checked against learn.chatgpt.com/docs, formerly developers.openai.com/codex, 2026-12-03):
//   skills   user: ~/.agents/skills/<name>/SKILL.md    project: <dir>/.agents/skills/<name>/SKILL.md
//   MCP      user: $CODEX_HOME/config.toml (default ~/.codex)   project: <dir>/.codex/config.toml (trusted projects only)
//            [mcp_servers.<name>] url = …  bearer_token_env_var = "VAR"

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { RemoteServer } from './content.ts';

export type Scope = 'user' | 'project';
export type HarnessId = 'claude' | 'codex';

export interface Target {
  scope: Scope;
  /** Home directory (user scope). */
  home: string;
  /** Project directory (project scope). */
  dir: string;
  /** Codex home for user scope ($CODEX_HOME, default <home>/.codex). */
  codexHome: string;
}

export type ChangeKind = 'created' | 'updated' | 'unchanged' | 'removed' | 'absent';

export interface Change {
  path: string;
  kind: ChangeKind;
  note?: string;
}

export interface Harness {
  id: HarnessId;
  label: string;
  skillsDir(t: Target): string;
  mcpConfigPath(t: Target): string;
  writeServer(t: Target, server: RemoteServer): Change;
  removeServer(t: Target, server: RemoteServer): Change;
  /** Things to tell the user after installing. */
  notes(t: Target, server: RemoteServer): string[];
}

// --- Claude Code ------------------------------------------------------------

function readJson(path: string): Record<string, any> {
  if (!existsSync(path)) return {};
  const text = readFileSync(path, 'utf8');
  if (!text.trim()) return {};
  try {
    return JSON.parse(text);
  } catch (err) {
    throw new Error(`${path} is not valid JSON; not touching it (${(err as Error).message})`);
  }
}

function writeJson(path: string, value: unknown): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(value, null, 2) + '\n');
}

function claudeEntry(server: RemoteServer) {
  return { type: 'http', url: server.url, headers: { Authorization: `Bearer \${${server.bearerEnvVar}}` } };
}

const claude: Harness = {
  id: 'claude',
  label: 'Claude Code',
  skillsDir: (t) => (t.scope === 'user' ? join(t.home, '.claude', 'skills') : join(t.dir, '.claude', 'skills')),
  mcpConfigPath: (t) => (t.scope === 'user' ? join(t.home, '.claude.json') : join(t.dir, '.mcp.json')),
  writeServer(t, server) {
    const path = this.mcpConfigPath(t);
    const existed = existsSync(path);
    const config = readJson(path);
    const servers = (config.mcpServers ??= {});
    const desired = claudeEntry(server);
    const current = servers[server.name];
    if (JSON.stringify(current) === JSON.stringify(desired)) return { path, kind: 'unchanged' };
    servers[server.name] = desired;
    writeJson(path, config);
    return {
      path,
      kind: existed ? 'updated' : 'created',
      note: current ? `replaced an existing "${server.name}" entry` : undefined,
    };
  },
  removeServer(t, server) {
    const path = this.mcpConfigPath(t);
    if (!existsSync(path)) return { path, kind: 'absent' };
    const config = readJson(path);
    const current = config.mcpServers?.[server.name];
    if (!current) return { path, kind: 'absent' };
    if (current.url !== server.url) return { path, kind: 'unchanged', note: `"${server.name}" points elsewhere (${current.url}); left alone` };
    delete config.mcpServers[server.name];
    const onlyEmptyServers = Object.keys(config).length === 1 && Object.keys(config.mcpServers).length === 0;
    if (t.scope === 'project' && onlyEmptyServers) rmSync(path);
    else writeJson(path, config);
    return { path, kind: 'removed' };
  },
  notes(t, server) {
    const notes = [`Claude Code expands \${${server.bearerEnvVar}} when it connects: export ${server.bearerEnvVar} in the shell you start claude from.`];
    if (t.scope === 'project') notes.push(`Project servers in .mcp.json ask for approval on first use (or set "enableAllProjectMcpServers" in .claude/settings.json).`);
    notes.push('If you also installed the capinaut plugin from the marketplace, you get the connection twice; keep one.');
    return notes;
  },
};

// --- Codex ------------------------------------------------------------------

export const TOML_BEGIN = '# >>> capinaut: managed by `capinaut install`; edits inside this block are overwritten >>>';
export const TOML_END = '# <<< capinaut <<<';

function tomlString(s: string): string {
  return JSON.stringify(s); // a JSON string is a valid TOML basic string for these values
}

export function codexBlock(server: RemoteServer): string {
  return [
    TOML_BEGIN,
    `[mcp_servers.${server.name}]`,
    `url = ${tomlString(server.url)}`,
    `bearer_token_env_var = ${tomlString(server.bearerEnvVar)}`,
    TOML_END,
  ].join('\n');
}

const blockPattern = () => new RegExp(`\\n*${escapeRe(TOML_BEGIN)}[\\s\\S]*?${escapeRe(TOML_END)}\\n?`);

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Does the TOML (outside our block) already define this server? */
export function tomlDefinesServer(toml: string, name: string): boolean {
  const outside = toml.replace(blockPattern(), '\n');
  let table = '';
  for (const raw of outside.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith('#') || !line) continue;
    const header = /^\[\[?\s*([^\]]+?)\s*\]\]?/.exec(line);
    if (header) {
      table = header[1].replace(/\s*\.\s*/g, '.').replace(/"/g, '');
      if (table === `mcp_servers.${name}` || table.startsWith(`mcp_servers.${name}.`)) return true;
      continue;
    }
    const key = /^([A-Za-z0-9_."-]+)\s*=/.exec(line)?.[1]?.replace(/"/g, '').replace(/\s/g, '');
    if (!key) continue;
    const full = table ? `${table}.${key}` : key;
    if (full === `mcp_servers.${name}` || full.startsWith(`mcp_servers.${name}.`)) return true;
  }
  return false;
}

const codex: Harness = {
  id: 'codex',
  label: 'Codex',
  skillsDir: (t) => (t.scope === 'user' ? join(t.home, '.agents', 'skills') : join(t.dir, '.agents', 'skills')),
  mcpConfigPath: (t) => (t.scope === 'user' ? join(t.codexHome, 'config.toml') : join(t.dir, '.codex', 'config.toml')),
  writeServer(t, server) {
    const path = this.mcpConfigPath(t);
    const existed = existsSync(path);
    const before = existed ? readFileSync(path, 'utf8') : '';
    if (tomlDefinesServer(before, server.name)) {
      throw new Error(
        `${path} already defines [mcp_servers.${server.name}] outside the capinaut block. ` +
          `Remove it, or make sure it has url = ${tomlString(server.url)} and bearer_token_env_var = ${tomlString(server.bearerEnvVar)}.`,
      );
    }
    const block = codexBlock(server);
    let after: string;
    if (blockPattern().test(before)) {
      after = before.replace(blockPattern(), (m) => (m.startsWith('\n') ? '\n\n' : '') + block + '\n');
    } else {
      const base = before.replace(/\s*$/, '');
      after = (base ? base + '\n\n' : '') + block + '\n';
    }
    if (after === before) return { path, kind: 'unchanged' };
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, after);
    return { path, kind: existed ? 'updated' : 'created' };
  },
  removeServer(t, server) {
    const path = this.mcpConfigPath(t);
    if (!existsSync(path)) return { path, kind: 'absent' };
    const before = readFileSync(path, 'utf8');
    if (!blockPattern().test(before)) return { path, kind: 'absent' };
    const after = before.replace(blockPattern(), '\n').replace(/^\n+/, '').replace(/\n{3,}/g, '\n\n');
    if (!after.trim()) rmSync(path);
    else writeFileSync(path, after.replace(/\s*$/, '\n'));
    return { path, kind: 'removed' };
  },
  notes(t, server) {
    const notes = [`Codex reads the bearer token from $${server.bearerEnvVar} when it starts: export it in the shell you start codex from.`];
    if (t.scope === 'project') notes.push('Codex loads a project .codex/config.toml only for trusted projects (codex asks on first run).');
    return notes;
  },
};

export const HARNESSES: Record<HarnessId, Harness> = { claude, codex };

/** Harnesses on the roadmap, not implemented yet. */
export const PLANNED = ['antigravity', 'grok-build', 't3code'];
