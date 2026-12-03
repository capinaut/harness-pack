# Example research folder

A small, complete research folder in the Capinaut research folder format v0 ([FORMAT.md](../../FORMAT.md)).

**Everything here is fictional.** "Example Bank" (`EXB`), its figures, document ids and the provider `example` do not exist. The files show the shape of each object, not real research.

| File | Object |
|---|---|
| `capinaut.yaml` | Format marker and folder settings |
| `dossiers/EXB/dossier.md` | Dossier identity |
| `dossiers/EXB/notes/2026-11-21-capital-leverage-solvency.md` | Evidence note from one Playbook run |
| `dossiers/EXB/calcs/2026-11-21-capital-leverage-solvency.md` | Its calculation trail |
| `dossiers/EXB/proposals/2026-11-21-thesis-proposal.md` | Thesis proposal (agent) |
| `dossiers/EXB/calcs/2026-11-21-thesis-proposal.md` | The proposal's valuation calcs |
| `dossiers/EXB/thesis.md` | Signed Thesis, version 1 (analyst) |
| `dossiers/EXB/decisions/2026-11-25-buy.md` | Signed Decision (analyst) |
| `dossiers/EXB/field-notes/2026-11-28-management-call.md` | Field Note (analyst) |
| `dossiers/EXB/events.md` | Events log with position marker |
| `dossiers/EXB/proposals/2026-12-03-update-q3-capital.md` | Update Proposal from `/monitor` (agent) |
| `dossiers/EXB/model/README.md` | Model inputs |

`methods/` and `mandates/` are empty here; `capinaut init` fills them with the shipped Methods and Mandates. Check the folder with `node installer/bin/capinaut.js check examples/research`.
