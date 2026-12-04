import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { addSkills, install, main, uninstall } from '../src/cli.ts';
import { parseConnection, providerConnections } from '../src/content.ts';
import { SHIPPED_REFS, tomlBegin } from '../src/harnesses.ts';
import { MANIFEST_FILE } from '../src/skills.ts';
import { FULL_ENV, IDENTITY, SECRET, captureIo, filesContaining, readTree, tempDir } from './helpers.ts';

const PACK_SKILLS = ['comps', 'decision', 'deep-dive', 'memo', 'monitor', 'thesis'];
const URL = 'https://mcp.ceewire.com/mcp';
const repo = resolve(import.meta.dirname, '..', '..');
const PLUGIN_MCP = JSON.parse(readFileSync(join(repo, 'plugins', 'capinaut', '.mcp.json'), 'utf8')).mcpServers;
const SEC_TOML =
  '[mcp_servers.sec]\n' +
  'command = "uvx"\n' +
  'args = ["--from", "git+https://github.com/capinaut/provider-sec@v0.1.0", "capinaut-sec", "serve", "--stdio"]\n' +
  'env_vars = ["CAPINAUT_SEC_IDENTITY"]\n' +
  'startup_timeout_sec = 60\n';
const CEEWIRE_TOML = '[mcp_servers.ceewire]\nurl = "https://mcp.ceewire.com/mcp"\nbearer_token_env_var = "CEEWIRE_API_KEY"\n';

function skillNames(dir: string): string[] {
  return Object.keys(readTree(dir))
    .filter((p) => p.endsWith('/SKILL.md'))
    .map((p) => p.split('/')[0])
    .sort();
}

/** No value of a variable may appear in any file under dir. */
function assertNoValues(dir: string): void {
  assert.deepEqual(filesContaining(dir, SECRET), [], 'the key leaked into a file');
  assert.deepEqual(filesContaining(dir, IDENTITY), [], 'the identity leaked into a file');
}

/** A PATH holding only an executable `uvx` stub (or none). */
function fakePath(t: { after: (fn: () => void) => void }, withUvx: boolean, withGit = withUvx): string {
  const bin = join(tempDir(t, 'capinaut-path-'), 'bin');
  mkdirSync(bin);
  for (const [name, wanted] of [['uvx', withUvx], ['git', withGit]] as const) {
    if (!wanted) continue;
    writeFileSync(join(bin, name), '#!/bin/sh\nexit 0\n');
    chmodSync(join(bin, name), 0o755);
  }
  return bin;
}

test('the shipped .mcp.json parses into a remote ceewire and a local sec connection', () => {
  assert.deepEqual(providerConnections(), [
    { kind: 'remote', name: 'ceewire', url: URL, bearerEnvVar: 'CEEWIRE_API_KEY' },
    {
      kind: 'local',
      name: 'sec',
      command: 'uvx',
      args: ['--from', 'git+https://github.com/capinaut/provider-sec@v0.1.0', 'capinaut-sec', 'serve', '--stdio'],
      envVars: ['CAPINAUT_SEC_IDENTITY'],
    },
  ]);
  assert.throws(() => parseConnection('x', { type: 'stdio', command: 'uvx', env: { CAPINAUT_SEC_IDENTITY: 'Jane x@example.com' } }), /never a value/);
  assert.throws(() => parseConnection('x', { type: 'stdio', command: 'uvx', env: { CAPINAUT_SEC_IDENTITY: 42 } }), /env.CAPINAUT_SEC_IDENTITY must be/);
  assert.throws(() => parseConnection('x', { type: 'http', url: URL, headers: { Authorization: 'Bearer sk-123' } }), /Bearer/);
});

test('claude, user scope: skills in ~/.claude/skills, both servers in ~/.claude.json, existing config kept', async (t) => {
  const home = tempDir(t);
  writeFileSync(join(home, '.claude.json'), JSON.stringify({ numStartups: 3, mcpServers: { mine: { type: 'stdio', command: 'echo' } } }));
  await install({ harness: 'claude', home }, captureIo(FULL_ENV));

  assert.deepEqual(skillNames(join(home, '.claude', 'skills')), PACK_SKILLS);
  const config = JSON.parse(readFileSync(join(home, '.claude.json'), 'utf8'));
  assert.equal(config.numStartups, 3);
  assert.deepEqual(config.mcpServers.mine, { type: 'stdio', command: 'echo' });
  assert.deepEqual(config.mcpServers.ceewire, { type: 'http', url: URL, headers: { Authorization: 'Bearer ${CEEWIRE_API_KEY}' } });
  // The same entries as the plugin's .mcp.json: one source of truth.
  assert.deepEqual(config.mcpServers.ceewire, PLUGIN_MCP.ceewire);
  assert.deepEqual(config.mcpServers.sec, PLUGIN_MCP.sec);
  assert.deepEqual(config.mcpServers.sec.env, { CAPINAUT_SEC_IDENTITY: '${CAPINAUT_SEC_IDENTITY}' });
  assertNoValues(home);
});

test('claude, project scope: .claude/skills and both servers in .mcp.json', async (t) => {
  const dir = tempDir(t);
  await install({ harness: 'claude', dir }, captureIo(FULL_ENV));
  assert.deepEqual(skillNames(join(dir, '.claude', 'skills')), PACK_SKILLS);
  const mcp = JSON.parse(readFileSync(join(dir, '.mcp.json'), 'utf8'));
  assert.deepEqual(Object.keys(mcp.mcpServers), ['ceewire', 'sec']);
  assert.equal(mcp.mcpServers.ceewire.headers.Authorization, 'Bearer ${CEEWIRE_API_KEY}');
  assert.equal(mcp.mcpServers.sec.type, 'stdio');
  assertNoValues(dir);
});

test('codex, user scope: ~/.agents/skills and one managed block per server in $CODEX_HOME/config.toml', async (t) => {
  const home = tempDir(t);
  const codexHome = join(home, 'custom-codex-home');
  mkdirSync(codexHome);
  const original = 'model = "gpt-5"\n\n[mcp_servers.other]\nurl = "https://example.com/mcp"\n';
  writeFileSync(join(codexHome, 'config.toml'), original);
  const env = { HOME: home, CODEX_HOME: codexHome, ...FULL_ENV };

  await install({ harness: 'codex' }, captureIo(env));

  assert.deepEqual(skillNames(join(home, '.agents', 'skills')), PACK_SKILLS);
  const toml = readFileSync(join(codexHome, 'config.toml'), 'utf8');
  assert.ok(toml.startsWith(original), 'existing config is kept verbatim');
  assert.ok(toml.includes(`${tomlBegin('ceewire')}\n${CEEWIRE_TOML}`), toml);
  assert.ok(toml.includes(`${tomlBegin('sec')}\n${SEC_TOML}`), toml);
  assert.doesNotMatch(toml, /^env\s*=|\[mcp_servers\.sec\.env\]/m, 'never an env table with values');
  assert.equal(toml.split(tomlBegin('sec')).length - 1, 1);
  assertNoValues(home);

  await uninstall({ harness: 'codex' }, captureIo(env));
  assert.equal(readFileSync(join(codexHome, 'config.toml'), 'utf8'), original, 'uninstall restores the original config');
  assert.ok(!existsSync(join(home, '.agents', 'skills', 'deep-dive')));
});

test('codex, project scope: .agents/skills and both servers in .codex/config.toml', async (t) => {
  const dir = tempDir(t);
  await install({ harness: 'codex', dir }, captureIo(FULL_ENV));
  assert.deepEqual(skillNames(join(dir, '.agents', 'skills')), PACK_SKILLS);
  const toml = readFileSync(join(dir, '.codex', 'config.toml'), 'utf8');
  assert.match(toml, /bearer_token_env_var = "CEEWIRE_API_KEY"/);
  assert.match(toml, /env_vars = \["CAPINAUT_SEC_IDENTITY"\]/);
  assertNoValues(dir);
});

for (const harness of ['claude', 'codex'] as const) {
  test(`${harness}: re-install is idempotent and uninstall removes both servers, leaving nothing behind`, async (t) => {
    const dir = tempDir(t);
    writeFileSync(join(dir, 'README.md'), 'my project\n');
    await install({ harness, dir }, captureIo(FULL_ENV));
    const first = readTree(dir);
    const config = Object.entries(first).find(([p]) => p === '.mcp.json' || p === '.codex/config.toml')![1];
    assert.match(config, /ceewire/);
    assert.match(config, /capinaut-sec/);
    await install({ harness, dir }, captureIo(FULL_ENV));
    assert.deepEqual(readTree(dir), first, 'second install changes nothing');

    await uninstall({ harness, dir }, captureIo());
    const left = readTree(dir);
    assert.deepEqual(Object.keys(left), ['README.md'], `only the user's file is left, got ${Object.keys(left).join(', ')}`);
  });

  test(`${harness}: --providers picks connections for install and uninstall`, async (t) => {
    const dir = tempDir(t);
    const configPath = join(dir, harness === 'claude' ? '.mcp.json' : '.codex/config.toml');
    const servers = () => {
      if (!existsSync(configPath)) return [];
      const text = readFileSync(configPath, 'utf8');
      if (harness === 'claude') return Object.keys(JSON.parse(text).mcpServers).sort();
      return [...text.matchAll(/^\[mcp_servers\.([a-z]+)\]$/gm)].map((m) => m[1]).sort();
    };
    const io = captureIo(FULL_ENV);
    const run = (...args: string[]) => main([...args, '--harness', harness, '--dir', dir, '--no-prompt'], io);

    assert.equal(await run('install', '--providers', 'sec'), 0);
    assert.deepEqual(servers(), ['sec']);
    assert.ok(!io.lines.some((l) => /CEEWIRE_API_KEY/.test(l)), 'no key prompt or hint for a provider that was not chosen');
    assert.equal(await run('install', '--providers', 'ceewire'), 0);
    assert.deepEqual(servers(), ['ceewire', 'sec'], 'installing one provider keeps the other');
    assert.equal(await run('uninstall', '--providers', 'sec'), 0);
    assert.deepEqual(servers(), ['ceewire']);
    assert.deepEqual(skillNames(join(dir, harness === 'claude' ? '.claude/skills' : '.agents/skills')), PACK_SKILLS, 'uninstall --providers keeps the skills');
    assert.equal(await run('install', '--providers', 'ceewire, sec'), 0);
    assert.deepEqual(servers(), ['ceewire', 'sec']);
    assert.equal(await run('uninstall'), 0);
    assert.deepEqual(servers(), []);

    assert.equal(await run('install', '--providers', 'edgar'), 2);
    assert.ok(io.lines.some((l) => /unknown provider "edgar" \(choose from ceewire, sec\)/.test(l)));
  });

  test(`${harness}: warns when uvx is not on PATH, and only for the local connection`, async (t) => {
    const dir = tempDir(t);
    const missing = captureIo({ ...FULL_ENV, PATH: fakePath(t, false) });
    await install({ harness, dir }, missing);
    assert.ok(missing.lines.some((l) => /"uvx" is not on your PATH.*sec connection/.test(l)), missing.lines.join('\n'));

    const noGit = captureIo({ ...FULL_ENV, PATH: fakePath(t, true, false) });
    await install({ harness, dir }, noGit);
    assert.ok(noGit.lines.some((l) => /"git" is not on your PATH.*sec server/.test(l)), noGit.lines.join('\n'));

    const present = captureIo({ ...FULL_ENV, PATH: `"${fakePath(t, true)}"` }); // quoted, as Windows allows
    await install({ harness, dir }, present);
    assert.ok(!present.lines.some((l) => /not on your PATH/.test(l)), present.lines.join('\n'));

    const ceewireOnly = captureIo({ ...FULL_ENV, PATH: fakePath(t, false) });
    await install({ harness, dir: tempDir(t), providers: 'ceewire' }, ceewireOnly);
    assert.ok(!ceewireOnly.lines.some((l) => /not on your PATH/.test(l)));
  });
}

test('identity not set and no prompt: install says how to set it and writes no value', async (t) => {
  const dir = tempDir(t);
  const io = captureIo({ CEEWIRE_API_KEY: SECRET });
  await install({ harness: 'codex', dir, prompt: false }, io);
  assert.ok(io.lines.some((l) => /CAPINAUT_SEC_IDENTITY \(SEC identity.*\) is not set\. .*export CAPINAUT_SEC_IDENTITY=/.test(l)), io.lines.join('\n'));
  assert.ok(!io.lines.some((l) => /CEEWIRE_API_KEY.*not set/.test(l)));
  assertNoValues(dir);
});

test('codex: refuses to write when config.toml already defines a server outside the block; --providers works around it', async (t) => {
  const dir = tempDir(t);
  mkdirSync(join(dir, '.codex'));
  writeFileSync(join(dir, '.codex', 'config.toml'), '[mcp_servers.ceewire]\nurl = "https://elsewhere/mcp"\n');
  await assert.rejects(install({ harness: 'codex', dir }, captureIo()), /already defines \[mcp_servers\.ceewire\]/);
  for (const literal of ["[mcp_servers.'ceewire']\nurl = 'x'\n", "[mcp_servers]\n'ceewire' = { url = 'x' }\n"]) {
    writeFileSync(join(dir, '.codex', 'config.toml'), literal);
    await assert.rejects(install({ harness: 'codex', dir }, captureIo()), /already defines \[mcp_servers\.ceewire\]/, literal);
  }

  const theirs = '[mcp_servers.sec]\ncommand = "capinaut-sec"\n';
  writeFileSync(join(dir, '.codex', 'config.toml'), theirs);
  await assert.rejects(install({ harness: 'codex', dir }, captureIo()), /already defines \[mcp_servers\.sec\].*env_vars = \["CAPINAUT_SEC_IDENTITY"\]/);
  assert.equal(readFileSync(join(dir, '.codex', 'config.toml'), 'utf8'), theirs, 'a refused install writes nothing');
  assert.ok(!existsSync(join(dir, '.agents')), 'not even the skills');
  await install({ harness: 'codex', dir, providers: 'ceewire' }, captureIo());
  assert.match(readFileSync(join(dir, '.codex', 'config.toml'), 'utf8'), /^\[mcp_servers\.sec\]\ncommand = "capinaut-sec"\n\n# >>> capinaut ceewire/);
});

test('claude: install refuses to replace a "sec" entry that points elsewhere, unless --force', async (t) => {
  const dir = tempDir(t);
  const mine = { type: 'stdio', command: 'npx', args: ['-y', 'some-sec-mcp'], env: { SEC_UA: 'x' } };
  writeFileSync(join(dir, '.mcp.json'), JSON.stringify({ mcpServers: { sec: mine } }));
  await assert.rejects(install({ harness: 'claude', dir }, captureIo(FULL_ENV)), /already has a "sec" server that isn't the pack's.*--providers.*--force/);
  assert.deepEqual(JSON.parse(readFileSync(join(dir, '.mcp.json'), 'utf8')).mcpServers, { sec: mine }, 'a refused install writes nothing');
  assert.ok(!existsSync(join(dir, '.claude')), 'not even the skills');

  await install({ harness: 'claude', dir, providers: 'ceewire' }, captureIo(FULL_ENV));
  assert.deepEqual(JSON.parse(readFileSync(join(dir, '.mcp.json'), 'utf8')).mcpServers.sec, mine);
  await install({ harness: 'claude', dir, force: true }, captureIo(FULL_ENV));
  assert.equal(JSON.parse(readFileSync(join(dir, '.mcp.json'), 'utf8')).mcpServers.sec.command, 'uvx');
});

test('codex: a block written by the pre-0.1 installer is upgraded in place and removed by uninstall', async (t) => {
  const dir = tempDir(t);
  const path = join(dir, '.codex', 'config.toml');
  mkdirSync(join(dir, '.codex'));
  const legacy = '# >>> capinaut: managed by `capinaut install`; edits inside this block are overwritten >>>\n' + CEEWIRE_TOML + '# <<< capinaut <<<\n';
  writeFileSync(path, 'model = "x"\n\n' + legacy);
  await install({ harness: 'codex', dir }, captureIo(FULL_ENV));
  const toml = readFileSync(path, 'utf8');
  assert.ok(!toml.includes('# >>> capinaut: managed'), toml);
  assert.equal(toml.match(/\[mcp_servers\.ceewire\]/g)?.length, 1, toml);
  assert.match(toml, /^model = "x"\n\n# >>> capinaut ceewire/);

  writeFileSync(path, 'model = "x"\n\n' + legacy);
  await uninstall({ harness: 'codex', dir }, captureIo());
  assert.equal(readFileSync(path, 'utf8'), 'model = "x"\n');
});

test('codex: re-running install on a CRLF config.toml changes nothing', async (t) => {
  const dir = tempDir(t);
  const path = join(dir, '.codex', 'config.toml');
  await install({ harness: 'codex', dir }, captureIo(FULL_ENV));
  const crlf = readFileSync(path, 'utf8').replaceAll('\n', '\r\n');
  writeFileSync(path, crlf);
  await install({ harness: 'codex', dir }, captureIo(FULL_ENV));
  assert.equal(readFileSync(path, 'utf8'), crlf, 'byte for byte');
  await uninstall({ harness: 'codex', dir }, captureIo());
  assert.ok(!existsSync(path));
  writeFileSync(path, 'model = "x"\r\n');
  await install({ harness: 'codex', dir }, captureIo(FULL_ENV));
  assert.ok(!/(?<!\r)\n/.test(readFileSync(path, 'utf8')), 'every line ending stays CRLF');
  await uninstall({ harness: 'codex', dir }, captureIo());
  assert.equal(readFileSync(path, 'utf8'), 'model = "x"\r\n');
});

test("claude: an entry from an earlier pinned tag is the pack's own: install updates it, uninstall removes it", async (t) => {
  const dir = tempDir(t);
  const path = join(dir, '.mcp.json');
  const older = structuredClone(PLUGIN_MCP.sec);
  older.args = older.args.map((a: string) => a.replace('@v0.1.0', '')); // the unpinned command an earlier pack wrote
  writeFileSync(path, JSON.stringify({ mcpServers: { sec: older } }));
  await install({ harness: 'claude', dir, providers: 'sec' }, captureIo(FULL_ENV));
  assert.deepEqual(JSON.parse(readFileSync(path, 'utf8')).mcpServers.sec.args, PLUGIN_MCP.sec.args);
  writeFileSync(path, JSON.stringify({ mcpServers: { sec: older } }));
  await uninstall({ harness: 'claude', dir, providers: 'sec' }, captureIo());
  assert.ok(!existsSync(path) || !JSON.parse(readFileSync(path, 'utf8')).mcpServers?.sec);
});

test('codex: uninstall leaves the rest of config.toml exactly as written', async (t) => {
  const dir = tempDir(t);
  const path = join(dir, '.codex', 'config.toml');
  mkdirSync(join(dir, '.codex'));
  const mine = 'developer_instructions = """\nline1\n\n\n\nline2\n"""\n';
  writeFileSync(path, mine);
  await install({ harness: 'codex', dir }, captureIo(FULL_ENV));
  await uninstall({ harness: 'codex', dir, providers: 'sec' }, captureIo());
  await uninstall({ harness: 'codex', dir, providers: 'ceewire' }, captureIo());
  assert.equal(readFileSync(path, 'utf8'), mine);
});

test('every provider ref the pack ships is in SHIPPED_REFS', () => {
  for (const conn of providerConnections()) {
    if (conn.kind !== 'local') continue;
    for (const arg of conn.args.filter((a) => a.startsWith('git+'))) {
      const ref = /@([^/@]+)$/.exec(arg)?.[1] ?? '';
      assert.ok(SHIPPED_REFS.includes(ref), `${arg}: add "${ref}" to SHIPPED_REFS`);
    }
  }
});

test('an identity already in the environment that is malformed gets a warning', async (t) => {
  const io = captureIo({ CEEWIRE_API_KEY: SECRET, CAPINAUT_SEC_IDENTITY: 'jane' });
  await install({ harness: 'codex', dir: tempDir(t), prompt: false }, io);
  assert.ok(io.lines.some((l) => /Warning: CAPINAUT_SEC_IDENTITY is set in this shell, but "jane" does not look like/.test(l)), io.lines.join('\n'));
});

test('codex: a deleted end marker cannot join two blocks and hide a user server', async (t) => {
  const dir = tempDir(t);
  const path = join(dir, '.codex', 'config.toml');
  await install({ harness: 'codex', dir, providers: 'sec' }, captureIo(FULL_ENV));
  await install({ harness: 'codex', dir, providers: 'ceewire' }, captureIo(FULL_ENV));
  writeFileSync(path, readFileSync(path, 'utf8').replace('# <<< capinaut sec <<<\n', ''));
  await assert.rejects(install({ harness: 'codex', dir, providers: 'sec' }, captureIo(FULL_ENV)), /already defines \[mcp_servers\.sec\]/);
});

test("claude: a provider ref the pack never shipped is the user's own pin", async (t) => {
  const dir = tempDir(t);
  const path = join(dir, '.mcp.json');
  const theirs = structuredClone(PLUGIN_MCP.sec);
  theirs.args = theirs.args.map((a: string) => a.replace('@v0.1.0', '@main'));
  writeFileSync(path, JSON.stringify({ mcpServers: { sec: theirs } }));
  await assert.rejects(install({ harness: 'claude', dir, providers: 'sec' }, captureIo(FULL_ENV)), /isn't the pack's/);
  await uninstall({ harness: 'claude', dir, providers: 'sec' }, captureIo());
  assert.deepEqual(JSON.parse(readFileSync(path, 'utf8')).mcpServers.sec, theirs);
});

test('codex: a top-level inline mcp_servers table counts as taken', async (t) => {
  const dir = tempDir(t);
  mkdirSync(join(dir, '.codex'));
  writeFileSync(join(dir, '.codex', 'config.toml'), 'mcp_servers = { other = { command = "x" } }\n');
  await assert.rejects(install({ harness: 'codex', dir }, captureIo(FULL_ENV)), /already defines/);
});

test('claude: a foreign entry with non-array args gets the clean conflict message', async (t) => {
  const dir = tempDir(t);
  writeFileSync(join(dir, '.mcp.json'), JSON.stringify({ mcpServers: { sec: { command: 'x', args: '--stdio' } } }));
  await assert.rejects(install({ harness: 'claude', dir }, captureIo(FULL_ENV)), /already has a "sec" server that isn't the pack's \(x\)/);
});

test('codex: dotted keys with spaces count as defining the server', async (t) => {
  const dir = tempDir(t);
  mkdirSync(join(dir, '.codex'));
  for (const toml of ['mcp_servers . sec . command = "my-sec"\n', '[mcp_servers]\n"sec" . command = "my-sec"\n']) {
    writeFileSync(join(dir, '.codex', 'config.toml'), toml);
    await assert.rejects(install({ harness: 'codex', dir }, captureIo(FULL_ENV)), /already defines \[mcp_servers\.sec\]/, toml);
  }
});

test('uninstall mentions the env file only when it exists', async (t) => {
  const home = tempDir(t);
  const none = captureIo();
  await uninstall({ harness: 'claude', home }, none);
  assert.ok(!none.lines.some((l) => /Values you saved/.test(l)));
  await install({ harness: 'claude', home, providers: 'ceewire' }, captureIo({}, async () => SECRET));
  const some = captureIo();
  await uninstall({ harness: 'claude', home }, some);
  assert.ok(some.lines.some((l) => /Values you saved/.test(l)));
});

test('env file: an existing loose file and folder are tightened, and the value is written via a 0600 file', async (t) => {
  const home = tempDir(t);
  const folder = join(home, '.config', 'capinaut');
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, 'env'), '# old\n');
  chmodSync(folder, 0o755);
  chmodSync(join(folder, 'env'), 0o644);
  await install({ harness: 'claude', home, providers: 'ceewire' }, captureIo({}, async () => SECRET));
  assert.equal(statSync(folder).mode & 0o777, 0o700);
  assert.equal(statSync(join(folder, 'env')).mode & 0o777, 0o600);
  assert.match(readFileSync(join(folder, 'env'), 'utf8'), /# old/);
});

test('claude: uninstall leaves a "sec" entry that points elsewhere', async (t) => {
  const dir = tempDir(t);
  const mine = { type: 'stdio', command: 'capinaut-sec', args: ['serve', '--stdio'] };
  writeFileSync(join(dir, '.mcp.json'), JSON.stringify({ mcpServers: { sec: mine } }));
  await uninstall({ harness: 'claude', dir }, captureIo());
  assert.deepEqual(JSON.parse(readFileSync(join(dir, '.mcp.json'), 'utf8')).mcpServers.sec, mine);
});

test('skills the user already has are not overwritten without --force', async (t) => {
  const dir = tempDir(t);
  const own = join(dir, '.claude', 'skills', 'memo');
  mkdirSync(own, { recursive: true });
  writeFileSync(join(own, 'SKILL.md'), '---\nname: memo\ndescription: my own memo skill\n---\nmine\n');

  const io = captureIo();
  await install({ harness: 'claude', dir }, io);
  assert.match(readFileSync(join(own, 'SKILL.md'), 'utf8'), /my own memo skill/);
  assert.ok(io.lines.some((l) => /skipped\s+memo/.test(l)));

  await uninstall({ harness: 'claude', dir }, captureIo());
  assert.ok(existsSync(join(own, 'SKILL.md')), "uninstall never removes a skill capinaut didn't install");

  await install({ harness: 'claude', dir, force: true }, captureIo());
  assert.match(readFileSync(join(own, 'SKILL.md'), 'utf8'), /name: memo\ndescription: Export an investment memo/);
});

/** Answers the key prompt with the key and the identity prompt with the identity; records whether each was hidden. */
function answering(asked: { question: string; hidden?: boolean }[]) {
  return async (question: string, opts?: { hidden?: boolean }) => {
    asked.push({ question, hidden: opts?.hidden });
    return question.includes('CAPINAUT_SEC_IDENTITY') ? IDENTITY : SECRET;
  };
}

test('no plaintext values: a typed key and identity go only to the private env file outside the project', async (t) => {
  const root = tempDir(t);
  const home = join(root, 'home');
  const project = join(root, 'project');
  mkdirSync(project);
  const asked: { question: string; hidden?: boolean }[] = [];
  const io = captureIo({}, answering(asked));
  await install({ harness: 'codex', scope: 'user', home }, io);
  await install({ harness: 'claude', dir: project, home }, io);

  assert.equal(asked.length, 2, 'asked once per variable; the second install finds them saved');
  assert.equal(asked.find((a) => a.question.includes('CEEWIRE_API_KEY'))!.hidden, true, 'the key is read without echo');
  assert.equal(asked.find((a) => a.question.includes('CAPINAUT_SEC_IDENTITY'))!.hidden, false);

  const envFile = join(home, '.config', 'capinaut', 'env');
  assert.equal(statSync(envFile).mode & 0o777, 0o600);
  const saved = readFileSync(envFile, 'utf8');
  assert.match(saved, new RegExp(`^export CEEWIRE_API_KEY='${SECRET}'$`, 'm'));
  assert.match(saved, new RegExp(`^export CAPINAUT_SEC_IDENTITY='${IDENTITY}'$`, 'm'));
  assert.deepEqual(filesContaining(root, SECRET), ['home/.config/capinaut/env']);
  assert.deepEqual(filesContaining(root, IDENTITY), ['home/.config/capinaut/env']);
  assertNoValues(project);
  assert.ok(io.lines.some((l) => /CAPINAUT_SEC_IDENTITY is stored in/.test(l)));
});

test('env file: saving one variable keeps the other, and an invalid identity is refused', async (t) => {
  const home = tempDir(t);
  const envFile = join(home, '.config', 'capinaut', 'env');
  await install({ harness: 'claude', home, providers: 'ceewire' }, captureIo({}, async () => SECRET));
  await install({ harness: 'claude', home, providers: 'sec' }, captureIo({}, async () => IDENTITY));
  const lines = readFileSync(envFile, 'utf8').trim().split('\n');
  assert.deepEqual(lines.slice(1), [`export CEEWIRE_API_KEY='${SECRET}'`, `export CAPINAUT_SEC_IDENTITY='${IDENTITY}'`]);
  assert.match(lines[0], /^# Capinaut Data Provider settings/);

  const other = tempDir(t);
  const io = captureIo({}, async () => 'just-a-name');
  await install({ harness: 'claude', home: other, providers: 'sec' }, io);
  assert.ok(io.lines.some((l) => /Did not save CAPINAUT_SEC_IDENTITY: "just-a-name" does not look like/.test(l)), io.lines.join('\n'));
  assert.ok(!existsSync(join(other, '.config', 'capinaut', 'env')));
});

test('env file: identities with apostrophes, $ and backticks round-trip through sh', async (t) => {
  const home = tempDir(t);
  const identity = "Pat O'Connor $HOME `id` pat@example.com";
  await install({ harness: 'claude', home, providers: 'sec' }, captureIo({}, async () => identity));
  const envFile = join(home, '.config', 'capinaut', 'env');
  const out = spawnSync('sh', ['-c', `. "${envFile}" && printf %s "$CAPINAUT_SEC_IDENTITY"`], { encoding: 'utf8' });
  assert.equal(out.stdout, identity);

  const io = captureIo({}, async () => 'José Núñez jose@example.com');
  await install({ harness: 'claude', home: tempDir(t), providers: 'sec' }, io);
  assert.ok(io.lines.some((l) => /must be plain ASCII/.test(l)), io.lines.join('\n'));
});

test('no plaintext key: refuses to store a typed value inside the project folder', async (t) => {
  const project = tempDir(t);
  // A "home" inside the project would put the env file in the project.
  const asked: { question: string }[] = [];
  const io = captureIo({}, answering(asked));
  await install({ harness: 'claude', dir: project, home: project }, io);
  assert.equal(asked.length, 0, 'never asks for a value it would refuse to keep');
  assert.ok(io.lines.some((l) => /CEEWIRE_API_KEY is not set, and its env file .* would be inside/.test(l)), io.lines.join('\n'));
  assertNoValues(project);
});

test('add-skills: copies skills from a folder next to ours; uninstall keeps them unless --all', async (t) => {
  const root = tempDir(t);
  const source = join(root, 'financial-services');
  for (const [name, desc] of [
    ['dcf-model', 'Build a DCF model'],
    ['earnings-review', 'Review an earnings release'],
  ]) {
    mkdirSync(join(source, 'plugins', 'x', 'skills', name, 'references'), { recursive: true });
    writeFileSync(join(source, 'plugins', 'x', 'skills', name, 'SKILL.md'), `---\nname: ${name}\ndescription: ${desc}\n---\nbody\n`);
    writeFileSync(join(source, 'plugins', 'x', 'skills', name, 'references', 'notes.md'), 'ref\n');
  }
  mkdirSync(join(source, 'broken'));
  writeFileSync(join(source, 'broken', 'SKILL.md'), 'no front matter\n');
  const home = join(root, 'home');

  await install({ harness: 'codex', home }, captureIo());
  const io = captureIo();
  await addSkills(source, { harness: 'codex', home }, io);
  const skillsDir = join(home, '.agents', 'skills');
  assert.deepEqual(skillNames(skillsDir), [...PACK_SKILLS, 'dcf-model', 'earnings-review'].sort());
  assert.ok(existsSync(join(skillsDir, 'dcf-model', 'references', 'notes.md')), 'skill resources are copied');
  assert.ok(io.lines.some((l) => /ignored .*broken/.test(l)));
  const manifest = JSON.parse(readFileSync(join(skillsDir, MANIFEST_FILE), 'utf8'));
  assert.equal(manifest.skills['dcf-model'].pack, false);

  await uninstall({ harness: 'codex', home }, captureIo());
  assert.deepEqual(skillNames(skillsDir), ['dcf-model', 'earnings-review']);
  await uninstall({ harness: 'codex', home, all: true }, captureIo());
  assert.deepEqual(skillNames(skillsDir), []);
});

test('add-skills: clones a git URL, with --only', async (t) => {
  const root = tempDir(t);
  const repoDir = join(root, 'repo');
  mkdirSync(join(repoDir, 'skills', 'a'), { recursive: true });
  mkdirSync(join(repoDir, 'skills', 'b'), { recursive: true });
  writeFileSync(join(repoDir, 'skills', 'a', 'SKILL.md'), '---\nname: skill-a\ndescription: A\n---\n');
  writeFileSync(join(repoDir, 'skills', 'b', 'SKILL.md'), '---\nname: skill-b\ndescription: B\n---\n');
  const git = (...args: string[]) => {
    const r = spawnSync('git', ['-C', repoDir, '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
  };
  git('init', '-q');
  git('add', '.');
  git('commit', '-q', '-m', 'skills');

  const dir = join(root, 'project');
  await addSkills(`file://${repoDir}`, { harness: 'claude', dir, only: 'skill-b' }, captureIo());
  assert.deepEqual(skillNames(join(dir, '.claude', 'skills')), ['skill-b']);
});

test('cli: usage errors exit 2; planned harnesses are reported as not implemented', async () => {
  const io = captureIo();
  assert.equal(await main(['install'], io), 2);
  assert.equal(await main(['install', '--harness', 'antigravity'], io), 2);
  assert.ok(io.lines.some((l) => /planned but not implemented/.test(l)));
  assert.equal(await main(['--version'], io), 0);
});
