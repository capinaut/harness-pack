# Capinaut Harness Pack

Fundamental equity research in the harness you already use (Claude Code, Codex), with the analyst in charge and every number traceable to its source.

The Harness Pack is what installs into a **stock harness**:

1. **Data Provider connections**, via the open [Capinaut Data Provider Protocol](https://github.com/capinaut/protocol) 0.x ([docs/providers.md](docs/providers.md)):
   - `ceewire`: CEEWire, Central and Eastern Europe and Turkey. Remote, with your key (`CEEWIRE_API_KEY`).
   - `sec`: Capinaut SEC, US companies from SEC filings. Free and local: the harness runs it with [uv](https://docs.astral.sh/uv/)'s `uvx`, and it needs your SEC identity (`CAPINAUT_SEC_IDENTITY`, your name and email).
2. **Skills that follow the research flow**, in the open `SKILL.md` standard:

   | Skill | What it does | Writes |
   |---|---|---|
   | `deep-dive` | Runs a Method (an ordered set of Playbooks) on one company | `notes/`, `calcs/` |
   | `thesis` | Drafts a Thesis against a Mandate: verdict, valuation, Pillars, Catalysts, Kill criteria, cited prose | `proposals/` |
   | `monitor` | Events since the saved position marker (or new filings since a date) → Update Proposals | `events.md`, `proposals/` |
   | `decision` | Drafts a Decision record linked to the signed Thesis version | `proposals/` |
   | `comps` | Peer comparison across companies, every figure cited | `notes/`, `calcs/` |
   | `memo` | Exports an investment memo from the signed Thesis, footnotes kept | `memos/` |

3. **Content.** The Methods "Banks Research v1" and "Basic Fundamental Research non-banks v1", a short version of each, their Playbooks, and two Mandates ([methods/](methods/), [mandates/](mandates/)).
4. **Standing instructions** ([instructions/AGENTS.md](instructions/AGENTS.md)): cite every figure with its source, the agent proposes and the analyst signs, never silently convert or restate a number, Data Providers before the web, research cutoff, currency conventions, contradictions, calculation trail.
5. **The research folder format v0 and citation syntax v0** ([FORMAT.md](FORMAT.md)), plus a checker.

It is part of [Capinaut](https://capinaut.com) ([GitHub](https://github.com/capinaut)), the open-source Analyst Workspace. The workspace adopts the same research folder format, so a folder you build with the pack opens there unchanged.

## Quick start: Claude Code

```text
/plugin marketplace add capinaut/harness-pack
/plugin install capinaut@capinaut
```

Then, in a terminal:

```sh
export CEEWIRE_API_KEY=...        # add to your shell profile; Claude Code expands ${CEEWIRE_API_KEY}
export CAPINAUT_SEC_IDENTITY="Your Name you@example.com"   # SEC's User-Agent rule; needs uv installed
npm install -g https://github.com/capinaut/harness-pack/releases/download/v0.1.0/capinaut-0.1.0.tgz   # the capinaut command (see below)
capinaut init ~/research          # research folder: AGENTS.md/CLAUDE.md, Methods, Mandates, permission rules
cd ~/research && claude
```

and run `/capinaut:deep-dive MICB Banks Research v1`, then `/capinaut:thesis MICB` (or a US company, e.g. `/capinaut:deep-dive AAPL`). The tools appear as `mcp__plugin_capinaut_ceewire__*` and `mcp__plugin_capinaut_sec__*`. You need only the variables for the providers you use.

Start Claude Code from the research folder root. The permission rules in `.claude/settings.json` are anchored (`/dossiers/*/thesis*.md`) to the folder Claude Code was started in. They let the agent write notes, calcs and proposals, and deny it `thesis.md`, `decisions/`, `methods/`, `mandates/` and your `notes/`.

Without the marketplace: `capinaut install --harness claude` copies the skills to `~/.claude/skills/` (invoked as `/deep-dive` …) and adds both connections to `~/.claude.json` (`--providers ceewire` or `--providers sec` for one).

## Quick start: Codex

```sh
npm install -g https://github.com/capinaut/harness-pack/releases/download/v0.1.0/capinaut-0.1.0.tgz
capinaut install --harness codex       # skills → ~/.agents/skills, connections → ~/.codex/config.toml
export CEEWIRE_API_KEY=...             # Codex reads it via bearer_token_env_var
export CAPINAUT_SEC_IDENTITY="Your Name you@example.com"   # forwarded to the sec server via env_vars
capinaut init ~/research
cd ~/research && codex
```

**The `capinaut` command** (Node.js 22.18+) is not on the npm registry: each [GitHub release](https://github.com/capinaut/harness-pack/releases) carries it as a file, and `npm install -g <that file's URL>` installs it. Don't run `npx capinaut`: the `capinaut` name on npm is not Capinaut's.

`--scope project --dir <folder>` installs into a single project instead (`.agents/skills/`, `.codex/config.toml`; Codex loads project config only for trusted projects).

## The installer

`capinaut` is an npm package in [installer/](installer/). It is written in TypeScript and needs no build step to develop: Node ≥ 22.18 runs the sources directly.

```text
capinaut install    --harness <claude|codex> [--scope user|project] [--dir <path>] [--providers ceewire,sec] [--force] [--no-prompt]
capinaut uninstall  --harness <claude|codex> [--scope …] [--dir …] [--providers ceewire,sec] [--all]
capinaut add-skills <git-url|owner/repo|folder> --harness <claude|codex> [--only a,b] [--path sub/dir]
capinaut init       <folder> [--force]
capinaut check      <folder|file>
```

- **The key and the SEC identity are never written into a config or a project.** Configs reference `CEEWIRE_API_KEY` (`${CEEWIRE_API_KEY}` in Claude Code, `bearer_token_env_var` in Codex) and `CAPINAUT_SEC_IDENTITY` (`${CAPINAUT_SEC_IDENTITY}` in Claude Code, `env_vars` in Codex). If a variable isn't set, `install` offers to store the value you type in `~/.config/capinaut/env` (mode 600) for your shell profile to source. It refuses to put that file inside the project folder.
- **One source for the connections.** The installer reads `plugins/capinaut/.mcp.json`, so the plugin and the installer write the same servers. `--providers` picks which (default: all). `install` warns when `uvx` isn't on your `PATH`.
- **Skills from anywhere.** `add-skills` copies every `SKILL.md` skill it finds in a git repository or folder, for example Anthropic's skills or your own: `capinaut add-skills anthropics/skills --only xlsx`. It records what it installed in `.capinaut-skills.json` in the skills folder. It never overwrites a skill folder it didn't install (unless you pass `--force`), and `uninstall` removes only the pack's skills unless you pass `--all`.
- **Idempotent.** Re-running `install` changes nothing. Each Codex connection is a marked block in `config.toml`, and the rest of your config is left byte-for-byte.
- **Planned harnesses:** Antigravity, Grok Build and T3 Code settings aren't implemented yet. Until they are, copy `plugins/capinaut/skills/*` into the harness's skills folder and add the MCP connection by hand. T3 Code already runs Claude Code and Codex with the skills and connection installed above.

## Research folder format

```text
research/
├── capinaut.yaml  AGENTS.md  CLAUDE.md  FORMAT.md  .claude/settings.json
├── methods/  mandates/  notes/                     (yours; read-only for the agent)
└── dossiers/MICB/
    ├── dossier.md  thesis.md (signed, yours)  events.md
    ├── notes/  calcs/  proposals/  memos/  model/  (agent writes)
    └── decisions/  field-notes/  history/          (yours)
```

Every figure carries a footnote marker. The footnote holds the provider's `source` block as `key=value` fields in a fixed order, and a computed figure cites its row in the calc file:

```markdown
Net interest margin fell to 4.1%[^s12]. TCE/TA was 15.8%[^c3].

[^s12]: provider=ceewire; doc=d_7f3e; title="Annual Report 2025"; page=34; table="5"; cell=C7; filed=2026-04-28; period=FY2025; as_of=2026-11-30T08:00:00Z; redistribution=restricted; origin=extracted; method=ceewire-pdf-tables-v3
[^c3]: calc=calcs/2026-11-21-capital-leverage-solvency.md#c3
```

See [FORMAT.md](FORMAT.md) for the grammar, the Thesis front matter fields, Update Proposals, Decisions and calc files. [examples/research/](examples/research/) is a complete (fictional) example. `capinaut check <folder>` validates a folder.

## Monitoring

Run `/monitor` on demand, or on a schedule with T3 Code's scheduled tasks, `/loop`, or cron with `claude -p` / `codex exec`: see [docs/monitoring.md](docs/monitoring.md). The pack builds no scheduler.

## Versioning

- Semantic versioning, with one version for the plugin, the marketplace entry and the installer (CI checks they agree). A `v*` tag publishes a GitHub release with the installer tarball.
- Pinned to **Capinaut Data Provider Protocol 0.x** and **research folder format `/0`**. A protocol major version or a format change means a major pack version (while in 0.x, a minor one), with a migration.
- Updates go through the same channels: `/plugin marketplace update capinaut` in Claude Code, and elsewhere, installing the newest release's tarball (`npm install -g https://github.com/capinaut/harness-pack/releases/download/vX.Y.Z/capinaut-X.Y.Z.tgz`) and running `capinaut install --harness …` again.

## Repository layout

| Path | Contents |
|---|---|
| `.claude-plugin/marketplace.json` | Claude Code marketplace listing one plugin, `capinaut` |
| `plugins/capinaut/` | The plugin: `.claude-plugin/plugin.json`, `.mcp.json` (the `ceewire` and `sec` connections, also read by the installer), `skills/`, the **single source of the skills** |
| `installer/` | The `capinaut` npm package. `npm pack` strips types into `dist/` and copies the content into `assets/` (neither is checked in) |
| `instructions/AGENTS.md` | Standing instructions (also usable as a CLAUDE.md section) |
| `methods/`, `mandates/` | Methods, Playbooks, Mandates |
| `FORMAT.md`, `examples/` | Research folder format v0, citation syntax v0, an example folder |
| `docs/` | Monitoring recipes, provider connections |
| `scripts/validate.ts` | Repository checks run in CI |

## Development

```sh
node scripts/validate.ts                       # manifests, skills, methods, example folder
cd installer && npm test                       # node:test, temp dirs only
node installer/bin/capinaut.js check examples/research
claude plugin validate .                       # if you have Claude Code
```

Contributions are welcome under the Developer Certificate of Origin: sign off your commits (`git commit -s`). No CLA.

## Licence

Apache-2.0. See [LICENSE](LICENSE). Methods, Playbooks and Mandates are contributed by their authors under the same licence.
