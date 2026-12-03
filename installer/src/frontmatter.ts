// A deliberately small front matter reader: the research folder format and the
// SKILL.md standard only need top-level keys, so no YAML dependency.

export interface FrontMatter {
  /** Top-level keys with their raw (unparsed) inline value. */
  keys: Map<string, string>;
  /** 1-based line where the body starts. */
  bodyLine: number;
  body: string;
}

export function readFrontMatter(text: string): FrontMatter | null {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/);
  if (lines[0] !== '---') return null;
  const keys = new Map<string, string>();
  for (let i = 1; i < lines.length; i++) {
    if (lines[i] === '---') {
      return { keys, bodyLine: i + 2, body: lines.slice(i + 1).join('\n') };
    }
    const m = /^([A-Za-z_][A-Za-z0-9_-]*):(?:\s+(.*))?$/.exec(lines[i]);
    if (m) keys.set(m[1], unquote((m[2] ?? '').replace(/\s+#.*$/, '').trim()));
  }
  return null; // no closing ---
}

export function unquote(value: string): string {
  if (value.length >= 2 && ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'")))) {
    return value.slice(1, -1);
  }
  return value;
}

/** Inline YAML list `[a, b]` → ['a', 'b']. */
export function inlineList(value: string | undefined): string[] {
  if (!value) return [];
  const m = /^\[(.*)\]$/.exec(value.trim());
  if (!m) return [];
  return m[1].split(',').map((s) => unquote(s.trim())).filter(Boolean);
}
