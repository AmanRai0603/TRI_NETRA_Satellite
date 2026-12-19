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
