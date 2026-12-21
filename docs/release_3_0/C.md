# TRI-NETRA 3.0.0 · Workstream C: the Navigator shell, Connections and Learn

Release notes for workstream C (docs/PLAN_3_0.md §5 C). They are stitched into `docs/RELEASE_NOTES.md` at the final step (§4.4).

## C1 · The plan and the screen scaffold

**What changed for a person using the application.** A rail now sits above the five workspaces. Its first entry,
**Workspaces**, holds My work, Node, System, Programme and Explore exactly as before, and is where the application opens.
The other entries are the screens of 3.0, each registered once and each a placeholder that says what it will hold:

| Rail entry | Module | Workstream |
|---|---|---|
| Home | `design/js/home.js` | C |
| Learn | `design/js/learn.js` | C |
| Connections | `design/js/connections.js` | C |
| Cases and scenarios | `design/js/cases_scenarios.js` | B |
| Visualise | `design/js/visualise.js` | B |
| MATLAB twin | `design/js/matlab.js` | A |
| Edit | `design/js/edit.js` | D |
| Review | `design/js/review.js` | D |

A screen has a link, `#screen=<id>` (for example `#screen=learn`). A node link (`#node=<key>`) still opens the Node
workspace, from whichever screen is showing.

**For the other workstreams.** Each module exports `SCREEN = { id, label, workstream, what }` and `view(ctx)`. The header
comment in each module describes `ctx`: the open design, its database, the mode, the identity, the drive and the navigation
helpers. Fill only your own module. `shell_app.js` is C's (§4.3). If a screen needs something more from the shell, ask
workstream C.

**Also in C1.** `docs/PLAN_3_0.md` is now the plan as the owner approved it: the version that uses only TRI-NETRA.
The installed app's page (`engine/crates/trinetra-app/src/shell.html`) is regenerated with `python3 tools/pages.py app`.

**How it is checked.** `tests/browser/rail.test.mjs`, run by `tests/test_pages.py` (`RailBrowser`), checks four things.
The rail holds Workspaces and the eight screens once each, in the plan's order; the expected list is written from §4.3, not
read from the page. Every screen opens before and after a design is open. Every workspace is still reachable. A
`#screen=` link and a node link work. The existing browser tests are unchanged and still pass.

**Not done in C1.** The grouping of the rail (Learn · Design · Run · Change · Manage), search, Home by role and the tours
come in C2. The placeholders have no tour yet.

## C2 · The shell: rail groups, search, Home by role, tours, light and dark

**What changed for a person using the application.**
- **The rail is grouped** as Learn · Design · Run · Change · Manage. As Aman chose, the five workspaces of 2.0 are now entries of their own, each in its group:

  | Group | Screens |
  |---|---|
  | Learn | Home, Learn, Connections |
  | Design | Node, System, Cases and scenarios |
  | Run | Explore, Visualise, MATLAB twin |
  | Change | My work, Edit, Review |
  | Manage | Programme |

  The application still opens on My work. Each workspace entry keeps its name as its `data-tab`, so links, tours and tests that name a workspace still find it.
- **Search.** Press `/` anywhere, or use the box above the rail. It searches the open design's nodes, chapters (groups), cases and scenarios, and the installed app's kept runs (`GET /v1/runs`). A node opens its page, a chapter opens Learn, a case opens System, and a scenario or run opens Explore. The code is in `design/js/search.js`.
- **Home by role.** The person picks learner, editor or reviewer, as Aman chose: the role is never worked out from a key. This computer remembers the choice.
  - A learner sees the chapters, with how many nodes have their explanation written.
  - An editor sees their key, their roles in the drive and the nodes they own, and is pointed to My work and Edit.
  - A reviewer is told plainly that no queue exists until the Review screen (D4) is written. They also see how many releases were left out of the design.
- **Light or dark.** A theme button cycles through this computer's setting, light and dark, and the choice is remembered.
- **A tour on every screen.** `design/manual/tours.toml` has new tours for the rail (`shell-open`, rewritten), Node, and each 3.0 screen. `design/manual/07_application.md` describes the rail.

**For the other workstreams.** `ctx` now also carries:
- `show(screenId)`, to open another screen of the rail;
- `rolesOf`;
- `chapter`, the chapter a search chose;
- `rerender()`, to draw the screen again.

The placeholder tours of A, B and D's screens are one step each: replace them when you fill your screen. `tools/manual.py` now accepts two more ways for a tour to point at a target: a rail entry by its screen id, `[data-screen="<id>"]`, and an element written with `"data-testid": "<id>"`.

**How it is checked.** `tests/browser/rail.test.mjs` (9 tests, run by `tests/test_pages.py`):
- the rail's groups and order, from the plan and Aman's answers;
- every screen before and after a design is open;
- `#screen=` and `#node=` links;
- the search: a node, a chapter, a case and a scenario, as read from the database with sqlite;
- Home's roles and that the choice is remembered;
- **the render check:** every screen in light (chosen), in dark (chosen) and in dark (this computer's setting). Each must have the theme's page background from `tn.css`, text on its panel with contrast of at least 4.5:1, and rail labels with the same contrast.

`SHOT_DIR=<folder>` saves a picture of every screen in each theme. `tests/browser/shell.test.mjs` now finds the five workspaces in the rail's order.

**Not done in C2.** Choosing a case does not preselect it in System. The chapter a search chooses is passed to Learn as `ctx.chapter`, for C4 to open. The reviewer's queue waits for D4.

## C3: Connections

**What it holds** (`design/js/connections.js`, the screen on the rail under Learn), with Aman's answers for C3:
- **The group N2.** One row and one column per group (21 in the regression design). Each cell is the number of wires from the row's group to the column's group; the cells add up to the design's wire count (261: 105 inside a group, 156 between groups). A cell is coloured by the **worst health of the nodes its wires feed** (Aman's choice), in the case chosen on the screen, worked out by `health.js` as Explore, Health works it out. Run evidence opened in Explore, Health is used here too (the screen shares the design's health cache).
- **A group's node N2.** Pick a group: **every node** of it (Aman's choice), the ones with no wire too, each cell its wires, with the wires that come in from other groups and go out to them counted beside it.
- **A node's graph.** Pick a node: the nodes upstream and downstream, opening on **3 levels** (Aman's choice), with 1 or 2 to choose, drawn with `tn_ui.js`'s `graph`, each box coloured by its health. The closures and loops among those nodes are listed.
- **The impact overlay.** A value is **typed on the screen** (Aman's choice): a node's key, one of its fields, a value, **Work it out**. It is worked out by `ease.js`'s `liveImpact`, the live impact the node editor's live view uses (the plan names `design/js/data_in.js`; the function lives in `ease.js`, and `data_in_view.js` imports it from there). Every node and closure it moves is listed and marked on the group N2 (a cell holding a wire into a moved node), the node N2 and the graph. Nothing is written.

**How it is checked.** `tests/browser/connections.test.mjs` (6 tests, run by `ConnectionsBrowser` in `tests/test_pages.py`). Every expected value is read with sqlite or from `tools/health.py`, never from the page's code:
- the group N2's size, every cell, and that the total is the design's wire count;
- every cell's colour, against `tools/health.py`'s node health for the same case and the same evidence (opened in Explore, Health);
- the node N2 of the group with the most wires inside it: every node, every cell, the wires in and out;
- the graph of `gc_2` (settling time) at 3 levels and at 1: its columns, its boxes, the closures and loops among them;
- **the plan's check:** a test value (`gc_1`'s `value.number` set to 0.02 in `ais_img_3u`) moves exactly the nodes and closures `tools/health.py` finds moved when the same value is written into a copy of the design (`gc_2`, the settling-time KPI node, and its closure from pass to fail); every one is marked on the N2 and the graph, and clearing takes the marks away;
- no error on the page and nothing fetched from outside.

The tour `screen-connections` now walks the case, the group N2 and the test value; `design/manual/07_application.md` has a section on Connections.

**For D3 and D4.** The plan has D4 reuse "the N2 impact component". `connections.js` exports `groupN2(model, healthById)`, `nodeN2(model, group, healthById)`, `neighbourhood(model, node, depth)` and `editableFields(model, node)`, so the counts and sets can be reused without the screen.

**Not done in C3.** The overlay takes one field of one node at a time. A change to a node's inputs (its bindings) is not typed here; the node editor's live view does that.

## C4: Learn

**What it holds** (`design/js/learn.js`, the Learn screen on the rail), with Aman's answers for C4. The Learn rows are D5's (`design/schema.toml` `[[learn]]`, read by `tncontent.js` `learnOf`).
- **Chapters and sections.** One chapter per group, the group's nodes in tree order (the order of Explore's Tree). A chapter lists its nodes with their one-line explanation and how many of their 26 Learn rows are not written; a node opens in four parts. Previous and Next walk all 1372 nodes of the design in that order. A chapter chosen by the search (`ctx.chapter`, C2) opens.
- **The gap count** (Aman's answer: both numbers). The nodes with no explanation written (no `explain.*` row of any field): **1364 of 1372** in the regression design. The Learn rows not written across every node: **34,823 of 35,672** (26 a node). Each chapter and each node gives its own count. The plan's "about 1357" matches neither definition; 1364 is the nearest.
- **Learn.** The node's written Learn rows by their type (text, lists, the assumptions and validity tables, the relation as the code computes it). `relation.latex` is typeset with **KaTeX 0.16.11**, vendored in `design/vendor/katex/` and pinned in `VENDOR.toml` (Aman's answer: all its fonts). Its sources (`relation.source`, `value.source`, `sources.cited`, `sources.new`) are numbered and cited in IEEE style: a catalogue source's "Surname, I." authors become "I. Surname" and its title is set in italics, and a new source's authors, venue and year are used.
- **Algorithm.** The pseudocode beside the C, Rust and MATLAB that `pcode_c.js` and `pcode_gen.js` generate from it, for the node's own module. This is the translator `tools/pcode.py` runs. When the translator stops, the screen says so.
- **Validate.** The test vectors, run in the page's interpreter (`pcode.js`), each pass or fail. The node app's vectors are held to their tolerance relative to the answer, as `node_model.js` `tryIt` holds them. The flight algorithms' vectors (IEEE-754 words, `module::fn exact set`) are held bit for bit when exact, and a proc's calls run in order on one state, as the C and Rust tests replay `fsw/tests/pcode_vectors.txt`. Then the results table.
- **Simulate** (Aman's answer: direct uses only). A scenario uses a node when its case has a line naming the node, when its flight software picks the node's algorithm (`lib_catalogue_algorithms_<id>`), or when it judges a requirement of a closure the node is in (the closure's requirement node → the case line naming it → a scenario metric judged against that `req.*` key). 97 nodes have scenarios. **Run** and **Visualise** open those screens.
- **A gap** shows *not written yet — propose it*. "propose it" opens D's Edit screen (Aman's answer). The shell hands it `{ to, from, path: "learn", node, key }` as `ctx.handed`, through the new `ctx.handoff(screenId, hint)` in `shell_app.js`; Run and Visualise get `{ scenario, case }` the same way. Edit (D3, PR #25) does not read the hint yet, so the person picks the node there.

**Other files.**
- `tools/pages.py` gains `<!-- tn:katex -->`: KaTeX's stylesheet with each font inlined as woff2 only (the woff and ttf sources are dropped, so nothing is fetched), then its script.
- The page builder now also reads a module's `export { a, b };` line. `pcode_gen.js` has one, and no page had bundled it before.
- The app's page grows from 2.2 MB to 3.0 MB (the limit is 4 MB): KaTeX and the translators.
- `design/css/tn.css` gains the gap, maths, references and side-by-side styles.

**How it is checked.** `tests/browser/learn.test.mjs` (8 tests, run by `LearnBrowser` in `tests/test_pages.py`). Every expected value is read with sqlite, tomllib, the repository's translator (`pcode_cli.mjs`) and the flight algorithms' vectors file, never from the page's code:
- the gap count, in all and for each of the 21 chapters;
- **the plan's check, "every node renders":** each chapter lists exactly its group's nodes, and Next walks all 1372 nodes, each with its four parts and its own count of rows not written;
- `gc_2`'s relation and its IEEE reference, and one gap shown for each row not written;
- a copy of the design with `relation.latex` written on `gc_2`: KaTeX typesets it, with its own font loaded and nothing fetched;
- the Rust and MATLAB of `gc_2` and `act_cmg_axes`, character for character what `pcode_cli.mjs` writes;
- every node with test vectors (11 nodes, 2241 vectors): the pass count. The node app's vectors are run by `pcode_cli.mjs run`; the flight vectors are found call for call in `fsw/tests/pcode_vectors.txt`. All pass;
- the scenarios of four nodes, read from the design's scenarios with the same rule;
- "propose it" opens Edit, Visualise opens Visualise; no page error and nothing fetched from outside.

**Found in the design (not fixed here; for the code owners).**
- `fsw_allocation`, `fsw_steplaws` and `nav_onboard_orbit` call functions from modules their `code.uses` does not list (for example, `sat_dipole` from `05_control.pc`). The checker accepts such a call and the interpreter cannot run it. The screen then compiles the node with every module of its folder, as `tools/pcode.py` builds `fsw/pseudocode/` together, and says so on the node.
- The MATLAB translator (`pcode_gen.js` `toMatlab`) stops on `lib_spec_physics_env`'s pseudocode ("reading 'k'"). The screen shows the C and Rust, and says the MATLAB could not be generated.
- That node holds three `code.pseudocode` rows. Like `learnOf` and `readDesign`, the screen takes the last one.

**Not done in C4.** Edit does not yet read the hint (D3's side). Run is a tab of Explore: the shell opens Explore, and the scenario still has to be chosen there. The chapters hold what the design holds today, so E (writing the content) fills them.

## C4.1: Undeclared module uses (found in the design while building Learn)

**What was wrong.** Building the Learn screen (C4) showed that some nodes' `code.uses` did not name every module their code needs. Compiled with only the modules it declared, a node's module called functions, or read constants, that none of them defines. `tools/pcode.py` builds `fsw/pseudocode/` as a whole, so the flight vectors never showed it. The nodes:
- `fsw_allocation` (`07_allocation.pc`) calls `sat_dipole` of `05_control.pc`;
- `fsw_steplaws` (`06_step_laws.pc`) calls `mtq_pd`, `mtq_lovera`, `mtq_avanzini`, `mtq_celani`, `mtq_boresight`, `mtq_tango` and `control_law` of `05_control.pc`, and `steer_sr` of `07_allocation.pc`; `nav_onboard_orbit` takes `06_step_laws.pc`, so it failed too;
- `lib_spec_physics_env`'s `dipole.pc` reads `IGRF14_DEGREE1` of `spec/physics/igrf14dipole.pc`, and named no uses;
- `l3_mtq_row_05` (`act/coilaxes.pc`) and `l3_mtq_row_12` (`act/coildisp.pc`) size their arrays by `ACT_NS` of `act/coilset.pc`; ten nodes that take them failed as well.

`compile()` in `design/js/pcode.js` also handed on a program the checker had found problems in. An unresolved call kept an undefined `target`, so the interpreter failed with "Cannot read properties of undefined (reading 'params')". On `dipole.pc` without its module, `toMatlab` failed with "reading 'k'". Rust and C translated it, ignoring the missing types.

**What changed.**
- `compile()` returns no program when the checker reports a problem. The checker already reported each one as `file:line:col: no function X`; now nothing is run or translated past it. The interpreter also refuses a call with no target, by name and position. The Rust port (`trinetra-pcode`) already refused.
- The nodes name their modules. `tools/convert_2_0.py` gives each flight module its own uses (`FSW_USES`). The revision `C4.1` in `design/revisions_2_0.toml` names `fsw_steplaws`', `lib_spec_physics_env`'s and the two coil nodes' uses. The regression copy was made again by the two commands of `tests/regression/README.md`; only those five nodes' rows change.
- `design/js/health.js`: `designCall` compiled `kpi/kpimetrics.pc` alone, though it calls `kpistats`. It now compiles a module with its node's uses, in turn.

**How it is checked.**
- `tests/test_pcode.py`: a call no module given defines is refused with its place, and `compile()` hands no program on.
- `tests/test_declared_uses.py`: every node of the regression design checks clean with only its declared uses, and `toMatlab`, Rust and C translate `dipole.pc` with its uses.

**Results it moves.** None. `tools/evaluate.py` and `tools/health.py` give the same rows, health and closures on `ais_3u` and `ais_img_3u`: the coil nodes are computed during a run. The engine's, twin's and flight software's generated files are unchanged.

**For C4.** The Learn screen can compile a node with its declared uses directly; it no longer needs to work around these nodes.

## C5: Case and Catalogue

Aman's answers for C5 (all the recommended options):
- **Placement:** two new rail entries in the Design group, *Case* and *Catalogue*. System stays as it is; the Case screen reuses its budget lines.
- **The case chain:** the full chain, top to bottom.
- **Part sheets:** the TRI-NETRA parts and the vendor datasheets both get sheets, kept apart. The components and products get sheets that link to their parts.
- **Synthetic parts:** a warning banner on the sheet, and a badge in the list. All 14 TRI-NETRA parts in the regression design are `status = "synthetic"`.

**Case** (`design/js/case.js`): one case end to end. Nothing on it is worked out anew; it puts the answers of the existing modules for one case in one place:
1. **The case:** its lines in the case's order, with the node that declares each, and how many are stated. For `ais_3u`: 78 lines, 45 stated; 9 of the 27 requirements stated.
2. **The product and its parts:** the design loop's choice from its selection (`matlab_sils/store/pipeline/<case>/selection.json`): the family, its status, the product it sized, what stands in its way, and every family it weighed. Then the catalogue's products of the case's class (`meta.class`). A part opens its sheet on Catalogue through `ctx.handoff("catalogue", { kind, id })`.
3. **The budgets:** `system.js` `budgetLines`, as on System.
4. **The closures** and 5. **the health:** `see.js` `healthOf` (`health.js` `health`), as on Explore's Health.
6. **The scenarios that fly it:** `scenario_match.js` `scenariosFor` (decision D3): its own, then those whose product fits its class. Run opens Explore and Visualise opens Visualise, with `{ scenario, case }` handed over.

What a run gives (the selection, the budgets' values, a closure judged by evidence) is in the evidence. The installed app serves it, and the screen draws again when it arrives. From a page it is opened as a file. Without it each such value says *evidence not in the opened design*.

**Catalogue** (`design/js/catalogue.js`): a sheet for every record of the design's catalogue, read from its engine inputs (`data/parts`, `data/components`, `data/products`, `data/catalogue`). The regression design has 14 parts, 13 components, 8 products and 19 vendor datasheets.
- A **part**'s sheet holds its identity, nominal values, dispersion, interface, families, and the components and products that use it.
- A **component**'s sheet holds its model, levels, HAL output, chain and parts.
- A **product**'s sheet holds its family, classes, algorithms (linked to their nodes) and the part in each slot.
- A **vendor datasheet**'s sheet holds where it was read, how it was verified, its quoted words, and what it states, worked out and leaves out.

Each key is shown as the record writes it (the unit is in its name), and a value the record does not state shows as *not stated*. Previous and Next walk each list.

**Other files.**
- `shell_app.js` registers the two screens.
- `tools/manual.py` knows their modules.
- `design/manual/tours.toml` has a tour for each.
- `design/manual/07_application.md` has a section for each.
- `manual.js`, `journey.svg` and `shell.html` were regenerated with their tools.

**How it is checked.**
- **The render check.** `tests/browser/rail.test.mjs` (C2) now holds both screens in the Design group. Every screen opens before and after a design is open, and is drawn readable in light, dark, and dark as the computer's setting: 9 passed.
- **`tests/browser/case.test.mjs`** (5 tests, run by `CaseCatalogueBrowser` in `tests/test_pages.py`). Expected values come from sqlite, `tests/system_expect.py` (the budgets) and `tools/health.py` (38 closures, the ADCS's and each group's health), never from the page. It covers:
  - the case without the runs;
  - the case with the runs;
  - the part, Run and Visualise links;
  - every catalogue sheet, value for value;
  - no page error and nothing fetched from outside.

**Not done in C5.** Explore and Visualise do not read the scenario handed to them yet, so the person picks it there. The Case screen judges nothing itself: where System or Health says *not measured* or *blocked*, so does it.
