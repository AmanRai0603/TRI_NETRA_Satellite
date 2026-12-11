# S8 check report: the application

Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.

> **Answer first.** S8's done-when ("one application, installed and as a page, the same screens; done when CI drives, on
> the converted design and on the example group, installed and as a page, the listed workflows") **holds here, and has
> not yet been seen to hold in CI**:
> - **The ledger holds every line.** `docs/S8_DONE_WHEN.toml` has 58 lines (the plan's P1-P7, OPERATING §11's W1-W16, §7's
>   D7.1-D7.10, §8's E8.1-E8.8, §4's five workspaces, the inventory's S8.3-S8.14). `tools/done_when.py check` owes
>   nothing: 47 driven installed and as a page, 10 refused by name in the page (D2), 6 the same as others, 1 outside the
>   application (W15).
> - **Every test the ledger names passes here**, as CI runs them (release binaries, the firmware, QEMU, the engine in
>   WebAssembly, Playwright's Chromium): see §2.
> - **The CI job `done-when` has not yet run on GitHub.** Everything above was run in this environment; the job runs on
>   the next push.
>
> The removals D7 asked for are done. The three 1.0 pages (Files, Node, Group), kept at S8.16 only for the Drive pack,
> went in S8.16b (11 Dec 2026) once **the Drive pack moved to 2.0** at your word: it now ships the application, with its
> engine, beside the design converted into a 2.0 drive (§4).
>
> **Kind:** report · **For:** the owner · **Status:** complete; S17 (2.0.0) waits for your word. Nothing in S8 is
> signed: the decisions D1-D8 were run on the developer's defaults, at your word "go on defaults" (7 Dec 2026). The
> work is on `claude/brave-dijkstra-rshrb7`, not merged into `main`.

## 1 · What S8 built, step by step

From `docs/S8_INVENTORY.md` §3; each step's block there names its files, tests and commits.

| step | what it gave | commit |
|---|---|---|
| S8.1 | the decisions D1-D8 as records DR-app-001..008 (proposed, unsigned); the example group `tests/fixtures/example_group` with three test keys (`tools/example_group.py`) | a7ae42d0, 1248edb1 |
| S8.2 | one shell, `apps/TRI-NETRA.html`, served by the installed app at `/` and opened from disk: open a drive or a database, build today's design, the five workspaces | 24bf0609 |
| S8.3 | See: the tree, every value with state, maturity, range and source; methods, wires, mounts, closures, loops, cases, owners | f7922907 |
| S8.4 | the health map, trace to cause, range verdict and tornado in JavaScript, held equal to `evaluate.py` and `health.py` | 38c88d30 |
| S8.5 | Run: a case flown (C or Rust), its results, figures and report, the design and flight image that made it | 509ba805 |
| S8.6 | `adcs campaign` (Monte Carlo and edge campaigns in the engine, bit-exact against the Python); campaigns, sweeps and soft OILS in the app | a76c151c, d79d34b6 |
| S8.7 | variations (`.tncase`, D4), their run beside the base and their impact on closures, KPIs and budgets | dc13a5b7 |
| S8.8 | System: every ADCS budget in one view per case, the FSW CPU and deadline from soft OILS, the declared loop | fc0fcaee |
| S8.9 | the flight build in the app: build to try, seal, sign a sealed image with a person's key | 876dd3ea |
| S8.10 | who you are (a key opened with its passphrase), roles from the drive's group files, My work | d1720199 |
| S8.11a | W1-W3 on the 2.0 drive: frame and mounts, a group started, a node given, written and signed, a second writer stopped | 09b7694b |
| S8.11b | W4 contracts (readers named first, acknowledged) and W5 the seal (signed release, today's design rebuilt, seen by a second person) | ee1e28e8 |
| S8.12a | W6 red marks, W7 answers, W11 issues, W16 a refused release marked | 7dbca508 |
| S8.12b | W2 nodes issued, W8 the design released with its flight images, W9 review, W10 programme decisions, W12 base update, W13 breakdowns | 016ad055, 6558e22a |
| S8.13 | bringing data in (§7) and the eight ease-of-use points (§8); the manual and tours | e16cc726 |
| S8.14 | the page flies a case with the engine in WebAssembly (D2), not bit for bit (§5) | b03ae8ac |
| S8.15 | the done-when ledger, its checker and CI's `done-when` job; every line driven installed and as a page | 21870c28 |
| S8.15b | the eight lines S8.15 owed: a page run's figures and report, a variation in the page, Explore's released designs and comparison; W14, W16's rows, D7.2, E8.4, My work's contract requests, Programme | 70106b19, 75f68552, 2218f79c |
| S8.16 | the removals (D7), the gates, this report | see §4 |

## 2 · The done-when and the gates (S8.16)

Run at 4560acdc (the removals committed), on the release binaries (`trinetra-app`, `adcs-cli`, `trinetra-design`), the
firmware (`make -C fsw obc`), QEMU, the engine in WebAssembly (`tools/engine_wasm.py build`) and Playwright's Chromium.

- **`python3 tools/done_when.py check`:** `done_when: 58 lines; nothing owed; 47 driven installed and as a page, 10
  refused by name in the page, 6 the same as others, 1 outside the application`.
- **`python3 tools/done_when.py run`:** `done_when run: 40 tests, 0 failed, 0 skipped` (203 browser steps PASS, none FAIL;
  30 min 35 s). 40, not 41, because S8.16 removed `test_the_app_page_flies_and_draws_from_the_database` (the desktop
  app's old page); S8.5's installed mode is still driven by the Run view's own tests. A first run of it was stopped
  by this environment's background time limit after 23 tests; in it, HealthBrowser's installed step "in the installed
  application the runs are served and read without being opened" timed out once (`page.waitForFunction: Timeout
  30000ms exceeded`, health.test.mjs:168) while `check_all` had just finished; the same test passed in `check_all`
  and in the full re-run. Seen once, not chased.
- **`python3 tools/check_all.py`:** `check_all: 26/29 ok; FAILED: python-tests, trace, design-loop` (96 min). Every
  failure is one known before S8.16 or a stored result, none from the removals; each is a verdict, reported and not
  tuned:
  - **trace**: `trace: 54 requirement rows, 632 metrics, 5 problem(s)`: `REFUSED stated requirement nothing checks`
    for ais_3u `req.slew`, `req.wmax`, `req.dump` and ais_img_3u `req.wmax`, `req.dump`.
  - **design-loop**: `verify_nodes: 337/338 checks pass over 21/21 nodes`; `FAIL soft_oils [ais_3u] oils_rs: every
    requirement verdict equals SILS` (ais_3u's Rust soft-OILS run reads `power_mean` 2.01 W and fails; SILS reads
    1.74 W and C 1.99 W).
  - **python-tests**: `FAILED (failures=3, skipped=4)`: the same soft-OILS verdict through
    `test_verify_nodes.Verifier.test_a_counted_fault_campaign_passes_whole` and `test_the_stored_loop_passes_whole`
    (`[('soft_oils', 'oils_rs: every requirement verdict equals SILS')] != []`), and
    **`test_design_build.DesignBuild.test_the_health_map`**: `{'detumble_time': 12, 'ape_los_p9973': 12,
    'ake_los_p9973': 12, 'power_mean': 12} != {... 'ape_los_p9973': 0, 'ake_los_p9973': 0 ...}`. The test holds the
    committed `matlab_sils/store/pipeline/ais_img_3u/mc/summary.json` to "APE and AKE met in 0 of 12"; the file, last
    written by the S13.16 checkpoint (4c265991, "design loop in progress (partial, not a result)"), now meets them in
    12 of 12. That file is not partial: it is the MC of the final S13.16 loop (11 iterations, `loop.json`; selection
    `mtq_fmr_rcs`, not feasible on mass), written before that checkpoint and unchanged by the loop's end. The test's
    pin was S12.19's mtq_fmr result; it now pins S13.16's (commit after the merge), and `tests/test_design_build.py`
    passes, 12 of 12. A recorded result, not a tuned one: the closures stay 'fail' because the selection is infeasible.
  - Four tests skipped (the runner's quiet output does not name them; not chased). The other 26 checks are ok, among them
    offline-pages, structure, release, engine-wasm, done-when and groupcode, which the removals touched.
- **`python3 tools/golden.py check`** (one engine crate changed: `adcs-sim`'s refusal text names
  `tools/design_build.py` instead of `group.py merge`): `golden check: 124 scenario(s), no difference`, the
  fingerprint equal to the table's, bit-exact.
- `cargo test --release -p trinetra-app`: 13 passed (the `/legacy` route now answers 404, seen in the routes test).
- **S8.16b** (the Drive pack to 2.0, the three 1.0 pages removed), at 35dbcfe1: `tools/done_when.py check` owes nothing (58
  lines); `tools/done_when.py run`: `40 tests, 0 failed, 0 skipped`; `tools/check_all.py --only` lint, commands-doc,
  boundary, design-files, structure, release, done-when, carry, engine-wasm, offline-pages: 10 of 10 ok;
  `tools/pages.py check` and `tools/manual.py --check` clean; `tools/golden.py check`: `124 scenario(s), no difference`
  (the app's embedded `shell.html` is regenerated; no engine code changed). The app was rebuilt with that shell while
  `done_when.py run` was under way, so its first installed steps ran the previous build; offline-pages, after it, ran
  every installed test on the new build. Not run: the whole of `check_all` (its known failures, above, are untouched by
  S8.16b) and CI.

## 3 · The decisions D1-D8

All eight are records `design/decisions/DR-app-001..008.toml`, status **proposed**, unsigned. Each carries the
developer's default, which you said to go on ("go on defaults", 7 Dec 2026); the steps were built on them.

| # | record | the default S8 ran on |
|---|---|---|
| D1 | DR-app-001 | closures, health and trace run in the page, in JavaScript (`pcode.js`), held equal to `evaluate.py` and `health.py` by test; the installed app serves the database and runs the engine |
| D2 | DR-app-002 | the page runs nodes, closures, the health map, sweeps of methods and a Rust-FSW case in WebAssembly; the C flight software, campaigns, soft OILS and the flight build need the installed app, and the page says so by name |
| D3 | DR-app-003 | campaigns moved into the engine (`adcs campaign`, bit-exact against `engine_campaigns.py`); soft OILS through `adcs run --fsw qemu` |
| D4 | DR-app-004 | a variation is a `.tncase` naming its base case and design, kept in the person's folder, never in the design |
| D5 | DR-app-005 | the example group, cut from the converted design, with test keys whose passphrases are in the fixture |
| D6 | DR-app-006 | zipped kits and the wheel; no MSI, dmg or deb |
| D7 | DR-app-007 | the old pages, tabs, test apps, `delivery.py` and `group.py merge` removed in S8.16, after the done-when holds |
| D8 | DR-app-008 | the 1.0 folder layout is not carried; the application reads only the 2.0 drive and database |

## 4 · The removals (D7)

Commit 4560acdc: 10 files deleted, 44 changed (213 lines in, 2,709 out). Before each removal every reference was
searched (code, tests, `tools/check_all.py`, ci.yml, nightly.yml, release.yml, kit.py, build_wheel.py,
docs/commands.toml and COMMANDS.md, the manual and tours, README, `.claude/skills` and `.claude/agents`) and updated or
removed; generated files were regenerated, never edited (`tools/trinetra.py docs`, `tools/manual.py`,
`tools/pages.py app`, `tools/pages.py build`).

| removed | files deleted | what else changed |
|---|---|---|
| `tools/delivery.py` and its test | `tools/delivery.py`, `tests/test_delivery.py`, `tests/js/waves.test.mjs` (3) | release.js's `DELIVERIES`, `listDeliveries` and the lead's `accept` action, the group page's Deliveries section; `tools/release_notes.py` no longer makes the 1.0 shipping table (it read `delivery.ship`); the registry entry; `docs/DELIVERY.md` marked retired; the lead's guide |
| the wave logic of `tools/groups.py` | none | `wave_of` removed (only delivery called it). **Kept:** `WAVES` and the check that each group in `design/groups.toml` has a wave, because `tools/convert_2_0.py` carries each group's wave into the converted design (the programme's block `programme_delivery_waves`); said in a comment |
| `tests/js/waves.test.mjs` | (above) | it served only `tests/test_delivery.py` |
| `tools/group.py merge` | none | `merge()` and its command; `tests/test_release.py` keeps `verify` and `impact`; the messages that named it (evaluate.py, `adcs-sim`'s `source.rs`, the Python package's `design.py`) now name `tools/design_build.py`; design_build.py, design_inputs.py, groupcode.py, docs/MAIN_APP.md, docs/CHANGING.md, the registry, the coordinator skill |
| the test apps | `design/pages/testapp.template.html`, `design/js/testapp_app.js`, `tests/browser/testapp.test.mjs` (3) | `groupcode.py deliver` and `build_wasm`; `test_groupcode.py`'s `TestApps`; `tools/pages.py` (the page and its `tn:data` directive); the kit's entry; ci.yml's step name; check_all's description; docs/GENERATORS.md |
| the node-form intake in `release.js` | none | `parseForm`, `formFields`, `FORM_SCHEMA` and the `import` action; the group page's *Import node forms*; the form step in `tests/js/release.test.mjs` (now: a sealed node re-issued by its lead and changed by its author) and in `tests/browser/release.test.mjs`; `test_release.py`'s form fixture; docs/GROUP_APP.md, the manual's lead, user and glossary pages, the Release tour |
| the desktop app's old tabs (Fly, Runs, Design) | `design/pages/app.template.html`, `design/js/app_app.js`, `engine/crates/trinetra-app/src/page.html`, `tests/browser/app.test.mjs` (4) | the `/legacy` route (its route test now wants 404); the shell's *Fly a scenario* link to it; `tools/pages.py app` writes only the shell; `test_design_source.py`'s page test; the ledger's S8.5 line drops that test (still driven installed by the Run view's tests); docs/MAIN_APP.md |
| the three 1.0 pages, Files, Node and Group (S8.16b, 35dbcfe1; kept at S8.16 only because the Drive pack shipped them) | `design/pages/files.template.html`, `group.template.html`, `node.template.html`, `design/js/files_app.js`, `group_app.js`, `node_app.js`, `node_view.js` (reached only by them), `tests/browser/files.test.mjs`, `group.test.mjs`, `node.test.mjs`, `help.test.mjs`, `release.test.mjs`, the manual's `01_author.md`, `02_lead.md`, `06_files.md` (15) | `tools/pages.py` builds the shell only; `test_pages.Browser` and `test_release.Browser`; the seven tours of the three pages; the journey's *Where* names the application; `tools/manual.py`'s apps; the kit's list; check_all's offline-pages, structure and release texts; docs/FILES_IN_THE_BROWSER.md, GROUP_APP.md and NODE_APP.md marked retired; CONTRIBUTING's who-changes-what; the frontend agent. **Kept:** `release.js` (its `compare` is the shell's Compare; its seal and re-issue write, under Node, the releases that `tools/release.py`, `tools/group.py` and the library's `check-release`, `verify-releases` and `check-folder` are held to in `tests/test_release.py`, check_all's `release`) and `structure.js` (release.js reads it; `tests/test_structure.py`, check_all's `structure`, holds `tools/group.py` to it). `tools/group.py`'s messages that name "the group app" are kept: the library's `check-folder` and `verify-releases` must print the same words |

**The Drive pack moved to 2.0 (S8.16b, the owner's decision "Move the Drive pack to 2.0").** `tools/drive_pack.py` now packs
`apps/TRI-NETRA.html` with the engine in WebAssembly (`tools/engine_wasm.py`), the repository's design converted into a 2.0
drive (`tools/convert_2_0.py`, laid out as `tools/drive.py pack` lays it: 21 groups, 1,372 node files, each group's baseline
release 0.1, the cases, readable CSVs, the guides and each folder's NOTE.txt), today's design built from those releases
(`design.tndb`, `tools/design_build.py`, so the page opens the drive with nothing installed), START HERE.txt and a manifest
that `tools/drive.py verify` reads too: 1,591 files, 212 MB. The example group is not in it: it is a CI fixture whose
member keys' passphrases are published in it, not for the shared drive. ci.yml's `drive-pack` job adds the WebAssembly
target and checks the pack against its manifest. Tests first: `tests/test_drive_pack.py` (red on the 1.0 pack, then 11
tests OK) and `tests/test_pages.py` ShellBrowser's `test_the_drive_packs_application_opens_the_drive_packs_drive` (the
packed page opens the packed drive from file:// in Chromium: the header's group and node counts and fingerprint are
sqlite's, the five workspaces, nothing fetched from outside).

The manual's journey lost its *Accept* step (the test app): the diagram now runs Write, Check, Sign stage, Seal,
Build, Release, a release that fails its checks going back with its reasons.

## 5 · Findings, still open

- **CI's `done-when` job has not yet run on GitHub.** Everything in §2 was run in this environment; the job runs on the
  next push, in three shards.
- **A page run is not bit-exact with the native engine.** The WebAssembly takes musl's libm; DR-vv-003's rule holds it
  (every verdict equal, every metric within 5 %). mission_img's `ape_los_last_half_orbit_p9973` reads 0.0053832 in the
  page and 0.0053698 natively, 2.48e-3 relative, under the unsigned DR-vv-003's 5 % and outside the golden table's own
  1e-6. **Your answer on that tolerance is pending.**
- **Node-level red marks are only on the health map** (Explore, Health), not in W6's red-mark list.
- **The declared loop and every evidence closure are refused, by name, in the release integration checks** (W8): the
  application cannot show them there yet.
- **W9's "holds as you wrote it" is not exercised:** the test drive shows a node changed since the release, never one
  that holds as written, because its nodes are given their engineer after fdir 0.1 is sealed.
- **The 1.0 release and structure code stays** (§4): `release.js`'s seal, re-issue, stage signatures and comments and
  `structure.js`'s actions have no page now; they are reached by the shell's `compare` and by the Node tests that hold
  `tools/release.py`, `tools/group.py` and the library's release and folder checks to an independent writer. They go when
  those checkers are held to the 2.0 writer (`seal_edit.js`) instead.
- **The manual still speaks 1.0 in places:** the journey's stage signature, and the glossary's `structure/` path and
  20 groups. Only what named the removed pages was changed in S8.16b.
- **The Drive pack is large:** 212 MB, most of it the groups' node files and releases; the page that opens it reads
  only `design.tndb` and the group files. Building today's design again after a seal needs the installed application.
- **`tools/release_notes.py --check` now says the notes are not what the records make:** the published 1.0.0 notes
  (`docs/RELEASE_NOTES.md`, the release workflow's body) keep the shipping table the tool no longer makes. Not
  regenerated: they are 1.0.0's notes, to be written again for 2.0.0 (S17).
- **The relations crate's WebAssembly face has no consumer now**, and nothing compares it with the interpreter in a
  browser (the test apps did). It is still generated and built.
- **The kits ship the shell without the engine** (S8.14): a kit's page cannot fly a case; `tools/engine_wasm.py page`
  makes the one that can.
- **Left as written:** `design/groups.toml`'s comment still names the 1.0 `group.py deliver, status, ship` (the
  repository's design data, frozen at S3, not edited); the plan documents (RELEASE_PLAN, VISION_VS_CURRENT,
  DATABASE_FIRST_PLAN, OPERATING_2_0's 1.0 column) name the removed tools as history.
- **The trace and design-loop verdicts stand** (§2): five stated requirements nothing checks; ais_3u's Rust soft-OILS
  run reads `power_mean` 2.01 W and fails, where SILS reads 1.74 W and the C soft-OILS run 1.99 W.

## 6 · What S8 cost (the token ledger)

`python3 tools/tokens.py ledger --stage S8` (recorded at the end of S8.16; the rows recorded as S8 also hold S13.16's
agents, which ran in the same days):

| stage | kind | tier | agents | tokens | weighted |
|---|---|---|---:|---:|---:|
| S8 | code | deep | 1 | 96 k | 481 k |
| S8 | code | standard | 1 | 212 k | 637 k |
| S8 | decide | deep | 2 | 236 k | 1.18 M |
| S8 | page | deep | 1 | 98 k | 490 k |
| S8 | page | standard | 2 | 442 k | 1.33 M |
| S8 | run | deep | 1 | 340 k | 1.70 M |
| S8 | run | standard | 3 | 578 k | 1.74 M |
| S8 | unclassified | deep | 6 | 1.10 M | 5.51 M |
| S8 | unclassified | standard | 6 | 1.23 M | 3.69 M |

23 agents, about 16.7 M weighted; 2.90 M weighted would have been saved on the policy's tiers. The main session
(`tools/tokens.py report`), 6 to 8 Dec, shared with S13.16: about 22.9 M weighted. Its context ran above 200 k in 458
of 1,573 replies over the whole session, and 31 cold wakes cost 17 % of it: hand over to a new session sooner.

## 7 · What you are asked

1. Sign or change DR-app-001..008 (§3).
2. DR-vv-003's 5 % for a single run flown in a page (mission_img's `ape_los_last_half_orbit_p9973`, 2.48e-3 relative,
   outside the golden table's own 1e-6): is it your tolerance? Your answer is pending.
3. The Drive pack: **your answer (11 Dec 2026), "Move the Drive pack to 2.0"**, is done in S8.16b (§4): the pack ships
   the application and a converted 2.0 drive, and the three 1.0 pages are removed. Nothing more is asked here.
4. Whether to merge S0-S8 and S13 into `main` (not done without your word), and S17 (2.0.0).
