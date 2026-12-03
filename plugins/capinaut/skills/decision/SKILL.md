---
name: decision
description: Draft a Decision record proposal (buy, add, hold, trim, sell, watch, with size and entry or exit levels) for one company, linked to the signed Thesis version it acts on and tested against that Thesis. Use when the user wants to log, prepare or check an investment decision.
argument-hint: <TICKER> <buy|add|hold|trim|sell|watch> [size] [levels]
---

# Decision proposal

Writes `dossiers/<ID>/proposals/<date>-decision-<action>.md`. The analyst signs it by moving it into `decisions/`. You never write `decisions/`.

## Ground rules

Follow the research folder's standing instructions (`AGENTS.md`). In short: cite every figure with a full source block footnote and every computed figure with its calc row; never convert or restate silently; you write proposals only.

Data Provider tools are named by protocol name (`get_prices`, `get_fx`, …); your harness may prefix them with the connection name: `ceewire` (CEEWire: Central and Eastern Europe and Turkey) or `sec` (Capinaut EDGAR: US companies), as `mcp__ceewire__…` / `mcp__sec__…`, or `mcp__plugin_capinaut_ceewire__…` / `mcp__plugin_capinaut_sec__…` from the Capinaut plugin.

## Steps

1. **Signed Thesis.** Read `dossiers/<ID>/thesis.md`. It must exist with `status: signed`; note its `version`, verdict, valuation, Pillars and Kill criteria. If there is no signed Thesis, say so and stop, unless the action is `watch` (then link to the newest Thesis proposal and say it is unsigned).
2. **Request.** Action, size (weight, amount or share count, as the analyst gave it) and levels (entry below, exit above, stop). Ask for anything missing that the action needs; never invent a size.
3. **Price.** If the provider has the `prices` capability, get the latest close with `get_prices` for the Listing in `dossier.md` and cite it (`dataset`, date). If not, say the price is not available from the provider and ask the analyst for it; cite a price the analyst gives with an `analyst=` footnote (`[^a1]: analyst=analyst; title="price given in chat"; as_of=<now>`).
4. **Test the decision against the Thesis**, in a short table, each line cited:
   - action vs. verdict (a buy against a `hold` or `avoid` verdict is flagged);
   - price vs. the fair value range (upside or downside as a calc row);
   - every Kill criterion: still `clear`? any open urgent Update Proposal in `proposals/`?
   - levels vs. valuation (an entry level above fair value high, a stop inside the normal range, etc.).
   Put calculations in `calcs/<date>-decision-<action>.md`.
5. **Write the proposal**:

   ```yaml
   ---
   kind: decision-proposal
   company: <ID>
   action: <buy | add | hold | trim | sell | watch>
   size: "<as given>"
   price: { value: "<n>", currency: <ISO>, date: <YYYY-MM-DD>, cite: s1 }   # or null
   entry: { below: "<n>", currency: <ISO> }        # optional
   exit: { above: "<n>", stop: "<n>", currency: <ISO> }   # optional
   thesis: thesis.md
   thesis_version: <n>
   status: proposed
   written_by: agent
   ---
   ```

   Body: the rationale in the analyst's terms, referring to Pillars by id; the test table from step 4; anything that argues against the decision; the footnotes.
6. **Reply** with the test table and any flags, and ask the analyst to sign by moving the file to `decisions/<date>-<action>.md` with `kind: decision`, `status: signed`, `signed_by`, `signed_at`.
