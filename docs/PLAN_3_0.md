# TRI-NETRA ADCS 3.0.0 — Development Plan

**Hand-over for Claude Code.** Two Claude accounts, four workstreams, one release.

| | |
|---|---|
| Repository | `AmanRai0603/TRI_NETRA_Satellite` |
| Base | `main` at `228bc7b` (v2.0.0, 19 Dec 2026) |
| Target | **v3.0.0**, one release |
| Reuse source | `Orbitt-Space-Software-Stack/vleo-suite` at `120055c`, folder `pages/VLEO Navigator/` (Views, Kit, tests) |
| Owner and first reviewer | Aman (`@AmanRai0603`) |

> **Changed by the owner, 19 Dec 2026** (see §4.1, §4.2, §7, §9, §10 and §11):
> - The ARC account opened `release/3.0.0` with this plan, and `feat/3.0-A-twin-matlab` and `feat/3.0-B-scenarios-3d` from it.
> - ARC runs **A and B in their own sessions, one per branch**, and a **third session that handles every PR** (A, B, and later C and D).
> - **C and D stay with the Personal account**, which picks them up later starting at **C1's screen scaffold** (the branch and this plan already exist).
> - The unfinished **2.x roadmap** (`docs/PLAN_2_0.md`, S14 = 2.1, S15 = 2.2, S16 = 2.3, and the open findings in `docs/OPEN_FINDINGS.toml`) is parked as **legacy**. It is updated once 3.0.0 ships (§11).

---

## 0. What 3.0.0 is

The TRI-NETRA app becomes the Navigator. In one app, anyone can:
- **learn** each subject as a complete chapter
- **see** every node and connection as a picture (N2 and graph)
- **edit anything** as their own named, versioned proposal
- build and fly **any case, any scenario, any algorithm**
- see results in **2D and 3D**
- fly the same thing in the **MATLAB twin**

**Reviewers alone make changes official.** The design reviewer (system engineer) accepts design proposals. The code reviewer (developer) merges code and releases the app. The MATLAB twin works on Windows. Everything ships in **one release**.

---

## 1. Decisions taken by the owner (19 Dec 2026)

| # | Decision |
|---|---|
| D1 | **Content in the design, screens in the app.** Chapter text, equations, algorithms, cases, scenarios and requirements are design data. Every screen and visual is application code. |
| D2 | **A chapter is a group** (21 chapters). Its sections are the group's nodes in tree order. Each section has four parts: **Learn · Algorithm · Validate · Simulate**. |
| D3 | **A scenario matches a case by product and actuators.** The scenario's `case` becomes a default, not a lock. |
| D4 | **vleo-suite Navigator code may be reused.** Each reused file or function carries a header line naming the source repository, path and commit. Only its data binding is adapted. |
| D5 | **Reviewers are not fixed in advance.** The programme file holds a reviewers list (design reviewers, code reviewers) that any current reviewer can extend at any time. A proposal names its reviewer when it is shared. The first reviewer is Aman. |
| D6 | **Identity is a personal key**, made once in the app. It stamps every proposal version. Only keys on the reviewers list can seal a group or release a design. |
| D7 | **Drive permissions:** official folders are writable only by reviewers (Synology ACL, set by IT). `proposals/` is writable by everyone. The app and library refuse a non-reviewer seal regardless. |
| V | **Version 3.0.0**, a single release. |

---

## 2. Ground truth in 2.0.0 (what the work fixes or builds on)

These are 3.0's findings F1–F10. They are not the 2.0.0 open findings F1–F5 in `docs/OPEN_FINDINGS.toml`, which are legacy (§11).

| # | Finding | Evidence |
|---|---|---|
| F1 | The MATLAB twin fails on Windows | `matlab_sils/+asils/config.m`: `blob_` (≈ line 172) builds a POSIX `VAR=value cmd` line, and `shellq_` (≈ line 200) quotes POSIX-only. Error seen on R2025a: `'ADCS_ROOT' is not recognized…`. `+asils/+util/shellq.m` is already Windows-aware, and `+trinetra/run.m` and `+asils/+util/tndb.m` use it. `tools/run_campaign.sh` is bash-only. |
| F1b | Why CI never caught F1 | `release.yml` job `twin` runs the twin only in Octave on Linux. Job `windows-run` runs only the kit. |
| F2 | The twin zip carries no engine | `tools/pack_matlab.py` ships no `bin/`, so the twin needs `ADCS_BIN`. The Windows kit has **no `tndb.exe`**, so `trinetra.open` will also fail on Windows. |
| F3 | A new case flies nothing | Scenarios bind to a case id: `design/js/run.js` (`scenOpts`: `s.case === c`), `run_page.js`, and `variation.js` (`scenariosOf`). |
| F4 | No scenario editor; algorithms typed as keys | `fsw.algorithms.<slot>`. `data/algorithms/*.json` already hold `slot` and `actuators` (source: `catalogue/**/*.toml`, see `docs/CHANGING.md`). |
| F5 | No 3D in the app | No WebGL in the page |
| F6 | Learn content nearly empty | **15 of 1372** nodes have an `explain` row (2015 code rows, 468 sources rows) |
| F7 | Proposal verdicts aren't marked | The engine already marks them: `engine/crates/adcs-sim/src/metrics.rs` ≈ line 286, `row["unconfirmed"] = true`. The page doesn't show it, so `power_peak` FAILs against `proposal.req.ppk` with no marker. |
| F8 | SHA256SUMS incomplete | The `publish` job's `SHA256SUMS.txt` covers kits, wheel, twin, flight zip and V&V report only. The drive pack and API docs were added outside it. `tools/drive_pack.py --verify` isn't in the pack. |
| F9 | Connections are tables only | Tree and Wires (`design/js/see.js`: `treeTab`, `wiresTab`) |
| F10 | Ownership rules block open editing | `design/rules_2_0.toml`: R01 (one writer per file), R08 (the owning level changes a parameter), R09 (a group's own subsystem engineer seals) must change. **R02, R03, R04, R07 stay.** |

---

## 3. Rules for every session (both accounts)

These come from `CONTRIBUTING.md`, `docs/CODE_ARCHITECTURE.md` §4 and `docs/CHANGING.md`.

1. Run `python3 tools/check_all.py` green before every push, with **none NOT RUN**.
2. **W15 regression:** `tests/regression/design.tndb` gives the same answers on every shared case and scenario. A change that moves an answer does not merge.
3. **Never edit a generated file.** Use the generator that `docs/CHANGING.md` names.
4. **The twin moves with the engine, and C with Rust**, in the same change.
5. **Refuse, never guess.** No design values in code. **An expected value never comes from the code under test (R03).** Text or relations written by an assistant are transcriptions that name their source, and **count only once a person signs (R04).**
6. **Stay inside your workstream's files** (§5). Change a shared file only through the protocol in §4.3.
7. **Stop and ask Aman** on: any rule change beyond this plan, any file-format version bump, any value nobody has stated, or anything the plan leaves open.
8. **Reused vleo-suite code:** copy the whole file or function, add the header (repository, path, commit), and change only the data binding. Do not tidy or "fix" it.
9. **Every PR** uses `.github/pull_request_template.md` and states what changed, how it was tested and what the tests showed, what was not done, what is assumed, and what needs a person.

---

## 4. Accounts, branches and merging

### 4.1 Who does what

| Claude account | Workstreams | Sessions | Side |
|---|---|---|---|
| **ARC** | **A** (twin on Windows, release fixes, MATLAB screen) and **B** (any case or scenario, algorithm library, 3D) | One session per workstream, each on its own branch, and **one PR session** that opens, follows and maintains every stage PR into `release/3.0.0` (A's and B's now, C's and D's when they start) | Simulation: engine, twin, scenarios, visuals |
| **Personal** | **C** (Navigator shell, Connections, Learn screen) and **D** (open editing and review) | Picks these up later, from C1's screen scaffold | Application shell and database: library rules, proposals |

How the ARC sessions work together:
- A work session pushes its stage to its own branch, then tells the PR session the stage is ready.
- The PR session opens the stage PR with the template and follows CI and review. It sends any failure or requested change back to the work session that owns the branch.
- It squash-merges a stage only on Aman's word.

Both accounts need **push access to `AmanRai0603/TRI_NETRA_Satellite`** and **read access to `Orbitt-Space-Software-Stack/vleo-suite`**.

### 4.2 Branches

| Branch | Account | Holds |
|---|---|---|
| `release/3.0.0` | **Created by ARC** on 19 Dec 2026 from `main` at `228bc7b`, holding this plan | Integration only. Nobody commits to it directly except this plan, C1's scaffold and the final version bump. |
| `feat/3.0-A-twin-matlab` | ARC (session A) | Workstream A |
| `feat/3.0-B-scenarios-3d` | ARC (session B) | Workstream B |
| `feat/3.0-C-navigator` | Personal | Workstream C |
| `feat/3.0-D-editing-review` | Personal | Workstream D |

- Each **stage** is one small PR into `release/3.0.0`, squash-merged.
- `ci.yml` runs on every PR. The repository is public, so GitHub Actions costs nothing.
- Rebase on `release/3.0.0` **at least once a day**.
- Until C1's scaffold merges, A and B do the stages that need no screen module (A1–A5, B1, B4). A6, B2, B3 and B5 fill their module files once the scaffold exists.

### 4.3 Shared-file protocol (avoids conflicts between the four branches)

| Shared thing | Rule |
|---|---|
| `design/js/shell_app.js` (the app's rail of screens) | **Edited only in C1.** It registers every 3.0 screen once, each pointing to its own module file with a placeholder: `home.js`, `learn.js`, `connections.js` (C); `cases_scenarios.js`, `visualise.js` (B); `matlab.js` (A); `edit.js`, `review.js` (D). After C1 merges, every branch rebases and fills **only its own module files**. |
| `design/js/tn_ui.js` | **Append-only**: new helpers go at the end under a comment naming the workstream |
| Installed-app routes (`engine/crates/trinetra-app/src/routes.rs`) | Each workstream adds its routes in **its own new file** (`routes_matlab.rs` A, `routes_scenario.rs` B, `routes_proposal.rs` D), plus **one registration line** in `routes.rs` |
| `design/vendor/` | three.js r147 added **once, by B**. KaTeX added **once, by C**. Others reuse them. |
| Release notes | Each workstream writes `docs/release_3_0/<A|B|C|D>.md`. They're stitched into `docs/RELEASE_NOTES.md` at the end. |
| `VERSION` | Changed **only at the final step**, with `python3 tools/version.py --set 3.0.0` |

### 4.4 Final merge (main updates automatically)

1. All four workstreams' last PRs are merged into `release/3.0.0`, with CI green.
2. A final PR on `release/3.0.0`: the version bump, the assembled `RELEASE_NOTES.md`, and updated `START_HERE.md` and `FIRST_RUN.md`.
3. Open the PR **`release/3.0.0` → `main` with auto-merge on**. It merges itself once CI is green and the CODEOWNERS review by `@AmanRai0603` is given.
   *Repo setting, set once by Aman:* "Allow auto-merge", plus branch protection on `main` requiring the `ci.yml` check and one review.
4. **Tag `v3.0.0`** on `main`. `release.yml` then builds and publishes every asset.
5. **Drive:** download, check against SHA256SUMS, put the pack on the Synology master, check it against its MANIFEST, and upload the Google copy (the same steps as for 2.0.0).

---

## 5. Workstreams

### A — Twin on Windows, release fixes, MATLAB screen (ARC)

| Stage | Change | Files | Done when |
|---|---|---|---|
| **A1** | **Twin Windows fix.** `shellq_` calls `asils.util.shellq`. `blob_` sets `ADCS_ROOT` (and `TRINETRA_DESIGN`) with `setenv` and restores them after `system()`. Keep the file's layout and comments. Add a MATLAB-only campaign route next to `run_campaign.sh`. | `matlab_sils/+asils/config.m`, `matlab_sils/tools/` | The twin suite passes in Octave on Linux (as now) **and on Windows** (a new release-workflow job: Octave on `windows-latest`). `engine.py twin-parity` is bit-identical on `detumble_ais` and `nadir_hold_ais`. Aman runs `ex1_detumble_ais` in MATLAB R2025a on Windows. |
| **A2** | **The twin ships the engine.** `pack_matlab.py` adds `bin/` with `adcs` and `tndb` for each OS, taken from the kit artifacts in `publish`. `startup_asils` prints where it found the engine, or exactly how to fix it if it didn't. | `tools/pack_matlab.py`, `.github/workflows/release.yml`, `matlab_sils/startup_asils.m` | On a fresh unzip on Windows, `asils.run(...)` works without `setenv` |
| **A3** | **Windows kit includes `tndb.exe`** | `.github/workflows/release.yml` (job `windows`), kit tooling (`tools/kit.py`) | `test_trinetra_open` passes on Windows |
| **A4** | **Complete release assets.** The drive pack (`tools/drive_pack.py`) and API docs are built in `publish` and listed in `SHA256SUMS.txt`. The pack carries a standalone verifier that runs without the repo. | `release.yml`, `tools/drive_pack.py` | SHA256SUMS lists every asset. The verifier passes on an extracted pack. |
| **A5** | **Proposal verdict marker.** A metric row with `unconfirmed` shows *"judged against a proposal, not a requirement"* in the run view, the page run and the reports. Match the `START_HERE.md` wording. | `design/js/run.js`, `run_page.js`, `tools/report*.py`, `docs/START_HERE.md` | `detumble_ais` `power_peak` shows the marker (browser test) |
| **A6** | **MATLAB screen.** Pick a case, scenario, variation or run. **Export** the twin-layout files (case CSV, scenario JSON, `set` lines). **Show the exact MATLAB lines** (the `asils.run` route and the `trinetra.open(design)` route). **Import** the twin's result folder. Show a **parity table** against the engine run (reuse the twin-parity logic in `tools/engine_twin.py`). In page mode, export and the lines work, and import uses a folder pick. | `design/js/matlab.js`, `engine/crates/trinetra-app/src/routes_matlab.rs` | A round trip on `detumble_ais` gives the same metrics (browser test) |

### B — Any case, any scenario, algorithm library, 3D (ARC)

| Stage | Change | Files | Done when |
|---|---|---|---|
| **B1** | **Scenario matching.** `case` stays the default. Compatibility is the scenario's product actuators against what the case's class can carry. Lists show case-bound scenarios first, then the compatible ones. **No existing run changes.** | Engine schema and config (`engine/crates/adcs-sim/src/schema.rs`, `config.rs`; the twin's copy via `ADCS_WRITE_SCHEMA=1`); `design/js/run.js`, `run_page.js`, `variation.js` | `ais_3u` lists the same 36 scenarios first. A case made from the template lists the compatible AIS ones. An incompatible scenario is refused by name. `tests/inputs.rs` and browser tests pass, and the regression is unchanged. |
| **B2** | **Scenario editor.** Fields come from `data/scenario_schema.json`: start mode, initial attitude and rate, **`fsw.algorithms` per slot as a dropdown** (from `data/algorithms`, filtered by the product's actuators), faults, environment, time, and which metric is judged by which `req.*`. Saves a local scenario file, flies through the existing run route, and is shared through D's proposals. | `design/js/cases_scenarios.js`, `routes_scenario.rs` | A detumble variant built in the GUI gives the same result as the equivalent `--set` run |
| **B3** | **Algorithm library and compare.** Every slot and algorithm: label, actuators needed, sources, where it's used. **"Compare in this slot"** flies one scenario with each compatible algorithm and overlays the results (reuse `data/trades` and the sweep view). | `cases_scenarios.js` (library tab) | The detumble slot compares the 5 B-dot laws on `ais_3u` |
| **B4** | **Recorder check.** If `channels.csv` doesn't record the attitude quaternion and position, add them to the engine recorder and to the twin's `rec`, **without changing any metric**. | `engine/crates/adcs-sim` recorder; `matlab_sils/+asils/+rec` | The header holds the quaternion and position. Metrics are bit-identical and the regression is unchanged. |
| **B5** | **Visualise.** Reuse vleo-suite `Views/orbit-3d`, `satellite-3d` (a generic body at the case's size), `ground-track` and `timeseries`, plus `Kit/scene`. Add **attitude 3D**: body axes, field vector, coil dipole, Sun, nadir, body rate. One **time slider** shared with the 2D figures. Vendor three.js r147 so it works offline. | `design/js/visualise.js`, `design/vendor/three/` | Values drawn at sampled times equal `channels.csv` (test). It renders in both installed and page modes. |

### C — Navigator shell, Connections, Learn screen (Personal)

| Stage | Change | Files | Done when |
|---|---|---|---|
| **C1** | **Do this first** (Personal). `release/3.0.0` and this plan already exist (ARC, 19 Dec 2026). Add the **screen scaffold** on `feat/3.0-C-navigator`: the new rail in `shell_app.js` with every 3.0 screen registered once and a placeholder module for each (§4.3). | `design/js/shell_app.js`, the placeholder module files | All existing browser tests still pass, and every placeholder opens |
| **C2** | **Shell.** Rail grouped as *Learn · Design · Run · Change · Manage*. **`/` search** across nodes, chapters, cases, scenarios and runs. **Home by role** (learner, editor, reviewer) with what's waiting. A **tour on every screen** (`design/manual`, `manual.js`). Look adapted from the VLEO Navigator. All existing workspaces stay reachable. | `home.js`, `shell_app.js` (C owns it), `design/css/`, `design/manual/` | A render check of every screen in light and dark (adapt vleo-suite `tests/render_check.js`), plus the existing browser tests |
| **C3** | **Connections.** A **group N2** (21×21; each cell is the number of wires; coloured by health) and a **node N2** within a group. A **node graph** of 1–3 levels upstream and downstream, with closures and loops. An **impact overlay** from the existing live impact (`design/js/data_in.js`) and `health.js`. Reuse vleo-suite `Views/connections` and `simulator-map` where they fit. | `design/js/connections.js` | The N2 total equals the design's wire count. On test edits, the overlay's nodes and closures equal the live-impact output. |
| **C4** | **Learn screen.** One chapter per group, one section per node in tree order, four parts. **Learn**: explanation, assumptions, equations rendered offline (vendor KaTeX), sources in IEEE style. **Algorithm**: pseudocode beside the generated C, Rust and MATLAB, from the node's code rows. **Validate**: its vectors, pass or fail. **Simulate**: the scenarios that use it, linking to Run and Visualise. Missing content shows as a visible gap, *"not written yet — propose it"*, linking to D's Edit screen. | `design/js/learn.js`, `design/vendor/katex/` | Every node renders. The gap count is shown (about 1357 today). |
| **C5** | **Design and Catalogue screens.** One case end to end (budgets, closures, health), and part sheets (reuse vleo-suite `Views/catalogue-sheet`). | Within C's modules | Render check |

### D — Open editing and review (Personal): the database side

| Stage | Change | Files | Done when |
|---|---|---|---|
| **D1** | **Proposal format.** A `.tnproposal` file (the same family as the other tn files, with a format version) holding: the author's key and name, the base design fingerprint, the version number n, and the changes (node revisions, new nodes, contract changes, case or scenario additions, Learn rows), with an impact summary. Saved **locally** in the user's folder, and **shared** to `proposals/<id>/<author>_<title>_v<n>.tnproposal`, with `review_<n>.json` notes and a status. | `engine/crates/trinetra-design` (`write.rs`, `content.rs`), `design/js/tnfile.js`, a docs page | Write and read round-trip. A tampered file is refused (as in R07). |
| **D2** | **Rules for 3.0.** R01 becomes *anyone may author a proposal; only a reviewer's key may seal*. R08 and R09 change from "owner" to "reviewer". The programme file gains a **reviewers list** (design, code) that a current reviewer can extend. `chain.rs`, `checks.rs` and `keys.rs` refuse a seal or design release from anyone not on the list. **R02, R03, R04 and R07 are unchanged.** **Stop and ask Aman** if the group or programme file format needs a version bump. If it does, older apps refuse the new files by name (R15), which is accepted for 3.0.0. | `design/rules_2_0.toml` → rules for 3.0, `trinetra-design/src/{chain,checks,keys}.rs`, `design/js/tnkeys.js` | A non-reviewer seal is refused, and a reviewer seal is accepted. The regression design still opens and gives the same answers. |
| **D3** | **Edit screen**, "I want to change…": a value or model, a new node (breakdown), an interface or contract, algorithm pseudocode, a case or scenario (B2), Learn text, a requirement or budget, or something that needs code (a Request). Each path **reuses the existing editors** (e.g. `data_in.js`, `structure.js`, `seal_edit.js`, `integrate_edit.js`) and ends in **Save version** (local) and **Share for review** (drive). | `design/js/edit.js`, `routes_proposal.rs` | Each path, run on the example group (`tests/fixtures/`), produces the expected proposal content |
| **D4** | **Review screen.** The queue from `proposals/`; the diff (`compare.js`, `compare_view.js`); the impact on the N2 (the C3 component); the change in closures. Actions: **Needs change** (a note), **Accept** (apply → the reviewer seals the group → today's design is rebuilt through the existing build in the installed app → the proposal is archived with the release), **Decline** (with a reason). It marks a proposal **"behind"** when its base fingerprint differs from today's, recomputes it on the new base, and **flags overlap** when two proposals touch the same node. **Nothing is ever deleted.** | `design/js/review.js` | A browser test takes a proposal draft → shared → changes asked → v2 → accepted, writing exactly the expected files. Two overlapping proposals are flagged. |
| **D5** | **Learn rows in the schema.** Make sure a node can hold everything C4 shows. `explain`, `assumptions`, `relation` and `sources` exist; add, for example, *worked example* and *validity range* if needed. | `design/schema.toml`, `design/js/tncontent.js`, `trinetra-design/src/content.rs` | C4 renders the new rows, and existing nodes stay valid |
| **D6** | **Docs and drive.** `OPERATING_2_0.md` becomes `OPERATING_3_0.md` (roles: editor, design reviewer, code reviewer; the proposal flow). Update `CONTRIBUTING.md`. Document the drive layout with `proposals/` in `START_HERE`. `drive_pack.py` adds `proposals/` with a `NOTE.txt`. | `docs/`, `tools/drive_pack.py` | `check_all.py` docs checks pass |

---

## 6. After the code: content (E) and owner decisions (F)

These aren't repository work. They're done in the app on the drive.

**E — Chapters.** This starts once D1–D4 work in a build from `release/3.0.0`.
- A Claude session (either account) drafts Learn sections **as proposals**.
- Order: the **AIS chain first**: env (field model, time and frames it needs), dyn (rigid body, disturbance torques), sens (magnetometer, gyro), act (coils), ctl and gdn (B-dot laws, nadir laws), fsw (modes). Then the imaging chain, then everything else.
- Drafts come **only from the node's own code, spec and sources rows**. A formula with no source is marked *source needed*. Under **R04**, a draft counts only once a person signs it. **A reviewer accepts.**
- Whatever is accepted before the release goes into the 3.0.0 drive pack. Later content goes into later design releases, with no app release needed.

**F — Owner decisions** (design reviewer): state `req.ppk` (DR-design-007) and the other blanks the sizing needs, and accept and sign the 21 baseline 0.1 releases.

---

## 7. Order and dependencies

```
Day 1      ARC: release/3.0.0 + this plan; feat/3.0-A-twin-matlab and feat/3.0-B-scenarios-3d opened
           ARC sessions: A, B (one per branch) and the PR session

ARC        A1 → A2 → A3 → A4 → A5          (fixes; need no screen module)
           B1 → B2 → B3                    (scenarios, algorithms; B2 and B3 need C1's scaffold)
           B4 → B5                         (recorder, 3D; B5 needs C1's scaffold and vleo-suite access)
           A6 after B1 and C1              (MATLAB screen uses scenario files and its module)

Personal   later: C1 (screen scaffold) → C2 → C3 → C4 → C5   (shell, connections, learn)
                  D1 → D2 → D3 → D4 → D5 → D6                (editing and review)

Links      D3 uses B2 (scenario path) and C3 (impact view)
           D4 uses C3 (N2 impact component)
           C4 needs D5 (Learn rows)
Then       E (content) once D4 works  ·  final release (§4.4)
After      the 2.x legacy is brought up to date (§11)
```

---

## 8. Final release checklist

- [ ] All four workstreams merged into `release/3.0.0`
- [ ] `check_all.py` green, with none NOT RUN
- [ ] Regression gives the same answers (W15)
- [ ] `fsw-parity` and `twin-parity` pass
- [ ] Twin passes on **Windows** (CI with Octave, plus Aman in MATLAB R2025a)
- [ ] Render check passes on every screen, light and dark
- [ ] `python3 tools/version.py --set 3.0.0`; `RELEASE_NOTES.md` assembled from `docs/release_3_0/`; `START_HERE.md` and `FIRST_RUN.md` updated (Windows MATLAB needs no `setenv`)
- [ ] PR `release/3.0.0` → `main` with auto-merge, then tag `v3.0.0`
- [ ] Release assets: kits (Windows with `tndb.exe`, macOS, Linux), wheel, twin zip **with `bin/`**, flight-engine zip, V&V report, **drive pack**, **API docs**, and **`SHA256SUMS.txt` covering every one**
- [ ] Aman: download and check SHA256 → drive pack to the Synology master → MANIFEST check → Google zip `v3.0.0` → Synology ACLs (`proposals/` writable by all, official folders by reviewers)

---

## 9. Kick-off prompts

**ARC, session A** (branch `feat/3.0-A-twin-matlab`):
> Repository `AmanRai0603/TRI_NETRA_Satellite`. Read `docs/PLAN_3_0.md` on branch `release/3.0.0`, then `CONTRIBUTING.md`, `docs/CODE_ARCHITECTURE.md` §4 and `docs/CHANGING.md`. You own workstream **A** only, on `feat/3.0-A-twin-matlab`. Do A1, then A2–A5 in order, one stage at a time. Run `python3 tools/check_all.py` before pushing. When a stage is pushed, tell the PR session it is ready. Ask me before any decision the plan leaves open.

**ARC, session B** (branch `feat/3.0-B-scenarios-3d`): the same, for workstream **B**, starting at B1, then B4. B2, B3 and B5 wait for C1's scaffold.

**ARC, the PR session:** opens one PR per stage into `release/3.0.0` using the template. It follows CI and review and sends failures or requested changes back to the session that owns the branch. It squash-merges only on Aman's word.

**Personal account, later:**
> Repository `AmanRai0603/TRI_NETRA_Satellite`. Read `docs/PLAN_3_0.md` on branch `release/3.0.0`, then `CONTRIBUTING.md`, `docs/CODE_ARCHITECTURE.md` §4 and `docs/CHANGING.md`. You own workstreams **C** and **D** only. Start with **C1**: create `feat/3.0-C-navigator` from `release/3.0.0` and add the screen scaffold exactly as §4.3 says. Run `python3 tools/check_all.py` before pushing, and hand each stage to ARC's PR session (or open one PR into `release/3.0.0` per stage using the template). Then go on with C2 and D1 on their own branches. Ask me before any decision the plan leaves open.

---

## 10. Needs a person (Aman)

| Item | When |
|---|---|
| Give the ARC account's GitHub identity **read access to `Orbitt-Space-Software-Stack/vleo-suite`**. It has none today, and B5 (and C's reuse) need it. | Before B5 |
| Start the Personal account's C and D sessions (C1 first) | When ready; B2, B3, B5 and A6 wait for C1 |
| Repo settings: **allow auto-merge**; **branch protection on `main`** (CI check + one review) | Before the final merge |
| **Synology ACLs** as in D7 (IT) | Before the release goes on the drive |
| **MATLAB R2025a check on Windows** (A1) | During A |
| Answer if D2 needs a **file-format version bump** | During D2 |
| Review and approve each stage PR (CODEOWNERS), and give the word to merge it | Throughout |

---

## 11. Legacy: the 2.x roadmap (parked 19 Dec 2026)

The 2.x line stops at **2.0.0** (released 19 Dec 2026, tag `v2.0.0` at `228bc7b`). What remained of it is kept, unchanged, as legacy. It is brought up to date against 3.0.0 once 3.0.0 ships:

- `docs/PLAN_2_0.md` steps **S14 (2.1), S15 (2.2) and S16 (2.3)**
- the open findings register `docs/OPEN_FINDINGS.toml`: **F1–F5**
- the other open items in `docs/RELEASE_NOTES.md` (2.0.0): `req.ppk`, the DR-vv-003 page tolerance, signing D1–D8 and DR-app-001..008, flight images not re-sealed at 2.0.0, the twin store's missing `body_rate_max`, and the `ubuntu-24.04` CI pin
- zip 2 of the 2.0.0 drive pack

No 3.0 workstream works on these. If a 3.0 stage closes one as a side effect, its PR says so.
