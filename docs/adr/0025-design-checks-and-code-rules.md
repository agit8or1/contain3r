# ADR 0025 — Checks made with the plans, and code rules a person has to switch on

- Status: Accepted (owner request 2026-12-23: "when creating plans, check to make sure everything
  actually will work, have an option for code check, structural integrity check").
- Context: A check that says "passes" can be read as an approval. Project rules: never claim an
  automated screening is a permit approval; mark engineering-dependent results; a code rule needs
  source, edition, jurisdiction, effective date and verification, and a draft rule never runs. The
  Florida rules were transcribed by an AI agent from public pages, some only from search excerpts,
  and nobody has compared them with the edition text.
- Decision:
  1. **Three checks, each on its own** (`packages/reports/src/checks/`): *will it work as drawn*
     (on by default), *structural* and *building code* (both optional). In File → Build plans, and
     printed before the drawings in the PDF. The best result is "Nothing found", never "passed".
  2. **The structural check is geometry**: corners on castings, length of steel cut per wall, the
     longest whole stretch, loads above, stair holes, foundation chosen or not. It calculates no
     load, wind, soil or member, and every cut needs a professional. It shows no percentage of
     strength lost: no source was found for one.
  3. **Rule packs are data** (`data/rules/<jurisdiction>/<code>/<edition>.json`), all `draft`, each
     rule with its source and how it was read. BUILDING-CODES.md said that a draft carries no
     numbers. Now it does, because the person who verifies has to see them; they are not applied.
  4. **A draft rule gives no result.** The check shows the rule in short, the source, and what the
     design measures, for the reader to compare. A person who has compared a rule with its source
     ticks it under their name; it then gives results, and name and date are printed in the PDF.
     The record holds the text and numbers compared (`ruleStamp`): if they change, it lapses. It is
     kept in that browser, and is that person's record, not a verification by the project. A rule
     verified for everyone is one whose pack says `active` with `verifiedBy` and `verifiedAt`.
  5. **What the design does not know is unknown**, never a pass: guard heights, fan ratings,
     how far a window opens. Sizes of whole units (a window's clear opening is smaller) give
     "Confirm with the product" at best.
  6. **Model-code limits for containers** (2024 IBC 3114.8.5) are shown with the structural check as
     a comparison only: the Florida Building Code, Building, has no container section.
- Consequences: Until someone compares the rules, the code check is a guided comparison and not a
  screening. The 9th Edition text (in force 2026-12-31) was not publicly readable; most of its
  rules carry the 8th Edition figure and say so. No local amendments. The walker of the 3D view
  decides what can be reached, so the reports script carries three.js (on demand, 1.1 MB).
