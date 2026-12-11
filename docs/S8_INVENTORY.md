# S8 inventory: the application

Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.

> **Kind:** inventory · **For:** the owner and the developer · **Status:** S8 done here (S8.1 to S8.16, 8 Dec 2026): the
> ledger owes nothing and every test it names passes in this environment; CI's `done-when` job has not yet run on GitHub;
> the Drive pack is 2.0 and the three 1.0 pages are gone (S8.16b below, 11 Dec 2026, at the owner's word). The report is `docs/S8_REPORT.md`. Step 1 (6 Dec 2026) was traced by two
> read-only agents at fe0582df and written by the main session. Nothing here is signed; each decision carries the
> developer's proposed default, and the steps proceeded on the defaults at the owner's word ("go on defaults").

S8 in `docs/PLAN_2_0.md` (§S8) and `docs/OPERATING_2_0.md` (§4 the application, §7 bringing data in, §8 ease of use,
§11 W1-W16): **one application, installed and as a page, the same screens; done when CI drives, on the converted
design and on the example group, installed and as a page, the listed workflows.**

It fails today on every line of its done-when. What exists is spread over five offline pages, a three-tab desktop
app and the command line, and the pages work on the 1.0 folder layout, not on the 2.0 drive.

## 1 · What exists

| area | exists | partial | absent |
|---|---|---|---|
| open and build today's design | `tools/design_build.py` (drive -> design.tndb, refused releases kept out), `tools/convert_2_0.py`, `tools/drive.py`, Rust `trinetra-design` (open, check, compare, health summary), engine reads `$TRINETRA_DESIGN` | | any screen that does it |
| see: tree, values, owners | node page (one node, 1.0 layout), group page (structure, owners, 1.0 layout), desktop Design tab (groups and case values) | | a whole-design tree over the 2.0 database; closures, wires, mounts, loops on a screen |
| health map, trace to cause, range verdict, tornado | `tools/health.py` (Python, through the JS interpreter); S8.4: `design/js/health.js` in Explore, Health (page and installed app; the app serves the runs at `/v1/evidence`), held equal by `tests/test_health_js.py` | `tndb health` (summary) | recomputing as a node is edited (S8.11) |
| run a case | desktop app `POST /v1/run` (one scenario, C or Rust FSW, seed, duration); S8.14: a page flies the Rust FSW in the browser (`engine/crates/adcs-web` in WebAssembly) | | |
| campaigns, sweeps | `tools/engine_campaigns.py` (Python; reads the data folder, not the design) | soft-OILS CPI sweep | in the app; a general sweep; campaigns from the design |
| soft OILS | `tools/engine_oils.py`, `tools/oils_gate.py`, `adcs run --fsw qemu` | | in the app (`oils: None`) |
| variation and impact | `adcs run --set k=v` (kept in the run's manifest), `.tncase` tables in the schema; S8.7: `design/js/variation.js` (file, impact), Explore, Variations; `POST /v1/variation/run` | | |
| system budgets | `tools/pointing_budget.py`, `tools/margins.py`, `tools/floquet.py`, soft-OILS CPU and deadline, `tools/fsw_stack.py` (stack) | mass and power only inside the design loop | one budget view; flash and RAM |
| flight build and seal | `tools/flight_build.py` gen, seal, verify, which | | in the app; signed images |
| keys and signing | `keys.rs`, `chain.rs`, `content.rs`, `tnkeys.js`, `tncontent.js` (cross-tested) | | any CLI or screen that uses them; pages sign by name |
| ownership-stage workflows W1-W13 on 2.0 | W6 health map (CLI); second writer stopped (`tnfile.js`); S8.12a: W6 red marks, W7 answers, W11 issues, W16 a refused release marked (`integrate_edit.js`); S8.12b: W2 nodes issued, W8 the design released with its flight images, W9 review, W10 programme decisions, W12 base update, W13 breakdowns (`release_edit.js`) | W3, W5 (1.0 pages) | W1, W4, W7 on 2.0 beyond S8.11-S8.12b; node-level red marks in the red-mark list |
| bringing data in (§7) | spreadsheet paste of results, node-form import; S8.13: formula, units, ranges, a worked example, results CSV, source files and scripts, a similar node or method template, a customer's case CSV (`design/js/data_in.js`, `design/js/data_in_view.js`) | | a whole system on one sheet (the node breakdown, W2); Excel files (refused: save as CSV) |
| ease of use (§8) | 8.3 checked as you type (nodes), 8.5 nothing lost; S8.13: 8.1 the next step first, 8.2 plain words, 8.4 live in today's design, 8.6 no step numbers, 8.7 Help on the screen's page, 8.8 said with what to do (`design/js/ease.js`) | 8.4 overlays the node's content, not changed inputs | |
| installed | zipped kits (`tools/kit.py`, `release.yml`), macOS app, wheel (`tools/build_wheel.py`) | | an OS installer |
| as a page | five self-contained pages (`tools/pages.py`, sql.js inlined); S8.2 `apps/TRI-NETRA.html`; S8.14 the engine in WASM in it (`tools/engine_wasm.py page`) | the kits' page is built without the engine | |
| example group | | | `tests/fixtures/` does not exist |
| CI | `ci.yml` -> `check_all` with Playwright: the 1.0 pages; S8.15: the done-when ledger checked (`done-when`), and job `done-when` builds the release `trinetra-app`, `adcs`, `tndb`, the firmware and the engine in WebAssembly and runs every test the ledger names, installed and as a page, a skipped one failing (`tools/done_when.py run`) | | the lines the ledger names as owed |

**To remove at the release** (PLAN: "It replaces"): `tools/delivery.py` and its test, `tools/group.py merge` (and
evaluate.py's message naming it), the test apps (`groupcode.py deliver`, `testapp_*`, its browser test, kit entry),
node-form intake in `release.js`, the three pages, the desktop app's tabs; `tests/js/waves.test.mjs` and the wave
logic of `tools/groups.py` serve delivery and are checked then.

## 2 · Owner decisions, each with the developer's default

| # | question | developer's default |
|---|---|---|
| D1 | Where do closures, health and trace run, for both the installed app and the page? | **In the page, in JavaScript**, with the existing pseudocode interpreter (`pcode.js`, which `tools/evaluate.py` already uses through node); held equal to `evaluate.py` and `health.py` on the regression design by test. The installed app serves the database and runs the engine. One code path for both ways of opening it. |
| D2 | What runs from the page (no install)? | Nodes, closures, the health map, sweeps of methods; a case run with the **Rust** flight software when the engine builds for WebAssembly. The C flight software, campaigns, soft OILS and the flight build need the installed app; the page says so by name. |
| D3 | Campaigns and soft OILS in the installed app: Python is not in the kit. | Move the campaign draw and summary into the engine (`adcs campaign`), held bit-exact against `engine_campaigns.py` on the stored campaigns; soft OILS through `adcs run --fsw qemu` with the QEMU the kit carries. Until it is moved, the app refuses a campaign by name when no Python is found. |
| D4 | What is a variation? | A case file (`.tncase`) naming its base case and the design it was made on, holding value and range changes as `--set` lines; kept in the person's workspace folder, never in the design; its runs are tagged with it. |
| D5 | The example group | A small group cut from the converted design (one branch, a few nodes with methods, a case), with **test keys** whose passphrases are in the fixture; never a real key. Used by CI for W1-W13. |
| D6 | Installers | Keep the zipped kits and the wheel for 2.0; no MSI, dmg or deb. |
| D7 | Removals | The old pages, tabs, test apps, `delivery.py` and `group.py merge` stay until the new application passes the done-when in CI; removed in the S8 step before the release, not earlier. |
| D8 | The 1.0 folder layout in the pages | Not carried. The application reads only the 2.0 drive and database (`convert_2_0.py` is the way in). |

## 3 · The steps, in order

| step | what | after |
|---|---|---|
| S8.1 | the decisions as records (proposed, unsigned); the example group and its test keys | — |
| S8.2 | one shell, `apps/TRI-NETRA.html` and the installed app serving it: open a drive or a database, build today's design, the workspaces' frame | S8.1 |
| S8.3 | **See**: the tree, every value with state, maturity, range and source; methods, wires, mounts, closures, loops, cases, owners | S8.2 |
| S8.4 | the health map, trace to cause, range verdict and tornado, in JS, held equal to `health.py` | S8.3 |
| S8.5 | **Run**: a case (C or Rust), its results, figures and report, the design and flight image that made it | S8.2 |
| S8.6 | campaigns and sweeps in the engine (`adcs campaign`, bit-exact against the Python), from the design; soft OILS in the app | S8.5 |
| S8.7 | **Variations and impact**: the `.tncase` variation, its run, the diff of closures, KPIs and budgets against the design; a flight parameter changed and flown in soft OILS | S8.4, S8.6 |
| S8.8 | **System**: every ADCS budget in one view, the FSW CPU, memory and deadline budget from soft OILS, the declared loop | S8.4, S8.6 |
| S8.9 | **Flight build** in the app: build the design to try, seal the images, signed with a key | S8.5 |
| S8.10 | keys, who you are, roles, **My work** | S8.1, S8.2 |
| S8.11 | W1-W5 on the 2.0 drive: frame and mounts, breakdown, write and sign, contracts, seal into today's design (a second writer stopped, a seal seen by a second person) | S8.10 |
| S8.12 | W6-W13: previews and answers, design release with flight images, review, programme decisions (and taking one back), issues, base update, breakdowns that reproduce or do not, a new group mounted, a refused release replaced and marked | S8.11, S8.9 |
| S8.13 | bringing data in (§7) and the eight ease-of-use points (§8); the manual and tours | S8.11 |
| S8.14 | the page with the engine in WebAssembly (D2) | S8.5 |
| S8.15 | CI drives every done-when line, installed and as a page | S8.3 to S8.14 |
| S8.16 | removals (D7); the gates; `docs/S8_REPORT.md` with the token ledger | S8.15 |
| S8.16b | the Drive pack moved to 2.0 (the application and a converted drive); the three 1.0 pages removed (D7, D8) | S8.16 |

**S8.11 is cut in parts.** S8.11a is W1 to W3 in the page and the installed app (`design/js/drive_edit.js`, `design/js/work.js`; the app's routes
`/v1/drive/fs/...`, `engine/crates/trinetra-app/src/drive_fs.rs`; `tndb verify-signature`; `tests/browser/w1w3.test.mjs`): a group's frame and mounts, a
group started, a node given to an engineer, a node written, saved as a revision, signed with the person's key, a second writer stopped by name; each
change shows its impact first and writes every file or none. Left for the later parts: W1's allocations, budgets, shared cases and declared loop (S8.8),
the breakdown of a branch into nodes and issuing their files, registering a person's key in a group (W1 step 3), W4 contracts and W5 the seal into
today's design (S8.11b, S8.11c). A signed node is seen in today's design after its group's release; until then the editor shows it.

This is the largest phase of 2.0: the plan's whole user-facing half. Each step is tests first, built on the design
and the example group, and committed on `claude/brave-dijkstra-rshrb7`.

**S8.11b** is W4 and W5 in the page and the installed app (`design/js/seal_edit.js` logic, `design/js/seal_work.js` screens, shown in System and the node's
page; `tests/browser/w4w5.test.mjs`, class `SealBrowser` in `tests/test_pages.py`): a contract changes (the owner proposes it, the readers are named first,
the group file, the node and each reader's request are written together or not at all, each reader acknowledges on the node's page, and a node does not
sign over an open request); the subsystem engineer seals the group (releases/<g>/<g>-<version>.tnrel, the nodes' sealed bodies the same text as
`tools/convert_2_0.py seal_baseline` makes, held by test; signed with their key, `tndb verify-signature` holds; refused by name while a node is unsigned,
behind, waiting for its checker or for an acknowledgement); today's design is rebuilt in the installed app (the page says it needs it); every release of
the drive is shown to anyone with it open: who sealed, when, which version, whether the signature holds. A node is sealed `unconfirmed` with its
signatures as the reason: the legacy `confirmed` (a checked-by line and an outside test vector) is not part of signing. Left: updating the base (W12).

**S8.12a** is W6, W7, W11 and W16 in the page and the installed app (`design/js/integrate_edit.js` logic, `design/js/integrate_work.js` screens, shown
in System for everyone with a key and in My work; `tests/browser/w6w13.test.mjs`, class `IntegrateBrowser` in `tests/test_pages.py`, seen red first; what
the page writes is judged by `tndb check`, `tools/tndb.py check`, the drive check of `tools/convert_2_0.py`, `tndb verify-signature` through the group's
registry (a copy changed by hand refused), `tools/release.py`, `tndb check-release` and `tools/design_build.py`, never by the page). W16: the releases table
says what today's design does with each release; a group's newest release whose rules fail is marked red with the release today's design keeps
(`design_build`'s own choice, from the design's `releases_used`), until a newer sound one supersedes it; a seal compares what moves against the newest
sound release, and proposes the version after the refused one. W6: the red marks, each traced to its cause and its owner (the group's subsystem
engineer), with the issues raised on each: every refused release today's design stands in for, and every refusal the design names. W11: *Raise issue*
from a mark brings its evidence; the issue is addressed to a group (and a node) and its subsystem engineer, written once as `issues/<n>-<group>.tnissue`,
signed with the raiser's key; the subsystem engineer assigns it in My work (a comment `issue:<id>` in the group's file, one revision: the issue file and
its signature never change); it is resolved by the release whose notes name it, and closed when today's design holds that release and no red mark is on
its evidence (both read, not written). W7: a sound release that moves an output a node of another group reads (against the group's previous sound
release) is shown in My work to that group's subsystem engineer, with what moves and which of their nodes read it; they answer fine or object,
because… (an objection says why), written once as `integration/<g>-<v>.<group>.tnanswer`, signed; on an objection the system engineer (registered as
such in the releasing group) decides one of three, `integration/<g>-<v>.systems.tnanswer`, signed; release anyway keeps the objection in the record and
raises it to the programme manager. The test drives register a system engineer, `Test Systems`, and make Test Second fsw's subsystem engineer.
`tools/example_group.py variant DIR` makes a drive cut with the flight algorithm blocks and a programme group (never committed), for W8's flight images.
The W1-W3 browser test's intermittent W3 failure in the full suite was the test, with a race in the page: it waited for the node's signature table,
which is drawn empty before the signature lands, so a slow signing chain (sign, journal, write, reload) read it empty; proven by slowing
`crypto.subtle.sign` by 1.5 s, which gave the same failure every time and passes with the fix (the test waits for the signature's row or a refusal; the
editor's refresh paints only its newest run, so an older one finishing late cannot paint stale signatures). No engine crate other than `trinetra-app`
(its generated pages) was changed. Left for S8.12b: W8 (the design release, its integration checks and flight images; the app's flight routes seal only
the opened design, so writing `design/flight/` needs a route change), W9 (each level's review of a release), W10 (programme decisions and taking one back;
the Programme workspace), W12 (updating a group's base), W13 (a breakdown and its reproduce check; a new group mounted); node-level red marks are on the
health map (Explore, Health), not yet in the red-mark list; My work's requests, releases at your valve and decisions due are still named as not read.

**S8.12b** is W2 (node files issued), W8, W9, W10, W12 and W13 in the page and the installed app (`design/js/release_edit.js` logic,
`design/js/release_work.js` screens, shown in System, in the node's page, in the Programme workspace and in My work; tours `system-edit`, `node-edit`,
`mywork` and `programme`; `tests/browser/w8w13.test.mjs` in three phases (the page; the installed app; the page on the drive the app released), class
`ReleaseBrowser` in `tests/test_pages.py`; what is written is judged by `tndb check`, `tools/tndb.py check`, the drive check of `tools/convert_2_0.py`,
`tndb verify-signature`, `tools/release.py`, `tools/flight_build.py verify`, `tools/pcode.py run` and `tools/design_build.py`, never by the page). W2:
the subsystem engineer issues nodes from a sheet, one a line (id | label | under | answer | node engineer | method), each its own node file (open, under a
node or mounted block of the group, its method written from a formula when given) and the group file in one revision, every file or none; an id taken,
a place outside the branch or a person not registered as a node engineer is refused by name. W13: the node engineer asks for a node to be broken down
(a request `breakdown:<node>` in its file, saved at once); its subsystem engineer breaks it down (its behaviour `children`, its method kept as the
block's estimate, the request answered, the children issued in the same write) or mounts a new group on it (*Mount a new group on it* fills Start a
group's mount; the node file is not touched); whether the children reproduce the node's cases is shown case by case (`case v1: <node> expects 19 and
its children give 17 (the estimate gives 19)`), held by `tools/pcode.py run` on the children's methods. W8: the integration checks on today's design,
each with what it found: the seal and the signature chain (a conversion baseline passes, named), the base still fitting, every node's method run on its
cases (a flight algorithm's positional vectors are left, by name, to the flight build's own tests, which every image's seal runs), no relation from an
assistant, both ends of every declared range (the health map's verdicts), the declared loop and every evidence closure (each refused by name: the
application cannot show them here), the breakdowns reproducing, every red mark raised as an issue, every answer in. One refused refuses the release
whole, by name. Only the system engineer releases, in the installed app (a page says by name that the flight images need it): `design/design-<v>.tnrel`
(year.month.sequence) with its integration record, signed (`tndb verify-signature` holds), the same as `design/design.tnrel`, a flight image per chosen
target sealed by the app's flight route into `design/flight/` (the route now takes a released design named by its place in the drive,
`design/design-<v>.tnrel`, and nothing else; Rust test seen red first), the previous release with its images into `design/archive/`, `design/NOTES.md`
and `readable/` (Groups, Nodes, Status CSV); any failure takes every written file back. The app's drive route now serves `readable/` (test seen red
first). W12: what moved under a group since its base (its mount, each input that changed in meaning, for its node engineer); the base updated with one
revision. W10: the Programme workspace: decisions (gate, risk, case or KPI, margin policy, new case) on the design released last, each a node
`decision_<n>` of the programme's branch signed by the programme manager (`programme manager` is an owner role) and sealed in a programme release;
taking one back is a later decision that names it (`withdraws`); a decision says why or is refused. W9 and My work: each of your levels' review of the
design released last (the node engineer: each node as written or changed since; the subsystem engineer: the group and its base; the system engineer: the
integration record, the flight images and the signature), Requests (breakdowns asked), Releases waiting at your valve (group releases sealed after the
design released last) and Decisions due; the placeholders are gone. `tools/example_group.py variant` keeps `nav_onboard_orbit`, without which the
variant's flight build does not compile. Changed among the engine crates: only `trinetra-app` (`flight.rs`, `drive_fs.rs`, its generated pages).
Not done: node-level red marks in the W6 list (still on the health map); the W9 test's drive shows a node changed since the release, not one that holds
as written, because its nodes are given their engineer after fdir 0.1 is sealed; the browser test was written before the screens, but its first run was
with the screens in place (only the two Rust route tests were seen red first).

**S8.13** is bringing data in (§7) and the eight ease-of-use points (§8), in the page and the installed app (`design/js/data_in.js` logic,
`design/js/ease.js` §8 logic, `design/js/data_in_view.js` screens in the node's page, *Bring data in* and *Live in today's design*, and in System,
*A customer's case*; manual pages `application` and `data-in`, tour `data-in`; `tests/js/data_in.test.mjs` (class `DataIn`), `tests/browser/datain.test.mjs`
(class `DataInBrowser`), judged by `tndb check`, `tools/convert_2_0.py check`, `tools/design_build.py` and `tools/pcode.py run`, never by the page). §7:
a number with its unit and source (`550 km; Wertz 1978, p. 41`), converted to SI and said so, a unit of another kind refused by name and never converted
(money, dB, bits are not converted at all); a range (`500 to 600 km`, `± 5%`) kept as the output's range, an open value; a formula as written, its inputs
found and drawn, each unit asked, the units checked by the pseudocode checker and a mismatch named, then written as the method; a worked example or one's
own tool's results pasted or as a CSV (a units row read), each number to SI, tried on the method at once, kept as test vectors with their provenance
(published source or independent tool, where in it); a PDF, picture, CSV or script kept beside the node (a script as code; an executable or Excel file
refused by name); a similar node's method or a method template copied in; a customer's case CSV in the case format checked line by line and key by key
(header, keys, order, units, ranges, levels; refused with the line) and written to `cases/<id>.tncase`, never over one. Each is one change in the node's
journal (Undo and Redo). §8: 8.1 My work opens on the one next step, a click from it; 8.2 checks in plain words with the step's name, a test vector
compared in words; 8.3 checked as you type (already met, unchanged); 8.4 the node worked out in today's design as it is typed, with the nodes and
closures it moves (the health map's own code; nothing written); 8.5 nothing lost (already met, shown again by Undo/Redo of what was brought in); 8.6 no
workspace shows a developer's step number; 8.7 Help opens on the guide for the screen, and fields show their example; 8.8 a browser that cannot open
folders and a design opened alone say so with what to do (already met: shown by test, not rebuilt). The application's example formula is neutral
(`y = a * x^2 + b`): a relation is never in application code (`tools/boundary.py`). No engine crate other than `trinetra-app` (its generated page) was
changed. Left: a whole system on one sheet (W2's breakdown); live impact overlays the node's content, not changed inputs or bindings; a range without a
nominal leaves the value to give; My work does not yet gather contract requests; Excel files until a reader is vetted. On the example design the edited
nodes are run models (no one value), so the live view says so and nothing moves there; a node that moves another is shown on `tests/regression/design.tndb`.

**S8.7** is variations and impact in the page and the installed app (`design/js/variation.js` logic, `design/js/variation_view.js` screen in Explore,
Variations, `design/js/variation_cli.mjs` for the tools; the server's `engine/crates/trinetra-app/src/variation.rs`, `POST /v1/variation/run`;
`tests/test_variation.py`, `tests/browser/variation.test.mjs`, class `VariationBrowser` in `tests/test_pages.py`, the S8.7 block of the app's route
test). A variation is a `.tncase` (D4): its base case and scenario, the design it was made on, and its lines, each a case row (value and range), a stated
node, or a run setting (`engine.`, `fsw.`, `time.` ... as `adcs run --set` takes it); anything else, a value outside its range, a key given twice or a
variation that changes nothing is refused by name. Saved, it is the person's file, never the design. Its impact against the open design: where each line
acts (a case row: closures, budgets and the run; a node: the closures only, the engine flies the design's stated value; a setting: the run only), the
closures and nodes that move (equal to `tools/health.py` on a copy of the design with the variation written in) and every budget line before and after
(equal to `tests/system_expect.py` on that copy). In the installed app it flies beside its base, the same flight software, seed and duration (C, Rust,
or soft OILS on the emulated OBC; refused by name with what is missing): the derived case is written in the store under `variations/<id>/`, the settings
go in as `--set`, both runs carry `variation.json` (the id, the file's SHA-256, its role, the base run, what was flown, the hash of the configuration
the flight software booted with) and are listed with it; the screen shows each KPI of the two manifests and, from two soft-OILS runs, the budget's
flown lines (CPU load, deadline) from those runs. No engine crate other than `trinetra-app` was changed. Left: a variation's own Monte Carlo and
campaigns (a closure judged by runs is judged on the design's runs, said on the screen); `kpi_verdict_confidence` is read by `tools/evaluate.py` from
`data/stated.json`, not the design, so a variation of that node moves the page's closure and not the tool's (a page/tool difference older than S8.7).

**S8.14** is the page with the engine in WebAssembly (D2): `apps/TRI-NETRA.html`, opened from disk with nothing installed, flies a case of the
design it has open with the Rust flight software, in the browser (`engine/crates/adcs-web`, built for `wasm32-unknown-unknown` by
`tools/engine_wasm.py`, the relations crate's toolchain: cargo and rustup's target, nothing else; `design/js/engine_wasm.js` reads the open design's
`meta`, `engine_input` and `design_case` rows with the page's own SQLite into the engine's request and flies it on a fresh instance in a worker;
`design/js/run_page.js` is Explore, Run in a page; `tests/test_engine_wasm.py` with `tests/js/engine_wasm.test.mjs`, check `engine-wasm`;
`tests/browser/wasmrun.test.mjs`, class `WasmRunBrowser` in `tests/test_pages.py`). `tools/engine_wasm.py page` puts the engine in the shell's
place for it, gzip then base64: 5,777,392 bytes of WebAssembly (4.4 MB of it the design's compiled tables: the DE440 slice, the space-weather and
EOP tables), 1,478,040 bytes in the page, which is 3,289,085 bytes in all; `tools/pages.py` leaves the place empty, so the installed app's copy
of the shell does not carry it (the app flies the native engine). The engine source changes are target-gated and leave the native engine
unchanged (the baseline and the new `adcs` give identical channels.csv, metrics, build id and mode log on 7 runs, C and Rust; the golden check
says no difference): on wasm32 the C flight software is not compiled and is refused by name (`adcs-fsw-abi`), SQLite is not linked (the page hands
the engine the rows; `Design::from_rows`, which `Design::open` now uses too), the run's wall clock reads zero, and the precision orbit reads the
DE440 records the design carries (1 Dec 2026 to 1 Feb 2028 TDB, which the engine already reads ahead of the kernel), a run reaching outside them
refused by name (`adcs_sim::pop_slice_refusal`); `rec::channels` and `rec::channels_csv` are `rec::write`'s own text, factored out.

**Equality with the native engine: not bit for bit; DR-vv-003's rule for a run on another libm, met.** The native build of the same crate is the
native engine (its channels.csv is `adcs run`'s byte for byte, its metrics bit for bit). The WebAssembly is not: `wasm32-unknown-unknown` has no
glibc, and Rust's std takes sin, cos, exp, ln, atan2, powf, asin, acos, tan, atan, log10, sinh and hypot from its port of musl's libm, which gives
other last bits than glibc on some inputs (measured: each of those differs on 200,000 inputs; sqrt, fused multiply-add and powi agree; the
arithmetic is IEEE 754 in both). The native C = Rust parity is bit-exact only because both call the host's libm, which the browser does not have;
the page cannot be made bit-exact without changing the native engine's maths (and so every stored result). The test holds five flights
(detumble_ais whole, fine_hold_img 900 s seed 7, sun_mtq_ais 1200 s seed 3 with a density setting, slew_img whole, mission_img whole) to the rule
DR-vv-003 states across toolchain fingerprints: every verdict, the algorithms, the mode log, the flight software build and every fact equal; every
metric within 5 % (`campaign_relative_tolerance`). Measured: every verdict equal, 22 of 27 metrics bit-identical, four within 9e-9 relative, and one
outside the golden table's own per-metric tolerance (1e-6): **mission_img's `ape_los_last_half_orbit_p9973`, 0.0053832 in the page and 0.0053698
natively, 2.48e-3 relative, both passing** (a fine-pointing percentile after 17,220 s of a closed loop carrying the last bits; the same effect as the
1.41e-2 DR-vv-003 records for campaign runs across machines). The test prints every such metric by name; the tolerance was not tuned to the
measurement. The recorded channels differ in their last bits (about 1e-5 relative on the attitude after 17,220 s). In WebAssembly (V8), a 900 s
fine hold flew in 0.9 s and the whole 17,220 s detumble in 5.7 s (1.7 to 2.9 times the native time).

What a page cannot fly is said by name (`CANNOT_IN_PAGE`, and refused by the engine): the C flight software, soft OILS (QEMU and the firmware),
campaigns and sweeps of a run setting, the flight build, a precision orbit outside the design's DE440 slice; each with the installed app. A design
built for another toolbox, a scenario the design does not hold, a bad seed or duration are refused by name. Left: the kits (`tools/kit.py`) still
ship the shell built by `tools/pages.py` alone, without the engine (it needs the wasm32 target on every release runner; `tools/engine_wasm.py page`
makes the one with it); a run flown in a page is not kept (a page has no store): its channels and result are saved as files, and it has no figures
or report (`adcs-plot` is not in it); the result id and input hash of `store::provenance` are not computed in the page (they read the clock, which
wasm32-unknown-unknown has not); whether DR-vv-003's 5 % is the owner's tolerance for a single run in a page, rather than the golden table's per-metric
one that mission_img's APE exceeds, is the owner's to say (DR-vv-003 is unsigned). Seen while checking, not touched: `WriteBrowser`'s W3 signing step fails about one run in
three (it reads `node-signature-table` as soon as it appears, sometimes before the signature lands: "Nobody has signed this node yet"); it passes
alone more often than not and S8.14 changes nothing it drives.

**S8.15** is CI driving every done-when line, installed and as a page. `docs/S8_DONE_WHEN.toml` is the ledger: every line of S8's sources
(the plan's done-when P1-P7, OPERATING §11's W1-W16, §7's rows D7.1-D7.10, §8's points E8.1-E8.8, §4's five workspaces, the inventory's
S8.3-S8.14), each with its source's own words, its data (the converted design `tests/regression/design.tndb`, the example group
`tests/fixtures/example_group` and the drives cut from it), the tests that drive it installed (through the `trinetra-app` binary: the page it
serves, its routes, its store) and as a page (`apps/TRI-NETRA.html` from file://), or the page's refusal by name (D2), or what is owed and why.
`tools/done_when.py check` (check `done-when` in `tools/check_all.py`; `tests/test_done_when.py`, class `Ledger`) reads the sources itself and
refuses by name a source line the ledger lacks, a mode with neither a test nor a reason, a test that does not exist (a Python `file::Class::method`
parsed, a browser step's title found in its `.test.mjs`), a line without its data; the owed lines are printed by name on every check, and
`--strict` fails them. `tools/done_when.py run [--shard K/N]` runs every Python test the ledger names (35, whole classes dealt into the shards)
with `TRINETRA_REQUIRE_OILS=1`, and a skipped test fails by name (a mode not driven). CI's job `done-when` (three shards) builds the release
`trinetra-app`, `adcs-cli` and `trinetra-design`, the firmware and instruction counter (`make -C fsw obc`, with the ARM compiler and QEMU), the
engine in WebAssembly, installs Playwright's Chromium, checks the ledger and runs its shard.

The ledger: 58 lines. As one partition: 35 driven installed and as a page; 5 driven installed with what the page cannot do refused there by
name (P1, P5, P6, W8, S8.6); 1 the page's own (S8.14, the engine in WebAssembly); 10 owed in a mode (P3, P4 and S8.5 in the page only, driven
installed); 6 made of others (`same_as`); 1 outside the application (W15, the developer's loop, held by the golden, kit and Rules tests). The
check's own summary counts overlapping kinds (46 with a test in both modes, 8 with a refusal in the page). **Owed, 13 lines**, each for want of product
code: P3 and S8.5 in the page (a run flown in the page has no figures or report: `adcs-plot` is not in the WebAssembly build, and a page has no
store); P4 in the page (the Variations view does not fly through the page's engine); W14 (a request to the developer, with its example, is not
built); W16 (of its rows only "a group's latest release is refused" and "a group release is wrong" are driven: re-releasing from
`design/archive/`, a node file left in Downloads, a deputy signing and the drive unreachable have no test, the first three no screen); D7.2 (a
lookup table is not built); E8.4 (live impact overlays the node's content, not changed inputs); WS My work (contract requests are not gathered);
WS Programme (health per case and customer, gates, risks, the organisation); WS Explore (a released design from the archive, two side by side);
P7, S8.7 and S8.13 through the lines they are made of.

Tests added, written before they were run against the app: `tests/browser/app_drive.mjs` puts a drive in a folder, opens it in the app by its
path (`drive-path`, `build-design`) and reads back what the app wrote; with it W6, W7, W11, W16 (`w6w13`), W2, W8, W9, W10, W12, W13 (`w8w13`,
both phases, and W12's rebase now driven in both modes), §7 and §8 (`datain`; 8.8's test is the page's), My work, See and Health (each design
in an app started with it, `TRINETRA_DESIGN`) run in the installed app as well as from file://, each its own test method (`..._installed`); W1 in
the app on a new drive (`w1w3`); W5's second person in the app (`w4w5`); the installed app flies the C flight software and lists it (`run`, (d));
`TRINETRA_REQUIRE_OILS=1` fails `CampaignBrowser` and `VariationBrowser` where soft OILS is not ready, instead of skipping. Seen and fixed in
the tests, not the product: in the installed app the seal rebuilds today's design, so W11's issue reads "closed by fdir 0.3" there and "resolved
by" in the page; the app page shows two tours at once (My work's key, then the drive opener), so the tests close the top one first; and a page that
opens a drive in an app already holding a design shows the old header before the build ends, the build's render then resetting the tabs, so
the tests wait for the build (`tnShell.app.building`). No engine crate changed, and no generated file was edited (`tools/pages.py check`,
`tools/manual.py --check` pass).
Run here as CI runs it (the release binaries built, `make -C fsw obc`, QEMU and Playwright's Chromium present): `python3 tools/done_when.py run`,
35 tests, 0 failed, 0 skipped, in 22 min 20 s (180 browser steps PASS, none FAIL); `python3 tools/done_when.py check` as above. Not run here: the
CI job itself (it runs on the next push), and its three shards apart (`--shard`, checked by `tests/test_done_when.py` to deal every class once).

**S8.15b, part A** drives three of the owed lines: P3 and S8.5 in the page, P4 (and S8.7) in the page, and WS Explore in both modes.
A run flown in the page now has the installed run's figures and report: `adcs-web` links `adcs-plot` and its `fly` answers with the run's
manifest (`rec::manifest_value`, factored out of `rec::manifest` in `adcs-sim`; the native manifest is unchanged), every figure as SVG and the
report as HTML and PDF. `run_page.js` shows them (`page-run-figures`, open, print and save the report) and keeps the run in this browser
(IndexedDB `trinetra-page-runs`, `keptRuns` in `engine_wasm.js`), listed with the runs when the page is opened again (`page-runs-box`) and
forgotten on request. It says plainly that it is not bit for bit: the page's engine uses musl's libm, so DR-vv-003 holds it (every verdict
equal, every metric within the design's `campaign_relative_tolerance`, 5 %). The Variations view flies a variation in the page (`var-in-page`)
through the same engine, beside its base, as `POST /v1/variation/run` does installed (the installed path unchanged): the base case's
`design_case` lines replaced as `variation::derive` does, settings sent as `set`, a stated node reported as not flown, a variation with no
scenario refused by name; both runs kept and listed. Explore gains a tab, "Released and compare" (`compare_view.js`, `compare.js`): the drive's
released designs (`design/archive/*.tnrel` and `design/design-<v>.tnrel`, listed by `release_edit.js`'s `releasedDesigns`, read only) or a
file picked from disk open as the open design ("Opened from" in the header); two designs side by side show the tables, values, case rows,
closures and verdicts that differ, by the existing logic (`release.js` `compare` for nodes, `health.js` for closures and verdicts, the row diff
of `tndb compare` ported); the same design twice and a file that is not a design are refused by name.
Tests: `tests/test_engine_wasm.py` (`a_flight_in_a_page_has_the_installed_runs_figures_and_report`: the WebAssembly crate's own figures equal
`adcs figures --full` byte for byte and its report's verdicts `adcs report`'s); `wasmrun.test.mjs` steps (d) and (e); `wasmvar.test.mjs` (new,
`WasmRunBrowser::test_a_variation_flies_in_the_page_beside_its_base`, each KPI against `adcs run` of the base and of the derived case);
`explore.test.mjs` (new, `ExploreBrowser`, page and `_installed`, against `tndb compare`, sqlite and `health.py`). The tests were written
alongside the code, not all before it. Manual: the Explore and page rows of `07_application.md`, a section on released and compared designs, a
tour `compare`. Engine crates changed: `adcs-sim` (`rec.rs`, the manifest factored, output identical) and `adcs-web`; `tools/golden.py check`:
124 scenario(s), no difference. The WebAssembly grew to 5,996,120 bytes (1,570,680 in a page).
The ledger after it: 58 lines, **owed 8**: D7.2, E8.4, W14, W16, WS My work, WS Programme (in hand elsewhere), P7 and S8.13 through the lines
they are made of. 46 driven installed and as a page; 9 with the page's refusal by name (P4 gains "a variation with no scenario").
Run here as CI runs it (release binaries, `make -C fsw obc`, the engine in WebAssembly, Playwright's Chromium): `python3 tools/done_when.py run`,
39 tests, 0 failed, 0 skipped, in 23 min 28 s (222 browser steps PASS, none FAIL); `tools/pages.py check`, `tools/manual.py --check` (0
problems), `tests/test_done_when.py` (10 passed) pass. Seen and fixed in the test: the installed Explore test builds today's design, so it
runs with a store of its own (the repository's runs linked in as evidence), never writing into `matlab_sils/store`.

**S8.15b-B** drives six of the owed lines, each installed and as a page, and takes them off the ledger's owed list. **W14**: in My work,
*Requests for the developer*, the node engineer chooses the node it holds up, what the code needs (a toolbox function, a port type, a picture
or a check, a flight target or rig channel, a fault in the application, the engine's core, a translator, the flight software's runtime or the
rigs), what is needed and its example; a request without its example is refused by name. It is written into the node file as a
`change_request` `developer:<node>` (kind, what, example; no signature touched), every request on the drive is listed, and the node's page says
what it waits for (`design/js/recover_edit.js`, `recover_work.js`). **W16**, its remaining rows: a deputy (`member_key.deputy_of`) writes and
signs the node of the person they stand for, in that person's role, the signature table saying *deputy of* (`drive_edit.js` `writeCheck`,
`signNode`); *Save by downloading* on the node gives one file named `<node>.node.tndb`, with the unsaved changes as a revision, and says where it
goes; System's *Since each signature* names each signed node unchanged since its last signature (by content hash) or changed since; a save that
fails because the drive cannot be reached says so by the drive's name, with what to do, nothing lost (the changes stay in the browser's
journal) and the save goes through once it is back; System's *Release a good design again* releases an archived design under a new version,
saying why (its nodes unchanged, a line in its integration record, its flight images, the wrong one archived, NOTES.md's **Why.**), installed;
the page shows what it would do and refuses by name (D2) (`release_edit.js` `reReleaseImpact`, `reReleaseDesign`). **D7.2**: *A lookup table*
under Bring data in keeps a datasheet's table (a header row, a units row, a row per part) in the node's content, section `table`, each figure in
SI with its source; a figure without its unit, a key given twice, a cell that is not a number are refused by name (`data_in.js` `lookupFrom`).
**E8.4**: the live view works out the node's bindings as typed too (`ease.js` `liveImpact`, `inputChanges`): *w_n now reads fsw_tune_mtq_wn,
not gc_0*, and each closure with its answer before and now; on the example group's closure variant (`tools/example_group.py variant DIR
--closure`: the example cut plus the settling-time closure of `ais_img_3u` and what decides it) rebinding gc_2 moves
`kpi_settling_time_after_a_slew_analysis` from pass to fail before anything is saved, and `tools/health.py` says the same: pass on today's
design built from the drive (gc_2 as its group sealed it), fail with gc_2's inputs as saved put in its place, as the next seal would.
An input that reads no node is the node's own parameter, not a binding, and is left as the design has it. **WS My work**: *Contract requests*
gathers, from every node file, the requests addressed to you: to answer (asked of a contract your group owns), asked by you (and answered), to
acknowledge (a contract a node you write reads has changed). **WS Programme**: beside the decisions, mission health per case (each KPI's answer,
verdict, by analysis or evidence, margin, from the health map on today's design), per customer, the gates decided, the risks decided and each
node's belief record, the organisation (each key, group, role, deputy, nodes); what the drive does not hold yet is shown as absent, by name:
cost and price targets, a case's customer (no `meta.customer` line), the gate criteria of the order lifecycle, a risk register, the programme file.

Tests, written first: `tests/browser/w14w16.test.mjs` (class `RecoverBrowser`, `..._in_the_page` and `..._installed`, its drives an example copy
with a reader and a deputy, and the integration variant with two designs released by its system engineer); two steps in
`tests/browser/datain.test.mjs` (the lookup table, held by Python to the catalogue's own derived SI figures; the live rebinding, held to
`tools/health.py`). What was written is held to `tndb check`, `tools/tndb.py` check, the drive check, `tndb verify-signature` (the deputy's
signature, the design released again), `tools/flight_build.py verify` and `tools/design_build.py`. The ledger: owed 5 lines (P3, P4, S8.5 and
S8.7 in the page; WS Explore, another step's), from 13, and none once S8.15b-A is merged; P7 and S8.13 follow D7.2 and E8.4. No engine crate's code changed: the app's embedded
`shell.html` is regenerated by `tools/pages.py app`.

**S8.16** is the removals (D7), the gates and the report (`docs/S8_REPORT.md`). Removed, every reference searched and
updated first (code, tests, check_all, the workflows, kit.py, build_wheel.py, the registry, the manual and tours, the
skills and agents) and the generated files regenerated: `tools/delivery.py`, its test and `tests/js/waves.test.mjs`
(which served only it), with release.js's deliveries and acceptance and the group page's Deliveries; `groups.py`'s
`wave_of` (only delivery called it; `WAVES` and its check kept, since `tools/convert_2_0.py` carries each group's wave
into the converted design); `tools/group.py merge` (evaluate.py, `adcs-sim`'s refusal text and the Python package now
name `tools/design_build.py`); the test apps (`groupcode.py deliver`, the testapp page and module, its browser test, the
TestApps test, the kit's entry); the node-form intake in `release.js` and the group page's *Import node forms*; the
desktop app's old page (Fly, Runs, Design: `app.template.html`, `app_app.js`, `page.html`, the `/legacy` route, its
browser test, the shell's link to it; the ledger's S8.5 line drops that test and is still driven). `release_notes.py` no
longer makes the 1.0 shipping table. **Kept: the three 1.0 pages, Files, Node and Group**, because `tools/drive_pack.py`
packs exactly those into the Drive pack that ci.yml's `drive-pack` job builds on every push; they go when the Drive pack
moves to 2.0 or is retired. The gates at 4560acdc: `tools/done_when.py check` owes nothing (58 lines); `tools/done_when.py
run` 40 tests, 0 failed, 0 skipped; `tools/check_all.py` 26 of 29, failing on trace (req.slew, req.wmax, req.dump),
the design loop (ais_3u's Rust soft-OILS power verdict, in `verify_nodes.py` and two of its tests) and
`test_design_build`'s health-map test (the stored ais_img_3u campaign now meets APE and AKE in 12 of 12, where the test
holds 0 of 12); `tools/golden.py check` 124 of 124, no difference. Not run here: CI's `done-when` job on GitHub.

**S8.16b** (11 Dec 2026) moves the Drive pack to 2.0 and removes the three 1.0 pages, at the owner's word: "Move the Drive
pack to 2.0" (`docs/S8_REPORT.md` §7). `tools/drive_pack.py` now packs `apps/TRI-NETRA.html` with the engine in WebAssembly
(`tools/engine_wasm.py`), the repository's design converted into a 2.0 drive (`tools/convert_2_0.py`, laid out as
`tools/drive.py pack` lays it: 21 groups, 1,372 node files, each group's baseline release 0.1, the cases, readable CSVs, the
guides, each folder's NOTE.txt), today's design built from those releases (`design.tndb`, `tools/design_build.py`), START
HERE.txt and a manifest that `tools/drive.py verify` reads too (1,591 files, 212 MB). Not in it: the example group (a CI
fixture whose member keys' passphrases are published in it) and anything of 1.0 (`--verify` refuses `Apps/`, `Design/` and
`Guides/` by name). ci.yml's `drive-pack` job installs the WebAssembly target and verifies the pack against its manifest.
Tests first: `tests/test_drive_pack.py` expects the 2.0 contents (red on the 1.0 pack: `build() got an unexpected keyword
argument 'wasm'` and three verify failures), and ShellBrowser's `test_the_drive_packs_application_opens_the_drive_packs_drive`
opens the packed drive in the packed page from file:// (`tests/browser/shell.test.mjs` step (d); red the same way). Removed,
every reference searched first (code, tests, check_all, the workflows, kit.py, build_wheel.py, the registry, README, the
manual and tours, `.claude/skills` and `.claude/agents`): the three templates, `files_app.js`, `group_app.js`, `node_app.js`
and `node_view.js` (reached only by them), the browser tests `files`, `group`, `node`, `help` and `release`,
`test_pages.Browser` and `test_release.Browser`, the guides for authors, leads and TRI-NETRA Files and the seven tours of the
three pages (15 files). **Kept:** `release.js` and `structure.js`: the shell's Compare uses `release.js`'s `compare`, and
their seal, re-issue and structure actions write, under Node, what `tools/release.py`, `tools/group.py` and the library's
`check-release`, `verify-releases` and `check-folder` are held to (`tests/test_release.py`, `tests/test_structure.py`;
check_all's `release` and `structure`); `tools/group.py`'s words "the group app" stay because the library must print the same.
No engine crate's code changed: `trinetra-app`'s embedded `shell.html` is regenerated by `tools/pages.py app` (the manual in
it). The gates at 35dbcfe1: `tools/done_when.py check` owes nothing (58 lines); `tools/done_when.py run` 40 tests, 0 failed,
0 skipped; `tools/check_all.py --only` lint, commands-doc, boundary, design-files, structure, release, done-when, carry,
engine-wasm and offline-pages, 10 of 10 ok; `tools/pages.py check`, `tools/manual.py --check` (6 pages, 15 tours, 0
problems); `tools/golden.py check` 124 scenario(s), no difference.
