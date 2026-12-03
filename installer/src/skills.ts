// Finding SKILL.md skills anywhere and copying them into a harness's skills
// folder, without assuming ours are the only skills there.

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative } from 'node:path';
import { readFrontMatter } from './frontmatter.ts';

export interface Skill {
  name: string;
  description: string;
  /** Folder that holds SKILL.md. */
  dir: string;
}

export interface SkillProblem {
  path: string;
  problem: string;
}

const SKIP_DIRS = new Set(['.git', 'node_modules', '.venv', '__pycache__']);
export const SKILL_NAME = /^[a-z0-9]([a-z0-9-]{0,62}[a-z0-9])?$/;

/** Parses one SKILL.md. Returns a problem string when it is not a valid skill. */
export function parseSkill(file: string): Skill | SkillProblem {
  const fm = readFrontMatter(readFileSync(file, 'utf8'));
  if (!fm) return { path: file, problem: 'no YAML front matter (the first line must be ---)' };
  const name = fm.keys.get('name') || basename(dirname(file));
  const description = fm.keys.get('description') ?? '';
  if (!SKILL_NAME.test(name)) return { path: file, problem: `invalid skill name "${name}" (lower-case letters, digits and hyphens)` };
  if (!description) return { path: file, problem: 'missing description' };
  return { name, description, dir: dirname(file) };
}

/** Every SKILL.md under root (root itself may be a skill folder). */
export function findSkills(root: string): { skills: Skill[]; problems: SkillProblem[] } {
  const skills: Skill[] = [];
  const problems: SkillProblem[] = [];
  const walk = (dir: string) => {
    const skillFile = join(dir, 'SKILL.md');
    if (existsSync(skillFile)) {
      const parsed = parseSkill(skillFile);
      if ('problem' in parsed) problems.push(parsed);
      else skills.push(parsed);
      return; // a skill folder's subfolders are its resources, not more skills
    }
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory() && !SKIP_DIRS.has(entry.name)) walk(join(dir, entry.name));
    }
  };
  walk(root);
  const seen = new Map<string, Skill>();
  for (const s of skills) {
    const prior = seen.get(s.name);
    if (prior) problems.push({ path: s.dir, problem: `duplicate skill name "${s.name}" (also at ${prior.dir}); skipped` });
    else seen.set(s.name, s);
  }
  return { skills: [...seen.values()].sort((a, b) => a.name.localeCompare(b.name)), problems };
}

// --- Manifest: which skill folders capinaut put into a skills folder -------

export interface ManifestEntry {
  source: string;
  /** true for the Harness Pack's own skills, false for add-skills. */
  pack: boolean;
  version?: string;
  installedAt: string;
}

export interface Manifest {
  managedBy: 'capinaut';
  skills: Record<string, ManifestEntry>;
}

export const MANIFEST_FILE = '.capinaut-skills.json';

export function readManifest(skillsDir: string): Manifest {
  const file = join(skillsDir, MANIFEST_FILE);
  if (!existsSync(file)) return { managedBy: 'capinaut', skills: {} };
  const parsed = JSON.parse(readFileSync(file, 'utf8'));
  return { managedBy: 'capinaut', skills: parsed.skills ?? {} };
}

export function writeManifest(skillsDir: string, manifest: Manifest): void {
  const file = join(skillsDir, MANIFEST_FILE);
  if (Object.keys(manifest.skills).length === 0) {
    rmSync(file, { force: true });
    return;
  }
  const sorted = Object.fromEntries(Object.entries(manifest.skills).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(file, JSON.stringify({ managedBy: 'capinaut', skills: sorted }, null, 2) + '\n');
}

export interface CopyResult {
  installed: string[];
  skipped: { name: string; reason: string }[];
}

/**
 * Copies skills into skillsDir/<name>/. A folder capinaut installed before is
 * replaced; a folder it didn't install is left alone unless force is set.
 * Symlinks are not followed (a skill from anywhere must not pull in files from
 * elsewhere on disk).
 */
export function copySkills(
  skills: Skill[],
  skillsDir: string,
  opts: { source: string; pack: boolean; version?: string; force?: boolean; now?: string },
): CopyResult {
  mkdirSync(skillsDir, { recursive: true });
  const manifest = readManifest(skillsDir);
  const result: CopyResult = { installed: [], skipped: [] };
  for (const skill of skills) {
    const target = join(skillsDir, skill.name);
    const owned = skill.name in manifest.skills;
    if (existsSync(target) && !owned && !opts.force) {
      result.skipped.push({ name: skill.name, reason: `${target} exists and was not installed by capinaut (use --force to replace it)` });
      continue;
    }
    rmSync(target, { recursive: true, force: true });
    cpSync(skill.dir, target, {
      recursive: true,
      filter: (src) => {
        const st = lstatSync(src);
        if (st.isSymbolicLink()) return false;
        return !SKIP_DIRS.has(basename(src)) || src === skill.dir;
      },
    });
    const previous = manifest.skills[skill.name];
    const unchanged = previous && previous.source === opts.source && previous.version === opts.version && previous.pack === opts.pack;
    manifest.skills[skill.name] = unchanged
      ? previous
      : { source: opts.source, pack: opts.pack, version: opts.version, installedAt: opts.now ?? new Date().toISOString() };
    result.installed.push(skill.name);
  }
  writeManifest(skillsDir, manifest);
  return result;
}

/** Removes skills capinaut installed. pack-only unless all is set. */
export function removeSkills(skillsDir: string, opts: { all?: boolean }): string[] {
  if (!existsSync(skillsDir)) return [];
  const manifest = readManifest(skillsDir);
  const removed: string[] = [];
  for (const [name, entry] of Object.entries(manifest.skills)) {
    if (!entry.pack && !opts.all) continue;
    const target = join(skillsDir, name);
    if (relative(skillsDir, target).startsWith('..')) continue;
    rmSync(target, { recursive: true, force: true });
    delete manifest.skills[name];
    removed.push(name);
  }
  writeManifest(skillsDir, manifest);
  if (readdirSync(skillsDir).length === 0) rmdirSync(skillsDir);
  return removed.sort();
}
