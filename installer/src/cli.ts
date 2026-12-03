import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { checkPath, formatFindings } from './check.ts';
import { ceewireServer, packSkillsDir, packVersion } from './content.ts';
import { HARNESSES, PLANNED, type Change, type HarnessId, type Scope, type Target } from './harnesses.ts';
import { ensureKey, hiddenPrompt, type PromptFn } from './key.ts';
import { initResearchFolder } from './research-folder.ts';
import { copySkills, findSkills, removeSkills } from './skills.ts';

const HELP = `capinaut: the Capinaut Harness Pack installer

Usage:
  capinaut install --harness <claude|codex> [--scope user|project] [--dir <path>] [--force] [--no-prompt]
  capinaut uninstall --harness <claude|codex> [--scope user|project] [--dir <path>] [--all]
  capinaut add-skills <git-url|owner/repo|folder> --harness <claude|codex> [--scope …] [--dir …] [--only a,b] [--path sub/dir] [--force]
  capinaut init <folder> [--force]
  capinaut check <folder|file>
  capinaut --version

install      Copies the pack's skills into the harness's skills folder and writes the CEEWire
             Data Provider connection into its config. The API key is referenced through the
             CEEWIRE_API_KEY environment variable; it is never written into a config or a project.
uninstall    Removes the pack's skills and the connection (--all: also skills added with add-skills).
add-skills   Copies every SKILL.md skill found in a git repository or folder ("skills from anywhere").
init         Creates a research folder (FORMAT.md): AGENTS.md/CLAUDE.md, Methods, Mandates, and
             anchored Claude Code permission rules in .claude/settings.json.
check        Validates a research folder, Dossier or file against FORMAT.md.

Scopes:      user (default): ~/.claude, ~/.claude.json | ~/.agents/skills, $CODEX_HOME/config.toml
             project (default when --dir is given): <dir>/.claude, <dir>/.mcp.json | <dir>/.agents/skills, <dir>/.codex/config.toml
--home <path>  use this instead of your home directory for user scope (sandboxes, tests)

Planned harnesses (not implemented yet): ${PLANNED.join(', ')}.`;

export interface Io {
  log: (line: string) => void;
  env: NodeJS.ProcessEnv;
  prompt?: PromptFn;
}

const defaultIo = (): Io => ({
  log: (line) => console.log(line),
  env: process.env,
  prompt: process.stdin.isTTY && process.stdout.isTTY ? hiddenPrompt : undefined,
});

interface TargetOptions {
  harness?: string;
  scope?: string;
  dir?: string;
  home?: string;
}

function resolveTarget(opts: TargetOptions, env: NodeJS.ProcessEnv): { harness: (typeof HARNESSES)[HarnessId]; target: Target } {
  const id = opts.harness;
  if (!id) throw new UsageError('--harness is required (claude or codex)');
  if (PLANNED.includes(id)) throw new UsageError(`--harness ${id} is planned but not implemented yet. Copy the skills by hand meanwhile (see README).`);
  if (!(id in HARNESSES)) throw new UsageError(`unknown harness "${id}" (claude or codex)`);
  const scope = (opts.scope ?? (opts.dir ? 'project' : 'user')) as Scope;
  if (scope !== 'user' && scope !== 'project') throw new UsageError('--scope must be user or project');
  if (scope === 'user' && opts.dir) throw new UsageError('--dir applies to --scope project; use --home to relocate user scope');
  const home = resolve(opts.home ?? env.HOME ?? homedir());
  const codexHome = opts.home ? join(home, '.codex') : resolve(env.CODEX_HOME || join(home, '.codex'));
  return { harness: HARNESSES[id as HarnessId], target: { scope, home, dir: resolve(opts.dir ?? process.cwd()), codexHome } };
}

function configHome(opts: TargetOptions, env: NodeJS.ProcessEnv, home: string): string {
  return opts.home ? join(home, '.config') : resolve(env.XDG_CONFIG_HOME || join(home, '.config'));
}

function describe(change: Change): string {
  const note = change.note ? ` (${change.note})` : '';
  return `  ${change.kind.padEnd(9)} ${change.path}${note}`;
}

export class UsageError extends Error {}

export async function install(opts: TargetOptions & { force?: boolean; prompt?: boolean }, io: Io = defaultIo()): Promise<void> {
  const { harness, target } = resolveTarget(opts, io.env);
  const server = ceewireServer();
  const version = packVersion();
  const { skills, problems } = findSkills(packSkillsDir());
  for (const p of problems) throw new Error(`pack skill problem: ${p.path}: ${p.problem}`);

  io.log(`Installing Capinaut Harness Pack ${version} for ${harness.label} (${target.scope} scope)`);
  const skillsDir = harness.skillsDir(target);
  const copied = copySkills(skills, skillsDir, { source: `capinaut@${version}`, pack: true, version, force: opts.force });
  io.log(`Skills → ${skillsDir}`);
  for (const name of copied.installed) io.log(`  installed ${name}`);
  for (const s of copied.skipped) io.log(`  skipped   ${s.name}: ${s.reason}`);

  io.log('Data Provider connection:');
  io.log(describe(harness.writeServer(target, server)));

  const key = await ensureKey({
    envVar: server.bearerEnvVar,
    env: io.env,
    configHome: configHome(opts, io.env, target.home),
    forbiddenDirs: target.scope === 'project' ? [target.dir] : [],
    prompt: opts.prompt === false ? undefined : io.prompt,
  });
  for (const m of [...key.messages, ...harness.notes(target, server)]) io.log(`  - ${m}`);
  io.log('Next: create a research folder with  npx capinaut init <folder>  and start the harness there.');
}

export async function uninstall(opts: TargetOptions & { all?: boolean }, io: Io = defaultIo()): Promise<void> {
  const { harness, target } = resolveTarget(opts, io.env);
  const server = ceewireServer();
  const skillsDir = harness.skillsDir(target);
  io.log(`Uninstalling Capinaut Harness Pack from ${harness.label} (${target.scope} scope)`);
  const removed = removeSkills(skillsDir, { all: opts.all });
  io.log(removed.length ? `  removed skills: ${removed.join(', ')}` : `  no capinaut skills in ${skillsDir}`);
  io.log(describe(harness.removeServer(target, server)));
  io.log(`  - The key (if you saved one) stays in ${join(configHome(opts, io.env, target.home), 'capinaut', 'env')}; delete it yourself if you no longer need it.`);
}

/** Turns "owner/repo", URLs and folders into a local folder. Returns a cleanup function. */
function fetchSource(source: string): { dir: string; label: string; cleanup: () => void } {
  if (existsSync(source) && statSync(source).isDirectory()) {
    return { dir: resolve(source), label: resolve(source), cleanup: () => {} };
  }
  let [url, ref] = source.split('#');
  if (/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(url)) url = `https://github.com/${url}.git`;
  if (!/^(https?:\/\/|git@|ssh:\/\/|file:\/\/)/.test(url)) {
    throw new UsageError(`"${source}" is neither a folder nor a git URL (https://…, git@…, file://…, or owner/repo)`);
  }
  const dir = mkdtempSync(join(tmpdir(), 'capinaut-skills-'));
  const args = ['clone', '--depth', '1', ...(ref ? ['--branch', ref] : []), '--', url, dir];
  const res = spawnSync('git', args, { stdio: ['ignore', 'ignore', 'pipe'], encoding: 'utf8' });
  if (res.status !== 0) {
    rmSync(dir, { recursive: true, force: true });
    throw new Error(`git clone ${url} failed: ${res.error?.message ?? res.stderr.trim()}`);
  }
  return { dir, label: ref ? `${url}#${ref}` : url, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

export async function addSkills(
  source: string,
  opts: TargetOptions & { only?: string; force?: boolean; path?: string },
  io: Io = defaultIo(),
): Promise<void> {
  const { harness, target } = resolveTarget(opts, io.env);
  const fetched = fetchSource(source);
  try {
    const root = opts.path ? join(fetched.dir, opts.path) : fetched.dir;
    let { skills, problems } = findSkills(root);
    if (opts.only) {
      const wanted = new Set(opts.only.split(',').map((s) => s.trim()));
      skills = skills.filter((s) => wanted.has(s.name));
      for (const name of wanted) if (!skills.some((s) => s.name === name)) io.log(`  not found: ${name}`);
    }
    for (const p of problems) io.log(`  ignored   ${p.path}: ${p.problem}`);
    if (!skills.length) throw new Error(`no SKILL.md skills found in ${fetched.label}`);
    const skillsDir = harness.skillsDir(target);
    io.log(`Adding ${skills.length} skill(s) from ${fetched.label} to ${harness.label} (${skillsDir})`);
    io.log('  Skills are instructions your agent will follow: read them before using them.');
    const res = copySkills(skills, skillsDir, { source: fetched.label, pack: false, force: opts.force });
    for (const name of res.installed) io.log(`  installed ${name}: ${skills.find((s) => s.name === name)!.description.slice(0, 90)}`);
    for (const s of res.skipped) io.log(`  skipped   ${s.name}: ${s.reason}`);
  } finally {
    fetched.cleanup();
  }
}

export async function main(argv: string[], io: Io = defaultIo()): Promise<number> {
  try {
    const { values, positionals } = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        harness: { type: 'string' },
        scope: { type: 'string' },
        dir: { type: 'string' },
        home: { type: 'string' },
        force: { type: 'boolean' },
        all: { type: 'boolean' },
        only: { type: 'string' },
        path: { type: 'string' },
        'no-prompt': { type: 'boolean' },
        version: { type: 'boolean', short: 'v' },
        help: { type: 'boolean', short: 'h' },
      },
    });
    const [command, arg] = positionals;
    if (values.version) {
      io.log(packVersion());
      return 0;
    }
    if (values.help || !command) {
      io.log(HELP);
      return command || values.help ? 0 : 1;
    }
    switch (command) {
      case 'install':
        await install({ ...values, prompt: !values['no-prompt'] }, io);
        return 0;
      case 'uninstall':
        await uninstall(values, io);
        return 0;
      case 'add-skills':
        if (!arg) throw new UsageError('add-skills needs a git URL, owner/repo or folder');
        await addSkills(arg, values, io);
        return 0;
      case 'init': {
        if (!arg) throw new UsageError('init needs a folder');
        const res = initResearchFolder(resolve(arg), { force: values.force });
        io.log(`Research folder ${resolve(arg)} (format capinaut-research-folder/0)`);
        for (const f of res.written) io.log(`  wrote  ${f}`);
        for (const f of res.merged) io.log(`  merged ${f} (added the capinaut permission rules to yours)`);
        if (res.kept.length) io.log(`  kept ${res.kept.length} existing file(s) unchanged (use --force to overwrite)`);
        io.log('Start your harness in this folder (Claude Code anchors the permission rules to it), then try  /deep-dive <TICKER>.');
        return 0;
      }
      case 'check': {
        const findings = checkPath(resolve(arg ?? '.'));
        const errors = findings.filter((f) => f.level === 'error').length;
        if (findings.length) io.log(formatFindings(findings));
        io.log(`${errors} error(s), ${findings.length - errors} warning(s)`);
        return errors ? 1 : 0;
      }
      default:
        throw new UsageError(`unknown command "${command}"`);
    }
  } catch (err) {
    const e = err as Error;
    io.log(`capinaut: ${e.message}`);
    if (err instanceof UsageError || (e as NodeJS.ErrnoException).code === 'ERR_PARSE_ARGS_UNKNOWN_OPTION') io.log('Run  capinaut --help  for usage.');
    return err instanceof UsageError ? 2 : 1;
  }
}
