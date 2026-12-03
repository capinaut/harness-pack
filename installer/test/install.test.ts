import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { addSkills, install, main, uninstall } from '../src/cli.ts';
import { TOML_BEGIN } from '../src/harnesses.ts';
import { MANIFEST_FILE } from '../src/skills.ts';
import { SECRET, captureIo, filesContaining, readTree, tempDir } from './helpers.ts';

const PACK_SKILLS = ['comps', 'decision', 'deep-dive', 'memo', 'monitor', 'thesis'];
const URL = 'https://mcp.ceewire.com/mcp';

function skillNames(dir: string): string[] {
  return Object.keys(readTree(dir))
    .filter((p) => p.endsWith('/SKILL.md'))
    .map((p) => p.split('/')[0])
    .sort();
}

test('claude, user scope: skills in ~/.claude/skills, server in ~/.claude.json, existing config kept', async (t) => {
  const home = tempDir(t);
  writeFileSync(join(home, '.claude.json'), JSON.stringify({ numStartups: 3, mcpServers: { mine: { type: 'stdio', command: 'echo' } } }));
  await install({ harness: 'claude', home }, captureIo({ CEEWIRE_API_KEY: SECRET }));

  assert.deepEqual(skillNames(join(home, '.claude', 'skills')), PACK_SKILLS);
  const config = JSON.parse(readFileSync(join(home, '.claude.json'), 'utf8'));
  assert.equal(config.numStartups, 3);
  assert.deepEqual(config.mcpServers.mine, { type: 'stdio', command: 'echo' });
  assert.deepEqual(config.mcpServers.ceewire, { type: 'http', url: URL, headers: { Authorization: 'Bearer ${CEEWIRE_API_KEY}' } });
  assert.deepEqual(filesContaining(home, SECRET), []);
});

test('claude, project scope: .claude/skills and .mcp.json in the project', async (t) => {
  const dir = tempDir(t);
  await install({ harness: 'claude', dir }, captureIo({ CEEWIRE_API_KEY: SECRET }));
  assert.deepEqual(skillNames(join(dir, '.claude', 'skills')), PACK_SKILLS);
  const mcp = JSON.parse(readFileSync(join(dir, '.mcp.json'), 'utf8'));
  assert.equal(mcp.mcpServers.ceewire.type, 'http');
  assert.equal(mcp.mcpServers.ceewire.headers.Authorization, 'Bearer ${CEEWIRE_API_KEY}');
  assert.deepEqual(filesContaining(dir, SECRET), []);
});

test('codex, user scope: ~/.agents/skills and a managed block in $CODEX_HOME/config.toml', async (t) => {
  const home = tempDir(t);
  const codexHome = join(home, 'custom-codex-home');
  mkdirSync(codexHome);
  const original = 'model = "gpt-5"\n\n[mcp_servers.other]\nurl = "https://example.com/mcp"\n';
  writeFileSync(join(codexHome, 'config.toml'), original);
  const env = { HOME: home, CODEX_HOME: codexHome, CEEWIRE_API_KEY: SECRET };

  await install({ harness: 'codex' }, captureIo(env));

  assert.deepEqual(skillNames(join(home, '.agents', 'skills')), PACK_SKILLS);
  const toml = readFileSync(join(codexHome, 'config.toml'), 'utf8');
  assert.ok(toml.startsWith(original), 'existing config is kept verbatim');
  assert.match(toml, /\[mcp_servers\.ceewire\]\nurl = "https:\/\/mcp\.ceewire\.com\/mcp"\nbearer_token_env_var = "CEEWIRE_API_KEY"\n/);
  assert.equal(toml.split(TOML_BEGIN).length - 1, 1);
  assert.deepEqual(filesContaining(home, SECRET), []);

  await uninstall({ harness: 'codex' }, captureIo(env));
  assert.equal(readFileSync(join(codexHome, 'config.toml'), 'utf8'), original, 'uninstall restores the original config');
  assert.ok(!existsSync(join(home, '.agents', 'skills', 'deep-dive')));
});

test('codex, project scope: .agents/skills and .codex/config.toml in the project', async (t) => {
  const dir = tempDir(t);
  await install({ harness: 'codex', dir }, captureIo({ CEEWIRE_API_KEY: SECRET }));
  assert.deepEqual(skillNames(join(dir, '.agents', 'skills')), PACK_SKILLS);
  assert.match(readFileSync(join(dir, '.codex', 'config.toml'), 'utf8'), /bearer_token_env_var = "CEEWIRE_API_KEY"/);
  assert.deepEqual(filesContaining(dir, SECRET), []);
});

for (const harness of ['claude', 'codex'] as const) {
  test(`${harness}: re-install is idempotent and uninstall leaves nothing behind`, async (t) => {
    const dir = tempDir(t);
    writeFileSync(join(dir, 'README.md'), 'my project\n');
    await install({ harness, dir }, captureIo());
    const first = readTree(dir);
    await install({ harness, dir }, captureIo());
    assert.deepEqual(readTree(dir), first, 'second install changes nothing');

    await uninstall({ harness, dir }, captureIo());
    const left = readTree(dir);
    assert.deepEqual(Object.keys(left), ['README.md'], `only the user's file is left, got ${Object.keys(left).join(', ')}`);
  });
}

test('codex: refuses to write when config.toml already defines the server outside the block', async (t) => {
  const dir = tempDir(t);
  mkdirSync(join(dir, '.codex'));
  writeFileSync(join(dir, '.codex', 'config.toml'), '[mcp_servers.ceewire]\nurl = "https://elsewhere/mcp"\n');
  await assert.rejects(install({ harness: 'codex', dir }, captureIo()), /already defines \[mcp_servers\.ceewire\]/);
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

test('no plaintext key: a pasted key goes only to the private env file outside the project', async (t) => {
  const root = tempDir(t);
  const home = join(root, 'home');
  const project = join(root, 'project');
  mkdirSync(project);
  const io = captureIo({}, async () => SECRET);
  await install({ harness: 'codex', scope: 'user', home }, io);
  await install({ harness: 'claude', dir: project, home }, io);

  const envFile = join(home, '.config', 'capinaut', 'env');
  assert.equal(statSync(envFile).mode & 0o777, 0o600);
  assert.match(readFileSync(envFile, 'utf8'), new RegExp(`export CEEWIRE_API_KEY='${SECRET}'`));
  assert.deepEqual(filesContaining(root, SECRET), ['home/.config/capinaut/env']);
  assert.deepEqual(filesContaining(project, SECRET), []);
});

test('no plaintext key: refuses to store a pasted key inside the project folder', async (t) => {
  const project = tempDir(t);
  // A "home" inside the project would put the env file in the project.
  await assert.rejects(
    install({ harness: 'claude', dir: project, home: project }, captureIo({}, async () => SECRET)),
    /Refusing to store the key inside/,
  );
  assert.deepEqual(filesContaining(project, SECRET), []);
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
  const repo = join(root, 'repo');
  mkdirSync(join(repo, 'skills', 'a'), { recursive: true });
  mkdirSync(join(repo, 'skills', 'b'), { recursive: true });
  writeFileSync(join(repo, 'skills', 'a', 'SKILL.md'), '---\nname: skill-a\ndescription: A\n---\n');
  writeFileSync(join(repo, 'skills', 'b', 'SKILL.md'), '---\nname: skill-b\ndescription: B\n---\n');
  const git = (...args: string[]) => {
    const r = spawnSync('git', ['-C', repo, '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
  };
  git('init', '-q');
  git('add', '.');
  git('commit', '-q', '-m', 'skills');

  const dir = join(root, 'project');
  await addSkills(`file://${repo}`, { harness: 'claude', dir, only: 'skill-b' }, captureIo());
  assert.deepEqual(skillNames(join(dir, '.claude', 'skills')), ['skill-b']);
});

test('cli: usage errors exit 2; planned harnesses are reported as not implemented', async () => {
  const io = captureIo();
  assert.equal(await main(['install'], io), 2);
  assert.equal(await main(['install', '--harness', 'antigravity'], io), 2);
  assert.ok(io.lines.some((l) => /planned but not implemented/.test(l)));
  assert.equal(await main(['--version'], io), 0);
});
