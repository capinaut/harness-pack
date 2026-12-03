---
name: thesis
description: Draft a Thesis proposal for one company against one of the analyst's Mandates, with the structured fields (verdict, valuation, Pillars, Catalysts, Kill criteria) and cited prose, from the Dossier's evidence notes. Use when the user asks for a thesis, a verdict, a synthesis of a company's research, or to revise a Thesis.
argument-hint: <TICKER> [mandate name]
---

# Thesis proposal

Writes `dossiers/<ID>/proposals/<date>-thesis-proposal.md`. The analyst reviews, edits and signs it into `thesis.md`. You never write `thesis.md`.

## Ground rules

Follow the research folder's standing instructions (`AGENTS.md`). In short: cite every figure with a full source block footnote (`[^s1]: provider=…; …; origin=…`) and every computed figure with its calc row (`[^c1]: calc=calcs/<file>.md#c1`); never convert, annualise or restate silently; Data Provider tools first, web only for gaps and labelled; you write proposals only.

Data Provider tools are named by protocol name (`get_facts`, `get_prices`, …); your harness may prefix them with the connection name: `ceewire` (CEEWire: Central and Eastern Europe and Turkey) or `sec` (Capinaut EDGAR: US companies), as `mcp__ceewire__…` / `mcp__sec__…`, or `mcp__plugin_capinaut_ceewire__…` / `mcp__plugin_capinaut_sec__…` from the Capinaut plugin.

## Steps

1. **Mandate.** Use the Mandate the user named (match `mandates/*.md` by name), else the first in `dossier.md`'s `mandates`, else the `default_mandate` of the Method the notes were run with. If still ambiguous, ask. Read it closely: it is the lens (what kind of investor, horizon, hurdles, veto rules, required output). Apply its veto or kill-switch rules first.
2. **Evidence.** Read `dossier.md`, every note in `dossiers/<ID>/notes/` and their calc files, the signed `thesis.md` if one exists (this becomes a revision, `against_version: <its version>`), recent Update Proposals in `proposals/`, Field Notes in `field-notes/` (never `field-notes/private/`), and the analyst's top-level `notes/` on the company.
3. **Coverage check.** List which of the Mandate's required inputs exist in the notes. Say plainly which are missing (for example, a Playbook not yet run). Missing evidence lowers conviction; it is never filled by guesswork.
4. **Fill only necessary gaps.** If a Pillar or Kill criterion cannot be stated without one more fact (typically the current price), get it from the Data Provider (`get_prices`, `get_facts`, `read_document`) and cite it. Put any new calculation into `calcs/<date>-thesis-proposal.md` and cite its rows.
5. **Write the proposal** `dossiers/<ID>/proposals/<date>-thesis-proposal.md`:

   ```yaml
   ---
   kind: thesis-proposal
   company: <ID>
   issuer: { <provider>: <issuer_id> }
   mandate: mandates/<mandate-file>.md
   status: proposed            # never anything else
   against_version: <n>        # only when revising a signed thesis.md
   verdict: <strong-buy | buy | accumulate | hold | trim | sell | avoid>
   conviction: <low | medium | high>
   valuation:
     method: <e.g. Justified P/TBV, EV/EBIT vs. peers, DCF>
     fair_value: { low: "<n>", high: "<n>", currency: <ISO>, per: share }   # or null, with the reason in prose
     price: { value: "<n>", currency: <ISO>, date: <YYYY-MM-DD>, cite: <label> }  # or null
     cites: [<labels>]
   pillars:
     - { id: p1, claim: "<one-line claim that must stay true, with today's level>", cites: [<labels>] }
   catalysts:
     - { id: k1, event: "<event>", expected: <date, month or text> }
   kill_criteria:
     - { id: x1, condition: "<observable condition that would end the Thesis>", status: clear }
   based_on:
     - notes/<file>.md
   research_cutoff: <YYYY-MM-DD>
   written_by: agent
   ---
   ```

   - Numbers in front matter are strings. Every `cites` label is defined in the footnotes below.
   - Pillars are falsifiable claims with a threshold; Kill criteria are observable (a metric crossing a level, an event). Map each of the Mandate's veto rules to a Kill criterion.
   - When revising, keep the ids of unchanged Pillars, Catalysts and Kill criteria; give new ones the next free id; never reuse a retired id.
6. **Prose** after the front matter, starting with a one-line banner: `> **Proposal, not a signed Thesis.** The analyst decides; thesis.md is untouched.` Then, following the Mandate's required output structure where it has one:
   - the case in plain words;
   - the Mandate checks, one by one, pass / fail / not yet known, each cited;
   - valuation and how the fair value was derived (cite calc rows);
   - main risks (pre-mortem) and what would change the verdict;
   - `## Open questions`, `## Contradictions`, then all footnote definitions (copied in full from the notes, labels prefixed on clashes).
7. **Reply** with the verdict, conviction, the Pillars and Kill criteria in one short table, what evidence is missing, and ask the analyst to review and sign (copy to `thesis.md`, set `status: signed`, `version`, `signed_by`, `signed_at`; move the previous `thesis.md` to `history/`).
