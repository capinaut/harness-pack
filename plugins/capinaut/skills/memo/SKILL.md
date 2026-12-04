---
name: memo
description: Export an investment memo in Markdown for one company from its signed Thesis and the evidence notes it is based on, keeping every footnote with its full source block. Use when the user asks for a memo, a write-up, an export or a summary to share.
argument-hint: <TICKER> [audience or length]
---

# Investment memo

Writes `dossiers/<ID>/memos/<date>-memo.md`. It assembles what the analyst signed; it adds no new conclusions.

## Ground rules

Follow the research folder's standing instructions (`AGENTS.md`). In short: every figure keeps its citation; footnotes move with their text and keep their full source blocks; never restate or round a number differently from its source without saying so.

## Steps

1. **Signed Thesis.** Read `dossiers/<ID>/thesis.md`. It must exist with `status: signed`. If not, say so and stop (offer `/thesis` instead). Note its `version`, `signed_at` and `based_on`.
2. **Evidence.** Read the files in `based_on` and their calc files, and the signed Decisions in `decisions/` that reference this `thesis_version`.
3. **Assemble** the memo, in this order (or the structure the user asks for):
   1. Title, company, Mandate, verdict and conviction, Thesis version and sign-off date.
   2. Summary: the Thesis prose's case, 1–2 paragraphs.
   3. Valuation: method, fair value range, price and date.
   4. Pillars, each with its evidence from the notes.
   5. Catalysts and Kill criteria, with their status.
   6. Key figures table, each cell cited.
   7. Risks and what would change the verdict.
   8. Decisions taken on this Thesis version (if any).
   9. Sources: all footnote definitions.
   Take text from the signed Thesis and the notes. You may shorten, never change meaning or figures. Text that is not in the Thesis or notes (bridging sentences) carries no figures.
4. **Footnotes.** Copy each footnote definition in full, never edited. When two source files use the same label, prefix the label with the file's position in `based_on` (`s3` from the second file becomes `n2-s3`) and update its markers. `calc=` references stay as they are (they are relative to the Dossier folder). Every marker must have exactly one definition and no definition may be unused.
5. **Front matter**: `kind: memo`, `company`, `thesis_version`, `exported_at`, `written_by: agent`.
6. **Check** that every figure in the memo appears, with the same value, in the Thesis, a note or a calc file. If the `capinaut` command is installed, run `capinaut check` on the Dossier.
7. **Reply** with the path, the length, and anything left out. A PDF can be made from the Markdown with any converter (for example `pandoc memo.md -o memo.pdf`); footnotes survive.
