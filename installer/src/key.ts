// The Data Provider key. Configs only ever reference the environment variable;
// the key itself is never written into a harness config or a project folder.
// If the variable isn't set, the user may paste the key once and we store it in
// a private file in their config directory (chmod 600) that their shell sources.

import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { dirname, join, relative, resolve, isAbsolute } from 'node:path';

export type PromptFn = (question: string) => Promise<string>;

export interface KeyOutcome {
  status: 'from-env' | 'saved' | 'missing';
  envFile?: string;
  messages: string[];
}

export function keyEnvFile(configHome: string): string {
  return join(configHome, 'capinaut', 'env');
}

function isInside(child: string, parent: string): boolean {
  const rel = relative(resolve(parent), resolve(child));
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

export async function ensureKey(opts: {
  envVar: string;
  env: NodeJS.ProcessEnv;
  configHome: string;
  /** Folders the key must never be written into (the project folder). */
  forbiddenDirs: string[];
  prompt?: PromptFn;
}): Promise<KeyOutcome> {
  const { envVar } = opts;
  const file = keyEnvFile(opts.configHome);
  if (opts.env[envVar]?.trim()) {
    return { status: 'from-env', messages: [`${envVar} is set in this shell. The config references it; the key itself is not written anywhere.`] };
  }
  if (existsSync(file) && readFileSync(file, 'utf8').includes(`${envVar}=`)) {
    return {
      status: 'saved',
      envFile: file,
      messages: [`${envVar} is stored in ${file}. Make sure your shell profile sources it:  . "${file}"`],
    };
  }
  const howTo = `Set it before starting the harness, e.g. add  export ${envVar}=<your key>  to your shell profile. Get a key at https://ceewire.com.`;
  if (!opts.prompt) return { status: 'missing', messages: [`${envVar} is not set. ${howTo}`] };

  const key = (await opts.prompt(`Paste your CEEWire API key (stored in ${file}, readable only by you; Enter to skip): `)).trim();
  if (!key) return { status: 'missing', messages: [`Skipped. ${howTo}`] };
  if (/[\s'"\\$`]/.test(key)) throw new Error('That key contains spaces or quotes; set the environment variable yourself instead.');
  for (const dir of opts.forbiddenDirs) {
    if (isInside(file, dir)) throw new Error(`Refusing to store the key inside ${dir}. Set ${envVar} in your shell profile instead.`);
  }
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  writeFileSync(file, `# CEEWire Data Provider key, written by capinaut. Source this file from your shell profile.\nexport ${envVar}='${key}'\n`, { mode: 0o600 });
  chmodSync(file, 0o600);
  return {
    status: 'saved',
    envFile: file,
    messages: [`Saved to ${file} (mode 600). Add this line to your shell profile (~/.bashrc, ~/.zshrc):  . "${file}"`],
  };
}

/** Reads one line from the terminal without echoing it. */
export function hiddenPrompt(question: string): Promise<string> {
  return new Promise((resolvePromise) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    const writer = rl as unknown as { _writeToOutput: (s: string) => void; output: NodeJS.WritableStream };
    let asked = false;
    writer._writeToOutput = (s: string) => {
      if (!asked) {
        asked = true;
        writer.output.write(s);
      }
    };
    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write('\n');
      resolvePromise(answer);
    });
  });
}
