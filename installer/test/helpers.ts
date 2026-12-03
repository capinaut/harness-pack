import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Io } from '../src/cli.ts';

export const SECRET = 'sk-live-THIS-IS-A-SECRET-0123456789';
export const IDENTITY = 'Jane Analyst jane.analyst@example.com';

/** Every variable the shipped connections need, set (values must never reach a config). */
export const FULL_ENV = { CEEWIRE_API_KEY: SECRET, CAPINAUT_EDGAR_IDENTITY: IDENTITY };

export function tempDir(t: { after: (fn: () => void) => void }, prefix = 'capinaut-test-'): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

export function captureIo(env: NodeJS.ProcessEnv = {}, prompt?: Io['prompt']): Io & { lines: string[] } {
  const lines: string[] = [];
  return { lines, log: (l) => lines.push(l), env, prompt };
}

/** Every file under dir with its content, for snapshots and secret scans. */
export function readTree(dir: string): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (d: string, prefix: string) => {
    for (const entry of readdirSync(d).sort()) {
      const path = join(d, entry);
      const rel = prefix ? `${prefix}/${entry}` : entry;
      if (statSync(path).isDirectory()) walk(path, rel);
      else out[rel] = readFileSync(path, 'utf8');
    }
  };
  if (existsSync(dir)) walk(dir, '');
  return out;
}

export function filesContaining(dir: string, needle: string): string[] {
  return Object.entries(readTree(dir))
    .filter(([, content]) => content.includes(needle))
    .map(([path]) => path);
}
