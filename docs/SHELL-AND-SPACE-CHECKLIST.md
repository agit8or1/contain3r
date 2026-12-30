# Shell, services and usable space: checklist

Source: `docs/requirements/SHELL-AND-SPACE-DIRECTIVE-2026-12-30.md`. Nothing of this work is deployed or pushed before the owner says so. Saved designs are never changed by it.
Status words: open, in work, done (with the test that shows it).

| Section | What | Status |
|---|---|---|
| Request | Auto-Correct corrects what it can, and shows every choice | done on the damaged test homes, about 1 in 20 problems is left: `correct-everything.test.ts`; full run pending |
| 1 | No fastener through the shell, exceptions explicit, older designs flagged with a preview | in part: survey, preview, undo and exceptions; roof covering, gutters, hung things, holes and bracing are listed too (`shell.test.ts`, `shell-others.test.ts`); not the default for new homes, because rooms get about 2 in narrower and their layouts do not all fit yet |
| 2 | Wall assemblies A to D with their load path | in part: compared side by side (`wall-options.test.ts`), single deep walls; the load path stays unverified without a document |
| 3 | Drywall and finish details | in part: eleven details on A-901 when asked for, backing, board edges, valves and traps (`details.test.ts`). Open: screw patterns, board layout and fire details of the assembly chosen; the sheet in the full package |
| 4 | Clear depth for boxes and wall drains; never 1½ in taken as enough | done: `service-space.test.ts`, in the list of findings |
| 4 | Clear way along a whole pipe or cable: slope, vents, supports, access | in part: drains against supports, steel rails, beams, stairs, ducts, ceiling height and the room under the home; cables against steel walls and posts. Box fill is counted, plates, bends and cleanouts are named, and a raceway can be chosen (`service-space.test.ts`). Open: bends and separation along the whole way |
| 4 | Water, air and vapor layers around openings, rails and joins; Jacksonville as an example | in part: the construction document lists water, air, vapor and warmth for each build-up outdoors and each kind of joint as entered, gap or open, with what is still needed (`controlLayers`, control-layers.test.ts); a change of the insulation from outside the steel to inside it is remarked (`envelope.layer-break`). The wizard asks for the climate and has Jacksonville, Florida, as an example that fills in the climate and the place only. Windows and rails have drawn details with these open points (`details.test.ts`). Every hole for a pipe, cable or duct is listed, none is added (`passageList`) |
| 5 | Sound: no rating added up, automotive mat left out by default | done: panel under Quantities, findings `sound.*`, `states.test.ts` |
| 6 | Usable space: soft targets, beds, seats, storage; regression home of five containers | in part: the five-container home is drawn anew (`five-side-home.test.ts`); the owner keeps its closet entry and the queen bed at the wall (2026-12-30). The same plan serves other choices in five containers, homes of six with four bedrooms and a theater, and homes of four with three bedrooms and two baths. Homes of three containers with two bedrooms and one bath have a plan of their own; its queen bed at the wall stays too (owner, 2026-12-30). Open: the other choices of the wizard; 21 samples without a pantry, a linen and coat closet, or both |
| 7 | Separate statuses: verified, failed, unverified, not applicable | done: eight answers, `states.test.ts` |
| 7 | Furnished plans, framing elevations, service overlays, installation order | in part: plans at a readable scale with larger parts, framing, service plans; stops before anything is covered (`checklist.test.ts`). The build-ups have a schedule, layer by layer (`construction.test.ts`). Each detail names its build-up of the schedule. Open: framing of outer linings |
| 7 | Figures before and after, remaining gaps, unresolved reviews | in work: `docs/SHELL-AND-SPACE-REPORT.md` is an outline; figures come from the final version |

## Known so far

- The build-ups offered as presets have ¾ to 1½ in of clear depth. A 1½ in drain is 1⅞ in across its outside, so no sink drain fits in them. They stay available; the check says so.
