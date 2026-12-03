---
kind: note
company: EXB
method: Banks Research v1
playbook: Capital, Leverage & Solvency
research_cutoff: 2026-11-21
written_by: agent
harness: claude-code
model: claude-opus-5-5
status: reviewed
---

# EXB · Capital, Leverage & Solvency · 2026-11-21

## Solvency & Capital Score: 7/10

Capital is comfortably above requirements and tangible leverage is moderate, but the bond book's fair value is not disclosed in the half-year report.

## Capital Summary Table

| Metric | 30.06.2026 | Basis | Source |
|---|---:|---|---|
| CET1 ratio (reported) | 16.2% | reported | [^s5] |
| Adjusted CET1 (after unrealised bond losses) | not computable | n/a | see Open questions |
| TCE/TA | 11.00% | computed | [^c3] |
| ROTCE, H1 2026 annualised | 13.85% | computed, annualised | [^c6] |
| TBVPS | EUR 11.50 | computed | [^c7] |

Tangible common equity was EUR 1,150.0m at 30 June 2026[^c1], up from EUR 1,102.0m at the end of 2025[^c4]. The bank reports a CET1 ratio of 16.2%[^s5], about 5.7 pp above an estimated requirement of 10.5%[^c8]; the requirement is an assumption because the bank's requirement letter was not found.

## Shadow Balance Sheet Analysis

The interim report states that held-to-collect bonds are carried at amortised cost but gives their fair value only annually[^s6]. The latest disclosed gap (end-2025) was not retrieved in this run.

## Capital Flexibility Assessment

Annualised ROTCE of 13.85%[^c6] is the H1 profit doubled; H2 may differ. Retained earnings growth outpacing balance sheet growth would support dividends, but this run did not compute RWA growth.

## Suggested Thesis implications

Capital supports a "fortress" Pillar if the bond book's fair-value gap is small. Run `/thesis EXB` after the other Banks Research v1 Playbooks.

## Open questions

- Fair value of the amortised-cost bond book at 30.06.2026 (not in the interim report).
- The bank's own CET1 requirement including Pillar 2.

## Contradictions

None found.

[^c1]: calc=calcs/2026-11-21-capital-leverage-solvency.md#c1; title="TCE, 30.06.2026"
[^c3]: calc=calcs/2026-11-21-capital-leverage-solvency.md#c3; title="TCE/TA, 30.06.2026"
[^c4]: calc=calcs/2026-11-21-capital-leverage-solvency.md#c4; title="TCE, 31.12.2025"
[^c6]: calc=calcs/2026-11-21-capital-leverage-solvency.md#c6; title="ROTCE H1 2026, annualised"
[^c7]: calc=calcs/2026-11-21-capital-leverage-solvency.md#c7; title="TBVPS, 30.06.2026"
[^c8]: calc=calcs/2026-11-21-capital-leverage-solvency.md#c8; title="CET1 headroom (estimate)"
[^s5]: provider=example; doc=doc-exb-h1-2026; title="Example Bank H1 2026 interim report, capital adequacy"; issuer=iss_exb; page=8; section="Capital adequacy"; filed=2026-08-28; period="H1 2026"; period_end=2026-06-30; as_of=2026-11-21T06:00:00Z; licence="Example licence"; redistribution=restricted; origin=as_filed; tool=search_documents
[^s6]: provider=example; doc=doc-exb-h1-2026; title="Example Bank H1 2026 interim report, accounting policies"; issuer=iss_exb; page=15; section="Note 2 Basis of preparation"; char_start=1204; char_end=1530; filed=2026-08-28; as_of=2026-11-21T06:00:00Z; licence="Example licence"; redistribution=restricted; origin=as_filed; tool=read_document
