---
kind: update-proposal
company: EXB
status: proposed
urgency: normal
against: thesis.md
against_version: 1
event:
  provider: example
  position: "000000000123-0006"
  occurred_at: 2026-12-01
  title: Q3 2026 interim report
  cite: s8
affects: [p1, x1]
changes:
  - field: kill_criteria.x1.status
    from: clear
    to: watch
written_by: agent
---

# EXB · Update Proposal · Q3 2026 capital

The Q3 2026 interim report shows the CET1 ratio at 14.1% at 30 September 2026[^s8], down from 16.2% at 30 June[^s5]. The report attributes the fall to loan growth and a one-off model change in risk weights[^s9].

- **p1 (fortress capital)** weakens: CET1 is now only 0.1 pp above the Pillar's 14% threshold.
- **x1 (CET1 below 13%)** is not hit, but the margin is 1.1 pp. Suggested status: `watch`.

No verdict change is proposed; the analyst may want to revisit size (Decision of 2026-11-25).

[^s5]: provider=example; doc=doc-exb-h1-2026; title="Example Bank H1 2026 interim report, capital adequacy"; issuer=iss_exb; page=8; section="Capital adequacy"; filed=2026-08-28; period="H1 2026"; period_end=2026-06-30; as_of=2026-11-21T06:00:00Z; licence="Example licence"; redistribution=restricted; origin=as_filed; tool=search_documents
[^s8]: provider=example; doc=doc-exb-q3-2026; title="Example Bank Q3 2026 interim report, capital adequacy"; issuer=iss_exb; page=7; section="Capital adequacy"; filed=2026-12-01; period="9M 2026"; period_end=2026-09-30; as_of=2026-12-03T07:00:00Z; licence="Example licence"; redistribution=restricted; origin=as_filed; tool=read_document
[^s9]: provider=example; doc=doc-exb-q3-2026; title="Example Bank Q3 2026 interim report, management commentary"; issuer=iss_exb; page=3; section="Capital"; char_start=410; char_end=702; filed=2026-12-01; as_of=2026-12-03T07:00:00Z; licence="Example licence"; redistribution=restricted; origin=as_filed; tool=read_document
