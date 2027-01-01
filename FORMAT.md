# Capinaut research folder format v0 and citation syntax v0

**Version 0 (draft).** Status: normative for Harness Pack 0.x. The Capinaut workspace adopts or imports this format so that Harness Pack users migrate without doing anything (Capinaut founding spec §6.2). The reference was the #484 prototype's `pack/`, which ran the owner's Playbooks on three companies.

The key words MUST, SHOULD and MAY are used as in RFC 2119. Domain terms (Dossier, Thesis, Mandate, Method, Playbook, Pillar, Catalyst, Kill criterion, Decision, Event, Field Note, Update Proposal) are used as in the Capinaut glossary.

A conforming folder can be checked with `capinaut check <folder>` (the [Harness Pack installer](README.md)). The checker implements the grammar below; where the two disagree, this document wins and the checker has a bug.

---

## 1. Folder layout

A **research folder** is one directory, usually a git repository, holding one analyst's research:

```text
<research folder>/
├── capinaut.yaml              format marker and folder settings (§1.1)
├── AGENTS.md                  standing instructions for the agent (from instructions/AGENTS.md)
├── CLAUDE.md                  "@AGENTS.md" so Claude Code reads the same instructions
├── .claude/settings.json      Claude Code permission rules enforcing §5 (optional)
├── methods/                   the analyst's Methods (read-only for the agent)
│   ├── <method-slug>.md
│   └── playbooks/<playbook-slug>.md
├── mandates/<mandate-slug>.md the analyst's Mandates (read-only for the agent)
├── notes/                     the analyst's own notes (read-only for the agent)
└── dossiers/
    └── <DOSSIER-ID>/          one folder per Dossier (§2)
```

`<DOSSIER-ID>` is a stable folder name for the company. It SHOULD be the primary ticker in capitals (`MICB`, `VAKBN`). When tickers clash across exchanges, append the MIC: `ABC-XWAR`. The id never changes, even if the ticker does; `dossier.md` records the current identifiers.

All files are UTF-8 Markdown with optional YAML front matter. Front matter MUST start on the file's first line with `---` and end with a line `---`. Dates are ISO 8601 (`2026-11-21`), times are UTC (`2026-11-21T09:30:00Z`).

### 1.1 `capinaut.yaml`

```yaml
format: capinaut-research-folder/0   # required, exact string
home_currency: EUR                   # the analyst's reporting currency (conversions only on request)
research_cutoff: null                # optional ISO date; when set, the agent treats it as "today"
analyst: A. Analyst                  # optional name or handle, written to signed_by on signing
```

Unknown keys MUST be preserved by tools.

## 2. The Dossier folder

```text
dossiers/<DOSSIER-ID>/
├── dossier.md                 identity and coverage (§2.1)
├── thesis.md                  the signed, live Thesis (§3). Analyst only.
├── history/thesis-v<N>.md     earlier signed versions. Analyst only.
├── drafts/                    the analyst's unsigned drafts (§3.7). Analyst only.
├── notes/                     evidence notes, one per Playbook run or topic (§2.2)
├── calcs/                     calculation trail, one file per note (§4.4)
├── proposals/                 everything the agent proposes (§3.2–§3.4)
├── decisions/                 signed Decision records (§3.5). Analyst only.
├── field-notes/               Field Notes (§2.3). Analyst only.
│   └── private/               Field Notes the agent must never read
├── events.md                  events log and position markers (§2.4)
├── memos/                     exported investment memos (§2.5)
└── model/                     the Model: notebooks, spreadsheets, their inputs (§2.6)
```

A folder that is not needed yet MAY be absent. Tools MUST create it when they first write into it.

File names inside `notes/`, `calcs/`, `proposals/`, `decisions/`, `field-notes/` and `memos/` are `<YYYY-MM-DD>-<slug>.md`, where the date is the research cutoff (or today) of the run that wrote the file and `<slug>` is lower-case ASCII letters, digits and hyphens. A note and its calc file share the same file name. In `decisions/` the date is the day the analyst decided (§3.5).

### 2.1 `dossier.md`

```yaml
---
kind: dossier
id: MICB
name: B.C. "Moldindconbank" S.A.
issuer:                      # identifiers as each provider echoes them
  lei: 254900XXXXXXXXXXXXXX
  ceewire: iss_01HXYZ        # provider id → that provider's issuer_id
listings:
  - mic: XMOL
    ticker: MICB
    isin: MD14MICB1008
    ceewire: lst_01HXYZ      # provider id → that provider's listing_id
coverage: active             # active | dropped
mandates:
  - mandates/banks-long-term-quality-value.md
---
```

Free prose MAY follow. The agent MAY create `dossier.md` and fill identifiers from `resolve`/`get_issuer`; the analyst owns `coverage` and `mandates`. The first entry of `mandates` is the **primary** Mandate (§3.1). Starting a Thesis draft under a Mandate that isn't listed adds it at the end.

### 2.2 Evidence notes (`notes/`)

```yaml
---
kind: note
company: MICB
method: Banks Research v1            # when run from a Method
playbook: Capital, Leverage & Solvency
research_cutoff: 2026-11-21
written_by: agent                    # agent | analyst
harness: claude-code                 # optional
model: claude-opus-5-5               # optional
status: draft                        # draft | reviewed (the analyst marks reviewed)
---
```

The body follows the Playbook's structure, cites every figure (§4), and ends with these sections in this order: `## Open questions`, `## Contradictions` (always present; "None found." when empty), then the footnote definitions.

### 2.3 Field Notes (`field-notes/`)

```yaml
---
kind: field-note
company: MICB
date: 2026-11-28
type: meeting            # meeting | call | channel-check | site-visit | other
source: typed            # typed | voice (then audio: <path> keeps the recording as the source)
---
```

A Field Note is an Event the analyst enters. It never goes to a Data Provider. Field Notes the analyst marks "never send to the agent" live in `field-notes/private/`, which the agent MUST NOT read (Claude Code enforces this with a `Read` deny rule, §5.1). Agents cite a Field Note with a `note=` footnote (§4.3).

### 2.4 Events log (`events.md`)

The events log records what monitoring has seen, and where to resume.

```yaml
---
kind: events-log
company: MICB
positions:                         # one entry per provider and Region with the events capability
  - provider: ceewire
    region: cee-tr
    cursor: "000001734567-0042"    # next_cursor from list_events, opaque
    saved_at: 2026-12-03T07:00:00Z
filings_checked_through:           # fallback for providers without the events capability
  - provider: capinaut-sec
    date: 2026-12-02
reference_date: 2026-11-21         # the reference view's date; where monitoring started
---

| checked_at | provider | position / filing | occurred | kind | title | classification | proposal |
|---|---|---|---|---|---|---|---|
| 2026-12-03 | ceewire | 000001734567-0041 | 2026-12-01 | filing | Q3 2026 interim report | weakens p2 | proposals/2026-12-03-update-q3-margin.md |
```

- `cursor` MUST be stored exactly as returned in `next_cursor`. It is opaque and MUST NOT be parsed.
- Monitoring appends one row per item checked, including items classified `no impact`. Classifications are: `no impact`, `supports <pillar id>`, `weakens <pillar id>`, `hits <kill criterion id>`, `moves <catalyst id>`, `new information`.
- The agent MAY write `events.md` (it is the monitor's working state, not a conclusion).

### 2.5 Memos (`memos/`)

An investment memo exported from the signed Thesis and its cited notes:

```yaml
---
kind: memo
company: MICB
thesis_version: 3
exported_at: 2026-12-03
---
```

Footnotes keep their full source blocks (§4.5).

### 2.6 Model (`model/`)

Any Model form: Jupyter notebooks, `.xlsx`, CSV inputs. `model/README.md` SHOULD list every input with its citation in the same table form as a calc file's inputs (§4.4). Every input is sourced or marked as an assumption.

---

## 3. Thesis, proposals and decisions

### 3.1 `thesis.md`: the signed Thesis

`thesis.md` holds the one live Thesis of the Dossier for one Mandate: YAML front matter with the structured fields, then free prose. Only the analyst creates or edits it. A Dossier followed under several Mandates uses `thesis.md` for the primary Mandate and `thesis-<mandate-slug>.md` for the others, where `<mandate-slug>` is the Mandate's file name without `.md`; everything below applies to each. Once a Thesis is signed its file name doesn't change, so Decisions that name it stay valid: if `mandates` is reordered later, the `mandate` field in the file says which Mandate it is for.

```yaml
---
kind: thesis
company: MICB
issuer:
  ceewire: iss_01HXYZ
mandate: mandates/banks-long-term-quality-value.md
status: signed                     # thesis.md is always signed
version: 3                         # +1 on every signature
verdict: hold                      # strong-buy | buy | accumulate | hold | trim | sell | avoid
conviction: low                    # low | medium | high
valuation:
  method: Justified P/TBV = (ROTCE − g) / (COE − g)
  fair_value: { low: "1264", high: "1724", currency: MDL, per: share }
  price: { value: "1350", currency: MDL, date: 2026-11-21, cite: s9 }
  cites: [c11, c12]
pillars:
  - id: p1
    claim: TCE/TA stays above 12% and the total capital ratio above 18%
    cites: [c3, w1]
catalysts:
  - id: k1
    event: FY2026 annual report
    expected: 2027-04-30
kill_criteria:
  - id: x1
    condition: Adjusted CET1 after 100% of unrealised bond losses below 8.5%
    status: clear                  # clear | watch | triggered
objection:                         # the best argument against the verdict
  text: Deposits reprice faster than loans, so the margin that supports ROTCE is already gone
  cites: [s4]
questions:                         # what the agent asked, and what the analyst answered
  - id: q1
    question: Is a 13.8% ROTCE without one-off gains enough for this verdict?
    assumed: Yes, because it clears the Mandate's 13% hurdle
    changes_verdict: true          # another answer could change the verdict
    answer: Yes at this price. I would want 15% to add.
    status: answered               # answered | skipped | open
    answered_at: 2026-11-24
based_on:
  - notes/2026-11-21-capital-leverage-solvency.md
  - proposals/2026-11-21-thesis-proposal.md
research_cutoff: 2026-11-21
signed_by: analyst                 # who signed (a name or handle)
signed_at: 2026-11-24T16:05:00Z
citations_at_signing: { broken: 0, to_check: 0, unreachable: 0, cannot_check: 19 }
---
```

| Field | Required | Content |
|---|---|---|
| `kind` | yes | `thesis` |
| `company` | yes | The Dossier id |
| `issuer` | no | Provider id → `issuer_id`, as in `dossier.md` |
| `mandate` | yes | Path of the Mandate file, relative to the research folder |
| `status` | yes | `signed` |
| `version` | yes | Integer, starting at 1 |
| `verdict` | yes | One of `strong-buy`, `buy`, `accumulate`, `hold`, `trim`, `sell`, `avoid` |
| `conviction` | no | `low`, `medium` or `high` |
| `valuation` | yes | `method` (text); `fair_value` (`low`, `high`, `currency`, `per`) or `null` with a reason in prose; `price` (`value`, `currency`, `date`, `cite`) or `null`; `cites` |
| `pillars` | yes | List of `{id, claim, cites}`. Ids `p1`, `p2`, … counted per Thesis and never reused in any of its versions |
| `catalysts` | yes | List of `{id, event, expected, cites?}`. Ids `k1`, `k2`, …; `expected` is a date, a month (`2027-04`) or text |
| `kill_criteria` | yes | List of `{id, condition, status, cites?}`. Ids `x1`, `x2`, …; `status` is `clear`, `watch` or `triggered` |
| `objection` | no | `{text, cites?}`: the strongest argument against the verdict that could be right today. A Kill criterion is a testable condition; this is an argument |
| `questions` | no | List of `{id, question, assumed?, changes_verdict?, answer?, status, answered_at?}`. Ids `q1`, `q2`, …; `assumed` is what the agent took as the answer while drafting; `status` is `answered`, `skipped` or `open`. Skipped and open questions are kept, and all of them carry over to the next version |
| `based_on` | yes | Paths, relative to the Dossier folder, of the notes and proposals the Thesis rests on |
| `research_cutoff` | no | The date up to which the research looked, normally the date of the session that drafted it. It isn't the date of the newest evidence. Monitoring treats later Events as new |
| `signed_by`, `signed_at` | yes | Who signed (`analyst` in `capinaut.yaml` when set) and when |
| `citations_at_signing` | no | How many citations had a problem when it was signed: `broken`, `to_check`, `unreachable` (the provider didn't answer) and `cannot_check` (a dataset, web page or reported figure with no passage to compare) |

Numbers in front matter are strings, so that `1,264.50` or `"0.0415"` survive YAML. `cites` lists hold footnote labels (without `[^` `]`) defined in the prose part of the same file.

The prose below the front matter is the case in plain words, the main risks and what would change the verdict, with every figure cited (§4).

**Signing.** The analyst signs by writing `thesis.md` from their draft (§3.7) or straight from a proposal, setting `status: signed`, `version` (previous + 1), `signed_by` and `signed_at`. Before overwriting, the previous `thesis.md` is moved to `history/thesis-v<previous version>.md` unchanged (`history/thesis-<mandate-slug>-v<previous version>.md` for another Mandate's Thesis). Git history MAY be used in addition, never instead. The proposal it came from gets `status: accepted`, however much the analyst edited it.

A tool that signs for the analyst:
- MUST refuse when there is no `mandate`, no `verdict`, no Pillar, no Kill criterion or no `valuation` (a `null` `fair_value` with the reason in prose counts as a valuation);
- MUST NOT refuse because of citations. It MUST show the analyst which are broken, to check or unreachable, and get an explicit confirmation before signing with them. It records the counts in `citations_at_signing`;
- SHOULD warn when `objection` is empty, when the signed version changed since the draft began, or when the prose states a different verdict or conviction than the front matter.

### 3.2 Thesis proposals (`proposals/<date>-thesis-proposal-<mandate-slug>.md`)

Same front matter as §3.1 with these differences: `kind: thesis-proposal`; `status: proposed`; no `version`, `signed_by` or `signed_at`; no `citations_at_signing`; optional `against_version` (the signed version it would replace) and `written_by: agent`. The agent MUST NOT set `status` to anything but `proposed`. The analyst records the outcome by setting `status` to `accepted` or `dismissed` (and signing `thesis.md` if accepted), with an optional `dismiss_reason`.

The file name always carries the Mandate, even when the Dossier has only one. Readers MUST also accept the older name `<date>-thesis-proposal.md`; its `mandate` field says which Mandate it is for.

The agent also writes:
- `objection`, always;
- `questions`, always: everything it needs the analyst to decide or look up, with `status: open`, `assumed` and `changes_verdict`. It finishes the proposal on those assumptions instead of waiting for an answer. The list is empty when there is nothing to ask. A question MUST NOT appear only in the chat reply. When it revises a signed Thesis, it copies the earlier questions with their answers, reads them, and doesn't ask the same thing again;
- `suggested: true` on every Pillar or Kill criterion whose threshold it chose itself, instead of taking it from the Mandate or the analyst. Editing or confirming the item removes the flag, and signing accepts and removes any that are left.

### 3.3 Update Proposals (`proposals/<date>-update-<slug>.md`)

A suggested change to a signed Thesis (or to a Thesis proposal not yet signed) after an Event:

```yaml
---
kind: update-proposal
company: MICB
status: proposed                   # proposed | accepted | dismissed (analyst sets the last two)
urgency: normal                    # normal | urgent (urgent when a kill criterion may be hit)
against: thesis.md                 # file the change applies to
against_version: 3                 # its version (omit for an unsigned proposal)
event:
  provider: ceewire
  position: "000001734567-0041"    # or document_id for a filing found by list_filings
  occurred_at: 2026-12-01
  title: Q3 2026 interim report
  cite: s1
affects: [p2, x1]                  # pillar, catalyst and kill criterion ids
changes:                           # field-level edits the analyst can apply
  - field: kill_criteria.x1.status
    from: clear
    to: watch
  - field: verdict
    from: hold
    to: trim
written_by: agent
---
```

The body gives the evidence (cited) and the reasoning, in a few paragraphs. "No impact" outcomes are not proposals; they are rows in `events.md`.

### 3.4 Decision proposals (`proposals/<date>-decision-<action>.md`)

Same front matter as a Decision record (§3.5) with `kind: decision-proposal` and `status: proposed`, and no `signed_by`, `signed_at` or `citations_at_signing`. The outcome is recorded as in §3.2.

### 3.5 Decision records (`decisions/<date>-<action>.md`)

```yaml
---
kind: decision
company: MICB
action: buy                        # buy | add | hold | trim | sell | watch
size: "2% of portfolio"            # text: weight, amount or share count
price: { value: "1350", currency: MDL, date: 2026-11-25, cite: s1 }
entry: { below: "1400", currency: MDL }   # optional levels
exit: { above: "1720", stop: "1100", currency: MDL }
thesis: thesis.md
thesis_version: 3                  # the signed version acted on
status: signed
signed_by: analyst
signed_at: 2026-11-25T10:00:00Z
citations_at_signing: { broken: 0, to_check: 0, unreachable: 0, cannot_check: 14 }   # optional, as in §3.1
replaces: decisions/2026-11-24-buy.md   # optional: the Decision this one corrects
---
```

The body is the rationale, citing the Thesis Pillars by id and any figures (§4). Only the analyst writes `decisions/`.

- **Date:** the date in the file name is the day the analyst decided, which may be earlier than `signed_at`. A second Decision with the same action on the same day gets `-2`, then `-3`.
- **Thesis:** every action needs a signed Thesis, and `thesis_version` is the version live when the Decision is signed. Only `watch` may be logged without one: `thesis` then names the newest Thesis proposal, and `thesis_version` is left out.
- **Signing:** a tool that signs for the analyst MUST refuse a Decision with no `action`, no reason in the body, or no `size`. `hold` and `watch` need no `size`.
- **Against the verdict:** a Decision that goes against the Thesis's verdict is allowed. A tool that signs for the analyst SHOULD warn about it. Citations are handled as in §3.1.
- **Corrections:** a signed Decision is never edited and has no versions. A mistake is corrected with a new Decision that names the old one in `replaces`. The old file stays, and tools show it as replaced.

### 3.6 Methods and Mandates

`methods/<method-slug>.md`:

```yaml
---
kind: method
name: Banks Research v1
depth: full                        # small | full
sector: banks                      # optional hint
default_mandate: mandates/banks-long-term-quality-value.md
playbooks:                         # run in this order
  - playbooks/bank-capital-leverage-solvency.md
  - playbooks/bank-credit-asset-quality.md
---
```

Playbook paths are relative to `methods/`. A Playbook file has front matter `kind: playbook`, `name`, optional `theme`, and the Playbook prompt as its body. `mandates/<mandate-slug>.md` has front matter `kind: mandate`, `name` and the lens as its body.

### 3.7 The analyst's drafts (`drafts/`)

An unsigned draft is the analyst's own work in progress. The agent MAY read it and MUST NOT write it.

| File | Content |
|---|---|
| `drafts/thesis-<mandate-slug>.md` | The draft of the next Thesis version for one Mandate. At most one per Dossier and Mandate |
| `drafts/decision-<date>-<action>.md` | The draft of one Decision |

A draft has the front matter of the file it will become, with `kind: thesis-draft` or `kind: decision-draft`, `status: draft`, and no `signed_by`, `signed_at` or `citations_at_signing`. Fields MAY be missing until it is signed. It may also have:
- `from_proposal`: the proposal it was made from, relative to the Dossier folder. The proposal itself stays as the agent wrote it, apart from its `status`;
- `against_version`: the signed Thesis version it started from.

Signing removes the draft. Discarding it leaves the proposal `proposed`. A new proposal never changes an existing draft.

---

## 4. Citation syntax v0

Every figure and every factual claim in a note, proposal, Thesis, Decision or memo carries an inline footnote marker. The footnote holds a **source block**: the provider's `source` block from the Data Provider Protocol, flattened into `key=value` fields in a fixed order.

### 4.1 Markers

```markdown
Net interest margin fell to 4.1%[^s12] while deposits grew 9.8%[^c4].
```

- A marker is `[^<label>]` placed directly after the figure or claim, before punctuation.
- `<label>` matches `[A-Za-z0-9][A-Za-z0-9_-]*`, unique within the file. Labels SHOULD use these prefixes: `s` provider source, `w` web, `n` analyst note or Field Note, `a` the analyst's own statement, `c` calculation, `x` other.
- Several sources: `4.1%[^s12][^s13]`.
- Every marker MUST have exactly one definition in the same file, and every definition SHOULD be used. Bare tool-citation tokens such as `[cite-7]` MUST NOT appear.

### 4.2 Footnote definitions

```text
definition   = "[^" label "]:" SP field *( ";" SP field ) [ ";" ]
field        = key "=" value
key          = lower-case letter *( lower-case letter / digit / "_" )
value        = bare / quoted / backticked
bare         = 1*( any character except ";" DQUOTE "`" and line breaks ), trimmed
quoted       = DQUOTE *( any character except DQUOTE and "\" / "\" DQUOTE / "\\" ) DQUOTE
backticked   = "`" *( any character except "`" ) "`"
```

- Definitions sit at the end of the file, one per line. A long definition MAY continue on following lines indented by four spaces (standard Markdown footnote continuation); a parser joins them with one space.
- Keys MUST appear in the order of the tables below. A key MUST NOT repeat. Keys starting with `x_` are extensions and go last; parsers MUST ignore extensions they don't know.
- Values that contain `;`, a double quote, or leading/trailing spaces MUST be quoted. JSON values (e.g. `inputs`) SHOULD be backticked.

The **first key decides the kind of source**: `provider`, `note`, `analyst` or `calc`.

### 4.3 The four kinds of source block

**Provider source** (first key `provider`): from a Data Provider tool result, or from the web.

| # | Key | Required | From the protocol `source` block |
|---|---|---|---|
| 1 | `provider` | yes | `provider` (e.g. `ceewire`, `capinaut-sec`); `web` for a web page not served by a provider |
| 2 | `doc` | one of `doc`, `url`, `dataset` | `document_id` |
| 3 | `url` | ″ | `url` (required for `provider=web`) |
| 4 | `dataset` | ″ | `dataset` (prices, FX) |
| 5 | `title` | SHOULD | `title`: document title, or a short description |
| 6 | `issuer` | no | `issuer_id`, or the ticker for `web` |
| 7–16 | `page`, `page_end`, `section`, `table`, `row`, `column`, `cell`, `char_start`, `char_end`, `chunk_id` | when the element comes from a document | the `locator` fields, each as its own key, finest available |
| 17 | `filed` | when known | `filed_at` |
| 18 | `period` | when known | `period.label` (`FY2025`, `H1 2026`); add `period_end` when the label is ambiguous |
| 19 | `period_end` | no | `period.end` |
| 20 | `concept` | for facts | the fact's concept (e.g. `ifrs-full:Revenue`) |
| 21 | `as_of` | yes | `as_of`; for `web`, when the page was accessed |
| 22 | `licence` | no | `licence.name` |
| 23 | `redistribution` | yes | `licence.redistribution`: `allowed`, `restricted`, `not_licensed`, `unknown` (`web`: usually `unknown`) |
| 24 | `origin` | yes | `origin.kind`: `as_filed`, `extracted`, `computed`, `translated` |
| 25 | `method` | for `extracted`, `computed`, `translated` | `origin.method` |
| 26 | `inputs` | for `computed` | `origin.inputs`, as backticked JSON |
| 27 | `from_lang` | for `translated` | `origin.from_language` |
| 28 | `to_lang` | for `translated` | `origin.to_language` |
| 29 | `tool` | no | the tool call that returned it, e.g. `get_facts` |

Example: an extracted fact and a web source.

```markdown
[^s3]: provider=ceewire; doc=doc_01J9Q4M2X8EXAMPLE; title="MICB Semi-Annual Report H1 2026, F 01.01"; issuer=iss_01HXYZ; page=6; table="F 01.01"; row=380; filed=2026-09-01; period="H1 2026"; period_end=2026-06-30; concept=finrep:F01.01.380; as_of=2026-11-21T06:00:00Z; licence="CEEWire subscription"; redistribution=restricted; origin=extracted; method=ceewire-pdf-tables-v3; tool=get_facts
[^w1]: provider=web; url=https://bnm.md/ro/content/bancile-licentiate-din-republica-moldova; title="NBM, licensed banks: key indicators"; issuer=MICB; row="Moldindconbank"; period=2026-07; as_of=2026-12-02T10:14:00Z; redistribution=unknown; origin=extracted; method="claude-opus-5-5 page summary"
```

Rules for provider sources:
- Copy fields **from the tool result's `source` block**. Never invent a `doc`, locator or date. When a field is unknown, omit it; never write a placeholder.
- A model-written summary of a filing is `origin=computed` (or `translated`), never `as_filed`.
- For `provider=web`: `origin=as_filed` only for text quoted verbatim from the page; a figure read by a model from a page is `extracted` with `method`.

**Analyst note or Field Note** (first key `note`):

| # | Key | Required | Content |
|---|---|---|---|
| 1 | `note` | yes | Path relative to the research folder (`notes/…`, `dossiers/MICB/field-notes/…`) |
| 2 | `title` | SHOULD | Note title |
| 3 | `section` | no | Heading or table the figure comes from |
| 4 | `updated` | SHOULD | The note's own date or last-updated date |
| 5 | `origin` | yes | `as_filed` when quoted, `extracted` when read by a model, `computed` |

```markdown
[^n1]: note=notes/doverie-dividends-from-moldindconbank.md; title="Doverie: dividends from Moldindconbank"; section="dividend table"; updated=2026-06-05; origin=as_filed
```

An analyst note is evidence with a date, not a primary source: where a figure could come from a provider, the provider is cited.

**The analyst's own statement** (first key `analyst`): a figure or judgement the analyst gave directly (in the conversation, by hand), with no document behind it.

| # | Key | Required | Content |
|---|---|---|---|
| 1 | `analyst` | yes | Who said it (a name or handle, or `analyst`) |
| 2 | `title` | SHOULD | What it is ("entry price given in chat") |
| 3 | `as_of` | yes | When it was given |

```markdown
[^a1]: analyst=analyst; title="position size given in chat"; as_of=2026-11-25T09:40:00Z
```

**Calculation** (first key `calc`):

| # | Key | Required | Content |
|---|---|---|---|
| 1 | `calc` | yes | `calcs/<file>.md#<id>`, relative to the Dossier folder; `<id>` is a calc row (`c3`) or an input row (`i7`) |
| 2 | `title` | no | What was computed |

```markdown
TCE/TA was 15.8%[^c3].

[^c3]: calc=calcs/2026-11-21-capital-leverage-solvency.md#c3; title="TCE/TA, 30.06.2026"
```

Every figure the agent computes (ratios, growth rates, sums, conversions, annualisations, per-share values) MUST cite its calc row. A computed figure MUST NOT cite the provider sources of its inputs directly.

### 4.4 Calc files (`calcs/<file>.md`)

```markdown
---
kind: calcs
company: MICB
note: notes/2026-11-21-capital-leverage-solvency.md
research_cutoff: 2026-11-21
---

## Inputs

| id | input | value | unit | period | source |
|---|---|---:|---|---|---|
| i1 | Total equity | 7,333,157,383 | MDL | 2026-06-30 | [^s2] |
| i26 | Capital conservation buffer | 2.5% | % | 2026 | assumption: Basel III standard rate; Moldovan rate not verified |

## Calculations

| id | what | formula | result | unit |
|---|---|---|---:|---|
| c1 | Tangible common equity | i1 - i3 - i4 | 7,211,267,592 | MDL |
| c3 | TCE/TA | c1 / c2 | 15.83% | % |

## Code

(optional: any code run, and its output, verbatim)

[^s2]: provider=ceewire; doc=…; …
```

- Two tables, in this order: **Inputs** (`id`, `input`, `value`, `unit`, `period`, `source`) and **Calculations** (`id`, `what`, `formula`, `result`, `unit`). Extra columns MAY follow.
- Input ids are `i<N>`, calc ids `c<N>` with an optional letter suffix (`c14a`). Ids are unique within the file and never renumbered.
- `source` is either footnote markers defined **in the calc file itself**, so the file stands alone, or `assumption: <reason>`. An input that is a figure from another calc file is cited with a `calc=` footnote.
- `value` and `result` are written as reported, with the unit or currency in `unit` (`MDL`, `MDL m`, `%`, `x`, `shares`). The scale goes in `unit` (`MDL m`), never silently into the number.
- `formula` uses ids, decimal numbers, `+ - * / ^ ( )`, and the functions `min`, `max`, `abs`, `avg`, `sum`, `sqrt`, `ln`, `exp`. It is written so that a machine can re-run it later; free-text explanation goes in `what`.
- Results that rest on an assumption carry `(estimate)` in `unit`.
- A link `calcs/<file>.md#c3` resolves to the row of either table whose `id` cell is `c3`.

### 4.5 Copying citations between files

When text moves from one file to another (Thesis from a proposal, memo from notes), its footnotes move with it, full source blocks included. Labels that would clash are renamed by prefixing (`s3` from the second note becomes `n2-s3`); the source block itself is never changed. `calc=` paths stay valid because they are relative to the Dossier folder.

---

## 5. Who writes what

| Path | Agent | Analyst |
|---|---|---|
| `capinaut.yaml`, `AGENTS.md`, `CLAUDE.md` | read | read, write |
| `methods/**`, `mandates/**`, `notes/**` (top level) | read | read, write |
| `dossiers/*/dossier.md` | create, fill identifiers | read, write |
| `dossiers/*/notes/**`, `calcs/**`, `model/**`, `memos/**` | read, write | read, write |
| `dossiers/*/proposals/**` | read, write (always `status: proposed`) | read, set `status` |
| `dossiers/*/events.md` | read, write | read, write |
| `dossiers/*/thesis*.md`, `history/**`, `drafts/**`, `decisions/**` | read | read, write |
| `dossiers/*/field-notes/**` | read | read, write |
| `dossiers/*/field-notes/private/**` | **none** | read, write |

Rules:
1. **Agent proposes, analyst signs.** The agent writes only proposals. It never creates or edits `thesis.md`, `thesis-*.md`, `history/`, `drafts/` or `decisions/`, and never sets a proposal's `status` past `proposed`. A change the agent wants in a signed file is an Update Proposal.
2. When a write is refused (a permission rule, a read-only file), the agent stops and reports it. It never routes around the rule (another path, a shell command, a different tool).
3. Every file the agent writes says so: `written_by: agent` in front matter (notes, proposals) or by its location (`calcs/`, `events.md`).

### 5.1 Claude Code permission rules

`capinaut init` writes `.claude/settings.json` that enforces the table for Claude Code. Every path rule MUST be **anchored with a leading `/`**, which Claude Code resolves against the project root (the folder Claude Code was started in). An unanchored rule matches at any depth: in the #484 prototype, `Write(notes/**)` also matched `dossiers/*/notes/` and blocked the first evidence note. Start Claude Code from the research folder root so the anchors line up.

```json
{
  "permissions": {
    "allow": ["Write(/dossiers/*/notes/**)", "Edit(/dossiers/*/notes/**)", "…"],
    "deny": [
      "Write(/dossiers/*/thesis.md)", "Edit(/dossiers/*/thesis.md)",
      "Write(/dossiers/*/decisions/**)", "Edit(/dossiers/*/decisions/**)",
      "Read(/dossiers/*/field-notes/private/**)",
      "Write(/notes/**)", "Edit(/notes/**)", "…"
    ]
  }
}
```

The full rule set is in `installer/src/research-folder.ts`. Other harnesses rely on the standing instructions for these rules.

---

## 6. Versioning

The format is versioned by the `format:` string in `capinaut.yaml`. Additive changes (new optional keys, folders or kinds) keep `/0`. A change that would make a conforming folder non-conforming bumps the number, and the Harness Pack ships a migration.
