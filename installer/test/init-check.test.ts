import assert from 'node:assert/strict';
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { checkPath, validateSourceBlock } from '../src/check.ts';
import { contentRoot } from '../src/content.ts';
import { initResearchFolder } from '../src/research-folder.ts';
import { readTree, tempDir } from './helpers.ts';

const repo = resolve(import.meta.dirname, '..', '..');

test('init creates a research folder per FORMAT.md', (t) => {
  const dir = join(tempDir(t), 'research');
  initResearchFolder(dir);
  const files = Object.keys(readTree(dir));
  for (const f of ['capinaut.yaml', 'AGENTS.md', 'CLAUDE.md', 'FORMAT.md', '.claude/settings.json', 'methods/banks-research-v1.md', 'mandates/banks-long-term-quality-value.md', 'notes/README.md', 'dossiers/README.md']) {
    assert.ok(files.includes(f), `missing ${f}`);
  }
  assert.equal(readFileSync(join(dir, 'CLAUDE.md'), 'utf8'), '@AGENTS.md\n');
  assert.match(readFileSync(join(dir, 'capinaut.yaml'), 'utf8'), /^format: capinaut-research-folder\/0$/m);
  // Every playbook a Method lists exists.
  for (const m of files.filter((f) => /^methods\/[^/]+\.md$/.test(f))) {
    for (const p of readFileSync(join(dir, m), 'utf8').matchAll(/^ {2}- (playbooks\/\S+\.md)$/gm)) {
      assert.ok(files.includes(`methods/${p[1]}`), `${m} lists missing ${p[1]}`);
    }
  }
  assert.deepEqual(checkPath(dir), []);
});

test('init: every Claude Code path rule is anchored, and the analyst-only paths are denied', (t) => {
  const dir = tempDir(t);
  initResearchFolder(dir);
  const { permissions } = JSON.parse(readFileSync(join(dir, '.claude', 'settings.json'), 'utf8'));
  for (const rule of [...permissions.allow, ...permissions.deny]) {
    const m = /^(Read|Write|Edit)\((.*)\)$/.exec(rule);
    if (m) assert.ok(m[2].startsWith('/') && !m[2].startsWith('//'), `unanchored rule ${rule}`);
  }
  for (const rule of [
    'Write(/dossiers/*/thesis*.md)',
    'Edit(/dossiers/*/thesis*.md)',
    'Write(/dossiers/*/decisions/**)',
    'Write(/dossiers/*/drafts/**)',
    'Edit(/dossiers/*/drafts/**)',
    'Write(/methods/**)',
    'Write(/notes/**)',
    'Read(/dossiers/*/field-notes/private/**)',
  ]) {
    assert.ok(permissions.deny.includes(rule), `missing deny ${rule}`);
  }
  for (const rule of ['Write(/dossiers/*/notes/**)', 'Write(/dossiers/*/proposals/**)', 'Write(/dossiers/*/calcs/**)', 'mcp__ceewire', 'mcp__plugin_capinaut_ceewire', 'mcp__sec', 'mcp__plugin_capinaut_sec']) {
    assert.ok(permissions.allow.includes(rule), `missing allow ${rule}`);
  }
});

test('init keeps existing files and merges existing permission rules', (t) => {
  const dir = tempDir(t);
  initResearchFolder(dir);
  writeFileSync(join(dir, 'AGENTS.md'), 'my edited instructions\n');
  writeFileSync(join(dir, '.claude', 'settings.json'), JSON.stringify({ model: 'opus', permissions: { allow: ['Bash(git status)'] } }));
  const res = initResearchFolder(dir);
  assert.equal(readFileSync(join(dir, 'AGENTS.md'), 'utf8'), 'my edited instructions\n');
  assert.ok(res.kept.includes('AGENTS.md'));
  const settings = JSON.parse(readFileSync(join(dir, '.claude', 'settings.json'), 'utf8'));
  assert.equal(settings.model, 'opus');
  assert.equal(settings.permissions.allow[0], 'Bash(git status)');
  assert.ok(settings.permissions.deny.includes('Write(/dossiers/*/thesis*.md)'));
});

test('check: the example research folder conforms', () => {
  assert.deepEqual(checkPath(join(repo, 'examples', 'research')), []);
});

test('check: every complete footnote example in FORMAT.md and AGENTS.md is valid', () => {
  let checked = 0;
  for (const file of ['FORMAT.md', 'instructions/AGENTS.md']) {
    for (const line of readFileSync(join(contentRoot(), file), 'utf8').split('\n')) {
      const m = /^\[\^[A-Za-z0-9_-]+\]: (.*)$/.exec(line);
      if (!m || /[…<]/.test(m[1])) continue; // templates with placeholders
      const { problems } = validateSourceBlock(m[1]);
      assert.deepEqual(problems, [], `${file}: ${line}`);
      checked++;
    }
  }
  assert.ok(checked >= 5, `only ${checked} examples checked`);
});

test('check: source block grammar', () => {
  const ok = (body: string) => assert.deepEqual(validateSourceBlock(body).problems, [], body);
  const bad = (body: string, re: RegExp) => {
    const { problems } = validateSourceBlock(body);
    assert.ok(problems.some((p) => re.test(p)), `${body} → ${JSON.stringify(problems)}`);
  };
  ok('provider=ceewire; doc=d1; page=3; as_of=2026-11-30T08:00:00Z; redistribution=restricted; origin=as_filed');
  ok('provider=ceewire; dataset=fx; title="EUR; TRY \\"ref\\""; as_of=2026-11-30; redistribution=allowed; origin=computed; method=ecb; inputs=`[{"dataset":"ecb"}]`; x_note=ok');
  ok('provider=web; url=https://example.com/a; as_of=2026-12-02; redistribution=unknown; origin=translated; method=human; from_lang=ro; to_lang=en');
  ok('note=notes/a.md; title=A; updated=2026-06-05; origin=as_filed');
  ok('analyst=analyst; title="size given in chat"; as_of=2026-11-25');
  ok('calc=calcs/2026-11-21-x.md#c14a');
  bad('provider=ceewire; page=3; as_of=x; redistribution=allowed; origin=as_filed', /needs one of doc, url, dataset/);
  bad('provider=ceewire; doc=d; origin=as_filed; as_of=x; redistribution=allowed', /out of order/);
  bad('provider=ceewire; doc=d; as_of=x; redistribution=allowed; origin=extracted', /missing "method"/);
  bad('provider=ceewire; doc=d; as_of=x; redistribution=allowed; origin=computed; method=m', /missing "inputs"/);
  bad('provider=web; title=t; as_of=x; redistribution=unknown; origin=as_filed', /required for provider=web/);
  bad('provider=ceewire; doc=d; as_of=x; redistribution=maybe; origin=guessed', /origin must be/);
  bad('provider=ceewire; doc=d; colour=red; as_of=x; redistribution=allowed; origin=as_filed', /unknown key "colour"/);
  bad('provider=ceewire; doc="unclosed', /unclosed quote/);
  bad('ceewire · as filed · MICB Annual Report', /expected/);
  bad('calc=calcs/x.md', /calc must look like/);
});

test('check: accepts drafts, and a watch Decision without a signed Thesis', (t) => {
  const dir = tempDir(t);
  cpSync(join(repo, 'examples', 'research'), dir, { recursive: true });
  const dossier = join(dir, 'dossiers', 'EXB');
  const write = (path: string, frontMatter: string[]) => {
    mkdirSync(dirname(join(dossier, path)), { recursive: true });
    writeFileSync(join(dossier, path), ['---', ...frontMatter, '---', '', 'Text.', ''].join('\n'));
  };
  write('drafts/thesis-quality-value.md', ['kind: thesis-draft', 'company: EXB', 'mandate: mandates/quality-value.md', 'status: draft']);
  write('drafts/decision-2026-11-26-add.md', ['kind: decision-draft', 'company: EXB', 'action: add', 'status: draft']);
  const signed = ['company: EXB', 'thesis: proposals/2026-11-21-thesis-proposal.md', 'status: signed', 'signed_by: analyst', 'signed_at: 2026-11-26T10:00:00Z'];
  write('decisions/2026-11-26-watch.md', ['kind: decision', 'action: watch', ...signed]);
  assert.deepEqual(checkPath(dir), []);

  write('decisions/2026-11-26-buy.md', ['kind: decision', 'action: buy', ...signed]);
  write('drafts/thesis-other.md', ['kind: thesis', 'company: EXB']);
  const messages = checkPath(dir).map((f) => `${f.file}: ${f.message}`);
  assert.ok(messages.some((m) => /2026-11-26-buy\.md: decision: missing "thesis_version"/.test(m)), messages.join('\n'));
  assert.ok(messages.some((m) => /thesis-other\.md: kind "thesis" doesn't belong in drafts\//.test(m)), messages.join('\n'));
});

test('check: catches broken citations and calc trails in a Dossier', (t) => {
  const dir = tempDir(t);
  cpSync(join(repo, 'examples', 'research'), dir, { recursive: true });
  const note = join(dir, 'dossiers', 'EXB', 'notes', '2026-11-21-capital-leverage-solvency.md');
  let text = readFileSync(note, 'utf8');
  text = text.replace('16.2%[^s5]', '16.2%[^s99] [cite-3]').replace('#c7;', '#c77;');
  writeFileSync(note, text);
  const calc = join(dir, 'dossiers', 'EXB', 'calcs', '2026-11-21-capital-leverage-solvency.md');
  writeFileSync(calc, readFileSync(calc, 'utf8').replace('| i1 - i3 - i4 |', '| i1 - i3 - q4 |').replace('| [^s4] |', '| see filing |'));
  const thesis = join(dir, 'dossiers', 'EXB', 'thesis.md');
  writeFileSync(thesis, readFileSync(thesis, 'utf8').replace('status: signed', 'status: proposed'));

  const messages = checkPath(dir).map((f) => `${f.file}: ${f.message}`);
  const expect = [
    /notes\/.*marker \[\^s99\] has no definition/,
    /notes\/.*bare \[cite-N\]/,
    /notes\/.*has no row "c77"/,
    /calcs\/.*formula uses "q4"/,
    /calcs\/.*input i8: source must be/,
    /thesis\.md: thesis: status must be signed/,
  ];
  for (const re of expect) assert.ok(messages.some((m) => re.test(m)), `expected ${re} in\n${messages.join('\n')}`);
});
