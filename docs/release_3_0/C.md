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
