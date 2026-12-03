---
name: comps
description: Build a peer comparison for one company: resolve the peers, pull the same metrics for the same periods from the Data Provider for each, compute multiples and ratios with a calculation trail, and cite every figure. Use when the user asks for comps, peers, relative valuation or a cross-company comparison.
argument-hint: <TICKER> [peer tickers…] [metrics]
---

# Comps

Writes `dossiers/<ID>/notes/<date>-comps.md` and `dossiers/<ID>/calcs/<date>-comps.md`.

## Ground rules

Follow the research folder's standing instructions (`AGENTS.md`). In short: cite every figure with a full source block footnote and every computed figure with its calc row; never convert, annualise or restate silently, and convert currencies only with `get_fx`; Data Provider tools first, web only for gaps and labelled.

Data Provider tools are named by protocol name (`resolve`, `get_facts`, …); your harness may prefix them with the connection name: `ceewire` (CEEWire: Central and Eastern Europe and Turkey) or `sec` (Capinaut EDGAR: US companies), as `mcp__ceewire__…` / `mcp__sec__…`, or `mcp__plugin_capinaut_ceewire__…` / `mcp__plugin_capinaut_sec__…` from the Capinaut plugin.

## Steps

1. **Peers.** Use the peers the user named. Otherwise propose 3–6 peers (same business, similar size, preferably the same Region) with a one-line reason each, and confirm with the user before pulling data. Never pick peers silently.
2. **Resolve** each company with `resolve` (ticker + MIC, ISIN or name) on the provider whose `describe_provider` Regions cover it (call `describe_provider` once on each connected provider; if unsure, try `resolve` on each); keep `issuer_id` and `listing_id` per provider. A peer the connected providers don't cover is listed as a gap; use the web for it only if the user agrees, labelled `provider=web`.
3. **Metrics.** Use the metrics the user named, else those the Playbook or Mandate cares about (for banks: P/TBV, ROTCE, CET1, NIM, cost/income; for others: EV/EBIT, P/E, revenue growth, margins, net debt/EBITDA). Write the metric definitions at the top of the note.
4. **Same periods, same basis.** For each company: `list_concepts` to find the matching concepts, then `get_facts` for the same fiscal periods (say when fiscal years end on different dates). Record the reporting basis (consolidated, IFRS or local GAAP). Never annualise a partial period silently: compare like periods or mark the annualisation in a calc row.
5. **Prices and shares.** With the `prices` capability, `get_prices` for each Listing on the same date (the research cutoff or the last common trading day). Share counts from `get_facts` or the filing, as of a stated date.
6. **Currency.** Keep each company's figures in its reported currency in the inputs. Ratios and multiples are currency-free when numerator and denominator share a currency. For absolute comparisons (market cap, revenue), convert to one currency (the user's choice, else `home_currency`) with `get_fx` at a stated date, each conversion a calc row citing the FX source.
7. **Calc file.** Every input in the Inputs table (one row per company, metric and period, citing its footnote), every ratio and multiple in the Calculations table, then the median and range of the peer set.
8. **Note**, front matter `kind: note`, `company: <ID>`, `playbook: comps`, `peers: [...]`, `research_cutoff`, `written_by: agent`, `status: draft`:
   - the comparison table (companies as rows, metrics as columns, each cell cited, mostly to calc rows);
   - where the company sits against the peer median, and why (cited);
   - data gaps, basis differences, timing differences;
   - `## Open questions`, `## Contradictions`, footnotes.
9. **Reply** with the comparison table and the file paths.
