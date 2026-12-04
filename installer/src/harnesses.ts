// Per-harness locations and Data Provider connection config.
//
// Claude Code (checked against code.claude.com/docs/en/mcp and /plugins-reference, 2026-12-03):
//   skills   user: ~/.claude/skills/<name>/SKILL.md   project: <dir>/.claude/skills/<name>/SKILL.md
//   MCP      user: ~/.claude.json "mcpServers"         project: <dir>/.mcp.json "mcpServers"
//            remote: { "type": "http", "url": …, "headers": { "Authorization": "Bearer ${VAR}" } }
//            local:  { "type": "stdio", "command": …, "args": [...], "env": { "VAR": "${VAR}" } }
//            ${VAR} is expanded by Claude Code at connect time (command, args, env, url, headers),
//            so no value is ever written. An unset ${VAR} with no default is left as the literal
//            text and `claude mcp list` shows a missing-variable warning for that server.
// Codex (checked against learn.chatgpt.com/docs/extend/mcp and /docs/config-file/config-reference, 2026-12-03):
//   skills   user: ~/.agents/skills/<name>/SKILL.md    project: <dir>/.agents/skills/<name>/SKILL.md
//   MCP      user: $CODEX_HOME/config.toml (default ~/.codex)   project: <dir>/.codex/config.toml (trusted projects only)
//            remote: [mcp_servers.<name>] url = …  bearer_token_env_var = "VAR"
//            local:  [mcp_servers.<name>] command = …  args = [...]  env_vars = ["VAR"]
//            env_vars whitelists variables from Codex's environment for the stdio server
//            (env = {…} would hold literal values, which we never write).

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { ProviderConnection } from './content.ts';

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
  /** Throws if writing this connection would replace something that isn't ours. Writes nothing. */
  checkServer(t: Target, conn: ProviderConnection, opts?: { force?: boolean }): void;
  writeServer(t: Target, conn: ProviderConnection, opts?: { force?: boolean }): Change;
  removeServer(t: Target, conn: ProviderConnection): Change;
  /** Things to tell the user after installing these connections. */
  notes(t: Target, conns: ProviderConnection[]): string[];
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

/** The .mcp.json entry for a connection: the same shape as the plugin's own .mcp.json. */
export function claudeEntry(conn: ProviderConnection) {
  if (conn.kind === 'remote') return { type: 'http', url: conn.url, headers: { Authorization: `Bearer \${${conn.bearerEnvVar}}` } };
  return { type: 'stdio', command: conn.command, args: conn.args, env: Object.fromEntries(conn.envVars.map((v) => [v, `\${${v}}`])) };
}

/**
 * Args earlier pack versions wrote for a local connection. An entry with one of these (or the current args) is the
 * pack's own, so install updates it and uninstall removes it; any other args, such as a user's own pin, are left alone.
 * When a connection's args change, add the old ones here.
 */
export const EARLIER_ARGS: Record<string, string[][]> = {
  sec: [
    ['--from', 'git+https://github.com/capinaut/provider-sec', 'capinaut-sec', 'serve', '--stdio'],
    ['--from', 'git+https://github.com/capinaut/provider-sec@v0.1.0', 'capinaut-sec', 'serve', '--stdio'],
  ],
};

/** Is an existing entry the one we wrote, from this or an earlier pack version (so install may update it and uninstall may remove it)? */
function isOurs(current: any, conn: ProviderConnection): boolean {
  if (conn.kind === 'remote') return current.url === conn.url;
  if (current.command !== conn.command || !Array.isArray(current.args)) return false;
  const args = JSON.stringify(current.args);
  return [conn.args, ...(EARLIER_ARGS[conn.name] ?? [])].some((a) => JSON.stringify(a) === args);
}

function describeEntry(current: any): string {
  const args = Array.isArray(current.args) ? current.args : [];
  return current.url ?? [current.command, ...args].join(' ');
}

const claude: Harness = {
  id: 'claude',
  label: 'Claude Code',
  skillsDir: (t) => (t.scope === 'user' ? join(t.home, '.claude', 'skills') : join(t.dir, '.claude', 'skills')),
  mcpConfigPath: (t) => (t.scope === 'user' ? join(t.home, '.claude.json') : join(t.dir, '.mcp.json')),
  checkServer(t, conn, opts) {
    const path = this.mcpConfigPath(t);
    const current = readJson(path).mcpServers?.[conn.name];
    if (current && !isOurs(current, conn) && !opts?.force) {
      throw new Error(
        `${path} already has a "${conn.name}" server that isn't the pack's (${describeEntry(current)}). ` +
          `Leave this provider out with --providers, or replace it with --force.`,
      );
    }
  },
  writeServer(t, conn, opts) {
    this.checkServer(t, conn, opts);
    const path = this.mcpConfigPath(t);
    const existed = existsSync(path);
    const config = readJson(path);
    const servers = (config.mcpServers ??= {});
    const desired = claudeEntry(conn);
    const current = servers[conn.name];
    if (JSON.stringify(current) === JSON.stringify(desired)) return { path, kind: 'unchanged' };
    servers[conn.name] = desired;
    writeJson(path, config);
    return {
      path,
      kind: existed ? 'updated' : 'created',
      note: current ? `replaced an existing "${conn.name}" entry` : undefined,
    };
  },
  removeServer(t, conn) {
    const path = this.mcpConfigPath(t);
    if (!existsSync(path)) return { path, kind: 'absent' };
    const config = readJson(path);
    const current = config.mcpServers?.[conn.name];
    if (!current) return { path, kind: 'absent' };
    if (!isOurs(current, conn)) return { path, kind: 'unchanged', note: `"${conn.name}" points elsewhere (${describeEntry(current)}); left alone` };
    delete config.mcpServers[conn.name];
    const onlyEmptyServers = Object.keys(config).length === 1 && Object.keys(config.mcpServers).length === 0;
    if (t.scope === 'project' && onlyEmptyServers) rmSync(path);
    else writeJson(path, config);
    return { path, kind: 'removed' };
  },
  notes(t, conns) {
    const notes: string[] = [];
    for (const c of conns) {
      if (c.kind === 'remote') notes.push(`Claude Code expands \${${c.bearerEnvVar}} when it connects: export ${c.bearerEnvVar} in the shell you start claude from.`);
      else if (c.envVars.length) {
        const vars = c.envVars.join(', ');
        notes.push(`Claude Code starts "${c.name}" itself (${c.command} …) and passes ${vars} from the shell you start claude from. If unset, \`claude mcp list\` warns about a missing variable and the server won't start.`);
      }
    }
    if (t.scope === 'project') notes.push(`Project servers in .mcp.json ask for approval on first use (or set "enableAllProjectMcpServers" in .claude/settings.json).`);
    notes.push('If you also installed the capinaut plugin from the marketplace, you get each connection twice; keep one.');
    return notes;
  },
};

// --- Codex ------------------------------------------------------------------

// One managed block per connection, so `--providers` can add or remove one without touching the other.
export const tomlBegin = (name: string) => `# >>> capinaut ${name}: managed by \`capinaut install\`; edits inside this block are overwritten >>>`;
export const tomlEnd = (name: string) => `# <<< capinaut ${name} <<<`;

function tomlString(s: string): string {
  return JSON.stringify(s); // a JSON string is a valid TOML basic string for these values
}

function tomlArray(items: string[]): string {
  return `[${items.map(tomlString).join(', ')}]`;
}

/** Codex's default stdio startup timeout is 10 s; a first `uvx` run downloads the server and its dependencies. */
export const LOCAL_STARTUP_TIMEOUT_SEC = 60;

export function codexBlock(conn: ProviderConnection): string {
  const body =
    conn.kind === 'remote'
      ? [`url = ${tomlString(conn.url)}`, `bearer_token_env_var = ${tomlString(conn.bearerEnvVar)}`]
      : [
          `command = ${tomlString(conn.command)}`,
          `args = ${tomlArray(conn.args)}`,
          ...(conn.envVars.length ? [`env_vars = ${tomlArray(conn.envVars)}`] : []),
          `startup_timeout_sec = ${LOCAL_STARTUP_TIMEOUT_SEC}`,
        ];
  return [tomlBegin(conn.name), `[mcp_servers.${conn.name}]`, ...body, tomlEnd(conn.name)].join('\n');
}

const blockPattern = (name: string) => new RegExp(`(?:\\r?\\n)*${escapeRe(tomlBegin(name))}[\\s\\S]*?${escapeRe(tomlEnd(name))}(?:\\r?\\n)?`);
// Installers before 0.1.0 wrote one unnamed block holding the ceewire server.
const LEGACY_BLOCK = '(?:\\r?\\n)*# >>> capinaut: managed by [^\\r\\n]*\\r?\\n[\\s\\S]*?# <<< capinaut <<<(?:\\r?\\n)?';
const anyBlockPattern = () =>
  // The end marker must name the same connection as the begin marker (\\1), so a deleted end line can't join two blocks.
  new RegExp(`(?:\\r?\\n)*# >>> capinaut ([A-Za-z0-9_-]+): managed by [^\\r\\n]*\\r?\\n[\\s\\S]*?# <<< capinaut \\1 <<<(?:\\r?\\n)?|${LEGACY_BLOCK}`, 'g');

/** The managed block for this connection in the TOML: the named one, or a legacy block that defines it. */
function findBlock(toml: string, name: string): RegExp | undefined {
  const named = blockPattern(name);
  if (named.test(toml)) return named;
  const legacy = new RegExp(LEGACY_BLOCK);
  const m = legacy.exec(toml);
  return m && m[0].includes(`[mcp_servers.${name}]`) ? legacy : undefined;
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Does the TOML (outside our blocks) already define this server? */
export function tomlDefinesServer(toml: string, name: string): boolean {
  const outside = toml.replace(anyBlockPattern(), '\n');
  let table = '';
  for (const raw of outside.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith('#') || !line) continue;
    // A top-level inline table can't be extended by a [mcp_servers.<name>] header: treat it as taken.
    if (!table && /^["']?mcp_servers["']?\s*=/.test(line)) return true;
    const header = /^\[\[?\s*([^\]]+?)\s*\]\]?\s*(?:#.*)?$/.exec(line);
    if (header) {
      table = header[1].replace(/\s*\.\s*/g, '.').replace(/["']/g, '');
      if (table === `mcp_servers.${name}` || table.startsWith(`mcp_servers.${name}.`)) return true;
      continue;
    }
    const key = /^([A-Za-z0-9_'"-]+(?:\s*\.\s*[A-Za-z0-9_'"-]+)*)\s*=/.exec(line)?.[1]?.replace(/["']/g, '').replace(/\s/g, '');
    if (!key) continue;
    const full = table ? `${table}.${key}` : key;
    if (full === `mcp_servers.${name}` || full.startsWith(`mcp_servers.${name}.`)) return true;
  }
  return false;
}

function codexShape(conn: ProviderConnection): string {
  return conn.kind === 'remote'
    ? `url = ${tomlString(conn.url)} and bearer_token_env_var = ${tomlString(conn.bearerEnvVar)}`
    : `command = ${tomlString(conn.command)}, args = ${tomlArray(conn.args)}` + (conn.envVars.length ? ` and env_vars = ${tomlArray(conn.envVars)}` : '');
}

const codex: Harness = {
  id: 'codex',
  label: 'Codex',
  skillsDir: (t) => (t.scope === 'user' ? join(t.home, '.agents', 'skills') : join(t.dir, '.agents', 'skills')),
  mcpConfigPath: (t) => (t.scope === 'user' ? join(t.codexHome, 'config.toml') : join(t.dir, '.codex', 'config.toml')),
  checkServer(t, conn) {
    const path = this.mcpConfigPath(t);
    if (existsSync(path) && tomlDefinesServer(readFileSync(path, 'utf8'), conn.name)) {
      throw new Error(
        `${path} already defines [mcp_servers.${conn.name}] outside the capinaut block. ` +
          `Remove it, or make sure it has ${codexShape(conn)} and leave this provider out with --providers.`,
      );
    }
  },
  writeServer(t, conn) {
    this.checkServer(t, conn);
    const path = this.mcpConfigPath(t);
    const existed = existsSync(path);
    const before = existed ? readFileSync(path, 'utf8') : '';
    const eol = before.includes('\r\n') ? '\r\n' : '\n'; // keep a CRLF file CRLF
    const block = codexBlock(conn).replaceAll('\n', eol);
    const pattern = findBlock(before, conn.name);
    let after: string;
    if (pattern) {
      after = before.replace(pattern, (m) => (/^\r?\n/.test(m) ? eol + eol : '') + block + eol);
    } else {
      const base = before.replace(/\s*$/, '');
      after = (base ? base + eol + eol : '') + block + eol;
    }
    if (after === before) return { path, kind: 'unchanged' };
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, after);
    return { path, kind: existed ? 'updated' : 'created' };
  },
  removeServer(t, conn) {
    const path = this.mcpConfigPath(t);
    if (!existsSync(path)) return { path, kind: 'absent' };
    const before = readFileSync(path, 'utf8');
    const pattern = findBlock(before, conn.name);
    if (!pattern) return { path, kind: 'absent' };
    const eol = before.includes('\r\n') ? '\r\n' : '\n';
    // Only the whitespace around the removed block changes; the rest of the file stays as the user wrote it.
    let atTop = false;
    let after = before.replace(pattern, (_m: string, offset: number) => {
      atTop = offset === 0;
      return atTop ? '' : eol;
    });
    if (atTop) after = after.replace(/^(?:\r?\n)+/, '');
    if (!after.trim()) rmSync(path);
    else writeFileSync(path, after.replace(/\s*$/, eol));
    return { path, kind: 'removed' };
  },
  notes(t, conns) {
    const notes: string[] = [];
    for (const c of conns) {
      if (c.kind === 'remote') notes.push(`Codex reads the bearer token from $${c.bearerEnvVar} when it starts: export it in the shell you start codex from.`);
      else if (c.envVars.length) {
        notes.push(`Codex starts "${c.name}" itself (${c.command} …) and forwards ${c.envVars.map((v) => '$' + v).join(', ')} to it (env_vars): export ${c.envVars.length > 1 ? 'them' : 'it'} in the shell you start codex from.`);
      }
    }
    if (t.scope === 'project') notes.push('Codex loads a project .codex/config.toml only for trusted projects (codex asks on first run).');
    return notes;
  },
};

export const HARNESSES: Record<HarnessId, Harness> = { claude, codex };

/** Harnesses on the roadmap, not implemented yet. */
export const PLANNED = ['antigravity', 'grok-build', 't3code'];
