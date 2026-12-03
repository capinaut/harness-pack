---
kind: thesis-proposal
company: EXB
issuer: { example: iss_exb }
mandate: mandates/banks-long-term-quality-value.md
status: accepted
verdict: buy
conviction: medium
valuation:
  method: Justified P/TBV = (ROTCE - g) / (COE - g), applied to TBVPS at 30.06.2026
  fair_value: { low: "12.94", high: "17.25", currency: EUR, per: share }
  price: { value: "12.65", currency: EUR, date: 2026-11-20, cite: s7 }
  cites: [c3, c4, c5]
pillars:
  - id: p1
    claim: "Fortress capital: CET1 stays above 14% and TCE/TA above 9% (now 16.2% and 11.00%)"
    cites: [s5, c1]
  - id: p2
    claim: "Compounding: ROTCE stays above 13% through the cycle (H1 2026 annualised 13.85%)"
    cites: [c2]
catalysts:
  - id: k1
    event: FY2026 annual report with the bond book fair value
    expected: 2027-04
kill_criteria:
  - id: x1
    condition: "CET1 below 13%, or adjusted CET1 after 100% of unrealised bond losses below 8.5% (Mandate kill-switch)"
    status: clear
  - id: x2
    condition: TCE/TA below 6% (Mandate kill-switch)
    status: clear
based_on:
  - notes/2026-11-21-capital-leverage-solvency.md
research_cutoff: 2026-11-21
written_by: agent
---

# EXB · Thesis proposal · 2026-11-21

> **Proposal, not a signed Thesis.** The analyst decides; thesis.md is untouched. (The analyst later set `status: accepted` and signed `thesis.md` version 1.)

The case in plain words: Example Bank carries a CET1 ratio of 16.2%[^s5] and tangible leverage of 11.00% TCE/TA[^c1], well above the Mandate's kill-switch levels. It earned an annualised 13.85% on tangible equity in H1 2026[^c2], just above the Mandate's 13% hurdle. At EUR 12.65[^s7] it trades at 1.10x tangible book[^c5], below the estimated justified range of EUR 12.94 to 17.25 per share[^c3][^c4].

## Mandate checks

| Check | Result | Source |
|---|---|---|
| Survivability kill-switch | pass on reported capital; adjusted CET1 not yet known | [^s5] |
| ROTCE above 13% | pass, narrowly (annualised) | [^c2] |
| P/TBV at or below justified | pass | [^c5] |
| Credit, funding, liquidity | not yet known: Playbooks not run | |

## Risks and what would change the verdict

- The bond book's fair-value gap could cut adjusted CET1 (x1).
- ROTCE rests on one half-year doubled; a weaker H2 would weaken p2.

## Open questions

- Credit quality and liquidity: run the remaining Banks Research v1 Playbooks.

## Contradictions

None found.

[^c1]: calc=calcs/2026-11-21-capital-leverage-solvency.md#c3; title="TCE/TA, 30.06.2026"
[^c2]: calc=calcs/2026-11-21-capital-leverage-solvency.md#c6; title="ROTCE H1 2026, annualised"
[^c3]: calc=calcs/2026-11-21-thesis-proposal.md#c3; title="Fair value, low"
[^c4]: calc=calcs/2026-11-21-thesis-proposal.md#c4; title="Fair value, high"
[^c5]: calc=calcs/2026-11-21-thesis-proposal.md#c5; title="Current P/TBV"
[^s5]: provider=example; doc=doc-exb-h1-2026; title="Example Bank H1 2026 interim report, capital adequacy"; issuer=iss_exb; page=8; section="Capital adequacy"; filed=2026-08-28; period="H1 2026"; period_end=2026-06-30; as_of=2026-11-21T06:00:00Z; licence="Example licence"; redistribution=restricted; origin=as_filed; tool=search_documents
[^s7]: provider=example; dataset=eod-prices; title="EXB closing price"; issuer=iss_exb; period=2026-11-20; as_of=2026-11-21T06:00:00Z; licence="Example exchange data"; redistribution=not_licensed; origin=as_filed; tool=get_prices
