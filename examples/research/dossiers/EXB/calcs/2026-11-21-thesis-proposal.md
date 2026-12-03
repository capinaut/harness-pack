---
kind: calcs
company: EXB
note: proposals/2026-11-21-thesis-proposal.md
research_cutoff: 2026-11-21
---

# Calculation trail: EXB · Thesis proposal · 2026-11-21

## Inputs

| id | input | value | unit | period | source |
|---|---|---:|---|---|---|
| i1 | TBVPS | 11.50 | EUR per share | 2026-06-30 | [^c7] |
| i2 | Closing price | 12.65 | EUR per share | 2026-11-20 | [^s7] |
| i3 | Sustainable ROTCE | 13% | % | through the cycle | assumption: H1 2026 annualised ROTCE was 13.85%; rounded down for a normal credit cost |
| i4 | Long-term growth g | 4% | % | long term | assumption: nominal GDP growth proxy |
| i5 | Cost of equity, low | 10% | % | | assumption: range used by the Mandate's Valuation Playbook |
| i6 | Cost of equity, high | 12% | % | | assumption: low end plus 2 pp country premium |

## Calculations

| id | what | formula | result | unit |
|---|---|---|---:|---|
| c1 | Justified P/TBV at low cost of equity | (i3 - i4) / (i5 - i4) | 1.50 | x (estimate) |
| c2 | Justified P/TBV at high cost of equity | (i3 - i4) / (i6 - i4) | 1.13 | x (estimate) |
| c3 | Fair value, low | c2 * i1 | 12.94 | EUR per share (estimate) |
| c4 | Fair value, high | c1 * i1 | 17.25 | EUR per share (estimate) |
| c5 | Current P/TBV | i2 / i1 | 1.10 | x |

[^c7]: calc=calcs/2026-11-21-capital-leverage-solvency.md#c7; title="TBVPS, 30.06.2026"
[^s7]: provider=example; dataset=eod-prices; title="EXB closing price"; issuer=iss_exb; period=2026-11-20; as_of=2026-11-21T06:00:00Z; licence="Example exchange data"; redistribution=not_licensed; origin=as_filed; tool=get_prices
