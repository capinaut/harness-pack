// Environment variables the Data Provider connections need: the CEEWire key and
// the SEC identity. Configs only ever reference the variable; its value is never
// written into a harness config or a project folder. If the variable isn't set,
// the user may type the value once and we store it in a private file in their
// config directory (chmod 600) that their shell sources.

import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { dirname, join, relative, resolve, isAbsolute } from 'node:path';

export type PromptFn = (question: string, opts?: { hidden?: boolean }) => Promise<string>;

export interface KeyOutcome {
  status: 'from-env' | 'saved' | 'missing';
  envFile?: string;
  messages: string[];
}

/** What we tell the user about one variable, and how we check a typed value. */
export interface EnvVarSpec {
  /** Short description, e.g. "CEEWire API key". */
  what: string;
  /** Placeholder for the "export VAR=<…>" hint. */
  placeholder: string;
  /** Where to get it, or what it is for. */
  help: string;
  /** Secrets are read without echo. */
  secret: boolean;
  /** Returns a problem, or undefined when the value is acceptable. */
  check(value: string): string | undefined;
}

/** Control characters can't be stored on one line or sent in an HTTP header. */
const CONTROL = /[\x00-\x1f\x7f]/;

/** A POSIX single-quoted shell word: everything inside is literal, and ' is written as '\''. */
export function shellQuote(value: string): string {
  return `'${value.replaceAll("'", `'\\''`)}'`;
}

export const ENV_VARS: Record<string, EnvVarSpec> = {
  CEEWIRE_API_KEY: {
    what: 'CEEWire API key',
    placeholder: '<your key>',
    help: 'Get a key at https://ceewire.com.',
    secret: true,
    check: (v) => (/[\s\x00-\x1f\x7f]/.test(v) ? 'That key contains spaces or control characters, so it is not a CEEWire key.' : undefined),
  },
  CAPINAUT_SEC_IDENTITY: {
    what: 'SEC identity',
    placeholder: '"Your Name you@example.com"',
    help: 'SEC requires every automated client to send a name and contact email as its User-Agent; it goes only to sec.gov.',
    secret: false,
    check: (v) => {
      if (CONTROL.test(v)) return 'That identity contains control characters.';
      if (/[^\x20-\x7e]/.test(v)) return 'SEC identities must be plain ASCII (HTTP headers can\'t carry other characters); write accented letters without accents.';
      if (!/[^\s@]+@[^\s@]+\.[^\s@]+/.test(v) || v.split(/\s+/).length < 2) return `"${v}" does not look like "Your Name you@example.com".`;
      return undefined;
    },
  },
};

function specFor(envVar: string): EnvVarSpec {
  return (
    ENV_VARS[envVar] ?? {
      what: envVar,
      placeholder: '<value>',
      help: '',
      secret: true,
      check: (v) => (CONTROL.test(v) ? 'That value contains control characters.' : undefined),
    }
  );
}

export function keyEnvFile(configHome: string): string {
  return join(configHome, 'capinaut', 'env');
}

function isInside(child: string, parent: string): boolean {
  const rel = relative(resolve(parent), resolve(child));
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

const ENV_FILE_HEADER = '# Capinaut Data Provider settings, written by capinaut. Source this file from your shell profile.';

/** Sets `export VAR='value'` in the env file, keeping every other line. */
function writeEnvFile(file: string, envVar: string, value: string): void {
  const lines = existsSync(file) ? readFileSync(file, 'utf8').split(/\r?\n/).filter((l) => l !== '') : [];
  const kept = lines.filter((l) => !new RegExp(`^(export\\s+)?${envVar}=`).test(l) && !l.startsWith('# CEEWire Data Provider key'));
  if (!kept.includes(ENV_FILE_HEADER)) kept.unshift(ENV_FILE_HEADER);
  kept.push(`export ${envVar}=${shellQuote(value)}`);
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  chmodSync(dirname(file), 0o700); // mkdir's mode applies only to a folder it creates
  // A new 0600 file renamed into place: an existing file's looser mode never sees the value.
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, kept.join('\n') + '\n', { mode: 0o600 });
  chmodSync(tmp, 0o600);
  renameSync(tmp, file);
}

export async function ensureKey(opts: {
  envVar: string;
  env: NodeJS.ProcessEnv;
  configHome: string;
  /** Folders the value must never be written into (the project folder). */
  forbiddenDirs: string[];
  prompt?: PromptFn;
}): Promise<KeyOutcome> {
  const { envVar } = opts;
  const spec = specFor(envVar);
  const file = keyEnvFile(opts.configHome);
  const fromEnv = opts.env[envVar]?.trim();
  if (fromEnv) {
    const problem = spec.check(fromEnv);
    const message = problem
      ? `Warning: ${envVar} is set in this shell, but ${problem} The server won't start until it is fixed.`
      : `${envVar} is set in this shell. The config references it; the value itself is not written anywhere.`;
    return { status: 'from-env', messages: [message] };
  }
  if (existsSync(file) && new RegExp(`^(export\\s+)?${envVar}=`, 'm').test(readFileSync(file, 'utf8'))) {
    return {
      status: 'saved',
      envFile: file,
      messages: [`${envVar} is stored in ${file}. Make sure your shell profile sources it:  . "${file}"`],
    };
  }
  const howTo = `Set it before starting the harness, e.g. add  export ${envVar}=${spec.placeholder}  to your shell profile.${spec.help ? ' ' + spec.help : ''}`;
  if (!opts.prompt) return { status: 'missing', messages: [`${envVar} (${spec.what}) is not set. ${howTo}`] };
  // Checked before asking, so nobody types a value we would then refuse to keep.
  const inside = opts.forbiddenDirs.find((dir) => isInside(file, dir));
  if (inside) return { status: 'missing', messages: [`${envVar} is not set, and its env file ${file} would be inside ${inside}, so it isn't stored there. ${howTo}`] };

  const value = (
    await opts.prompt(`Enter your ${spec.what} for ${envVar} (stored in ${file}, readable only by you; Enter to skip): `, { hidden: spec.secret })
  ).trim();
  if (!value) return { status: 'missing', messages: [`Skipped ${envVar}. ${howTo}`] };
  const problem = spec.check(value);
  // Treated as skipped rather than thrown: the configs are already written by now.
  if (problem) return { status: 'missing', messages: [`Did not save ${envVar}: ${problem} ${howTo}`] };
  writeEnvFile(file, envVar, value);
  return {
    status: 'saved',
    envFile: file,
    messages: [`Saved ${envVar} to ${file} (mode 600). Add this line to your shell profile (~/.bashrc, ~/.zshrc):  . "${file}"`],
  };
}

/** Reads one line from the terminal, without echoing it when hidden. */
export function terminalPrompt(question: string, opts: { hidden?: boolean } = {}): Promise<string> {
  return new Promise((resolvePromise) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (opts.hidden) {
      const writer = rl as unknown as { _writeToOutput: (s: string) => void; output: NodeJS.WritableStream };
      let asked = false;
      writer._writeToOutput = (s: string) => {
        if (!asked) {
          asked = true;
          writer.output.write(s);
        }
      };
    }
    rl.question(question, (answer) => {
      rl.close();
      if (opts.hidden) process.stdout.write('\n');
      resolvePromise(answer);
    });
  });
}
