---
name: monitor
description: Check what is new for one company or for every covered company since the saved position marker (Data Provider events, or new filings since a date), classify each item against the Thesis, write Update Proposals for items with an impact, and save the new position marker. Use when the user asks to monitor, check for news or new filings, or review events since a date; also for scheduled monitoring runs.
argument-hint: [TICKER | all] [since YYYY-MM-DD]
---

# Monitor

Turns every new item for a covered company into either a row in `events.md` ("no impact") or an Update Proposal in `proposals/`. Safe to run on a schedule: it resumes from the saved position marker and changes nothing the analyst owns.

Monitoring looks past the research cutoff on purpose. The cutoff applies only to the reference view.

## Ground rules

Follow the research folder's standing instructions (`AGENTS.md`). In short: cite every figure with a full source block footnote; never convert, annualise or restate silently; Data Provider tools first; you write `events.md` and proposals only, never `thesis.md`.

Data Provider tools are named by protocol name (`list_events`, `list_filings`, …); your harness may prefix them with the connection name: `ceewire` (CEEWire: Central and Eastern Europe and Turkey) or `sec` (Capinaut EDGAR: US companies), as `mcp__ceewire__…` / `mcp__sec__…`, or `mcp__plugin_capinaut_ceewire__…` / `mcp__plugin_capinaut_sec__…` from the Capinaut plugin. If several providers are connected, repeat the steps for each one that covers the company.

## Steps

1. **Scope.** One Dossier (`dossiers/<ID>/`) or, for `all` or no argument, every Dossier whose `dossier.md` says `coverage: active`.
2. **Reference view** per Dossier: `thesis.md` if it exists (note its `version`), else the newest `proposals/*-thesis-proposal.md`, else the newest note. Read its Pillars (`p…`), Catalysts (`k…`) and Kill criteria (`x…`). Its date (`signed_at`, or the proposal's or note's `research_cutoff`) is the **reference date**.
3. **Saved state.** Read `dossiers/<ID>/events.md` front matter: `positions` (provider, region, cursor), `filings_checked_through`, `reference_date`. Create the file if missing (`kind: events-log`, `company`, `reference_date`, and an empty log table).
4. **Provider capabilities.** Call `describe_provider` once per provider. Note whether `events` is in `capabilities`, and the Regions you are entitled to.
5. **Collect new items.**
   - **With the `events` capability**: the stream is per Region, not per company. For each Region that covers your Dossiers, call `list_events(region, cursor=<saved cursor>)` and keep calling with `next_cursor` until a page returns no events. Keep events whose `issuer_id` or `listing_id` matches a Dossier's identifiers for that provider; skip `backfill: true` events unless the user asked for history. When checking several Dossiers, read each Region's stream once and route events to every matching Dossier.
     - **No saved cursor yet**: `list_events` without a cursor starts from now, so it can't show the past. Also run the fallback below from the reference date, then save the cursor from this first `list_events` call so the next run resumes from it.
   - **Without the `events` capability**: call `list_filings(issuer_id, from=<filings_checked_through, else the user's since date, else the reference date>)`. Also check the latest price (`get_prices`) and estimates (`get_estimates`) when those capabilities exist and a Pillar, Catalyst or Kill criterion depends on them.
   - The user's `since` date, if given, overrides the saved state for the fallback; never move a saved cursor backwards.
6. **Classify each item.** Read the document before deciding (`read_document`, or `search_documents` restricted to its `document_ids`). Classify as one of: `no impact`, `supports p<n>`, `weakens p<n>`, `hits x<n>`, `moves k<n>`, `new information` (relevant, but no Thesis to test it against). Cite the passage that drives the classification.
7. **Write Update Proposals** for every item that is not `no impact`: `dossiers/<ID>/proposals/<date>-update-<slug>.md`:

   ```yaml
   ---
   kind: update-proposal
   company: <ID>
   status: proposed
   urgency: <normal | urgent>        # urgent when a kill criterion may be hit
   against: thesis.md                # or the proposal file used as the reference view
   against_version: <n>              # when against a signed thesis.md
   event: { provider: <id>, position: "<position>", occurred_at: <date>, title: "<title>", cite: s1 }
   affects: [p2, x1]
   changes:
     - { field: kill_criteria.x1.status, from: clear, to: watch }
   written_by: agent
   ---
   ```

   Body: what happened (cited), why it matters for each affected Pillar, Catalyst or Kill criterion, and the suggested change. Any figure you compute goes into `calcs/<same file name>.md` and is cited. End with the footnote definitions.
8. **Log and save.** Append one row per item checked to the `events.md` table (`checked_at | provider | position / filing | occurred | kind | title | classification | proposal`), including `no impact` items. Then update the front matter: the new `cursor` (exactly the last `next_cursor`, opaque) and `saved_at` per provider and Region, and `filings_checked_through` for the fallback. Save the marker **only after** the proposals are written, so a failed run is retried next time.
9. **Errors.** On `not_entitled`, `rate_limited` or any other provider error: stop for that provider, don't move its marker, and report the error as given (Region and subscribe URL, or retry time). Never fall back silently to the web.
10. **Reply** with a table of every item checked per Dossier and its classification (even "nothing new"), the proposals written, urgent items first, and the saved markers.
