---
name: deep-dive
description: Run one of the analyst's Methods (an ordered set of Playbooks), or a single Playbook, on one company and write cited evidence notes with their calculation trail into the company's Dossier. Use when the user asks for a deep dive, to run a Method or Playbook, or for research on a company topic.
argument-hint: <TICKER or company> [method or playbook name] [cutoff YYYY-MM-DD]
---

# Deep dive

Runs a Method from `methods/` on one company. Each Playbook produces one evidence note and one calc file in `dossiers/<ID>/`.

## Ground rules

Follow the research folder's standing instructions (`AGENTS.md`; `CLAUDE.md` imports it). In short:
- Cite every figure with a footnote holding the full source block (`[^s1]: provider=…; doc=…; …; origin=…`), and every computed figure with its calc row (`[^c1]: calc=calcs/<file>.md#c1`).
- Never convert, annualise or restate silently. Currency conversion only through `get_fx`, as a calc row.
- Data Provider tools first; web only for gaps, labelled `provider=web`.
- You write notes, calcs and proposals. You never write `thesis.md`, `decisions/`, `methods/`, `mandates/` or the top-level `notes/`.

Data Provider tools are named here by their protocol names (`resolve`, `get_facts`, …). Your harness shows them prefixed by the connection name: `ceewire` (CEEWire: Central and Eastern Europe and Turkey) or `sec` (Capinaut SEC: US companies), for example `mcp__ceewire__get_facts` or `mcp__sec__get_facts`, or `mcp__plugin_capinaut_ceewire__get_facts` / `mcp__plugin_capinaut_sec__get_facts` when the connection comes from the Capinaut plugin.

If the folder has no `capinaut.yaml`, `AGENTS.md` or `methods/`, tell the user to run `capinaut init .` first (the Harness Pack installer) (or to point you at the research folder), and stop.

## Steps

1. **Parse the request**: company, Method or Playbook, optional research cutoff (else `research_cutoff` in `capinaut.yaml`, else today).
2. **Pick the Method.** List `methods/*.md` and match the name the user gave (case-insensitive; a Playbook name also matches `methods/playbooks/*.md`). If nothing was named, show the Methods with their `depth` and Playbook count and ask which to run. A single Playbook is a Method of one.
3. **Read** the Method file (its `playbooks:` list, in order, and `default_mandate`), each Playbook, and the Mandate. The Playbook sets the scope and the output structure; follow it. The Mandate tells you what matters to this investor.
4. **Find or create the Dossier.**
   - Look for `dossiers/<ID>/dossier.md` by ticker or name.
   - If none: call `describe_provider` on each connected provider (Regions, capabilities, entitlements) and use the one whose Regions cover the company (if unsure, try `resolve` on each). Call `resolve` (by ticker, ISIN or name), confirm the match with the user if there is more than one, then `get_issuer`. Create `dossiers/<ID>/dossier.md` (`kind: dossier`, `id`, `name`, `issuer` and `listings` with every identifier the provider echoed, keyed by the provider id from `describe_provider`, `coverage: active`). Use that provider for the rest of the run.
5. **Read prior evidence**: the Dossier's `notes/`, and the analyst's top-level `notes/` that mention the company (search by name and ticker). Treat them as dated evidence.
6. **Plan**: write a 3–5 line research plan in your reply before the first data call.
7. **Run each Playbook in order.** For each one (if your harness supports subagents, you may run Playbooks in parallel, one subagent per Playbook, each writing its own files):
   1. Structured numbers: `list_concepts` (filter with `query`), then `get_facts` for the periods the Playbook needs. Keep the reported currency and scale.
   2. Narrative and tables: `list_filings`, `search_documents` (with `issuer_id`), `read_document` (with the `locator` from a passage or fact to read the exact spot).
   3. Prices, FX, estimates when the provider declares the capability: `get_prices`, `get_fx`, `get_estimates`.
   4. Cross-check the facts your conclusions rest on against the filing's own table via `read_document`.
   5. Record every calculation as you go in `dossiers/<ID>/calcs/<date>-<playbook-slug>.md` (Inputs table, Calculations table, the calc file's own footnotes).
   6. Write `dossiers/<ID>/notes/<date>-<playbook-slug>.md`, dated with the research cutoff:
      - front matter: `kind: note`, `company`, `method`, `playbook`, `research_cutoff`, `written_by: agent`, `harness`, `model` (if known), `status: draft`;
      - the Playbook's structure, with every figure labelled reported / computed / estimated and cited;
      - `## Suggested Thesis implications` (short, optional): what this might mean for a Thesis, without a verdict;
      - `## Open questions`, then `## Contradictions` ("None found." when empty), then the footnote definitions.
8. **Check your files** before finishing: every `[^label]` has exactly one definition; no bare `[cite-N]`; every computed figure cites a `calc=` row that exists; amounts carry currency and period. If the `capinaut` command is installed, run `capinaut check` on the Dossier and fix what it reports.
9. **Reply** with a short summary per Playbook (2–3 lines each), the file paths, the open questions, and suggest `/thesis <ID>` when the Method is complete.
