# Monitoring recipes

`/monitor` checks what is new for your covered companies and turns each item into a row in `dossiers/<ID>/events.md` ("no impact") or an Update Proposal in `dossiers/<ID>/proposals/`. It resumes from the position marker saved in `events.md`, so you can run it as often as you like. It never touches `thesis.md`.

The Harness Pack builds no scheduler. Run `/monitor` yourself, or let a scheduler you already have run it. Always-on, event-driven monitoring with an Inbox is a feature of the Capinaut workspace.

## On demand

Start your harness in the research folder, then:

| Harness | Command |
|---|---|
| Claude Code (plugin) | `/capinaut:monitor all` or `/capinaut:monitor MICB since 2026-11-01` |
| Claude Code (installer) | `/monitor all` |
| Codex | `$monitor all`, or ask "run the monitor skill on all dossiers" |

How it picks up new items:
- If the provider declares the `events` capability, it pages through `list_events` for each Region from the saved `cursor` and keeps the events whose `issuer_id` or `listing_id` matches a Dossier. On the first run there is no cursor, and `list_events` starts "from now", so it also lists filings since the Thesis date and then saves the cursor.
- Otherwise it calls `list_filings` from `filings_checked_through` (or the Thesis date).
- It saves the new marker only after writing the proposals, so a failed run is retried next time. Provider errors (`not_entitled`, `rate_limited`) stop that provider and are reported. It never falls back silently to the web.

## Scheduled with T3 Code

T3 Code's scheduled tasks start a run with a prompt on a schedule, with no turn active. Add the research folder as a T3 Code project, then either create the task in T3 Code's settings or ask the agent in a thread of that project:

> Schedule a task in this project: every weekday at 07:00, run `/capinaut:monitor all` and summarise the urgent Update Proposals first. Use a fresh session for each run.

That creates a task like this:

| Field | Value |
|---|---|
| `prompt` | `/capinaut:monitor all`, then "list urgent Update Proposals first" |
| `schedule` | `{ "type": "fixed_time", "timeOfDay": "07:00", "weekdays": [1, 2, 3, 4, 5] }` |
| `freshSession` | `true` (each run starts clean, reading state from `events.md`) |
| project | the research folder |

Use `{ "type": "interval", "everyMs": 3600000 }` for hourly checks. The run uses your own harness subscription, on your own machine. The machine has to be on, and `CEEWIRE_API_KEY` (and `CAPINAUT_EDGAR_IDENTITY`, for US companies) has to be set in the environment T3 Code starts the harness with.

## Scheduled with the harness's own tools

**Claude Code, while a session is open:** `/loop 1h /capinaut:monitor all` repeats the skill on an interval for as long as the session runs.

**Claude Code, headless from cron:** run it from the research folder, so that `.claude/settings.json` applies (provider tools are allowed, and writes are allowed only into the agent's folders):

```cron
0 7 * * 1-5  cd ~/research && . ~/.config/capinaut/env && claude -p "/capinaut:monitor all" >> ~/research/.monitor.log 2>&1
```

**Codex, headless from cron:**

```cron
0 7 * * 1-5  cd ~/research && . ~/.config/capinaut/env && codex exec --sandbox workspace-write "Use the monitor skill on all dossiers." >> ~/research/.monitor.log 2>&1
```

Cloud schedulers (for example Claude Code's cloud scheduled tasks) run on someone else's machine. They need the research folder in a git repository the cloud agent can push to, and your provider key in that environment. Field Notes in the folder would leave your devices, so prefer a local scheduler.

## Reviewing the results

- `git diff` or `git log -p dossiers/*/events.md dossiers/*/proposals/` shows what each run added.
- Accept an Update Proposal: apply its `changes` to `thesis.md`, bump `version`, set `signed_by` and `signed_at`, move the old file to `history/`, and set the proposal's `status: accepted`. Dismiss it with `status: dismissed`.
