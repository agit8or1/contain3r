# Building Code Screening

Status: **First rules, all draft** (2026-12-23, [ADR 0025](docs/adr/0025-design-checks-and-code-rules.md)).
`data/rules/us-fl/fbc-residential/` has 27 rules from 24 sections of the Florida Building Code, Residential, for the 8th and
9th Editions; `data/rules/us/ibc/` the 2024 IBC limits for containers, as a comparison. No rule is verified: each
shows the measured design beside the rule and gives a result only for a person who has compared it with its source
and ticked it under their name (*File → Build plans → Building code check*).

Not verified against the source page, or not read there: R311.6, R311.7, R312, R314.3 and R315.1 (search excerpts
only), and most of the 9th Edition (its full text was not publicly readable; the 8th Edition figure is shown).
Not looked at: wind, flood, energy, accessibility, local amendments, the Existing Building volume.

> **Contain3r code screening is not plan review and not permit approval.**
> It flags likely issues early, using rules transcribed from cited code
> sections. Only the authority having jurisdiction (AHJ) approves permits, and
> many requirements need a licensed design professional. This statement is
> shown in the UI, in every report, and in every export.

## 1. Rule requirements

Every rule **must** have the following. A rule missing any of these fails CI
and cannot be activated.

| Field | Example |
|---|---|
| `id` | `FL.FBCR.9.R310.egress-opening-area` |
| `jurisdiction` | `US-FL` (state), `US-FL-JAX` (City of Jacksonville), with inheritance |
| `code` / `edition` | `Florida Building Code, Residential`, `9th Edition (2026)` |
| `section` | Section number as printed in that edition |
| `effective` | `from: 2026-12-31`, `to: null`; evaluated against the project's **permit application date** |
| `sourceUrl` | Link to the official text or the AHJ page |
| `transcribedBy` / `verifiedBy` / `verifiedAt` | People and date. Rules stay `status: draft` until a second person verifies the transcription against the edition text |
| `automation` | `automated` · `assisted` · `manual` · `engineer-required` (§3) |
| `appliesWhen` | Expression over facts (occupancy, room type, flood zone…) |
| `check` | Expression over facts, returning pass / fail / not-applicable / insufficient-data |
| `inputs` | Fact keys used, so the UI can say which data is missing |
| `severity` | `blocker` · `warning` · `info` |
| `message` / `remedy` | Plain-language explanation and typical fixes, with no promise of compliance |
| `tests` | At least one passing and one failing fixture |
| `professionalReview` | Whether a result needs review by the design professional or the AHJ (`required` for anything `engineer-required` or `assisted`), and who reviewed it |

Rule packs are versioned JSON in `data/rules/<jurisdiction>/<code>/<edition>/`.
Local amendments are separate rules that `supersede` state rules by `id`.
Results are stored with the pack version so screening reports are reproducible.

## 2. Edition selection: Florida, December 2026

- The **8th Edition (2023) FBC** is in force now. The **9th Edition (2026) FBC** takes effect **December 31, 2026**, per the Florida Building Commission workplan and F.S. 553.73(7)(e).
- The edition is chosen by the project's **permit application date**. Projects applying before 2026-12-31 are generally reviewed under the 8th Edition. The app must store both packs and pick one by date, with the choice shown on every report.
- Starting point: build the **9th Edition** pack first, since new projects will apply under it. Keep 8th Edition rules only where an in-flight project needs them.

## 3. Automation levels

| Level | Meaning | UI |
|---|---|---|
| `automated` | Can be decided from modelled geometry or facts alone | Pass/fail badge, linked to the element |
| `assisted` | Software computes or looks up values; a person confirms (e.g. a flood zone from FEMA data, which can lag local map revisions) | "Verify" badge with the data source and retrieval date |
| `manual` | Needs information the model doesn't hold; becomes a checklist item | Checklist entry |
| `engineer-required` | Needs licensed design or analysis | Blocker on "permit-ready" status until an engineer document is attached |

## 4. Northeast Florida scope

The first jurisdiction pack is the **City of Jacksonville** (consolidated
Duval County). Its main references are:

- **Building:** Florida Building Code (Building, Residential, Existing Building, Energy Conservation, Plumbing, Mechanical, Fuel Gas, Accessibility) plus local administrative provisions. Enforced by the Building Inspection Division.
- **Zoning:** City of Jacksonville **Ordinance Code Chapter 656** (Zoning Code): districts, permitted uses, lot and setback standards, accessory structures.
- **Floodplain:** **Ordinance Code Chapter 652** (Floodplain Management). Applies to development wholly or partly in flood hazard areas. Where it conflicts with other ordinances, the more restrictive provision applies.

**To verify before building the pack:**

- Which beach municipalities and other cities within Duval run their own building or zoning departments.
- How Chapter 656 classifies a container *dwelling* versus "storage container". The research found no container-dwelling-specific provision; zoning staff confirmation is required.

Later packs: St. Johns, Clay, Nassau, Baker, Putnam and Flagler counties and
their municipalities, each inheriting the state pack.

## 5. Topic inventory and automation plan

The `FBC-R` section references below follow the IRC numbering that the Florida
Residential code is based on. **Each must be confirmed against the 9th Edition
text before activation.** Numbers here are planning placeholders, not verified
citations.

| Topic | Example checks | Level | Inputs / data source |
|---|---|---|---|
| **Wind design** | Ultimate design wind speed for the site; wind-borne debris region; exposure category | `assisted` (lookup) + `engineer-required` (design) | **ASCE Hazard Tool API** (ASCE 7, API key required), plus user-confirmed exposure |
| **Opening protection** | Impact-rated glazing or shutters required if in a wind-borne debris region; each window and door has a **Florida Product Approval** number | `assisted` | Product refs + Florida Product Approval (floridabuilding.org) |
| **Flood zones** | Flood zone, base flood elevation (BFE), required lowest-floor elevation (BFE + local freeboard per Ch. 652), flood-resistant materials below that elevation | `assisted` + `engineer-required` for V/coastal A zones | **FEMA National Flood Hazard Layer** (ArcGIS REST service); user confirms against the effective FIRM and local data |
| **Zoning and setbacks** | Footprint inside buildable area; height; lot coverage; accessory building rules | `automated` once the parcel and district are known; district standards are `assisted` | Parcel polygon (county GIS, to identify), zoning district, Ch. 656 standards transcribed into the pack |
| **Room size and ceiling height** | Habitable room min area and dimension; ceiling height (container interiors are tight: a standard 8'-6" box can drop near the minimum after floor and ceiling build-ups) | `automated` | Spaces, finished heights |
| **Emergency egress** | Sleeping rooms have an egress opening meeting min net clear area, width, height and max sill height | `automated` | Opening product clear dimensions (not rough size) |
| **Stairs, guards, handrails** | Riser/tread limits, headroom, width; guards where the drop exceeds the threshold height; handrail height | `automated` | Parametric stairs, decks, level elevations |
| **Smoke and CO alarms** | Required locations (each sleeping room, outside sleeping areas, each level) | `automated` | Spaces + device layer |
| **Fire separation** | Distance to lot lines → wall and opening fire-rating triggers; garage separation | `automated` (distance) + `manual` (assembly listing) | Site + assemblies |
| **Structural (general)** | Load path continuity, foundation, anchorage, uplift | `engineer-required` | Support graph shows where engineering is needed |
| **Container-specific** | IBC Section 3115 "Intermodal Shipping Containers" (2021+ IBC; confirm FBC-Building adoption and numbering in the 9th Edition) and the ICC G5-2019 guideline; any cut or removal of corrugated walls; stacking beyond corner castings; anchorage; coatings and floor treatment disclosure | `engineer-required` + `manual` | Modifications list, container spec data (CSC plate) |
| **Manufactured (modular) path** | If containers are modified off-site as modules, the Florida **DBPR Manufactured Buildings program** (F.S. 553 Part I) requires approval and an insignia; installation by a licensed contractor | `manual` decision point | Project setting "off-site fabrication: yes/no" |
| **Energy** | Climate zone (Duval: to confirm, expected CZ 2); envelope R/U values versus prescriptive tables, or a performance-path flag; fenestration SHGC | `automated` (prescriptive comparison) + `manual` (performance path or energy calcs) | Assemblies, glazing, orientation |
| **Electrical** | Receptacle spacing along walls; GFCI/AFCI locations; panel clearances | `automated` (layout screening) + licensed electrician | Device layer |
| **Plumbing** | Fixture clearances; minimum fixtures; venting presence | `automated` (clearances) + licensed plumber | Fixture layer |
| **Mechanical** | Equipment access and clearances; exhaust in baths and kitchens; Manual J/S/D documentation present | `automated` (presence and clearance) + `engineer-required` (sizing docs) | HVAC layer |
| **Accessibility** | Applies to commercial projects (FBC-Accessibility); flagged by occupancy | `manual` for residential, `assisted` for commercial | Occupancy |

## 6. Example rule (draft; transcription not yet verified)

```jsonc
{
  "id": "FL.FBCR.9.R310.egress-opening",
  "status": "draft",
  "jurisdiction": "US-FL",
  "code": "Florida Building Code, Residential", "edition": "9th Edition (2026)",
  "section": "R310 (number to be verified)",
  "effective": { "from": "2026-12-31" },
  "sourceUrl": "https://floridabuilding.org/",
  "automation": "automated",
  "appliesWhen": "space.use == 'sleeping'",
  "inputs": ["space.openings[].clearArea", "space.openings[].clearWidth", "space.openings[].clearHeight", "space.openings[].sillHeight", "level.isGrade"],
  "check": "any(space.openings, o => o.clearArea >= P.minArea(level) && o.clearWidth >= P.minWidth && o.clearHeight >= P.minHeight && o.sillHeight <= P.maxSill)",
  "params": { "_note": "P values transcribed from edition text at verification; intentionally absent in draft" },
  "severity": "blocker",
  "message": "Sleeping room may lack a compliant emergency escape opening.",
  "tests": ["fixtures/egress-pass.json", "fixtures/egress-fail-sill.json"]
}
```

The `params` of a draft are there for the person who verifies it to compare; they are never applied. Draft rules cannot run.

The packs in use have a simpler form than this example: the facts and comparisons are code
(`packages/reports/src/checks/code.ts`, tested with a passing and a failing design), and the JSON holds the
citation, the text in short, how it was read, the numbers and the exceptions.

## 7. Outputs

- **Screening report:** jurisdiction, pack version, edition, date, and each rule with its result, inputs and citation. It opens with the disclaimer from the top of this document.
- **Permit checklist:** generated from rules at the `manual` or `engineer-required` level, plus the AHJ's submission requirements (transcribed with source links). Fees are linked to the AHJ page and never stated as numbers.
- **Inspection schedule:** the inspection sequence the pack defines, feeding construction management.

## Sources (research 2026-12-12)

- [Florida Building Commission — 2026 FBC Workplan (Oct 2026)](https://www.floridabuilding.org/fbc/commission/FBC_1026/Commission/Workplan_October_2026.pdf)
- [ICC — Florida adopts new building codes](https://www.icc-nta.org/code-update/florida-adopts-new-building-codes/)
- [Miami-Dade — FBC 9th edition code change notice](https://www.miamidade.gov/resources/economy/building/documents/fbc-ninth-code-change.pdf)
- [Greenberg Traurig — New Florida Building Code edition takes effect Dec 31, 2026](https://www.gtlaw.com/ar/insights/2026/11/new-florida-building-code-edition-takes-effect-dec-31-2026-permitting-implications-and-key-changes)
- [City of Jacksonville — Chapter 652 Floodplain Management](https://jacksonville.gov/sraidrc/docs/handouts/04-12-19/chapter-652-floodplain-management-ordinance.aspx)
- [City of Jacksonville — Zoning FAQs](https://www.jacksonville.gov/departments/planning-and-development/development-services-division/zoning-faqs-(frequently-asked-questions))
- [City of Jacksonville — Building Inspection Division codes](https://www.jacksonville.gov/departments/public-works/building-inspection-division/codes)
- [FEMA — Flood map GIS services (NFHL)](https://hazards.fema.gov/femaportal/resources/flood_map_svc.htm)
- [ASCE Hazard Tool API documentation](https://www.asce.org/publications-and-news/asce-hazard-tool/api)
- [ICC G5-2019 Guideline for ISO intermodal shipping containers (ANSI webstore)](https://webstore.ansi.org/Standards/ICC/ICCG52019)
- [Florida Building Code Online — Manufactured Buildings program](https://www.floridabuilding.org/mb/mb_orgapp_dtl1.aspx)
- [Florida Statutes 553.37 (manufactured buildings)](https://flsenate.gov/Laws/Statutes/2015/553.37)
