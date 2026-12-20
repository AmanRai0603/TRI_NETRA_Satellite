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
