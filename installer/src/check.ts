// `capinaut check`: validates files against FORMAT.md (research folder format
// v0, citation syntax v0). It checks structure, not truth: that every marker
// has a well-formed source block, that calc references resolve, and that the
// structured fields are present. Whether a document id exists is the
// workspace's job (it resolves citations against the provider).

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, join, relative, sep } from 'node:path';
import { inlineList, readFrontMatter } from './frontmatter.ts';

export interface Finding {
  file: string;
  line: number;
  level: 'error' | 'warning';
  message: string;
}

// --- Footnote definitions -----------------------------------------------------

export type Field = [key: string, value: string];

export function parseFields(body: string): { fields: Field[]; error?: string } {
  const fields: Field[] = [];
  let i = 0;
  const n = body.length;
  const skipSpaces = () => {
    while (i < n && body[i] === ' ') i++;
  };
  skipSpaces();
  while (i < n) {
    const keyMatch = /^[a-z][a-z0-9_]*/.exec(body.slice(i));
    if (!keyMatch) return { fields, error: `expected a key at "${body.slice(i, i + 20)}"` };
    const key = keyMatch[0];
    i += key.length;
    if (body[i] !== '=') return { fields, error: `expected "=" after key "${key}"` };
    i++;
    let value = '';
    if (body[i] === '"') {
      i++;
      let closed = false;
      while (i < n) {
        const ch = body[i];
        if (ch === '\\' && (body[i + 1] === '"' || body[i + 1] === '\\')) {
          value += body[i + 1];
          i += 2;
        } else if (ch === '"') {
          i++;
          closed = true;
          break;
        } else {
          value += ch;
          i++;
        }
      }
      if (!closed) return { fields, error: `unclosed quote in "${key}"` };
    } else if (body[i] === '`') {
      const end = body.indexOf('`', i + 1);
      if (end < 0) return { fields, error: `unclosed backtick in "${key}"` };
      value = body.slice(i + 1, end);
      i = end + 1;
    } else {
      const end = body.indexOf(';', i);
      const raw = end < 0 ? body.slice(i) : body.slice(i, end);
      if (/["`]/.test(raw)) return { fields, error: `unquoted value of "${key}" contains a quote or backtick` };
      value = raw.trim();
      i += raw.length;
      if (!value) return { fields, error: `empty value for "${key}"` };
    }
    fields.push([key, value]);
    skipSpaces();
    if (i >= n) break;
    if (body[i] !== ';') return { fields, error: `expected ";" after the value of "${key}"` };
    i++;
    skipSpaces();
  }
  return { fields };
}

const LOCATOR = ['page', 'page_end', 'section', 'table', 'row', 'column', 'cell', 'char_start', 'char_end', 'chunk_id'];
const ORDER: Record<string, string[]> = {
  provider: ['provider', 'doc', 'url', 'dataset', 'title', 'issuer', ...LOCATOR, 'filed', 'period', 'period_end', 'concept', 'as_of', 'licence', 'redistribution', 'origin', 'method', 'inputs', 'from_lang', 'to_lang', 'tool'],
  note: ['note', 'title', 'section', 'updated', 'origin'],
  analyst: ['analyst', 'title', 'as_of'],
  calc: ['calc', 'title'],
};
const ORIGINS = ['as_filed', 'extracted', 'computed', 'translated'];
const REDISTRIBUTION = ['allowed', 'restricted', 'not_licensed', 'unknown'];

export interface SourceBlock {
  kind: 'provider' | 'note' | 'analyst' | 'calc';
  fields: Map<string, string>;
}

/** Validates one footnote body. Returns the block and a list of problems. */
export function validateSourceBlock(body: string): { block?: SourceBlock; problems: string[] } {
  const { fields, error } = parseFields(body);
  if (error) return { problems: [error] };
  if (fields.length === 0) return { problems: ['empty source block'] };
  const kind = fields[0][0] as SourceBlock['kind'];
  const order = ORDER[kind];
  if (!order) return { problems: [`first key must be provider, note, analyst or calc (got "${fields[0][0]}")`] };
  const problems: string[] = [];
  const map = new Map<string, string>();
  let last = -1;
  let inExtensions = false;
  for (const [key, value] of fields) {
    if (map.has(key)) problems.push(`key "${key}" repeats`);
    map.set(key, value);
    if (key.startsWith('x_')) {
      inExtensions = true;
      continue;
    }
    const pos = order.indexOf(key);
    if (pos < 0) {
      problems.push(`unknown key "${key}" for a ${kind} source (extensions start with x_)`);
      continue;
    }
    if (inExtensions) problems.push(`key "${key}" after an x_ extension key`);
    if (pos < last) problems.push(`key "${key}" is out of order (expected order: ${order.join(', ')})`);
    last = Math.max(last, pos);
  }
  const need = (key: string, why = '') => {
    if (!map.get(key)) problems.push(`missing "${key}"${why}`);
  };
  if (kind === 'provider') {
    if (!map.has('doc') && !map.has('url') && !map.has('dataset')) problems.push('needs one of doc, url, dataset');
    if (map.get('provider') === 'web') need('url', ' (required for provider=web)');
    need('as_of');
    need('redistribution');
    need('origin');
    const origin = map.get('origin');
    if (origin && !ORIGINS.includes(origin)) problems.push(`origin must be one of ${ORIGINS.join(', ')}`);
    const red = map.get('redistribution');
    if (red && !REDISTRIBUTION.includes(red)) problems.push(`redistribution must be one of ${REDISTRIBUTION.join(', ')}`);
    if (origin === 'extracted' || origin === 'computed' || origin === 'translated') need('method', ` (required for origin=${origin})`);
    if (origin === 'computed') need('inputs', ' (required for origin=computed)');
    if (origin === 'translated') {
      need('from_lang', ' (required for origin=translated)');
      need('to_lang', ' (required for origin=translated)');
    }
  } else if (kind === 'note') {
    need('origin');
    const origin = map.get('origin');
    if (origin && !ORIGINS.includes(origin)) problems.push(`origin must be one of ${ORIGINS.join(', ')}`);
  } else if (kind === 'analyst') {
    need('as_of');
  } else if (kind === 'calc') {
    if (!/^calcs\/[^#\s]+\.md#[ic]\d+[a-z]?$/.test(map.get('calc') ?? '')) problems.push('calc must look like calcs/<file>.md#c3 (or #i3)');
  }
  return { block: { kind, fields: map }, problems };
}

// --- Markdown scanning ----------------------------------------------------------

interface Definition {
  label: string;
  body: string;
  line: number;
}

const LABEL = '[A-Za-z0-9][A-Za-z0-9_-]*';

/** Removes fenced code blocks and inline code, keeping line numbers. */
function maskCode(lines: string[]): string[] {
  let fence: string | null = null;
  return lines.map((line) => {
    const m = /^\s*(```+|~~~+)/.exec(line);
    if (fence) {
      if (m && m[1][0] === fence[0] && m[1].length >= fence.length) fence = null;
      return '';
    }
    if (m) {
      fence = m[1];
      return '';
    }
    return line.replace(/`[^`]*`/g, (s) => ' '.repeat(s.length));
  });
}

export function scanFootnotes(text: string): { definitions: Definition[]; markers: { label: string; line: number }[]; bare: number[] } {
  const lines = maskCode(text.split(/\r?\n/));
  const raw = text.split(/\r?\n/);
  const definitions: Definition[] = [];
  const markers: { label: string; line: number }[] = [];
  const bare: number[] = [];
  const defRe = new RegExp(`^\\[\\^(${LABEL})\\]:\\s?(.*)$`);
  for (let i = 0; i < lines.length; i++) {
    const def = defRe.exec(lines[i]);
    if (def) {
      let body = raw[i].replace(/^\[\^[^\]]+\]:\s?/, '');
      while (i + 1 < lines.length && /^ {4}\S/.test(raw[i + 1])) {
        body += ' ' + raw[i + 1].trim();
        i++;
      }
      definitions.push({ label: def[1], body: body.trim(), line: i + 1 });
      continue;
    }
    for (const m of lines[i].matchAll(new RegExp(`\\[\\^(${LABEL})\\]`, 'g'))) markers.push({ label: m[1], line: i + 1 });
    if (/\[cite-\d+\]/.test(lines[i])) bare.push(i + 1);
  }
  return { definitions, markers, bare };
}

// --- Calc files -------------------------------------------------------------------

interface CalcRow {
  id: string;
  line: number;
  cells: string[];
  table: 'inputs' | 'calculations';
}

export function readCalcRows(text: string): CalcRow[] {
  const rows: CalcRow[] = [];
  let table: CalcRow['table'] | null = null;
  text.split(/\r?\n/).forEach((line, i) => {
    const heading = /^##\s+(.*)$/.exec(line);
    if (heading) {
      const h = heading[1].trim().toLowerCase();
      table = h.startsWith('inputs') ? 'inputs' : h.startsWith('calculations') ? 'calculations' : null;
      return;
    }
    if (!table || !line.startsWith('|')) return;
    const cells = line.split('|').slice(1, -1).map((c) => c.trim());
    if (!cells.length || cells[0] === 'id' || /^:?-+:?$/.test(cells[0])) return;
    rows.push({ id: cells[0], line: i + 1, cells, table });
  });
  return rows;
}

const FUNCTIONS = new Set(['min', 'max', 'abs', 'avg', 'sum', 'sqrt', 'ln', 'exp']);

export function formulaProblems(formula: string, known: Set<string>): string[] {
  const problems: string[] = [];
  const tokens = formula.match(/\s*(\d+(?:\.\d+)?|[A-Za-z_][A-Za-z0-9_]*|[-+*/^(),]|\S)/g) ?? [];
  for (const t of tokens.map((x) => x.trim())) {
    if (/^\d/.test(t) || /^[-+*/^(),]$/.test(t)) continue;
    if (/^[A-Za-z_]/.test(t)) {
      if (FUNCTIONS.has(t)) continue;
      if (/^[ic]\d+[a-z]?$/.test(t)) {
        if (!known.has(t)) problems.push(`formula refers to unknown id "${t}"`);
        continue;
      }
      problems.push(`formula uses "${t}" (only ids, numbers, + - * / ^ ( ) and ${[...FUNCTIONS].join(' ')})`);
      continue;
    }
    problems.push(`formula has an unexpected character "${t}"`);
  }
  return problems;
}

// --- Front matter per kind --------------------------------------------------------

const REQUIRED: Record<string, string[]> = {
  dossier: ['id', 'name'],
  note: ['company', 'research_cutoff', 'status'],
  calcs: ['company', 'note'],
  thesis: ['company', 'mandate', 'status', 'version', 'verdict', 'valuation', 'pillars', 'catalysts', 'kill_criteria', 'based_on', 'signed_by', 'signed_at'],
  'thesis-proposal': ['company', 'mandate', 'status', 'verdict', 'valuation', 'pillars', 'catalysts', 'kill_criteria', 'based_on'],
  'update-proposal': ['company', 'status', 'against', 'event', 'affects', 'changes'],
  'decision-proposal': ['company', 'action', 'thesis', 'thesis_version', 'status'],
  decision: ['company', 'action', 'thesis', 'thesis_version', 'status', 'signed_by', 'signed_at'],
  'thesis-draft': ['company', 'mandate', 'status'],
  'decision-draft': ['company', 'status'],
  'field-note': ['company', 'date', 'type'],
  'events-log': ['company', 'positions'],
  memo: ['company', 'thesis_version', 'exported_at'],
  method: ['name', 'playbooks'],
  playbook: ['name'],
  mandate: ['name'],
};
const VERDICTS = ['strong-buy', 'buy', 'accumulate', 'hold', 'trim', 'sell', 'avoid'];
const ACTIONS = ['buy', 'add', 'hold', 'trim', 'sell', 'watch'];
const STATUS: Record<string, string[]> = {
  thesis: ['signed'],
  'thesis-proposal': ['proposed', 'accepted', 'dismissed'],
  'update-proposal': ['proposed', 'accepted', 'dismissed'],
  'decision-proposal': ['proposed', 'accepted', 'dismissed'],
  decision: ['signed'],
  'thesis-draft': ['draft'],
  'decision-draft': ['draft'],
  note: ['draft', 'reviewed'],
};
/** Folder (inside a Dossier) → kinds allowed there. */
const FOLDER_KINDS: Record<string, string[]> = {
  notes: ['note'],
  calcs: ['calcs'],
  proposals: ['thesis-proposal', 'update-proposal', 'decision-proposal'],
  decisions: ['decision'],
  'field-notes': ['field-note'],
  memos: ['memo'],
  history: ['thesis'],
  drafts: ['thesis-draft', 'decision-draft'],
};

// --- Checking ---------------------------------------------------------------------

function dossierRoot(file: string): string | null {
  const parts = file.split(sep);
  const idx = parts.lastIndexOf('dossiers');
  if (idx < 0 || idx + 1 >= parts.length - 1) return null;
  return parts.slice(0, idx + 2).join(sep);
}

export function checkFile(file: string, root: string): Finding[] {
  const findings: Finding[] = [];
  const rel = relative(root, file) || basename(file);
  const add = (line: number, level: Finding['level'], message: string) => findings.push({ file: rel, line, level, message });
  const text = readFileSync(file, 'utf8');
  const fm = readFrontMatter(text);
  const dossier = dossierRoot(file);
  const inDossier = dossier !== null;
  const folder = inDossier ? relative(dossier!, dirname(file)).split(sep)[0] : '';
  const name = basename(file);

  // Front matter
  const kind = fm?.keys.get('kind');
  const expectFrontMatter = inDossier && name !== 'README.md' && !(folder === 'model');
  if (!fm && expectFrontMatter && text.startsWith('---')) add(1, 'error', 'front matter has no closing ---');
  else if (!fm && expectFrontMatter) add(1, 'error', 'missing YAML front matter with "kind"');
  if (fm && kind) {
    // A `watch` Decision may be logged before any Thesis is signed (FORMAT §3.5).
    const optional = fm.keys.get('action') === 'watch' ? ['thesis_version'] : [];
    for (const key of REQUIRED[kind] ?? []) if (!fm.keys.has(key) && !optional.includes(key)) add(1, 'error', `${kind}: missing "${key}"`);
    const status = fm.keys.get('status');
    if (STATUS[kind] && status && !STATUS[kind].includes(status)) add(1, 'error', `${kind}: status must be ${STATUS[kind].join(' | ')} (got "${status}")`);
    if ((kind === 'thesis' || kind === 'thesis-proposal') && fm.keys.get('verdict') && !VERDICTS.includes(fm.keys.get('verdict')!)) {
      add(1, 'error', `verdict must be one of ${VERDICTS.join(', ')}`);
    }
    if ((kind === 'decision' || kind === 'decision-proposal') && fm.keys.get('action') && !ACTIONS.includes(fm.keys.get('action')!)) {
      add(1, 'error', `action must be one of ${ACTIONS.join(', ')}`);
    }
    if (inDossier) {
      const allowed = FOLDER_KINDS[folder];
      if (allowed && !allowed.includes(kind)) add(1, 'error', `kind "${kind}" doesn't belong in ${folder}/ (expected ${allowed.join(' or ')})`);
      if (name === 'thesis.md' && kind !== 'thesis') add(1, 'error', 'thesis.md must have kind: thesis');
      if (name === 'dossier.md' && kind !== 'dossier') add(1, 'error', 'dossier.md must have kind: dossier');
      if (name === 'events.md' && kind !== 'events-log') add(1, 'error', 'events.md must have kind: events-log');
    }
  } else if (fm && expectFrontMatter) {
    add(1, 'error', 'front matter has no "kind"');
  }
  if (inDossier && ['notes', 'calcs', 'proposals', 'decisions', 'field-notes', 'memos'].includes(folder) && dirname(file) === join(dossier!, folder)) {
    if (!/^\d{4}-\d{2}-\d{2}-[a-z0-9]+(-[a-z0-9]+)*\.md$/.test(name)) add(1, 'warning', 'file name should be <YYYY-MM-DD>-<slug>.md');
  }

  // Footnotes
  const { definitions, markers, bare } = scanFootnotes(text);
  for (const line of bare) add(line, 'error', 'bare [cite-N] token: turn it into a footnote with a full source block');
  const defined = new Map<string, Definition>();
  for (const def of definitions) {
    if (defined.has(def.label)) add(def.line, 'error', `footnote [^${def.label}] is defined twice`);
    defined.set(def.label, def);
    const { block, problems } = validateSourceBlock(def.body);
    for (const p of problems) add(def.line, 'error', `[^${def.label}]: ${p}`);
    if (block?.kind === 'calc' && problems.length === 0) {
      const [path, id] = block.fields.get('calc')!.split('#');
      const base = dossier ?? dirname(dirname(file));
      const target = join(base, path);
      if (!existsSync(target)) add(def.line, 'error', `[^${def.label}]: ${path} does not exist`);
      else if (!readCalcRows(readFileSync(target, 'utf8')).some((r) => r.id === id)) add(def.line, 'error', `[^${def.label}]: ${path} has no row "${id}"`);
    }
  }
  const used = new Set<string>();
  for (const m of markers) {
    used.add(m.label);
    if (!defined.has(m.label)) add(m.line, 'error', `marker [^${m.label}] has no definition`);
  }
  if (fm) {
    const fmText = text.split(/\r?\n/).slice(0, fm.bodyLine - 1).join('\n');
    const refs = [
      ...[...fmText.matchAll(/\bcites:\s*(\[[^\]]*\])/g)].flatMap((m) => inlineList(m[1])),
      ...[...fmText.matchAll(/\bcite:\s*([A-Za-z0-9][A-Za-z0-9_-]*)/g)].map((m) => m[1]),
    ];
    for (const label of refs) {
      used.add(label);
      if (!defined.has(label)) add(1, 'error', `front matter cites "${label}" but [^${label}] is not defined`);
    }
  }
  for (const def of definitions) if (!used.has(def.label)) add(def.line, 'warning', `footnote [^${def.label}] is never used`);

  // Calc file tables
  if (kind === 'calcs') {
    const rows = readCalcRows(text);
    if (!rows.some((r) => r.table === 'inputs')) add(1, 'warning', 'calc file has no "## Inputs" table');
    if (!rows.some((r) => r.table === 'calculations')) add(1, 'warning', 'calc file has no "## Calculations" table');
    const ids = new Set<string>();
    for (const row of rows) {
      const want = row.table === 'inputs' ? /^i\d+[a-z]?$/ : /^c\d+[a-z]?$/;
      if (!want.test(row.id)) add(row.line, 'error', `${row.table} id "${row.id}" should look like ${row.table === 'inputs' ? 'i1' : 'c1'}`);
      if (ids.has(row.id)) add(row.line, 'error', `id "${row.id}" appears twice`);
      ids.add(row.id);
    }
    for (const row of rows) {
      if (row.table === 'inputs') {
        const source = row.cells[5] ?? '';
        if (!/^(\[\^[A-Za-z0-9][A-Za-z0-9_-]*\]\s*)+$/.test(source) && !/^assumption:\s*\S/.test(source)) {
          add(row.line, 'error', `input ${row.id}: source must be footnote markers or "assumption: <reason>"`);
        }
      } else {
        for (const p of formulaProblems(row.cells[2] ?? '', ids)) add(row.line, 'error', `${row.id}: ${p}`);
      }
    }
  }
  return findings;
}

function listMarkdown(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listMarkdown(path));
    else if (entry.name.endsWith('.md')) out.push(path);
  }
  return out.sort();
}

/** Checks a research folder, a Dossier folder, or one file. */
export function checkPath(target: string): Finding[] {
  if (!existsSync(target)) return [{ file: target, line: 0, level: 'error', message: 'does not exist' }];
  if (statSync(target).isFile()) return checkFile(target, dirname(target));
  const findings: Finding[] = [];
  const isResearchFolder = existsSync(join(target, 'capinaut.yaml'));
  if (isResearchFolder) {
    const yaml = readFileSync(join(target, 'capinaut.yaml'), 'utf8');
    if (!/^format:\s*capinaut-research-folder\/0\s*$/m.test(yaml)) {
      findings.push({ file: 'capinaut.yaml', line: 1, level: 'error', message: 'format must be capinaut-research-folder/0' });
    }
  }
  const scope = isResearchFolder && existsSync(join(target, 'dossiers')) ? join(target, 'dossiers') : target;
  for (const file of listMarkdown(scope)) findings.push(...checkFile(file, target));
  return findings;
}

export function formatFindings(findings: Finding[]): string {
  return findings.map((f) => `${f.file}:${f.line}: ${f.level}: ${f.message}`).join('\n');
}
