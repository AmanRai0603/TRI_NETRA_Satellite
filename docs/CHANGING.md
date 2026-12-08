# Changing TRI-NETRA ADCS

> **Answer first.** Every kind of change has one place it is made, one command that
> regenerates what follows from it, and one check that proves it. Edit the source, never a
> generated file; run the generator; run `python3 tools/check_all.py`. The table below says
> which is which.
>
> **Kind:** how-to · **For:** whoever changes the code or the data

`python3 tools/trinetra.py explain <command>` says what any command below does before you
run it; `docs/COMMANDS.md` lists them all.

## What to edit, what to run, what proves it

| to change | edit (the source) | then run | the check that proves it |
|---|---|---|---|
| a part, product, algorithm, mode, component or family | `catalogue/**/*.toml` | `python3 tools/export_catalogue.py` | `export_catalogue.py --check`: every JSON is its TOML |
| a scenario, campaign or trade | `scenarios/`, `campaigns/`, `trades/` (`*.toml`) | `python3 tools/export_catalogue.py` | the same, and `tests/inputs.rs`: every shipped scenario builds |
| a new scenario key (the engine reads a new setting) | read it in `engine/crates/adcs-sim/src/config.rs`, add it to `schema.rs` | `ADCS_WRITE_SCHEMA=1 cargo test -p adcs-sim schema_json` (the twin's copy) | an unknown key is refused by engine and twin; `schema_json_is_current` fails until the copy is written |
| a customer case | `matlab_sils/cases/<case>.csv` (adcs-case/1; until the ownership stage a developer's revision `[[revision.case]]`, `design/revisions/<step>/`). A requirement a person has not stated stays blank: the sizing refuses it by name, a closure reads "not stated", and the developer's reference value is a `proposal.<key>` row, flown and judged against marked unconfirmed, never sized on (S12.12, DR-design-004) | `adcs run <scenario> --case ...` | the case readers refuse a bad value by name (engine and twin alike). S13.2 (A6, DR-kpi-002, the developer's proposal, unsigned): how a requirement is judged over a campaign is the design's default by the kind of metric (kpimetrics' `kpi_default_claim`: pointing and knowledge errors temporal at 99.73 %, every other requirement each run) unless the case states otherwise: its `level` column for the requirement, a row `meta.interpretation.<req key>` (each_run, temporal, ensemble or mixed) and a row `meta.confidence.<req key>` (0.5 to 0.999); the engine and the twin read `meta.*` rows as text and ignore them, `tools/engine_campaigns.py` (`level_for`, `confidence_for`) and `tools/evaluate.py` read them, each refusing a bad word by name |
| a flight-software parameter's place, type or rule (the blob's layout; its value is the design's since S7.13, a developer's revision as below) | `fsw/params/params.toml` | `python3 tools/gen_fsw_params.py` | `gen_fsw_params.py --check`; `make -C fsw test`; C = Rust parity |
| a flight-software algorithm | `fsw/pseudocode/` first, then `fsw/src/` (C) and `fsw-rs/src/` (Rust) in the same change | `python3 tools/engine.py build` | `engine.py fsw-parity` (bit-identical C and Rust) |
| the flight software's tick: its rate groups (a group's period; the coil cycle's marks) | the three copies of the tick together, `fsw/src/adcs_fsw.c`, `fsw-rs/src/fsw.rs` and `matlab_sils/+asils/+fsw/step.m` (with `init.m`): a rate group is an integer tick counter, never a comparison of time (DR-ctl-001); the clock's rules (a step back holds, a step forward beyond `fsw_param_clock_step_max_s` is refused and counted, the GNSS fix's date adopted, the schedule not replayed) are the design's, `fsw_clock` (`fsw/pseudocode/09_time.pc`), generated into all three, and the tick keeps only their order (DR-fsw-001); so are the gyro chain's (a gyro sample unchanged for `fsw_param_gyro_stale_ticks` ticks is quiet and its rate dropped, the estimator and the loops go on without it; the detumble exit is judged on the gyro or, without a healthy one, on the B-dot rate estimate; an invalid attitude is damped), `fsw_modes`, `fsw_estimation` and `fsw_steplaws` (DR-fdir-002, DR-gdn-003); so are the estimator's start (a tracker's quaternion within `fsw_param_st_norm_tol` of unit length from a configured head, for the start and for each update; TRIAD refused below `fsw_param_triad_sin_min` and started with the covariance of its geometry; S11.6, F4 and G1) and the rotor allocation's limits (the torque scaled as a whole vector past a rotor's limit, a rotor at its momentum capacity dropped; S11.6, G2), which the tick calls in its order, keeping only the count of each sensor's rejections in a row (a sensor rejected for good restarts the filter) and of the readings refused The GNSS frame carries the fix's date after the velocity (int32 seconds, int32 microseconds from JD 2451545.0): the receiver emulators (`emu.rs`, `+asils/+hal/gps_frame.m`) and the driver change with it. A warm reset keeps no time without non-volatile time (a HAL change, S15): the date is the blob's until the first fix with a date restores it | `python3 tools/flight_build.py gen` | the tick tests (`fsw/tests/test_fsw.c`, `fsw-rs/tests/tick.rs`), `engine.py fsw-parity` and `twin-parity`, the tick-fault scenarios in `python3 tools/golden.py check` |
| the plant, environment or orbit | `engine/crates/adcs-sim-core`, `adcs-pop`, and the MATLAB twin (`matlab_sils/+asils`) in the same change | `python3 tools/engine.py build` | `engine.py twin-parity`; the propagator's Octave suite |
| a published model or relation the design already holds as env's, dyn's, act's, sens's, pnt's, kpi's or design's method or table (time scales, frames, the IAU 2006 kernel, tidal EOP, geodetic coordinates, IGRF, the engine's truth time and field; the EOP splice and interpolation, S7.19b; DTM2020, JB2008, the exponential atmosphere, the density switch and the space-weather indices, DE440, the gravity field, the solid and ocean tides, relativity; S7.2b-S7.3e; the disturbance torques, the fast Sun, Moon and shadow, the eclipse fraction, S7.4; the plant's rate and momentum, S7.5; the fast orbit's forces and start, the precision orbit's spacecraft force models, force set and sum, S7.6; the coils, momentum devices and thrusters, S7.7; the gyro, magnetometer, Sun and Earth sensors, GNSS receiver, the sky they see and the rotors' telemetry, S7.8; the star tracker's unit, its onboard table and its attitude, S7.9; its image chain, S7.10; the truth plant, the case's orbit and epoch, the plant's start and the devices' descriptors, S7.11; the device emulators' scaling, S7.12; the flight software's parameters, the values of its configuration blob (fsw_param_*: a law, a choice of law or a copy as a method, a constant or a scenario's default as a stated value), S7.13; the power system, the rotors' jitter and the pointing budget's terms, S7.14 (`adcs results budget` flies the budget for `tools/pointing_budget.py`); how each metric is measured from a run (its channels, windows, statistics, the ECSS indices, each kind's value, unit, defaults and verdict: kpi's), S7.14b; the sizing (the demand survey's reductions, the coil, the rotors chosen from the catalogue, the rings and their pump, the thrusters, the sensors, the budget: design's and act's), the catalogue's derive rule (catalogue's; `tools/catalogue.py` asks `adcs design derive`) and the design loop's rules (design's; `tools/pipeline_design.py` and `pipeline_verify.py` ask `adcs design call`), S7.15; and every stated value the engine reads, `data/stated.json`, among them since S7.13 the run's defaults: its models' switches, its length and record step, its start) | until the ownership stage, a developer's revision: `design/revisions_2_0.toml` with the transcription under `design/revisions/<step>/` or the reader in `tools/readers.py`; then the regression copy (`tests/regression/README.md`) | `python3 tools/from_design.py`, `python3 tools/engine_build.py gen`, `python3 tools/flight_build.py gen` | `engine_build.py gen --check`; adcs-pop's Octave tests; every scenario bit for bit; `tests/test_published_data.py` |
| an engine limit or a refusal | `engine/crates/adcs-sim/src/config.rs` (`check`, `ENGINE_KEYS`, `CASE_NEEDS`) | — | `engine/crates/adcs-sim/tests/inputs.rs` |
| a command, or what it does | the tool, and its entry in `docs/commands.toml` | `python3 tools/trinetra.py docs` | `tests/test_commands.py`: the registry and the tools agree |
| a requirement threshold | `matlab_sils/cases/<case>.csv` (`req.*`) | `python3 tools/rescore.py` | stored runs re-judged; no trajectory changes |
| the design loop | `tools/pipeline.py` and `matlab_sils/data/pipeline/nodes.json` | `python3 tools/pipeline.py` | `python3 tools/verify_nodes.py` |
| the version | `python3 tools/version.py --set X.Y.Z` (never by hand) | — | `version.py --check`: `VERSION`, both Cargo files and the C build id agree |
| the Rust toolchain | `rust-toolchain.toml` (one change of its own; every stored run is then re-flown) | `cargo build --locked` | the engine's and the flight software's tests on the new toolchain |
| a Python package CI installs | `tools/requirements-ci.txt` (pinned) | `python3 -m pip install -r tools/requirements-ci.txt` | `check_all.py` |
| a node's content (its question, relation, value, test vectors, explanation, belief record) | never in the repository: its author writes it in the node app; the group lead seals it (`docs/NODE_APP.md`, `docs/GROUP_APP.md`) | `python3 tools/group.py verify DIR`, then `merge DIR` | `tools/release.py check`; `group.py verify`: the release is the group's, what it reads exists |
| a group's structure (nodes, stages, people, contracts) | in the group app, never by hand (every action shows its impact and changes all its files or none) | — | `python3 tools/group.py check DIR` |
| who reads a node, across groups | — | `python3 tools/group.py impact DIR NODE` | — |
| the design files' format | `design/schema.toml` (a new format version and its upgrade step in `tools/tndb.py`) | `python3 tools/tndb.py gen` | `tndb.py gen --check`; `tests/test_tndb.py` |
| what is carried into new node files | `design/carry.toml` (names and added rows, each pointing at code that exists), or the registries it reads | `python3 tools/carry_over.py DIR` on a freshly seeded folder | `carry_over.py --check`; `tests/test_carry.py` |
| the apps' manual, tours and field help | `design/manual/*.md`, `design/manual/tours.toml` | `python3 tools/manual.py` | `manual.py --check` (one line first, tour targets, help on every field) |
| an app's page | `design/js/*.js`, `design/css/tn.css`, `design/pages/*.template.html` | `python3 tools/pages.py build` | `pages.py check` (one component set, no outside hosts); the browser tests in `tests/browser/` |

## Rules that keep it true

- **The twin moves with the engine.** A change to the physics or to the Monte Carlo draws is
  made in Rust and in MATLAB in the same commit (the Kp → ap table is one table in both,
  and `tests/test_kp2ap.py` holds it so).
- **A refusal is never a substitution.** A value the engine cannot fly is refused with its
  name and range; it is not clamped, defaulted or read as blank.
- **Files are written whole.** Python tools write through `tools/common.py`
  (`write_text`, `write_json`, `atomic_path`), the engine through `adcs_sim::fsio::write`.
- **Generated files are never edited by hand.** Each says so in its header; its `--check`
  finds a hand edit.
- **A node's content comes from its group's release.** In the design files a node is written by
  its author in the node app, checked by a second engineer, and sealed by its group's lead;
  `tools/design_build.py` takes sealed releases that pass their checks, and nothing else, into `design.tndb`. The developer
  team never edits node content: a node that should be different goes back to its group.
- **A result says where it came from.** A run's manifest carries its inputs' fingerprints;
  `adcs results show <run>` prints them.

## Before you push

    python3 tools/check_all.py            # every check, one line each (--octave adds the twin)

CI runs the same command on every pull request.
