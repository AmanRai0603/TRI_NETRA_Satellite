# 3.0.0 — workstream A: the twin on Windows, release fixes, the MATLAB screen

Branch `feat/3.0-A-twin-matlab` (docs/PLAN_3_0.md §5 A). One section per stage, stitched into
`docs/RELEASE_NOTES.md` at the end.

## A1 · The MATLAB twin runs on Windows (F1, F1b)

**What was wrong.** The twin asked the engine for the flight software's blob with a POSIX shell line,
`ADCS_ROOT='…' 'adcs' params …` (`+asils/config.m`, `blob_`), quoted with POSIX single quotes (`shellq_`).
Windows' `cmd` reads `ADCS_ROOT=…` as a program's name: *'ADCS_ROOT' is not recognized as an internal or
external command* (seen in MATLAB R2025a). CI never caught it: the twin ran only in Octave on Linux.

**What changed.**
- `+asils/+util/shell.m` (new): the twin's one way to run a program. The variables the program reads are set
  with `setenv` for the call and put back as they were after it, also when the call fails. On Windows a line that
  starts with a quoted program is started with `call `. `cmd /c` takes the first and last quote off a line that
  starts with one, and GNU Octave wraps the line in quotes of its own while MATLAB does not, so only a line that
  doesn't start with a quote comes through whole in both. The first Windows run proved this: an outer pair of quotes
  added by the twin broke every call under Octave.
- `+asils/config.m`: `shellq_` calls `asils.util.shellq` (double quotes on Windows). `blob_` sets `ADCS_ROOT` (and
  `TRINETRA_DESIGN` when a design is in use) through `asils.util.shell`, which restores them after `system()`.
- `+asils/+util/tndb.m` and `+trinetra/run.m` run `tndb` and `adcs` through `asils.util.shell`, for the same
  `cmd /c` quoting.
- `tests/run_all_tests.m`: the three engine runs the suite compares the twin against were POSIX lines
  (`ADCS_ROOT='…' '…' run …`). They now go through `asils.util.shell`. A new test, `t_shell`, checks that the
  variables reach the program and are put back (also when the call fails), and that a quoted program with quoted
  words runs.
- `tools/run_campaign_workers.m` (new): a campaign on N worker processes with nothing but MATLAB (`matlab -batch`)
  or GNU Octave (`octave-cli`), on Windows as on Linux and macOS. It does what `tools/run_campaign.sh` does without
  bash or python. Any run a worker didn't finish is flown in the calling process before it collects.
- **Names that differ only in case (found by the first Windows run).** The design's IAU 2000B nutation has a table
  `NUT00B` and a function `nut00b` in the same module, so the generated MATLAB held `NUT00B.m` beside `nut00b.m` in
  `+asils/+models/+frames`, `+alg/+frames` and `+relations/+nav`. Windows (and macOS by default) keeps one file for
  the two names, so one went missing on checkout. Both MATLAB translators (`design/js/pcode_gen.js` and
  `trinetra-pcode`'s `gen/matlab.rs`, still byte for byte the same) now write a data table whose name clashes, ignoring
  case, with another file of its module as `NAME_data.m`, and its readers call that. Any other case-only clash is
  refused by name. Owner's choice (19 Dec 2026): rename on a clash only. The three tables were regenerated
  (`engine_build.py gen`, `flight_build.py gen`). Their contents and every number are unchanged; C and Rust are
  untouched. Held by `tests/test_translators_lib.py` (both translators, the rename and the refusal).
- **A folder's two names (found by the second Windows run).** `trinetra.use` checked that the design's code is the
  one on the path by comparing path text. Windows names the temporary folder by its short name (`RUNNER~1`) in one
  and its long name in the other, so the check refused the right code. It now compares the file's canonical name
  (`+asils/+util/canonpath.m`, new: Octave's `canonicalize_file_name`; Java's `getCanonicalPath` in MATLAB), ignoring
  case on Windows. The third Windows run found the same comparison in `tests/test_trinetra_open.m`, which now uses it
  too. A symlinked `TMPDIR` gives the same two names on Linux, and the twin suite passes under it.
- `tools/run_campaign.m` picks Octave's gnuplot toolkit only when Octave has it (a Windows build may not).
- `release.yml`: a new job, **`twin-windows`**. It runs on `windows-latest` with the GNU project's Octave 8.4.0 for
  Windows (the version CI's Linux twin uses) and the Windows engine the `windows` job cross-builds. It runs the twin
  suite through `cmd`, then runs a campaign on two workers with `run_campaign_workers`. `publish` waits for it. The
  `windows` job now also builds `tndb.exe` and puts it in the `bin-windows-x86_64` artifact (not the kit; that is
  A3), because the suite's `test_trinetra_open` needs it.

**How it was tested.** See the A1 hand-over to the PR session (the numbers are there and in the PR).

**What needs a person.** Aman runs `examples/ex1_detumble_ais` in MATLAB R2025a on Windows. CI's proof is Octave
only. MATLAB's `system()` on Windows also goes through `cmd /c`, so the same quoting applies, but only a MATLAB run
shows it.

## A2 · The twin's zip ships the engine (F2)

**What was wrong.** `tools/pack_matlab.py` shipped no programs. The unzipped twin could fly nothing until you set
`ADCS_BIN` to an engine you'd found elsewhere, and `trinetra.open` needed `TNDB_BIN` too.

**What changed.**
- `tools/pack_matlab.py --bin SYSTEM=DIR` (any number of them) puts that system's `adcs` and `tndb` in
  `bin/<system>/` in the zip: `windows-x86_64` (`.exe`), `linux-x86_64`, `macos-arm64`, `macos-x86_64`. They are
  executable and listed in its `MANIFEST.sha256`. An unknown system, a folder missing a program, or a system given
  twice is refused by name. A `bin/` left in `matlab_sils/` is never packed.
- `+asils/+util/platform.m` (new) names this computer's system the same way. `asils.util.program` looks in
  `bin/<system>/` after `$ADCS_BIN`/`$TNDB_BIN` and before `bin/` and the repository's `engine/target/release`.
- `startup_asils` prints where it found `adcs` and `tndb`. If it didn't find one, it prints every place it looked
  and the one line that fixes it. On Linux and macOS it restores an executable bit an unzip tool dropped (MATLAB's
  `unzip`).
- `release.yml`: the `linux` and `macos` jobs build `tndb` (macOS for both arches) into their `bin-*` artifacts, as
  `windows` does since A1. These are the release's programs, not the kits (owner's choice, 19 Dec 2026). A new job,
  `twin-zip`, packs the zip with all four systems. `twin-zip-windows` unpacks it on `windows-latest`, with no
  repository and no `ADCS_BIN` or `TNDB_BIN`, runs `startup_asils`, checks that the engine found is the zip's
  `bin/windows-x86_64/adcs.exe`, and flies `detumble_ais` for 60 s. `publish` takes the zip from `twin-zip`.
- `docs/commands.toml` (and `docs/COMMANDS.md`, regenerated) and `matlab_sils/README.md` say so.
- Tests: `tests/test_pack_matlab.py` (the zip's `bin/`, its modes and manifest, the refusals) and the twin's
  `t_platform`.

**Assumed.** The macOS programs in the zip are the release's unsigned `bin-*` copies, as in the wheel. A Mac that
quarantines a downloaded zip may ask before running them (`docs/FIRST_RUN.md` covers the kit's case).

## A3 · The Windows kit carries `tndb.exe`

**What was wrong.** The Windows kit had `adcs.exe` and the app, but not the design library's command. A MATLAB
twin on Windows pointed at a kit couldn't open a design (`trinetra.open` runs `tndb`).

**What changed.**
- `tools/kit.py`: a Windows kit (one built from `.exe` programs) also carries `tndb.exe`, and one without it is
  refused by name, as a kit missing any of its programs is. The Linux and macOS kits are unchanged: the plan names
  the Windows kit, and since A2 the twin's zip carries `tndb` for every system.
- `release.yml`:
  - `windows` signs `tndb.exe` with the other programs (when a certificate is configured).
  - `windows-run` runs the kit's `tndb.exe health` on the kit's own `design.tndb`.
  - `twin-windows` unpacks the Windows kit and sets `TNDB_BIN` to its `tndb.exe`, so the twin suite's
    `test_trinetra_open` (open, build, fly the regression design) runs on Windows with the kit's program.
- `matlab_sils/README.md` says so.
- Tests: `tests/test_kit.py` (the Windows kit carries `tndb.exe`; one without it is refused).

## A4 · Complete release assets (F8)

**What was wrong.** The release's `SHA256SUMS.txt` covered the kits, the wheel, the twin, the flight zip and the
V&V report only. The drive pack and the API docs were built in CI but not released, and the pack's check needed the
repository (`tools/drive_pack.py --verify`).

**What changed.**
- `tools/verify_pack.py` (new): the drive pack's standalone verifier, stdlib Python only. It checks a pack folder
  against its `MANIFEST.json`: every file's presence, size and SHA-256; the pack's own rules (forbidden and allowed
  files); and every `.tndb` as a sound SQLite file (`PRAGMA integrity_check`). `tools/drive_pack.py --verify` now runs
  it and adds the design schema's checks (`tools/tndb.py`) on top, so the two can't drift apart.
- **Where it ships (owner's decision, 20 Dec 2026: "beside the pack").** `trinetra-drive-pack-<v>.zip` holds the pack
  folder and `verify_pack.py` at its top level. You unzip, run `python3 verify_pack.py trinetra-drive-pack`, then
  copy only the folder to the Synology master. The pack's rules forbidding code in the Drive folder are unchanged.
  The pack's `START HERE.txt` says so.
- `release.yml`:
  - New job `drive-pack`: builds the pack, checks it with the repository's checks, zips it with the verifier beside
    it, then extracts the zip into an empty folder and runs `python3 -I verify_pack.py` there (no repository).
  - New job `api-docs`: `cargo doc` for every engine crate and `pydoc` for the Python package, as CI's job does,
    zipped as `trinetra-api-docs-<v>.zip`.
  - `publish`: takes both and adds a step that fails unless `SHA256SUMS.txt` lists every asset, each one checks, and
    every expected asset (kits, app, wheel, twin, flight zip, V&V report, drive pack, API docs) is there.
- `docs/commands.toml` (and `COMMANDS.md`, regenerated) and `docs/RELEASE_SETUP.md` (the job table, with A1–A3's
  new jobs too).
- Tests: `tests/test_verify_pack.py`. The verifier is copied alone into an empty folder and run with `python -I`: a
  sound pack passes, and a changed, missing, forbidden or stray file and a damaged design file are each named.
  `tools/drive_pack.py --verify` adds the schema's findings.

## A5 · Verdicts judged against a proposal are marked (F7)

**What was wrong.** For a requirement nobody has stated, a case can carry the developer's proposal for it (a
`proposal.req.*` row, DR-design-004). The engine and the twin fly and judge against it and mark the metric
`unconfirmed` (adcs-sim `metrics.rs`), but no screen or report showed the mark. `detumble_ais`'s `power_peak` showed a
plain FAIL against `proposal.req.ppk`, as if a stated requirement had failed.

**What changed.** Every place a run's verdicts are shown now writes *"judged against a proposal, not a requirement"*
beside that metric's requirement, and only there:
- the run view (`design/js/run.js`), the page run (`design/js/run_page.js`) and each run of a campaign. One helper,
  `requirementCell` in `run_page.js`, serves all three, and the installed app's page was regenerated
  (`python3 tools/pages.py app`);
- the run's own report, HTML and PDF (`engine/crates/adcs-plot/src/report.rs`, what "Open report" and `adcs report`
  draw, for engine and twin runs alike). The PDF stars the requirement and says the words once below the table, since
  its column is narrow;
- the results page and `docs/RESULTS.md` generator (`tools/report_base.py` `req_text`, `tools/report_pages.py`);
- `docs/START_HERE.md`, which explains the mark in the same words.

**Not regenerated: `docs/RESULTS.md`.** Its generator is changed, but the committed file is already stale against the
stored runs it's made from. Regenerating it would also change `detumble_ais`'s rows: `detumble_time` 37.74 becomes
38.16 min, and `power_mean` goes from 0.5 W FAIL to 2 W PASS. That predates 3.0. Owner's decision (22 Dec 2026): don't regenerate it.

**Tests.** `tests/browser/run.test.mjs` (installed: the Run view marks exactly the metrics the manifest marks;
`power_peak` is one of them; the run's report says so) and `tests/browser/wasmrun.test.mjs` (the page run: the same,
and the page's marks equal the native engine's). Both write the expected words themselves. `adcs-plot`'s report test
checks the mark appears once, on the marked row.

## A6 · The MATLAB screen

**What it is.** The app's MATLAB twin screen (`design/js/matlab.js`, on the rail under Run), installed and as a page alike:
- **What to take:** a case and a scenario (with its seed, duration and settings), a run already flown (its scenario, case,
  seed, duration and settings; from the store installed, or kept in the browser as a page), or a variation file (its case,
  with the variation's rows, and its settings).
- **Export for the twin:** one zip laid out as the twin's folder (owner's choice, 28 Dec 2026), made in the page from the open
  design's rows: `cases/<case>.csv` and `data/scenarios/<scenario>.json`, byte for byte what `tools/from_design.py` exports for
  the twin from the same design, and `run_<name>.m`, which flies it and files the run in `store/results/<name>/`. A variation's
  case goes in a file of its own (`cases/<case>__<variation>.csv`), so the twin's own case is never overwritten.
- **The MATLAB lines**, by both routes: `asils.run` on the exported files, and `trinetra.open` on the design file (not for a
  variation, whose case the design doesn't hold). Settings become the twin's `set` struct; a key MATLAB can't name is
  refused by name.
- **The engine's run** to compare with: the run taken, or one flown now with the same selection (installed: the native engine,
  C flight software; as a page: the engine in WebAssembly, which DR-vv-003 holds to the native one within 5 %).
- **Bring it back:** the twin's result folder, by its path (installed: `POST /v1/matlab/import`) or by picking it (both).
  A folder the twin didn't write is refused by name.
- **The comparison,** metric by metric, as `tools/engine_twin.py` `twin_parity` pairs them. A metric is the same when its verdict
  is the same and its value is within 1e-7 relative, `|twin − engine| / max(|engine|, 1e-12)`: the bound the twin suite's
  `t_engine_parity` holds the twin to (owner's choice, 28 Dec 2026). The table also shows what each run flew (scenario, case,
  seed, duration, settings, each read in one spelling) and says "the same" only when everything matches.

**Files.** `design/js/matlab.js` (filled; it was C1's placeholder). `engine/crates/trinetra-app/src/routes_matlab.rs` (new:
`GET /v1/matlab/run`, a kept run's manifest; `POST /v1/matlab/import`), with one registration line in `routes.rs` and its module
line in `main.rs` (§4.3). `design/js/tn_ui.js` gains `folderButton`, appended at its end under a workstream-A comment (§4.3).
The screen's tour (`design/manual/tours.toml`, regenerated with `python3 tools/manual.py`). The app's page regenerated
(`python3 tools/pages.py app`). CI's `checks` job and the release's `prove` job install GNU Octave, which the round trip flies
the twin in.

**Tests.**
- `tests/browser/matlab.test.mjs` (`tests/test_pages.py` `MatlabBrowser`), A6's done-when, run as you chose (28 Dec 2026: the test
  flies the twin itself). Installed, on the regression design, `detumble_ais` on `ais_3u` (seed 1, 20 s) is exported, and the zip's
  case and scenario are the twin's own files byte for byte. The zip is unzipped into a copy of the twin and flown there in GNU Octave.
  The engine's run is flown from the screen and the twin's folder is brought back by its path. Every metric has the same verdict
  and is within 1e-7, worked out in the test from the two manifests on disk; the screen says "the same". As a page, the same zip
  comes out byte for byte and the folder is brought back by picking it. The engine's own run folder is refused by name, both ways.
- `tests/test_matlab_screen.py`: the export, the zip (CRCs checked by Python's zipfile), the set struct and its refusals, the
  comparison (the bound, a different verdict, a different seed), and the twin's manifest check.
- `routes_matlab.rs`'s own tests: a folder read, and each refusal.

**Not done.**
- From a page, the engine side of a variation is flown in the page; installed, a variation's run is taken from the store
  (fly it in Explore's Variations first). The screen says so.
- The comparison is on the metrics, as A6 asks; channel by channel stays the twin suite's (`t_engine_parity`).

